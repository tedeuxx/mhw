# ADR-0054: The method removes local git paths proven merged, never forced, under the owner's confirmation

- **Status:** ~~proposed~~ accepted (ratified by the owner on 2026-12-19, [«sim, ratifico a ADR-0054»](https://github.com/tedeuxx/mhw/issues/692#issuecomment-7870177795))
- **Deciders:** the owner, through the requirements he answered (*"local only, after proof"* for the
  cleanup at merge; *all classes, one confirmation, proof per item* for `/cleanup`), and the acceptance
  criteria of [#435](https://github.com/tedeuxx/mhw/issues/435), which ask for this record; written by
  the developer lane for #435
- **Date:** 2026-12-06
- **Requirements:** [`docs/mhw-product-requirements-document-blueprint-import-concepts.md`](../mhw-product-requirements-document-blueprint-import-concepts.md),
  sections 2.1 and 2.2

## Context and problem

Since #216 the method has told agents to remove a slice's worktree after its merge, but until #433
nothing removed a path with a stated proof. The repository's clone held 53
worktrees and 159 local branches already merged (PRD section 2.1, measured), with the data volume at
83%. Two slices add a new class of act: an agent removing local paths.

- **#433**, the merge skill's *After the merge* step: the executor removes the slice it just merged.
- **#435**, the `/cleanup` command: the owner asks, the agent scans the backlog of merged worktrees and
  merged local branches, and removes what he confirms.

Removing a path is not undone by a later commit. A worktree removed without `--force` still loses its
ignored files: git deletes them with the directory (measured on git 2.52.0 in a throwaway repository,
PR #642's lens; and calibrated again in `test/method/cleanup-command.test.js`). PR #646's lens measured
two more ways to lose a file that pass a plain status check and git's own refusal: a
`status.showUntrackedFiles=no` setting, which hides untracked and ignored files from both, and an edit to
a tracked file flagged skip-worktree or assume-unchanged, which status does not show. A repository ignores exactly the files that
have no other copy: `.env`, `*.local.json`, `auth.json`, `secrets/`.

## Decision drivers

- Nothing that is not proven merged, and nothing that would lose a file, is removed.
- One rule in one wording: the cleanup at merge and `/cleanup` use the same proof.
- The CLI is distribution only (the CLI-native baseline PRD); the act lives in the method, run by each
  agent harness.
- Report at the real evidence level: an instruction is not a control.

## Considered options

1. **An owner-typed command and a skill step, both instructions, through git's own unforced removal
   (chosen).** The proof per item: the head is an ancestor of the integration branch on the remote
   (`git merge-base --is-ancestor`); `git status --porcelain --ignored --untracked-files=normal` shows
   nothing but regenerable ignored entries (`node_modules/`, `__pycache__/`, `.DS_Store`); and
   `git ls-files -v` shows no skip-worktree (`S`) or assume-unchanged (lowercase) file. Removal is
   `git worktree remove` and `git branch -d`, never `--force` or `-D`. A locked worktree is reported,
   never unlocked. The remote is never touched. `/cleanup` acts only after one owner confirmation that
   covers exactly the items its scan listed (read-only after a `git fetch`), and re-checks each item
   just before acting. A worktree whose head is on the base's first-parent line has no commit of its
   own and may be fresh: it is listed apart, outside the default selection.
   *Trade-off:* nothing mechanical runs it or checks it; a session can skip the proof.
2. **A CLI subcommand (`mhw cleanup`) that runs the proof as code.** *Rejected:* the CLI's one purpose
   is distribution (CLI-native baseline PRD, principle 4), and the merge route it would sit beside left
   the CLI at #591.
3. **A hook that refuses an unproven removal.** *Rejected:* hooks are kept for existential risk only
   (the user brief), the act is local, and the deny floor already refuses the forced prefixes.
4. **A raw directory delete.** *Rejected:* the deny floor denies recursive `rm`, and a raw delete skips
   git's own refusals (a locked worktree, a modified or untracked file, an unmerged branch for `-d`).

## Decision outcome

Option 1. `method/skills/merge-pull-request/SKILL.md` carries the step at merge (#433);
`method/commands/cleanup.md` carries `/cleanup` (#435), whose conditions 2 and 3 are the skill's
conditions 2 and 4 word for word. Both classes of #435 are git classes: merged worktrees and merged local branches. Tool caches,
container images and old backups (PRD section 2.2) are the next Issue's classes and are not decided
here.

## Consequences

- Good: git refuses three of the unsafe cases by itself, so a skipped instruction still fails closed
  there: a locked worktree, a modified or untracked file (under default status config only), and `-d`
  on a branch not merged into its upstream, or into `HEAD` when it has none.
- Good: the cases git does not refuse (ignored files, untracked files hidden by
  `status.showUntrackedFiles=no`, edits hidden by skip-worktree or assume-unchanged) are the proof's
  conditions, and `test/method/cleanup-command.test.js` runs the command's own proof lines in a
  throwaway clone against each of them.
- Bad: every condition is an instruction. Where the deny floor is installed it denies only the
  prefixes `git worktree remove --force` and `-f`; it misses a flag after the path, `git -C`,
  `git branch -D` and Kiro CLI 2.x.
- Bad: a worktree an agent has just created and not yet written to is merged by this proof. An agent
  harness's own lock keeps its worktrees out, and `/cleanup` lists one with no commit of its own apart,
  outside the default selection; a fresh worktree cut from an older base commit is protected only by
  the owner reading the scan.
- Bad, a known limit: work reachable only from a worktree's `HEAD` reflog (a commit made and then reset
  away) is lost when the worktree is removed; the proof does not read the reflog.

## Links

- [#433](https://github.com/tedeuxx/mhw/issues/433), PR [#642](https://github.com/tedeuxx/mhw/pull/642):
  the cleanup at merge.
- [#435](https://github.com/tedeuxx/mhw/issues/435): `/cleanup`, git classes.
- [ADR-0016](0016-user-level-deny-floor-rendered-per-harness.md): the deny floor.
- [ADR-0045](0045-delivery-route-on-github-rulesets-and-a-skill.md): the delivery route as a skill.
