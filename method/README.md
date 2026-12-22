# The working method: single source

This directory is the **only place the owner's working method is edited**: the agents, skills and
commands every project uses. It was moved here from the `tadeumendonca-skills` plugin by
[#61](https://github.com/tedeuxx/mhw/issues/61). The
decision and the carrier map are in
[ADR-0032](../docs/adr/0032-this-repository-is-the-single-source-of-the-working-method.md).

| Directory | Holds | Rendered to |
| --- | --- | --- |
| `agents/<name>.md` | one agent: `name`, `description`, `purpose`, `tools` (an explicit `[]` for none), optional `disallowed-tools` (`mcp__<server>__<tool>` of a granted server), `skills` (preloads), then its brief | Claude Code `~/.claude/agents/`, Codex `~/.codex/agents/<name>.toml`, Kiro `~/.kiro/agents/<name>.json` |
| `skills/<name>/SKILL.md` | one skill: `name`, `description`, `purpose`, then its body | `~/.claude/skills/`, `~/.agents/skills/` (Codex), `~/.kiro/skills/` |
| `commands/<name>.md` | one owner-typed command: `name`, `description`, `purpose`, `argument-hint`, `example` (a one-line example for the first-run tour, #432; written into no carrier), then its body; any other front-matter field stops the render (~~`deprecated-aliases`~~, removed at #524) | `~/.claude/commands/`; a Codex skill with implicit invocation off; a Kiro skill |

**The sprint rites are skills, not commands** (owner, 2026-10-26: *"para mim sao skills"*):
`sprint-planning`, `sprint-review` and `sprint-retrospective` live in
`skills/<name>/SKILL.md`. The owner still invokes each by name (Claude Code `/<name>`, Codex `$<name>`,
Kiro `/<name>`), typing the iteration or period after it; a skill has no `argument-hint`, so its
description says what it takes. Unlike a command, a skill may also be loaded by the model on its own.

**The content lane is project-level (mhw#577).** `content-writer`, `content-reviewer`, `published-voice`,
`content-publishing`, `positioning-sync` and `funnel-review` are not shipped by the method. A project that
carries the lane renders them from its own `.mhw/method/` with `mhw install --project=<dir>`. **A project
carries the content lane when its own `.mhw/method/` carries these files**; a user-level copy still `HELD`
from an older install does not count. Where the project carries no content lane, none of them exists: do
not dispatch or load one, and say so.

The owner's ruling that `positioning-sync` and `funnel-review` go with the lane is recorded on mhw#577
(*"Vão junto"*); see ADR-0066.

**Installing it is opt-in until the plugin cutover (#63, #64):** `./mhw install --method`
renders it through `mhw install-user` (~~`global/install.sh`~~ until #503; ~~on Windows `mhw install-windows --method`, `global/install.ps1 -Method` until #497~~; on Windows the same `mhw install --method` under WSL or Git Bash since #606), which runs
~~`global/method/method_render.py`~~ `src/render/method.js` (Node since #489) as its own step.
`./mhw check`, `status` and `uninstall` cover it the same way. Every rendered file carries the
provenance stamp (ADR-0029). No script is installed: the rites run `mhw` commands, and a script an
earlier version installed is reported `STALE` by `check` and removed by the next install.

**The first-run tour, `/welcome` (#432), is generated.** `method/commands/welcome.md` ends with a
block that `node src/render/welcome.js` writes from every command's `purpose` and `example` and from
the tables of `glossary.md`; `--check` and `test/render/method-welcome.test.js` fail while it is stale.
After adding or changing a command or a glossary row, run the generator and commit the result.

**CI checks this source structurally on every pull request (#553).** The `skills-structural-check`
job runs `node .github/scripts/skills-structural-check.js`, and a finding turns `delivery-ci` red (the
ruleset that would require `delivery-ci` for a merge is written, not applied). It checks that every
skill, command and agent loads through the renderer's parser, every relative link names a file inside
the repository and every backticked `/name` names a method skill or command (or is declared, with its
reason, in `.github/skills-structural-allowance.json`), and the in-memory render carries each source's
body into every carrier (a command's with its harness token substituted per carrier). It is structural only: it does not show that a skill triggers or helps. A new
link or `/name` that does not resolve fails it; fix the reference, or declare it there with a reason.
The `native-validation` job (#758) also runs the latest Claude Code's own validation over these files.

The method carries **no hooks**. Edit the source here, never a rendered file; the next install
overwrites a rendered file and `check` reports the difference as `DRIFT`.
