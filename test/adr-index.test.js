// The ADR index (#430): docs/adr/README.md's table is generated from the records by
// docs/adr/generate-index.js. The first test is the staleness check: it fails while the committed table
// differs from the generated one. The rest pin what the generator reads and when it refuses.
import './helpers/isolate.js';
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BEGIN, END, DIR, main, regenerate, readRecords, statusOf, titleOf } from '../docs/adr/generate-index.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Run main and capture its streams. @param {string[]} argv */
function run(argv) {
  let out = '';
  let err = '';
  const code = main(argv, { out: (s) => { out += s; }, err: (s) => { err += s; } });
  return { code, out, err };
}

/** @type {string[]} */
const made = [];
after(() => { for (const d of made) fs.rmSync(d, { recursive: true, force: true }); });

/** A throwaway ADR directory. @param {Record<string, string>} files */
function library(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'adr-index-'));
  made.push(dir);
  for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), text);
  return dir;
}

const HEAD = '# Decision records\n\nHand-written introduction.\n\n## Index\n\n';
const README = `${HEAD}${BEGIN}\n${END}\n`;
/** @param {string} title @param {string} status */
const record = (title, status) => `# ${title}\n\n- **Status:** ${status}\n- **Date:** 2026-12-05\n\n## Context\n`;

test('the committed index equals the generated one (the staleness check)', () => {
  assert.equal(DIR, path.join(ROOT, 'docs', 'adr'));
  const r = run(['--check']);
  assert.equal(r.code, 0, r.err);
  assert.equal(r.out, 'ADR index: current\n');
});

test('the committed index has one row per record file, in number order', () => {
  const files = fs.readdirSync(DIR).filter((n) => /^\d{4}-.*\.md$/.test(n)).sort();
  const readme = fs.readFileSync(path.join(DIR, 'README.md'), 'utf8');
  const rows = readme.split(/\r?\n/).filter((l) => /^\| \[\d{4}\]\(/.test(l)).map((l) => /\]\(([^)]+)\)/.exec(l)?.[1]);
  assert.ok(files.length > 0);
  assert.deepEqual(rows, files);
});

test('a stale index fails the check, and writing it makes the check pass', () => {
  const dir = library({ 'README.md': README, '0001-first.md': record('0001 — First', 'accepted') });
  const stale = run([`--dir=${dir}`, '--check']);
  assert.equal(stale.code, 1);
  assert.match(stale.err, /stale/);
  assert.equal(fs.readFileSync(path.join(dir, 'README.md'), 'utf8'), README, '--check writes nothing');
  assert.equal(run([`--dir=${dir}`]).code, 0);
  assert.equal(run([`--dir=${dir}`, '--check']).code, 0);
  const text = fs.readFileSync(path.join(dir, 'README.md'), 'utf8');
  assert.ok(text.startsWith(HEAD), 'the hand-written part is kept byte for byte');
  assert.ok(text.includes('| [0001](0001-first.md) | First | accepted |\n'));
  // A record added later makes the committed index stale again.
  fs.writeFileSync(path.join(dir, '0002-second.md'), record('ADR-0002: Second', 'proposed'));
  assert.equal(run([`--dir=${dir}`, '--check']).code, 1);
});

test('an edited row is stale even when every record is present', () => {
  const dir = library({ 'README.md': README, '0001-first.md': record('0001 — First', 'accepted') });
  run([`--dir=${dir}`]);
  const p = path.join(dir, 'README.md');
  fs.writeFileSync(p, fs.readFileSync(p, 'utf8').replace('| accepted |', '| proposed |'));
  assert.equal(run([`--dir=${dir}`, '--check']).code, 1);
});

test('CRLF line endings in the README and the records are read as LF', () => {
  const dir = library({ 'README.md': README, '0001-first.md': record('0001 — First', 'accepted').replace(/\n/g, '\r\n') });
  run([`--dir=${dir}`]);
  const p = path.join(dir, 'README.md');
  fs.writeFileSync(p, fs.readFileSync(p, 'utf8').replace(/\n/g, '\r\n'));
  assert.equal(run([`--dir=${dir}`, '--check']).code, 0);
});

test('the title loses its number prefix, keeps the rest, and escapes a pipe', () => {
  assert.equal(titleOf('0007-x.md', '0007', '# 0007 — Seven\n'), 'Seven');
  assert.equal(titleOf('0007-x.md', '0007', '# ADR-0007: Seven: a | b\n'), 'Seven: a \\| b');
  assert.equal(titleOf('0007-x.md', '0007', '# Unnumbered title\n'), 'Unnumbered title');
  assert.throws(() => titleOf('0007-x.md', '0007', '# 0008 — Eight\n'), /numbered 0008, the file 0007/);
  assert.throws(() => titleOf('0007-x.md', '0007', 'no title\n'), /not a "# " title/);
});

