---
# managed-by: personal-multi-harness-workstation-configuration; source: method/skills/github-actions/SKILL.md; plugin phw; do not edit, re-run the installer
name: "github-actions"
description: "Wire continuous integration for a `{project}` repo — workflows, required checks, runners, pinned actions, short-lived cloud credentials, the secrets standard, version and release workflows, AI review. Use when writing or changing a workflow, making a check required, granting a pipeline a cloud role, or a required check never reports. Not for branching (see github), releases (see versioning), gate thresholds or the analysis tool (see definition-of-done), or infrastructure state (see terraform)."
user-invocable: false
metadata:
  purpose: "hold the pipeline wiring, so every gate the loop relies on actually runs, reports, and blocks"
---

> **Written for the selected tool: GitHub Actions.** This skill describes the continuous-integration
> capability as the owner runs it today. Everything specific to GitHub Actions sits in one section at
> the end, *Tool section — GitHub Actions*. To move to another CI system, replace that section only; the
> rules above it stay as they are.

Wire the continuous-integration capability for any `<project>` repo. Pick the loop model first
(`github`); which checks sit on which pull request follows from it (`/definition-of-done`).

Context: $ARGUMENTS

## Rules that hold on any CI system

- **Pipelines are independent per repo** — never trigger one repo's pipeline from another.
- **Every gate the loop relies on is a required check, and a required check must always report.** A
  check that never starts leaves the pull request blocked forever, and one that is skipped by a trigger
  filter is indistinguishable from one that passed. Gate the heavy *steps* inside an always-running
  job instead.
- **Pin every third-party step to an immutable revision** (a full commit SHA, not a moving tag), install
  dependencies without running their install scripts (`npm ci --ignore-scripts`), and give each job the
  least privilege it needs.
- **The README has a CI section that names each workflow file and each required check**, and the pull request that
  changes one of them updates it. `documentation-standard`, *The documentation baseline*, says when a test compares the
  two and how a fact that no file holds is written.
- **Serialize deploys** with a concurrency group so two runs never deploy over each other.
- **No long-lived cloud keys.** A pipeline assumes a dedicated cloud role through short-lived federated
  identity (OIDC). A role has two halves: the trust policy (WHO may assume it — pin the repository's
  **immutable** identity, never its name, because a rename silently breaks every assume-role) and a
  least-privilege permissions policy (WHAT it may do). The role itself is infrastructure work
  (`/terraform`); the pipeline only references its ARN.
- **The agent never deploys and never applies.** The merge is what runs the deploy and the apply.

## The workflow set (per repo)

| Role | When | What |
|---|---|---|
| Build/test gate | every pull request | lint, typecheck, coverage ≥85%, E2E, the quality-gate analysis (`/definition-of-done`) |
| Infrastructure gate | pull request touching `iac/` | policy scan (`checkov`), format/validate, plan (`/terraform`) |
| Version gate | pull request into `main` | one `semver:` label, and `main`'s version plus that label (`/versioning` for the rules) |
| Release, then deploy or apply | merge to `main` | tag the merge commit and publish the release; then, in the same run, deploy the app and apply the infrastructure plan |
| AI assistant and AI review | mention, and every pull-request revision | advisory, never blocking |

**Roles by repository shape.** A static site needs an **infrastructure runner** role (broad
provisioning, bootstrapped out-of-band because it cannot manage itself) and a **deploy** role (object
write/delete/list and a CDN invalidation, created by infrastructure code). Under `gitflow-multi-env`,
roles are per environment, so a leaked staging token cannot assume the production role.

## Secrets — one standard, never decided per repo

Two axes: **scope** (does the value change per environment?) and **name**.
- **Environment secret** = every cloud OIDC role ARN.
- **Repository secret** = the same value for every environment, reserved for account- or org-wide
  tooling tokens (`TFC_API_TOKEN`, `SONAR_TOKEN`, `CLAUDE_CODE_OAUTH_TOKEN`).
- **Naming:** `AWS_<LAYER>_OIDC_ROLE_ARN`, `LAYER` ∈ `INFRA`/`FED`/`BFF`.
- Writing a secret is the owner's act; the deny floor forbids it to agents.

## The version gate and the release

The rules are in `/versioning`: the version travels in the pull request, and nothing is
pushed to the trunk after the merge. The wiring:

