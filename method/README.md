# The working method: single source

This directory is the **only place the owner's working method is edited**: the agents, skills and
commands every project uses. It was moved here from the `tadeumendonca-skills` plugin by
[#61](https://github.com/tedeuxx/mhw/issues/61). The
decision and the carrier map are in
[ADR-0032](../docs/adr/0032-this-repository-is-the-single-source-of-the-working-method.md).

| Directory | Holds | Rendered to |
| --- | --- | --- |
| `agents/<name>.md` | one agent: `name`, `description`, `purpose`, `tools` (an explicit `[]` for none), optional `disallowed-tools` (`mcp__<server>__<tool>` of a granted server), optional `model` (`opus` or `sonnet`) and `effort` (`medium` or `high`), `skills` (preloads), then its brief. Any other front-matter field stops the render | `~/.claude/agents/` |
| `skills/<name>/SKILL.md` | one skill: `name`, `description`, `user-invocable` (`true` or `false`, always declared), `purpose`, then its body. A skill the owner types may also carry `argument-hint` and `example` (a one-line example for the first-run tour; not rendered). Any other front-matter field stops the render | `~/.claude/skills/` |

**Every skill declares who invokes it.** `user-invocable: true` means the owner types `/<name>`, with its
arguments after it; these are the owner's commands. `user-invocable: false` means the name is not in his
slash menu and typing it does nothing; the model loads the skill when the task matches its description,
and an agent may preload it. A new skill declares `false` unless the owner asked for a command. The field
defaults to true in Claude Code, so the render and the structural check refuse a skill that omits it. The rule also holds for a project's own
`.mhw/method/skills`: until each one declares the field, `mhw install --project=<dir>` renders nothing. mhw
11.4.0 and earlier refuse the field, so a project adds it in the same change as the upgrade. The same holds for
`model`, `effort` and the `Skill` tool in a project's agents.

**An agent loads a skill it does not preload only when its `tools` name `Skill`**; every agent here does. The
grant covers every skill, the owner's commands included. `model` is an alias, never a model ID, so each
family's new version arrives on its own; an agent that omits `model` or `effort` runs with the session's.

**There is no `commands/` directory.** A command is a skill that declares `user-invocable: true`; a file in
`commands/` stops the render. An install removes a command file an earlier version rendered.

**The sprint rites declare `false`:** `sprint-planning`, `sprint-review` and `sprint-retrospective`. The
owner asks for one in his own words, naming the iteration or the period, or `/autonomy` reaches it.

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
provenance stamp (ADR-0029).

**A script reaches a home only when a brief or a skill names it.** `scripts/<name>.mjs`, named as
`{{method-scripts}}/<name>.mjs`, is copied alone and not executable to
`~/.local/share/personal-multi-harness-workstation-configuration/method/scripts/` (or under `XDG_DATA_HOME`), so it
imports `node:` modules only. Today that is `scripts/hold-2.mjs`, which `quality-assurance` runs to detect a harness
change with no lens marker. The other files in `scripts/` are run from a checkout or the npm package and are not
installed. A script no text names any more is reported `STALE` by `check` and removed by the next install.

**The first-run tour, `/welcome` (#432), is generated.** `method/skills/welcome/SKILL.md` ends with a
block that `node src/render/welcome.js` writes from the `purpose` and `example` of every skill that
declares `user-invocable: true` and from the tables of `glossary.md`; `--check` and `test/render/method-welcome.test.js` fail while it is stale.
After adding or changing a command or a glossary row, run the generator and commit the result.

**CI checks this source structurally on every pull request (#553).** The `skills-structural-check`
job runs `node .github/scripts/skills-structural-check.js`, and a finding turns `delivery-ci` red (the
ruleset that would require `delivery-ci` for a merge is written, not applied). It checks that every
skill and agent loads through the renderer's parser, every skill declares `user-invocable`, every
relative link names a file inside the repository and every backticked `/name` names a method skill (or is declared, with its
reason, in `.github/skills-structural-allowance.json`), and the in-memory render carries each source's
body unchanged. It is structural only: it does not show that a skill triggers or helps. A new
link or `/name` that does not resolve fails it; fix the reference, or declare it there with a reason.
The `native-validation` job (#758) also runs the latest Claude Code's own validation over these files.

**`test/method/harness-text.test.js` holds the wording (#758)**, from the record `test/method/harness-text.json`: no history and no citation, a size
ceiling whose named exceptions only shrink, no pointer to a skill, agent or heading that does not exist, no name of a native
command or agent, and every sentence listed as a protection still in its file. To remove, reword or move a protection, or raise a ceiling, name in `released` the owner's
comment that decided it. It reads sentences: a rule still written and contradicted elsewhere passes.

**The behaviour evals are `test/evals`**, run by the `skills-eval` workflow once the owner has stored its token (ADR-0062). Until then they do not run.

The method carries **no hooks**. Edit the source here, never a rendered file; the next install
overwrites a rendered file and `check` reports the difference as `DRIFT`.
