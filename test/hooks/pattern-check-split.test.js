// #725, option B (owner, 2026-12-20): the fixed-pattern check refuses a call that both creates a commit and
// pushes it, and tells the agent to split it. When the hook runs, the commit that call creates does not exist
// yet, so the commits the push would send do not include it and its message and lines are never read.
// These tests call the exported functions in process; no installed hook is run.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { J } from '../clean/corpus.js';
import { which } from '../helpers/home.js';
import { fixtureGit, fixtureRepo } from '../helpers/fixture-git.js';
import { preToolCheck, loadConfig, actionsOf, parsedActionsOf, createsCommit, mentionsCommitThenPush, commitAndPush, COMMIT_VERBS } from '../../src/hooks/pattern-check.js';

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

// A quoted global-option value is cut into several words by the text fallback's split, so the verb after it
// must still be found (QA round on PR #732), on the commit side and on the push side.
/** @type {Array<[string, string]>} */
const SPLIT_VALUE = [
  ['-C "a b" commit', `bash -c 'git -C "/d/a b" commit -aF msg && git push'`],
  ['-C "a b" push', `bash -c 'git commit -F msg && git -C "/d/a b" push'`],
  ['-C a\\ b commit', "bash -c 'git -C a\\ b commit -F msg && git push'"],
  ['-C a\\ b push', "bash -c 'git commit -F msg && git -C a\\ b push'"],
  ['-c user.name="A B" commit', `bash -c 'git -c user.name="A B" commit -F msg && git push'`],
  ['-c user.name="A B" push', `bash -c 'git commit -F msg && git -c user.name="A B" push'`],
  ['--git-dir "x y" commit', `bash -c 'git --git-dir "x y" commit -F msg && git push'`],
  ['--git-dir "x y" push', `bash -c 'git commit -F msg && git --git-dir "x y" push'`],
  ['--work-tree "x y" commit', `bash -c 'git --work-tree "x y" commit -F msg && git push'`],
  ['--work-tree "x y" push', `bash -c 'git commit -F msg && git --work-tree "x y" push'`],
  ['-C "$HOME/a b" commit', `bash -c 'git -C "$HOME/a b" commit -F msg && git push'`],
  ['-C "$HOME/a b" push', `bash -c 'git commit -F msg && git -C "$HOME/a b" push'`],
  // A cut value that itself holds a verb word must not stand in for the real verb (QA round 3).
  ['-C "x push" commit', `bash -c 'git -C "x push" commit -m y && git push'`],
  ['-C "x commit" push', `bash -c 'git commit -m y && git -C "x commit" push'`],
  ['-c user.name="push x" commit', `bash -c 'git -c user.name="push x" commit -m y && git push'`],
  ['-c user.name="commit x" push', `bash -c 'git commit -m y && git -c user.name="commit x" push'`],
  ['--work-tree "x push y" commit', `bash -c 'git --work-tree "x push y" commit -m y && git push'`],
  ['--git-dir "x commit" push', `bash -c 'git commit -m y && git --git-dir "x commit" push'`],
  // The attached long form: the split leaves `--git-dir=` as its own word (lens round 3).
  ['--git-dir="x y" commit', `bash -c 'git --git-dir="x y" commit -F m && git push'`],
  ['--git-dir="x y" push', `bash -c 'git commit -F m && git --git-dir="x y" push'`],
  ['--work-tree="x y" commit', `bash -c 'git --work-tree="x y" commit -F m && git push'`],
  ['--work-tree="x y" push', `bash -c 'git commit -F m && git --work-tree="x y" push'`],
  ['--git-dir=x\\ y commit', "bash -c 'git --git-dir=x\\ y commit -F m && git push'"],
  ['--git-dir="x push" commit', `bash -c 'git --git-dir="x push" commit -F m && git push'`],
  // The span ends at the next git word: the cut value before it and the push after it are read apart.
  ['-C "a b" commit, then git status, then push', `bash -c 'git -C "a b" commit -m y; git status; git push'`],
];

