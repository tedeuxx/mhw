// The effectiveness aggregate (#555, slice (d) of #531): method/scripts/effectiveness-aggregate.js. Every
// report and every gh or git answer here is synthetic; nothing reads the real tracker. The files are
// written to a throwaway directory.
//
// Mutation calibration (#555, one time: each mutation applied to the SOURCE, the suite run red, the source
// restored, the suite run green again; nothing re-runs them). They are listed in the PR body with their counts.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { throwawayHome } from '../helpers/home.js';
import {
  aggregate, main, median, render, fileName, parseArgs, isDate, InputError, SCHEMA, LITERALS, STATE_REASONS, METRICS, COVERAGE,
  LENS_STATES,
} from '../../method/scripts/effectiveness-aggregate.js';
import { UsageError } from '../../method/scripts/effectiveness-report.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SCRIPT = path.join(ROOT, 'method', 'scripts', 'effectiveness-aggregate.js');
const SOURCE = fs.readFileSync(SCRIPT, 'utf8').replace(/\r\n/g, '\n');
const REPO = 'acme/widgets';
/** The repository the committed aggregates must be of: this one, read from package.json. */
const OWN_REPO = /** @type {string} */ (/github\.com\/([\w.-]+\/[\w.-]+?)(?:\.git)?$/.exec(
  JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).repository.url)?.[1]);
const SHA = 'b'.repeat(40);
const cleanups = /** @type {Array<() => void>} */ ([]);
after(() => cleanups.forEach((c) => c()));

const usage = (/** @type {Record<string, any>} */ over = {}) =>
  ({ records: 0, native: 0, tokens_input: null, tokens_output: null, credits: null, list_price_usd_estimate: null, estimate_records: 0, coverage: 'none', ...over });

/**
 * One PR of a report, as effectiveness-report.js prints it.
 * @param {number} n @param {Record<string, any>} m
 */
function pr(n, m) {
  const literals = m.gate_literals || [];
  const states = m.lens_states || [];
  return {
    number: n,
    url: 'https://github.com/' + REPO + '/pull/' + n,
    created_at: '2026-11-02T10:00:00Z',
    merged_at: '2026-11-02T12:00:00Z',
    merge_commit: SHA,
    issues: [],
    metrics: {
      gate_rounds: literals.length,
      lens_rounds: states.length,
      gate_literals: literals,
      lens_states: states,
      reversals: literals.filter((/** @type {string} */ l) => l === 'REQUEST-CHANGES').length,
      ceiling_h: m.ceiling_h ?? null,
      gaps_h: [],
      merge_reverts: m.merge_reverts === undefined ? 0 : m.merge_reverts,
      reopened: null,
      reopened_source: 'unavailable',
      owner_authorization_urls: m.urls || [],
      owner_authorization_unrecognised: m.unrecognised || 0,
      usage: m.usage || usage(),
    },
  };
}

/** @param {number} n @param {Record<string, any>} o */
const issue = (n, o) => ({
  number: n,
  url: 'https://github.com/' + REPO + '/issues/' + n,
  readable: o.readable ?? true,
  closed_in_window: o.closed ?? true,
  state: o.readable === false ? null : 'CLOSED',
  state_reason: o.reason === undefined ? 'COMPLETED' : o.reason,
  closed_at: null,
  metrics: { reopened: null, reopened_source: 'unavailable', usage: o.usage || usage() },
});

/** A report with every case a sum or a tally can get wrong: out of order, unknowns, nulls, OTHER. */
function sample() {
  return {
    schema: 'mhw-effectiveness-report:v1',
    repo: REPO,
    window: { since: '2026-11-01', until: '2026-11-30' },
    git: { commit: SHA },
    metrics: {},
    not_counted: ['firewall_interventions'],
    pull_requests: [
      pr(12, { gate_literals: ['REQUEST-CHANGES', 'REQUEST-CHANGES', 'APPROVE-AND-MERGE'], lens_states: ['OPEN', 'CLOSED'],
        ceiling_h: 5.5, merge_reverts: 2, urls: ['https://github.com/acme/widgets/issues/20#issuecomment-5'], unrecognised: 1,
        usage: usage({ records: 2, native: 1, tokens_input: 100, tokens_output: 10, list_price_usd_estimate: 0.000123, estimate_records: 1, coverage: 'partial' }) }),
      pr(10, { gate_literals: ['APPROVE-AND-MERGE'], ceiling_h: 1.25,
        usage: usage({ records: 1, native: 1, tokens_input: 50, tokens_output: 5, credits: 2.5, list_price_usd_estimate: 0.000001, estimate_records: 1, coverage: 'complete' }) }),
      pr(11, { gate_literals: ['MALFORMED', 'OTHER'], lens_states: ['MALFORMED'], ceiling_h: 2, merge_reverts: null }),
      pr(13, {}),
    ],
    issues: [
      issue(20, { usage: usage({ records: 1, native: 1, tokens_input: 7, coverage: 'complete' }) }),
      issue(21, { reason: 'NOT_PLANNED' }),
      issue(22, { closed: false, reason: 'OTHER' }),
      issue(99, { readable: false, closed: false, reason: null }),
    ],
  };
}

