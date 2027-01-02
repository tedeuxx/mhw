// What the sprint's page and its Project decide alike (#913), .github/scripts/sprint-health.js: each condition that
// their own tests do not reach. No network: the tracker is synthetic.
import '../helpers/isolate.js';
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { activeSprint, counts, inert, plain, points, readSprint, sentence, whereItIs } from '../../.github/scripts/sprint-health.js';
import { REPO, comment, gate, issue, label, opened, pull, record, runner, sprint, world } from '../helpers/sprint-world.js';

describe('free text', () => {
  test('is one line, with no control or format character and no space at either end', () => {
    assert.equal(plain('  a\n\tb\u0000c\u202Ed\u2028e  '), 'a b c d e');
  });
  test('one word longer than the limit is cut, not passed whole', () => assert.ok(plain('x'.repeat(300), 20).length <= 20));
  for (const c of '\\`*_{}[]<>()|~!&') {
    test('as Markdown, never keeps a bare ' + c, () => assert.equal(inert('a' + c + 'b'), 'a&#' + c.codePointAt(0) + ';b'));
  }
  test('an Issue\'s sentence skips an indented heading, drops code marks and is not cut at a short first period', () => {
    assert.equal(sentence('  ## Problem\n  Run `phw status` now. It helps.'), 'Run phw status now. It helps.');
    assert.equal(sentence('The page says where every item of the sprint stands. And more.'), 'The page says where every item of the sprint stands.');
  });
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
