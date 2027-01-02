// The follow-up reader (#858): method/scripts/follow-up-report.js. Every gh answer is synthetic (a function).
// Nothing reads the real tracker.
import '../helpers/isolate.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { main, clock, cost, stateAt, milestoneAt, citedIssues, SCHEMA, ITERATIONS_SCHEMA } from '../../method/scripts/follow-up-report.js';
import { byCodeUnit, gateAtMerge } from '../../method/scripts/effectiveness-report.js';
import { validate } from '../helpers/json-schema.js';

const SCRIPT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'method', 'scripts', 'follow-up-report.js');
const REPO = 'acme/widgets';
const EVENT_SCHEMA = JSON.parse(fs.readFileSync(path.join(path.dirname(SCRIPT), 'worklog-contract', 'event.schema.json'), 'utf8'));
const HEAD = 'a'.repeat(40);
const NOW = new Date('2026-11-05T12:00:00Z');
const SECRET = 'SENTINEL-TEXT';
const ARGS = ['--repo=' + REPO, '--since=2026-11-02', '--until=2026-11-02'];

const ready = (at = '2026-11-01T10:00:00Z') => ({ event: 'labeled', created_at: at, label: { name: 'ready' } });
const unready = (/** @type {string} */ at) => ({ event: 'unlabeled', created_at: at, label: { name: 'ready' } });
const sized = { event: 'labeled', created_at: '2026-11-01T10:00:00Z', label: { name: 'sp:3' } };
const placed = { event: 'milestoned', created_at: '2026-11-01T10:00:00Z', milestone: { title: 'sprint-1' } };
/** A timeline event of another kind, with no date, as `committed` has none. */
const noise = { event: 'committed' };

const issue = (/** @type {number} */ number, over = {}) => ({ number, title: SECRET + ' title', body: SECRET + ' body', state: 'open',
  created_at: '2026-11-01T09:00:00Z', closed_at: null, labels: [{ name: 'loop' }], milestone: null, ...over });
const pull = (/** @type {number} */ number, over = {}) => ({ number, title: SECRET + ' pr', body: SECRET + '\nRefs #1\n' + SECRET, state: 'closed',
  created_at: '2026-11-02T10:00:00Z', merged_at: '2026-11-02T11:00:00Z', base: { ref: 'rc/next' }, head: { sha: HEAD }, ...over });
const milestone = (/** @type {number} */ number, over = {}) => ({ number, title: 'sprint-' + number, description: SECRET, state: 'open',
  created_at: '2026-11-01T00:00:00Z', due_on: null, closed_at: null, ...over });
const comment = (/** @type {string} */ body, at = '2026-11-02T10:30:00Z', who = 'OWNER') => ({ body, created_at: at, author_association: who });
const gate = (literal = 'APPROVE-AND-MERGE', head = HEAD) =>
  '<!-- gatekeeper-verdict: quality-assurance -->\n' + literal + '\nhead: ' + head + '\nowner-check: none\n' + SECRET;
const worklog = (over = {}) => '<!-- worklog-event:v1 -->\n```json\n' + JSON.stringify({ stage: 'build', run_id: 'run-1',
  evidence: [SECRET], usage: { usage_provenance: 'native', tokens_input: 100, tokens_output: 10 }, ...over }) + '\n```\n' + SECRET;

/**
 * A repository where one slice (#10) follows every rule for Issue #1, and nothing is in an active iteration.
 * @returns {any}
 */
const world = () => ({
  docs: true,
  mode: 'loop-mode: scrum\n' + SECRET + '\n',
  milestones: [],
  issues: [issue(1, { milestone: { number: 1 } })],
  pulls: [pull(10)],
  timelines: { 1: [ready(), sized, placed, noise] },
  threads: { 1: [comment(worklog())], 10: [comment(gate())] },
});

/**
 * The gh that answers from a world. `broken` makes one endpoint fail or print junk.
 * @param {any} w @param {any} [broken] @param {string[]} [calls]
 */
function runner(w, broken = {}, calls = []) {
  return (/** @type {string} */ tool, /** @type {string[]} */ args) => {
    assert.equal(tool, 'gh');
    assert.deepEqual([args[0], args[2], args[3]], ['api', '-X', 'GET'], 'only a read by its method');
    const endpoint = args[1].replace('repos/' + REPO + '/', '');
    calls.push(args.join(' '));
    /** @type {any} */
    const fields = Object.fromEntries(args.slice(4).filter((a) => a !== '-f').map((a) => a.split('=')));
    const ok = (/** @type {unknown} */ value) => ({ code: 0, stdout: JSON.stringify(value), stderr: '' });
    if (broken.fail === endpoint) return { code: 1, stdout: '', stderr: SECRET };
    if (broken.junk === endpoint) return { code: 0, stdout: broken.text ?? '{"message":"' + SECRET + '"}', stderr: '' };
    const page = (/** @type {any[]} */ list) => ok(list.slice((Number(fields.page) - 1) * 100, Number(fields.page) * 100));
    if (endpoint === 'contents') return ok(w.docs ? [{ name: 'docs' }] : [{ name: 'src' }]);
    if (endpoint === 'contents/docs') return ok(w.mode === null ? [] : [{ name: 'loop-mode.md' }]);
    if (endpoint === 'contents/docs/loop-mode.md') return ok({ encoding: 'base64', content: Buffer.from(w.mode).toString('base64') });
    if (endpoint === 'milestones') return page(w.milestones);
    if (endpoint === 'pulls') return page(w.pulls);
    // The Issues listing holds the pull requests too.
    if (endpoint === 'issues') return page([...w.issues, ...(w.noPulls ? [] : w.pulls.map((/** @type {any} */ p) => issue(p.number, { state: 'closed', labels: [], created_at: p.created_at, pull_request: {} })))]);
    if (endpoint === 'issues/comments') {
      return page(Object.entries(/** @type {Record<string, any[]>} */ (w.threads)).flatMap(([n, list]) => list.map((c) => ({ ...c, issue_url: 'https://api.github.com/repos/' + REPO + '/issues/' + n }))));
    }
    let m = /^issues\/(\d+)\/timeline$/.exec(endpoint);
    if (m) return page(w.timelines[Number(m[1])] || []);
    m = /^issues\/(\d+)\/comments$/.exec(endpoint);
    if (m) return page(w.threads[Number(m[1])] || []);
    throw new Error('unexpected endpoint ' + endpoint);
  };
}

function read(/** @type {any} */ w, args = ARGS, broken = {}, /** @type {string[]} */ calls = []) {
  let out = '';
  let err = '';
  const code = main(args, {}, { run: runner(w, broken, calls), now: NOW, write: (s) => { out += s; }, error: (s) => { err += s; } });
  return { code, out, err, doc: out ? JSON.parse(out) : null };
}
/** @param {any} w @param {string[]} [args] */
function doc(w, args) {
  const r = read(w, args);
  assert.equal(r.code, 0, r.err);
  return r.doc;
}
const rule = (/** @type {any} */ d, /** @type {string} */ id) => d.rules.find((/** @type {any} */ r) => r.id === id);
const happened = (/** @type {any} */ d, /** @type {string} */ id) =>
  d.departures.filter((/** @type {any} */ x) => x.rule === id).map((/** @type {any} */ x) => x.happened);

test('a slice that follows every rule: one count each, no departure, and the header', () => {
  const d = doc(world());
  assert.equal(d.schema, SCHEMA);
  assert.deepEqual(Object.keys(d), ['schema', 'repo', 'read_at', 'time_zone', 'window', 'slice_branch', 'limits', 'loop_mode',
    'iterations', 'backlog', 'days', 'rules', 'departures', 'cost']);
  assert.deepEqual([d.read_at, d.time_zone, d.slice_branch], ['2026-11-05T12:00:00.000Z', 'UTC', 'rc/next']);
  assert.ok(d.limits.some((/** @type {string} */ l) => l.startsWith('One account')));
  assert.equal(d.rules.length, 7);
  assert.deepEqual(d.rules.map((/** @type {any} */ r) => [r.followed, r.total, r.not_readable]), Array(7).fill([1, 1, 0]));
  assert.deepEqual(d.departures, []);
  const [day] = d.days;
  assert.equal(day.partial, false);
  assert.deepEqual(day.slices_merged, { count: 1, search: 'repo:acme/widgets is:pr base:rc/next merged:2026-11-02T00:00:00+00:00..2026-11-02T23:59:59+00:00', numbers: [10] });
  assert.equal(day.other_merged.search, 'repo:acme/widgets is:pr -base:rc/next merged:2026-11-02T00:00:00+00:00..2026-11-02T23:59:59+00:00');
  assert.deepEqual(day.slices_with_ready, { count: 1, of: 1, numbers: [10], not_readable: 0, not_readable_numbers: [] });
});

