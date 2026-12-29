// The effectiveness report (#552, slice (a) of #531): a read-only, per-PR report from the tracker and git.
// It is a method script, not a phw subcommand: the CLI only distributes (CLI native baseline PRD, principle
// 4; the decision is recorded on #552). Run it from a checkout or the npm package:
//
//   node method/scripts/effectiveness-report.js --repo=OWNER/REPO --since=YYYY-MM-DD --until=YYYY-MM-DD
//                                               [--git=DIR] [--ref=REF]
//
// It reads the repository's PRs merged in the window and its Issues closed in the window (plus every Issue a
// PR in the window references), and the history of REF in the clone DIR (default: the current directory and
// HEAD). It prints one JSON document on stdout, keys in a fixed order, and writes nothing anywhere: no tracker
// comment, no file. Its only calls are `gh api <endpoint> -X GET`, a read by its method, `git rev-parse` and `git log`:
// a cloud session refuses `gh issue` and `gh pr`. No comment or body text is carried: every
// value is a number, a boolean, null, an enum or a fixed identifier (the schema id, the legend's source and
// class words, a literal or state), a date, a 40-character commit SHA, the repository's OWNER/REPO, or a URL
// into that repository's own tracker. Firewall interventions are never read or counted (ADR-0005).
//
// What it reads, and the provenance each metric names (the METRICS legend below):
//   gate and lens rounds   the column-0 reader of the sprint-retrospective skill (Review cost per PR, #138),
//                          ported here; a parity fixture compares its figures with the skill's jq: a trusted
//                          author (OWNER, MEMBER, COLLABORATOR), a line opening with the envelope at column 0,
//                          outside a fenced block; a comment counts once and a gatekeeper line wins.
//   a round's literal      read from lines 1 to 3 of the strict header of .github/scripts/review-status.js
//                          only (line 4, `owner-check:`, is not required: verdicts before #134 lack it): the gate
//                          envelope `<!-- gatekeeper-verdict: quality-assurance -->` as the comment's FIRST
//                          line, then the literal on line 2 and `head: <SHA>` on line 3. The literal is
//                          compared whole to a closed set (anything else is OTHER); a round without that
//                          header is MALFORMED. Prose below the header is never read, so a verdict that
//                          discusses REQUEST-CHANGES under APPROVE-AND-MERGE is not a reversal.
//   a lens round's state   the strict lens header: the envelope as the first line, `commit: <SHA>` on line 2,
//                          and line 3 exactly `the lens is CLOSED` (CLOSED) or anything else (OPEN);
//                          MALFORMED when lines 1 and 2 are not that header.
//   reversals              the gate rounds whose literal is REQUEST-CHANGES.
//   merge reverts          commits in REF's history whose message says "This reverts commit <merge commit>";
//                          null when the merge commit is not in that history (unknown, never a false 0).
//   reopened Issues        null, with reopened_source "unavailable": a reopen is visible only in the Issue's
//                          event timeline, which is not read. Unknown, never a false 0.
//   owner authorizations   `authorization: <URL>` lines at column 0 of the gate rounds; only a URL to a
//                          comment on this repository's Issues or PRs is kept, any other is counted.
//   usage                  list_price_usd_estimate is list price, not money spent, summed over the estimate_records
//                          records that carry it. From the worklog skill's events (<!-- worklog-event:v1 --> and a json fence) on the
//                          Issues a PR references, from trusted authors, summed; coverage is complete, partial
//                          or none, never a silent 0.
// .github/scripts/review-status.js imports its readers (references, comments, worklog events) for review/issue.
//
// Which Issues a PR references: the github skill's anchored selector (Refs, closes, fixes or
// resolves #N at a line start, leading backtick, * or _ allowed). An Issue linked to a PR by hand on the forge is
// not seen.
//
// Exit codes: 0 the report was printed; 1 a listing reached its limit, so the set would be truncated and
// nothing is printed; 2 a usage error, or gh or git failed. node: modules only, plus src/lib/gh.js.
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { toolRunner } from '../../src/lib/gh.js';

