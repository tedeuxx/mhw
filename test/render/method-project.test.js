// The project target of the working-method renderer (#576): --project=DIR renders DIR/.mhw/method/{agents,skills}
// into DIR's own .claude, before any user-level copy is removed. Every
// run is on throwaway directories: HOME and the project are under the OS temporary directory, so
// no real configuration is read or written.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { marker } from '../../src/render/method.js';
import { methodHome, sourceCopy, tempDir, read, filesUnder, STAMP } from '../helpers/method-home.js';

const AGENT = 'probe-project';
const SKILL = 'probe-project-skill';

/** A project with one agent (preloading a project skill and a user-level one) and one skill. */
function project(label = 'proj') {
  const dir = tempDir(label);
  const src = path.join(dir, '.mhw', 'method');
  fs.mkdirSync(path.join(src, 'agents'), { recursive: true });
  fs.mkdirSync(path.join(src, 'skills', SKILL), { recursive: true });
  fs.writeFileSync(path.join(src, 'skills', SKILL, 'SKILL.md'),
    '---\nname: ' + SKILL + '\ndescription: A project skill for the test. Use when the test asks.\nuser-invocable: false\n---\nSkill body.\n');
  fs.writeFileSync(path.join(src, 'agents', AGENT + '.md'),
    '---\nname: ' + AGENT + '\ndescription: A project agent for the test.\ntools: Read, Grep\nskills:\n  - ' + SKILL
    + '\n  - shell\n---\nAgent body.\n');
  return dir;
}

/** @param {string} dir */
const carriers = (dir) => ({
  claudeAgent: path.join(dir, '.claude', 'agents', AGENT + '.md'),
  claudeSkill: path.join(dir, '.claude', 'skills', SKILL, 'SKILL.md'),
});

test('one project source renders the Claude Code files of the project', () => {
  const h = methodHome();
  const dir = project();
  const r = h.run(['--mode=install', '--project=' + dir]);
  assert.equal(r.code, 0, r.out);
  for (const [k, f] of Object.entries(carriers(dir))) assert.ok(fs.existsSync(f), k + ' missing\n' + r.out);
  const c = carriers(dir);
  assert.match(read(c.claudeAgent), /^tools: Read, Grep$/m);
  assert.match(read(c.claudeAgent), /source: \.mhw\/method\/agents\/probe-project\.md/);
  assert.match(r.out, /PROJECT installed: 1 agents, 1 skills/);
  // The user level is rendered as before, beside it.
  assert.ok(fs.existsSync(h.p('.claude/agents/tech-lead.md')));
});

test('no project file names the home', () => {
  const h = methodHome();
  const dir = project();
  assert.equal(h.run(['--mode=install', '--project=' + dir]).code, 0);
  for (const f of filesUnder(dir)) {
    if (f.includes(path.sep + '.mhw' + path.sep)) continue;
    assert.ok(!read(f).includes(h.root), f + ' names the home directory');
  }
});

test('check reports the project carriers in sync, then the drift of one', () => {
  const h = methodHome();
  const dir = project();
  assert.equal(h.run(['--mode=install', '--project=' + dir]).code, 0);
  assert.equal(h.run(['--mode=check', '--project=' + dir]).code, 0);
  fs.appendFileSync(carriers(dir).claudeSkill, 'edited\n');
  const r = h.run(['--mode=check', '--project=' + dir]);
  assert.equal(r.code, 1);
  assert.match(r.out, new RegExp('DRIFT   ' + carriers(dir).claudeSkill.replaceAll(/[\\.]/g, '\\$&')));
});

test('a moved agent: the project copy is written before the user copy is removed', () => {
  const h = methodHome();
  const src = sourceCopy();
  assert.equal(h.run(['--mode=install', '--source=' + src]).code, 0);
  const user = h.p('.claude/agents/tech-lead.md');
  assert.ok(fs.existsSync(user));
  // tech-lead leaves method/ and arrives in the project source, in one run.
  const dir = project();
  fs.renameSync(path.join(src, 'agents', 'tech-lead.md'), path.join(dir, '.mhw', 'method', 'agents', 'tech-lead.md'));
  const r = h.run(['--mode=install', '--source=' + src, '--project=' + dir]);
  assert.equal(r.code, 0, r.out);
  const lines = r.stdout.split('\n');
  const wrote = lines.findIndex((l) => l.startsWith('WROTE') && l.includes(path.join(dir, '.claude', 'agents', 'tech-lead.md')));
  const removed = lines.findIndex((l) => l.startsWith('REMOVED') && l.includes(user));
  assert.ok(wrote >= 0 && removed >= 0, r.out);
  assert.ok(wrote < removed, 'the user copy was removed before the project copy was written\n' + r.out);
  assert.ok(!fs.existsSync(user));
});

