---
name: "cleanup"
description: "Clear the local git backlog of merged work: scan read-only and show, per class (merged worktrees, merged local branches), the count and the size each would free; then, after one owner confirmation, remove only the items proven merged, re-checking each item just before acting, and report sizes, never contents. Never forces, never unlocks, never touches a remote. Use when the owner asks to clean the disk or the leftover worktrees and branches of a repository. Not for the slice just merged (the merge-pull-request skill's After the merge step removes that one)."
purpose: "the worktrees and local branches that merged slices leave behind are cleared under one confirmation, and nothing that is not proven merged, or that would lose a file, is touched"
example: "/cleanup"
---

Clear the merged worktrees and merged local branches of the repository this session runs in. Two
classes only (#435); tool caches, container images and old backups are the next Issue's classes, not
this command's.

## When to use

- The owner asks to free disk, or to clear the leftover worktrees and branches of a repository.
- Not for the slice that has just merged: the `merge-pull-request` skill's *After the merge* step
  removes that slice's worktree and branch (#433). This command clears the backlog that step leaves.

## The base: what "merged" means here

Run `git fetch origin` first: it is the one write this command makes before the owner's confirmation,
and it writes only remote-tracking refs and `FETCH_HEAD` (git may also pack objects). **BASE** is `origin/<integration branch>` where the repository declares
one (`origin/rc/next` in this workstation's repository), otherwise `origin/<trunk>`. An item is merged
when its head is an ancestor of BASE: the same merged-head proof the *After the merge* step uses
(its condition 3), applied to every item instead of to one pull request's head.

## The proof, per item

**Worktrees.** List them with `git worktree list --porcelain`. Never a candidate: the first entry (the
main checkout), the worktree this session runs in and any other worktree this session created, and an
entry carrying a `locked` line. A worktree
locked by an agent harness (a reason such as `claude agent …`) belongs to a running or stopped agent:
report it with its reason and keep it. Never run `git worktree unlock` and never pass `-f`. An entry
carrying a `prunable` line has no directory left: report it, and do not prune it here.

A worktree is removable only when all three hold:

1. **its head is merged**: `git -C WORKTREE merge-base --is-ancestor HEAD BASE` exits 0;
2. **nothing would be lost**: `git -C WORKTREE status --porcelain --ignored --untracked-files=normal` prints no line but `!!` entries, and every `!!` entry is regenerable (`node_modules/`, `__pycache__/`, `.DS_Store`), matched on the entry's last path segment, so `app/node_modules/` is regenerable.

Condition 2 is the *After the merge* step's condition 2, word for word, and it exists for the same
reason: an unforced `git worktree remove` deletes ignored files, and a repository ignores local-only
files (`.env`, `*.local.json`, `auth.json`, `secrets/`). Any other `!!` path, or any line that is not
`!!`, keeps the worktree; report its path and how many entries kept it.
`--untracked-files=normal` is there because a `status.showUntrackedFiles=no` setting, in any config
layer, hides untracked and ignored files from `status` and from git's own refusal alike.

3. **no edit is hidden from status**: `git -C WORKTREE ls-files -v` prints no line starting with `S` or a lowercase letter.

Condition 3 is the *After the merge* step's condition 4, word for word. A tracked file flagged
skip-worktree (`S`) or assume-unchanged (a lowercase letter) can be edited without `status` showing
it, and an unforced `git worktree remove` deletes the edit. Any such line keeps the worktree; report
its path and how many files are flagged. In a sparse checkout every worktree shows `S` lines, so every
one is kept: the safe direction.

**No commits of its own.** A worktree that passes the three conditions but whose head is on BASE's
first-parent line (the head is a line of `git rev-list --first-parent BASE`) was cut from BASE and has
no commit of its own yet: it may be a fresh worktree an agent is about to use. List it in its own row,
outside the default selection: the confirmation below does not cover it unless the owner's answer
names that row.

**Branches.** List them with `git for-each-ref --format='%(refname:short)%09%(worktreepath)' refs/heads`.
Never a candidate: a branch with a worktree path (it is checked out somewhere; it becomes a candidate
only once that worktree is gone), the trunk, and the integration branch. A branch is removable only
when **it is merged**: `git merge-base --is-ancestor BRANCH BASE` exits 0.

## Scan: read-only after the fetch, per class

After the fetch, run the proof above for every item and write nothing. For each worktree that passes, measure what it
would free with `du -sk WORKTREE`. Show the owner, per class:

| class | count removable | size it would free | kept, and why |
| --- | --- | --- | --- |
| merged worktrees | N | the sum of `du -sk`, in MB or GB | each kept worktree, with the condition that failed or its lock reason |
| no commits of its own (not selected) | N | the sum of `du -sk` | removed only if the owner names this row |
| merged branches | N | none measurable: a merged branch's commits stay reachable from BASE, so deleting the ref frees no object | each kept branch, with the reason |

List the removable items by path and branch name. Never print a file's content, a diff or a commit
message: names and sizes only.

## Ask the owner, once

One confirmation covers the whole removal. It is a decision, so it takes the form the user brief's
*Escalating to the owner* and the owner overlay set (on this workstation, one native picker with three
options: every item listed, nothing, or one class only).

**The confirmation covers exactly the items listed in the scan.** An item that appears later is not
covered; it waits for the next `/cleanup`.

## Remove: re-check each item just before acting

Worktrees first, then branches, because removing a worktree is what makes its branch a candidate.

1. **For each confirmed worktree:** run the worktree proof again, including the `locked` line, right
   before acting. If it still holds, run, from the main checkout, `git worktree remove WORKTREE`. If
   any condition now fails, or git refuses, keep it and report which and why.
2. **List the branches again** with the `git for-each-ref` line above. A confirmed branch, or the
   branch of a worktree removed in step 1, is removed only when it still passes the branch proof right
   before acting: run `git branch -d BRANCH`. `git branch -d` checks the branch's upstream when one is set, and
   the main checkout's `HEAD` otherwise, so it may still refuse (for example a local `rc/next` behind
   `origin/rc/next`): the proof already showed the merge, so report the refusal and keep the branch.

Never `--force`, `-f` or `-D`. A forced removal is denied by prefix where the deny floor is installed,
and the prefix misses a flag after the path, `git -C`, `git branch -D` and Kiro 2.x, so this is an
instruction.

## Report

Per class: how many were removed and the size freed (the `du -sk` figures of the removed worktrees),
and each item kept with its reason. Sizes and names only, never contents.

## What this command never does

- It never removes anything before the owner's one confirmation, and never an item the scan did not
  list.
- It never forces a removal, never unlocks a worktree and never prunes one.
- **The remote is not touched**: no `git push --delete`, no branch deletion on the forge.
- It never merges, publishes or releases anything, and it never adds a hook.
- It never opens an Issue for what it finds; a finding goes to the owner in the report.

## What nothing enforces

Every rule here is an instruction: no hook or check runs this command, and none observes that the
confirmation came before the removal. Git itself refuses three things the proof also refuses: removing
a locked worktree, removing a worktree with modified or untracked files (under default status config
only), and deleting with `-d` a branch not merged into its upstream, or into `HEAD` when it has none.
It does not refuse removing a worktree whose only extra files are ignored, whose untracked files a
`status.showUntrackedFiles=no` setting hides, or whose edits sit in skip-worktree or assume-unchanged
files: conditions 2 and 3 cover those.

**A known limit: work reachable only from a worktree's reflog.** A commit made in a worktree and then
reset away is reachable only from that worktree's `HEAD` reflog, which the proof does not read, and
removing the worktree loses it.
