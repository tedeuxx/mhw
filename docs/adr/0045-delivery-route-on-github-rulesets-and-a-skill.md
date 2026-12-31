# ADR-0045: The delivery route on GitHub rulesets and a skill; the review verdicts as commit statuses

- **Status:** ~~proposed (agent-written, awaiting the owner's ratification)~~ accepted 2026-11-24, ratified by
  the owner ([«Ratifico»](https://github.com/tedeuxx/mhw/issues/591#issuecomment-7133422761)). The route itself is the
  owner's choice in the CLI native baseline review of 2026-11-23 (*"GitHub + skill"*); the verdict
  mechanism and its trust model are the implementing agent's design, settling open question 3 of that
  requirements document.
- **Date:** 2026-11-23
- **Deciders:** the owner (the route, and the removal of `mhw delivery`); written by `agents-lead`, the
  lens for the `loop` lane
- **Issues:** [#591](https://github.com/tedeuxx/mhw/issues/591), slice 5 of 10 of the
  [CLI native baseline PRD](../mhw-product-requirements-document-cli-native-baseline.md) (section 5,
  open question 3)
- **Amends:** [ADR-0021](0021-workspace-session-intake-and-ci-publication.md), by an appended amendment:
  the merge route it records is no longer a command.

## Context and problem

Since #474 every merge of this repository ran through `mhw delivery merge`, a Node command that read the
pull request, refused on any unmet condition and then ran `gh pr merge --merge --match-head-commit`;
`mhw delivery verify` proved the result. The owner's CLI review of 2026-11-23 found that this is a
harness feature built in the CLI layer: *"Too many harness features were wrongly implemented in the CLI
layer"*, and the CLI's one purpose is distribution. For the delivery route he chose *"GitHub + skill"*:
*"it makes no sense not to be via harness"*. GitHub rulesets require the checks; a skill conducts the
flow.

Two of the command's conditions were not checks GitHub knew about: the `quality-assurance` verdict at
the exact head, and, on a harness diff, the `agents-lead` lens closed at the head or carried forward to
it. Both live in pull request comments. Open question 3 asked how a verdict becomes a status check a
ruleset can require.

## Decision drivers

- **Nothing in the runtime path depends on the CLI** (principle 3 of the PRD).
- **No condition is lost in the move.** Each condition the command checked is either held by GitHub or
  named as a step, and the difference is stated (Issue #591, acceptance).
- **A pull request must not be able to change the evaluator that judges it.**
- **Head-scoped by construction**: a verdict for one head must never satisfy another.
- **Report the real evidence level**: written, tested, applied and enforced are different claims.

## Considered options

1. **A workflow reads the newest strict-header verdict comment and posts a commit status on the PR's
   head; a ruleset requires it (chosen).** `.github/workflows/review-status.yml` runs
   `.github/scripts/review-status.js` on ~~`pull_request_target`~~ `workflow_run` of `tests` (#720, the
   amendment of 2026-12-20 below) and `issue_comment`, and posts
   `review/route`, `review/quality-assurance` and (into `rc/next`) `review/agents-lead`. The reading is
   the removed command's, case for case. Trade-off: a commit status is writable by more than the
   reviewer (see *Trust model*), and comment events run the default branch's copy, so the mechanism
   acts fully only after a release.
2. **The workflow job itself is the required check (its own check run).** Rejected: a job started by a
   comment reports on the default branch's head commit, not on the pull request's head, so a ruleset
   could never see it there.
3. **A GitHub pull request review (approve) instead of a comment.** Rejected: every persona posts
   through the owner's account, and GitHub does not let an author approve his own pull request, so the
   reviews could not be posted at all; it would also discard the head and `owner-check:` lines the
   merge-authority contract requires.
4. **A `pull_request` trigger, so the statuses update on the PR's own copy.** Rejected: the PR's copy
   could be edited to post success; ~~`pull_request_target` and `issue_comment` run the base and default
   branch copies~~ `workflow_run` and `issue_comment` run the default branch's copy (#720), which only a
   reviewed merge changes.
5. **Keep `mhw delivery` and add the rulesets beside it.** Rejected by the owner's ruling: the CLI's
   purpose is distribution.

## Decision outcome

Option 1.

### The statuses

`review-status.js` reads the pull request with `gh pr view` (its head, branches, cross-repository flag,
state and comments), fetches the head and the base as objects (never checked out, never run), and
posts on the head the forge reports at run time, not on the commit of the event that woke it:

| status | success when | otherwise |
|---|---|---|
| `review/route` | a slice from its own branch into `rc/next`, or `rc/next` into `main`; same repository | failure |
| `review/quality-assurance` | the newest trusted comment opening with `<!-- gatekeeper-verdict`, in the strict four-line header, names this head and says `APPROVE-AND-MERGE`, with an `owner-check:` line 4 | pending when none is posted or it names another head; failure when it refuses or is malformed |
| `review/agents-lead` (`rc/next` only) | no harness path in the diff from the merge base, or the newest lens marker is `the lens is CLOSED` at this head, or at an earlier commit that carries forward by (a), (b) and (c) | pending when absent or not carried; failure when open at this head or malformed |

*(Amended 2026-12-20, #719: "harness path" in the `review/agents-lead` row, now `review/harness-engineer`,
is the gate's hold 2 class for the repository, on both the first check and carry-forward (c). Until then
the status applied the consuming-repository list everywhere, so in this method repository a `method/**`
or `test/**` slice read "no harness path changed" while hold 2 required the marker. The script classifies
the repository as hold 2 does, from `method/agents/quality-assurance.md` or `.claude-plugin/plugin.json`
at the root, read with `git ls-tree` at the base and at the head; a method repository gets the
exclusion-list class, a consuming one the harness-path list, and an unreadable classification the union,
with nothing carrying. A test pins the script's classes to the brief's selectors. Option rejected:
narrowing hold 2 to the status's list, which loosens the gate.)*

The header formats, the newest-wins rule, the fence and preamble rules and the carry-forward conditions
are unchanged from the command, and its verdict and lens cases moved to `test/review-status/`. A moved
head has no status until the next run, so a required status is head-scoped by construction. The
release candidate gets no lens status, because the command did not gate it; it does need
`review/quality-assurance`, which the command did not read for `main`.

### The rulesets

`global/github-repo-settings.json` gains `rulesets`, one GitHub ruleset API body per delivery branch,
held to `global/github-repo-settings.schema.json`. Both require a pull request with merge commits only
(`allowed_merge_methods: ["merge"]`), forbid deletion and force-push, and require an up-to-date head and
these statuses: `delivery-ci`, `scan`, ~~`docs-baseline`,~~ `semver-label` (which now runs on both bases),
`SonarCloud Code Analysis`, `review/route`, `review/quality-assurance`, and on `rc/next` also
`review/agents-lead`. Every status posted by a workflow is pinned to the GitHub Actions app
(`integration_id` 15368); Sonar's is not pinned. `rc/next` has no bypass actor. `main` keeps one, the
repository admin role, ~~because `version-main` pushes the bump commit and tag to `main` directly~~.
*(Amended 2026-12-19, the owner's decision on PR #708, [«Bypass só via PR»](https://github.com/tedeuxx/mhw/pull/708#issuecomment-7872960828): its
`bypass_mode` is `pull_request`, so the role passes the ruleset only through a pull request, and a direct
push to `main`, `version-main`'s bump push included, is refused once the rulesets are applied.)*
*(Changed 2026-12-23: the release makes no such push; see the amendment of that date.)*
*(Changed 2026-12-26: `main` has no bypass actor either; see the amendment of that date.)*

**Applying them is the owner's act**, recorded as an `owner-action` Issue with the one-line command. It
should follow the release that puts the workflow on `main`.

### The skill

The method skill `merge-pull-request` names every condition the command checked and, for each, whether
GitHub holds it or it is a step; then the one merge, `gh pr merge N --merge --match-head-commit SHA`;
then the proof `verify` gave (a slice merged; a release published, stable, newer and containing the
merge, with its version workflow green).

### Every condition of the removed command, and where it went

| condition | now |
|---|---|
| clean, pushed local checkout at the PR head; head branch checked out | `--match-head-commit`: GitHub refuses if the head moved |
| same repository; base `rc/next` or `main`; `main` only from `rc/next`; a slice not from `rc/next` or `main` | `review/route` |
| exactly one semver label | `semver-label`, on both bases |
| the `tests` run registered on the head, every aggregated job and `delivery-ci` | required `delivery-ci`, pinned to GitHub Actions |
| `delivery-ci`, Sonar, `docs-baseline` green; the newest run of each counts | required statuses; GitHub reads the newest *(since 2026-12-24 `docs-baseline` is **a step**, with the other checks; see the amendment of that date)* |
| no other head check pending or failed | **a step** in the skill (`gh pr checks`); a ruleset cannot say "every check" |
| merge state clean; not behind the base | the ruleset (`strict`, and GitHub refuses a conflict); the skill reads the state to name it |
| the verdict at the head | `review/quality-assurance` |
| the lens on harness paths, with carry-forward | `review/agents-lead` |
| merge commit pinned to the head | the skill's command, and `allowed_merge_methods` |
| `verify`: slice merged; release published, newer, containing the merge, version workflow green | **steps** in the skill |
| the owner's go on the release candidate | **an instruction**, as before; the status reads the verdict, not its `authorization:` citation |

### Trust model: who can make a status green

- **Through a comment.** The evaluator counts a comment when GitHub reports its author as `OWNER`,
  `MEMBER` or `COLLABORATOR`: anyone with write access. Every persona posts through the owner's
  account, so a green status says *a trusted account posted a well-formed verdict naming this head*,
  never *this persona reviewed it*. That is the limit the command and the plugin's merge floor had.
- **Through the evaluator.** Only a merged change alters it: ~~`pull_request_target` runs the base
  branch's copy and `issue_comment` the default branch's~~ `workflow_run` and `issue_comment` both run
  the default branch's copy (#720). A pull request's own edits to it do not run.
- **Directly, as a status.** The rulesets pin each workflow status to the GitHub Actions app. That
  refuses a status written with a personal token (GitHub documents the pin; it is not measured here),
  and the workstation's deny floor also refuses the `gh api --method POST` prefix to agents. It does
  **not** refuse a status written by another workflow of this repository that holds `statuses: write`,
  including one a same-repository pull request adds on a `pull_request` trigger. Such a pull request
  touches `.github/`, a harness path, so it needs the lens: that is review, not a mechanism.
- **By bypass.** ~~On `main` the repository admin role bypasses the ruleset, and the owner's account,
  which every agent uses, is that role: `gh pr merge --admin` would merge past it. Not doing so is an
  instruction. `rc/next` has no bypass.~~ Neither ruleset has one *(2026-12-26; see the
  amendment of that date)*. The same account can still edit a ruleset; not doing so is an instruction.

So the rulesets hold against an honest mistake and a skipped step, not against an actor with write
access who means to get past them: the same level the command had, now held where the merge happens.

## Consequences

- Good: the conditions are held by GitHub whatever command merges, once applied; the CLI loses a
  700-line command; the verdict formats did not change, so no persona's brief changes beyond the
  command's name.
- Good: `review/route` makes *main only from `rc/next`* a required status, which no option of a ruleset
  expresses by itself.
- Bad: until the owner applies the rulesets, nothing requires any status, so the skill's conditions are
  the whole check, held by instruction; the removed command at least refused when it was run.
- Bad: comment events act only once the workflow is on `main`, and push events once it is on the base.
  *(Amended 2026-12-20, #720: push events now arrive as `workflow_run`, which also acts only once the
  workflow is on `main`.)*
  Until then the executor re-runs the workflow or runs the evaluator's dry run.
- Bad: *no other check failed* and the owner's go on the release candidate are instructions.
- Bad: removing `mhw delivery` is a break of the public interface: `semver:major`.
- Bad (QA B1 on PR #608): `main`'s version-bump commit can no longer be pushed into `rc/next`, and
  the *Update branch* button is refused there too, so every release starts with a sync slice (a branch
  from `rc/next` with `main` merged in, `semver:patch`, the docs-baseline escape line), or the release
  candidate stays `BEHIND`. Step 0 of *Releasing the candidate* in `workspace/README.md`.

## Evidence level

*Written and tested*: the evaluator against synthetic payloads (`test/review-status/review-status.test.js`),
the declaration against its schema and against each weakening (`test/review-status/rulesets.test.js`).
**Not applied** to any repository, **not run** by GitHub on any real pull request, and the
`integration_id` pin, `allowed_merge_methods` and the bypass behaviour are *documented*, not measured.

## Amendment 2026-12-20: the owner's own merge and the `main` bypass (#737), a hypothesis

Since #737 (ADR-0032's amendment of the same date) the owner's own merge of a held pull request, after
the gate's verdict at its head, discharges the hold. On a high-risk release candidate that verdict is
`APPROVE-PENDING-HUMAN`, so `review/quality-assurance` is not green when he merges. Once the rulesets in
`global/github-repo-settings.json` are applied, his merge into `main` can then pass only through the
`main` ruleset's one bypass, the repository admin role in `pull_request` mode, and the agents' token,
acting through his account, holds the same role. **It is a hypothesis, not measured,** that a REST merge
(`gh api repos/O/R/pulls/N/merge -X PUT`) passes that bypass without a flag, as the web merge button does
for an admin; the rulesets are not applied, so nothing has exercised it. If it does, the ruleset does not
tell his merge from an agent's, and the instruction that no agent merges a held pull request without a
clearance at its head stays the only line between them. ~~Measuring it is the first held release after the
rulesets are applied.~~ *(Closed 2026-12-26: the bypass is gone, so there is nothing to measure; see the
amendment of that date.)*

## Amendment 2026-12-20: `workflow_run` replaces `pull_request_target` (#720)

**What happened.** Every `pull_request_target` run of `review-status.yml` ended in `startup_failure`:
59 recorded from 2026-12-13 to 2026-12-19, and the last 100 at the owner's decision, for pull requests
into `rc/next` and into `main` alike, none successful. Each had 0 jobs, and its logs endpoint returns
404; the owner opened one ([run 50666647265](https://github.com/tedeuxx/mhw/actions/runs/50666647265))
and the page shows no message. The same file's `issue_comment` runs, with the same action pins,
succeed. So the three statuses came only from comments, ran `main`'s copy, and a push left the new
head with none until someone commented.

**The cause is a hypothesis:** a repository or account Actions setting that applies to
`pull_request_target` only. It is not read: from a cloud session the egress proxy refuses the
Actions policy path ("Access to this GitHub Actions path is not permitted through this proxy"), not
GitHub, so the owner can read the policy from his own machine to test the hypothesis; and GitHub shows
no startup-failure reason. Measurements on
[#720](https://github.com/tedeuxx/mhw/issues/720).

**Decision** (the owner, 2026-12-20, option B, «Trocar o trigger», "switch the trigger";
[record](https://github.com/tedeuxx/mhw/issues/720#issuecomment-7894377115)): the workflow triggers on
`workflow_run` of `tests` (`completed`, whatever the conclusion) and on `issue_comment`;
`pull_request_target` is removed. A second workflow, `pr-edited.yml`, runs on `pull_request` `edited`
into `main` and `rc/next` and does nothing else: it runs no test, checks nothing out, uses no action and
holds no permission. `review-status.yml` follows its `workflow_run` too (`workflows: [tests, pr-edited]`),
so an edit that starts no `tests` run, a retarget of the base above all, is judged again (the owner,
2026-12-20, «Workflow leve no edited», on the QA finding B1 of
[PR #740](https://github.com/tedeuxx/mhw/pull/740#issuecomment-7894795620)). The evaluator resolves the pull request from the run's
`pull_requests[]`, or from `GET commits/{head_sha}/pulls` when that is empty, and posts only when the
pull request is open~~,~~ and comes from this repository~~, and its head is still the run's `head_sha`~~. ~~A stale
run,~~ *(struck 2026-12-24, #743: a run of an older head judges the current head; see the amendment of that date)* a run with no pull request and a pull request from another repository post nothing. The statuses'
reading, their trust model and the carry-forward rule are unchanged.

**Which copy runs.** Both events run the **default** branch's copy, so a pull request still cannot change
the evaluator that judges it, and nothing from it is checked out or run (its commits are fetched as
objects, as before). `pr-edited.yml` is a `pull_request` workflow, so the pull request's own copy of it
runs, and it runs nothing: one `true` step, no checkout, no action, no secret, `permissions: {}`.
`test/review-status/review-status.test.js` pins that shape and the name `review-status.yml` follows, the
triggers, the default-branch
checkout and the absence of any checkout of the head.

**Consequences.**

- Good: a push refreshes the statuses once its `tests` run completes, with no comment.
- Bad: like `issue_comment`, `workflow_run` acts only once this workflow is on `main`, so the change
  takes effect only after the release candidate merges. The canary (a push into a slice refreshes the
  three statuses with no comment) comes after that, and is recorded on #720 then. Until then a comment
  or a re-run is still the only refresh, on both bases.
- Bad: a change to `review-status.js` on `rc/next` is still exercised only once released; the removed
  trigger would have run the base's copy on `rc/next`, but it never started.
- Good: an edit, a retarget of the base included, starts the `pr-edited` run, and its `workflow_run`
  judges the route again against the new base, so a slice retargeted from `rc/next` to `main` gets
  `review/route` failure. Without it the slice kept the success it earned against `rc/next`: a status
  belongs to the commit, not to the base, so this was a false pass, not a missing status (the QA finding
  B1 on #740).
- Bad: until that run completes, the old status stands; the window is one short run, not until the next
  push. What still refreshes nothing until the next push or comment: marking a draft ready, which changes
  nothing the evaluator reads (the head, the base, the head repository, the state and the comments); a
  retarget to a base other than `main` or `rc/next`, which no ruleset reads; and an edit to a pull
  request whose own copy lacks `pr-edited.yml`, because a `pull_request` workflow runs the copy in the
  pull request's merge commit (a change to that file is a harness diff, so the lens and the gate read it).
- Bad: the statuses arrive after the `tests` run, not at once; a pull request from another repository
  gets no review status at all (`review/route` used to fail it), which still leaves it unmergeable,
  since the rulesets require the status.

*Evidence level:* written and tested against synthetic `workflow_run` payloads; **not run** by GitHub.

## Amendment 2026-12-23: the release needs no push to `main` (#607)

**Status of this amendment: ~~proposed (agent-written, awaiting the owner's ratification)~~ accepted 2026-12-23
([ratification](https://github.com/tedeuxx/mhw/pull/779#issuecomment-8011501219)).** ~~A direct push to
`main`, `version-main`'s bump push included, is refused once the rulesets are applied.~~ The refusal stands,
and nothing in the release meets it any more: the version is bumped inside the release candidate, and
`version-main` pushes only the tag, which no ruleset here covers
([ADR-0002](0002-automatic-semver-cut-policy.md), amendment of the same date). `semver-label`, already in both rulesets (not applied yet), also checks the version on the pull request into `main`; the rulesets themselves
do not change. The sync slice of the consequence above (QA B1 on PR #608) stays, for the release's merge
commit instead of a bump commit, and it is now the slice that carries the version. The `main` bypass, in
`pull_request` mode, is not needed by the release; ~~it stays because the owner's own merge of a held
candidate may rest on it (the first 2026-12-20 amendment above)~~ *(removed 2026-12-26; see the amendment of
that date)*.

## Amendment 2026-12-24: `docs-baseline` is no longer required, and a run re-reads before it posts (#743)

**Status of this amendment: ~~proposed (agent-written, awaiting the owner's ratification)~~ accepted 2026-12-24
([authorization](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8038442547), at the merge of the pull request that carries it).**
It is step 2 of the order in the
[record of 2026-12-24](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8037906688); doing #743 and #744 is the
owner's answer there.

**`docs-baseline` leaves both rulesets.** [#700](https://github.com/tedeuxx/mhw/issues/700) removes that gate
later, and a ruleset that requires a check nobody posts blocks every merge. The rulesets are not applied yet,
so leaving it out now means the owner applies them once. The gate itself stays until #700 and still runs on
every pull request. *Cost:* until then, a red or missing `docs-baseline` is refused by the `github` skill's
step on other checks and by the review gate, not by GitHub. *Rejected:* keeping it until #700, which would
need a second change to live rulesets on the day the gate goes.

**A run of the evaluator reads the pull request again just before it posts.** When the state, the head, the
base, the newest verdict or the newest lens marker changed since it judged, it posts nothing: the change
started a run, and that run posts, or a later one that took its place. Without it, a run that read the comments before a new
`REQUEST-CHANGES` could post its older success after the newer run, when the two were in different
concurrency groups (a `workflow_run` whose `pull_requests[]` is empty is grouped by the head, a comment by
the pull request). *Rejected:* a first job that resolves the number, so that both events share one group;
it adds a job to every run, and the group alone does not cover a re-run by hand of an older run.

**A run of an older head judges the pull request's current head.** It posted nothing until now. GitHub keeps
only the newest waiting run of a concurrency group, and a `tests` run of an older head carries the pull
request's number, so it lands in that group (seen in the payloads of this repository's runs on 2026-12-24).
When it replaced the waiting run of a new `REQUEST-CHANGES`, nobody posted it, and the head kept its green
status. *Cost:* a run may repeat statuses that have not changed. *Limit:* a run that fails while it reads
posts nothing, so the next event or a re-run by hand has to judge.

*Limit of the second read:* the read and the posts are not one act. A change between them, a few API calls, is not seen by that
run; the statuses are then wrong only if a run that saw the change posts before those posts land.

## Amendment 2026-12-26: `main` has no bypass (#607)

**Status of this amendment:** the removal is accepted, [the owner's decision of 2026-12-26](https://github.com/tedeuxx/phw/issues/607#issuecomment-8102662565):
remove it now, over removing it after one more release and over keeping it.

**Decision.** The `delivery: main` ruleset is declared with `bypass_actors: []`, like `rc/next`, and the schema
refuses any bypass actor on either. The owner removed it from the live ruleset (30509611) on the same day; read through the
API after it, `bypass_actors` is empty and the four rules are unchanged. Applying the old file again would have brought
the bypass back.

**Why.** The bypass served the job that pushed the version bump, and since 2026-12-23 no job does. v12.1.0
was released [without using it](https://github.com/tedeuxx/phw/issues/607#issuecomment-8077849149). What it still did
was let the admin credential, which agents share, merge past the required checks.

**Consequences.**

- Good: a merge into `main` with a required check missing, `--admin` included, is refused by GitHub and no longer
  only by an instruction. *Documented, not measured.*
- Bad: the owner's own merge of a held release candidate (#737) no longer goes through on `main`. The verdict is then
  `APPROVE-PENDING-HUMAN`, so `review/quality-assurance` is red, and the bypass was his only way past it. That closes
  the hypothesis of the first 2026-12-20 amendment: there is nothing left to measure. His go is his comment, and the
  gate merges after its re-verdict. The merge-authority contract does not change: it says what discharges a hold, not what
  GitHub lets through.
- Bad: when a required check can never report, unblocking the merge means editing the ruleset, which is the owner's act by rule.
- Unchanged: the high-risk rule stays an instruction. Any account with write access can post the comment that
  turns `review/quality-assurance` green, and the admin credential can edit a ruleset.

## Amendment 2026-12-28: a review stays valid when only the base moved (#818)

**Status of this amendment:** accepted 2026-12-28, by [the owner's comment](https://github.com/tedeuxx/phw/pull/865#issuecomment-8168172634), with [ADR-0085](0085-a-review-stays-valid-when-only-the-base-moved.md). In force once
a release carries it to `main`.

`review/quality-assurance` also succeeds when the newest `APPROVE-AND-MERGE` names an earlier commit and only the base
moved since it, and `review/harness-engineer` takes that as one more way to carry a CLOSED marker. The record above says
that a verdict for one head must never satisfy another: this is the one exception, and ADR-0085 holds its conditions.

## Amendment 2026-12-28: a status for the Issue and the worklog (#852)

**Status of this amendment:** ~~proposed~~ accepted 2026-12-29, with [ADR-0086](0086-a-status-for-a-ready-issue-and-a-build-worklog.md),
by [the owner's answer on a decision card](https://github.com/tedeuxx/phw/issues/852#issuecomment-8194864961). In force since v13.3.0.

The same script also posts `review/issue` on a slice: a referenced Issue is `ready` and holds a `build` worklog event that
names the pull request. It is judged from the tracker, not from a verdict comment on the pull request, so the workflow also
starts on an Issue's events and may read Issues (`issues: read`).

*(2026-12-30, [#854](https://github.com/tedeuxx/phw/issues/854), ~~proposed~~ accepted 2026-12-31: the declared `delivery: rc/next` ruleset also
requires `review/issue`; ~~declared, not applied yet~~ the owner applied it on 2026-12-31. See the 2026-12-30 amendment of
[ADR-0086](0086-a-status-for-a-ready-issue-and-a-build-worklog.md).)*

## Links

- [Issue #591](https://github.com/tedeuxx/mhw/issues/591); the PRD's section 5 and open question 3
- `.github/workflows/review-status.yml`, `.github/scripts/review-status.js`
- `global/github-repo-settings.json`, `global/github-repo-settings.schema.json`
- `method/skills/merge-pull-request/SKILL.md`, `workspace/README.md`
- [ADR-0021](0021-workspace-session-intake-and-ci-publication.md) (the `rc/next` route),
  [ADR-0016](0016-user-level-deny-floor-rendered-per-harness.md) (merge commits only)