test('a refused project file holds every user-level removal', () => {
  const h = methodHome();
  const src = sourceCopy();
  assert.equal(h.run(['--mode=install', '--source=' + src]).code, 0);
  const dir = project();
  fs.renameSync(path.join(src, 'agents', 'tech-lead.md'), path.join(dir, '.mhw', 'method', 'agents', 'tech-lead.md'));
  const inTheWay = path.join(dir, '.claude', 'agents', 'tech-lead.md');
  fs.mkdirSync(path.dirname(inTheWay), { recursive: true });
  fs.writeFileSync(inTheWay, 'hand-written\n');
  const r = h.run(['--mode=install', '--source=' + src, '--project=' + dir]);
  assert.equal(r.code, 3, r.out);
  assert.match(r.out, /REFUSE {2}.*tech-lead\.md/);
  assert.match(r.out, /HELD {4}.*tech-lead\.md/);
  assert.ok(fs.existsSync(h.p('.claude/agents/tech-lead.md')), 'the user copy was removed although the project copy is not in place');
  assert.equal(read(inTheWay), 'hand-written\n');
});

test('a project source the target cannot render writes nothing at either level', () => {
  for (const [label, edit, why] of /** @type {Array<[string, (src: string) => void, RegExp]>} */ ([
    ['commands', (src) => { fs.mkdirSync(path.join(src, 'commands')); fs.writeFileSync(path.join(src, 'commands', 'x.md'), 'x'); }, /\.mhw\/method\/commands\/: a command is a skill/],
    ['undeclared', (src) => { const f = path.join(src, 'skills', SKILL, 'SKILL.md'); fs.writeFileSync(f, read(f).replace('user-invocable: false\n', '')); },
      /\.mhw\/method\/skills\/probe-project-skill\/SKILL\.md: missing user-invocable/],
    ['scripts', (src) => fs.appendFileSync(path.join(src, 'skills', SKILL, 'SKILL.md'), '{{method-scripts}}/x/y.md\n'), /user-level method only/],
    ['preload', (src) => fs.writeFileSync(path.join(src, 'agents', AGENT + '.md'),
      '---\nname: ' + AGENT + '\ndescription: d\ntools: []\nskills:\n  - no-such-skill\n---\nb\n'), /preloads unknown skill no-such-skill/],
  ])) {
    const h = methodHome(label);
    const dir = project(label);
    edit(path.join(dir, '.mhw', 'method'));
    const r = h.run(['--mode=install', '--project=' + dir]);
    assert.equal(r.code, 2, label + '\n' + r.out);
    assert.match(r.out, why);
    assert.deepEqual(h.files(), [], label + ': the user level was written');
    assert.ok(!fs.existsSync(path.join(dir, '.claude')), label + ': the project was written');
  }
});

/** A home that is itself a valid project, so only the guard can refuse it. */
function homeWithSource() {
  const h = methodHome('guard');
  const src = path.join(h.root, '.mhw', 'method', 'agents');
  fs.mkdirSync(src, { recursive: true });
  fs.writeFileSync(path.join(src, AGENT + '.md'), '---\nname: ' + AGENT + '\ndescription: d\ntools: []\n---\nb\n');
  return h;
}

const POSIX = process.platform !== 'win32';

