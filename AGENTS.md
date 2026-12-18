# personal-multi-harness-workstation-configuration — the harness-neutral brief

sphere: personal

This line only declares the sphere
([ADR-0035](docs/adr/0035-workstation-blueprint-reconciliation.md), decision 1); the blueprint's
stop-on-undeclared default is not adopted, so a workspace without the line is not treated as client
work on that ground.

**This file is the brief for any agent harness that reads `AGENTS.md`** (Claude Code, Codex, Kiro and
whatever comes next). It is authored, not generated.

## Fundamental purpose

This repository is the **master of first principles** for the owner as an individual interacting with
his AI workstation. It protects him from third-party risk, and it also places **ethical locks on what he
himself seeks to achieve**. The first concrete lock — autonomy inside recoverable work, with blocking
evidence at the STG/PROD delivery boundary and owner approval for high-risk PROD changes — was ratified
on 2026-10-17
([ADR-0015](docs/adr/0015-master-of-first-principles-ethical-locks-on-own-aims.md)).

### Mission

In the owner's words:

> *"a sua missao como projeto de manutencao de configuracao de harness em workstation pessoal é me
> resguardar de violacoes de direitos comercials e propriedade intelectual de terceiros ao longo das
> minhas atividades profissionais pessoais. somente meu conheicmento individual e aprendizado ao longo
> da minha atividade profissional e qualquer ambiente é de minha propriedade individual e isso que me
> ajude a respeitar."*

In English: protect him from **violating third parties' commercial rights and intellectual property**
in his personal professional activity. **Only his individual knowledge and learning**, gained in any
environment, is his own property, and this project exists to help him respect that line. The working
test for where the line falls is ~~proposed~~ ratified (2026-11-17) in
[ADR-0009](docs/adr/0009-what-is-mine-individual-knowledge-vs-third-party-property.md). The mission is
carried into every harness's user-level brief from one source, [`global/AGENTS.md`](global/AGENTS.md)
([ADR-0010](docs/adr/0010-global-brief-rendered-to-each-harness.md)).

### How: the LLM firewall

To pursue that mission, this repository is the owner's **LLM firewall**. It is a protection layer for his individual liability,
enforcing ethical principles that he defines and regulates. It sits between him and every AI agent
harness on his personal workstation (a Mac mini), and it is expressed as that workstation's governed
configuration. It exists to protect him, as a private individual, from **individual, civil and
intellectual-property risk** arising from his personal activity tied to his public professional persona.

It covers **every agent surface of both vendor families**, not only the CLIs: Claude Code, the Claude
desktop app including Cowork and its local MCP/extension config, Codex (CLI and app), the ChatGPT
desktop app's agentic "work" surfaces, and Kiro IDE and Kiro CLI
([ADR-0006](docs/adr/0006-coverage-scope-all-agent-surfaces.md)). Each surface's session-start default
model and effort is standardised at user level
([ADR-0007](docs/adr/0007-session-start-model-and-effort-defaults.md), ~~proposed~~ accepted 2026-11-17).

Its job is to **sanitise prompts** in both directions it can reach:

- **external**: prompts that leave the machine for an LLM provider or any other service;
- **internal**: prompts passed between agents (agent ↔ subagent).

What it removes from them:

- workstation security risks (secrets, credentials);
- personal data and PII;
- client and employer confidential data;
- sensitive personal data, such as health data and the other categories LGPD treats as *dados pessoais
  sensíveis*.

