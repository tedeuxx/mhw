// What is read of the sprint for its Issue fields (#913), .github/scripts/sprint-health.js. No network: the tracker is
// synthetic.
import '../helpers/isolate.js';
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { activeSprint, counts, onTime, plain, points, readSprint, sentence, whereItIs } from '../../.github/scripts/sprint-health.js';
import { REPO, comment, gate, issue, label, opened, pull, record, runner, sprint, world } from '../helpers/sprint-world.js';

describe('free text', () => {
  test('is one line, with no control or format character and no space at either end', () => {
    assert.equal(plain('  a\n\tb\u0000c\u202Ed\u2028e  '), 'a b c d e');
  });
  test('one word longer than the limit is cut, not passed whole', () => assert.ok(plain('x'.repeat(300), 20).length <= 20));
  test('long text is cut at a word', () => assert.equal(plain('one two three', 9), 'one two…'));
  test('an Issue\'s sentence skips an indented heading, drops code marks and is not cut at a short first period', () => {
    assert.equal(sentence('  ## Problem\n  Run `phw status` now. It helps.'), 'Run phw status now. It helps.');
    assert.equal(sentence('The page says where every item of the sprint stands. And more.'), 'The page says where every item of the sprint stands.');
    assert.equal(sentence('<!-- x\ny -->\n## The goal\n\nA skill that got worse can never merge again here. More.'), 'A skill that got worse can never merge again here.');
    assert.equal(sentence(null), '');
  });
});

describe('the word for "on time"', () => {
  const s = { open: 1, total: 10, closed: 0, merged: 0, start: Date.parse('2026-11-01T00:00:00Z'), due: Date.parse('2026-11-11T00:00:00Z'), now: Date.parse('2026-11-06T00:00:00Z') };
  for (const [word, over] of /** @type {[string, Partial<typeof s>][]} */ ([
    ['Finished', { open: 0, now: s.due + 1 }],
    ['Not known', { due: /** @type {any} */ (null) }],
    ['Not known', { total: 0 }],
    ['Overdue', { now: s.due, closed: 9 }],
    ['Too early to say', { now: s.start + 86400000 - 1 }],
    ['Behind', { now: s.start + 86400000 }],
    ['On track', { closed: 5 }],
    ['At risk', { closed: 4, merged: 1 }],
    ['Behind', { closed: 4 }],
  ])) test(word + ' ' + JSON.stringify(over), () => assert.equal(onTime({ ...s, ...over }).word, word));
});

describe('the sprint in progress', () => {
  const ready = (/** @type {number} */ number, /** @type {string[]} */ labels, over = {}) => issue(number, { labels: labels.map(label), milestone: { number: 2 }, ...over });
  const two = [sprint(2), sprint(1)];
  test('with no eligible Issue, is the oldest open milestone named as a sprint', () => {
    assert.equal(activeSprint(two, [])?.number, 1);
    assert.equal(activeSprint([sprint(1, { state: 'closed' }), sprint(2)], [])?.number, 2);
    assert.equal(activeSprint([sprint(1, { title: 'sprint-01 notes' }), sprint(2)], [])?.number, 2);
  });
  for (const [name, one, number] of /** @type {[string, any, number][]} */ ([
    ['a ready loop Issue', ready(5, ['ready', 'loop']), 2],
    ['a ready product Issue', ready(5, ['ready', 'product']), 2],
    ['an Issue with no ready', ready(5, ['loop']), 1],
    ['a ready Issue of neither type', ready(5, ['ready', 'content']), 1],
    ['a closed one', ready(5, ['ready', 'loop'], { state: 'closed' }), 1],
    ['one of no milestone', ready(5, ['ready', 'loop'], { milestone: null }), 1],
  ])) test('follows ' + name + ' to sprint ' + number, () => assert.equal(activeSprint(two, [one])?.number, number));
  test('counts an open Issue and one closed with no reason, and an estimate is a whole label', () => {
    assert.ok(counts({ state: 'open', state_reason: 'reopened' }));
    assert.ok(counts({ state: 'closed', state_reason: null }));
    assert.equal(points({ labels: [label('asp:3'), label('sp:3x')] }), 0);
  });
});

