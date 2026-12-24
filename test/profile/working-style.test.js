// The owner's working preferences moved out of a consumer project's private note into the overlay (#565).
import '../helpers/isolate.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CANDID, compileProfile, loadProfile, plain } from '../../src/commands/profile.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (/** @type {string} */ rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n');

test('the owner profile selects the candid working style and both rendered overlays carry its line (#565)', () => {
  const profile = plain(loadProfile('overlay/profile.json', { cwd: ROOT, platform: process.platform }));
  assert.equal(profile.conversation.working_style, 'candid');
  for (const file of ['overlay/AGENTS.md', 'overlay/desktop-instructions.md']) {
    assert.ok(read(file).includes('\n' + CANDID + '\n'), file);
  }
  const compiled = compileProfile(profile)['AGENTS.md'];
  assert.ok(compiled.indexOf('- **Decision tone:**') < compiled.indexOf(CANDID), 'the line follows the decision tone');
});

test('a profile without the field compiles to no working-style line, so older profiles keep their bytes (#565)', () => {
  const profile = plain(loadProfile('overlay/profile.json', { cwd: ROOT, platform: process.platform }));
  const { working_style: _unused, ...rest } = profile.conversation;
  const compiled = compileProfile({ ...profile, conversation: rest })['AGENTS.md'];
  assert.ok(!compiled.includes('Working style'));
});
