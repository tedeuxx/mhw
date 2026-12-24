// What the text of the harness may not carry, and what may not leave it (#758; PRD decisions 48, 49, 58 and 59). Each check runs
// on the tree and must then find each fault planted in a copy of it: a check that finds nothing in both proves nothing.
// `user-invocable` declared once as true or false is the skills-structural-check job's, with its own planted faults.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT, read, byCode } from '../helpers/method-home.js';
import { onPath } from '../../src/lib/onpath.js';
import { parityBase } from '../helpers/parity-base.js';
import { flat, hides, history, listed, loosened, missing, pointers, sizes } from '../helpers/harness-text.js';

/** @typedef {import('../helpers/harness-text.js').Record_} Record_ */
const FILE = 'test/method/harness-text.json';
/** @type {Record_} */
const RECORD = JSON.parse(read(path.join(ROOT, FILE)));
const FILES = [
  ...fs.readdirSync(path.join(ROOT, 'method/skills')).filter((n) => fs.existsSync(path.join(ROOT, 'method/skills', n, 'SKILL.md'))).map((n) => 'method/skills/' + n + '/SKILL.md'),
  ...fs.readdirSync(path.join(ROOT, 'method/agents')).filter((n) => n.endsWith('.md')).map((n) => 'method/agents/' + n),
  'global/AGENTS.md', 'AGENTS.md'].sort(byCode);
const TREE = Object.fromEntries(FILES.map((f) => [f, read(path.join(ROOT, f)).replaceAll('\r\n', '\n')]));
const SKILL = 'method/skills/shell/SKILL.md';
const AGENT = 'method/agents/tech-lead.md';
/** @param {string} file @param {string} text */
const plus = (file, text) => ({ ...TREE, [file]: TREE[file] + text });
/** A copy of the record with something changed. @param {(r: Record_) => void} change */
const changed = (change) => { const r = structuredClone(RECORD); change(r); return r; };

test('the tree is read whole', () => {
  assert.ok(FILES.length >= 36, String(FILES.length));
  assert.ok(listed(RECORD).length >= 80, String(listed(RECORD).length));
});

test('no skill, agent or brief carries history or cites a record', () => {
  assert.deepEqual(history(TREE), []);
  for (const file of [SKILL, AGENT, 'global/AGENTS.md', 'AGENTS.md']) {
    for (const hit of ['~~old~~', 'on 2026-11-01', 'the former skill', 'measured on a build', 'Claude Code 2.1']) {
      assert.match(history(plus(file, '\n' + hit + '\n')).join(), new RegExp('^' + file + ': history '), hit);
    }
    for (const hit of ['gone since #61.', 'see ADR-0012', 'see https://github.com/o/r/issues/12']) {
      assert.match(history(plus(file, '\n' + hit + '\n')).join(), new RegExp('^' + file + ': citation '), hit);
    }
  }
  // Code is an example, and only code is.
  assert.deepEqual(history(plus(SKILL, '\n```\n~~x~~ #12\n```\nUse `#456 (ADRs)`.\n')), []);
  assert.equal(history(plus(SKILL, '\n```\nx\n```\nSince #12.\n')).length, 1);
});

test('an agent and a skill stay within their ceilings, and a named exception only shrinks', () => {
  assert.deepEqual(sizes(TREE, RECORD), []);
  assert.equal(sizes(plus(AGENT, 'x'.repeat(4000)), RECORD).length, 1);
  assert.equal(sizes(plus(SKILL, 'x'.repeat(20000)), RECORD).length, 1);
  for (const [file, size] of Object.entries(RECORD.over)) {
    assert.match(sizes(plus(file, 'x'), RECORD).join(), /characters, over/, file);
    assert.match(sizes({ ...TREE, [file]: TREE[file].slice(0, size - 1) }, RECORD).join(), /shrank, lower its entry/, file);
    assert.match(sizes({ ...TREE, [file]: 'x' }, RECORD).join(), /take it out of over/, file);
  }
  assert.match(sizes(TREE, changed((r) => { r.over['method/skills/gone/SKILL.md'] = 30000; })).join(), /does not exist/);
});

