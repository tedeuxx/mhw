// The pre-push adapter (#622): git's pre-push hook inside a container session hands the commits a push sends to
// the installed fixed-pattern check, and fails closed. Here it runs on the host against the checkout's own check
// (src/hooks/pattern-check.js) and a throwaway repository; the same path inside a real container is
// test/session/login-clone-container.test.js. The synthetic credential is built at run time, never written here.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { prePush, revisionsOf } from '../../src/session/pre-push.js';

const POSIX = process.platform !== 'win32';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const CHECK = path.join(ROOT, 'src', 'hooks', 'pattern-check.js');
const cleanups = /** @type {Array<() => void>} */ ([]);
after(() => cleanups.forEach((c) => c()));
const ZERO = '0'.repeat(40);

/** A throwaway repository with one commit holding `text`; its head. @param {string} text */
function repo(text) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'mhw-prepush-')));
  cleanups.push(() => fs.rmSync(dir, { recursive: true, force: true }));
  const env = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@example.invalid',
    GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@example.invalid' };
  const git = (/** @type {string[]} */ args) => {
    const r = spawnSync('git', args, { cwd: dir, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout.trim();
  };
  git(['init', '-q', '-b', 'main']);
  fs.writeFileSync(path.join(dir, 'f.txt'), text);
  git(['add', 'f.txt']);
  git(['commit', '-q', '-m', 'one']);
  return { dir, head: git(['rev-parse', 'HEAD']) };
}

test('the refs git passes: local shas read, a deletion skipped, a malformed line refused', () => {
  assert.deepEqual(revisionsOf('refs/heads/a ' + 'a'.repeat(40) + ' refs/heads/a ' + ZERO + '\n'), ['a'.repeat(40)]);
  assert.deepEqual(revisionsOf('(delete) ' + ZERO + ' refs/heads/b ' + 'b'.repeat(40) + '\n'), []);
  assert.deepEqual(revisionsOf(''), []);
  for (const bad of ['x y z', 'refs/heads/a nothex refs/heads/a ' + ZERO, 'refs/heads/a ' + 'A'.repeat(40) + ' r ' + ZERO]) {
    assert.throws(() => revisionsOf(bad), bad);
  }
});

test('a push that would send a credential is refused, and the check says where, never the text', { skip: !POSIX && 'POSIX paths' }, () => {
  const token = 'ghp_' + 'e'.repeat(36);
  const r = repo('key = ' + token + '\n');
  const out = prePush('refs/heads/main ' + r.head + ' refs/heads/main ' + ZERO + '\n', { check: CHECK, conf: path.join(r.dir, 'absent.conf'), cwd: r.dir });
  assert.equal(out.code, 1, out.err);
  assert.match(out.err, /Outbound check/);
  assert.ok(!out.err.includes(token), 'the matched text is never printed');
});

test('a clean push goes; a deletion goes; an unreadable stdin and a check not placed refuse (fail closed)', { skip: !POSIX && 'POSIX paths' }, () => {
  const r = repo('nothing to see\n');
  const line = 'refs/heads/main ' + r.head + ' refs/heads/main ' + ZERO + '\n';
  assert.deepEqual(prePush(line, { check: CHECK, conf: path.join(r.dir, 'absent.conf'), cwd: r.dir }), { code: 0, err: '' });
  assert.equal(prePush('(delete) ' + ZERO + ' refs/heads/x ' + r.head + '\n', { check: path.join(r.dir, 'none.js') }).code, 0);
  const notPlaced = prePush(line, { check: path.join(r.dir, 'none.js'), cwd: r.dir });
  assert.equal(notPlaced.code, 1);
  assert.match(notPlaced.err, /not placed in this container.*NOT sent/);
  assert.equal(prePush('garbage\n', { check: CHECK, cwd: r.dir }).code, 1);
  // A check that exits neither 0 nor with a finding (here: a script that exits 3) refuses the push too.
  const broken = path.join(r.dir, 'broken.js');
  fs.writeFileSync(broken, 'process.exit(3)\n');
  assert.equal(prePush(line, { check: broken, cwd: r.dir }).code, 1);
});