- **The version gate is a required check on every pull request into the trunk.** It runs again when a label changes. It
  checks out the merge of the pull request with the trunk, with full history and tags, and needs only read access.
  It is `tedeuxx/phw/actions/delivery-gates` with `gate: version`, pinned to a full commit SHA that carries that gate.
- **The release job runs when a pull request into the trunk is merged**, on the merge commit and never on the trunk's tip, so a
  late re-run cannot tag a later commit. It applies the same version rule, pushes one tag and publishes the release. It
  needs its own job token with contents write, and no stored credential. A tag that is already on that commit stays, and
  a tag on another commit stops it. The same Action with `gate: version-tag` makes the tag in the checkout and prints its
  name; it holds no token, so the job pushes the tag and publishes the release itself.
- **Both read the label from the API when they run**, never from the event, which a re-run replays. A failed read stops
  them.
- **Releases run one at a time, with the concurrency group on the job, never on the workflow**, so that a pull request
  closed without merging never enters it. **The group queues every waiting run and cancels none in progress.** The queue
  has a maximum, so **a cancelled or failed release is re-run**. Do not rely on its order.
- **Deploy and apply jobs come after the release job in the same run**, and check out the same merge commit. A tag pushed
  with the job token starts no other workflow, so a deploy that waits for the tag never runs.
- **Each of them first compares the merge commit with the trunk's tip, inside its own concurrency group, and runs only
  when they are the same.** When they differ, the job does nothing, says so and names the tip. When the tip cannot be
  read, it fails.
- **The tip's run deploys and applies everything the tip holds**, never only what its own pull request changed: an earlier
  merge may have been cancelled or skipped. Whoever merged checks that it finished, and re-runs it if not.

**A project whose release workflow still pushes a version commit to its trunk has not moved to this standard.** Keep its
release workflow, its labels, its credential and its protection bypass exactly as they are, and add no version commit to
its pull requests. Before any re-run, look at what the first run did: the version commit, the tag or the release may
already exist, and a second run can bump twice. Change any of this only in the one pull request that moves the whole
release.

## Pros & cons
**Pros:** every gate is a required check that cannot be skipped by a path filter; no long-lived cloud
keys; one secrets standard; the merge that was reviewed is the one tagged and deployed.
**Cons:** review and analysis cost scale with push count; a pinned SHA must be bumped by hand or by an
update bot; two open pull requests compete for the same version, so the later one sets it again.

## Tool section — GitHub Actions

Everything below is specific to GitHub Actions. A tool switch replaces this section only.

### Files and conventions
- Workflows live in `.github/workflows/`. The usual set: `build-test.yml` (pull request),
  `infra-plan.yml` (pull request, `iac/`), `semver-label.yml` (pull request), `version-main.yml` (merge to
  `main`: release, then deploy and apply), `claude.yml` and `claude-code-review.yml`.
- Dispatching a workflow (`workflow_dispatch`) is the owner's act: the deny floor forbids `gh workflow run` to
  agents.
- Where no file of the repository holds the required checks, the README's CI section dates them and gives
  `gh api repos/<owner>/<repo>/rules/branches/<branch>`, which reads rulesets; for classic protection,
  `gh api repos/<owner>/<repo>/branches/<branch> --jq .protection.required_status_checks.contexts`.
- `permissions:` per job, least privilege; `concurrency:` groups on deploys; third-party actions pinned
  `uses: owner/action@<40-char-sha>` (every `@<sha>` below means that pin, never a tag such as `@v4`).

### The version steps
Read the label first, from the API, into `steps.part.outputs.part`. The check, on `pull_request`:
```yaml
- uses: actions/checkout@<sha>          # no ref: the merge of the pull request with its base
  with: { fetch-depth: 0, persist-credentials: false }
- uses: tedeuxx/phw/actions/delivery-gates@<sha>
  with: { gate: version, part: "${{ steps.part.outputs.part }}" }
```
The release job checks out `github.event.pull_request.merge_commit_sha` with `fetch-depth: 0`, sets git's `user.name` and
`user.email`, runs the same step with `gate: version-tag`, then pushes `refs/tags/<the step's output tag>` and creates the
release for it.

