#!/usr/bin/env node
// The review verdicts as commit statuses a GitHub ruleset can require (Issue #591, ADR-0045). It replaces
// the review half of the removed `phw delivery merge`: the same strict-header reading of the
// quality-assurance verdict and of the harness-engineer lens marker, with the same carry-forward rule, but its
// answer is a commit status on the pull request's head instead of a merge. It also says whether a slice has a
// ready Issue and a build worklog event (Issue #852, ADR-0086). node: modules only.
//
//   review-status.js                 in a workflow: read the event, evaluate, post the statuses. The events
//                                    are workflow_run (a completed `tests` or `pr-edited` run; the pull request is
//                                    resolved from it, Issue #720), issue_comment and issues, and all run main's copy
//   review-status.js --pr N --dry-run  from a checkout: evaluate the same way and print, post nothing
//
// It posts its statuses on the head commit the forge reports for the pull request, never on the commit
// of the event that woke it (a re-run after the head moved judges the new head):
//   review/route              a slice comes from its own branch into rc/next; main accepts only rc/next;
//                             a pull request from another repository is refused on both
//   review/quality-assurance  the newest trusted gatekeeper-verdict, in its strict four-line header,
//                             names this head and carries APPROVE-AND-MERGE, or names an earlier commit from which
//                             it carries because only the base moved (Issue #818)
//   review/harness-engineer        (base rc/next only) no harness path of hold 2's class changed, or the newest trusted lens
//                             marker, in its strict three-line header, is CLOSED at this head or carries
//                             forward to it
//   review/issue              (base rc/next only) one Issue that the pull request references (the github skill's
//                             selector) is an open Issue of this repository, carries `ready`, and holds a trusted
//                             worklog-event:v1 for that Issue, stage build, of type checkpoint, handoff or outcome,
//                             whose evidence has this pull request's URL. Its usage is never read. An Issue that
//                             cannot be read is pending. A comment on an Issue and an `issues` event (labeled,
//                             unlabeled, closed, reopened) post this status alone, on each open pull request into
//                             rc/next that references the Issue, and nothing when none does. It proves that a
//                             trusted account posted such an event and that someone with access labelled the Issue,
//                             not who did the work, nor that the event is true.
// A head that moves gets no status until the next run, so a required status is head-scoped by
// construction. Every state is success, pending (the verdict or marker is not posted yet) or failure.
//
// Two runs for one pull request can overlap (Issue #743): a comment run and a workflow_run whose
// pull_requests[] is empty are in different concurrency groups. So a run reads the pull request again just
// before it posts, and posts nothing when what it judged changed. Whatever changes it starts a run, and that
// run posts, or a later run of the same group that took its place in the queue: GitHub keeps only the newest
// waiting run of a group. So every run judges the pull request as it is now, a run of an old head included. A
// change that lands between the second read and the posts is not seen.
// review/issue is judged and posted last, from the Issues as they are at that moment and the body that second read
// gave, so a run never posts what it read before it fetched the history. Its failures are its own: they never
// withhold or fail the other three. An Issue event's run has the Issue's number as its concurrency group, which no
// pull request shares, so it never takes the place of a waiting run of a pull request, nor the reverse.
//
// Trust: a comment counts only when GitHub reports its author as OWNER, MEMBER or COLLABORATOR, that is
// anyone with write access. Every persona posts through the owner's account, so a status says "a trusted
// account posted a well-formed verdict at this head", never "this persona reviewed it". ADR-0045 states
// who else can write a status with the same name.
//
// Header formats, unchanged from the removed route (lines compared whole; only a CRLF's CR is removed;
// nothing below the header is read, so a fence, a blockquote or prose can neither supply nor override):
//   quality-assurance  line 1 <!-- gatekeeper-verdict: quality-assurance -->
//                      line 2 APPROVE-AND-MERGE (any other literal refuses; the retired boundary
//                             literal is refused by name)
//                      line 3 head: <full 40-character SHA>
//                      line 4 owner-check: none | <one live act>
//   harness-engineer        line 1 <!-- harness-lead-verdict: <one-line summary> -->
//                      line 2 commit: <full 40-character SHA>
//                      line 3 the lens is CLOSED   (anything else: the lens is open)
// A CLOSED marker at an earlier commit carries forward when (a) that commit is an ancestor of the head,
// (b) its merge-bases with the base branch equal the head's, and (c) the delta from it to the head touches
// no harness path. It also carries when the base did move and nothing but merges of the base followed it, with the
// pull request's own diff from the merge base unchanged. A gate APPROVE-AND-MERGE carries only that second way, and
// not with an authorization: line, on a release candidate or on a diff in iac/. Anything that cannot be read refuses.
//
// Which paths are harness paths is hold 2's class for the repository (Issue #719; hold 2 in
// method/skills/github/SKILL.md, #521 and #522). A METHOD repository carries, at its root, the brief's
// own source or the plugin mirror's manifest, read with `git ls-tree` at the base and at the head (objects
// only, never checked out or run): there every path is a harness path except the exclusion list. A
// CONSUMING repository carries neither: there the harness-path list applies. When either read fails the
// repository is unclassified: the first check applies the union of both classes, and nothing carries.
// The lens reading, the classes and the carry-forward rule are method/scripts/hold-2.mjs, the script the gate
// runs for hold 2, imported here so the two cannot disagree; test/render/hold2-detection.test.js pins the skill's
// words to its lists. This status is stricter in two ways: it wants the
// marker in the strict header and CLOSED, and it counts two more directories (HARNESS_DIRS).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { toolRunner } from '../../src/lib/gh.js';
import {
  comments as issueComments, get, pages, referencedIssues, worklogEvents,
} from '../../method/scripts/effectiveness-report.js';
import * as hold from '../../method/scripts/hold-2.mjs';
import {
  GATE_HEADER, HARNESS_DIRS as HOLD_DIRS, HEAD_LINE, OWNER_CHECK_LINE, REPO, Refusal, SHA, carriedVerdict, changedPaths,
  classifyRepo, eventsOf, fetchHead, gitHistory, header, isDict, newestGate, newestLens, run, strictLens,
} from '../../method/scripts/hold-2.mjs';

