// changelog-review (#758, ADR-0075), .github/scripts/changelog-review.js and its workflow. The logic runs on
// synthetic changelogs against an in-memory GitHub that keeps what it is told; the gh calls run against a
// recorded function. No network, no account.
import '../helpers/isolate.js';
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  BOT, HARD_LIMIT, MARKER, PART_LIMIT, RECORD, SOURCE, compareVersions, download, elementsIn, findIssue, gh, githubApi, inert, listedIds,
  paginate, parseChangelog, readRecord, review, select,
} from '../../.github/scripts/changelog-review.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SCRIPT = path.join(ROOT, '.github', 'scripts', 'changelog-review.js');
const RECORDED = JSON.stringify({ reviewed: '2.1.9' });
const bot = { login: BOT, type: 'Bot' };

/** @param {Record<string, string[]>} versions newest first */
const changelog = (versions) => '# Changelog\n' + Object.entries(versions).map(([v, es]) => '\n## ' + v + '\n\n' + es.map((e) => '- ' + e + '\n').join('')).join('');
const OLD = { '2.1.9': ['Added a hook'] };

/** An in-memory GitHub that counts its writes. */
function fake() {
  /** @type {Array<{ number: number, title: string, body: string, user: { login: string, type: string }, pull_request?: unknown }>} */
  const issues = [];
  /** @type {Record<number, Array<{ body: string, user: { login: string, type: string } }>>} */
  const comments = {};
  const state = { issues, comments, writes: 0 };
  return {
    state,
    openIssues: () => issues,
    /** @param {number} n */
    comments: (n) => comments[n] ?? [],
    /** @param {string} title @param {string} body */
    createIssue: (title, body) => {
      state.writes++;
      issues.push({ number: 7, title, body, user: bot });
      return 7;
    },
    /** @param {number} n @param {string} body */
    addComment: (n, body) => {
      state.writes++;
      (comments[n] ??= []).push({ body, user: bot });
    },
  };
}
/** @param {ReturnType<typeof fake>} g */
const written = (g) => [...g.state.issues.map((i) => i.body), ...Object.values(g.state.comments).flat().map((c) => c.body)].join('\n');

describe('the record', () => {
  test('names a version, and says what was not reviewed', () => {
    const text = fs.readFileSync(RECORD, 'utf8');
    assert.ok(compareVersions(readRecord(text), '2.1.355') >= 0);
    assert.match(JSON.parse(text).not_reviewed, /before 2\.1\.355 were NOT reviewed/);
  });
  test('without a version is refused', () => {
    for (const bad of ['{}', '{"reviewed":"latest"}', '{"reviewed":"2.1"}', 'null']) assert.throws(() => readRecord(bad), /no `reviewed` version/);
  });
});

