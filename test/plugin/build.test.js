// The generated plugin (plugins/phw/) against its sources, and its hooks run the way Claude Code runs them.
import '../helpers/isolate.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT, OUT, HOOK_TEXT_MAX, LEFT_OUT, SKILLS_LEFT_OUT, FIRST, briefs, drift, profileTexts, render, sections } from '../../src/plugin/build.js';

const PLUGIN = path.join(ROOT, OUT);
const POSIX = process.platform !== 'win32';
const read = (/** @type {string} */ f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const hooks = JSON.parse(/** @type {string} */ (render().get('hooks/hooks.json'))).hooks;

/** Runs every hook command of an event in turn. @param {string} event @param {object} payload @param {Record<string, string>} [env] */
function fire(event, payload, env = {}) {
  return hooks[event].flatMap((/** @type {any} */ g) => g.hooks).map((/** @type {any} */ h) => spawnSync('/bin/sh', ['-c', h.command], {
    input: JSON.stringify(payload), encoding: 'utf8', cwd: os.tmpdir(),
    env: { PATH: path.dirname(process.execPath) + ':/usr/bin:/bin', HOME: os.tmpdir(), CLAUDE_PLUGIN_ROOT: PLUGIN, ...env },
  }));
}

test('plugins/phw is what its sources give', () => {
  assert.deepEqual(drift(), [], 'run: node src/plugin/build.js');
});

test('no description has an angle bracket: claude.ai refuses the upload', () => {
  const described = [...render()].filter(([f]) => /^(skills|agents)\/.*\.md$/.test(f) || f === '.claude-plugin/plugin.json');
  assert.ok(described.length > 40);
  for (const [f, text] of described) {
    const line = /^ *"?description"?:.*$/m.exec(text);
    assert.ok(line, f);
    assert.doesNotMatch(line[0], /[<>]/, f);
  }
});

test('the two brief texts hold every section that is not left out, once, under the limit', () => {
  const texts = briefs(read);
  const both = texts.join('\n');
  for (const [title, body] of sections(read('global/AGENTS.md'))) {
    assert.equal(both.split(body).length - 1, LEFT_OUT.includes(title) ? 0 : 1, title);
  }
  for (const title of FIRST) assert.ok(texts[0].includes('## ' + title), title);
  for (const t of texts) assert.ok(t.length <= HOOK_TEXT_MAX);
});

test('a brief text over the limit stops the build', () => {
  assert.throws(() => briefs((f) => (f === 'src/plugin/preamble.md' ? 'x'.repeat(HOOK_TEXT_MAX) : read(f))), /limit/);
});

test('session start and subagent start give their texts', { skip: !POSIX && 'POSIX' }, () => {
  const texts = briefs(read);
  assert.deepEqual(fire('SessionStart', { cwd: os.tmpdir() }).map((/** @type {any} */ r) => JSON.parse(r.stdout).hookSpecificOutput), [
    { hookEventName: 'SessionStart', additionalContext: texts[0] }, { hookEventName: 'SessionStart', additionalContext: texts[1] },
    { hookEventName: 'SessionStart', additionalContext: 'phw plugin protections in this session are full: Node.js ' + process.version
      + " runs the checks. The hooks can see the session's working directory." }]);
  assert.equal(JSON.parse(fire('SubagentStart', {})[0].stdout).hookSpecificOutput.additionalContext, texts[0]);
});

test('a denied command is refused and an ordinary one passes', { skip: !POSIX && 'POSIX' }, () => {
  const call = (/** @type {string} */ command) => fire('PreToolUse', { tool_name: 'Bash', tool_input: { command }, cwd: os.tmpdir() });
  const [guard] = call('sudo id');
  assert.equal(JSON.parse(guard.stdout).hookSpecificOutput.permissionDecision, 'deny');
  for (const r of call('ls')) assert.deepEqual([r.status, r.stdout, r.stderr], [0, '', '']);
});

test('a check that fails stops the call: Claude Code lets one through when its hook crashes or runs out of time, unless told to block', { skip: !POSIX && 'POSIX' }, () => {
  const before = hooks.PreToolUse.flatMap((/** @type {any} */ g) => g.hooks);
  assert.equal(before.length, 2);
  for (const h of before) assert.equal(h.onFailure, 'block', h.command);
  for (const check of ['guard', 'push']) {
    const r = spawnSync('/bin/sh', [path.join(PLUGIN, 'scripts/run.sh'), check], { input: 'not json', encoding: 'utf8', env: { PATH: path.dirname(process.execPath) + ':/usr/bin:/bin', HOME: os.tmpdir() } });
    assert.equal(r.status, 2, check);
    assert.match(r.stderr, /NOT run/, check);
  }
});

test('the prompt check stops a credential, and lets an e-mail address through', { skip: !POSIX && 'POSIX' }, () => {
  const key = 'AKIA' + 'Q'.repeat(16);
  const [blocked] = fire('UserPromptSubmit', { prompt: 'use ' + key });
  assert.equal(JSON.parse(blocked.stdout).decision, 'block');
  assert.ok(!blocked.stdout.includes(key));
  const [passed] = fire('UserPromptSubmit', { prompt: 'write to someone' + '@' + 'acme' + '.com.br' });
  assert.deepEqual([passed.status, passed.stdout], [0, '']);
});

test('a push from a directory the hook cannot read is checked by its text; from a checkout, by its commits', { skip: !POSIX && 'POSIX' }, (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'phw-push-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const push = (/** @type {string} */ command, /** @type {string} */ cwd) => fire('PreToolUse', { tool_name: 'Bash', tool_input: { command }, cwd })[1];
  const address = 'someone' + '@' + 'acme' + '.com.br';
  assert.equal(push('git push origin feat', '/no/such/checkout').status, 0);
  assert.equal(push('gh pr create --title x --body "ask ' + address + '"', '/no/such/checkout').status, 2);
  assert.equal(push('echo ' + address, '/no/such/checkout').status, 0, 'not an outbound act');
  const git = (/** @type {string[]} */ ...a) => assert.equal(spawnSync('git', ['-C', dir, '-c', 'user.name=x', '-c', 'user.email=x', ...a]).status, 0, a.join(' '));
  git('init', '-q');
  fs.writeFileSync(path.join(dir, 'a'), 'mail ' + address + '\n');
  git('add', 'a');
  git('commit', '-qm', 'x');
  const r = push('git push origin HEAD:feat', dir);
  assert.equal(r.status, 2, r.stderr);
  assert.ok(!r.stderr.includes(address));
});

test('without Node.js the worst calls are still refused, and the session start says so', { skip: !POSIX && 'POSIX' }, (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'phw-no-node-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const script = path.join(dir, 'run.sh');
  fs.writeFileSync(script, fs.readFileSync(path.join(PLUGIN, 'scripts', 'run.sh'), 'utf8').replace(/^for n in .*; do$/m, 'for n in /no/node; do'));
  const run = (/** @type {string} */ check, /** @type {object} */ payload) => spawnSync('/bin/sh', [script, check], { input: JSON.stringify(payload), encoding: 'utf8' });
  const refused = (/** @type {Record<string, unknown>} */ input) => run('guard', { cwd: '/w', tool_input: input }).stdout.includes('"deny"');
  for (const command of ['sudo id', 'cd x && sudo id', 'rm -rf x', 'git push --force', 'git -C x push -f', 'git push -uf o x', 'git push origin +x',
    'rm -r -f a', 'cat .env', 'cat a/.env', 'ls\nsudo id', '/usr/bin/sudo id']) assert.ok(refused({ command }), command);
  for (const command of ['ls', 'git push origin feat', 'npm test', 'rm x', 'git push -u origin perf-x', 'node env.js', 'npm run test-rm -- -r']) assert.ok(!refused({ command }), command);
  assert.ok(refused({ file_path: '/w/.env' }));
  assert.ok(!refused({ file_path: '/w/env.js' }));
  assert.equal(run('prompt', { prompt: 'x' }).status, 0);
  assert.match(JSON.parse(run('where', { cwd: '/no/dir' }).stdout).hookSpecificOutput.additionalContext, /reduced: .*cannot see/);
});

test('a Node.js that cannot run the checks gives the rough reading, not a pass', { skip: !POSIX && 'POSIX' }, (t) => {
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'phw-oldnode-'));
  t.after(() => fs.rmSync(bin, { recursive: true, force: true }));
  const run = (/** @type {string} */ check, /** @type {object} */ payload) => spawnSync('/bin/sh', [path.join(PLUGIN, 'scripts/run.sh'), check],
    { input: JSON.stringify(payload), encoding: 'utf8', env: { PATH: bin + ':/usr/bin:/bin', HOME: bin } });
  const call = (/** @type {string} */ command) => ({ tool_name: 'Bash', tool_input: { command } });
  for (const code of [1, 127]) {
    fs.writeFileSync(path.join(bin, 'node'), '#!/bin/sh\nexit ' + code + '\n', { mode: 0o755 });
    assert.equal(JSON.parse(run('guard', call('sudo id')).stdout).hookSpecificOutput.permissionDecision, 'deny');
    for (const check of ['guard', 'push']) assert.deepEqual([run(check, call('ls')).status, run(check, call('ls')).stdout], [0, ''], check);
    assert.match(run('where', { cwd: '/no/dir' }).stdout, /reduced: /);
  }
});