export {
  GATE_HEADER, GATE_PREFIX, HARNESS_FILES, LENS_CLOSED, LENS_PREFIX, METHOD_EXCLUDED, METHOD_MARKERS, REPO_CLASSES, Refusal,
  TRUSTED_AUTHORS, classifyRepo, gitHistory, header, newestGate, newestLens, nulNames, trusted,
} from '../../method/scripts/hold-2.mjs';
/** @typedef {hold.History} History */

export const INTEGRATION = 'rc/next';
export const RELEASE = 'main';
export const BASES = Object.freeze([INTEGRATION, RELEASE]);
export const CONTEXT = Object.freeze({
  route: 'review/route',
  gate: 'review/quality-assurance',
  lens: 'review/harness-engineer',
});
// Posted on slices, and listed by global/github-repo-settings.json for rc/next only. It is apart from CONTEXT because
// it is judged and posted last, and evaluate() does not return it.
export const ISSUE_CONTEXT = 'review/issue';
export const READY_LABEL = 'ready';
export const BUILD_EVENT_TYPES = Object.freeze(['checkpoint', 'handoff', 'outcome']);
// The merge-authority contract (v3): one clearance literal; #134's boundary literal is retired.
export const MERGE_LITERALS = Object.freeze(['APPROVE-AND-MERGE']);
export const RETIRED_LITERALS = Object.freeze(['APPROVE-AND-MERGE-BOUNDARY']);
// GitHub truncates nothing for us: a status description longer than 140 characters is refused.
export const DESCRIPTION_MAX = 140;
// The status also counts these two directories of workspace/README.md in a consuming repository: stricter than
// hold 2, never looser.
export const HARNESS_DIRS = Object.freeze(new Set([...HOLD_DIRS, '.agents', '.kiro']));
/** hold 2's harness paths, with the status's directories. @param {string[]} paths @param {string} [repoClass] */
export const harnessPaths = (paths, repoClass) => hold.harnessPaths(paths, repoClass, HARNESS_DIRS);
/** @param {string} commit @param {string} head @param {History} history @param {string} [repoClass] */
export const carryForward = (commit, head, history, repoClass) => hold.carryForward(commit, head, history, repoClass, HARNESS_DIRS);