test('nothing from a body, a comment or a title is printed, but a milestone\'s title', () => {
  const w = world();
  w.milestones = [milestone(1)];
  w.issues = [issue(1, { milestone: { number: 1 }, labels: [{ name: 'loop' }, { name: 'ready' }] }), issue(2, { created_at: '2026-11-03T00:00:00Z' })];
  w.pulls.push(pull(11, { body: SECRET + '\nRefs #2' }));
  w.threads[1].push(comment(worklog({ run_id: 'run-2', usage: { usage_provenance: 'native', tokens_input: 1,
    by_model: [{ model: SECRET + ' free text', tokens_input: 1 }], by_agent: [{ agent: 'has space ' + SECRET, tokens_input: 1 }] } })));
  const r = read(w);
  assert.equal(r.code, 0, r.err);
  assert.ok(r.doc.departures.length > 0, 'there are departures to print');
  assert.ok(!r.out.includes(SECRET), 'the sentinel is in the output');
  assert.equal(r.doc.iterations.list[0].title, 'sprint-1');
  assert.deepEqual(r.doc.cost.active_iteration.by_model.map((/** @type {any} */ x) => x.model), ['other']);
  w.milestones = [milestone(1, { title: SECRET })];
  assert.equal(doc(w).iterations.list[0].title, SECRET);
});

test('with no milestone the iterations and the backlog say so, never an empty iteration', () => {
  const d = doc(world());
  assert.deepEqual(d.iterations, { state: 'no-milestones', active: { state: 'no-active-iteration' }, list: [] });
  assert.deepEqual(d.backlog.in_iteration, { state: 'no-active-iteration' });
  assert.deepEqual(d.backlog.outside_iteration.map((/** @type {any} */ i) => i.number), [1]);
  assert.deepEqual(d.cost.active_iteration, { state: 'no-active-iteration' });
});

test('with no active iteration, an Issue with no milestone is listed as outside it', () => {
  const w = world();
  w.milestones = [milestone(1)];
  // Milestone 1 holds no ready Issue, so no iteration is active.
  w.issues = [issue(1, { milestone: { number: 1 } }), issue(2), issue(3)];
  const d = doc(w);
  assert.deepEqual(d.iterations.active, { state: 'no-active-iteration' });
  assert.deepEqual(d.backlog.in_iteration, { state: 'no-active-iteration' });
  assert.deepEqual(d.backlog.outside_iteration.map((/** @type {any} */ i) => i.number), [1, 2, 3]);
});

test('the active iteration is the lowest open milestone holding an eligible Issue; no due date is "not set"', () => {
  const w = world();
  w.milestones = [milestone(3), milestone(1, { state: 'closed', closed_at: '2026-11-01T01:00:00Z' }), milestone(2), milestone(4, { due_on: '2026-11-30T08:00:00Z' })];
  const open = (/** @type {number} */ number, /** @type {number} */ m, /** @type {string[]} */ labels) =>
    issue(number, { milestone: { number: m }, labels: labels.map((name) => ({ name })) });
  w.issues = [
    open(1, 1, ['loop', 'ready']), // a closed milestone
    open(2, 2, ['loop']), // not ready
    open(3, 3, ['product', 'ready', 'sp:5', 'blocked']),
    open(4, 4, ['loop', 'ready']),
    issue(5, { state: 'closed', closed_at: '2026-11-02T00:00:00Z', milestone: { number: 3 }, labels: [] }),
  ];
  const d = doc(w);
  assert.deepEqual(d.iterations.active, { state: 'active', number: 3, title: 'sprint-3' });
  assert.deepEqual(d.iterations.list.map((/** @type {any} */ m) => [m.number, m.due_on, m.issues_open, m.issues_closed]),
    [[1, 'not set', 1, 0], [2, 'not set', 1, 0], [3, 'not set', 1, 1], [4, '2026-11-30T08:00:00Z', 1, 0]]);
  assert.deepEqual(d.backlog.in_iteration, [{ number: 3, url: 'https://github.com/acme/widgets/issues/3', type: 'product', ready: true, blocked: true, estimate: 5 }]);
  assert.deepEqual(d.backlog.outside_iteration.map((/** @type {any} */ i) => [i.number, i.estimate]), [[1, null], [2, null], [4, null]]);
});

test('the loop mode is read at column 0, and a missing or unknown one is named', () => {
  const modes = { 'loop-mode: kanban\n': 'kanban', '~~loop-mode: scrum~~\n  loop-mode: scrum\n': 'missing', 'loop-mode: waterfall\n': 'unknown', 'loop-mode: scrum\r\n': 'scrum' };
  for (const [text, want] of Object.entries(modes)) assert.equal(doc({ ...world(), mode: text }).loop_mode, want, text);
  assert.equal(doc({ ...world(), mode: null }).loop_mode, 'missing');
  assert.equal(doc({ ...world(), docs: false }).loop_mode, 'missing');
});

test('cost that no event measured reads "not recorded", with no number to take for a zero', () => {
  const w = world();
  w.threads[1] = [comment(worklog({ usage: { usage_provenance: 'unavailable', tokens_input: null, tokens_output: null } }))];
  const d = doc(w);
  assert.deepEqual(d.cost.window, { state: 'not recorded', events: 1, events_without_session_id: 0, sessions: 1, sessions_measured: 0 });
  w.threads[1] = [comment(worklog())];
  const c = doc(w).cost.window;
  assert.deepEqual([c.state, c.tokens_input, c.list_price_usd_estimate, c.by_model, c.by_agent],
    ['recorded', 100, 'not recorded', 'not recorded', 'not recorded']);
});

test('a run counts once: the measured record posted last stands, across Issues and twice on one', () => {
  const usage = (/** @type {number} */ tokens, over = {}) => ({ usage_provenance: 'native', tokens_input: tokens, tokens_output: 1, ...over });
  const event = (/** @type {string} */ at, /** @type {number} */ issueNumber, /** @type {any} */ u, run = 'r') => ({ issue: issueNumber, at: Date.parse(at), run, usage: u });
  const c = cost([
    event('2026-11-02T12:00:00Z', 1, usage(300, { list_price_usd_estimate: 0.3, by_model: [{ model: 'm', tokens_input: 300, tokens_output: 1, list_price_usd_estimate: 0.3 }], by_agent: [{ agent: 'qa', tokens_input: 200 }] })),
    event('2026-11-02T10:00:00Z', 1, usage(100)),
    event('2026-11-02T11:00:00Z', 2, usage(200)),
    event('2026-11-02T13:00:00Z', 2, { usage_provenance: 'unavailable' }),
    event('2026-11-02T13:00:00Z', 3, usage(7, { list_price_usd_estimate: -1 }), 's'),
    event('2026-11-02T13:00:00Z', 3, usage(1000), ''),
  ]);
  assert.deepEqual([c.events, c.events_without_session_id, c.sessions, c.sessions_measured, c.tokens_input, c.tokens_output, c.list_price_usd_estimate, c.sessions_with_list_price],
    [6, 1, 2, 2, 307, 2, 0.3, 1]);
  assert.deepEqual(c.by_model, [{ model: 'm', tokens_input: 300, tokens_output: 1, list_price_usd_estimate: 0.3, sessions: 1, sessions_with_list_price: 1 }]);
  assert.deepEqual(c.by_agent, [{ agent: 'qa', tokens_input: 200 }]);
});

test('a citation is every number after a keyword, anywhere, lists included', () => {
  const body = 'Text (Refs #849). `Refs` #850, #842 and #3 & #4\n**Closes:** #5 #6\nfixes#7, #1\nsuffix #8 referring #9 see #11\nRefs acme/x#12';
  assert.deepEqual(citedIssues(body, 1), [3, 4, 5, 6, 7, 842, 849, 850]);
});

/** A world whose slice #10 has this body; Issues 1 and 2 opened before it, 3 after it. Only Issue 2 is ready. */
function cites(/** @type {string} */ body) {
  const w = world();
  w.issues = [issue(1), issue(2), issue(3, { created_at: '2026-11-02T10:05:00Z' })];
  w.pulls = [pull(10, { body })];
  w.timelines = { 1: [], 2: [ready(), sized, placed], 3: [] };
  return doc(w);
}
const outcome = (/** @type {any} */ d, /** @type {string} */ id) => (rule(d, id).not_readable ? 'not-readable' : happened(d, id)[0] ?? null);
const outcomes = (/** @type {any} */ d) => ['issue-first', 'issue-ready', 'issue-estimated', 'issue-in-sprint'].map((id) => outcome(d, id));

