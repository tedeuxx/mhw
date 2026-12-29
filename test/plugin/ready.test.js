// The push hook's check for a `ready` Issue, run as Claude Code runs it: throwaway repositories and a `gh` of the test's own,
// which records every call it gets.
import '../helpers/isolate.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT, OUT } from '../../src/plugin/build.js';
import { onPath } from '../../src/lib/onpath.js';
import { DEADLINE_MS } from '../../src/hooks/pattern-check.js';
import { BUDGET_MS, LATEST_MS, MAX_ISSUES, REFERENCE, issueNumbers, pushesOf, pushArgs, segments, slugOf, readyCheck } from '../../src/plugin/ready-check.js';
import { referencedIssues } from '../../method/scripts/effectiveness-report.js';

const PLUGIN = path.join(ROOT, OUT);
const skip = process.platform === 'win32' && 'POSIX';

/** A repository with a declared record on main, a branch `feat` with no commit of its own yet, and a fake gh. */
function world(/** @type {import('node:test').TestContext} */ t, { record = 'loop-mode-repos: o/r\n', url = 'https://github.com/o/r.git' } = {}) {
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'phw-ready-')));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const dir = path.join(tmp, 'repo');
  const bin = path.join(tmp, 'bin');
  const calls = path.join(tmp, 'calls');
  for (const d of [dir, bin, path.join(tmp, 'issues')]) fs.mkdirSync(d);
  const real = (/** @type {string} */ name) => /** @type {string} */ (onPath(name, process.env));
  fs.symlinkSync(process.execPath, path.join(bin, 'node'));
  for (const name of ['git', 'cat', 'dirname', 'sleep']) fs.symlinkSync(real(name), path.join(bin, name));
  const gh = path.join(bin, 'gh');
  fs.writeFileSync(gh, '#!/bin/sh\necho "$*" >> "' + calls + '"\nn=${2##*/}\n[ -f "' + tmp + '/slow" ] && exec sleep 20\ncat "' + tmp + '/issues/$n" 2>/dev/null\n', { mode: 0o755 });
  const git = (/** @type {string[]} */ ...a) => {
    const r = spawnSync('git', ['-C', dir, '-c', 'user.name=x', '-c', 'user.email=x', '-c', 'commit.gpgsign=false', ...a], { encoding: 'utf8' });
    assert.equal(r.status, 0, a.join(' ') + ': ' + r.stderr);
    return r.stdout.trim();
  };
  let n = 0;
  const commit = (/** @type {string} */ message) => {
    fs.writeFileSync(path.join(dir, 'f' + ++n), 'x\n');
    git('add', '-A');
    git('commit', '-qm', message);
  };
  git('init', '-q', '-b', 'main');
  git('remote', 'add', 'origin', url);
  if (record) {
    fs.mkdirSync(path.join(dir, 'docs'));
    fs.writeFileSync(path.join(dir, 'docs/loop-mode.md'), record);
  }
  commit('base');
  git('update-ref', 'refs/remotes/origin/main', 'HEAD');
  git('checkout', '-q', '-b', 'feat');
  const issue = (/** @type {number} */ number, { ready = true, state = 'open', pull = false } = {}) => fs.writeFileSync(path.join(tmp, 'issues', String(number)),
    JSON.stringify({ number, state, labels: ready ? [{ name: 'loop' }, { name: 'ready' }] : [{ name: 'loop' }], ...(pull ? { pull_request: {} } : {}) }));
  const push = (/** @type {string} */ command, { cwd = dir, env = {}, plugin = PLUGIN } = {}) => {
    const r = spawnSync('/bin/sh', [path.join(plugin, 'scripts/run.sh'), 'push'], {
      input: JSON.stringify({ tool_name: 'Bash', tool_input: { command }, cwd }), encoding: 'utf8', env: { PATH: bin, HOME: tmp, ...env },
    });
    return { status: r.status, stdout: r.stdout, stderr: r.stderr };
  };
  const asked = () => (fs.existsSync(calls) ? fs.readFileSync(calls, 'utf8').trim().split('\n') : []);
  return { tmp, dir, bin, git, commit, issue, push, asked };
}