test('the plugin has every skill and agent of the method but the ones left out, with their text and no unresolved token', () => {
  const files = render();
  const names = (/** @type {string} */ dir) => fs.readdirSync(path.join(ROOT, dir)).map((f) => path.parse(f).name).sort();
  assert.deepEqual([...files.keys()].filter((f) => f.startsWith('skills/')).map((f) => f.split('/')[1]).sort(),
    names('method/skills').filter((n) => !SKILLS_LEFT_OUT.includes(n)));
  assert.deepEqual([...files.keys()].filter((f) => f.startsWith('agents/')).map((f) => path.parse(f).name).sort(), names('method/agents'));
  for (const [f, text] of files) {
    assert.ok(!text.includes('{{method-scripts}}'), f);
    for (const m of text.matchAll(/\$\{CLAUDE_PLUGIN_ROOT\}\/(scripts\/method\/[\w./-]*\w)/g)) assert.ok(files.has(m[1]), f + ' names ' + m[1]);
  }
});

test('an owner command stays one that the owner types, and the tour names no command that is left out', () => {
  const files = render();
  const typed = [...files].filter(([f, t]) => f.startsWith('skills/') && /^user-invocable: true$/m.test(t)).map(([f]) => f.split('/')[1]);
  const tour = [.../** @type {string} */ (files.get('skills/welcome/SKILL.md')).matchAll(/^### `\/([\w-]+)`$/gm)].map((m) => m[1]);
  assert.ok(typed.includes('need-me'));
  assert.deepEqual(tour.sort(), typed.sort());
});

test('a skill that names an agent opens with the name the agent answers to', () => {
  const files = render();
  const line = 'dispatch an agent that it names as `phw:<name>`';
  assert.ok(/** @type {string} */ (files.get('skills/autonomy/SKILL.md')).includes(line));
  assert.ok(!(/** @type {string} */ (files.get('skills/handoff/SKILL.md')).includes(line)));
});

test('a copy with a profile sends every section of it, to the session and to subagents, and the shared plugin has none', () => {
  const dir = path.join(ROOT, 'overlay');
  const texts = profileTexts(dir);
  for (const part of read('overlay/AGENTS.md').split(/^(?=## )/m).slice(1)) assert.equal(texts.join('\n').split(part.trimEnd()).length - 1, 1, part.slice(0, 40));
  for (const t of texts) assert.ok(t.length <= HOOK_TEXT_MAX);
  const files = render(ROOT, dir);
  const wired = /** @type {string} */ (files.get('hooks/hooks.json'));
  for (const kind of ['session', 'subagent']) {
    texts.forEach((t, i) => {
      const file = 'hooks/profile-' + kind + '-' + (i + 1) + '.json';
      assert.equal(JSON.parse(/** @type {string} */ (files.get(file))).hookSpecificOutput.additionalContext, t);
      assert.ok(wired.includes(file));
    });
  }
  assert.deepEqual([...render().keys()].filter((f) => f.includes('profile')), []);
});

test('a copy with a profile goes to a new folder outside the repository, and needs a profile', (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'phw-out-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const build = (/** @type {string} */ overlay) => spawnSync(process.execPath, [path.join(ROOT, 'src/plugin/build.js'), '--mine'],
    { encoding: 'utf8', env: { PATH: process.env.PATH, TMPDIR: tmp, TEMP: tmp, WORKSTATION_OVERLAY: overlay } });
  assert.notEqual(build('none').status, 0);
  // Unset, it takes nobody's profile: it says what to name (#842).
  const unset = spawnSync(process.execPath, [path.join(ROOT, 'src/plugin/build.js'), '--mine'], { encoding: 'utf8', env: { PATH: process.env.PATH, TMPDIR: tmp, TEMP: tmp } });
  assert.notEqual(unset.status, 0);
  assert.match(unset.stderr, /name the profile: WORKSTATION_OVERLAY=DIR for your folder, or =repository/);
  assert.deepEqual(fs.readdirSync(tmp), []);
  const mine = path.join(tmp, 'overlay');
  fs.cpSync(path.join(ROOT, 'overlay'), mine, { recursive: true });
  const { status, stdout } = build(mine);
  assert.equal(status, 0);
  const [wrote, profile] = stdout.trim().split('\n');
  assert.equal(profile, 'PROFILE  ' + mine);
  assert.equal(build('repository').stdout.trim().split('\n')[1], 'PROFILE  ' + path.join(ROOT, 'overlay'));
  const dir = wrote.replace(/^WROTE +/, '');
  assert.ok(dir.startsWith(tmp), dir);
  assert.ok(fs.existsSync(path.join(dir, 'hooks', 'profile-session-1.json')));
  assert.deepEqual(drift(), []);
});
