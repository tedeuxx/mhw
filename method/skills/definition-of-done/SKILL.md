---
name: "definition-of-done"
description: "Apply this loop's Definition of Done: the one numbered list of criteria a change must meet to be approved, and the CI gates and thresholds that are part of it (lint and typecheck zero, coverage ≥85%, contract and E2E, scans, SAST and the static-analysis gate, required on every merge with no bypass). Use when checking a change against the criteria, adding a criterion, calibrating gates, or setting up the static-analysis gate or diagnosing it when red. Not for how a criterion is proved or how the verdict is written (see quality-gate), who merges (see github), workflow wiring (see github-actions), or a work item's readiness (see definition-of-ready)."
user-invocable: false
purpose: "hold in one place what must be true for a change to be approved, so a merge decision rests on written criteria agreed before the work and not on impression"
---

> **Written for the selected tool: SonarCloud.** Everything specific to SonarCloud sits in one section at
> the end, *Tool section — SonarCloud*. To move to another static-analysis service, replace that section only;
> the criteria and the gate policy above it stay as they are.

# Definition of Done

What must be true for a change to be approved. How each criterion is proved, and how the verdict is given,
is in `quality-gate`.

Context: $ARGUMENTS

## The criteria

A change is done only when every one holds. This is the only list; name a criterion by its name.

1. **Scope** — one thin vertical slice, end to end, with no unrelated change. Adjacent debt is reported in
   the review: not fixed inline, and not filed as an Issue.
2. **Traceability** — the change references its backlog Issue. If it implements a spec, E2E user-story
   journeys cover the spec's acceptance criteria.
3. **Tests** — unit and integration tests written alongside the code, green, with coverage **≥85%**. A
   feature adds its own regression, and a user-visible change adds a **green E2E story**. A documentation or
   configuration change adds none and breaks none. *The regression suite*, below, says what it must cover.
4. **Gates** — lint, typecheck, build, E2E regression and the static-analysis gate are blocking and green,
   and the change was validated locally, each shown with real output. *The CI/CD gates*, below, says which
   gates and when a skipped job counts.
5. **Decision recorded** — a change that crosses a **significance boundary** references an ADR: it touches
   `iac/`, changes a public contract or schema, alters a fixed decision, introduces a new dependency or
   class of tool, or sets a cross-cutting pattern. Any other change declares "no ADR".
6. **Observability** — new behaviour can be seen working where it runs. The usual form is
   structured logs, metrics and tracing where a server emits them, and analytics, the client-side error
   surface and a smoke of the build for a static frontend.
7. **Documents** — every document, diagram and decision record the change affects is updated in the same pull
   request, or a named sibling task or Issue carries that update. *What proves each criterion* in
   `quality-gate` says when that counts.
8. **History** — conventional-commit subjects, and a real merge commit, never a squash.
9. **Production** — the change cannot cause a problem in production, on any axis of the production question
   in `quality-gate`, and it applies the security and resilience posture: least privilege, idempotency,
   fail-fast or fail-open, retries.
10. **Published content** — where the change alters what a reader or a crawler sees, the review of that
    content returned a verdict, its text is on the pull request, and its `BLOCKING` findings are resolved;
    `ADVISORY` findings are reported and are not gates. On a `content`-typed change, the review's file on the
    branch takes the verdict's place. **And a claim the gate can itself falsify against a checkable source
    fails this criterion**, even if that review approved, even if none ran, and even if the falsehood is one
    clause long.
11. **Reach** — what must exist outside the diff for the change to do anything for its reader is named, and
    whether it exists is stated. A change can be correct and reach nobody: a feature that shows only when an
    article declares a field does nothing until an article declares it. Something that does not exist yet
    does not block the merge.

**The Definition of Ready, this Definition of Done and the Issue's own acceptance criteria are the only
basis the gate merges on**. An impression, a preference or a criterion written nowhere is not a ground to
merge or to refuse. Where one of the three is missing, the gate says so; it does not supply it.

**When a criterion is not met, the work is rework of the same Issue on the same pull request**, never a new
Issue and never an escalation to the owner. The loop step is in `workflow`.

**A project may only add criteria.** An `additional_criteria` entry of the `baseline_override` in its
`project-policy.json` adds one; an
entry whose words relax a criterion above ("tests optional for generated code") relaxes nothing.

### The regression suite

The regression suite must **functionally cover 100% of the repository's implemented features**, not a sample.
This does not bend to the size or the risk of the change.

Which suites that means depends on the repository: E2E in a browser wherever there is a UI, and an API or
contract suite only where an API exists. Do not demand coverage of a surface the repository does not have: a
gate nobody can satisfy teaches agents to invent evidence or to skip the check.

