// The worklog skill (#594, CLI native baseline PRD section 5): `phw worklog` left the CLI and the method
// skill method/skills/worklog/SKILL.md records the event from Claude Code's own session log. This
// suite runs the skill's own blocks, read out of SKILL.md, on synthetic logs in a throwaway HOME, and
// validates what they produce against method/scripts/worklog-contract/event.schema.json (the contract,
// unchanged) with test/helpers/json-schema.js. Every value is synthetic.
//
// Mutation calibration (#594, one time, on a scratch copy of the tree: each mutation applied, the suite run
// red, the source restored, the suite run green again; nothing re-runs them). Each mutates the SOURCE:
//   1. SKILL.md claude-code block: `group_by(.message.id) | map(last.message)` -> `map(.message)` (no dedupe)
//   2. SKILL.md claude-code block: `+ (.cache_read_input_tokens // 0)` dropped
//   3. SKILL.md event template: `"schema_version": 1` -> `"schema_version": "1"`
//   4. src/cli.js: a `worklog` entry put back in MOVED
//   5. SKILL.md sum block: `native` counts every record
//   6. SKILL.md claude-code block: effort always null
//   7. src/commands/launch-line.js (test/helpers/strict-private.js since #599): '/tmp/' dropped from the strict filter
//   8. test/helpers/json-schema.js: additionalProperties no longer asserted (the negative controls go red)
//   9. test/helpers/json-schema.js: the keys compared unsorted in `const` (the key-order control goes red)
//  10. SKILL.md check block: '/tmp/|' dropped from the pattern (the check-block test goes red)
//  11. SKILL.md check block: the corrected_event fields dropped from the list (same test)
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { validate } from '../helpers/json-schema.js';
import { which } from '../helpers/home.js';
import { strictPrivate } from '../helpers/strict-private.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
// Read with LF line ends: a Windows checkout has core.autocrlf=true, so the file arrives with
// CRLF there and the block and template boundaries below are LF-delimited.
const SKILL = fs.readFileSync(path.join(ROOT, 'method', 'skills', 'worklog', 'SKILL.md'), 'utf8').replace(/\r\n/g, '\n');
const SCHEMA = JSON.parse(fs.readFileSync(path.join(ROOT, 'method', 'scripts', 'worklog-contract', 'event.schema.json'), 'utf8'));
const FIXTURES = path.join(ROOT, 'method', 'scripts', 'fixtures', 'worklog');
const MARKER = '<!-- worklog-event:v1 -->';
const JQ = which('jq');
const SH = process.platform === 'win32' ? null : which('sh');
const NEED = !JQ || !SH ? 'needs sh and jq on PATH (POSIX)' : false;
const cleanups = /** @type {Array<() => void>} */ ([]);
after(() => cleanups.forEach((c) => c()));

/** The body of the fenced block whose first line is `first` (that line excluded). @param {string} first */
function block(first) {
  const lines = SKILL.split('\n');
  const at = lines.indexOf(first);
  assert.ok(at > 0 && /^```/.test(lines[at - 1]), 'SKILL.md has no block opening with ' + first);
  const end = lines.indexOf('```', at);
  return lines.slice(at + 1, end).join('\n');
}

/** The skill's event template: the one ```json block. */
function template() {
  const m = /\n```json\n(\{[\s\S]*?\n\})\n```\n/.exec(SKILL);
  assert.ok(m, 'SKILL.md has no json event template');
  return m[1];
}

function fresh() {
  const d = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'phw-594-')));
  cleanups.push(() => fs.rmSync(d, { recursive: true, force: true }));
  return d;
}

/** @param {string} file @param {string} text */
function put(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
}

/** Run a skill block under sh with a throwaway HOME. @param {string} script @param {Record<string, string>} env @param {string} home */
function run(script, env, home) {
  const p = spawnSync(/** @type {string} */ (SH), ['-c', script], {
    encoding: 'utf8', cwd: home,
    env: { PATH: process.env.PATH || '', HOME: home, ...env },
  });
  assert.equal(p.status, 0, 'block failed: ' + p.stderr);
  return JSON.parse(p.stdout);
}

/** @param {unknown} usage @param {string} type */
const withUsage = (usage, type = 'checkpoint') => ({ ...JSON.parse(fill(template())), event_type: type, usage });

