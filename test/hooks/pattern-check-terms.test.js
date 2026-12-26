// The owner's listed terms (#733, ADR-0072): src/hooks/pattern-check.js's prompt mode reads PHW_BLOCK_TERMS
// (`category=term;category=term`) and blocks a prompt that carries a listed term, case- and accent-insensitive,
// on whole words, and never prints the term. The pre-tool mode reads no term. Every term here is an invented
// placeholder; none names a real employer, client or person. The mutation checks for each assertion are
// recorded in the pull request.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { which } from '../helpers/home.js';
import { fixtureGit, fixtureRepo } from '../helpers/fixture-git.js';
import { termsOf, termSpans, promptCheck, loadConfig, TERM_CATEGORIES } from '../../src/hooks/pattern-check.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SCRIPT = path.join(ROOT, 'src', 'hooks', 'pattern-check.js');
const GIT = which('git');
const BASE = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'phw-733-')));
after(() => fs.rmSync(BASE, { recursive: true, force: true }));

const LIST = 'employer-client=Examplecorp Holdings;colleague=Zélia Placeholder;colleague-name=Ana';
const PASS = { code: 0, stdout: '', stderr: '' };

/** Run the script with one payload and PHW_BLOCK_TERMS. @param {string[]} args @param {unknown} payload @param {string | undefined} terms */
function hook(args, payload, terms) {
  /** @type {Record<string, string>} */
  const env = { PATH: process.env.PATH || '', HOME: path.join(BASE, 'nohome') };
  if (process.env.SystemRoot) env.SystemRoot = process.env.SystemRoot;
  if (terms !== undefined) env.PHW_BLOCK_TERMS = terms;
  const p = spawnSync(process.execPath, [SCRIPT, ...args], { input: JSON.stringify(payload), encoding: 'utf8', env, timeout: 30000 });
  return { code: p.status, stdout: p.stdout, stderr: p.stderr };
}