Its ethical foundation is **Stoic ethics, the good life** (owner); how that maps onto firewall
behaviour is ratified in [ADR-0004](docs/adr/0004-stoic-ethical-foundation.md). On detection the
response is **human-in-the-loop only, with no auditable record kept on the workstation**
([ADR-0005](docs/adr/0005-detection-response-hitl-without-log.md)). The reference workstation is
personal by policy and never persists employer or client confidential data
([ADR-0008](docs/adr/0008-personal-workstation-no-confidential-persistence.md)). ~~Pasted
content is cleaned where it enters an agent harness command line, as he decided (*"tem que ser limpo
sozinho"*): a pty wrapper launcher, activated by shell functions the owner sources, replaces an
employer or client reference, a credential or personal data in a bracketed paste before the agent
harness sees it.~~ *Struck 2026-11-24 ([#590](https://github.com/tedeuxx/mhw/issues/590)): the owner
reversed "tem que ser limpo sozinho" with* **«Só hook no envio»** *(only the hook on submit). There is no
paste wrapper: nothing cleans a paste when it is pasted.* A pasted credential or other fixed-format
finding is caught only when the prompt is **submitted**, by a prompt hook on Claude Code and Codex:
~~in a session the wrapper did not start,~~ it blocks such a prompt and shows a redacted copy, which the
owner resends *(since #600 the fixed-pattern check, an installed script, in every session; no hook command
names `mhw`, and `mhw hook prompt` left the CLI)*. **Kiro CLI has no paste protection:** Kiro CLI V3 does not
block on a prompt-submit hook (measured once on #588), so a pasted secret reaches the model there
([ADR-0047](docs/adr/0047-third-party-terms-judged-by-the-model.md), 2026-11-24 amendment;
[ADR-0033](docs/adr/0033-paste-cleaning-wrapper-primary-hook-safety-net.md), ~~proposed~~ accepted 2026-11-17; it supersedes
[ADR-0011](docs/adr/0011-clipboard-prompt-anonymisation.md), whose clipboard watcher was withdrawn on
the owner's correction). Operational
judgement is delegated to the agent harness to minimise human error; legal responsibility stays with
the owner ([ADR-0012](docs/adr/0012-operational-judgement-delegated-to-the-harness.md)). How agents
escalate a pending decision or action to the owner is calibrated here: generic rules in the global
brief and his language and limits in [`overlay/`](overlay/), all of them instructions; the picker
guard hook that once checked them on Claude Code was removed on his interview of 2026-10-05
([ADR-0013](docs/adr/0013-hitl-escalation-calibration.md), Issue #60).

Concretely, it must keep three things true on this machine:

1. **Client and employer confidentiality is never breached.** Material belonging to a current or past
   client or employer — code, documents, data, credentials, names, internal context — does not reach a
   personal repository, a public surface, a third-party service or an agent context that was not
   cleared for it.
2. **His civil identity carries no avoidable liability.** What agents publish, send or commit under his
   name is something he would sign: no leaked personal data, no unattributed third-party IP, no action
   on an external service he did not authorise.
3. **The controls are uniform across harnesses.** One policy, expressed in each harness's own
   mechanism, so that switching tools never silently drops a protection.

## Principles

1. **Compatible distributions and environments.** The owner's macOS machine is the reference
   installation and must stay fully supported. The policies themselves must be **replicable by other
   people on their own workstations, Windows and Linux included**. The repository is therefore a
   portable policy set, not a dump of one machine:
   - owner-specific values (paths, accounts, his own repositories) live in an **overlay** kept
     separate from the generic policy;
   - every control declares **which OS × harness combinations enforce it**, and where one cannot, the
     gap is stated rather than hidden;
   - the repository declares, **per harness, the minimum harness version** that supports every feature
     the policy set relies on, and states **how that minimum was established** — *measured* (exercised
     on that version), *documented* (taken from the vendor's documentation or changelog) or *assumed*
     (neither). Those are three different evidence levels and are never presented as one. No minimum is
     declared yet; none has been measured.

   (Owner, 2026-10-01.)

2. **MADR discipline.** Significant policy and architecture decisions about this repository are
   recorded as **Architecture Decision Records in MADR format**, in [`docs/adr/`](docs/adr/):
   - **significance gate** — an ADR is owed when a change alters the personal policy floor, adds or
     removes a control, changes how a harness or OS is supported, introduces a new tool-class or
     dependency, alters a previously recorded decision, or sets a cross-cutting pattern; a routine
     in-pattern change records none;
   - **format** — MADR sections: title, status, context and problem, decision drivers, considered
     options (the chosen path and at least the strongest rejected alternative, each with its
     trade-off), decision outcome, consequences (good and bad), links;
   - **numbering** — zero-padded and sequential (`0001`, `0002`, …), filename `NNNN-kebab-title.md`;
   - **status** — `proposed → accepted → superseded` (or `rejected`); a record becomes `accepted` only
     on the owner's ratification;
   - **changing a decision** — an accepted record is amended by appending and striking in place
     (`~~…~~`), never rewritten; a reversed decision is superseded by a new record, and a record leaves
     the library only with a recorded trace of what replaced it, never as a silent absence.

   (Owner, 2026-10-01. Adopted in [ADR-0001](docs/adr/0001-record-decisions-as-madr.md).)

3. **Automatic versioning.** Every merge to `main` cuts a **purely numeric SemVer** tag
   (`vMAJOR.MINOR.PATCH`, no pre-release suffix) with ~~**bump-my-version**~~ **the Node script
   `src/commands/release-bump.js`** (since #473), configured in [`.bumpversion.toml`](.bumpversion.toml). The part bumped is chosen by a **predefined cut policy**
   ~~suited to a policy-set artifact~~ — ~~plain SemVer since 2026-10-06: **major** for a breaking change
   (something a consumer must change), **minor** for an incremental feature (including adding or
   removing a control when no consumer has to change anything), **patch** for a bug fix or a change with no behaviour change (docs, tests, CI)~~
   ~~since 2026-10-10: **major** for a breaking change (something that worked stops working the same way
   for an existing user), **minor** for a new functionality, **patch** for a bug fix or an incremental
   change to something that already exists, docs, tests and CI included~~ since 2026-11-23 (#587):
   **major** only for a break of the **public interface** (a command or option of the `mhw` CLI is
   removed or changes meaning, or the overlay schema the user writes becomes incompatible), **minor**
   for a new functionality, including a new control, skill or harness, **patch** for a fix or an
   incremental change to something that exists (method, skills, briefs, controls, docs, tests, CI); a
   control removed or weakened is minor or patch, and the release notes must say so — declared on the pull request as exactly one
   `semver:major|minor|patch` label; a pull request without exactly one fails a check, whose message
   names the three rows. The cut policy
   and the mechanism are in [ADR-0002](docs/adr/0002-automatic-semver-cut-policy.md), which is
   ~~**proposed** until the owner ratifies the cut table~~ accepted (the owner ratified it on 2026-11-17,
   [Issue #24](https://github.com/tedeuxx/mhw/issues/24)); its 2026-11-23 amendment, the public-interface
   table above, ~~awaits his ratification~~ was ratified by him on 2026-11-23
   ([Issue #587](https://github.com/tedeuxx/mhw/issues/587#issuecomment-7112877579)). Since 2026-10-05 the only pull request into
   `main` is the release candidate from `rc/next`; slices merge into `rc/next` (Issue #60, ADR-0021).
   The release candidate's label is the largest part among the changes it contains.

   (Owner, 2026-10-01.)

## This repository vs the plugin

**This repository is the firewall**: the personal protection floor every session passes through. The
owner's `tadeumendonca-skills` plugin is the **way of working**: personas, the delivery loop, skills
and project hooks. The plugin may add controls and must never weaken the floor. ~~This repository carries
no way-of-working content.~~ *(Struck 2026-10-05, Issue #65: since
[ADR-0032](docs/adr/0032-this-repository-is-the-single-source-of-the-working-method.md), ~~proposed~~ accepted 2026-11-17, the
method's source is `method/` here and the plugin becomes its generated copy; until the cutover, ~~#62 and
#63~~, the plugin stays the running copy.)* *(Amended 2026-10-12, #63: the cutover is #130, which removes
the plugin once `mhw install --method` carries the method. The plugin is then a generated distribution
nobody installs; tadeumendonca-skills mirrors it, regenerated weekly from `method/`, and receives method
demands from Issues here labelled `method` through the sync (#62).)* "Last barrier" is the firewall's purpose. The global brief is a user-level
instruction, and user level is low precedence in every harness. See
[ADR-0014](docs/adr/0014-purpose-boundary-firewall-vs-plugin.md). Its first mechanical control, a
user-level deny floor rendered to Claude Code and Codex, is accepted and was installed on the reference
workstation on 2026-10-01
([ADR-0016](docs/adr/0016-user-level-deny-floor-rendered-per-harness.md)). It is a prefix floor, not a
wall.

## The model: corporate workstation governance, applied to one person

Corporate organisations govern workstations in **layers with precedence**: an organisation-wide
managed policy that users cannot override, then user preferences, then per-project settings, then
local overrides. This repository reproduces that distribution **for one person's development and
public-professional scope**:

| Corporate layer | Equivalent here |
| --- | --- |
| Organisation policy (MDM / managed settings, non-overridable) | The owner's **personal policy floor** — protections no project, plugin or session may weaken |
| User preferences | Global per-harness user config (`~/.claude`, `~/.codex`, `~/.kiro`) |
| Project / repository config | Each repository's own harness config (e.g. `tadeumendonca-io`) — must sit **inside** the floor |
| Local overrides | Per-clone, untracked, never a place where a protection is relaxed |

The source of truth for every layer lives here, versioned; what is installed on the machine is a
**rendering** of it, and drift between the two is a defect.

## Hard rules for any agent working in this repository

### Delivery contract (owner, 2026-10-05, Issue #60)

- There is **no session-type intake**. A session starts on the owner's first prompt, with no picker
  and no startup hook. In his words: *"eu removeria. achei que traz mais problemas do que solucao."*
  (This replaces the 2026-10-02 workspace session contract; ADR-0021, 2026-10-05 amendment.)
- **Agents merge slices into `rc/next`; only the release candidate waits for the owner.** In his
  words: *"os agentes mergeiam no rc/next, só o RC espera mim"*. A slice PR targets `rc/next` and is
  merged by an agent, with a real merge commit, once its checks and the review gate (and any lens the
  change requires) pass at its current head. No repeated owner approval is needed for that. The PR
  `rc/next` → `main` is never merged without his explicit go; the install and canary after it are
  his. This is the owner's standing authorization for this repository, not permission to bypass
  tests or protection rules, and a pause for questions publishes nothing.
- Follow `workspace/README.md` and `workspace/session-policy.json`. ~~For a slice and for the release
  candidate alike, use the checked merge command (`./mhw delivery merge --pr N`, Node, #474), then the
  read-only delivery verifier.~~ *(Struck 2026-11-23, #591: `mhw delivery` left the CLI;
  [ADR-0045](docs/adr/0045-delivery-route-on-github-rulesets-and-a-skill.md).)* The route is GitHub's
  own protection plus a skill. The rulesets declared in `global/github-repo-settings.json` require, on
  `rc/next` and `main`, `delivery-ci`, `scan`, `docs-baseline`, `semver-label`, Sonar, `review/route`
  and `review/quality-assurance`, and on `rc/next` also `review/agents-lead`, a pull request, merge
  commits only and an up-to-date head. The three `review/` statuses are posted on the head by
  `.github/workflows/review-status.yml` from the strict-header verdict comments: a `quality-assurance`
  verdict approving that exact head and, on harness paths, the `agents-lead` lens CLOSED at that head
  or at an earlier head it carries forward from (the owner's ruling on #474; templates and conditions
  in `workspace/README.md`; the lens's line 3, `the lens is CLOSED`, is this repository's contract, not
  the plugin's); a PR into `main` from any branch other than `rc/next` is refused. The executor follows
  the `merge-pull-request` method skill and merges with
  `gh pr merge N --merge --match-head-commit SHA`. The rulesets are *written and tested* against their
  schema, **not applied**: applying them is the owner's act, an `owner-action` Issue. Until then no
  status is required by anything, and the skill's conditions are the whole check. Never announce a
  release complete until the skill's after-merge proof holds (a successful version workflow and a
  published newer numeric SemVer release containing the merge). Report a blocker instead of calling
  local commits a delivery.
- ~~No workspace skill carries this route~~ *(Struck 2026-11-23, #591: the `merge-pull-request` method
  skill carries it; the `session-finish` skill stays removed, owner's decision on PR #233.)* The release
  candidate is never merged without his explicit go. Nothing mechanical enforces the release-candidate
  rule: it is an instruction.

- **A cloud session here with no mhw installed proposes the setup script** (#680): when `mhw` is not on
  PATH and the user brief file (`~/.claude/CLAUDE.md`) carries no `managed-by` line, run `./mhw status
  --summary` from this checkout and propose its `fix:` (the environment's setup script at the latest
  release) through the environment tools, unless the script already names that release as its floor;
  the owner approves it. This file carries it because no user brief exists there.
- **No secret value is ever committed here** — not tokens, API keys, passwords, OAuth client secrets,
  service-account files, nor a config file copied verbatim from a machine that contains them. Reference
  secrets by name and location only.
- **No client name, client artefact or employer-confidential content** is ever written into this
  repository, even as an example. Describe by sector or category.
- **In every repository the owner authors, the root instruction file is `AGENTS.md` alone** (owner,
  2026-10-11, [ADR-0037](docs/adr/0037-agents-md-is-the-only-root-brief.md), ~~proposed~~ accepted
  2026-10-11). Do not add a
  `CLAUDE.md`, `.claude/CLAUDE.md` or `CLAUDE.local.md`, not even an `@AGENTS.md` bridge: any one of them
  makes Claude Code ignore `AGENTS.md` (measured, 2.1.296). Keep `AGENTS.md` under 32,768 bytes, where
  Codex truncates it. `mhw status` names both cases; it is a check you run, not a hook. The user-level
  brief stays `~/.claude/CLAUDE.md`.
- **A control is reported at its real evidence level**: written, installed, loaded, enforced — four
  different claims. Never state the stronger one on evidence for the weaker.
- **Policy decisions are the owner's.** Agents propose, implement what was decided, and verify; they do
  not widen a permission or drop a protection on their own judgment.

## Status

Bootstrapped 2026-10-01; the policy is defined through interviews with the owner. **What each control
reaches, per agent harness surface and operating system, at its real evidence level, is one table:
[README, "Current state"](README.md#current-state).** It replaced the amendment log this section used
to carry (Issue #65, 2026-10-05); the log is in this file's git history. The decision records, their
status and the owner asks still pending are indexed in [`docs/adr/README.md`](docs/adr/README.md).

The short form, so an agent reading only this file does not over-claim: everything on `rc/next` is
*written and tested* (and probed in throwaway homes where the table says so); **none of it is
installed on the owner's reference machine**. That machine runs an earlier release until the owner
merges the release-candidate pull request, installs it and runs the canary, in a fresh session.

The npm route ([ADR-0034](docs/adr/0034-npm-distribution-from-github-by-tag.md), Issue #68) is at the
same level: *written and tested*, probed once from the branch into a throwaway npm prefix and HOME.
Nothing is published to the npm registry, and no npm install exists on the reference machine.
Since 2026-10-06 (ADR-0034 amendment) the package and command are `mhw` (~~`workstation` is a deprecated
alias~~; the alias was removed in v7, Issue #206), and the npm line installs the user layer through a `postinstall`: *written and tested*, probed
from GitHub at the branch head into throwaway prefixes and HOMEs with npm 11.13.0 (fresh, upgrade from
v4.1.0, `--ignore-scripts`, local install, `npm uninstall -g`). Not installed on the reference machine.
*Amended 2026-12-05 ([#584](https://github.com/tedeuxx/mhw/issues/584)):* the postinstall and
`mhw postinstall` are removed, and `npx -y github:tedeuxx/mhw install` is the one install command (one
confirmation, the password once; macOS and Linux). *Written and tested*; not installed. ~~No rollback yet
(#550, #551): a failure can leave a partial install.~~ *Amended 2026-12-06 (#551):* a failure can still
leave a partial install; the next `mhw install`, in a terminal, offers to roll it back from the write
journal of #550, after one `y` (*written and tested*, not installed).

- **Session-start model and effort defaults** ([ADR-0035](docs/adr/0035-workstation-blueprint-reconciliation.md)
  slice B, amending [ADR-0007](docs/adr/0007-session-start-model-and-effort-defaults.md)): each
  harness's model pinned by ID, at medium effort (no effort on Kiro), from `overlay/model-defaults.json`
  through ~~`global/models/model_defaults.py`~~ `src/render/model-defaults.js` (Node since
  [#481](https://github.com/tedeuxx/mhw/issues/481): same files and exit codes; the output differences are declared in
  `test/golden/S10/expected-differences.json`). *Written and tested* in throwaway homes; **not installed**
  on the reference machine, and no default checked in a new session. ~~macOS and Linux only.~~ Windows
  too since the #145 follow-up (~~`install.ps1`~~ ~~`mhw install-windows` since #497~~ the same installer
  under WSL or Git Bash since #606; under Git Bash the pins are *written*, not CI-tested, as the job runs
  with no overlay). ~~On that
  machine the owner holds his own Claude Code `model` and Codex `model_reasoning_effort`; install keeps
  them, so those two pins take effect only after he deletes the keys.~~ *Struck 2026-10-11
  ([#145](https://github.com/tedeuxx/mhw/issues/145)):* install writes the pin over any value, reports
  old -> new and records the replaced value, which uninstall restores. *Written and tested* in throwaway
  homes; not installed.
- **Install applies every workstation setting itself** ([#145](https://github.com/tedeuxx/mhw/issues/145);
  ADR-0035 amendment of 2026-10-11). Besides the model pins above, `mhw install` ~~removes the `aws-api`
  MCP server from the Codex user configuration (`global/mcp/mcp_retire.py`),~~ removes the wildcard allows of
  `find` and `awk` (`Bash(x *)`, `Bash(x:*)`, `Bash(x*)`) from the Claude Code user allow list
  (`global/allow-retired.conf`), and ~~adds the paste
  wrapper's block to `~/.zshrc` or `~/.bashrc` (on macOS also the bash login file, `~/.bash_profile` or
  `~/.bash_login`; never `~/.profile`)~~ *(since #590, with the paste wrapper removed, takes out the block
  an earlier install wrote there, never adding one; a backup is never overwritten)*. Each keeps a backup
  and prints old -> new; uninstall restores the model values, and the ~~MCP and~~ allow removals are restorable from
  their backups. *Written and tested* in throwaway homes; **not installed** on the reference machine.
  ~~Windows (`install.ps1`) does none of the four.~~ *Amended 2026-10-11 (#145 follow-up):* `install.ps1`
  does ~~the MCP removal,~~ the model pins and the allow removal, through the same scripts; the paste wrapper
  cannot apply on Windows. *Written and CI-tested* on Windows; not installed anywhere. *Amended 2026-10-18
  (Issue #206):* the `aws-api` removal (`mcp_retire.py`) and the plugin retirement (`plugin_retire.py`)
  are removed from both installers; a leftover `aws-api` table or an enabled plugin is removed by hand,
  and `mhw status` names the plugin.
- **Outbound scan** ([ADR-0035](docs/adr/0035-workstation-blueprint-reconciliation.md) decision 7,
  slice F): ~~`mhw scan` checks the files and commits a branch changed and prints `file:line`, the
  category and the length, never the text; the `outbound-scan` CI check runs it on every pull request.~~
  *Amended 2026-11-23 ([#600](https://github.com/tedeuxx/mhw/issues/600)):* `mhw scan` and `mhw hook`
  left the CLI, and brief rule 8, the instruction to scan before every push, left the global brief. In an agent
  harness the fixed-pattern check's `PreToolUse` hook (#588) blocks a `git push` or `gh pr create` that
  would send a fixed-format finding; the `outbound-scan` CI check runs the same engine from
  `.github/scripts/outbound-scan.js` on every pull request and prints `file:line`, the category and the
  length, never the text. *Written and tested*; **not installed** on the reference machine. The CI check
  never blocks; employer and client terms are not checked on the runner, and a push from the owner's own
  terminal is checked by nothing on the workstation.
- **Owner-action queue** ([ADR-0035](docs/adr/0035-workstation-blueprint-reconciliation.md) decision 9):
  actions only the owner can take are Issues in mhw labelled `owner-action`, and `mhw status` shows
  their open count, or `not read` with a reason, never a false 0. *Written and tested*; **not
  installed** on the reference machine. Not shown on Windows.
- **Kiro deny floor** ([ADR-0036](docs/adr/0036-kiro-shared-deny-floor-permissions-yaml.md),
  [#144](https://github.com/tedeuxx/mhw/issues/144)): `mhw install` merges the same deny floor into
  `~/.kiro/settings/permissions.yaml`, which Kiro IDE and Kiro CLI V3 read (*documented*). The owner's
  rules are kept, and the previous file is backed up 0600. *Written and tested* in throwaway homes;
  **not installed** on the reference machine; not *enforced-measured* in any Kiro build. Kiro CLI 2.x
  is the default engine~~, and sessions started through the paste wrapper run on it~~ (no paste wrapper
  since #590); it does not read the file. The IDE has ~~no paste wrapper,~~ no prompt hook, no model default and no allow list (it
  ignores the CLI agent `workstation.json`). The IDE bundle reads a root-owned admin file,
  `managed-settings.json`, as its `administration` scope. That is *read from the bundle*: ~~nothing is
  rendered there and nothing is measured, and Kiro CLI V3 was not checked. Rendering the floor there is
  an open option for the owner.~~ *Amended 2026-10-11 (owner's decision):* `install-managed.sh` (`mhw install-admin` since #496) renders
  the floor there too, and the user file stays as the fallback. The Kiro CLI V3 engine reads the same
  file (*read from its bundle*). *Written and tested* in a throwaway root; not installed; not measured.
  The Kiro agent now carries the V3 form beside the 2.0 fields~~, and on the V3 engine the paste wrapper
  cleans nothing, because that engine does not enable bracketed paste (*observed* 2026-10-11)~~.
  *Amended 2026-11-08 ([#455](https://github.com/tedeuxx/mhw/issues/455),
  [#463](https://github.com/tedeuxx/mhw/pull/463)):* ~~on Kiro CLI 3.1.0 (V3) the wrapper cleaned a
  synthetic paste (*measured* once); it does not check typed text.~~ *(Struck 2026-11-24, #590: the wrapper
  is removed, and Kiro CLI has no paste protection.)* ~~Windows does not render the Kiro floor.~~ *Amended 2026-10-11:*
  `install.ps1` renders it too (*written and CI-tested*; Kiro on Windows not measured). *Amended 2026-11-21
  ([#497](https://github.com/tedeuxx/mhw/issues/497)):* `install.ps1` is deleted; on Windows `mhw install`,
  `check` and `status` run `mhw install-windows`, the same steps in Node (*written and CI-tested*)~~, and the
  paste wrapper there stays *not measured* (D7)~~ (no paste wrapper since #590). *Amended 2026-12-06
  ([#606](https://github.com/tedeuxx/mhw/issues/606), [ADR-0055](docs/adr/0055-windows-through-wsl-or-git-bash.md)):*
  `mhw install-windows` is removed; Windows means WSL or Git Bash, running the same `mhw install`
  (under Git Bash, `install --method`, `check`, `status` and `uninstall` are *CI-tested* with no overlay and
  no harness, and no fixed-pattern hook is registered; the model pins, `update` and ~~`verify`~~
  `check --verify` (`mhw verify` until #596) are not measured there; WSL is Linux, not measured).
  *Amended 2026-12-08 ([#596](https://github.com/tedeuxx/mhw/issues/596),
  [ADR-0057](docs/adr/0057-the-cli-only-distributes-six-public-commands.md)):* the CLI is six public commands
  (`install`, `update`, `uninstall`, `status`, `check`, `mcp`) and two documented internals (`install-user`,
  `install-admin`); `mhw verify` is `mhw check --verify`, and `profile` and `chrome-debugging` run inside
  `mhw install` with no command (install still refuses a stale profile; the compiler is the script
  `node src/commands/profile.js`), the owner's rulings on #596.
  *Written and tested*; not installed.
