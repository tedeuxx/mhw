// The block of docs/runbooks/declared-secret.md that stores a key file in the Keychain (#749). It runs here with a stand-in
// for security, so this shows what the shell does with the value: never on a command line, never on the screen. What the
// real security does with it is not tested. The owner runs the block; no agent does.
import '../helpers/isolate.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT, tempDir } from '../helpers/method-home.js';

const RUNBOOK = fs.readFileSync(path.join(ROOT, 'docs', 'runbooks', 'declared-secret.md'), 'utf8').replaceAll('\r\n', '\n');
const BLOCK = /<!-- keychain-from-file -->\n```sh\n([\s\S]*?)\n```/.exec(RUNBOOK)?.[1] ?? '';
const SECURITY = '/usr/bin/security';

/** The block over one key file. @param {string} name @param {string} content @param {string} [block] */
function run(name, content, block = BLOCK) {
  const dir = tempDir('secret-' + name);
  const file = path.join(dir, 'Downloads', 'KEY-FILE.json');
  fs.mkdirSync(path.dirname(file));
  fs.writeFileSync(file, content);
  const fake = path.join(dir, 'security');
  fs.writeFileSync(fake, '#!/bin/sh\nprintf "%s\\n" "$@" > "' + dir + '/args"\ncat > "' + dir + '/stdin"\nexit "${FAKE_STATUS:-0}"\n', { mode: 0o755 });
  // `set -x` shows every program the shell starts, with its arguments.
  const at = (/** @type {string[]} */ flags, /** @type {Record<string, string>} */ more = {}) => spawnSync('/bin/sh', [...flags, '-c', block.replaceAll(SECURITY, fake)],
    { env: { PATH: '/usr/bin:/bin', HOME: dir, USER: 'someone', ...more }, encoding: 'utf8' });
  const p = at([]);
  const read = (/** @type {string} */ f) => (fs.existsSync(path.join(dir, f)) ? fs.readFileSync(path.join(dir, f), 'utf8') : null);
  return { p, args: read('args'), stdin: read('stdin'), kept: fs.existsSync(file), failed: () => at([], { FAKE_STATUS: '45' }).status };
}

test('the key file goes to security as one base64 line on its input, and nowhere else', { skip: process.platform === 'win32' && 'POSIX only' }, () => {
  const key = JSON.stringify({ type: 'synthetic', text: 'line\n'.repeat(300) }, null, 2);
  const value = Buffer.from(key).toString('base64');
  assert.ok(value.length > 2000);
  const { p, args, stdin, kept, failed } = run('good', key);
  assert.equal(p.status, 0, p.stderr);
  assert.equal(args, '-i\n', 'the value is on no command line');
  assert.equal(stdin, 'add-generic-password -U -a "someone" -s "SERVICE" -w ' + value + '\n');
  assert.equal(p.stdout + p.stderr, '');
  assert.ok(kept, 'the file is still there for the cloud environment');
  assert.equal(failed(), 45, 'a failure of security is the failure of the block');
});

test('a value that security -i would cut, an empty one and a missing file are refused before security runs', { skip: process.platform === 'win32' && 'POSIX only' }, () => {
  for (const [name, content] of [['long', 'x'.repeat(3000)], ['empty', '']]) {
    const { p, args } = run(name, content);
    assert.equal(p.status, 1, name);
    assert.equal(args, null, name);
    assert.match(p.stderr, /^Not stored: /, name);
  }
  // The longest value it takes, with a long name and user, still fits a line of 4,095 characters.
  assert.ok('add-generic-password -U -a "" -s "" -w '.length + 3500 + 128 + 255 <= 4095);
  const { p, args } = run('missing', 'x', BLOCK.replace('KEY-FILE.json', 'OTHER.json'));
  assert.notEqual(p.status, 0);
  assert.equal(args, null);
});

test('the runbook hands no value to a command line, and the typed form ends in -w', () => {
  const blocks = [...RUNBOOK.matchAll(/```sh\n([\s\S]*?)```/g)].map((m) => m[1]);
  assert.equal(blocks.length, 4);
  assert.ok(blocks.some((b) => b.trim() === 'security add-generic-password -U -s SERVICE -a "$USER" -w'));
  assert.ok(blocks.some((b) => b.trim() === 'security find-generic-password -s SERVICE >/dev/null && echo stored'));
  for (const b of blocks) assert.doesNotMatch(b, /^\s*(?:\/usr\/bin\/)?security (?:.* )?-[wgX] ?\S/m);
});