test('--project must be an existing directory, and never the home by any spelling', () => {
  const h = homeWithSource();
  const leaked = h.p('.claude/agents/' + AGENT + '.md');
  assert.equal(h.run(['--mode=install', '--project=' + path.join(h.root, 'nope')]).code, 2);
  for (const spelling of [h.root, h.root + path.sep, path.join(h.root, 'sub') + path.sep + '..']) {
    fs.mkdirSync(h.p('sub'), { recursive: true });
    const r = h.run(['--mode=install', '--project=' + spelling]);
    assert.equal(r.code, 2, spelling + '\n' + r.out);
    assert.match(r.out, /must not be the home directory or contain it/);
    assert.ok(!fs.existsSync(leaked), spelling + ': a project file landed in the user carriers');
  }
  // A directory that contains the home is refused too.
  assert.equal(h.run(['--mode=install', '--project=' + path.dirname(h.root)]).code, 2);
});

test('a link to the home, or a carrier linked out of the project, writes nothing', { skip: !POSIX }, () => {
  const h = homeWithSource();
  const leaked = h.p('.claude/agents/' + AGENT + '.md');
  const link = path.join(tempDir('link'), 'to-home');
  fs.symlinkSync(h.root, link);
  let r = h.run(['--mode=install', '--project=' + link]);
  assert.equal(r.code, 2, r.out);
  assert.ok(!fs.existsSync(leaked));

  const outside = tempDir('outside');
  const dir = project('out');
  fs.symlinkSync(outside, path.join(dir, '.claude'));
  r = h.run(['--mode=install', '--project=' + dir]);
  assert.equal(r.code, 2, r.out);
  assert.match(r.out, /resolves outside the project/);
  assert.deepEqual(filesUnder(outside), []);

  const dir2 = project('touser');
  fs.mkdirSync(h.p('.claude'), { recursive: true });
  fs.symlinkSync(h.p('.claude'), path.join(dir2, '.claude'));
  r = h.run(['--mode=install', '--project=' + dir2]);
  assert.equal(r.code, 2, r.out);
  assert.ok(!fs.existsSync(h.p('.claude/agents/' + AGENT + '.md')), 'a project agent landed in the user carriers');
  assert.ok(!fs.existsSync(h.p('.claude/skills/' + SKILL)), 'a project skill landed in the user carriers');
});

test('an agent that leaves the project source is removed from the project carriers', () => {
  const h = methodHome();
  const dir = project();
  assert.equal(h.run(['--mode=install', '--project=' + dir]).code, 0);
  fs.rmSync(path.join(dir, '.mhw', 'method', 'agents', AGENT + '.md'));
  let r = h.run(['--mode=check', '--project=' + dir]);
  assert.equal(r.code, 1);
  assert.match(r.out, /STALE {3}.*probe-project\.md: rendered by an earlier project source/);
  r = h.run(['--mode=install', '--project=' + dir]);
  assert.equal(r.code, 0, r.out);
  const c = carriers(dir);
  assert.ok(!fs.existsSync(c.claudeAgent));
  assert.match(r.out, new RegExp('REMOVED ' + c.claudeAgent.replaceAll(/[\\.]/g, '\\$&') + ' \\(no longer in'));
  assert.ok(fs.existsSync(c.claudeSkill), 'the skill still in the source was removed');
});

test('a rendered file linked out of the project is refused before anything is written', { skip: !POSIX }, () => {
  const h = methodHome();
  const dir = project('deep');
  const outside = tempDir('deep-out');
  fs.mkdirSync(path.join(dir, '.claude', 'skills'), { recursive: true });
  fs.symlinkSync(outside, path.join(dir, '.claude', 'skills', SKILL));
  const r = h.run(['--mode=install', '--project=' + dir]);
  assert.equal(r.code, 2, r.out);
  assert.match(r.out, /resolves outside the project/);
  assert.deepEqual(filesUnder(outside), []);
  assert.ok(!fs.existsSync(path.join(dir, '.claude', 'agents')), 'a project file was written');
  assert.deepEqual(h.files(), [], 'the user level was written');
});

test('uninstall --project through a carrier linked out of the project removes nothing', { skip: !POSIX }, () => {
  const h = methodHome();
  const dir = project('unlink');
  assert.equal(h.run(['--mode=install', '--project=' + dir]).code, 0);
  const outside = path.join(tempDir('unlink-out'), 'claude');
  fs.renameSync(path.join(dir, '.claude'), outside);
  fs.symlinkSync(outside, path.join(dir, '.claude'));
  const before = filesUnder(outside);
  const r = h.run(['--mode=uninstall', '--project=' + dir], { stamp: null, optIn: false });
  assert.equal(r.code, 2, r.out);
  assert.match(r.out, /resolves outside the project/);
  assert.deepEqual(filesUnder(outside), before);
});

