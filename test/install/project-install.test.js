// mhw install --project=DIR (#576): the install command carries the method renderer's project target, so the
// order a moved agent needs (the project copy before the user copy is removed) holds when the owner runs the
// install, not only when the renderer is run by hand. End to end against a throwaway HOME, admin root and
// project (WORKSTATION_MANAGED_ROOT, so no sudo runs); no real configuration is read or written.
// POSIX only: the user-layer installer is macOS and Linux.
import '../helpers/isolate.js';
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { install } from '../../src/commands/install.js';
import { parse, main, projectOf } from '../../src/commands/lifecycle.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const POSIX = process.platform !== 'win32';
const skip = !POSIX && 'the user-layer installer is POSIX';
const BASE = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'mhw-576-')));
after(() => fs.rmSync(BASE, { recursive: true, force: true }));

const AGENT = 'probe-install';
const SKILL = 'probe-install-skill';

/** A throwaway machine with codex and kiro-cli stubs on PATH: install renders nothing for either, even there. @param {string} label */
function machine(label) {
  const dir = path.join(BASE, label);
  const m = { dir, home: path.join(dir, 'home'), root: path.join(dir, 'root'), bin: path.join(dir, 'bin'), tmp: path.join(dir, 'tmp'),
    proj: path.join(dir, 'proj') };
  for (const d of [m.home, m.root, m.bin, m.tmp, m.proj]) fs.mkdirSync(d, { recursive: true });
  fs.symlinkSync(process.execPath, path.join(m.bin, 'node'));
  for (const s of ['codex', 'kiro-cli']) fs.writeFileSync(path.join(m.bin, s), '#!/bin/sh\necho "' + s + ' 0.0.0-stub"\n', { mode: 0o755 });
  const src = path.join(m.proj, '.mhw', 'method');
  fs.mkdirSync(path.join(src, 'agents'), { recursive: true });
  fs.mkdirSync(path.join(src, 'skills', SKILL), { recursive: true });
  fs.writeFileSync(path.join(src, 'skills', SKILL, 'SKILL.md'),
    '---\nname: ' + SKILL + '\ndescription: A project skill for the test. Use when the test asks.\nuser-invocable: false\n---\nSkill body.\n');
  fs.writeFileSync(path.join(src, 'agents', AGENT + '.md'),
    '---\nname: ' + AGENT + '\ndescription: A project agent for the test.\ntools: Read\nskills:\n  - ' + SKILL + '\n---\nAgent body.\n');
  return m;
}

/** @param {ReturnType<typeof machine>} m */
const envOf = (m) => ({ PATH: m.bin + ':/usr/bin:/bin', HOME: m.home, TMPDIR: m.tmp, WORKSTATION_MANAGED_ROOT: m.root, LANG: 'C.UTF-8',
  TERM: 'dumb', NO_COLOR: '1', SHELL: '/bin/bash', WORKSTATION_OVERLAY: 'none' });

/** `./mhw <args>` in this checkout, no terminal. @param {string[]} args @param {Record<string, string>} env @param {string} cwd */
function mhw(args, env, cwd = BASE) {
  const r = spawnSync(process.execPath, [path.join(ROOT, 'mhw'), ...args], { cwd, env, encoding: 'utf8', timeout: 240000 });
  return { code: r.status, out: (r.stdout || '') + (r.stderr || '') };
}

/** The project carriers of the probe agent and skill. @param {string} proj */
const carriers = (proj) => [
  path.join(proj, '.claude', 'agents', AGENT + '.md'),
  path.join(proj, '.claude', 'skills', SKILL, 'SKILL.md'),
];