const silent = (/** @type {{ status: number | null, stdout: string, stderr: string }} */ r, /** @type {string} */ what = '') => assert.deepEqual(r, { status: 0, stdout: '', stderr: '' }, what);
/** It passed with the one line, for the person and for the model, and no permission decision. */
function didNotRun(/** @type {{ status: number | null, stdout: string, stderr: string }} */ r, what = '') {
  assert.equal(r.status, 0, what + r.stderr);
  assert.equal(r.stderr, '', what);
  const out = JSON.parse(r.stdout);
  assert.match(out.systemMessage, /^phw did not check this push for a `ready` Issue: .*This check does not stop the push\.$/, what);
  assert.ok(!out.systemMessage.includes('review/issue'), what);
  assert.deepEqual(out.hookSpecificOutput, { hookEventName: 'PreToolUse', additionalContext: out.systemMessage }, what);
  assert.ok(!out.systemMessage.includes('\n'), what);
}
function refused(/** @type {{ status: number | null, stdout: string, stderr: string }} */ r, /** @type {RegExp} */ why, what = '') {
  assert.equal(r.status, 2, what + r.stdout + r.stderr);
  assert.equal(r.stdout, '', what);
  assert.match(r.stderr, /NOT run/, what);
  assert.match(r.stderr, why, what);
  assert.match(r.stderr, /`Refs #N`.*definition-of-ready.*never add the label to get past this check/s, what);
}
const PUSH = 'git push -u origin feat';

test('commits that name no Issue are refused, and GitHub is not asked', { skip }, (t) => {
  const w = world(t);
  w.commit('work\n\nsee #5 and refs #6 in the middle of a line');
  refused(w.push(PUSH), /of o\/r[\s\S]*name no Issue at all/);
  assert.deepEqual(w.asked(), []);
});

