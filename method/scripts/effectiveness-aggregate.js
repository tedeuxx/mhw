// The effectiveness aggregate (#555, slice (d) of #531): the report of effectiveness-report.js, reduced to
// one versioned file under docs/effectiveness/. The owner's ruling D2 on #531: raw signals stay on the
// tracker as the source; the aggregate is generated on demand into a repository file; no tracker comment is
// written. It is a method script, not an mhw subcommand: the CLI only distributes.
//
//   node method/scripts/effectiveness-aggregate.js --input=REPORT.json [--out=DIR]
//   node method/scripts/effectiveness-aggregate.js --repo=OWNER/REPO --since=YYYY-MM-DD --until=YYYY-MM-DD
//                                                  [--git=DIR] [--ref=REF] [--out=DIR]
//
// The first form reads a report already printed by effectiveness-report.js. The second runs that report in
// process, with the same read-only calls (gh pr list|view, gh issue list|view, git rev-parse, git log; never
// gh api). Either way it writes ONE file, DIR/<since>_<until>.json (DIR defaults to docs/effectiveness under
// the current directory), prints its path, and writes nothing to the tracker.
//
// What the file carries: counts, sums, medians and maxima; the closed enums of the report (verdict literals,
// lens states, Issue state reasons, usage coverage); the window's dates; the 40-character commit the history
// was read at; the repository's OWNER/REPO; and the provenance legend. No URL, no comment text and no author
// is carried: PRs and Issues are named by number. Every value is re-derived from a validated input field,
// never copied as a string, and an input that is not an effectiveness report is refused whole (exit 2), so
// free text in a malformed input cannot reach the file. No timestamp of the run is written, so a re-run over
// the same report is byte-identical. Firewall interventions are never counted (ADR-0005).
//
// Exit codes: 0 the file was written; 1 the report's listing reached its limit (nothing written); 2 a usage
// error, an input that is not a report, or gh, git or the file system failed. node: modules only, plus
// effectiveness-report.js.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { toolRunner } from '../../src/lib/gh.js';
import {
  SCHEMA as REPORT_SCHEMA, GATE_LITERALS, NOT_COUNTED, report, parseArgs as parseReportArgs, UsageError, Truncated,
} from './effectiveness-report.js';

export const SCHEMA = 'mhw-effectiveness-aggregate:v1';
export const LITERALS = Object.freeze([...GATE_LITERALS, 'OTHER', 'MALFORMED']);
export const LENS_STATES = Object.freeze(['CLOSED', 'OPEN', 'MALFORMED']);
export const STATE_REASONS = Object.freeze(['COMPLETED', 'NOT_PLANNED', 'REOPENED', 'DUPLICATE', 'OTHER', 'NONE']);
export const COVERAGE = Object.freeze(['complete', 'partial', 'none']);

/** Where each aggregate comes from: the report's source and class for the metrics it is built from. */
export const METRICS = Object.freeze({
  gate: { source: 'gate-marker', class: 'model-cross-context' },
  lens: { source: 'lens-marker', class: 'model-cross-context' },
  ceiling_h: { source: 'gate-or-lens-marker', class: 'model-cross-context' },
  merge_reverts: { source: 'git', class: 'objective' },
  reopened: { source: 'unavailable', class: 'objective' },
  owner_authorizations: { source: 'owner-comment', class: 'human' },
  usage: { source: 'worklog-usage', class: 'self-reported' },
  issues: { source: 'tracker-state', class: 'objective' },
});

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const REPO = /^[\w.-]+\/[\w.-]+$/;
const SHA = /^[0-9a-f]{40}$/;
const ARG_NAMES = new Set(['input', 'out', 'repo', 'since', 'until', 'git', 'ref']);

export class InputError extends Error {}

/** @param {unknown} v @returns {v is Record<string, any>} */
const isDict = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
/** @param {unknown} v */
const isCount = (v) => Number.isInteger(v) && /** @type {number} */ (v) >= 0;
/** @param {unknown} v */
const isNumber = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
/** @param {string} what */
const bad = (what) => new InputError('the input is not an effectiveness report: ' + what);
/** @param {number} x */
const round2 = (x) => Math.round(x * 100) / 100;

