// review/issue (Issue #852, ADR-0086): a slice has a ready Issue and a build worklog event that names it. Against a
// synthetic forge only (o/r, example.invalid, SHAs of one repeated hex digit): nothing here calls GitHub.
import '../helpers/isolate.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as r from '../../.github/scripts/review-status.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const HEAD = 'a'.repeat(40);
const URL7 = 'https://github.com/o/r/pull/7';
const read = (/** @type {string} */ rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8').replaceAll('\r\n', '\n');

/** A worklog comment. @param {Record<string, unknown>} [over] @param {string} [author] */
function worklog(over = {}, author = 'OWNER') {
  const event = { issue: 'o/r#1', stage: 'build', event_type: 'checkpoint', evidence: [URL7], ...over };
  return { author_association: author, body: '<!-- worklog-event:v1 -->\n```json\n' + JSON.stringify(event, null, 2) + '\n```' };
}
/** @param {Record<string, any>} [over] */
const issue = (over = {}) => ({ state: 'open', labels: [{ name: 'ready' }], repository_url: 'https://api.example.invalid/repos/o/r',
  comments: [worklog()], events: [{ event: 'labeled', label: { name: 'ready' }, created_at: '2026-01-01T00:00:00Z' }], ...over });
/** @param {Record<string, any>} [over] */
const pull = (over = {}) => ({ headRefOid: HEAD, headRefName: 'loop/1', baseRefName: 'rc/next', isCrossRepository: false, state: 'OPEN',
  comments: [], body: 'Refs #1', createdAt: '2026-01-02T00:00:00Z', headRepo: 'o/r', ...over });

/**
 * gh and git over a few Issues and pull requests, read at the moment of each call, so a test can change them while a
 * run is going. An Issue that is not there, or a read listed in `broken`, fails as gh does.
 * @param {{ issues?: Record<number, any>, pulls?: Record<number, any>, broken?: RegExp, onFetch?: () => void }} [o]
 */
function forge(o = {}) {
  const issues = o.issues ?? { 1: issue() };
  const pulls = o.pulls ?? { 7: pull() };
  /** @type {string[][]} */
  const calls = [];
  /** @type {import('../../src/lib/gh.js').ToolRunner} */
  const exec = (tool, args) => {
    calls.push([tool, ...args]);
    const ok = (/** @type {unknown} */ v) => ({ code: 0, stdout: typeof v === 'string' ? v : JSON.stringify(v), stderr: '' });
    const no = { code: 1, stdout: '', stderr: 'HTTP 404' };
    if (tool === 'git') {
      if (args[0] === 'fetch') o.onFetch?.();
      if (args[0] === 'rev-parse') return ok(args.includes('--is-shallow-repository') ? 'false\n' : HEAD + '\n');
      if (args[0] === 'diff') return ok('docs/x.md\0');
      return ok('');
    }
    if (args[0] === 'pr') return pulls[Number(args[2])] ? ok(pulls[Number(args[2])]) : no;
    if (args[1] === '--method') return o.broken?.test(args.join(' ')) ? no : ok({});
    if (o.broken?.test(args[1])) return no;
    if (args[1] === 'repos/o/r/pulls') {
      return ok(Object.entries(pulls).filter(([, p]) => p.state === 'OPEN').map(([n, p]) => (
        { number: Number(n), body: p.body, head: { repo: { full_name: p.headRepo } } })));
    }
    const at = /^repos\/o\/r\/issues\/(\d+)(\/comments|\/events)?(\?.*)?$/.exec(args[1]);
    const found = at && issues[Number(at[1])];
    if (!at || !found) return no;
    if (at[2] === '/comments') return ok(found.comments);
    if (at[2] === '/events') return ok(found.events);
    const { comments: _c, events: _e, ...rest } = found;
    return ok(rest);
  };
  return { exec, calls, issues, pulls };
}

/** @param {unknown} event @param {ReturnType<typeof forge>} f */
const runEvent = (event, f) => r.main({
  argv: [], cwd: ROOT, exec: f.exec, readEvent: () => JSON.stringify(event),
  env: { GITHUB_REPOSITORY: 'o/r', GITHUB_EVENT_PATH: '/event.json' },
});
const PR_COMMENT = { issue: { number: 7, pull_request: {} }, comment: { body: 'x' } };
/** @param {ReturnType<typeof forge>} f @returns {{ sha: string, context: string, state: string, description: string }[]} */
const posted = (f) => f.calls.filter((c) => c[2] === '--method').map((c) => {
  const field = (/** @type {string} */ k) => String(c.find((a) => a.startsWith(k + '='))).slice(k.length + 1);
  return { sha: c[4].split('/').at(-1) ?? '', context: field('context'), state: field('state'), description: field('description') };
});
/** review/issue after one run of a pull request's own event. @param {Parameters<typeof forge>[0]} [o] */
function status(o = {}) {
  const f = forge(o);
  runEvent(PR_COMMENT, f);
  const all = posted(f);
  assert.deepEqual(all.map((s) => s.context), ['review/route', 'review/quality-assurance', 'review/harness-engineer', 'review/issue']);
  return all[3];
}
/** @param {Record<string, any>} over of Issue 1 */
const withIssue = (over) => status({ issues: { 1: issue(over) } });

test('success: a referenced Issue that is open, ready and holds the build event of this pull request', () => {
  const s = status();
  assert.deepEqual([s.state, s.description, s.sha], ['success', '#1 is ready and has a build worklog naming this PR', HEAD]);
  for (const event_type of ['handoff', 'outcome']) assert.equal(withIssue({ comments: [worklog({ event_type })] }).state, 'success', event_type);
  for (const author of ['MEMBER', 'COLLABORATOR']) assert.equal(withIssue({ comments: [worklog({}, author)] }).state, 'success', author);
  for (const word of ['closes', 'Fixes', '`Refs', '**resolves']) {
    assert.equal(status({ pulls: { 7: pull({ body: 'text\r\n' + word + ' #1\r\n' }) } }).state, 'success', word);
  }
});

test('each condition refuses on its own, and the description names what is missing', () => {
  const noEvent = 'a build worklog naming this PR';
  /** @type {Array<[string, Record<string, any>, string, string]>} name, Issue 1, state, description */
  const table = [
    ['no ready label', { labels: [{ name: 'loop' }] }, 'pending', '#1 lacks the ready label'],
    ['neither', { labels: [], comments: [] }, 'pending', '#1 lacks the ready label and ' + noEvent],
    ['closed', { state: 'closed' }, 'failure', '#1 is closed'],
    ['a pull request number', { pull_request: {} }, 'failure', '#1 is a pull request'],
    ['moved to another repository', { repository_url: 'https://api.example.invalid/repos/o/other' }, 'failure', '#1 is in another repository'],
    ['no event', { comments: [] }, 'pending', '#1 lacks ' + noEvent],
    ['a review-only event', { comments: [worklog({ stage: 'review' })] }, 'pending', '#1 lacks ' + noEvent],
    ['an implementation start', { comments: [worklog({ event_type: 'implementation_start' })] }, 'pending', '#1 lacks ' + noEvent],
    ['an event of another Issue', { comments: [worklog({ issue: 'o/r#2' })] }, 'pending', '#1 lacks ' + noEvent],
    ['an event of another repository', { comments: [worklog({ issue: 'o/other#1' })] }, 'pending', '#1 lacks ' + noEvent],
    ['another pull request', { comments: [worklog({ evidence: ['https://github.com/o/r/pull/8'] })] }, 'pending', '#1 lacks ' + noEvent],
    ['a longer number', { comments: [worklog({ evidence: [URL7 + '7'] })] }, 'pending', '#1 lacks ' + noEvent],
    ['a comment on the pull request', { comments: [worklog({ evidence: [URL7 + '#issuecomment-1'] })] }, 'pending', '#1 lacks ' + noEvent],
    ['another repository\'s pull request', { comments: [worklog({ evidence: ['https://github.com/o/x/pull/7'] })] }, 'pending', '#1 lacks ' + noEvent],
    ['an untrusted author', { comments: [worklog({}, 'NONE')] }, 'pending', '#1 lacks ' + noEvent],
    ['malformed JSON', { comments: [{ author_association: 'OWNER', body: worklog().body.replace('"stage"', 'stage') }] }, 'pending', '#1 lacks ' + noEvent],
    ['no marker', { comments: [{ author_association: 'OWNER', body: worklog().body.replace('<!-- worklog-event:v1 -->', '') }] }, 'pending', '#1 lacks ' + noEvent],
  ];
  for (const [name, over, state, description] of table) {
    const s = withIssue(over);
    assert.deepEqual([s.state, s.description], [state, description], name);
  }
  for (const body of ['', 'Refs o/other#1', 'this refs #1', 'Refs #7']) {
    const s = status({ pulls: { 7: pull({ body }) } });
    assert.deepEqual([s.state, s.description.startsWith('no Issue of this repository referenced')], ['failure', true], body);
  }
});

test('the whole URL is matched, inside prose too', () => {
  for (const line of [URL7, 'PR: ' + URL7 + '.', '(' + URL7 + ')', URL7 + ', head abc', '<' + URL7 + '>']) assert.ok(r.holdsUrl(line, URL7), line);
  for (const line of [URL7 + '6', URL7 + '/files', 'x' + URL7, 7, null]) assert.ok(!r.holdsUrl(line, URL7), String(line));
});

test('a long line of punctuation that anyone with write access can post is read in linear time', () => {
  // Stops that do not end the word: a regex anchored at the end would try again from each of them.
  const hostile = '.'.repeat(100_000) + 'x';
  const from = process.hrtime.bigint();
  assert.ok(!r.holdsUrl(hostile, URL7));
  assert.ok(r.holdsUrl(hostile + ' ' + URL7 + ':!'.repeat(100_000), URL7));
  const ms = Number(process.hrtime.bigint() - from) / 1e6;
  assert.ok(ms < 1500, ms + ' ms');
});

test('usage is never read: absent, unavailable and native give the same result', () => {
  const native = { usage_provenance: 'native', tokens_input: 5, tokens_output: 6 };
  const results = [{}, { usage: { usage_provenance: 'unavailable' } }, { usage: native }, { usage: 'broken' }]
    .map((over) => withIssue({ comments: [worklog(over)] }));
  for (const s of results) assert.deepEqual(s, results[0]);
  assert.equal(results[0].state, 'success');
});

test('one qualifying Issue is enough; with none, the open ones are named first', () => {
  const later = issue({ comments: [worklog({ issue: 'o/r#2' })] });
  assert.equal(status({ issues: { 1: issue({ state: 'closed' }), 2: later }, pulls: { 7: pull({ body: 'Refs #1\nRefs #2' }) } }).state, 'success',
    'the one that qualifies need not be the first');
  const body = 'Refs #2\nRefs #3\nRefs #1';
  const two = issue({ state: 'closed' });
  const three = issue({ labels: [] });
  assert.equal(status({ issues: { 1: issue(), 2: two }, pulls: { 7: pull({ body }) } }).state, 'success', 'closed and unreadable beside it');
  const s = status({ issues: { 2: two, 3: three }, pulls: { 7: pull({ body }) } });
  assert.deepEqual([s.state, s.description],
    ['pending', '#3 lacks the ready label and a build worklog naming this PR; #1 cannot be read; #2 is closed']);
  const many = status({ issues: {}, pulls: { 7: pull({ body: Array.from({ length: 30 }, (_, i) => 'Refs #' + (i + 100)).join('\n') }) } });
  assert.ok(many.description.length <= r.DESCRIPTION_MAX);
});

test('an unreadable Issue is pending on review/issue only, and the other three are still posted', () => {
  for (const broken of [/issues\/1$/, /issues\/1\/comments/]) {
    const f = forge({ broken });
    runEvent(PR_COMMENT, f);
    assert.deepEqual(posted(f).map((s) => s.context + ' ' + s.state), ['review/route success',
      'review/quality-assurance pending', 'review/harness-engineer success', 'review/issue pending'], String(broken));
    assert.equal(posted(f)[3].description, '#1 cannot be read');
  }
  assert.equal(withIssue({ labels: 'ready' }).description, '#1 cannot be read', 'a shape the forge does not give');
});

test('an error in the new part never costs the other statuses', () => {
  // The body is not text: review/issue says it cannot read it, and the three are posted.
  const s = status({ pulls: { 7: pull({ body: null }) } });
  assert.deepEqual([s.state, s.description], ['pending', 'the pull request body cannot be read']);
  // The post of review/issue itself fails, last: the three are already on the head.
  const f = forge({ broken: /context=review\/issue/ });
  assert.throws(() => runEvent(PR_COMMENT, f));
  assert.deepEqual(posted(f).map((x) => x.context), ['review/route', 'review/quality-assurance', 'review/harness-engineer', 'review/issue']);
});

test('a release candidate is not judged', () => {
  const f = forge({ pulls: { 7: pull({ baseRefName: 'main', headRefName: 'rc/next' }) } });
  runEvent(PR_COMMENT, f);
  assert.deepEqual(posted(f).map((x) => x.context), ['review/route', 'review/quality-assurance']);
  assert.ok(!f.calls.some((c) => c[2] === 'repos/o/r/issues/1'), 'no Issue is read');
});

test('the status says when ready was added after the pull request opened, and claims nothing it cannot read', () => {
  const at = (/** @type {string} */ event, /** @type {string} */ day, name = 'ready') => ({ event, label: { name }, created_at: day + 'T00:00:00Z' });
  const LATE = '; ready was added after the PR opened';
  const UNKNOWN = '; when ready was added is not known';
  /** @type {Array<[string, unknown[], string]>} opened on 2026-01-02 */
  const table = [
    ['before it opened', [at('labeled', '2026-01-01')], ''],
    ['after it opened', [at('labeled', '2026-01-03')], LATE],
    ['removed before it opened, added after', [at('labeled', '2025-12-01'), at('unlabeled', '2026-01-01'), at('labeled', '2026-01-03')], LATE],
    ['there when it opened, removed and added again', [at('labeled', '2026-01-03', 'ready'), at('labeled', '2026-01-01'), at('unlabeled', '2026-01-02')], LATE],
    ['on it, removed and added again later', [at('labeled', '2026-01-01'), at('unlabeled', '2026-01-03'), at('labeled', '2026-01-04')], ''],
    ['another label only', [at('labeled', '2026-01-03', 'loop')], UNKNOWN],
    ['no event', [], UNKNOWN],
    ['an unreadable time', [{ event: 'labeled', label: { name: 'ready' } }], UNKNOWN],
  ];
  const OK = '#1 is ready and has a build worklog naming this PR';
  for (const [name, events, note] of table) {
    const s = withIssue({ events });
    assert.deepEqual([s.state, s.description], ['success', OK + note], name);
  }
  const s = status({ broken: /issues\/1\/events/ });
  assert.deepEqual([s.state, s.description], ['success', OK + UNKNOWN], 'a failed read leaves the success');
  assert.ok(s.description.length <= r.DESCRIPTION_MAX);
});

/** The events of an Issue that must re-judge, as GitHub delivers them. */
const ISSUE_EVENTS = [
  ...['labeled', 'unlabeled', 'closed', 'reopened'].map((action) => ({ action, issue: { number: 1 } })),
  ...['created', 'edited', 'deleted'].map((action) => ({ action, issue: { number: 1 }, comment: { body: 'x' } })),
];

test('an Issue\'s event posts review/issue, and only it, on each open pull request into rc/next that references it', () => {
  for (const event of ISSUE_EVENTS) {
    const f = forge({ issues: { 1: issue({ labels: [] }), 2: issue() },
      pulls: { 7: pull(), 8: pull({ body: 'Refs #1\nRefs #2' }), 9: pull({ body: 'Refs #2' }), 10: pull({ headRepo: 'x/r' }) } });
    const res = runEvent(event, f);
    assert.deepEqual(posted(f).map((s) => [s.context, s.state]), [['review/issue', 'pending'], ['review/issue', 'pending']], JSON.stringify(event));
    assert.deepEqual(f.calls.filter((c) => c[1] === 'pr').map((c) => c[3]), ['7', '8'], res.lines.join('\n'));
    assert.ok(f.calls.some((c) => c.includes('base=rc/next') && c.includes('state=open')));
    assert.ok(!f.calls.some((c) => c[0] === 'git'), 'no history is read');
  }
});

test('an Issue\'s event that no open pull request references posts nothing', () => {
  for (const pulls of [{ 7: pull({ body: 'Refs #2' }) }, { 7: pull({ state: 'MERGED' }) }, {}]) {
    const f = forge({ pulls });
    const res = runEvent(ISSUE_EVENTS[0], f);
    assert.deepEqual([res.code, posted(f)], [0, []]);
  }
  // What the listing showed may have changed by the time the pull request is read.
  for (const over of [{ state: 'CLOSED' }, { baseRefName: 'main' }, { isCrossRepository: true }]) {
    const f = forge();
    const exec = f.exec;
    f.exec = (tool, args) => (args[0] === 'pr' ? { code: 0, stdout: JSON.stringify(pull(over)), stderr: '' } : exec(tool, args));
    runEvent(ISSUE_EVENTS[0], f);
    assert.deepEqual(posted(f), [], JSON.stringify(over));
  }
});

test('one pull request that fails does not cost the other, and the run fails', () => {
  const f = forge({ pulls: { 7: pull({ headRefOid: 'abc' }), 8: pull() } });
  assert.throws(() => runEvent(ISSUE_EVENTS[0], f), /PR #7: the pull request has no readable head/);
  assert.deepEqual(posted(f).map((s) => s.context), ['review/issue']);
});

test('review/issue is judged from what is read after the history, so a result gone stale is not posted (#743)', () => {
  /** @type {Array<[string, (f: ReturnType<typeof forge>) => void]>} */
  const table = [
    ['ready removed', (f) => { f.issues[1].labels = []; }],
    ['the Issue closed', (f) => { f.issues[1].state = 'closed'; }],
    ['the event deleted', (f) => { f.issues[1].comments = []; }],
    ['the reference removed', (f) => { f.pulls[7] = pull({ body: '' }); }],
  ];
  for (const [name, change] of table) {
    /** @type {ReturnType<typeof forge>} */
    const f = forge({ onFetch: () => change(f) });
    runEvent(PR_COMMENT, f);
    assert.notEqual(posted(f).find((s) => s.context === 'review/issue')?.state, 'success', name);
    assert.equal(posted(f).length, 4, name);
  }
});

test('the workflow starts on an Issue\'s events and comments, may read Issues, and writes nothing but statuses', () => {
  const wf = read('.github/workflows/review-status.yml').split('\n').filter((l) => !l.trimStart().startsWith('#')).join('\n');
  assert.match(wf, /^ {2}issues:\n {4}types: \[labeled, unlabeled, closed, reopened\]$/m);
  assert.match(wf, /^ {4}permissions:\n {6}contents: read\n {6}pull-requests: read\n {6}issues: read\n {6}statuses: write\n {4}steps:$/m);
  assert.doesNotMatch(wf, /github\.event\.issue\.pull_request/, 'a comment on an Issue is not skipped');
});

test('whoever builds is told to post the build checkpoint, and the event template names a thread\'s run_id', () => {
  const flat = (/** @type {string} */ rel) => read(rel).replace(/\s+/g, ' ');
  const skill = flat('method/skills/worklog/SKILL.md');
  assert.ok(skill.includes('**Whoever builds posts the `build` checkpoint once the pull request is open, before its review**'));
  assert.ok(skill.includes('No dispatch suppresses it'));
  assert.ok(read('method/skills/worklog/SKILL.md').includes('"run_id": "<the session id; in a project thread, a dispatched agent too: the value of CLAUDE_CODE_REMOTE_SESSION_ID>"'));
  assert.ok(flat('method/agents/software-engineer.md').includes('**Once the pull request is open, post the `build` checkpoint**'));
  assert.ok(flat('method/scripts/worklog-contract/README.md').includes('**Whoever builds posts a `build` checkpoint once the pull request is open**'));
  assert.ok(flat('method/skills/definition-of-done/SKILL.md').includes('`build` worklog event that names the pull request'));
});