test('only Issues that do not qualify are refused, each named with why', { skip }, (t) => {
  const w = world(t);
  w.issue(1, { ready: false });
  w.issue(2, { state: 'closed' });
  w.issue(3, { pull: true });
  w.commit('work\n\nRefs #1\nCloses #2\nfixes #3');
  refused(w.push(PUSH), /#1: it has no `ready` label\.\n {2}#2: it is closed\.\n {2}#3: it is a pull request\./);
  assert.deepEqual(w.asked(), [1, 2, 3].map((n) => 'api repos/o/r/issues/' + n + ' -X GET'));
});

test('one open ready Issue passes in silence, and the reading stops there', { skip }, (t) => {
  const w = world(t);
  w.issue(1, { ready: false });
  w.issue(4);
  w.issue(5);
  w.commit('one\n\nRefs #5');
  w.commit('two\n\nRefs #1\nRefs #4');
  silent(w.push(PUSH));
  assert.deepEqual(w.asked(), ['api repos/o/r/issues/1 -X GET', 'api repos/o/r/issues/4 -X GET']);
});

test('what GitHub cannot give passes with one line, unless another Issue qualifies', { skip }, (t) => {
  const w = world(t);
  w.commit('work\n\nRefs #9');
  didNotRun(w.push(PUSH), '404: ');
  for (const [body, what] of [['not json', 'bad JSON'], ['{"message":"Not Found"}', 'another answer'], ['{"number":8,"state":"open","labels":[]}', 'another Issue']]) {
    fs.writeFileSync(path.join(w.tmp, 'issues/9'), body);
    didNotRun(w.push(PUSH), what + ': ');
  }
  w.issue(1, { ready: false });
  w.commit('more\n\nRefs #1');
  didNotRun(w.push(PUSH), 'one read and unfit, one unread: ');
  w.issue(2);
  w.commit('more\n\nRefs #2');
  silent(w.push(PUSH));
  fs.rmSync(path.join(w.bin, 'gh'));
  didNotRun(w.push(PUSH), 'no gh: ');
});

test('a slow gh is killed within the budget and the push passes', { skip }, (t) => {
  const w = world(t);
  w.commit('work\n\nRefs #9');
  fs.writeFileSync(path.join(w.tmp, 'slow'), '');
  const started = Date.now();
  didNotRun(w.push(PUSH));
  assert.ok(Date.now() - started < BUDGET_MS + 5000, String(Date.now() - started));
  assert.equal(w.asked().length, 1);
  const short = Date.now();
  didNotRun(w.push(PUSH, { env: { PHW_HOOK_TEST: '1', PHW_HOOK_DEADLINE_MS: '1000' } }));
  assert.ok(Date.now() - short < 5000);
});

test('the time of the two checks stays under the hook timeout', () => {
  assert.ok(BUDGET_MS <= 6000);
  assert.ok(LATEST_MS >= DEADLINE_MS + 3000, 'after a slow credential check it can still wait');
  assert.ok(LATEST_MS <= 26000, 'and ends before the 30 s of the hook, whose failure blocks');
});

test('past the cap, what was not read may have qualified', { skip }, (t) => {
  const w = world(t);
  const numbers = Array.from({ length: MAX_ISSUES + 1 }, (_, i) => i + 1);
  for (const n of numbers) w.issue(n, { ready: false });
  w.commit('work\n\n' + numbers.map((n) => 'Refs #' + n).join('\n'));
  didNotRun(w.push(PUSH));
  assert.equal(w.asked().length, MAX_ISSUES);
});

test('a repository that does not declare itself sees nothing, and GitHub is not asked', { skip }, (t) => {
  for (const record of ['', 'loop-mode: scrum\n', 'loop-mode-repos: o/other\n', '~~loop-mode-repos: o/r~~\n  loop-mode-repos: o/r\n', 'loop-mode-repos: o/x\nloop-mode-repos: o/r\n']) {
    const w = world(t, { record });
    w.commit('no reference');
    silent(w.push(PUSH), record);
    silent(w.push('git push origin no-such-branch'), record);
    silent(w.push('git checkout main && git push'), record);
    silent(w.push('git push --all origin'), record);
    assert.deepEqual(w.asked(), [], record);
  }
});

// Destinations that git cannot turn into an owner/name, or can. A readable checkout that does not declare itself says nothing
// for any of them; one that does gets the line wherever there is no owner/name.
const DESTINATIONS = /** @type {Array<{ push: string, owner?: boolean, setup?: string[][] }>} */ ([
  { push: 'git push local feat', setup: [['remote', 'add', 'local', '../mirror.git']] },
  { push: 'git push abs feat', setup: [['remote', 'add', 'abs', '/srv/git/mirror.git']] },
  { push: 'git push bare1 feat', setup: [['remote', 'add', 'bare1', 'https://git.example/solo.git']] },
  { push: 'git push ../mirror.git feat' },
  { push: 'git push ./mirror.git feat' },
  { push: 'git push /srv/git/mirror.git feat' },
  { push: 'git push file:///srv/git/mirror.git feat' },
  { push: 'git push . feat:main' },
  { push: 'git push .. feat' },
  { push: 'git push mirror.git feat' },
  { push: 'git push', setup: [['config', 'branch.feat.remote', '.'], ['config', 'branch.feat.merge', 'refs/heads/main']] },
  { push: 'git push https://git.example/solo.git feat' },
  { push: 'git push https://git.example/~me/y.git feat' },
  { push: 'git push ssh://git.example/~/y.git feat' },
  { push: 'git push "https://git.example/x/y.git?a=1" feat' },
  { push: 'git push "$REMOTE" feat' },
  { push: 'git push "$HOST/r" feat' },
  { push: 'git push https://github.com/$OWNER/r feat' },
  { push: 'git push "`cat where`/r" feat' },
  { push: 'git push "" feat' },
  { push: 'git push no-such-remote feat' },
  { push: 'git push https://git.example/x/y.git feat', owner: true },
  { push: 'git push "$HOST/x/y" feat' },
  { push: 'git push --all https://git.example/x/y.git', owner: true },
  { push: 'git checkout main && git push https://git.example/x/y.git feat', owner: true },
  // The call writes the remote before the push, so its URL now is not the one pushed to.
  { push: 'git remote set-url local https://github.com/o/r && git push local feat', setup: [['remote', 'add', 'local', '../mirror.git']] },
  { push: 'git remote set-url local https://github.com/o/r && git push local feat', setup: [['remote', 'add', 'local', '/srv/git/mirror.git']] },
  // Only the first push URL is read: the declared repository comes second.
  { push: 'git push both feat', setup: [['remote', 'add', 'both', '/srv/git/mirror.git'], ['remote', 'set-url', '--add', '--push', 'both', '/srv/git/mirror.git'],
    ['remote', 'set-url', '--add', '--push', 'both', 'https://github.com/o/r']] },
]);
for (const { push, owner, setup } of DESTINATIONS) {
  test('a push that cannot be judged, ' + push + (setup ? ' with ' + setup[0].join(' ') : ''), { skip }, (t) => {
    for (const [record, declares] of /** @type {Array<[string, boolean]>} */ ([['', false], ['loop-mode-repos: o/other\n', false], ['loop-mode-repos: o/r\n', true]])) {
      const w = world(t, { record });
      w.commit('no reference\n\nRefs #9');
      for (const args of setup ?? []) w.git(...args);
      const r = w.push(push);
      if (declares && !owner) didNotRun(r, record);
      else silent(r, record);
      assert.deepEqual(w.asked(), [], record);
    }
  });
}

test('a checkout is the repository of any URL of its remotes, fetch or push', { skip }, (t) => {
  const w = world(t);
  w.commit('no reference');
  w.git('remote', 'set-url', '--push', 'origin', '../mirror.git');
  didNotRun(w.push('git push origin feat'), 'by the fetch URL: ');
  w.git('remote', 'set-url', 'origin', '../with space.git');
  w.git('remote', 'set-url', '--push', 'origin', 'git@github.com:o/r.git');
  w.git('remote', 'add', 'local', '../my mirror.git');
  didNotRun(w.push('git push local feat'), 'by a push URL of another remote: ');
  w.git('remote', 'set-url', '--push', 'origin', '../mirror.git');
  silent(w.push('git push local feat'), 'no URL of it is the declared one');
});

test('the declaration is the one committed in the revision pushed', { skip }, (t) => {
  const w = world(t, { record: '' });
  w.commit('no reference');
  fs.mkdirSync(path.join(w.dir, 'docs'), { recursive: true });
  fs.writeFileSync(path.join(w.dir, 'docs/loop-mode.md'), 'loop-mode-repos: o/r\n');
  silent(w.push(PUSH), 'written, not committed');
  w.git('add', '-A');
  w.git('commit', '-qm', 'declare');
  refused(w.push(PUSH), /no Issue/);
});

test('the declared name is matched against the push URL, whatever its form and case', { skip }, (t) => {
  const w = world(t, { record: 'loop-mode-repos: x/y O/R\r\n', url: 'git@github.com:o/R.git' });
  w.commit('no reference');
  refused(w.push(PUSH), /no Issue/);
  refused(w.push('git push https://github.com/o/r feat'), /no Issue/, 'a URL as the remote: ');
  silent(w.push('git push https://github.com/o/fork feat'));
  w.git('remote', 'set-url', '--push', 'origin', 'https://github.com/o/fork');
  silent(w.push(PUSH), 'the push URL, not the fetch URL');
  w.git('config', 'url.https://github.com/o/r.insteadOf', 'short:');
  refused(w.push('git push short: feat'), /no Issue/, 'insteadOf: ');
});

test('the credential check runs first, and when it refuses nothing else is read', { skip }, (t) => {
  const w = world(t);
  w.issue(4);
  const address = 'someone' + '@' + 'acme' + '.com.br';
  w.commit('mail ' + address + '\n\nRefs #4');
  const r = w.push(PUSH);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /^Outbound check/);
  assert.ok(!r.stderr.includes(address));
  assert.deepEqual(w.asked(), []);
});