/** The median of a list of numbers, to two decimals, or null. @param {number[]} xs */
export function median(xs) {
  if (xs.length === 0) return null;
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return round2(s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2);
}

/** A count per member of a closed set, in the set's order. @param {readonly string[]} set @param {string[]} values */
function tally(set, values) {
  /** @type {Record<string, number>} */
  const out = {};
  for (const k of set) out[k] = 0;
  for (const v of values) out[v]++;
  return out;
}

/** @param {unknown} v @param {readonly string[]} set @param {string} what */
function member(v, set, what) {
  if (typeof v !== 'string' || !set.includes(v)) throw bad(what);
  return v;
}
/** @param {unknown} v @param {string} what */
function count(v, what) {
  if (!isCount(v)) throw bad(what);
  return /** @type {number} */ (v);
}
/** @param {unknown} v @param {string} what @returns {number | null} */
function countOrNull(v, what) {
  return v === null ? null : count(v, what);
}
/** @param {unknown} v @param {string} what @returns {number | null} */
function numberOrNull(v, what) {
  if (v === null) return null;
  if (!isNumber(v)) throw bad(what);
  return /** @type {number} */ (v);
}
/** @param {unknown} v @param {string} what @returns {unknown[]} */
function list(v, what) {
  if (!Array.isArray(v)) throw bad(what);
  return v;
}

/** One usage sum, validated. @param {unknown} u @param {string} where */
function usageOf(u, where) {
  if (!isDict(u)) throw bad(where + ' usage');
  return {
    records: count(u.records, where + ' usage.records'),
    native: count(u.native, where + ' usage.native'),
    tokens_input: numberOrNull(u.tokens_input, where + ' usage.tokens_input'),
    tokens_output: numberOrNull(u.tokens_output, where + ' usage.tokens_output'),
    credits: numberOrNull(u.credits, where + ' usage.credits'),
    coverage: member(u.coverage, COVERAGE, where + ' usage.coverage'),
  };
}

/** The sum of the known values, or null when none is known. @param {(number | null)[]} xs */
function sumKnown(xs) {
  const known = /** @type {number[]} */ (xs.filter((x) => x !== null));
  return known.length ? round2(known.reduce((a, b) => a + b, 0)) : null;
}

/**
 * The aggregate of one report. Throws InputError on anything that is not the report's shape.
 * @param {unknown} r
 */
