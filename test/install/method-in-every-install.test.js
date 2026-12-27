// #751: every install brings the working method. The plan says so before it asks, on a machine that has none of it, and
// names the plugin that carries a second copy; uninstall leaves none of it. Each run has its own
// throwaway HOME and admin root, and installs the user layer only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, SOURCE, methodHome, spawnPhw, tempDir } from '../helpers/method-home.js';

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
  return { home, phw: (/** @type {string[]} */ ...args) => spawnPhw(path.join(ROOT, 'bin', 'phw.js'), args, { cwd: home.root, env }) };
}

test('the plan names the method and what it brings, install writes it, and the next plan does not name it again', { skip }, () => {
  const { home, phw } = machine('plan');
  const NEW = '  - The working method, new on this machine: ' + AGENTS + ' agents and ' + SKILLS + ' skills for Claude Code, among the files above\n';
  const plan = phw('install', '--no-admin');
  assert.ok(plan.out.includes(NEW), plan.out);
  assert.doesNotMatch(plan.out, /plugin/);
  assert.ok(!fs.existsSync(home.p('.claude/agents')), 'without a terminal it only informs');
  // The line of the setup script phw documented up to 11.4.0, --method included: it installs, and exits 0.
  const old = phw('install', '--yes', '--method', '--no-admin');
  assert.equal(old.code, 0, old.out);
  assert.equal(old.out.split('--method').length, 2, 'named in one line only\n' + old.out);
  assert.equal(fs.readdirSync(home.p('.claude/agents')).length, AGENTS);
  assert.equal(fs.readdirSync(home.p('.claude/skills')).length, SKILLS);
  fs.appendFileSync(home.p('.claude/agents/tech-lead.md'), 'edited\n');
  const next = phw('install', '--no-admin');
  assert.match(next.out, /1 file\(s\) to write/, next.out);
  assert.ok(!next.out.includes('The working method, new on this machine'), next.out);
});

test('the plan names the plugin that carries the same method, and the command that turns it off, and install leaves it on', { skip }, () => {
  const { home, phw } = machine('plugin');
  fs.mkdirSync(home.p('.claude'));
  const settings = home.p('.claude/settings.json');
  fs.writeFileSync(settings, JSON.stringify({ enabledPlugins: { 'tadeumendonca-skills@tadeumendonca': true } }));
  const plan = phw('install', '--no-admin');
  assert.match(plan.out, / {2}- The tadeumendonca-skills plugin is on in Claude Code and carries the same method, .*phw does not turn it off: disable it with \/plugin in Claude Code$/m);
  assert.equal(phw('install', '--yes', '--no-admin').code, 0);
  assert.equal(JSON.parse(fs.readFileSync(settings, 'utf8')).enabledPlugins['tadeumendonca-skills@tadeumendonca'], true);
});

test('uninstall takes the method and the directories it was in, and nothing of the user\'s', { skip }, () => {
  const { home, phw } = machine('gone');
  fs.mkdirSync(home.p('.claude/skills/mine'), { recursive: true });
  fs.writeFileSync(home.p('.claude/skills/mine/SKILL.md'), 'mine\n');
  assert.equal(phw('install', '--yes', '--no-admin').code, 0);
  assert.ok(fs.existsSync(home.p(DATA + '/method/scripts')), 'control');
  const r = phw('uninstall', '--yes');
  assert.equal(r.code, 0, r.out);
  assert.ok(!fs.existsSync(home.p(DATA)), r.out);
  assert.ok(!fs.existsSync(home.p('.claude/agents')));
  assert.deepEqual(fs.readdirSync(home.p('.claude/skills')), ['mine']);
});

test('the plan names the profile it will apply, whatever the environment says, and how to choose none', { skip }, () => {
  const home = methodHome('profile');
  const env = { PATH: process.env.PATH || '', HOME: home.root, WORKSTATION_MANAGED_ROOT: tempDir('profile-admin') };
  /** @param {Record<string, string>} more */
  const line = (more) => {
    const p = spawnPhw(path.join(ROOT, 'bin', 'phw.js'), ['install', '--no-admin'], { cwd: home.root, env: { ...env, ...more } });
    assert.equal(p.out.split('  - Profile: ').length, 2, p.out);
    return p.out.split('  - Profile: ')[1].split('\n')[0];
  };
  const none = /For none: `WORKSTATION_OVERLAY=none \S*phw install`$/;
  // A new machine with nothing named: none, and how to name one.
  assert.match(line({}), /^none\. No profile is applied; to name one: `WORKSTATION_OVERLAY=DIR \S*phw install`.*`WORKSTATION_OVERLAY=repository`/);
  assert.match(line({ WORKSTATION_OVERLAY: 'repository' }), /^repository, which is overlay\/ of this copy of phw, its owner's own \(/);
  assert.match(line({ WORKSTATION_OVERLAY: 'repository' }), none);
  const own = fs.realpathSync(tempDir('own-profile'));
  assert.ok(line({ WORKSTATION_OVERLAY: own }).startsWith(own + ' ('));
  assert.match(line({ WORKSTATION_OVERLAY: own }), none);
  for (const value of ['', 'none']) assert.match(line({ WORKSTATION_OVERLAY: value }), /^none\. No profile is applied/);
});

test('uninstall says that the credential launcher stays, and which server still starts through it', { skip }, () => {
  const { home, phw } = machine('kept');
  assert.equal(phw('install', '--yes', '--no-admin').code, 0);
  const launcher = home.p(DATA + '/mcp-launch.mjs');
  const file = home.p('.claude.json');
  const doc = JSON.parse(fs.readFileSync(file, 'utf8'));
  doc.mcpServers = { ...doc.mcpServers, mine: { command: 'node', args: [launcher, '--secret', 'K=env:V', '--', 'srv'] } };
  fs.writeFileSync(file, JSON.stringify(doc));
  const r = phw('uninstall', '--yes');
  assert.equal(r.code, 0, r.out);
  assert.ok(fs.existsSync(launcher));
  assert.ok(r.out.includes('KEPT    ' + launcher + ' (the credential launcher; still started by mine in ' + file + '.'), r.out);
});
