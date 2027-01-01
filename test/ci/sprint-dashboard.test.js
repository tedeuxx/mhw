// The sprint's page (#913), .github/scripts/sprint-dashboard.js and its workflow. Every gh answer is synthetic (a
// function) and the workflow's step runs against stand-ins for gh and node. No network, no account.
import '../helpers/isolate.js';
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { bars, inert, main, onTime, opening } from '../../.github/scripts/sprint-dashboard.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const WORKFLOW = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'sprint-dashboard.yml'), 'utf8');
const REPO = 'acme/widgets';
const HEAD = 'a'.repeat(40);
const NOW = new Date('2026-11-04T12:00:00Z');

const label = (/** @type {string} */ name) => ({ name });
const issue = (/** @type {number} */ number, over = {}) => ({ number, title: 'Title ' + number, body: 'Opening ' + number + '.', state: 'open',
  created_at: '2026-10-30T09:00:00Z', closed_at: null, state_reason: null, labels: ['loop', 'ready', 'sp:2'].map(label), milestone: { number: 2 }, ...over });
const pull = (/** @type {number} */ number, /** @type {number} */ cites, over = {}) => ({ number, title: 'pr', body: 'Refs #' + cites, state: 'closed', draft: false,
  created_at: '2026-11-02T10:00:00Z', merged_at: '2026-11-02T11:00:00Z', base: { ref: 'rc/next' }, head: { sha: HEAD }, ...over });
const opened = { state: 'open', merged_at: null };
const sprint = (/** @type {number} */ number, over = {}) => ({ number, title: 'sprint-0' + number, state: 'open',
  created_at: '2026-11-01T00:00:00Z', due_on: '2026-11-08T00:00:00Z', closed_at: null, ...over });
const comment = (/** @type {string} */ body, at = '2026-11-02T10:30:00Z', who = 'OWNER') => ({ body, created_at: at, author_association: who });
const gate = (/** @type {string} */ literal, at = '2026-11-03T08:00:00Z', who = 'OWNER') =>
  comment('<!-- gatekeeper-verdict: quality-assurance -->\n' + literal + '\nhead: ' + HEAD + '\nowner-check: none', at, who);
const record = (/** @type {string} */ state, over = {}, at = '2026-11-02T10:30:00Z', who = 'OWNER') => comment('<!-- worklog-event:v1 -->\n```json\n' + JSON.stringify({ stage: 'build',
  run_id: 'run-1', timestamp: '2026-11-02T10:30:00Z', evidence: [], handoff: { state, to: null }, ...over }) + '\n```\n', at, who);

/** @typedef {{ milestones: any[], issues: any[], pulls: any[], timelines: Record<number, any[]>, threads: Record<number, any[]> }} World */
/** @param {Partial<World>} over @returns {World} */
const world = (over) => ({ milestones: [sprint(2)], issues: [], pulls: [], timelines: {}, threads: {}, ...over });

/** @param {World} w @param {string[]} [calls] @param {string} [fail] */
function runner(w, calls = [], fail = '') {
  return (/** @type {string} */ tool, /** @type {string[]} */ args) => {
    assert.equal(tool, 'gh');
    assert.deepEqual([args[0], args[2], args[3]], ['api', '-X', 'GET'], 'only a read by its method');
    calls.push(args.join(' '));
    const endpoint = args[1].replace('repos/' + REPO + '/', '');
    /** @type {any} */
    const fields = Object.fromEntries(args.slice(4).filter((a) => a !== '-f').map((a) => a.split('=')));
    if (fail === endpoint) return { code: 1, stdout: '', stderr: 'no' };
    const page = (/** @type {any[]} */ list) => ({ code: 0, stderr: '', stdout: JSON.stringify(list.slice((Number(fields.page) - 1) * 100, Number(fields.page) * 100)) });
    if (endpoint === 'milestones') return page(w.milestones);
    if (endpoint === 'pulls') return page(w.pulls.filter((p) => p.state === fields.state));
    if (endpoint === 'issues') return page([...w.issues, ...w.pulls.map((p) => issue(p.number, { state: p.state, labels: [], milestone: null, pull_request: {} }))]);
    if (endpoint === 'issues/comments') {
      return page(Object.entries(w.threads).flatMap(([n, list]) => list.map((c) => ({ ...c, issue_url: 'https://api.github.com/repos/' + REPO + '/issues/' + n }))));
    }
    const m = /^issues\/(\d+)\/timeline$/.exec(endpoint);
    if (m) return page(w.timelines[Number(m[1])] ?? []);
    throw new Error('unexpected endpoint ' + endpoint);
  };
}