### A required check behind a `paths:` filter never reports
If a *required* check is gated by a trigger-level `on.pull_request.paths:` filter, a pull request
touching none of those paths never starts the workflow, and branch protection leaves it permanently
`BLOCKED`. **Fix:** drop `paths:` from the `pull_request` trigger so the job always runs and reports,
then gate the heavy steps inside it with a `dorny/paths-filter` step (v3, SHA-pinned) and `if:`. Keep the `push`
trigger's `paths:` (the analysis baseline runs only on real changes).

### Cloud credentials through OIDC
```yaml
permissions:
  id-token: write
  contents: read
steps:
  - uses: aws-actions/configure-aws-credentials@<sha>
    with:
      role-to-assume: ${{ secrets.AWS_INFRA_OIDC_ROLE_ARN }}
```
The trust policy pins the repository's **immutable** OIDC subject,
`repo:<org>@<org_id>/<repo>@<repo_id>:*`, on the pre-existing GitHub OIDC provider. Audit secrets with
`gh secret list -R <repo>` and `--env <name>`.

### The version gate and the release
- `semver-label.yml`: on `pull_request` into `main`, types `opened`, `reopened`, `synchronize`, `labeled` and
  `unlabeled`; `contents: read` and `pull-requests: read`; the default checkout, which is the merge commit, with
  `fetch-depth: 0`.
- `version-main.yml`: on `pull_request` into `main`, type `closed`, only when `merged` is true; `concurrency:` on
  each job, with `cancel-in-progress: false` and `queue: max` (without it, one run waits and a newer one cancels it);
  `contents: write` and `pull-requests: read`; checkout of `merge_commit_sha` with `fetch-depth: 0`; then push the tag and
  run `gh release create <tag> --verify-tag --generate-notes` when the release is missing. Deploy jobs follow with
  `needs:`, and compare `merge_commit_sha` with `git ls-remote origin refs/heads/main`.
- Before a project that deploys moves, check that its deployment environment's branch rules and its cloud role's trust
  accept a run started by `pull_request`. Rules limited to `main`, or a trust limited to `refs/heads/main`, may refuse it.
  This is a hypothesis, not tested.

### The Claude Code GitHub App workflows
Both use `anthropics/claude-code-action` (major version v1), pinned to a full commit SHA like every
third-party action; `<sha>` in the examples stands for that pin. They use the `CLAUDE_CODE_OAUTH_TOKEN`
repository secret; the app install is in `/repository-settings`.

**`claude.yml` — on-demand assistant (`@claude`):**
```yaml
on:
  issue_comment: { types: [created] }
  pull_request_review_comment: { types: [created] }
  issues: { types: [opened, assigned] }
  pull_request_review: { types: [submitted] }
jobs:
  claude:
    if: contains(<event body/title>, '@claude')          # gate on the @claude mention
    permissions: { contents: read, pull-requests: read, issues: read, id-token: write, actions: read }
    steps:
      - uses: actions/checkout@<sha>         # fetch-depth: 1
      - uses: anthropics/claude-code-action@<sha>
        with:
          claude_code_oauth_token: ${{ secrets.CLAUDE_CODE_OAUTH_TOKEN }}
          additional_permissions: |
            actions: read                    # lets Claude read CI results on the PR
```
With no `prompt`, Claude follows the instruction in the comment that tagged it.

**`claude-code-review.yml` — automatic review:** runs on pull request `opened` / `synchronize` /
`ready_for_review` / `reopened`, and under `gitflow-multi-env` **skips pull requests into `main`** (the
promotion diff is huge and has nothing new). **`synchronize` re-reviews on every push**, so cost scales
with push count; keep pull requests tight.
```yaml
on: { pull_request: { types: [opened, synchronize, ready_for_review, reopened] } }
jobs:
  claude-review:
    if: github.event.pull_request.base.ref != 'main'   # skip the develop→main release PR
    permissions: { contents: read, pull-requests: read, issues: read, id-token: write }
    steps:
      - uses: actions/checkout@<sha>         # fetch-depth: 1
      - uses: anthropics/claude-code-action@<sha>
        with:
          claude_code_oauth_token: ${{ secrets.CLAUDE_CODE_OAUTH_TOKEN }}
          plugin_marketplaces: 'https://github.com/anthropics/claude-code.git'
          plugins: 'code-review@claude-code-plugins'
          prompt: '/code-review:code-review ${{ github.repository }}/pull/${{ github.event.pull_request.number }}'
```
