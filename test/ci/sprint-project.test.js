// The sprint's Issue fields (#913), .github/scripts/sprint-project.js and its workflow. The tracker is synthetic, the
// fields are a stand-in that applies what is sent to it, and the workflow's step runs against stand-ins for gh and
// node. No network, no account, no token.
import '../helpers/isolate.js';
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { FIELDS, QUERY, main, plan } from '../../.github/scripts/sprint-project.js';
import { zonedArgs } from '../../.github/scripts/sprint-health.js';
import { NOW, REPO, gate, issue, label, opened, pull, record, runner, sprint, world } from '../helpers/sprint-world.js';

/** @typedef {import('../helpers/sprint-world.js').World} World */

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const WORKFLOW = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'sprint-project.yml'), 'utf8');
const SECRET = 'SENTINEL';

const closed = (over = {}) => ({ state: 'closed', closed_at: '2026-11-03T15:00:00Z', state_reason: 'completed', ...over });
/** A worklog event with measured input tokens. */
const used = (/** @type {string} */ run, /** @type {number} */ input) => record('done', { run_id: run, usage: { usage_provenance: 'native', tokens_input: input, tokens_output: 1 } });

const ARGS = ['--repo=' + REPO, '--time-zone=America/Sao_Paulo'];
/** @param {Partial<World>} over @param {Date} [now] */
const planned = async (over, now = NOW) => plan(zonedArgs(ARGS), runner(world(over)), now);
const row = (/** @type {any} */ p, /** @type {number} */ n) => p.items.find((/** @type {any} */ i) => i.number === n)?.fields;
/** The Issues that are given fields, not only rid of one. */
const filled = (/** @type {any} */ p) => p.items.filter((/** @type {any} */ i) => 'O que muda' in i.fields);

const OPTIONS = /** @type {Record<string, string[]>} */ ({
  'Espera por': ['Tadeu', 'Em construção', 'Bloqueio', 'Correção', 'Revisão', 'Prova', 'Começar', 'Concluída'],
  Processo: ['Completo', 'Faltou algo'],
  'Contada na sprint': ['04', '05', '06', '07', '08', '09', '10', '11', '12'],
  'Sprint atual': ['Sim'],
});

/**
 * GitHub's side: the account's fields, and the values on the Issues of `w`, changed by what is sent and read back by
 * the next listing.
 * @param {Partial<World>} over
 */
