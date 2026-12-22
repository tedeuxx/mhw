// #759: the fixed-pattern check no longer refuses a call that only QUOTES a push, and still refuses a real one.
// quotesOnly() accepts one small shape of call; anything else keeps the reading of #588 and #725, so the
// must-refuse tables are the larger ones. The must-pass calls are also run by bash with a stub git and gh,
// which must record no push. These tests call the exported functions in process; no installed hook is run.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { J } from '../clean/corpus.js';
import { which } from '../helpers/home.js';
import { fixtureGit, fixtureRepo } from '../helpers/fixture-git.js';
import { preToolCheck, loadConfig, quotesOnly } from '../../src/hooks/pattern-check.js';

const GIT = which('git');
const EMAIL = J('synthetic.person', '@', 'fixture-mail.dev');
const BASE = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'mhw-759-')));
after(() => fs.rmSync(BASE, { recursive: true, force: true }));
const CONF = loadConfig(null, {});
const ENV = { PATH: process.env.PATH || '', HOME: path.join(BASE, 'nohome') };
const SPLIT = /creates a commit and pushes in one call/;
const FOUND = /would send email\. It was NOT run/;
const PASS = { stdout: '', stderr: '', code: 0 };
const skipGit = (!GIT && 'git is not on PATH') || (process.platform === 'win32' && 'Windows carries no hook (#588)');

/** preToolCheck on a Claude Code Bash payload. @param {string | string[]} command @param {string} cwd */
function check(command, cwd) {
  const raw = Buffer.from(JSON.stringify({ hook_event_name: 'PreToolUse', cwd, tool_name: 'Bash', tool_input: { command } }));
  return preToolCheck(CONF, raw, ENV);
}

// A branch whose outgoing commit holds a synthetic finding: whatever reads it refuses, so a pass proves that
// the call was not taken for an outbound act.
const g = fixtureGit(GIT || 'git', path.join(BASE, 'nohome'));
let dirtyRepo = '';
const dirty = () => (dirtyRepo ||= fixtureRepo(g, BASE, 'dirty', [{ message: 'fix\n\nreported by ' + EMAIL }]));

/** @type {Array<[string, string]>} */
const PASSES = [
  ['a search', 'grep -rn "git push" docs'],
  ['a search with rg', 'rg "gh pr create"'],
  ['a search with git grep', 'git grep -n "git push" -- docs'],
  ['a search in history', 'git log --oneline --grep "git push" | head -5'],
  ['an echo', 'echo "then run git push"'],
  ['a commit message', 'git commit -m "docs: explain git push"'],
  ['a commit message naming a commit, then a push', 'git commit -m "docs: run git commit then git push"'],
  ['add, then commit', 'git add -A && git commit -q -m "docs: git commit then git push"'],
  ['git -C', "git -C . commit -m 'docs: git commit then git push, for $5'"],
  ['a message on several lines', 'git commit -m "docs: it\'s the push (#759)\n\ngit commit then\ngit push"\ngit status --short'],
  ['a message from a heredoc', "git add -A && git commit -F - <<'EOF'\ngit commit\ngit push\nEOF"],
  ['a heredoc to a file, push line', "cat > notes.md <<'EOF'\nFirst:\ngit push origin main\nEOF"],
  ['a heredoc to a file, commit and push lines', "cd . && cat >> notes.md <<'EOF'\ngit commit -m x\ngit push\nit's `quoted` $(git push) \"\nEOF\n"],
  ['output thrown away', 'grep -c "git push" README.md 2>/dev/null || echo none 2>&1'],
];

test('#759: a call that only quotes a push passes over a dirty branch (table)', { skip: skipGit }, () => {
  assert.match(check('git push', dirty()).stderr, FOUND, 'control: this branch refuses a real push');
  for (const [name, command] of PASSES) assert.deepEqual(check(command, dirty()), PASS, name);
});

