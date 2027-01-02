// The script behind the worklog skill's usage (#864, #888): method/scripts/worklog-usage.mjs, on synthetic copies of
// a session's record. The shapes of a page and of a local log are the ones seen on 2027-01-02.
import '../helpers/isolate.js';
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { main, RATES, OPT_IN, ROLES } from '../../method/scripts/worklog-usage.mjs';
import { validate } from '../helpers/json-schema.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SCRIPT = path.join(ROOT, 'method', 'scripts', 'worklog-usage.mjs');
const SCHEMA = JSON.parse(fs.readFileSync(path.join(ROOT, 'method', 'scripts', 'worklog-contract', 'event.schema.json'), 'utf8'));
const SECRET = 'SENTINEL-TEXT';
const OPUS = 'claude-opus-5-6';
const SONNET = 'claude-sonnet-5-6';
const ENV = { CLAUDE_CODE_REMOTE_SESSION_ID: 'cse_1', CLAUDE_EFFORT: 'medium' };
const home = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'phw-864-')));
after(() => fs.rmSync(home, { recursive: true, force: true }));
let files = 0;

/** @param {string} text */
function put(text) {
  const f = path.join(home, 'page-' + files++ + '.json');
  fs.writeFileSync(f, text);
  return f;
}
/** A project folder, whose brief publishes cost or not. @param {string} [brief] */
function project(brief = OPT_IN + '\n') {
  const dir = path.join(home, 'project-' + files++);
  fs.mkdirSync(dir);
  fs.writeFileSync(path.join(dir, 'AGENTS.md'), brief);
  return dir;
}

/** A model's entry in a result event. @param {number[]} n input, written for 5 minutes, for 1 hour, read, output @param {Record<string, unknown>} [over] */
const total = ([input, m5, h1, read, output], over = {}) => ({ inputTokens: input, cacheCreationInputTokens: m5 + h1, cacheCreationEphemeral5mInputTokens: m5,
  cacheCreationEphemeral1hInputTokens: h1, cacheReadInputTokens: read, outputTokens: output, costBasis: 'list', contextWindow: 1000000, ...over });
/** What the rates give for those counts. @param {string} model @param {number[]} n */
const cost = (model, n) => n.reduce((a, x, i) => a + x * RATES[model][i], 0) / 1e6;
const at = (/** @type {number} */ minute) => '2027-01-02T10:' + String(minute).padStart(2, '0') + ':00.000Z';

/** An assistant event. @param {string} id @param {number} minute @param {number[]} n input, 5 minutes, 1 hour, read @param {{ agent?: string, model?: string }} [who] */
const said = (id, minute, [input, m5, h1, read], { agent, model = OPUS } = {}) => ({ created_at: at(minute), assistant: { uuid: id, ...(agent ? { subagent_type: agent } : {}),
  internal_anthropic_catchall: { parent_tool_use_id: agent ? 'toolu_1' : null, message: { id, model, role: 'assistant', content: [{ type: 'text', text: SECRET }],
    usage: { input_tokens: input, cache_creation_input_tokens: m5 + h1, cache_read_input_tokens: read, output_tokens: 1,
      cache_creation: { ephemeral_5m_input_tokens: m5, ephemeral_1h_input_tokens: h1 } } } } } });
/** A result event. @param {number} minute @param {Record<string, unknown>} modelUsage @param {number} [usd] */
const ended = (minute, modelUsage, usd = 0) => ({ created_at: at(minute), result: { uuid: 'r', internal_anthropic_catchall: { result: SECRET, modelUsage, total_cost_usd: usd } } });
/** @param {unknown[]} data */
const page = (data) => put(JSON.stringify({ ccr: { data, first_id: 'a', last_id: 'b', has_more: false } }));

