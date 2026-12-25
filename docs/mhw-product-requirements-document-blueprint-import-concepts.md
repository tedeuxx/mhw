# Blueprint import, concepts only: Product Requirements Document

Fifteen working-method and distribution concepts, taken from an external harness blueprint at the level
of the problem each one solves, and aligned with the owner one item at a time.

- **Status:** agreed with the owner in an alignment interview on 2026-11-07 (`/blueprint import`).
  Nothing here is decided beyond the answers recorded below.
- **Source:** an external blueprint in scenario form, describing another harness. The owner decided it
  enters **as concepts only**: its design, terms and anything tied to its environment stay out. No
  name, path or term of that source appears in this document.
- **How to read it:** each item states the problem, the agreed target behaviour, the evidence seen in
  this repository and the owner's answer. The order of the work will live in Issues
  (`prd-to-issues`).
- **Parent document:** [the project requirements document](mhw-product-requirements-document-project.md).
  Nothing here weakens the personal policy floor.

## Evidence level

**Everything in this document is *written*. Nothing is built, installed, loaded or enforced.** Each
"measured" figure below was read on 2026-11-07 on the reference machine, with the command given.

## 1. Distribution and installer

### 1.1 Recoverable install

- **Problem:** `mhw install` shows the change, waits for RETURN and keeps backups, and `mhw uninstall`
  restores. An install that stops part-way (a refused password, an error, an interrupt) has no
  automatic way back to its previous state.