describe('reading the changelog', () => {
  test('versions compare as numbers', () => {
    assert.ok(compareVersions('2.1.100', '2.1.99') > 0);
    assert.ok(compareVersions('2.2.0', '2.1.355') > 0);
    assert.equal(compareVersions('2.1.9', '2.1.9'), 0);
  });
  test('a wrapped line joins its entry, and text with no bullet is kept as an entry', () => {
    const [r] = parseChangelog('# Changelog\n\n## 1.0.0\n\n- one\n  more\n\nloose text\n* two\n');
    assert.deepEqual(r.entries, ['one more', 'loose text', 'two']);
  });
  test('an unparseable changelog is refused', () => {
    assert.throws(() => parseChangelog('<html>not found</html>'), /no version heading/);
    assert.throws(() => parseChangelog(''), /no version heading/);
    assert.throws(() => parseChangelog('## 1.0.0\n\n## 0.9.0\n'), /no entries/);
    assert.throws(() => parseChangelog('## 1.0.0\n- a\n## Next release\n- b\n'), /line 3 .* not a version/);
    assert.throws(() => parseChangelog('## 1.0.0\n- a\n## 1.0.0\n- b\n'), /twice/);
  });
  test('each configuration element is recognised, and nothing else', () => {
    /** @type {Array<[string, string]>} */
    const cases = [
      ['skill', 'Fixed skills not loading'], ['slash command', 'Added a slash command'], ['slash command', 'Added custom commands'],
      ['slash command', 'Read .claude/commands again'], ['agent', 'Fixed a subagent stopping'], ['hook', 'Added a hook'],
      ['hook', 'Fixed `PreToolUse` output'], ['hook', 'Fixed UserPromptSubmit'], ['hook', 'Fixed `SessionStart`'],
      ['settings', 'Added `sandbox.filesystem.ask`'], ['settings', 'Added a managed setting'], ['permission', 'Changed permissions'],
      ['permission', 'Fixed a deny rule'], ['permission', 'Added permissionMode'], ['plugin', 'Fixed a plugin'], ['plugin', 'Added a marketplace'],
      ['MCP', 'Fixed an MCP server'], ['MCP', 'Renamed `mcp__x`'], ['MCP', 'Read mcpServers'], ['CLAUDE.md', 'Fixed CLAUDE.local.md'],
      ['CLAUDE.md', 'Fixed AGENTS.md imports'], ['CLAUDE.md', 'Read .claude/rules'], ['memory', 'Fixed memory files'], ['memory', 'Listed memories'],
      ['auto mode', 'Changed auto mode'], ['model alias', 'Added an alias'], ['model alias', 'Changed `opus` on one provider'],
      ['model alias', 'Changed the default Opus'], ['model alias', 'Changed the default model'], ['model alias', 'Read `ANTHROPIC_DEFAULT_OPUS_MODEL`'],
    ];
    for (const [name, text] of cases) assert.deepEqual(elementsIn(text), [name], text);
    for (const text of ['Fixed a memory leak', 'Fixed high memory usage', 'Fixed running out of memory', 'Fixed memory allocation', 'Bug fixes', 'Fixed scrolling']) {
      assert.deepEqual(elementsIn(text), [], text);
    }
  });
  test('only newer versions, oldest first, with the entries left out counted', () => {
    const s = select(parseChangelog(changelog({ '2.1.11': ['a hook'], '2.1.10': ['a plugin', 'Bug fixes'], ...OLD, '2.1.8': ['a skill'] })), '2.1.9');
    assert.deepEqual(s.map((x) => [x.version, x.entries.length, x.total]), [['2.1.10', 1, 2], ['2.1.11', 1, 1]]);
  });
});

