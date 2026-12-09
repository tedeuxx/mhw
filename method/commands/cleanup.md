---
name: "cleanup"
description: "Clear what a workstation accumulates: scan read-only and show, per class (merged worktrees, merged local branches, regenerable tool caches, unused container images, old harness-config backups), the count and the size each would free; then, after one owner confirmation, remove only the items proven merged, regenerable or unused, move old backups to a restorable hold instead of deleting them, re-check each item just before acting, and report names and sizes, never contents. Never forces a git or container removal (npm's cache clean, which requires --force, is the one forced command), never unlocks, never prunes, never touches a remote. Use when the owner asks to clean the disk or the leftover worktrees and branches of a repository. Not for the slice just merged (the merge-pull-request skill's After the merge step removes that one)."
purpose: "the worktrees, branches, tool caches, container images and backups a workstation accumulates are cleared under one confirmation, and nothing that is not proven merged, regenerable or unused, or that would lose a file, is removed; old backups are held, never deleted"
example: "/cleanup"
---

Clear the merged worktrees and merged local branches of the repository this session runs in (#435),
and the regenerable tool caches, unused container images and old harness-config backups of this
workstation (#436). Five classes, one scan, one confirmation. ~~Two classes only (#435); tool caches,
container images and old backups are the next Issue's classes, not this command's.~~ *(Struck
2026-12-09, #436: the other three classes are this command's now.)*

## When to use

- The owner asks to free disk, or to clear the leftover worktrees and branches of a repository, the
  tool caches, the unused container images or the old install backups of the workstation. Old backups
  are moved to a hold, which frees nothing until the owner empties it.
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

## The other classes: proof per item

Three more classes (#436). Each is scanned, confirmed and removed with the git classes, under the same
one confirmation. **Every step below reads names, sizes and times, never a file's content**: no command
here opens a cache file, an image layer or a backup.

**Tool caches.** A cache is regenerable when its tool rebuilds it on demand and the tool's own clean
command removes that cache and nothing else. The class is this closed list:

| tool | where its cache is | how it is removed | what the scan measures |
| --- | --- | --- | --- |
| npm | `npm config get cache` | `npm cache clean --force` | `du -sk CACHE/_cacache` (the clean removes only `_cacache`) |
| pip | `python3 -m pip cache dir` | `python3 -m pip cache purge` | `du -sk CACHE`, at most what the purge frees |
| Go build cache | `go env GOCACHE` | `go clean -cache` | `du -sk CACHE`, at most what the clean frees |

A tool that is not installed, whose location command fails, or that prints a path that is not an
existing directory, or that is HOME or `/`, has no item: report it as not found. Homebrew is not in the
list: its clean command also removes old installed versions, which are not a cache. Any other cache is
not in this class. npm refuses to clear its cache without `--force`, as its acknowledgement that the
cache is rebuilt on demand; it overrides no refusal about other data, and it is the one `--force` this
command runs. Measure each cache as its last column says. A location command may write the tool's own
log files; it reads no cache entry.

**Unused container images.** ENGINE is `podman` when it is on the PATH, otherwise `docker`. With
neither, or when `ENGINE version` fails (a stopped virtual machine), the class has no item: report
which. An image is removable only when both hold:

1. **it is dangling**: its ID is a line of `ENGINE image ls --filter dangling=true --no-trunc --quiet`,
   so no name or tag points at it;
2. **no container uses it**: for every container of `ENGINE ps --all --no-trunc --quiet`,
   `ENGINE container inspect --format '{{.Image}}' CONTAINER` prints a different ID. IDs are compared
   without a `sha256:` prefix, which one engine prints and the other does not.

A tagged image is never a candidate, so the images of the portable suite (#442) are kept as long as
they are tagged. Whether an image pulled by digest only counts as dangling differs by engine and is not
measured on a real engine: such an image may be listed, and the owner reads the scan. Measure each image with
`ENGINE image inspect --format '{{.Size}}' IMAGE`, in bytes; layers an image shares with another are
freed only when no image uses them, so the sum is what the class frees at most.

**Old backups.** A harness-config backup is a regular file whose name ends in `.pmhwc-backup`,
`.pmhwc-backup.N` or `.pmhwc-<word>-backup`: the copies `mhw install` keeps beside a file it replaces.
STATE is `$XDG_STATE_HOME` when it is an absolute path, otherwise `~/.local/state` (the install
journal's own rule: a relative value is ignored), and JOURNAL is
`STATE/personal-multi-harness-workstation-configuration/journal`, where `mhw install` opens one file
per run. List the old ones in each root with
`find -H ROOT -maxdepth DEPTH -type f '(' -name '*.pmhwc-backup' -o -name '*.pmhwc-backup.[0-9]*' -o -name '*.pmhwc-*-backup' ')' ! -name '.claude.json.pmhwc-backup' ! -name '.claude.json.pmhwc-mcp-policy-backup' ! -name 'config.toml.pmhwc-backup' ! -name 'config.toml.pmhwc-mcp-policy-backup' ! -name 'mcp.json.pmhwc-backup' ! -name 'mcp.json.pmhwc-mcp-policy-backup' ! -cnewer JOURNAL -print0`,
splitting its output on NUL characters. The roots are HOME with DEPTH 1 (the shell start-up files) and
`~/.claude`, `${CODEX_HOME:-~/.codex}` and `~/.kiro` with DEPTH 4. A root that does not exist has no
item; `-H` follows a root that is a symbolic link, and only the root.

**The MCP configuration backups are never in this class.** `mhw mcp render --scan` reads the backups
of `~/.claude.json`, of the Codex `config.toml` and of the Kiro `settings/mcp.json`, with the
`.pmhwc-backup` and `.pmhwc-mcp-policy-backup` suffixes, to report a plain-text credential; moved to
the hold, one would hide its credential from that scan. The `! -name` terms keep them, and any other
file of the same name in a root, where they are.

A backup is **old** when its status changed before JOURNAL's own modification time, which is when the
newest install run opened its file: `! -cnewer JOURNAL` selects those. The newest run's roll-back reads
the backups that run wrote, and those changed after it opened, so they are never old. When JOURNAL
does not exist, no install run is recorded: replace `! -cnewer JOURNAL` with `-cmin +1440`, so a
backup changed in the last day is kept. A symbolic link is never a candidate (`-type f`), and a backup
outside these roots, or written by root for the admin layer, is not in this class.

**Old backups are held, never deleted.** HOLD is
`STATE/personal-multi-harness-workstation-configuration/cleanup-hold/<UTC time of this run>`, and the
backup at the absolute path BACKUP is held at HELD, which is HOLD followed by BACKUP. A backup is
movable only when `df -P BACKUP STATE` names the same mount point (everything after its fifth column)
on both lines, or,
when STATE does not exist yet, `df -P BACKUP HOME` does: a move inside one filesystem is a rename and
reads nothing, while a move across filesystems copies the content. A backup on another filesystem is
kept and reported. Moving a backup frees nothing on its disk: the class shows the size it moves
(`du -sk BACKUP`), and
emptying the hold is the owner's act, not this command's.

## Scan: read-only after the fetch, per class

After the fetch, run the proof above for every item and write nothing. For each worktree that passes, measure what it
would free with `du -sk WORKTREE`. Show the owner, per class:

| class | count removable | size it would free | kept, and why |
| --- | --- | --- | --- |
| merged worktrees | N | the sum of `du -sk`, in MB or GB | each kept worktree, with the condition that failed or its lock reason |
| no commits of its own (not selected) | N | the sum of `du -sk` | removed only if the owner names this row |
| merged branches | N | none measurable: a merged branch's commits stay reachable from BASE, so deleting the ref frees no object | each kept branch, with the reason |
| tool caches | N | the sum of `du -sk` | each listed tool not found, and why |
| unused container images | N | at most the sum of the image sizes | the engine not found or not answering; each dangling image a container uses |
| old backups (moved to the hold, not deleted) | N | none: the size moved to the hold, which frees nothing until the owner empties it | each backup on another filesystem |

List the removable items by path, branch name, tool name and image ID. Never print a file's content, a diff or a commit
message: names and sizes only.

## Ask the owner, once

One confirmation covers the whole removal. It is a decision, so it takes the form the user brief's
*Escalating to the owner* and the owner overlay set (on this workstation, one native picker with three
options: every item listed, nothing, or one class only).

**The confirmation covers exactly the items listed in the scan.** An item that appears later is not
covered; it waits for the next `/cleanup`.

## Remove: re-check each item just before acting

Worktrees first, then branches, because removing a worktree is what makes its branch a candidate; then
caches, images and backups.

1. **For each confirmed worktree:** run the worktree proof again, including the `locked` line, right
   before acting. If it still holds, run, from the main checkout, `git worktree remove WORKTREE`. If
   any condition now fails, or git refuses, keep it and report which and why.
2. **List the branches again** with the `git for-each-ref` line above. A confirmed branch, or the
   branch of a worktree removed in step 1, is removed only when it still passes the branch proof right
   before acting: run `git branch -d BRANCH`. `git branch -d` checks the branch's upstream when one is set, and
   the main checkout's `HEAD` otherwise, so it may still refuse (for example a local `rc/next` behind
   `origin/rc/next`): the proof already showed the merge, so report the refusal and keep the branch.
3. **For each confirmed cache:** run its location command again right before acting. If it prints the
   same path and that path is still an existing directory, run the tool's own clean command from the
   table; otherwise keep it and report why.
4. **For each confirmed image:** run both image conditions again right before acting. If both still
   hold, run `ENGINE image rm IMAGE`. If either now fails, or the engine refuses (it refuses an image a
   container uses), keep it and report which and why.
5. **For each confirmed backup:** run its `find` line and the `df -P` check again right before acting,
   and check that nothing is at HELD yet. If all still hold, run `mkdir -p HELD_DIR` (HELD_DIR is HELD's
   parent directory), then `chmod 700 HOLD`, then `mv -n BACKUP HELD`. The move is done only when BACKUP
   is gone and HELD exists; otherwise report it. To restore one, run `mv -n HELD BACKUP`.

On a container engine, never `-f`, `--force` or a `prune`.

Never `--force`, `-f` or `-D`. A forced removal is denied by prefix where the deny floor is installed,
and the prefix misses a flag after the path, `git -C`, `git branch -D` and Kiro 2.x, so this is an
instruction. The one `--force` this command runs is npm's, in the cache table, for the reason given
there.

## Report

Per class: how many were removed and the size freed (the `du -sk` figures of the removed worktrees, the
caches' before-and-after difference, the sizes of the removed images), and each item kept with its reason. For the backups:
how many were moved, the size moved, the hold's path (HOLD) and the restore command, `mv -n HELD BACKUP`,
stated as freeing nothing until the owner empties the hold; and for each held backup its original path
and the file it copies (its name without the suffix). Say that a `.pmhwc-allow-backup` is the only
record of the allow entries a policy retired. The size freed by a cache is its `du -sk` before the
clean less its `du -sk` after. Sizes and names only, never contents.

## What this command never does

- It never removes anything before the owner's one confirmation, and never an item the scan did not
  list.
- It never forces a git or container removal, never unlocks a worktree and never prunes one. The one
  forced command it runs is npm's cache clean, which npm refuses without `--force`.
- It never runs a container engine's `prune`, never passes it `-f` or `--force`, and never removes a
  tagged image.
- It never deletes a backup: it moves an old one to the hold, inside one filesystem.
- It never reads a cache file, an image layer or a backup: no `cat`, no `head`, no hash.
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

The three other classes are instructions too. Their removal is each tool's own command, which
removes only its own cache, an engine's unforced `image rm`, which refuses an image a container uses,
and a `mv -n` rename, which never overwrites. Nothing stops a session running a container engine's
`prune`, a forced `image rm` or another tool's cache command: the deny floor lists none of them.

**A known limit: a cache in use.** Clearing a tool's cache while an install by that tool is running may
make that install fail; run it again.

**A known limit: work reachable only from a worktree's reflog.** A commit made in a worktree and then
reset away is reachable only from that worktree's `HEAD` reflog, which the proof does not read, and
removing the worktree loses it.