function standIn(over) {
  const w = world(over);
  const fields = Object.entries(FIELDS).map(([name, type], n) => ({ name, dataType: String(type), fullDatabaseId: String(500 + n),
    ...(OPTIONS[name] ? { options: OPTIONS[name].map((o) => ({ name: o })) } : {}) }));
  /** @type {{ method: string, number: number, values: any }[]} */
  const sent = [];
  /** @type {{ fail: string }} */
  const state = { fail: '' };
  const read = runner(w);
  const at = (/** @type {number} */ number) => w.issues.find((i) => i.number === number);
  const field = (/** @type {number} */ id) => /** @type {any} */ (fields.find((f) => Number(f.fullDatabaseId) === id));
  /** Puts a value on an Issue as a listing would show it. */
  const put = (/** @type {number} */ number, /** @type {string} */ name, /** @type {any} */ value, id = Number(fields.find((f) => f.name === name)?.fullDatabaseId ?? 1)) => {
    const i = at(number);
    i.issue_field_values = [...(i.issue_field_values ?? []).filter((/** @type {any} */ v) => v.issue_field_name !== name),
      { issue_field_id: id, issue_field_name: name, ...(OPTIONS[name] ? { value: 9, single_select_option: { id: 9, name: value } } : { value }) }];
  };
  const answer = (/** @type {unknown} */ value) => ({ code: 0, stdout: JSON.stringify(value), stderr: '' });
  const run = (/** @type {string} */ tool, /** @type {string[]} */ args, /** @type {string} */ input = '') => {
    if (state.fail && args.join(' ').includes(state.fail)) return { code: 1, stdout: '{}', stderr: 'gh: Validation Failed (HTTP 422)\n' };
    if (args[1] === 'graphql') {
      assert.deepEqual(args, ['api', 'graphql', '-f', 'query=' + QUERY, '-f', 'owner=acme', '-f', 'name=widgets']);
      return answer({ data: { repository: { issueFields: { nodes: fields } } } });
    }
    const m = /\/issues\/(\d+)\/issue-field-values(?:\/(\d+))?$/.exec(args[1]);
    if (!m) return read(tool, args);
    const [number, method] = [Number(m[1]), args[3]];
    const values = input ? JSON.parse(input).issue_field_values : [Number(m[2])];
    sent.push({ method, number, values });
    assert.ok(['POST', 'DELETE'].includes(method), method);
    assert.ok(values.length, 'an empty list would empty every value');
    if (method === 'DELETE') {
      const i = at(number);
      assert.ok(i.issue_field_values.some((/** @type {any} */ v) => v.issue_field_id === values[0]), 'GitHub answers 404');
      i.issue_field_values = i.issue_field_values.filter((/** @type {any} */ v) => v.issue_field_id !== values[0]);
    } else {
      for (const { field_id: id, value } of values) {
        const f = field(id);
        assert.equal(typeof value, f.dataType === 'NUMBER' ? 'number' : 'string', f.name);
        if (f.options) assert.ok(f.options.some((/** @type {any} */ o) => o.name === value), value);
        put(number, f.name, value, id);
      }
    }
    return answer([]);
  };
  /** A value as the owner reads it. */
  const held = (/** @type {number} */ number, /** @type {string} */ name) => {
    const v = at(number).issue_field_values?.find((/** @type {any} */ x) => x.issue_field_name === name);
    return v ? v.single_select_option?.name ?? v.value : null;
  };
  return { w, fields, sent, state, run, put, held };
}

/** @param {ReturnType<typeof standIn>} github @param {{ args?: string[], now?: Date, env?: Record<string, string> }} [io] */
function ran(github, { args = [], now = NOW, env = {} } = {}) {
  let out = '';
  let err = '';
  github.sent.length = 0;
  const code = main([...ARGS, ...args], env, { run: github.run, now, write: (s) => { out += s; }, error: (s) => { err += s; } });
  return { code, out, err };
}

/** A sprint with one item in each state. */
const states = () => ({
  milestones: [sprint(5)],
  issues: [1, 2, 3, 4, 5, 6].map((n) => issue(n, { milestone: { number: 5 }, ...(n === 2 ? { labels: ['loop', 'ready', 'blocked'].map(label) } : {}) }))
    .concat(issue(7, closed({ milestone: { number: 5 } }))),
  pulls: [pull(11, 1, opened), pull(13, 3, opened), pull(14, 4, opened), pull(15, 5), pull(17, 7)],
  threads: { 11: [gate('APPROVE-PENDING-HUMAN')], 13: [gate('REQUEST-CHANGES')], 2: [record('no token')] },
  timelines: {
    ...Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map((n) => [n, [{ event: 'milestoned', created_at: '2026-11-01T10:00:00Z', milestone: { title: 'sprint-05' } }]])),
    2: [{ event: 'labeled', created_at: '2026-11-03T01:00:00Z', label: label('blocked') }],
  },
});