/**
 * The quality-assurance status: the newest verdict must be well formed, name this head and authorize it, or carry to
 * it because only the base moved. Newest wins whatever it says, so a later REQUEST-CHANGES or a malformed verdict withdraws an approval.
 * @param {unknown[]} comments @param {string} head @param {History} [history] without it, nothing carries
 * @returns {string} the success description
 */
export function gateDecision(comments, head, history) {
  const verdict = newestGate(comments);
  if (verdict === null) throw new Refusal('no quality-assurance gatekeeper-verdict on the PR', 'pending');
  const [envelope, literal, headLine, ownerCheck] = header(verdict, 4);
  const named = HEAD_LINE.exec(headLine);
  if (envelope !== GATE_HEADER || !named) throw new Refusal('the newest gatekeeper-verdict is not in the strict header format');
  if (!OWNER_CHECK_LINE.test(ownerCheck)) {
    throw new Refusal('the newest gatekeeper-verdict has no owner-check line on line 4 (malformed)');
  }
  if (named[1] !== head) {
    const why = history ? carriedVerdict(verdict, head, history) : 'the history is not read';
    if (why === null) return 'APPROVE-AND-MERGE at ' + named[1].slice(0, 12) + ', carried: only the base moved';
    throw new Refusal('the newest gatekeeper-verdict does not name the current head, nor carry: ' + why, 'pending');
  }
  if (RETIRED_LITERALS.includes(literal)) {
    throw new Refusal('the newest gatekeeper-verdict carries the retired literal ' + literal);
  }
  if (!MERGE_LITERALS.includes(literal)) {
    throw new Refusal('the newest gatekeeper-verdict does not authorize a merge: ' + literal.slice(0, 40));
  }
  return 'APPROVE-AND-MERGE at this head';
}

/**
 * The harness-engineer status: success when no harness path changed; otherwise the newest lens marker must be
 * CLOSED at this head, or at an earlier commit it carries forward from. A newer open marker withdraws an
 * earlier closed one.
 * @param {unknown[]} comments @param {string} head @param {string[]} paths @param {History} history
 * @param {string} [repoClass] hold 2's class for the repository; unclassified when omitted
 * @returns {string} the success description
 */
export function lensDecision(comments, head, paths, history, repoClass = 'unclassified') {
  if (!harnessPaths(paths, repoClass).length) return 'no harness path changed (' + repoClass + ' class); no lens is required';
  const marker = newestLens(comments);
  if (marker === null) throw new Refusal('harness paths changed and no harness-engineer lens marker is on the PR', 'pending');
  const strict = strictLens(marker);
  if (strict === null) throw new Refusal('the newest harness-engineer lens marker is not in the strict header format');
  if (strict.commit === head) {
    if (!strict.closed) throw new Refusal('the newest harness-engineer lens marker at this head does not say the lens is CLOSED');
    return 'the lens is CLOSED at this head';
  }
  if (!strict.closed) throw new Refusal('the newest harness-engineer lens marker does not name the current head', 'pending');
  const reason = carryForward(strict.commit, head, history, repoClass);
  if (reason !== null) throw new Refusal('the lens marker does not carry forward: ' + reason, 'pending');
  return 'the lens is CLOSED at ' + strict.commit.slice(0, 12) + ' and carries forward';
}

/**
 * The route status: a slice into rc/next from its own branch; into main only the release candidate.
 * @param {Record<string, any>} pr
 * @returns {string} the success description
 */
export function routeDecision(pr) {
  if (pr.isCrossRepository !== false) throw new Refusal('a pull request from another repository is not delivered');
  if (pr.baseRefName === RELEASE) {
    if (pr.headRefName !== INTEGRATION) throw new Refusal('only the rc/next release candidate may target main; open the slice against rc/next');
    return 'the release candidate, rc/next into main';
  }
  if (pr.baseRefName === INTEGRATION) {
    if (BASES.includes(pr.headRefName)) throw new Refusal('a slice must come from its own feature branch');
    return 'a slice from its own branch into rc/next';
  }
  throw new Refusal('the base is neither rc/next nor main');
}