/** @param {string[]} pages @param {{ root?: string, role?: string, env?: Record<string, string> }} [o] */
function run(pages, { root = project(), role, env = ENV } = {}) {
  let out = '';
  let err = '';
  const code = main(['--repo-root=' + root, ...(role ? ['--main-role=' + role] : []), ...pages.map((p) => '--page=' + p)], { HOME: home, ...env },
    { write: (s) => { out += s; }, error: (s) => { err += s; } });
  assert.ok(!(out + err).includes(SECRET), 'text of the conversation left the record');
  const made = out ? JSON.parse(out) : null;
  if (made) {
    assert.deepEqual(validate(SCHEMA, { schema_version: 1, event_id: 'e', issue: 'acme/site#7', timestamp: '2027-01-02T10:00:00Z', event_type: 'checkpoint', stage: 'build',
      run_id: 'r', attempt_id: 'initial', attribution: { harness: 'Claude Code', runtime_version: '1', plugin: { version: '1', source_revision: 'unknown' }, persona: 'p', provenance: 'declared' },
      revision: { repository: 'acme/site', branch: 'b', commit: null }, handoff: { state: 's', to: null }, evidence: made.evidence, usage: made.usage }), []);
  }
  return { code, err, made };
}
const agents = (/** @type {any} */ made) => made.usage.by_agent.map((/** @type {any} */ a) => [a.agent, a.tokens_input]);

const MAIN = [[2, 0, 100, 1000], [3, 0, 50, 2000]];
const GATE = [[4, 300, 0, 5000]];
const WHOLE = [9, 300, 150, 8000, 40];

test('the split adds up to the input of the newest result event, over pages in any order, each message once', () => {
  const older = page([said('m1', 1, MAIN[0]), { created_at: at(2), user: { text: SECRET } }, ended(3, { [OPUS]: total([1, 0, 0, 0, 1]) })]);
  const newer = page([said('m1', 1, MAIN[0]), said('m2', 4, MAIN[1]), said('m2', 4, MAIN[1]), said('m3', 5, GATE[0], { agent: 'phw:quality-assurance' }),
    ended(6, { [OPUS]: total(WHOLE, { costUSD: cost(OPUS, WHOLE) }) }, 1), said('m4', 7, [9, 9, 9, 9])]);
  for (const pages of [[older, newer], [newer, older]]) {
    const { code, made } = run(pages, { role: 'orchestration' });
    assert.equal(code, 0);
    assert.equal(made.run_id, 'cse_1');
    assert.equal(made.usage.main_role, 'orchestration');
    assert.deepEqual([made.usage.model, made.usage.effort, made.usage.tokens_input, made.usage.tokens_output], [OPUS, 'medium', 8459, 40]);
    assert.deepEqual(agents(made), [['main', 3155], ['phw:quality-assurance', 5304]]);
    assert.deepEqual(made.evidence, ['usage is a lower bound: the record stops before this event']);
    const input = made.usage.by_agent.map((/** @type {any} */ a) => a.input_list_price_usd_estimate);
    assert.deepEqual(input, [[5, 0, 150, 3000], [4, 300, 0, 5000]].map((n) => Math.round(cost(OPUS, n) * 1e6) / 1e6));
  }
});

test('input with no message, or a page left unread, makes the split partial, and it says so', () => {
  const { made } = run([page([said('m1', 1, MAIN[0]), ended(6, { [OPUS]: total(WHOLE), 'claude-haiku-5-5': total([500, 0, 0, 0, 9]) })])]);
  assert.deepEqual(agents(made), [['main', 1102]]);
  assert.ok(made.evidence.some((/** @type {string} */ l) => l.startsWith('by_agent partial')));
  // Messages that add to more than the total would be a wrong split: there is none.
  const over = run([page([said('m1', 1, [9999, 0, 0, 0]), ended(6, { [OPUS]: total(WHOLE) })])]).made;
  assert.ok(!('by_agent' in over.usage) && over.evidence.some((/** @type {string} */ l) => l.startsWith('no split by agent')));
});