export function aggregate(r) {
  if (!isDict(r) || r.schema !== REPORT_SCHEMA) throw bad('schema');
  if (typeof r.repo !== 'string' || !REPO.test(r.repo)) throw bad('repo');
  if (!isDict(r.window) || !DATE.test(String(r.window.since)) || !DATE.test(String(r.window.until))) throw bad('window');
  if (!isDict(r.git) || !SHA.test(String(r.git.commit))) throw bad('git.commit');

  const prs = list(r.pull_requests, 'pull_requests').map((p, i) => {
    const where = 'pull_requests[' + i + ']';
    if (!isDict(p) || !isDict(p.metrics)) throw bad(where);
    const m = p.metrics;
    const literals = list(m.gate_literals, where + ' gate_literals').map((l) => member(l, LITERALS, where + ' gate_literals'));
    const states = list(m.lens_states, where + ' lens_states').map((s) => member(s, LENS_STATES, where + ' lens_states'));
    const gateRounds = count(m.gate_rounds, where + ' gate_rounds');
    const lensRounds = count(m.lens_rounds, where + ' lens_rounds');
    if (gateRounds !== literals.length || lensRounds !== states.length) throw bad(where + ' rounds');
    return {
      number: count(p.number, where + ' number'),
      gate_rounds: gateRounds,
      lens_rounds: lensRounds,
      literals,
      states,
      reversals: count(m.reversals, where + ' reversals'),
      ceiling_h: numberOrNull(m.ceiling_h, where + ' ceiling_h'),
      merge_reverts: countOrNull(m.merge_reverts, where + ' merge_reverts'),
      authorizations: list(m.owner_authorization_urls, where + ' owner_authorization_urls').length,
      unrecognised: count(m.owner_authorization_unrecognised, where + ' owner_authorization_unrecognised'),
      usage: usageOf(m.usage, where),
    };
  });
  const issues = list(r.issues, 'issues').map((x, i) => {
    const where = 'issues[' + i + ']';
    if (!isDict(x) || typeof x.readable !== 'boolean' || typeof x.closed_in_window !== 'boolean' || !isDict(x.metrics)) throw bad(where);
    return {
      number: count(x.number, where + ' number'),
      readable: x.readable,
      closed: x.closed_in_window,
      reason: x.state_reason === null ? 'NONE' : member(x.state_reason, STATE_REASONS, where + ' state_reason'),
      usage: usageOf(x.metrics.usage, where),
    };
  });

  const ceilings = /** @type {number[]} */ (prs.map((p) => p.ceiling_h).filter((c) => c !== null));
  const reverts = prs.map((p) => p.merge_reverts);
  const closedIssues = issues.filter((x) => x.closed);
  /** @param {{ usage: ReturnType<typeof usageOf> }[]} rows */
  const usage = (rows) => ({
    records: rows.reduce((a, x) => a + x.usage.records, 0),
    native: rows.reduce((a, x) => a + x.usage.native, 0),
    tokens_input: sumKnown(rows.map((x) => x.usage.tokens_input)),
    tokens_output: sumKnown(rows.map((x) => x.usage.tokens_output)),
    credits: sumKnown(rows.map((x) => x.usage.credits)),
    coverage: tally(COVERAGE, rows.map((x) => x.usage.coverage)),
  });

  return {
    schema: SCHEMA,
    source: {
      schema: REPORT_SCHEMA,
      repo: r.repo,
      window: { since: String(r.window.since), until: String(r.window.until) },
      git: { commit: String(r.git.commit) },
    },
    metrics: METRICS,
    not_counted: NOT_COUNTED,
    pull_requests: {
      count: prs.length,
      numbers: prs.map((p) => p.number).sort((a, b) => a - b),
    },
    gate: {
      rounds: prs.reduce((a, p) => a + p.gate_rounds, 0),
      prs_without_round: prs.filter((p) => p.gate_rounds === 0).length,
      rounds_per_pr_median: median(prs.map((p) => p.gate_rounds)),
      rounds_per_pr_max: prs.length ? Math.max(...prs.map((p) => p.gate_rounds)) : null,
      literals: tally(LITERALS, prs.flatMap((p) => p.literals)),
      reversals: prs.reduce((a, p) => a + p.reversals, 0),
      prs_with_reversal: prs.filter((p) => p.reversals > 0).length,
    },
    lens: {
      rounds: prs.reduce((a, p) => a + p.lens_rounds, 0),
      prs_with_round: prs.filter((p) => p.lens_rounds > 0).length,
      states: tally(LENS_STATES, prs.flatMap((p) => p.states)),
    },
    ceiling_h: {
      known: ceilings.length,
      median: median(ceilings),
      max: ceilings.length ? Math.max(...ceilings) : null,
    },
    merge_reverts: {
      total: reverts.reduce((/** @type {number} */ a, v) => a + (v ?? 0), 0),
      prs_reverted: reverts.filter((v) => v !== null && v > 0).length,
      unknown: reverts.filter((v) => v === null).length,
    },
    reopened: { known: 0, unknown: issues.length, source: 'unavailable' },
    owner_authorizations: {
      urls: prs.reduce((a, p) => a + p.authorizations, 0),
      prs_with_authorization: prs.filter((p) => p.authorizations > 0).length,
      unrecognised: prs.reduce((a, p) => a + p.unrecognised, 0),
    },
    usage: usage(prs),
    issues: {
      count: issues.length,
      closed_in_window: closedIssues.length,
      unreadable: issues.filter((x) => !x.readable).length,
      closed_state_reasons: tally(STATE_REASONS, closedIssues.map((x) => x.reason)),
      usage: usage(issues),
    },
  };
}