test('install-user --project renders the Claude Code carriers of the project alone, and opts in to the method', { skip }, () => {
  const m = machine('user');
  // No --method: naming a project is the opt-in, or the renderer would write neither level.
  const r = mhw(['install-user', '--managed-root=' + m.root, '--project=' + m.proj], envOf(m));
  assert.equal(r.code, 0, r.out);
  for (const f of carriers(m.proj)) assert.ok(fs.existsSync(f), f + ' missing\n' + r.out);
  for (const d of ['.codex', '.kiro', '.agents']) assert.ok(!fs.existsSync(path.join(m.proj, d)), d + ' in the project');
  assert.match(r.out, /PROJECT installed: 1 agents, 1 skills from \.mhw\/method\//);
  assert.ok(fs.existsSync(path.join(m.home, '.claude', 'agents', 'tech-lead.md')), 'the user-level method is rendered beside it');
  // Its check covers the project carriers: a hand edit there is drift.
  fs.appendFileSync(carriers(m.proj)[0], 'edited\n');
  const c = mhw(['install-user', '--check', '--managed-root=' + m.root, '--project=' + m.proj], envOf(m));
  assert.equal(c.code, 1, c.out);
  assert.match(c.out, new RegExp('DRIFT .*' + AGENT + '\\.md'));
});

test('install-user refuses --project with --uninstall, and removes nothing of the project', { skip }, () => {
  const m = machine('uninstall');
  assert.equal(mhw(['install-user', '--managed-root=' + m.root, '--project=' + m.proj], envOf(m)).code, 0);
  const r = mhw(['install-user', '--uninstall', '--managed-root=' + m.root, '--project=' + m.proj], envOf(m));
  assert.equal(r.code, 2, r.out);
  assert.match(r.out, /--project does not combine with --uninstall/);
  for (const f of carriers(m.proj)) assert.ok(fs.existsSync(f), f + ' was removed\n' + r.out);
  assert.ok(fs.existsSync(path.join(m.home, '.claude', 'agents', 'tech-lead.md')), 'nothing ran: the user layer is still there');
});

test('install-user resolves a relative --project against its working directory', { skip }, () => {
  const m = machine('relative');
  const r = mhw(['install-user', '--managed-root=' + m.root, '--project=proj'], envOf(m), m.dir);
  assert.equal(r.code, 0, r.out);
  assert.ok(fs.existsSync(carriers(m.proj)[0]), r.out);
});

test('mhw install takes --project for install only, and refuses a missing directory or --admin before anything runs', () => {
  const p = parse('install', ['--project=/x', '--yes']);
  assert.ok(!('err' in p) && p.project === '/x');
  for (const cmd of ['update', 'uninstall']) assert.ok('err' in parse(cmd, ['--project=/x']), cmd);
  /** @param {string[]} argv */
  const refused = (argv) => {
    let err = '';
    const code = main(argv, { HOME: path.join(BASE, 'no-home') }, { io: { out: () => {}, err: (t) => { err += t; }, tty: false }, cwd: BASE });
    return { code, err };
  };
  for (const arg of ['--project=', '--project=' + path.join(BASE, 'missing')]) {
    const r = refused(['install', '--yes', arg]);
    assert.equal(r.code, 2, arg);
    assert.match(r.err, /--project takes an existing directory/);
  }
  const r = refused(['install', '--yes', '--admin', '--project=' + BASE]);
  assert.equal(r.code, 2);
  assert.match(r.err, /--admin installs the admin layer only/);
  // A relative directory is made absolute against the working directory the command ran in.
  fs.mkdirSync(path.join(BASE, 'rel-proj'), { recursive: true });
  const q = parse('install', ['--project=rel-proj']);
  assert.ok(!('err' in q));
  assert.deepEqual(projectOf(q, BASE), { project: path.join(BASE, 'rel-proj') });
  const none = parse('install', []);
  assert.ok(!('err' in none));
  assert.deepEqual(projectOf(none, BASE), { project: '' }, 'no --project, no project');
});

test('mhw install hands --project to the user layer and to its check, and names the project in the plan', () => {
  /** @type {string[][]} */
  const calls = [];
  /** @type {import('../../src/lib/lifecycle.js').Runner} */
  const run = (_exe, args) => {
    calls.push(args);
    return [0, []];
  };
  let text = '';
  const io = { out: (/** @type {string} */ t) => { text += t; }, err: (/** @type {string} */ t) => { text += t; }, tty: false };
  const env = { HOME: path.join(BASE, 'plan-home'), WORKSTATION_MANAGED_ROOT: path.join(BASE, 'plan-root') };
  const proj = path.join(BASE, 'plan-proj');
  const code = install({ yes: true, noAdmin: true, project: proj }, env, io, { asking: false, run, root: ROOT, npx: false });
  assert.equal(code, 0, text);
  assert.ok(text.includes('Project ' + proj + ': render its own agents and skills'), text);
  assert.ok(text.includes('install the working method at user level, as --method does'), text);
  assert.match(text, /A Codex or Kiro file an earlier release rendered there, no longer supported, is removed: a copy is kept outside the project\. One you changed stays and is named, but only when this machine still has mhw's record of writing it; without that record it goes too, and your text is in the copy/);
  const user = calls.filter((a) => a.includes('install-user'));
  const installs = user.filter((a) => !a.includes('--check'));
  const checks = user.filter((a) => a.includes('--check'));
  assert.equal(installs.length, 1, JSON.stringify(user));
  assert.ok(installs[0].includes('--project=' + proj), JSON.stringify(installs[0]));
  // The last check is the one after the install; it checks the project carriers too.
  assert.ok(checks.at(-1)?.includes('--project=' + proj), JSON.stringify(checks));
});