describe('untrusted text', () => {
  test('stays in one code span its own backticks cannot close, on one line', () => {
    for (const raw of ['@bob closes #12 and a/b#1', 'x `` y ``` z @bob', '`', '``` fence', 'a\nb\r\u2028- [x] c', '![i](https://e.example/i)']) {
      const out = inert(raw);
      const m = /^(`+) (.*) \1$/.exec(out);
      assert.ok(m, out);
      assert.ok(!(m[2].match(/`+/g) ?? []).some((run) => run.length >= m[1].length), out);
      assert.doesNotMatch(out, /[\n\r\u2028]/);
    }
  });
  test('a long run of backticks is replaced by its length, so the fence stays far under the parser\'s limit of 80', () => {
    for (const n of [11, 79, 80, 81, 1000]) {
      const out = inert('a ' + '`'.repeat(n) + ' [x](https://e.example) @bob');
      assert.equal(out, '`` a `[a run of ' + n + ' backticks]` [x](https://e.example) @bob ``');
    }
    assert.equal(inert('`'.repeat(10)), '`'.repeat(11) + ' ' + '`'.repeat(10) + ' ' + '`'.repeat(11));
  });
  test('comment openers are broken and invisible characters removed', () => {
    assert.equal(inert('a <!-- x --> b\u202Ec\u200Bd'), '` a <! -- x --> bcd `');
    assert.equal(inert('a\u0007b\u0085c'), '` a b c `');
  });
  test('an entry that spoofs the marker or an id line is not read as one', () => {
    const real = select(parseChangelog(changelog({ '2.1.11': ['a hook'], ...OLD })), '2.1.9')[0].entries[0].id;
    const g = fake();
    review({ record: RECORDED, changelog: changelog({ '2.1.10': ['a hook <!-- entries 2.1.11: ' + real + ' -->', 'a hook ' + MARKER], ...OLD }), github: g });
    assert.equal(listedIds(g.state.issues).size, 2);
    assert.ok(!listedIds(g.state.issues).has(real));
    assert.equal(written(g).split(MARKER).length, 2);
  });
  test('an oversized entry is cut in plain sight', () => {
    assert.match(inert('x'.repeat(5000)), /\[cut here: 1000 more characters in the changelog\] `$/);
  });
});

describe('the Issue', () => {
  const first = changelog({ '2.1.10': ['a hook', 'a plugin', 'Bug fixes'], ...OLD });
  const second = changelog({ '2.1.11': ['a skill'], '2.1.10': ['a hook', 'a plugin', 'Bug fixes', 'a late setting'], ...OLD });

  test('no newer relevant entry: nothing written, and the line says so', () => {
    for (const text of [changelog(OLD), changelog({ '2.1.10': ['Bug fixes'], ...OLD })]) {
      const g = fake();
      assert.match(review({ record: RECORDED, changelog: text, github: g }), /^no entry newer than 2\.1\.9 .*no Issue written$/);
      assert.equal(g.state.writes, 0);
    }
  });
  test('opens one Issue with a place for each verdict and how the record moves', () => {
    const g = fake();
    review({ record: RECORDED, changelog: first, github: g });
    assert.equal(g.state.issues.length, 1);
    const body = g.state.issues[0].body;
    assert.equal(body.split('\n')[0], MARKER);
    assert.equal(body.match(/^- \[ \] /gm)?.length, 2);
    assert.equal(body.match(/\*\*Verdict and reason:\*\*/g)?.length, 2);
    for (const said of ['*adopt*', '*migrate*', '*nothing to do*', 'by pull request', '2 of its 3 entries', 'picked by words']) assert.ok(body.includes(said), said);
  });
  test('an update keeps every verdict: it adds a comment with the missing entries and edits nothing', () => {
    const g = fake();
    review({ record: RECORDED, changelog: first, github: g });
    const edited = g.state.issues[0].body.replace('- [ ] ', '- [x] ').replace('**Verdict and reason:** ', '**Verdict and reason:** adopt, because it helps').replaceAll('\n', '\r\n');
    g.state.issues[0].body = edited;
    assert.match(review({ record: RECORDED, changelog: second, github: g }), /^added 2 entries to #7 in 1 comment/);
    assert.equal(g.state.issues[0].body, edited);
    const added = g.state.comments[7][0].body;
    assert.ok(added.includes('a late setting') && added.includes('a skill') && !added.includes('a plugin'), added);
    assert.match(added, /### 2\.1\.10\n\nEntries not listed here before: 1\./);
    const writes = g.state.writes;
    assert.match(review({ record: RECORDED, changelog: second, github: g }), /already lists every newer entry/);
    assert.equal(g.state.writes, writes);
  });
  test('a run that failed after the first part is completed by the next', () => {
    const many = changelog({ '2.1.10': Array.from({ length: 400 }, (_, i) => 'hook ' + i + ' ' + 'y'.repeat(200)), ...OLD });
    const g = fake();
    const broken = { ...g, addComment: () => { throw new Error('gone'); } };
    assert.throws(() => review({ record: RECORDED, changelog: many, github: broken }), /gone/);
    review({ record: RECORDED, changelog: many, github: g });
    assert.equal(g.state.issues.length, 1);
    assert.equal(written(g).match(/^- \[ \] /gm)?.length, 400);
  });
  test('the same text twice in one version is two entries', () => {
    const g = fake();
    review({ record: RECORDED, changelog: changelog({ '2.1.10': ['a hook', 'a hook'], ...OLD }), github: g });
    assert.equal(listedIds(g.state.issues).size, 2);
  });
  test('only the bot\'s own Issue and comments count', () => {
    const user = { login: 'someone', type: 'User' };
    assert.equal(findIssue([{ number: 1, body: MARKER, user }, { number: 2, body: MARKER, user: bot, pull_request: {} }, { number: 3, body: 'x', user: bot }]), null);
    assert.equal(findIssue([{ number: 4, body: 'moved\r\n' + MARKER + '\r\n', user: bot }])?.number, 4);
    assert.throws(() => findIssue([{ number: 1, body: MARKER, user: bot }, { number: 2, body: MARKER, user: bot }]), /more than one/);
    const line = '<!-- entries 2.1.10: 0123456789ab -->';
    assert.equal(listedIds([{ body: line, user }]).size, 0);
    assert.equal(listedIds([{ body: line, user: bot }]).size, 1);
    assert.equal(listedIds([{ body: 'quoted ' + line, user: bot }]).size, 0);
  });
  test('what cannot be read writes nothing', () => {
    /** @type {Array<[string, RegExp]>} */
    const cases = [['<html>', /no version heading/], [changelog({ '2.1.10': ['a hook'] }), /does not list the recorded version 2\.1\.9/]];
    for (const [text, why] of cases) {
      const g = fake();
      assert.throws(() => review({ record: RECORDED, changelog: text, github: g }), why);
      assert.equal(g.state.writes, 0);
    }
    const g = fake();
    review({ record: RECORDED, changelog: first, github: g });
    assert.throws(() => review({ record: RECORDED, changelog: second, github: { ...g, comments: () => { throw new Error('unread'); } } }), /unread/);
    assert.equal(g.state.writes, 1);
  });
});

describe('the body limit', () => {
  test('thousands of entries are split, none dropped or repeated, each part with room for verdicts', () => {
    const texts = Array.from({ length: 3000 }, (_, i) => 'hook number ' + i + ' ' + '\u00e9'.repeat(i % 300));
    const sections = select(parseChangelog(changelog({ '2.1.11': texts.slice(1500), '2.1.10': texts.slice(0, 1500), ...OLD })), '2.1.9');
    const parts = paginate(sections, MARKER + '\n');
    assert.ok(parts.length > 10);
    for (const p of parts) assert.ok(Buffer.byteLength(p) <= PART_LIMIT, String(Buffer.byteLength(p)));
    assert.ok(PART_LIMIT < HARD_LIMIT - 20000);
    const shown = parts.flatMap((p) => [...p.matchAll(/hook number (\d+) /g)].map((m) => Number(m[1])));
    assert.deepEqual(shown, texts.map((_, i) => i));
    assert.equal(listedIds(parts.map((body) => ({ body, user: bot }))).size, 3000);
    // Each part records exactly the entries it shows.
    for (const p of parts) assert.equal(listedIds([{ body: p, user: bot }]).size, p.match(/^- \[ \] /gm)?.length);
  });
  test('an entry larger than a whole part still gets a part of its own, once', () => {
    const entries = ['first', 'second'].map((id) => ({ id, text: id + ' hook ' + 'x'.repeat(300), elements: ['hook'] }));
    const parts = paginate([{ version: '2.1.9', entries, total: 2, partial: false }], MARKER + '\n', 200);
    assert.deepEqual(parts.map((p) => p.match(/(?:first|second) hook/g)), [['first hook'], ['second hook']]);
  });
});

describe('the outside calls', () => {
  test('download refuses anything but a 200 and never follows a redirect', async () => {
    /** @type {any[]} */
    const seen = [];
    /** @param {number} status @returns {any} */
    const answer = (status) => async (/** @type {any[]} */ ...a) => {
      seen.push(a);
      return new Response('text', { status });
    };
    assert.equal(await download(answer(200)), 'text');
    assert.equal(seen[0][0], SOURCE);
    assert.equal(seen[0][1].redirect, 'error');
    await assert.rejects(download(answer(404)), /HTTP 404/);
    /** @param {any} body @returns {any} */
    const raw = (body) => async () => ({ status: 200, arrayBuffer: async () => body });
    await assert.rejects(download(raw({ byteLength: 33 * 1024 * 1024 })), /is over \d+ bytes/);
    await assert.rejects(download(raw(Uint8Array.of(0x61, 0xff).buffer)), /not valid/);
    await assert.rejects(download(async () => { throw new Error('offline'); }), /offline/);
  });
  test('gh gets the text on stdin only, and every page of a list is read', () => {
    /** @type {Array<{ args: string[], input?: string }>} */
    const calls = [];
    const api = githubApi('o/r', (args, input) => {
      calls.push({ args, input });
      if (args.includes('POST')) return '{"number":3}';
      return JSON.stringify(Array.from({ length: args[1].endsWith('page=1') ? 100 : 5 }, () => ({})));
    });
    assert.equal(api.openIssues().length, 105);
    assert.equal(api.comments(3).length, 105);
    assert.equal(api.createIssue('T', '$(id) @bob'), 3);
    api.addComment(3, '`id`');
    assert.deepEqual(calls.at(-2), { args: ['api', 'repos/o/r/issues', '--method', 'POST', '--input', '-'], input: '{"title":"T","body":"$(id) @bob"}' });
    assert.deepEqual(calls.at(-1), { args: ['api', 'repos/o/r/issues/3/comments', '--method', 'POST', '--input', '-'], input: '{"body":"`id`"}' });
    assert.throws(() => githubApi('', () => ''), /OWNER\/REPO/);
  });
  test('gh: its answer on success, an error on any other exit or when it is absent', { skip: process.platform === 'win32' && 'the stand-in is a POSIX executable' }, () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'phw-758-gh-'));
    const before = process.env.PATH;
    try {
      process.env.PATH = dir;
      assert.throws(() => gh(['api', 'x']), /gh is not on PATH/);
      fs.writeFileSync(path.join(dir, 'gh'), '#!' + process.execPath + `
const input = require('node:fs').readFileSync(0, 'utf8');
console.log(JSON.stringify({ args: process.argv.slice(2), input }));
if (input === 'refuse') { console.error('HTTP 403'); process.exit(1); }
`, { mode: 0o755 });
      assert.deepEqual(JSON.parse(gh(['api', '$(id)'], '@bob')), { args: ['api', '$(id)'], input: '@bob' });
      assert.throws(() => gh(['api', 'x'], 'refuse'), /gh api x failed: HTTP 403/);
    } finally {
      process.env.PATH = before;
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
  test('the command: red on an unreadable changelog, --reviewed only in a dry run', () => {
    /** @param {string[]} args */
    const run = (...args) => spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8', env: { ...process.env, GH_TOKEN: '', PATH: '' } });
    const bad = run('--changelog=' + RECORD);
    assert.equal(bad.status, 1);
    assert.match(bad.stderr, /^::error::changelog-review: /);
    assert.equal(run('--reviewed=2.1.9').status, 2);
    assert.equal(run('--dry-run', '--nope').status, 2);
  });
});

describe('the workflow', () => {
  const yml = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'changelog-review.yml'), 'utf8').replaceAll('\r\n', '\n');
  const code = yml.split('\n').filter((l) => !/^\s*#/.test(l)).join('\n');
  test('runs weekly away from the hour and the half hour, and by hand', () => {
    const cron = /- cron: "(\d+) \d+ \* \* [0-6]"/.exec(code);
    assert.ok(cron);
    assert.ok(![0, 30].includes(Number(cron[1])));
    assert.match(code, /^ {2}workflow_dispatch:$/m);
  });
  test('runs in this repository only, not in a fork', () => {
    assert.match(code, /^ {4}if: github\.repository == 'tedeuxx\/phw' \|\| github\.repository == 'tedeuxx\/mhw' # the name before the rename$/m);
  });
  test('has no permission at the top and two on its one job, one run at a time', () => {
    assert.match(code, /^permissions: \{\}$/m);
    assert.deepEqual(code.match(/^ {4}permissions:\n((?: {6}.*\n)+)/m)?.[1].trim().split(/\n\s*/), ['contents: read', 'issues: write']);
    assert.equal(code.match(/permissions:/g)?.length, 2);
    assert.match(code, /^concurrency:\n {2}group: changelog-review\n {2}cancel-in-progress: false$/m);
  });
  test('pins its actions by commit, keeps no credential, and uses no expression but the job token', () => {
    for (const [, ref] of code.matchAll(/uses: \S+@(\S+)/g)) assert.match(ref, /^[0-9a-f]{40}$/);
    assert.match(code, /persist-credentials: false/);
    assert.deepEqual(code.match(/\$\{\{.*?\}\}/g), ['${{ github.token }}']);
    assert.deepEqual([...code.matchAll(/run: (.*)/g)].map((m) => m[1]), ['node .github/scripts/changelog-review.js']);
  });
});