test('a commit is never checked, nor is what only quotes or hides a push, nor a pull request', { skip }, (t) => {
  const w = world(t);
  w.commit('no reference');
  for (const command of ['git commit -qm "no reference"', 'echo "git push origin feat"', 'git commit -m "then git push"', 'bash -c "git push origin feat"',
    'gh pr create --title x --body y', 'cat > /tmp/x <<\'EOF\'\ngit push origin feat\nEOF', 'gh api repos/o/r/issues/1/comments -X POST -F body=@- <<\'EOF\'\ngit push origin feat\nEOF']) {
    silent(w.push(command), command);
  }
  assert.deepEqual(w.asked(), []);
});

test('a push that sends no commit to judge passes in silence', { skip }, (t) => {
  const w = world(t);
  silent(w.push(PUSH), 'nothing outgoing: ');
  w.commit('no reference');
  for (const command of ['git push --dry-run origin feat', 'git push -n origin feat', 'git push -un origin feat', 'git push --delete origin feat', 'git push -d origin feat',
    'git push origin :feat', 'git push --tags origin']) silent(w.push(command), command);
  w.git('tag', 'v1');
  silent(w.push('git push origin v1'), 'a tag');
  w.git('update-ref', 'refs/remotes/origin/feat', 'HEAD');
  silent(w.push(PUSH), 'already there: ');
  w.git('checkout', '-q', 'main');
  w.commit('moved on');
  w.git('update-ref', 'refs/remotes/origin/main', 'HEAD');
  w.git('checkout', '-q', 'feat');
  w.git('merge', '-q', '--no-ff', '-m', 'merge main', 'main');
  silent(w.push(PUSH), 'only a merge of the base: ');
  assert.deepEqual(w.asked(), []);
});