/** @param {Partial<World>} over @param {{ now?: Date, calls?: string[], fail?: string, args?: string[] }} [io] */
function read(over, { now = NOW, calls = [], fail = '', args = [] } = {}) {
  let out = '';
  let err = '';
  const code = main(['--repo=' + REPO, ...args], {}, { run: runner(world(over), calls, fail), now, write: (s) => { out += s; }, error: (s) => { err += s; } });
  return { code, out, err };
}
/** The text of one `###` group, or ''. @param {string} out @param {string} name */
const group = (out, name) => out.split(/^(?=##)/m).find((part) => part.startsWith('### ' + name)) ?? '';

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

describe('where an open item is', () => {
  const labels = (/** @type {string[]} */ ...names) => ({ labels: names.map(label) });
  for (const [name, title, over, text] of /** @type {[string, string, Partial<World>, RegExp][]} */ ([
    ['blocked wins over everything', 'Blocked', { issues: [issue(1, labels('loop', 'ready', 'blocked'))], pulls: [pull(10, 1, opened)], threads: { 10: [gate('REQUEST-CHANGES')] },
      timelines: { 1: [{ event: 'labeled', created_at: '2026-11-03T00:00:00Z', label: label('blocked') }] } }, /Since 3 Nov\. No reason recorded\./],
    ['a blocked item shows its last record', 'Blocked', { issues: [issue(1, labels('loop', 'blocked'))], threads: { 1: [record('no token')] } }, /Last record: no token/],
    ['a verdict that waits for the owner', 'Waiting for the owner', { issues: [issue(1)], pulls: [pull(10, 1, opened)], threads: { 10: [gate('REQUEST-CHANGES', '2026-11-02T08:00:00Z'), gate('APPROVE-PENDING-HUMAN')] } }, /Since 3 Nov\./],
    ['a record that names the owner next', 'Waiting for the owner', { issues: [issue(1)], pulls: [pull(10, 1)], threads: { 1: [record('a yes', { handoff: { state: 'a yes', to: 'owner' } })] } }, /Since 2 Nov\. Last record: a yes/],
    ['sent back', 'Sent back', { issues: [issue(1)], pulls: [pull(10, 1, opened)], threads: { 10: [gate('REQUEST-CHANGES')] } }, /Since 3 Nov\./],
    ['a stranger\'s verdict counts for nothing', 'In review', { issues: [issue(1)], pulls: [pull(10, 1, opened)], threads: { 10: [gate('REQUEST-CHANGES', undefined, 'NONE')] } }, /Since 2 Nov\./],
    ['in review, with an earlier slice merged', 'In review', { issues: [issue(1)], pulls: [pull(9, 1), pull(10, 1, opened)] }, /#1\b/],
    ['merged, and the record says what is missing', 'Merged, waiting', { issues: [issue(1)], pulls: [pull(10, 1)], threads: { 1: [record('merged into rc/next; the Issue waits for a run')] } }, /Since 2 Nov\. Last record: the Issue waits for a run$/m],
    ['a description closed again after the merge', 'Not started', { issues: [issue(1)], pulls: [pull(10, 1)], threads: { 1: [record('closed', { stage: 'intake', timestamp: '2026-11-01T00:00:00Z' }, '2026-11-03T00:00:00Z')] } }, /#1\b/],
    ['a description closed before the merge', 'Merged, waiting', { issues: [issue(1)], pulls: [pull(10, 1)], threads: { 1: [record('closed', { stage: 'intake', timestamp: '2026-11-03T00:00:00Z' }, '2026-11-01T00:00:00Z')] } }, /#1\b/],
    ['a draft', 'Not started', { issues: [issue(1)], pulls: [pull(10, 1, { ...opened, draft: true })] }, /#1\b/],
    ['a pull request to another branch', 'Not started', { issues: [issue(1)], pulls: [pull(10, 1, { base: { ref: 'main' } })] }, /#1\b/],
    ['a pull request closed and not merged', 'Not started', { issues: [issue(1)], pulls: [pull(10, 1, { merged_at: null })] }, /#1\b/],
  ])) test(name, () => {
    const r = read(over);
    assert.equal(r.code, 0, r.err);
    assert.match(group(r.out, title), text);
    assert.equal(r.out.split('/issues/1)').length, 2, 'the item is in one place');
  });
  test('the record posted last stands, whatever time it carries, and a stranger\'s is not read', () => {
    const r = read({ issues: [issue(1)], threads: { 1: [record('an older one', { timestamp: '2026-11-03T00:00:00Z' }, '2026-11-02T10:00:00Z'),
      record('the newest', { timestamp: '2026-11-01T00:00:00Z' }, '2026-11-02T11:00:00Z'), record('from a stranger', {}, '2026-11-04T00:00:00Z', 'NONE')] } });
    assert.match(r.out, /Last record: the newest/);
    assert.doesNotMatch(r.out, /older one|stranger/);
  });
  test('says when nothing is stopped, and counts what is', () => {
    assert.match(read({ issues: [issue(1)] }).out, /^No item is marked as blocked, as sent back or as waiting for the owner\.$/m);
    assert.match(read({ issues: [issue(1, labels('loop', 'blocked')), issue(2)] }).out, /^1 item stopped, listed first\.$/m);
  });
});

describe('the page', () => {
  const four = { milestones: [sprint(1, { state: 'closed', created_at: '2026-10-01T00:00:00Z', closed_at: '2026-10-31T00:00:00Z' }), sprint(2), sprint(3)],
    issues: [issue(1, { state: 'closed', closed_at: '2026-11-03T00:00:00Z', state_reason: 'completed', labels: [label('loop'), label('sp:3')] }),
      issue(2), issue(3, { labels: [label('loop'), label('ready')] }), issue(4, { state: 'closed', closed_at: '2026-11-03T00:00:00Z', state_reason: 'not_planned' }),
      issue(5, { milestone: { number: 3 } }), issue(6, { milestone: null })],
    pulls: [pull(10, 1), pull(11, 2)],
    timelines: Object.fromEntries([1, 2].map((n) => [n, [{ event: 'milestoned', created_at: '2026-11-01T01:00:00Z', milestone: { title: 'sprint-02' } }]])) };
  test('counts the points, and names an item with no estimate', () => {
    const { out } = read(four);
    assert.match(out, /^# sprint-02$/m);
    assert.match(out, /^\| Closed \| 1 \| 3 \|$/m);
    assert.match(out, /^\| Merged, waiting for its proof \| 1 \| 2 \|$/m);
    assert.match(out, /^\| Not started \| 1 \| 0 \|$/m);
    assert.match(out, /\*\*On track\*\*: 60% of the points are closed, and 50% of the time has passed\. 4 days left, until 8 Nov, 00:00\./);
    assert.match(out, /with no estimate: #3\./);
    assert.doesNotMatch(out, /issues\/[56]\)/);
  });
  test('shows a rule with what departed, and a missing figure as not recorded', () => {
    const { out } = read(four);
    assert.match(out, /^\| The build was recorded \| 0 of 2 \| \[10\]\(https:\/\/github\.com\/acme\/widgets\/pull\/10\), \[11\]/m);
    assert.match(out, /Tokens not recorded\. The share of the weekly allowance is not recorded/);
    assert.match(out, /^\| {2}\| Trend \| 02\* \| 03\* \|$/m);
    assert.match(out, /^\| The build was recorded \| ·▁· \| 0% \| – \|$/m);
    assert.match(out, /^\| {2}\| 01 \| 02\* \| 03\* \|$/m);
    assert.match(out, /^\| The build was recorded \| – \| 0% \| – \|$/m);
    assert.match(out, /^\| Tokens read for each Issue \| ··· \| – \| – \|$/m);
  });
  test('the time ends when the due day starts in UTC, shown in the page\'s time zone', () => {
    const late = { milestones: [sprint(2, { due_on: '2026-11-08T08:00:00Z' })], issues: [issue(1)] };
    assert.match(read(late).out, /until 8 Nov, 00:00\./);
    assert.match(read(late, { args: ['--time-zone=America/Sao_Paulo'] }).out, /4 days left, until 7 Nov, 21:00\./);
    assert.match(read(late, { now: new Date('2026-11-08T00:00:00Z') }).out, /\*\*Overdue\*\*/);
  });
  test('usage is counted for each Issue, and the page says that the count changed', () => {
    assert.match(read(four).out, /\*\*Usage:\*\* 0 of \d Issues? with a pull request merged in this sprint have figures\./);
    assert.match(read(four).out, /usage count changed on 1 January 2027/);
    assert.match(read(four).out, /the figure of a closed sprint changes when one of its Issues gets a new merge/);
  });
  const used = (/** @type {string} */ run, /** @type {number} */ input) => record('done', { run_id: run, usage: { usage_provenance: 'native', tokens_input: input, tokens_output: 9_900_000 } });
  const three = { issues: [1, 2, 3].map((n) => issue(n)), timelines: Object.fromEntries([1, 2, 3].map((n) => [n, [{ event: 'milestoned', created_at: '2026-11-01T10:00:00Z', milestone: { title: 'sprint-02' } }]])),
    pulls: [pull(10, 1), pull(11, 1), pull(12, 2), pull(13, 3)] };
  test('shows the average of input tokens over Issues, not sessions, pull requests or output', () => {
    const { out } = read({ ...three, threads: { 1: [used('a', 2_000_000), used('b', 4_000_000)], 2: [used('c', 3_000_000)] } });
    assert.match(out, /\*\*Usage:\*\* 2 of 3 Issues with a pull request merged in this sprint have figures\. On average, 4\.5M tokens read for each of the 2 that can be averaged, with all/);
    assert.match(out, /^\| The Issue has usage figures \| ▆ \| 67% \|$/m);
    assert.match(out, /^\| Tokens read for each Issue \| █ \| 4\.5M \|$/m);
  });
  test('usage that was recorded and cannot be averaged is not called "not recorded"', () => {
    const { out } = read({ ...three, threads: { 1: [used('a', 2_000_000)], 2: [used('a', 3_000_000)] } });
    assert.match(out, /Tokens recorded, but they cannot be averaged\./);
    assert.match(out, /^\| Tokens read for each Issue \| · \| not averaged \|$/m);
  });
  test('with every item closed, the sprint is still the open one, and it is finished', () => {
    assert.match(read({ issues: [issue(1, { state: 'closed', closed_at: '2026-11-03T00:00:00Z' })] }).out, /\*\*Finished\*\*/);
  });
  test('with no open sprint, it says so and keeps the trend', () => {
    const { out } = read({ milestones: [sprint(1, { state: 'closed', closed_at: '2026-11-03T00:00:00Z' })] });
    assert.match(out, /^## No sprint is open$/m);
    assert.match(out, /^## From sprint to sprint$/m);
  });
  test('with no sprint at all, it says so', () => assert.match(read({ milestones: [] }).out, /^## No sprint is open$/m));
  test('reads each listing once, and prints nothing when a read fails', () => {
    /** @type {string[]} */
    const calls = [];
    read(four, { calls });
    assert.equal(new Set(calls).size, calls.length);
    const r = read(four, { fail: 'issues/comments' });
    assert.equal(r.code, 2);
    assert.equal(r.out, '');
  });
  test('free text is never Markdown, HTML, a mention, a reference or a new line', () => {
    const bad = 'a|b @owner #12 GH-12 <b>x</b> [l](https://x.io) `c` www.x.io\r\n# h';
    const r = read({ issues: [issue(1, { body: '', title: bad }), issue(2, { body: bad })], threads: { 1: [record(bad)] } });
    const lines = r.out.split('\n').filter((l) => l.startsWith('- '));
    assert.equal(lines.length, 2);
    for (const l of lines) {
      const text = l.replace(/\(\[#\d\]\(https:[^)]*\)\)/, '').replaceAll('<br>', '');
      assert.doesNotMatch(text, /[|<>[\]()`]|@\w|(?<!&)#\d|GH-\d|:\/\/|www\./);
      assert.match(text, /a&#124;b @\u2060owner #\u206012/);
    }
  });
});

test('inert cuts long text at a word', () => assert.equal(inert('one two three', 9), 'one two…'));
test('opening takes the first sentence, past a heading and a comment', () => {
  assert.equal(opening('<!-- x\ny -->\n## The goal\n\nA skill that got worse can never merge again here. More.'), 'A skill that got worse can never merge again here.');
  assert.equal(opening(null), '');
});
test('bars scale to the top, and mark what was not recorded', () => assert.equal(bars([0, 0.5, 1, 'not recorded'], 1), '▁▅█·'));

describe('the workflow', () => {
  const step = WORKFLOW.slice(WORKFLOW.indexOf('        run: |\n') + 15).split('\n').map((l) => l.slice(10)).join('\n');
  /** @param {number | string} left @param {number} exit the script's exit code */
  function runStep(left, exit) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sprint-dashboard-'));
    const log = path.join(dir, 'log');
    fs.writeFileSync(path.join(dir, 'gh'), '#!/bin/sh\nif [ "$2" = rate_limit ]; then echo ' + left + '; else echo "gh $*" >> "' + log + '"; fi\n', { mode: 0o755 });
    fs.writeFileSync(path.join(dir, 'node'), '#!/bin/sh\necho "node $*" >> "' + log + '"\nexit ' + exit + '\n', { mode: 0o755 });
    const r = spawnSync('bash', ['-e', '-c', step], { encoding: 'utf8', env: { PATH: dir + ':/usr/bin:/bin', GITHUB_REPOSITORY: REPO, RUNNER_TEMP: dir, PAGE: '7' } });
    const calls = fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : '';
    fs.rmSync(dir, { recursive: true });
    return { code: r.status, calls, out: r.stdout };
  }
  test('writes one Issue, and only after the script succeeded', () => {
    const good = runStep(500, 0);
    assert.equal(good.code, 0);
    assert.match(good.calls, /^node .*sprint-dashboard\.js --repo=acme\/widgets .*\ngh api repos\/acme\/widgets\/issues\/7 -X PATCH -F body=@\S+page\.md --silent\n$/);
    const bad = runStep(500, 2);
    assert.equal(bad.code, 2);
    assert.doesNotMatch(bad.calls, /gh /);
  });
  test('reads and writes nothing with fewer than 500 calls left', () => {
    const r = runStep(499, 0);
    assert.deepEqual([r.code, r.calls], [0, '']);
    assert.match(r.out, /::warning::calls left in this hour: 499\./);
  });
  for (const left of ['', 'null']) test('nor when the calls left read as "' + left + '"', () => {
    const r = runStep(left, 0);
    assert.deepEqual([r.code, r.calls], [0, '']);
  });
  test('holds the least permissions, names one Issue, and reads rc/next', () => {
    const block = /^ {4}permissions:\n((?: {6}.*\n)+)/m.exec(WORKFLOW)?.[1];
    assert.equal(block, '      contents: read\n      pull-requests: read\n      issues: write\n');
    assert.match(WORKFLOW, /^permissions: \{\}$/m);
    assert.equal(WORKFLOW.match(/^\s+PAGE: "\d+"$/gm)?.length, 1);
    assert.match(WORKFLOW, /^ {10}ref: rc\/next$/m);
    assert.doesNotMatch(step, /\$\{\{/);
  });
});
