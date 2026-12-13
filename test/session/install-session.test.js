// mhw install records the default session mode and the container runtime in the local overlay, installs the session
// launcher as a file (not an mhw subcommand), and mhw uninstall removes both (#620, ADR-0067). Throwaway HOMEs,
// overlays and admin roots only (WORKSTATION_MANAGED_ROOT, so no sudo ever runs); the questions are answered
// by an injected key reader, never a real terminal.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { throwawayHome, harnessPath, which } from '../helpers/home.js';
import { install, sessionPlan, askSession, launcherPath } from '../../src/commands/install.js';
import { uninstall } from '../../src/commands/uninstall.js';
import { COMMANDS } from '../../src/cli.js';
import { SESSION_FILE, recordDir } from '../../src/session/record.js';
import { SESSION_FILES } from '../../src/commands/install-user.js';
import { report } from '../../src/lib/prerequisites.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const POSIX = process.platform !== 'win32';
const JQ = !!which('jq');
const cleanups = /** @type {Array<() => void>} */ ([]);
after(() => cleanups.forEach((c) => c()));

/** A throwaway HOME, admin root and overlay. @param {string} label */
function box(label) {
  const h = throwawayHome(label);
  cleanups.push(h.cleanup);
  const overlay = path.join(h.dir, 'overlay');
  fs.mkdirSync(overlay);
  const env = { PATH: harnessPath(), HOME: h.home, TMPDIR: path.join(h.dir, 'tmp'), WORKSTATION_MANAGED_ROOT: h.root, SHELL: '/bin/sh',
    LANG: 'C.UTF-8', WORKSTATION_OVERLAY: overlay, MHW_NODE: process.execPath, MHW_CMD: './mhw' };
  return { ...h, overlay, env, file: path.join(recordDir(env), SESSION_FILE) };
}

function sink() {
  const s = { text: '', io: /** @type {import('../../src/lib/lifecycle.js').Io} */ ({ out: (t) => { s.text += t; }, err: (t) => { s.text += t; }, tty: false }) };
  return s;
}

/** A key reader answering from a list, recording each prompt. @param {string} keys */
function keys(keys) {
  const asked = /** @type {string[]} */ ([]);
  let i = 0;
  return { asked, key: (/** @type {string} */ prompt) => { asked.push(prompt); return keys.charCodeAt(i++); } };
}

/** @param {string} file */
const json = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

test('the questions: h/c, then p/d/o/n; container with no runtime keeps host', () => {
  const ask = (/** @type {string} */ k) => askSession({}, sink().io, keys(k).key);
  assert.deepEqual(ask('cp'), { session_mode: 'container', container_runtime: 'podman' });
  assert.deepEqual(ask('hd'), { session_mode: 'host', container_runtime: 'docker' });
  assert.deepEqual(ask('Co'), { session_mode: 'container', container_runtime: 'other' });
  assert.deepEqual(ask('cn'), { session_mode: 'host', container_runtime: 'none' });
  assert.deepEqual(ask('\r\r'), { session_mode: 'host', container_runtime: 'none' });
});

