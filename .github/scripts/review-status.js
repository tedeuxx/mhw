#!/usr/bin/env node
// The review verdicts as commit statuses a GitHub ruleset can require (Issue #591, ADR-0045). It replaces
// the review half of the removed `phw delivery merge`: the same strict-header reading of the
// quality-assurance verdict and of the harness-engineer lens marker, with the same carry-forward rule, but its
// answer is a commit status on the pull request's head instead of a merge. node: modules only.
//
//   review-status.js                 in a workflow: read the event, evaluate, post the statuses. The events
//                                    are workflow_run (a completed `tests` or `pr-edited` run; the pull request is
//                                    resolved from it, Issue #720) and issue_comment, and both run main's copy
//   review-status.js --pr N --dry-run  from a checkout: evaluate the same way and print, post nothing
//
// It posts three statuses on the head commit the forge reports for the pull request, never on the commit
// of the event that woke it (a re-run after the head moved judges the new head):
//   review/route              a slice comes from its own branch into rc/next; main accepts only rc/next;
//                             a pull request from another repository is refused on both
//   review/quality-assurance  the newest trusted gatekeeper-verdict, in its strict four-line header,
//                             names this head and carries APPROVE-AND-MERGE, or names an earlier commit from which
//                             it carries because only the base moved (Issue #818)
//   review/harness-engineer        (base rc/next only) no harness path of hold 2's class changed, or the newest trusted lens
//                             marker, in its strict three-line header, is CLOSED at this head or carries
//                             forward to it
// A head that moves gets no status until the next run, so a required status is head-scoped by
// construction. Every state is success, pending (the verdict or marker is not posted yet) or failure.
//
// Two runs for one pull request can overlap (Issue #743): a comment run and a workflow_run whose
// pull_requests[] is empty are in different concurrency groups. So a run reads the pull request again just
// before it posts, and posts nothing when what it judged changed. Whatever changes it starts a run, and that
// run posts, or a later run of the same group that took its place in the queue: GitHub keeps only the newest
// waiting run of a group. So every run judges the pull request as it is now, a run of an old head included. A
// change that lands between the second read and the posts is not seen.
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
 * workflow_run event carries the run instead of a number; main() resolves it (resolveRun).
 * @param {Options} o @returns {{ repo: string, number: string, dryRun: boolean, run?: Record<string, any> } | null}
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
  // issue_comment: only a comment on a pull request is a review event.
  if (isDict(event.issue) && isDict(event.issue.pull_request)) return { repo, number: String(event.issue.number), dryRun };
  return null;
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
  const view = () => {
    const read = JSON.parse(run(exec, 'gh', ['pr', 'view', t.number, '--repo', repo, '--json',
      'headRefOid,headRefName,baseRefName,isCrossRepository,state,comments']));
    if (!isDict(read)) throw new Error('the pull request view is not an object');
    return read;
  };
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
  if (!t.dryRun && judged(view()) !== judged(pr)) {
    return { code: 1, lines: ['PR #' + t.number + ' changed while it was judged; nothing is posted, the run of that change judges it'] };
  }
  if (!t.dryRun) postStatuses(o.env, exec, repo, head, statuses);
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