/** Fill the template's placeholders with synthetic values. @param {string} t */
function fill(t) {
  const values = {
    '<repo>-<n>-<event type>-<UTC time, digits only>': 'site-7-checkpoint-20261124t100000z',
    '<owner/repo>#<n>': 'acme/site#7',
    '<UTC time, RFC 3339, such as 2026-11-24T10:00:00Z>': '2026-11-24T10:00:00Z',
    '<the stage: build, review, intake, ...>': 'build',
    '<the session id; in a project thread, a dispatched agent too: the value of CLAUDE_CODE_REMOTE_SESSION_ID>': 'run-a',
    '<initial, or the retry\'s name>': 'initial',
    '<the harness version it reports>': '2.1.331',
    '<the workstation release>': '11.0.0',
    '<its commit, or unknown>': 'unknown',
    '<the persona, or orchestrator>': 'orchestrator',
    '<owner/repo>': 'acme/site',
    '<branch>': 'loop/7-example',
    '<the full or short SHA>': '0123abc',
    '<a public reference: the pull request URL, a check run, a verdict comment>': 'https://github.com/acme/site/pull/8',
    '<where the item is>': 'in review',
  };
  let out = t;
  for (const [k, v] of Object.entries(values)) out = out.split(k).join(v);
  assert.ok(!/<[^>]+>/.test(out), 'a placeholder is left unfilled: ' + out);
  return out;
}

/** A Claude Code assistant log line. @param {string} id @param {string} model @param {Record<string, number>} usage */
const ccLine = (id, model, usage) => JSON.stringify({ type: 'assistant', message: { id, model, role: 'assistant', content: [{ type: 'text', text: 'SECRET-PROSE' }], usage } }) + '\n';

test('Claude Code: deduplicated by message, cache tokens counted, subagent logs summed, effort read', { skip: NEED }, () => {
  const home = fresh();
  const dir = path.join(home, '.claude', 'projects', '-x-site');
  const u1 = { input_tokens: 3, cache_creation_input_tokens: 100, cache_read_input_tokens: 1000, output_tokens: 20 };
  const u2 = { input_tokens: 2, cache_creation_input_tokens: 0, cache_read_input_tokens: 500, output_tokens: 7 };
  // m1 is written twice (one line per content block): it must count once.
  put(path.join(dir, 'sess-1.jsonl'), ccLine('m1', 'claude-opus-5-5', u1) + ccLine('m1', 'claude-opus-5-5', u1) + JSON.stringify({ type: 'user', message: { content: 'x' } }) + '\n'
    + ccLine('m0', '<synthetic>', { input_tokens: 0, output_tokens: 0 }));
  put(path.join(dir, 'sess-1', 'subagents', 'agent-a1.jsonl'), ccLine('m2', 'claude-opus-5-5', u2));
  put(path.join(dir, 'other-session.jsonl'), ccLine('m9', 'claude-opus-5-5', { input_tokens: 999999, output_tokens: 999999 }));
  const usage = run(block('# worklog-usage: claude-code'), { CLAUDE_CODE_SESSION_ID: 'sess-1', CLAUDE_EFFORT: 'medium' }, home);
  assert.deepEqual(usage, { usage_provenance: 'native', model: 'claude-opus-5-5', effort: 'medium', tokens_input: 1605, tokens_output: 27, credits: null });
  assert.deepEqual(validate(SCHEMA, withUsage(usage)), []);
  assert.ok(!JSON.stringify(usage).includes('SECRET-PROSE'), 'prose left the log');
});

test('Claude Code: two models leave the model null; no session id is unavailable', { skip: NEED }, () => {
  const home = fresh();
  const dir = path.join(home, '.claude', 'projects', '-x-site');
  put(path.join(dir, 's2.jsonl'), ccLine('a', 'claude-opus-5-5', { input_tokens: 1, output_tokens: 1 }));
  put(path.join(dir, 's2', 'subagents', 'agent-b.jsonl'), ccLine('b', 'claude-haiku-4-5', { input_tokens: 1, output_tokens: 1 }));
  const two = run(block('# worklog-usage: claude-code'), { CLAUDE_CODE_SESSION_ID: 's2' }, home);
  assert.equal(two.model, null);
  assert.equal(two.effort, null);
  assert.equal(two.tokens_input, 2);
  const none = run(block('# worklog-usage: claude-code'), {}, home);
  assert.deepEqual(none, { usage_provenance: 'unavailable', model: null, effort: null, tokens_input: null, tokens_output: null, credits: null });
  assert.deepEqual(validate(SCHEMA, withUsage(none, 'outcome')).filter((e) => e.includes('usage')), []);
});

test('the template, joined with a usage record by the skill\'s join block, is a valid event', { skip: NEED }, () => {
  const scratch = fresh();
  const usage = { usage_provenance: 'native', model: 'claude-opus-5-5', effort: 'medium', tokens_input: 1605, tokens_output: 27, credits: null };
  put(path.join(scratch, 'worklog-usage.json'), JSON.stringify(usage, null, 2) + '\n');
  put(path.join(scratch, 'worklog-event.json'), fill(template()));
  const joined = run(block('# worklog-join').split('<scratchpad>').join(scratch), {}, scratch);
  assert.deepEqual(validate(SCHEMA, joined), []);
  assert.deepEqual(joined.usage, usage);
  assert.equal(joined.event_type, 'checkpoint');
  const handoff = { ...joined, event_type: 'handoff', next_act: 'Run the suite on the pull request head.' };
  assert.deepEqual(validate(SCHEMA, handoff), []);
});