export const SCHEMA = 'mhw-effectiveness-report:v1';
/** The most entries a listing may hold: 100 pages. */
export const LIMIT = 10000;
export const GATE_ENVELOPE = '<!-- gatekeeper-verdict';
export const GATE_HEADER = '<!-- gatekeeper-verdict: quality-assurance -->';
export const LENS_ENVELOPE = '<!-- harness-lead-verdict';
export const WORKLOG_MARKER = '<!-- worklog-event:v1 -->';
export const TRUSTED = Object.freeze(['OWNER', 'MEMBER', 'COLLABORATOR']);
export const GATE_LITERALS = Object.freeze([
  'APPROVE-AND-MERGE', 'APPROVE-PENDING-HUMAN', 'APPROVE-EXECUTOR-BLOCKED', 'REQUEST-CHANGES', 'APPROVE-AND-MERGE-BOUNDARY',
]);
export const LENS_CLOSED = 'the lens is CLOSED';
export const NOT_COUNTED = Object.freeze(['firewall_interventions']);

/** Where each metric comes from: the source and its class (#531, scenario 5). */
export const METRICS = Object.freeze({
  gate_rounds: { source: 'gate-marker', class: 'model-cross-context' },
  lens_rounds: { source: 'lens-marker', class: 'model-cross-context' },
  gate_literals: { source: 'gate-marker', class: 'model-cross-context' },
  lens_states: { source: 'lens-marker', class: 'model-cross-context' },
  reversals: { source: 'gate-marker', class: 'model-cross-context' },
  ceiling_h: { source: 'gate-or-lens-marker', class: 'model-cross-context' },
  gaps_h: { source: 'gate-or-lens-marker', class: 'model-cross-context' },
  merge_reverts: { source: 'git', class: 'objective' },
  reopened: { source: 'unavailable', class: 'objective' },
  reopened_source: { source: 'unavailable', class: 'objective' },
  owner_authorization_urls: { source: 'owner-comment', class: 'human' },
  owner_authorization_unrecognised: { source: 'owner-comment', class: 'human' },
  usage: { source: 'worklog-usage', class: 'self-reported' },
});

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/;
const REPO = /^[\w.-]+\/[\w.-]+$/;
const SHA = /^[0-9a-f]{40}$/;
const FENCE = /^ {0,3}(```|~~~)/;
const REFERENCE = /^[`*_]*(?:refs?|close[sd]?|fix(?:e[sd])?|resolve[sd]?) #(\d+)/gim;
const REVERT = /This reverts commit ([0-9a-f]{40})/g;
const HEAD_LINE = /^head: [0-9a-f]{40}$/;
const COMMIT_LINE = /^commit: [0-9a-f]{40}$/;
const LENS_HEADER = /^<!-- harness-lead-verdict: (?:(?!-->)[^\n])* -->$/;
const ISSUE_STATES = Object.freeze(['OPEN', 'CLOSED']);
const STATE_REASONS = Object.freeze(['COMPLETED', 'NOT_PLANNED', 'REOPENED', 'DUPLICATE']);
const ARG_NAMES = new Set(['repo', 'since', 'until', 'git', 'ref']);

export class UsageError extends Error {}
export class ToolError extends Error {}
export class Truncated extends Error {}

/** @param {unknown} v @returns {v is Record<string, any>} */
const isDict = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
/** @param {unknown} c */
export const trusted = (c) => isDict(c) && TRUSTED.includes(c.authorAssociation);
/** @param {unknown} c */
const bodyOf = (c) => (isDict(c) && typeof c.body === 'string' ? c.body : '');
/** jq's round: half away from zero. @param {number} x */
const jqRound = (x) => Math.sign(x) * Math.round(Math.abs(x));
/** Seconds since the epoch, as jq's fromdateiso8601 reads them. @param {string} t */
const seconds = (t) => Math.floor(Date.parse(t) / 1000);
/** Hours rounded to two decimals, as the skill's reader rounds them. @param {number} s */
const hours = (s) => jqRound(s / 36) / 100;
/** Code-unit order, so the output never depends on a locale. @param {string} a @param {string} b */
export const byCodeUnit = (a, b) => (a < b ? -1 : Number(a > b));
/** @param {string} l */
const noCR = (l) => (l.endsWith('\r') ? l.slice(0, -1) : l);