/** The file's bytes: two-space JSON and one trailing newline. @param {unknown} agg */
export const render = (agg) => JSON.stringify(agg, null, 2) + '\n';

/** The file's name for a window. @param {{ since: string, until: string }} w */
export const fileName = (w) => w.since + '_' + w.until + '.json';

/**
 * Parse the arguments: --input and --out, or the report's own arguments plus --out.
 * @param {string[]} argv @param {string} cwd
 */
export function parseArgs(argv, cwd) {
  /** @type {Record<string, string>} */
  const o = {};
  /** @type {string[]} */
  const reportArgs = [];
  for (let i = 0; i < argv.length; i++) {
    const m = /^--([a-z]+)(=[\s\S]*)?$/.exec(argv[i]);
    if (!m || !ARG_NAMES.has(m[1])) throw new UsageError('unknown argument: ' + argv[i]);
    let value;
    if (m[2]) {
      value = m[2].slice(1);
    } else {
      if (i + 1 >= argv.length) throw new UsageError('--' + m[1] + ' needs a value');
      value = argv[++i];
    }
    if (m[1] in o) throw new UsageError('--' + m[1] + ' is given twice');
    o[m[1]] = value;
    if (m[1] !== 'input' && m[1] !== 'out') reportArgs.push('--' + m[1] + '=' + value);
  }
  if (o.out !== undefined && !o.out) throw new UsageError('--out names a directory');
  const out = path.resolve(cwd, o.out || path.join('docs', 'effectiveness'));
  if (o.input !== undefined) {
    if (reportArgs.length) throw new UsageError('--input reads a saved report; the report arguments run one, not both');
    if (!o.input) throw new UsageError('--input names a file');
    return { input: path.resolve(cwd, o.input), out, report: null };
  }
  return { input: null, out, report: parseReportArgs(reportArgs, cwd) };
}

export const USAGE = [
  'usage: node method/scripts/effectiveness-aggregate.js --input=REPORT.json [--out=DIR]',
  '       node method/scripts/effectiveness-aggregate.js --repo=OWNER/REPO --since=YYYY-MM-DD --until=YYYY-MM-DD',
  '                                                      [--git=DIR] [--ref=REF] [--out=DIR]',
  '',
  'Writes the aggregate of an effectiveness report to DIR/<since>_<until>.json (DIR defaults to',
  'docs/effectiveness) and prints the path. Counts, sums, medians, enums, dates and numbers only; no URL and',
  'no comment text. It writes nothing to the tracker; the second form runs the read-only report in process.',
  'Exit codes: 0 written; 1 the report reached its listing limit (nothing written); 2 a usage error, an input',
  'that is not a report, or gh, git or the file system failed.',
].join('\n');

/**
 * @param {string[]} argv @param {Record<string, string | undefined>} env
 * @param {{ cwd?: string, run?: import('./effectiveness-report.js').Runner, write?: (s: string) => void,
 *   error?: (s: string) => void }} [io]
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
    let source;
    if (o.input) {
      let text;
      try {
        text = fs.readFileSync(o.input, 'utf8');
      } catch (e) {
        throw new InputError('cannot read ' + o.input + ': ' + /** @type {Error} */ (e).message);
      }
      try {
        source = JSON.parse(text);
      } catch {
        throw bad('not JSON');
      }
    } else {
      const ro = /** @type {import('./effectiveness-report.js').Options} */ (o.report);
      source = report(ro, io.run || toolRunner(ro.git, env, process.platform));
    }
    const agg = aggregate(source);
    const file = path.join(o.out, fileName(agg.source.window));
    fs.mkdirSync(o.out, { recursive: true });
    fs.writeFileSync(file, render(agg));
    write(file + '\n');
    return 0;
  } catch (e) {
    const err = /** @type {Error} */ (e);
    if (err instanceof UsageError) {
      error('effectiveness-aggregate: ' + err.message + '\n' + USAGE + '\n');
      return 2;
    }
    error('effectiveness-aggregate: ' + err.message + '\n');
    return err instanceof Truncated ? 1 : 2;
  }
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  process.exitCode = main(process.argv.slice(2), process.env);
}