test('the sum block reads the posted envelopes and ignores prose and other comments', { skip: NEED }, () => {
  const home = fresh();
  const event = (/** @type {unknown} */ usage) => MARKER + '\n```json\n' + JSON.stringify(withUsage(usage), null, 2) + '\n```\n';
  const comments = [
    { body: event({ usage_provenance: 'native', model: 'm', effort: null, tokens_input: 100, tokens_output: 10, credits: null, list_price_usd_estimate: 0.1 }) },
    { body: event({ usage_provenance: 'native', model: 'k', effort: null, tokens_input: null, tokens_output: null, credits: 0.5, list_price_usd_estimate: 0.2 }) },
    { body: event({ usage_provenance: 'unavailable', model: null, effort: null, tokens_input: null, tokens_output: null, credits: null }) },
    { body: 'the `' + MARKER + '` marker in prose, and a {"usage": {"tokens_input": 999}} object' },
    { body: MARKER + '\n```json\n{ not json }\n```\n' },
  ];
  // The first page is full of prose, so every record but one is on the second.
  const pages = [[comments[0], ...Array.from({ length: 99 }, () => ({ body: 'prose' }))], comments.slice(1)];
  const bin = path.join(home, 'bin');
  put(path.join(bin, 'gh'), '#!/bin/sh\nprintf "%s\\n" "$*" >> "' + path.join(home, 'gh.log') + '"\n[ -z "$GH_EXIT" ] || exit "$GH_EXIT"\na="$*"; cat "' + home + '/comments.${a##* page=}.json"\n');
  fs.chmodSync(path.join(bin, 'gh'), 0o755);
  pages.forEach((p, i) => put(path.join(home, `comments.${i + 1}.json`), JSON.stringify(p, null, 1)));
  const script = block('# worklog-sum').split('<n>').join('7').split('<owner/repo>').join('acme/site');
  const p = spawnSync(/** @type {string} */ (SH), ['-c', script], { encoding: 'utf8', env: { PATH: bin + ':' + (process.env.PATH || ''), HOME: home } });
  assert.equal(p.status, 0, p.stderr);
  assert.deepEqual(JSON.parse(p.stdout), { records: 3, native: 2, tokens_input: 100, tokens_output: 10, credits: 0.5,
    list_price_usd_estimate: 0.3, estimate_records: 2 });
  assert.match(fs.readFileSync(path.join(home, 'gh.log'), 'utf8'), /^api repos\/acme\/site\/issues\/7\/comments -X GET -f per_page=100 -f page=1\n.* -f page=2\n$/);
  // A failed read exits non-zero and never reads as an Issue that cost nothing.
  const failed = spawnSync(/** @type {string} */ (SH), ['-c', script], { encoding: 'utf8', env: { PATH: bin + ':' + (process.env.PATH || ''), HOME: home, GH_EXIT: '1' } });
  assert.notEqual(failed.status, 0);
  assert.equal(failed.stdout, '');
});

test('the validator refuses what the contract refuses (negative controls)', () => {
  const ok = JSON.parse(fill(template()));
  assert.deepEqual(validate(SCHEMA, ok), []);
  const native = { usage_provenance: 'native', model: null, effort: null, tokens_input: 1, tokens_output: null, credits: null };
  /** @type {Array<[string, unknown]>} */
  const bad = [
    ['usage on implementation_start', { ...ok, event_type: 'implementation_start', frozen_estimate: { points: 3, provenance: 'p', commitment_points: 3 }, usage: native }],
    ['unavailable with a number', { ...ok, usage: { ...native, usage_provenance: 'unavailable' } }],
    ['native with no number', { ...ok, usage: { ...native, tokens_input: null } }],
    ['a key the usage object does not have', { ...ok, usage: { ...native, note: 'x' } }],
    ['tokens as a string', { ...ok, usage: { ...native, tokens_input: '1' } }],
    ['a model with a space', { ...ok, usage: { ...native, model: 'two words' } }],
    ['a machine-local path in evidence', { ...ok, evidence: ['see /Users/someone/x'] }],
    ['next_act on an outcome', { ...ok, event_type: 'outcome', outcome: 'cancelled', next_act: 'x' }],
    ['schema_version as a string', { ...ok, schema_version: '1' }],
    ['a missing handoff', Object.fromEntries(Object.entries(ok).filter(([k]) => k !== 'handoff'))],
  ];
  for (const [why, event] of bad) assert.notDeepEqual(validate(SCHEMA, event), [], why + ' was accepted');
  // const compares JSON values: key order does not matter, a different key or value does.
  assert.deepEqual(validate({ const: { a: 1, b: 2 } }, { b: 2, a: 1 }), []);
  assert.notDeepEqual(validate({ const: { a: 1, b: 2 } }, { a: 1, c: 2 }), []);
  assert.notDeepEqual(validate({ const: { a: 1, b: 2 } }, { a: 1, b: 3 }), []);
});