test('#725: the text fallback reads the verb past a quoted global-option value that the split cut (table)', () => {
  for (const [name, command] of SPLIT_VALUE) {
    assert.equal(mentionsCommitThenPush(command), true, name);
    const out = check(command, BASE);
    assert.equal(out.code, 2, name);
    assert.match(out.stderr, SPLIT, name);
  }
  // Only past a value-taking option, and only up to the next git or gh word: a commit alone whose message
  // says "push", and a non-commit verb before a push, stay as they were.
  assert.equal(mentionsCommitThenPush(`bash -c 'git -C "a b" commit -m "feat: push notifications"'`), false);
  assert.equal(mentionsCommitThenPush(`bash -c 'git -C /r commit -m "feat: push notifications"'`), false);
  assert.equal(mentionsCommitThenPush(`bash -c 'git -C "x push" commit -m y'`), false);
  assert.equal(mentionsCommitThenPush(`bash -c 'git -C "a b" status && git push'`), false);
  assert.equal(mentionsCommitThenPush(`bash -c 'git checkout am && git push'`), false);
});

test('#725: the readings, one by one: parsed, text fallback, and what is neither', () => {
  assert.deepEqual([...COMMIT_VERBS].sort(), ['am', 'cherry-pick', 'commit', 'commit-tree', 'merge', 'revert']);
  assert.equal(createsCommit('git -c a=b --no-pager commit -m x'), true);
  assert.equal(createsCommit('git log --grep commit'), false);
  assert.equal(createsCommit('git status'), false);
  assert.equal(mentionsCommitThenPush("sh -c 'git commit -m x && git push'"), true);
  assert.equal(mentionsCommitThenPush('git push && git commit -m x'), false, 'the text fallback reads commit-then-push only');
  assert.equal(mentionsCommitThenPush('git log --grep merge && git push'), false, 'a verb as an argument is not a subcommand');
  assert.equal(commitAndPush('git commit -m x', parsedActionsOf('git commit -m x', BASE)), false);
  assert.equal(commitAndPush('git push', parsedActionsOf('git push', BASE)), false);
  assert.equal(commitAndPush('git status && git push', parsedActionsOf('git status && git push', BASE)), false);
  // The textual fallback act is actionsOf's, not the word reading's (F1 on PR #732).
  const msg = 'git commit -m "feat: push notifications"';
  assert.equal(actionsOf(msg, BASE).length, 1, 'actionsOf still adds its textual fallback act');
  assert.deepEqual(parsedActionsOf(msg, BASE), []);
  assert.equal(commitAndPush(msg, parsedActionsOf(msg, BASE)), false);
});

test('#725: a commit alone and a non-push command still pass (no outbound act)', () => {
  for (const command of ['git commit -F msg.txt', 'git commit -a -m x', 'git merge feature', 'git add -A && git commit -m x']) {
    assert.deepEqual(check(command, BASE), { stdout: '', stderr: '', code: 0 }, command);
  }
});

const g = fixtureGit(GIT || 'git', path.join(BASE, 'nohome'));

const skipGit = (!GIT && 'git is not on PATH') || (process.platform === 'win32' && 'Windows carries no hook (#588)');

// F1 on PR #732: a commit-only call whose message holds the word "push" pushes nothing. actionsOf's textual
// fallback act still makes the hook read this directory's outgoing commits (pre-#725 behaviour, hence a clean
// repository here), but it must not count as a push for the split refusal.
test('#725: a commit alone whose message says "push" is not refused as commit-and-push', { skip: skipGit }, () => {
  const r = fixtureRepo(g, BASE, 'push-in-message');
  for (const command of [
    'git commit -m "feat: push notifications"',
    'git commit -m "docs: the pre-push hook"',
    "git commit -F - <<'EOF'\nfix: the git hook no longer blocks a push\n\nNothing is sent.\nEOF",
  ]) {
    assert.deepEqual(check(command, r), { stdout: '', stderr: '', code: 0 }, command);
  }
});

test('#725: two separate calls keep today\'s behaviour: the commit passes, the push reads the new commit', { skip: skipGit }, () => {
  const r = fixtureRepo(g, BASE, 'two-calls');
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
  const clean = fixtureRepo(g, BASE, 'clean');
  assert.deepEqual(check('git push', clean), { stdout: '', stderr: '', code: 0 });
});
