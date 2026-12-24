# 0021 — Workspace session intake and CI publication at improvement-session completion

- **Status:** accepted owner requirements, 2026-10-02; mechanisms and evidence scoped below. ~~Intake~~
  removed and the publication route replaced on the owner's interview of 2026-10-05 (amendment at the
  end).
- **Date:** 2026-10-02
- **Deciders:** the owner

## Context and problem

The conversation preferences had been committed and installed but never pushed or released. The owner
requested workspace-level enforcement, automatic publication through CI **at the end of each
improvement session**, and an initial choice between harness improvement and bugfix on every new
workspace session, carried in the managed workstation configuration.

## Decision drivers

- Completion must mean published, not just locally committed or installed.
- Preserve paced questions: a pause or final answer to a doubt is not closure of an improvement session.
- No repeat approval for the owner-authorized commit/push/PR/CI/merge/release path.
- New-session intake has two explicit choices; do not invent a third path against the latest request.
- Checks must reject stale or unrelated evidence and never weaken security to complete publication.

## Considered options

1. **Declared workspace lifecycle with checked publication commands and CI release.** Selected.
   Portable shared gate, instructions and native carriers; trade-off: agents must invoke the gate.
2. **A Stop hook that publishes on every turn.** Rejected: cannot reliably tell a clarification pause
   from session closure, violates cadence and can publish incomplete changes.
3. **Background filesystem watcher or unconditional main pushes.** Rejected: publishes partial edits
   and bypasses the coherent session boundary and PR checks.

## Decision outcome

~~`workspace/session-policy.json` declares the intake and completion contract. The managed global brief
recognizes it. Project AGENTS.md, the Claude import/commands/SessionStart reminder and Kiro steering
carry the same contract. The user-level picker guard permits exactly two specified labels only for
this declared workspace intake; other path decisions retain three choices.~~

The merge command enforces clean local state, exact pushed PR head, current main ancestry, one valid
SemVer label and successful checks including `delivery-ci`. CI creates the version tag and GitHub
Release in one job. The verifier requires a merged PR for the exact session head, green CI, a newer
stable published release containing that merge, and a successful version workflow for that head.
Authentication/network errors fail closed. The owner-selected session mode remains in conversation
context; no prompt, answer, sensitive detection record or transcript is persisted by these controls.

### Coverage and limits

- The merge/verify commands and CI gate enforce the checks when executed; instruction-following
  governs calling them and choosing the correct session boundary.
- Claude Code startup context injection is registered in project settings, not measured loaded in a
  fresh real session. Other harnesses carry instructions; no Codex hook trust is granted by the agent.
- SessionStart is context injection, not a guarantee that a picker displays or that its selection is
  followed. The hook's two-choice exception is structurally tested separately.
- At inspection time, main had no branch protection/ruleset. This change does not claim server-side
  enforcement over every direct GitHub operation or add a protection that would silently break the
  established bump bot. It provides a checked, mandatory-by-instruction workspace delivery path.
- Closing an app, network loss, unavailable credentials and user cancellation can interrupt delivery.
  These leave a pending session; they are not silent success or a promise of background execution.
- A release failure after tag push needs targeted repair; blindly rerunning would bump twice.

## Consequences

### Good

- The owner's initial classification and end-of-session publication expectations are explicit.
- Publication proof is executable, repeatable and tied to the actual session rather than any green
  workflow or old tag. A GitHub Release makes the version directly available to adopters.
- Existing question cadence and firewall controls remain intact; two-choice intake cannot disable
  the count/length guard or bypass other decision-picker rules.

### Bad

- Native startup and end-of-session enforcement still differ by harness; instructions are not a wall.
- CI availability is part of delivery latency, and a green local test run is insufficient.
- Owner/workflow tokens and GitHub branch settings can still permit operations outside this route.

## Links