test('citations inside a line, both ready: nothing is published as a departure', () => {
  const d = cites('- cloud first (Refs #2).\n- other work (Refs #2).');
  assert.deepEqual(outcomes(d), Array(4).fill('not-readable'));
  // Issue #2 has no build and no usage event, so those two are not met on either reading.
  assert.deepEqual(d.departures.map((/** @type {any} */ x) => [x.rule, x.happened]),
    [['build-recorded', 'no-build-event'], ['usage-recorded', 'no-usage-event']]);
});

test('a list on one line whose second Issue was ready', () => {
  const d = cites('Refs #1, #2');
  assert.deepEqual(outcomes(d), [null, 'not-readable', 'not-readable', 'not-readable']);
  assert.deepEqual(d.days[0].slices_with_ready, { count: 0, of: 1, numbers: [], not_readable: 1, not_readable_numbers: [10] });
});

test('an older Issue cited inside a line: no-reference is not published', () => {
  const d = cites('It changes a name. Refs #1. The record is elsewhere.');
  assert.equal(outcome(d, 'issue-first'), 'not-readable');
  assert.deepEqual(happened(d, 'issue-first'), []);
});

test('an older and a newer Issue cited: which one describes the change is not read', () => {
  for (const body of ['Refs #1\nRefs #3', 'Refs #1\nand (Refs #3)', 'Refs #3\nRefs #1']) {
    const d = cites(body);
    assert.equal(outcome(d, 'issue-first'), 'not-readable', body);
    assert.deepEqual(happened(d, 'issue-first'), []);
  }
  // Only a newer one: a departure, as before.
  assert.deepEqual(happened(cites('Refs #3'), 'issue-first'), ['issue-opened-after-pull-request']);
});

test('both readings agree: the departure stands, with every cited Issue', () => {
  const d = cites('Refs #1\nSee also (Refs #999).');
  assert.deepEqual(happened(d, 'issue-ready'), ['never-labelled']);
  assert.deepEqual(d.departures.find((/** @type {any} */ x) => x.rule === 'issue-ready').issues, [1]);
});

test('a departure both readings give lists every cited Issue, one cited inside a line included', () => {
  const w = world();
  w.issues = [issue(1), issue(4)];
  w.pulls = [pull(10, { body: 'Refs #1\nSee also (Refs #4).' })];
  w.timelines = { 1: [], 4: [] };
  const found = doc(w).departures.find((/** @type {any} */ x) => x.rule === 'issue-ready');
  assert.deepEqual([found.happened, found.issues], ['never-labelled', [1, 4]]);
});

test('both readings depart for different reasons: a departure, in the wider reading\'s words', () => {
  const d = cites('It changes a name (Refs #1).');
  // Line starts read no citation; the whole body reads Issue #1, never ready, with no build event.
  assert.deepEqual(happened(d, 'issue-ready'), ['never-labelled']);
  assert.deepEqual(happened(d, 'issue-estimated'), ['no-estimate-at-open']);
  assert.deepEqual(happened(d, 'issue-in-sprint'), ['no-milestone-at-open']);
  const w = world();
  w.pulls = [pull(10, { body: 'A name changes (Refs #1).' })];
  w.threads = { 10: [comment(gate())] };
  const e = doc(w);
  assert.deepEqual(happened(e, 'build-recorded'), ['no-build-event']);
  assert.deepEqual(happened(e, 'usage-recorded'), ['no-usage-event']);
  assert.equal(rule(e, 'build-recorded').not_readable, 0);
  assert.deepEqual(e.departures.find((/** @type {any} */ x) => x.rule === 'build-recorded').issues, [1]);
});

test('the build and usage rules take the second reading too', () => {
  const w = world();
  w.issues = [issue(1), issue(2)];
  w.pulls = [pull(10, { body: 'Refs #1, #2' })];
  w.threads = { 2: [comment(worklog())], 10: [comment(gate())] };
  const d = doc(w);
  for (const id of ['build-recorded', 'usage-recorded']) assert.equal(outcome(d, id), 'not-readable', id);
});

test('the header states what the figures cannot tell', () => {
  const { limits } = doc(world());
  for (const part of ['their costs are not added', 'posts its total on one of them', 'correction event is not applied',
    'not only the active sprint', 'can be followed while the cost reads not recorded', 'counts each session once']) {
    assert.ok(limits.some((/** @type {string} */ l) => l.includes(part)), part);
  }
});

test('by_session has one row per measured run, in a fixed order, and a partial split shows', () => {
  const usage = (/** @type {number} */ tokens, over = {}) => ({ usage_provenance: 'native', tokens_input: tokens, tokens_output: 1, ...over });
  const event = (/** @type {string} */ at, /** @type {number} */ issueNumber, /** @type {any} */ u, /** @type {string} */ run) =>
    ({ issue: issueNumber, at: Date.parse(at), run, usage: u });
  const models = [{ model: 'm', tokens_input: 500, tokens_output: 1, list_price_usd_estimate: null }];
  const agents = [{ agent: 'qa', tokens_input: 100 }, { agent: 'custom', tokens_input: 50 }];
  const events = [
    event('2026-11-02T10:00:00Z', 9, usage(70), 'zz'),
    event('2026-11-02T10:00:00Z', 2, usage(400, { by_model: models }), 'b'),
    // The same run, read later: it adds by_agent, stands, and nothing is counted twice.
    event('2026-11-02T11:00:00Z', 2, usage(500, { by_model: models, by_agent: agents, list_price_usd_estimate: 2 }), 'b'),
    event('2026-11-02T10:00:00Z', 2, usage(30, { by_model: [], by_agent: [] }), 'a b ' + SECRET),
    event('2026-11-02T10:00:00Z', 1, { usage_provenance: 'unavailable', by_agent: agents }, 'u'),
  ];
  const c = cost(events);
  assert.deepEqual([c.sessions, c.sessions_measured, c.sessions_with_list_price, c.sessions_with_by_model, c.sessions_with_by_agent, c.tokens_input],
    [4, 3, 1, 1, 1, 600]);
  assert.deepEqual(c.by_agent, [{ agent: 'custom', tokens_input: 50 }, { agent: 'qa', tokens_input: 100 }]);
  assert.deepEqual(c.by_agent_coverage, { tokens_input_in_by_agent: 150, tokens_input_of_those_sessions: 500 });
  const model = { model: 'm', tokens_input: 500, tokens_output: 1, list_price_usd_estimate: 'not recorded' };
  assert.deepEqual(c.by_model, [{ ...model, sessions: 1, sessions_with_list_price: 0 }]);
  assert.deepEqual(c.by_session, [
    { session_id: 'other', issue: 2, tokens_input: 30, tokens_output: 1, list_price_usd_estimate: 'not recorded', by_model: 'not recorded', by_agent: 'not recorded' },
    { session_id: 'b', issue: 2, tokens_input: 500, tokens_output: 1, list_price_usd_estimate: 2, by_model: [model], by_agent: c.by_agent },
    { session_id: 'zz', issue: 9, tokens_input: 70, tokens_output: 1, list_price_usd_estimate: 'not recorded', by_model: 'not recorded', by_agent: 'not recorded' },
  ]);
  assert.deepEqual(cost([...events].reverse()).by_session, c.by_session);
  assert.equal(cost([event('2026-11-02T10:00:00Z', 9, usage(70), 'zz')]).by_agent_coverage, 'not recorded');
});

test('the header says what by_agent cannot tell', () => {
  assert.ok(doc(world()).limits.includes('by_agent counts input tokens only, cache included, and can be partial.'));
});

test('an untrusted comment counts for nothing: no cost, no build event, no verdict', () => {
  const w = world();
  w.threads = { 1: [comment(worklog(), undefined, 'NONE')], 10: [comment(gate(), undefined, 'CONTRIBUTOR')] };
  const d = doc(w);
  assert.equal(d.cost.window.state, 'not recorded');
  assert.equal(d.cost.window.events, 0);
  assert.deepEqual(happened(d, 'build-recorded'), ['no-build-event']);
  assert.deepEqual(happened(d, 'usage-recorded'), ['no-usage-event']);
  assert.deepEqual(happened(d, 'gate-approved-head'), ['no-verdict']);
});