describe('where an item is', () => {
  const at = (/** @type {{ pulls?: any[], threads?: Record<number, any[]> }} */ { pulls = [], threads = {} }) =>
    whereItIs({ labels: [], pulls, thread: (n) => (threads[n] ?? []).map((c) => ({ body: c.body, createdAt: c.created_at, authorAssociation: c.author_association })),
      number: 1, blockedSince: () => null });
  const review = [pull(11, 1, opened)];
  test('a verdict stands when a later comment is no verdict, and is read with Windows line ends', () => {
    const sentBack = gate('REQUEST-CHANGES');
    assert.equal(at({ pulls: review, threads: { 11: [sentBack, comment('thanks', '2026-11-03T09:00:00Z')] } }).state, 'back');
    assert.equal(at({ pulls: review, threads: { 11: [{ ...sentBack, body: sentBack.body.replaceAll('\n', '\r\n') }] } }).state, 'back');
  });
  for (const [name, state, over] of /** @type {[string, string, { pulls?: any[], threads?: Record<number, any[]> }][]} */ ([
    ['a verdict that waits for the owner', 'owner', { pulls: review, threads: { 11: [gate('REQUEST-CHANGES', '2026-11-02T08:00:00Z'), gate('APPROVE-PENDING-HUMAN')] } }],
    ['a record that names the owner next', 'owner', { pulls: [pull(10, 1)], threads: { 1: [record('a yes', { handoff: { state: 'a yes', to: 'owner' } })] } }],
    ['a stranger\'s verdict counts for nothing', 'review', { pulls: review, threads: { 11: [gate('REQUEST-CHANGES', undefined, 'NONE')] } }],
    ['in review, with an earlier slice merged', 'review', { pulls: [pull(9, 1), ...review] }],
    ['a description closed before the merge', 'merged', { pulls: [pull(10, 1)], threads: { 1: [record('closed', { stage: 'intake' }, '2026-11-01T00:00:00Z')] } }],
    ['a description closed again after the merge', 'idle', { pulls: [pull(10, 1)], threads: { 1: [record('closed', { stage: 'intake' }, '2026-11-03T00:00:00Z')] } }],
    ['a pull request closed and not merged', 'idle', { pulls: [pull(10, 1, { merged_at: null })] }],
  ])) test(name, () => assert.equal(at(over).state, state));
  test('blocked wins over everything', () => {
    assert.equal(whereItIs({ labels: ['blocked'], pulls: review, thread: () => [], number: 1, blockedSince: () => null }).state, 'blocked');
  });
  test('a worklog event with no handoff is read', () => assert.equal(at({ threads: { 1: [record('x', { handoff: undefined })] } }).state, 'idle'));
  test('an item that no one started says nothing more', () => assert.deepEqual(at({}), { state: 'idle', since: null }));
  test('a worklog event that is not of the build is not work that has begun', () => {
    assert.deepEqual(at({ threads: { 1: [record('x', { event_type: 'checkpoint', stage: 'gate' })] } }), { state: 'idle', since: null });
  });
  test('in review since the oldest open pull request, and merged since the newest merge, however they are listed', () => {
    const newer = { created_at: '2026-11-03T10:00:00Z' };
    assert.equal(at({ pulls: [pull(12, 1, { ...opened, ...newer }), pull(11, 1, opened)] }).since, '2026-11-02T10:00:00Z');
    assert.deepEqual(at({ pulls: [pull(12, 1, { merged_at: '2026-11-03T11:00:00Z' }), pull(11, 1), pull(13, 1, { merged_at: null })] }),
      { state: 'merged', since: '2026-11-03T11:00:00Z' });
  });
});

describe('what is read of the tracker', () => {
  const blocked = { labels: [label('blocked')] };
  const read = (/** @type {any[]} */ timeline) => readSprint({ repo: REPO, sliceBranch: 'rc/next' },
    runner(world({ issues: [issue(1, blocked)], pulls: [pull(11, 1)], timelines: { 1: timeline } })));
  const event = (/** @type {string} */ name, /** @type {string} */ on, /** @type {number} */ hour) =>
    ({ event: name, created_at: '2026-11-03T0' + hour + ':00:00Z', ...(on ? { label: label(on) } : {}) });
  test('the Issues are without the pull requests', () => assert.deepEqual(read([]).issues.map((i) => i.number), [1]));
  test('blocked since the newest time that this label was set', () => {
    const t = read([event('labeled', 'blocked', 1), event('labeled', 'blocked', 2), event('unlabeled', 'blocked', 3), event('labeled', 'sp:2', 4), event('labeled', '', 5)]);
    assert.deepEqual(t.where(t.issues[0]), { state: 'blocked', since: '2026-11-03T02:00:00Z' });
    const none = read([]);
    assert.deepEqual(none.where(none.issues[0]), { state: 'blocked', since: null });
  });
});
