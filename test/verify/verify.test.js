// phw check --verify (#429; `phw verify` until #596): in a throwaway HOME with the user layer installed, it
// prints one line per check of
// its fixed list, a MANUAL line for each item it cannot measure, and writes nothing in HOME.
// POSIX only: the user layer is macOS and Linux (#497).
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { throwawayHome } from '../helpers/home.js';
import { CHECKS, MANUAL, render, exitCode, blocked, passed, promptHooks } from '../../src/commands/verify.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const POSIX = process.platform !== 'win32';
const skip = !POSIX && 'the user layer is macOS and Linux';
const NAME = 'personal-multi-harness-workstation-configuration';
const h = throwawayHome('verify');
after(() => h.cleanup());

const BASE_PATH = '/usr/bin:/bin';

/** Every entry under dir: path, kind, mode, size, mtime and a content digest. @param {string} dir */
function snapshot(dir) {
  /** @type {string[]} */
  const out = [];
  /** @param {string} rel */
  const walk = (rel) => {
    for (const name of fs.readdirSync(path.join(dir, rel)).sort()) {
      const r = rel ? rel + '/' + name : name;
      const st = fs.lstatSync(path.join(dir, r));
      const digest = st.isFile() ? crypto.createHash('sha256').update(fs.readFileSync(path.join(dir, r))).digest('hex') : '';
      out.push([r, st.isDirectory() ? 'd' : (st.isSymbolicLink() ? 'l' : 'f'), (st.mode & 0o777).toString(8), st.size, st.mtimeMs, digest].join(' '));
      if (st.isDirectory()) walk(r);
    }
  };
  walk('');
  return out;
}

/** @param {string[]} args @param {Record<string, string>} [extra] */
function phw(args, extra = {}) {
  const env = { ...h.env, PATH: BASE_PATH, SHELL: '/bin/zsh', LANG: 'C', PHW_NODE: process.execPath, WORKSTATION_OVERLAY: 'none', ...extra };
  const p = spawnSync(process.execPath, [path.join(ROOT, 'bin', 'phw.js'), ...args], { env, encoding: 'utf8', timeout: 180000 });
  return { code: p.status, out: p.stdout, err: p.stderr };
}

/** The CHECK line of one item. @param {string} out @param {string} item */
const checkLine = (out, item) => out.split('\n').find((l) => l.startsWith('CHECK   ' + item + ' ')) || '';
/** @param {string} out @param {string} item */
const manualLine = (out, item) => out.split('\n').find((l) => l.startsWith('MANUAL  ' + item + ' ')) || '';

let installed = false;
function installOnce() {
  if (installed) return;
  const r = phw(['install-user', '--managed-root=' + h.root]);
  assert.equal(r.code, 0, r.out + r.err);
  installed = true;
}

test('after an install: one line per check, Claude Code alone, nothing above installed, and HOME unchanged', { skip }, () => {
  installOnce();
  const before = snapshot(h.home);
  const r = phw(['check', '--verify']);
  assert.deepEqual(snapshot(h.home), before, 'verify changed HOME');
  assert.equal(r.code, 0, r.out + r.err);
  const checks = r.out.split('\n').filter((l) => l.startsWith('CHECK   '));
  assert.deepEqual(checks.map((l) => l.slice(8).split('  ')[0].trim()), [...CHECKS], 'one line per check, in order');
  assert.match(checkLine(r.out, 'user layer'), /ok: matches .*\(evidence: installed\)$/);
  assert.match(checkLine(r.out, 'prompt hook claude'), /ok: the installed command blocks .*\(evidence: installed\)$/);
  assert.ok(manualLine(r.out, 'prompt hook claude'), 'the session canary step');
  for (const item of ['brief claude', 'deny floor claude']) {
    assert.match(checkLine(r.out, item), /not measured here: .*\(evidence: installed\)$/, item);
    assert.equal(manualLine(r.out, item).slice(8 + item.length).trim(), MANUAL[/** @type {keyof typeof MANUAL} */ (item)]);
  }
  assert.doesNotMatch(r.out, /evidence: loaded/, 'loading is shown by a session, never claimed here');
  assert.doesNotMatch(r.out + r.err, /codex|kiro/i);
  assert.doesNotMatch(r.out + r.err, /ghp_[A-Za-z0-9]{36}/, 'the synthetic credential is never printed');
});

