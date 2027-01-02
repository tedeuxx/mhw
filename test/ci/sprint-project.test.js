// The sprint's GitHub Project (#913), .github/scripts/sprint-project.js and its workflow. The tracker is synthetic,
// the Project is a stand-in that applies the mutations it is sent, and the workflow's step runs against stand-ins for
// gh and node. No network, no account, no token.
import '../helpers/isolate.js';
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { FIELDS, MARKER, main } from '../../.github/scripts/sprint-project.js';
import { NOW, REPO, gate, issue, label, opened, pull, record, runner, sprint, world } from '../helpers/sprint-world.js';

/** @typedef {import('../helpers/sprint-world.js').World} World */

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const WORKFLOW = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'sprint-project.yml'), 'utf8');
const SECRET = 'SENTINEL';
const TOKEN = 'stand-in-token';

const closed = (over = {}) => ({ state: 'closed', closed_at: '2026-11-03T15:00:00Z', state_reason: 'completed', ...over });
/** A worklog event with measured input tokens. */
const used = (/** @type {string} */ run, /** @type {number} */ input) => record('done', { run_id: run, usage: { usage_provenance: 'native', tokens_input: input, tokens_output: 1 } });

/** @param {Partial<World>} over @param {Date} [now] */
async function planned(over, now = NOW) {
  let out = '';
  let err = '';
  const code = await main(['plan', '--repo=' + REPO, '--time-zone=America/Sao_Paulo'], {},
    { run: runner(world(over)), now, write: (s) => { out += s; }, error: (s) => { err += s; } });
  assert.equal(code, 0, err);
  return JSON.parse(out);
}
const row = (/** @type {any} */ p, /** @type {number} */ n) => p.items.find((/** @type {any} */ i) => i.number === n)?.fields;

/** The Project as GitHub would hold it: fields, items and status updates, changed by the mutations sent. */
function standIn() {
  const fields = [...Object.entries(FIELDS), ['Status', { type: 'SINGLE_SELECT', options: ['Todo', 'In progress', 'Done'] }]].map(([name, spec], n) => {
    const s = /** @type {{ type: string, options?: string[] }} */ (spec);
    const options = name === 'Contada na sprint' ? ['04'] : s.options;
    return { id: 'F' + n, name: String(name), dataType: s.type,
      ...(options ? { options: options.map((o) => ({ id: name + ':' + o, name: o, color: 'BLUE', description: 'kept ' + o })) } : {}) };
  });
  /** @type {any[]} */
  const items = [];
  /** @type {any[]} */
  const statuses = [];
  /** @type {{ name: string, input: any }[]} */
  const sent = [];
  /** @type {string[]} */
  const queries = [];
  /** @type {{ now: Date, answer: (() => any) | null, headers: Record<string, string> }} */
  const state = { now: NOW, answer: null, headers: {} };
  const field = (/** @type {string} */ id) => /** @type {any} */ (fields.find((f) => f.id === id));
  const item = (/** @type {string} */ id) => items.find((i) => i.id === id);
  /** @type {{ [name: string]: (input: any) => any }} */
  const apply = {
    updateProjectV2Field: ({ fieldId, singleSelectOptions }) => {
      field(fieldId).options = singleSelectOptions.map((/** @type {any} */ o) => ({ ...o, id: o.id ?? 'new-' + o.name }));
      return { projectV2Field: { options: field(fieldId).options } };
    },
    addProjectV2ItemById: ({ contentId }) => {
      const number = Number(contentId.slice(2));
      items.push({ id: 'item' + number, isArchived: false, content: { number, repository: { nameWithOwner: REPO } }, values: {} });
      return { item: { id: 'item' + number } };
    },
    updateProjectV2ItemFieldValue: ({ itemId, fieldId, value }) => {
      item(itemId).values[field(fieldId).name] = value;
      return {};
    },
    clearProjectV2ItemFieldValue: ({ itemId, fieldId }) => {
      delete item(itemId).values[field(fieldId).name];
      return {};
    },
    createProjectV2StatusUpdate: ({ projectId, ...rest }) => {
      statuses.unshift({ id: 'S' + statuses.length, status: null, targetDate: null, createdAt: state.now.toISOString(), ...rest });
      return {};
    },
    updateProjectV2StatusUpdate: ({ statusUpdateId, ...rest }) => {
      Object.assign(statuses.find((s) => s.id === statusUpdateId), rest);
      return {};
    },
  };
  const node = (/** @type {any} */ i) => ({ id: i.id, isArchived: i.isArchived, content: i.content,
    // GitHub answers an empty object for a value of a kind that the query does not ask for.
    fieldValues: { nodes: [{}, ...Object.entries(i.values).map(([name, v]) => {
      const [[kind, value]] = Object.entries(/** @type {any} */ (v));
      return { field: { name }, [kind === 'singleSelectOptionId' ? 'optionId' : kind]: value };
    })] } });
  const fetcher = /** @type {any} */ (async (/** @type {string} */ url, /** @type {any} */ request) => {
    assert.equal(url, 'https://api.github.com/graphql');
    assert.equal(request.headers.authorization, 'bearer ' + TOKEN);
    const { query, variables } = JSON.parse(request.body);
    queries.push(query);
    const special = state.answer?.();
    if (special) return special;
    let data;
    if (query.startsWith('query')) {
      // Two items to a page, so that a second page is always asked for.
      const from = Number(variables.after ?? 0);
      data = { user: { projectV2: { id: 'P1', fields: { nodes: fields }, statusUpdates: { nodes: statuses },
        items: { pageInfo: { hasNextPage: from + 2 < items.length, endCursor: String(from + 2) }, nodes: items.slice(from, from + 2).map(node) } } } };
    } else {
      data = /** @type {{ [alias: string]: any }} */ ({});
      for (const [, alias, name, variable] of query.matchAll(/(m\d+): (\w+)\(input: \$(v\d+)\)/g)) {
        sent.push({ name, input: variables[variable] });
        data[alias] = apply[name](variables[variable]);
      }
    }
    return reply(200, { data }, state.headers);
  });
  /** A value as the owner reads it. */
  const read = (/** @type {number} */ number, /** @type {string} */ name) => {
    const v = items.find((i) => i.content?.number === number && i.content.repository.nameWithOwner === REPO)?.values[name];
    if (v === undefined) return null;
    const [[kind, value]] = Object.entries(v);
    return kind === 'singleSelectOptionId' ? fields.find((f) => f.name === name)?.options?.find((o) => o.id === value)?.name : value;
  };
  return { fields, items, statuses, sent, queries, state, fetch: fetcher, read };
}