test('the published events (retained history) are valid against the schema', () => {
  const files = fs.readdirSync(FIXTURES).filter((f) => f.endsWith('.md'));
  assert.ok(files.length >= 2);
  let n = 0;
  for (const f of files) {
    const body = fs.readFileSync(path.join(FIXTURES, f), 'utf8');
    for (const m of body.matchAll(/<!-- worklog-event:v1 -->\s*```json\s*(\{[\s\S]*?\})\s*```/g)) {
      assert.deepEqual(validate(SCHEMA, JSON.parse(m[1])), [], f);
      n++;
    }
  }
  assert.ok(n >= 3, 'read ' + n + ' events');
});

// Ported from the deleted test/method/worklog.test.js (#476): the schema's two privacy patterns refuse
// these spellings, and the strict filter's reference copy (test/helpers/strict-private.js since #599) agrees with the schema's next_act pattern.
const PRIVATE_SPELLINGS = ['resume from /tmp/x/c.md', 'resume from ~/notes/c.md', 'resume from /var/folders/ab/T/c.md',
  'resume from (/Users/someone/x)', 'resume from /home/someone/c.md', 'resume from /private/var/x', 'open file:///x/y',
  'read site/.brand/positioning.md first', 'read ../.brand/positioning.md first', 'read .BRAND/positioning.md', 'look in the .brand',
  'resume from C:\\Users\\x\\notes.md'];
const PUBLIC_SPELLINGS = ['open the merge request for the branch at the named commit', 're-run the suite',
  'read docs/worklog/README.md', 'the branding section of README.md, and the .branded-x fixture'];

test('the schema refuses machine-local next_act spellings, and the strict filter agrees with it', () => {
  const ok = JSON.parse(fill(template()));
  const strict = new RegExp(SCHEMA.properties.next_act.allOf[2].not.pattern, 'u');
  for (const text of PRIVATE_SPELLINGS) {
    assert.notDeepEqual(validate(SCHEMA, { ...ok, event_type: 'handoff', next_act: text }), [], text);
    assert.equal(strictPrivate(text), true, text);
  }
  for (const text of PUBLIC_SPELLINGS) {
    assert.deepEqual(validate(SCHEMA, { ...ok, event_type: 'handoff', next_act: text, evidence: [text] }), [], text);
    assert.equal(strictPrivate(text), false, text);
  }
  for (const text of [...PRIVATE_SPELLINGS, ...PUBLIC_SPELLINGS]) assert.equal(strictPrivate(text), strict.test(text), text);
});

// B1 of the gate on PR #613: the check block between the join and the post refuses the strict
// private-path filter in every free-text field that is posted, in the event and in a correction's
// corrected_event, and passes public text. Table-driven: every spelling through every field.
const CHECK_FIELDS = /** @type {Array<[string, (e: Record<string, any>, t: string) => void]>} */ ([
  ['evidence', (e, t) => { e.evidence = ['https://github.com/acme/site/pull/8', t]; }],
  ['acceptance_evidence', (e, t) => { e.acceptance_evidence = [t]; }],
  ['next_act', (e, t) => { e.next_act = t; }],
  ['corrected_event.evidence', (e, t) => { e.corrected_event = { evidence: [t] }; }],
  ['corrected_event.acceptance_evidence', (e, t) => { e.corrected_event = { acceptance_evidence: [t] }; }],
  ['corrected_event.next_act', (e, t) => { e.corrected_event = { next_act: t }; }],
]);

/** The comment body the skill writes, for one event. @param {unknown} event */
const comment = (event) => MARKER + '\n```json\n' + JSON.stringify(event, null, 2) + '\n```\n';

/** @param {string} scratch @param {string} script @param {string} body */
function runCheck(scratch, script, body) {
  put(path.join(scratch, 'worklog-comment.md'), body);
  return spawnSync(/** @type {string} */ (SH), ['-c', script], { encoding: 'utf8', env: { PATH: process.env.PATH || '', HOME: scratch } });
}