test('an event of the shape a project thread posts is read whole, split by model and agent', () => {
  // The usage a thread records, as method/skills/worklog states it: held to the contract's own schema.
  const usage = { usage_provenance: 'native', model: null, effort: 'medium', tokens_input: 1120, tokens_output: 28, credits: null,
    list_price_usd_estimate: 0.300001,
    by_model: [{ model: 'claude-haiku-4-5', tokens_input: 10, tokens_output: 3, list_price_usd_estimate: 0.000001 },
      { model: 'claude-opus-5-5', tokens_input: 1110, tokens_output: 25, list_price_usd_estimate: 0.3 }],
    by_agent: [{ agent: 'custom', tokens_input: 20 }, { agent: 'main', tokens_input: 1000 }, { agent: 'phw:software-engineer', tokens_input: 100 }] };
  const event = { schema_version: 1, event_id: 'widgets-1-checkpoint-20261102t103000z', issue: REPO + '#1',
    timestamp: '2026-11-02T10:30:00Z', event_type: 'checkpoint', stage: 'build', run_id: 'sess-1', attempt_id: 'initial',
    attribution: { harness: 'Claude Code', runtime_version: '1', plugin: { version: 'unknown', source_revision: 'unknown' },
      persona: 'orchestrator', provenance: 'declared' },
    revision: { repository: REPO, branch: 'b', commit: HEAD }, evidence: ['lower bound'], handoff: { state: 'open', to: null }, usage };
  assert.deepEqual(validate(EVENT_SCHEMA, event), []);
  const w = world();
  w.threads[1] = [comment('<!-- worklog-event:v1 -->\n```json\n' + JSON.stringify(event, null, 2) + '\n```')];
  const c = doc(w).cost.window;
  assert.deepEqual([c.state, c.sessions_measured, c.tokens_input, c.tokens_output, c.list_price_usd_estimate], ['recorded', 1, 1120, 28, 0.300001]);
  assert.deepEqual(c.by_model, usage.by_model.map((m) => ({ ...m, sessions: 1, sessions_with_list_price: 1 })));
  assert.deepEqual(c.by_agent, usage.by_agent);
  assert.deepEqual(c.by_agent_coverage, { tokens_input_in_by_agent: 1120, tokens_input_of_those_sessions: 1120 });
  assert.deepEqual(c.by_session, [{ session_id: 'sess-1', issue: 1, tokens_input: 1120, tokens_output: 28, list_price_usd_estimate: 0.300001,
    by_model: usage.by_model, by_agent: usage.by_agent }]);
});

test('the window cost leaves out what was posted outside the window', () => {
  const w = world();
  w.threads[1] = [comment(worklog(), '2026-11-01T23:59:59Z'), comment(worklog({ run_id: 'b' }), '2026-11-03T00:00:00Z')];
  assert.equal(doc(w).cost.window.events, 0);
});

test('"had ready" is the state when the pull request opened', () => {
  /** @type {[any[], string[]][]} */
  const cases = [
    [[ready()], []],
    [[ready(), unready('2026-11-02T09:00:00Z')], ['removed-before-open']],
    [[ready(), unready('2026-11-02T09:00:00Z'), ready('2026-11-02T09:30:00Z')], []],
    [[ready(), unready('2026-11-02T10:30:00Z')], []],
    [[ready('2026-11-02T10:00:01Z')], ['labelled-after-open']],
    [[], ['never-labelled']],
  ];
  for (const [events, want] of cases) {
    const w = world();
    w.timelines[1] = [...events, sized, placed];
    const d = doc(w);
    assert.deepEqual(happened(d, 'issue-ready'), want, JSON.stringify(events));
    assert.equal(d.days[0].slices_with_ready.count, want.length ? 0 : 1);
  }
});

test('a timeline of more than 100 events is read whole', () => {
  const w = world();
  w.timelines[1] = [ready(), ...Array.from({ length: 100 }, () => ({ event: 'commented', created_at: '2026-11-01T11:00:00Z' })), unready('2026-11-02T09:00:00Z'), sized, placed];
  assert.deepEqual(happened(doc(w), 'issue-ready'), ['removed-before-open']);
});

test('more than 100 Issues are read whole', () => {
  const w = world();
  w.issues = Array.from({ length: 230 }, (_, i) => issue(i + 100, { created_at: '2026-11-02T01:00:00Z' })).concat(w.issues);
  w.milestones = [milestone(1)];
  const d = doc(w);
  assert.equal(d.days[0].issues_opened.count, 230);
  assert.equal(d.backlog.outside_iteration.length, 231);
});

test('each rule departs alone, with the pull request and the Issue it names', () => {
  const late = { created_at: '2026-11-02T10:00:00Z' };
  const d1 = doc({ ...world(), issues: [issue(1, late)] });
  assert.deepEqual(d1.departures.find((/** @type {any} */ x) => x.rule === 'issue-first'), { rule: 'issue-first', pull: 10,
    url: 'https://github.com/acme/widgets/pull/10', issues: [1], expected: 'issue-opened-before-pull-request', happened: 'issue-opened-after-pull-request' });
  assert.deepEqual(happened(d1, 'issue-ready'), ['no-issue-before-pull-request']);

  const w = world();
  w.timelines[1] = [ready()];
  const d2 = doc(w);
  assert.deepEqual(happened(d2, 'issue-estimated'), ['no-estimate-at-open']);
  assert.deepEqual(happened(d2, 'issue-in-sprint'), ['no-milestone-at-open']);
  w.timelines[1] = [ready(), sized, placed, { event: 'demilestoned', created_at: '2026-11-02T09:00:00Z' }];
  assert.deepEqual(happened(doc(w), 'issue-in-sprint'), ['no-milestone-at-open']);
  w.issues = [issue(1, { labels: [{ name: 'content' }] })];
  assert.equal(rule(doc(w), 'issue-in-sprint').total, 0);

  w.threads[1] = [comment(worklog({ stage: 'review', usage: undefined }))];
  const d3 = doc(w);
  assert.deepEqual(happened(d3, 'build-recorded'), ['no-build-event']);
  assert.deepEqual(happened(d3, 'usage-recorded'), ['no-usage-event']);
});

test('the estimate and the sprint are judged on the Issue that was ready, not on another one cited', () => {
  const w = world();
  w.issues = [issue(1), issue(2)];
  w.pulls = [pull(10, { body: 'Refs #1\nRefs #2' })];
  w.timelines = { 1: [ready()], 2: [sized, placed] };
  const d = doc(w);
  assert.deepEqual(happened(d, 'issue-ready'), []);
  assert.deepEqual(happened(d, 'issue-estimated'), ['no-estimate-at-open']);
  assert.deepEqual(happened(d, 'issue-in-sprint'), ['no-milestone-at-open']);
});

test('a reference to a pull request, to nothing, or no reference is a departure, not a failed read', () => {
  for (const [body, want] of [['Refs #11', 'reference-is-not-an-issue'], ['Refs #999', 'reference-is-not-an-issue'], [SECRET, 'no-reference']]) {
    const w = world();
    w.pulls = [pull(10, { body }), pull(11, { merged_at: null })];
    const d = doc(w);
    assert.deepEqual(happened(d, 'issue-first'), [want], body);
    assert.deepEqual(d.departures.find((/** @type {any} */ x) => x.rule === 'issue-first').issues, []);
    assert.deepEqual(happened(d, 'build-recorded'), [want]);
  }
});

test('only the merged slices are judged; another base is only counted', () => {
  const w = world();
  w.pulls = [pull(10, { base: { ref: 'main' } }), pull(11, { merged_at: null })];
  const d = doc(w);
  assert.deepEqual([d.days[0].slices_merged.count, d.days[0].other_merged.count], [0, 1]);
  assert.deepEqual(d.rules.map((/** @type {any} */ r) => r.total), Array(7).fill(0));
  const other = doc(w, [...ARGS, '--slice-branch=main']);
  assert.deepEqual([other.days[0].slices_merged.count, other.days[0].other_merged.count], [1, 0]);
});

test('the gate rule reads the newest trusted verdict posted before the merge, at the merged head', () => {
  const at = (/** @type {string} */ body, when = '2026-11-02T10:30:00Z', who = 'OWNER') => ({ body, createdAt: when, authorAssociation: who });
  const merged = Date.parse('2026-11-02T11:00:00Z');
  const judged = (/** @type {any[]} */ ...list) => gateAtMerge(list, HEAD, merged);
  assert.equal(judged(at(gate())), null);
  assert.equal(judged(at(gate()), at(gate('REQUEST-CHANGES'))), 'request-changes');
  assert.equal(judged(at(gate('APPROVE-AND-MERGE', 'b'.repeat(40)))), 'not-readable');
  assert.equal(judged(at(gate('APPROVE-AND-MERGE', 'b'.repeat(12)))), 'malformed-verdict');
  assert.equal(judged(at(gate('REQUEST-CHANGES', 'b'.repeat(40)))), 'verdict-for-another-head');
  assert.equal(judged(at(gate(), '2026-11-02T11:00:01Z')), 'no-verdict');
  assert.equal(judged(at('> ' + gate())), 'no-verdict');
  assert.equal(judged(at(gate('Looks fine'))), 'malformed-verdict');
  assert.equal(judged(at(gate('APPROVE-PENDING-HUMAN'))), 'not-readable');
  assert.equal(judged(at(gate('APPROVE-EXECUTOR-BLOCKED'))), 'not-readable');
  const w = world();
  w.threads[10] = [comment(gate('APPROVE-PENDING-HUMAN'))];
  const d = doc(w);
  assert.deepEqual(rule(d, 'gate-approved-head'), { id: 'gate-approved-head', source: 'github: Merge authority', followed: 0, total: 1, not_readable: 1 });
  assert.deepEqual(d.departures, []);
});

