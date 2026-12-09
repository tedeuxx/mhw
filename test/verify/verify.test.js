// mhw check --verify (#429; `mhw verify` until #596): in a throwaway HOME with the user layer installed, it
// prints one line per check of
// its fixed list, a MANUAL line for each item it cannot measure, and writes nothing in HOME. Codex is a
// stand-in (CI runners have no claude, codex or kiro): a node script that answers `execpolicy check --rules`
// from the rules file it is given and `debug prompt-input` from $CODEX_HOME/AGENTS.md, and that writes into
// $CODEX_HOME on every run, as codex 0.163.0 does (measured: tmp/arg0-macos), so a verify that pointed it at
// the real CODEX_HOME would change HOME. POSIX only: the user layer is macOS and Linux (#497).
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { throwawayHome, harnessStubs } from '../helpers/home.js';
import { CHECKS, MANUAL, render, exitCode, blockedBy, passed, FLOOR_PROBE, promptHooks } from '../../src/commands/verify.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const POSIX = process.platform !== 'win32';
const skip = !POSIX && 'the user layer is macOS and Linux';
const NAME = 'personal-multi-harness-workstation-configuration';
const h = throwawayHome('verify');
after(() => h.cleanup());

// The stand-in codex. It writes into $CODEX_HOME first, like the real one.
const STUB = `#!${process.execPath}
const fs = require('node:fs');
const path = require('node:path');
const ch = process.env.CODEX_HOME;
fs.mkdirSync(path.join(ch, 'tmp'), { recursive: true });
fs.writeFileSync(path.join(ch, 'tmp', 'arg0'), String(process.pid));
const a = process.argv.slice(2);
if (a[0] === 'execpolicy' && a[1] === 'check' && a[2] === '--rules') {
  const words = a.slice(4);
  const rules = fs.readFileSync(path.resolve(a[3]), 'utf8');
  let forbidden = process.env.STUB_FORBID_ALL === '1';
  for (const m of rules.matchAll(/^prefix_rule\\(pattern=\\[([^\\]]*)\\], decision="forbidden"\\)$/gm)) {
    const p = JSON.parse('[' + m[1] + ']');
    if (p.every((w, i) => words[i] === w)) forbidden = true;
  }
  process.stdout.write(forbidden ? JSON.stringify({ matchedRules: [{}], decision: 'forbidden' }) : JSON.stringify({ matchedRules: [] }));
  process.stdout.write('\\n');
} else if (a[0] === 'debug' && a[1] === 'prompt-input') {
  const p = path.join(ch, 'AGENTS.md');
  process.stdout.write(JSON.stringify([{ role: 'user', text: fs.existsSync(p) && process.env.STUB_DROP_AGENTS !== '1' ? fs.readFileSync(p, 'utf8') : '' }]) + '\\n');
} else {
  process.exit(2);
}
`;

const stubDir = path.join(h.dir, 'stub-bin');
fs.mkdirSync(stubDir);
fs.writeFileSync(path.join(stubDir, 'codex'), STUB, { mode: 0o755 });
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
function mhw(args, extra = {}) {
  const env = { ...h.env, PATH: BASE_PATH, SHELL: '/bin/zsh', LANG: 'C', MHW_NODE: process.execPath, WORKSTATION_OVERLAY: 'none', ...extra };
  const p = spawnSync(process.execPath, [path.join(ROOT, 'bin', 'mhw.js'), ...args], { env, encoding: 'utf8', timeout: 180000 });
  return { code: p.status, out: p.stdout, err: p.stderr };
}

/** The CHECK line of one item. @param {string} out @param {string} item */
const checkLine = (out, item) => out.split('\n').find((l) => l.startsWith('CHECK   ' + item + ' ')) || '';
/** @param {string} out @param {string} item */
const manualLine = (out, item) => out.split('\n').find((l) => l.startsWith('MANUAL  ' + item + ' ')) || '';

let installed = false;
function installOnce() {
  if (installed) return;
  // Codex and Kiro present for the install (#580: it configures only the harnesses it finds); verify then runs
  // on its own PATH, with or without its codex stub.
  const r = mhw(['install-user', '--managed-root=' + h.root], { PATH: harnessStubs(path.join(h.dir, 'harness-bin')) + ':' + BASE_PATH });
  assert.equal(r.code, 0, r.out + r.err);
  installed = true;
}