test('an agent that is neither phw\'s nor built in is custom', () => {
  const { made } = run([page([said('m1', 1, [1, 0, 0, 0], { agent: 'client-' + SECRET }), said('m2', 1, [2, 0, 0, 0], { agent: 'Explore' }), ended(6, { [OPUS]: total([3, 0, 0, 0, 1]) })])]);
  assert.deepEqual(agents(made), [['Explore', 2], ['custom', 1]]);
});

test('each model keeps its own estimate: one with no list basis is null alone, and the total is null', () => {
  const opus = total([1, 0, 0, 0, 1], { costUSD: 1.5 });
  for (const over of [{ costBasis: undefined }, { costBasis: 'contract' }, { costBasis: 'List' }]) {
    const { made } = run([page([ended(6, { [OPUS]: opus, [SONNET]: total([2, 0, 0, 0, 2], { costUSD: 0.7, ...over }) }, 2.2)])]);
    assert.deepEqual(made.usage.by_model.map((/** @type {any} */ m) => [m.model, m.list_price_usd_estimate]), [[OPUS, 1.5], [SONNET, null]], JSON.stringify(over));
    assert.equal(made.usage.list_price_usd_estimate, null);
  }
  const both = run([page([ended(6, { [OPUS]: opus, [SONNET]: total([2, 0, 0, 0, 2], { costUSD: 0.7 }) }, 2.2)])]).made;
  assert.equal(both.usage.list_price_usd_estimate, 2.2);
});

test('totals repeated with no basis, as at the start of a turn, keep the basis of the same totals before them', () => {
  const usage = (/** @type {unknown} */ costBasis, /** @type {number} */ output = 1) => ({ [OPUS]: total([1, 0, 0, 0, output], { costUSD: 0.5, costBasis }) });
  const of = (/** @type {Record<string, unknown>[]} */ ...list) => run([page(list.map((u, i) => ended(i + 1, u)))]).made.usage.list_price_usd_estimate;
  assert.equal(of(usage('list'), usage(undefined)), 0.5);
  assert.equal(of(usage('list', 2), usage(undefined)), null, 'other totals: the basis is of other tokens');
  assert.equal(of(usage('list'), usage('contract'), usage(undefined)), null, 'the newest basis counts');
  assert.equal(of(usage('list'), usage('contract')), null);
  const short = /** @type {{ [OPUS]: Record<string, unknown> }} */ (usage(undefined));
  delete short[OPUS].outputTokens;
  assert.equal(run([page([ended(1, usage('list')), ended(2, short)])]).code, 1, 'only the basis is kept: a missing count still stops the reading');
});

test('one model under two names is one model, and has an estimate only when both names have a basis', () => {
  const entry = (/** @type {unknown} */ costBasis) => total([1, 0, 0, 0, 1], { costUSD: 0.5, costBasis });
  const of = (/** @type {unknown} */ basis) => run([page([ended(6, { [OPUS + '[1m]']: entry('list'), [OPUS]: entry(basis) })])]).made.usage;
  assert.deepEqual(of('list').by_model, [{ model: OPUS, tokens_input: 2, tokens_output: 2, list_price_usd_estimate: 1 }]);
  assert.equal(of(undefined).by_model[0].list_price_usd_estimate, null);
  assert.equal(of(undefined).list_price_usd_estimate, null);
});

test('with a list basis and no cost of a model, its estimate and the total are null', () => {
  const of = (/** @type {number} */ usd) => run([page([ended(6, { [OPUS]: total([1, 0, 0, 0, 1]) }, usd)])]).made.usage;
  assert.deepEqual([of(0.5), of(0)].map((u) => [u.list_price_usd_estimate, u.by_model[0].list_price_usd_estimate]), [[null, null], [null, null]]);
});