test('a day is the local day of the zone, given to the search with its offset', () => {
  const w = world();
  // 2026-11-03T02:30Z is still 2 November in Sao Paulo, and 2026-11-02T02:30Z is still 1 November.
  w.issues = [issue(1, { created_at: '2026-11-02T02:30:00Z' }), issue(2, { created_at: '2026-11-03T02:30:00Z' }),
    issue(3, { state: 'closed', created_at: '2026-11-01T00:00:00Z', closed_at: '2026-11-02T03:00:00Z' })];
  const d = doc(w, [...ARGS, '--time-zone', 'America/Sao_Paulo']);
  assert.equal(d.time_zone, 'America/Sao_Paulo');
  assert.deepEqual(d.days[0].issues_opened.numbers, [2]);
  assert.deepEqual(d.days[0].issues_closed.numbers, [3]);
  assert.equal(d.days[0].issues_opened.search, 'repo:acme/widgets is:issue created:2026-11-02T00:00:00-03:00..2026-11-02T23:59:59-03:00');
  assert.deepEqual(doc(w).days[0].issues_opened.numbers, [1]);
});

test('daylight saving: each end of a day takes its own offset, and a skipped midnight starts an hour later', () => {
  const range = (/** @type {string} */ zone, /** @type {string} */ day, /** @type {string} */ next) => {
    const c = clock(zone);
    return [c.local(c.startOfDay(day)).stamp, c.local(c.startOfDay(next) - 1000).stamp, (c.startOfDay(next) - c.startOfDay(day)) / 3600000];
  };
  assert.deepEqual(range('America/New_York', '2026-03-08', '2026-03-09'), ['2026-03-08T00:00:00-05:00', '2026-03-08T23:59:59-04:00', 23]);
  assert.deepEqual(range('America/New_York', '2026-11-01', '2026-11-02'), ['2026-11-01T00:00:00-04:00', '2026-11-01T23:59:59-05:00', 25]);
  assert.deepEqual(range('America/Havana', '2026-03-08', '2026-03-09'), ['2026-03-08T01:00:00-04:00', '2026-03-08T23:59:59-04:00', 23]);
  assert.deepEqual(range('Asia/Kolkata', '2026-11-02', '2026-11-03')[0], '2026-11-02T00:00:00+05:30');
  const [day] = doc(world(), ['--repo=' + REPO, '--since=2026-03-08', '--until=2026-03-08', '--time-zone=America/New_York']).days;
  assert.equal(day.issues_opened.search, 'repo:acme/widgets is:issue created:2026-03-08T00:00:00-05:00..2026-03-08T23:59:59-04:00');
});

test('a day not yet over is partial, and the window never passes today', () => {
  const d = doc(world(), ['--repo=' + REPO, '--since=2026-11-04', '--until=2026-11-05']);
  assert.deepEqual(d.days.map((/** @type {any} */ x) => [x.date, x.partial]), [['2026-11-04', false], ['2026-11-05', true]]);
  assert.equal(read(world(), ['--repo=' + REPO, '--since=2026-11-05', '--until=2026-11-06']).code, 2);
});

test('a failed read, a malformed page or a cut listing prints nothing and exits non-zero', () => {
  const w = world();
  w.milestones = [milestone(1)];
  w.issues = [issue(1, { milestone: { number: 1 }, labels: [{ name: 'loop' }, { name: 'ready' }] })];
  /** @type {string[]} */
  const calls = [];
  assert.equal(read(w, ARGS, {}, calls).code, 0);
  const endpoints = [...new Set(calls.map((c) => c.split(' ')[1].replace('repos/' + REPO + '/', '')))];
  assert.deepEqual(endpoints.sort(byCodeUnit), ['contents', 'contents/docs', 'contents/docs/loop-mode.md', 'issues', 'issues/1/comments',
    'issues/1/timeline', 'issues/10/comments', 'issues/comments', 'milestones', 'pulls']);
  for (const endpoint of endpoints) {
    for (const broken of [{ fail: endpoint }, { junk: endpoint }, { junk: endpoint, text: 'cut{' }, { junk: endpoint, text: '[null]' }, { junk: endpoint, text: '[{"x":"' + SECRET + '"}]' }]) {
      // A list of unknown entries is a valid folder listing: it holds neither name.
      if (broken.text?.startsWith('[{') && (endpoint === 'contents' || endpoint === 'contents/docs' || endpoint.endsWith('/timeline') || endpoint.endsWith('/comments') && endpoint !== 'issues/comments')) continue;
      const r = read(w, ARGS, broken);
      assert.deepEqual([r.code, r.out], [2, ''], JSON.stringify(broken));
      assert.ok(!r.err.includes(SECRET), r.err);
    }
  }
});

test('a listing that lost the pull requests, or repeats an entry, is not reported', () => {
  assert.deepEqual([read({ ...world(), noPulls: true }).code, read({ ...world(), noPulls: true }).out], [2, '']);
  const twice = world();
  twice.issues = [issue(1), issue(1)];
  assert.deepEqual([read(twice).code, read(twice).out], [2, '']);
});

test('a bad argument is a usage error, and no read is made', () => {
  const bad = [[], ['--repo=' + REPO], [...ARGS, '--time-zone=Mars/Base'], [...ARGS, '--time-zone=+03:00'], [...ARGS, '--slice-branch=x y'],
    [...ARGS, '--git=.'], ['--repo=' + REPO, '--since=2026-11-03', '--until=2026-11-02'], ['--repo=' + REPO, '--since=2026-02-30', '--until=2026-11-02']];
  for (const args of bad) {
    /** @type {string[]} */
    const calls = [];
    const r = read(world(), args, {}, calls);
    assert.deepEqual([r.code, r.out, calls.length], [2, '', 0], args.join(' '));
    assert.match(r.err, /usage:/);
  }
});

/** A world that reaches most branches of the document: two milestones, rules kept, broken and unreadable, measured and unmeasured usage. */
function richWorld() {
  const w = world();
  w.milestones = [milestone(1, { state: 'closed', closed_at: '2026-11-02T12:00:00Z' }), milestone(2, { due_on: '2026-11-09T00:00:00Z' })];
  w.issues = [issue(1, { state: 'closed', closed_at: '2026-11-02T11:00:00Z', milestone: { number: 1 } }), issue(2, { milestone: { number: 2 },
    labels: ['loop', 'ready', 'sp:5'].map((name) => ({ name })) }), issue(3, { created_at: '2026-11-02T10:05:00Z' })];
  w.pulls = [pull(10), pull(11, { body: 'Refs #3' }), pull(12, { body: 'Refs #2\nand (Refs #1)' }), pull(13, { body: 'none', base: { ref: 'main' } })];
  w.timelines[2] = [placed, { event: 'demilestoned', created_at: '2026-11-02T09:00:00Z', milestone: { title: 'sprint-1' } }];
  w.threads[2] = [comment(worklog({ run_id: 'run-2', usage: { usage_provenance: 'native', tokens_input: 40, tokens_output: 4, list_price_usd_estimate: 0.5,
    by_model: [{ model: 'm', tokens_input: 40, tokens_output: 4, list_price_usd_estimate: 0.5 }], by_agent: [{ agent: 'main', tokens_input: 30 }] } })),
  comment(worklog({ run_id: 'run-3', usage: { usage_provenance: 'unavailable', tokens_input: null, tokens_output: null } }))];
  w.threads[12] = [comment(gate('REQUEST-CHANGES'))];
  return w;
}

test('without --by-iteration the document is byte for byte the one on file', () => {
  // The file is the output of the script at 5dd453ae, the revision before #913, over the same world, with what #888 added:
  // the counts of sessions with a list price, in all and for each model, and the limit that names them.
  const before = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'follow-up-report', 'before-by-iteration.json'), 'utf8');
  const r = read(richWorld(), ['--repo=' + REPO, '--since=2026-11-01', '--until=2026-11-03', '--time-zone=America/Sao_Paulo']);
  assert.equal(r.code, 0, r.err);
  assert.equal(r.out, before.replace(/\r\n/g, '\n'));
});