test('after an install: one line per check, codex measured to loaded, the rest manual, and HOME unchanged', { skip }, () => {
  installOnce();
  const before = snapshot(h.home);
  const r = mhw(['check', '--verify'], { PATH: stubDir + ':' + BASE_PATH });
  const after = snapshot(h.home);
  assert.deepEqual(after, before, 'verify changed HOME');
  assert.equal(r.code, 0, r.out + r.err);
  const checks = r.out.split('\n').filter((l) => l.startsWith('CHECK   '));
  assert.deepEqual(checks.map((l) => l.slice(8).split('  ')[0].trim()), [...CHECKS], 'one line per check, in order');
  assert.match(checkLine(r.out, 'user layer'), /ok: matches .*\(evidence: installed\)$/);
  assert.match(checkLine(r.out, 'brief codex'), /ok: .*\(evidence: loaded\)$/);
  assert.match(checkLine(r.out, 'deny floor codex'), /ok: .*\(evidence: loaded\)$/);
  for (const harness of ['claude', 'codex', 'kiro']) {
    assert.match(checkLine(r.out, 'prompt hook ' + harness), /ok: the installed command blocks .*\(evidence: installed\)$/, harness);
    assert.ok(manualLine(r.out, 'prompt hook ' + harness), harness + ': the session canary step');
  }
  for (const item of ['brief claude', 'brief kiro', 'deny floor claude', 'deny floor kiro']) {
    assert.match(checkLine(r.out, item), /not measured here: .*\(evidence: installed\)$/, item);
    assert.equal(manualLine(r.out, item).slice(8 + item.length).trim(), MANUAL[/** @type {keyof typeof MANUAL} */ (item)]);
  }
  // Loaded items carry no manual step; and the synthetic credential is never printed.
  assert.equal(manualLine(r.out, 'brief codex'), '');
  assert.equal(manualLine(r.out, 'deny floor codex'), '');
  assert.doesNotMatch(r.out + r.err, /ghp_[A-Za-z0-9]{36}/);
});

test('not measured: without codex on PATH nothing rises to loaded, and each codex item prints its manual step', { skip }, () => {
  installOnce();
  const before = snapshot(h.home);
  const r = mhw(['check', '--verify']);
  assert.deepEqual(snapshot(h.home), before, 'verify changed HOME');
  assert.equal(r.code, 0, r.out + r.err);
  assert.doesNotMatch(r.out, /evidence: loaded/);
  for (const item of ['brief codex', 'deny floor codex']) {
    assert.match(checkLine(r.out, item), /not measured: codex not on PATH \(evidence: installed\)$/, item);
    assert.ok(manualLine(r.out, item), item + ': its manual step');
  }
});

test('not measured: a codex that forbids everything fails the calibration and stays below loaded', { skip }, () => {
  installOnce();
  const r = mhw(['check', '--verify'], { PATH: stubDir + ':' + BASE_PATH, STUB_FORBID_ALL: '1' });
  assert.match(checkLine(r.out, 'deny floor codex'), /not measured: the calibration with an empty rules file was forbidden \(evidence: installed\)$/);
  assert.ok(manualLine(r.out, 'deny floor codex'));
});

test('a codex that does not forbid the probe, and a prompt hook that blocks nothing, fail the run', { skip }, () => {
  installOnce();
  const rules = path.join(h.home, '.codex', 'rules', 'workstation-deny-floor.rules');
  const settingsPath = path.join(h.home, '.claude', 'settings.json');
  const keepRules = fs.readFileSync(rules);
  const keepSettings = fs.readFileSync(settingsPath);
  try {
    fs.writeFileSync(rules, keepRules.toString('utf8').split('\n').filter((l) => !l.includes('["sudo"]')).join('\n'));
    // The Claude Code prompt hook now runs a pattern-check.js that prints nothing.
    const fake = path.join(h.dir, 'fake', 'pattern-check.js');
    fs.mkdirSync(path.dirname(fake), { recursive: true });
    fs.writeFileSync(fake, 'process.stdin.resume();\n');
    const real = path.join(h.home, '.local', 'share', NAME, 'pattern-check', 'src', 'hooks', 'pattern-check.js');
    fs.writeFileSync(settingsPath, keepSettings.toString('utf8').split(real).join(fake));
    const r = mhw(['check', '--verify'], { PATH: stubDir + ':' + BASE_PATH });
    assert.equal(r.code, 1, r.out);
    assert.match(checkLine(r.out, 'deny floor codex'), /FAIL: codex execpolicy does not forbid `sudo -n true`.*\(evidence: none\)$/);
    assert.match(checkLine(r.out, 'prompt hook claude'), /FAIL: the installed command did not block a test credential \(evidence: none\)$/);
    assert.match(checkLine(r.out, 'prompt hook codex'), /ok: /, 'the control harness still passes');
  } finally {
    fs.writeFileSync(rules, keepRules);
    fs.writeFileSync(settingsPath, keepSettings);
  }
});