test('the cost of an agent\'s input is left out where a rate is missing or does not reproduce the record\'s cost', () => {
  const split = (/** @type {Record<string, unknown>} */ usage, /** @type {any[]} */ messages) => run([page([...messages, ended(6, usage)])]).made.usage.by_agent;
  const priced = (/** @type {any[]} */ rows) => rows.map((a) => [a.agent, 'input_list_price_usd_estimate' in a]);
  const one = [said('m1', 1, MAIN[0])];
  const whole = [2, 0, 100, 1000, 5];
  const right = cost(OPUS, whole);
  const at99 = (/** @type {number} */ factor) => priced(split({ [OPUS]: total(whole, { costUSD: right * factor }) }, one));
  assert.deepEqual([at99(1), at99(1.0099), at99(0.992)], [[['main', true]], [['main', true]], [['main', true]]]);
  assert.deepEqual([at99(1.02), at99(0.98)], [[['main', false]], [['main', false]]]);
  for (const over of [{ costBasis: 'contract' }, { costUSD: undefined }, { cacheCreationEphemeral5mInputTokens: undefined, cacheCreationEphemeral1hInputTokens: undefined }]) {
    assert.deepEqual(priced(split({ [OPUS]: total(whole, { costUSD: right, ...over }) }, one)), [['main', false]], JSON.stringify(over));
  }
  // An agent with one message on a model with no rate has no cost; another agent keeps its own.
  const mixed = split({ [OPUS]: total([4, 0, 200, 2000, 5], { costUSD: cost(OPUS, [4, 0, 200, 2000, 5]) }), 'claude-new-9': total([7, 0, 0, 0, 1], { costUSD: 1 }) },
    [...one, said('m2', 1, MAIN[0], { agent: 'Plan' }), said('m3', 1, [7, 0, 0, 0], { agent: 'Plan', model: 'claude-new-9' })]);
  assert.deepEqual(priced(mixed), [['Plan', false], ['main', true]]);
});

test('with no opt-in line there are tokens, in total and by model, and nothing else', () => {
  const pages = [page([said('m1', 1, MAIN[0]), ended(6, { [OPUS]: total(WHOLE, { costUSD: 1 }) }, 1)])];
  for (const root of [project('# brief\n'), project('see `' + OPT_IN + '` in the skill\n'), path.join(home, 'nowhere')]) {
    const { usage } = run(pages, { root }).made;
    assert.deepEqual([usage.tokens_input, usage.by_model[0].list_price_usd_estimate], [8459, null]);
    assert.ok(!('list_price_usd_estimate' in usage) && !('by_agent' in usage));
  }
  assert.ok(run(pages, { root: project('# x\r\n' + OPT_IN + '\r\n') }).made.usage.by_agent, 'a CRLF checkout');
  assert.ok(fs.readFileSync(path.join(ROOT, 'AGENTS.md'), 'utf8').split(/\r?\n/).includes(OPT_IN), 'phw itself opts in');
});

test('nothing measured is unavailable, never zero, and keeps the role', () => {
  for (const data of [[], [said('m1', 1, MAIN[0])], [ended(6, {})], [ended(6, { [OPUS]: total([0, 0, 0, 0, 0]) })]]) {
    const { code, made } = run([page(data)], { role: 'build' });
    assert.equal(code, 0);
    assert.deepEqual(made.usage, { usage_provenance: 'unavailable', model: null, effort: 'medium', tokens_input: null, tokens_output: null, credits: null, main_role: 'build' });
  }
  assert.equal(run([page([])]).made.usage.main_role, 'unknown');
});