const reply = (/** @type {number} */ status, /** @type {unknown} */ body = {}, /** @type {Record<string, string>} */ headers = {}) =>
  ({ status, ok: status < 300, headers: new Headers(headers), json: async () => JSON.parse(JSON.stringify(body)) });

/** @param {ReturnType<typeof standIn>} project @param {any} wanted @param {{ args?: string[], now?: Date, env?: Record<string, string>, sleeps?: number[] }} [io] */
async function written(project, wanted, { args = [], now = NOW, env = { SPRINT_PROJECT_TOKEN: TOKEN }, sleeps = [] } = {}) {
  let out = '';
  let err = '';
  project.state.now = now;
  project.sent.length = 0;
  const code = await main(['write', ...args], env, { fetch: project.fetch, now, stdin: () => JSON.stringify(wanted),
    sleep: async (ms) => { sleeps.push(ms); }, write: (s) => { out += s; }, error: (s) => { err += s; } });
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
    assert.match(p.status.body, /issues\/1\) Title 1/);
    assert.doesNotMatch(p.status.body, /Requested|Something is wrong/);
  });
  test('an Issue with no text, or with no more than the line that says who asked, is named by its title', async () => {
    const w = states();
    const asked = ['Requested by A.', '_Requested by A_', '**Requested by A**'];
    [null, ...asked].forEach((body, n) => { w.issues[n].body = /** @type {string} */ (body); });
    w.issues[4].body = 'Shows who is Requested by each person.';
    const p = await planned(w);
    assert.deepEqual([1, 2, 3, 4, 5].map((n) => row(p, n)['O que muda']), ['Title 1', 'Title 2', 'Title 3', 'Title 4', 'Shows who is Requested by each person.']);
  });
  test('a long text is cut to one short line, in the item and shorter in the status update', async () => {
    const w = states();
    w.issues[1].body = 'word '.repeat(100);
    w.threads[2] = [record('why\n'.repeat(100))];
    const p = await planned(w);
    for (const name of ['O que muda', 'Por que espera']) assert.match(row(p, 2)[name], /^(?=.{1,221}$)\S.*…$/, name);
    assert.match(p.status.body, /issues\/2\) (?:word ){15}word…/);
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
    assert.deepEqual((await planned({ milestones: [], issues: [issue(1, { milestone: null })] })).items, []);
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
    assert.deepEqual(p.items.map((/** @type {any} */ i) => [i.number, i.fields['Contada na sprint'], i.fields['Sprint atual']]), [[2, '04', null], [4, null, 'Sim']]);
  });
  test('an Issue closed for another reason loses its points, its place and its sprint', async () => {
    const other = closed({ state_reason: 'not_planned' });
    const p = await planned({ milestones: [sprint(5)], issues: [issue(1, { ...other, milestone: { number: 5 } }), issue(2, { ...other, milestone: { number: 5 } }), issue(3, { milestone: { number: 5 } })],
      pulls: [pull(10, 1)] });
    assert.deepEqual(['Pontos', 'Espera por', 'Sprint atual', 'Desde'].map((name) => row(p, 1)[name]), [null, null, null, null]);
    assert.deepEqual([p.items.map((/** @type {any} */ i) => i.number), p.dropped], [[1, 3], [2]]);
  });
  const week = { milestones: [sprint(5, { created_at: '2026-11-01T00:00:00Z', due_on: '2026-11-11T00:00:00Z' })] };
  const two = (/** @type {number} */ done, /** @type {number} */ merged) => ({ ...week,
    issues: [issue(1, closed({ labels: [label('loop'), label('sp:' + done)], milestone: { number: 5 } })),
      issue(2, { labels: ['loop', 'ready', 'sp:' + merged].map(label), milestone: { number: 5 } }),
      issue(3, { labels: ['loop', 'ready', 'sp:' + (10 - done - merged)].map(label), milestone: { number: 5 } })],
    pulls: [pull(12, 2)] });
  for (const [name, over, now, status, word] of /** @type {[string, Partial<World>, string, string | null, string][]} */ ([
    ['on track', two(6, 1), '2026-11-06T00:00:00Z', 'ON_TRACK', 'No prazo'],
    ['at risk', two(4, 2), '2026-11-06T00:00:00Z', 'AT_RISK', 'Em risco'],
    ['behind', two(2, 1), '2026-11-06T00:00:00Z', 'OFF_TRACK', 'Ritmo abaixo do necessário'],
    ['overdue', two(6, 1), '2026-11-11T00:00:00Z', 'OFF_TRACK', 'Atrasada'],
    ['too early to say', two(6, 1), '2026-11-01T12:00:00Z', null, 'Cedo para dizer'],
    ['not known', { milestones: [sprint(5, { due_on: null })], issues: [issue(1, { milestone: { number: 5 } })] }, '2026-11-06T00:00:00Z', null, 'Sem resposta'],
    ['finished', { ...week, issues: [issue(1, closed({ milestone: { number: 5 } }))] }, '2026-11-06T00:00:00Z', 'COMPLETE', 'Concluída'],
  ])) test('the status update says ' + name, async () => {
    const p = await planned(over, new Date(now));
    assert.equal(p.status.status, status);
    assert.ok(p.status.body.startsWith('**' + word + '**: '), p.status.body);
    assert.match(p.status.body.split('\n\n').at(-1), /^_Atualização automática.*disponíveis apenas na interface web\._$/);
  });
  test('the status update says what is stopped, with its text escaped, and has the sprint\'s dates', async () => {
    const w = states();
    w.issues[0].body = 'Warns @owner about [a](https://x.io).';
    const p = await planned(w);
    assert.match(p.status.body, /^Parado\. esperando você: \[#1\]\(https:\/\/github\.com\/acme\/widgets\/issues\/1\) Warns @\u2060owner.*bloqueado: .*devolvido pela revisão: /m);
    assert.doesNotMatch(p.status.body, /@owner|\[a\]\(/);
    assert.deepEqual([p.status.startDate, p.status.targetDate], ['2026-10-31', '2026-11-08']);
  });
  for (const [name, over] of /** @type {[string, Partial<World>][]} */ ([
    ['no due date', { milestones: [sprint(5, { due_on: null })], issues: [issue(1, { milestone: { number: 5 } })] }],
    ['no estimate', { ...week, issues: [issue(1, { labels: ['loop', 'ready'].map(label), milestone: { number: 5 } })] }],
  ])) test('with ' + name + ', the status update gives no figure and says that nothing is stopped', async () => {
    const p = await planned(over, new Date('2026-11-06T00:00:00Z'));
    assert.deepEqual(p.status.body.split('\n\n').slice(0, 2), ['**Sem resposta**: falta a data final da sprint ou a estimativa dos itens.',
      'Nada está marcado como bloqueado, devolvido ou esperando você.']);
    assert.equal(p.status.targetDate, name === 'no due date' ? null : '2026-11-11');
  });
  test('the due day is due from its first instant, and no more than all the time passes', async () => {
    const over = { ...two(6, 1), milestones: [sprint(5, { created_at: '2026-11-01T00:00:00Z', due_on: '2026-11-11T08:00:00Z' })] };
    for (const now of ['2026-11-11T01:00:00Z', '2026-11-20T00:00:00Z']) {
      assert.match((await planned(over, new Date(now))).status.body, /^\*\*Atrasada\*\*: .*100% do tempo passado\)\./);
    }
  });
  test('the status update names no state that holds no item', async () => {
    const w = states();
    w.pulls = [];
    assert.equal((await planned(w)).status.body.split('\n\n')[1], 'Parado. bloqueado: [#2](https://github.com/' + REPO + '/issues/2) Opening 2..');
  });
  test('with no open sprint there is no status update', async () => assert.equal((await planned({ milestones: [] })).status, null));
});

