---
# managed-by: personal-multi-harness-workstation-configuration; source: method/skills/repository-settings/SKILL.md; plugin phw; do not edit, re-run the installer
name: "repository-settings"
description: "Set up or check a repository's merge route: branch protection, merge-commit-only, required statuses, and the Claude Code GitHub App. Use when one of these is set, read or refused. Not for the merge itself (see github)."
user-invocable: false
metadata:
  purpose: "give every repository the same merge route: settings on GitHub that refuse what the route forbids"
---

Set up the repository side of the merge route, or check it. The rules themselves, who merges and what holds a merge, are
in `github`: nothing a repository declares or sets here changes them. Documentation and the project's own adjustments to
a phw skill are in `repository-onboarding`.

## What a project's brief says

In plain text, in its root `AGENTS.md`: the branch slices target, when it is not `main`, the paths or acts that are boundary
in this project, and, where a merge publishes to production, the line that `github`, *A merge that publishes to production*, gives. It never says who merges, what a verdict does or what holds a merge, and it never claims to win over `github` on
them. No program reads it: a reviewer refuses a change that breaks this.

## Branch protection and the trunk

- `main` (and `develop` under `gitflow-multi-env`) is protected: pull request required, 0 approvals, no
  force-push or deletion. No release under the standard in `versioning` needs a bypass.
- **Where `enforce_admins` is `false`, branch protection does not stop an agent's push**: agents act
  through an administrator credential. Read it with
  `gh api repos/<owner>/<repo>/branches/main/protection --jq '.enforce_admins.enabled'`; the workstation
  asks before this read.
- A `gitflow-multi-env` production deploy uses a **GitHub Environment** with a required reviewer.
- The rulesets that require the statuses in `github`, *The statuses the rulesets require*, are declared in
  `global/github-repo-settings.json` in phw's own repository. Applying a ruleset is the owner's act.

## Merge commits only

- The deny floor refuses no squash. The ruleset does, with `allowed_merge_methods: merge`, where it is applied.
- **The repository setting refuses a squash too, whatever the spelling.** The standard is the same
  `global/github-repo-settings.json`: `allow_merge_commit: true`, `allow_squash_merge: false`,
  `allow_rebase_merge: false`.
  - Check: `gh api repos/OWNER/REPO --jq '[.allow_merge_commit, .allow_squash_merge, .allow_rebase_merge]'`
    (read-only). `phw check` runs the same read against the standard and reports drift.
  - Apply: `gh repo edit OWNER/REPO --enable-merge-commit --enable-squash-merge=false
    --enable-rebase-merge=false` — **the owner's act**; then run the check again.

## From a claude.ai project thread

- **Read with `gh api`**: a form that uses GraphQL is refused there, and `phw check` may not be installed. The *Apply* line above stays the owner's act.
- **An act that is the owner's goes to him as one line with its page**: `https://github.com/OWNER/REPO/settings` for the merge
  methods, `https://github.com/OWNER/REPO/settings/rules` for the rulesets, `https://github.com/apps/claude` for the app.
  `/install-github-app` is typed in a terminal, never in a thread.
- A read that is refused is **not read**, never a setting that is missing.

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
