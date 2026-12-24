// #751: every install brings the working method. The plan says so before it asks, on a machine that has none of it, and
// names the plugin that carries a second copy; uninstall leaves none of it. Each run has its own
// throwaway HOME and admin root, and installs the user layer only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, SOURCE, methodHome, spawnMhw, tempDir } from '../helpers/method-home.js';

const skip = process.platform === 'win32' && 'the user layer is POSIX';
const AGENTS = fs.readdirSync(path.join(SOURCE, 'agents')).filter((f) => f.endsWith('.md')).length;
const SKILLS = fs.readdirSync(path.join(SOURCE, 'skills')).length;
const DATA = '.local/share/personal-multi-harness-workstation-configuration';

/** @param {string} label */
function machine(label) {
  const home = methodHome(label);
  const prerequisites = path.join(tempDir(label + '-pre'), 'none.json');
  fs.writeFileSync(prerequisites, '{"items": []}\n');
  const env = { PATH: process.env.PATH || '', HOME: home.root, WORKSTATION_MANAGED_ROOT: tempDir(label + '-admin'), WORKSTATION_OVERLAY: 'none', WORKSTATION_PREREQUISITES: prerequisites };
  return { home, mhw: (/** @type {string[]} */ ...args) => spawnMhw(path.join(ROOT, 'bin', 'mhw.js'), args, { cwd: home.root, env }) };
}

test('the plan names the method and what it brings, install writes it, and the next plan does not name it again', { skip }, () => {
  const { home, mhw } = machine('plan');
  const NEW = '  - The working method, new on this machine: ' + AGENTS + ' agents and ' + SKILLS + ' skills for Claude Code, among the files above\n';
  const plan = mhw('install', '--no-admin');
  assert.ok(plan.out.includes(NEW), plan.out);
  assert.doesNotMatch(plan.out, /plugin/);
  assert.ok(!fs.existsSync(home.p('.claude/agents')), 'without a terminal it only informs');
  // The line of the setup script mhw documented up to 11.4.0, --method included: it installs, and exits 0.
  const old = mhw('install', '--yes', '--method', '--no-admin');
  assert.equal(old.code, 0, old.out);
  assert.equal(old.out.split('--method').length, 2, 'named in one line only\n' + old.out);
  assert.equal(fs.readdirSync(home.p('.claude/agents')).length, AGENTS);
  assert.equal(fs.readdirSync(home.p('.claude/skills')).length, SKILLS);
  fs.appendFileSync(home.p('.claude/agents/tech-lead.md'), 'edited\n');
  const next = mhw('install', '--no-admin');
  assert.match(next.out, /1 file\(s\) to write/, next.out);
  assert.ok(!next.out.includes('The working method, new on this machine'), next.out);
});

test('the plan names the plugin that carries the same method, and the command that turns it off, and install leaves it on', { skip }, () => {
  const { home, mhw } = machine('plugin');
  fs.mkdirSync(home.p('.claude'));
  const settings = home.p('.claude/settings.json');
  fs.writeFileSync(settings, JSON.stringify({ enabledPlugins: { 'tadeumendonca-skills@tadeumendonca': true } }));
  const plan = mhw('install', '--no-admin');
  assert.match(plan.out, / {2}- The tadeumendonca-skills plugin is on in Claude Code and carries the same method, .*mhw does not turn it off: disable it with \/plugin in Claude Code$/m);
  assert.equal(mhw('install', '--yes', '--no-admin').code, 0);
  assert.equal(JSON.parse(fs.readFileSync(settings, 'utf8')).enabledPlugins['tadeumendonca-skills@tadeumendonca'], true);
});

test('uninstall takes the method and the directories it was in, and nothing of the user\'s', { skip }, () => {
  const { home, mhw } = machine('gone');
  fs.mkdirSync(home.p('.claude/skills/mine'), { recursive: true });
  fs.writeFileSync(home.p('.claude/skills/mine/SKILL.md'), 'mine\n');
  assert.equal(mhw('install', '--yes', '--no-admin').code, 0);
  assert.ok(fs.existsSync(home.p(DATA + '/method/scripts')), 'control');
  const r = mhw('uninstall', '--yes');
  assert.equal(r.code, 0, r.out);
  assert.ok(!fs.existsSync(home.p(DATA)), r.out);
  assert.ok(!fs.existsSync(home.p('.claude/agents')));
  assert.deepEqual(fs.readdirSync(home.p('.claude/skills')), ['mine']);
});