/**
 * The index of the first line opening with envelope at column 0, outside a fenced block, or -1. The column-0
 * reader of the sprint-retrospective skill (its jq def `marker`), without the author test.
 * @param {string} body @param {string} envelope
 */
export function envelopeLine(body, envelope) {
  const lines = body.split('\n');
  let fenced = false;
  for (let i = 0; i < lines.length; i++) {
    if (FENCE.test(lines[i])) fenced = !fenced;
    else if (!fenced && lines[i].startsWith(envelope)) return i;
  }
  return -1;
}

/**
 * One comment as a round: a gate round, a lens round, or null. A gatekeeper line wins.
 * @param {unknown} comment
 * @returns {null | { kind: 'gate' | 'lens', header: string[] }}
 */
export function round(comment) {
  if (!trusted(comment)) return null;
  const body = bodyOf(comment);
  const header = body.split('\n').slice(0, 3).map(noCR);
  if (envelopeLine(body, GATE_ENVELOPE) >= 0) return { kind: 'gate', header };
  if (envelopeLine(body, LENS_ENVELOPE) >= 0) return { kind: 'lens', header };
  return null;
}

/**
 * The gate literal, from the strict header only: the envelope as line 1, the literal on line 2, head on line 3.
 * @param {string[]} header
 */
export function gateLiteral(header) {
  if (header[0] !== GATE_HEADER || !HEAD_LINE.test(header[2] ?? '')) return 'MALFORMED';
  const literal = header[1] ?? '';
  return GATE_LITERALS.includes(literal) ? literal : 'OTHER';
}

/**
 * The lens state, from the strict header only: the envelope as line 1, commit on line 2, the state on line 3.
 * @param {string[]} header
 */
export function lensState(header) {
  if (!LENS_HEADER.test(header[0] ?? '') || !COMMIT_LINE.test(header[1] ?? '')) return 'MALFORMED';
  return header[2] === LENS_CLOSED ? 'CLOSED' : 'OPEN';
}

/**
 * What the newest trusted gate verdict before the merge says of the merged head: null when it approves it,
 * 'not-readable' when it leaves the merge to the owner (who merged cannot be read) or approves an earlier head, else what happened.
 * @param {{ body: any, createdAt: string, authorAssociation: any }[]} list @param {string} head @param {number} merged
 */
export function gateAtMerge(list, head, merged) {
  const verdicts = list.filter((c) => trusted(c) && typeof c.body === 'string' && c.body.startsWith(GATE_ENVELOPE)
    && Date.parse(c.createdAt) <= merged);
  const newest = verdicts.at(-1);
  if (!newest) return 'no-verdict';
  const header = newest.body.split('\n').slice(0, 3).map((/** @type {string} */ l) => l.replace(/\r$/, ''));
  const literal = gateLiteral(header);
  if (literal === 'MALFORMED' || literal === 'OTHER') return 'malformed-verdict';
  if (header[2] !== 'head: ' + head) {
    // It may have counted at the merged head because only the base moved, which takes the clone's history to tell.
    return literal === 'APPROVE-AND-MERGE' ? 'not-readable' : 'verdict-for-another-head';
  }
  if (literal === 'APPROVE-AND-MERGE') return null;
  if (literal === 'APPROVE-PENDING-HUMAN' || literal === 'APPROVE-EXECUTOR-BLOCKED') return 'not-readable';
  return literal === 'REQUEST-CHANGES' ? 'request-changes' : 'retired-verdict';
}

/**
 * `authorization:` lines at column 0, outside a fence, in one gate round's body.
 * @param {string} body @param {string} repo
 * @returns {{ urls: string[], unrecognised: number }}
 */
export function authorizations(body, repo) {
  const prefix = 'https://github.com/' + repo + '/';
  const tail = /^(?:issues|pull)\/[1-9]\d*#issuecomment-[1-9]\d*$/;
  /** @type {string[]} */
  const urls = [];
  let unrecognised = 0;
  let fenced = false;
  for (const raw of body.split('\n')) {
    const line = noCR(raw);
    if (FENCE.test(line)) {
      fenced = !fenced;
    } else if (!fenced && line.startsWith('authorization:')) {
      const token = line.slice('authorization:'.length).trim().split(/\s/)[0] || '';
      if (token.startsWith(prefix) && tail.test(token.slice(prefix.length))) urls.push(token);
      else unrecognised++;
    }
  }
  return { urls, unrecognised };
}

