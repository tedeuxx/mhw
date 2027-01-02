// The worklog skill (#594, CLI native baseline PRD section 5): `phw worklog` left the CLI and the method
// skill method/skills/worklog/SKILL.md records the event from Claude Code's own session record. This
// suite runs the skill's own blocks, read out of SKILL.md, on synthetic logs in a throwaway HOME, and
// validates what they produce against method/scripts/worklog-contract/event.schema.json (the contract)
// with test/helpers/json-schema.js. Every value is synthetic.
//
// The usage itself comes from method/scripts/worklog-usage.mjs, which test/method/worklog-usage.test.js covers.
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
import { worklogEvents, usageRecords, usageSum } from '../../method/scripts/effectiveness-report.js';
import { tokensByIssue } from '../../method/scripts/follow-up-report.js';
import { hasBuildEvent } from '../../.github/scripts/review-status.js';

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
    '<in plain words: what happened, and where the item is>': 'in review',
  };
  let out = t;
  for (const [k, v] of Object.entries(values)) out = out.split(k).join(v);
  assert.ok(!/<[^>]+>/.test(out), 'a placeholder is left unfilled: ' + out);
  return out;
}

/**
 * The comment body that the skill's block writes for an event, and the usage printed by the script where there is one.
 * @param {string} scratch @param {unknown} event @param {unknown} [printed]
 */