/** Every spelling a term could leak in: as written, lower-cased, and JSON's ASCII escape of it. @param {string} out @param {string[]} terms */
function leaks(out, terms) {
  return terms.filter((t) => [t, t.toLowerCase(), JSON.stringify(t).slice(1, -1).replace(/[\u007f-\uffff]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'))]
    .some((s) => out.includes(s)));
}

test('#733: a listed term blocks, case- and accent-insensitive, on whole words', () => {
  const prompt = 'notes from the meeting with zelia PLACEHOLDER about the roadmap';
  const c = hook(['prompt', '--harness', 'claude'], { prompt }, LIST);
  assert.equal(c.code, 0);
  const cj = JSON.parse(c.stdout);
  assert.equal(cj.decision, 'block');
  assert.deepEqual(cj.hookSpecificOutput, { hookEventName: 'UserPromptSubmit', suppressOriginalPrompt: true });
  assert.match(cj.reason, /colleague-name in this prompt/);
  assert.match(cj.reason, /with \[REDACTED:colleague-name\] about/);
  // José = Jose: the accent on either side does not matter.
  const accented = hook(['prompt', '--harness', 'claude'], { prompt: 'a note for José' }, 'colleague=Jose');
  assert.match(JSON.parse(accented.stdout).reason, /\[REDACTED:colleague-name\]/);
  const plain = hook(['prompt', '--harness', 'claude'], { prompt: 'a note for jose' }, 'colleague=José');
  assert.match(JSON.parse(plain.stdout).reason, /\[REDACTED:colleague-name\]/);
});

test('ADR-0078: a list left under the former name of the variable still blocks, with the new one or without it', () => {
  /** @param {Record<string, string>} vars @param {string} prompt */
  const ask = (vars, prompt) => {
    const p = spawnSync(process.execPath, [SCRIPT, 'prompt', '--harness', 'claude'], { input: JSON.stringify({ prompt }), encoding: 'utf8',
      env: { PATH: process.env.PATH || '', HOME: path.join(BASE, 'nohome'), ...vars }, timeout: 30000 });
    assert.equal(p.status, 0, p.stderr);
    return p.stdout;
  };
  const former = { MHW_BLOCK_TERMS: 'colleague=Zelia' };
  assert.equal(JSON.parse(ask(former, 'a note for zelia')).decision, 'block');
  for (const word of ['zelia', 'jose']) assert.equal(JSON.parse(ask({ ...former, PHW_BLOCK_TERMS: 'colleague=Jose' }, 'a note for ' + word)).decision, 'block', word);
  assert.equal(ask(former, 'a note for nobody'), '');
});

test('#733: a multi-word term matches only as consecutive words; one of its words alone passes', () => {
  const r = hook(['prompt', '--harness', 'claude'], { prompt: 'the EXAMPLECORP   holdings contract' }, LIST);
  assert.match(JSON.parse(r.stdout).reason, /employer-client-term in this prompt/);
  assert.match(JSON.parse(r.stdout).reason, /the \[REDACTED:employer-client-term\] contract/);
  assert.deepEqual(hook(['prompt', '--harness', 'claude'], { prompt: 'examplecorp alone, and holdings alone' }, LIST), PASS);
  assert.deepEqual(hook(['prompt', '--harness', 'claude'], { prompt: 'examplecorp and holdings' }, LIST), PASS);
});

test('#733: a word that only contains a term, and an unlisted word, pass ("ana" never matches "banana")', () => {
  for (const prompt of ['a banana and an analysis of anagrams', 'examplecorps are not listed', 'a clean prompt about git push']) {
    assert.deepEqual(hook(['prompt', '--harness', 'claude'], { prompt }, LIST), PASS, prompt);
  }
  assert.match(JSON.parse(hook(['prompt', '--harness', 'claude'], { prompt: 'ask ANA, then ana.' }, LIST).stdout).reason, /colleague-name/);
});

test('#733: an unset, empty or malformed list blocks nothing', () => {
  const prompt = 'Examplecorp Holdings and Zelia Placeholder and Ana';
  for (const terms of [undefined, '', '   ', ';;', 'Examplecorp Holdings', '=Ana', 'unknown=Ana', 'colleague=', 'colleague=  ;employer-client= - ']) {
    assert.deepEqual(hook(['prompt', '--harness', 'claude'], { prompt }, terms), PASS, String(terms));
  }
  // Skipping a malformed entry keeps the well-formed ones beside it; the term splits on its first '='.
  assert.deepEqual(termsOf('nope;colleague=Ana;x=y;employer-client=A=B'), [
    { category: 'colleague-name', words: ['ana'] }, { category: 'employer-client-term', words: ['a', 'b'] }]);
  assert.deepEqual(termsOf(undefined), []);
});

test('#733: a listed term is never printed, on stdout or stderr', () => {
  const terms = ['Examplecorp Holdings', 'Zélia Placeholder', 'Ana'];
  const prompt = 'Examplecorp Holdings hired Zélia Placeholder; ask Ana';
  const r = hook(['prompt', '--harness', 'claude'], { prompt }, LIST);
  assert.notDeepEqual(r, PASS);
  assert.deepEqual(leaks(r.stdout + r.stderr, terms), []);
  // The redacted copy is not shown when it is too long; the categories are named, never the terms.
  const long = hook(['prompt', '--harness', 'claude'], { prompt: 'Ana ' + 'x '.repeat(5000) }, LIST);
  assert.match(JSON.parse(long.stdout).reason, /colleague-name in this prompt/);
  assert.deepEqual(leaks(long.stdout, ['Ana']), []);
});

test('#733: a listed term blocks whatever block_categories says (the fixed filter does not reach it)', () => {
  const conf = { ...loadConfig(null, {}), block_categories: 'email' };
  const r = promptCheck(conf, Buffer.from(JSON.stringify({ prompt: 'meet Ana' })), termsOf(LIST));
  assert.match(JSON.parse(r.stdout).reason, /colleague-name in this prompt/);
  // The heuristic colleague and health patterns stay off: without a list, a name-shaped phrase passes.
  assert.deepEqual(promptCheck(loadConfig(null, {}), Buffer.from(JSON.stringify({ prompt: 'my colleague Ana Placeholder said' }))), PASS);
});

test('#733: termSpans reports positions and categories only', () => {
  assert.deepEqual(termSpans('hi Ana', termsOf(LIST)), [[3, 6, 'colleague-name']]);
  assert.deepEqual(termSpans('hi Ana', []), []);
});

const g = fixtureGit(GIT || 'git', path.join(BASE, 'nohome'));
const skipGit = (!GIT && 'git is not on PATH') || (process.platform === 'win32' && 'Windows carries no hook (#588)');

test('#733: the pre-tool mode reads no term: a push whose commit carries a listed term passes', { skip: skipGit }, () => {
  const r = fixtureRepo(g, BASE, 'term-push', [{ file: 'notes.txt', text: 'Examplecorp Holdings and Ana\n', message: 'notes on Ana' }]);
  const payload = { session_id: 's', hook_event_name: 'PreToolUse', cwd: r, tool_name: 'Bash', tool_input: { command: 'git push origin main', description: 'd' } };
  assert.deepEqual(hook(['pre-tool', '--harness', 'claude'], payload, LIST), PASS);
});

test('#733: a listed term carries exactly one of the two term categories, by its full or its short name', () => {
  assert.deepEqual(Object.entries(TERM_CATEGORIES).sort(), [
    ['colleague', 'colleague-name'], ['colleague-name', 'colleague-name'],
    ['employer-client', 'employer-client-term'], ['employer-client-term', 'employer-client-term']]);
  assert.ok(Object.isFrozen(TERM_CATEGORIES));
  // The heuristic and fixed categories are not term categories: such an entry is skipped.
  for (const name of ['health', 'email', 'credential', 'phone', 'employer', 'client']) assert.deepEqual(termsOf(name + '=Ana'), [], name);
});
