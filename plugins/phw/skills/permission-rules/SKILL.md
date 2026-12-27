---
# managed-by: personal-multi-harness-workstation-configuration; source: method/skills/permission-rules/SKILL.md; plugin phw; do not edit, re-run the installer
name: "permission-rules"
description: "Decide whether an act on the forge, git or the cloud may run without the owner, and write the allow, ask or deny entry that says so. Use before adding or changing a permission entry, setting a project's committed permissions, or explaining a refusal or a prompt. Not for who merges (see github)."
user-invocable: false
metadata:
  purpose: "let an agent work without prompts inside what can be undone, and stop it at what cannot, with entries that match every spelling they mean to match"
---

Decide which acts run freely, which ask and which are refused, and write the entry so that it matches what it means.
Changing the workstation's own floor or allow list is the owner's decision: propose it, never widen it yourself.

## The tolerance test

**Anything tracked and reversible through version control is tolerable.** The danger is irreversibility
that escapes it: remote refs on protected branches, secrets, cloud state, live traffic. Effect contained
in the tracked tree: allow freely. Effect that escapes it: gate. What changes between loop models is only
*which command* crosses the line. Pick the loop model first (`github`, *Pick the model first*).

**`trunk-single-env` zones:**

| Zone | Contents |
|---|---|
| **Allow** | Edit/Write · git on feature branches (incl. push) · pull request create/view/diff/checks · issue ops · npm/npx · test runners · node/tsx/python3 · infrastructure format/validate/plan · cloud read-only · curl local |
| **Ask** | the release action |
| **Deny** | direct push to `main` · infrastructure apply/destroy from a laptop (`/terraform`) · direct cloud mutations · `git reset --hard` · `rm -rf` · **force-push** · **all** secret writes · repository delete/archive/rename · `--dangerously-skip-permissions` |

**`gitflow-multi-env` zones:** as above, plus merge to `develop` in **Allow**, the promotion merge to
`main` in **Ask**, and anything targeting production in **Deny**. Do not carry these zones into
`trunk-single-env`: `develop` does not exist there and `main` is the working branch.

**Restorable is the finer test, and an Ask needs a human to exist.** A force-push leaves the old tip in
the reflog; a cloud secret write usually sits behind version history. Their neighbours do not restore:
`git reset --hard` (uncommitted work has no other copy), a forge secret write (no history), a repository
delete (its id is never reissued, so every OIDC trust pinned to it breaks). An Ask in an interactive session under
**auto mode** has been measured to run the act with no prompt, while a headless session and a dispatched subagent
refused it. So before moving an act from Deny to Ask, measure what an Ask does in the mode your humans run; where it is
not honoured, keep the Deny.

**The deny costs almost no speed when local checks are strong**: the agent proves the work locally and never needs the
denied act. Weaken the local checks, and you must either loosen the boundary or gate everything.

## What the workstation's floor does and does not refuse

The floor is the deny list in `global/permissions.json`, in phw's own repository, installed as native deny rules in Claude
Code's administrator layer. A machine without that layer gets a copy in the user settings. A pattern may hold `*` anywhere,
and no hook backs it. The user's personal rules go in `permissions.deny` of the user's own settings.

Each layer holds one kind of act:

| Layer | What it holds |
|---|---|
| **Deny list** | what cannot be undone or reaches a third party |
| **Ruleset on the forge** | the trunk |
| **Auto mode's prose and Claude Code's own rules** | the rest. A `soft_deny` clears when the user names the act; a `hard_deny` does not |
| **Allow rule** | nothing: a command it matches runs with no further judgement, so keep it narrow |

- **New sessions start in auto mode.** The user can still change the mode.
- **A bare `git push` while on `main` is not denied by the floor.** Eight temporary patterns refuse a push that names
  `main`, or all branches, until every repository has its rulesets; then the ruleset refuses it.
  Branch protection does not stop an administrator credential when it exempts administrators.
  **Do not push to the trunk; branch and open a pull request.** That is an instruction.
