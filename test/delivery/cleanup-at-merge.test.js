// #433: after a slice merges into rc/next, the merge-pull-request skill's After-the-merge step removes
// the slice's worktree and local branch, under three refusals, never forced, never touching the remote.
// The step is an instruction (owner ruling on #433, 2026-12-05), so the test pins its text.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SKILL = fs.readFileSync(path.join(ROOT, 'method/skills/merge-pull-request/SKILL.md'), 'utf8');

/** The `## <heading>` section, CRLF normalised, whitespace collapsed. @param {string} text @param {string} heading */
const sectionOf = (text, heading) => {
  const body = text.replace(/\r\n?/g, '\n').split('\n## ' + heading)[1];
  return body === undefined ? '' : body.split('\n## ')[0].split(/\s+/).filter(Boolean).join(' ');
};

/** @param {string} skill */
function assertCleanupStep(skill) {
  const step = sectionOf(skill, 'After the merge')
    .split('**A slice into `rc/next`: remove its worktree and local branch** (#433).')[1];
  assert.ok(step, 'the cleanup step sits in After the merge');
  // Refusal: a worktree outside this repository, or not this session's.
  assert.ok(step.includes('Only a worktree this session created for the slice, registered in this repository (`git worktree list --porcelain`), and never the main checkout.'));
  // Refusal: a moved head.
  assert.ok(step.includes('**the merged head is the local head**: `git -C WORKTREE rev-parse HEAD` equals the `headRefOid` the merge was pinned to'));
  // Refusal: an uncommitted file.
  assert.ok(step.includes('**nothing is uncommitted**: `git -C WORKTREE status --porcelain` prints nothing.'));
  // The removal, unforced.
  assert.ok(step.includes('`git worktree remove WORKTREE` and `git branch -d BRANCH`'));
  assert.ok(step.includes('Never `--force` and never `-D`'));
  assert.doesNotMatch(step, /git worktree remove (--force|-f)|git branch -D/);
  assert.ok(step.includes('keep the worktree and the branch and report which one and why'));
  // The remote is not touched.
  assert.ok(step.includes('**The remote branch is not touched**: no `git push --delete`'));
  assert.ok(step.includes('This step is an instruction; nothing mechanical runs it.'));
}

test('the merge skill removes a merged slice\'s worktree and local branch, unforced (#433)', () => {
  assertCleanupStep(SKILL);
  assertCleanupStep(SKILL.replace(/\n/g, '\r\n'));
});
