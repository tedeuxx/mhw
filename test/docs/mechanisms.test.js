// docs/mechanisms.md, the inventory of the README (#930), against the files it lists. It reads names only: it does not
// prove that a description is true. The tables of the types that are not in SOURCES are held by review.
// Each check runs on the tree and must then find each fault planted in a copy of it.
import '../helpers/isolate.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (/** @type {string} */ f) => fs.readFileSync(path.join(ROOT, f), 'utf8').replaceAll('\r\n', '\n');
const MANDATES = ['efficiency', 'metrics', 'governance'];
const HEADER = '| Name | Type | Description | Purpose | Mandate |';

const folders = (/** @type {string} */ d) => fs.readdirSync(path.join(ROOT, d), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
const files = (/** @type {string} */ d, /** @type {RegExp} */ re) => fs.readdirSync(path.join(ROOT, d)).filter((f) => re.test(f));

/** `Event: check` of each hook of the plugin: the text file it prints, or the check it runs. */
function pluginHooks() {
  /** @type {Record<string, { hooks: { command: string }[] }[]>} */
  const events = JSON.parse(read('plugins/phw/hooks/hooks.json')).hooks;
  return Object.entries(events).flatMap(([event, groups]) => groups.flatMap((g) => g.hooks.map((h) => {
    const name = /\/hooks\/([\w-]+)\.json"$/.exec(h.command)?.[1] ?? / (\w+)$/.exec(h.command)?.[1];
    assert.ok(name, 'a hook command the test cannot name: ' + h.command);
    return event + ': ' + name;
  })));
}

/** The names the files hold, by the inventory's section. */
const SOURCES = () => ({
  Agents: files('method/agents', /\.md$/).map((f) => f.slice(0, -3)),
  Skills: folders('method/skills'),
  'Plugin hooks': pluginHooks(),
  'Deny groups': Object.keys(JSON.parse(read('global/permissions.json')).deny),
  Workflows: files('.github/workflows', /\.ya?ml$/),
  'Behaviour evals': folders('test/evals'),
  Rulesets: JSON.parse(read('global/github-repo-settings.json')).rulesets.map((/** @type {{ name: string }} */ r) => r.name),
});

/** What is wrong with an inventory. @param {string} doc @param {Record<string, string[]>} sources */
function findings(doc, sources) {
  /** @type {string[]} */
  const out = [];
  /** @type {Map<string, string[]>} */
  const named = new Map();
  for (const part of doc.split(/^## /m).slice(1)) {
    const section = part.slice(0, part.indexOf('\n'));
    const rows = part.split('\n').filter((l) => l.startsWith('|'));
    if (rows[0] !== HEADER) { out.push(section + ': no table with the five columns'); continue; }
    if (rows.length < 3) out.push(section + ': the list is empty');
    const names = [];
    for (const row of rows.slice(2)) {
      const cells = row.split('|').slice(1, -1).map((c) => c.trim());
      if (cells.length !== 5) { out.push(section + ': a row without five cells: ' + row); continue; }
      if (cells.some((c) => !c)) out.push(section + ': an empty cell: ' + row);
      for (const m of cells[4].split(',').map((x) => x.trim())) {
        if (!MANDATES.includes(m)) out.push(section + ': unknown mandate "' + m + '": ' + row);
      }
      names.push(...[...cells[0].matchAll(/`([^`]+)`/g)].map((x) => x[1]));
    }
    named.set(section, names);
  }
  for (const [section, real] of Object.entries(sources)) {
    const listed = named.get(section) ?? [];
    if (!real.length) out.push(section + ': the files give an empty list');
    if (!listed.length) out.push(section + ': the inventory gives an empty list');
    for (const n of real) if (!listed.includes(n)) out.push(section + ': not in the inventory: ' + n);
    for (const n of listed) if (!real.includes(n)) out.push(section + ': in the inventory, not in the files: ' + n);
    for (const n of new Set(listed.filter((x, i) => listed.indexOf(x) !== i))) out.push(section + ': listed twice: ' + n);
  }
  return out;
}

const DOC = read('docs/mechanisms.md');

test('the inventory names what the files hold, with no empty cell and no unknown mandate', () => {
  assert.deepEqual(findings(DOC, SOURCES()), []);
});

test('each planted fault is found', () => {
  const real = SOURCES();
  for (const section of /** @type {(keyof typeof real)[]} */ (Object.keys(real))) {
    const [first, ...rest] = real[section];
    for (const [what, names] of [['added', [...real[section], 'no-such']], ['removed', rest], ['renamed', [first + '-x', ...rest]], ['empty', []]]) {
      assert.notDeepEqual(findings(DOC, { ...real, [section]: /** @type {string[]} */ (names) }), [], section + ' ' + what);
    }
  }
  const row = /^\| `tech-lead` \|.*$/m.exec(DOC)?.[0];
  assert.ok(row);
  for (const [what, doc, says] of [
    ['an empty cell', DOC.replace(row, row.replace('| agent |', '|  |')), 'an empty cell'],
    ['an unknown mandate', DOC.replace(row, row.replace('| governance |', '| speed |')), 'unknown mandate "speed"'],
    ['a mandate that is only a comma', DOC.replace(row, row.replace('| governance |', '| , |')), 'unknown mandate ""'],
    ['a table with no row', DOC.replace(/(## Machine hooks[^]*?\| --- \|.*\n)(?:\|.*\n)+/, '$1'), 'Machine hooks: the list is empty'],
    ['a tested section gone', DOC.replace(/^## Rulesets[^]*?(?=^## )/m, ''), 'Rulesets: the inventory gives an empty list'],
    ['a row listed twice', DOC.replace(row, row + '\n' + row), 'listed twice: tech-lead'],
  ]) {
    assert.notEqual(doc, DOC, what + ': the fault was not planted');
    assert.ok(findings(doc, real).some((f) => f.includes(says)), what);
  }
});