test('the check block refuses private spellings in every posted field and passes public ones', { skip: NEED }, () => {
  const scratch = fresh();
  const script = block('# worklog-check').split('<scratchpad>').join(scratch);
  const base = JSON.parse(fill(template()));
  const check = (/** @type {Record<string, any>} */ event) => runCheck(scratch, script, comment(event));
  assert.equal(check(base).status, 0, 'the clean template is refused');
  for (const [field, set] of CHECK_FIELDS) {
    for (const text of PRIVATE_SPELLINGS) {
      const e = structuredClone(base);
      set(e, text);
      const r = check(e);
      assert.equal(r.status, 5, field + ': ' + text + ' was not refused');
      assert.ok(!r.stderr.includes(text) && !r.stdout.includes(text), 'the refusal names the matched text');
    }
    for (const text of PUBLIC_SPELLINGS) {
      const e = structuredClone(base);
      set(e, text);
      assert.equal(check(e).status, 0, field + ': ' + text + ' was refused');
    }
  }
  // The block's pattern agrees with the reference strictPrivate on both lists.
  for (const text of [...PRIVATE_SPELLINGS, ...PUBLIC_SPELLINGS]) {
    const e = structuredClone(base);
    e.next_act = text;
    assert.equal(check(e).status !== 0, strictPrivate(text), text);
  }
});

test('phw worklog is an unknown command', () => {
  const phw = (/** @type {string[]} */ args) => spawnSync(process.execPath, [path.join(ROOT, 'bin', 'phw.js'), ...args], { encoding: 'utf8' });
  // `worklog` is answered exactly as an unknown word, bare and with arguments, on each platform's own
  // routing: macOS and Linux name the unknown subcommand, Windows says it is not available there.
  for (const rest of [[], ['prepare-event', 'e.json']]) {
    const got = phw(['worklog', ...rest]);
    const unknown = phw(['nope', ...rest]);
    assert.equal(got.status, 2, rest.join(' '));
    assert.equal(unknown.status, 2);
    assert.equal(got.stdout, '');
    assert.equal(got.stderr, unknown.stderr.split('nope').join('worklog'), rest.join(' '));
    assert.ok(!/\(.*\bworklog\b.*\)/.test(got.stderr), 'the subcommand list names worklog');
  }
  assert.ok(!fs.existsSync(path.join(ROOT, 'src', 'commands', 'worklog.js')), 'src/commands/worklog.js still exists');
});

// A thread reads its own session record: the second usage block, on synthetic copies of it.
const OPT_IN = 'worklog-cost: public';

/** A copied model entry. @param {number} i @param {number} o @param {number} w @param {number} r @param {number} [usd] */
const modelRow = (i, o, w, r, usd) => ({ inputTokens: i, outputTokens: o, cacheCreationInputTokens: w, cacheReadInputTokens: r, ...(usd === undefined ? {} : { costUSD: usd }), costBasis: 'list' });
/** A copied message row. @param {string} id @param {string} agent @param {number} n */
const messageRow = (id, agent, n) => ({ id, agent, input_tokens: n, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 });

const RECORD = {
  // The two opus keys differ only by the suffix, so they are one model.
  modelUsage: { 'claude-opus-5-5[1m]': modelRow(1, 20, 100, 1000, 0.1), 'claude-opus-5-5': modelRow(9, 5, 0, 0, 0.2), 'claude-haiku-4-5': modelRow(2, 3, 0, 8, 0.000001) },
  total_cost_usd: 0.300001,
  messages: [messageRow('m1', 'main', 1000), messageRow('m1', 'main', 1000), messageRow('m2', 'phw:software-engineer', 100),
    messageRow('m3', 'my-client-agent', 5), messageRow('m4', 'other-own-agent', 6), messageRow('m5', 'Explore', 9)],
};

/**
 * Run the thread's usage block. @param {unknown} record the scratch file, or null for none
 * @param {string | null} brief the repository's AGENTS.md, or null for none
 */
function thread(record, brief) {
  const home = fresh();
  if (record !== null) put(path.join(home, 'worklog-thread.json'), typeof record === 'string' ? record : JSON.stringify(record));
  if (brief !== null) put(path.join(home, 'AGENTS.md'), brief);
  const script = block('# worklog-usage: claude-code-thread').split('<scratchpad>').join(home).split('<repo root>').join(home);
  return { home, run: () => spawnSync(/** @type {string} */ (SH), ['-c', script], { encoding: 'utf8', env: { PATH: process.env.PATH || '', HOME: home, CLAUDE_EFFORT: 'medium' } }) };
}

/** @param {unknown} record @param {string | null} brief */
function threadUsage(record, brief) {
  const p = thread(record, brief).run();
  assert.equal(p.status, 0, p.stderr);
  return JSON.parse(p.stdout);
}

const NOT_MEASURED = { usage_provenance: 'unavailable', model: null, effort: 'medium', tokens_input: null, tokens_output: null, credits: null };

test('the local log block is unavailable, and does not fail, where there is no projects folder', { skip: NEED }, () => {
  const usage = run(block('# worklog-usage: claude-code'), { CLAUDE_CODE_SESSION_ID: 'sess-1', CLAUDE_EFFORT: 'medium' }, fresh());
  assert.deepEqual(usage, NOT_MEASURED);
});