test('a layout that changed stops with a fixed reason and an unavailable record, never a number', () => {
  const broken = (/** @type {(e: any) => void} */ change) => {
    const e = /** @type {any} */ (said('m1', 1, MAIN[0]));
    change(e);
    return page([e, ended(6, { [OPUS]: total(WHOLE) })]);
  };
  const inner = (/** @type {any} */ e) => e.assistant.internal_anthropic_catchall;
  const cases = [
    put('{ "' + SECRET), put('[]'), put('{"' + SECRET + '": 1}'), put('<other-session>' + SECRET), path.join(home, SECRET),
    broken((e) => { delete inner(e).message; }), broken((e) => { delete inner(e).message.id; }), broken((e) => { delete inner(e).message.usage; }),
    broken((e) => { delete inner(e).message.usage.input_tokens; }), broken((e) => { inner(e).message.usage.input_tokens = SECRET; }),
    broken((e) => { delete inner(e).parent_tool_use_id; }), broken((e) => { inner(e).message.model = 'two words ' + SECRET; }), broken((e) => { e.created_at = SECRET; }),
    page([ended(6, { [OPUS]: total(WHOLE, { outputTokens: undefined }) })]), page([ended(6, { [OPUS]: SECRET })]), page([ended(6, /** @type {any} */ (null))]),
    put(JSON.stringify({ messages: [{ agent: 'main', input_tokens: 1 }] })), put(JSON.stringify({ messages: [null] })),
  ];
  for (const [i, file] of cases.entries()) {
    const { code, err, made } = run([file]);
    assert.equal(code, 1, 'case ' + i);
    assert.match(err, /^worklog-usage: [a-z0-9_' -]+\n$/i, 'case ' + i);
    assert.equal(made.usage.usage_provenance, 'unavailable', 'case ' + i);
    assert.equal(made.usage.tokens_input, null);
  }
});

test('a page that went to no file is typed: its counts join those of the saved pages', () => {
  const whole = [5, 0, 150, 3000, 40];
  const typed = put(JSON.stringify({ modelUsage: { [OPUS]: total(whole, { costUSD: cost(OPUS, whole) }) }, created_at: at(5),
    messages: [{ id: 'm2', created_at: at(4), model: OPUS, agent: 'main', input_tokens: 3, cache_creation_input_tokens: 50, cache_read_input_tokens: 2000,
      cache_creation: { ephemeral_5m_input_tokens: 0, ephemeral_1h_input_tokens: 50 } }] }));
  const { made } = run([typed, page([said('m1', 1, MAIN[0]), ended(3, { [OPUS]: total([1, 0, 0, 0, 1]) })])]);
  assert.equal(made.usage.tokens_input, 3155);
  assert.deepEqual(made.usage.by_agent, [{ agent: 'main', tokens_input: 3155, input_list_price_usd_estimate: Math.round(cost(OPUS, [5, 0, 150, 3000]) * 1e6) / 1e6 }]);
  // A message newer than the totals is not in them, so it is charged to nobody; one with no date stops the reading.
  const late = (/** @type {object} */ over) => put(JSON.stringify({ messages: [{ id: 'm3', model: OPUS, agent: 'main', input_tokens: 900, ...over }] }));
  assert.deepEqual(run([typed, late({ created_at: at(6) }), page([said('m1', 1, MAIN[0])])]).made.usage, made.usage);
  assert.equal(run([typed, late({})]).code, 1);
});

/** A line of a local log. @param {string} id @param {string} model @param {number} input @param {number} output */
const line = (id, model, input, output) => JSON.stringify({ type: 'assistant', message: { id, model, content: [{ type: 'text', text: SECRET }],
  usage: { input_tokens: input, cache_creation_input_tokens: 100, cache_read_input_tokens: 1000, output_tokens: output } } }) + '\n';

test('the local logs: the main log and each subagent\'s, named by the file beside it, with no cost', () => {
  const dir = path.join(home, '.claude', 'projects', '-x-site');
  const sub = path.join(dir, 'sess-1', 'subagents');
  fs.mkdirSync(sub, { recursive: true });
  fs.writeFileSync(path.join(dir, 'sess-1.jsonl'), line('m1', OPUS, 3, 20) + line('m1', OPUS, 3, 20) + JSON.stringify({ type: 'user', message: { content: SECRET } }) + '\n'
    + line('m0', '<synthetic>', 0, 0) + '{"type":"assistant","mess');
  fs.writeFileSync(path.join(sub, 'agent-a1.jsonl'), line('m2', SONNET, 2, 7));
  fs.writeFileSync(path.join(sub, 'agent-a1.meta.json'), JSON.stringify({ agentType: 'phw:software-engineer', description: SECRET }));
  fs.writeFileSync(path.join(dir, 'other.jsonl'), line('m9', OPUS, 999999, 999999));
  const local = { CLAUDE_CODE_SESSION_ID: 'sess-1', CLAUDE_EFFORT: 'medium' };
  const { made } = run([], { env: local });
  assert.equal(made.run_id, 'sess-1');
  assert.deepEqual(made.usage, { usage_provenance: 'native', model: null, effort: 'medium', tokens_input: 2205, tokens_output: 27, credits: null, main_role: 'unknown',
    by_model: [{ model: OPUS, tokens_input: 1103, tokens_output: 20, list_price_usd_estimate: null }, { model: SONNET, tokens_input: 1102, tokens_output: 7, list_price_usd_estimate: null }],
    list_price_usd_estimate: null, by_agent: [{ agent: 'main', tokens_input: 1103 }, { agent: 'phw:software-engineer', tokens_input: 1102 }] });
  // A subagent that no file names keeps its tokens in the total and out of the split.
  fs.writeFileSync(path.join(sub, 'agent-a2.jsonl'), line('m3', SONNET, 1, 1));
  const partial = run([], { env: local }).made;
  assert.equal(partial.usage.tokens_input, 3306);
  assert.equal(agents(partial).length, 2);
  assert.ok(partial.evidence.some((/** @type {string} */ l) => l.startsWith('by_agent partial')));
  // Without the session's id, or with one that is a path, no log is read: never the newest one.
  for (const env of /** @type {Record<string, string>[]} */ ([{}, { CLAUDE_CODE_SESSION_ID: '../other' }, { CLAUDE_CODE_SESSION_ID: 'none' }])) assert.equal(run([], { env }).made.usage.usage_provenance, 'unavailable');
});

test('the command line: the output file, the roles and the refused arguments', () => {
  const root = project();
  const out = path.join(home, 'usage.json');
  const p = spawnSync(process.execPath, [SCRIPT, '--repo-root=' + root, '--out=' + out, '--page=' + page([ended(6, { [OPUS]: total(WHOLE) })])], { encoding: 'utf8', env: { ...process.env, ...ENV } });
  assert.equal(p.status, 0, p.stderr);
  assert.equal(fs.readFileSync(out, 'utf8'), p.stdout);
  for (const args of [[], ['--repo-root='], ['--repo-root=' + root, '--main-role=boss'], ['--repo-root=' + root, SECRET], ['--repo-root=' + root, '--out=' + path.join(home, 'no', 'folder')]]) {
    let printed = '';
    let err = '';
    assert.equal(main(args, { HOME: home }, { write: (s) => { printed += s; }, error: (s) => { err += s; } }), 2, args.join(' '));
    assert.equal(printed, '');
    assert.ok(!err.includes(SECRET));
  }
  assert.deepEqual(SCHEMA.$defs.usage.properties.main_role.enum, [...ROLES]);
});

test('the comment: written to the named file alone, and nothing is written when a part is missing', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'phw-comment-'));
  try {
    const at = (/** @type {string} */ name) => path.join(dir, name);
    const call = (/** @type {string[]} */ ...argv) => {
      let out = '', err = '';
      return { code: main(argv, {}, { write: (s) => { out += s; }, error: (s) => { err += s; } }), out, err };
    };
    const event = { event_type: 'gate_verdict', stage: 'review', attribution: { persona: 'quality-assurance' }, evidence: ['x'], handoff: { state: 'read <b> by @someone.' } };
    fs.writeFileSync(at('event.json'), JSON.stringify(event));
    fs.writeFileSync(at('usage.json'), JSON.stringify({ run_id: null, usage: { usage_provenance: 'native', tokens_input: 1234567, tokens_output: 999, list_price_usd_estimate: 0.004 }, evidence: ['y'] }));
    assert.deepEqual(call('--event=' + at('event.json'), '--usage=' + at('usage.json'), '--comment=' + at('c.md')), { code: 0, out: '', err: '' });
    const text = fs.readFileSync(at('c.md'), 'utf8');
    assert.equal(text.split('\n')[0], '**gate verdict, review**, by `quality-assurance`: read &lt;b> by @\u200bsomeone. Usage so far: 1,234,567 input tokens, 999 output tokens, under USD 0.01 at list price.');
    const record = JSON.parse(text.split('```json\n')[1].split('\n```')[0]);
    assert.deepEqual(record.evidence, ['x', 'y']);
    assert.ok(!('run_id' in record), 'a null run id replaces nothing');

    fs.writeFileSync(at('poor.json'), JSON.stringify({ stage: SECRET }));
    fs.writeFileSync(at('text.json'), JSON.stringify({ ...event, evidence: SECRET }));
    fs.writeFileSync(at('stateless.json'), JSON.stringify({ ...event, handoff: { to: null } }));
    fs.writeFileSync(at('stageless.json'), JSON.stringify({ ...event, stage: ' ' }));
    for (const [name, argv] of /** @type {[string, string[]][]} */ ([
      ['no comment file', ['--event=' + at('event.json')]], ['no event', ['--usage=' + at('usage.json'), '--comment=' + at('d.md')]],
      ['an event without its fields', ['--event=' + at('poor.json'), '--comment=' + at('d.md')]],
      ['evidence that is one text, which would go out letter by letter', ['--event=' + at('text.json'), '--comment=' + at('d.md')]],
      ['no state', ['--event=' + at('stateless.json'), '--comment=' + at('d.md')]], ['no stage', ['--event=' + at('stageless.json'), '--comment=' + at('d.md')]],
      ['an event that is not there', ['--event=' + at('none.json'), '--comment=' + at('d.md')]]])) {
      const made = call(...argv);
      assert.equal(made.code, 2, name);
      assert.ok(made.err && !made.err.includes(SECRET) && !fs.existsSync(at('d.md')), name);
    }
    for (const bad of ['none.json', 'text.json']) {
      fs.writeFileSync(at('c.md'), text);
      assert.equal(call('--event=' + at(bad), '--comment=' + at('c.md')).code, 2, bad);
      assert.ok(!fs.existsSync(at('c.md')), 'the comment of an earlier event is gone: ' + bad);
    }
    assert.equal(call('--event=' + at('event.json'), '--comment=' + at('event.json')).code, 2);
    assert.ok(fs.existsSync(at('event.json')), 'a file that is read is never removed');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('the skill names the script, holds no block that reads a thread, and install and the plugin carry it', () => {
  const skill = fs.readFileSync(path.join(ROOT, 'method', 'skills', 'worklog', 'SKILL.md'), 'utf8');
  assert.ok(skill.includes('node "{{method-scripts}}/worklog-usage.mjs"'));
  assert.ok(!/worklog-usage: claude-code/.test(skill) && !skill.includes('worklog-thread.json'));
  const text = fs.readFileSync(SCRIPT, 'utf8');
  assert.equal(fs.readFileSync(path.join(ROOT, 'plugins', 'phw', 'scripts', 'method', 'worklog-usage.mjs'), 'utf8'), text, 'run node src/plugin/build.js');
  const target = path.join(home, 'installed');
  const p = spawnSync(process.execPath, [path.join(ROOT, 'src', 'render', 'method.js'), '--mode=install', '--stamp=release: 0; commit: 0', '--home=' + target], { encoding: 'utf8' });
  assert.equal(p.status, 0, p.stderr);
  const copies = fs.readdirSync(target, { recursive: true, encoding: 'utf8' }).filter((f) => path.basename(f) === 'worklog-usage.mjs');
  assert.equal(copies.length, 1);
  // The installed copy runs alone.
  const alone = spawnSync(process.execPath, [path.join(target, copies[0]), '--repo-root=' + target], { encoding: 'utf8', env: { PATH: process.env.PATH, HOME: home } });
  assert.equal(alone.status, 0, alone.stderr);
  assert.equal(JSON.parse(alone.stdout).usage.usage_provenance, 'unavailable');
});