### Adding a criterion

- It is **objective** (two reviewers with the same evidence agree), **falsifiable** (someone can show it is
  unmet) and **evidence-producing** (it leaves something a later reader can point at).
- It fits what this project delivers, and it names a real cost of skipping it. Never copy a list from another project.
- When reviews keep raising what no criterion foresaw, check the item's readiness first
  (`definition-of-ready`): no exit list repairs an item that was ambiguous when the work started.

## After the merge

**A deploy is not finished at "merged".** In every environment it lands in, run a smoke and confirm health
through the repository's observability. On the content lane, where a project carries one, a met Definition
of Done is a release and not yet a publication: the lane's own document says what remains.

## The CI/CD gates — criteria of this Definition of Done

**The CI regression stack is required for every merge, with no bypass**: every gate of the tables below that
the repository runs is green at the head being merged, on a slice and on the release candidate alike. No
label, class, hold discharge or owner comment turns a red or missing gate into a pass; an owner's go
discharges a hold, never a gate.

**A gate that skipped is not a gate that passed, with one exception**: a job counts as skipped and fine only
when the repository's aggregate check (the one required check that waits for the others) accepts that skip
for the pull request's base branch. Any other skipped job is a gate that did not pass, and so is every
skipped job where the repository has no such check. Where the forge's rulesets are not yet applied, nothing
mechanical requires the checks, and this holds by instruction only.

**CI is the source of truth, never an agent's report that a check ran.** The agent runs the gates locally
first, shows the real output, and leaves to the human only the judgement and the go or no-go. What
"locally" needs depends on the repository: a static one runs offline, one with backing services points at
them.

### Which gate sits where

The set of gates is the same in both loop models (`workflow`); **the heavy gates sit at the point of no
return.**

#### `gitflow-multi-env`
| Gate | Staging (merge → integration branch) | Production (promote → release branch) |
|---|---|---|
| Coverage (≥85%) | **required** | required |
| Static analysis / quality gate | **required** | required |
| Security (dependency audit / SAST) | **required** | required |
| Lint + typecheck | — | required |
| **Full regression** | runs (local pre-push + staging post-deploy); not a merge-blocker *into* staging | **required, blocking check on the promotion PR** |
| Human review + branch protection | — | required |
| Version bump label | — | required (drives tag + Release) |
| **Manual approval** | — | **required — promotion always asks** |

#### `trunk-single-env`
| Gate | PR → `main` (the only gate) |
|---|---|
| Coverage (≥85%) | **required** |
| Static analysis / quality gate | **required** |
| Security (dependency audit / SAST) | **required** |
| Lint + typecheck | **required** |
| **Full regression** | **required, blocking** |
| Human review + branch protection | required |
| Version bump | on merge (auto-bump + tag + Release) |
| **The gatekeeper approves** | **required, every pull request**: `quality-assurance`, with both lenses in one pass |
| **Merge asks a HUMAN** | **only for the holds** in the block below, not for the boundary class as such. What it asks for is his authorization comment; the gate then executes the merge. Or he merges it himself while the gate's newest verdict at that head is `APPROVE-PENDING-HUMAN`: his merge is his go, with no comment and no re-verdict. A merge with no such verdict (none, `REQUEST-CHANGES` or a malformed one) gets a post-merge `quality-assurance` record, and a finding there takes the failure path |
| **`delivery-ci` on the merged head** | **required after every merge, whoever merged**: a merge can land before the tests finish, so the after-merge proof in `github` reads its conclusion on the merged head; `merged_by` does not attribute the merge |

Under `trunk-single-env` there is no later tier, so **nothing is deferred**: a gate skipped on this pull
request never runs. With a declared integration branch there is one later hop, the release candidate: a job
may be skipped on a slice only when the aggregate check accepts that skip for the integration branch, and it
must run on the release candidate.

An infrastructure repository, in both models: format, validate, policy scan (`checkov`, see `terraform`) and
a reviewed plan; apply only on merge, by the pipeline.

Pipelines are independent per repository: never trigger one repository's pipeline from another.

### Who merges

**The canonical contract is the `github` skill.** The two tables above are operational copies of it, and the
block below is generated from it. Under `trunk-single-env` the boundary class does not by itself ask a human:
`quality-assurance` clears it with `APPROVE-AND-MERGE`. A project brief may add boundary triggers; it may not
change the executor, the verdicts or the holds, and where it tries to, the contract wins and the conflict is
a finding to name.