test('#759: bash runs none of the must-pass calls as a push (a stub git and gh record what is run)', { skip: skipGit || (!which('bash') && 'bash is not on PATH') }, () => {
  const bin = path.join(BASE, 'stub');
  const log = path.join(BASE, 'ran.txt');
  fs.mkdirSync(bin);
  for (const name of ['git', 'gh', 'rg']) fs.writeFileSync(path.join(bin, name), '#!/bin/sh\necho "' + name + ' $1 $2" >> "' + log + '"\n', { mode: 0o755 });
  /** What the stubs recorded for one call. @param {string} command */
  const ran = (command) => {
    fs.writeFileSync(log, '');
    const cwd = fs.mkdtempSync(path.join(BASE, 'run-'));
    spawnSync('bash', ['-c', command], { cwd, env: { PATH: bin + ':' + (process.env.PATH || ''), HOME: cwd }, timeout: 10000 });
    return fs.readFileSync(log, 'utf8');
  };
  assert.match(ran('echo "$(git push)"'), /^git push/, 'control: the stub sees a push inside $(...)');
  for (const [name, command] of PASSES) assert.doesNotMatch(ran(command), /^(?:git push|gh pr)/m, name);
});

/** @type {Array<[string, string | string[]]>} */
const REAL = [
  ['plain', 'git push'],
  ['-C', 'git -C . push'],
  ['after inert commands', 'git status && echo done; git push'],
  ['bash -lc', 'bash -lc "git push"'],
  ['sh -c', "sh -c 'git push'"],
  ['eval', 'eval "git push"'],
  ['$(...) in double quotes', 'echo "$(git push)"'],
  ['$(...) bare', 'echo $(git push)'],
  ['backticks', 'echo `git push`'],
  ['backticks in double quotes', 'echo "`git push`"'],
  ['a subshell', '(git push)'],
  ['a group', '{ git push; }'],
  ['process substitution', 'cat <(git push)'],
  ['a lone &', 'echo x & git push'],
  ['bash reading a heredoc', "bash <<'EOF'\ngit push\nEOF"],
  ['an unquoted heredoc that runs $(...)', 'cat <<EOF\n$(git push)\nEOF'],
  ['a push after a heredoc', "cat > a.md <<'EOF'\nx\nEOF\ngit push"],
  ['a push after a heredoc, then the delimiter again', "cat <<'EOF'\nx\nEOF\ngit push\nEOF"],
  ['piped to sh', "echo 'git push' | sh"],
  ['xargs', "echo 'git push' | xargs -n1 git"],
  ['python', `python3 -c 'import os; os.system("git push")'`],
  ['a script written and run', "cat > x.sh <<'EOF'\ngit push\nEOF\nbash x.sh"],
  ['a hook written beside a commit', "git commit -m x | cat > .git/hooks/post-commit <<'EOF'\ngit push\nEOF"],
  ['a program written while it starts', "ls | cat > /home/me/bin/ls <<'EOF'\ngit push\nEOF"],
  ['a file written by git', "git diff > .git/hooks/pre-commit <<'EOF'\ngit push\nEOF"],
  ['a file written without a heredoc', "echo 'git push' > .git/hooks/pre-commit"],
  ['tee', "echo 'git push' | tee .git/hooks/pre-commit"],
  ['a git alias given with -c', "git -c alias.p='!git push' p"],
  ['git -c on a listed subcommand', "git -c 'core.editor=git push' commit"],
  ['git -C with a variable', 'git -C $X commit -m "git push"'],
  ['an editor in an assignment', "GIT_EDITOR='git push' git commit"],
  ['git grep -O', "git grep '-Ogit push' x"],
  ['git diff --ext-diff', "git diff --ext-diff 'git push'"],
  ['git diff --output', "git diff --output=.git/hooks/pre-commit 'git push'"],
  ['git commit --edit', "git commit --edit -m 'git push'"],
  ['git add --edit', "git add --edit 'git push'"],
  ['git status with an unlisted option', "git status --column 'git push'"],
  ['an option given by a brace', "git diff {--output=x,y} 'git push'"],
  ['a listed option beside a brace', "git diff {--output,x} 'git push'"],
  ['a NUL that hides the heredoc delimiter', "cat <<'EOF'\nE\0OF\ngit push\nEOF"],
  ['an option given by a variable', 'git diff "$X" "git push"'],
  ['an unlisted git subcommand', "git rebase --exec 'git push' main"],
  ['rg --pre', "rg --pre ./x.sh 'git push'"],
  ['a quoted rg --pre', `rg "--pre=./x.sh" 'git push'`],
  ['rg -z', "rg -z 'git push'"],
  ['ugrep -Q', "grep -Q 'git push'"],
  ['printf -v', "printf -v 'a[$(git push)]' x"],
  ['a wrapper', 'env git push'],
  ['a program by path', "./cat 'git push'"],
  ['a quoted program', "'sh' -c 'git push'"],
  ['find -exec', 'find . -exec git push ;'],
  ['gh pr create', 'gh pr create --fill'],
  ['a carriage return', 'echo x\r\ngit push\r\n'],
  ['an escaped quote', `echo "a\\" '" ; git push ; echo \\'`],
  ['a comment that holds a quote', "echo x # 'a\ngit push\n#'"],
  ['an unlisted program before a heredoc', "node x.mjs 'git push' && cat <<'EOF'\nx\nEOF"],
  ['Codex argv form', ['cat', 'git push']],
  // Quotations it does not try to read: the refusal is a known cost.
  ['gh api quoting a push', 'gh api repos/o/r/issues/1/comments -f body="run git push"'],
  ['a message from $(cat <<...)', "git commit -m \"$(cat <<'EOF'\ngit push\nEOF\n)\""],
  ['bash 3.2: a quote after )" that follows a heredoc in $(...)', "git commit -m \"$(cat <<'EOF'\nit's\nEOF\n)\" ' )\" ; git push origin x ; echo ' \\'"],
  ['a word quoted in part', "echo a'git push'"],
  ['a comment', '# git push\ngit status'],
  ['an unterminated quote', 'echo "git push'],
  ['an unterminated single quote', "echo 'git push"],
  ['an unterminated heredoc', "cat <<'EOF'\ngit push"],
];