/**
 * The review figures of one PR from its comments: the retrospective reader's four, plus literals, states,
 * reversals and owner authorizations.
 * @param {{ createdAt: string, comments: unknown[] }} pr @param {string} repo
 */
export function reviewFigures(pr, repo) {
  const t0 = seconds(pr.createdAt);
  /** @type {{ kind: string, t: number, header: string[], body: string }[]} */
  const marks = [];
  for (const c of pr.comments || []) {
    const r = round(c);
    if (r) marks.push({ kind: r.kind, t: seconds(/** @type {any} */ (c).createdAt), header: r.header, body: bodyOf(c) });
  }
  const gates = marks.filter((m) => m.kind === 'gate');
  const lenses = marks.filter((m) => m.kind === 'lens');
  const times = [t0, ...marks.map((m) => m.t)];
  /** @type {string[]} */
  const urls = [];
  let unrecognised = 0;
  for (const g of gates) {
    const a = authorizations(g.body, repo);
    urls.push(...a.urls);
    unrecognised += a.unrecognised;
  }
  const literals = gates.map((g) => gateLiteral(g.header));
  const last = marks.at(-1);
  return {
    gate_rounds: gates.length,
    lens_rounds: lenses.length,
    gate_literals: literals,
    lens_states: lenses.map((l) => lensState(l.header)),
    reversals: literals.filter((l) => l === 'REQUEST-CHANGES').length,
    ceiling_h: last ? hours(last.t - t0) : null,
    gaps_h: times.slice(1).map((t, i) => hours(t - times[i])),
    owner_authorization_urls: [...new Set(urls)].sort(byCodeUnit),
    owner_authorization_unrecognised: unrecognised,
  };
}

/** The Issues that a PR's body references, without the PR itself. @param {string} body @param {number} self */
export function referencedIssues(body, self) {
  const found = new Set([...(body || '').matchAll(REFERENCE)].map((m) => Number(m[1])));
  found.delete(self);
  return [...found].sort((a, b) => a - b);
}

/** @param {unknown} v */
const count = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null);

/**
 * The whole worklog events on one Issue's comments, from trusted authors.
 * @param {unknown[]} comments
 * @returns {Record<string, any>[]}
 */
export function worklogEvents(comments) {
  const re = /<!-- worklog-event:v1 -->\s*`{3}json\s*(\{[\s\S]*?\})\s*`{3}/g;
  /** @type {Record<string, any>[]} */
  const out = [];
  for (const c of comments || []) {
    if (!trusted(c)) continue;
    for (const m of bodyOf(c).matchAll(re)) {
      let event;
      try {
        event = JSON.parse(m[1]);
      } catch {
        continue;
      }
      if (isDict(event)) out.push(event);
    }
  }
  return out;
}

/**
 * The worklog usage records on one Issue's comments, from trusted authors.
 * @param {unknown[]} comments
 * @returns {Record<string, any>[]}
 */
export function usageRecords(comments) {
  return worklogEvents(comments).map((e) => e.usage).filter(isDict);
}

/**
 * The summed usage over a set of Issues' records, with its coverage. `perIssue` holds each Issue's records,
 * or null for an Issue that could not be read.
 * @param {(Record<string, any>[] | null)[]} perIssue
 */
export function usageSum(perIssue) {
  const records = perIssue.flatMap((r) => r || []);
  const native = records.filter((u) => u.usage_provenance === 'native');
  /** @param {string} k */
  const sum = (k) => {
    const v = /** @type {number[]} */ (records.map((u) => count(u[k])).filter((x) => x !== null));
    return v.length ? v.reduce((a, b) => a + b, 0) : null;
  };
  let coverage = 'complete';
  if (records.length === 0) coverage = 'none';
  else if (perIssue.some((r) => !r || r.length === 0) || native.length !== records.length) coverage = 'partial';
  const usd = sum('list_price_usd_estimate');
  return {
    records: records.length,
    native: native.length,
    tokens_input: sum('tokens_input'),
    tokens_output: sum('tokens_output'),
    credits: sum('credits'),
    // List price, not money spent; rounded so that adding fractions of a dollar leaves no binary tail.
    list_price_usd_estimate: usd === null ? null : Math.round(usd * 1e6) / 1e6,
    estimate_records: records.filter((u) => count(u.list_price_usd_estimate) !== null).length,
    coverage,
  };
}