test('a thread: two models, suffix merged, sums by model and by agent, other agents custom', { skip: NEED }, () => {
  const usage = threadUsage(RECORD, '# brief\n\n' + OPT_IN + '\n');
  assert.deepEqual(usage, {
    usage_provenance: 'native', model: null, effort: 'medium', tokens_input: 1120, tokens_output: 28, credits: null,
    by_model: [
      { model: 'claude-haiku-4-5', tokens_input: 10, tokens_output: 3, list_price_usd_estimate: 0.000001 },
      { model: 'claude-opus-5-5', tokens_input: 1110, tokens_output: 25, list_price_usd_estimate: 0.3 },
    ],
    list_price_usd_estimate: 0.300001,
    by_agent: [{ agent: 'Explore', tokens_input: 9 }, { agent: 'custom', tokens_input: 11 }, { agent: 'main', tokens_input: 1000 }, { agent: 'phw:software-engineer', tokens_input: 100 }],
  });
  assert.deepEqual(validate(SCHEMA, withUsage(usage)), []);
});

test('a thread: the other keys of a model entry are ignored', { skip: NEED }, () => {
  const extra = { contextWindow: 200000, maxOutputTokens: 64000, webSearchRequests: 3 };
  const modelUsage = Object.fromEntries(Object.entries(RECORD.modelUsage).map(([k, v]) => [k, { ...v, ...extra }]));
  assert.deepEqual(threadUsage({ ...RECORD, modelUsage }, OPT_IN + '\n'), threadUsage(RECORD, OPT_IN + '\n'));
});

test('a thread: the estimate is published only when every model is priced at list', { skip: NEED }, () => {
  const priced = (/** @type {unknown} */ basis, /** @type {number[]} */ cost) => {
    const usd = cost[0];
    const { costBasis, ...row } = modelRow(1, 1, 0, 0, usd);
    return { modelUsage: { a: modelRow(1, 1, 0, 0, usd), b: basis === undefined ? row : { ...row, costBasis: basis } }, total_cost_usd: 0.5 };
  };
  // With a cost for each model the estimate is their sum; with none it is the record's total.
  for (const [cost, total] of /** @type {Array<[number[], number]>} */ ([[[0.1], 0.2], [[], 0.5]])) {
    assert.equal(threadUsage(priced('list', cost), OPT_IN + '\n').list_price_usd_estimate, total);
    for (const basis of ['contract', 'List', undefined]) {
      const usage = threadUsage(priced(basis, cost), OPT_IN + '\n');
      assert.equal(usage.list_price_usd_estimate, null, String(basis));
      assert.deepEqual(usage.by_model.map((/** @type {any} */ m) => [m.tokens_input, m.list_price_usd_estimate]), [[1, null], [1, null]], String(basis));
      assert.deepEqual(validate(SCHEMA, withUsage(usage)), []);
    }
  }
});

test('a thread: with no opt-in line the record holds tokens only', { skip: NEED }, () => {
  for (const brief of [null, '# brief\n', 'see `' + OPT_IN + '` in the skill\n', OPT_IN + ' not yet\n']) {
    const usage = threadUsage(RECORD, brief);
    assert.equal(usage.tokens_input, 1120, String(brief));
    assert.ok(!('list_price_usd_estimate' in usage) && !('by_agent' in usage), String(brief));
    assert.deepEqual(usage.by_model.map((/** @type {any} */ m) => m.list_price_usd_estimate), [null, null]);
    assert.deepEqual(validate(SCHEMA, withUsage(usage)), []);
  }
  assert.ok(fs.readFileSync(path.join(ROOT, 'AGENTS.md'), 'utf8').replace(/\r\n/g, '\n').split('\n').includes(OPT_IN), 'phw itself opts in');
});

test('a thread: one model is named; a missing cost falls back to the total or stays null', { skip: NEED }, () => {
  const one = { modelUsage: { 'claude-opus-5-5': modelRow(1, 1, 0, 0) }, total_cost_usd: 0.5 };
  const usage = threadUsage(one, OPT_IN + '\n');
  assert.equal(usage.model, 'claude-opus-5-5');
  assert.equal(usage.list_price_usd_estimate, 0.5);
  assert.equal(usage.by_model[0].list_price_usd_estimate, null);
  assert.ok(!('by_agent' in usage));
  assert.equal(threadUsage({ ...one, total_cost_usd: 0 }, OPT_IN + '\n').list_price_usd_estimate, null);
});

test('a thread: no tool, or a result with no token yet, is unavailable and never zero', { skip: NEED }, () => {
  for (const record of [null, '', { modelUsage: {}, total_cost_usd: 0 }, { modelUsage: {}, total_cost_usd: 0, messages: [messageRow('m1', 'main', 4)] },
    { modelUsage: { 'claude-opus-5-5': modelRow(0, 0, 0, 0, 0) }, total_cost_usd: 0 }]) {
    const usage = threadUsage(record, OPT_IN + '\n');
    assert.deepEqual(usage, NOT_MEASURED, JSON.stringify(record));
    assert.deepEqual(validate(SCHEMA, withUsage(usage)), []);
  }
});

