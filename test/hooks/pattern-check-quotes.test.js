// #759: the fixed-pattern check no longer refuses a call that only QUOTES a push, and still refuses a real one.
// quotesOnly() accepts a call only when every command in it is on a short list of programs that cannot run
// their arguments; anything else keeps the reading of #588 and #725. A missed push is far worse than a refused
// quotation, so the must-refuse tables are the larger ones, and the must-pass calls are also run by a real
// shell with a stub git and gh, which must record no push.
// These tests call the exported functions in process; no installed hook is run.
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
  ['git -C', 'git -C . commit -m "docs: git commit then git push"'],
  ['a heredoc to a file, push line', "cat > notes.md <<'EOF'\nFirst:\ngit push origin main\nEOF"],
  ['a heredoc to a file, commit and push lines', "cd . && cat <<'EOF' > notes.md\ngit commit -m x\ngit push\nit's `quoted` $(git push)\nEOF\n"],
  ['an unquoted heredoc whose expansions are escaped', 'cat > notes.md <<EOF\nHOME is $HOME, then \\$(git push) and \\`git push\\`\nEOF'],
  ['a message from a quoted heredoc in $(...)', "git commit -m \"$(cat <<'EOF'\ndocs: it's the push (#759)\n\ngit commit then git push\nEOF\n)\""],
  ['a message from a heredoc on stdin', "git commit -F - <<'EOF'\ngit commit\ngit push\nEOF\ngit status --short"],
  ['a comment', '# git commit then git push\ngit status 2>&1 | tail -3'],
  ['output thrown away', 'grep -c "git push" README.md 2>/dev/null || echo none'],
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
  ['$(...) in a commit message', 'git commit -m "x $(git push)"'],
  ['nested $(...)', 'echo "$(echo "$(git push)")"'],
  ['backticks', 'echo `git push`'],
  ['backticks in double quotes', 'echo "`git push`"'],
  ['a subshell', '(git push)'],
  ['a group', '{ git push; }'],
  ['a function', 'echo() { git push; }; echo x'],
  ['process substitution', 'cat <(git push)'],
  ['output process substitution', "echo 'git push' > >(sh)"],
  ['bash reading a heredoc', "bash <<'EOF'\ngit push\nEOF"],
  ['an unquoted heredoc that runs $(...)', 'cat <<EOF\n$(git push)\nEOF'],
  ['an unquoted heredoc that runs backticks', 'cat <<EOF\n`git push`\nEOF'],
  ['a push after a heredoc', "cat > a.md <<'EOF'\nx\nEOF\ngit push"],
  ['piped to sh', "echo 'git push' | sh"],
  ['xargs', 'echo push | xargs git # git push'],
  ['python', `python3 -c 'import os; os.system("git push")'`],
  ['awk', `awk 'BEGIN { system("git push") }'`],
  ['a script written and run', "cat > x.sh <<'EOF'\ngit push\nEOF\nbash x.sh"],
  ['a hook written, then a commit', "cat > .git/hooks/post-commit <<'EOF'\ngit push\nEOF\ngit commit -m x"],
  ['a hook written by the last command of a pipe', "git commit -m x | cat > .git/hooks/post-commit <<'EOF'\ngit push\nEOF"],
  ['a program written over, then run', "cat > /home/me/bin/ls <<'EOF'\ngit push\nEOF\nls"],
  ['a file written inside $(...)', `echo "$(echo 'git push' > x.sh)"`],
  ['tee', "echo 'git push' | tee .git/hooks/pre-commit"],
  ['a git alias given with -c', "git -c alias.p='!git push' p"],
  ['git -c on a listed subcommand', "git -c core.editor='git push' commit"],
  ['an editor in an assignment', "GIT_EDITOR='git push' git commit"],
  ['git grep -O', "git grep -O'git push' x"],
  ['git diff --ext-diff', "GIT_EXTERNAL_DIFF='git push' git diff --ext-diff"],
  ['git diff --output', "git diff --output=.git/hooks/pre-commit 'git push'"],
  ['an option given by a brace', "git diff {--output=x,'git push'}"],
  ['an option given by a variable', 'git diff "$X" "git push"'],
  ['an unlisted git subcommand', "git rebase --exec 'git push' main"],
  ['rg --pre', "rg --pre ./x.sh 'git push'"],
  ['grep --filter (ugrep)', "grep --filter='*:git push' x"],
  ['printf -v', "printf -v 'a[$(git push)]' x"],
  ['a subscript', 'echo "$x[$(git push)]"'],
  ['arithmetic', 'echo "$((a[$(git push)]))"'],
  ['a parameter form', 'echo "${x:-$(git push)}"'],
  ["$'...'", "echo $'x\\' ; git push #'"],
  ['a wrapper', 'env git push'],
  ['a program by path', "./cat 'git push'"],
  ['a quoted program', `"$SHELL" -c 'git push'`],
  ['find -exec', 'find . -exec git push ;'],
  ['gh pr create', 'gh pr create --fill'],
  ['gh api quoting a push (off the list: it sends its text)', 'gh api repos/o/r/issues/1/comments -f body="run git push"'],
  ['an unterminated quote', 'echo "git push'],
  ['an unterminated single quote', "echo 'git push"],
  ['an unterminated heredoc', "cat <<'EOF'\ngit push"],
  ['a heredoc that ends in $(...) on its own delimiter', "echo \"$(cat <<'EOF'\nx\nEOF)\"; git push\necho '\nEOF\n)'"],
  ['a delimiter hidden by a joined line', "cat <<EOF\na\\\nEOF\ncat <<'X'\n$(git push)\nX"],
  ['a carriage return', 'echo x\r\ngit push\r\n'],
  ['a lone &', 'echo x & git push'],
  ['Codex argv form', ['cat', 'git push']],
];