test('the aggregate: totals, tallies in a fixed order, medians, unknowns kept apart from zeros', () => {
  const a = /** @type {any} */ (aggregate(sample(), REPO));
  assert.equal(a.schema, SCHEMA);
  assert.deepEqual(a.source, { schema: 'mhw-effectiveness-report:v1', repo: REPO, window: { since: '2026-11-01', until: '2026-11-30' }, git: { commit: SHA } });
  assert.deepEqual(a.pull_requests, { count: 4, numbers: [10, 11, 12, 13] });
  assert.deepEqual(a.gate, {
    rounds: 6,
    prs_without_round: 1,
    rounds_per_pr_median: 1.5,
    rounds_per_pr_max: 3,
    literals: { 'APPROVE-AND-MERGE': 2, 'APPROVE-PENDING-HUMAN': 0, 'APPROVE-EXECUTOR-BLOCKED': 0, 'REQUEST-CHANGES': 2,
      'APPROVE-AND-MERGE-BOUNDARY': 0, OTHER: 1, MALFORMED: 1 },
    reversals: 2,
    prs_with_reversal: 1,
  });
  assert.deepEqual(Object.keys(a.gate.literals), [...LITERALS], 'the tally follows the closed set\'s order');
  assert.deepEqual(a.lens, { rounds: 3, prs_with_round: 2, states: { CLOSED: 1, OPEN: 1, MALFORMED: 1 } });
  assert.deepEqual(a.ceiling_h, { known: 3, median: 2, max: 5.5 });
  assert.deepEqual(a.merge_reverts, { total: 2, prs_reverted: 1, unknown: 1 }, 'a null revert count is unknown, never a 0');
  assert.deepEqual(a.reopened, { known: 0, unknown: 4, source: 'unavailable' });
  assert.deepEqual(a.owner_authorizations, { urls: 1, prs_with_authorization: 1, unrecognised: 1 });
  assert.deepEqual(a.usage, { records: 3, native: 2, tokens_input: 150, tokens_output: 15, credits: 2.5,
    list_price_usd_estimate: 0.000124, estimate_records: 2,
    coverage: { complete: 1, partial: 1, none: 2 } });
  assert.deepEqual(a.issues, {
    count: 4,
    closed_in_window: 2,
    unreadable: 1,
    closed_state_reasons: { COMPLETED: 1, NOT_PLANNED: 1, REOPENED: 0, DUPLICATE: 0, OTHER: 0, NONE: 0 },
    usage: { records: 1, native: 1, tokens_input: 7, tokens_output: null, credits: null, list_price_usd_estimate: null, estimate_records: 0,
      coverage: { complete: 1, partial: 0, none: 3 } },
  });
  assert.deepEqual(Object.keys(a.issues.closed_state_reasons), [...STATE_REASONS]);
  assert.deepEqual(a.not_counted, ['firewall_interventions'], 'firewall interventions are never counted (ADR-0005)');
  for (const k of ['gate', 'lens', 'ceiling_h', 'merge_reverts', 'reopened', 'owner_authorizations', 'usage', 'issues']) {
    assert.ok(METRICS[/** @type {keyof typeof METRICS} */ (k)], 'no provenance for ' + k);
  }
});

test('a closed Issue with no state reason is tallied NONE, never COMPLETED', () => {
  const r = sample();
  r.issues[0].state_reason = null;
  const a = /** @type {any} */ (aggregate(r, REPO));
  assert.deepEqual(a.issues.closed_state_reasons, { COMPLETED: 0, NOT_PLANNED: 1, REOPENED: 0, DUPLICATE: 0, OTHER: 0, NONE: 1 });
});