const BY = ['--repo=' + REPO, '--by-iteration'];
const moved = (/** @type {'milestoned' | 'demilestoned'} */ event, /** @type {string} */ title, /** @type {string} */ at) => ({ event, created_at: at, milestone: { title } });
const priced = (/** @type {string} */ run, /** @type {number} */ tokens, /** @type {number | null} */ usd) => worklog({ run_id: run,
  usage: { usage_provenance: 'native', tokens_input: tokens, tokens_output: 1, ...(usd === null ? {} : { list_price_usd_estimate: usd }) } });

/**
 * Three sprints. x-sprint-1 runs on 1 and 2 November and overlaps x-sprint-2 on the 2nd; x-sprint-2 closes on the 3rd;
 * x-sprint-3 is open from the 4th. A milestone that is not a sprint stays open all along.
 * @returns {any}
 */
function sprints() {
  const w = world();
  w.milestones = [
    milestone(1, { title: 'x-sprint-1', state: 'closed', created_at: '2026-11-01T00:00:00Z', closed_at: '2026-11-03T00:00:00Z' }),
    milestone(2, { title: 'x-sprint-2', state: 'closed', created_at: '2026-11-02T00:00:00Z', closed_at: '2026-11-04T00:00:00Z' }),
    milestone(3, { title: 'x-sprint-3', created_at: '2026-11-04T00:00:00Z' }),
    milestone(4, { title: 'due-date-probe', created_at: '2026-10-01T00:00:00Z' }),
  ];
  w.issues = [1, 2, 3, 4].map((n) => issue(n, { created_at: '2026-10-30T00:00:00Z' }));
  w.timelines = {
    1: [ready(), sized, moved('milestoned', 'x-sprint-1', '2026-11-01T01:00:00Z')],
    2: [moved('milestoned', 'x-sprint-2', '2026-11-02T01:00:00Z')],
    3: [],
    4: [moved('milestoned', 'due-date-probe', '2026-11-01T01:00:00Z')],
  };
  w.pulls = [];
  w.threads = {};
  return w;
}
const at = (/** @type {number} */ number, /** @type {string} */ merged, /** @type {string} */ body, over = {}) =>
  pull(number, { created_at: merged, merged_at: merged, body, ...over });
const sprint = (/** @type {any} */ d, /** @type {number} */ n) => d.sprints.find((/** @type {any} */ s) => s.number === n);
const given = (/** @type {any} */ d) => Object.fromEntries(d.sprints.map((/** @type {any} */ s) => [s.title, s.pulls.numbers]));

test('by iteration: the cited Issue decides, then the only sprint open, and an overlap is shared out to nobody', () => {
  const w = sprints();
  w.pulls = [
    at(10, '2026-11-01T12:00:00Z', 'Refs #3'), // no sprint on its Issue: only sprint 1 is open
    at(11, '2026-11-02T12:00:00Z', 'Refs #3'), // the same, while sprints 1 and 2 are both open
    at(12, '2026-11-02T12:00:00Z', 'Refs #2'), // its Issue decides, in the overlap
    at(13, '2026-11-02T12:00:00Z', 'Refs #1\nRefs #2'), // two sprints
    at(14, '2026-11-03T12:00:00Z', 'Refs #1'), // its Issue's sprint is closed already, and still decides
    at(15, '2026-11-03T12:00:00Z', 'no citation'),
    at(16, '2026-11-03T12:00:00Z', 'Refs #4'), // a milestone that is not a sprint
    at(17, '2026-11-03T12:00:00Z', 'Refs #1', { base: { ref: 'main' } }),
    at(18, '2026-10-31T12:00:00Z', 'Refs #1'), // before the first sprint: outside the period
    at(19, '2026-11-04T12:00:00Z', 'Refs #1\nRefs #3'), // one Issue in a sprint is enough
  ];
  const d = doc(w, BY);
  assert.deepEqual([d.schema, d.state, d.slice_branch], [ITERATIONS_SCHEMA, 'listed', 'rc/next']);
  assert.deepEqual(given(d), { 'x-sprint-1': [10, 14, 19], 'x-sprint-2': [12, 15, 16], 'x-sprint-3': [] });
  assert.deepEqual([sprint(d, 1).pulls.by_issue, sprint(d, 1).pulls.by_only_open_sprint], [2, 1]);
  assert.deepEqual(d.not_given_to_one_sprint.pulls, [{ number: 11, reason: 'several-sprints-open' }, { number: 13, reason: 'issues-of-several-sprints' }]);
  assert.deepEqual(d.merged, { count: 9, to_slice_branch: 8, given_to_a_sprint: 6, not_given_to_one_sprint: 2, to_other_branches: 1 });
});

test('by iteration: a sprint with no pull request and an open one read "not recorded" and partial, never zero', () => {
  const w = sprints();
  w.pulls = [at(10, '2026-11-01T12:00:00Z', 'Refs #1')];
  const d = doc(w, BY);
  assert.deepEqual(d.sprints.map((/** @type {any} */ s) => [s.number, s.state, s.partial, s.closed_at]),
    [[1, 'closed', false, '2026-11-03T00:00:00.000Z'], [2, 'closed', false, '2026-11-04T00:00:00.000Z'], [3, 'open', true, null]]);
  for (const n of [2, 3]) {
    assert.equal(sprint(d, n).pulls.count, 0);
    assert.ok(sprint(d, n).rules.every((/** @type {any} */ r) => r.share === 'not recorded' && r.readable === 0));
    assert.equal(sprint(d, n).usage.issues_with_measured_usage.share, 'not recorded');
  }
  assert.deepEqual(sprint(d, 1).usage.per_issue.tokens_input, { value: 'not recorded', sum: 'not recorded', sessions: 0, issues: 0, numbers: [], recorded_but_left_out: [] });
  assert.equal(sprint(d, 1).usage.issues_with_measured_usage.share, 0, 'an Issue with no usage is counted, and is a true zero');
});

test('by iteration: a rule\'s share is over the pull requests that could be read, each named', () => {
  const w = sprints();
  w.issues.push(issue(5, { created_at: '2026-11-01T18:00:00Z' }));
  w.pulls = [
    at(10, '2026-11-01T12:00:00Z', 'Refs #1'),
    at(11, '2026-11-01T12:00:00Z', 'Refs #1'),
    at(12, '2026-11-01T12:00:00Z', 'Refs #3'),
    at(13, '2026-11-01T12:00:00Z', 'Refs #1\nRefs #5'), // an older and a newer Issue
  ];
  const r = sprint(doc(w, BY), 1).rules.find((/** @type {any} */ x) => x.id === 'issue-first');
  assert.deepEqual(r, { id: 'issue-first', followed: 3, readable: 3, share: 1, followed_numbers: [10, 11, 12], departed_numbers: [], not_readable_numbers: [13] });
  const s = sprint(doc(w, BY), 1).rules.find((/** @type {any} */ x) => x.id === 'issue-ready');
  assert.deepEqual([s.followed_numbers, s.departed_numbers, s.share], [[10, 11, 13], [12], 0.75]);
});

test('by iteration: usage is for each Issue that recorded the figure, each session once', () => {
  const w = sprints();
  w.pulls = [
    at(10, '2026-11-01T12:00:00Z', 'Refs #1'),
    at(11, '2026-11-01T13:00:00Z', 'Refs #1'),
    at(12, '2026-11-01T14:00:00Z', 'Refs #3'),
    at(13, '2026-11-01T15:00:00Z', 'Refs #4'),
    at(20, '2026-11-02T12:00:00Z', 'Refs #2'),
  ];
  w.issues.push(issue(6, { created_at: '2026-10-30T00:00:00Z' }));
  w.threads = {
    1: [comment(priced('a', 100, 1), '2026-11-01T12:30:00Z'), comment(priced('a', 300, 3), '2026-11-01T13:30:00Z')], // one run, read twice
    2: [comment(priced('b', 50, 5), '2026-11-02T12:30:00Z')],
    3: [comment(priced('c', 80, null), '2026-11-01T14:30:00Z')], // tokens, no price
    6: [comment(priced('d', 7000, 70), '2026-11-01T14:30:00Z')], // no pull request cites it
    4: [comment(priced('e', 9, 9), '2026-11-02T14:30:00Z')], // posted in the overlap: its pull request still gives the sprint
  };
  const d = doc(w, BY);
  const u = sprint(d, 1).usage;
  assert.deepEqual([u.sessions_measured, u.sessions_of_several_issues], [3, 0]);
  assert.deepEqual(u.issues, { count: 3, numbers: [1, 3, 4] });
  assert.deepEqual(u.issues_with_measured_usage, { count: 3, of: 3, share: 1, numbers: [1, 3, 4] });
  // Issue 1 has two pull requests and counts once.
  assert.deepEqual(u.per_issue.tokens_input, { value: 129.666667, sum: 389, sessions: 3, issues: 3, numbers: [1, 3, 4], recorded_but_left_out: [] });
  assert.deepEqual(u.per_issue.list_price_usd_estimate, { value: 6, sum: 12, sessions: 2, issues: 2, numbers: [1, 4], recorded_but_left_out: [] });
  assert.deepEqual(sprint(d, 2).usage.per_issue.list_price_usd_estimate, { value: 5, sum: 5, sessions: 1, issues: 1, numbers: [2], recorded_but_left_out: [] });
  assert.equal(d.not_given_to_one_sprint.sessions_measured, 1);
  // An Issue with one session that lacks the price gives no price.
  w.threads[1].push(comment(priced('f', 20, null), '2026-11-01T13:40:00Z'));
  assert.deepEqual(sprint(doc(w, BY), 1).usage.per_issue.list_price_usd_estimate.numbers, [4]);
});