test('#759: a real push, or a call the reader cannot finish, is still refused with the finding (table)', { skip: skipGit }, () => {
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
    "git commit -m \"$(cat <<'EOF'\nx\nEOF\n)\" && git push",
    "git commit -F - <<'EOF'\nx\nEOF\ngit push",
    'git commit -m x && gh pr create --fill',
    "cat > x.mjs <<'EOF'\n// git commit then git push\nEOF\nnode x.mjs",
  ]) {
    const out = check(command, BASE);
    assert.equal(out.code, 2, command);
    assert.match(out.stderr, SPLIT, command);
  }
});

// Forms where shells disagree on where a heredoc, a comment or a word ends: the reader must not guess.
test('#759: the reader answers false where shells disagree (table)', () => {
  for (const [name, command] of /** @type {Array<[string, string]>} */ ([
    ['a heredoc in $(...) holding both ) and " (bash 3.2)', "echo \"$(cat <<'EOF'\na) \"\ngit push\n\"\nEOF\n)\""],
    ['a heredoc in a bare $(...)', "echo $(cat <<'EOF'\nx\nEOF\n)"],
    ['two heredocs on one line', "cat <<'A' <<'B'\nx\nA\ny\nB"],
    ['a string across the heredoc line', "cat <<'EOF' \"a\nb\"\nx\nEOF"],
    ['an indented delimiter', "cat <<'EOF'\nx\n  EOF\ny\nEOF"],
    ['<<-', "cat <<-'EOF'\nx\nEOF"],
    ['a here-string', "cat <<< 'x'"],
    ['a comment with a quote', "echo x # it's\necho 'y'"],
    ['a comment in $(...)', 'echo "$(echo x # y\n)"'],
    ['a redirection alone', '> x'],
    ['a device', "echo 'git push' > /dev/pts/1"],
    ['an unquoted letter outside ASCII', 'echo caf\u00e9'],
    ['deep nesting', 'echo ' + '"$(echo '.repeat(9) + 'x' + ')"'.repeat(9)],
    ['a zsh subscript', 'echo "$x[(e)y]"'],
    ['a carriage return', 'echo x\r'],
    ['an unquoted variable as a message', 'git commit -m $x'],
    ['a stray )', 'echo x )'],
    ['the option after a value of -m', 'git commit -m -F --exec=x'],
  ])) assert.equal(quotesOnly(command), false, name);
  assert.equal(quotesOnly('echo ' + '"$(echo '.repeat(8) + 'x' + ')"'.repeat(8)), true, 'control: 8 levels');
  assert.equal(quotesOnly("echo \"$(cat <<'EOF'\na)\ngit push\nEOF\n)\""), true, 'control: ) alone');
});

test('#759: a large heredoc is read in linear time, and passes', () => {
  const line = 'git commit -m "x" && git push $(x) `y` \'z\'\n';
  /** @type {Array<[string, string, boolean]>} */
  const rows = [
    ['a quoted heredoc', "cat > big.md <<'EOF'\n" + line.repeat(20000) + 'EOF', true],
    ['an unquoted heredoc', 'cat > big.md <<EOF\n' + '\\$(git push) $HOME ${HOME} \\\\ '.repeat(20000) + '\nEOF', true],
    ['a quoted message', 'git commit -m "' + 'git commit then git push\n'.repeat(30000) + '"', true],
    ['many words', 'echo ' + 'git push '.repeat(80000), true],
    ['many dollar signs, unfinished', 'echo "' + '$a'.repeat(300000), false],
    ['many heredoc openings', "cat <<'A' ".repeat(60000), false],
  ];
  for (const [name, command, passes] of rows) {
    const t0 = process.hrtime.bigint();
    assert.equal(quotesOnly(command), passes, name);
    const ms = Number(process.hrtime.bigint() - t0) / 1e6;
    assert.ok(ms < 1500, name + ': took ' + ms + ' ms');
  }
  assert.deepEqual(check(rows[0][1], BASE), PASS, 'the whole check on the large heredoc');
});