test('isDate: a real calendar date only', () => {
  assert.equal(isDate('2024-02-29'), true);
  assert.equal(isDate('2026-02-29'), false);
  assert.equal(isDate('2026-13-01'), false);
  assert.equal(isDate('2026-11-01/../x'), false);
  assert.equal(isDate(20261101), false);
});

test('an empty window: zeros where a count is zero, null where nothing is known', () => {
  const r = { ...sample(), pull_requests: [], issues: [] };
  const a = /** @type {any} */ (aggregate(r, REPO));
  assert.deepEqual([a.gate.rounds, a.gate.rounds_per_pr_median, a.gate.rounds_per_pr_max], [0, null, null]);
  assert.deepEqual(a.ceiling_h, { known: 0, median: null, max: null });
  assert.deepEqual(a.usage.tokens_input, null);
});

test('median: odd, even and empty', () => {
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([4, 1, 3, 2]), 2.5);
  assert.equal(median([]), null);
});

/** Every string anywhere in a value. @param {unknown} v @returns {string[]} */
function strings(v) {
  if (typeof v === 'string') return [v];
  if (Array.isArray(v)) return v.flatMap(strings);
  if (v && typeof v === 'object') return [...Object.keys(v), ...Object.values(v).flatMap(strings)];
  return [];
}

/**
 * The closed set of strings an aggregate may hold: its keys, the enums, the legend, the schema ids, and the
 * four copied values given here.
 * @param {string} repo @param {string} sha @param {string[]} dates
 */
function allowedStrings(repo, sha, dates) {
  return new Set([...strings(METRICS), SCHEMA, 'mhw-effectiveness-report:v1', repo, sha, ...dates,
    'firewall_interventions', 'unavailable', 'schema', 'source', 'repo', 'window', 'since', 'until', 'git', 'commit', 'metrics',
    'not_counted', 'pull_requests', 'count', 'numbers', 'gate', 'rounds', 'prs_without_round', 'rounds_per_pr_median',
    'rounds_per_pr_max', 'literals', 'reversals', 'prs_with_reversal', 'lens', 'prs_with_round', 'states', 'ceiling_h', 'known',
    'median', 'max', 'merge_reverts', 'total', 'prs_reverted', 'unknown', 'reopened', 'owner_authorizations', 'urls',
    'prs_with_authorization', 'unrecognised', 'usage', 'records', 'native', 'tokens_input', 'tokens_output', 'credits',
    'list_price_usd_estimate', 'estimate_records',
    'coverage', 'complete', 'partial', 'none', 'issues', 'closed_in_window', 'unreadable', 'closed_state_reasons',
    ...LITERALS, ...STATE_REASONS, ...LENS_STATES, ...COVERAGE]);
}

test('a report saved before the estimate was summed is aggregated with no estimate', () => {
  const r = sample();
  for (const x of [...r.pull_requests, ...r.issues]) {
    delete (/** @type {any} */ (x.metrics.usage)).list_price_usd_estimate;
    delete (/** @type {any} */ (x.metrics.usage)).estimate_records;
  }
  const a = /** @type {any} */ (aggregate(r, REPO));
  for (const u of [a.usage, a.issues.usage]) assert.deepEqual([u.list_price_usd_estimate, u.estimate_records], [null, 0]);
});

test('no free text: the file carries no URL and no string the report did not hold in a closed set', () => {
  const text = render(aggregate(sample(), REPO));
  assert.ok(!text.includes('https://'), 'a URL reached the aggregate');
  const allowed = allowedStrings(REPO, SHA, ['2026-11-01', '2026-11-30']);
  for (const s of strings(JSON.parse(text))) assert.ok(allowed.has(s), 'an unexpected string in the aggregate: ' + s);
});