/**
 * @typedef {{ context: string, state: 'success' | 'pending' | 'failure', description: string }} Status
 */

/** @param {string} context @param {() => string} decide @returns {Status} */
function judge(context, decide) {
  try {
    return { context, state: 'success', description: fit(decide()) };
  } catch (e) {
    if (e instanceof Refusal) return { context, state: e.state, description: fit(e.message) };
    throw e;
  }
}

/** A description GitHub accepts. @param {string} s */
export const fit = (s) => (s.length <= DESCRIPTION_MAX ? s : s.slice(0, DESCRIPTION_MAX - 3) + '...');

/**
 * Every status for one pull request. paths, history and repoClass are read only when the lens is evaluated.
 * @param {{ pr: Record<string, any>, paths: () => string[], history: History, repoClass?: () => string }} input
 * @returns {Status[]}
 */
export function evaluate({ pr, paths, history, repoClass = () => 'unclassified' }) {
  const head = pr.headRefOid;
  if (typeof head !== 'string' || !SHA.test(head)) throw new Error('the pull request has no readable head');
  const comments = Array.isArray(pr.comments) ? pr.comments : [];
  const out = [judge(CONTEXT.route, () => routeDecision(pr)), judge(CONTEXT.gate, () => gateDecision(comments, head, history))];
  // Hold 2 is checked on slices, as the removed route checked it; the release candidate is not lens-gated.
  if (pr.baseRefName === INTEGRATION) out.push(judge(CONTEXT.lens, () => lensDecision(comments, head, paths(), history, repoClass())));
  return out;
}

/** A word without the sentence punctuation after it. A loop: a regex anchored at the end backtracks. @param {string} word */
function withoutStop(word) {
  let end = word.length;
  while (end > 0 && '.:!'.includes(word[end - 1])) end--;
  return word.slice(0, end);
}

/**
 * Whether one evidence line holds this whole URL: .../pull/86 is not found in .../pull/866, nor in a URL under it.
 * @param {unknown} line @param {string} url
 */
