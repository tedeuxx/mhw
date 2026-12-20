// #725, option B (owner, 2026-12-20): the fixed-pattern check refuses a call that both creates a commit and
// pushes it, and tells the agent to split it. When the hook runs, the commit that call creates does not exist
// yet, so the commits the push would send do not include it and its message and lines are never read.
// These tests call the exported functions in process; no installed hook is run.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { J } from '../clean/corpus.js';
import { which } from '../helpers/home.js';
import { preToolCheck, loadConfig, actionsOf, createsCommit, mentionsCommitThenPush, commitAndPush, COMMIT_VERBS } from '../../src/hooks/pattern-check.js';

const GIT = which('git');
const EMAIL = J('synthetic.person', '@', 'fixture-mail.dev');
const BASE = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'mhw-725-')));
after(() => fs.rmSync(BASE, { recursive: true, force: true }));
const CONF = loadConfig(null, {});
const ENV = { PATH: process.env.PATH || '', HOME: path.join(BASE, 'nohome') };
const SPLIT = /creates a commit and pushes in one call[\s\S]*NOT run\. Split it/;

/** preToolCheck on a Claude Code Bash payload. @param {string | string[]} command @param {string} cwd */
function check(command, cwd) {
  const raw = Buffer.from(JSON.stringify({ hook_event_name: 'PreToolUse', cwd, tool_name: 'Bash', tool_input: { command } }));
  return preToolCheck(CONF, raw, ENV);
}

// One-call shapes that must be refused, with the reading that catches each.
/** @type {Array<[string, string | string[]]>} */
const REFUSED = [
  ['&&', 'git commit -F msg.txt && git push'],
  [';', 'git commit -m x; git push -u origin HEAD'],
  ['newline', 'git add -A\ngit commit -m x\ngit push'],
  ['-a', 'git commit -a -m x && git push'],
  ['git -C', 'git -C /tmp/r commit -m x && git -C /tmp/r push'],
  ['git -c', 'git -c user.name=x commit -m y && git push'],
  ['push first, then commit (any order when both are parsed)', 'git push; git commit -m x'],
  ['gh pr create', 'git commit -m x && gh pr create --fill'],
  ['merge', 'git merge --no-ff feature && git push'],
  ['am', 'git am patch.mbox && git push'],
  ['cherry-pick', 'git cherry-pick abc123 && git push'],
  ['revert', 'git revert --no-edit HEAD && git push'],
  ['commit-tree', 'git commit-tree HEAD^{tree} -m x && git push'],
  ['wrapper env', 'env GIT_EDITOR=true git commit && git push'],
  ['sh -c (text fallback)', "sh -c 'git commit -m x && git push'"],
  ['bash -lc (text fallback)', 'bash -lc "git commit -m x; git push"'],
  ['bash -c across lines (text fallback)', "bash -c 'git commit -m x\n git push'"],
  ['eval (text fallback)', "eval 'git commit -m x && git push'"],
  ['$(...) (text fallback)', 'echo "$(git commit -m x)" && git push'],
  ['backticks (text fallback)', 'r=`git commit -m x`; git push'],
  ['Codex argv form', ['bash', '-lc', 'git commit -m x && git push']],
];

test('#725: one call that creates a commit and pushes is refused, with a notice to split it (table)', () => {
  const cwd = BASE; // the refusal is decided before any git call, so no repository is needed
  for (const [name, command] of REFUSED) {
    const out = check(command, cwd);
    assert.equal(out.code, 2, name);
    assert.equal(out.stdout, '', name);
    assert.match(out.stderr, SPLIT, name);
  }
});

