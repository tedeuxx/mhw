// #589 (CLI native baseline PRD, section 5): `phw add-term`, the hashed term lists and their salt are
// removed. (Since #733, ADR-0072, the owner's own terms are a plain list in PHW_BLOCK_TERMS, read by the
// fixed-pattern check's prompt mode with no hash and no salt; that reader is not what this sweep looks for.) `add-term` is an unknown subcommand, and no shipped
// code reads a term list or a salt. The sweep runs over the tracked JavaScript of the npm package and the CI
// scripts (bin/, src/, .github/scripts/), and it is calibrated: its patterns are first shown to match the
// readers the base revision carried, so a dead pattern cannot pass silently.
import '../helpers/isolate.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

/** What reading a term list or a salt looked like in code: the readers, their settings and the hashing. */
export const READER = /\b(?:readTermLists|readTermsStrict|readTerms|termHash|termForms|readSalt|fileSaltStrict|fileSalt|saltOrCreate|addTermHashes|orphanedLists|TERMS_HEADER|TERM_LISTS|LIST_FILES)\b|\b(?:terms_file|health_terms_file|colleague_terms_file|salt_file|salt_store)\b|createHmac\(|['"][^'"]*\/(?:salt|add-term)\.js['"]/;

/** The one module that names the leftover files, to find and move them aside (it never opens one). */
const ALLOWED = new Set(['src/lib/term-leftovers.js']);

/** Every .js file under the roots, repository-relative with POSIX separators. @param {string[]} roots */
function jsFiles(roots) {
  /** @type {string[]} */
  const out = [];
  /** @param {string} dir */
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (e.name !== 'vendor' && e.name !== 'node_modules') walk(p);
      } else if (e.name.endsWith('.js') || e.name.endsWith('.mjs')) out.push(path.relative(ROOT, p).split(path.sep).join('/'));
    }
  };
  for (const r of roots) walk(path.join(ROOT, r));
  return out.sort();
}

/** The code lines of a file: block and line comments taken out, so a sentence about the removal is not a reader. @param {string} text */
const code = (text) => text.replace(/\/\*[\s\S]*?\*\//g, '').split('\n').filter((l) => !/^\s*\/\//.test(l)).map((l) => l.replace(/\s\/\/.*$/, ''));

test('calibration: the sweep\'s pattern matches each reader the term lists had', () => {
  for (const line of ['const [terms, lists] = core.readTermLists(conf);', "import { readSalt } from '../lib/salt.js';", 'core.termHash(SALT, f)',
    "conf.terms_file = path.join(overlay, 'clipboard-terms');", 'crypto.createHmac(\'sha256\', key)', "import { main } from './commands/add-term.js';",
    'return { salt: core.fileSalt(conf.salt_file) };']) assert.match(line, READER, line);
  for (const line of ['const spans = core.findSpans(text);', "say(ctx, 'REMOVED ' + f);"]) assert.doesNotMatch(line, READER, line);
});

test('no shipped code reads a term list or a salt (bin/, src/, .github/scripts/)', () => {
  const files = jsFiles(['bin', 'src', '.github/scripts']);
  assert.ok(files.includes('src/lib/clean.js') && files.includes('.github/scripts/outbound-scan.js'), 'the sweep reached the cleaning core and the CI scan');
  /** @type {string[]} */
  const hits = [];
  for (const f of files) {
    if (ALLOWED.has(f)) continue;
    code(fs.readFileSync(path.join(ROOT, f), 'utf8')).forEach((l, i) => {
      if (READER.test(l)) hits.push(f + ': ' + l.trim().slice(0, 120) + ' (code line ' + (i + 1) + ')');
    });
  }
  assert.deepEqual(hits, []);
  for (const gone of ['src/commands/add-term.js', 'src/lib/salt.js']) assert.ok(!fs.existsSync(path.join(ROOT, gone)), gone + ' still exists');
});

test('`phw add-term` is an unknown subcommand', () => {
  const p = spawnSync(process.execPath, [path.join(ROOT, 'bin', 'phw.js'), 'add-term'], { encoding: 'utf8', env: { ...process.env, PHW_NODE: process.execPath } });
  assert.equal(p.status, 2, p.stdout + p.stderr);
  // One refusal on every OS since #606: the Windows router left src/cli.js.
  assert.match(p.stderr, /^phw: unknown subcommand add-term /);
  assert.equal(p.stdout, '');
});

// QA B1 on PR #614: every sentence that says where the term check or the pattern hook applies carries its OS
// scope, because Windows (before #606, `phw install-windows`) installed no hook. Table-driven: one
// row per file, the sentences found by what they claim, each held to "macOS and Linux".
const SCOPED = /\b(?:a prompt hook also judges|a prompt hook also blocks|checked by a pattern hook|The hook, Claude Code only|a `prompt`-type hook\s+install renders)/;
/** [file, how to read its text] */
const COVERAGE_SITES = /** @type {Array<[string, (t: string) => string]>} */ ([
  ['global/AGENTS.md', (t) => t],
  ['overlay/desktop-instructions.md', (t) => t],
  ['docs/adr/0047-third-party-terms-judged-by-the-model.md', (t) => t],
  ['README.md', (t) => t],
  ['distribution.json', (t) => JSON.parse(t).artifacts.find((/** @type {any} */ c) => c.id === 'term-check').gap],
]);
/** The sentences of a text, its line breaks and list markers folded. @param {string} text */
export const sentences = (text) => text.replace(/\s*\n\s*(?:[-*]\s+)?/g, ' ').split(/(?<=[.!?])\s+(?=[A-Z*`(])/);

test('every sentence placing the term check or the pattern hook carries its OS scope (QA B1)', () => {
  for (const [file, read] of COVERAGE_SITES) {
    const text = read(fs.readFileSync(path.join(ROOT, file), 'utf8'));
    const claims = file === 'distribution.json' ? [text] : sentences(text).filter((s) => SCOPED.test(s));
    assert.ok(claims.length >= 1, file + ': no coverage sentence found (a dead selector passes nothing)');
    for (const s of claims) assert.match(s, /macOS and Linux/, file + ': ' + s.slice(0, 160));
  }
  const brief = fs.readFileSync(path.join(ROOT, 'global', 'AGENTS.md'), 'utf8').replace(/\s+/g, ' ');
  assert.match(brief, /lets a prompt through when it cannot run/, 'the brief states fail open');
  assert.match(brief, /never print or quote any value of the settings `env`/, 'the brief keeps the term list out of inference (#733)');
  assert.match(brief, /The desktop apps and Windows have no carrier for the list checked/);
});