/**
 * From `git log --format=%H%x00%B%x1e`: every commit in the history, and each reverted commit's reverters.
 * @param {string} log
 */
export function revertMap(log) {
  const commits = new Set();
  /** @type {Map<string, number>} */
  const reverted = new Map();
  for (const record of log.split('\x1e')) {
    const [sha, message] = record.replace(/^\n/, '').split('\x00');
    if (!SHA.test(sha || '')) continue;
    commits.add(sha);
    for (const m of (message || '').matchAll(REVERT)) reverted.set(m[1], (reverted.get(m[1]) || 0) + 1);
  }
  return { commits, reverted };
}

/** @param {unknown} v @param {readonly string[]} set */
function oneOf(v, set) {
  if (typeof v !== 'string') return null;
  return set.includes(v) ? v : 'OTHER';
}
/** @param {unknown} v */
const upper = (v) => (typeof v === 'string' ? v.toUpperCase() : v);
/** @param {unknown} v */
const stamp = (v) => (typeof v === 'string' && TIMESTAMP.test(v) ? v : null);

/**
 * Parse --repo, --since, --until, --git and --ref, in the spaced and the attached form.
 * @param {string[]} argv @param {string} cwd
 */
export function parseArgs(argv, cwd) {
  /** @type {Record<string, string>} */
  const o = { git: cwd, ref: 'HEAD' };
  for (let i = 0; i < argv.length; i++) {
    const m = /^--([a-z]+)(=[\s\S]*)?$/.exec(argv[i]);
    if (!m || !ARG_NAMES.has(m[1])) throw new UsageError('unknown argument: ' + argv[i]);
    if (m[2]) {
      o[m[1]] = m[2].slice(1);
    } else {
      if (i + 1 >= argv.length) throw new UsageError('--' + m[1] + ' needs a value');
      o[m[1]] = argv[++i];
    }
  }
  if (!REPO.test(o.repo || '')) throw new UsageError('--repo=OWNER/REPO is required');
  for (const k of ['since', 'until']) {
    if (!DATE.test(o[k] || '') || Number.isNaN(Date.parse(o[k] + 'T00:00:00Z'))) throw new UsageError('--' + k + '=YYYY-MM-DD is required');
  }
  if (o.since > o.until) throw new UsageError('--since is after --until');
  if (!o.ref || o.ref.startsWith('-')) throw new UsageError('--ref names a revision');
  return { repo: o.repo, since: o.since, until: o.until, git: path.resolve(cwd, o.git), ref: o.ref };
}

/**
 * @typedef {{ code: number, stdout: string, stderr: string, error?: Error }} ToolResult
 * @typedef {(tool: string, args: string[]) => ToolResult} Runner
 * @typedef {{ repo: string, since: string, until: string, git: string, ref: string }} Options
 */

/** @param {Runner} run @param {string} tool @param {string[]} args */
function call(run, tool, args) {
  const r = run(tool, args);
  if (r.error || r.code !== 0) throw new ToolError(tool + ' ' + args.slice(0, 2).join(' ') + ' failed' + (r.error ? ': ' + r.error.message : ' (exit ' + r.code + ')'));
  return r.stdout;
}
/** One read. @param {Runner} run @param {string} endpoint @param {string[]} [fields] @returns {any} */
export function get(run, endpoint, fields = []) {
  const text = call(run, 'gh', ['api', endpoint, '-X', 'GET', ...fields.flatMap((f) => ['-f', f])]);
  try {
    return JSON.parse(text);
  } catch {
    throw new ToolError('gh api ' + endpoint + ' did not print JSON');
  }
}