describe('the write', () => {
  test('fills an empty Project, and a second run sends nothing', async () => {
    const project = standIn();
    const wanted = await planned(states());
    const first = await written(project, wanted);
    assert.equal(first.code, 0, first.err);
    assert.equal(project.items.length, 7);
    assert.deepEqual([project.read(1, 'Espera por'), project.read(1, 'Pontos'), project.read(1, 'Desde'), project.read(1, 'Sprint atual'), project.read(6, 'Desde')],
      ['Tadeu', 2, '2026-11-03', 'Sim', null]);
    assert.equal(project.statuses.length, 1);
    const second = await written(project, wanted, { now: new Date(NOW.getTime() + 3600000) });
    assert.deepEqual([second.code, project.sent], [0, []]);
    assert.match(second.out, /status update: unchanged\nsent in 0 requests/);
  });
  test('no change names the Status field, and the log carries no title and no value', async () => {
    const project = standIn();
    const w = states();
    for (const i of w.issues) Object.assign(i, { title: SECRET, body: SECRET + ' text.' });
    w.threads[2] = [record(SECRET)];
    const r = await written(project, await planned(w));
    const status = project.fields.find((f) => f.name === 'Status')?.id;
    assert.ok(project.sent.length > 20);
    assert.ok(project.sent.every((c) => c.input.fieldId !== status));
    assert.match(r.out, /^field "Pontos": 6 to set, 0 to clear$/m);
    assert.doesNotMatch(r.out + r.err, new RegExp(SECRET + '|Bloqueio|Tadeu|2026|No prazo|acme'));
  });
  test('a dry run reads, prints the same counts and sends nothing', async () => {
    const wanted = await planned(states());
    const dry = standIn();
    const a = await written(dry, wanted, { args: ['--dry-run'] });
    assert.deepEqual([a.code, dry.sent, dry.items], [0, [], []], a.err);
    const b = await written(standIn(), wanted);
    const counts = (/** @type {string} */ out) => out.split('\n').filter((l) => l && !/^(dry run|sent in)/.test(l));
    assert.deepEqual(counts(a.out), counts(b.out));
    assert.match(a.out, /^dry run: nothing was sent$/m);
  });
  test('an Issue closed between the plan and the write is not moved in Status, and the next run closes it', async () => {
    const project = standIn();
    const before = await planned(states());
    const after = states();
    Object.assign(after.issues[5], closed());
    await written(project, before);
    assert.deepEqual([project.read(6, 'Espera por'), project.read(6, 'Status')], ['Começar', null]);
    await written(project, await planned(after));
    assert.deepEqual([project.read(6, 'Espera por'), project.read(6, 'Status')], ['Concluída', null]);
  });
  test('an item that left the sprint loses "Sprint atual" alone; one closed as not planned loses three', async () => {
    const project = standIn();
    await written(project, await planned(states()));
    const w = states();
    w.issues[0].milestone = /** @type {any} */ (null);
    Object.assign(w.issues[5], closed({ state_reason: 'not_planned' }));
    const r = await written(project, await planned(w));
    assert.equal(r.code, 0, r.err);
    assert.deepEqual([project.read(1, 'Sprint atual'), project.read(1, 'Pontos'), project.items.length], [null, 2, 7]);
    assert.deepEqual([project.read(6, 'Sprint atual'), project.read(6, 'Pontos'), project.read(6, 'Espera por')], [null, null, null]);
  });
  test('an item of another repository, a draft and an archived item are left alone', async () => {
    const project = standIn();
    const values = { 'Sprint atual': { singleSelectOptionId: 'Sprint atual:Sim' } };
    project.items.push({ id: 'other', isArchived: false, content: { number: 1, repository: { nameWithOwner: 'acme/else' } }, values: { ...values } },
      { id: 'draft', isArchived: false, content: {}, values: { ...values } },
      { id: 'item1', isArchived: true, content: { number: 1, repository: { nameWithOwner: 'Acme/Widgets' } }, values: {} });
    const r = await written(project, await planned(states()));
    assert.equal(r.code, 0, r.err);
    assert.ok(project.sent.every((c) => !['other', 'draft', 'item1'].includes(c.input.itemId) && c.input.contentId !== 'I_1'));
    assert.match(r.out, /1 archived and left alone/);
  });
  test('another repository\'s item counts neither for an Issue of the plan with its number nor as one to clear', async () => {
    const project = standIn();
    const values = { 'Sprint atual': { singleSelectOptionId: 'Sprint atual:Sim' } };
    for (const n of [1, 999]) project.items.push({ id: 'else' + n, isArchived: false, content: { number: n, repository: { nameWithOwner: 'acme/else' } }, values: { ...values } });
    const r = await written(project, await planned(states()));
    assert.equal(r.code, 0, r.err);
    assert.ok(project.sent.every((c) => !String(c.input.itemId).startsWith('else')));
    assert.ok(project.sent.some((c) => c.input.contentId === 'I_1'));
  });
  test('an item whose content is hidden is left alone, and a value of 0 typed by hand is cleared', async () => {
    const project = standIn();
    project.items.push({ id: 'hidden', isArchived: false, content: null, values: {} },
      { id: 'item1', isArchived: false, content: { number: 1, repository: { nameWithOwner: REPO } }, values: { Pontos: { number: 0 } } });
    const w = states();
    w.issues[0].labels = ['loop', 'ready'].map(label);
    const r = await written(project, await planned(w));
    assert.equal(r.code, 0, r.err);
    assert.equal(project.read(1, 'Pontos'), null);
    assert.ok(project.sent.every((c) => c.input.itemId !== 'hidden'));
  });
  test('new options are added in order', async () => {
    const project = standIn();
    const wanted = await planned(states());
    wanted.items[0].fields['Contada na sprint'] = '07';
    wanted.items[1].fields['Contada na sprint'] = '06';
    await written(project, wanted);
    const [change] = project.sent.filter((c) => c.name === 'updateProjectV2Field');
    assert.deepEqual(change.input.singleSelectOptions.map((/** @type {any} */ o) => o.name), ['04', '05', '06', '07']);
  });
  test('the log names a new option and a field only where something changes', async () => {
    const project = standIn();
    const wanted = await planned(states());
    await written(project, wanted);
    assert.doesNotMatch((await written(project, wanted)).out, /new options|^field /m);
  });
  test('a new sprint\'s option is added, and every other goes back with its id, color and description', async () => {
    const project = standIn();
    const r = await written(project, await planned(states()));
    assert.equal(r.code, 0, r.err);
    const [change] = project.sent.filter((c) => c.name === 'updateProjectV2Field');
    assert.deepEqual(change.input.singleSelectOptions, [{ id: 'Contada na sprint:04', name: '04', color: 'BLUE', description: 'kept 04' },
      { name: '05', color: 'GRAY', description: '' }]);
    assert.equal(project.read(7, 'Contada na sprint'), '05');
    assert.deepEqual(Object.keys(change.input), ['fieldId', 'singleSelectOptions']);
  });
  for (const [name, spoil, said] of /** @type {[string, (f: any[]) => void, RegExp][]} */ ([
    ['a missing field', (f) => f.splice(f.findIndex((x) => x.name === 'Desde'), 1), /lacks the field "Desde"\. Nothing was written/],
    ['a renamed option', (f) => { f.find((x) => x.name === 'Espera por').options.find((/** @type {any} */ o) => o.name === 'Concluída').name = 'Fim'; }, /lacks the option "Concluída" of "Espera por"/],
    ['a field of another type', (f) => { f.find((x) => x.name === 'Pontos').dataType = 'TEXT'; }, /lacks the field "Pontos" of type NUMBER/],
  ])) test(name + ' stops the run with its name, before any change', async () => {
    const project = standIn();
    spoil(project.fields);
    const r = await written(project, await planned(states()));
    assert.deepEqual([r.code, project.sent], [2, []]);
    assert.match(r.err, said);
  });
  for (const [name, answer, said] of /** @type {[string, () => any, RegExp][]} */ ([
    ['an expired token', () => reply(401), /HTTP 401\): it expired or was revoked/],
    ['a deleted Project', () => reply(200, { data: { user: { projectV2: null } }, errors: [{ type: 'NOT_FOUND', message: SECRET }] }), /Project number 1 of acme was not found/],
    ['a token with no scope', () => reply(200, { errors: [{ type: 'INSUFFICIENT_SCOPES', message: SECRET }] }), /lacks the scope "project"/],
    ['another error, by its type alone', () => reply(200, { errors: [{ type: 'FORBIDDEN', path: ['m0'], message: SECRET }] }), /refused the request: FORBIDDEN at m0/],
    ['an HTTP error whose body is not JSON', () => ({ ...reply(502), json: async () => { throw new SyntaxError(SECRET); } }), /^sprint-project: GitHub answered HTTP 502\n$/],
    ['errors of several kinds, each once and five at most', () => reply(200, { errors: [{ type: 'A' }, { type: 'A' }, { extensions: { code: 'undefinedField' } }, {}, { type: 'B' }, { type: 'C' }, { type: 'D' }] }),
      /^sprint-project: GitHub refused the request: A, undefinedField, no type, B, C\n$/],
  ])) test(name + ' is red and names the cause, without GitHub\'s message', async () => {
    const project = standIn();
    project.state.answer = answer;
    const r = await written(project, await planned(states()));
    assert.equal(r.code, 2);
    assert.match(r.err, said);
    assert.doesNotMatch(r.err, new RegExp(SECRET));
  });
  test('an error that the script did not write is named by its type alone', async () => {
    const project = standIn();
    project.state.answer = () => { throw new TypeError(SECRET); };
    const r = await written(project, await planned(states()));
    assert.deepEqual([r.code, r.err], [2, 'sprint-project: stopped by a TypeError\n']);
  });
  test('with no token, or no plan, nothing is sent', async () => {
    const project = standIn();
    assert.match((await written(project, {}, { env: {} })).err, /SPRINT_PROJECT_TOKEN is not set/);
    assert.match((await written(project, {})).err, /not a plan/);
    assert.deepEqual(project.queries, []);
  });
  test('pauses when GitHub asks for it, and gives up after four tries', async () => {
    const project = standIn();
    let limited = 2;
    project.state.answer = () => (limited-- > 0 ? reply(403, {}, { 'retry-after': '7' }) : null);
    /** @type {number[]} */
    const sleeps = [];
    const r = await written(project, await planned(states()), { sleeps });
    assert.deepEqual([r.code, sleeps], [0, [7000, 7000]], r.err);
    project.state.answer = () => reply(429, {}, { 'retry-after': '600' });
    sleeps.length = 0;
    const last = await written(project, await planned(states()), { sleeps });
    assert.deepEqual([last.code, sleeps], [2, [120000, 120000, 120000]]);
  });
  for (const [name, status, headers, errors, sleeps] of /** @type {[string, number, Record<string, string>, any[], number[]][]} */ ([
    ['a refusal with no sign of a limit is not tried again', 403, {}, [], []],
    ['no call left in the hour is a pause of a minute', 429, { 'x-ratelimit-remaining': '0' }, [], [60000]],
    ['a limit that GitHub names in the answer is a pause of a minute', 200, {}, [{ type: 'RATE_LIMITED' }], [60000]],
  ])) test(name, async () => {
    const project = standIn();
    let once = true;
    project.state.answer = () => {
      if (!once) return null;
      once = false;
      return reply(status, errors.length ? { errors } : {}, headers);
    };
    /** @type {number[]} */
    const slept = [];
    const r = await written(project, await planned(states()), { sleeps: slept });
    assert.deepEqual([slept, r.code], [sleeps, sleeps.length ? 0 : 2], r.err);
  });
  test('the last call that the hour allows is an answer like any other', async () => {
    const project = standIn();
    project.state.headers = { 'x-ratelimit-remaining': '0' };
    /** @type {number[]} */
    const sleeps = [];
    const r = await written(project, await planned(states()), { sleeps });
    assert.deepEqual([r.code, sleeps], [0, []], r.err);
  });
  test('an argument that write does not know, and a plan that is no object, send nothing', async () => {
    const project = standIn();
    const wanted = await planned(states());
    const typo = await written(project, wanted, { args: ['--dry_run'] });
    assert.deepEqual([typo.code, typo.err], [2, 'sprint-project: write takes only --dry-run\n']);
    assert.match((await written(project, null)).err, /not a plan/);
    assert.deepEqual(project.queries, []);
  });
  test('one status update a day: created, edited the same day, and another the next; an update of a person is not touched', async () => {
    const project = standIn();
    const person = { id: 'S-person', body: 'by hand', status: 'INACTIVE', createdAt: '2026-11-04T11:00:00Z' };
    project.statuses.push(person);
    await written(project, await planned(states()));
    assert.equal(project.statuses.length, 2);
    assert.ok(project.statuses[0].body.startsWith(MARKER + '\n'));
    assert.match(project.statuses[0].body, /Última mudança em 4 de nov\. de 2026.*09:00 \(America\/Sao_Paulo\)\.$/);
    const later = states();
    later.issues[5].labels = ['loop', 'ready', 'blocked'].map(label);
    const evening = new Date('2026-11-05T01:00:00Z'); // still 4 November in the owner's zone
    await written(project, await planned(later, evening), { now: evening });
    assert.deepEqual([project.statuses.length, project.sent.filter((c) => c.name.endsWith('StatusUpdate')).map((c) => c.name)], [2, ['updateProjectV2StatusUpdate']]);
    const next = new Date('2026-11-05T12:00:00Z');
    await written(project, await planned(later, next), { now: next });
    assert.equal(project.statuses.length, 3);
    assert.deepEqual(project.statuses.find((s) => s.id === 'S-person'), person);
  });
  test('a person\'s status update of today, with the sprint\'s own dates, is not the script\'s', async () => {
    const project = standIn();
    const wanted = await planned(states());
    const { startDate, targetDate } = wanted.status;
    const person = { id: 'S-person', body: 'by hand', status: null, startDate, targetDate, createdAt: NOW.toISOString() };
    project.statuses.push(person);
    const before = { ...person };
    await written(project, wanted);
    assert.deepEqual([person, project.statuses.length], [before, 2]);
  });
  test('with no open sprint, the items are written and no status update', async () => {
    const project = standIn();
    const r = await written(project, { ...await planned(states()), status: null });
    assert.deepEqual([r.code, project.statuses], [0, []], r.err);
    assert.match(r.out, /^status update: none, no sprint is open$/m);
  });
});