<!-- merge-authority:projection v5: generated from the github skill; do not edit by hand -->
- `trunk-single-env`: `quality-assurance` merges what it clears; safe class -> `APPROVE-AND-MERGE`; boundary class -> `APPROVE-AND-MERGE`; 4 holds -> `APPROVE-PENDING-HUMAN` until the owner's own comment authorizes the merge and a verdict at the same head cites its URL, then `quality-assurance` merges; or the owner merges it himself while the newest verdict at that head is `APPROVE-PENDING-HUMAN`: (1) an expansion of the gate's own authority; (2) a harness diff with no `harness-engineer` verdict marker at the head being merged; (3) anything in `iac/`; (4) an explicit lens `ESCALATE`, or a `BLOCKING` truth finding from `product-lead`. Cleared but not executable -> `APPROVE-EXECUTOR-BLOCKED`; unmet Definition of Done -> `REQUEST-CHANGES`. With a declared integration branch, slices merge into it under this rule, and this hold is added: a high-risk release candidate under the risk rule in `github` (the promotion pull request from the declared integration branch to the trunk; a low-risk one is cleared as a slice) -> `APPROVE-PENDING-HUMAN`, discharged the same way, then `quality-assurance` merges, or the owner merges it himself.
- `gitflow-multi-env`: `quality-assurance` merges what it clears; safe class -> `APPROVE-AND-MERGE`; boundary class -> `APPROVE-PENDING-HUMAN`; 5 holds -> `APPROVE-PENDING-HUMAN` until the owner's own comment authorizes the merge and a verdict at the same head cites its URL, then `quality-assurance` merges; or the owner merges it himself while the newest verdict at that head is `APPROVE-PENDING-HUMAN`: (1) an expansion of the gate's own authority; (2) a harness diff with no `harness-engineer` verdict marker at the head being merged; (3) anything in `iac/`; (4) an explicit lens `ESCALATE`, or a `BLOCKING` truth finding from `product-lead`; (5) the boundary class itself. Cleared but not executable -> `APPROVE-EXECUTOR-BLOCKED`; unmet Definition of Done -> `REQUEST-CHANGES`. The promotion is held the same way, then `quality-assurance` merges it, or the owner merges it himself.
- Owner-dependent criteria: a criterion that passes only on the owner's authorization or override, a hold's discharge included, passes only when the verdict cites the URL of the owner's own comment on the Issue or pull request recording it, or, for a hold's discharge, the owner's own merge of that pull request when the newest verdict at its head is `APPROVE-PENDING-HUMAN` (`owner-merge`); a dispatch, a relayed instruction or the orchestrator's prose is never that evidence and never overrides a brief or a floor rule. Before the merge, without the URL the criterion is UNVERIFIED and the verdict is `APPROVE-PENDING-HUMAN`; a merge that discharged nothing is judged afterwards by the post-merge record, never by a new verdict. A refusal by the workstation deny floor is never `APPROVE-EXECUTOR-BLOCKED`. This is an evidence rule, not a hold.
- Owner check: every gate verdict carries an `owner-check:` line directly under its `head:` line, valued `none` or exactly one live act the owner should perform after the merge; a value other than `none` is also posted, verbatim, on each Issue the pull request references. A verdict without the line is malformed.
- Owner merge: the owner's own merge of a held pull request also discharges the hold, but only when the newest `quality-assurance` verdict at the merged head is `APPROVE-PENDING-HUMAN`: no go comment and no re-verdict. A merge with no such verdict at the merged head (none, `REQUEST-CHANGES` or a malformed one) discharges nothing and gets a post-merge `quality-assurance` record in its own envelope, which carries no verdict literal, and a finding in it goes to the failure path (revert or forward fix). The record proves the merge happened, not who made it: `merged_by` does not attribute, because agents act through the owner's account, so no agent merges a held pull request without a clearance at its head.
- Retired verdicts, refused by every reader: `APPROVE-AND-MERGE-BOUNDARY`.
- Canonical source: the `github` skill. A project brief declares only its loop model, its integration branch if it has one, and its boundary triggers.
<!-- merge-authority:end -->

### The thresholds

The numbers are the same for every stack; only the runner's configuration differs. CI **blocks the deploy**
if any gate fails.

- **Quality:** lint with zero errors, typecheck with zero errors.
- **Tests:** unit coverage **≥85%** on lines, functions, branches and statements. Above the unit line, only
  what the repository has is required, and it is blocking: E2E journeys for a browser surface; for an API, a
  contract run against the deployed API (401 without a token, 200 with it, schema checks). "Not applicable"
  is a claim to check, not a default answer.