test('a later small fix passes when the branch already named its Issue, and another branch\'s reference does not count', { skip }, (t) => {
  const w = world(t);
  w.issue(4);
  w.issue(7);
  // Already on the base, which another remote-tracking ref holds: not this branch's own.
  w.commit('older work\n\nRefs #7');
  w.git('update-ref', 'refs/remotes/origin/main', 'HEAD');
  w.commit('no reference');
  refused(w.push(PUSH), /no Issue at all/);
  w.commit('work\n\nRefs #4');
  w.git('update-ref', 'refs/remotes/origin/feat', 'HEAD');
  w.commit('small fix');
  silent(w.push(PUSH));
  assert.deepEqual(w.asked(), ['api repos/o/r/issues/4 -X GET']);
  // A second remote of the same repository holds the branch too.
  w.git('remote', 'add', 'github', 'https://github.com/o/r');
  w.git('update-ref', 'refs/remotes/github/feat', 'refs/remotes/origin/feat');
  silent(w.push(PUSH), 'a second remote');
  silent(w.push('git push'), 'no refspec');
  silent(w.push('git push origin HEAD'), 'HEAD');
  w.git('checkout', '-q', '-b', 'other');
  silent(w.push('git push origin other:feat'), 'into the branch that already named it');
  refused(w.push('git push origin other'), /no Issue/, 'under a new name, what feat named is not its own: ');
});

test('a reference in a commit that is sent counts, though another remote already holds the commit', { skip }, (t) => {
  const w = world(t);
  w.issue(4);
  w.commit('work\n\nRefs #4');
  w.git('remote', 'add', 'fork', 'https://github.com/me/r');
  w.git('update-ref', 'refs/remotes/fork/feat', 'HEAD');
  silent(w.push(PUSH));
  assert.deepEqual(w.asked(), ['api repos/o/r/issues/4 -X GET']);
  w.git('checkout', '-q', '-b', 'stacked');
  w.git('update-ref', 'refs/remotes/origin/feat', 'HEAD');
  w.commit('no reference');
  refused(w.push('git push origin stacked'), /no Issue/, 'what the target already holds under another name does not count: ');
});

test('a git command that only reads leaves the check on, and one that may write turns it off', { skip }, (t) => {
  const w = world(t);
  w.commit('no reference');
  for (const read of ['git remote -v', 'git remote', 'git remote get-url --push origin', 'git remote show origin', 'git branch --show-current', 'git branch -v', 'git branch -vv',
    'git branch -a', 'git branch --list feat', 'git config --get user.name', 'git config user.name', 'git config --global --list', 'git config get user.name',
    'git symbolic-ref --short HEAD', 'git worktree list', 'git -c a.b=c log -1', 'git fetch -q origin']) refused(w.push(read + ' && ' + PUSH), /no Issue/, read + ': ');
  for (const write of ['git remote add x https://github.com/o/r', 'git remote set-url origin x', 'git remote update', 'git branch -f feat HEAD', 'git branch other', 'git branch -D other', 'git branch --unset-upstream',
    'git config user.name x', 'git config --unset user.name', 'git config --global --add a.b c', 'git config --edit', 'git symbolic-ref HEAD refs/heads/main', 'git update-ref refs/heads/x HEAD',
    'git worktree add ../x', 'git --git-dir .git checkout main', 'git -C . switch main', 'git pull']) didNotRun(w.push(write + ' && ' + PUSH), write + ': ');
});