describe('the status update of the same day', () => {
  const day = new Date('2026-11-04T12:00:00Z');
  const done = { milestones: [sprint(5, { created_at: '2026-10-20T00:00:00Z' })], issues: [issue(1, closed({ milestone: { number: 5 } }))] };
  const early = { created_at: '2026-11-04T09:00:00Z', due_on: '2026-11-18T00:00:00Z' };
  for (const [name, next] of /** @type {[string, Partial<World>][]} */ ([
    ['the next sprint starts', { milestones: [sprint(6, early)], issues: [issue(2, { milestone: { number: 6 } })] }],
    ['a value has to go', { milestones: [sprint(5, { created_at: '2026-10-20T00:00:00Z', due_on: null })], issues: [issue(1, { milestone: { number: 5 } })] }],
    ['the sprint is another and its value stays', { ...done, milestones: [sprint(5, { created_at: '2026-10-21T00:00:00Z' })] }],
  ])) test('is a new one when ' + name + ', and the next run finds it', async () => {
    const project = standIn();
    await written(project, await planned(done, day), { now: day });
    const [first] = project.statuses;
    const before = { ...first };
    const later = new Date(day.getTime() + 60000);
    const wanted = await planned(next, later);
    const r = await written(project, wanted, { now: later });
    assert.equal(r.code, 0, r.err);
    assert.equal(project.statuses.length, 2);
    assert.deepEqual([first, project.statuses[0].status], [before, wanted.status.status]);
    await written(project, wanted, { now: new Date(later.getTime() + 60000) });
    assert.deepEqual([project.statuses.length, project.sent.filter((c) => c.name.endsWith('StatusUpdate'))], [2, []]);
  });
});