test('by iteration: an Issue worked in two sprints counts once, whole, in the sprint of its last merge', () => {
  const w = sprints();
  w.timelines[1].push(moved('demilestoned', 'x-sprint-1', '2026-11-04T01:00:00Z'), moved('milestoned', 'x-sprint-3', '2026-11-04T01:00:00Z'));
  w.threads = { 1: [comment(priced('a', 100, 1), '2026-11-01T12:30:00Z'), comment(priced('b', 40, 2), '2026-11-04T12:30:00Z')] };
  const first = at(10, '2026-11-01T12:00:00Z', 'Refs #1');
  w.pulls = [first];
  const tokens = (/** @type {any} */ d) => d.sprints.map((/** @type {any} */ s) => s.usage.per_issue.tokens_input.sum);
  assert.deepEqual(tokens(doc(w, BY)), [140, 'not recorded', 'not recorded']);
  // The newer pull request has the lower number: the time of the merge decides.
  w.pulls = [at(9, '2026-11-04T12:00:00Z', 'Refs #1'), first];
  const d = doc(w, BY);
  assert.deepEqual(tokens(d), ['not recorded', 'not recorded', 140]);
  assert.deepEqual([sprint(d, 1).usage.issues.count, sprint(d, 1).pulls.numbers, sprint(d, 3).usage.per_issue.tokens_input.issues], [0, [10], 1]);
});

test('by iteration: an Issue mentioned in passing is not worked on, unless no Issue leads a line', () => {
  const w = sprints();
  w.threads = { 1: [comment(priced('a', 100, 1), '2026-11-01T12:30:00Z')] };
  w.pulls = [at(10, '2026-11-01T12:00:00Z', 'The text said `Refs #3` before.\n\n**Refs #1, #4**')];
  const worked = () => sprint(doc(w, BY), 1).usage.issues.numbers;
  assert.deepEqual(worked(), [1, 4]);
  w.pulls[0].body = 'This follows refs #1, and refs #3.';
  assert.deepEqual(worked(), [1, 3]);
});

test('by iteration: a second pull request on an Issue does not change its usage', () => {
  const w = sprints();
  w.threads = { 1: [comment(priced('a', 100, 1), '2026-11-01T12:30:00Z')] };
  w.pulls = [at(10, '2026-11-01T12:00:00Z', 'Refs #1')];
  const before = sprint(doc(w, BY), 1).usage;
  w.pulls.push(at(11, '2026-11-01T13:00:00Z', 'Refs #1'));
  assert.deepEqual(sprint(doc(w, BY), 1).usage, before);
  assert.equal(before.per_issue.tokens_input.value, 100);
});

test('by iteration: a run on two Issues counts once, and its total is not one Issue\'s usage', () => {
  const unavailable = worklog({ run_id: 'a', usage: { usage_provenance: 'unavailable', tokens_input: null, tokens_output: null } });
  // The other Issue holds a measured record of the run, or one that says unavailable, as the worklog skill asks.
  for (const other of [priced('a', 200, 2), unavailable]) {
    const w = sprints();
    w.pulls = [at(10, '2026-11-01T12:00:00Z', 'Refs #1'), at(11, '2026-11-01T14:00:00Z', 'Refs #3')];
    w.threads = {
      1: [comment(priced('a', 900, 9), '2026-11-01T13:30:00Z'), comment(priced('own', 10, 1), '2026-11-01T13:40:00Z')],
      2: [comment(other, '2026-11-01T13:00:00Z')],
      3: [comment(priced('c', 80, 4), '2026-11-01T14:30:00Z')],
    };
    const d = doc(w, BY);
    const u = sprint(d, 1).usage;
    assert.deepEqual([u.sessions_measured, u.sessions_of_several_issues, sprint(d, 2).usage.sessions_measured], [3, 1, 0]);
    assert.deepEqual(u.issues_with_measured_usage.numbers, [1, 3]);
    // Issue 1 is left out whole: its other session alone would understate it.
    assert.deepEqual(u.per_issue.tokens_input, { value: 80, sum: 80, sessions: 1, issues: 1, numbers: [3], recorded_but_left_out: [1] });
  }
});

test('by iteration: one row for each Issue, with its pull requests, its tokens or why not, and what departed', () => {
  const w = sprints();
  w.pulls = [at(10, '2026-11-01T12:00:00Z', 'Refs #1'), at(11, '2026-11-01T13:00:00Z', 'Refs #1'), at(12, '2026-11-01T14:00:00Z', 'Refs #3'),
    at(13, '2026-11-01T15:00:00Z', 'Refs #4')];
  w.threads = {
    1: [comment(priced('a', 100, 1), '2026-11-01T12:30:00Z'), comment(priced('own', 20, 1), '2026-11-01T13:30:00Z')],
    3: [comment(priced('b', 80, 4), '2026-11-01T14:30:00Z')],
    2: [comment(priced('b', 90, 4), '2026-11-01T14:40:00Z')], // the run of Issue 3, posted again on another
  };
  const rows = sprint(doc(w, BY), 1).issues;
  assert.deepEqual(rows.map((/** @type {any} */ r) => [r.number, r.pulls, r.tokens_input]),
    [[1, [10, 11], 120], [3, [12], 'a session of several Issues'], [4, [13], 'not recorded']]);
  assert.ok(rows[0].departed.includes('build-recorded') === false && rows[2].departed.includes('build-recorded'));
  assert.ok(rows[2].departed.includes('usage-recorded'));
  assert.deepEqual(sprint(doc(w, BY), 3).issues, []);
});

test('by iteration: one pull request that departs is enough for the Issue\'s row, when another of it does not', () => {
  const w = sprints();
  w.pulls = [at(10, '2026-11-01T12:00:00Z', 'Refs #1'), at(11, '2026-11-01T13:00:00Z', 'Refs #1')];
  w.threads = { 10: [comment(gate(), '2026-11-01T11:30:00Z')] };
  assert.ok(sprint(doc(w, BY), 1).issues[0].departed.includes('gate-approved-head'));
  w.threads[11] = [comment(gate(), '2026-11-01T12:30:00Z')];
  assert.ok(!sprint(doc(w, BY), 1).issues[0].departed.includes('gate-approved-head'));
});

const agentUse = (/** @type {string} */ run, /** @type {number} */ tokens, /** @type {[string, number][]} */ rows, over = {}) => worklog({ run_id: run,
  usage: { usage_provenance: 'native', tokens_input: tokens, tokens_output: 5, by_agent: rows.map(([agent, n]) => ({ agent, tokens_input: n })), ...over } });

test('by iteration: an Issue\'s total is split by agent over its sessions, and the part with no agent adds up to it', () => {
  const w = sprints();
  w.pulls = [at(10, '2026-11-01T12:00:00Z', 'Refs #1')];
  w.threads = { 1: [
    comment(agentUse('a', 100, [['main', 60], ['phw:quality-assurance', 30]], { main_role: 'orchestration' }), '2026-11-01T12:30:00Z'),
    comment(agentUse('b', 50, [['main', 40], ['phw:quality-assurance', 10]]), '2026-11-01T13:00:00Z'),
    comment(priced('c', 7, null), '2026-11-01T13:10:00Z'),
    comment(agentUse('d', 3, [['main', 4]]), '2026-11-01T13:20:00Z'), // more than its own total: not a split
  ] };
  const u = sprint(doc(w, BY), 1).issues[0].usage_by_agent;
  assert.deepEqual(u, { state: 'recorded', shared_total: false, sessions: 4, tokens_input: 160, by_agent: [
    { agent: 'main', main_role: 'orchestration', tokens_input: 60 }, { agent: 'main', main_role: 'unknown', tokens_input: 40 },
    { agent: 'phw:quality-assurance', tokens_input: 40 }], tokens_input_with_no_agent: 20, tokens_output: 16 });
  assert.equal(u.by_agent.reduce((/** @type {number} */ a, /** @type {any} */ r) => a + r.tokens_input, 0) + u.tokens_input_with_no_agent, u.tokens_input);
});