test('an input that is not a report is refused whole, so free text in it cannot reach the file', () => {
  const cases = /** @type {Array<[string, (r: any) => void]>} */ ([
    ['schema', (r) => { r.schema = 'something-else'; }],
    ['repo', (r) => { r.repo = 'not a repo'; }],
    ['a repo with words after it (unanchored end)', (r) => { r.repo = 'o/r extra words'; }],
    ['a repo with words before it (unanchored start)', (r) => { r.repo = 'some words o/r'; }],
    ['a report of another repository', (r) => { r.repo = 'other/repo'; }],
    ['a date with a path after it (unanchored end)', (r) => { r.window.since = '2026-11-01/../x'; }],
    ['a date with text before it (unanchored start)', (r) => { r.window.until = 'x 2026-11-30'; }],
    ['an impossible date', (r) => { r.window.until = '2026-02-30'; }],
    ['since after until', (r) => { r.window.since = '2026-12-01'; }],
    ['a 41-character commit (unanchored end)', (r) => { r.git.commit = SHA + 'b'; }],
    ['a commit with text before it (unanchored start)', (r) => { r.git.commit = 'x' + SHA; }],
    ['a PR number held twice', (r) => { r.pull_requests[1].number = 12; }],
    ['an Issue number held twice', (r) => { r.issues[1].number = 20; }],
    ['readable that is not a boolean', (r) => { r.issues[0].readable = 'yes'; }],
    ['closed_in_window that is not a boolean', (r) => { r.issues[0].closed_in_window = 1; }],
    ['window', (r) => { r.window.since = 'yesterday'; }],
    ['commit', (r) => { r.git.commit = 'deadbeef'; }],
    ['a literal outside the closed set', (r) => { r.pull_requests[0].metrics.gate_literals[0] = 'a sentence from a comment'; }],
    ['a lens state outside the set', (r) => { r.pull_requests[0].metrics.lens_states[0] = 'free text'; }],
    ['a state reason outside the set', (r) => { r.issues[0].state_reason = 'free text'; }],
    ['a coverage outside the set', (r) => { r.pull_requests[0].metrics.usage.coverage = 'free text'; }],
    ['a token count that is text', (r) => { r.pull_requests[0].metrics.usage.tokens_input = 'free text'; }],
    ['an estimate that is text', (r) => { r.pull_requests[0].metrics.usage.list_price_usd_estimate = 'free text'; }],
    ['an estimate with no count of its records', (r) => { delete r.pull_requests[0].metrics.usage.estimate_records; }],
    ['a count of estimate records with no estimate', (r) => { delete r.pull_requests[0].metrics.usage.list_price_usd_estimate; }],
    ['a negative count', (r) => { r.pull_requests[0].metrics.reversals = -1; }],
    ['rounds that disagree with the literals', (r) => { r.pull_requests[0].metrics.gate_rounds = 9; }],
    ['a list that is text', (r) => { r.pull_requests = 'free text'; }],
  ]);
  for (const [what, mutate] of cases) {
    const r = sample();
    mutate(r);
    assert.throws(() => aggregate(r, REPO), InputError, what);
  }
  assert.doesNotThrow(() => aggregate(sample(), REPO), 'the control: the unmutated report is accepted');
  // The repo shape is checked on its own, not only by the comparison with --repo: a caller passing the same
  // malformed string on both sides is still refused.
  for (const bad of ['o/r extra words', 'some words o/r']) {
    const r = /** @type {any} */ (sample());
    r.repo = bad;
    assert.throws(() => aggregate(r, bad), InputError, bad);
  }
});

/** A throwaway directory. */
function scratch() {
  const h = throwawayHome('effectiveness-aggregate');
  cleanups.push(h.cleanup);
  return h.dir;
}

test('main --input: writes <since>_<until>.json, byte-identical on a re-run, and prints its path', () => {
  const dir = scratch();
  const input = path.join(dir, 'report.json');
  // The report as the report script prints it: two-space JSON with its keys in a different order is still
  // the same report, and the file must not change.
  fs.writeFileSync(input, JSON.stringify(sample(), null, 2) + '\n');
  const out = path.join(dir, 'docs', 'effectiveness');
  /** @type {string[]} */
  const said = [];
  assert.equal(main(['--input=' + input, '--repo', REPO, '--out', out], {}, { cwd: dir, write: (s) => said.push(s), error: () => {} }), 0);
  const file = path.join(out, '2026-11-01_2026-11-30.json');
  assert.deepEqual(said, [file + '\n']);
  const first = fs.readFileSync(file);
  assert.deepEqual(first.toString('utf8'), render(aggregate(sample(), REPO)));
  assert.ok(first.toString('utf8').endsWith('}\n'));
  const reordered = sample();
  reordered.pull_requests.reverse();
  reordered.issues.reverse();
  fs.writeFileSync(input, JSON.stringify(reordered));
  assert.equal(main(['--input', input, '--repo=' + REPO, '--out=' + out], {}, { cwd: dir, write: () => {}, error: () => {} }), 0);
  assert.ok(fs.readFileSync(file).equals(first), 'a re-run over the same report, in another order, changed the file');
  assert.deepEqual(fs.readdirSync(out), ['2026-11-01_2026-11-30.json'], 'one file, nothing else');
});

