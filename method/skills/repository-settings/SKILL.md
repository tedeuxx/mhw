---
name: "repository-settings"
description: "Set up or check a repository's merge route: the declaration its AGENTS.md carries (loop model, integration branch, boundary triggers), `mhw check --project`, branch protection, merge-commit-only, required statuses, and the Claude Code GitHub App. Use when one of these is set, read or refused. Not for the merge itself (see github)."
user-invocable: false
purpose: "give every repository the same merge route: a declaration that never overrides the merge contract, and settings on GitHub that refuse what the route forbids"
---

Set up the repository side of the merge route, or check it. The rules themselves, who merges and what holds a merge, are
in `github`: nothing a repository declares or sets here changes them. Documentation and the project's own adjustments to
an mhw skill are in `repository-onboarding`.

## What a project declares — and nothing more

A project's root brief (`AGENTS.md`) carries **one** block, at column 0 and outside any code fence:

```
<!-- merge-authority:begin -->
- contract: merge-authority v1
- loop-model: trunk-single-env
- boundary-trigger: a merge touching `iac/`
- boundary-trigger: publishing an article in the owner's voice
<!-- merge-authority:end -->
```

- **`contract`** — required, once: the reference to the contract in `github` and the declaration format it uses
  (`v1` today).
- **`loop-model`** — required, once: one of the models in the contract.
- **`integration-branch`** — optional, once, under `trunk-single-env`: the branch slices target. It
  turns on the contract's release-candidate hold. A trunk brief that describes a release candidate or an
  `rc/` branch without declaring it is refused, because the hold would then rest on prose the contract
  does not see.
- **`boundary-trigger`** — any number: a condition, path or semantic, that makes a diff boundary in this
  project. It classifies; it may not say who merges, what verdict follows or what the owner must do.

**Any other key is refused**, and a key that names an executor, a verdict, a hold or a class mapping is
named as that override. A project brief may say more about its merges in prose (how to read its plan,
what to look at live), but it **references the contract instead of restating it**, and it never claims
that its own text wins over the method on merge authority.

## What `mhw check --project=<workspace-root>` enforces

It reads the project's root `AGENTS.md` and the installed copies of the `github` skill. It exits non-zero when:

- the installed method carries no readable contract, its copies disagree, or none understands the
  declared format: **fail closed**, with the install instruction, rather than validating against a
  missing or older contract;
- the block is absent, appears more than once, lacks `contract` or `loop-model`, names an unknown
  model, or carries any other key (executor, verdict, hold or class keys are named as overrides);
- a `boundary-trigger` value uses authority vocabulary (`APPROVE-`, ratify, escalate, hold, merges,
  go/no-go);
- a `trunk-single-env` brief describes a release candidate or an `rc/` branch in its live prose without
  declaring `integration-branch`, or a brief declares one under a model with no such variant;
- the live prose carries one of the known phrases of an override: the gate escalating, holding or not
  merging the boundary class, or the brief claiming it wins over the method;
- the live prose names a loop model other than the declared one.

**Live prose** excludes struck spans (`~~…~~`), code fences, blockquotes, HTML comments and quoted text.

**A green result is not proof that the brief overrides nothing.** The check parses one bounded block and a short list of
known phrases; it does not understand natural language, so an override worded differently passes and is left to review. It
reads only the root `AGENTS.md`. You run it: nothing runs it on its own.

## Branch protection and the trunk

- `main` (and `develop` under `gitflow-multi-env`) is protected: pull request required, 0 approvals, no
  force-push or deletion. No release under the standard in `versioning` needs a bypass.
- **Where `enforce_admins` is `false`, branch protection does not stop an agent's push**: agents act
  through an administrator credential. Read it with
  `gh api repos/<owner>/<repo>/branches/main/protection --jq '.enforce_admins.enabled'`; the workstation
  asks before this read.
- A `gitflow-multi-env` production deploy uses a **GitHub Environment** with a required reviewer.
- The rulesets that require the statuses in `github`, *The statuses the rulesets require*, are declared in
  `global/github-repo-settings.json` in mhw's own repository. Applying a ruleset is the owner's act.

## Merge commits only

- The deny floor denies the `gh pr merge --squash` and `gh pr merge -s` prefixes only; `gh pr merge 12 --squash` (flag
  after the number), `--auto --squash` and a script are not caught by a prefix.
- **The repository setting is what refuses a squash whatever the spelling.** The standard is the same
  `global/github-repo-settings.json`: `allow_merge_commit: true`, `allow_squash_merge: false`,
  `allow_rebase_merge: false`.
  - Check: `gh api repos/OWNER/REPO --jq '[.allow_merge_commit, .allow_squash_merge, .allow_rebase_merge]'`
    (read-only). `mhw check` runs the same read against the standard and reports drift.
  - Apply: `gh repo edit OWNER/REPO --enable-merge-commit --enable-squash-merge=false
    --enable-rebase-merge=false` — **the owner's act**; then run the check again.

## The Claude Code GitHub App

Every repository runs the Claude Code GitHub App for an on-demand `@claude` assistant **and** an automatic pull request
review: a quality signal beside the quality gate, not in place of it. Both are advisory and never gate a merge.

- **Setup, once per repository:** install the app with `/install-github-app` (a runbook step, not
  infrastructure code) and create the repository secret `CLAUDE_CODE_OAUTH_TOKEN` from
  `claude setup-token`. Both are the owner's acts.
- **The two workflow files** (`claude.yml`, `claude-code-review.yml`) are pipeline wiring; their
  triggers, permissions and cost are in `/github-actions`.
- **Trade-off:** the review is attributed to the owner's own account, not to a service identity, and its cost grows with
  the number of pushes.

## Repository descriptions

One format for every repository: `<apex-domain> — <repo role>: <stack/scope>`. The shared prefix tells a reader who sees
one repository alone that it belongs to a system.
