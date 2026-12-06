// The effectiveness report (#552, slice (a) of #531): a read-only, per-PR report from the tracker and git.
// It is a method script, not an mhw subcommand: the CLI only distributes (CLI native baseline PRD, principle
// 4; the decision is recorded on #552). Run it from a checkout or the npm package:
//
//   node method/scripts/effectiveness-report.js --repo=OWNER/REPO --since=YYYY-MM-DD --until=YYYY-MM-DD
//                                               [--git=DIR] [--ref=REF]
//
// It reads the repository's PRs merged in the window and its Issues closed in the window (plus every Issue a
// PR in the window references), and the history of REF in the clone DIR (default: the current directory and
// HEAD). It prints one JSON document on stdout, keys in a fixed order, and writes nothing anywhere: no tracker
// comment, no file. Every value is a number, an enum, a date or a URL into the repository's own tracker;
// no comment text is carried. Firewall interventions are never read or counted (ADR-0005).
//
// What it reads, and the provenance each metric names (the METRICS legend below):
//   gate and lens rounds   the column-0 reader of the sprint-retrospective skill (Review cost per PR, #138),
//                          ported here and held to the skill's jq by a parity fixture: a trusted author
//                          (OWNER, MEMBER, COLLABORATOR), a line opening with the envelope at column 0,
//                          outside a fenced block; a comment counts once and a gatekeeper line wins.
//   a round's literal      the line right after the envelope line, compared whole to a closed set; any other
//                          text there is OTHER. Prose further down the comment is never read, so a verdict
//                          that discusses REQUEST-CHANGES under APPROVE-AND-MERGE is not a reversal.
//   reversals              the gate rounds whose literal is REQUEST-CHANGES.
//   merge reverts          commits in REF's history whose message says "This reverts commit <merge commit>";
//                          null when the merge commit is not in that history (unknown, never a false 0).
//   reopened Issues        the Issue's own "reopened" events, read from the tracker's event list.
//   owner authorizations   `authorization: <URL>` lines at column 0 of the gate rounds; only a URL to a
//                          comment on this repository's Issues or PRs is kept, any other is counted.
//   usage                  the worklog skill's events (<!-- worklog-event:v1 --> and a json fence) on the
//                          Issues a PR references, from trusted authors, summed; coverage is complete, partial
//                          or none, never a silent 0.
// Which Issues a PR references: the quality-assurance brief's anchored selector (Refs, closes, fixes or
// resolves #N at a line start, leading backtick, * or _ allowed) united with the forge's closing set.
//
// Exit codes: 0 the report was printed; 1 a listing reached its limit, so the set would be truncated and
// nothing is printed; 2 a usage error, or gh or git failed. node: modules only, plus src/lib/gh.js.
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { toolRunner } from '../../src/lib/gh.js';

export const SCHEMA = 'mhw-effectiveness-report:v1';
export const LIMIT = 1000;
export const GATE_ENVELOPE = '<!-- gatekeeper-verdict';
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
  reopened: { source: 'tracker-event', class: 'objective' },
  owner_authorization_urls: { source: 'owner-comment', class: 'human' },
  owner_authorization_unrecognised: { source: 'owner-comment', class: 'human' },
  usage: { source: 'worklog-usage', class: 'self-reported' },
});

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/;
const REPO = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const FENCE = /^ {0,3}(```|~~~)/;
const REFERENCE = /^[`*_]*(?:refs?|close[sd]?|fix(?:e[sd])?|resolve[sd]?) #([0-9]+)/gim;
const REVERT = /This reverts commit ([0-9a-f]{40})/g;
const ISSUE_STATES = Object.freeze(['OPEN', 'CLOSED']);
const STATE_REASONS = Object.freeze(['COMPLETED', 'NOT_PLANNED', 'REOPENED', 'DUPLICATE']);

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
 * The lines from the envelope line on, each with only a CRLF's CR removed.
 * @param {string} body @param {number} at
 */
const linesFrom = (body, at) => body.split('\n').slice(at).map((l) => (l.endsWith('\r') ? l.slice(0, -1) : l));

/**
 * One comment as a round: a gate round, a lens round, or null. A gatekeeper line wins.
 * @param {unknown} comment
 * @returns {null | { kind: 'gate' | 'lens', at: number, lines: string[] }}
 */