describe('what the script keeps of a status update', () => {
  const day = new Date('2026-11-04T12:00:00Z');
  const early = { milestones: [sprint(5, { created_at: '2026-11-04T09:00:00Z', due_on: null })], issues: [issue(1, { milestone: { number: 5 } })] };
  const updates = (/** @type {ReturnType<typeof standIn>} */ p) => p.sent.filter((c) => c.name.endsWith('StatusUpdate'));
  /** Writes once, changes what the Project holds by hand, and writes again. @param {(s: any) => void} change @param {Partial<World>} [over] */
  async function again(change, over = states()) {
    const project = standIn();
    const wanted = await planned(over, day);
    await written(project, wanted, { now: day });
    change(project.statuses[0]);
    const r = await written(project, wanted, { now: new Date(day.getTime() + 60000) });
    assert.equal(r.code, 0, r.err);
    return updates(project).map((c) => c.name);
  }
  test('a value that the sprint does not have is not sent', async () => {
    const project = standIn();
    await written(project, await planned(early, day), { now: day });
    assert.deepEqual(Object.keys(updates(project)[0].input).sort((a, b) => a.localeCompare(b)), ['body', 'projectId', 'startDate']);
  });
  test('Windows line ends in what GitHub holds are no difference', async () => {
    assert.deepEqual(await again((s) => { s.body = s.body.replaceAll('\n', '\r\n'); }), []);
  });
  test('a text or a value changed by hand is put back', async () => {
    assert.deepEqual(await again((s) => { s.body = s.body.replace('\n\nÚltima', '\n\nby hand\n\nÚltima'); }), ['updateProjectV2StatusUpdate']);
    assert.deepEqual(await again((s) => { s.status = 'INACTIVE'; }), ['updateProjectV2StatusUpdate']);
  });
  test('a value set by hand, which the script never sends, is not a reason for a second update', async () => {
    assert.deepEqual(await again((s) => { s.status = 'INACTIVE'; s.body = s.body.replace('Sem resposta', 'x'); }, early), ['updateProjectV2StatusUpdate']);
  });
});