test('#725: the readings, one by one: parsed, text fallback, and what is neither', () => {
  assert.deepEqual([...COMMIT_VERBS].sort(), ['am', 'cherry-pick', 'commit', 'commit-tree', 'merge', 'revert']);
  assert.equal(createsCommit('git -c a=b --no-pager commit -m x'), true);
  assert.equal(createsCommit('git log --grep commit'), false);
  assert.equal(createsCommit('git status'), false);
  assert.equal(mentionsCommitThenPush("sh -c 'git commit -m x && git push'"), true);
  assert.equal(mentionsCommitThenPush('git push && git commit -m x'), false, 'the text fallback reads commit-then-push only');
  assert.equal(mentionsCommitThenPush('git log --grep merge && git push'), false, 'a verb as an argument is not a subcommand');
  assert.equal(commitAndPush('git commit -m x', actionsOf('git commit -m x', BASE)), false);
  assert.equal(commitAndPush('git push', actionsOf('git push', BASE)), false);
  assert.equal(commitAndPush('git status && git push', actionsOf('git status && git push', BASE)), false);
});

test('#725: a commit alone and a non-push command still pass (no outbound act)', () => {
  for (const command of ['git commit -F msg.txt', 'git commit -a -m x', 'git merge feature', 'git add -A && git commit -m x']) {
    assert.deepEqual(check(command, BASE), { stdout: '', stderr: '', code: 0 }, command);
  }
});

/** git in repo, with the global and system configuration off and fixed identities. @param {string} repo @param {string[]} args */
function g(repo, args) {
  const p = spawnSync(/** @type {string} */ (GIT), ['-C', repo, ...args], {
    encoding: 'utf8',
    env: {
      PATH: process.env.PATH || '', HOME: path.join(BASE, 'nohome'), GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1',
      GIT_AUTHOR_NAME: 'Fixture', GIT_AUTHOR_EMAIL: J('fixture', '@', 'example.com'), GIT_COMMITTER_NAME: 'Fixture',
      GIT_COMMITTER_EMAIL: J('fixture', '@', 'example.com'),
    },
  });
  assert.equal(p.status, 0, p.stderr);
  return p.stdout;
}

const skipGit = (!GIT && 'git is not on PATH') || (process.platform === 'win32' && 'Windows carries no hook (#588)');

test('#725: two separate calls keep today\'s behaviour: the commit passes, the push reads the new commit', { skip: skipGit }, () => {
  const r = path.join(BASE, 'two-calls');
  fs.mkdirSync(r);
  g(r, ['init', '-q', '-b', 'main']);
  fs.writeFileSync(path.join(r, 'README.md'), 'start\n');
  g(r, ['add', '.']);
  g(r, ['commit', '-q', '-m', 'start']);
  g(r, ['update-ref', 'refs/remotes/origin/main', 'HEAD']);
  fs.writeFileSync(path.join(r, 'msg.txt'), 'fix\n\nreported by ' + EMAIL + '\n');
  // Call 1: the commit. Not an outbound act, so it passes.
  assert.deepEqual(check('git commit -F msg.txt', r), { stdout: '', stderr: '', code: 0 });
  // It runs (here, by the test), and call 2, the push, reads the commit and refuses it on its message.
  fs.writeFileSync(path.join(r, 'a.txt'), 'a\n');
  g(r, ['add', 'a.txt']);
  g(r, ['commit', '-q', '-F', 'msg.txt']);
  const push = check('git push origin main', r);
  assert.equal(push.code, 2);
  assert.match(push.stderr, /:message: email, \d+ chars/);
  assert.doesNotMatch(push.stderr, SPLIT);
  assert.ok(!push.stderr.includes(EMAIL));
  // A clean history pushes as before.
  const clean = path.join(BASE, 'clean');
  fs.mkdirSync(clean);
  g(clean, ['init', '-q', '-b', 'main']);
  fs.writeFileSync(path.join(clean, 'README.md'), 'start\n');
  g(clean, ['add', '.']);
  g(clean, ['commit', '-q', '-m', 'start']);
  g(clean, ['update-ref', 'refs/remotes/origin/main', 'HEAD']);
  assert.deepEqual(check('git push', clean), { stdout: '', stderr: '', code: 0 });
});