test('main --input: the default directory is docs/effectiveness under the current directory', () => {
  const dir = scratch();
  fs.writeFileSync(path.join(dir, 'r.json'), JSON.stringify(sample()));
  assert.equal(main(['--input=r.json', '--repo=' + REPO], {}, { cwd: dir, write: () => {}, error: () => {} }), 0);
  assert.ok(fs.existsSync(path.join(dir, 'docs', 'effectiveness', fileName({ since: '2026-11-01', until: '2026-11-30' }))));
});

test('main: refusals exit 2 and write no file', () => {
  const dir = scratch();
  const out = path.join(dir, 'out');
  fs.writeFileSync(path.join(dir, 'text.json'), 'not json');
  fs.writeFileSync(path.join(dir, 'other.json'), JSON.stringify({ schema: 'x' }));
  fs.writeFileSync(path.join(dir, 'good.json'), JSON.stringify(sample()));
  /** @type {string[]} */
  const errors = [];
  const io = { cwd: dir, write: () => {}, error: (/** @type {string} */ s) => errors.push(s) };
  for (const argv of [
    ['--input=text.json', '--repo=' + REPO, '--out=' + out],
    ['--input=other.json', '--repo=' + REPO, '--out=' + out],
    ['--input=missing.json', '--repo=' + REPO, '--out=' + out],
    ['--input=good.json', '--out=' + out],
    ['--input=good.json', '--repo=another/repo', '--out=' + out],
    ['--input=good.json', '--repo=' + REPO, '--since=2026-11-01', '--out=' + out],
    ['--input=a', '--input=b'],
    ['--bogus=1'],
    ['--out'],
    ['--repo=acme/widgets', '--since=2026-11-01'],
  ]) {
    assert.equal(main(argv, {}, io), 2, argv.join(' '));
  }
  assert.equal(fs.existsSync(out), false, 'a refused run created the directory');
  assert.equal(errors.length, 10);
  assert.match(errors[5], /usage: node method\/scripts\/effectiveness-aggregate\.js/, 'a usage error prints the usage');
  assert.doesNotMatch(errors[0], /usage:/, 'an input error does not print the usage');
  assert.equal(main(['--input=good.json', '--repo=' + REPO, '--out=' + out], {}, io), 0, 'the control: the good input with its --repo is written');
});

test('main with the report arguments: runs the report in process, read-only calls only, and writes the file', () => {
  const dir = scratch();
  /** @type {Array<string[]>} */
  const calls = [];
  const ok = (/** @type {unknown} */ v) => ({ code: 0, stdout: typeof v === 'string' ? v : JSON.stringify(v), stderr: '' });
  /** @type {import('../../method/scripts/effectiveness-report.js').Runner} */
  const run = (tool, args) => {
    calls.push([tool, ...args]);
    const verb = tool === 'git' ? args[2] : args[1].replace('repos/acme/widgets/', '');
    if (verb === 'rev-parse') return ok(SHA + '\n');
    if (verb === 'log') return ok(SHA + '\x00first\n\x1e');
    if (verb === 'issues') return ok([{ number: 5, pull_request: { merged_at: '2026-11-03T01:00:00Z' } }]);
    if (verb === 'pulls/5') return ok({ number: 5, created_at: '2026-11-03T00:00:00Z', merged_at: '2026-11-03T01:00:00Z', merge_commit_sha: SHA, body: 'A body in free text.\nRefs #7' });
    if (verb === 'issues/5/comments') {
      return ok([{ body: '<!-- gatekeeper-verdict: quality-assurance -->\nAPPROVE-AND-MERGE\nhead: ' + SHA + '\nowner-check: none\nprose',
        created_at: '2026-11-03T00:30:00Z', author_association: 'OWNER' }]);
    }
    if (verb === 'issues/7') return ok({ number: 7, state: 'open', state_reason: null, closed_at: null });
    if (verb === 'issues/7/comments') return ok([]);
    return { code: 9, stdout: '', stderr: 'unexpected' };
  };
  const out = path.join(dir, 'agg');
  assert.equal(main(['--repo=acme/widgets', '--since', '2026-11-01', '--until=2026-11-30', '--git=' + dir, '--out=' + out], {},
    { cwd: dir, run, write: () => {}, error: () => {} }), 0);
  const a = JSON.parse(fs.readFileSync(path.join(out, '2026-11-01_2026-11-30.json'), 'utf8'));
  assert.deepEqual([a.pull_requests, a.gate.literals['APPROVE-AND-MERGE'], a.merge_reverts], [{ count: 1, numbers: [5] }, 1,
    { total: 0, prs_reverted: 0, unknown: 0 }]);
  // It writes nothing to the tracker: every call is one of the report's reads.
  assert.ok(calls.length >= 7);
  for (const c of calls) {
    const read = c[0] === 'git' ? ['rev-parse', 'log'].includes(c[3]) : c[1] === 'api' && c[3] === '-X' && c[4] === 'GET';
    assert.ok(read, 'not a read: ' + c.slice(0, 5).join(' '));
  }
});

