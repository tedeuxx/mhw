// plugin-install (ADR-0079), .github/scripts/plugin-install.js. The decisions run against a stand-in for Claude Code; the real
// one runs in the plugin-install job of tests.yml, on every pull request.
import '../helpers/isolate.js';
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { check, filesOf, publish } from '../../.github/scripts/plugin-install.js';

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'phw-plugin-install-test-'));
after(() => fs.rmSync(work, { recursive: true, force: true }));

const GOOD = { 'README.md': 'x', 'hooks/hooks.json': '{}' };
/**
 * A stand-in: a marketplace with one commit at a time, and an installed copy that follows it on update.
 * @param {{ refuse?: string, entry?: (p: any, step: number) => any, files?: (f: Record<string, string>, step: number) => Record<string, string>, stuck?: number }} o
 *   refuse: a call that fails; entry and files: what is installed, by step (0 first, 1 broken, 2 reverted); stuck: a step no update reaches
 */
function run({ refuse, entry = (p) => p, files = (f) => f, stuck } = {}) {
  let published = 0;
  let step = -1;
  const commits = ['a'.repeat(40), 'b'.repeat(40), 'c'.repeat(40)];
  /** @type {string[]} */
  const lines = [];
  /** @type {string[]} */
  const calls = [];
  const code = check({
    commit: commits[0], checkout: '/checkout', log: (l) => void lines.push(l),
    release: () => commits[published = 1], revert: () => commits[published = 2],
    files: (dir) => (dir === '/installed' ? files({ ...GOOD }, step) : { ...GOOD }),
    claude(args) {
      const call = args.join(' ');
      calls.push(call);
      if (refuse && call.startsWith(refuse)) return { ok: false, output: 'REFUSED' };
      if (args[1] === 'install' || (args[1] === 'update' && published !== stuck)) step = published;
      if (args[1] !== 'list') return { ok: true, output: '' };
      const p = { id: 'phw@phw', enabled: true, version: commits[step].slice(0, 12), installPath: '/installed', ...(step === 1 ? { errors: ['hooks: bad'] } : {}) };
      return { ok: true, output: JSON.stringify([{ id: 'other@builtin' }, entry(p, step)].filter(Boolean)) };
    },
  });
  return { code, text: lines.join('\n'), calls };
}

test('a plugin that installs, and comes back after a revert, passes by the documented route', () => {
  const r = run();
  assert.equal(r.code, 0, r.text);
  assert.ok(r.calls.includes('plugin install phw --marketplace tedeuxx/phw'));
  assert.ok(r.calls.indexOf('plugin marketplace update phw') < r.calls.indexOf('plugin update phw@phw'));
});

test('a plugin that does not install as committed is the pull request\'s fault', () => {
  const first = (/** @type {object} */ change) => (/** @type {any} */ p, /** @type {number} */ step) => (step === 0 ? { ...p, ...change } : p);
  /** @type {[Parameters<typeof run>[0], RegExp][]} */
  const faults = [
    [{ refuse: 'plugin validate' }, /refuses \.\nREFUSED/],
    [{ refuse: 'plugin install' }, /the install failed\nREFUSED/],
    [{ entry: () => null }, /not in the list/],
    [{ refuse: 'plugin list' }, /not in the list/],
    [{ entry: first({ errors: ['hooks: bad'] }) }, /does not load: hooks: bad/],
    [{ entry: first({ enabled: false }) }, /turned off/],
    [{ entry: first({ version: '13.0.0' }) }, /its version is 13\.0\.0, not the commit/],
    [{ files: ({ 'README.md': _, ...rest }) => rest }, /not the committed ones: README\.md/],
    [{ files: (f) => ({ ...f, 'extra.md': 'x' }) }, /not the committed ones: extra\.md/],
    [{ files: (f) => ({ ...f, 'README.md': 'y' }) }, /not the committed ones: README\.md/],
  ];
  for (const [o, says] of faults) {
    const r = run(o);
    assert.equal(r.code, 1, String(says));
    assert.match(r.text, says);
    assert.doesNotMatch(r.text, /PASS/);
  }
});

test('an update that does not arrive, an error that is not reported and a revert that leaves something are red, from outside', () => {
  /** @type {[Parameters<typeof run>[0], RegExp][]} */
  const faults = [
    [{ refuse: 'plugin marketplace update' }, /did not reach the installed plugin\nREFUSED/],
    [{ refuse: 'plugin update' }, /did not reach the installed plugin\nREFUSED/],
    [{ stuck: 1 }, /a new release did not reach/],
    [{ entry: ({ errors: _, ...p }) => p }, /no longer reports hooks/],
    [{ stuck: 2 }, /after the revert: it does not load/],
    [{ files: (f, step) => (step === 2 ? { ...f, 'left.md': 'x' } : f) }, /after the revert: .*left\.md/],
  ];
  for (const [o, says] of faults) {
    const r = run(o);
    assert.equal(r.code, 3, String(says));
    assert.match(r.text, says);
    assert.doesNotMatch(r.text, /PASS/);
  }
});

test('what is published is the commit, not the working tree, and its git finds it at github.com', { skip: process.platform === 'win32' }, () => {
  const root = path.join(work, 'root');
  const git = (/** @type {string} */ dir, /** @type {string[]} */ ...a) => {
    const p = spawnSync('git', ['-C', dir, '-c', 'user.name=t', '-c', 'user.email=t@localhost', '-c', 'commit.gpgsign=false', ...a], { encoding: 'utf8' });
    assert.equal(p.status, 0, p.stderr);
    return p.stdout.trim();
  };
  fs.mkdirSync(path.join(root, 'plugins/phw/hooks'), { recursive: true });
  fs.writeFileSync(path.join(root, 'plugins/phw/hooks/hooks.json'), '{}');
  git(root, 'init', '-q');
  git(root, 'add', '.');
  git(root, 'commit', '-qm', 'one');
  fs.writeFileSync(path.join(root, 'plugins/phw/forgotten.md'), 'not committed');
  const dir = path.join(work, 'published');
  fs.mkdirSync(dir);
  const p = publish(root, dir);
  assert.equal(p.commit, git(root, 'rev-parse', 'HEAD'));
  assert.deepEqual(filesOf(path.join(p.checkout, 'plugins/phw')), { 'hooks/hooks.json': '{}' });
  const tip = () => spawnSync('git', ['ls-remote', 'https://github.com/tedeuxx/phw.git', 'refs/heads/main'],
    { env: { PATH: process.env.PATH, HOME: p.home, GIT_CONFIG_NOSYSTEM: '1' }, encoding: 'utf8' }).stdout.split('\t')[0];
  assert.equal(tip(), p.commit);
  assert.equal(p.release(), tip());
  assert.notEqual(filesOf(path.join(p.checkout, 'plugins/phw'))['hooks/hooks.json'], '{}');
  assert.equal(p.revert(), tip());
  assert.deepEqual(filesOf(path.join(p.checkout, 'plugins/phw')), { 'hooks/hooks.json': '{}' });
});