test('a thread: a count or a message id that was not copied stops the block', { skip: NEED }, () => {
  const { outputTokens, ...short } = modelRow(1, 1, 0, 0);
  for (const record of [{ modelUsage: { m: short } }, { modelUsage: { m: modelRow(1, 1, 0, 0) }, messages: [{ agent: 'main', input_tokens: 1 }] }, '{ not json']) {
    const p = thread(record, OPT_IN + '\n').run();
    assert.notEqual(p.status, 0, JSON.stringify(record));
    assert.equal(p.stdout, '', JSON.stringify(record));
  }
});

test('a second Issue of the thread records unavailable and names the Issue that carries the total', { skip: NEED }, () => {
  const scratch = fresh();
  const event = withUsage(NOT_MEASURED);
  event.evidence = ['The total of this session is on acme/site#7'];
  assert.deepEqual(validate(SCHEMA, event), []);
  const r = runCheck(scratch, block('# worklog-check').split('<scratchpad>').join(scratch), comment(event));
  assert.equal(r.status, 0, r.stderr);
});

const PARTS = { list_price_usd_estimate: 0.3, by_model: [{ model: 'claude-opus-5-5', tokens_input: 10, tokens_output: 2, list_price_usd_estimate: 0.3 }],
  by_agent: [{ agent: 'main', tokens_input: 10 }] };
const FULL = { usage_provenance: 'native', model: 'claude-opus-5-5', effort: 'medium', tokens_input: 10, tokens_output: 2, credits: null, ...PARTS };
/** @param {Record<string, any>} [over] @param {string[]} [evidence] */
const posted = (over = {}, evidence = ['usage is a lower bound']) => ({ ...withUsage({ ...structuredClone(FULL), ...over }), evidence });

test('the schema holds the three new fields, and refuses what they must not hold', () => {
  assert.deepEqual(validate(SCHEMA, posted()), []);
  assert.deepEqual(validate(SCHEMA, posted({ list_price_usd_estimate: null, by_model: null, by_agent: null })), []);
  const unavailable = { ...FULL, usage_provenance: 'unavailable', tokens_input: null, tokens_output: null };
  const bare = { usage_provenance: 'unavailable', model: null, effort: null, tokens_input: null, tokens_output: null, credits: null };
  assert.deepEqual(validate(SCHEMA, withUsage(bare)), []);
  const agent = FULL.by_agent[0];
  const model = FULL.by_model[0];
  /** @type {Array<[string, unknown]>} */
  const bad = [
    ['output inside by_agent', posted({ by_agent: [{ ...agent, tokens_output: 1 }] })],
    ['cost inside by_agent', posted({ by_agent: [{ ...agent, list_price_usd_estimate: 1 }] })],
    ['another key inside by_model', posted({ by_model: [{ ...model, note: 'x' }] })],
    ['a model entry with no tokens', posted({ by_model: [{ model: 'm' }] })],
    ['a model with a suffix', posted({ by_model: [{ ...model, model: 'claude-opus-5-5[1m]' }] })],
    ['a negative estimate', posted({ list_price_usd_estimate: -1 })],
    ['tokens that are not an integer', posted({ by_agent: [{ agent: 'main', tokens_input: 1.5 }] })],
    ...Object.keys(PARTS).map((k) => /** @type {[string, unknown]} */ (['unavailable with ' + k, withUsage({ ...bare, [k]: /** @type {any} */ (unavailable)[k] })])),
    ...Object.keys(PARTS).map((k) => /** @type {[string, unknown]} */ (['unavailable with a null ' + k, withUsage({ ...bare, [k]: null })])),
  ];
  for (const [why, event] of bad) assert.notDeepEqual(validate(SCHEMA, event), [], why + ' was accepted');
});