describe('the plan', () => {
  test('says where each item is and since when, in the owner\'s time zone', async () => {
    const p = await planned(states());
    assert.deepEqual([1, 2, 3, 4, 5, 6, 7].map((n) => [row(p, n)['Espera por'], row(p, n).Desde]), [
      ['Tadeu', '2026-11-03'], ['Bloqueio', '2026-11-02'], ['Correção', '2026-11-03'], ['Revisão', '2026-11-02'],
      ['Prova', '2026-11-02'], ['Começar', null], ['Concluída', '2026-11-03']]);
    assert.deepEqual([row(p, 1)['O que muda'], row(p, 1).Pontos, row(p, 2)['Por que espera'], row(p, 1)['Sprint atual']], ['Opening 1.', 2, 'no token', 'Sim']);
  });
  test('a closed Issue has nothing to wait for', async () => {
    const w = states();
    Object.assign(w.threads, { 7: [record('an old reason')] });
    assert.equal(row(await planned(w), 7)['Por que espera'], null);
  });
  test('an Issue that opens by saying who asked for it is named by its title', async () => {
    const w = states();
    for (const i of [w.issues[0], w.issues[5]]) i.body = '_Requested by Someone · [project thread](https://claude.ai/x)_\n\n## Problem\n\nSomething is wrong.';
    const p = await planned(w);
    assert.deepEqual([row(p, 1)['O que muda'], row(p, 6)['O que muda']], ['Title 1', 'Title 6']);
  });
  test('an Issue with no text, or with no more than the line that says who asked, is named by its title', async () => {
    const w = states();
    const asked = ['Requested by A.', '_Requested by A_', '**Requested by A**'];
    [null, ...asked].forEach((body, n) => { w.issues[n].body = /** @type {string} */ (body); });
    w.issues[4].body = 'Shows who is Requested by each person.';
    const p = await planned(w);
    assert.deepEqual([1, 2, 3, 4, 5].map((n) => row(p, n)['O que muda']), ['Title 1', 'Title 2', 'Title 3', 'Title 4', 'Shows who is Requested by each person.']);
  });
  test('a long text is cut to one short line', async () => {
    const w = states();
    w.issues[1].body = 'word '.repeat(100);
    w.threads[2] = [record('why\n'.repeat(100))];
    const p = await planned(w);
    for (const name of ['O que muda', 'Por que espera']) assert.match(row(p, 2)[name], /^(?=.{1,221}$)\S.*…$/, name);
  });
  test('"Por que espera" is empty where the worklog\'s state is not a text, or says nothing', async () => {
    const w = states();
    Object.assign(w.threads, { 4: [record('', { handoff: { state: 3, to: null } })], 5: [record('')], 6: [record('   ')] });
    const p = await planned(w);
    assert.deepEqual([4, 5, 6].map((n) => row(p, n)['Por que espera']), [null, null, null]);
  });
  test('an Issue that followed every rule is "Completo", with nothing lacking', async () => {
    const before = '2026-11-01T10:00:00Z';
    const p = await planned({ milestones: [sprint(5)], issues: [issue(1, closed({ milestone: { number: 5 } }))], pulls: [pull(11, 1)],
      threads: { 1: [used('a', 10)], 11: [gate('APPROVE-AND-MERGE', '2026-11-02T10:30:00Z')] },
      timelines: { 1: [{ event: 'labeled', created_at: before, label: label('ready') }, { event: 'labeled', created_at: before, label: label('sp:2') },
        { event: 'milestoned', created_at: before, milestone: { title: 'sprint-05' } }] } });
    assert.deepEqual([row(p, 1).Processo, row(p, 1)['O que faltou']], ['Completo', null]);
  });
  test('with no open sprint, an Issue of no milestone is not of the sprint', async () => {
    assert.deepEqual(filled(await planned({ milestones: [], issues: [issue(1, { milestone: null })] })), []);
  });
  const draft = pull(16, 6, { ...opened, draft: true, created_at: '2026-11-03T09:00:00Z' });
  const event = (/** @type {Record<string, unknown>} */ over, /** @type {string} */ at, who = 'OWNER') => record('x', over, at, who);
  const start = { event_type: 'implementation_start', stage: 'start' };
  const build = { event_type: 'checkpoint', stage: 'build' };
  const intake = { event_type: 'checkpoint', stage: 'intake' };
  for (const [name, pulls, thread, wait, since] of /** @type {[string, any[], any[], string, string | null][]} */ ([
    ['a draft pull request', [draft], [], 'Em construção', '2026-11-03'],
    ['implementation_start', [], [event(start, '2026-11-02T10:00:00Z')], 'Em construção', '2026-11-02'],
    ['a build event, and the earliest of it and a draft', [draft], [event(build, '2026-11-01T10:00:00Z')], 'Em construção', '2026-11-01'],
    ['a build event older than the intake', [], [event(build, '2026-11-01T10:00:00Z'), event(intake, '2026-11-02T10:00:00Z')], 'Começar', null],
    ['a build event older than the last merge, before the intake', [pull(16, 6)], [event(build, '2026-11-02T10:00:00Z'), event(intake, '2026-11-03T10:00:00Z')], 'Começar', null],
    ['a build event after the merge and the intake', [pull(16, 6)], [event(intake, '2026-11-03T10:00:00Z'), event(build, '2026-11-04T10:00:00Z')], 'Em construção', '2026-11-04'],
    ['a stranger\'s event', [], [event(start, '2026-11-02T10:00:00Z', 'NONE')], 'Começar', null],
    ['a draft closed without a merge', [{ ...draft, state: 'closed', merged_at: null }], [], 'Começar', null],
    ['a draft into another branch', [{ ...draft, base: { ref: 'main' } }], [], 'Começar', null],
  ])) test('work that has begun: ' + name, async () => {
    const w = states();
    w.pulls.push(...pulls);
    Object.assign(w.threads, { 6: thread });
    const p = await planned(w);
    assert.deepEqual([row(p, 6)['Espera por'], row(p, 6).Desde], [wait, since]);
  });
  test('Processo and "Contada na sprint" come from the merged pull requests, and are empty before one', async () => {
    const p = await planned(states());
    assert.deepEqual([row(p, 7).Processo, row(p, 7)['Contada na sprint']], ['Faltou algo', '05']);
    assert.match(row(p, 7)['O que faltou'], /a construção não foi registrada; o consumo não foi registrado/);
    assert.deepEqual([row(p, 6).Processo, row(p, 6)['Contada na sprint'], row(p, 6)['O que faltou']], [null, null, null]);
  });
  test('usage is in millions, and empty, never zero, when not recorded or when a session covers several Issues', async () => {
    const p = await planned({ milestones: [sprint(5)], issues: [1, 2, 3, 4, 5].map((n) => issue(n, { milestone: { number: 5 } })),
      threads: { 1: [used('a', 12_345_678)], 3: [used('b', 5_000_000)], 4: [used('b', 6_000_000)], 5: [used('c', 0)] } });
    assert.deepEqual([1, 2, 3, 4, 5].map((n) => row(p, n)['Gasto (M tokens)']), [12.35, null, null, null, null]);
  });
  test('holds the sprint in progress and the Issues counted from sprint 04 on, and no other', async () => {
    const p = await planned({
      milestones: [sprint(3, { state: 'closed', created_at: '2026-10-01T00:00:00Z', closed_at: '2026-10-10T00:00:00Z' }),
        sprint(4, { state: 'closed', created_at: '2026-10-10T00:00:00Z', closed_at: '2026-10-20T00:00:00Z' }), sprint(5)],
      issues: [issue(1, closed({ milestone: { number: 3 } })), issue(2, closed({ milestone: { number: 4 } })), issue(3, { milestone: null }), issue(4, { milestone: { number: 5 } })],
      pulls: [pull(10, 1, { merged_at: '2026-10-05T00:00:00Z' }), pull(11, 2, { merged_at: '2026-10-15T00:00:00Z' })],
    });
    assert.deepEqual(filled(p).map((/** @type {any} */ i) => [i.number, i.fields['Contada na sprint'], i.fields['Sprint atual']]), [[2, '04', null], [4, null, 'Sim']]);
  });
  test('an Issue closed for another reason loses its points, its place and its sprint', async () => {
    const other = closed({ state_reason: 'not_planned' });
    const p = await planned({ milestones: [sprint(5)], issues: [issue(1, { ...other, milestone: { number: 5 } }), issue(2, { ...other, milestone: { number: 5 } }), issue(3, { milestone: { number: 5 } })],
      pulls: [pull(10, 1)] });
    assert.deepEqual(['Pontos', 'Espera por', 'Sprint atual', 'Desde'].map((name) => row(p, 1)[name]), [null, null, null, null]);
    assert.deepEqual([filled(p).map((/** @type {any} */ i) => i.number), row(p, 2)], [[1, 3], { 'Sprint atual': null, Pontos: null, 'Espera por': null, Desde: null }]);
  });
  const week = { milestones: [sprint(5, { created_at: '2026-11-01T00:00:00Z', due_on: '2026-11-11T00:00:00Z' })] };
  const two = (/** @type {number} */ done, /** @type {number} */ merged) => ({ ...week,
    issues: [issue(1, closed({ labels: [label('loop'), label('sp:' + done)], milestone: { number: 5 } })),
      issue(2, { labels: ['loop', 'ready', 'sp:' + merged].map(label), milestone: { number: 5 } }),
      issue(3, { labels: ['loop', 'ready', 'sp:' + (10 - done - merged)].map(label), milestone: { number: 5 } })],
    pulls: [pull(12, 2)] });
  for (const [name, over, now, word] of /** @type {[string, Partial<World>, string, string][]} */ ([
    ['on track', two(6, 1), '2026-11-06T00:00:00Z', 'No prazo'],
    ['at risk', two(4, 2), '2026-11-06T00:00:00Z', 'Em risco'],
    ['behind', two(2, 1), '2026-11-06T00:00:00Z', 'Ritmo abaixo do necessário'],
    ['overdue', two(6, 1), '2026-11-11T00:00:00Z', 'Atrasada'],
    ['too early to say', two(6, 1), '2026-11-01T12:00:00Z', 'Cedo para dizer'],
    ['not known', { milestones: [sprint(5, { due_on: null })], issues: [issue(1, { milestone: { number: 5 } })] }, '2026-11-06T00:00:00Z', 'Sem resposta'],
    ['finished', { ...week, issues: [issue(1, closed({ milestone: { number: 5 } }))] }, '2026-11-06T00:00:00Z', 'Concluída'],
  ])) test('the summary says ' + name, async () => {
    const { summary } = await planned(over, new Date(now));
    assert.ok(summary.startsWith('**' + word + '**: '), summary);
  });
  test('the summary gives the rule and the numbers', async () => {
    assert.equal((await planned(two(4, 2), new Date('2026-11-06T00:00:00Z'))).summary,
      '**Em risco**: só está no prazo contando o que está pronto e falta conferir.\n\nsprint-05: 4 de 10 pontos fechados, 2 mesclados esperando prova, itens abertos: 2, 50% do tempo passado.');
    const none = await planned({ milestones: [sprint(5, { due_on: null })], issues: [issue(1, { milestone: { number: 5 } })] });
    assert.match(none.summary, /itens abertos: 1\.$/);
  });
  test('the due day is due from its first instant, and no more than all the time passes', async () => {
    const over = { ...two(6, 1), milestones: [sprint(5, { created_at: '2026-11-01T00:00:00Z', due_on: '2026-11-11T08:00:00Z' })] };
    for (const now of ['2026-11-11T01:00:00Z', '2026-11-20T00:00:00Z']) {
      assert.match((await planned(over, new Date(now))).summary, /^\*\*Atrasada\*\*: [^]*100% do tempo passado\.$/);
    }
  });
  test('with no open sprint, the summary says so', async () => assert.equal((await planned({ milestones: [] })).summary, 'Nenhuma sprint está aberta.'));
});