describe('the command line', () => {
  const run = async (/** @type {string[]} */ argv) => {
    let out = '';
    let err = '';
    const code = await main(argv, {}, { write: (s) => { out += s; }, error: (s) => { err += s; } });
    return { code, out, err };
  };
  test('--help prints the usage, and a first argument that is not plan or write is refused', async () => {
    const help = await run(['--help']);
    assert.deepEqual([help.code, help.out.startsWith('usage: ')], [0, true], help.err);
    const other = await run(['nonsense']);
    assert.equal(other.code, 2);
    assert.match(other.err, /the first argument is plan or write/);
  });
  test('can be imported by a program that has no script of its own', () => {
    const url = pathToFileURL(path.join(ROOT, '.github', 'scripts', 'sprint-project.js')).href;
    const r = spawnSync(process.execPath, ['--input-type=module', '-e', 'await import(' + JSON.stringify(url) + ')'], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
  });
});

describe('the workflow', () => {
  const job = (/** @type {string} */ name) => new RegExp('^ {2}' + name + ':\\n((?: {4}.*\\n|\\n)+)', 'm').exec(WORKFLOW)?.[1] ?? '';
  const read = job('read');
  const write = job('write');
  const permissions = (/** @type {string} */ text) => /^ {4}permissions:\n((?: {6}.*\n)+)/m.exec(text)?.[1];
  const step = read.slice(read.indexOf('        run: |\n') + 15, read.indexOf('\n\n', read.indexOf('        run: |\n'))).split('\n').map((l) => l.slice(10)).join('\n') + '\n';

  test('holds the least permissions, and the secret in one step of write only', () => {
    assert.match(WORKFLOW, /^permissions: \{\}$/m);
    assert.equal(permissions(read), '      actions: read\n      contents: read\n      issues: read\n      pull-requests: read\n');
    assert.equal(permissions(write), '      contents: read\n');
    assert.deepEqual(WORKFLOW.match(/\$\{\{ secrets\.[^}]*\}\}/g), ["${{ secrets.SPRINT_PROJECT_TOKEN != '' }}", '${{ secrets.SPRINT_PROJECT_TOKEN }}']);
    assert.ok(write.includes('SPRINT_PROJECT_TOKEN: ${{ secrets.SPRINT_PROJECT_TOKEN }}'));
    assert.match(write, /^ {4}environment: sprint-project$/m);
    assert.doesNotMatch(read, /environment:/);
  });
  test('runs one at a time, on the default branch\'s code alone, and only for a milestoned Issue', () => {
    assert.match(WORKFLOW, /^concurrency:\n {2}group: .*'sprint-project' \|\| .*\n {2}cancel-in-progress: false$/m);
    assert.match(WORKFLOW, /^ {4}workflows: \[sprint-dashboard\]\n {4}types: \[completed\]$/m);
    assert.match(WORKFLOW, /^ {4}types: \[closed, reopened, milestoned, demilestoned\]$/m);
    assert.doesNotMatch(WORKFLOW, /^\s+(push|pull_request|pull_request_target):|^\s+ref:/m);
    assert.match(read, /github\.repository == 'tedeuxx\/phw'\n.*github\.event\.issue\.milestone \|\| github\.event\.action == 'demilestoned'/);
    assert.match(write, /^ {4}if: needs\.read\.outputs\.plan != ''$/m);
    assert.doesNotMatch(step, /\$\{\{/);
  });

  /** @param {{ left?: string, environment?: 'none' | 'broken' | 'ok', custom?: 'true' | 'false' | 'null', branches?: string, everyBranch?: string, plan?: string, exit?: number }} [o] */
  function runStep({ left = '600', environment = 'ok', custom = 'true', branches = 'branch main', everyBranch = 'false', plan = '{"a":"TITLE"}', exit = 0 } = {}) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sprint-project-'));
    const env = { none: 'echo "gh: Not Found (HTTP 404)" >&2; exit 1', broken: 'echo "gh: (HTTP 500)" >&2; exit 1', ok: 'echo ' + custom }[environment];
    fs.writeFileSync(path.join(dir, 'gh'), '#!/bin/sh\ncase "$2" in\n  rate_limit) echo ' + left + ' ;;\n  */deployment-branch-policies) echo "' + branches + '" ;;\n  */environments/sprint-project) ' + env + ' ;;\nesac\n', { mode: 0o755 });
    fs.writeFileSync(path.join(dir, 'plan'), plan);
    fs.writeFileSync(path.join(dir, 'node'), '#!/bin/sh\ncat "' + path.join(dir, 'plan') + '"\nexit ' + exit + '\n', { mode: 0o755 });
    const out = path.join(dir, 'output');
    fs.writeFileSync(out, '');
    const r = spawnSync('bash', ['--noprofile', '--norc', '-eo', 'pipefail', '-c', step], { encoding: 'utf8',
      env: { PATH: dir + ':/usr/bin:/bin', GITHUB_REPOSITORY: REPO, GITHUB_OUTPUT: out, EVERY_BRANCH: everyBranch } });
    const sent = /^plan=(.*)$/m.exec(fs.readFileSync(out, 'utf8'))?.[1] ?? '';
    fs.rmSync(dir, { recursive: true });
    return { code: r.status, sent, log: r.stdout + r.stderr };
  }
  test('passes the plan compressed, in one line', () => {
    const r = runStep();
    assert.equal(r.code, 0, r.log);
    assert.equal(zlib.gunzipSync(Buffer.from(r.sent, 'base64')).toString(), '{"a":"TITLE"}');
    assert.doesNotMatch(r.log + r.sent, /TITLE/);
  });
  for (const [name, over, code, said] of /** @type {[string, Parameters<typeof runStep>[0], number, RegExp][]} */ ([
    ['no environment is a notice', { environment: 'none' }, 0, /::notice .*does not exist/],
    ['an environment that cannot be read is red', { environment: 'broken' }, 1, /::error .*could not be read/],
    ['an environment open to more branches is red', { branches: 'branch main, branch rc/next' }, 1, /::error .*not limited to the branch main alone/],
    ['an environment with no list of its own branches is red', { custom: 'false' }, 1, /::error .*not limited to the branch main alone/],
    ['an environment with no branch policy is red', { custom: 'null' }, 1, /::error .*not limited to the branch main alone/],
    ['a repository secret of the same name is red', { everyBranch: 'true' }, 1, /::error .*is a repository secret/],
    ['599 calls left writes nothing', { left: '599' }, 0, /::warning::calls left in this hour: 599\./],
    ['calls left not read writes nothing', { left: 'null' }, 0, /::warning::/],
  ])) test(name, () => {
    const r = runStep(over);
    assert.deepEqual([r.code, r.sent], [code, ''], r.log);
    assert.match(r.log, said);
  });
  test('a reading that fails is red, and passes nothing on', () => {
    const r = runStep({ exit: 2 });
    assert.deepEqual([r.code, r.sent], [2, '']);
  });
  test('a plan over 100 KB is red', () => {
    const r = runStep({ plan: Array.from({ length: 9000 }, (_, i) => String(Math.sin(i))).join(',') });
    assert.deepEqual([r.code, r.sent], [1, '']);
    assert.match(r.log, /over 100 KB/);
  });
  test('the step of write hands the plan to the script as it was', () => {
    const line = /^ {8}run: (printf .*)$/m.exec(write)?.[1] ?? '';
    const r = spawnSync('bash', ['-eo', 'pipefail', '-c', line.replace('node .github/scripts/sprint-project.js write', 'cat')],
      { encoding: 'utf8', env: { PATH: '/usr/bin:/bin', PLAN: zlib.gzipSync('{"b":1}').toString('base64') } });
    assert.equal(r.stdout, '{"b":1}');
  });
});