test('main --input runs nothing: no gh, no git; the source has no child-process API of its own, only the report\'s runner', () => {
  const dir = scratch();
  fs.writeFileSync(path.join(dir, 'r.json'), JSON.stringify(sample()));
  let called = 0;
  const run = () => { called++; return { code: 9, stdout: '', stderr: '' }; };
  assert.equal(main(['--input=r.json', '--repo=' + REPO, '--out=o'], {}, { cwd: dir, run, write: () => {}, error: () => {} }), 0);
  assert.equal(called, 0);
  assert.ok(!/child_process|\bspawn|\bexecFile|\bexecSync|\bgh api\b/.test(SOURCE.replace(/^\/\/.*$/gm, '')), 'the aggregate source has a child-process API of its own');
});

test('parseArgs: --input needs a well-formed --repo, and refuses the report\'s run arguments', () => {
  for (const argv of [
    ['--input=x.json'],
    ['--input=x.json', '--repo=o/r extra words'],
    ['--input=x.json', '--repo=some words o/r'],
    ['--input=x.json', '--repo=a/b', '--git=.'],
    ['--input=', '--repo=a/b'],
    ['--out=', '--input=x.json', '--repo=a/b'],
  ]) assert.throws(() => parseArgs(argv, '/w'), UsageError, argv.join(' '));
});

test('parseArgs: the default directory and the two forms', () => {
  assert.deepEqual(parseArgs(['--input=x.json', '--repo=a/b'], '/w'),
    { input: path.resolve('/w', 'x.json'), repo: 'a/b', out: path.resolve('/w', 'docs', 'effectiveness'), report: null });
  const p = parseArgs(['--repo', 'a/b', '--since=2026-01-01', '--until=2026-01-31', '--out=o'], '/w');
  assert.equal(p.input, null);
  assert.equal(p.repo, 'a/b');
  assert.equal(p.out, path.resolve('/w', 'o'));
  assert.deepEqual(p.report, { repo: 'a/b', since: '2026-01-01', until: '2026-01-31', git: path.resolve('/w'), ref: 'HEAD' });
});

test('the script runs from the command line and prints --help', () => {
  const r = spawnSync(process.execPath, [SCRIPT, '--help'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^usage: node method\/scripts\/effectiveness-aggregate\.js/);
});

test('every committed aggregate under docs/effectiveness/ is a valid aggregate with no URL and its window in its name', () => {
  const dir = path.join(ROOT, 'docs', 'effectiveness');
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort();
  assert.ok(files.length > 0, 'no aggregate is committed under docs/effectiveness/');
  for (const f of files) {
    const text = fs.readFileSync(path.join(dir, f), 'utf8').replace(/\r\n/g, '\n');
    const a = JSON.parse(text);
    assert.equal(a.schema, SCHEMA, f);
    assert.equal(f, fileName(a.source.window), f);
    assert.equal(text, render(a), f + ' is not in the generator\'s own byte form');
    assert.ok(!text.includes('://'), f + ' carries a URL');
    // tedeuxx/mhw is this repository's name before its rename (ADR-0078); a committed aggregate stays as it was written.
    assert.ok([OWN_REPO, 'tedeuxx/mhw'].includes(a.source.repo), f + ' is not an aggregate of this repository');
    assert.ok(/^[0-9a-f]{40}$/.test(a.source.git.commit), f);
    assert.doesNotThrow(() => fileName(a.source.window));
    assert.ok(isDate(a.source.window.since) && isDate(a.source.window.until), f);
    const allowed = allowedStrings(a.source.repo, a.source.git.commit, [a.source.window.since, a.source.window.until]);
    for (const s of strings(a)) assert.ok(allowed.has(s), f + ': a string outside the closed set ' + JSON.stringify(s));
  }
});