- **Target:** every write of an install run is recorded as it happens (paths and digests only, never
  content). ~~`mhw recover` rolls the newest incomplete run back from its backups, after one
  confirmation.~~ *(Struck 2026-12-06, #551, the owner's ruling* "Dentro do install" *on
  [#551](https://github.com/tedeuxx/mhw/issues/551#issuecomment-7464577137): no seventh command.)*
  `mhw install`, on finding the newest incomplete run, rolls it back from its backups after one
  confirmation. `mhw status` names an incomplete run.
- **Owner's answer:** record and recover.
- **Built, the record (2026-12-06, [#550](https://github.com/tedeuxx/mhw/issues/550)):** the file writes of
  `mhw install`'s steps are recorded as they happen in a journal under `${XDG_STATE_HOME:-~/.local/state}`
  (paths and SHA-256 digests only; the npx route's `npm pack` and `npm install -g`, directories, modes and
  the Windows installer are not, per ADR-0053's Consequences),
  and `mhw status` names a run that stopped part-way, naming `mhw install` as the command that ~~finishes it
  until `mhw recover` ([#551](https://github.com/tedeuxx/mhw/issues/551)) lands~~ rolls it back or finishes it
  ([ADR-0053](adr/0053-install-records-every-write-in-a-journal.md)). *Written and tested*, not installed.
- **Built, the roll-back (2026-12-06, [#551](https://github.com/tedeuxx/mhw/issues/551)):** before its own
  plan, `mhw install` offers to roll the newest stopped run back. It asks once, in a terminal, and only `y`
  rolls back. Each restored file is then verified by its digest. With `--yes` or no terminal it never rolls
  back: it says so and goes on, and the install that goes on finishes the stopped run. Files changed after
  the run, files with no backup and the system-wide files are left and named. `mhw uninstall` supersedes a
  stopped run. Details in [ADR-0053, Amendment](adr/0053-install-records-every-write-in-a-journal.md#amendment-2026-12-06-551-the-roll-back-is-inside-mhw-install).
  *Written and tested*, not installed.

### 1.2 Post-install verification

- **Problem:** `mhw status` reports "evidence: installed; loaded and enforced need a session canary".
  The canary is entirely manual.
- **Target:** ~~`mhw verify`~~ `mhw check --verify` measures each check that needs no person, one line each. For each remaining
  item it prints the one manual step. It raises the evidence from *installed* to *loaded* only where
  the check actually measured it. It never writes the station.
- **Owner's answer:** in.
- *Amended 2026-12-08 ([#596](https://github.com/tedeuxx/mhw/issues/596), the owner's ruling «Dentro do check»):*
  the command is `mhw check --verify`, so the CLI keeps six public commands; `mhw verify` is refused with a
  line naming the option. The checks, their evidence levels and the manual steps are unchanged.
- **Built (2026-12-05, [#429](https://github.com/tedeuxx/mhw/issues/429)):** `mhw verify` (macOS and Linux),
  *written and tested*, not installed. Its fixed list: the user layer's files, each harness's brief, deny
  floor and prompt hook. Only the Codex brief and deny floor are measured to *loaded* (`codex debug
  prompt-input`, `codex execpolicy check`, no login and no model call); every other item stays at *installed*
  at most, and drops to *none* when its installed file is missing, when its prompt hook check fails, or, for a
  brief or deny floor item not measured to *loaded*, when the user layer differs, and each harness item prints
  its manual step; the user layer item prints the fix command instead. Codex writes into its own home on every
  run (measured on codex-cli 0.163.0), so its probes run in a throwaway one, outside HOME. This narrows the
  target's "never writes the station" to "nothing in HOME".

### 1.3 First-run tour

- **Problem:** the policy set must be replicable by other people. Nothing introduces the commands to a
  first-time user.
- **Target:** `/welcome`, one short card per command (what it is for, a one-line example), ending with
  the glossary. It is **generated** from the command sources, and a check fails when the tour is stale.
- **Owner's answer:** in, generated.

## 2. Workstation hygiene

### 2.1 Cleanup at merge

- **Problem, measured:** this clone holds 53 worktrees (`git worktree list | wc -l`) and 159 local
  branches already merged into `rc/next` (`git branch --merged rc/next | wc -l`). Nothing in
  `workspace/` or `method/` removes them.
- **Target:** after a slice merges, ~~`delivery.py merge`~~ ~~`mhw delivery merge` (Node since #474)~~
  the executor, by the `merge-pull-request` skill's *After the merge* step (#433; the CLI command left
  at #591), removes that slice's worktree and local branch.
  It does so only when the merged head equals the local head, the branch is merged, and nothing
  ~~is uncommitted~~ would be lost: no uncommitted file, and no ignored file that is not regenerable
  (an unforced `git worktree remove` deletes ignored files). The remote
  branch is not touched.
- **Owner's answer:** local only, after proof.

### 2.2 `/cleanup`

- **Problem, measured:** the backlog that 2.1 does not clear: the figures above, and the data volume at
  83% (`df -h ~`).
- **Target:** one read-only scan per class showing what each would free: merged worktrees, merged
  branches, tool caches, unused container images and old backups. **One confirmation from the owner.**
  Then the agent removes only what is proven merged or regenerable, re-checks each item just before
  acting, and reports sizes, never contents.
- **Owner's answer:** all classes, against the recommendation to start with git only. The single
  confirmation and the proof per item are therefore mandatory.
- **Built, git classes ([#435](https://github.com/tedeuxx/mhw/issues/435)):** the `/cleanup` command
  scans merged worktrees and merged local branches, and removes them under one confirmation with the
  proof of section 2.1 ([ADR-0054](adr/0054-the-method-removes-local-git-paths-proven-merged.md),
  proposed). ~~Tool caches, container images and old backups are not built yet.~~ *Written and tested*;
  not installed.
- **Built, other classes ([#436](https://github.com/tedeuxx/mhw/issues/436)):** the same scan and the
  same one confirmation cover the npm, pip and Go build caches (each removed by the tool's own clean
  command), dangling container images no container uses (an unforced `image rm`, never a `prune`; tagged
  images, the portable suite's included, are kept), and the install backups older than the newest install
  run (not the MCP configuration backups the MCP scan reads), which are moved to a restorable hold, never
  deleted. No step reads a file's content
  ([ADR-0063](adr/0063-cleanup-clears-regenerable-caches-dangling-images-and-holds-old-backups.md),
  proposed). *Written and tested*; not installed.

## 3. The delivery loop

### 3.1 Selection reads its own inventory

- **Problem:** `scrum-master` holds no tools, so the main session assembles the pool by hand. An item
  left out disappears from the selection without anyone noticing.
- **Target:** `scrum-master` gains **read-only** access to Issues, pull requests and branches, and
  still writes nothing.
- **Owner's answer:** read-only.

### 3.2 Parallel builds

- **Problem:** `scrum-master` prefers a smaller set over a colliding one, and any shared file counts as
  a collision.
- **Target:** no shared file bars a selection between the drain's own slices. The later pull request
  merges its base, keeps both sides and **re-runs every gate**, which catches a semantic coupling.
- **Owner's answer:** maximal parallelism, against the recommendation of a declared list of
  additive-only files.

### 3.3 Builder done means nothing running

- **Problem:** a builder can report done while a background process can still push. The SHA-pinned
  verdict and merge catch it, but only after a review was spent.
- **Target:** the builder declares that no background process is left. The main session confirms the
  head did not move between "done" and the call to `quality-assurance`.
- **Owner's answer:** both.

### 3.4 Issue closing

- **Problem:** slices merge into `rc/next`, and GitHub runs a closing keyword only on a merge into the
  default branch. A slice's Issue ~~stays open until the release candidate lands, unless it is closed by
  hand~~ stays open, even after the release candidate lands, unless it is closed.
- **Target:** ~~`delivery.py merge`~~ ~~`mhw delivery merge` (Node since #474)~~ the executor, by the
  `merge-pull-request` skill's *After the merge* step (#434; the CLI command left at #591), closes the slice's Issue right after the merge into `rc/next`. Commits
  keep a non-closing `Refs #N`.
- **Owner's answer:** at the slice merge.

### 3.5 Sprint status

- **Problem, observed:** on 2026-11-07 the owner asked for the sprint backlog and the table was
  assembled by hand.
- **Target:** `/autonomy status`, one read-only screen from fresh queries showing items by state
  (merged, in review, in build, blocked) and points delivered against committed. Every number carries
  the command that produced it.
- **Owner's answer:** in.

### 3.6 Session self-analysis

- **Problem:** lessons from one session wait for the iteration retrospective.
- **Target:** an owner command that reads the session's own evidence: blocks, rework, the owner's
  corrections, and rules not followed. It proposes a short list, each item citing a real artifact,
  and searches for an existing Issue first. It **opens nothing without the owner's confirmation**.
- **Owner's answer:** it proposes, the owner opens.
- **Removed (decision 47 of the [project requirements](mhw-product-requirements-document-project.md)).**
  What follows describes the command while it was shipped.
- **Built ([#441](https://github.com/tedeuxx/mhw/issues/441)):** `/session-lessons` reads only the
  session's tracker artifacts (the owner's choice on 2026-12-05, *"Artefatos do tracker"*), never an
  agent harness transcript, proposes at most three lessons each citing its artifact, searches the open
  Issues first, and opens or posts nothing without the owner's confirmation of each item. *Written and
  tested: the tests check the command's text, not a session's behaviour; reading no transcript and
  opening nothing unconfirmed are instructions.*

### 3.7 Local test environment

- **Problem:** local and CI runs can differ in tool versions.
- **Target:** the **portable** part of the suite runs in a container with the CI's operating system and
  tool versions, at the station's **native** CPU architecture, with no emulation. The macOS-specific
  part (launchd, zsh, the admin installer, the paste wrapper) stays on the host, which is the reference
  platform. A pull request carries one local-pass marker naming the head SHA for both parts, and
  `quality-assurance` requires it. Related: [the agent runtime document](mhw-product-requirements-document-agent-runtime.md).
- **Owner's answer:** the portable part only. In his words: *"it makes no sense to have to run on the
  CI's CPU architecture."*

## 4. Records and conversation

### 4.1 Generated ADR index

- **Problem:** `docs/adr/README.md` ~~is~~ was hand-written. No duplicate number and no merge conflict were
  found (`ls docs/adr`, last 30 merges), but parallel builds (3.2) raise the risk.
- **Target:** the index is generated from the records, and a check fails when it is stale.
- **Owner's answer:** generate, against the recommendation to leave it out.
- **Built ([#430](https://github.com/tedeuxx/mhw/issues/430)):** `node docs/adr/generate-index.js`
  writes the table from each record's title and `Status` field and refuses a duplicate number;
  `test/adr-index.test.js`, in `npm test`, fails while the committed table is stale. The owner asks
  stay hand-written, as the index says. *Written and tested.*

### 4.2 Short vocabulary and labels

- **Target:** every reference carries a short label (`#456 (ADRs)`), never a bare number. Words at the
  start of an owner message have a fixed effect: register, decide, explain, status, pause, another.
  **No word is an approval:** "decide" records a decision and does not authorise an act the floor asks
  about or denies.
- **Owner's answer:** vocabulary and labels.

### 4.3 Scenario line

- **Target:** every question opens with one or two plain lines on what is happening and why it matters,
  written in the chat just before the picker. The question stem keeps its 280-character limit.
- **Owner's answer:** outside the stem.

## 5. Left out

From the source, outside this repository's scope by the owner's decision that it enters as concepts
only: escalation through an external chat service, installing agent harnesses, and a third-party
server registry. None of them is described further here.

## 6. Decision records owed by the build

The build owes an ADR, or an amendment, for each item that crosses the significance gate: 1.1 (a new
installer behaviour), 2.2 (a new tool class acting on local paths), 3.1 (a persona's grant), 3.2 and
3.4 (the delivery contract), 3.7 (a review precondition) and 4.1 (a cross-cutting pattern).