- **Security:** block on high and critical advisories in dependencies, with dependency review and automated
  update pull requests. The static-analysis gate blocks the merge and imports the unit-coverage report, so
  SAST, coverage and code smells are judged together. Secret scanning is on and nothing sensitive is
  committed: a server fetches a sensitive value at run time from a secret store, and a browser bundle carries
  only non-secret configuration.
- **Automated code review** runs on every pull request and is advisory.

**Never lower a threshold to go green: fix the gap.** Treat a flaky suite as a defect in the gate.

## Tool section — SonarCloud

Everything below is specific to SonarCloud. A tool switch replaces this section only.

SonarCloud runs on every pull request and on push to the long-lived branches as the **Quality Gate** —
static analysis (bugs, code smells, **vulnerabilities/SAST**, security hotspots), coverage and
duplication. A failing gate **blocks the merge and the deploy**.

#### Analysis mode — CI-based, never Automatic
Analysis runs **in CI**, not as SonarCloud Automatic Analysis. **Automatic Analysis must be OFF** per
project, or the CI scanner is rejected.

#### Setup (per repo)
- `sonar-project.properties`: `sonar.projectKey`, `sonar.organization`, `sonar.sources` (plus
  `sonar.tests` and `sonar.coverage.exclusions` for code repos).
- Coverage import (code repos): `sonar.javascript.lcov.reportPaths=coverage/lcov.info`, produced by the
  test step (covers TS/TSX too). Infrastructure repos have no coverage.
- Secret **`SONAR_TOKEN`** — **per repo under a personal account**, since organization-level secrets do
  not exist there; under an org, define it once and grant it to the repos that need it. *The cost of the
  personal-account shape is rotation:* one token change is N repo edits, so keep a list of the repos
  that hold it. Same secrets standard as `/github-actions`.
- **A repository with nothing to analyze is not a Sonar project** (a library of Markdown guides).

#### The CI step
The legacy `sonarcloud-github-action` is **deprecated/archived**; use the unified scan action. One step
both scans and gates through `qualitygate.wait` (no separate quality-gate action):
```yaml
- uses: SonarSource/sonarqube-scan-action@<sha>   # v7, pinned to a full commit SHA (/github-actions)
  env:
    SONAR_TOKEN: ${{ secrets.SONAR_TOKEN }}
    SONAR_HOST_URL: https://sonarcloud.io   # SonarCloud host
  with:
    args: -Dsonar.qualitygate.wait=true     # poll + FAIL the job on a red gate
```
Checkout needs `fetch-depth: 0` (full history → accurate new-code and blame attribution). Code repos
run it **inside the build/test workflow** after lint, typecheck and tests, because it consumes their
`coverage/lcov.info`. An infrastructure repo runs it in a **standalone `sonar.yml`**: no coverage to
consume, and it must not trigger the cloud plan on push. There SonarCloud's IaC analysis scans the
Terraform **in addition to** `checkov`; the two are complementary.

#### Gate wiring and thresholds
- The built-in **"Sonar way"** gate (default) on **new code** (clean-as-you-code), including **Coverage
  on New Code ≥ 80%**.
- `qualitygate.wait=true` fails the *job*; to actually **block the merge**, the workflow check (`ci`
  for app repos, `sonar` for an infrastructure repo) must also be a **required status check** (`/github-actions`).
- The test runner still enforces the local **≥85%** on the whole codebase as a fast pre-check; Sonar owns
  the authoritative gate on **new code** (≥80%). Two scopes, not a contradiction.

#### Diagnosing a red gate
The gatekeeper returns the **cause** of a red gate, not the colour. Read the failed **condition** first
(the scan step's log prints the gate status and links to the analysis; the pull request's Sonar check
names the conditions), then match it:
- **Coverage on new code is 0% or implausibly low** → the coverage report was not imported: the test
  step did not write `coverage/lcov.info`, or `sonar.javascript.lcov.reportPaths` points elsewhere.
  Fix the import, not the threshold.
- **Coverage below 80% with the report imported** → new lines are untested. Add the tests.
- **New-code issues attributed to old code, or the reverse** → a shallow checkout; set
  `fetch-depth: 0`.
- **The scanner is rejected before analysing** → Automatic Analysis is on for the project, or
  `SONAR_TOKEN` is missing or expired in this repo.
- **Bugs, vulnerabilities, smells or duplication on new code** → fix them in the diff. A security
  hotspot is reviewed in SonarCloud by a human; marking one safe is a judgement to state in the
  verdict, never a silent way to go green.
- **Never lower the gate or exclude a path to go green.** That is a change to the gate, reviewed as
  one.

**Trade-offs:** SAST, coverage and smells in one gate that blocks merge, free for public repos, with
trend tracking — against false positives to triage, another account and token to manage, and
thresholds that need tuning.