test('the check block reads the posted comment: unknown keys and figures that do not add up are refused', { skip: NEED }, () => {
  const scratch = fresh();
  const script = block('# worklog-check').split('<scratchpad>').join(scratch);
  const status = (/** @type {unknown} */ event) => runCheck(scratch, script, comment(event));
  const ok = /** @type {Array<[string, unknown]>} */ ([
    ['the full record', posted()],
    ['a by_agent that is partial and says so', posted({ by_agent: [{ agent: 'main', tokens_input: 4 }] }, ['lower bound', 'by_agent partial'])],
    ['tokens only', posted({ list_price_usd_estimate: undefined, by_agent: undefined, by_model: [{ ...FULL.by_model[0], list_price_usd_estimate: null }] })],
    ['every key of the contract', { ...posted(), next_act: 'x', predecessor_event_id: null, resume_of_event_id: null, frozen_estimate: { points: 1, provenance: 'p', commitment_points: 1 },
      outcome: 'accepted', completion_sprint: 's', acceptance_evidence: ['a'], supersedes_event_id: 'e', corrected_event: posted() }],
  ]);
  for (const [why, event] of ok) {
    const r = status(event);
    assert.equal(r.status, 0, why + ': ' + r.stderr);
  }
  const SECRET = 'SECRET-TEXT';
  const bare = { usage_provenance: 'unavailable', model: null, effort: null, tokens_input: null, tokens_output: null, credits: null };
  /** @type {Array<[string, unknown]>} */
  const bad = [
    ['an unknown top key', { ...posted(), [SECRET]: 1 }],
    ['an unknown key in usage', posted({ [SECRET]: 1 })],
    ['an unknown key that holds null', { ...posted(), [SECRET]: null }],
    ['an unknown key in by_agent', posted({ by_agent: [{ agent: 'main', tokens_input: 10, [SECRET]: 1 }] })],
    ['an unknown key under evidence', { ...posted(), evidence: ['lower bound', { [SECRET]: 'x' }] }],
    ['an unknown key in the plugin', { ...posted(), attribution: { plugin: { [SECRET]: 'x' } } }],
    ['an unknown key in a corrected event', { ...posted(), corrected_event: { ...posted(), [SECRET]: 1 } }],
    ['a key that spells a path of a known one', { ...posted(), 'usage/model': SECRET }],
    ['a private string nested in evidence', { ...posted(), evidence: ['lower bound', ['/home/' + SECRET]] }],
    ['by_model input off', posted({ by_model: [{ ...FULL.by_model[0], tokens_input: 9 }] })],
    ['by_model output off', posted({ by_model: [{ ...FULL.by_model[0], tokens_output: 9 }] })],
    ['an estimate that is text', posted({ list_price_usd_estimate: SECRET, by_model: [{ ...FULL.by_model[0], list_price_usd_estimate: null }] })],
    ['an estimate that is text, with no by_model', posted({ list_price_usd_estimate: SECRET, by_model: undefined })],
    ['a negative estimate', posted({ list_price_usd_estimate: -1, by_model: undefined })],
    ['an estimate in by_model that is text', posted({ by_model: [{ ...FULL.by_model[0], list_price_usd_estimate: SECRET }] })],
    ['by_model estimate off', posted({ list_price_usd_estimate: 0.4 })],
    ['by_model estimate with no total', posted({ list_price_usd_estimate: null })],
    ['by_model with no lower bound', posted({}, [SECRET])],
    ['by_agent short and not said', posted({ by_agent: [{ agent: 'main', tokens_input: 4 }] })],
    ['by_agent over the total', posted({ by_agent: [{ agent: 'main', tokens_input: 11 }] }, ['lower bound', 'by_agent partial'])],
    ['an unavailable record with a new field', withUsage({ ...bare, by_agent: [] })],
    ['figures wrong in a corrected event', { ...posted(), corrected_event: posted({ list_price_usd_estimate: 0.4 }) }],
    ['a shape that cannot be read', posted({ by_model: SECRET })],
  ];
  for (const [why, event] of bad) {
    const r = status(event);
    assert.equal(r.status, 5, why + ' was not refused: ' + r.stderr);
    assert.ok(!(r.stderr + r.stdout).includes(SECRET), why + ': the refusal names the matched text');
  }
  // Only the marker and one event are posted: anything around them is refused.
  for (const body of [SECRET + '\n' + comment(posted()), comment(posted()) + SECRET + '\n', comment(posted()) + comment(posted()),
    MARKER + '\n```json\n{ ' + SECRET + ' }\n```\n', '']) {
    const r = runCheck(scratch, script, body);
    assert.equal(r.status, 5, body.slice(0, 40) + ': ' + r.stderr);
    assert.ok(!(r.stderr + r.stdout).includes(SECRET));
  }
});

test('the check block knows every key the schema names', () => {
  const known = new Set(/** @type {string} */ (/\n  "([a-z_/\[\] ]+)" as \$known\n/.exec(block('# worklog-check') + '\n')?.[1]).split(' '));
  /** @type {string[]} */
  const named = [];
  const walk = (/** @type {any} */ s, /** @type {string} */ at) => {
    if (s.$ref === '#') return;
    const node = s.$ref ? SCHEMA.$defs[s.$ref.split('/').pop()] : s;
    for (const [k, v] of Object.entries(node.properties || {})) {
      named.push(at + k);
      walk(v, at + k + '/');
    }
    if (node.items) walk(node.items, at + '[]/');
    for (const x of node.anyOf || []) walk(x, at);
  };
  walk(SCHEMA, '');
  assert.deepEqual([...known].sort(), [...new Set(named)].sort());
});
