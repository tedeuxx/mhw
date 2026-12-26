// What a developer writes in their own words beside the profile: principles.md and third-party.md.
import '../helpers/isolate.js';
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MAX_BYTES, OWN_RULES, compileProfile, loadProfile, ownRules, plain } from '../../src/commands/profile.js';
import { hasThirdPartyRules } from '../../src/lib/third-party.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'own-rules-')));
after(() => fs.rmSync(dir, { recursive: true, force: true }));
const profile = plain(loadProfile('global/profile/profile.example.json', { cwd: ROOT, platform: process.platform }));
const rules = () => ownRules('profile.json', { cwd: dir, platform: process.platform });
const compiled = () => compileProfile(profile, ROOT, rules());
/** @param {string} name @param {string | null} text */
const put = (name, text) => (text === null ? fs.rmSync(path.join(dir, name), { force: true }) : fs.writeFileSync(path.join(dir, name), text));

test('a profile with neither file compiles to the bytes it always had, and inherits nobody\'s rules', () => {
  assert.equal(rules(), '');
  assert.deepEqual(compiled(), compileProfile(profile, ROOT));
  for (const f of ['AGENTS.md', 'desktop-instructions.md']) {
    assert.ok(!hasThirdPartyRules(compiled()[f]), f);
    assert.doesNotMatch(compiled()[f], /^## Principles$/m, f);
  }
});

test('each file reaches both briefs, whole, principles first', () => {
  put('third-party.md', '## Third-party rules\n\nNothing of Acme leaves.\n');
  put('principles.md', '## Principles\n\nBe kind.\n\n\n');
  for (const f of ['AGENTS.md', 'desktop-instructions.md']) {
    assert.ok(compiled()[f].endsWith('\n\n## Principles\n\nBe kind.\n\n## Third-party rules\n\nNothing of Acme leaves.\n'), f);
    assert.ok(hasThirdPartyRules(compiled()[f]), f);
  }
  put('principles.md', null);
  assert.equal(rules(), '## Third-party rules\n\nNothing of Acme leaves.\n');
  put('third-party.md', null);
});

test('a file that is there and cannot be used is refused, and never dropped in silence', () => {
  for (const [name, heading] of Object.entries(OWN_RULES)) {
    for (const bad of ['', heading + '\n', heading + '\n \n', '# Mine\n\n' + heading + '\n\nx\n']) {
      put(name, bad);
      assert.throws(rules, new RegExp(name.replace('.', '\\.') + ': the first line must be "' + heading + '"'), JSON.stringify(bad));
    }
    put(name, heading + '\n' + 'x'.repeat(MAX_BYTES));
    assert.throws(rules, /exceeds the size limit; contents omitted/);
    put(name, null);
    fs.mkdirSync(path.join(dir, name));
    assert.throws(rules);
    fs.rmdirSync(path.join(dir, name));
  }
});

test('the owner\'s own files are in the overlay that ships', () => {
  const own = ownRules('overlay/profile.json', { cwd: ROOT, platform: process.platform });
  for (const f of ['AGENTS.md', 'desktop-instructions.md']) assert.ok(fs.readFileSync(path.join(ROOT, 'overlay', f), 'utf8').replaceAll('\r\n', '\n').endsWith('\n' + own), f);
  for (const heading of Object.values(OWN_RULES)) assert.ok(('\n' + own).includes('\n' + heading + '\n'), heading);
});