function body(scratch, event, printed) {
  put(path.join(scratch, 'worklog-event.json'), JSON.stringify(event));
  if (printed !== undefined) put(path.join(scratch, 'worklog-usage.json'), JSON.stringify(printed));
  const command = block('# worklog-body').replace('{{method-scripts}}', path.join(ROOT, 'method', 'scripts')).split('<scratchpad>').join(scratch);
  const p = spawnSync(/** @type {string} */ (SH), ['-c', printed === undefined ? command.replace(/ --usage="[^"]+"/, '') : command], { encoding: 'utf8', env: { PATH: process.env.PATH || '', HOME: scratch } });
  assert.equal(p.status, 0, p.stderr);
  return fs.readFileSync(path.join(scratch, 'worklog-comment.md'), 'utf8');
}
/** The one event of a body, read as the status and the reports read it. @param {string} text */
function readBack(text) {
  const found = worklogEvents([{ body: text, authorAssociation: 'OWNER' }]);
  assert.equal(found.length, 1, 'the readers of the tracker do not find the event');
  return found[0];
}

test('the body block writes a readable line, the event collapsed under it, and the usage joined in', { skip: NEED }, () => {
  const scratch = fresh();
  const usage = { usage_provenance: 'native', model: 'claude-opus-5-5', effort: 'medium', tokens_input: 1234567, tokens_output: 27, credits: null, list_price_usd_estimate: 1.456, main_role: 'both' };
  const event = JSON.parse(fill(template()));
  const text = body(scratch, event, { run_id: 'cse_1', usage, evidence: ['usage is a lower bound'] });
  const [line, blank, open] = text.split('\n');
  assert.equal(line, '**checkpoint, build**, by `orchestrator`: in review. Usage so far: 1,234,567 input tokens, 27 output tokens, USD 1.46 at list price.');
  assert.deepEqual([blank, open], ['', '<details><summary>Record</summary>']);
  assert.ok(text.endsWith('\n```\n\n</details>\n'));
  const joined = readBack(text);
  assert.deepEqual(validate(SCHEMA, joined), []);
  assert.deepEqual([joined.usage, joined.run_id, joined.evidence.at(-1)], [usage, 'cse_1', 'usage is a lower bound']);
  assert.deepEqual(validate(SCHEMA, { ...joined, event_type: 'handoff', next_act: 'Run the suite on the pull request head.' }), []);
  assert.equal(runCheck(scratch, block('# worklog-check').split('<scratchpad>').join(scratch), text).status, 0);

  const bare = body(scratch, event);
  assert.equal(bare.split('\n')[0], '**checkpoint, build**, by `orchestrator`: in review.');
  assert.deepEqual(readBack(bare), event);
  const none = body(scratch, { ...event, usage: NOT_MEASURED });
  assert.match(none.split('\n')[0], /: in review\. Usage not measured, or recorded on another Issue: see the record\.$/);
  // What the event says stays on one line, and opens no HTML.
  const odd = body(scratch, { ...event, event_type: 'implementation_start', handoff: { state: 'one\n\n<!-- two', to: null } });
  assert.equal(odd.split('\n')[0], '**implementation start, build**, by `orchestrator`: one &lt;!-- two.');
  // A name after an at sign would notify its owner; the record keeps the text as written.
  const named = body(scratch, { ...event, handoff: { state: 'asked @octocat', to: null } });
  assert.ok(named.split('\n')[0].endsWith(': asked @\u200boctocat.'));
  assert.equal(readBack(named).handoff.state, 'asked @octocat');
  const small = body(scratch, event, { usage: { ...usage, list_price_usd_estimate: 0.004 } });
  assert.match(small.split('\n')[0], /, under USD 0\.01 at list price\.$/);
});

test('both forms of an event are read by every reader; details between the marker and the fence is refused', { skip: NEED }, () => {
  const scratch = fresh();
  const script = block('# worklog-check').split('<scratchpad>').join(scratch);
  const url = 'https://github.com/acme/site/pull/8';
  const event = { ...JSON.parse(fill(template())), evidence: [url, 'lower bound'],
    usage: { usage_provenance: 'native', model: 'm', effort: null, tokens_input: 5, tokens_output: 1, credits: null } };
  const trusted = (/** @type {string} */ text) => [{ body: text, authorAssociation: 'OWNER', author_association: 'OWNER' }];
  const made = body(scratch, event);
  for (const text of [comment(event), made]) {
    assert.equal(runCheck(scratch, script, text).status, 0, text.slice(0, 40));
    assert.deepEqual(readBack(text), event);
    assert.equal(hasBuildEvent(trusted(text), 'acme/site#7', url), true);
    assert.equal(usageSum([usageRecords(trusted(text))]).tokens_input, 5);
    assert.equal(tokensByIssue([7], () => [{ body: text, createdAt: '2026-11-24T10:00:00Z', authorAssociation: 'OWNER' }])(7), 5);
  }
  const between = MARKER + '\n<details><summary>Record</summary>\n\n```json\n' + JSON.stringify(event) + '\n```\n\n</details>\n';
  assert.equal(runCheck(scratch, script, between).status, 5);
  assert.equal(hasBuildEvent(trusted(between), 'acme/site#7', url), false, 'this form would stop every merge');
  // Half of the new form, or a second line, is neither form.
  for (const text of [made.replace(/\n<\/details>\n$/, ''), comment(event) + '\n</details>\n', 'a second line\n' + made]) {
    assert.equal(runCheck(scratch, script, text).status, 5, text.slice(0, 40));
  }
});

test('the sum block reads the posted envelopes and ignores prose and other comments', { skip: NEED }, () => {
  const home = fresh();
  const event = (/** @type {unknown} */ usage) => MARKER + '\n```json\n' + JSON.stringify(withUsage(usage), null, 2) + '\n```\n';
  const comments = [
    { body: event({ usage_provenance: 'native', model: 'm', effort: null, tokens_input: 100, tokens_output: 10, credits: null, list_price_usd_estimate: 0.1 }) },
    { body: 'a line\n\n<details><summary>Record</summary>\n\n' + event({ usage_provenance: 'native', model: 'k', effort: null, tokens_input: null, tokens_output: null, credits: 0.5, list_price_usd_estimate: 0.2 }) + '\n</details>\n' },
    { body: event({ usage_provenance: 'native', model: null, effort: null, tokens_input: 7, tokens_output: 1, credits: null, list_price_usd_estimate: null,
      by_model: [{ model: 'a', tokens_input: 3, tokens_output: 1, list_price_usd_estimate: 0.9 }, { model: 'b', tokens_input: 4, tokens_output: 0, list_price_usd_estimate: null }] }) },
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
  assert.deepEqual(JSON.parse(p.stdout), { records: 4, native: 3, tokens_input: 107, tokens_output: 11, credits: 0.5,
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
  ['handoff.state', (e, t) => { e.handoff = { state: t, to: null }; }],
  ['corrected_event.handoff.state', (e, t) => { e.corrected_event = { handoff: { state: t, to: null } }; }],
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
  // The readable line is posted too. It is checked whoever wrote it.
  for (const text of [...PRIVATE_SPELLINGS, ...PUBLIC_SPELLINGS]) {
    const made = 'a line: ' + text + '\n\n<details><summary>Record</summary>\n\n' + comment(base) + '\n</details>\n';
    const r = runCheck(scratch, script, made);
    assert.equal(r.status, strictPrivate(text) ? 5 : 0, 'the line: ' + text);
    assert.ok(!(r.stderr + r.stdout).includes(text));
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

const NOT_MEASURED = { usage_provenance: 'unavailable', model: null, effort: 'medium', tokens_input: null, tokens_output: null, credits: null, main_role: 'unknown' };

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

test('the schema holds the optional fields, and refuses what they must not hold', () => {
  assert.deepEqual(validate(SCHEMA, posted()), []);
  assert.deepEqual(validate(SCHEMA, posted({ list_price_usd_estimate: null, by_model: null, by_agent: null })), []);
  assert.deepEqual(validate(SCHEMA, posted({ main_role: 'both', by_agent: [{ agent: 'main', tokens_input: 10, input_list_price_usd_estimate: 0.1 }] })), []);
  const unavailable = { ...FULL, usage_provenance: 'unavailable', tokens_input: null, tokens_output: null };
  const bare = { usage_provenance: 'unavailable', model: null, effort: null, tokens_input: null, tokens_output: null, credits: null };
  assert.deepEqual(validate(SCHEMA, withUsage(bare)), []);
  const agent = FULL.by_agent[0];
  const model = FULL.by_model[0];
  /** @type {Array<[string, unknown]>} */
  const bad = [
    ['output inside by_agent', posted({ by_agent: [{ ...agent, tokens_output: 1 }] })],
    ['a whole cost inside by_agent', posted({ by_agent: [{ ...agent, list_price_usd_estimate: 1 }] })],
    ['a negative cost of an agent\'s input', posted({ by_agent: [{ ...agent, input_list_price_usd_estimate: -1 }] })],
    ['a role that is not in the list', posted({ main_role: 'builder' })],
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
    ['one model with no estimate, and so no total', posted({ tokens_input: 20, list_price_usd_estimate: null, by_model: [FULL.by_model[0], { model: 'b', tokens_input: 10, tokens_output: 0, list_price_usd_estimate: null }], by_agent: [] })],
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
    ['a cost of an agent\'s input that is text', posted({ by_agent: [{ agent: 'main', tokens_input: 10, input_list_price_usd_estimate: SECRET }] })],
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