test('a prompt hook that blocks nothing fails the run', { skip }, () => {
  installOnce();
  const settingsPath = path.join(h.home, '.claude', 'settings.json');
  const keepSettings = fs.readFileSync(settingsPath);
  try {
    // The Claude Code prompt hook now runs a pattern-check.js that prints nothing.
    const fake = path.join(h.dir, 'fake', 'pattern-check.js');
    fs.mkdirSync(path.dirname(fake), { recursive: true });
    fs.writeFileSync(fake, 'process.stdin.resume();\n');
    const real = path.join(h.home, '.local', 'share', NAME, 'pattern-check', 'src', 'hooks', 'pattern-check.js');
    fs.writeFileSync(settingsPath, keepSettings.toString('utf8').split(real).join(fake));
    const r = phw(['check', '--verify']);
    assert.equal(r.code, 1, r.out);
    assert.match(checkLine(r.out, 'prompt hook claude'), /FAIL: the installed command did not block a test credential \(evidence: none\)$/);
  } finally {
    fs.writeFileSync(settingsPath, keepSettings);
  }
});

test('check --verify takes no other option; the word verify is refused with the route (#596)', { skip }, () => {
  const r = phw(['check', '--verify', '--now']);
  assert.equal(r.code, 2);
  assert.equal(r.err, 'phw: unknown argument for check: --now\n');
  for (const extra of ['--prerequisites', '--project=.']) {
    const c = phw(['check', '--verify', extra]);
    assert.equal(c.code, 2, extra);
    assert.equal(c.err, 'phw: check ' + extra.split('=')[0] + ' was removed: ' + (extra === '--project=.' ? 'phw no longer checks a project\'s own brief, and a project declares nothing to it; run `phw check` for this workstation' : '`phw check` always checks them, so run `phw check`') + '\n', extra);
    assert.equal(c.out, '', extra + ': nothing ran');
  }
  const o = phw(['check', '--verify'], { WORKSTATION_OVERLAY: path.join(h.dir, 'no-such-dir') });
  assert.equal(o.code, 2);
  assert.match(o.err, /WORKSTATION_OVERLAY takes/);
  // `phw verify` (#429) left the CLI at #596: refused by name, nothing measured.
  for (const args of [['verify'], ['verify', '--overlay=none']]) {
    const v = phw(args);
    assert.equal(v.code, 2, args.join(' '));
    assert.equal(v.err, 'phw: verify is now an option of check (#596): run `phw check --verify`\n');
    assert.equal(v.out, '');
  }
});

test('render: a MANUAL line only below loaded; exit 1 only for a measured failure', () => {
  const lines = render([
    { item: 'a', ok: true, result: 'r', evidence: 'loaded', manual: 'm' },
    { item: 'b', ok: true, result: 'r', evidence: 'installed', manual: 'm' },
    { item: 'c', ok: null, result: 'r', evidence: 'none', manual: 'm' },
  ]);
  assert.deepEqual(lines, ['CHECK   a  ok: r (evidence: loaded)', 'CHECK   b  ok: r (evidence: installed)', 'MANUAL  b  m',
    'CHECK   c  r (evidence: none)', 'MANUAL  c  m']);
  assert.equal(exitCode([{ item: 'c', ok: null, result: '', evidence: 'none' }]), 0);
  assert.equal(exitCode([{ item: 'c', ok: null, result: '', evidence: 'none' }, { item: 'd', ok: false, result: '', evidence: 'none' }]), 1);
});

test('the hook protocol: Claude Code is blocked by decision block at exit 0', () => {
  assert.equal(blocked({ code: 0, stdout: '{"decision": "block", "reason": "x"}' }), true);
  assert.equal(blocked({ code: 0, stdout: '{"systemMessage": "x"}' }), false);
  assert.equal(blocked({ code: 2, stdout: '{"decision": "block"}' }), false);
  assert.equal(passed({ code: 0, stdout: '' }), true);
  assert.equal(passed({ code: 0, stdout: '{"decision": "block"}' }), false);
});

// #606, lens on PR #650: on a Windows node (Git Bash) install registers no fixed-pattern hook, so verify says
// so in one line and sends nobody to a session canary for a hook that is not there.
test('on a Windows node the prompt-hook items are one line, with no MANUAL step', () => {
  const env = { HOME: '/nonexistent-phw-verify-home', PATH: '/usr/bin:/bin' };
  const lines = render(promptHooks(env, 'win32'));
  assert.equal(lines.length, 1, lines.join('\n'));
  assert.match(lines[0], /^CHECK {3}prompt hooks {2}do not apply: .*Windows outside WSL \(#606, ADR-0055\).*\(evidence: none\)$/);
  assert.equal(exitCode(promptHooks(env, 'win32')), 0);
  // Control: elsewhere the item stays, with its MANUAL step.
  const posix = render(promptHooks(env, 'linux'));
  assert.deepEqual(posix.filter((l) => l.startsWith('CHECK')).map((l) => l.split(/ {2,}/)[1]), ['prompt hook claude']);
  assert.ok(posix.some((l) => l.startsWith('MANUAL  prompt hook claude')));
});