export function round(comment) {
  if (!trusted(comment)) return null;
  const body = bodyOf(comment);
  const gate = envelopeLine(body, GATE_ENVELOPE);
  if (gate >= 0) return { kind: 'gate', at: gate, lines: linesFrom(body, gate) };
  const lens = envelopeLine(body, LENS_ENVELOPE);
  if (lens >= 0) return { kind: 'lens', at: lens, lines: linesFrom(body, lens) };
  return null;
}

/** The gate literal: the envelope's second line only, compared whole. @param {string[]} lines */
export const gateLiteral = (lines) => (GATE_LITERALS.includes(lines[1] ?? '') ? /** @type {string} */ (lines[1]) : 'OTHER');

/** The lens state: line 3 of the strict lens header (envelope, commit, state). @param {string[]} lines */
export const lensState = (lines) => ((lines[2] ?? '') === LENS_CLOSED ? 'CLOSED' : 'OPEN');

/**
 * `authorization:` lines at column 0, outside a fence, in one gate round's body.
 * @param {string} body @param {string} repo
 * @returns {{ urls: string[], unrecognised: number }}
 */
export function authorizations(body, repo) {
  const own = new RegExp('^https://github\\.com/' + repo.replace(/[.]/g, '\\.') + '/(?:issues|pull)/[1-9][0-9]*#issuecomment-[1-9][0-9]*$');
  /** @type {string[]} */
  const urls = [];
  let unrecognised = 0;
  let fenced = false;
  for (const raw of body.split('\n')) {
    const line = raw.endsWith('\r') ? raw.slice(0, -1) : raw;
    if (FENCE.test(line)) {
      fenced = !fenced;
      continue;
    }
    if (fenced || !line.startsWith('authorization:')) continue;
    const token = line.slice('authorization:'.length).trim().split(/\s/)[0] || '';
    if (own.test(token)) urls.push(token);
    else unrecognised++;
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
  /** @type {{ kind: string, t: number, lines: string[], body: string }[]} */
  const marks = [];
  for (const c of pr.comments || []) {
    const r = round(c);
    if (!r) continue;
    marks.push({ kind: r.kind, t: seconds(/** @type {any} */ (c).createdAt), lines: r.lines, body: bodyOf(c) });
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
  const literals = gates.map((g) => gateLiteral(g.lines));
  return {
    gate_rounds: gates.length,
    lens_rounds: lenses.length,
    gate_literals: literals,
    lens_states: lenses.map((l) => lensState(l.lines)),
    reversals: literals.filter((l) => l === 'REQUEST-CHANGES').length,
    ceiling_h: marks.length === 0 ? null : hours(marks[marks.length - 1].t - t0),
    gaps_h: times.slice(1).map((t, i) => hours(t - times[i])),
    owner_authorization_urls: [...new Set(urls)].sort(),
    owner_authorization_unrecognised: unrecognised,
  };
}

/**
 * The Issues a PR references: the anchored selector united with the forge's closing set.
 * @param {string} body @param {unknown[]} closing @param {number} self
 */
export function referencedIssues(body, closing, self) {
  const found = new Set();
  for (const m of (body || '').matchAll(REFERENCE)) found.add(Number(m[1]));
  for (const c of closing || []) if (isDict(c) && Number.isInteger(c.number)) found.add(c.number);
  found.delete(self);
  return [...found].sort((a, b) => a - b);
}

/** @param {unknown} v */
const count = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null);

/**
 * The worklog usage records on one Issue's comments, from trusted authors.
 * @param {unknown[]} comments
 * @returns {Record<string, any>[]}
 */
export function usageRecords(comments) {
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
      if (isDict(event) && isDict(event.usage)) out.push(event.usage);
    }
  }
  return out;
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
    const v = records.map((u) => count(u[k])).filter((x) => x !== null);
    return v.length ? /** @type {number[]} */ (v).reduce((a, b) => a + b, 0) : null;
  };
  let coverage = 'complete';
  if (records.length === 0) coverage = 'none';
  else if (perIssue.some((r) => !r || r.length === 0) || native.length !== records.length) coverage = 'partial';
  return {
    records: records.length,
    native: native.length,
    tokens_input: sum('tokens_input'),
    tokens_output: sum('tokens_output'),
    credits: sum('credits'),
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
    if (!/^[0-9a-f]{40}$/.test(sha || '')) continue;
    commits.add(sha);
    for (const m of (message || '').matchAll(REVERT)) reverted.set(m[1], (reverted.get(m[1]) || 0) + 1);
  }
  return { commits, reverted };
}