test('an option value attached to -o is not read as options', { skip }, (t) => {
  const w = world(t);
  w.commit('no reference');
  for (const command of ['git push -onotify origin feat', 'git push -odeploy origin feat', 'git push -uodry origin feat', 'git push -uo notify origin feat']) refused(w.push(command), /no Issue/, command + ': ');
  silent(w.push('git push -no x origin feat'), 'a -n before the o is still a dry run');
});

test('the directory of the push is the one its cd or -C gives', { skip }, (t) => {
  const w = world(t);
  w.commit('no reference');
  const cwd = w.tmp;
  for (const command of ['cd ' + w.dir + ' && ' + PUSH, 'cd repo && ' + PUSH, 'cd repo\n' + PUSH, 'cd repo; ' + PUSH, 'git -C repo push -u origin feat',
    '(cd repo && ' + PUSH + ')', 'cd repo && ' + PUSH + ' 2>&1 | tail -5', 'cd repo && ' + PUSH + ' > log 2>&1', 'cd repo && for i in 1 2; do ' + PUSH + ' && break; done',
    'cd repo && env X=1 ' + PUSH]) refused(w.push(command, { cwd }), /no Issue/, command + ': ');
  refused(w.push('(cd /no/such && true); ' + PUSH), /no Issue/, 'a cd in a subshell ends with it: ');
  for (const command of ['cd "$REPO" && ' + PUSH, 'cd ~/x && ' + PUSH, 'cd - && ' + PUSH, 'cd && ' + PUSH, 'cd repo || exit 1; ' + PUSH, 'pushd repo && ' + PUSH,
    'if true; then cd repo; fi; ' + PUSH, 'cd /no/such && ' + PUSH, 'GIT_DIR=repo/.git ' + PUSH]) didNotRun(w.push(command, { cwd }), command + ': ');
  didNotRun(w.push(PUSH, { cwd: '/no/such/checkout' }));
  for (const command of ['false || cd repo && ' + PUSH, 'true | cd repo && ' + PUSH]) didNotRun(w.push(command, { cwd }), command + ': ');
  // Where the push goes is not known, so the directory of the session is not judged in its place.
  for (const command of ['cd "$X/.." && ' + PUSH, 'GIT_DIR=/elsewhere/.git ' + PUSH]) didNotRun(w.push(command), command + ': ');
  silent(w.push('cd "$X" && git push origin :feat'), 'a deletion needs no checkout');
  // A variable that cannot move the push leaves the check on; one that may gives the line.
  for (const v of ['GIT_TERMINAL_PROMPT=0', "GIT_SSH_COMMAND='ssh -v'", 'env GIT_TRACE=1', 'GIT_TRACE_CURL=1 GIT_ASKPASS=true']) refused(w.push(v + ' ' + PUSH), /no Issue/, v + ': ');
  for (const v of ['GIT_CONFIG_GLOBAL=/x', 'GIT_WORK_TREE=/x', 'GIT_NAMESPACE=x', 'GIT_TRACE=1 GIT_DIR=/x', 'GIT_SSHX=1']) didNotRun(w.push(v + ' ' + PUSH), v + ': ');
});

test('where the same call moves what is sent, or names what cannot be read, a declared repository gets the line', { skip }, (t) => {
  const w = world(t);
  w.commit('no reference');
  for (const command of ['git checkout main && git push origin HEAD', 'git reset --hard HEAD~0 ; ' + PUSH, 'git push origin "$BRANCH"', 'git push origin no-such-branch',
    'git push --all origin', 'git push origin :', 'git push "$REMOTE" feat', 'git push origin "$BRANCH"; ' + PUSH]) didNotRun(w.push(command), command + ': ');
  assert.deepEqual(w.asked(), []);
});