test('#759: a real push, or a call outside the small shape, is still refused with the finding (table)', { skip: skipGit }, () => {
  for (const [name, command] of REAL) {
    const out = check(command, dirty());
    assert.equal(out.code, 2, name);
    // Most are refused on the outgoing commit; a commit beside a push is refused before it is read.
    assert.ok(FOUND.test(out.stderr) || SPLIT.test(out.stderr), name + ': ' + out.stderr);
    if (typeof command === 'string') assert.equal(quotesOnly(command), false, name);
  }
});

test('#759: a call that commits and pushes is still refused as such (table)', () => {
  for (const command of [
    'git commit -m x && git push',
    'bash -lc "git commit -m x && git push"',
    'echo "$(git commit -m x; git push)"',
    'git add -A && git commit -m "docs: explain git push" && git push',
    "git commit -F - <<'EOF'\nx\nEOF\ngit push",
    'git commit -m x && gh pr create --fill',
    "cat > x.mjs <<'EOF'\n// git commit then git push\nEOF\nnode x.mjs",
  ]) {
    const out = check(command, BASE);
    assert.equal(out.code, 2, command);
    assert.match(out.stderr, SPLIT, command);
  }
});

test('#759: a large call is read in linear time', () => {
  /** @type {Array<[string, string, boolean]>} */
  const rows = [
    ['a heredoc', "cat > big.md <<'EOF'\n" + 'git commit -m "x" && git push $(x) `y`\n'.repeat(20000) + 'EOF', true],
    ['a heredoc of blanks', "cat <<'EOF'\n" + (' '.repeat(50) + '\n').repeat(20000) + 'EOF', true],
    ['a message', 'git commit -m "' + 'git commit then git push\n'.repeat(30000) + '"', true],
    ['many words', 'echo ' + 'git push '.repeat(80000), true],
    ['one long word, unfinished', 'echo ' + 'a'.repeat(800000) + '(', false],
    ['a quote that never ends', 'echo "' + 'git push '.repeat(80000), false],
    ['many quoted words, unfinished', 'echo ' + "'a' ".repeat(200000) + '(', false],
  ];
  for (const [name, command, passes] of rows) {
    const t0 = process.hrtime.bigint();
    assert.equal(quotesOnly(command), passes, name);
    const ms = Number(process.hrtime.bigint() - t0) / 1e6;
    assert.ok(ms < 1500, name + ': took ' + ms + ' ms');
  }
  assert.deepEqual(check(rows[0][1], BASE), PASS, 'the whole check on the large heredoc');
});