export function holdsUrl(line, url) {
  return typeof line === 'string'
    && line.split(/[\s<>()[\]{}"'`,;|]+/).some((word) => withoutStop(word).toLowerCase() === url.toLowerCase());
}

/**
 * Whether an Issue's comments hold the build worklog event of this pull request.
 * @param {unknown[]} comments @param {string} issue owner/repo#number @param {string} url the pull request's
 */
export function hasBuildEvent(comments, issue, url) {
  return worklogEvents(comments).some((e) => String(e.issue).toLowerCase() === issue.toLowerCase() && e.stage === 'build'
    && BUILD_EVENT_TYPES.includes(e.event_type) && Array.isArray(e.evidence) && e.evidence.some((l) => holdsUrl(l, url)));
}

/**
 * What one referenced number is short of. `rank` orders the description and picks the state: 0 an open Issue that
 * lacks something, 1 one that cannot be read, 2 one that cannot qualify as it is. null: it qualifies.
 * @param {ToolRunner} exec @param {string} repo @param {number} n @param {string} url
 * @returns {null | { rank: 0 | 1 | 2, why: string }}
 */
function shortOf(exec, repo, n, url) {
  const unreadable = /** @type {const} */ ({ rank: 1, why: '#' + n + ' cannot be read' });
  try {
    const issue = get(exec, 'repos/' + repo + '/issues/' + n);
    if (!isDict(issue) || typeof issue.state !== 'string' || !Array.isArray(issue.labels)
      || typeof issue.repository_url !== 'string') return unreadable;
    // A transferred Issue answers from its new repository.
    if (!issue.repository_url.toLowerCase().endsWith('/repos/' + repo.toLowerCase())) {
      return { rank: 2, why: '#' + n + ' is in another repository' };
    }
    if (issue.pull_request) return { rank: 2, why: '#' + n + ' is a pull request' };
    if (issue.state !== 'open') return { rank: 2, why: '#' + n + ' is closed' };
    const missing = [];
    if (!issue.labels.some((l) => isDict(l) && l.name === READY_LABEL)) missing.push('the ready label');
    if (!hasBuildEvent(issueComments({ repo, since: '', until: '', git: '', ref: '' }, exec, n), repo + '#' + n, url)) {
      missing.push('a build worklog naming this PR');
    }
    return missing.length ? { rank: 0, why: '#' + n + ' lacks ' + missing.join(' and ') } : null;
  } catch {
    return unreadable;
  }
}

/**
 * What the success description adds about when `ready` was added: nothing when the Issue had it as the pull request
 * opened. When the Issue's events do not tell, it says that, and never that the label was on time or late.
 * @param {ToolRunner} exec @param {string} repo @param {number} n @param {unknown} openedAt
 */
function readyTiming(exec, repo, n, openedAt) {
  const unknown = '; when ready was added is not known';
  try {
    const opened = Date.parse(String(openedAt));
    const marks = pages(exec, eventsOf(repo, String(n)))
      .filter((e) => (e.event === 'labeled' || e.event === 'unlabeled') && isDict(e.label) && e.label.name === READY_LABEL)
      .map((e) => ({ on: e.event === 'labeled', at: Date.parse(String(e.created_at)) }))
      .sort((a, b) => a.at - b.at);
    if (Number.isNaN(opened) || marks.some((m) => Number.isNaN(m.at))) return unknown;
    if (marks.findLast((m) => m.at <= opened)?.on) return '';
    return marks.some((m) => m.on && m.at > opened) ? '; ready was added after the PR opened' : unknown;
  } catch {
    return unknown;
  }
}

/**
 * The review/issue status of one slice. It never throws: what it cannot read is pending.
 * @param {ToolRunner} exec @param {string} repo @param {string} number the pull request @param {Record<string, any>} pr
 * @returns {Status}
 */
export function issueStatus(exec, repo, number, pr) {
  /** @param {Status['state']} state @param {string} description @returns {Status} */
  const status = (state, description) => ({ context: ISSUE_CONTEXT, state, description: fit(description) });
  try {
    if (typeof pr.body !== 'string') return status('pending', 'the pull request body cannot be read');
    const refs = referencedIssues(pr.body, Number(number));
    if (!refs.length) return status('failure', 'no Issue of this repository referenced: put Refs #N at the start of a line');
    const url = 'https://github.com/' + repo + '/pull/' + number;
    /** @type {{ rank: number, why: string }[]} */
    const short = [];
    for (const n of refs) {
      const lack = shortOf(exec, repo, n, url);
      if (lack === null) {
        return status('success', '#' + n + ' is ready and has a build worklog naming this PR' + readyTiming(exec, repo, n, pr.createdAt));
      }
      short.push(lack);
    }
    short.sort((a, b) => a.rank - b.rank);
    return status(short[0].rank === 2 ? 'failure' : 'pending', short.map((s) => s.why).join('; '));
  } catch {
    return status('pending', 'the referenced Issues cannot be judged');
  }
}

/**
 * What the statuses are judged from, to compare two reads of one pull request (Issue #743): the state, the
 * head, the base, and the newest gate verdict and lens marker by id and text (an edit keeps the id).
 * @param {Record<string, any>} pr @returns {string}
 */
export function judged(pr) {
  const comments = Array.isArray(pr.comments) ? pr.comments : [];
  const newest = [newestGate(comments), newestLens(comments)].map((c) => (isDict(c) ? [c.id, c.body] : null));
  return JSON.stringify([pr.state, pr.headRefOid, pr.baseRefName, ...newest]);
}

/**
 * @typedef {import('../../src/lib/gh.js').ToolRunner} ToolRunner
 * @typedef {{ argv: string[], env: Record<string, string | undefined>, cwd: string, exec?: ToolRunner,
 *   readEvent?: (file: string) => string }} Options
 */

/**
 * The repository and pull request a run is about: from --pr in a dry run, else from the event payload. A
 * workflow_run event carries the run instead of a number; main() resolves it (resolveRun). An Issue's event
 * carries the Issue; main() finds its pull requests (referencing).
 * @param {Options} o
 * @returns {{ repo: string, number: string, dryRun: boolean, run?: Record<string, any>, issue?: number } | null}
 */
export function target(o) {
  const dryRun = o.argv.includes('--dry-run');
  const at = o.argv.indexOf('--pr');
  const repo = o.env.GITHUB_REPOSITORY || '';
  if (at >= 0) {
    const n = o.argv[at + 1] || '';
    if (!/^[1-9][0-9]*$/.test(n)) throw new Error('--pr needs a pull request number');
    return { repo, number: n, dryRun };
  }
  const file = o.env.GITHUB_EVENT_PATH;
  if (!file) throw new Error('no --pr and no GITHUB_EVENT_PATH');
  const event = JSON.parse((o.readEvent || ((f) => fs.readFileSync(f, 'utf8')))(file));
  // workflow_run (Issue #720): the pull request is resolved from the run in main(), which can call the API.
  if (isDict(event.workflow_run)) return { repo, number: '', dryRun, run: event.workflow_run };
  if (isDict(event.pull_request)) return { repo, number: String(event.pull_request.number), dryRun };
  if (!isDict(event.issue)) return null;
  // issue_comment on a pull request is a review event. A comment on an Issue, and an `issues` event, can change
  // only review/issue of the pull requests that reference that Issue (Issue #852).
  if (isDict(event.issue.pull_request)) return { repo, number: String(event.issue.number), dryRun };
  const issue = event.issue.number;
  return Number.isInteger(issue) && issue > 0 ? { repo, number: '', dryRun, issue } : null;
}

/** The owner/name of origin, for a dry run outside a workflow. @param {ToolRunner} exec */
function originRepo(exec) {
  const url = run(exec, 'git', ['remote', 'get-url', 'origin']).trim().replace(/\.git$/, '');
  const m = /^(?:https:\/\/github\.com\/|git@github\.com:)([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)$/.exec(url);
  if (!m) throw new Error('origin is not a GitHub repository URL');
  return m[1];
}

/**
 * The open same-repository pull requests a completed `tests` run is about (Issue #720). The run's own
 * `pull_requests[]` first; GitHub leaves it empty for a pull request from another repository and sometimes
 * otherwise, so then `GET commits/{head_sha}/pulls`. Only a pull request whose head repository is this one is
 * returned, and its head may have moved past the run's head_sha: such a run may have replaced the waiting run
 * of a newer event, so it must judge too (Issue #743). An empty list means: post nothing.
 * @param {ToolRunner} exec @param {string} repo @param {Record<string, any>} wr
 * @returns {{ numbers: string[], why: string }}
 */
export function resolveRun(exec, repo, wr) {
  const sha = wr.head_sha;
  if (typeof sha !== 'string' || !SHA.test(sha)) return { numbers: [], why: 'the workflow run has no readable head_sha' };
  if (wr.event !== 'pull_request') return { numbers: [], why: 'the workflow run was not for a pull request' };
  /** @param {unknown} n */
  const num = (n) => (Number.isInteger(n) && /** @type {number} */ (n) > 0 ? String(n) : null);
  const listed = Array.isArray(wr.pull_requests) ? wr.pull_requests : [];
  /** @type {string[]} */
  let numbers = [];
  for (const p of listed) {
    if (!isDict(p) || !isDict(p.head)) continue;
    // The payload names repositories by id and API url; same repository means the head's is the base's.
    if (!isDict(p.head.repo) || !isDict(p.base) || !isDict(p.base.repo) || p.head.repo.id !== p.base.repo.id) continue;
    const n = num(p.number);
    if (n) numbers.push(n);
  }
  if (!numbers.length) {
    const found = JSON.parse(run(exec, 'gh', ['api', 'repos/' + repo + '/commits/' + sha + '/pulls']));
    if (!Array.isArray(found)) throw new Error('the commit pulls read is not a list');
    for (const p of found) {
      if (!isDict(p) || p.state !== 'open' || !isDict(p.head)) continue;
      if (!isDict(p.head.repo) || p.head.repo.full_name !== repo) continue;
      const n = num(p.number);
      if (n) numbers.push(n);
    }
  }
  numbers = [...new Set(numbers)];
  return { numbers, why: numbers.length ? '' : 'no open pull request of this repository has commit ' + sha };
}

/**
 * The open pull requests into rc/next, from a branch of this repository, that reference an Issue.
 * @param {ToolRunner} exec @param {string} repo @param {number} issue @returns {string[]}
 */
export function referencing(exec, repo, issue) {
  return pages(exec, 'repos/' + repo + '/pulls', ['state=open', 'base=' + INTEGRATION])
    .filter((p) => isDict(p.head) && isDict(p.head.repo) && p.head.repo.full_name === repo
      && referencedIssues(typeof p.body === 'string' ? p.body : '', Number(p.number)).includes(issue))
    .map((p) => String(p.number));
}

/** The pull request as the forge answers it now. @param {ToolRunner} exec @param {string} repo @param {string} number */
function viewPr(exec, repo, number) {
  const read = JSON.parse(run(exec, 'gh', ['pr', 'view', number, '--repo', repo, '--json',
    'headRefOid,headRefName,baseRefName,isCrossRepository,state,comments,body,createdAt']));
  if (!isDict(read)) throw new Error('the pull request view is not an object');
  return read;
}

/**
 * review/issue of one pull request an Issue's event found, read now: it may no longer be an open slice of this
 * repository, and then nothing is posted.
 * @param {Options} o @param {ToolRunner} exec @param {string} repo @param {string} number @param {boolean} dryRun
 * @returns {{ code: number, lines: string[] }}
 */
function judgeReferencing(o, exec, repo, number, dryRun) {
  const pr = viewPr(exec, repo, number);
  if (pr.state !== 'OPEN' || pr.baseRefName !== INTEGRATION || pr.isCrossRepository !== false) return { code: 0, lines: [] };
  const head = String(pr.headRefOid);
  if (!SHA.test(head)) throw new Error('the pull request has no readable head');
  const s = issueStatus(exec, repo, number, pr);
  if (!dryRun) postStatuses(o.env, exec, repo, head, [s]);
  return { code: s.state === 'success' ? 0 : 1, lines: ['PR #' + number + ' ' + s.context + ' ' + s.state + ': ' + s.description,
    (dryRun ? 'dry run, nothing posted: ' : 'posted on ') + head] };
}

/**
 * An Issue's event: review/issue alone, on each pull request that references the Issue. One pull request that
 * fails does not cost the others, and the run then fails.
 * @param {Options} o @param {ToolRunner} exec @param {string} repo @param {number} issue @param {boolean} dryRun
 * @returns {{ code: number, lines: string[] }}
 */
function judgeIssueEvent(o, exec, repo, issue, dryRun) {
  const numbers = referencing(exec, repo, issue);
  if (!numbers.length) return { code: 0, lines: ['no open pull request into ' + INTEGRATION + ' references #' + issue + '; nothing to judge'] };
  let code = 0;
  /** @type {string[]} */
  const lines = [];
  /** @type {string[]} */
  const failed = [];
  for (const number of numbers) {
    try {
      const one = judgeReferencing(o, exec, repo, number, dryRun);
      code = Math.max(code, one.code);
      lines.push(...one.lines);
    } catch (e) {
      failed.push('PR #' + number + ': ' + (e instanceof Error ? e.message : 'failed'));
    }
  }
  if (failed.length) throw new Error(failed.join('; '));
  return { code, lines };
}

/**
 * One run. Returns the exit code and the lines it printed.
 * @param {Options} o @returns {{ code: number, lines: string[] }}
 */
export function main(o) {
  const exec = o.exec || toolRunner(o.cwd, o.env, process.platform);
  /** @type {string[]} */
  const lines = [];
  const t = target(o);
  if (t === null) return { code: 0, lines: ['not a pull request event; nothing to judge'] };
  const repo = t.repo || originRepo(exec);
  if (!REPO.test(repo)) throw new Error('not a repository name');
  if (t.issue) return judgeIssueEvent(o, exec, repo, t.issue, t.dryRun);
  if (!t.run) return judgePr(o, exec, repo, t.number, t.dryRun, false);
  const { numbers, why } = resolveRun(exec, repo, t.run);
  if (!numbers.length) return { code: 0, lines: [why + '; nothing to judge'] };
  let code = 0;
  for (const n of numbers) {
    const res = judgePr(o, exec, repo, n, t.dryRun, true);
    code = Math.max(code, res.code);
    lines.push(...res.lines);
  }
  return { code, lines };
}

/**
 * Post each status on the head, in order. A post that fails throws, and the ones after it are not made.
 * @param {Options['env']} env @param {ToolRunner} exec @param {string} repo @param {string} head
 * @param {ReturnType<typeof evaluate>} statuses
 */
function postStatuses(env, exec, repo, head, statuses) {
  for (const s of statuses) {
    const args = ['api', '--method', 'POST', 'repos/' + repo + '/statuses/' + head,
      '-f', 'state=' + s.state, '-f', 'context=' + s.context, '-f', 'description=' + s.description];
    if (env.GITHUB_SERVER_URL && env.GITHUB_RUN_ID) {
      args.push('-f', 'target_url=' + env.GITHUB_SERVER_URL + '/' + repo + '/actions/runs/' + env.GITHUB_RUN_ID);
    }
    run(exec, 'gh', args);
  }
}

/**
 * Judge one pull request and post its statuses. The head judged is the pull request's current one, whatever
 * event or run woke this one. `fromRun` is a workflow_run: it posts only for a pull request from this repository.
 * @param {Options} o @param {ToolRunner} exec @param {string} repo @param {string} number @param {boolean} dryRun
 * @param {boolean} fromRun @returns {{ code: number, lines: string[] }}
 */
function judgePr(o, exec, repo, number, dryRun, fromRun) {
  const t = { number, dryRun };
  const view = () => viewPr(exec, repo, t.number);
  const pr = view();
  if (pr.state !== 'OPEN') return { code: 0, lines: ['PR #' + t.number + ' is ' + pr.state + '; nothing to judge'] };
  if (!BASES.includes(pr.baseRefName)) return { code: 0, lines: ['PR #' + t.number + ' targets another base; nothing to judge'] };
  if (fromRun && pr.isCrossRepository !== false) {
    return { code: 0, lines: ['PR #' + t.number + ' comes from another repository; nothing to judge'] };
  }
  const head = String(pr.headRefOid);
  if (!SHA.test(head)) throw new Error('the pull request has no readable head');
  // Objects only: the head's commits are fetched to read the history, never checked out or run.
  if (!fetchHead(exec, pr.baseRefName, t.number, head)) {
    return { code: 1, lines: ['the head moved while it was read; the next event judges it'] };
  }
  const statuses = evaluate({
    pr,
    paths: () => changedPaths(exec, pr.baseRefName, head),
    // Into main from rc/next in this repository is the release candidate, which carries nothing by a moved base.
    history: gitHistory(exec, pr.baseRefName, {
      release: pr.baseRefName === RELEASE && pr.headRefName === INTEGRATION, events: eventsOf(repo, t.number),
    }),
    // Read from the base and head trees the fetch above brought in; nothing is checked out.
    repoClass: () => classifyRepo(exec, pr.baseRefName, head),
  });
  const now = t.dryRun ? pr : view();
  if (judged(now) !== judged(pr)) {
    return { code: 1, lines: ['PR #' + t.number + ' changed while it was judged; nothing is posted, the run of that change judges it'] };
  }
  if (!t.dryRun) postStatuses(o.env, exec, repo, head, statuses);
  // Last, and after the other three are posted: nothing in it can cost them.
  if (now.baseRefName === INTEGRATION) {
    const issue = issueStatus(exec, repo, t.number, now);
    if (!t.dryRun) postStatuses(o.env, exec, repo, head, [issue]);
    statuses.push(issue);
  }
  const lines = statuses.map((s) => s.context + ' ' + s.state + ': ' + s.description);
  lines.push((t.dryRun ? 'dry run, nothing posted: ' : 'posted on ') + head);
  return { code: statuses.every((s) => s.state === 'success') ? 0 : 1, lines };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const r = main({ argv: process.argv.slice(2), env: process.env, cwd: process.cwd() });
    for (const l of r.lines) fs.writeSync(1, l + '\n');
    // A run that posted a refusal has done its job: the status carries it. Only a dry run exits 1 on one.
    process.exitCode = r.code && process.argv.includes('--dry-run') ? 1 : 0;
  } catch (e) {
    fs.writeSync(2, 'review-status: ' + (e instanceof Error ? e.message : 'failed') + '\n');
    process.exitCode = 2;
  }
}