test('uninstall --project removes the project files it rendered and nothing else', () => {
  const h = methodHome();
  const dir = project();
  assert.equal(h.run(['--mode=install', '--project=' + dir]).code, 0);
  const own = path.join(dir, '.claude', 'agents', 'hand.md');
  fs.writeFileSync(own, 'hand-written\n');
  const r = h.run(['--mode=uninstall', '--project=' + dir], { stamp: null, optIn: false });
  assert.equal(r.code, 0, r.out);
  for (const f of Object.values(carriers(dir))) assert.ok(!fs.existsSync(f), f);
  assert.equal(read(own), 'hand-written\n');
  assert.ok(fs.existsSync(path.join(dir, '.mhw', 'method', 'agents', AGENT + '.md')), 'the source was removed');
});

test('without --project the user-level output names no project', () => {
  const h = methodHome();
  const r = h.run(['--mode=install'], { stamp: STAMP });
  assert.equal(r.code, 0);
  assert.doesNotMatch(r.out, /PROJECT/);
});


// Criterion 3 of #576, across the steps a real move takes: the consumer lands its project copy while the method
// still ships the agent, then the method release drops it and the owner runs a plain install. After every step
// Claude Code has a copy it reads, so the agent stays dispatchable by name.
test('a moved agent stays dispatchable by name at every step of the move', () => {
  const h = methodHome();
  const src = sourceCopy();
  const dir = project();
  const user = h.p('.claude/agents/tech-lead.md');
  const proj = path.join(dir, '.claude', 'agents', 'tech-lead.md');
  // Step 0: the method ships the agent; only the user copy.
  assert.equal(h.run(['--mode=install', '--source=' + src]).code, 0);
  assert.ok(fs.existsSync(user), 'step 0');
  // Step 1: the consumer adds its own copy while the method still ships it; both copies exist.
  fs.copyFileSync(path.join(src, 'agents', 'tech-lead.md'), path.join(dir, '.mhw', 'method', 'agents', 'tech-lead.md'));
  let r = h.run(['--mode=install', '--source=' + src, '--project=' + dir]);
  assert.equal(r.code, 0, r.out);
  assert.ok(fs.existsSync(proj) && fs.existsSync(user), 'step 1\n' + r.out);
  // Step 2: the method release drops the agent; a plain install, with no --project.
  fs.rmSync(path.join(src, 'agents', 'tech-lead.md'));
  r = h.run(['--mode=install', '--source=' + src]);
  assert.equal(r.code, 0, r.out);
  assert.ok(!fs.existsSync(user), 'step 2: the user copy should go, the project copy serves');
  assert.ok(fs.existsSync(proj), 'step 2');
});

test('a command file the project target rendered is removed on install; one of the project stays', () => {
  const h = methodHome('cmd');
  const dir = project('cmd');
  const commands = path.join(dir, '.claude', 'commands');
  fs.mkdirSync(commands, { recursive: true });
  const old = path.join(commands, 'old.md');
  const user = path.join(commands, 'user-level.md');
  const mine = path.join(commands, 'mine.md');
  fs.writeFileSync(old, '---\n# ' + marker('.mhw/method/commands/old.md', STAMP) + '\ndescription: "d"\n---\nold\n');
  // A user-level method file copied into the project is not the project target's to remove.
  fs.writeFileSync(user, '---\n# ' + marker('method/commands/user-level.md', STAMP) + '\ndescription: "d"\n---\nx\n');
  fs.writeFileSync(mine, 'mine\n');
  const check = h.run(['--mode=check', '--project=' + dir]);
  assert.ok(check.out.includes('STALE   ' + old), check.out);
  const r = h.run(['--mode=install', '--project=' + dir]);
  assert.equal(r.code, 0, r.out);
  assert.ok(!fs.existsSync(old));
  assert.equal(read(mine), 'mine\n');
  assert.ok(fs.existsSync(user));
  assert.equal(h.run(['--mode=check', '--project=' + dir]).code, 0);
});