/** @param {unknown} v @param {readonly string[]} set */
const oneOf = (v, set) => (v === null || v === undefined ? null : set.includes(String(v)) ? String(v) : 'OTHER');
/** @param {unknown} v */
const stamp = (v) => (typeof v === 'string' && TIMESTAMP.test(v) ? v : null);

/**
 * Parse --repo, --since, --until, --git and --ref, in the spaced and the attached form.
 * @param {string[]} argv @param {string} cwd
 */
export function parseArgs(argv, cwd) {
  /** @type {Record<string, string>} */
  const o = { git: cwd, ref: 'HEAD' };
  const names = ['repo', 'since', 'until', 'git', 'ref'];
  for (let i = 0; i < argv.length; i++) {
    const m = /^--([a-z]+)(?:=([\s\S]*))?$/.exec(argv[i]);
    if (!m || !names.includes(m[1])) throw new UsageError('unknown argument: ' + argv[i]);
    let value = m[2];
    if (value === undefined) {
      if (i + 1 >= argv.length) throw new UsageError('--' + m[1] + ' needs a value');
      value = argv[++i];
    }
    o[m[1]] = value;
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
 */

/** @param {Runner} run @param {string} tool @param {string[]} args */
function call(run, tool, args) {
  const r = run(tool, args);
  if (r.error || r.code !== 0) throw new ToolError(tool + ' ' + args.slice(0, 2).join(' ') + ' failed' + (r.error ? ': ' + r.error.message : ' (exit ' + r.code + ')'));
  return r.stdout;
}
/** @param {Runner} run @param {string[]} args */
const ghJson = (run, args) => {
  const text = call(run, 'gh', args);
  try {
    return JSON.parse(text);
  } catch {
    throw new ToolError('gh ' + args.slice(0, 2).join(' ') + ' did not print JSON');
  }
};

/** Numbers from a listing, refusing a truncated one. @param {unknown} list @param {string} what */
function numbers(list, what) {
  if (!Array.isArray(list)) throw new ToolError(what + ' did not print a list');
  if (list.length >= LIMIT) throw new Truncated(what + ' reached its limit of ' + LIMIT + '; narrow the window');
  return list.map((x) => (isDict(x) ? x.number : null)).filter((n) => Number.isInteger(n) && n > 0).sort((a, b) => a - b);
}

/**
 * The report. Read-only: every call is a read.
 * @param {{ repo: string, since: string, until: string, git: string, ref: string }} o @param {Runner} run
 */
export function report(o, run) {
  const window = o.since + '..' + o.until;
  const head = call(run, 'git', ['-C', o.git, 'rev-parse', '--verify', o.ref + '^{commit}']).trim();
  if (!/^[0-9a-f]{40}$/.test(head)) throw new ToolError('git rev-parse did not name a commit');
  const history = revertMap(call(run, 'git', ['-C', o.git, 'log', '--format=%H%x00%B%x1e', head]));

  const prNumbers = numbers(ghJson(run, ['pr', 'list', '--repo', o.repo, '--state', 'merged', '--search', 'merged:' + window,
    '--limit', String(LIMIT), '--json', 'number']), 'gh pr list');
  const closedNumbers = numbers(ghJson(run, ['issue', 'list', '--repo', o.repo, '--state', 'closed', '--search', 'closed:' + window,
    '--limit', String(LIMIT), '--json', 'number']), 'gh issue list');

  const prs = prNumbers.map((n) => {
    const pr = ghJson(run, ['pr', 'view', String(n), '--repo', o.repo, '--json',
      'number,createdAt,mergedAt,mergeCommit,body,closingIssuesReferences,comments']);
    if (!isDict(pr) || !stamp(pr.createdAt)) throw new ToolError('gh pr view ' + n + ' did not print a pull request');
    const merge = isDict(pr.mergeCommit) && /^[0-9a-f]{40}$/.test(pr.mergeCommit.oid || '') ? pr.mergeCommit.oid : null;
    return { n, pr, merge, issues: referencedIssues(typeof pr.body === 'string' ? pr.body : '', pr.closingIssuesReferences, n) };
  });

  const issueSet = new Set(closedNumbers);
  for (const p of prs) for (const i of p.issues) issueSet.add(i);
  const closed = new Set(closedNumbers);
  /** @type {Map<number, { readable: boolean, entry: Record<string, any>, records: Record<string, any>[] | null, reopened: number | null }>} */
  const issues = new Map();
  for (const n of [...issueSet].sort((a, b) => a - b)) {
    const url = 'https://github.com/' + o.repo + '/issues/' + n;
    const view = run('gh', ['issue', 'view', String(n), '--repo', o.repo, '--json', 'number,state,stateReason,closedAt,comments']);
    let data = null;
    if (!view.error && view.code === 0) {
      try {
        data = JSON.parse(view.stdout);
      } catch {
        data = null;
      }
    }
    if (!isDict(data)) {
      // A number a PR references that is not a readable Issue (a PR, a deleted Issue): unknown, never 0.
      if (closed.has(n)) throw new ToolError('gh issue view ' + n + ' failed');
      issues.set(n, { readable: false, records: null, reopened: null,
        entry: { number: n, url, readable: false, closed_in_window: false, state: null, state_reason: null, closed_at: null } });
      continue;
    }
    const pages = call(run, 'gh', ['api', 'repos/' + o.repo + '/issues/' + n + '/events', '--paginate', '--jq',
      '[.[] | select(.event == "reopened")] | length']);
    const reopened = pages.split('\n').filter((l) => l.trim() !== '').reduce((a, l) => {
      const v = Number(l.trim());
      if (!Number.isInteger(v) || v < 0) throw new ToolError('gh api issue events did not print a count');
      return a + v;
    }, 0);
    issues.set(n, { readable: true, records: usageRecords(Array.isArray(data.comments) ? data.comments : []), reopened,
      entry: { number: n, url, readable: true, closed_in_window: closed.has(n), state: oneOf(data.state, ISSUE_STATES),
        state_reason: oneOf(data.stateReason, STATE_REASONS), closed_at: stamp(data.closedAt) } });
  }

  return {
    schema: SCHEMA,
    repo: o.repo,
    window: { since: o.since, until: o.until },
    git: { commit: head },
    metrics: METRICS,
    not_counted: NOT_COUNTED,
    pull_requests: prs.map(({ n, pr, merge, issues: refs }) => {
      const linked = refs.map((i) => /** @type {any} */ (issues.get(i)));
      const review = reviewFigures({ createdAt: pr.createdAt, comments: Array.isArray(pr.comments) ? pr.comments : [] }, o.repo);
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
          merge_reverts: merge && history.commits.has(merge) ? history.reverted.get(merge) || 0 : null,
          reopened: linked.some((i) => i.reopened === null) ? null : linked.reduce((a, i) => a + i.reopened, 0),
          owner_authorization_urls: review.owner_authorization_urls,
          owner_authorization_unrecognised: review.owner_authorization_unrecognised,
          usage: usageSum(linked.map((i) => i.records)),
        },
      };
    }),
    issues: [...issues.values()].map((i) => ({
      ...i.entry,
      metrics: { reopened: i.reopened, usage: usageSum([i.records]) },
    })),
  };
}

