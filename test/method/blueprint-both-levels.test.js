// /blueprint names each agent and skill that the user level and the repository both define, and which one wins (#696). The skill's
// own block runs here, on a fixture. Who wins was measured on Claude Code 2.1.357 (docs/native-enforcement-matrix.md); this
// suite proves what the block prints, never what a session loads.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { block, readRepo } from '../helpers/skill-block.js';
import { which } from '../helpers/home.js';

const TEXT = readRepo(path.join('method', 'skills', 'blueprint', 'SKILL.md'));
const skip = process.platform === 'win32' || !which('git') || !which('sh');
const dirs = /** @type {string[]} */ ([]);
after(() => dirs.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));

/** A user folder and a repository, holding the files given. @param {Record<string, string>} files */
function world(files) {
  const root = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'mhw-696-')));
  dirs.push(root);
  const git = (/** @type {string[]} */ ...args) => assert.equal(spawnSync('git', args, { cwd: path.join(root, 'repo') }).status, 0, args.join(' '));
  for (const d of ['home/.claude', 'repo/deep/er']) fs.mkdirSync(path.join(root, d), { recursive: true });
  git('init', '-q');
  for (const [file, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), text);
  }
  /** @param {string} [from] */
  const run = (from = 'repo') => {
    const env = { ...process.env, HOME: path.join(root, 'home'), CLAUDE_CONFIG_DIR: '' };
    const p = spawnSync('sh', ['-c', block(TEXT, '# same-name: read')], { cwd: path.join(root, from), env, encoding: 'utf8' });
    assert.equal(p.status, 0, p.stderr);
    return p.stdout.trimEnd().split('\n').map((l) => l.replaceAll(root + '/', ''));
  };
  return { git, run };
}
/** @param {string} name */
const agent = (name) => '---\nname: ' + name + '\ndescription: "x"\n---\n\nname: body\n';
const NONE = ['no agent or skill is defined at both levels'];

test('a same-named agent goes to the repository and a same-named skill to the user, each with both files', { skip }, () => {
  const { run } = world({
    'home/.claude/agents/reviewer.md': agent('reviewer'), 'home/.claude/agents/mine.md': agent('mine'),
    'repo/.claude/agents/team/other-file.md': agent('"reviewer"'), 'repo/.claude/agents/mine.md': agent('theirs'),
    'home/.claude/skills/ship/SKILL.md': agent('ship'), 'home/.claude/skills/only-user/SKILL.md': agent('only-user'),
    'repo/.claude/skills/ship/SKILL.md': agent('another'), 'repo/.claude/skills/only-repo/SKILL.md': agent('only-user'),
  });
  const want = ['agent\treviewer\tthe repository wins\thome/.claude/agents/reviewer.md\trepo/.claude/agents/team/other-file.md',
    'skill\tship\tthe user wins\thome/.claude/skills/ship/SKILL.md\trepo/.claude/skills/ship/SKILL.md'];
  assert.deepEqual(run(), want);
  assert.deepEqual(run('repo/deep/er'), want, 'from a folder below the root');
});

test('nothing in common is said, never left blank', { skip }, () => {
  assert.deepEqual(world({}).run(), NONE);
  assert.deepEqual(world({ 'home/.claude/agents/a.md': agent('a'), 'repo/.claude/agents/a.md': 'name: a\n', 'repo/.claude/skills/a/SKILL.md': agent('a') }).run(), NONE);
});

test("a linked worktree with no agents of its own takes the main checkout's", { skip }, () => {
  const { git, run } = world({ 'home/.claude/agents/a.md': agent('a'), 'repo/.claude/agents/a.md': agent('a') });
  git('-c', 'user.name=t', '-c', 'user.email=t@example.test', 'commit', '-q', '--allow-empty', '-m', 'x');
  git('worktree', 'add', '-q', '../linked');
  assert.deepEqual(run('linked'), ['agent\ta\tthe repository wins\thome/.claude/agents/a.md\trepo/.claude/agents/a.md']);
});

test('no argument placeholder: typed with an argument, Claude Code would replace it inside the block', () => {
  assert.doesNotMatch(block(TEXT, '# same-name: read'), /\$(?:\d|ARGUMENTS)/);
});