test('the status is the first lifecycle word left once struck text is removed', () => {
  assert.equal(statusOf('f', record('T', 'accepted')), 'accepted');
  assert.equal(statusOf('f', record('T', 'Accepted requirement, 2026-10-02')), 'accepted');
  assert.equal(statusOf('f', record('T', '~~proposed~~ accepted (2026-11-17)')), 'accepted');
  assert.equal(statusOf('f', record('T', '~~accepted~~ proposed')), 'proposed');
  assert.equal(statusOf('f', record('T', '~~proposed~~ accepted; amended 2026-12-24: CI runs it. (#758; more)')), 'accepted; amended 2026-12-24: CI runs it');
  assert.equal(statusOf('f', record('T', 'accepted (amended 2026-12-24, #758: CI runs it)')), 'accepted');
  assert.equal(statusOf('f', record('T', 'proposed, then accepted')), 'proposed');
  // A strike spanning a continuation line.
  assert.equal(statusOf('f', '# T\n\n- **Status:** ~~proposed. The owner asked\n  for it~~ accepted\n'), 'accepted');
  // The `## Status` heading form.
  assert.equal(statusOf('f', '# T\n\n## Status\n\nAccepted requirement, on the owner\'s instruction.\n\n## Context\n'), 'accepted');
  // A word inside a link text counts; one inside the link target does not.
  assert.equal(statusOf('f', record('T', '[the ruling](https://x/issues/24?q=proposed) accepted')), 'accepted');
  assert.equal(statusOf('f', record('T', '[accepted](https://x/proposed)')), 'accepted');
  // An amendment still open shows beside an accepted record; a struck one, or one accepted since, does not.
  assert.equal(statusOf('f', record('T', 'accepted. The second 2026-12-24 amendment is proposed.')), 'accepted; 2026-12-24 amendment proposed');
  assert.equal(statusOf('f', record('T', 'accepted. ~~The 2026-12-24 amendment is proposed.~~ The 2026-12-24 amendment is accepted.')), 'accepted');
});

test('supersession is carried, whole or in parts, with the superseding record', () => {
  assert.equal(statusOf('f', record('T', 'superseded by [ADR-0033](0033-x.md)')), 'superseded by 0033');
  assert.equal(statusOf('f', record('T', '~~proposed~~ superseded by [ADR-0028](0028-x.md) (2026-10-05)')), 'superseded by 0028');
  assert.equal(statusOf('f', record('T', 'accepted; its switch parts superseded by ADR-0028 (2026-10-05)')), 'accepted; parts superseded by 0028');
  assert.equal(statusOf('f', record('T', 'accepted, **superseded** (the term part by ADR-0047; the rest)')), 'accepted; superseded by 0047');
  // A clause ends at ; or . only: a part named earlier in the same clause, even across a parenthesis, counts.
  assert.equal(statusOf('f', record('T', 'accepted for the listed parts (2026-11-17), superseded by ADR-0009')), 'accepted; parts superseded by 0009');
  assert.equal(statusOf('f', record('T', 'accepted for the listed parts; superseded by ADR-0009')), 'accepted; superseded by 0009');
  assert.equal(statusOf('f', record('T', 'accepted for the listed parts. Superseded by ADR-0009')), 'accepted; superseded by 0009');
  assert.equal(statusOf('f', record('T', 'accepted; superseded later. ADR-0047 is unrelated')), 'accepted; superseded');
  assert.equal(statusOf('f', record('T', 'accepted; ~~superseded by ADR-0009~~')), 'accepted');
});

test('a record the generator cannot read refuses with exit 2', () => {
  assert.throws(() => statusOf('f', '# T\n\nNo status here.\n'), /no "- \*\*Status:\*\*" bullet/);
  assert.throws(() => statusOf('f', record('T', 'ratified')), /no lifecycle word/);
  assert.throws(() => statusOf('f', record('T', '~~proposed accepted')), /unbalanced/);
  /** @type {Array<[Record<string, string>, RegExp]>} */
  const cases = [
    [{ '0001-a.md': record('A', 'accepted'), '0001-b.md': record('B', 'accepted') }, /number 0001 is already used by 0001-a\.md/],
    [{ '0001-a.md': record('A', 'accepted'), '0002_B.md': record('B', 'accepted') }, /0002_B\.md: not a record name/],
    [{ '0001-a.md': record('A', 'no word') }, /no lifecycle word/],
  ];
  for (const [files, message] of cases) {
    const dir = library({ 'README.md': README, ...files });
    for (const argv of [[`--dir=${dir}`], [`--dir=${dir}`, '--check']]) {
      const r = run(argv);
      assert.equal(r.code, 2, `${JSON.stringify(files)} ${argv}`);
      assert.match(r.err, message);
    }
    assert.equal(fs.readFileSync(path.join(dir, 'README.md'), 'utf8'), README, 'nothing written on a refusal');
  }
  // README.md and template.md are not records.
  const ok = library({ 'README.md': README, 'template.md': '# NNNN — Title\n', '0001-a.md': record('A', 'accepted') });
  assert.deepEqual(readRecords(ok).map((r) => r.file), ['0001-a.md']);
});

test('the README needs exactly one begin and one end marker, in that order', () => {
  const recs = [{ number: '0001', file: '0001-a.md', title: 'A', status: 'accepted' }];
  assert.throws(() => regenerate(HEAD, recs), /found 0 and 0/);
  assert.throws(() => regenerate(`${README}${BEGIN}\n`, recs), /found 2 and 1/);
  assert.throws(() => regenerate(`${HEAD}${END}\n${BEGIN}\n`, recs), /end marker comes before/);
  assert.equal(regenerate(README, recs), `${HEAD}${BEGIN}\n| Record | Title | Status |\n| --- | --- | --- |\n| [0001](0001-a.md) | A | accepted |\n${END}\n`);
  const missing = library({ '0001-a.md': record('A', 'accepted') });
  assert.equal(run([`--dir=${missing}`]).code, 2, 'a missing README refuses');
});

test('an unknown argument is a usage error', () => {
  const r = run(['--write']);
  assert.equal(r.code, 2);
  assert.match(r.err, /unknown argument --write/);
  const empty = run(['--dir=']);
  assert.equal(empty.code, 2);
  assert.match(empty.err, /unknown argument --dir=/);
});
