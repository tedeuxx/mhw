# Workspace delivery route

`workspace/session-policy.json` declares how a change in this repository reaches a release. There is
no session-type intake: a session starts on the owner's first prompt, with no picker and no startup
hook (owner, 2026-10-05, Issue #60: *"eu removeria. achei que traz mais problemas do que solucao."*).
Do not write prompts, answers or transcripts to a session ledger.

## Who merges what

The owner's first rule (2026-10-05, Issue #60): *"os agentes mergeiam no rc/next, só o RC espera mim"*. What changed since is below.

- **A slice** is a pull request into the integration branch `rc/next`. Agents merge it on their own
  once the review gate passes: every required check green, the independent lens the change needs
  posted, and the gate's verdict at the PR's current head. No repeated owner approval is needed for
  this. *(2026-12-28, #818: a verdict and a lens marker from an earlier head also count when only the base moved, by the
  `github` skill, *When only the base moved*, and [ADR-0085](../docs/adr/0085-a-review-stays-valid-when-only-the-base-moved.md),
  in force once a release carries it to `main`.)*
- **The release candidate** is the pull request `rc/next` → `main`. ~~It waits for the owner: no agent
  merges it without his explicit go.~~ *(Struck 2026-12-19, #699: PRD revision 5, decisions 2, 3, 6 and
  7.)* `quality-assurance` merges it too. **It decides a high-risk one too** (the owner's decision of 2026-12-26,
  [ADR-0080](../docs/adr/0080-the-gate-decides-releases-and-lens-escalations-in-this-repository.md)):
  this repository is not a production environment. That holds once a release carries the contract's `gate-decides` to `main`; **a candidate that gives the gate more
  authority, with no cited go on its slice, waits for him, whatever its risk.** Until that release, the older rule applies: **a low-risk candidate merges on its own**, under the same
  written criteria as a slice; **a high-risk one waits for the owner's go**: his own comment
  authorizing the merge, whose URL the gate's verdict at the same head cites before `quality-assurance`
  executes it (#133), **or his own merge of it** while the gate's newest verdict at its head is
  `APPROVE-PENDING-HUMAN`: that merge is his go, and nobody asks him for a comment or posts a re-verdict (#737, owner decision 2026-12-20,
  https://github.com/tedeuxx/phw/issues/737#issuecomment-7889334071). **On this repository the second way is closed**: the `main`
  ruleset has no bypass, so ask him for the comment (*Releasing the candidate*, step 2). High risk is `semver:major`, or a change to the deny floor, the hooks, the global
  brief, the admin installer or the merge route itself, as the `github` skill's rule states and
  `node .github/scripts/release-risk.js` computes; what it cannot compute is high. After that merge, the
  install and the fresh-session canary are his.
- **Every request for an owner act carries its full URL** (decision 31): a go, a ratification, an
  install or a credential is asked as the act and the link, never a bare `#N`.
- **A criterion not met is rework, not new work** (decision 32,
  [comment](https://github.com/tedeuxx/phw/issues/682#issuecomment-7870653027)): the gate's verdict is
  `REQUEST-CHANGES` naming each unmet criterion, and `software-engineer` fixes it on the same branch and the
  same pull request; it is never a new Issue and never an escalation to the owner.

Every merge is a real merge commit, never a squash or a rebase. A blocked or unfinished slice stays
pending; a pause for questions publishes nothing.

## Publishing a slice

1. Run the relevant local checks, inspect the diff, and commit all intended non-secret changes on a
   feature branch cut from a fresh `origin/rc/next`. Do not sweep unrelated work into the commit.
2. Push normally, open the PR with `--base rc/next`, and give it exactly one
   `semver:major|minor|patch` label: ~~**major** for a breaking change (something that worked stops
   working the same way for an existing user), **minor** for a new functionality, **patch** for a
   bug fix or an incremental change to something that already exists, docs, tests and CI included
   (ADR-0002, 2026-10-10 amendment)~~ **major** only for a break of the public interface (a command
   or option of the `phw` CLI is removed or changes meaning, or the overlay schema the user writes
   becomes incompatible), **minor** for a new functionality, including a new control, skill or
   harness, **patch** for a fix or an incremental change to something that exists (method, skills,
   briefs, controls, docs, tests, CI) (ADR-0002, 2026-11-23 amendment, ~~awaiting the owner's
   ratification~~ ratified by the owner on 2026-11-23). The
   release-candidate PR carries the largest part among the changes it contains.

   ~~**The local pass** (#442, [ADR-0068](../docs/adr/0068-a-local-pass-marker-at-the-head-is-a-review-precondition.md),
   proposed)~~ **The local pass is optional since #699** (ADR-0068 superseded by the owner's ruling of
   2026-12-19, [«Superar pelo CI»](https://github.com/tedeuxx/phw/issues/692#issuecomment-7870284985)):
   the CI regression stack is the evidence, `session-policy.json` no longer declares `local_pass`, and
   the review gate neither requires a marker nor reads a cloud exemption line. What follows is how the
   optional run works; the struck clauses are what the gate used to require. On the station, run `node test/portable/run.js --marker=FILE` at the head you pushed,
   and post FILE on the PR with `gh pr comment N --body-file FILE`. It runs the whole suite in a
   digest-pinned Ubuntu container at the Mac's own CPU architecture (CI's Ubuntu and Node, no
   emulation) and the macOS-specific files of `test/portable/boundary.json` on the Mac with CI's Node,
   both against a clone of HEAD, and writes the marker only when both pass. ~~`local_pass` in
   `session-policy.json` declares it, and the review gate requires a marker naming the head it reviews,
   posted by the account in `local_pass.author` (comments by any other account are ignored: the
   repository is public). A moved head needs a new run.~~ Any session on the station may run it at the
   PR's head and post the marker. It needs macOS and Podman (measured, Podman 5.7.1) or Docker (*not
   measured*); CI stays the authority.

   **CI runs on Linux for a slice and on Linux and macOS for the release candidate; it never runs on
   Windows.** The `macos-node`, `macos-suites` and `macos-canary` jobs run only on the pull request into
   `main`. `delivery-ci` accepts them as skipped on a slice and fails if one is skipped on the release
   candidate. A defect only macOS shows is therefore found at the release candidate, so on a slice that
   touches macOS behaviour the optional run above is the only macOS evidence before it.

   ~~**A PR built in a cloud session (no Mac) is exempt and relies on CI** (the owner's ruling,
   *"Isentar a nuvem"*, [#666](https://github.com/tedeuxx/mhw/pull/666#issuecomment-7638375788)): put
   the line in `local_pass.cloud_exemption` in the PR body, at column 0, exactly. The gate honours it on
   a PR opened by `local_pass.author`. **That line is the author's claim; nothing verifies where the
   session ran.**~~ *(Struck #699: with no local pass required there is nothing to be exempt from. Until
   a release carrying this change is installed, a gate reading an older brief still asks for the line,
   so a cloud-built PR keeps it at column 0 until then.)*
3. After CI and the review gate, the executor merges by the `github` method skill
   (#591, [ADR-0045](../docs/adr/0045-delivery-route-on-github-rulesets-and-a-skill.md)).
   ~~run `./mhw delivery merge --pr NUMBER` from the slice branch checkout~~ *(struck 2026-11-23:
   `phw delivery` left the CLI.)* The skill names every condition the removed command checked and says
   which of them GitHub holds and which are steps. GitHub holds them through the rulesets declared in
   `global/github-repo-settings.json`: on `rc/next` they require `delivery-ci` (every job the `tests`
   workflow aggregates, so a "CLEAN" PR on which no tests ran cannot merge), `scan`,
   `semver-label` (on both bases since #591), Sonar and three review statuses, plus a pull request,
   merge commits only and an up-to-date head (a stale or conflicting head is refused). `rc/next` also
   requires `review/issue`, since 2026-12-31 (#854). The skill's
   steps hold the rest: no other check pending or failed (`gh pr checks`), a clean merge state read and
   named, and the owner's go on a hold that is still his (his cited comment, or his own merge while
   the newest verdict at that head is `APPROVE-PENDING-HUMAN`, #737; without a bypass on `main`, GitHub refuses
   the second, see *Releasing the candidate*, step 2). Then one command, a real merge commit
   pinned to the head that was reviewed:

   ```
   gh pr merge N --merge --match-head-commit SHA
   ```

   In a Claude Code cloud session `gh pr merge` is refused (GraphQL returns 403), so there the same act
   is `gh api repos/OWNER/REPO/pulls/N/merge -X PUT -f merge_method=merge -f sha=SHA`, which the
   baseline's `gh api` rule set allows since ADR-0070's 2026-12-19 amendment; the review endpoint stays
   denied.

   After a slice merges into `rc/next`, the executor closes the Issues on the gate verdict's `closes:`
   line, citing the merge commit, by the `post-merge` skill (#434). GitHub runs closing
   keywords only on the default branch, the release candidate's body carries none, and commits keep a
   non-closing `Refs #N` by convention, so that step is the close a slice relies on (a stray closing
   keyword in a commit message still closes its Issue when the release candidate merges).

   **The three review statuses** are posted on the PR's current head by
   `.github/workflows/review-status.yml`, which runs `.github/scripts/review-status.js`: `review/route`
   (a slice from its own branch into `rc/next`; into `main` only from `rc/next`; never from another
   repository), `review/quality-assurance` and, on `rc/next`, `review/harness-engineer`. The last two read the
   review gate from the PR's comments. Only a strict header at the very top of a comment counts: the
   **first four lines** of the gate's verdict, the **first three lines** of the lens marker. Lines are
   compared whole, and nothing below the header is read, so text in a fence, a blockquote or the prose
   can neither supply nor override a verdict. The newest trusted comment that opens with each envelope
   wins, so a later `REQUEST-CHANGES`, a later open lens or a later malformed header turns the status
   red. `quality-assurance` must open its comment with these four lines, the method's required verdict
   shape. Line 2 is `APPROVE-AND-MERGE`, the one clearance literal; any other literal refuses, and the
   boundary literal retired at #134 is refused by name ~~(a verdict is head-scoped, so a merge always
   needs a fresh one)~~ *(struck 2026-12-28, #818: a verdict also counts at a later head when only the base moved;
   `quality-assurance`'s with no `authorization:` line, never on the release candidate or on a diff in `iac/`)*. The verdict's whole shape, with what follows line 4, is in the `quality-gate` skill,
   *The verdict*. Line 4 is `owner-check: none` or `owner-check:` followed by the one live act the
   owner should do after the merge; a verdict without it is malformed and refuses. Anything may follow
   line 4.

   ```
   <!-- gatekeeper-verdict: quality-assurance -->
   APPROVE-AND-MERGE
   head: <the full 40-character head SHA>
   owner-check: none
   ```

   **`review/issue`** (#852, ADR-0086) is posted by the same script, on a pull request into `rc/next`
   only. It is success when one Issue the pull request references (the selector of the `github` skill) is an
   open Issue of this repository, carries `ready`, and holds a trusted `worklog-event:v1` for that Issue,
   stage `build`, of type `checkpoint`, `handoff` or `outcome`, whose `evidence` has the pull request's whole
   URL. `usage` is never read. When no Issue qualifies, it is `failure` if the body references none, or each
   number it references is closed, a pull request or in another repository; otherwise it is `pending`: a label
   or the event is missing, or something cannot be read. The declared `delivery: rc/next` ruleset lists it, pinned to
   the GitHub Actions app, and `delivery: main` does not, because a release candidate is not judged. The owner applied
   it on 2026-12-31, so the status is required on `rc/next`; no merge refused by this status alone has been seen yet.
   Whoever builds posts that checkpoint once the pull request is open. A label added or removed, a close, a reopen and a comment on the
   Issue post this status again on the open pull requests that reference it. It proves that someone with write
   access labelled the Issue and posted such an event, not who did the work or that the event is true.

   **The way out of a stuck `review/issue`** (#854). Never post the status by hand. A revert or a version-bump slice
   needs an open `ready` Issue like any other. Take the first case that fits:

   - **(a) The status names what is missing.** Repair that: the label, the Issue reopened, the `Refs #N` line or the
     `build` event. Each of those acts re-judges by itself.
   - **(b) The Issue and the event are right, and the status is absent or old** (a run was cancelled or lost). Re-run
     the newest `review-status` run of the head. A run for a comment carries the title of its pull request or Issue,
     and its commit is `main`'s, not the pull request's. In a cloud session, list the runs with
     `gh api repos/O/R/actions/workflows/review-status.yml/runs` and re-run one with
     `gh api repos/O/R/actions/runs/ID/rerun -X POST`; elsewhere use `gh run list --workflow review-status.yml` and
     `gh run rerun ID`. A new comment on the Issue also works, because it starts a run.
   - **(c) The evaluator on `main` is itself broken**, so no pull request into `rc/next` can get this status green,
     the one that repairs it included. Neither ruleset has a bypass, and the gate stops on a status that is
     not green. So the owner does this: he removes `review/issue` from the `delivery: rc/next` ruleset at
     <https://github.com/tedeuxx/phw/settings/rules>, merges the repair into `rc/next` himself, on its page, once every other
     required status is green, the gate's verdict included, and puts `review/issue` back when a release has carried the
     repair to `main`. A slice that cannot wait for that release goes the same way. After that release, a new comment on the Issue
     judges with the repair; a re-run keeps the commit of `main` it started from. This covers `review/issue` alone:
     where the other review statuses are missing too, it is not enough.

   When the diff from the merge base touches a harness path, `harness-engineer` must also open a
   comment with these three lines. Which paths are harness paths is the gate's hold 2 class for the
   repository (#719; hold 2 in `method/skills/github/SKILL.md`). A **method repository** carries
   `method/agents/quality-assurance.md` or `.claude-plugin/plugin.json` at its root, read with
   `git ls-tree` at the base and at the head (as objects, never checked out or run); there every path is
   a harness path except `docs/`, `powers/`, `README.md`, `VERSION`, `.bumpversion.toml` and `LICENSE`,
   so this repository's `method/**` and `test/**` owe the lens. A **consuming repository** carries
   neither; there the harness paths are `.claude/`, `.codex/`, `.github/`, `.agents/`, `.kiro/`,
   `AGENTS.md` and `CLAUDE.md`, at any depth. When either read fails, the repository is unclassified and
   the status applies the union of both classes. The gate detects the hold with
   `method/scripts/hold-2.mjs`, and the status imports the same functions, so the two share one implementation; a
   test pins the brief's words to its lists. The script runs no program that the clone's own git configuration names
   (limits in ADR-0031). Unless the newest lens marker names the head, it also answers that the hold applies when the remote is
   `http://` or `git://`, needs a remote helper, or the clone has no trees. Lines 1 and 2 are the plugin's required marker shape. **Line 3
   is this repository's contract, not the plugin's:** the plugin brief asks the lens to say
   `the lens is CLOSED` in those words but fixes no position, so a marker that follows only the
   plugin brief is refused here (fail closed) until line 3 is exactly that sentence. Any other
   line 3 means the lens is open.

   ```
   <!-- harness-lead-verdict: <one-line summary> -->
   commit: <the full 40-character head SHA>
   the lens is CLOSED
   ```

   Line 3 is pinned rather than searched for: finding the sentence anywhere in the body would mean
   parsing fences, blockquotes and prose again, which is where the spoofs this gate refuses lived.
   ~~A marker posted for an earlier head never carries forward here.~~ *(Struck 2026-11-18, the owner's
   ruling on #474: "Mantém sem harness".)* A CLOSED lens marker for an earlier commit carries forward to
   the current head when all three hold, and the status stays pending, naming the one that failed,
   otherwise:

   - **(a)** that commit is an ancestor of the head (`git merge-base --is-ancestor`);
   - **(b)** its merge-bases with `origin/rc/next` (`git merge-base --all`, compared as a set) equal
     the head's, so the base did not move under it;
   - **(c)** the diff from that commit to the head touches no harness path of the repository's class
     (above); in an unclassified repository nothing carries, as in hold 2.

   Only the newest lens marker is considered. It is selected as hold 2 selects
   it: the newest trusted comment that does not open with the gate's envelope and has a line opening
   with `<!-- harness-lead-verdict` at column 0 outside a fenced code block. That comment must then be
   in the strict three-line format above, so a newer open, malformed or preambled marker withdraws an
   earlier closed one. An open marker never carries, and a commit the workflow cannot read refuses.
   The diffs are read with `git diff -z`, so git quotes no path; a path that still starts with a
   double quote counts as a harness path. The release candidate gets no `review/harness-engineer`: the
   removed command did not gate it either.

   *(2026-12-28, #818.)* There is one more way, for the marker and the only one for the verdict: the earlier commit is on
   the head's own line, everything after it is a merge of `rc/next`, each side has one merge base, and the raw diff from it
   is the same at every commit between them. `method/scripts/hold-2.mjs` decides it, and the status imports it.

   **When the workflow runs, and which copy.** ~~It runs on `pull_request_target` (a push, an edit, a
   reopen) from the **base** branch's copy and on `issue_comment` from the **default** branch's copy
   (`main`), so a PR can never change the evaluator that judges it; nothing from the PR is checked
   out or run. A status is posted on the head the forge reports at run time, so a moved head has no
   status until the next run: head-scoped by construction. Consequence: comment events act only once
   the workflow is on `main`, and push events only once it is on the base.~~ *(Struck 2026-12-20, #720:
   every `pull_request_target` run ended in `startup_failure`, cause not read; ADR-0045's amendment of
   that date.)* It runs on three triggers, each from the **default** branch's copy (`main`), so a PR can never
   change the evaluator that judges it; nothing from the PR is checked out or run. The triggers are
   `workflow_run`, when the `tests` run of a pull request completes (a push, an opening, a reopen) or its
   `pr-edited` run completes (an edit, a retarget of the base above all: `pr-edited.yml` runs no test and
   exists only to start this one); `issue_comment`, a comment on a pull request or on an Issue; and `issues`,
   a label added or removed, a close or a reopen. Every run judges the pull request's current head, also a
   `workflow_run` of an older one, and a `workflow_run` posts only for a PR from this repository. A status is
   posted on the head the forge reports at run time, so a moved head has no status until the next run:
   head-scoped by construction. A retarget keeps the head, so its old status stands until the `pr-edited` run
   completes and the route is judged against the new base. Consequence: a new trigger or a change to the
   evaluator acts only once a release carries it to `main`. Until then
   `node .github/scripts/review-status.js --pr N --dry-run`,
   from a checkout that holds the change, prints every status and posts nothing. When a review status is
   missing although its comment is there, re-run the newest `review-status` run for the head
   (`gh run rerun ID`).

   **Trust: who can make a status green.** "Trusted author" means `OWNER`, `MEMBER` or `COLLABORATOR`,
   that is anyone with write access; every persona posts through the owner's account, so authorship by
   a persona is not proven (the plugin's own merge floor had the same limit). A commit status can also
   be written by any workflow of this repository that holds `statuses: write`, including one a
   same-repository PR adds on a `pull_request` trigger; the ruleset pins each review status to the
   GitHub Actions app, which stops a status written by a personal token but not one written by another
   workflow. Such a PR touches `.github/`, a harness path, so it needs the lens; that is review, not a
   mechanism. ADR-0045 records the model.
4. Prove the merge as the `post-merge` skill says: for a slice, the PR is `MERGED` into
   `rc/next` with a merge commit; no tag or release is expected. ~~Run `./mhw delivery verify`~~ *(struck
   2026-11-23, #591.)*

## The PROD test, part of the definition of done on every PR

phw has no STG or PROD environment; its PROD is the owner running `phw install` on his workstation
(owner, 2026-11-07, Issue #452: *"alem dos dods atuais teria esse que é o teste PROD"*, "besides the current DoDs there would be
this one, the PROD test"). So every PR,
each slice and the release candidate, must also pass the `tests` job
`prod-canary-installed-not-enforced`, which `delivery-ci` aggregates and the rulesets
therefore require. The release candidate must also pass `macos-canary`, the same canary on macOS, which a
slice skips. The canary installs the npm
package packed from the exact head as GitHub serves a tag, fresh and as an upgrade from the latest
published tag, in a clean digest-pinned container on Linux (every PR) and in a throwaway HOME on macOS (the
release candidate), and runs
the canary in `.github/scripts/prod-canary.js` (Node since #501): the installed package carries no
`.py`, `.sh` or `.ps1` file but the ones a later slice of #470 still retires (the job's `CANARY_LEGACY`,
each of which must still be carried); the deny list in the admin layer (in
a throwaway root) equals `global/permissions.json`, and the user settings hold no copy of it; the installed prompt
hook blocks a synthetic credential and passes a clean prompt with the paste-wrapper marker unset;
`phw status` exits 0 and `phw check` exits 0 but for the required agent harness CLIs and `gh`, which a
throwaway workstation cannot hold; uninstall restores the owner's files.

**Its evidence level is *installed*, never *enforced*.** No agent harness session runs in it, so it shows
nothing about what a harness loads or refuses. Outside it, and still the owner's after the release: the
real `/Library` or `/etc` admin layer, the Keychain, the shell start-up in a real terminal, and the
fresh-session canary in each agent harness. It is the regression evidence for the owner's install
(ADR-0015, 2026-11-08 amendment, ~~proposed~~ accepted 2026-11-18,
[ruling](https://github.com/tedeuxx/phw/issues/24#issuecomment-6978107613)), not the full ADR-0015 lock: there is no STG and no security
evidence. Run it locally the same way: `node .github/scripts/prod-canary.js pack`, then `run`
against a throwaway work directory, or `node .github/scripts/prod-canary.js container` with podman or
docker (`CONTAINER_RUNTIME`).

## Releasing the candidate (`quality-assurance`)

0. **Put the version in the candidate first, as one slice, the last one before the release** (#607). The
   version number reaches `main` inside the release candidate; nothing pushes to `main` after the merge.
   The same slice brings back the previous release's merge commit, which exists only on `main`: without it
   the candidate is `BEHIND`, and the `main` ruleset requires an up-to-date head. The part is the
   candidate's label, the largest among the changes it carries:

   ```
   git fetch --tags origin
   git switch -c release/<part>-<date> origin/rc/next
   git merge origin/main
   node src/commands/release-bump.js prepare <major|minor|patch>
   ```

   The merge is a real merge commit and changes no file, because `main` holds only what `rc/next` sent it.
   (The first one also brings the version lines the old workflow pushed to `main`.)
   `prepare` counts from `origin/main`'s version, commits `.bumpversion.toml`, `package.json` and `npm-shrinkwrap.json`, prints
   the tag the release will get, and makes no tag. Its commit names no Issue: add a
   `Refs #N` line for the release's `ready` Issue to it (`git commit --amend`), because the plugin's push hook, once a release
   carries it, refuses the push unless another commit names a `ready` Issue. Then push, and open a PR into `rc/next` that
   references the same Issue, labelled
   `semver:patch` (its own label; it does not raise the candidate's). `package.json` is a harness path in a method
   repository, so the slice needs the `harness-engineer` marker as well as the gate's verdict.

   **What refuses a wrong version:** `semver-label`, on the candidate's PR. The merge route already waits
   for it; GitHub itself refuses the merge too, now that the rulesets are active. Its
   merge with `main` must carry exactly `main`'s version bumped by the label, and `main`'s version must be
   the highest release tag. A missing bump, a double one and one made stale by a label change are all red.
   So is a candidate that takes a file off the list in `.bumpversion.toml` while its entry still finds a version in
   that file, or moves its `search` to another place.
   **If the label changes after this step, run the step again** with the new part, on a new branch:
   `prepare` counts from `main`, so it corrects the version and never adds to it. **If those files
   disagree** (a bump that missed one of them), run it again too: it sets them all. It refuses only a
   file without exactly one version line, and names the line to write by hand.
1. Open or update the PR `rc/next` → `main` with one semver label. **Classify it:** run
   `node .github/scripts/release-risk.js --label=<its label> --base=origin/main --head=origin/rc/next`
   and paste its output into the verdict; line 1 says `low` or `high`, and what it cannot compute is
   high. ~~**Before his go, the owner runs the model-graded skills eval locally**~~ ~~**Before the merge, `quality-assurance` runs the model-graded skills eval in a cloud
   session**, and its result only informs.~~ *Struck 2026-12-24
   ([ADR-0062](../docs/adr/0062-the-model-graded-skills-eval-runs-locally-before-the-release-candidate.md)'s
   amendment of that date, #758; the full step is in this file's git history):* CI runs the behaviour evals on a pull request that changes a skill, an agent or the common brief once its tests pass, in the default branch's
   `skills-eval` workflow, and posts `evals/method`, red when a case is worse than the version in force. **Until the owner makes the environment
   `skills-eval` and stores the token `CLAUDE_CODE_OAUTH_TOKEN` in it, nothing is evaluated**: `skills-eval` is skipped, and the verdict
   says that this layer did not run. *(Both exist since 2026-12-26: [the first comparison of a release
   candidate](https://github.com/tedeuxx/phw/actions/runs/52024971117). Until a release carries ADR-0062's amendment of 2026-12-26 to `main`,
   the cases still run on every pull request. Until a release carries the brief to that copy, a change of the brief alone starts nothing.)* It is not a required check. `--trust-plugin` is for that job, over this repository's
   own suite: `quality-assurance` does not pass the flag in a session. What CI runs without a token are the structural check
   `skills-structural-check` (#553), Claude Code's own validation, `native-validation` (#758, ADR-0075), and the
   text checks of `test/method/harness-text.test.js`: they prove structure and wording, not that a skill triggers or helps.
2. ~~On the owner's go,~~ `quality-assurance` merges by the `github` skill (~~`./mhw delivery merge
   --pr NUMBER` from a checkout of `rc/next`~~, struck 2026-11-23, #591): **a low-risk candidate on its
   verdict alone** (#699, decision 6), **and a high-risk one too once `gate-decides` is on `main`**
   ([ADR-0080](../docs/adr/0080-the-gate-decides-releases-and-lens-escalations-in-this-repository.md));
   the verdict pastes the risk output and says why the gate cleared it. **Where a hold is still his, it merges on the owner's go**: his own comment on the PR
   authorizing the merge; `quality-assurance` then posts a verdict at the same head citing that
   comment's URL and runs the merge (#133, owner decision 2026-11-01). A go is asked as one line with the
   pull request's full URL (decision 31). The `main` ruleset requires
   `review/quality-assurance`, so the merge waits for that re-verdict at the head; **nothing reads the
   citation**, so the go itself stays an instruction. ~~This route does not check either~~ *(struck: the
   removed command read no verdict for `main`; the status now does.)* `review/route` refuses a head
   branch other than `rc/next`; the ruleset refuses a stale head and missing or failed required checks
   (`delivery-ci`, `scan`, `semver-label`, Sonar). Only the most recent run of each
   check on the head counts, and a Sonar check not yet registered is pending, not permission to race
   ahead of analysis.

   **Or the owner merges it himself (#737).** Once the newest `quality-assurance` verdict at the
   release candidate's head is `APPROVE-PENDING-HUMAN`, the go is handed to him as one line, the act
   and the full URL. If he merges it himself while that is still the newest verdict at the merged head,
   that merge is his go: no comment is asked and no re-verdict is posted, and the proof cites that
   verdict's URL. If he merges with no such verdict at the merged head (none, `REQUEST-CHANGES` or a
   malformed one), the merge discharges nothing, and `quality-assurance` posts a post-merge record on the PR in its own envelope (`<!-- post-merge-record: quality-assurance
   -->`, never a verdict literal, so `review/quality-assurance` does not read it), citing the PR URL,
   `merge_commit_sha`, `merged_at`, `merged_by`, the merged head and `delivery-ci`'s conclusion on it; a
   finding in it goes to the failure path (revert or forward fix). **`merged_by` does not attribute**:
   agents act through the owner's account, so his merge and an agent's are the same on every public
   field. What separates them is the instruction that no agent merges a held PR without a clearance at
   its head. *An instruction; nothing reads it.*

   **On this repository, ask him for the comment, not for the merge.** `APPROVE-PENDING-HUMAN` leaves
   `review/quality-assurance` red, the `main` ruleset requires it, and that ruleset has no bypass
   ([the owner's decision](https://github.com/tedeuxx/phw/issues/607#issuecomment-8102662565)). So
   GitHub refuses his own merge at that verdict. His comment
   works: the re-verdict turns the status green. *Read from the rules; no such refusal has been seen.*
   A merge that the harness refused is asked the same way: his comment and one more attempt. A second refusal gets no
   new verdict, only a plain comment, and the merge is his (`github`, *The act to ask of him*).
3. `version-main` tags the merge commit with the version it carries and creates the published GitHub Release
   in the same CI job, with `src/commands/release-bump.js tag`. It pushes that tag and never a branch, with
   the job's own token. It refuses, and tags nothing, when the merge does not carry `main`'s previous version
   bumped by the label, or when that tag is at another commit. Both workflows read the label the PR carries
   when they run. A label edited after the merge therefore never changes the version: it makes a run refuse
   until the label is put back. Tag-triggered downstream workflows are not
   assumed: the Actions token normally does not trigger them. The `main` ruleset has no
   bypass ([the owner's decision](https://github.com/tedeuxx/phw/issues/607#issuecomment-8102662565),
   removed from the live ruleset on 2026-12-26), and the release needs none. A direct push to `main`, and a merge with a required check
   missing, `gh pr merge --admin` included, are refused to everyone, the owner's admin account that
   agents share included (neither refusal has been seen yet). Read the live state with
   `gh api repos/tedeuxx/phw/rulesets/30509611 --jq .bypass_actors`; `[]` means no bypass. **If a required
   check can never report**, for example because `review-status.yml` is broken on `main`, unblocking
   the merge means editing the ruleset, which is the owner's act by rule.
4. Prove the release as the `post-merge` skill says (~~`./mhw delivery verify --pr NUMBER`~~,
   struck 2026-11-23, #591): the PR is merged, the newest version workflow run for its head succeeded,
   and the latest release is published, stable, newer than the version before the merge, and contains
   the merge commit, and `delivery-ci` succeeded on the merged head, whoever merged (#737: on #736 the
   merge preceded `delivery-ci`'s finish by thirteen minutes). Report the release link only then; a network or auth failure is pending, never
   success.

A slice never goes straight to `main`: `review/route` is red on any PR into `main` whose head branch
is not `rc/next`, and on any PR from another repository.

**Undoing a release.** There is no way back but a new release: open a pull request into `rc/next` that reverts the bad change
(`git revert -m 1 <merge commit>` for a merged slice), and release it by the steps above, with its reviews and checks. Never move or delete a tag, and never
push to `main`. The plugin has no `version` of its own, so every commit on `main` is a new version of it, and the revert reaches an installed
copy as any release does. The `plugin-install` job runs that way back on every pull request, in Claude Code's command line. If the bad release also stops the session that
must undo it, turn the plugin off first (`claude plugin disable phw@phw` in Claude Code, its switch under Customize > Plugins on claude.ai) and open a new session, which has none of
its protections. In Claude Code, the release with the revert does not turn it on again: do it by hand (`claude plugin enable phw@phw`). **Not measured:** how
fast a claude.ai account takes a release in, whether it does so by itself, and whether the switch stays off after it: check it.

## When `evals/method` stops a pull request

It is not a required check yet. The status says why, and its link opens the run. Re-run only the run that the current head's status links.

| The status says | Do this |
| --- | --- |
| A case is worse | The run's log has a `check` line with the runs that each grader of a case passed. Change the text of the skill, agent or brief. A re-run keeps the result. |
| Allowance used up | Wait for the reset, then "Re-run failed jobs" on the run. |
| Waits for the tests to pass (`pending`) | Make `tests` pass. Its new run posts the status again. |
| A fork is not evaluated | Nothing to re-run: a pull request from a fork is not delivered here (`review/route`). |
| Cost ceiling reached | The run's log shows what each case cost over the runs that happened, some of which may lack their judge: these figures are partial, and their sum is less than `MAX_USD` needs. Release a higher `MAX_USD` to `main`, then push a commit to the pull request. |
| Token refused or unset | Run `claude setup-token` on a computer, store the token as `CLAUDE_CODE_OAUTH_TOKEN` in Settings > Environments > `skills-eval`, then re-run. |
| Another `error` | Read the run. If the repair is a setting (environment, secret), fix it, then "Re-run all jobs". If nothing needs repair, "Re-run all jobs" too. |

A re-run keeps the commit of `main` it started from. So a repair that is on `main` (the ceiling, the renderer, the script) needs a new
`tests` run after the release: push a commit to the pull request.

- **The change of behaviour is intended.** The cases are `main`'s, so change the case first, in an earlier release.
- **The change adds a front matter field or a file type.** The renderer and the script are `main`'s too: release them first, then push.
- **Last resort, once the check is required.** The owner takes it out of the two rulesets, merges, and puts it back.

## Boundaries and recovery

The rulesets are *written and tested* against their schema
(`global/github-repo-settings.schema.json`, `test/review-status/`), and since 2026-12-25 they are
active on this repository. Applying them to another one is its owner's act, and it should follow
the release that puts `.github/workflows/review-status.yml` on `main`, because comment events run the
default branch's copy. That release must also carry the renamed evaluator (`review/harness-engineer`,
#699): the `rc/next` ruleset requires that context, and a `main` still running the copy that posts
the lens status under its old name would hold every slice at "expected". Where they are not applied, no status is required by anything and the
`github` skill's conditions are the whole check; GitHub reported `main` unprotected when
the removed command was written. The evaluator is tested against synthetic payloads, and it held
and released one real pull request, #793. Nothing mechanical stops an agent from merging a held pull request
without the owner's go, nor tells his own merge from an agent's (`merged_by` does not attribute, #737): that rule, and the risk classification it rests on, are instructions. No background watcher, detached agent or scheduler is
installed.

If CI fails, fix the failure, push and let fresh checks run. If publishing fails, re-run that
`version-main` run: it works on the same merge commit, keeps a tag already there and creates only the
missing release, so a re-run never cuts a second version. Until the tag exists, `semver-label` is red on the
next candidate, because `main` then carries a version no tag names; it does not see a tag whose release is
missing, which step 4 does. A run that refuses because the merge
carries the wrong version tagged nothing.

**If the re-run cannot push the tag** (the merge is on `main`, correctly bumped, and GitHub refuses the
job's token), the owner pushes it by hand, then re-runs the same run, which keeps the tag and creates the
release. `<sha>` is the PR's merge commit, `<version>` is `current_version` in
`git show <sha>:.bumpversion.toml`, and `<previous>` is the same line in `git show <sha>^1:.bumpversion.toml`:

```
git fetch origin && git tag -a v<version> -m "bump: <previous> → <version>" <sha> && git push origin v<version>
```

This is not expected. The old workflow pushed the bump and its tag together, and the last fifteen of those
pushes (read on 2026-12-23) were made by `github-actions[bot]`, the job token's identity; one was v11.0.0, a
release that changed eleven workflow files.

After an unbumped merge the next candidate releases both. After a
wrongly bumped one `main` stays on a version no tag names, so every next candidate is red until the owner
decides the repair.

~~The command is Node (`src/commands/delivery.js`, #474)~~ *(Struck 2026-11-23, #591: the command, its
tests in `test/delivery/` and the golden transcripts in `test/golden/S03/` are removed; their verdict
and lens cases moved to `test/review-status/`.)* The evaluator imports only `node:` modules, finds
`gh` and `git` on PATH and runs each by its absolute path, never through a shell (`src/lib/gh.js`).
