// #435: /cleanup clears merged worktrees and merged local branches under one owner confirmation. The
// command is an instruction, so this suite does two things. It pins the rules in the command's text, and it
// runs the command's own proof commands, read out of method/commands/cleanup.md, in a throwaway clone: a
// merged clean worktree and a merged branch are removed; an unmerged branch, a dirty worktree, a worktree
// holding a non-regenerable ignored file and a worktree locked by an agent harness are all kept.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { tempDir } from '../helpers/method-home.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const COMMAND = fs.readFileSync(path.join(ROOT, 'method/commands/cleanup.md'), 'utf8').replace(/\r\n?/g, '\n');
const MERGE_SKILL = fs.readFileSync(path.join(ROOT, 'method/skills/merge-pull-request/SKILL.md'), 'utf8').replace(/\r\n?/g, '\n');

/** Whitespace collapsed. @param {string} s */
const flat = (s) => s.split(/\s+/).filter(Boolean).join(' ');
/** The `## <heading>` section, whitespace collapsed. @param {string} text @param {string} heading */
const sectionOf = (text, heading) => {
  const body = text.split('\n## ' + heading + '\n')[1];
  return body === undefined ? '' : flat(body.split('\n## ')[0]);
};
/** Every code span of a text. @param {string} text */
const spans = (text) => [...text.matchAll(/`([^`]+)`/g)].map((m) => m[1]);
/** The one code span starting with a prefix. @param {string} text @param {string} prefix */
function spanStarting(text, prefix) {
  const hits = spans(text).filter((s) => s.startsWith(prefix));
  assert.equal(hits.length >= 1, true, 'the command names `' + prefix + '…`');
  return hits[0];
}
/** Split a command span into words as sh would: blanks separate, single quotes group and are removed. @param {string} s */
const words = (s) => [...s.matchAll(/(?:'[^']*'|[^\s'])+/g)].map((m) => m[0].replace(/'([^']*)'/g, '$1'));

const PROOF = sectionOf(COMMAND, 'The proof, per item');
const REMOVE = sectionOf(COMMAND, 'Remove: re-check each item just before acting');
const SCAN = sectionOf(COMMAND, 'Scan: read-only after the fetch, per class');
const BASE_SECTION = sectionOf(COMMAND, 'The base: what "merged" means here');

/** The procedure the command states, as argument vectors with WORKTREE, BRANCH and BASE placeholders. */
const STEPS = {
  listWorktrees: words(spanStarting(PROOF, 'git worktree list')),
  worktreeMerged: words(spanStarting(PROOF, 'git -C WORKTREE merge-base')),
  nothingLost: words(spanStarting(PROOF, 'git -C WORKTREE status')),
  hiddenEdits: words(spanStarting(PROOF, 'git -C WORKTREE ls-files')),
  firstParent: words(spanStarting(PROOF, 'git rev-list --first-parent')),
  listBranches: words(spanStarting(PROOF, 'git for-each-ref')),
  branchMerged: words(spanStarting(PROOF, 'git merge-base')),
  size: words(spanStarting(SCAN, 'du ')),
  removeWorktree: words(spanStarting(REMOVE, 'git worktree remove')),
  removeBranch: words(spanStarting(REMOVE, 'git branch')),
};
const REGENERABLE = new Set(['node_modules', '__pycache__', '.DS_Store']);

/** @param {string} cwd @param {string[]} argv @param {Record<string, string>} [values] */
function run(cwd, argv, values = {}) {
  const [cmd, ...args] = argv.map((w) => values[w] ?? w);
  const r = spawnSync(String(cmd), args, { cwd, encoding: 'utf8', env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' } });
  return { code: r.status, out: r.stdout, err: r.stderr };
}
/** @param {string} cwd @param {...string} args */
function git(cwd, ...args) {
  const r = run(cwd, ['git', '-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'init.defaultBranch=main', ...args]);
  assert.equal(r.code, 0, 'git ' + args.join(' ') + ': ' + r.err);
  return r.out.trim();
}

/** The command's worktree proof for one entry. @param {string} main @param {{path: string, locked: boolean}} wt @param {string} base */
function worktreeRemovable(main, wt, base) {
  if (wt.locked) return false;
  if (run(main, STEPS.worktreeMerged, { WORKTREE: wt.path, BASE: base }).code !== 0) return false;
  const status = run(main, STEPS.nothingLost, { WORKTREE: wt.path, BASE: base });
  if (status.code !== 0) return false;
  return status.out.split('\n').filter(Boolean).every((line) => {
    if (!line.startsWith('!! ')) return false;
    const last = line.slice(3).replace(/\/$/, '').split('/').pop() ?? '';
    return REGENERABLE.has(last);
  }) && run(main, STEPS.hiddenEdits, { WORKTREE: wt.path }).out.split('\n').filter(Boolean)
    .every((line) => !/^(S|[a-z])/.test(line));
}
/** On BASE's first-parent line: no commits of its own. @param {string} main @param {string} head @param {string} base */
const noCommitsOfItsOwn = (main, head, base) => run(main, STEPS.firstParent, { BASE: base }).out.split('\n').includes(head);
/** @param {string} main @returns {{path: string, head: string, locked: boolean, main: boolean}[]} */
function worktrees(main) {
  const entries = run(main, STEPS.listWorktrees).out.split('\n\n').filter((e) => e.trim());
  return entries.map((e, i) => ({
    path: (e.match(/^worktree (.+)$/m) ?? [])[1] ?? '',
    head: (e.match(/^HEAD (\S+)$/m) ?? [])[1] ?? '',
    locked: /^locked\b/m.test(e),
    main: i === 0,
  }));
}
/** @param {string} main */
function branches(main) {
  return run(main, STEPS.listBranches).out.split('\n').filter(Boolean).map((l) => {
    const [name, where] = l.split('\t');
    return { name: name ?? '', checkedOut: Boolean(where) };
  });
}

/**
 * The command's whole procedure: scan, then (the owner having confirmed the default selection, every listed
 * item outside the "no commits of its own" row) remove with a re-check.
 * @param {string} main @param {string} base @param {string[]} keepBranches @param {string[]} sessionWorktrees
 */
function cleanup(main, base, keepBranches, sessionWorktrees) {
  /** @type {string[]} */
  const removed = [];
  for (const wt of worktrees(main).filter((w) => !w.main && !sessionWorktrees.includes(w.path))) {
    if (!worktreeRemovable(main, wt, base)) continue;
    if (noCommitsOfItsOwn(main, wt.head, base)) continue;
    run(main, STEPS.size, { WORKTREE: wt.path });
    if (!worktreeRemovable(main, worktrees(main).find((w) => w.path === wt.path) ?? wt, base)) continue;
    if (run(main, STEPS.removeWorktree, { WORKTREE: wt.path }).code === 0) removed.push(wt.path);
  }
  for (const b of branches(main)) {
    if (b.checkedOut || keepBranches.includes(b.name)) continue;
    if (run(main, STEPS.branchMerged, { BRANCH: b.name, BASE: base }).code !== 0) continue;
    if (run(main, STEPS.removeBranch, { BRANCH: b.name }).code === 0) removed.push(b.name);
  }
  return removed;
}

test('/cleanup pins its rules (#435)', () => {
  const all = flat(COMMAND);
  // Condition 2 is the merge skill's own sentence, word for word (#433's rule, not a restatement).
  const lost = '**nothing would be lost**: `git -C WORKTREE status --porcelain --ignored --untracked-files=normal` prints no line but `!!` entries, and every `!!` entry is regenerable (`node_modules/`, `__pycache__/`, `.DS_Store`), matched on the entry\'s last path segment, so `app/node_modules/` is regenerable.';
  assert.ok(flat(MERGE_SKILL).includes(lost), 'the merge skill carries the rule');
  assert.ok(PROOF.includes(lost), 'the command carries the same rule');
  assert.doesNotMatch(all, /status --porcelain(?! --ignored --untracked-files=normal)/, 'every status read includes ignored and untracked files');
  // Condition 3 is the merge skill's condition 4, word for word (#435 lens B2).
  const hidden = '**no edit is hidden from status**: `git -C WORKTREE ls-files -v` prints no line starting with `S` or a lowercase letter.';
  assert.ok(flat(MERGE_SKILL).includes(hidden), 'the merge skill carries the hidden-edit rule');
  assert.ok(PROOF.includes(hidden), 'the command carries the same rule');
  assert.ok(PROOF.includes('A worktree is removable only when all three hold:'));
  assert.ok(all.includes('(under default status config only)'), 'git\'s own refusal is scoped');
  // The exclusions, the fetch and BASE (#435 lens A3).
  assert.ok(PROOF.includes('Never a candidate: the first entry (the main checkout), the worktree this session runs in and any other worktree this session created, and an entry carrying a `locked` line.'));
  assert.ok(PROOF.includes('the trunk, and the integration branch.'));
  assert.ok(PROOF.includes('report it, and do not prune it here.'));
  assert.ok(BASE_SECTION.startsWith('Run `git fetch origin` first:'));
  assert.ok(BASE_SECTION.includes('**BASE** is `origin/<integration branch>` where the repository declares one (`origin/rc/next` in this workstation\'s repository), otherwise `origin/<trunk>`.'));
  // A fresh worktree is listed apart and is not selected by default (#435 lens A1).
  assert.ok(PROOF.includes('List it in its own row, outside the default selection: the confirmation below does not cover it unless the owner\'s answer names that row.'));
  assert.ok(SCAN.includes('| no commits of its own (not selected) | N |'));
  // Reflog-only work is a named limit (#435 lens A2).
  assert.ok(all.includes('**A known limit: work reachable only from a worktree\'s reflog.**'));
  // A branch checked out in a worktree is not a candidate: the listing must carry the worktree path
  // (git's own refusal would hide a listing that dropped it, so the text is pinned).
  assert.ok(PROOF.includes("`git for-each-ref --format='%(refname:short)%09%(worktreepath)' refs/heads`"));
  assert.ok(PROOF.includes('Never a candidate: a branch with a worktree path'));
  // The scan writes nothing and shows count and size per class.
  assert.ok(SCAN.includes('After the fetch, run the proof above for every item and write nothing.'));
  assert.ok(SCAN.includes('| class | count removable | size it would free | kept, and why |'));
  assert.ok(SCAN.includes('| merged worktrees |') && SCAN.includes('| merged branches |'));
  assert.ok(SCAN.includes('Never print a file\'s content, a diff or a commit message: names and sizes only.'));
  // One confirmation, covering exactly the listed items.
  const ask = sectionOf(COMMAND, 'Ask the owner, once');
  assert.ok(ask.includes('One confirmation covers the whole removal.'));
  assert.ok(ask.includes('**The confirmation covers exactly the items listed in the scan.**'));
  // The re-check, and the order.
  assert.ok(REMOVE.includes('run the worktree proof again, including the `locked` line, right before acting.'));
  assert.ok(REMOVE.includes('it still passes the branch proof right before acting'));
  assert.ok(REMOVE.includes('Worktrees first, then branches'));
  // Locked worktrees are reported, never unlocked; nothing is forced.
  assert.ok(PROOF.includes('report it with its reason and keep it. Never run `git worktree unlock` and never pass `-f`.'));
  assert.ok(REMOVE.includes('Never `--force`, `-f` or `-D`.'));
  assert.doesNotMatch(all, /git worktree remove\b[^`]*(--force|-f\b)|git branch -D |git worktree prune/);
  assert.equal(spans(COMMAND).filter((s) => s.startsWith('git worktree unlock')).length, 1, 'unlock is named only to forbid it');
  // Sizes, never contents; the remote untouched.
  assert.ok(sectionOf(COMMAND, 'Report').includes('Sizes and names only, never contents.'));
  assert.ok(all.includes('**The remote is not touched**: no `git push --delete`, no branch deletion on the forge.'));
  assert.doesNotMatch(all.replace('no `git push --delete`', ''), /git push[^`]*--delete|git push[^`]* :/);
  assert.doesNotMatch(all, /gh api[^`]*(-X|--method)[ =]?DELETE/i, 'no forge ref deletion');
  assert.ok(sectionOf(COMMAND, 'What nothing enforces').includes('Every rule here is an instruction'));
});

test('/cleanup in a throwaway clone keeps an unmerged branch and a dirty worktree (#435)', { skip: process.platform === 'win32' && 'du and POSIX paths' }, () => {
  const dir = tempDir('cleanup');
  const origin = path.join(dir, 'origin.git');
  const seed = path.join(dir, 'seed');
  git(dir, 'init', '-q', '--bare', origin);
  git(dir, 'init', '-q', seed);
  fs.writeFileSync(path.join(seed, '.gitignore'), '.env\nnode_modules/\n');
  git(seed, 'add', '.gitignore');
  git(seed, 'commit', '-q', '-m', 'base');
  git(seed, 'branch', 'rc/next');
  git(seed, 'remote', 'add', 'origin', origin);
  git(seed, 'push', '-q', 'origin', 'main', 'rc/next');

  const clone = path.join(dir, 'clone');
  git(dir, 'clone', '-q', origin, clone);
  git(clone, 'switch', '-q', 'rc/next');
  // Merged branches: each gets one commit that reaches origin/rc/next through a merge commit.
  const merged = ['merged-clean', 'merged-dirty', 'merged-env', 'merged-nm', 'merged-locked', 'merged-only', 'merged-skip',
    'merged-assume', 'merged-session', 'merged-probe'];
  for (const b of merged) {
    git(clone, 'switch', '-q', '-c', b, 'rc/next');
    fs.writeFileSync(path.join(clone, b + '.txt'), b + '\n');
    git(clone, 'add', b + '.txt');
    git(clone, 'commit', '-q', '-m', b);
    git(clone, 'switch', '-q', 'rc/next');
    git(clone, 'merge', '-q', '--no-ff', '--no-edit', b);
  }
  git(clone, 'push', '-q', 'origin', 'rc/next');
  // An unmerged branch: one commit that never reaches origin.
  git(clone, 'switch', '-q', '-c', 'unmerged', 'rc/next');
  fs.writeFileSync(path.join(clone, 'wip.txt'), 'wip\n');
  git(clone, 'add', 'wip.txt');
  git(clone, 'commit', '-q', '-m', 'wip');
  git(clone, 'switch', '-q', 'rc/next');
  git(clone, 'fetch', '-q', 'origin');
  // B1: a config that hides untracked files from status and from git's own refusal.
  git(clone, 'config', 'status.showUntrackedFiles', 'no');

  const wt = (/** @type {string} */ b) => path.join(dir, 'wt-' + b);
  for (const b of ['merged-clean', 'merged-dirty', 'merged-env', 'merged-nm', 'merged-locked', 'merged-skip', 'merged-assume',
    'merged-session']) git(clone, 'worktree', 'add', '-q', wt(b), b);
  // A detached worktree on a merged commit with commits of its own, and a fresh one cut from BASE's tip.
  git(clone, 'worktree', 'add', '-q', '--detach', wt('detached'), 'merged-only');
  git(clone, 'worktree', 'add', '-q', '--detach', wt('fresh'), 'origin/rc/next');
  fs.writeFileSync(path.join(wt('merged-dirty'), 'notes.txt'), 'untracked\n');
  fs.writeFileSync(path.join(wt('merged-env'), '.env'), 'LOCAL=1\n');
  fs.mkdirSync(path.join(wt('merged-nm'), 'node_modules', 'x'), { recursive: true });
  fs.writeFileSync(path.join(wt('merged-nm'), 'node_modules', 'x', 'i.js'), '1\n');
  git(clone, 'worktree', 'lock', '--reason', 'claude agent test', wt('merged-locked'));
  // B2: tracked files flagged skip-worktree and assume-unchanged, then edited.
  git(wt('merged-skip'), 'update-index', '--skip-worktree', 'merged-skip.txt');
  fs.writeFileSync(path.join(wt('merged-skip'), 'merged-skip.txt'), 'edited\n');
  git(wt('merged-assume'), 'update-index', '--assume-unchanged', 'merged-assume.txt');
  fs.writeFileSync(path.join(wt('merged-assume'), 'merged-assume.txt'), 'edited\n');

  // Calibrations: git alone removes, and so deletes, an ignored .env, an untracked file hidden by the config,
  // and an edit hidden by skip-worktree.
  const probe = path.join(dir, 'wt-probe');
  for (const [name, flag] of [['.env', ''], ['notes.txt', ''], ['merged-probe.txt', '--skip-worktree']]) {
    git(clone, 'worktree', 'add', '-q', '--detach', probe, 'merged-probe');
    if (flag) git(probe, 'update-index', flag, name);
    fs.writeFileSync(path.join(probe, name), 'LOCAL=1\n');
    assert.equal(run(clone, ['git', 'worktree', 'remove', probe]).code, 0, name);
    assert.equal(fs.existsSync(probe), false, 'an unforced remove deletes ' + name);
  }

  const removed = cleanup(clone, 'origin/rc/next', ['main', 'rc/next'], [wt('merged-session')]);

  // Removed: the merged clean worktree, the one holding only node_modules, the detached merged one, and
  // the merged branches whose worktree is gone or who never had one.
  assert.deepEqual(removed.sort(), [wt('detached'), wt('merged-clean'), wt('merged-nm'), 'merged-clean', 'merged-nm', 'merged-only',
    'merged-probe'].sort());
  // Kept: the unmerged branch, every worktree that would lose something, the locked one, the session's own,
  // the fresh one with no commits of its own, and their branches.
  for (const b of ['unmerged', 'merged-dirty', 'merged-env', 'merged-locked', 'merged-skip', 'merged-assume', 'merged-session', 'main', 'rc/next']) {
    assert.equal(run(clone, ['git', 'rev-parse', '--verify', '-q', 'refs/heads/' + b]).code, 0, b + ' kept');
  }
  for (const b of ['merged-dirty', 'merged-env', 'merged-locked', 'merged-skip', 'merged-assume', 'merged-session', 'fresh']) {
    assert.ok(fs.existsSync(wt(b)), b + ' worktree kept');
  }
  assert.equal(fs.readFileSync(path.join(wt('merged-dirty'), 'notes.txt'), 'utf8'), 'untracked\n');
  assert.equal(fs.readFileSync(path.join(wt('merged-env'), '.env'), 'utf8'), 'LOCAL=1\n');
  assert.equal(fs.readFileSync(path.join(wt('merged-skip'), 'merged-skip.txt'), 'utf8'), 'edited\n');
  assert.equal(fs.readFileSync(path.join(wt('merged-assume'), 'merged-assume.txt'), 'utf8'), 'edited\n');
  assert.match(git(clone, 'worktree', 'list', '--porcelain'), /locked claude agent test/, 'the lock is never removed');
  // The remote is untouched.
  assert.deepEqual(git(origin, 'for-each-ref', '--format=%(refname:short)', 'refs/heads').split('\n').sort(), ['main', 'rc/next']);
});
