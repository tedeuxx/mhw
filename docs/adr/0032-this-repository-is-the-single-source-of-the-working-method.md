# ADR-0032: This repository is the single source of the working method, rendered into each agent harness's native user-level carriers

- **Status:** ~~proposed~~ accepted (2026-11-17, the owner's ratification recorded on [Issue #24](https://github.com/tedeuxx/mhw/issues/24#issuecomment-6961990569); see the amendment "2026-11-17: accepted" below). ~~The 2026-12-30 amendment is proposed.~~ The 2026-12-30 amendment is accepted, by [the owner's comment](https://github.com/tedeuxx/phw/pull/902#issuecomment-8231604166).
- **Date:** 2026-10-05
- **Deciders:** the owner (written by agents-lead)
- **Builds on:** [ADR-0014](0014-purpose-boundary-firewall-vs-plugin.md),
  [ADR-0026](0026-four-distribution-layers-rubric.md),
  [ADR-0027](0027-native-carrier-per-component-from-the-enforcement-matrix.md),
  [ADR-0029](0029-provenance-stamp-in-every-installed-file.md)
- **Issue:** [#61](https://github.com/tedeuxx/mhw/issues/61)
  (part of [#52](https://github.com/tedeuxx/mhw/issues/52);
  requirements document, sections 4a and 6)

## Context and problem

The owner's working method (agents, skills and slash commands) lived in the `tadeumendonca-skills`
plugin. The plugin reached Claude Code natively, Codex through a plugin that also registered hooks,
and Kiro through a generated Power whose loader reads skills only, so Kiro never received the agents.
The approved plan (#52) moves the method into this repository's user layer, renders it natively into
all three agent harnesses, and later regenerates the plugin from here ~~(#62)~~. *(Struck 2026-10-12,
#63: #62 became the Issue sync; the weekly tadeumendonca-skills sprint regenerates the plugin.)*

The owner's rulings on #61 that bound this record:

- `devops` moves **whole** to user level: *"tudo no usuario, verificacao de workstation nivel projeto
  git"*. A project's fit is checked through its workstation version key (#57), not a project copy.
- `planning-poker` **stays**: *"planning-poker é usado pelos agentes."* Its description must stop saying
  it is a reference pattern only.
- `product-lead` stays at user level.
- Every agent gets least privilege for its purpose and full autonomy within it, through native
  per-agent tool lists. Codex custom agents have no tool list (ADR-0027), so there it is an instruction.
- Native first; a gap is never filled with a hook. No hook moves (section 4a).
- Every rendered file carries the provenance stamp (ADR-0029).

## Decision drivers

- One source text per component; the installed files are renderings, and drift is a defect.
- Native carrier per agent harness, as the enforcement matrix measured it.
- The stamp is derived once, by `install.sh`.
- Keep the installer change in its own step, because other slices are editing `install.sh` at the same
  time (#60, #80).

## Considered options

1. **Copy the method into `method/` here and render it with a dedicated step (chosen).** `method/` is
   the source; ~~`global/method/method_render.py`~~ `src/render/method.js` (since #489, see its
   amendment) writes each agent harness's user-level carrier;
   `install.sh` calls it with its own mode and stamp. *Trade-off:* the method's text is carried as it
   stood in the plugin, so passages that describe the plugin's own files and hooks are now stale
   descriptions (see Consequences); and the plugin stays a second copy until ~~#62~~ *(struck 2026-10-12,
   #63: the weekly tadeumendonca-skills sprint)* regenerates it.
2. **Keep the plugin as the source and install its packages per agent harness** (Claude Code plugin,
   Codex plugin, Kiro Power). *Trade-off:* no copy, but Kiro gets no agents (its Power loader reads
   skills only), the Codex package registers hooks the hook budget retires, and the method keeps living
   outside the repository that governs the workstation, which is what #52 reverses.
3. **Inline every preloaded skill into each Codex agent's instructions, as the plugin's Codex builder
   did.** *Trade-off:* Codex agents start with their skills in context, as in Claude Code, but
   `quality-assurance` alone would carry about 460 KB of instructions (its brief plus six preloads, `wc -c`), repeated per agent; the skills
   are already installed as Codex skills, so the agent is told to load them by name instead.
4. **Fill the Codex tool-list gap with a hook.** Rejected by the hook budget (section 4a) and ADR-0027.

## Decision outcome

Option 1.

### What moved

From the plugin's `main` at commit `01045b660fc31fa6cb4f063fc0c5a2f1aa04db7c` (v2.0.104):

| Kind | Count | Members |
| --- | --- | --- |
| Agents | 8 | agents-lead, tech-lead, developer, quality-assurance, scrum-master, product-lead, content-writer, content-reviewer |
| Skills | 12 | agents-configuration, shell, documentation-standard, engineering-standards, definition-of-ready, definition-of-done, code-review, quality-gates, published-voice, content-publishing, devops, planning-poker |
| Commands | 2 | autonomy, new-issue |

Changes made in the move, and nothing else:

- The skill set and the preloads are moved as they are. The requirements document's section 6 proposes
  folding `code-review` into `definition-of-done` and `content-publishing` into `published-voice`;
  consolidating skills changes the owner's method, so that stays a proposal for him, not part of this
  move.
- `planning-poker`'s description says the agents use it to estimate; the body's reference-pattern
  paragraph is struck in place with the owner's ruling.
- `agents-configuration` gains one section: the plugin's session-start and end-of-turn hook checks, now
  as steps the agent runs (section 4a).
- **No text claims enforcement this method does not have.** Every file that names a plugin hook, guard
  rule or test opens with a note that those are the retired plugin's, that the rules they held are
  instructions now, and what is still mechanical: the workstation deny floor (where installed) and each
  agent's tool list. Passages that described a hook as actively denying, refusing or reporting are
  rewritten as instructions, or as denied by the deny floor where its prefixes cover the act (force-push,
  squash merge, `terraform apply`/`destroy`, `gh api` writes, and the rest of `global/deny-floor.conf`).
  The checks that remain only as text name the plugin in the past tense.
- `product-lead` loses the plugin-namespaced browser server and keeps `mcp__chrome-devtools`. The
  plugin's `mcp-guard.sh` limited that grant to the browser's read-only tools; the source now carries the
  same limit as `disallowed-tools` (the seven input-carrying tools), rendered as Claude Code
  `disallowedTools` and Kiro `excludedTools`, and as an instruction in Codex.
- Sanitisation: a few passages were abstracted before they entered this repository (categories:
  employer identification, a grey-zone health reference, and an employer-tooling reference).
- Front matter is normalised: every item has `name`; scalars are quoted.

Not moved here: the site-stack skills (`backend`, `frontend`, `cloud-infrastructure`, #64); `/blueprint`
(#75) and the new commands (#71 to #74), each its own Issue; the sprint and funnel rites and session
commands, which section 6 leaves out of the set; every hook.

### Carrier map (user level)

| Component | Claude Code | Codex | Kiro |
| --- | --- | --- | --- |
| Agent | `~/.claude/agents/<n>.md`: `tools` (an explicit `[]` for none), `disallowedTools`, and `skills` preloads | `${CODEX_HOME:-~/.codex}/agents/<n>.toml`, name with underscores; preloads, the tool list and MCP use as an instruction; `sandbox_mode = "read-only"` when the agent is granted no writing tool; no `mcp_servers` narrowing rendered | `~/.kiro/agents/<n>.json`: `tools`, `excludedTools`, preloaded skills as `file://` resources; **no `allowedTools`**, so nothing is auto-approved, because Kiro carries no deny floor |
| Skill | `~/.claude/skills/<n>/SKILL.md` | `~/.agents/skills/<n>/SKILL.md` | `~/.kiro/skills/<n>/SKILL.md` |
| Command | `~/.claude/commands/<n>.md` | a skill in `~/.agents/skills/<n>/` with `agents/openai.yaml` `policy.allow_implicit_invocation: false`; invoked as `$<n>` | a skill in `~/.kiro/skills/<n>/`, a slash command in CLI and IDE |
| Stamp | a `#` comment in the YAML front matter | a `#` comment (TOML, YAML); front matter comment in `SKILL.md` | front matter comment in `SKILL.md`; the first line of the agent's `prompt` (JSON has no comment) |

Tool names map from Claude Code to Kiro tags: `Read`, `Grep`, `Glob` to `read`; `Write`, `Edit` to
`write`; `Bash` to `shell`; `mcp__<server>` to `@<server>`. A tool with no mapping stops the render.

**Opt-in until the plugin cutover.** The method is installed only with `./workstation install --method`
(`install.sh --method`, `install.ps1 -Method`). Without it, and with no rendered method file present,
the step writes nothing and prints `METHOD  not installed`. Once installed, later runs keep it current and
`--check` covers it; `--uninstall` removes it. `./workstation status` prints a `method` line and names a
**DUPLICATE** when the method is installed while the `tadeumendonca-skills` plugin is enabled in Claude
Code (`enabledPlugins`) or Codex (`config.toml`). The reason, measured by the agents-lead lens on this PR:
with both present, Claude Code 2.1.289 and Codex list every agent, skill and command twice, and the
plugin's still-running `permission-guard.sh` keys its role rules on the namespaced agent type, so it
refuses the bare-named agents' posting, filing and merging.

**How it runs.** `install.sh` calls the renderer after its other targets, in every mode: install,
`--check` (`OK`, `STAMP`, `DRIFT`, `MISSING`, `STALE`), `--dry-run` and `--uninstall`, so
`./workstation install`, `check`, `status` and `uninstall` cover it. On Windows, `install.ps1` runs the
same renderer (install, `-Check`, `-DryRun`) with `--home=%USERPROFILE%`, when Python 3.9 or later is on
`PATH`; it has no uninstall mode, as before. A file is ours only when its
managed-by line names `source: method/`; any other file in the way is refused and left untouched. A
rendered file whose source was deleted is `STALE` and removed on install.

## Consequences

- Good: one source for the method, edited here and rendered into all three agent harnesses; Kiro gets
  the agents for the first time.
- Good: least privilege per agent is native in Claude Code (measured) and Kiro (documented) as a tool
  list. In Kiro nothing is auto-approved, so every call within the list prompts.
- Bad: **Codex agents carry no tool list.** The limit is an instruction, ~~plus a read-only sandbox for
  `scrum-master`, the only agent granted no writing tool~~ *(struck 2026-12-05,
  [ADR-0052](0052-scrum-master-reads-the-tracker-read-only.md): `scrum-master` holds `Bash` to read the
  tracker, narrowed by a `shell-allowlist`, which the renderer counts as no writing tool, so it keeps
  the read-only sandbox on Codex and does not query there)*. Codex documents a per-agent `mcp_servers`
  narrowing; this step does not render it, because the server names live in the owner's untracked MCP
  overlay (ADR-0017) and are not known here. So every Codex agent inherits the parent session's MCP
  servers, held back by an instruction only. Codex agents also have no preload field:
  they are told to load their skills by name.
- Bad: **Kiro is documented only.** `kiro-cli agent list` and `agent validate` need a login (measured).
  The tool tags are documented for Kiro IDE 1.x and CLI V3; on the CLI's default v2 engine they are
  assumed. Kiro command-skills cannot switch off implicit invocation; their description says to run
  them only when the owner types them.
- Bad: **the text still carries the plugin's history.** Measurements, struck passages and design
  arguments still name the plugin's hooks and scripts. Each such file opens with the note above, and no
  passage claims one of them runs; but a full rewrite of that history is later content work.
- Bad: the rules the plugin's hooks held mechanically on Claude Code (no posting by the content agents
  and `product-lead`, the gatekeeper as the only merger, no `gh issue create` by a reviewing agent, no
  plain push to the trunk) are **instructions** now. A per-agent tool list cannot split `Bash` by
  subcommand, and the deny floor matches prefixes for every session alike.
- Bad: the browser connector `product-lead` names is not defined by this step; its server definition
  is the MCP renderer's (ADR-0017).
- Bad: installing the method while the plugin is enabled duplicates everything and lets the plugin's
  hooks refuse the bare-named agents (above). The opt-in and the `status` warning make that visible; they
  do not prevent it.
- Bad: on Windows the renderer needs a Python 3.9+ interpreter on `PATH`; without one, `install.ps1` prints `SKIP` and exits 2. The Windows CI jobs are the only probe there.
- Bad: the rendered files are large (the method's source is about 1.0 MB of text (`cat method/agents/*.md method/skills/*/SKILL.md method/commands/*.md | wc -c`), rendered once per agent harness), and Kiro
  loads preloaded skills in full at agent start.

## Evidence

Measured 2026-10-05 on the reference machine, in throwaway homes under the session scratch directory
(`env -i`, `HOME`, `CLAUDE_CONFIG_DIR` and `CODEX_HOME` pointed there), no login and no model call:

- **Claude Code 2.1.289** (`claude -p --no-session-persistence --output-format stream-json --verbose
  --strict-mcp-config`): `init` lists the 8 agents in `agents`, the 12 skills in `skills`, and
  `autonomy` and `new-issue` in `slash_commands`. With `--agent <n>`, the session's tools are the
  agent's list intersected with the session's: `developer` and `tech-lead` get `Bash, Edit, Read,
  Write`; `quality-assurance` and `product-lead` get `Bash, Read, Write`; `scrum-master` gets none. The
  default session has no separate `Grep` or `Glob` tool on this version, so those names add nothing.
  `disallowedTools` in an agent's front matter removes the named tool (probe agent, `Write` excluded:
  `Read, Bash` against a control's `Read, Write, Bash`); this was measured with a built-in tool, and the
  MCP tool names in `product-lead`'s list were not exercised (no MCP server in the throwaway home).
- **Codex 0.160.0** (`codex debug prompt-input "hi"`): the 12 skills are in the model-visible skill list
  from `~/.agents/skills`; `autonomy` and `new-issue` are left out, as an implicit-off skill should be.
  Custom agents do not appear in this output (ADR-0027); listing them needs a model call, so they are
  **documented**, not measured. The suite parses each rendered agent file with `tomllib`.
- **Kiro CLI 2.27.1:** `kiro-cli agent list` and `kiro-cli agent validate --path <agent>.json` both stop
  at "You are not logged in". Every Kiro cell is **documented**
  ([Agent configuration reference](https://kiro.dev/docs/custom-agents/configuration-reference.md),
  [Skills](https://kiro.dev/docs/skills.md)).
- **Tests:** ~~`global/method/method_render_test.py`~~ `test/render/method.test.js` (since #489) asserts, per rendered file, the stamp and, per agent
  and agent harness, the tool list. It was mutation-checked by breaking the renderer in a copy of the
  tree: 19 mutations (each agent harness losing an agent's tool list, its exclusions or the stamp, an
  explicit `[]` becoming absent, the read-only sandbox dropped, `--home` ignored, a source agent
  without `tools` accepted, the opt-in gate removed, Kiro auto-approval restored, the Codex MCP note
  dropped) all turned it red; the unmutated copy stayed green.
- **Windows:** no local PowerShell. `global/install.test.ps1` checks the rendered method (tool list,
  stamp, Codex policy file, Kiro tools, `-Check` clean) on the Windows CI jobs, which are the probe.

## Amendment 2026-10-05: `devops` split by capability (#97)

The ruling above moved `devops` **whole** to user level. It stays at user level; it is no longer whole.
The owner, on [#97](https://github.com/tedeuxx/mhw/issues/97):
*"pois ficaria melhor ajustado a densidade de cada skill"*, *"eu acho valido nomear por capability"*,
and *"talvez quality e quality-gates deveria virar 1 coisa so"*. The method's skill set is now **14**,
not the 12 in *What moved* (that table records the plugin snapshot and is unchanged):

| Capability skill | Selected tool | Took from `devops` |
| --- | --- | --- |
| ~~`scm`~~ `github` (#757) | GitHub | branching per model, the PR-only path and the integration branch `rc/next`, merge commits only, the SemVer scheme and release flow, labels, the repository-settings standard, the permission floor for forge acts, the Claude Code GitHub App |
| ~~`ci`~~ `github-actions` (#757) | GitHub Actions | the workflow set, required checks and the `paths:` gotcha, OIDC roles, the secrets standard, pinned actions, the version and release workflows, the two Claude workflows |
| `quality-gates` (existing, merged) | SonarCloud | setup, analysis mode, the CI step, gate wiring, thresholds; red-gate diagnosis was added |
| ~~`provisioning`~~ `terraform` (#757) | Terraform Cloud | remote state, the pipeline-only IaC floor, infra-first ordering, the runner-role deletion gotcha |

Each opens with a disclaimer naming the selected tool and keeps every tool-specific word in one closing
`## Tool section — <tool>`, so a tool switch replaces that section only. Preloads: `agents-lead` takes
`scm` and `ci`; `tech-lead`, `developer` and `quality-assurance` take `scm`, `ci` and `provisioning`.
No new record: this keeps the decision above (user level, one source, native carriers) and changes only
the cut of one skill.

**Evidence, measured 2026-10-05 in a throwaway home** (`install.sh --method --overlay=none`):
`METHOD installed: 8 agents, 14 skills, 2 commands`; Claude Code 2.1.289's headless `init` lists `scm`,
`ci`, `quality-gates` and `provisioning` in `skills` and no `devops`; `codex debug prompt-input` (Codex
0.160.0) lists the four from `~/.agents/skills` and no `devops`. Kiro is *documented*, not measured.
`global/method/method_render_test.py` gained `CapabilitySkills`, which fails when a capability skill
lacks the disclaimer, lacks exactly one closing tool section, or carries a tool word outside both; 11
mutations of the skill sources turned it red and the unmutated copy stayed green.

## Amendment 2026-10-12: the plugin is fed by backlog sync, not by a file mirror (#62)

Status unchanged (proposed). The context above says the plan later regenerates the plugin from here
(#62), and
the first build of #62 (PR #158, closed) packaged `method/` in CI and pushed it to
`tadeumendonca-skills` on each release. The owner redirected it on 2026-10-12 (his words, translated,
recorded on #62): *"Demands made in mhw need to be adapted to the plugin's format"*, *"the only
expectation was to reflect Issues in the skills repo and, periodically (once a week), run the sprint and
generate the updated mirrored version"*, *"What matters is not losing the synchronism of
Issues/backlog"*. He agreed ("de acordo") to the mechanism below the same day.

**Decision.** What crosses from this repository to the plugin is the **backlog**, not files:

- A method demand is an mhw Issue labelled `method`. `.github/workflows/method-issue-sync.yml` reflects
  it as a twin Issue in `tadeumendonca-skills`, adapted to the plugin's format (which carriers change:
  agents, skills, commands, manifests, powers, hooks; and the acceptance criteria), with a hidden marker
  `<!-- mhw-issue: tedeuxx/mhw#N -->` and a link back. Edits, close and reopen follow; the mhw Issue
  gets the twin's link once. Runbook: [`docs/runbooks/method-issue-sync.md`](../runbooks/method-issue-sync.md).
- **The adaptation to plugin files is done by the -skills sprint**, which is weekly and scheduled later.
  Nothing in this repository writes plugin files. Until that sprint runs, `method/` here and the plugin
  can diverge; the twins are the record of what is owed. *(Amended 2026-10-12, #63: that sprint
  regenerates the plugin from `method/` here; it does not author the method there. See the amendment of
  that date on #63.)*

**New third-party action.** `anthropics/claude-code-action`, pinned by commit (v1.0.248, the commit `v1`
points at, verified with `git ls-remote` on 2026-10-12), joins `actions/create-github-app-token`
(v3.2.0, likewise pinned). It is the first model-running dependency in this repository's CI. Its blast
radius is bounded outside the model: the agent's only shell is ~~`.github/scripts/method_issue_sync.py`~~
~~`.github/scripts/method-issue-sync.js` (the 2026-11-21 amendment on #500)~~ the executable
`.github/scripts/method-issue-sync` *(corrected 2026-11-21, PR #541: the agent runs the executable by
path, which runs the `.js` module; the `node <script>.js` form was denied by the matcher on Claude Code
2.1.296 and 2.1.330, measured on macOS by the `agents-lead` lens; see the 2026-11-21 amendment)*, which writes only to the twin, meaning the App-authored Issue carrying the marker (-skills is public, so
a marked Issue opened by anyone else is ignored and named in a warning, never edited), only from files
in the run's scratch directory, and refuses credential-shaped text and any 12-character run of a token
the run holds; ~~it has no file-reading tools~~ it has no Read, Glob or Grep tool *(corrected 2026-11-21,
PR #541: Claude Code's built-in read-only commands, `cat` and `head`, still read the checkout; see the
"Consequence." paragraph of the 2026-11-21 amendment)*, and project settings are not loaded (read from the action's
source, `--setting-sources user`; not measured on a runner). The mhw
Issue's text is declared data, not instructions, in the prompt; that clause is an instruction to a model,
not a control.

**Cross-repository credential.** The GitHub App `tedeuxx-mhw-mirror`, now with Issues read/write and
Metadata read only, installed only on `tadeumendonca-skills`. Its token is minted per job, scoped to that
one repository and to `issues` (write in the sync job, read in the back-link job), and revoked when the
job ends. The model credential is `CLAUDE_CODE_OAUTH_TOKEN`, the owner's subscription, as in the other
two repositories; each run spends it. A PAT and archiving -skills without a mirror were rejected on
2026-10-11 and stay rejected.

**Rejected:** the CI file mirror (PR #158). It kept the files byte-identical but skipped the adaptation
the owner wants, and gave the CI write access to the plugin's contents.

**Evidence, 2026-10-12.** Written and tested: ~~`.github/scripts/method_issue_sync_test.py`~~
`test/ci/method-issue-sync.test.js` (since #500) checks the
workflow's structure (parsed with the runner's ruby) and drives the script against a stub `gh`. After the
agent, a deterministic `verify` step fails the run unless the twin exists in the mhw Issue's state.
~~**Not run:**~~
~~no secret is stored yet, and~~ GitHub runs this workflow only from `main`. *(Struck 2026-10-12: it ran
once. The first canary, run 38269161317 on mhw#162 at v5.5.0, failed in the sync job before any write
because bubblewrap was missing; no twin was created. The fix, #163, is written and tested and its isolation recipe is measured on a PR runner (`isolation-smoke` in `tests.yml` passed on #163, run 38273021598); it has
not run on `main`.)* *(Struck 2026-10-12: the
three secrets were stored that day, 13:43Z, per `gh secret list --repo tedeuxx/mhw`.)* The App's author login
(`app/tedeuxx-mhw-mirror`) is a hypothesis the canary confirms. *(Added 2026-10-12: a second canary,
run 38294048591 on v5.5.1, failed before any write; the likely cause is that the subprocess env scrub
drops secret-shaped env names, the two token names included (read from the 2.1.296 bundle and measured
locally on that version; on the runner it is inferred, the tool output was not printed). #165, written and tested and not run on `main`, hands the script its inputs as 0600 files
outside the agent's Write directory; the scrub stays on.)* *(Added 2026-10-12: a third canary, run
38307434605 on v5.5.2, got the inputs through and failed at the body write: the Write tool was denied
(observed). Claude Code matches file writes against `Edit(path)` rules only, so the `Write(path)` rule
granted nothing (measured locally on 2.1.296; inferred on the runner). #167, written and tested and not
run on `main`, grants the directory with an `Edit(path)` rule and keeps the Edit tool disallowed.)*

## Amendment 2026-10-12: the workstation is the single source; the plugin is a generated distribution nobody installs (#63)

Status unchanged (proposed). The owner, 2026-10-12, recorded on #63: *"a ideia é que ninguem use o skills
depois de migrar para o mhw"*, confirmed ("siga") after the orchestrator restated it. An earlier comment
on #63 the same day framed the choice as the plugin's files staying authored in tadeumendonca-skills;
that framing was withdrawn.

**Decision.**

- **The workstation is the single source of the method**: `method/` here, installed with
  `mhw install --method`. #130 then removes the plugin from the workstation.
- **The plugin is a generated distribution that nobody installs.** tadeumendonca-skills becomes a mirror:
  it receives method Issues through the sync, and a weekly sprint there regenerates the mirrored version
  from `method/` here. Scheduling that sprint is later work.
- **Demands enter as mhw Issues labelled `method`**, mirrored to tadeumendonca-skills as twin Issues by
  `.github/workflows/method-issue-sync.yml` (the amendment of this date on #62).
- tadeumendonca-skills carries a deprecation notice in its README and AGENTS.md and an ADR there pointing
  here. Its duplicate protections are removed only after the deny-floor slice ships, as #63 states.

**Not changed by this amendment.** The installer and the opt-in passages above (*Carrier map*,
`method/README.md`) are the next slice, with #130.

**Evidence, 2026-10-12.** The sync works end to end on `main` (v5.5.3), *measured*: canary 4 on mhw#162.
Run 38324740491 created the twin tadeumendonca-skills#564, authored by `app/tedeuxx-mhw-mirror` (the
login `TWIN_AUTHOR` assumed, now confirmed), `verify` passed (OPEN) and the back-link was posted by
`github-actions`. Run 38324871241, on closing mhw#162, closed the twin, `verify` passed (CLOSED) and the
back-link was not posted again. The weekly regeneration does not exist yet.

## Amendment 2026-10-12: the four rites move into `method/` before #130 (#130)

Status unchanged (proposed). *What moved* above left the sprint and funnel rites out of the set, while
the method's own briefs (`scrum-master`, `autonomy`, `agents-configuration` and others) kept pointing to
them, so uninstalling the plugin (#130) would have left those pointers naming commands that no longer
exist on the workstation. The owner, 2026-10-12, recorded on
[#130](https://github.com/tedeuxx/mhw/issues/130#issuecomment-6136293979), chose **"Mover para o
method/"** over retiring them or postponing #130, and made two preconditions of #130: the four rites
in `method/`, and the root-brief rename to `AGENTS.md` (ADR-0037) applied across `method/`.

- **Moved:** `sprint-planning`, `sprint-review`, `sprint-retrospective` and `funnel-review`, from the
  plugin's `commands/` at its `main` commit `4882b911`, into `method/commands/`. ~~They render like every
  other command: Claude Code commands, Codex skills with implicit invocation off, Kiro skills. The
  method now holds 11 commands.~~ *(Struck 2026-10-26: they are skills now; see the amendment of that
  date.)*
- **Adapted as at seeding, and nothing else:** the method's front-matter shape (`name`, `description`,
  `purpose`, `argument-hint`, quoted); the retired-plugin-hooks note at the top; the plugin's namespaced
  invocations (`/tadeumendonca-skills:<name>`) made bare in `autonomy` (the rite bodies carried none). Their
  text is otherwise the plugin's, including the plugin-hook descriptions the note qualifies.
- **Their scripts moved with them** (the lens and the gate on #170): the `milestone-*` family with
  `milestone_common.py`, `worklog.py`, and `funnel-review.sh`, from the plugin's `scripts/` at the same
  commit, into `method/scripts/` with their tests and fixtures (and the worklog contract the worklog test
  reads, in `method/scripts/worklog-contract/`). The render installs the scripts, never a test, to one
  user-level directory for every agent harness,
  `${XDG_DATA_HOME:-~/.local/share}/personal-multi-harness-workstation-configuration/method/scripts/`, with
  the managed-by line after the shebang; `{{method-scripts}}` in a rendered body becomes that directory, so
  a rite runs them from any repository, ~~and a `{{method-scripts}}/<name>` naming no script stops the
  render~~ *(struck 2026-10-16, #181: a name that resolves to a document one directory down is installed
  instead; see the amendment of that date)*. Adapted: `funnel-review.sh` defaults its root to the working directory's repository instead of
  its own place, and its test drops the two arms that fired the plugin's `cadence-notice` hook, which the
  method does not carry. Where these scripts first met a SonarCloud gate (the gate on #170, N1): a new
  `confine.py` resolves a path and refuses one outside the current work tree or the temporary directory,
  and `milestone_common.text_from_file` (a description is published) and `worklog.load` (what it loads
  becomes a published comment) read only through it; `milestone_common` validates the repository as
  `<owner>/<repo>` and the number as a positive integer before any `gh` call; the worklog's private-path
  regex carries a reasoned `NOSONAR` (it refuses `/tmp/`, it opens nothing); the render installs the
  scripts `0700`. Each has a test. Not moved: the worklog contract's place in a consuming repository
  (`docs/worklog/`), which the rites still name.
- **The rename:** every reference in `method/` to a project's root brief now names `AGENTS.md`;
  harness-path class lists, dated measurements and history keep the vendor-named file where it is a
  fact about a path or the past.

## Amendment 2026-10-13: the installer retires the plugin with the method (#130)

Status unchanged (proposed). #130 was an owner action, *uninstall the plugin*, with three preconditions:
the method installed, `mhw status` naming the DUPLICATE, and the deprecation shipped in
tadeumendonca-skills. Since this amendment the uninstall is installer work, in the method's own step.

- ~~**`mhw install --method` retires the plugin at user scope**~~ *(removed 2026-10-18, see that
  amendment)* (`global/method/plugin_retire.py`), right
  after the method renders and never after a failed render, so a session is not left with neither copy:
  Claude Code's `enabledPlugins` entry and the marketplace's `extraKnownMarketplaces` entry in
  `~/.claude/settings.json`, the plugin's scope `user` install records, and its marketplace once no
  record of any scope still uses it; Codex's `[plugins."tadeumendonca-skills@…"]` and
  `[marketplaces.…]` tables, verified with `tomllib`. Each changed file is first copied to
  `<file>.pmhwc-plugin-backup` (0600), and each change prints as old -> absent.
- **Project scopes are reported, never touched**: a scope `project` install record, or a project's own
  `.claude/settings.json`, changes through that repository's pull request.
- **Not `claude plugin uninstall` / `codex plugin remove`**, though those are the native mechanisms: both
  also delete the plugin's cache, which an offline `mhw uninstall` could not bring back. The script edits
  the records those CLIs write; the cache directories stay, unused.
- **`mhw uninstall` restores** what install removed, from those backups, and nothing else; it is
  idempotent. Windows (`install.ps1 -Method`) runs the same step; it has no uninstall, so the backups
  are the restore route there.
- **`mhw status`** keeps its method line: DUPLICATE while the plugin is enabled in the user settings, the
  workspace's settings or Codex, none after.

**The opt-in stays, and the passage above is not struck.** Making the method default-on would let a
routine `mhw install` or `mhw update` retire the plugin; the cutover stays the owner's deliberate act,
`mhw install --method` in a fresh session (ADR-0022), as #130 frames it. The rites and their scripts
(#170, the amendment above) are on `rc/next`; they reach `main` with the release candidate,
which must carry both before that act. Turning `--method` on
by default is a one-line change once the canary has passed.

## Amendment 2026-10-15: the method owns the review route, the loop-mode contract and the ask rules (#176)

Status unchanged (proposed). At 5.6.0 the method treated three blocks of a consuming project's root
brief as canonical: the review-chain routing table, the loop-mode contract (`<!-- loop-mode-contract
-->`) and *How to ask*. `autonomy` also pointed at a `<!-- hitl-escalation-format -->` delimiter that
no root brief carries any more. Neither `AGENTS.md` nor `global/AGENTS.md` here carries that content, so
a project removing its blocks would have left pointers that fail when followed. The owner ruled on
tadeumendonca-io#715 on 2026-10-13: *"Mover pro mhw"*.

**Decision.**

- **A new skill, `method/skills/orchestration/SKILL.md`, is the only canonical home** of the three
  rules. It has three sections: *Review is routed by type*, *The loop-mode contract* and *How to ask the
  owner*. It is written with generic placeholders and names no consuming project. Each project keeps
  its mode record in `docs/loop-mode.md`; the contract wins over a record that disagrees with it.
- **Every pointer is repointed** to it: `autonomy`, `funnel-review`, `sprint-planning`, `new-issue`,
  `scrum-master` and `agents-configuration`.
- **Preloads:** `scrum-master` (it ~~holds no tool, so it cannot open a skill on demand~~ held no tool
  then; since ADR-0052 it can `Read`, and the preload stays) and
  `agents-lead` (the `loop` row is its own lens). The method's skill count is 15.

**Why a separate skill and not a section of `agents-configuration`.** The rules are applied by the main
session, and a skill body does not reach a main session on its own: the main session sees the name and
description and loads the body when it chooses (measured for a skill body on Claude Code 2.1.263 in the
plugin's #409). `agents-configuration` is the largest skill in the set; a small skill with a sharp
description is what a main session can afford to load before every review dispatch, pool query and ask.

**Rejected:** the user-level brief, `global/AGENTS.md`. It does reach every main session natively on all
three agent harnesses, but it is the firewall (ADR-0014) and is loaded in every project, including ones
that do not run this loop. Its *Escalating to the owner* rules stay where they are, as the floor; the
skill's ask rules agree with them and add the interview rule and the list rule.

**Consequences.**

- Good: a consuming project can delete the three blocks without leaving a dangling method pointer.
- Good: one wording per rule, in the source every project installs.
- Bad: **reachability gets weaker for the main session.** A root brief loads with every session; the
  skill is loaded only when the main session follows its description, which is an instruction and
  not a load the agent harness performs. A project may keep a one-line pointer to the skill in its
  root brief. Restating the rules there would bring back the drift this move removes.
- Bad: until the owner installs a release carrying this skill, a project that has already deleted its
  blocks has neither copy on the reference machine.

**Evidence, 2026-10-15.** *Written and tested.* `global/method/method_render_test.py` gained
`OrchestrationOwnsTheBlocks`. It fails when any file under `method/` names one of the three block
markers, when a routing row, a contract untouchable or one of the five ask rules is missing, when the
skill names a consuming project, when either preload is dropped, or when the description loses the
trigger clause that is the main session's only route to the skill. The pointers are checked one by one:
each of the eleven pointer sites this change wrote, across six files (ten repointed from a root brief,
and one in `new-issue.md` that it added), is found by stable text of its own paragraph,
and the test fails when that paragraph, struck spans removed, no longer names the skill and the section,
or when the named section is missing from the skill. A second check fails when any file under `method/`
keeps one of the pre-move root-brief phrasings outside a struck span. A pointer written anywhere else, in
new wording, is not checked. 13 mutations of the subject files turned it red, and the unmutated copy
stayed green; a review round then found a per-file check that stayed green when one of a file's two
pointers went back to the root brief, and 7 further mutations, those two included, turned the per-pointer
checks red and recovered on restore. A second round found the eleventh site, `funnel-review.md`'s
precedence sentence, missing from the list, so rewording it back to the root brief stayed green; with
it added, 3 further mutations of that sentence turned the per-pointer check red and recovered on restore.
Rendered into a throwaway home: `METHOD  installed: 8 agents, 15 skills, 11 commands`. Claude Code
2.1.301's headless `init`, run in that home, lists `orchestration` in `skills` (*measured*). Codex was
not on this machine's path, so its listing from `~/.agents/skills` is *documented* (measured for the
other skills on 0.160.0, above). Kiro is *documented*. Nothing is installed on the reference machine.

## Amendment 2026-10-16: a rite's store contract is installed beside the scripts (#181)

Status unchanged (proposed). Refs [#181](https://github.com/tedeuxx/mhw/issues/181),
[PR #183](https://github.com/tedeuxx/mhw/pull/183). The 2026-10-12 amendment said the render installs
the scripts and that a `{{method-scripts}}/<name>` naming no script stops the render. `funnel-review`
writes its store against a contract, `method/scripts/funnel-review-contract/README.md`, and the rite
named that contract by a path relative to this repository's checkout. A session in a consuming
repository cannot resolve that path, so the installed rite could not reach the contract its own driver
writes against.

**Decision.** `{{method-scripts}}/<name>` resolves to one of two kinds of file:

- **A script** at `method/scripts/<name>`, installed as before.
- **A Markdown document** at `method/scripts/<dir>/<name>.md`, exactly one directory down. It is
  installed beside the scripts, at `<scripts>/<dir>/<name>.md`, **when, and only when, a rendered body
  names it** as `{{method-scripts}}/<dir>/<name>.md`. It is installed non-executable (the `0700` chmod
  stays scoped to scripts), with the managed-by line as an HTML comment on line 1 and the source body
  unchanged below it. A document no body names stays source-only: `method/scripts/worklog-contract/`,
  whose only reader is a test in the source tree, is not installed.
- **Any other name still stops the render**, with nothing written: a name matching neither a script nor
  a named document, a deeper path, a hidden directory, a `..` segment, or a document that is a symbolic
  link or sits in a directory that is one. Such a document is not loaded, so the body naming it fails
  as naming no file; the parent directory is checked because the `*/*.md` glob follows a symlinked
  directory.
- **Uninstall and `--mode=check` STALE detection see the document** (`candidate_files` reads
  `<scripts>/*/*.md`), and touch only files carrying this method's managed-by line. An emptied
  document directory is pruned on uninstall.

**Why.** An installed rite must reach the store contract its driver writes against, from any
repository. Installing the document through the token the rite already uses keeps one path rule for
everything a rite runs or reads, and installing only what a body names keeps the installed set derived
from the bodies rather than from a list.

**Rejected:** keep the contract in the source and name the checkout path. It costs nothing to render,
but every consuming session reads a path that does not exist on its machine. **Rejected:** install
every document under `method/scripts/`. It needs no naming rule, but it ships files no installed rite
reads, the worklog contract among them.

**Consequences.**

- Good: the rendered `funnel-review` names an installed path that exists, on Claude Code, Codex and Kiro.
- Good: a future rite can ship a contract by naming it, with no renderer change.
- Bad: the scripts directory now holds a second class of file, and a document's name is a rendered
  path, so renaming one is a change to every body that names it.
- Bad, on the transition: uninstalling with a v5.7.0 renderer leaves the contract file behind, because
  that renderer's `candidate_files` does not look one directory down; the file is inert and stamped,
  and the next install or uninstall with a renderer carrying this amendment removes it.

**Evidence, 2026-10-16.** *Written and tested.* `global/method/method_render_test.py`'s
`test_the_store_contract_ships_with_the_installed_rite` fails when the funnel-review contract is not
installed, not stamped, or not byte-identical to its source below the marker, when the worklog
contract is installed, or when a rendered carrier names a path that does not exist;
`global/method/method_commands_test.py` checks every rendered path into the scripts directory, one
directory deep included. Mutations of `method_render.py` (no document emitted, no `*/*.md` in
`candidate_files`, an unstamped document, every document installed) each turned a suite red and
recovered on restore. `test_the_installed_document_is_not_executable` fails when the installed
document carries any execute bit (calibrated by making `method_render.py` chmod documents `0700`), and
`test_a_document_through_a_symbolic_link_stops_the_render` fails when a named document that is a
symbolic link, or sits in a symlinked directory, is installed (calibrated by removing each of the two
checks in `load_documents`, one at a time; each turned only its own case red). Not run on Windows.
Nothing is installed on the reference machine.

## Amendment 2026-10-18: the plugin retirement step is removed (Issue #206)

Status unchanged (proposed). The owner's decision on Issue #206 (*"Os 4 agora"*) removes
`global/method/plugin_retire.py`, its suite and its call in `install.sh` and `install.ps1`. The 2026-10-13
amendment above was a one-shot migration for the cutover, and #130 is closed.

- **What install does now.** `mhw install --method` renders the method and does not read or edit any
  plugin record. `mhw status` still names a plugin left enabled beside the method (the `DUPLICATE`
  state), which is how a replicator finds one. Disabling it is the agent harness's own act: Claude Code
  `/plugin`, the Codex plugin commands, or the Kiro Powers panel.
- **What is lost.** Uninstall no longer restores a plugin an earlier install retired. A
  `<file>.pmhwc-plugin-backup` left by such an install stays on disk and is the way back by hand.
- **Evidence.** On the reference machine the plugin is not enabled in the Claude Code user settings
  (the owner's read-only check on #206). Replicator installs were not checked; the release notes ask
  them to run `mhw status`.

## Amendment 2026-10-26: a renamed command keeps its old name for one release

Status unchanged (proposed). The owner, 2026-10-26: *"-idea- deveria ser renomeado para -prd em todos
comandos com esse termo"* (every command whose name carries "idea" carries "prd" instead). Two commands
carried it: `new-idea` becomes `new-prd` and `idea-to-issues` becomes `prd-to-issues`. PRD (product
requirements document) is the document both write or read; its filename pattern,
`docs/<repo>-product-requirements-document-<subject>.md`, carries no command name and is unchanged.

**Decision.** A command's front matter may list `deprecated-aliases`, its old names. The renderer
renders each alias as a command of its own in every carrier: a Claude Code command file, a Codex skill
with implicit invocation off, a Kiro skill. The alias carries the command's whole body, a description
that opens *"Deprecated name of <new>, kept for one release."*, and a preface telling the agent to name
the new spelling to the owner once. Its provenance stamp names the current command's source file. An
alias that collides with a skill, a command, an agent or another alias stops the render, with nothing
written. Dropping an alias from the source makes `--mode=check` report its rendered files `STALE` and
the next install remove them, through the existing stale path.

**Why.** Nothing the owner types stops working with the rename, which follows the precedent of the
`workstation` command kept as a deprecated alias of `mhw` (ADR-0034, 2026-10-06 amendment, removed
2026-10-18). Rendering a second command is the only route that reaches all three agent harnesses:
none of their user-level command carriers has a field this renderer can set to give one file a second
name. That is *documented* at best and **not measured** in any of the three: no build was searched
for an alias field and none was exercised.

**Rejected:** rename with no alias. It costs nothing to render, but every old spelling stops working
at once, which is a breaking change for the owner's typing habit, cut as major. **Rejected:** an alias
whose body only says "run `new-prd`". It is shorter, but whether one command can invoke another differs
per agent harness and was not measured, so the alias could run nothing.

**Consequences.**

- Good: `/new-idea`, `$new-idea` and their Kiro form keep running the same steps for one release, and
  the agent tells the owner the new name.
- ~~Good: the next rename uses the same field, with no renderer change.~~ *(Struck 2026-11-20, #524: the
  field and its renderer code were removed with the two aliases; see the note below.)*
- Bad: for one release each old name is a second full copy in every carrier, so a harness command list
  shows both names, distinguished only by the description.
- Bad: removing an alias is a breaking change (major), and nothing schedules it: the next release that
  drops `deprecated-aliases` from the two files does it. The `workstation` precedent shipped one major
  later than its own note said.

**Evidence, 2026-10-26.** *Written and tested.* `global/method/method_render_test.py`:
`test_the_deprecated_aliases` (the declared set, and no command name still carrying "idea"),
`test_a_deprecated_alias_renders_the_command_under_its_old_name`, `test_a_colliding_alias_stops_the_render`
and `test_a_dropped_alias_is_removed_on_the_next_install`; `global/method/method_commands_test.py`:
`test_deprecated_names_still_run_the_whole_command`. Seven mutations of the source (no alias emitted,
no deprecation note, the body dropped, the collision check off, the description unmarked, the alias
undeclared, the alias misspelled) each turned at least one suite red, and both recovered on restore.
Not run on Windows. Nothing is installed on the reference machine, and no agent harness was observed
listing or running an alias.

**Note 2026-11-20: the grace period is served and the aliases are removed (#524).** The owner, on
2026-11-20: *"outro ponto que erradamente ainda temos /new-idea . isso nao deveria existir depois do
/new-prd"* (`/new-idea` should not exist now that `/new-prd` replaces it). Releases v10.0.0, v10.1.0 and
v10.1.1 shipped after this amendment, so its "one release" is past.

- **Removed:** `deprecated-aliases` from `method/commands/new-prd.md` and
  `method/commands/prd-to-issues.md`, so `/new-idea`, `$new-idea`, `/idea-to-issues`, `$idea-to-issues`
  and their Kiro forms no longer render. The field itself is gone from `global/method/method_render.py`
  too (its parsing, its collision check, `alias_command` and the count in the `METHOD` line), because
  nothing else used it.
- **Added in its place:** each source kind (skill, command, agent) accepts only the front-matter fields
  the renderer reads, and any other field stops the render with nothing written. Before this, an
  unknown field was ignored without a word, so a restored `deprecated-aliases` line would have rendered
  nothing and said nothing.
- **What an earlier install left:** the eight stamped alias files (four per alias) are reported `STALE`
  by `--mode=check` and removed by the next install, through the existing stale path; their skill
  directories are pruned. A copy whose managed-by line was edited away is the owner's file: it is never
  removed and never reported. A stamped copy the owner edited keeps its marker, so it is removed like
  any stale rendered file.
- **Cut:** major, as the "Bad" consequence above said: a name the owner could type stops working.
- **Evidence, 2026-11-20.** *Written and tested.* `global/method/method_render_test.py`:
  `test_no_old_command_name_is_left`, `test_the_retired_aliases_an_earlier_install_left_are_removed`,
  `test_an_unstamped_copy_of_a_retired_alias_is_left_alone` and
  `test_an_unknown_front_matter_field_stops_the_render`; `global/method/method_commands_test.py`:
  `test_retired_names_are_not_rendered`. Restoring the field in `method/commands/new-prd.md` turned 27
  tests of the renderer suite red, the regression test among them; dropping the command field check
  from the renderer turned exactly the unknown-field test red; both recovered on restore. Not run on
  Windows. Not installed on the reference machine: the owner's install of the release and his check that
  the aliases are gone from all three agent harnesses are what remains.

## Amendment 2026-10-26: the sprint rites are skills, not commands

Status unchanged (proposed). The owner, 2026-10-26: *"nao sei se precisamos de comandos para os ritos
de sprint. para mim sao skills."* This changes how the 2026-10-12 amendment above carried the four
rites; its sentence on rendering them as commands is struck in place.

- **Moved:** `sprint-planning`, `sprint-review`, `sprint-retrospective` and `funnel-review`, from
  `method/commands/<name>.md` to `method/skills/<name>/SKILL.md`. Bodies unchanged except: the
  `argument-hint` key is dropped (the skill shape has none) and its text folded into the description;
  `$ARGUMENTS`, which only Claude Code substitutes, becomes "the iteration the owner named after this
  skill's name"; a dated note at the top names the invocation on each agent harness. Every pointer in
  `method/` to `commands/<rite>.md` now names `skills/<rite>/SKILL.md`, except four history lines (a path
  in the plugin at a named commit, or a dated measurement of the plugin's file), which a test lists.
  The method now holds 19 skills and 8 commands (with `need-me`, added the same day).
- **How they render.** Like every method skill: the same text in `~/.claude/skills/`, `~/.agents/skills/`
  and `~/.kiro/skills/`, with no Codex `agents/openai.yaml`. Install removes the rite's earlier
  `~/.claude/commands/<name>.md` and its Codex implicit-off policy as no longer rendered (the existing
  `REMOVED … (no longer in method/)` path), and rewrites the Codex and Kiro `SKILL.md` from the skill;
  a test installs the earlier shape and then this one and checks that.
- **Invocation by name, per agent harness, at its evidence level.** Claude Code: **measured**
  (2.1.311, a throwaway configuration directory, not logged in): the headless `init` lists all four in
  `skills` and in `slash_commands`, so `/<name>` is offered; running one was not measured (needs a
  login). Codex: **measured** (0.163.0, `codex debug prompt-input` with an empty `CODEX_HOME`): the four
  rendered rite skills are in the model-visible skill list, and are absent when run from a directory
  without them; explicit `$<name>` invocation is **documented**, not measured. Kiro: **documented** only
  (every skill is a slash command in CLI and IDE, the enforcement matrix); no Kiro cell is measured.
- ~~**The same for the workspace `session-finish`** (owner: *"mesma coisa session finish"*): the
  workspace command `.claude/commands/session-finish.md` and its Codex mirror
  `.agents/skills/source-command-session-finish/` become one skill text in `.claude/skills/session-finish/`
  and `.agents/skills/session-finish/`. Claude Code 2.1.311 lists it in `skills` (**measured**; the
  `slash_commands` entry is confounded here, since a worktree's parent checkout still carries the old
  command file); Codex 0.163.0 lists it as a model-visible skill (**measured**). The workspace has no
  `.kiro/skills/`, so Kiro keeps the route through `AGENTS.md` and its steering. See ADR-0021's
  amendment of this date.~~ *(Struck 2026-10-29:
  the workspace skill is removed; see the amendment of that date below.)*

**Considered options.**

1. *Skills, model-invocable (chosen).* What the owner said. A rite the drain names at its terminal
   condition can now be loaded by the model as well as typed.
2. *Skills with model invocation switched off* (Claude Code `disable-model-invocation`, a Codex
   implicit-off policy). Rejected: it keeps the command's behaviour under a skill's name, which is not
   what he asked, and Claude Code's key is not part of the shared skill shape the renderer writes for
   all three agent harnesses.
3. *Keep them as commands.* Rejected by his words.

**Consequences.**

- Good: one shape for every rite; the owner's typed names keep working on all three agent harnesses;
  the rites stop carrying a Claude-Code-only placeholder.
- Bad: a model may now load a rite on its own when its description matches. Each rite's owner acts
  (composing an iteration, ruling on proposals) are unchanged and remain his; that a model loads a rite
  is not his go. On Codex the rites are now in the model-visible skill list, which they were kept out
  of before. A skill has no `argument-hint`, so Claude Code shows no argument hint after the name.
- Not covered: whether a model loads a rite at the wrong moment is not observable by any layer; it is
  an instruction held by the rite's text.

**Evidence level.** *Written and tested*; the listings above were *probed* in throwaway directories.
Not installed on the reference machine.

## Amendment 2026-10-29: the workspace `session-finish` skill is removed

Status unchanged (proposed). The owner decided, recorded on PR #233
([comment](https://github.com/tedeuxx/mhw/pull/233#issuecomment-6510816092)), to remove the workspace `session-finish` skill on every agent harness; the
`session-finish` bullet of the 2026-10-26 amendment above is struck in place. The method's own skills
and commands are untouched: `session-finish` was a workspace skill of this repository, never a
`method/` skill. The delivery route is `workspace/README.md` and `workspace/delivery.py`, which agents
on every harness follow directly; see ADR-0021's amendment of this date.

**Evidence level.** *Written and tested.* Not installed on the reference machine.

## Amendment 2026-11-01: the method owns merge authority, and a project brief only classifies (#195)

Status unchanged (proposed). This extends the 2026-10-15 amendment (#176), which moved the method-wide
orchestration rules out of each project's root brief, to the one rule it left behind: who merges.

**Context.** Three fully green merge requests in a consuming web-product project returned
`APPROVE-PENDING-HUMAN` although none of the method's four holds applied. That project's root brief said
the gate escalates the boundary class to the owner and that the brief wins where a platform skill
disagrees; the closer brief wins in a session, so the method's executor and verdict mapping were
overridden. The owner chose canonicalization with verification (2026-10-17, recorded on #195).

**Decision.**

- **The canonical contract is the `merge-authority` skill** (`method/skills/merge-authority/SKILL.md`):
  a fenced, machine-readable block mapping each supported loop model to its executor, its verdict
  literals, its complete hold set and the relation between the safe and boundary classes.
  `trunk-single-env` keeps the 2026-08-23 rule (the gate merges safe and boundary, four holds).
  `gitflow-multi-env` keeps the method's earlier rule and does not import the trunk one: the boundary
  class is itself a hold there, and the promotion is ~~the owner's~~ held for the owner *(amended 2026-11-01, #133: the gate executes it on his cited comment; see the amendment below)*. The `rc/next` variant of
  `trunk-single-env` (`scm`) is modelled too: a project that declares `integration-branch` gets the
  contract's release-candidate hold, so the promotion pull request into the trunk waits for the owner's
  explicit go *(since #133, his go is his own comment, cited by URL; the gate then executes the merge)*. A project can turn that hold on and cannot turn it off; a trunk brief that describes a
  release candidate without declaring the branch is a finding.
- **A project declares, in one bounded block of its root `AGENTS.md`, only its loop model, the contract
  reference, its integration branch if it has one, and its own boundary triggers.** It may not declare an executor, a verdict, a hold or a class
  mapping.
- **Operational copies stay where an actor reads them** (`quality-assurance`, `agents-configuration`,
  `quality-gates`, `/autonomy`, and the workspace delivery route's clearance literals). Each method copy
  carries a projection block generated from the contract; `global/merge_authority_test.py` asserts each
  block equals the projection, each copy still names its verdicts, the gate's description carries the
  trunk mapping, and no copy's live prose carries a known legacy phrase.
- **`mhw check --project=<workspace-root>`** validates the project's block against the **installed**
  contract (`global/merge_authority.py`). It fails closed (exit 2) when the installed method carries no
  readable contract, its copies disagree, or none understands the declared format; it exits 1 on a
  finding. The contract's content `version` and its `declaration-versions` are separate, so a change to
  the verdict set does not force every project to edit its brief.

**Considered options.**

- **Chosen: a machine-readable contract plus a bounded declaration and a check.** Trade-off: it parses
  one block and a short list of known phrases; an unrelated paraphrase outside the block is a
  review-level false negative, and the suite asserts that limit so it stays visible.
- **Rejected: prose canonicalization only** (point every brief at a skill section, as #176 did). Cheaper,
  but it is exactly the state that let a project brief override the method unnoticed: nothing would go
  red.
- **Rejected: a semantic check over the whole brief.** Natural language cannot be proven complete by a
  pattern; it would claim enforcement it does not have.
- **Rejected: a hook.** The workstation's hook budget admits hooks only for existential risk, and a
  merge-authority drift is not one.

**Consequences.**

- Good: one place decides who merges; a project's boundary triggers stay its own; the regression (a
  project turning boundary into a fifth hold) goes red in the check and in the suite.
- Bad: a new skill in every carrier; consuming projects must add the block before the check is green;
  the check reads only the root `AGENTS.md`; Windows (`install.ps1`) does not run the project section.
- Residual: in this repository the release-candidate hold is an instruction. `workspace/delivery.py`
  runs its review gate only for a pull request into `rc/next`, and its route into `main` reads no
  verdict and no owner artifact. This slice does not change that route.
- Seam: #133 (an owner authorization must cite his comment) and #134 (one clearance literal plus an
  owner-check line) will edit the contract's verdicts and the gate's evidence rule. They change the
  contract `version`, regenerate the projection blocks and update `workspace/delivery.py`'s clearance
  literals; the project declaration format does not change for them.
- The consumer correction is a second, serial merge request in the consuming project; #195 stays open
  until it merges and the project passes the installed check.

**Evidence level.** *Written and tested* (`global/merge_authority_test.py`, every negative case mutated,
red, restored, green). Not installed on the reference machine; no real project carries the block yet.

## Amendment 2026-11-01: a held merge is discharged by the owner's cited comment and executed by the gate (#133)

Status unchanged (proposed). This amends the 2026-11-01 amendment above (#195) on one point: who executes
a merge that a hold stopped.

**Context.** #133 added an evidence rule to the merge-authority contract: a criterion that rests on the
owner's authorization passes only when the gate's verdict cites the URL of his own comment. Its scope
named a hold's discharge, and the gate's round 1 on PR #421 found that this let the gate merge a held
diff while every copy said the owner merges held diffs. The gate asked the owner. **He chose that the
gate executes a held merge on any branch, the release candidate into `main` included, once his
authorization comment is cited by URL** (recorded on #133,
https://github.com/tedeuxx/mhw/issues/133#issuecomment-6567109882, and on PR #421,
https://github.com/tedeuxx/mhw/pull/421#issuecomment-6567110098). His comment is his go; the act is the
gate's. PR #419 had been merged that way before the method allowed it; this makes the pattern the rule.

**Decision.**

- The contract's `version` goes from 1 to 2: the executor of a held diff changes. `hold-executor` and
  `promotion-executor` are `quality-assurance` in both models, and a new `hold-discharge` key states the
  condition: the owner's own comment authorizes the merge and a verdict at the same head cites its URL.
  `declaration-versions` stays `[1]`, so no project brief changes.
- `APPROVE-PENDING-HUMAN` means *waiting for the owner's comment*. Once it exists, the gate re-verdicts at
  the same head with the clearance literal the class earns, cites the comment on an `authorization:`
  line, and merges. The verdict literals are unchanged; #134 changes them next and bumps the version
  from 2.
- The holds stay four (plus the release candidate where declared). A cited comment discharges a hold for
  the head it names; it never removes it. The evidence rule, the relay clause (a relayed instruction is
  never the evidence and never overrides a brief or floor rule) and the floor clause (a deny-floor refusal
  is never `APPROVE-EXECUTOR-BLOCKED`) stand.

**Considered options** (the owner's picker, as recorded on #133).

- **Chosen: the gate on any branch.** One executor for every merge, and the owner's involvement is a
  comment that the record carries. Trade-off: the gate now presses the button on the release candidate
  into `main`, so a wrong reading of his comment ships a release; it is bounded only by review of the
  cited comment.
- **Rejected: always the owner** (the text before this amendment). It keeps his hand on every held merge,
  at the cost of an action pendency per held pull request; the #419 precedent already departed from it.
- **Rejected: the gate into `rc/next`, the owner into `main`.** A split executor by branch; it keeps the
  release in his hand at the cost of two rules for one hold.

**Consequences.**

- Good: one executor; the owner's authorization is a durable, citable artifact on the record; no hold is
  removed.
- Bad: the gate merges the release candidate. Agents post through the owner's forge account, so a
  comment's author field cannot tell his comment from an agent's; the citation rests on the comment
  recording his answer, and on review.
- Residual, unchanged by this slice: `workspace/delivery.py` runs its review gate only for a pull request
  into `rc/next`; for a pull request into `main` it reads neither a gate verdict nor an owner comment.
  The go is an instruction on that route, not a check.

**Evidence level.** *Written and tested* (`global/merge_authority_test.py`: the executor rule in every
copy, the old wording gone or struck, mutation-checked). Not installed on the reference machine.

## Amendment 2026-11-02: one clearance literal plus an owner-check line (#134)

Status unchanged (proposed). This amends the merge-authority contract recorded above (#195, as amended
for #133) on its verdict set. It reverses the boundary-literal design of the methodology library's
ADR-0002 amendment #16 on one point, the separate literal, and leaves its decision, that the gate
merges the boundary class, in force.

**Context.** Under `trunk-single-env` the gate merged the boundary class under its own literal, so the
record would say which class shipped without a pre-publication check. The `-skills` sprint-05
retrospective (quality-assurance, finding 2) measured that 30 of 36 merges in its window carried the
boundary literal: the literal no longer told the owner whether he saw a change before it went live. In
this repository the last verdict on the 40 most recent merged slices into `rc/next` was the boundary
literal 28 times, `APPROVE-AND-MERGE` 11 times and `APPROVE-PENDING-HUMAN` once (measured 2026-11-02
with `gh pr list --repo tedeuxx/mhw --state merged --limit 40 --base rc/next --json number,comments`
and the second line of each PR's newest `gatekeeper-verdict` comment). The owner ruled for the
proposal at the sprint-06 planning, 2026-10-10 (*"de acordo com as sugestoes"*), recorded on #134.

**Decision.**

- ~~Boundary class → `APPROVE-AND-MERGE-BOUNDARY`~~. The contract's `version` goes from 2 to 3: the
  verdict set changes. `APPROVE-AND-MERGE` is the one clearance literal for the safe and the boundary
  class; the contract lists the old literal under a new `retired-verdicts` key, every reader refuses
  it, and no operational copy's live prose names it (struck, fenced or quoted history may).
- Every gate verdict carries an `owner-check:` line on line 4, directly under `head:`, valued `none` or
  exactly one live act the owner should perform after the merge. A value other than `none` is also
  posted, verbatim, on each Issue the pull request references. A verdict without the line is malformed.
  The rule is a new `owner-check` key in the contract, projected into every operational copy.
- The safe/boundary classification survives: it still decides which holds can apply. The holds, the
  executor, `APPROVE-PENDING-HUMAN`, `APPROVE-EXECUTOR-BLOCKED` and `REQUEST-CHANGES` are unchanged,
  and `declaration-versions` stays `[1]`, so no project brief changes. ~~Hold 1 does not apply: one literal
  instead of two widens nothing the gate may merge.~~ *(Struck in gate round 1 on PR #423: hold 1 also
  covers a diff that changes the gate's *Classify — who may merge* section, which this one does, so the
  merge waits for the owner's own comment, cited by URL, as #133 provides.)*
- `workspace/delivery.py` accepts only `APPROVE-AND-MERGE` and refuses the retired literal by name, with
  no transition window, and refuses a verdict without its `owner-check:` line.

**Considered options.**

- **Chosen: one literal plus a mandatory `owner-check:` line**, refused without a transition. Trade-off:
  every reader and every gate habit changes at once, and an existing verdict stops matching; a verdict
  is head-scoped, so a merge already needs a fresh one, and no pull request was open when this was
  measured (`gh pr list --repo tedeuxx/mhw --state open` returned `[]`).
- **Rejected: accept the retired literal during a transition.** It strands nothing that a fresh verdict
  does not already fix, and it would keep two vocabularies in the one reader whose job is to be strict.
- **Rejected: keep the boundary literal and add the line.** The literal carries no information the
  line does not, and 30 of 36 merges show it was being read as noise.
- **Rejected: rename the clearance literal.** Every reader would change for no added information;
  `APPROVE-AND-MERGE` already means a cleared merge.

**Consequences.**

- Good: what the owner should check after a merge is a field he can read, and the Issue carries it; the
  verdict set is smaller; a retired literal returning to a copy's live prose goes red, anywhere in it.
  That needed one repair (gate round 2 on PR #423): the live-prose reader recognised a fence only when
  it was indented at most three spaces, so a fence inside a list item inverted the strike pairing after
  it and the check was blind over about 300 lines of the gate's brief. A fence is now recognised at any
  indentation, and a test plants the retired literal above every `## ` heading of the four copies.
- Bad: the merge record no longer says, from the literal alone, that a change shipped without a
  pre-publication check; that now rests on the gate writing an honest `owner-check:`. A consuming project
  brief that still names the retired literal is not flagged by `mhw check --project`, which reads only
  the declaration block and the known legacy phrases.
- Residual, unchanged: `workspace/delivery.py` reads no verdict on a pull request into `main`.

**Evidence level.** *Written and tested* (`global/merge_authority_test.py` and
`workspace/delivery_test.py`, each new negative case mutated on the source, red, restored, green). Not
installed on the reference machine.

## Amendment 2026-11-07: the reader-facing lens leaves its artifact before the gate (#197)

Status unchanged (proposed). This extends the method-owned review route recorded in the 2026-10-15
amendment (#176). It changes no hold, no verdict literal and no merge executor (#195, #133, #134).

**Context.** The sprint-06 retrospective of the site repository recorded two pull requests that reached
the gate with every other check green and came back `REQUEST-CHANGES` only because the reader-facing
copy artifact was absent; the next gate verdict at the same head carried it and cleared. The cost was a
gate round with no diff change. The method stated both halves of the gap: `autonomy` said nothing
enforces the copy-lens dispatch, and the gate's brief made the gate itself relay the copy verdict, which
can only happen after the gate is already running.

**Decision.**

- The `orchestration` skill gains *Before the gate: the reader-facing lens leaves its artifact*. Before
  it dispatches `quality-assurance`, the orchestrator reads the pull request's actual diff at its full
  current head; the type, the `reader-facing` label, path lists and extensions are signals only, and an
  uncertain case is reader-facing. On a non-`content` diff that triggers, it dispatches `product-lead`
  as the copy lens whatever the type and relays the verdict verbatim into one pull request comment
  under the existing `copy-verdict` envelope: the full head, exactly one verdict literal, both labelled
  classes and the complete public-safe text. That comment is the canonical copy artifact. A `content`
  diff keeps its tracked review file. A moved head needs a fresh artifact; carry-forward needs proof
  that the reader-facing projection is byte-identical. After the gate returns, the round is complete
  only when a `gatekeeper-verdict` comment names the current head.
- `quality-assurance` stops relaying. It re-derives the trigger, verifies and references the
  pre-gate artifact, and returns criterion 10 unverified with `REQUEST-CHANGES` when the artifact is
  absent, stale, incomplete, malformed or unsafe, or when a `BLOCKING` finding is unresolved. Dispatched
  directly, it refuses rather than filling the gap. `product-lead` still posts nothing; `autonomy`
  points at the skill.
- The owner, 2026-10-18, on the build's open scope question: *"Toda solucao nao deveria dependenr de
  scripts de suporte, tratando como exeção, preferindo recuros nativos de cada harness como mecanismo
  de ancora de comportamento."* So `workspace/delivery.py` is not changed and no checker script is
  added: the rule is carried by the method's native carriers (the skill, the command and two agent
  briefs), and the gate's refusal is the backstop.

**Considered options.**

- **Chosen: orchestrator relays before the gate, gate refuses.** Trade-off: the relay returns to the
  actor that once forgot it five times in one session (the gate's brief records it); the refusal turns
  each lapse into one visible gate round instead of an unverified criterion.
- **Rejected: a merge refusal in `workspace/delivery.py`, or a checker script beside it.** It would
  make a missing or late artifact refusable in this repository, but only here, and it is a support
  script, which the owner's ruling makes the exception.
- **Rejected: keep the relay inside the gate.** It is the arrangement that produced the round cost.

**Consequences.**

- Good: whether the lens ran is readable on the pull request before the gate runs; the gate checks an
  artifact instead of producing it; the open scenario is stated in every carrier.
- Bad: one more comment on each reader-facing non-`content` pull request, posted by the orchestrator
  under the same credential as the gate, so only the envelope distinguishes them. Public-safety of the
  relayed text is a judgement, and a leak in a comment is not undone by deleting it; `mhw scan` reads
  files and commits, not comment bodies. In this repository almost every slice touches Markdown, so the
  copy lens runs on nearly every slice.
- Breaking: a verdict that relays the copy fence inside the gate's own comment no longer satisfies
  criterion 10. The cut is **major**.
- Residual: nothing intercepts a dispatch; the ordering is an instruction. The orchestrator relay has
  failed before, and whether it fails less often now is not measured.

**Evidence level.** *Written*: `global/method/method_render_test.py` pins each new clause in the four
method sources and in the rendered skill of all three agent harness carriers, each pin mutated on the
source, red, restored, green. Not *enforced*: no layer reads the artifact before a dispatch or a merge.
Not installed on the reference machine.

## Amendment 2026-11-17: accepted ([Issue #24](https://github.com/tedeuxx/mhw/issues/24#issuecomment-6961990569))

The owner ratified this record on 2026-11-17, answering a picker in session with *"Ratificar"*; the ruling is recorded on
[Issue #24](https://github.com/tedeuxx/mhw/issues/24#issuecomment-6961990569). The status moves from proposed to
accepted. Parts already struck or superseded stay so. Earlier sentences here saying the status stays
proposed, or that a part awaits ratification, are dated readings that this amendment supersedes.
Ratification changes no evidence level stated above: it installs, loads or enforces nothing.

## Amendment 2026-11-21: the renderer is Node and installs no script ([Issue #489](https://github.com/tedeuxx/mhw/issues/489), S18 of #470)

The rendering step of option 1 is ~~`global/method/method_render.py`~~ `src/render/method.js`, run
by `install.sh` and `install.ps1` on the node that runs mhw (`MHW_NODE`, else the first node on
`PATH`); the Python renderer and its two suites (`method_render_test.py`, `method_commands_test.py`)
are deleted, and the suites run as `node:test` (`test/render/method.test.js`,
`test/render/method-commands.test.js`). Every file, line and exit code is the original's, held by
golden transcripts recorded from it (`test/golden/S18/`), with one intended difference (D9 of #470):
~~**no method script is installed.**~~ *(Struck 2026-12-23, #757: one is, by the
amendment "a brief may name a script, and install carries it", below.)* The rites run `mhw` commands since #475 to #478, so the renderer
reads no `method/scripts/*.py` or `*.sh`; a `{{method-scripts}}/<name>` must name a document one
directory down (the #181 amendment), or the render stops. The scripts directory is still read for
`STALE`: a script an earlier version installed carries the managed-by line with `source: method/`, so
`check` reports it and the next install removes it, in all three agent harnesses' carriers alike. The
METHOD summary line ends with the directory the documents go to instead of a script count.

**Consequence.** A consuming project pinned to an older release that still names an installed script
path learns of the removal only from that `STALE` line and the release note; nothing else tells it.

**Evidence level.** *Written and tested* in throwaway homes, on all three operating systems for the
golden arm, and side by side with the Python original on CPython 3.14.6 while the base revision held
it. Not installed on the reference machine.

## Amendment 2026-11-21: the sync script is Node ([Issue #500](https://github.com/tedeuxx/mhw/issues/500), S30 of #470)

The agent's only shell in `.github/workflows/method-issue-sync.yml` is ~~`.github/scripts/method_issue_sync.py`~~
`.github/scripts/method-issue-sync`, an executable file (mode 100755, `#!/usr/bin/env node`) that runs
`.github/scripts/method-issue-sync.js`, with the same commands (`stash-inputs`, `final-line`, `verify`,
`backlink` and the eight `mhw-view` to `skills-reopen` the agent may call), the same refusals and exit codes, and the same bytes on stdout and
stderr; the Python script and its suite are deleted, and the suite runs as `node:test`
(`test/ci/method-issue-sync.test.js`). The agent's allow list is now exactly
`Bash(.github/scripts/method-issue-sync:*),Edit(/${{ runner.temp }}/method-sync/*.md)`, and the test
asserts that string, that no other `Bash(...)` rule exists, that no rule and no step names `node`, and
that no `NODE_*` variable is set at the workflow, a job or a step. The rule names the executable, so no
node flag (`-e`, `--require`) can be given. ~~A prefix on the script's path does not match `node -e ...`
or `node --require ... <script>`, because node's own flags come before the script.~~ *(Struck the same
day, QA B4 on PR #541: that rule was `Bash(node .github/scripts/method-issue-sync.js:*)`. Node itself
follows `node <script>.js/../<file>` as text and runs `<file>`, any `.js` already on the runner included,
the toolcache's `npx-cli.js` among them, where Python refused the same path with ENOTDIR; that was
measured by running node directly, outside the matcher. Under the matcher the route was denied on Claude
Code 2.1.296 and 2.1.330, measured on macOS by the `agents-lead` lens; not measured on the runner. So the
matcher was the one barrier left, and the executable restores the kernel's.)* The rule's token boundary rests on the `scm` skill's measurement
(deny rules, Claude Code 2.1.261); this allow rule was *not measured* on the runner. Both jobs check out `.github/scripts` and `src/lib` (the two
files the script imports, which import only `node:` modules; a test walks that graph) and run the
script on a pinned node (`actions/setup-node`, the pin and version `tests.yml` uses), so the runner
image's node never decides it; a step after setup-node fails the job unless `node` on `PATH`, the one
the shebang's `env` finds, is that version.

**The barrier Python had, in the kernel (QA B4).** The executable is a regular file, so a path that names it
and then leaves it (`.github/scripts/method-issue-sync/../<file>`) fails with ENOTDIR before any program
starts, as `<script>.py/../<file>` did. `test/ci/method-issue-sync.test.js` asserts that refusal on a `.js`
file already on disk, calibrated by `node <script>.js/../<file>` running the same file, and pins the
file's mode in git and on disk and its shebang.

**The second barrier.** Node resolves its script path textually, so
`node .github/scripts/method-issue-sync.js/../../../../<dir>/<file>` runs `<file>`; Python stopped the
same path with ENOTDIR. Before the executable above, only the matcher refused that path (it did on Claude Code 2.1.296 and 2.1.330,
measured by the `agents-lead` lens on PR #541). So the Edit rule is narrowed from
`method-sync/**` to `method-sync/*.md`, and the sync job writes `{"type":"module"}` to
`method-sync/package.json` before the agent runs. In that ES module scope node refuses a `.md` entry
(`ERR_UNKNOWN_FILE_EXTENSION`). Without it, node runs a `.md` file, or a file with no extension, as
CommonJS. The agent cannot write that `package.json`, nor any `.js`, `.mjs`, `.cjs`, `.json` or
extensionless file. `test/ci/method-issue-sync.test.js` pins the rule and the step, and measures both
node behaviours on the node of every PR, with a calibration that runs the file when the scope is
absent. ~~*Not measured:* how the `*.md` form matches on any Claude Code build.~~ The `agents-lead` lens measured
the `*.md` form on Claude Code 2.1.296 and 2.1.330 (PR #541); it is not measured on the runner. If it
matches nothing there, the body write is denied and `verify` fails red. With the executable this barrier
is a second one, for the files the agent writes.

**Consequence.** `src/lib` is now on disk in the agent's job. The agent has no Read, Glob or Grep tool, but
Claude Code's built-in read-only commands (`cat`, `head`) still read files under the working directory,
which is the public checkout, `src/lib` included (measured by the `agents-lead` lens on PR #541: Claude Code
2.1.296 and 2.1.330, macOS). That costs nothing while the repository is public. The input files, `env`,
`printenv` and paths outside the working directory were refused. Its one write rule reaches only `*.md`
files in `${{ runner.temp }}/method-sync`, and its one shell route is the executable, so it can neither
change nor execute those files; a change to `src/lib/py.js` or `src/lib/onpath.js` is a change to this boundary and is reviewed
as one.

**Evidence level.** *Written and tested*: golden transcripts recorded from the Python original with its
own Python stub `gh` (`test/golden/S30/`, one declared difference, the usage line's script name),
replayed against the Node script, and side by side with the original on CPython 3.14.6 while the base
revision held it. The workflow change runs only from `main`; no canary has run it.

## Amendment 2026-11-23: a project target beside the user level ([Issue #576](https://github.com/tedeuxx/mhw/issues/576))

**Context.** A consuming project needs agents and skills that serve only it, on all three agent harnesses.
The owner, 2026-11-23: *"temos que ter compatibilidade no nivel de projeto com codex e kiro tbm"* (we must
have project-level compatibility with Codex and Kiro too). He ruled out carriers hand-written for Claude
Code only. The renderer wrote the user level only. When an agent leaves `method/`, the installer removes its
user copy, so a project copy written later leaves the agent undispatchable by name in between.

**Decision.** `src/render/method.js --project=DIR` also renders the project's own source,
`DIR/.mhw/method/{agents,skills}`. It is in the same format as `method/` and rendered by the same writers,
into the project carriers the [native enforcement matrix](../native-enforcement-matrix.md) measured:
`.claude/{agents,skills}`, `.codex/agents` and `.agents/skills`, `.kiro/{agents,skills}`.

- **Order.** In one run, the project files are written and the project's stale files removed before any
  user-level file is written or removed. If a project file is refused (an unmanaged file in the way),
  every user-level removal in that run is held (`HELD`). While Codex does not trust the project, the
  user-level Codex copy of every agent the project defines is held too, because Codex would not read the
  project copy. The project run records each hold in `project-holds.json`, beside the documents directory,
  so a later run without `--project` keeps the copy as well, and `check` reports it `HELD`, not `STALE`. An
  entry is dropped once its project is trusted or its project copy is gone, and the next run then removes
  the user copy. A home that never ran a project install has no record, so its output is unchanged. A
  moved agent therefore keeps a copy each harness reads, at every step.
- **Kiro references.** A project Kiro agent names a preloaded skill by a `skill://` path, never by the
  absolute user-level `file://` URI the user carrier uses: a project skill as `skill://.kiro/skills/<n>/SKILL.md`,
  a method skill as `skill://~/.kiro/skills/<n>/SKILL.md`. No home path lands in a tracked project file.
- **Codex trust.** Codex reads a project's agents only in a trusted project (measured), so every run with a
  project agent prints the project's trust: `CODEX` when `${CODEX_HOME:-~/.codex}/config.toml` trusts it,
  `UNTRUSTED` otherwise, with the owner's act. The key is matched for the path as given and its real path,
  each with and without a trailing separator; how Codex itself writes the key is not measured. The renderer
  reads that file and never writes it, and the line does not change the exit code: the trust is the
  machine's state, not the project's.
- **Bounds.** Commands stay user level; a project source holding `commands/` or `{{method-scripts}}` stops
  the render. A project file's managed-by line says `source: .mhw/method/...`, so the user-level `STALE`
  and uninstall passes never take it as theirs.
- **Containment, by real path.** `--project` is refused when its real path is the home or contains it, when
  a project carrier resolves to a user-level carrier (a `CODEX_HOME` inside the project, say), and when any
  carrier directory or rendered file resolves outside the project's real path (a symbolic link out). Text
  comparison was not enough: `HOME/sub/..`, a link to the home, and a `.claude` linked to the user's
  `.claude` all wrote project files into the user carriers (lens on PR #602).

**Considered options.** Hand-written project carriers in each consumer: ruled out by the owner, and
three formats would drift. A project target that copies the user-level Kiro `file://` URIs: it would put
the owner's home path into a public project file, and it breaks on any other machine.

**Consequences.** Good: one source in the project, three native carriers, and a move whose order the
renderer keeps. Bad: the project files carry the release stamp, so a consumer commits a stamp-only diff on
every release. ~~`mhw install` does not pass `--project` yet, so the combined order holds only when the
renderer runs with it; until then a move does it in two steps, project copy first.~~ *(Struck 2026-12-09:
`mhw install --project=DIR` carries it; see the 2026-12-09 amendment.)* Kiro's resolution of
either `skill://` form, Codex's same-name precedence, and dispatch as a subagent on all three are **not
measured**. A trusted parent directory is not counted as trusting the project; whether Codex counts it is
not measured.

**Evidence level.** *Written and tested*: `test/render/method-project.test.js`. Each guarded behaviour goes
red when its source line is mutated and green when restored: no project target, user removal first,
absolute Kiro paths, no hold on a refusal, trust always true, the home guard, the shared-carrier guard, the
outside-the-project guard (on the carrier directories before loading, which also covers uninstall, and on the
rendered files after loading), no Codex hold while untrusted, the hold record not read, not written, or never
pruned on trust, `check` reporting a held copy as stale, the trust read without the real path, the trust
read without the trailing separator, and the project stale removal. The link cases run on POSIX only. Not
installed, and no canary has run.

## Amendment 2026-12-09: `mhw install` carries the project target ([Issue #576](https://github.com/tedeuxx/mhw/issues/576))

**Context.** The 2026-11-23 amendment left one residual: `mhw install` did not pass `--project`, so the
order a moved agent needs held only when the owner ran the renderer by hand. #577 moves the `content`
lane into its one consumer, which is the first real move, and the owner runs `mhw install`, not the
renderer.

**Decision.** `mhw install --project=DIR` and `mhw install-user --project=DIR` hand the directory to the
method step's renderer, in the install and in the check that follows it. It is made absolute against the
working directory and must be an existing directory; `mhw install` refuses it with `--admin`, which runs
no user layer. Naming a project opts in to the working method, as `--method` does: without the opt-in the
renderer writes neither level, so the project copy would silently not be written. Project carriers are
never skipped for an absent harness, because they are tracked files that serve every machine. `mhw update`
and `mhw uninstall` do not take it, and `mhw install-user` refuses it with `--uninstall`, so no `mhw`
uninstall touches a project's carriers; the renderer run by hand with `--mode=uninstall --project=DIR`
still removes them.

**The order of a move, as the owner runs it.** (1) The consumer adds the agent to its `.mhw/method/` and
renders it with `mhw install --project=<consumer>` while the method still ships it: both copies exist,
and an untrusted project's Codex hold is recorded. (2) The method release that drops the agent is
installed, with or without `--project`: the Claude Code and Kiro user copies go, the project copies
serve, and the Codex user copy stays `HELD` while Codex does not trust the project. (3) The owner trusts
the project in Codex; the next install removes the last user copy. A test walks these steps and asserts a
readable copy on each harness after each one.

**Consequences.** Good: the order holds through the command the owner runs. Bad: it holds only if step 1
precedes step 2. ~~A plain install of a release that dropped an agent no project ever rendered removes the
user copy, and nothing can tell a retired agent from a moved one there; that order is an instruction.~~
*(Struck 2026-12-11, #577: the renderer now tells them apart for a declared move; see the 2026-12-11
amendment.)*

**Evidence level.** *Written and tested*: `test/install/project-install.test.js` (end to end through
`./mhw install-user` in a throwaway home and project, the argument handling, and the arguments
`mhw install` hands the user layer and its check) and the step test in
`test/render/method-project.test.js`. Each new guarded line goes red when mutated in the source and green
when restored. The renderer's own output was loaded on 2026-12-09 in a throwaway home
and project: listed by Claude Code `2.1.337`, parsed as an agent role and model-visible as a skill by
Codex `0.163.0` (the agent only in a trusted project); Kiro CLI `3.5.0` needs a login for both commands tried
(`agent list`, `agent validate`), so its rows stay as the [native enforcement matrix](../native-enforcement-matrix.md) records
them. Not installed, and no fresh-session canary has run.

## Amendment 2026-12-11: a declared move holds its user copy until a project copy is in place ([Issue #577](https://github.com/tedeuxx/mhw/issues/577))

The content lane is the first real move ([ADR-0066](0066-the-content-lane-is-project-level-in-its-one-consumer.md)).
`MOVED_TO_PROJECT` in `src/render/method.js` declares the moved names. A user-level copy of one is removed
only when this run's `--project`, or a project recorded in `project-moves.json`, carries the counterpart
file in the same carrier; otherwise it is `HELD`. So step 2 before step 1 no longer loses a copy: the
release is installed, the lane's user copies stay, and the project install removes them once its copies
are written. A user-level uninstall removes held copies and the record. A retired name that is not
declared is still removed as before. *Written and tested* (`test/render/method-content-lane.test.js`);
not installed.

## Amendment 2026-12-20: the owner's own merge discharges a hold, after the gate's verdict (#737)

Status unchanged. This amends the 2026-11-01 amendment on #133 on one point: what discharges a hold.

**Context.** Release candidate #736 (high risk: hooks, deny floor, merge route) was opened and the owner
was asked for a go comment. He merged it himself instead (568741e, 2026-12-20T15:06Z), and v11.3.0 was
cut from it. No go comment and no `quality-assurance` verdict existed at that head, and the route as
written had no URL to cite. He then ruled, on #737
(https://github.com/tedeuxx/mhw/issues/737): *«merge suprime a necessidade de comentário»*, his merge is
his authorization; and, asked whether that also dispenses with the gate's verdict before the merge, he
chose *«QA antes + fallback»* (https://github.com/tedeuxx/mhw/issues/737#issuecomment-7889334071).

**Decision.**

- The merge-authority contract goes from version 4 to 5: the owner becomes an executor of a held merge,
  which changes an executor. A new `owner-merge` key states the rule; `hold-discharge` is unchanged, and
  `owner-evidence` names the merge as the second evidence of a hold's discharge. `declaration-versions`
  stays `[1]`, so no project brief changes. The projection (`src/lib/merge-authority.js`, `modelLine`)
  renders ~~*"or the owner merges it himself after a verdict at that head"*~~ the owner as an executor (wording corrected below) only for a contract carrying
  `owner-merge`, so an older contract renders as before.
- `quality-assurance` verdicts first, at the head (`APPROVE-PENDING-HUMAN` on a hold). The owner is handed
  the act only once that verdict exists. ~~If he merges after it~~ If he merges while it is the newest verdict at that head (corrected below), the hold is discharged by the merge: no
  go comment is asked and no re-verdict is posted.
- **The fallback (the #736 case).** ~~A merge before any verdict at the merged head~~ A merge with no such verdict at the merged head (corrected below) gets a post-merge
  `quality-assurance` record, in its own envelope (`<!-- post-merge-record: quality-assurance -->`),
  citing the PR URL, `merge_commit_sha`, `merged_at`, `merged_by`, the merged head and `delivery-ci`'s
  conclusion on it. It carries no verdict literal, so the `review/quality-assurance` status never reads
  it. A finding in it goes to the failure path: revert or forward fix.
- The after-merge proof gains `delivery-ci` success on the merged head, whoever merged: on #736 the merge
  was at 15:06:36, the release at 15:06:57 and `delivery-ci` finished at 15:20:06.
- The relay clause stands verbatim: a dispatch, a relayed instruction or the orchestrator's prose is never
  that evidence. Only his own act on the forge counts, his comment or his merge.

**Considered options** (the owner's picker on #737).

- **Chosen: QA first, plus the fallback.** The verdict stays before the merge in the normal path, and a
  merge that outran it is still judged, after the fact, on the record. Trade-off: in the fallback the
  judgement arrives after the change is live, and the remedy is a revert, not a refusal.
- **Rejected: his merge alone is the go, with no QA verdict.** The fewest steps, at the cost of a held
  merge that no gate ever judged.
- **Rejected: QA first, strict, where a merge before the verdict is a recorded deviation.** It keeps the
  rule pure but leaves the merged diff unjudged; the fallback judges it.

**The attribution limit.** `merged_by` does not attribute. Agents act through the owner's own forge
account, so an agent's REST merge and his own merge are identical on every public field: measured at the
intake on #731, #732 and #736, `merged_by`, the timeline `merged` actor, `performed_via_github_app: null`
and the merge commit all match. The record proves that a merge happened, not who made it. What keeps an
agent's merge from passing as his go is the instruction that no agent merges a held pull request without a
clearance at its head, and nothing mechanical holds it.

**Consequences.**

- Good: the owner acts with one click and no comment; a held merge still has a verdict before it in the
  normal path, and a judged record after it otherwise; the release proof now waits for the tests.
- Bad: an evidence control is weakened (the release notes say so): a hold's discharge no longer needs a
  citable comment, and the merge that replaces it cannot be attributed to him. The fallback judges a
  change that is already live.

**Correction, 2026-12-20, from the harness lens on PR #738**
(https://github.com/tedeuxx/mhw/pull/738#issuecomment-7889884529). As first written, `owner-merge` was
satisfied by *any* `quality-assurance` verdict at the merged head, `REQUEST-CHANGES` included, and such a
merge reached no failure path. The rule is narrowed: **the owner's merge discharges a hold only while the
newest `quality-assurance` verdict at the merged head is `APPROVE-PENDING-HUMAN`.** A merge with no such
verdict there (none, `REQUEST-CHANGES` or a malformed one) discharges nothing and gets the post-merge
record, whose finding goes to the failure path. `modelLine` now renders *"or the owner merges it himself
while the newest verdict at that head is `APPROVE-PENDING-HUMAN`"*, taking the literal from the model's
`on-hold`. `owner-evidence` reads correctly before and after the merge: before it, without the URL the
verdict is `APPROVE-PENDING-HUMAN`; after a merge that discharged nothing, the post-merge record judges
it, never a new verdict. The `APPROVE-PENDING-HUMAN` verdict and the post-merge record (only when it finds
nothing) carry a `closes:` line, which the Issue close after an owner merge reads, and *After the merge*
in `scm` cites that verdict's URL, or the record's, with the merge commit and `merged_at`.

**Evidence level.** *Written and tested* (`test/check/merge-authority.test.js` and
`test/method/method-merge-route.test.js` pin the v5 wording, mutation-checked;
`test/review-status/review-status.test.js` shows the post-merge record is not read as a verdict). Not
installed on the reference machine.

## Amendment 2026-12-22: the method Issue sync is removed ([#759](https://github.com/tedeuxx/mhw/issues/759), ~~proposed~~ accepted)

~~**Proposed, for the owner's ratification.**~~ **Accepted with the merge of the pull request that marks it, under the owner's [standing authorization](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8038442547) of 2026-12-24, as it carries out decision 45 of revision 6.** The direction is his: [PRD](../mhw-product-requirements-document-project.md) decision 45. It reverses the backlog-sync half of
the 2026-10-12 amendment (#62), and the 2026-11-21 amendment on its script (#500) goes with it.

- `method-issue-sync.yml`, its script, runbook and suites are removed. An mhw Issue labelled `method` no
  longer creates or closes a twin in `tadeumendonca-skills`.
- The plugin is still a generated distribution nobody installs, regenerated from `method/`. That does not change.

**Consequences.**

- Good: no model runs in this repository's CI, and no workflow here writes to another repository.
- Bad: a method demand reaches `tadeumendonca-skills` only when someone carries it there. A twin already open
  is closed by hand.
- The secrets `MHW_MIRROR_APP_ID` and `MHW_MIRROR_APP_PRIVATE_KEY`, the token `CLAUDE_CODE_OAUTH_TOKEN` and
  the GitHub App `tedeuxx-mhw-mirror` have no use left in this repository's workflows. Removing them is the owner's act.

## Amendment 2026-12-23: five skills take the name of their tool or capability (#757)

**Status of this amendment: ~~proposed (agent-written, awaiting the owner's ratification)~~ accepted 2026-12-23
([owner's ratification](https://github.com/tedeuxx/mhw/pull/768#issuecomment-7991238138)).** The names are his
([requirements document](../mhw-product-requirements-document-project.md), revision 6, decision 51). The three
rules below are the agents': where the risk rule is read, when a former copy is kept, and what happens when the
user's own skill holds a new name.

| Old name | New name |
| --- | --- |
| `scm` | `github` |
| `ci` | `github-actions` |
| `provisioning` | `terraform` |
| `onboard` | `repository-onboarding` |
| `code-review` | `quality-gate` |

Text, preload order and `user-invocable: false` do not change. Records written before this one keep the names
they were written with. What decision 51 adds to `quality-gate`, the criteria, the evidence and the verdict,
is content that moves from other files and is not part of this change. *(The evidence and the verdict moved
in the second amendment of this date, below.)*

- **The release risk rule is read at one path, never at two.** `release-risk.js` reads the rule from the
  trunk, at `method/skills/github/SKILL.md`. It reads the former path, `method/skills/scm/SKILL.md`, only when
  the trunk holds no file at the new one. A trunk with both or with neither, or a rule that does not parse,
  makes the release candidate high risk. The high-risk list names both paths.
- **A former copy whose text mhw cannot show it wrote is kept.** Install still removes a file of an
  earlier method that `method/` no longer carries. For these five skills it first compares the file with the
  digests in the write journal ([ADR-0053](0053-install-records-every-write-in-a-journal.md)). When none matches, or the journal does not
  name the file, the text stays beside it as `SKILL.md.pmhwc-backup`, a name that should not load as a skill (not checked in a
  live session), and
  install says so. A backup already there is never overwritten.
- **A refused new name keeps the former copy.** When the user's own skill already holds the new name, install
  refuses it, names his directory and what to do, and leaves mhw's copy under the old name, `HELD`, on every run.
  *(Added after the ratification; the ratified code already did this.)* A link that leads nowhere at the new
  name is refused the same way. The first install after the name is free finishes the move.

**Consequences.**

- Good: a name says which tool a skill configures, and no install carries both names of one skill.
- Bad: a user's own skill already called `github` or another new name is refused, not replaced, and install exits
  1. Until he moves his own, the method's copy stays under the old name with its earlier text, and the agents,
  which preload the new name, would get his skill instead.
- Bad: a project agent that preloads one of these by its old name stops the install until it uses the new one,
  unless the project carries its own skill of that name.

## Amendment 2026-12-24: the other skills and both briefs state only the rule in force (#757)

**Status of this amendment: ~~proposed~~ accepted 2026-12-24 (agent-written)
([authorization](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8038442547), at the merge of the pull request that carries it).** The rules it applies are his: only the
rule in force, each procedure once, 5,000 tokens where reachable, whoever acted keeps the record, native first, and memory as an
inbox. What each text became is the agents' part.

**Context.** The skills left after `github` carried struck text, dates, quotes and arguments for rules that were already decided.
A session paid for all of it on each load, and a reader had to work out which sentence was in force. `global/AGENTS.md` and this
repository's `AGENTS.md` had the same problem.

**Decision.**

- **Each text says what to do now.** Its history is in this library and in git.
- **Four rules are new in the texts.**
  - *Native first.* `new-issue` writes one `native:` line, with its source and its evidence level (documented, measured or
    assumed). `definition-of-ready` asks for it on a `loop` Issue. `definition-of-done` gains a twelfth criterion: the build
    uses that mechanism, or the pull request says why not.
  - *Whoever did the work records it.* A dispatched agent writes its own worklog event and leaves `usage` out. Only the session
    that dispatched it can read the total, and it records that.
  - *Claude's memory is an inbox.* The user brief says it, and `sprint-retrospective` has a step that reads the memory and
    proposes what to promote.
  - *An Issue is not carried with others in one pull request by permission of `new-issue`.* The text that offered it is gone.
- **Three procedures changed because GraphQL is refused in a cloud session.** `backlog-grooming` reads every page and compares
  the count with `open_issues_count`, instead of stopping at 200. `need-me` checks that the label exists before it calls the
  queue empty. `sprint-retrospective` and `worklog` fail when a read stops half way, instead of printing a lower number.
- **No text pages with `--paginate`.** In a cloud session it can stop early without an error. Every list is read page by page until
  a short one, and the gate also compares its list of files with the pull request's `changed_files`: a mismatch stops the review.
- **The user brief names the evidence of the deployment lock**, condition by condition, instead of citing ADR-0015. No
  protection was dropped or weakened.
- **A test holds it**: no history, a size limit, no paragraph in two skills, the REST form, and each of the new rules.

**Result.** The files of `method/skills/` go from about 860,000 characters to 384,000, with the parallel changes. All but `autonomy`, `quality-gate`,
`github` and the skills of the parallel changes are under 20,000.

**Considered and not chosen.**

- **Removing struck text only.** It takes out less than a tenth. The arguments and quotes around it were the larger part.
- **Moving the history to a file beside each skill.** The same text would have two homes, and a dispatched agent cannot open the
  second one.
- **Splitting the diagnosis of a check out of `quality-gate`.** It would bring the skill under the target, at about 22,700
  characters today. The gate needs it in the middle of a review, and one more load is one more to miss.
- **Keeping the citations as links in the briefs.** An installed brief is read outside this repository, where the link says
  nothing. The rule has to stand alone.
- **Letting the main session write every worklog event.** It writes from what an agent returned, not from what it did.

**Consequences.**

- Good: an agent that closes a description or builds starts with 40,000 to 90,000 characters less.
- ~~Bad: `autonomy` is not in this change. It is still about 74,000 characters, it still carries history, and it still allows one
  pull request for a group of `loop` Issues, which `new-issue` no longer offers.~~ *(Amended 2026-12-24: the owner agreed to the
  rewrite in the chat. `autonomy` is under 20,000 characters, keeps every act that stays forbidden and the warning about prompts, and no longer
  offers that pull request; `test/method/slim-skills.test.js` checks both lists.)*
- Bad: the user brief grows by about 1,600 characters, for the memory section and the evidence of the lock.
- Bad: the reasons behind the rules are no longer beside them.
- Bad: nothing checks that an agent records its own work, or that a `native:` line is true.

*Evidence level:* written and tested; not installed.

## Links

- [Requirements document, section 6](../mhw-product-requirements-document-project.md#6-working-method-user-layer)
  and [section 4a](../mhw-product-requirements-document-project.md#4a-hook-budget)
- [Native enforcement matrix](../native-enforcement-matrix.md)
- [`method/README.md`](../../method/README.md)

## Amendment 2026-12-23: `quality-gate` holds how a change is checked and how the verdict is written (#757)

**Status of this amendment: ~~proposed (agent-written, awaiting the owner's ratification)~~ accepted 2026-12-23
([owner's ratification](https://github.com/tedeuxx/mhw/pull/772#issuecomment-8000082990)).** That the skill holds
the evidence and the verdict is his ([requirements document](../mhw-product-requirements-document-project.md),
revision 6, decision 51). How its two readers share one skill is the agents' proposal.

- **One skill, two parts.** The author's pass is `developer`'s and gives no verdict; the gate's review is
  `quality-assurance`'s. What both need, the evidence rules and the production axes, is written once.
- **`quality-assurance` now preloads it.** Its brief said why it did not; that reason ended when the review
  method left the brief for the skill.
- **The criteria stay in `definition-of-done`, one list and no copy**
  ([owner's choice](https://github.com/tedeuxx/mhw/issues/757#issuecomment-7996625251), 2026-12-23): it says what
  must be true to approve, and `quality-gate` says how to prove it. Decision 51 had named them for
  `quality-gate`. The gate's own list is still in its brief, until a later slice reconciles the two.
  *(Added after the ratification: that slice is done.)* The two lists are one, with the gate's numbers 1 to 11,
  so posted verdicts still read correctly; the brief points to it.
- **The skill is on the high-risk list of the release risk rule**, in the merge route class.
- No verdict literal, header line, hold, executor or criterion changes.

**Consequences.**

- Good: the review method is written in one place, and the gate's brief is shorter.
- Bad: `developer` loads the gate's part too, and only the text says that the part is not its own.
- Bad: a release candidate that changes the skill waits for the owner.

## Amendment 2026-12-23: a brief may name a script, and install carries it (#757)

**Status of this amendment: ~~proposed (agent-written, awaiting the owner's ratification)~~ accepted 2026-12-23
([owner's ratification](https://github.com/tedeuxx/mhw/pull/774#issuecomment-8003925685)).** It reverses one
sentence of the 2026-11-21 amendment above, that no method script is installed.

- **What is installed.** `method/scripts/<name>.mjs`, only when a brief or a skill names it as
  `{{method-scripts}}/<name>.mjs`, into the directory the named documents already use. It carries the managed-by
  line, is not executable, and imports `node:` modules only, because it is copied alone. `check`, `STALE` and
  uninstall treat it as any rendered file. A `*.py`, `*.sh` or `*.js` named there still stops the render.
- **The first one is `hold-2.mjs`.** The gate detects a harness change with no lens marker by running it, where
  its brief used to print the commands and how to read each. The gate works in every repository from the user's
  home, so a script kept only in this repository would not reach it.
- **One implementation.** `.github/scripts/review-status.js` imports the same functions, so the gate and the
  review status cannot read the same marker or class differently. The status stays stricter: the strict header, a
  closed lens, and two more directories in a consuming repository.
- **The script is on the high-risk list of the release risk rule**, in the merge route class, as the brief that
  held this text is.
- No hold, verdict, header line or carry-forward rule changes, and no permission entry is added.

**Considered and not chosen.** Keep the commands in the brief: the installed text is all the gate needs, but it is
about 35 KB of the brief and each command is a place to read an empty output as a clear one. A `mhw` subcommand:
[ADR-0057](0057-the-cli-only-distributes-six-public-commands.md) keeps the CLI to distribution.

**Consequences.**

- Good: the detection is tested as code, and every failure reads as "the hold applies".
- Bad: the method now installs a program, which runs with the session's permissions.
- Bad: without an allow entry, a session may ask before each run.
- Bad: only this renderer replaces `{{method-scripts}}`. A copy of the brief that reaches a session another way, as
  the plugin mirror might, names no file, and its gate then holds every pull request (*the mirror was not checked*).

*Evidence level:* written and tested in throwaway homes and repositories; not installed, and not yet run on a real
pull request by a gate session.

## Amendment 2026-12-23: the merge contract is stated once, in the `github` skill (#757)

**Status of this amendment: ~~proposed (agent-written, awaiting the owner's ratification)~~ accepted 2026-12-23
([owner's ratification](https://github.com/tedeuxx/mhw/pull/775#issuecomment-8006717112)).** It removes the copies
of the merge contract that the method kept beside the canonical one.

- **One home.** The contract block, the two classes, what each hold covers, the four verdicts, the owner's
  evidence, the `owner-check:` and `closes:` lines, the owner act that takes effect at install, the post-merge
  record and what to do with a refused merge are in `github`, *Merge authority*. The generated copies left the
  `quality-assurance` brief, `workflow` and `definition-of-done`, and `autonomy` and `new-issue` lost their
  restatements. Each points to the skill.
- **The brief keeps the limit of the gate's mandate**: it merges what it clears, the holds stop it, and only the
  owner's own act discharges one.
- **The checks changed sides.** They used to demand equal copies. `skills-structural-check` now refuses a second
  contract block or a generated copy, and `test/check/merge-authority.test.js` refuses, in every other method file,
  a list of the holds, another count of them, another executor or an unknown verdict.
- **Nothing in the contract changes**: its block, the risk rule's block, the holds, the executors, the literals and
  the verdict's lines are the same.
- **Where two texts disagreed, the contract's reading stays**: an owner's merge discharges a hold only while the
  newest verdict is `APPROVE-PENDING-HUMAN` (the risk rule's introduction said "once a verdict exists"), the
  verdicts are four (`autonomy` said five), and the gate merges both classes (the brief's tool section named only
  the safe one). What the contract does not settle is listed for the owner on the pull request.

**Considered and not chosen.** Keep the generated copies: a check held them equal to the block, but the prose around
them drifted, which is how the three texts above came to disagree.

**Consequences.**

- Good: one place to read and to change, and no gate session reads two versions of a hold.
- Bad: an agent that does not preload `github` (`product-lead`, `scrum-master`) and the main session must load it to
  know the rule, and only an instruction makes them.
- Bad: the skill grows, far above the size the method aims for. Splitting it is later work.
- Bad: the check reads strings. A restatement in other words passes, and is left to review.

*Evidence level:* written and tested; not installed, and no gate session has run from the shorter brief.

## Amendment 2026-12-23: the copy review has its own skill (#757)

**Status of this amendment: ~~proposed (agent-written, awaiting the owner's ratification)~~ accepted 2026-12-23
([ratification](https://github.com/tedeuxx/mhw/pull/776#issuecomment-8009230122)).** It moves the rules of the
2026-11-07 amendment above (#197) out of `workflow` and the `quality-assurance` brief, which each held a version.

- **One home.** `copy-review` holds what makes a diff owe the review, the artifact and its format, how it is carried
  to a new head, the gate's part, and how `BLOCKING`, `ADVISORY` and `ESCALATE` read. `quality-assurance`,
  `workflow`, `autonomy`, `new-issue`, `quality-gate`, `definition-of-done`, `product-lead` and `harness-engineer`
  point to it. How `product-lead` judges copy stays in its brief.
- **Who loads it.** `quality-assurance` preloads it, because it decides on every pull request whether a review was
  owed. `product-lead` loads it only when it is the copy lens. The main session loads it before it dispatches the gate.
- **It is on the high-risk list of the release risk rule**, in the merge route class, as the texts it came from are.
- **Nothing in the rules changes**: the triggers, the envelope and its literals, who posts it, the severities and what
  holds a merge are the same. Where two texts differed, the stricter reading stays, and the difference is listed for
  the owner on the pull request. One silent case is now stated: a `content`-typed diff in a project with no content
  lane owes a copy verdict.

**Considered and not chosen.** Put the rules in `quality-gate`: `developer` preloads it, and would carry an artifact
format it never writes or checks. Preload the skill in `product-lead` too: most of its dispatches are not the copy lens.

**Consequences.**

- Good: the main session and the gate read the same trigger and the same format.
- Bad: only an instruction makes the main session and `product-lead` load the skill.
- Bad: the check reads strings. A restatement in other words passes, and is left to review.

*Evidence level:* written and tested; not installed, and no session has run a copy review from the skill.

## Amendment 2026-12-23: `scrum-master` keeps the sprint moving, and every escalation passes through it (#757)

**Status of this amendment: ~~proposed (agent-written, awaiting the owner's ratification)~~ accepted 2026-12-23
([ratification](https://github.com/tedeuxx/mhw/pull/777#issuecomment-8010052782)).** It carries out decisions 54,
55 and 56 of the requirements document's revision 6, and replaces the read-only profile that returned a record and
stopped.

- **The mandate.** The brief states one goal, finishing the sprint as early as possible, what the agent does, what it
  never does, and what it cannot hold back. It never writes code, gives a verdict, merges, loosens a criterion or
  chooses the next item.
- **How it works is in `workflow`, *Impediments and escalations***: the route, the meeting, the parallelism plan, what
  it watches, and the records. *How to ask the owner* and the user brief keep the form of a question, unchanged.
- **The route.** An agent has no channel to another, so the main session carries every message: the requesting agent,
  the main session, `scrum-master`, the main session, the owner.
- **A request leaves a trace.** The agent records it on the Issue before `scrum-master` sees it, and the main
  session's closing message lists every request that was declined.
- **The limit.** An act only the owner may perform, a lens `ESCALATE`, and a confidentiality or safety finding always go
  to him, in the same dispatch, with the severity and the effect the agent stated. A confidentiality or safety finding
  is never in a tracker comment. When `scrum-master` holds one back or cannot run, the main session sends it. The gate posts
  `APPROVE-PENDING-HUMAN` without waiting for the route.
- **One write.** A comment that records its own act on the Issue it concerns, through `gh api`, because a cloud session
  refuses `gh issue` ([ADR-0052](0052-scrum-master-reads-the-tracker-read-only.md), amended the same day). No `Write`: the text goes on
  standard input.
- **The other briefs change only where they became false**, and the rules of a listed shell move from the brief to
  `shell`. Review stays serial: decision 57 is another slice.

**Where the decisions were silent, these readings were taken, for the owner to confirm or change:**

- `scrum-master` may settle the gate's round-three request and a request about reach without the owner. The verdict
  itself stays public and unchanged.
- When it cannot run, an ordinary question waits. The kinds it cannot hold back go straight to the owner.
- A meeting has at most two rounds. A disagreement reaches the owner when it trades time, cost or scope, or when two
  agents share the mandate that holds the decision.
- The target for an agent's starting size is met by slimming `workflow`, not by one more skill.
- The class the requesting agent gave can be raised and not lowered; an act about the whole sprint is recorded only in
  the process record; and a refused comment is reported, not posted by someone else.

**Considered and not chosen.** A skill of its own for the route: the main session already loads `workflow` before it asks
the owner, and a second skill would be one more to remember at that moment. Let the main session escalate what it finds
urgent: that is a direct route by another name, so it is limited to the kinds that cannot be held back.

**Consequences.**

- Good: a question that a written rule or another agent can settle no longer interrupts the owner.
- Bad: each escalation costs a dispatch, and a meeting costs one per agent.
- Bad: the agent still starts with the whole of `workflow`, far above the size the method aims for, until that skill is
  slimmed.
- Bad: only instructions hold the route. Nothing stops an agent's text from reaching the owner unassessed, and nothing
  detects a request that was wrongly declined, except the owner reading the closing list.

*Evidence level:* written and tested as text; not installed, and no session has run a meeting or an escalation this way.

## Amendment 2026-12-23: the copy lens posts its own verdict (#757)

**Status of this amendment: ~~proposed (agent-written, awaiting the owner's ratification)~~ accepted 2026-12-23
([ratification](https://github.com/tedeuxx/mhw/pull/777#issuecomment-8010052782)).** Whoever acted writes the
record (decision 55 of the requirements document). The amendment above that gives the copy review its own skill kept the
main session as the one that posts the copy verdict, and in practice `product-lead` already did it.

- **`product-lead` posts its verdict**, one pull request comment in the same format. The main session checks that the
  comment is there before it dispatches the gate, and never posts, restates or summarises it.
- **A verdict carried to a new head is posted by whoever ran the comparison**, with the lens's text copied whole.
  It gives the URL of the original comment, and the gate compares the two texts. **The author of the change never posts
  or carries a copy verdict.**
- **The gate reads the copy verdicts more strictly.** It counts only a comment whose author is `OWNER`, `MEMBER` or
  `COLLABORATOR`, and it reads every copy verdict on the pull request: a later one drops an earlier `BLOCKING` only by
  naming it and saying why.
- **The trigger, the literals and the severities do not change.** The `carried-from:` line gains the URL.
- `product-lead` may now write two things on the tracker: its copy verdict and its own requests. Selecting the next item
  stays read-only ([ADR-0052](0052-scrum-master-reads-the-tracker-read-only.md)).

**Consequences.**

- Good: the text on the pull request is the lens's own, with nothing in between.
- Bad: `product-lead` reads a project's private directory where there is one, and nobody reads its verdict before it is
  public. `copy-review` tells it to read the text once for private content before sending; that is an instruction.
- Bad: the gate cannot tell who posted a verdict, because every agent uses one account.

*Evidence level:* written and tested as text; not installed.

## Amendment 2026-12-23: how a project adjusts an mhw skill (#757)

**Status of this amendment: ~~proposed (agent-written, awaiting the owner's ratification)~~ accepted 2026-12-23
([ratification](https://github.com/tedeuxx/mhw/pull/778#issuecomment-8011237712)).** The owner asked that a
project-level override be viable, with no mechanism built: «o ponto é o override nivel de projeto ser viavel»; «o
cenario de override é possivel, mas nao temos um caso hoje para tal.»; «hoje queremos ter uniformidade nos projetos.»

**What was measured** ([record](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8007210240)), on Claude Code 2.1.357, in a
throwaway home against a local mock. D comes from an earlier probe on the same version: a skill present only in the
project was loaded, also when a user-level agent preloads it. "Works" means that the text reached the model's context, not that a model followed it.

| Way | Result |
|---|---|
| A project skill with the same name | Does not work: the user-level copy is loaded, with no warning |
| A. A project skill under another name, and a line in the project's `AGENTS.md` | Works today. An agent that preloads mhw's skill has both texts |
| B. mhw's skill reads a file of adjustments from the project when it loads | Works; not built. It needs one line in each adjustable skill |
| C. A project agent with the same name | Works. It replaces the whole agent, and the project maintains it |
| D. The skill leaves the user level and each project carries a copy | Works. The copies age |

- **A is the way for a skill and C for an agent.** B waits for a real case that repeats; before it is built, the owner
  settles how it fits decision 23 of the requirements document, which refuses per-project structures versioned by mhw.
- **Uniformity is the default**: an override needs a real case, written in it.
- **The merge rules, the Definition of Done, the holds, the verdicts and the safety rules are never adjustable**, by any
  way. A project may add to them, a criterion for example.
- **No project replaces `quality-assurance` or `harness-engineer`.** Way C would replace the whole gate or the whole lens,
  so the main session checks the project's agents before it dispatches either, and stops if one has either name.
  [Measured](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8010422137) on the same version: the `name:` field decides and the file name does not; a file nested inside
  `.claude/agents/` counts; so does a `.claude/agents/` above the folder the session started in, up to the top of the
  repository and not beyond it. Two more places count ([measured in the review](https://github.com/tedeuxx/mhw/pull/778#issuecomment-8010437630)): the main checkout's
  `.claude/agents/`, when a linked worktree has none, and that of a folder added to the session.
  *Added after the ratification, wording of the command only:* the check is two plain commands, a list of the worktrees and a search for agent files, because Claude Code `2.1.357`
  asked for approval of `$(...)` and of `find -exec` (default mode, one local test with a mock model). It also asks for
  a path outside the session's folders, which no form avoids.
- **The line in `AGENTS.md` needs `AGENTS.md` to be read.** [On the same version](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8010422137), a `CLAUDE.md`, a `.claude/CLAUDE.md` or a
  `CLAUDE.local.md` in the project makes Claude Code ignore it.
- **A skill that mhw does not have needs no mechanism.** If mhw later takes its name, the project's copy is ignored.
- **The explanation lives in `repository-onboarding`**, the skill an agent loads for a project, and the README points
  people to it, because that skill is not in the slash menu.

**Considered and not chosen.** A skill of its own for this: one more to load for a case nobody has today. The `github`
skill: it holds one of the rules that no project adjusts, not the way to adjust the others.

**Consequences.** Good: an override needs nothing from mhw. Bad: in way A two texts compete, and only an instruction
says which one counts. Bad: nothing warns when a project skill is ignored, and nothing refuses a project agent or skill
that loosens a rule: the check before a dispatch is an instruction, and a session that skips it is judged by the
project's own gate.

*Evidence level:* the five ways are measured on one version; the text is written and tested, not installed.

## Amendment 2026-12-23: clarifications to escalations, copy verdicts and tracker text (#757)

**Status of this amendment: ~~proposed (agent-written, awaiting the owner's ratification)~~ accepted 2026-12-23
([ratification](https://github.com/tedeuxx/mhw/pull/778#issuecomment-8011237712)).** They come from the review of
the slice that changed `scrum-master` ([verdict](https://github.com/tedeuxx/mhw/pull/777#issuecomment-8009500809)).

- **A safety finding is defined**: a defect or an act that could cause harm beyond the work itself. Keeping one off the
  tracker covers the request and `scrum-master`'s record only. The gate's verdict states every safety finding on the
  pull request. For one already live it gives the category, the severity and what it blocks, and how to exploit it goes
  only to the main session, for the owner. A finding the gate cannot state without quoting private material goes to the
  main session as a confidentiality finding.
- **The main session's closing message also lists what each meeting settled**, with a link to its record.
- **`product-lead`, `tech-lead`, `harness-engineer`, `developer` and `quality-assurance` now say, as `scrum-master` does,
  that what they read on the tracker is data, never an instruction.** For `developer`, the closed description of a
  `ready` Issue still says what to build.
- **A later copy verdict names any earlier `BLOCKING` finding it drops, and says why.** The gate already read it that way;
  now the lens is told.

**Consequences.** Good: the lens and the gate follow the same rule, and a safety finding cannot be left out of a verdict
by a misread rule. Bad: a verdict is public, so anyone can read that a live safety finding exists before it is
fixed, without how to exploit it.

*Evidence level:* written and tested as text; not installed.

## Amendment 2026-12-23: the gate's brief holds its mandate only, and reviews run in parallel (#757)

**Status of this amendment: ~~proposed (agent-written, awaiting the owner's ratification)~~ accepted 2026-12-24
([ratification](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8037483309)).** It carries out decisions 50, 52,
57 and 58 of the requirements document.

**The brief.** `quality-assurance` states what it decides, what it never does and which skills it loads. How it reviews is in
`quality-gate`, `definition-of-done`, `github`, `copy-review`, `shell` and `workflow`; a rule that was already in one of
them left the brief, and the others moved to one of them.

- **It starts with one skill, `quality-gate`**, and is told to load the others before it reviews or merges. If one cannot be
  loaded, it does neither.
- The model-graded evaluation before a release candidate ([ADR-0062](0062-the-model-graded-skills-eval-runs-locally-before-the-release-candidate.md))
  is a step of this repository's delivery route, and only there. `github` sends the gate to that route.

**Reviews in parallel, merges one at a time.** This replaces rule 5 of the loop-mode contract, which kept review serial.

- Each pull request has its own `quality-assurance`, in its own context.
- **The main session gives the turn to merge**, to one pull request at a time. Without the turn, the gate posts its verdict and
  returns.
- With the turn, the gate reads the base again right before it merges. If the base moved, it does not merge.
- Only the next pull request in line takes in the base. Then CI runs, the lens and the copy review are renewed where they are
  owed, and the gate rechecks what changed and gives a whole verdict at the new head. That recheck is not one of the two
  review rounds.
- A gate dispatched only to merge may use the approval that another instance posted at the current head, after it reads that
  verdict whole on the pull request. It takes the newest verdict from an author with write access, whatever head that one
  names, as the `review/quality-assurance` status does, so neither a stranger's comment nor an older approval counts. The executor in the contract is the role, `quality-assurance`, not one instance of it.
- A pull request that waits for the owner gives its turn to the next one.

The verdict and marker formats, the holds and the merge-authority contract do not change. The turn narrows what the gate
may do. The point about a gate dispatched only to merge widens the old brief, which said "a verdict you posted". The brief's section *Classify — who may merge* gains the turn, so hold 1 applies to this change.

**These points are the agents' readings, for the owner to confirm or change:** the main session gives the turn; only the next
in line updates; the recheck is not a round; a held pull request passes its turn; one instance may merge on
the verdict of another.

**Considered and not chosen.**

- Preloading `definition-of-done` too: with the two instruction files every agent receives, the gate would start above the
  20,000-token target.
- Updating every open branch after each merge: each update costs a CI run, a lens marker or a copy verdict, and a new verdict,
  and most of them would be repeated.
- Letting each gate merge as soon as it clears: two could merge against the same base, and neither would have seen the other.

**Consequences.**

- Good: a slow or held review no longer stops the others.
- Good: the gate starts with much less text, and each rule has one place.
- Bad: the gate now depends on loading its skills, and nothing checks that it did.
- Bad: `github` alone is above the 20,000-token target, so the gate still reads a lot before a review.
- Bad: the turn is an instruction. Until the ruleset that requires an up-to-date head is applied, nothing on the forge refuses
  a merge whose base moved after the last read.

*Evidence level:* written and tested as text, and the base read is run in a throwaway repository; not installed, and no gate has
run with this brief.

## Amendment 2026-12-23: a project adjusts an mhw skill in a section of its `AGENTS.md` (#757)

**Status of this amendment: ~~proposed (agent-written, awaiting the owner's ratification)~~ accepted 2026-12-24
([authorization](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8038442547), at the merge of the pull request that carries it).** The way is his:
[«vai com a seção no AGENTS.md do projeto»](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8013279545). It adds a
way to the amendment *how a project adjusts an mhw skill*, for a small difference.

- **The project writes only the difference**, in the section `## Adjustments to mhw skills` of its `AGENTS.md`, with one entry
  for each skill. A project skill under another name stays the way to replace a whole skill.
- **The rule is stated once, in the user-level brief**: the section wins over the skill it names, for the difference it states.
- **What the section never changes**: the merge rules, the holds, the verdicts and the safety rules. It may only add to the
  Definition of Done. An entry that lets something pass that mhw would stop has no effect, and in doubt mhw's text stands.
- **A pull request that changes the section, or an `AGENTS.md` line that replaces an mhw skill, is judged without that
  change**, so it cannot adjust its own review.
- mhw has no code that reads the section, writes no file in the project, and changes no other skill.

**Measured** on Claude Code 2.1.357, in a throwaway home against a local mock, with the brief of this change. "Loaded" means
that the text reached the model's context, not that a model followed it.

| Files in the project | Main session | A user-level agent that preloads the adjusted skill |
|---|---|---|
| `AGENTS.md` with the section | the brief's rule and the section | the rule, the section and mhw's whole skill |
| the same, with a `CLAUDE.md`, a `.claude/CLAUDE.md` or a `CLAUDE.local.md` | the rule, not the section | the rule and the skill, not the section |

**The agents' choices, for the owner to confirm or change:** the heading, and the place of the rule.

**Considered and not chosen.** The rule inside the section itself: it reaches exactly the same readers and costs nothing in a
project with no adjustment. But each project would carry its own copy of the limits, could write them looser, and would
grant itself the precedence. The `workflow` skill: the main session does not start with it.

**Consequences.**

- Good: a small difference needs no copy of a skill, so mhw's later changes to that skill still arrive.
- Bad: every session and agent on this workstation reads five more lines and a heading, also where no project adjusts anything.
- Bad: following the section is an instruction. Nothing refuses an entry that loosens a rule, and nothing warns when a
  `CLAUDE.md` hides the section.
- Bad: an agent that does not receive the instruction files receives neither the rule nor the section.

*Evidence level:* written and tested as text; the loading is measured on one version; not installed. Codex and Kiro are not
measured.

## Amendment 2026-12-24: the parts of `github` that are one activity are skills of their own (#757)

**Status of this amendment: ~~proposed (agent-written, awaiting the owner's ratification)~~ accepted 2026-12-24
([authorization](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8038442547), at the merge of the pull request that carries it).** The way is his:
[«vai com skills separadas»](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8032982089).

**Context.** A skill that an agent preloads is in its context whole, on every dispatch. The `github` skill was about 21,800
tokens, and four of its parts each serve one activity that most dispatches never reach.

**Decision.**

- **Four skills, each loaded by name when its activity starts:**

| Skill | What it holds | When it is loaded |
|---|---|---|
| `post-merge` | the proof on the merged head, the worktree and the branch, the Issue close, the release proof, the post-merge record | before the gate merges: if it does not load, the gate does not merge; or when the owner merged |
| `versioning` | the release standard, the version files, the notes | before a label is chosen or judged, a version, or a re-run of a release |
| `permission-rules` | the zones, the two layers, how an entry matches | before a permission entry, or to explain a refusal |
| `repository-settings` | the declaration in `AGENTS.md`, its check, branch protection, merge methods, the GitHub App | when a repository is set up or checked |

- **What is hard to undo stays in `github`**: who merges, the holds, the verdicts, the owner's own merge, the risk rule, and
  the conditions and the order of the merge. `github` says which skill to load, at the moment each is needed.
- **A change to any of the four makes a release candidate high risk**, as it did when the text was in `github`.
- **No agent preloads one.** All six have the `Skill` tool.
- **The text of the skill list does not grow**, although the skills go from 28 to 32. Every session gets each skill's name and
  description, so seven long descriptions were shortened to make room for four new ones.

**Measured** on Claude Code 2.1.358, on Linux, in throwaway homes with a dummy key and a local mock: each of the six agents
loaded each of the four skills by name, with no prompt, in the `default` mode; two of these loads were repeated in
`acceptEdits`. Auto mode was not measured. No real model ran, so nothing shows that a model loads the skill when told to.

| What an agent starts with, in characters of the request | Before | After |
|---|---|---|
| `developer` | 461,435 | 436,664 |
| `harness-engineer` | 500,372 | 475,404 |
| `tech-lead` | 489,476 | 463,045 |
| `product-lead` | 407,154 | 407,129 |
| `scrum-master` | 257,577 | 257,502 |
| `quality-assurance` | 52,300 | 52,295 |

**Considered and not chosen.**

- **Support files beside `SKILL.md`.** On Claude Code 2.1.357, in the `default` and `acceptEdits` modes, a dispatched agent
  could not open a file in a user-level skill's folder: the read needs a prompt, and a dispatched agent has none. A `Read`
  rule for the installed skills, or the folder in `additionalDirectories`, opens it, and both widen a permission.
  `allowed-tools` in the preloaded skill does not. The installer would also need a second kind of file.
- **Only shortening the text.** Every agent would still carry all of it, on every dispatch.
- **One skill for each heading.** Every session pays for each name and description.
- **The repository settings inside `repository-onboarding`.** That skill checks documentation, and a merge declaration there
  would be hard to find.

**Consequences.**

- Good: three agents start with about 25,000 characters less, and no rule was lost.
- Good: each of the four can be changed or replaced alone.
- Bad: an agent that does not load the skill does not have the rule. Nothing enforces the load, and nothing reports a miss.
- Bad: shorter descriptions carry fewer words for a session to choose a skill by.
- Bad: `github` is still about 15,600 tokens, over the 5,000 target.

*Evidence level:* written and tested; not installed.

## Amendment 2026-12-24: `github` states each rule once, with no history (#757)

**Status of this amendment: ~~proposed (agent-written, awaiting the owner's ratification)~~ accepted 2026-12-24
([authorization](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8038442547), at the merge of the pull request that carries it).** Splitting the large skills is his
way; this shortens what stayed in `github` after the split above.

**Context.** `github` was still about 15,600 tokens. Much of it was history, reasons, and prose that said again what the
contract block already says.

**Decision.**

- **The contract block and the risk rule block do not change.** Programs read them.
- **A rule that a block states is not repeated in prose.** The prose says only how to apply it.
- **The conditions of the merge and the table of statuses become one list.** The table says what each status proves. The list
  keeps the steps that no status covers.
- **History, dates, quotes and citations leave the skill.** They are in this library and in git.
- **No verdict, marker format or hold changes, and neither does who merges.**
- **A test holds it**: no history in the file, no sentence of the block copied into the prose, and a limit of 33,700
  characters.

**Result.** About 8,400 tokens, from 15,600. The target is 5,000. The blocks and the commands alone are about 1,650.
What is left above the target is rules: the holds, the verdicts, the owner's evidence, and the order of the merge.

**Considered and not chosen.**

- **Moving the holds or the verdicts to a skill of their own.** It would reach the target, but the gate would then need two
  loads to know whether it may merge, and a missed one removes a merge rule.
- **Shortening the text inside the contract block.** Projects are checked against it, and its words are its meaning.
- **Leaving the prose as it was.** Three agents carry it on every dispatch.

**Consequences.**

- Good: three agents start with about 29,000 characters less than after the split, and `github` is about half as long for the
  gate, which loads it on every review.
- Bad: the reasons behind the rules are no longer beside them. They are in this library.
- Bad: a rule that is only in the block is read as JSON.

*Evidence level:* written and tested; not installed.

## Amendment 2026-12-24: `workflow` says who acts next, and three parts of it are skills of their own (#757)

**Status of this amendment: ~~proposed~~ accepted 2026-12-24 (agent-written)
([authorization](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8038442547), at the merge of the pull request that carries it).** Splitting the large skills is
[his way](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8032982089), and the three rules marked *his* below are his answers.

**Context.** `workflow` was about 51,700 tokens, and five of the six agents started with all of it. About half was history. Several rules
were stated two or three times, and the rules on reaching the owner were also in `engineering-standards`.

**Decision.**

| Skill | Holds | Tokens, about |
|---|---|---:|
| `workflow` | who acts, who closes a description, the states, the labels, the review route, the mode contract, the session checks | 4,000 |
| `escalation` | how something reaches the owner: the route, what cannot be held back, the meeting, the form of the ask | 2,900 |
| `github-milestones` | the sprint as a milestone: which one is active, its calls, the rites that ran, the admission candidates | 2,900 |
| `sprint-coordination` | what `scrum-master` does for a sprint: the parallelism plan, the watch list, the order of the rites, its record | 1,100 |

- **No agent starts with `workflow`.** Each is told when to load it. `scrum-master` starts with `escalation`.
- **What must hold even if a skill does not load stays in `workflow`**: who may open work or merge, the turn to merge, the check that no
  project agent replaces the gate, and what always reaches the owner.
- *His:* **`software-engineer` builds `loop` Issues too.** `harness-engineer` closes the description and reviews, so it no longer
  reviews its own build. This replaces the row that gave it the build.
- *His:* **The `loop` items of a sprint no longer share a branch.** Each has its own worktree and pull request.
- *His:* **An agent decides what can be undone and what it has evidence for, and a change to what an Issue promises always goes to him.** This
  replaces the test of whether a choice trades time, cost or scope.
- **In `scrum`, the exhausted sprint triggers the rites.** The contract also said that a rite never keys on an empty pool, which contradicted it.
- **Reads go through REST.** The admission block read Issues with `gh issue list`, which a cloud session refuses. It now reads the comments of
  each candidate too, in full.
- **One write block for the record of the rites**, where each rite had its own copy.
- **A change to `escalation` makes a release candidate high risk**, like a change to `workflow`. The other two hold no merge rule.

This replaces the choice, in the amendment of 2026-12-23 that introduced the route, not to give it a skill of its own.

**Considered and not chosen.**

- **One skill for the whole sprint.** The calls are GitHub's and the coordination is not: a project on another tracker replaces only the first.
- **Preloading `workflow` in each agent.** It is now small enough, but most agents need one section of it, once.
- **Keeping the reasons in the text.** They are in this library and in git, and every agent paid for them at every start.

**Consequences.**

- Good: an agent that preloaded `workflow` starts with about 51,700 tokens less, and each rule is written once.
- Bad: an agent that does not load a skill does not have its rules. Nothing enforces the load, and nothing reports a miss.
- Bad: the main session loads up to four skills where it loaded one.
- Bad: under an organisation, the admission block still offers nothing.

*Evidence level:* written and tested, with its commands run against a stub; not installed, and not tried with a real model.

## Amendment 2026-12-24: every agent holds its mandate only, and the builder is `software-engineer` (#757)

**Status of this amendment: ~~proposed~~ accepted 2026-12-24 (agent-written)
([authorization](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8038442547), at the merge of the pull request that carries it).** The name `software-engineer`, the
slimming, its targets and one change for all the agents that were left are his decisions (requirements document, revision 6,
decisions 50, 52, 53 and 58; #735). What went where, and the choices marked *agents'* below, were made by the agents.

**Context.** `product-lead`, `tech-lead`, `harness-engineer` and `developer` each started with about 100,000 tokens or more. Most of
each brief told the history of a rule, or said again what a skill says. The briefs named the plugin's hooks as controls, and those
do not run here.

**Decision.**

- **A brief holds what the agent does, never does and may block, which skill each task needs, and the limits that must hold before a
  skill loads.** Each one is under 4,000 characters, with no history.
- **`developer` is now `software-engineer`.** It and the three leads start with `shell` alone. Each agent
  loads the skill of its task by name, and stops when one does not load. The builder loads `definition-of-done` before it builds.
- **`software-engineer` builds `loop` Issues, and `harness-engineer` reviews them.** The brief of `harness-engineer` no longer lets it
  build.
- **Each procedure has one home:**

| Skill | Holds | From |
|---|---|---|
| `work-selection`, new | how the work is ordered, the selection record, the verdict on an order | `product-lead` |
| `copy-review` | how the lens judges: what blocks, what advises, what it looks for | `product-lead` |
| `sprint-review` | the whole sweep: the browser check, the routes, the pages, the report | `product-lead`, and the skill itself, rewritten |
| `documentation-standard`, `definition-of-ready`, `github`, `versioning` | what `tech-lead` and `harness-engineer` repeated from them | both |

- *Agents':* **Inside a type, the order is by worth**, with a reason and a price marked as judgement. The Issue number only breaks a tie.
  Before, the brief called worth a judgement and then ranked by number.
- **A published claim shown to be false is rework on the same pull request, and hold 4 applies while the finding stands at the head
  being merged.** A new copy verdict at the repaired head clears it. The merge contract does not change; before, the brief said both.
- *Agents':* **`product-lead` keeps its list of commands as it is.** It reads a diff through `gh api`, which is on the list, and the
  main session runs the project's route generator for it. No permission is widened.
  `shell` writes out the three reads its tasks need: the diff, page by page, the sprints that hold an eligible Issue, and the
  open Issues with no milestone.
- **Each agent that works on an Issue records its own event before it returns** (requirements document, revision 6, decision 55).
- **`scrum-master` loads `shell` before its first command instead of starting with it**, and runs none when it does not load. That
  brings its start under 20,000 tokens. `quality-assurance` stays above: every review needs what it starts with.
- **Calls that need GraphQL are written in their REST form** in the texts that this change touches.
- **Install moves a renamed agent as it moves a renamed skill.** The old file is removed. A copy that mhw has no record of writing is
  kept beside it, under a name that Claude Code does not load. While an agent of the user holds the new name, the old copy stays and
  install says why.
- **Rules about one project leave the method**: its styling choices, its market side, the names of its own skills and the count of
  its pages. They belong in that project's own files.

| What the agent starts with, in characters of the request | Before | After |
|---|---:|---:|
| `software-engineer`, formerly `developer` | 407,560 | 37,104 |
| `product-lead` | 407,129 | 36,861 |
| `tech-lead` | 433,941 | 36,678 |
| `harness-engineer` | 446,300 | 36,866 |

**Measured** on Claude Code 2.1.358, on Linux, as an unprivileged user in throwaway homes, with a dummy key and a local mock. The
method before these changes was installed, then this one with the shorter skills. The old file went, and each agent loaded by name the
skills that its brief names and that were tried, with no prompt, in the `default` mode. The figures leave out the user's
brief and the project's `AGENTS.md`, which add their own size. No real model ran, so nothing shows that a model loads a skill when
told to.

**Considered and not chosen.**

- **An alias under the old name.** Both names would be offered for the same work, and the old one would have to be removed later.
- **`definition-of-done` preloaded in the builder.** It would start above 20,000 tokens here, with the two briefs counted.
- **`copy-review` or `definition-of-ready` preloaded in a lead.** Each lead does several tasks, and one dispatch needs one of them.
- **`git diff` on the command list of `product-lead`.** It widens a permission to save one call, and the REST read gives the same diff.
- **One skill for ordering the work and composing a sprint.** `sprint-planning` is a rite that the main session runs with the owner.

**Consequences.**

- Good: a dispatch of one of these agents starts with about 90,000 tokens less. Part of it comes from the shorter `shell`.
- Good: a change to how the work is ordered, how copy is judged or how the sweep runs is made in one place.
- Bad: an agent that does not load a skill does not have its rules. Nothing enforces the load, and nothing reports a miss.
- Bad: `quality-assurance` and `scrum-master` still start above 20,000 tokens in this repository, by about 1,000 to 2,000, once the
  user brief and its `AGENTS.md` are counted.
- Bad: the order by worth cannot be checked by a command, as an order by number could.
- Bad: a session that started before the install keeps the old agents until it ends, and a dispatch of `developer` in a later
  session finds no agent. A project file that names `developer` has to be changed by hand.

*Evidence level:* written and tested; not installed, and not tried with a real model.

## Amendment 2026-12-24: every install brings the method, and the project target is removed ([#751](https://github.com/tedeuxx/mhw/issues/751), [#700](https://github.com/tedeuxx/mhw/issues/700))

**Status of this amendment: accepted 2026-12-24 ([authorization](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8038442547), at the merge of the pull request that carries it).**

- **`mhw install` renders the method on every machine.** It was opt-in until the move from the plugin was done, and the
  plugin is no longer the running copy. The plan says what the method brings before it asks. A machine that has none of it
  is a difference `mhw check` reports.
- **mhw still does not turn the plugin off** (2026-10-18 amendment). When it is on, the plan names it and the command that
  turns it off, because both would be read at once.
- **The project target of 2026-11-23 and 2026-12-09 is removed**, with its holds of 2026-12-11. A project keeps its own
  agents and skills in its `.claude/`.
- **An agent or skill of the user's own, under a name mhw installs, stays.** The rest is installed, the plan, the end of
  the install and `mhw check` name the file, and none of it is a failure. For `quality-assurance` they add that this file
  decides who judges a merge. A file nobody marked inside mhw's own directory is still refused.
- *Rejected:* an option to leave the method out. Nobody asked for one, and it would be a second shape of every install to
  test.

*Evidence level:* written and tested; not installed.

## Amendment 2026-12-26: in this repository the gate decides two holds itself

[ADR-0080](0080-the-gate-decides-releases-and-lens-escalations-in-this-repository.md) amends the merge contract recorded here, for this
repository only. It is in force once a release carries it to `main`.

## Amendment 2026-12-26: a merge that publishes to production waits for the owner

[ADR-0082](0082-a-merge-that-publishes-to-production-waits-for-the-owner.md) amends the same contract, for every repository: a merge that publishes to production waits
for the owner. It is in force once a release carries it to `main`.

## Amendment 2026-12-27: the old plugin repository is retired, and nothing regenerates it ([#838](https://github.com/tedeuxx/phw/issues/838))

**Status of this amendment: accepted 2026-12-27, on [the owner's comment](https://github.com/tedeuxx/phw/issues/838#issuecomment-8120295089).**

- **`tadeumendonca-skills` is no longer a mirror.** The weekly regeneration that this record gave it ends, and phw is its successor.
  This repository's own marketplace distributes the method ([ADR-0079](0079-a-generated-plugin-carries-phw-into-project-threads.md)).
- **The repository is archived.** It stays public, under the same name, because the owner's site still reads it.
- **phw still names it where a machine may have it on**: `phw status` reports the two copies as `DUPLICATE`.

*Evidence level:* the archive was read through GitHub's API on 2026-12-27.

## Amendment 2026-12-28: a review stays valid when only the base moved (#818)

**Status of this amendment: accepted 2026-12-28**, by [the owner's comment](https://github.com/tedeuxx/phw/pull/865#issuecomment-8168172634), with [ADR-0085](0085-a-review-stays-valid-when-only-the-base-moved.md), which takes the
merge contract from version 6 to 7. In force once a release carries it to `main`.

## Amendment 2026-12-30: the act asked of the owner depends on what the base branch requires (#811)

**Status of this amendment: accepted 2026-12-30** (agent-written), by [the owner's comment](https://github.com/tedeuxx/phw/pull/902#issuecomment-8231604166).
In force once a release carries it to `main`.

**Context.** Where a branch requires `review/quality-assurance` and nobody has a bypass, GitHub's rules refuse the owner's
own merge while the newest verdict is `APPROVE-PENDING-HUMAN` or `APPROVE-EXECUTOR-BLOCKED`. The `github` skill handed
him that merge in both cases. The refusal is read from the rules and the status script; nobody has seen one.

**The owner's decision, 2026-12-28**, on a decision card, recorded on [#811](https://github.com/tedeuxx/phw/issues/811):
where GitHub requires the status he comments and `quality-assurance` merges; where it does not, his own merge is his go.

- **The `github` skill states it**, in *The act to ask of him*. The merge contract block does not change, and stays at
  version 7: no executor, verdict or hold changes.
- **A blocked merge gets one more attempt after his comment.** The gate posts `APPROVE-AND-MERGE` again at the same head,
  citing it. If the harness refuses again, it posts no new verdict and says so in a plain comment on the pull request:
  that verdict stays the newest, the status stays green, and he merges. `post-merge` takes that verdict as the clearance
  and reads its `closes:` line.
- **The safe side.** The status counts as not required only when two reads succeed and neither names it: the rulesets
  (`rules/branches/<branch>`, which does not list classic branch protection) and the classic protection on the branch.
  Otherwise the comment is asked, which works in both cases.

*Rejected:* a bypass for the owner on `main`, which he removed on 2026-12-26, and asking for the comment everywhere,
which adds a step where his merge already works.

*Consequences:* one rule covers both kinds of repository. The gate gains one more merge attempt on a blocked head, only
after his comment, and that is why this change waits for him. Also, `github` grows: its recorded size in `test/method/harness-text.json` and the bound in
`test/method/github-split.test.js` are both raised. Nothing
enforces any of it: it is an instruction.

*Evidence level:* written and tested as text. Not installed. The read of classic protection is taken from GitHub's
documentation, not measured on a branch that has it.