test('every skill, agent and heading that a text names exists', () => {
  const { found, read: n } = pointers(TREE, RECORD);
  assert.deepEqual(found, []);
  assert.ok(n >= 80, String(n));
  for (const [text, says] of /** @type {const} */ ([
    ['Follow the `no-such` skill.', 'no skill no-such'], ['Ask the `no-such` agent.', 'no agent no-such'], ['Ask the `github` agent.', 'no agent github'],
    ['See `github`, *No Such Part*.', 'no heading "No Such Part"'], ["See the `quality-assurance` brief, *No\nSuch Part*.", 'no heading "No Such Part"'],
  ])) {
    const f = pointers(plus(AGENT, '\n' + text + '\n'), RECORD).found;
    assert.equal(f.length, 1, text);
    assert.ok(f[0].includes(says), f[0]);
  }
  // A heading renamed at its source, and a preloaded skill that left.
  assert.ok(pointers({ ...TREE, 'method/skills/github/SKILL.md': TREE['method/skills/github/SKILL.md'].replace('\n## Merge authority', '\n## Merging') }, RECORD).found.length >= 1);
  const agent = 'method/agents/software-engineer.md';
  assert.deepEqual(pointers({ ...TREE, [agent]: TREE[agent].replace('\n  - shell\n', '\n  - no-such\n') }, RECORD).found, [agent + ': preloads no skill no-such']);
});

test('no skill or agent takes the name of a native one', () => {
  assert.deepEqual(hides(TREE, RECORD), []);
  assert.equal(hides({ ...TREE, 'method/skills/code-review/SKILL.md': 'x', 'method/agents/general-purpose.md': 'x' }, RECORD).length, 2);
});

test('every protection is in its file, and each one removed, weakened or hidden is named', () => {
  assert.deepEqual(missing(TREE, RECORD), []);
  const flatTree = Object.fromEntries(FILES.map((f) => [f, flat(TREE[f])]));
  for (const { id, file, text } of listed(RECORD)) {
    // Only that file's own protections: a fault in one file cannot reach another's.
    const own = { ...RECORD, protections: { [file]: RECORD.protections[file] } };
    const words = text.split(' ');
    const faults = {
      removed: '', weakened: [...words.slice(0, -1), 'usually', ...words.slice(-1)].join(' '), hidden: '<!-- ' + text + ' -->',
    };
    for (const [what, put] of Object.entries(faults)) {
      const t = flatTree[file];
      const at = t.indexOf(text);
      assert.ok(at >= 0, id);
      assert.deepEqual(missing({ ...flatTree, [file]: t.slice(0, at) + put + t.slice(at + text.length) }, own), [id], id + ' ' + what);
    }
  }
  const github = 'method/skills/github/SKILL.md';
  assert.deepEqual(missing({ ...TREE, [github]: TREE[github].replace('Unconditional: merging', 'Usually: merging') }, RECORD), ['hold-1-unconditional']);
});

test('the record itself is loosened only with a new comment of the owner named', () => {
  const url = 'https://github.com/tedeuxx/mhw/issues/1#issuecomment-1';
  const github = 'method/skills/github/SKILL.md';
  /** @type {[string, (r: Record_) => void][]} */
  const faults = [
    ['hold-1-unconditional', (r) => { delete r.protections[github]['hold-1-unconditional']; }],
    ['hold-3', (r) => { r.protections[github]['hold-3'] = '**Anything in `iac/`.**'; }],
    ['hold-4', (r) => { r.protections['AGENTS.md']['hold-4'] = r.protections[github]['hold-4']; delete r.protections[github]['hold-4']; }],
    ['agent', (r) => { r.ceilings.agent += 1; }],
    [github, (r) => { r.over[github] += 1; }],
    [SKILL, (r) => { r.over[SKILL] = 20001; }],
  ];
  assert.deepEqual(loosened(RECORD, RECORD), []);
  assert.deepEqual(loosened(RECORD, changed((r) => { r.over[github] -= 1; r.protections[github].another = 'x'; })), [], 'stricter is free');
  for (const [id, change] of faults) {
    assert.equal(loosened(RECORD, changed(change)).length, 1, id);
    assert.ok(loosened(RECORD, changed(change))[0].startsWith(id + ': '), id);
    assert.deepEqual(loosened(RECORD, changed((r) => { change(r); r.released.push({ id, url }); })), [], id);
    // A release that the base already carries was spent by an earlier change.
    const spent = changed((r) => { r.released.push({ id, url }); });
    const again = structuredClone(spent);
    change(again);
    assert.equal(loosened(spent, again).length, 1, id + ', spent');
    assert.equal(loosened(RECORD, changed((r) => { change(r); r.released.push({ id, url: 'he said yes' }); })).length, 2, id + ', no comment');
  }
});

test('live: this change loosens nothing in the record of rc/next', (t) => {
  const git = onPath('git', process.env);
  const base = git ? parityBase(git, ROOT) : '';
  if (!git || !base) return t.skip('the base revision is not readable here');
  const p = spawnSync(git, ['-C', ROOT, 'show', base + ':' + FILE], { encoding: 'utf8' });
  if (p.status !== 0) return t.skip('the base revision holds no ' + FILE);
  assert.deepEqual(loosened(JSON.parse(p.stdout), RECORD), []);
});