describe('the write', () => {
  test('fills the ten fields of each Issue of the sprint, and a second run sends nothing', () => {
    const github = standIn(states());
    const first = ran(github);
    assert.equal(first.code, 0, first.err);
    assert.deepEqual([github.held(1, 'Espera por'), github.held(1, 'Pontos'), github.held(1, 'Desde'), github.held(1, 'Sprint atual'), github.held(6, 'Desde')],
      ['Tadeu', 2, '2026-11-03', 'Sim', null]);
    assert.deepEqual([github.held(7, 'Contada na sprint'), github.held(7, 'Processo')], ['05', 'Faltou algo']);
    assert.match(first.out, new RegExp('^written in ' + github.sent.length + ' calls$', 'm'));
    const second = ran(github, { now: new Date(NOW.getTime() + 3600000) });
    assert.deepEqual([second.code, github.sent], [0, []], second.err);
    assert.match(second.out, /^Issues: 7 to hold fields, 0 to change\nwritten in 0 calls$/m);
    assert.doesNotMatch(second.out, /^field /m);
  });
  test('puts back a value set by hand, empties one that should be empty, and touches no other field', () => {
    const github = standIn(states());
    ran(github);
    github.put(1, 'Pontos', 8);
    github.put(1, 'Espera por', 'Prova');
    github.put(6, 'Por que espera', 'by hand');
    github.put(6, 'Gasto (M tokens)', 0);
    github.put(1, 'Teste phw', 2);
    const r = ran(github);
    assert.equal(r.code, 0, r.err);
    assert.deepEqual([github.held(1, 'Pontos'), github.held(1, 'Espera por'), github.held(6, 'Por que espera'), github.held(6, 'Gasto (M tokens)'), github.held(1, 'Teste phw')],
      [2, 'Tadeu', null, null, 2]);
    assert.deepEqual(github.sent.map((c) => [c.method, c.number]), [['POST', 1], ['DELETE', 6], ['DELETE', 6]]);
    assert.deepEqual(github.sent[0].values.length, 2, 'what is already right is not sent again');
  });
  test('an Issue that left the sprint loses "Sprint atual" alone; one closed as not planned loses four', () => {
    const github = standIn(states());
    ran(github);
    github.w.issues[0].milestone = null;
    Object.assign(github.w.issues[5], closed({ state_reason: 'not_planned' }));
    const r = ran(github);
    assert.equal(r.code, 0, r.err);
    assert.deepEqual(['Sprint atual', 'Pontos', 'Espera por'].map((name) => github.held(1, name)), [null, 2, 'Tadeu']);
    assert.deepEqual(['Sprint atual', 'Pontos', 'Espera por', 'Desde', 'O que muda'].map((name) => github.held(6, name)), [null, null, null, null, 'Opening 6.']);
  });
  test('an Issue of no sprint of these loses "Sprint atual", and keeps the rest', () => {
    const github = standIn({ ...states(), milestones: [sprint(5)] });
    github.w.issues.push(issue(8, { milestone: null }));
    github.put(8, 'Sprint atual', 'Sim');
    github.put(8, 'Pontos', 3);
    ran(github);
    assert.deepEqual([github.held(8, 'Sprint atual'), github.held(8, 'Pontos')], [null, 3]);
  });
  test('a dry run reads, gives the same counts and the summary, and writes nothing', () => {
    const counted = (/** @type {string} */ out) => out.split('\n').filter((l) => l && !/^(dry run|written in)/.test(l));
    const dry = standIn(states());
    const a = ran(dry, { args: ['--dry-run'] });
    assert.deepEqual([a.code, dry.sent], [0, []], a.err);
    assert.match(a.out, /^dry run: nothing was written$/m);
    assert.match(a.out, /^field "Pontos": 6 to set, 0 to clear$/m);
    assert.match(a.out, /^\*\*[^*]+\*\*: /m);
    assert.deepEqual(counted(a.out), counted(ran(standIn(states())).out));
  });
  test('in a run of the workflow, the summary goes to its file and the log holds counts and field names alone', () => {
    const github = standIn(states());
    for (const i of github.w.issues) Object.assign(i, { title: SECRET, body: SECRET + ' text.' });
    github.w.threads[2] = [record(SECRET)];
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sprint-summary-'));
    const file = path.join(dir, 'summary');
    const r = ran(github, { env: { GITHUB_STEP_SUMMARY: file } });
    const summary = fs.readFileSync(file, 'utf8');
    fs.rmSync(dir, { recursive: true });
    assert.equal(r.code, 0, r.err);
    assert.match(summary, /^\*\*[^*]+\*\*: .*\n\nsprint-05: .*\.\n$/);
    assert.doesNotMatch(r.out + r.err, new RegExp(SECRET + '|Bloqueio|Tadeu|2026|sprint-05|acme'));
  });
  for (const [name, spoil, said] of /** @type {[string, (f: any[]) => void, RegExp][]} */ ([
    ['a missing field', (f) => f.splice(f.findIndex((x) => x.name === 'Desde'), 1), /lack the field "Desde"\. Nothing was written/],
    ['a renamed field', (f) => { f.find((x) => x.name === 'Processo').name = 'Process'; }, /lack the field "Processo"\. Nothing/],
    ['a field of another type', (f) => { f.find((x) => x.name === 'Pontos').dataType = 'TEXT'; }, /lack the field "Pontos" of type NUMBER\. Nothing/],
    ['a missing option', (f) => { const o = f.find((x) => x.name === 'Espera por'); o.options = o.options.filter((/** @type {any} */ x) => x.name !== 'Concluída'); }, /lack the option "Concluída" of "Espera por"\. Nothing/],
  ])) test(name + ' stops the run with its name, and nothing is written', () => {
    const github = standIn(states());
    spoil(github.fields);
    const r = ran(github);
    assert.deepEqual([r.code, github.sent], [2, []]);
    assert.match(r.err, said);
    assert.match(r.out, /^field "Pontos": 6 to set/m);
  });
  test('an option that nothing is about to use may be missing, and a type is read in either spelling', () => {
    const github = standIn(states());
    const sprints = github.fields.find((f) => f.name === 'Contada na sprint');
    Object.assign(sprints ?? {}, { options: [{ name: '05' }], dataType: 'Single Select' });
    const r = ran(github);
    assert.equal(r.code, 0, r.err);
  });
  test('a read of the fields that fails is red, and writes nothing', () => {
    const github = standIn(states());
    github.state.fail = 'graphql';
    const r = ran(github);
    assert.deepEqual([r.code, github.sent], [2, []]);
    assert.match(r.err, /reading the Issue fields failed: gh: Validation Failed \(HTTP 422\)/);
  });
  test('a write that fails is red, names its Issue and stops, and the next run sends the rest', () => {
    const github = standIn(states());
    github.state.fail = 'issues/3/issue-field-values';
    const r = ran(github);
    assert.equal(r.code, 2);
    assert.match(r.err, /writing the fields of #3 failed: gh: Validation Failed/);
    assert.deepEqual(github.sent.map((c) => c.number), [1, 2]);
    github.state.fail = '';
    assert.equal(ran(github).code, 0);
    assert.deepEqual(github.sent.map((c) => c.number), [3, 4, 5, 6, 7]);
  });
  test('an argument that it does not know is refused before any call', () => {
    const github = standIn(states());
    const r = ran(github, { args: ['--dry_run'] });
    assert.deepEqual([r.code, github.sent], [2, []]);
    assert.match(r.err, /usage: /);
  });
});

describe('the command line', () => {
  test('--help prints the usage', () => {
    let out = '';
    assert.equal(main(['--help'], {}, { write: (s) => { out += s; } }), 0);
    assert.ok(out.startsWith('usage: '));
  });
  test('runs the gh on PATH, with the values on its standard input, and says when there is none', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sprint-gh-'));
    const taken = path.join(dir, 'taken');
    const fields = Object.entries(FIELDS).map(([name, dataType], n) => ({ name, dataType, fullDatabaseId: String(500 + n) }));
    const answers = { graphql: { data: { repository: { issueFields: { nodes: fields } } } }, milestones: [sprint(5)], issues: [issue(1, { milestone: { number: 5 } })] };
    fs.writeFileSync(path.join(dir, 'gh'), '#!' + process.execPath + '\n'
      + 'const fs = require("node:fs");\nconst endpoint = process.argv[3];\n'
      + 'if (endpoint.endsWith("/issue-field-values")) fs.writeFileSync(' + JSON.stringify(taken) + ', fs.readFileSync(0));\n'
      + 'else console.log(JSON.stringify((' + JSON.stringify(answers) + ')[endpoint.replace("repos/' + REPO + '/", "")] ?? []));\n', { mode: 0o755 });
    let err = '';
    const io = { now: NOW, write: () => {}, error: (/** @type {string} */ s) => { err += s; } };
    assert.equal(main(ARGS, { PATH: dir }, io), 0, err);
    assert.deepEqual(JSON.parse(fs.readFileSync(taken, 'utf8')).issue_field_values[0], { field_id: 500, value: 'Opening 1.' });
    fs.rmSync(dir, { recursive: true });
    assert.equal(main(ARGS, { PATH: '/nowhere' }, io), 2);
    assert.match(err, /sprint-project: gh api .* failed/);
  });
  test('can be imported by a program that has no script of its own', () => {
    const url = pathToFileURL(path.join(ROOT, '.github', 'scripts', 'sprint-project.js')).href;
    const r = spawnSync(process.execPath, ['--input-type=module', '-e', 'await import(' + JSON.stringify(url) + ')'], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
  });
});

describe('the workflow', () => {
  const step = WORKFLOW.slice(WORKFLOW.indexOf('        run: |\n') + 15).split('\n').map((l) => l.slice(10)).join('\n');
  const block = (/** @type {string} */ name) => new RegExp('^( *)' + name + ':\\n((?:\\1 +.*\\n)+)', 'm').exec(WORKFLOW)?.[2];

  test('is one job with three permissions, no secret and no environment', () => {
    assert.match(WORKFLOW, /^permissions: \{\}$/m);
    assert.equal(WORKFLOW.match(/^ +permissions:/gm)?.length, 1);
    assert.equal(block('permissions'), '      contents: read\n      pull-requests: read\n      issues: write\n');
    assert.equal(block('jobs')?.match(/^ {2}\S/gm)?.length, 1);
    assert.doesNotMatch(WORKFLOW, /secrets|environment:/);
  });
  test('checks out rc/next, and runs one at a time', () => {
    assert.match(WORKFLOW, /^ {10}ref: rc\/next$/m);
    assert.match(WORKFLOW, /^concurrency:\n {2}group: .*'sprint-project' \|\| .*\n {2}cancel-in-progress: false$/m);
  });
  test('runs on a merge, on the timer, for a milestoned Issue and by hand', () => {
    assert.match(WORKFLOW, /^ {2}push:\n {4}branches: \[rc\/next\]$/m);
    assert.match(WORKFLOW, /^ {4}- cron: "41 \*\/3 \* \* \*"$/m);
    assert.match(WORKFLOW, /^ {4}types: \[closed, reopened, milestoned, demilestoned\]$/m);
    assert.match(WORKFLOW, /^ {2}workflow_dispatch:$/m);
    assert.doesNotMatch(WORKFLOW, /pull_request:|pull_request_target|workflow_run/);
    assert.match(WORKFLOW, /github\.repository == 'tedeuxx\/phw'\n.*github\.event\.issue\.milestone \|\| github\.event\.action == 'demilestoned'/);
    assert.doesNotMatch(step, /\$\{\{/);
  });

  /** @param {string} left @param {number} [exit] the script's exit code */
  function runStep(left, exit = 0) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sprint-project-'));
    const log = path.join(dir, 'log');
    fs.writeFileSync(log, '');
    fs.writeFileSync(path.join(dir, 'gh'), '#!/bin/sh\necho ' + left + '\n', { mode: 0o755 });
    fs.writeFileSync(path.join(dir, 'node'), '#!/bin/sh\necho "node $*" >> "' + log + '"\nexit ' + exit + '\n', { mode: 0o755 });
    const r = spawnSync('bash', ['--noprofile', '--norc', '-eo', 'pipefail', '-c', step], { encoding: 'utf8', env: { PATH: dir + ':/usr/bin:/bin', GITHUB_REPOSITORY: REPO } });
    const calls = fs.readFileSync(log, 'utf8');
    fs.rmSync(dir, { recursive: true });
    return { code: r.status, calls, out: r.stdout };
  }
  test('runs the script with 600 calls left, and is red when it fails', () => {
    assert.deepEqual([runStep('600').code, runStep('600').calls], [0, 'node .github/scripts/sprint-project.js --repo=' + REPO + ' --time-zone=America/Sao_Paulo\n']);
    assert.equal(runStep('600', 2).code, 2);
  });
  for (const left of ['599', '', 'null']) test('reads and writes nothing with the calls left read as "' + left + '"', () => {
    const r = runStep(left);
    assert.deepEqual([r.code, r.calls], [0, '']);
    assert.match(r.out, /::warning::calls left in this hour: /);
  });
});
