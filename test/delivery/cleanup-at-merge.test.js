// #433: after a slice merges into rc/next, the post-merge skill removes
// the slice's worktree and local branch, under three refusals, never forced, never touching the remote.
// The step is an instruction (owner ruling on #433, 2026-12-05), so the test pins its text.
import '../helpers/isolate.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SKILL = fs.readFileSync(path.join(ROOT, 'method/skills/post-merge/SKILL.md'), 'utf8');

/** The `## <heading>` section, CRLF normalised, whitespace collapsed. @param {string} text @param {string} heading */
const sectionOf = (text, heading) => {
  const t = text.replace(/\r\n?/g, '\n');
  // Any heading level (#698 moved the merge skill's sections into github, two levels down); the section ends
  // at the next heading of the same or a higher level.
  const m = new RegExp('\\n(#{2,6}) ' + heading.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).exec(t);
  if (!m) return '';
  const rest = t.slice(m.index + m[0].length);
  const end = new RegExp('\\n#{1,' + m[1].length + '} ').exec(rest);
  const body = end ? rest.slice(0, end.index) : rest;
  return body.split(/\s+/).filter(Boolean).join(' ');
};

/** @param {string} skill */
function assertCleanupStep(skill) {
  const slice = sectionOf(skill, 'A slice');
  assert.ok(slice, 'the slice section exists');
  const step = sectionOf(skill, 'Remove the worktree and the local branch');
  assert.ok(step && slice.includes(step), 'the cleanup step is part of the slice section');
  assert.ok(slice.startsWith("`gh api repos/OWNER/REPO/pulls/N -X GET --jq '[.merged, .merge_commit_sha, .head.ref, .head.sha, .base.ref] | @tsv'` shows `true`"));
  // Which worktree: the PR's headRefName in this repository's list; never the main checkout.
  assert.ok(step.includes('The worktree is the entry of `git worktree list --porcelain`, in this repository, whose `branch refs/heads/...` line names the pull request\'s `head.ref`; never the main checkout, and nothing when no entry names it.'));
  assert.ok(!step.includes('this session created'), 'not keyed on the session');
  // Why the fetch runs, and the conjunction.
  assert.ok(step.includes('Run `git fetch origin` first, so that `origin/BASE`, the branch the slice merged into, holds the merge.'));
  assert.ok(step.includes('Remove it only when all four hold:'));
  // Refusal: a moved head.
  assert.ok(step.includes('**the merged head is the local head**: `git -C WORKTREE rev-parse HEAD` equals the pull request\'s `head.sha`'));
  // Refusal: an uncommitted or a non-regenerable ignored file.
  assert.ok(step.includes('**nothing would be lost**: `git -C WORKTREE status --porcelain --ignored --untracked-files=normal` prints no line but `!!` entries, and every `!!` entry is regenerable (`node_modules/`, `__pycache__/`, `.DS_Store`), matched on the entry\'s last path segment, so `app/node_modules/` is regenerable.'));
  assert.ok(step.includes('Any other `!!` path keeps the worktree; report the paths'));
  assert.doesNotMatch(step, /status --porcelain(?! --ignored)/, 'every status read includes ignored files');
  // Refusal: an edit hidden from status by a skip-worktree or assume-unchanged flag (#435 lens B2).
  assert.ok(step.includes('**no edit is hidden from status**: `git -C WORKTREE ls-files -v` prints no line starting with `S` or a lowercase letter.'));
  // Refusal: an unmerged branch.
  assert.ok(step.includes('**the branch is merged**: `git merge-base --is-ancestor BRANCH origin/BASE` exits 0;'));
  // The removal, unforced, and the honest deny claim.
  assert.ok(step.includes('`git worktree remove WORKTREE` and `git branch -d BRANCH`'));
  assert.ok(step.includes('Never `--force` and never `-D`: the deny floor catches only some spellings of them.'));
  assert.doesNotMatch(step, /git worktree remove\b[^`]*(--force|-f\b)|git branch -D /);
  assert.ok(step.includes('report the refusal and keep the branch'));
  assert.ok(step.includes('keep the worktree and the branch and report which one and why'));
  // The remote is not touched.
  assert.ok(step.includes('**The remote branch is not touched**: no `git push --delete`'));
  assert.doesNotMatch(step.replace('no `git push --delete`', ''), /git push[^`]*--delete|git push[^`]* :/);
  assert.doesNotMatch(step, /gh api[^`]*(-X|--method)[ =]?DELETE[^`]*git\/refs\/heads/i, 'no forge ref deletion');
  assert.ok(skill.replace(/\s+/g, ' ').includes('Every step is an instruction: nothing mechanical runs it.'));
}

test('post-merge removes a merged slice\'s worktree and local branch, unforced (#433)', () => {
  assertCleanupStep(SKILL);
  const prd = fs.readFileSync(path.join(ROOT, 'docs/mhw-product-requirements-document-blueprint-import-concepts.md'), 'utf8')
    .split(/\s+/).join(' ');
  assert.ok(prd.includes('no ignored file that is not regenerable'), 'the PRD target names ignored files');
  assertCleanupStep(SKILL.replace(/\n/g, '\r\n'));
});