/** Every entry of a listing, or an error, never a part. @param {Runner} run @param {string} endpoint @param {string[]} [fields] */
export function pages(run, endpoint, fields = []) {
  /** @type {Record<string, any>[]} */
  const all = [];
  for (let page = 1; ; page++) {
    const list = get(run, endpoint, [...fields, 'per_page=100', 'page=' + page]);
    if (!Array.isArray(list) || !list.every(isDict)) throw new ToolError('gh api ' + endpoint + ' did not print a list');
    all.push(...list);
    if (list.length < 100) return all;
    if (all.length >= LIMIT) throw new Truncated('gh api ' + endpoint + ' reached its limit of ' + LIMIT + '; start the window later');
  }
}

/** The comments of an Issue or a PR. @param {Options} o @param {Runner} run @param {number} n */
export const comments = (o, run, n) => pages(run, 'repos/' + o.repo + '/issues/' + n + '/comments')
  .map((c) => ({ body: c.body, createdAt: c.created_at, authorAssociation: c.author_association }));

/** The history of REF: its commit, and the reverts in it. @param {Options} o @param {Runner} run */
function readHistory(o, run) {
  const head = call(run, 'git', ['-C', o.git, 'rev-parse', '--verify', o.ref + '^{commit}']).trim();
  if (!SHA.test(head)) throw new ToolError('git rev-parse did not name a commit');
  return { head, ...revertMap(call(run, 'git', ['-C', o.git, 'log', '--format=%H%x00%B%x1e', head])) };
}

/** One merged PR. @param {Options} o @param {Runner} run @param {number} n */
function readPr(o, run, n) {
  const d = get(run, 'repos/' + o.repo + '/pulls/' + n);
  if (!isDict(d) || !stamp(d.created_at)) throw new ToolError('gh api did not print pull request ' + n);
  const merge = SHA.test(d.merge_commit_sha || '') ? String(d.merge_commit_sha) : null;
  const pr = { createdAt: d.created_at, mergedAt: d.merged_at, comments: comments(o, run, n) };
  return { n, pr, merge, issues: referencedIssues(typeof d.body === 'string' ? d.body : '', n) };
}

/**
 * One Issue. A number a PR references that is not a readable Issue (a PR, a deleted Issue) is unreadable:
 * unknown, never 0. An Issue closed in the window that cannot be read stops the report.
 * @param {Options} o @param {Runner} run @param {number} n @param {boolean} inWindow
 */
function readIssue(o, run, n, inWindow) {
  const url = 'https://github.com/' + o.repo + '/issues/' + n;
  let data = null;
  try {
    data = get(run, 'repos/' + o.repo + '/issues/' + n);
  } catch (e) {
    if (!(e instanceof ToolError)) throw e;
  }
  if (!isDict(data) || data.pull_request) {
    if (inWindow) throw new ToolError('issue ' + n + ' could not be read');
    return { records: null,
      entry: { number: n, url, readable: false, closed_in_window: false, state: null, state_reason: null, closed_at: null } };
  }
  return { records: usageRecords(comments(o, run, n)),
    entry: { number: n, url, readable: true, closed_in_window: inWindow, state: oneOf(upper(data.state), ISSUE_STATES),
      state_reason: oneOf(upper(data.state_reason), STATE_REASONS), closed_at: stamp(data.closed_at) } };
}

/**
 * The report. Read-only: every call is a read.
 * @param {Options} o @param {Runner} run
 */