- [Workspace procedure](../../workspace/README.md)
- [Version policy](0002-automatic-semver-cut-policy.md)
- [Paced dialogue and three paths](0019-paced-conversation-and-three-path-decisions.md)
- [Claude Code hooks](https://code.claude.com/docs/en/hooks)
- [Actions token event behavior](https://docs.github.com/en/actions/concepts/security/github_token)

Vendor documentation checked 2026-10-02. No new minimum harness version or universal hook coverage
is claimed. The existing current session is not restarted for an intake choice introduced mid-session.

## Amendment 2026-10-04: a type declared in the first prompt is accepted without the picker

**Owner decision (2026-10-04).** The session type the owner declares explicitly in his first prompt
is accepted as given. The `Session type` picker is now the fallback, shown only when no type was
declared. This narrows the intake above: ~~an initial choice between harness improvement and bugfix
on every new workspace session~~ an initial session type on every new workspace session, taken from
the first prompt when declared there and asked with the two-choice picker otherwise.

- **Why.** A first prompt that already says `Melhoria de harness` (or `Bugfix`) made the picker a
  repeated question with a known answer, an interruption against the paced-conversation profile
  (ADR-0019) that added no information.
- **What counts as declared.** An explicit statement of one label (`Melhoria de harness`, `Bugfix`)
  or mode name (`improvement`, `bugfix`). The agent confirms it in one line. A type is never inferred
  from the task described, and a preselected default is still forbidden: with no declaration, the
  picker runs and the agent waits.
- **Carriers changed together.** `workspace/session-policy.json` gains
  `"entry_declared_in_first_prompt": "accept"` (schema version stays 1: the field is additive),
  and the same rule is written into `AGENTS.md`, `CLAUDE.md`, the Claude Code SessionStart reminder
  (`workspace/startup.py`), the `/session-start` command and its Codex skill copy, the Kiro steering
  file, `workspace/README.md` and the global brief (`global/AGENTS.md`, rendered into
  `overlay/desktop-instructions.md`).
- **Unchanged.** The two-choice picker exception of ADR-0013 and the configured `intake_exception`
  of [ADR-0025](0025-hook-layers-in-the-native-admin-layer.md) stay as they are: when the picker is
  shown it is still exactly two labels in order. Resume and compaction still do not restart intake.
- **Evidence level.** *Written and tested*: `workspace/delivery_test.py` asserts the policy field,
  the SessionStart context and that every carrier states the declared-type rule. The SessionStart
  hook fires before the first prompt exists, so honouring a declaration is instruction-following, not
  a mechanical check. The user-level briefs change on the reference machine only when the owner
  reinstalls; until then the installed global brief still carries the picker-first wording.

## Amendment 2026-10-05: no intake; agents merge into rc/next, only the release candidate waits ([Issue #60](https://github.com/tedeuxx/mhw/issues/60))

**Owner, interview of 2026-10-05, verbatim:**

- on the session-type intake: *"eu removeria. achei que traz mais problemas do que solucao."*
- on who merges, once the type that authorised self-publication is gone: *"os agentes mergeiam no rc/next, só o RC espera mim"*

**The intake is removed entirely.** Deleted: the Claude Code and Codex project `SessionStart` hooks
(`.claude/settings.json`, `.codex/hooks.json`) and the script they ran (`workspace/startup.py`),
`/session-start` and its Codex skill copy, every copy of the contract in `AGENTS.md`, `CLAUDE.md`,
`global/AGENTS.md` (and so the rendered briefs and `overlay/desktop-instructions.md`), the Kiro
steering file and `workspace/README.md`, and the `entry_*` fields of `workspace/session-policy.json`.
The 2026-10-04 amendment above and the decision outcome's intake paragraph (struck in place) are
superseded. A session starts on the owner's first prompt.

**The publication route is replaced.** The per-session-type authorisation ("publish at the end of
each improvement session") goes. In its place:

- a slice is a PR into `rc/next`, merged by an agent with a real merge commit once its checks and
  the review gate (and any lens the change requires) pass at its current head;
- the release-candidate PR `rc/next` → `main` waits for the owner: no agent merges it without his
  explicit go, and the install and canary after it are his.

`workspace/session-policy.json` (schema version 2) now declares only this route: the integration
branch, who merges slices and who merges the release, and the delivery evidence. `delivery.py` is
kept unchanged as the gate for a PR into `main` (merge and verify); it does not merge slices into
`rc/next`. ~~`/session-finish` and its skill copy describe the new route.~~ *(Struck 2026-10-29: the
skill is removed; see the amendment of that date.)*

**What holds it.** The CI checks and `delivery.py` hold what they held before, when executed. That
an agent never merges the release candidate without the owner's go is an **instruction**: nothing
mechanical refuses it. `workspace/delivery_test.py` asserts that no project hook registers an intake
again and that no carrier asks for one; it cannot observe a merge.

**Evidence level.** *Written and tested*; the regression assertions were mutation-checked against
their sources. Not installed: the installed global brief on the reference machine still carries the
intake sentence until the owner reinstalls.

## Amendment 2026-10-26: `session-finish` is a workspace skill

*(Superseded 2026-10-29: the skill this amendment created is removed; see the amendment of that
date below.)*

Status unchanged. The owner, 2026-10-26, after making the sprint rites skills: *"mesma coisa session
finish"*. The workspace command `.claude/commands/session-finish.md` and its Codex mirror
`.agents/skills/source-command-session-finish/SKILL.md` are replaced by one skill text in
`.claude/skills/session-finish/SKILL.md` and `.agents/skills/session-finish/SKILL.md`; the workspace
carries no `.kiro/skills/`, so Kiro keeps the route through `AGENTS.md` and its steering.

- **What changes.** A skill may be loaded by the model on its own, so publishing a completed slice
  into `rc/next` can start without the owner typing the name. That is inside his standing
  authorization (AGENTS.md, *Delivery contract*). The skill body says explicitly that the
  release-candidate pull request is never merged without his explicit go and that invoking or
  loading the skill is never that go.
- **What does not.** The route itself (`workspace/delivery.py merge` and `verify`), the gate and the
  release-candidate rule. Nothing mechanical enforces the rule; it is an instruction, as before.
- **Evidence.** Claude Code 2.1.311 lists the skill in the headless `init` `skills` (measured, and
  absent with the file moved aside); Codex 0.163.0 lists it as a model-visible skill (measured).
  `workspace/delivery_test.py` asserts the two copies are identical, the old carriers are gone, and
  the owner's-go sentences are present. Not installed: the workspace files take effect in a fresh
  session of this repository.

## Amendment 2026-10-29: the workspace `session-finish` skill is removed

Status unchanged. The owner decided, recorded on PR #233
([comment](https://github.com/tedeuxx/mhw/pull/233#issuecomment-6510816092)), to remove the workspace `session-finish` skill on every agent harness.
`.claude/skills/session-finish/` and `.agents/skills/session-finish/` are deleted; there was no
`.kiro/skills/`. The amendment of 2026-10-26 above is superseded by this one.

- **What remains.** `workspace/README.md` and ~~`workspace/delivery.py`~~ `mhw delivery` are the only delivery route: a
  slice merges into `rc/next` through ~~`python3 -B workspace/delivery.py merge --pr N`~~
  `./mhw delivery merge --pr N` *(amended 2026-11-18, #474: the route moved to Node with the same gate
  decisions, and a CLOSED lens at an earlier head may carry forward under the conditions
  `workspace/README.md` states; `delivery.py` and `delivery_test.py` are deleted, and the assertion
  below moved to `test/delivery/carriers.test.js`)*, and the release
  candidate `rc/next` -> `main` is never merged without the owner's explicit go. Agents on every
  harness follow `AGENTS.md` and `workspace/README.md` directly.
- **What holds it.** Unchanged: the release-candidate rule is an instruction; nothing mechanical
  refuses it. `workspace/delivery_test.py` now asserts that neither skill directory, nor the older
  command file and Codex mirror, exists, and that `AGENTS.md` names no `/session-finish` or
  `$session-finish` invocation.
- **Evidence level.** *Written and tested*; the new assertion was mutation-checked by re-creating a
  removed directory (red) and deleting it again (green). Not installed: a fresh session of this
  repository stops listing the skill.

## Amendment 2026-11-23: the route is GitHub rulesets and a skill, not a command ([Issue #591](https://github.com/tedeuxx/mhw/issues/591))

- **What changed.** ~~`./mhw delivery merge --pr N` and `verify`~~ are removed from the CLI (the owner's
  CLI review of 2026-11-23, *"GitHub + skill"*). Who merges what is unchanged: agents merge slices into
  `rc/next`; only the release candidate waits for the owner. The conditions are held by rulesets
  declared in `global/github-repo-settings.json`, the review verdicts reach them as commit statuses
  posted by `.github/workflows/review-status.yml`, and the `merge-pull-request` method skill conducts the
  merge with `gh pr merge N --merge --match-head-commit SHA`.
- **Where it is decided.** [ADR-0045](0045-delivery-route-on-github-rulesets-and-a-skill.md), ~~proposed~~ accepted 2026-11-24,
  with the condition-by-condition mapping and the trust model.
- **Evidence level.** *Written and tested*; the rulesets are not applied to any repository. Applying them
  is the owner's act, an `owner-action` Issue.

## Amendment 2026-12-06: shared files no longer bar parallel slices; the later one merges its base ([Issue #438](https://github.com/tedeuxx/mhw/issues/438))

- **What changed.** Slices of the same drain that touch the same files may be built in parallel.
  `scrum-master` no longer leaves an item out of a set because it shares a file with another selection;
  its record names the shared files in a `shared-files:` note instead of a `non-collision:` criterion.
  The later slice's pull request merges its base (`rc/next`) into its branch with a real merge commit,
  resolves each conflict by keeping the intent of both sides, regenerates generated files from their
  sources, and re-runs the tests and CI checks on the merged head; then the review gate reviews that
  head. A conflict whose two intents cannot both survive is not merged: it is a trade, raised to the
  owner under the escalation standard. It is a merge and not a rebase: a rebased branch needs a
  force-push, which the deny floor refuses by prefix (`git push origin +branch` and a trailing
  `--force` are not refused), and it rewrites the commits a reviewer read.
- **What did not change.** Review stays serial: at most one pull request is in review at a time. Who
  merges what is unchanged: agents merge slices into `rc/next`, and only the release candidate waits
  for the owner. The `rc/next` ruleset's up-to-date-head requirement (ADR-0045) enforces the merge-in
  half of this rule once the rulesets are applied; nothing enforces the rest.
- **Amended 2026-12-23** ([#757](https://github.com/tedeuxx/mhw/issues/757)): reviews run in parallel. Merges still run one
  at a time. The rule is in the 2026-12-23 amendment of
  [ADR-0032](0032-this-repository-is-the-single-source-of-the-working-method.md), *the gate's brief holds its mandate only,
  and reviews run in parallel*, proposed.
- **Why.** The owner chose maximal parallelism over a declared list of additive-only files
  ([PRD, section 3.2](../mhw-product-requirements-document-blueprint-import-concepts.md#32-parallel-builds)).
  Re-running every gate on the merged head is what catches a semantic coupling between two slices that
  no textual conflict shows.
- **Where it is written.** *The loop-mode contract* of the `orchestration` method skill (rule 6), the
  `scrum-master` brief, and the restatements in `agents-configuration`, `developer` and `/autonomy`.
- **Evidence level.** *Written and tested*: a method test asserts the amended rule and the struck
  criterion. Nothing enforces it today (the rulesets are not applied); it is an instruction.