export const USAGE = 'usage: node method/scripts/effectiveness-report.js --repo=OWNER/REPO --since=YYYY-MM-DD --until=YYYY-MM-DD [--git=DIR] [--ref=REF]';

/**
 * @param {string[]} argv @param {Record<string, string | undefined>} env
 * @param {{ cwd?: string, run?: Runner, write?: (s: string) => void, error?: (s: string) => void }} [io]
 * @returns {number}
 */
export function main(argv, env, io = {}) {
  const write = io.write || ((s) => process.stdout.write(s));
  const error = io.error || ((s) => process.stderr.write(s));
  if (argv.length === 1 && ['-h', '--help'].includes(argv[0])) {
    write(USAGE + '\n');
    return 0;
  }
  try {
    const o = parseArgs(argv, io.cwd || process.cwd());
    const run = io.run || toolRunner(o.git, env, process.platform);
    write(JSON.stringify(report(o, run), null, 2) + '\n');
    return 0;
  } catch (e) {
    const err = /** @type {Error} */ (e);
    if (err instanceof UsageError) {
      error('effectiveness-report: ' + err.message + '\n' + USAGE + '\n');
      return 2;
    }
    error('effectiveness-report: ' + err.message + '\n');
    return err instanceof Truncated ? 1 : 2;
  }
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  process.exitCode = main(process.argv.slice(2), process.env);
}