export function report(o, run) {
  const history = readHistory(o, run);
  // Whatever closed in the window was updated since its first day. The listing holds Issues and PRs together.
  const listed = pages(run, 'repos/' + o.repo + '/issues', ['state=closed', 'since=' + o.since + 'T00:00:00Z', 'sort=created', 'direction=asc']);
  const inside = (/** @type {unknown} */ at) => stamp(at) !== null && String(at).slice(0, 10) >= o.since && String(at).slice(0, 10) <= o.until;
  const numbers = (/** @type {Record<string, any>[]} */ list) => [...new Set(list.map((x) => Number(x.number)))].sort((a, b) => a - b);
  const prNumbers = numbers(listed.filter((x) => isDict(x.pull_request) && inside(x.pull_request.merged_at)));
  const closed = new Set(numbers(listed.filter((x) => !x.pull_request && inside(x.closed_at))));
  const prs = prNumbers.map((n) => readPr(o, run, n));
  const issueSet = new Set(closed);
  for (const p of prs) for (const i of p.issues) issueSet.add(i);
  const issues = new Map([...issueSet].sort((a, b) => a - b).map((n) => [n, readIssue(o, run, n, closed.has(n))]));

  return {
    schema: SCHEMA,
    repo: o.repo,
    window: { since: o.since, until: o.until },
    git: { commit: history.head },
    metrics: METRICS,
    not_counted: NOT_COUNTED,
    pull_requests: prs.map(({ n, pr, merge, issues: refs }) => {
      const review = reviewFigures({ createdAt: pr.createdAt, comments: pr.comments }, o.repo);
      const reverts = merge && history.commits.has(merge) ? history.reverted.get(merge) || 0 : null;
      return {
        number: n,
        url: 'https://github.com/' + o.repo + '/pull/' + n,
        created_at: stamp(pr.createdAt),
        merged_at: stamp(pr.mergedAt),
        merge_commit: merge,
        issues: refs,
        metrics: {
          gate_rounds: review.gate_rounds,
          lens_rounds: review.lens_rounds,
          gate_literals: review.gate_literals,
          lens_states: review.lens_states,
          reversals: review.reversals,
          ceiling_h: review.ceiling_h,
          gaps_h: review.gaps_h,
          merge_reverts: reverts,
          reopened: null,
          reopened_source: 'unavailable',
          owner_authorization_urls: review.owner_authorization_urls,
          owner_authorization_unrecognised: review.owner_authorization_unrecognised,
          usage: usageSum(refs.map((i) => /** @type {any} */ (issues.get(i)).records)),
        },
      };
    }),
    issues: [...issues.values()].map((i) => ({
      ...i.entry,
      metrics: { reopened: null, reopened_source: 'unavailable', usage: usageSum([i.records]) },
    })),
  };
}

export const USAGE = [
  'usage: node method/scripts/effectiveness-report.js --repo=OWNER/REPO --since=YYYY-MM-DD --until=YYYY-MM-DD [--git=DIR] [--ref=REF]',
  '',
  'Prints one JSON document on stdout: per merged PR in the window, the gate and lens rounds, their literals and',
  'states, reversals, merge reverts in REF (default HEAD) of the clone DIR (default the current directory),',
  'owner authorization URLs and the summed worklog usage, each metric naming its provenance.',
  'Read-only: it runs gh api with -X GET, git rev-parse and git log, and writes',
  'nothing to the tracker or to a file. No comment or body text is printed.',
  'Exit codes: 0 printed; 1 a listing reached its limit of ' + LIMIT + ' (nothing printed; start the window later);',
  '2 a usage error, or gh or git failed.',
].join('\n');

/**
 * The command-line frame both effectiveness scripts share: --help, then body(), whose return is printed;
 * a UsageError prints the usage and exits 2, a Truncated listing exits 1, any other error exits 2.
 * @param {string[]} argv @param {string} name @param {string} usage
 * @param {{ write?: (s: string) => void, error?: (s: string) => void }} io @param {() => string} body
 * @returns {number}
 */
export function cli(argv, name, usage, io, body) {
  const write = io.write || ((s) => process.stdout.write(s));
  const error = io.error || ((s) => process.stderr.write(s));
  if (argv.length === 1 && ['-h', '--help'].includes(argv[0])) {
    write(usage + '\n');
    return 0;
  }
  try {
    write(body());
    return 0;
  } catch (e) {
    const err = /** @type {Error} */ (e);
    const tail = err instanceof UsageError ? '\n' + usage : '';
    error(name + ': ' + err.message + tail + '\n');
    return err instanceof Truncated ? 1 : 2;
  }
}

/**
 * @param {string[]} argv @param {Record<string, string | undefined>} env
 * @param {{ cwd?: string, run?: Runner, write?: (s: string) => void, error?: (s: string) => void }} [io]
 * @returns {number}
 */
export function main(argv, env, io = {}) {
  return cli(argv, 'effectiveness-report', USAGE, io, () => {
    const o = parseArgs(argv, io.cwd || process.cwd());
    const run = io.run || toolRunner(o.git, env, process.platform);
    return JSON.stringify(report(o, run), null, 2) + '\n';
  });
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  process.exitCode = main(process.argv.slice(2), process.env);
}