test('a non-interactive install records host; an interactive one records the answers; uninstall removes the record', { skip: (!POSIX || !JQ) && 'POSIX sh and jq' }, () => {
  // Non-interactive (--yes, no terminal): host, today's behaviour, and the launcher is placed.
  const b = box('session-yes');
  assert.match(sessionPlan(b.env).line, /^Session mode: record the default/);
  const s = sink();
  assert.equal(install({ yes: true, noAdmin: true }, b.env, s.io, { asking: false }), 0, s.text);
  assert.deepEqual(json(b.file), { session_mode: 'host', container_runtime: 'none' });
  assert.match(s.text, /^Session mode: host, container runtime: none \(recorded in /m);
  const launcher = launcherPath(b.env);
  assert.ok(fs.existsSync(launcher), 'install places the launcher');
  for (const [, name] of SESSION_FILES) assert.ok(fs.existsSync(path.join(path.dirname(launcher), name)), name);
  // The record is in the data directory, not in the overlay a command was given: an npm update keeps it.
  assert.ok(b.file.startsWith(b.home + '/.local/share/'), b.file);
  assert.ok(!fs.existsSync(path.join(b.overlay, SESSION_FILE)));
  // The installed launcher reads it, and starts nothing in a dry run.
  const dry = spawnSync(process.execPath, [launcher, '--dry-run'], { encoding: 'utf8', env: { PATH: path.join(b.dir, 'tmp'), HOME: b.home } });
  assert.equal(dry.status, 2, 'host default, and no claude on this PATH: ' + dry.stderr); // nothing on this PATH
  assert.match(dry.stderr, /claude is not on PATH/);
  // A second non-interactive install keeps the record and asks nothing.
  assert.equal(sessionPlan(b.env).line, '');
  // Interactive: the two questions, after the one confirmation.
  const b2 = box('session-ask');
  const k = keys('cd');
  const s2 = sink();
  assert.equal(install({ noAdmin: true }, b2.env, s2.io, { asking: true, confirm: () => true, key: k.key }), 0, s2.text);
  assert.equal(k.asked.length, 2);
  assert.deepEqual(json(b2.file), { session_mode: 'container', container_runtime: 'docker' });
  // A stage a killed container session left (#621, ADR-0069) goes with the launcher; the login volumes are left.
  const stage = path.join(path.dirname(launcherPath(b2.env)), 'firewall', 'mhw-session-9', 'codex');
  fs.mkdirSync(stage, { recursive: true });
  fs.writeFileSync(path.join(stage, 'requirements.toml'), '# managed\n');
  // Uninstall removes the record (both keys) and the launcher.
  const u = sink();
  assert.equal(uninstall({ yes: true }, b2.env, u.io, { asking: false, npm: false }), 0, u.text);
  assert.ok(!fs.existsSync(b2.file), 'the record is gone');
  assert.ok(!fs.existsSync(path.dirname(b2.file)), 'and its empty local overlay');
  assert.ok(!fs.existsSync(launcherPath(b2.env)), 'the launcher is gone');
  assert.ok(!fs.existsSync(path.dirname(launcherPath(b2.env))), 'and the session directory, its leftover stage included');
  assert.match(u.text, /Removed the session mode record/);
});

test('a scripted install answers through MHW_SESSION_MODE and MHW_CONTAINER_RUNTIME; a bad answer is refused before anything runs', { skip: (!POSIX || !JQ) && 'POSIX sh and jq' }, () => {
  const b = box('session-env');
  const env = { ...b.env, MHW_SESSION_MODE: 'container', MHW_CONTAINER_RUNTIME: 'podman' };
  const s = sink();
  assert.equal(install({ yes: true, noAdmin: true }, env, s.io, { asking: false }), 0, s.text);
  assert.deepEqual(json(b.file), { session_mode: 'container', container_runtime: 'podman' });
  const bad = sink();
  assert.equal(install({ yes: true, noAdmin: true }, { ...b.env, MHW_SESSION_MODE: 'cloud' }, bad.io, { asking: false, run: () => { throw new Error('ran'); } }), 2);
  assert.match(bad.text, /MHW_SESSION_MODE/);
});

test('--overlay=none still plans the record: it is not part of the overlay profile', () => {
  const b = box('session-none');
  assert.equal(sessionPlan({ ...b.env, WORKSTATION_OVERLAY: 'none' }).file, b.file);
});

test('the launcher is not an mhw subcommand: the help names no session command', () => {
  const words = [...COMMANDS.public, ...COMMANDS.internal];
  assert.ok(!words.some((w) => /session|launch/.test(w)), words.join(' '));
  const help = spawnSync(process.execPath, [path.join(ROOT, 'bin', 'mhw.js'), '--help'], { encoding: 'utf8' });
  assert.equal(help.status, 0);
  assert.doesNotMatch(help.stdout, /mhw (session|launch)\b/);
  const unknown = spawnSync(process.execPath, [path.join(ROOT, 'bin', 'mhw.js'), 'session'], { encoding: 'utf8' });
  assert.equal(unknown.status, 2);
  assert.match(unknown.stderr, /unknown subcommand session/);
});

test('mhw check --prerequisites reports the chosen runtime from the record', { skip: !POSIX && 'POSIX shims' }, () => {
  const b = box('session-prereq');
  const bin = path.join(b.dir, 'bin');
  fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, 'podman'), '#!/bin/sh\necho "podman version 5.7.1"\n', { mode: 0o755 });
  const decl = path.join(b.dir, 'decl.json');
  const full = json(path.join(ROOT, 'global', 'prerequisites.json'));
  fs.writeFileSync(decl, JSON.stringify({ lanes: full.lanes, items: full.items.filter((/** @type {any} */ i) => i.id === 'container-runtime') }));
  const env = { HOME: b.home, PATH: bin, WORKSTATION_OVERLAY: b.overlay, WORKSTATION_PREREQUISITES: decl };
  const line = () => report(env)[1].find((l) => l.includes('container-runtime')) || '';
  assert.match(line(), /session mode not recorded/);
  fs.mkdirSync(path.dirname(b.file), { recursive: true });
  fs.writeFileSync(b.file, JSON.stringify({ session_mode: 'container', container_runtime: 'podman' }));
  assert.match(line(), /^OK +container-runtime \[optional\]: .*session mode container, chosen runtime podman$/);
  fs.writeFileSync(b.file, JSON.stringify({ session_mode: 'container', container_runtime: 'docker' }));
  assert.match(line(), /^DRIFT +container-runtime .*chosen runtime docker \(not on PATH\)/);
  fs.writeFileSync(b.file, JSON.stringify({ session_mode: 'container', container_runtime: 'other' }));
  assert.match(line(), /chosen runtime other \(unsupported: mhw maps podman and docker\)/);
  // Through the command itself, in the throwaway home.
  fs.writeFileSync(b.file, JSON.stringify({ session_mode: 'host', container_runtime: 'podman' }));
  const p = spawnSync(process.execPath, [path.join(ROOT, 'bin', 'mhw.js'), 'check', '--prerequisites'], { encoding: 'utf8', env: { ...env, PATH: bin + ':' + path.dirname(process.execPath) } });
  assert.match(p.stdout, /container-runtime \[optional\]: .*session mode host, chosen runtime podman/, p.stdout + p.stderr);
  assert.doesNotMatch(fs.readFileSync(path.join(ROOT, 'global', 'prerequisites.json'), 'utf8'), /container mode is not built/);
});