- **A `gh api` write to a secret, a ruleset or a branch protection is refused**, so an agent cannot switch off the layer that
  holds the trunk. To read one, put the path first and pass no method: `gh api repos/<owner>/<repo>/rulesets --jq '…'`. A flag
  before the path, or `-X GET`, is refused too. **Three forms of the same write are not refused, so never send one:** a
  GraphQL mutation, a method joined to `-i` after the path (`-iX PUT`), and a path that the shell builds from a variable or
  a substitution.
- **The merge gate is the gatekeeper's own procedure.** No permission layer reads its verdict before a merge.

## In a claude.ai project thread

- **No permission rule applies there**: neither the workstation's floor nor the project's committed settings file, nor the hooks in it. An entry
  added to either changes nothing in a thread.
- **phw's plugin stands in for the floor**: its hook refuses the same deny list. It is written to ask before a connector act that
  reaches someone, publishes or deletes; that question is not measured in a thread. It has no allow list and no rule for one project alone.
- **Say which one refused**: the plugin's hook, auto mode, or the access the thread was given. Do not look for another way in any of the three.
- A deny that only one project needs is an instruction in that project's `AGENTS.md`, or a rule on the forge or the cloud, which holds everywhere.

## Two layers, and deny wins

1. **The workstation floor** carries the always-forbidden and protects every repository, even one with no
   local configuration.
2. **Per project, a committed settings file** holds that repository's inner-loop allow for its stack. It is a
   versioned contract (in Claude Code, `.claude/settings.json`), **never** the untracked
   local-override file (`settings.local.json`), which is never a place where a protection is relaxed.
3. **Deny from any layer wins**, so the floor is inescapable and the project layer only adds autonomy.
4. **A rule keyed on an environment name** (`staging`, `production`) lives in that repository's own settings,
   never in the shared floor. A single-environment repository carries no production-name (`*prd*`) deny
   patterns for environments it does not have.

## An entry's `:*` is a token boundary, not a raw prefix

`deny Bash(mkdir <P>/BOUND:*)` denies `mkdir <P>/BOUND` and lets `mkdir <P>/BOUNDX` through. Three consequences:

1. **Sibling flags must each be listed.** `--force` does not cover `--force-with-lease`; `rm -rf`,
   `rm -fR`, `rm -r -f` are the same act and each needs its own entry, or a `*` that covers it.
2. **An allow entry can carry a prefix past every deny beneath it.** `git -C <dir> <sub>` and a forge
   CLI's repo flag placed before the subcommand both change the prefix. Put the flag after the
   subcommand and the per-subcommand entry matches again.
3. **For "this flag anywhere in the command", use `*`, not `:*`.** `Bash(git push *--force*)` catches
   `git push origin main --force`; `git -C <dir> push --force` needs its own pattern. A flag the shell builds, or a
   script that runs the command, is caught by neither: state it as a gap.

**A hook, where one exists, answers before the settings:** a hook `deny` is final, and a hook that abstains hands the
command on. A hook rule can only be **stricter** than the layer beneath it, so it must fire on a subset of what the
runtime stops for, never on more.

**A composed command is matched element by element.** `a && b` with both allowed runs with no prompt; with one denied the
whole call is refused; with one unlisted, the runtime names that element. What still stops for a human is
`$(...)`/backticks, a `VAR=x cmd` prefix, and a redirect that creates a file. `/shell` carries the payload table.

## The `gh` repo flag accepts five spellings

`gh` accepts `-R owner/repo`, `-R=owner/repo`, `-Rowner/repo`, `--repo owner/repo` and
`--repo=owner/repo` as the same thing, and the same attached-value convention for every option
(`--base owner`, `--base=owner`, `-Bowner`). **A rule that misses a spelling does not loosen, it turns
off silently**: a guard matching only the spaced form let `gh -R=owner/x pr create` through with no
decision. An extraction regex must accept the same set as its trigger. Place the flag **after** the
subcommand (`gh pr view --repo o/r`), never `gh -R o/r pr view`, so the per-subcommand allow entry
matches.