test('by iteration: closed Issues with no usage record, with no split and with a shared total are counted', () => {
  const w = sprints();
  const closed = { state: 'closed', closed_at: '2026-11-02T00:00:00Z' };
  w.issues = [1, 2, 3, 4, 5].map((n) => issue(n, { created_at: '2026-10-30T00:00:00Z', ...(n === 5 ? {} : closed) }));
  w.timelines = Object.fromEntries([1, 2, 3, 4, 5].map((n) => [n, [moved('milestoned', 'x-sprint-1', '2026-11-01T01:00:00Z')]]));
  w.pulls = [1, 2, 3, 4, 5].map((n) => at(9 + n, '2026-11-01T12:00:00Z', 'Refs #' + n));
  const bare = (/** @type {string} */ run) => comment(worklog({ run_id: run, usage: undefined }));
  w.threads = {
    1: [comment(agentUse('a', 10, [['main', 10]])), bare('b')],
    2: [comment(priced('b', 10, null))], // measured, no split, and its session also worked on Issue 1
    3: [comment(worklog({ run_id: 'c', usage: { usage_provenance: 'unavailable', tokens_input: null, tokens_output: null } }))],
    4: [bare('d')],
  };
  const s = sprint(doc(w, BY), 1);
  const numbers = (/** @type {number[]} */ list) => ({ count: list.length, numbers: list });
  assert.deepEqual(s.usage.closed_issues, { count: 4, with_no_usage_record: numbers([4]), with_no_split: numbers([2, 3]), with_a_shared_total: numbers([2]) });
  assert.deepEqual(s.issues.map((/** @type {any} */ i) => i.usage_by_agent.shared_total), [false, true, false, false, false], 'Issue 1 holds only the total of a session that worked on it alone');
  assert.deepEqual(s.issues.map((/** @type {any} */ i) => i.usage_by_agent.state), ['recorded', 'recorded', 'unavailable', 'not recorded', 'not recorded']);
});

test('cost says for how many sessions a model had an estimate, and how many sessions had one for only some models', () => {
  const w = world();
  const row = (/** @type {string} */ model, /** @type {number | null} */ usd) => ({ model, tokens_input: 1, tokens_output: 1, list_price_usd_estimate: usd });
  const of = (/** @type {string} */ run, /** @type {number | null} */ usd, /** @type {any[]} */ rows) => comment(worklog({ run_id: run,
    usage: { usage_provenance: 'native', tokens_input: rows.length, tokens_output: rows.length, list_price_usd_estimate: usd, by_model: rows } }));
  w.threads[1] = [of('a', null, [row('m', 2), row('n', null)]), of('b', 3, [row('m', 3)]), of('c', null, [row('n', null)])];
  const c = doc(w).cost.window;
  assert.deepEqual([c.sessions_with_list_price, c.sessions_with_partial_list_price, c.list_price_usd_estimate], [1, 1, 3]);
  assert.deepEqual(c.by_model.map((/** @type {any} */ m) => [m.model, m.list_price_usd_estimate, m.sessions, m.sessions_with_list_price]),
    [['m', 5, 2, 2], ['n', 'not recorded', 2, 0]]);
});

test('the milestone at an instant: a move in one second counts in either order, and a later one does not', () => {
  const T = '2026-11-02T10:00:00Z';
  const events = (/** @type {any[]} */ list) => list.map((e) => ({ event: e.event, at: Date.parse(e.created_at), label: '', title: e.milestone.title }));
  const first = moved('milestoned', 'a', '2026-11-01T10:00:00Z');
  for (const move of [[moved('demilestoned', 'a', T), moved('milestoned', 'b', T)], [moved('milestoned', 'b', T), moved('demilestoned', 'a', T)]]) {
    assert.equal(milestoneAt(events([first, ...move]), Date.parse(T)), 'b');
    assert.equal(milestoneAt(events([first, ...move]), Date.parse(T) - 1), 'a');
  }
  assert.equal(milestoneAt(events([first, moved('demilestoned', 'a', T)]), Date.parse(T)), null);
});

test('by iteration: a sprint title that no milestone has now is named, not taken for another sprint', () => {
  const w = sprints();
  w.timelines[1] = [moved('milestoned', 'old-sprint-1', '2026-11-01T01:00:00Z')];
  w.pulls = [at(10, '2026-11-01T12:00:00Z', 'Refs #1')];
  assert.deepEqual(doc(w, BY).not_given_to_one_sprint.pulls, [{ number: 10, reason: 'sprint-not-listed' }]);
});

test('by iteration: no sprint is said, no private text is printed, and a failed read prints nothing', () => {
  const none = doc(world(), BY);
  assert.deepEqual([none.state, 'sprints' in none], ['no-sprints', false]);
  const w = sprints();
  w.pulls = [at(10, '2026-11-01T12:00:00Z', SECRET + '\nRefs #1')];
  w.threads = { 1: [comment(priced('run ' + SECRET, 5, 1), '2026-11-01T12:30:00Z')], 10: [comment(gate(), '2026-11-01T11:30:00Z')] };
  const r = read(w, BY);
  assert.equal(r.code, 0, r.err);
  assert.equal(sprint(r.doc, 1).usage.sessions_measured, 1);
  assert.equal(sprint(r.doc, 1).rules.at(-1).share, 1);
  assert.ok(!r.out.includes(SECRET), 'the sentinel is in the output');
  for (const endpoint of ['milestones', 'pulls', 'issues', 'issues/comments', 'issues/1/timeline']) {
    for (const broken of [{ fail: endpoint }, { junk: endpoint }]) {
      const failed = read(w, BY, broken);
      assert.deepEqual([failed.code, failed.out], [2, ''], endpoint);
      assert.ok(!failed.err.includes(SECRET), endpoint);
    }
  }
});

test('--by-iteration takes no window, no zone and no value', () => {
  for (const extra of ['--since=2026-11-02', '--until=2026-11-02', '--time-zone=UTC', '--by-iteration=yes', '--slice-branch=x y']) {
    /** @type {string[]} */
    const calls = [];
    const r = read(sprints(), [...BY, extra], {}, calls);
    assert.deepEqual([r.code, r.out, calls.length], [2, '', 0], extra);
  }
  const w = sprints();
  w.pulls = [at(10, '2026-11-01T12:00:00Z', 'Refs #1', { base: { ref: 'trunk' } })];
  assert.deepEqual(given(doc(w, [...BY, '--slice-branch', 'trunk']))['x-sprint-1'], [10]);
});

test('a label set at the very instant the pull request opened counts', () => {
  const at = Date.parse('2026-11-02T10:00:00Z');
  assert.equal(stateAt([{ event: 'labeled', label: 'ready', at }], at).ready, true);
});

test('every program that carries a verdict literal is named where the merge-authority contract lists them', () => {
  const root = path.resolve(path.dirname(SCRIPT), '..', '..');
  const literals = /'(?:APPROVE-AND-MERGE|APPROVE-PENDING-HUMAN|APPROVE-EXECUTOR-BLOCKED|REQUEST-CHANGES)'/;
  const carriers = ['src', 'method/scripts', '.github/scripts']
    .flatMap((dir) => fs.readdirSync(path.join(root, dir), { recursive: true, encoding: 'utf8' }).map((f) => dir + '/' + f.split(path.sep).join('/')))
    .filter((f) => fs.statSync(path.join(root, f)).isFile() && literals.test(fs.readFileSync(path.join(root, f), 'utf8')));
  assert.ok(carriers.includes('method/scripts/effectiveness-report.js'), 'the scope is dead');
  const skill = fs.readFileSync(path.join(root, 'method', 'skills', 'github', 'SKILL.md'), 'utf8').replace(/\r\n/g, '\n');
  const from = skill.indexOf('### Where this contract is stated');
  assert.ok(from >= 0, 'the section is gone');
  const section = skill.slice(from, skill.indexOf('\n## ', from));
  for (const file of carriers) assert.ok(section.includes('`' + file + '`'), file + ' carries a verdict literal and is not listed');
});

test('the script runs from the command line', () => {
  const r = spawnSync(process.execPath, [SCRIPT, '--help'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^usage: node method\/scripts\/follow-up-report\.js/);
});