test('no commit text, token or URL credential is written out', { skip }, (t) => {
  const secret = 'not-a-real-credential';
  const w = world(t, { url: 'https://user:' + secret + '@github.com/o/r.git' });
  w.issue(1, { ready: false });
  w.commit('a private subject\n\nRefs #1');
  for (const r of [w.push(PUSH), (w.commit('again\n\nRefs #9'), w.push(PUSH))]) {
    for (const text of [secret, 'private subject', 'github.com']) assert.ok(!(r.stdout + r.stderr).includes(text), text);
  }
});

test('a fault in this check never blocks, and never takes the credential check with it', { skip }, (t) => {
  assert.deepEqual([readyCheck(Buffer.from('not json'), {}).code, readyCheck(Buffer.from('not json'), {}).stderr], [0, '']);
  const w = world(t);
  w.commit('no reference');
  for (const broken of ['throw new Error("x");', '{']) {
    const plugin = path.join(w.tmp, 'plugin');
    fs.cpSync(PLUGIN, plugin, { recursive: true });
    fs.writeFileSync(path.join(plugin, 'scripts/src/plugin/ready-check.js'), broken);
    silent(w.push(PUSH, { plugin }), broken);
    w.commit('mail someone' + '@' + 'acme' + '.com.br');
    assert.equal(w.push(PUSH, { plugin }).status, 2, broken);
    w.git('reset', '-q', '--hard', 'HEAD~1');
    fs.rmSync(plugin, { recursive: true, force: true });
  }
});

test('the reference selector is the one of effectiveness-report.js', () => {
  const source = fs.readFileSync(path.join(ROOT, 'method/scripts/effectiveness-report.js'), 'utf8');
  assert.ok(source.includes('const REFERENCE = ' + String(REFERENCE) + ';'));
  const text = 'Refs #1\n`Closes #2`\n**fixed #3**\n_resolves #4_\nref #5 and refs #6\n see Refs #7\nREFS #8\nRefs: #9\nRefs #10';
  assert.deepEqual([...issueNumbers(text)].sort((a, b) => a - b), referencedIssues(text, 0));
});

test('the readers of the command and of the URL', () => {
  assert.deepEqual(segments('a "x && y" && b # git push\nc 2>/dev/null >>log | d <<-E\n git push\n\tE\ne').map((s) => [s.before, s.text.trim()]).filter(([, x]) => x),
    [['', 'a "x && y"'], ['&&', 'b'], [';', 'c'], ['|', 'd'], [';', 'e']]);
  assert.deepEqual(pushesOf('cd a && cd b && git -C c push o x', '/w').map((p) => [p.dir, p.args]), [['/w/a/b/c', ['o', 'x']]]);
  const read = (/** @type {string[]} */ args) => { const r = pushArgs(args); return [r.remote, r.specs, [...r.has]]; };
  assert.deepEqual(read(['-fu', '-o', 'ci.skip', '--signed', 'o', 'a', 'b:c']), ['o', ['a', 'b:c'], ['-f', '-u', '--signed']]);
  assert.deepEqual(read(['--repo', 'o']), ['o', [], []]);
  assert.deepEqual(read(['-onotify', '-uo', 'x', 'o', 'a']), ['o', ['a'], ['-u']]);
  assert.deepEqual(read(['--repo=o']), ['o', [], []]);
  for (const url of ['https://github.com/o/r', 'https://t' + '@' + 'github.com:443/o/r.git/', 'ssh://git@github.com/o/r.git', 'git@github.com:o/r.git', 'http://p@127.0.0.1:1/git/o/r']) assert.equal(slugOf(url), 'o/r', url);
  for (const url of ['https://github.com', 'https://github.com/r', '.', '', 'https://h/o/r?x=1', 'h:..', '/srv/o/r.git', '../o/r', 'o/r', 'file:///srv/o/r.git', 'file://h/o/r']) assert.equal(slugOf(url), null, url);
});