test('a codex whose prompt input lacks the installed brief fails the brief check', { skip }, () => {
  installOnce();
  const r = mhw(['check', '--verify'], { PATH: stubDir + ':' + BASE_PATH, STUB_DROP_AGENTS: '1' });
  assert.equal(r.code, 1, r.out);
  assert.match(checkLine(r.out, 'brief codex'), /FAIL: codex debug prompt-input does not include the installed AGENTS\.md \(evidence: installed\)$/);
  assert.ok(manualLine(r.out, 'brief codex'));
});

test('check --verify takes --overlay only; the word verify is refused with the route (#596)', { skip }, () => {
  const r = mhw(['check', '--verify', '--now']);
  assert.equal(r.code, 2);
  assert.equal(r.err, 'mhw: unknown argument for check: --now\n');
  for (const extra of ['--prerequisites', '--project=.']) {
    const c = mhw(['check', '--verify', extra]);
    assert.equal(c.code, 2, extra);
    assert.equal(c.err, 'mhw: check --verify takes --overlay only\n', extra);
    assert.equal(c.out, '', extra + ': nothing ran');
  }
  const o = mhw(['check', '--verify', '--overlay=' + path.join(h.dir, 'no-such-dir')]);
  assert.equal(o.code, 2);
  assert.match(o.err, /--overlay takes/);
  // `mhw verify` (#429) left the CLI at #596: refused by name, nothing measured.
  for (const args of [['verify'], ['verify', '--overlay=none']]) {
    const v = mhw(args);
    assert.equal(v.code, 2, args.join(' '));
    assert.equal(v.err, 'mhw: verify is now an option of check (#596): run `mhw check --verify`\n');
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

test('the hook protocols: Kiro blocks by exit 2; Claude Code and Codex by decision block at exit 0', () => {
  assert.equal(blockedBy('kiro', { code: 2, stdout: '' }), true);
  assert.equal(blockedBy('kiro', { code: 0, stdout: '{"decision": "block"}' }), false);
  assert.equal(blockedBy('claude', { code: 0, stdout: '{"decision": "block", "reason": "x"}' }), true);
  assert.equal(blockedBy('claude', { code: 0, stdout: '{"systemMessage": "x"}' }), false);
  assert.equal(blockedBy('codex', { code: 2, stdout: '{"decision": "block"}' }), false);
  assert.equal(passed({ code: 0, stdout: '' }), true);
  assert.equal(passed({ code: 0, stdout: '{"decision": "block"}' }), false);
});

test('the deny-floor probe is a floor entry of this copy', () => {
  const conf = fs.readFileSync(path.join(ROOT, 'global', 'deny-floor.conf'), 'utf8').replace(/\r\n?/g, '\n');
  assert.ok(conf.split('\n').includes('cmd ' + FLOOR_PROBE[0]), 'global/deny-floor.conf carries `cmd sudo`');
});

// #606, lens on PR #650: on a Windows node (Git Bash) install registers no fixed-pattern hook, so verify says
// so in one line and sends nobody to /hooks or a session canary for a hook that is not there.
test('on a Windows node the prompt-hook items are one line, with no MANUAL step', () => {
  const env = { HOME: '/nonexistent-mhw-verify-home', PATH: '/usr/bin:/bin' };
  const lines = render(promptHooks(env, 'win32'));
  assert.equal(lines.length, 1, lines.join('\n'));
  assert.match(lines[0], /^CHECK {3}prompt hooks {2}do not apply: .*Windows outside WSL \(#606, ADR-0055\).*\(evidence: none\)$/);
  assert.equal(exitCode(promptHooks(env, 'win32')), 0);
  // Control: elsewhere the three items stay, each with its MANUAL step (/hooks included for Codex).
  const posix = render(promptHooks(env, 'linux'));
  assert.deepEqual(posix.filter((l) => l.startsWith('CHECK')).map((l) => l.split(/ {2,}/)[1]), ['prompt hook claude', 'prompt hook codex', 'prompt hook kiro']);
  assert.ok(posix.some((l) => l.startsWith('MANUAL') && l.includes('/hooks')));
});
