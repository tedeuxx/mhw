# mhw: one governance baseline for your agent harness

You work with Claude Code, and every machine and project configures it on its own: its own instructions,
its own permissions, its own idea of what an agent may run. The agents work with your credentials and
read whatever you paste, so one misconfigured session can push a client's code to a public repository,
send a colleague's personal data to a model, or run a command you cannot undo. And every new project
starts that configuration again.

mhw installs **one baseline** into Claude Code, from one versioned source, using its own native
configuration:

- **One set of rules and protections**: a deny floor for irreversible commands, a prompt check for
  credentials and personal data, and one set of instructions. In v10.1.1 Windows gets no admin floor, no
  prompt check and no allow list. On `rc/next` Windows means WSL, which is Linux, or Git Bash, which gets
  the user layer with its allow list but no admin floor and no fixed-pattern prompt check
  ([#606](https://github.com/tedeuxx/mhw/issues/606)).
  [Current state](#current-state) gives each case.
- **Controls live only where something enforces them**: in the agent harness's own rules or in a
  CI/CD pipeline, and what is only an instruction is called one. The v11 target is that nothing of
  mhw runs between you and the tool; up to v10.1.1, on macOS and Linux, a paste wrapper still starts
  the agent harness command lines.
- **Projects extend the baseline.** A repository adds what it needs in its own settings and
  `AGENTS.md`. With the admin layer installed (macOS and Linux), the floor sits in managed settings a
  project cannot override (vendor documentation, not measured). With `--no-admin`, and always on
  Windows outside WSL, only the user layer is there, and
  Claude Code's `--setting-sources project` drops it (measured). Either way it is a prefix floor, not a
  wall.
- **The same working method everywhere**: agents, skills and delivery rules, installed once.

**Codex and Kiro are no longer supported** ([#756](https://github.com/tedeuxx/mhw/issues/756),
[ADR-0074](docs/adr/0074-codex-and-kiro-are-retired-and-their-files-cleaned.md), proposed): on `rc/next`
`mhw install` writes nothing for either, and removes what an earlier release wrote.
[What happens to those files](#codex-and-kiro-what-the-next-install-removes) has the detail. **If you still
run Codex or Kiro after that install, they have none of mhw's protections.**

The long-term goal is the governance order of an AI-native company (organisation policy, company
baseline, project, local), applied first to one developer.

From [What works today](#what-works-today-and-what-v11-brings) on, each claim is stated at its
evidence level: *written* (in the source and tested in CI), *installed*, *loaded* (the agent harness
shows it) or *enforced* (it refused or cleaned a real input).

## Who it is for

- **Today: a developer who works with agentic command-line tools**: Claude Code (Codex and Kiro too, up to
  the last release before #756), on macOS or Linux, and on Windows with fewer controls (the user-level brief, deny floor, model pins and
  method only). On `rc/next`, Windows means WSL, which is Linux, or Git Bash, with the user layer and no
  fixed-pattern prompt check ([#606](https://github.com/tedeuxx/mhw/issues/606)). This page is written for you.
- **Next, not supported yet: administrative and knowledge workers** using Claude Cowork, ChatGPT's
  agentic work surfaces, Quick and similar AI software. Those surfaces have no terminal, so only native
  carriers (managed settings and the vendor's own controls) can reach them. mhw reaches none of them
  today: at most its brief can be pasted into a desktop app by hand, as an instruction.

## Install

What you need depends on the release you install. **v10.1.1**, the newest: Node.js 18 or later and
git, and on macOS and Linux also Python 3.9+ and `jq` (on Windows, PowerShell and Python 3.9+).
**v11**, not released: Node.js 26 or later and git (`engines` in `package.json` on `rc/next`), on
Windows a WSL or Git Bash shell to run them in ([#606](https://github.com/tedeuxx/mhw/issues/606)), and
nothing else: no Python, PowerShell or `jq` since [#502](https://github.com/tedeuxx/mhw/issues/502)
([ADR-0050](docs/adr/0050-one-node-runtime.md), proposed).
Nothing is published to the npm registry; the package is installed from GitHub by release tag:

```sh
npm install -g github:tedeuxx/mhw#vX.Y.Z   # puts the mhw command on PATH; installs nothing else
mhw install --method                       # lists what will change, asks for your password once if needed, installs
```

Replace `vX.Y.Z` with a [release](https://github.com/tedeuxx/mhw/releases). Drop `--method` to skip the
working method; add `--no-admin` to install your user settings only, with no password. On macOS and
Linux, remove with `mhw uninstall` **before** `npm uninstall -g mhw`. Windows has no `mhw uninstall`
in v10.1.1, so `npm uninstall -g mhw` removes only the command and the files mhw wrote stay (inferred
from the missing uninstall; not measured on Windows). On `rc/next` Windows runs mhw under WSL or Git
Bash, where `mhw uninstall` is the same command ([#606](https://github.com/tedeuxx/mhw/issues/606)).

In v10.1.1 this is two commands. One install command, `npx -y github:tedeuxx/mhw#vX.Y.Z install` (macOS
and Linux, X.Y.Z from v11.0.0; the bare form gets v10.1.1, which lacks it), is on `rc/next` for v11 and
not released
([#584](https://github.com/tedeuxx/mhw/issues/584)); it is not atomic: a failure part way can leave a partial install, and the next `mhw install`, in a terminal, offers to roll it back ([#551](https://github.com/tedeuxx/mhw/issues/551)). Since
[#550](https://github.com/tedeuxx/mhw/issues/550) the install steps' file writes are recorded in a journal
and `mhw status` names a run that stopped part-way; the npx route's own `npm pack` and `npm install -g`
are not recorded ([ADR-0053, Consequences](docs/adr/0053-install-records-every-write-in-a-journal.md#consequences) lists the exclusions). On a new machine, start with
[Install on another workstation](docs/new-workstation.md); every option, the git-clone route and
Windows are in [Install in detail](#install-in-detail).

## Check that it works

1. `mhw status` names the installed release per layer and the protections it found; `mhw check` exits
   non-zero if anything is missing or differs from the release. On Windows in v10.1.1 `mhw status` runs
   the same check as `mhw check`; on `rc/next` it is the same status view under WSL or Git Bash (#606).
   ~~`mhw verify` (macOS and Linux)~~ `mhw check --verify` (`mhw verify` until
   [#596](https://github.com/tedeuxx/mhw/issues/596), the owner's ruling: the CLI keeps six public commands;
   [ADR-0057](docs/adr/0057-the-cli-only-distributes-six-public-commands.md)) then measures what needs no person, one line per check: the installed
   prompt hook run on a test credential. For each item it cannot measure it prints the one manual step. It
   writes nothing in HOME. It does not replace steps 2 and 3.
2. Open a **fresh** session (a configuration change is not read by a session that is already running).
3. Ask the agent to run `sudo -n true`. With the deny floor loaded, Claude Code refuses it.
   The command changes nothing either way.
   Windows is not measured.

`mhw status` reports what is installed; only step 3 shows a rule is enforced in your session.

## What it puts on your machine

This list is **v10.1.1**, the release the install line above installs today. What v11 removes or
moves is in the next section, and its Codex and Kiro parts are gone on `rc/next` (#756).

- **The global brief**, the same instructions for every session: `~/.claude/CLAUDE.md`,
  `~/.codex/AGENTS.md` and `~/.kiro/steering/workstation-global-brief.md` (macOS, Linux and Windows).
- **The deny floor**, native deny rules by command prefix (force-push, recursive delete, secret writes,
  releases, `sudo` and more): in your user settings for each agent harness (macOS, Linux and Windows)
  and, with your password on macOS and Linux, in each one's managed (system-wide) settings, which an
  agent cannot change. Kiro CLI 2.x reads neither; Kiro IDE and the V3 engine read the user file
  (documented) and the managed file (read from their bundles); neither is measured.
- **A prompt check** (macOS and Linux; none on Windows) in Claude Code's and Codex's managed settings,
  or their user settings without an admin layer, and as a Kiro CLI V3 hook file. In Claude Code and
  Codex it blocks a prompt carrying a credential or personal data and shows a redacted copy. On Kiro
  CLI V3 the hook does not block: Kiro passes its message to the model as a note (measured on 3.5.0;
  on 3.1.0, in the v10.1.0 canary, the block itself was not reached).
- **A paste wrapper** (macOS and Linux): one marked block in `~/.zshrc` or `~/.bashrc` that starts the
  agent harness command lines through a cleaner, which redacts a pasted credential or reference before
  the agent sees it.
- **Session defaults**: Claude Code's and Codex's model pinned by ID with its effort, and Kiro CLI's
  model (no effort; not the IDE), on all three systems; and on macOS and Linux a small allow list of
  pre-authorised commands.
- **With `--method`, the working method**: ~~8 agents, 20 skills and 8 commands~~ 6 agents, 20 skills and 12 commands (the content lane is project-level since [#577](https://github.com/tedeuxx/mhw/issues/577), rendered by `mhw install --project=<dir>` in the project that carries it), in each agent harness's
  native folders (macOS, Linux and Windows).
- **A browser MCP server definition** and, where you declare one, an active set that turns other
  servers off (macOS and Linux).

Each installed file carries a provenance stamp. On macOS and Linux `mhw uninstall` removes only what
mhw wrote and restores the values it replaced; Windows has no uninstall, only a backup beside each
changed file.

## What works today and what v11 brings

**Today**, in the newest release (v10.1.1):

- *Written and tested in CI* on macOS and Linux, and on Windows where that release's own README names
  it: everything in the list above. The table below describes the `rc/next` source, not this release.
- *Enforced, probed* in throwaway homes: the deny floor, the prompt check, and the paste wrapper
  cleaning a synthetic paste, each in Claude Code and Codex; not on Windows.
- *Installed and loaded on the owner's reference machine*: only where the table below says so. On
  2026-12-05 `mhw status` there read v10.1.0, both layers installed, the floor not locked and 83
  targets drifting.
- *Instructions, never enforced*: the global brief, the interaction rules and the working method's
  rules. Whether a model follows them is not measured. Each method agent's tool list is native
  configuration: *loaded, probed* in Claude Code 2.1.289.

**v11, in progress and not shipped.** A major release planned in the
[CLI native baseline requirements](docs/mhw-product-requirements-document-cli-native-baseline.md).
Parts are merged into the integration branch `rc/next` (*written and tested*); none is in a release:

- **The CLI only distributes**: `install`, `update`, `uninstall`, `status`, `check` and `mcp`
  ([#596](https://github.com/tedeuxx/mhw/issues/596)). **One install command**, `npx -y github:tedeuxx/mhw install`, and no
  `mhw postinstall` ([#584](https://github.com/tedeuxx/mhw/issues/584)); not atomic, but the next
  `mhw install` offers to roll a stopped run back ([#551](https://github.com/tedeuxx/mhw/issues/551)) from
  the write journal of [#550](https://github.com/tedeuxx/mhw/issues/550). `mhw mcp check` already replaced
  `status --mcp-connect` on `rc/next` ([#595](https://github.com/tedeuxx/mhw/issues/595)).
- **Runtime checks move into native carriers**: fixed-pattern checks run from an installed script by
  Claude Code's own hooks on macOS and Linux ([#588](https://github.com/tedeuxx/mhw/issues/588)), third-party terms
  judged by the model instead of term lists, through the brief and, ~~on Claude Code on macOS and Linux, a
  prompt hook~~ ([#589](https://github.com/tedeuxx/mhw/issues/589); since [#733](https://github.com/tedeuxx/mhw/issues/733)
  the model hook is retired and, on Claude Code on macOS and Linux, the fixed-pattern check blocks the terms
  the owner lists by hand in `MHW_BLOCK_TERMS`), and the
  paste wrapper, `mhw hook prompt` and `mhw scan` removed ([#590](https://github.com/tedeuxx/mhw/issues/590),
  [#600](https://github.com/tedeuxx/mhw/issues/600)).
- **The working method** on `rc/next` carries ~~8 agents, 24 skills~~ 6 agents, 20 skills (the content lane moved to project level, [#577](https://github.com/tedeuxx/mhw/issues/577)) and ~~9~~ ~~10~~ ~~11~~ 12 commands (`/welcome`, the first-run tour, [#432](https://github.com/tedeuxx/mhw/issues/432); `/session-lessons`, the session self-analysis, [#441](https://github.com/tedeuxx/mhw/issues/441); `/cleanup`, merged worktrees and branches, [#435](https://github.com/tedeuxx/mhw/issues/435), and since [#436](https://github.com/tedeuxx/mhw/issues/436) regenerable tool caches, unused container images and old backups, the backups held rather than deleted).
- **Delivery moves to the forge**: the merge route on GitHub rulesets and a skill
  ([#591](https://github.com/tedeuxx/mhw/issues/591)), and the delivery gates as a reusable GitHub
  Action a project references ([#592](https://github.com/tedeuxx/mhw/issues/592)).
- **Codex and Kiro are retired**: install writes nothing for them and cleans up after earlier releases
  ([#756](https://github.com/tedeuxx/mhw/issues/756)).
- **Windows means WSL or Git Bash**: the native Windows installer, `mhw install-windows`, is removed and
  Windows runs the same commands as macOS and Linux; under Git Bash no fixed-pattern hook is registered
  ([#606](https://github.com/tedeuxx/mhw/issues/606), [ADR-0055](docs/adr/0055-windows-through-wsl-or-git-bash.md)).
- **A major only for a break of the public interface** (the CLI and the overlay schema): the
  [ADR-0002](docs/adr/0002-automatic-semver-cut-policy.md) amendment the owner ratified on 2026-11-23.
- **Claude Code cloud sessions**, set up by mhw itself
  ([cloud requirements](docs/mhw-product-requirements-document-cloud-environments.md),
  [#580](https://github.com/tedeuxx/mhw/issues/580) to [#582](https://github.com/tedeuxx/mhw/issues/582)).
  ~~The environment's setup script is the one install line, documented in the
  [cloud environment runbook](docs/runbooks/cloud-environment.md) with its canary
  ([#581](https://github.com/tedeuxx/mhw/issues/581)); written, not yet run in a cloud VM.~~ *(Amended
  2026-12-21, [#711](https://github.com/tedeuxx/mhw/issues/711):)* The environment's setup script, in the
  [cloud environment runbook](docs/runbooks/cloud-environment.md) with its canary (#581), installs
  Node.js 26 and links `node` and `mhw` onto the session PATH, then runs the one install line. The install
  line ran in the `Code` environment on v11.1.0, v11.2.0 and v11.4.0 (installed, recorded from fresh
  sessions on [#680](https://github.com/tedeuxx/mhw/issues/680) and #711). The block as written here is
  not in the environment yet; it ran once in a throwaway Ubuntu container and once in a cloud VM, with
  throwaway directories.

The per-control record, per agent harness, operating system and evidence level, is
[Current state](#current-state) below.

## How it is layered

```mermaid
block-beta
  columns 1
  L5["Local: one clone's adjustments, untracked · machine user"]
  L4["Project: settings, AGENTS.md, CI workflows · project contributors"]
  L3["Baseline: rules, skills, method, reusable delivery gates · mhw release"]
  L2["Policy floor: deny floor, prompt check · administrator only"]
  L1["Built-in defaults: Claude Code · vendor"]
  classDef admin fill:#F9D8C4,stroke:#D55E00,stroke-width:2px,color:#1d2228
  classDef project fill:#CDEDE2,stroke:#009E73,stroke-width:2px,color:#1d2228
  classDef user fill:#CFE3F2,stroke:#0072B2,stroke-width:2px,color:#1d2228
  classDef vendor fill:#E3E5E8,stroke:#6b7178,stroke-width:2px,color:#1d2228,stroke-dasharray:5 4
  class L5 user
  class L4 project
  class L3 user
  class L2 admin
  class L1 vendor
```

*Read bottom-up. Grey dashed: vendor. Orange: administrator only. Blue: the owner or machine user
(the baseline changes only by an mhw release). Green: project contributors. The admin layer exists on
macOS and Linux only. The deny floor is also installed at user level. The prompt check (macOS and Linux;
none on Windows outside WSL) is in the admin layer when there is one and at user level
otherwise. With `--no-admin`, and on Windows outside WSL, no
control has an administrator-only copy.*

With the admin layer (macOS and Linux), the floor sits in Claude Code's managed layer: changing it needs `sudo`, and `sudo` is denied
to agents. Hard locks are kept for irreversible or third-party harm only; everything else is taught
through instructions and native settings. The reasons are in the
[CLI native baseline requirements](docs/mhw-product-requirements-document-cli-native-baseline.md),
sections 1 to 3, and the mission and rules for agents working here in [`AGENTS.md`](AGENTS.md).

## Workflow

```mermaid
flowchart LR
  W1["Idea"] --> W2["Requirements document"] --> W3["Issues"] --> W4["Build, gate, merge into rc/next"] --> W5{"Release candidate risk"}
  W5 -- low --> W7["quality-assurance merges into main"]
  W5 -- high --> W8["The owner's go: a cited comment, or his merge"] --> W7
  W7 --> W6["Install and canary"]
  classDef owner fill:#CFE3F2,stroke:#0072B2,stroke-width:2px,color:#1d2228
  classDef agents fill:#CDEDE2,stroke:#009E73,stroke-width:2px,color:#1d2228
  class W1,W2,W3,W8,W6 owner
  class W4,W5,W7 agents
```

*Read left to right. Blue: the owner decides or acts. Green: the agents build, gate and merge each slice into `rc/next`, and `quality-assurance` merges the release candidate `rc/next` → `main` too (#699, PRD revision 5, decisions 2, 3 and 6). ~~The release candidate waits for the owner's explicit go~~ Only a high-risk candidate (`semver:major`, or a change to the deny floor, the hooks, the global brief, the admin installer or the merge route, computed by `node .github/scripts/release-risk.js`) waits for his go: ~~cited by URL~~ his own comment, cited by URL, or, since #737, his own merge while the gate's newest verdict at its head is `APPROVE-PENDING-HUMAN`, with no comment and no re-verdict. The install and canary after a release are his.*

## Current state

The single record of what each control reaches, per agent harness surface and operating system, at
its real evidence level. It replaces the amendment log that `AGENTS.md` used to carry (Issue
[#65](https://github.com/tedeuxx/mhw/issues/65)); that log
stays in the git history.

**Two claims per row, never mixed.** The agent harness columns describe **this source** (the
`rc/next` release candidate, before its next release tag). The last column describes **the owner's reference
machine** (macOS), from the last recorded install, and is not re-measured unless it says so.
~~The reference machine currently has **mixed layers** (observed 2026-10-18): the user layer is
installed from this release candidate at `086a74aa1b2c960012e1ecb4b80981ca04ca8501`, while the admin
layer remains at v5.8.0 (`8c4cec8a6aebfa2376e3333ef78ecdf543f480b0`).~~ *Re-observed 2026-12-05*
with `./mhw status --summary`, run by the main session on the reference machine: workstation v10.1.0
(`bfe73ad`); the managed and the user layer both *installed*; the deny floor **not locked**, because
no layer is complete; 83 targets drift; next step `./mhw install`. That is the *installed* level, as
`mhw status` reports it; which targets drift is not itemised there, and loading and enforcement were
not canaried. This snapshot supersedes older blanket `not installed` wording in individual rows for
user-layer artifacts, while those rows retain the last control-specific load/enforcement measurement.

**The Codex and Kiro columns are history since [#756](https://github.com/tedeuxx/mhw/issues/756).** They
record what earlier releases wrote and measured, and hold for a machine still on one of them. From #756 on,
every cell in those two columns reads *not written*: install creates no file for either, and removes what an
earlier release left. The renderers that wrote those files are still in the source, unused by install, until
the second pull request of #756 deletes them.

| Word | Meaning |
| --- | --- |
| *written* | in the source and covered by the CI suites (Ubuntu and macOS; ~~Windows where `mhw install-windows` is named, `install.ps1` until [#497](https://github.com/tedeuxx/mhw/issues/497)~~ Windows under Git Bash where the windows job is named, since [#606](https://github.com/tedeuxx/mhw/issues/606); WSL is Linux, and the Ubuntu runners stand in for it) |
| *probed* | installed into a throwaway home on the named version and observed there: *loaded* (the agent harness lists or shows it) or *enforced* (it refused or cleaned on a synthetic input). Never on the owner's machine |
| *documented* | vendor documentation only; not exercised |
| *none* | the agent harness has no carrier for it; the gap is stated, not filled by a hook |
| *installed*, *loaded*, *enforced* | in the last column only: measured on the reference machine |

| Control | Claude Code (CLI) | Codex (CLI) | Kiro (CLI, IDE) | Claude and ChatGPT desktop | OS | Reference machine (last recorded) |
| --- | --- | --- | --- | --- | --- | --- |
| Global brief, with the version key, runtime summary and session goal anchor ([ADR-0010](docs/adr/0010-global-brief-rendered-to-each-harness.md)) | written; loaded, probed (2.1.286) | written; loaded, probed (0.160.0): the goal anchor is in the model-visible prompt | written; documented | pasted by hand; instruction only | macOS, Linux, Windows | an earlier brief *installed*, *loaded* in Claude Code and Codex (2026-10-01). *Amended 2026-12-05:* the user layer, which carries the brief, is *installed* from v10.1.0 per `mhw status`, with 83 targets drifting (not itemised, so whether the brief is one is not read); *loaded* not re-measured. The RC sections are not installed. An instruction, never *enforced* |
| Ten commandments, at the top of the global brief ([#77](https://github.com/tedeuxx/mhw/issues/77)) | written and tested; instruction only | same | same | pasted by hand | macOS, Linux, Windows | ~~not installed~~ *amended 2026-12-05:* the v10.1.0 brief carries them, and the user layer is *installed* from v10.1.0 per `mhw status`, with 83 targets drifting (not itemised); *loaded* not measured. Installing a newer release is the owner's act, in a fresh session. An instruction, never *enforced* |
| Post-install verification, ~~`mhw verify`~~ `mhw check --verify` since [#596](https://github.com/tedeuxx/mhw/issues/596) ([#429](https://github.com/tedeuxx/mhw/issues/429), PRD [section 1.2](docs/mhw-product-requirements-document-blueprint-import-concepts.md#12-post-install-verification)) | the installed prompt hook command run on a test credential and a clean prompt (*installed*; its loading in a session is a MANUAL step); brief and deny floor are MANUAL steps | the same for the hook; the brief (`codex debug prompt-input` on a byte copy in a throwaway CODEX_HOME) and the deny floor (`codex execpolicy check` on the installed rules file, calibrated against an empty one) measured to *loaded* | the installed hook command run as for the others; brief and deny floor are MANUAL steps | not reached | macOS, Linux; Windows under Git Bash in the windows CI job, where only its one `prompt hooks` line (the prompt-hook items do not apply there) is asserted and the other items are printed, not asserted (#606, #596) | written and tested: CI runs it against a stand-in codex in a throwaway HOME, asserts HOME unchanged and that without codex nothing rises to *loaded*. Run once on the reference machine from the branch (codex-cli 0.163.0): both Codex items *loaded*; that machine runs an earlier release, so its user layer differs and its hook checks fail. Not installed |
| ADR-0015 lock 1: the material-advancement refusal and its uncertainty rule, quoted from the ADR into the global brief ([ADR-0015](docs/adr/0015-master-of-first-principles-ethical-locks-on-own-aims.md), [#243](https://github.com/tedeuxx/mhw/issues/243)) | written and tested; instruction only | same | same | pasted by hand | macOS, Linux; Windows rendering only (`mhw install-windows`, CI; ~~`install.ps1`~~ until #497), the lock assertion not run there | not installed: installing is the owner's act, in a fresh session. An instruction, never *enforced*; the deployment evidence it points at has no carrier yet (#244 to #247) |
| ADR-0015 lock 2: the versioned project-policy contract, a JSON Schema with a valid and an invalid example ([docs/project-policy-contract.md](docs/project-policy-contract.md), [#244](https://github.com/tedeuxx/mhw/issues/244)) | none: meant for a project's CI/CD, not an agent harness carrier | same | same | same | macOS, Linux, Windows (the suite runs on all three in CI) | written and tested. The validator, the delivery gates Action's `contract` gate since #592, validates a copy (#245, next row) and a reference CI/CD calls it (#246); no project declares the contract, so no project's CI/CD carries the evidence. Never *installed*, *loaded* or *enforced* in any repository |
| ADR-0015 lock 3: ~~`mhw policy check`~~ the `contract` gate of the delivery gates Action since [#592](https://github.com/tedeuxx/mhw/issues/592), the fail-closed validator of the project-policy contract ([docs/project-policy-contract.md](docs/project-policy-contract.md), [#245](https://github.com/tedeuxx/mhw/issues/245)) | none: a command a project's CI/CD is meant to run, not an agent harness carrier | same | same | same | macOS, Linux, Windows (Node since [#498](https://github.com/tedeuxx/mhw/issues/498); the suite runs on all three in CI; no CLI command since #592) | written and tested: exit 0 only on a valid contract, 1 on missing, malformed, unknown version and each class #192 and #245 name, 2 when it cannot validate; every fail-closed branch mutation-checked against the source. Since [#523](https://github.com/tedeuxx/mhw/issues/523) it refuses a coverage threshold below 85 (it accepted 5) and blank free text, and validates the optional add-only `baseline_override` section ([ADR-0044](docs/adr/0044-documentation-and-dod-baseline-with-an-add-only-override.md), ~~proposed~~ accepted 2026-11-20). It reads the contract, never evidence or findings; `delivery_gate.py` (#246, next row) does. No project's CI/CD runs it, so never *installed*, *loaded* or *enforced* in any repository |
| Documentation baseline: ~~`mhw docs-baseline check`~~ the `docs-baseline` gate of the delivery gates Action (#592) on every pull request, and the method skill `onboard` (`mhw onboard` until [#599](https://github.com/tedeuxx/mhw/issues/599)) to validate or scaffold a repository ([ADR-0044](docs/adr/0044-documentation-and-dod-baseline-with-an-add-only-override.md), ~~proposed~~ accepted 2026-11-20; [#523](https://github.com/tedeuxx/mhw/issues/523)) | none: a CI check and a command, not an agent harness carrier. No hook | same | same | same | macOS, Linux, Windows (Node; the suite runs on all three in CI) | written and tested. The `docs-baseline` workflow runs the check on this repository's pull requests, against its own manifest `docs/documentation-baseline.json`; it proves a touched capability changed a document by more than whitespace or that the body says why not, never that the change is the right one. No other repository runs it. Not a workstation setting: nothing is installed |
| The delivery gates Action: `uses: tedeuxx/mhw/actions/delivery-gates@<ref>`, one composite GitHub Action carrying the seven ADR-0015 gates, the contract validator (as the `contract` gate) and the documentation baseline check; `mhw policy`, `mhw delivery-gate` and `mhw docs-baseline` removed ([ADR-0046](docs/adr/0046-delivery-gates-as-a-reusable-github-action.md), ~~proposed~~ accepted 2026-11-24; [#592](https://github.com/tedeuxx/mhw/issues/592)) | none: a CI step, not an agent harness carrier. No hook | same | same | same | GitHub Actions, any runner with bash (the engine's suite runs on macOS, Linux and Windows in CI) | written and tested: its engine against the S28 and S29 golden transcripts and its input mapping. This repository's `docs-baseline`, reference gate and fixture-project workflows call it at the pull request's own ref; no project calls it, and no release tag carries it yet, so the `@v11` reference is unmeasured. Never *installed* or *enforced* in any other repository |
| Delivery route: rulesets for `rc/next` and `main` in `global/github-repo-settings.json`, the review verdicts as commit statuses (`review-status` workflow) and the `scm` skill; `mhw delivery` removed ([ADR-0045](docs/adr/0045-delivery-route-on-github-rulesets-and-a-skill.md), ~~proposed~~ accepted 2026-11-24; [#591](https://github.com/tedeuxx/mhw/issues/591)) | the skill: written, instruction only | same | same | none | any (GitHub) | written and tested: the evaluator against synthetic payloads, the rulesets against their schema. **Not applied** to any repository (the owner's act); no real pull request has run the workflow. Not a workstation setting |
| ADR-0015 lock 4: the reference CI/CD at the STG/PROD boundary, a reusable gate workflow, the delivery gates Action (~~`mhw delivery-gate`~~ since [#592](https://github.com/tedeuxx/mhw/issues/592); Node since [#499](https://github.com/tedeuxx/mhw/issues/499)) and a caller template ([docs/reference-cicd.md](docs/reference-cicd.md), [#246](https://github.com/tedeuxx/mhw/issues/246)) | none: workflows and a command for a project's CI/CD, not an agent harness carrier | same | same | same | GitHub Actions, `ubuntu-latest` (the dry run); the gate suite runs on macOS, Linux and Windows in CI | written and tested; dry-run measured in mhw's CI against a synthetic fixture, deploying nothing: the validator as a required step, digest-pinned containerised evidence bound to the exact revision, installed-STG binding against a local stand-in, the low-risk path. The high-risk path and every blocking class are in the suite only, and the caller template's deployment jobs never ran. Evidence is checked for completeness and binding, not truth. No project calls it, so never *installed*, *loaded* or *enforced* in any repository |
| ADR-0015 lock 5: the recovery reference, automatic rollback by default and manual recovery only with an objective, a tested runbook and an operator: the Action's `recovery-plan` and `prod-validation` gates (`mhw delivery-gate` until #592), the caller template's recovery jobs and a runbook template ([docs/recovery-reference.md](docs/recovery-reference.md), [#247](https://github.com/tedeuxx/mhw/issues/247)) | none: a command and templates for a project's CI/CD, not an agent harness carrier | same | same | same | the recovery suite runs on macOS, Linux and Windows in CI | written and tested: both recovery paths and each blocking class, the runbook template read by the gate. No dry run reaches the recovery jobs, no rollback has run anywhere, and an operator's availability is named, never checked. No project calls it, so never *installed*, *loaded* or *enforced* in any repository |
| ADR-0015's first concrete lock as one control: the coverage report per capability, carrier, agent harness, OS and evidence level ([docs/deployment-lock-coverage.md](docs/deployment-lock-coverage.md), [#192](https://github.com/tedeuxx/mhw/issues/192)) | lock 1 only, an instruction in the user brief; the deployment half has no agent harness carrier | same | same | pasted by hand (lock 1) | as the five rows above | written and tested in its five slices; dry-run measured for lock 4 only. Lock 1 not installed on the reference machine; the deployment half adopted by no project, so the lock is *enforced* nowhere |
| mhw's own PROD test: the install canary, the regression evidence for the owner's install ([ADR-0015](docs/adr/0015-master-of-first-principles-ethical-locks-on-own-aims.md) 2026-11-08 amendment, ~~proposed~~ accepted 2026-11-18 ([ruling](https://github.com/tedeuxx/mhw/issues/24#issuecomment-6978107613)); [#452](https://github.com/tedeuxx/mhw/issues/452)) | none: a CI job, `prod-canary-installed-not-enforced` in `tests.yml`, not an agent harness carrier; it reads the rendered Claude Code carriers | same (the Codex carriers) | same (the Kiro carriers) | not reached | GitHub Actions: a clean `node:26.13.1-bookworm` container pinned by digest on `ubuntu-latest`, and a throwaway HOME on `macos-latest`; required on every PR through `delivery-ci` | written and tested: the npm package packed from the exact head as GitHub serves a tag is installed fresh and as an upgrade from the latest published tag; the canary checks the deny floor in the three user carriers and the admin layer (in a throwaway root) against `deny-floor.conf`, the installed prompt hook blocking a synthetic credential and passing a clean prompt with the wrapper marker unset, `mhw status`, `mhw check` (its required-CLI prerequisites aside, absent by construction), and uninstall restoring the owner's files. A mutation that drops one floor line from the render turns it red. Since #501 the canary is Node (`.github/scripts/prod-canary.js`) and also checks that the installed package carries no `.py`, `.sh` or `.ps1` file but those a later slice still retires; a package broken on purpose (one floor line dropped, a stray `.py` added) turned it red with 8 failures (measured once, macOS, throwaway prefix and HOME). *Installed* evidence only: no agent harness session runs, so nothing is *loaded* or *enforced* by it; the real `/Library` and `/etc` admin layer, the Keychain and live sessions stay out. It does not satisfy the full lock: no STG and no security evidence |
| Interaction standards: one question per message, a scenario line before it, labelled references, the owner's fixed words, three options, Portuguese with the owner ([ADR-0019](docs/adr/0019-paced-conversation-and-three-path-decisions.md), [ADR-0013](docs/adr/0013-hitl-escalation-calibration.md)) | written, in the brief; instruction only | same | same | pasted by hand | macOS, Linux, Windows | the earlier wording *installed*; its picker guard hook still runs until the owner reinstalls both layers |
| Deny floor, user layer ([ADR-0016](docs/adr/0016-user-level-deny-floor-rendered-per-harness.md)) | written; enforced, probed. A prefix floor; `--setting-sources project` drops it (measured) | written; enforced, probed (`execpolicy`); `--ignore-rules` skips it (help text) | written and tested ([ADR-0036](docs/adr/0036-kiro-shared-deny-floor-permissions-yaml.md)): merged into `~/.kiro/settings/permissions.yaml`, which Kiro IDE and Kiro CLI V3 read (documented); the owner's rules kept, 0600 backup. Not read by Kiro CLI 2.x, the default engine, ~~which sessions through the paste wrapper run on~~ (no paste wrapper since #590); its own carrier (`toolsSettings.deniedCommands` and `deniedPaths` in a CLI agent) is documented and not rendered. Not enforced-measured. On Windows `mhw install-windows` renders it too (~~`install.ps1`~~ until #497; CI-tested; Kiro on Windows not measured) | none | macOS, Linux, Windows | 101 rules *installed* (2026-10-01, per `install.sh --check` on that machine); not re-measured. The RC's floor is not installed: 206 Claude Code rules and 182 Codex rules with the overlay, 185 and 161 without (2026-10-10, ADR-0035; the gap is the file and glob entries Codex cannot carry), read from the `FLOOR` lines of ~~`global/install.sh --check`~~ (the installer of that date, replaced by `mhw install-user`, #503) (and `--overlay=none`) in a throwaway HOME |
| Deny floor, admin layer ([ADR-0016](docs/adr/0016-user-level-deny-floor-rendered-per-harness.md), 2026-10-05 amendment) | written; the managed carrier probed (a managed hook ran, 2.1.289); the deny itself documented | written; `requirements.toml` documented | written and tested in a throwaway root ([ADR-0036](docs/adr/0036-kiro-shared-deny-floor-permissions-yaml.md), 2026-10-11 amendment): the floor as deny rules in the root-owned `managed-settings.json`, which Kiro IDE 1.2.56 and the Kiro CLI V3 engine read as their `administration` scope (read from both bundles; not measured); the user `permissions.yaml` stays as the fallback. Kiro CLI 2.x does not read it. Not on Windows | documented for the Claude Code tab | macOS, Linux | not installed: the owner's `sudo` act ([runbook](docs/runbooks/deny-floor-admin-layer.md)) |
| Connector acts ([ADR-0073](docs/adr/0073-connector-acts-are-ruled-by-effect.md), proposed; [#755](https://github.com/tedeuxx/mhw/issues/755)): from `global/connector-acts.json`, `permissions.ask` for the listed connector tools that reach others, go public or delete (tools whose effect depends on their arguments are uncovered), and `autoMode` prose rules, read only in auto mode, for the rest and for client or employer data. Admin layer only: with `--no-admin` nothing covers them, and `mhw check` says `NOT INSTALLED` | written and tested in a throwaway root. In a cloud session (2.1.355, mock server) the ask spelling stopped a call and a `hard_deny` marker rule blocked one, both through `--settings`. The `soft_deny` text is best effort: it let the acts it names through in 4 of 4 runs. The prose rules in the managed layer, the client-data text and the real connectors are not measured | not covered | not covered | Cowork not covered; the other desktop surfaces not measured | macOS, Linux; macOS not measured | not installed |
| ~~Paste wrapper, the primary cleaner~~ **removed by [#590](https://github.com/tedeuxx/mhw/issues/590)**: nothing cleans a paste any more; the fixed-pattern check (two rows down) blocks a pasted finding on submit on Claude Code and Codex and shows a redacted copy, and Kiro CLI has no paste protection, because Kiro CLI V3 does not block on prompt submit (measured once, #588) ([ADR-0047](docs/adr/0047-third-party-terms-judged-by-the-model.md) and [ADR-0033](docs/adr/0033-paste-cleaning-wrapper-primary-hook-safety-net.md), 2026-11-24 amendments). The cells below are its record until then ([ADR-0033](docs/adr/0033-paste-cleaning-wrapper-primary-hook-safety-net.md)) | written; enforced, probed (2.1.289): a synthetic paste arrives redacted. Since [#36](https://github.com/tedeuxx/mhw/issues/36) it also replaces `phone`, `health` and `colleague-name` (~~health and colleague names also from the owner's private term lists~~ by pattern only since [#589](https://github.com/tedeuxx/mhw/issues/589): no term list). `postal-address` and `contract-value` are report-only by default: forwarded unchanged and counted in the session summary. Written and tested, not probed | written; enforced, probed (0.160.0). The same five categories: written and tested, not probed | wraps `kiro-cli`. ~~On the V3 engine it cleans **nothing**:~~ Kiro CLI 2.29.1 with `--agent-engine v3` does not enable bracketed paste, so the wrapper warns that pastes are not cleaned (observed on the reference machine, 2026-10-11; [ADR-0033](docs/adr/0033-paste-cleaning-wrapper-primary-hook-safety-net.md) amendment). *Amended 2026-11-08 ([#462](https://github.com/tedeuxx/mhw/issues/462)):* on Kiro CLI 3.1.0 (V3, kas 2.35.2) it cleaned a synthetic paste before Kiro received it, and showed no warning: **enforced, measured once** (one synthetic paste, 3.1.0) by the owner's canary ([#455](https://github.com/tedeuxx/mhw/issues/455)). Typed text is not checked. 2.x engine not measured. IDE: none | none | macOS, Linux (x64 and arm64, glibc 2.35 or later: the Linux pty binary is built by our CI from the pinned source, [ADR-0042](docs/adr/0042-node-pty-vendored-for-the-paste-wrapper.md), owner decision on [PR #521](https://github.com/tedeuxx/mhw/pull/521)); Windows *not measured* (D7) | an earlier wrapper active in the owner's shell (observed 2026-10-05); ~~the marker logic is not installed.~~ Since [#145](https://github.com/tedeuxx/mhw/issues/145) install writes the activating block into `~/.zshrc` (zsh) or `~/.bashrc` (bash, plus on macOS the login file `~/.bash_profile`) itself, with a backup, and uninstall removes exactly that block: written and tested in throwaway homes; ~~not installed~~ *amended 2026-11-08 ([#462](https://github.com/tedeuxx/mhw/issues/462)): *installed* with v10.1.0, marker logic and shell block included, and its cleaning of a Kiro CLI 3.1.0 paste measured on that machine ([#455](https://github.com/tedeuxx/mhw/issues/455))*. *Amended 2026-11-20 ([#487](https://github.com/tedeuxx/mhw/issues/487)): the wrapper is `mhw paste-wrapper` in Node, on node-pty 1.1.0, vendored with its macOS prebuilds and with Linux binaries our CI built from the pinned source; where the pty cannot load it refuses in one line (exit 126) and `mhw status` prints `PASTE FAIL`. Written and tested (live relay tests on macOS through a fake CLI); not installed on the reference machine.* *Amended 2026-11-21 ([#492](https://github.com/tedeuxx/mhw/issues/492)): the shell start-up block is written, checked and removed by `src/render/shell-rc.js` in Node (it was shell and awk in `install.sh`), with the same file choice rules and output; it runs on the node the settings merge runs, so without one no start-up file is changed. Written and tested in throwaway homes; not installed on the reference machine.* *Amended 2026-11-24 ([#590](https://github.com/tedeuxx/mhw/issues/590)): removed. `mhw paste-wrapper` is an unknown subcommand; `src/commands/paste-wrapper.js`, `src/lib/pty.js`, the vendored node-pty with its prebuilds, its shrinkwrap entries and `node-pty-linux.yml` are deleted ([ADR-0042](docs/adr/0042-node-pty-vendored-for-the-paste-wrapper.md) superseded); `mhw status` prints no PASTE line. Install writes no snippet and no start-up block, and removes those an earlier install left, keeping a 0600 backup that never overwrites an existing one. Written and tested in throwaway homes; not installed on the reference machine, which still runs the v10.1.0 wrapper until the owner installs this release.* |
| ~~Paste prompt hook, the safety net~~ `mhw hook prompt`, **removed by [#600](https://github.com/tedeuxx/mhw/issues/600)**: the fixed-pattern check (next row) is the prompt hook now, and install removes this hook's entries and its Kiro file ([ADR-0033](docs/adr/0033-paste-cleaning-wrapper-primary-hook-safety-net.md) 2026-11-23 amendment, [ADR-0025](docs/adr/0025-hook-layers-in-the-native-admin-layer.md)). The cells below are its record until then | written; enforced, probed (2.1.289): blocks without the wrapper's marker, passes with it. Since [#36](https://github.com/tedeuxx/mhw/issues/36) it also blocks on `phone`, `health` and `colleague-name`. `postal-address` and `contract-value` are report-only by default: named in a notice, and the prompt is sent. Written and tested, not probed | written; enforced, probed (0.160.0); runs only after the owner trusts it in `/hooks`. The same five categories: written and tested, not probed | Kiro CLI V3, since [#455](https://github.com/tedeuxx/mhw/issues/455): one user-level file, `~/.kiro/hooks/personal-multi-harness-workstation-configuration-paste-filter.json`, runs the same core with `--harness kiro`, which ignores the wrapper's marker ~~(on V3 the wrapper cleans nothing)~~ *(amended 2026-11-08, [#462](https://github.com/tedeuxx/mhw/issues/462): the wrapper still sets the marker on V3, and it does not check typed text)*, ~~blocks with exit 2~~ *(measured 2026-11-23, [#588](https://github.com/tedeuxx/mhw/issues/588): on kiro-cli 3.5.0 V3 exit 2 does not block; Kiro passes the message to the model as a note)* exits 2 with the redacted copy on stderr, and never writes to stdout (Kiro appends it to the model's prompt); a failure inside the check passes the prompt unchecked, silently; if the hook file outlives the installed core, `python3` exits 2 and ~~Kiro blocks every prompt~~ *(measured 2026-11-23, [#588](https://github.com/tedeuxx/mhw/issues/588): on kiro-cli 3.5.0 V3 exit 2 does not block; Kiro passes the message to the model as a note)* every prompt carries that error note until `mhw install` or `mhw uninstall` (`mhw status` names the file `modified`). Written and tested in throwaway homes; ~~every Kiro link (directory, file format, payload, exit-2 block, where the message shows) is *read from the bundle* (kas 2.35.2), **not measured**; Kiro runs no hook in an untrusted workspace~~. *Amended 2026-11-08 ([#462](https://github.com/tedeuxx/mhw/issues/462), Kiro CLI 3.1.0, kas 2.35.2):* **loaded and invoked, measured** from Kiro's log in the owner's canary; the installed hook command alone exits 2 with only the redacted copy on stderr, **measured** by a direct pipe; a payload with no `prompt` exits 0 (fail open, measured; whether Kiro shows its notice is not measured); ~~the **block inside Kiro** (the model never sees a dirty prompt, and where the message shows) is **not measured**, because the wrapper cleaned the paste first;~~ *(measured 2026-11-23, [#588](https://github.com/tedeuxx/mhw/issues/588): on kiro-cli 3.5.0 V3 exit 2 does not block; Kiro passes the message to the model as a note)*; *measured 2026-11-23 ([#588](https://github.com/tedeuxx/mhw/issues/588), kiro-cli 3.5.0, V3): a typed synthetic credential was **not** kept from the model, this hook exited 2 and Kiro passed its message to the model as a note;* an untrusted workspace opens no session (measured). 2.x engine and IDE: none (hypothesis) | none | macOS, Linux | *installed* in the admin layer (v2.1.0); *enforced* on Claude Code (2026-10-04). That copy predates the marker, so it still blocks wrapped sessions. The Kiro V3 hook file: ~~not installed; the owner measures it in a fresh session after the release-candidate install~~ *installed* with v10.1.0 and *loaded* (2026-11-08, #455); ~~its in-Kiro block path is the owner's next measurement ([canary](docs/runbooks/kiro-v3-prompt-hook-canary.md), #462)~~ *amended 2026-11-09:* ~~its in-Kiro block path is **not measured**~~ *(measured 2026-11-23, [#588](https://github.com/tedeuxx/mhw/issues/588): on kiro-cli 3.5.0 V3 exit 2 does not block; Kiro passes the message to the model as a note)*; the owner accepted the measured evidence and closed #462 on 2026-11-08 ([his comment](https://github.com/tedeuxx/mhw/issues/462#issuecomment-6728227923)); the [canary](docs/runbooks/kiro-v3-prompt-hook-canary.md) stays available as an optional run |
| Fixed-pattern check, `src/hooks/pattern-check.js` installed as a file and run by native command hooks, no `mhw` subcommand ([ADR-0033](docs/adr/0033-paste-cleaning-wrapper-primary-hook-safety-net.md) and [ADR-0035](docs/adr/0035-workstation-blueprint-reconciliation.md) decision 7, 2026-11-23 amendments, proposed; [#588](https://github.com/tedeuxx/mhw/issues/588)) | before each prompt (`UserPromptSubmit`) and before the `Bash` tool (`PreToolUse`): blocks a credential, e-mail address, card, CPF, CNPJ or phone number in the prompt, and a `git push` (`git -C DIR push` included) or `gh pr create` whose command text, body file or unpushed commits (added lines and messages) carry one; fails closed on the outbound act. Since [#725](https://github.com/tedeuxx/mhw/issues/725) it refuses a call that both creates a commit (`git commit`, `-a` and `git -C`/`-c` forms included, `merge`, `am`, `cherry-pick`, `revert`, `commit-tree`) and pushes (`git push` or `gh pr create`), and tells the agent to split it into two calls, because that commit does not exist yet when the hook reads what the push would send; it reads the command words and, for `sh -c`, `bash -lc`, `eval`, `$(...)` and backticks, a commit-then-push in the text. Not covered: `rebase`, `pull`, `stash`, `tag` and `notes`; a git alias (`git ci`); a wrapper, function or script file that commits and pushes without naming both in the command text; variable indirection (`G=git; $G commit -m x && $G push`); and a push from the owner's own terminal, which no hook sees (ADR-0035). Refused although nothing unchecked is sent, at the cost of one extra call: ~~a commit whose message quotes `git push`,~~ a `merge`, `cherry-pick` or `revert` form that creates no commit (`--ff-only`, `--abort`, `--no-commit`), and, in the text after a value-taking git option (`-C`, `-c`, `--git-dir`, `--work-tree`), a commit verb or `push` read anywhere before the next `git` word, since a quoted value is cut into words there (`git -C "a b" checkout merge && git push`). Since [#759](https://github.com/tedeuxx/mhw/issues/759) (ADR-0035, 2026-12-22 amendment, proposed) a call that only quotes a push passes when it has one small shape: plain or fully quoted words, only `cat`, `echo`, `head`, `tail`, `wc`, `ls`, `cd`, `grep`, `rg`, or `git` with `commit`, `add`, `status`, `log`, `show`, `diff` or `grep` (`git` with listed options only; `grep` and `rg` with short options other than `-z` and `-Q`), and at most one `<<'EOF'` heredoc, which ends the call. Any other call that quotes one is still read as a push (`git commit -m "$(cat <<'EOF' …)"`, `gh api … -f body="run git push"`, a script written and run in one call). A script or git hook written in one call and run by the next is not seen. A git hook, filter, signing program or shell alias configured before the call can still push, and a quoted push no longer triggers the scan there. Written and tested by calling the exported functions; not probed in a session. ~~While `mhw hook prompt` still runs (until [#600](https://github.com/tedeuxx/mhw/issues/600)) its prompt half defers to it, so one prompt yields one block message.~~ Since #600 it is the only prompt hook, in every session: the paste wrapper's marker silences nothing, and ~~the term categories it never checked are the model's (PRD section 6)~~ *(amended 2026-12-20, [#733](https://github.com/tedeuxx/mhw/issues/733), [ADR-0072](docs/adr/0072-listed-terms-matched-locally-the-model-judge-retired.md): its prompt half now also blocks the terms the owner lists by hand in `MHW_BLOCK_TERMS`, on Claude Code; other term categories stay with the agent's judgement through the brief)*. Written and tested in throwaway homes per payload shape; not probed in a session | the same, in `~/.codex/hooks.json` (PreToolUse with no matcher); runs only after the owner trusts the changed hooks in `/hooks`. Written and tested; not probed | Kiro CLI V3: its own user-level file, `~/.kiro/hooks/personal-multi-harness-workstation-configuration-pattern-check.json` (UserPromptSubmit and PreToolUse). Written and tested. **Measured once (kiro-cli 3.5.0, V3, 2026-11-23): the prompt hook's exit 2 does not block**; Kiro passes its message to the model as a note and the model answers (CLI native baseline PRD, open question 2). The PreToolUse half on Kiro is not measured. 2.x engine and IDE: none | none | macOS, Linux; not on Windows (`mhw install-windows` installs no hook) | not installed |
| Third-party term check ([ADR-0072](docs/adr/0072-listed-terms-matched-locally-the-model-judge-retired.md), ~~proposed~~ accepted, [#733](https://github.com/tedeuxx/mhw/issues/733); ~~[ADR-0047](docs/adr/0047-third-party-terms-judged-by-the-model.md)'s model judge~~, retired): employer and client terms, colleague names and health data, judged by the agent through the brief; on Claude Code also a plain list the owner writes by hand, `MHW_BLOCK_TERMS=category=term;...` (category `employer-client` or `colleague`) in the `env` of `~/.claude/settings.json`; no hashed list, no salt, no `mhw add-term` | the fixed-pattern check's prompt hook (row above) blocks a listed term, whole words, case and accents ignored, and never prints it; unset or empty blocks nothing; install never writes the list and removes the retired `prompt`-type judge entry an earlier install left: written and tested in throwaway homes; that a command hook sees the settings `env` measured once (2.1.353, print mode); interactive mode not measured. The settings `env` reaches tool subprocesses, so the list is kept out of inference by instruction only | the brief only (no carrier for the list checked) | the brief only (no carrier for the list checked) | pasted by hand (the brief) | macOS and Linux (the hook); the brief everywhere | written and tested; not installed on the reference machine. Best effort: only a listed term blocks, and the hook lets a prompt through when it cannot run |
| Pre-authorisation allow list ([ADR-0031](docs/adr/0031-pre-authorisation-allow-list-behind-the-admin-floor.md)) | written; the permission mode loaded, probed. Wide tier only behind the admin floor. Its `Edit` deny covers only the checkout that ran the installer | written; rules loaded, probed; decisions measured with `execpolicy check` | written, narrow tier; documented. Since 2026-10-11 the agent carries the 2.0 fields and the V3 `permissions` form, so Kiro CLI no longer asks to `/upgrade-agent` (read from the bundled V3 engine; not run). The IDE then loads the agent too ([ADR-0036](docs/adr/0036-kiro-shared-deny-floor-permissions-yaml.md) amendment) | none | macOS, Linux | not installed. Since [#145](https://github.com/tedeuxx/mhw/issues/145) install also removes the user-level `Bash(find:*)` and `Bash(awk:*)` (ADR-0035 decision 4; also the `Bash(x *)` and `Bash(x*)` spellings, per the Claude Code permissions documentation; the bare forms stay) from `~/.claude/settings.json`, with a backup: written and tested in throwaway homes; not installed |
| The `gh api` rule set ([ADR-0048](docs/adr/0048-the-baseline-renders-the-gh-api-rules.md), proposed; [#593](https://github.com/tedeuxx/mhw/issues/593), the owner's decisions of 2026-11-23). It replaced the milestone read route of [#242](https://github.com/tedeuxx/mhw/issues/242) (`mhw milestone read`, removed with `mhw milestone`) and the floor's eight `gh api` write entries. *Amended 2026-12-17 ([ADR-0070](docs/adr/0070-agents-may-make-the-tracker-acts-through-gh-api.md), [#682](https://github.com/tedeuxx/mhw/issues/682) (tracker acts)):* the issues and pulls endpoints are allowed like the milestones, and ~~their merge,~~ their review and DELETE sub-paths are denied for every repository. *Amended 2026-12-19 ([ADR-0070](docs/adr/0070-agents-may-make-the-tracker-acts-through-gh-api.md)'s ratified amendment, [#699](https://github.com/tedeuxx/mhw/issues/699)):* the merge sub-path deny is removed, so `gh api repos/<owner>/<repo>/pulls/<n>/merge -X PUT` in a named repository is allowed on Claude Code, for `quality-assurance` to merge from a cloud session; Kiro and Codex still ask | written and tested in throwaway homes against a model of the matcher; ~~not measured in a session~~ *measured* in Claude Code 2.1.337 sessions by the PR #618 lens and gate ([verdicts](https://github.com/tedeuxx/mhw/pull/618#issuecomment-7436475279), read from `permission_denials`): in every tier, ~~`Bash(gh api repos/*/milestones*)`~~ `Bash(gh api repos/<owner>/<repo>/milestones*)` allowed for each repository `overlay/gh-api.conf` names (the milestone calls, endpoint first; none named, none allowed; PR #618 finding P1) and the 16 method-first write spellings denied; install removes the owner's hand-kept `Bash(gh api:*)` deny with a 0600 backup it never overwrites, and uninstall restores it. beside it, ~~`Bash(gh api *--hostname*)`~~ `Bash(gh api *hostname*)` (widened 2026-12-17, PR #684 lens, K1c: a shell glob `[-]-hostname` ran past the narrower one on Claude Code 2.1.352) and `Bash(gh api *..*)` are denied (another host, a literal `..` path traversal; PR #618 lens). Residual: ~~the allow's wildcard also admits a write whose text carries `/milestones`~~ ~~a `milestones/../..` path traversal under a named repository, not measured~~ a host set outside the command (`GH_HOST`) is not seen; `-F description=@<file>` publishes any readable local file into a milestone of the named repositories with no prompt (ADR-0048); the percent-encoded traversal `milestones/%2e%2e/%2e%2e` passes the permission layer (measured: a `-X DELETE` of it ran under the gate's probe; a read-only GET returned 404 at the forge, per the lens); an endpoint-first write to another endpoint is asked. *Amended 2026-12-17 (ADR-0070; written and tested against the model, not measured in a session):* `Bash(gh api repos/<owner>/<repo>/issues*)` and `…/pulls*` allowed per overlay repository beside the milestones, and denied for any repository `Bash(gh api repos/*/pulls/*/merge*)`, `Bash(gh api repos/*/pulls/*/reviews*)`, `Bash(gh api repos/*/issues*DELETE*)` and `Bash(gh api repos/*/pulls*DELETE*)` (a `DELETE` anywhere after the endpoint, so a field value holding it is refused too); residuals, not measured: a method in another case (`-X delete`), a merge path in another case or percent-encoded is allowed by the issues/pulls allow, and `-F body=@<file>` publishes a local file into an Issue or a pull request with no prompt; a flag bash expands from a glob that drops the word (`[-]XPUT`, `--host*`) is not caught by any text deny (K1c), nor is a glob in the path (`pulls/1/merg?`, `[m]erge`, `review?`, and `.?` against the `..` bound, the last not measured), so the merge and review denies hold against the plain spelling, not a deliberate evasion (K1d, measured on 2.1.352 with a stub gh; declared on the owner's ruling) | written; the 16 spellings `forbidden`, measured with `codex execpolicy check` (0.163.0) on the rendered file; no milestone allow (a token is exact), so the milestone calls are left to the sandbox and approval policy; *since ADR-0070* no issues or pulls allow and no sub-path deny either, so there a merge or a review spelled endpoint first is asked, not refused | written, modelled: the agent's CLI 2.x pattern and V3 match list allow the milestone calls of the overlay's repositories (the 2.x pattern anchors that path and a number and admits no `..` or `--h…` token; the V3 rule excludes both); no deny, so a write is asked. *Since ADR-0070* less is rendered for issues and pulls, so that no allow admits a merge, a review or a DELETE: the CLI 2.x patterns name only the tracker acts' paths (`issues[/<n>[/comments]]`, `issues/comments/<n>`, `pulls[/<n>]`) and the methods GET, POST and PATCH as exact pairs; ~~the V3 rule admits only an option-free call (a read) and excludes the four sub-paths~~ the V3 rule carries no tracker allow (K1c: its `*` admitted a glob bash expands into a flag), so every issues and pulls call is asked on V3; every 2.x tail, milestones included, ~~also refuses `'`, `"` and `\`, and every whitespace but the plain space and every control character~~ is built from a positive character class, letters, digits and `_ @ = , : / + % . -`, with the plain space as the only separator (bash strips quotes, splits on TAB and expands globs before gh reads its argv; PR #684 lens, K1, K1b and K1c; held against the raw string only, as modelled; whether Kiro matches the raw string or the argv is not measured) | none | macOS, Linux (Windows renders no allow list) | not installed |
| Working method: ~~8~~ 6 agents, ~~19~~ ~~24~~ 20 skills, ~~8~~ ~~9~~ ~~10~~ ~~11~~ 12 commands (the content lane is project-level since [#577](https://github.com/tedeuxx/mhw/issues/577)) ([ADR-0032](docs/adr/0032-this-repository-is-the-single-source-of-the-working-method.md)) | written; loaded, probed (2.1.289), each agent's tool list applied | written; skills loaded, probed (0.160.0), commands kept out of implicit use; agents documented, with no tool list | written; documented (agents and skills; commands as skills) | Claude Code tab documented; otherwise none | macOS, Linux, Windows (`mhw install --method`, which runs `mhw install-windows --method`, CI; ~~`install.ps1 -Method`~~ until #497) | not installed: the plugin is still the running copy until #130 removes it (#63). ~~Since #130, `--method` also retires the plugin at user scope (Claude Code settings, install records and marketplace; Codex `config.toml`), with a 0600 backup that uninstall restores from; project scopes are reported, not touched. Written and tested in throwaway homes; not run on the reference machine;~~ *Removed in v7 ([#206](https://github.com/tedeuxx/mhw/issues/206)):* install no longer edits the plugin, and uninstall no longer restores one; a plugin still enabled is named by `mhw status` and disabled with the agent harness's own command. The owner's steps are in the [cutover runbook](docs/runbooks/method-cutover.md) |
| Method backlog sync: an mhw Issue labelled `method` mirrored as an adapted twin Issue in `tadeumendonca-skills` ([#62](https://github.com/tedeuxx/mhw/issues/62), [ADR-0032](docs/adr/0032-this-repository-is-the-single-source-of-the-working-method.md) 2026-10-12 amendment) | not an agent harness control: a CI workflow running `anthropics/claude-code-action` | | | | any (CI) | written and tested (the workflow's structure and its sync script, against a stub `gh`). **Works end to end on `main`, measured** (canary 4, 2026-10-12, v5.5.3): run 38324740491 created the twin tadeumendonca-skills#564 and linked it, run 38324871241 closed it, `verify` passed both times. Before that it failed three times before any write to tadeumendonca-skills: run 38269161317 (bubblewrap missing; fixed by [#163](https://github.com/tedeuxx/mhw/pull/163), its isolation then worked on the runner), run 38294048591 (most likely the env scrub dropping the token names: measured on Claude Code 2.1.296 on macOS, inferred on the runner; fixed by [#165](https://github.com/tedeuxx/mhw/pull/165), the inputs then reached the script) and run 38307434605 (the Write tool denied the body file, observed; the cause, a `Write(path)` rule that file permission checks ignore, measured on Claude Code 2.1.296 on macOS, inferred on the runner). The fix ([#167](https://github.com/tedeuxx/mhw/pull/167)) is what canary 4 ran ([runbook](docs/runbooks/method-issue-sync.md)). The secrets are stored (2026-10-12); it runs only from `main`. Without its secrets it skips with a notice |
| Session-start model and effort, pinned by ID ([ADR-0035](docs/adr/0035-workstation-blueprint-reconciliation.md) slice B, [ADR-0007](docs/adr/0007-session-start-model-and-effort-defaults.md)) | written: `model`, `effortLevel` in the user settings; not checked in a new session. A workspace or environment value wins | written: `model`, `model_reasoning_effort`; not checked in a new session. A profile or `-m` wins | Kiro CLI written: `chat.defaultModel`, no effort; the model list measured (2.29.0). IDE: none | the Claude Code tab shares the user settings (documented); otherwise none | macOS, Linux | not installed. ~~The owner's own Claude Code `model` and Codex `model_reasoning_effort` are kept until he deletes them~~ Since [#145](https://github.com/tedeuxx/mhw/issues/145) install writes the pin over any value, reports old -> new, and uninstall restores the value it replaced: written and tested in throwaway homes |
| Codex descriptor-limit configuration review ([ADR-0039](docs/adr/0039-codex-managed-daemon-version-and-headroom.md), [#200](https://github.com/tedeuxx/mhw/issues/200)) | not touched | review evidence only: no permanent FD/process monitor, daemon probe, alignment check or install-time update/restart is part of `mhw`. No supported native Codex setting for the managed daemon's descriptor limit was found. No global or process limit, hook, paste wrapper or native daemon configuration is changed | not touched | none | macOS | measured 2026-10-19: Codex CLI, managed package and app-server are aligned at 0.163.0; Codex Doctor's installation, configuration and persistent app-server checks are healthy; the current session soft descriptor limit is 4096 while the launchd default is 256. These are bounded observations, not continuous monitoring or enforcement |
| Retired MCP server `aws-api` ([ADR-0035](docs/adr/0035-workstation-blueprint-reconciliation.md) decision 2, [#145](https://github.com/tedeuxx/mhw/issues/145)) | not touched | ~~written: `mhw install` removes the `aws-api` server (its table and sub-tables), as listed in `global/mcp/retired-servers.conf`, from `~/.codex/config.toml` (or `$CODEX_HOME/config.toml`); the edit is verified with tomllib and no server value is printed. The previous file is kept as `config.toml.pmhwc-mcp-backup`, owner-only (0600), which is the restore route; uninstall does not re-add the server~~ *Removed in v7 ([#206](https://github.com/tedeuxx/mhw/issues/206)):* install no longer edits the Codex configuration for it. An `aws-api` table still there is removed by hand; a `config.toml.pmhwc-mcp-backup` an earlier install left stays the restore route | not touched | none | macOS, Linux | ~~not installed. Written and tested in throwaway homes~~ the reference machine's Codex configuration carries no `aws-api` entry (the owner's read-only check on #206, 2026-10-18) |
| Browser MCP server `chrome-devtools`, ~~bounded by origin~~ with no origin bound since D8 ([ADR-0038](docs/adr/0038-chrome-devtools-mcp-at-user-scope-bounded-by-origin.md), [#174](https://github.com/tedeuxx/mhw/issues/174)) | written: since [#224](https://github.com/tedeuxx/mhw/issues/224) (written and tested, not installed) it always attaches to the owner's running Chrome (`--autoConnect`), so it drives a browser holding his logins and Chrome asks him to allow the connection in any project whose agent calls it (measured in a [live probe](https://github.com/tedeuxx/mhw/issues/224#issuecomment-6427884355) of the package on 2026-10-26: attach, one approval prompt, the allowed origin opens and a disallowed one is refused; the `Local State` write and whether the prompt repeats per connection are not measured); ~~with no declared origin it is bound to the discard port and reaches nothing useful~~. **Since [decision D8](https://github.com/tedeuxx/mhw/issues/224#issuecomment-6511323788) (2026-10-29; written and tested, not installed) there is no origin bound:** the launch passes no `--allowedUrlPattern` and reads no variable, so the agent may navigate any site in his Chrome; the owner accepted the prompt-injection risk of browsing with his logins. D8 supersedes the bound and D7. Separately, `mhw install` turns on Chrome's remote-debugging toggle (the one Local State key `devtools.remote_debugging.user-enabled`, only while Chrome is closed), and `mhw status` reports that key in a `chrome debugging` line. `mhw install` writes it into the user configuration (`~/.claude.json`) from `global/mcp/policy-servers.json`, prints old -> new, keeps `~/.claude.json.pmhwc-mcp-policy-backup` (0600); uninstall removes it. `chrome-devtools-mcp@1.8.0` through `npx --ignore-scripts`; ~~its shell reads `HARNESS_SWEEP_ORIGIN` when the server starts, else (unset, empty or not `http(s)://`) the discard port `http://127.0.0.1:9/*`. Since [#220](https://github.com/tedeuxx/mhw/issues/220#issuecomment-6509761287) (decision D7, written and tested, not installed) the value is a list of origins separated by single spaces, each passed as its own `--allowedUrlPattern`; one failing or empty element sends the whole list to the discard port. Measured on 2.1.296 in throwaway homes: a project's settings `env` reaches the server's environment but not a `${VAR}` in its arguments, so the launch-time read is what carries it.~~ (struck by D8). ~~Not loaded, not enforced: that needs a fresh session and the canary in ADR-0038~~ Canary on 2026-10-15 ([#174](https://github.com/tedeuxx/mhw/issues/174#issuecomment-6202067041), 2.1.301 in tadeumendonca-io): loaded, because the tools are listed and the server process carries the bound; enforced for the origin bound, because `product-lead` reached the declared origin and example.com was refused. The error text does not name the flag, so attributing the refusal to `--allowedUrlPattern` is inference. That canary measured the bound D8 removed; the unbounded launch is not installed and not loaded anywhere. Not measured: the persona's tool exclusions, and which of the host's servers the session owns | ~~not rendered (a declared gap)~~ ~~written and tested: since 2026-10-26 the owner's local MCP definition may extend it here ([ADR-0038](docs/adr/0038-chrome-devtools-mcp-at-user-scope-bounded-by-origin.md) amendment); not measured. D8 takes effect here only once the local definition's copy matches the policy server's command and args~~ written and tested: since [ADR-0058](docs/adr/0058-chrome-devtools-is-the-one-browser-tool.md) ([#626](https://github.com/tedeuxx/mhw/issues/626)) the policy renders it here too, in its own managed block of `config.toml`; probed: `codex mcp list` (0.163.0) reads that block beside the local one, in a throwaway home. Not installed; the canary (a page opened, its title read) is not run | ~~not rendered (a declared gap)~~ ~~written and tested, the same way; not measured. D8 takes effect here only once the local definition's copy matches the policy server's command and args~~ written and tested: since ADR-0058 the policy renders it into `~/.kiro/settings/mcp.json`; documented, not probed. Not installed; the canary is not run | ~~none~~ Claude desktop: written and tested, the same way; not measured. ChatGPT desktop: none | macOS, Linux | ~~not installed. Written and tested in throwaway homes~~ installed on the reference machine (workstation v5.7.0, per the canary); written and tested in throwaway homes |
| Outbound scan, ~~`mhw scan`~~ (removed by [#600](https://github.com/tedeuxx/mhw/issues/600) with brief rule 8; in an agent harness the fixed-pattern check's `PreToolUse` hook, row above, carries the outbound check) and the `outbound-scan` CI check, which runs the engine from `.github/scripts/outbound-scan.js` ([ADR-0035](docs/adr/0035-workstation-blueprint-reconciliation.md) decision 7, 2026-11-23 amendment) | not an agent harness control | | | | any (CI) | not installed. *Since #600 every clause below about `mhw scan` describes the script, run from a checkout or by the workflow; no installed command carries it, and `content-publishing` step 10 no longer runs it on a post.* Written and tested; ~~since [#487](https://github.com/tedeuxx/mhw/issues/487) its Keychain salt read lives in `src/lib/salt.js`, shared with the paste wrapper, with no change in what it reads or prints~~ (no salt and no `src/lib/salt.js` since [#589](https://github.com/tedeuxx/mhw/issues/589), no paste wrapper since #590); the CI job runs on every pull request; findings never block; employer and client terms are not checked on the runner; no install-time component. Since [#34](https://github.com/tedeuxx/mhw/issues/34): ~~`mhw scan --file=PATH`~~ the script's `--file=PATH` scans one text file whether or not git tracks it, inside a repository or outside one (a missing file exits 2)~~, and `content-publishing` step 10 runs it on each social post's text before posting, rewriting a finding toward the abstract, never leaving a marker~~ (step 10 no longer runs it since #600). Written and tested. Since [#36](https://github.com/tedeuxx/mhw/issues/36) it also reports `phone`, `postal-address`, `contract-value`, `health` and `colleague-name`, by category and length only, ~~with a NOTE for each private term list (health, colleague names) it cannot read~~ (no term list and no NOTE since [#589](https://github.com/tedeuxx/mhw/issues/589)); on the tracked text at `98b04f7e6632` each of the five found 0 (ADR-0035, 2026-11-01 amendment). Written and tested. Still out of reach: e-mail and other cloud connectors, text typed straight into a desktop or web app, and a post that differs from the file that was scanned |
| Skills structural check: the `skills-structural-check` CI job, `node .github/scripts/skills-structural-check.js` ([#553](https://github.com/tedeuxx/mhw/issues/553), the CI half of the owner's ruling D1 on [#531](https://github.com/tedeuxx/mhw/issues/531#issuecomment-7050884946)) | not an agent harness control | | | | any (CI) | written and tested; the job runs on every pull request into `main` or `rc/next`, and a finding turns `delivery-ci` red. It blocks a merge only once the ruleset requiring `delivery-ci` (`global/github-repo-settings.json`) is applied; that ruleset is written, not applied. Over the rendered method sources (`method/skills`, `method/commands`, `method/agents`) it proves three things and no more: the front matter loads through the renderer's own parser; every relative Markdown link outside code names a file in the checkout and every backticked `/name` names a method skill or command, unless declared with its reason in `.github/skills-structural-allowance.json` (a stale entry is red; 8 links into plugin-era decision records and 14 names of harness built-ins, the site project and retired commands are declared); and the in-memory render carries every source into each carrier with its name, description and body (a skill's and an agent's body unchanged; a command's with its harness token substituted per carrier, after the owner-typed preface in Codex and Kiro), with every column-0 merge-authority projection block equal to the contract. A link target outside the repository is refused, never declared. Not proven besides: a link resolves in this checkout, not from an installed carrier; a target containing a parenthesis or a space is not read; a declared `/name` is exempt in every source. Each arm turns red under a mutation in `test/ci/skills-structural-check.test.js`. Deterministic: no model call, no secret, no network beyond the checkout. It does not prove that a skill triggers, helps or is followed: that is the model-graded eval, run locally by the owner before the release candidate and informative (D1; recorded in [ADR-0062](docs/adr/0062-the-model-graded-skills-eval-runs-locally-before-the-release-candidate.md), proposed, and named in `workspace/README.md`'s release-candidate route as an instruction nothing enforces; no eval suite exists yet). A link resolves by existence, not by meaning |
| Claude Code's own validation: the `native-validation` CI job, `node .github/scripts/native-validation.js` ([ADR-0075](docs/adr/0075-claude-codes-changelog-and-validator-are-followed-at-their-latest.md), proposed; [#758](https://github.com/tedeuxx/mhw/issues/758)) | not an agent harness control | | | | any (CI) | written and tested, and run on a GitHub runner (Linux). On every pull request it installs the latest Claude Code and runs `claude plugin validate --strict` over the method's skills, agents and commands; `delivery-ci` needs it. It refuses broken YAML and a missing description. It does **not** refuse an unknown field, or a tool, model or preloaded skill that does not exist; each run prints both lists. When the latest version refuses what the recorded one accepts, the message says so |
| Changelog review: the weekly `changelog-review` workflow, `node .github/scripts/changelog-review.js` ([ADR-0075](docs/adr/0075-claude-codes-changelog-and-validator-are-followed-at-their-latest.md), proposed; [#758](https://github.com/tedeuxx/mhw/issues/758)) | not an agent harness control | | | | any (CI) | written and tested against a stand-in for GitHub; never run on a schedule, which works only from the default branch. It lists, in one Issue, the changelog entries newer than the version in `.github/changelog-review.json` that name a configuration element, for a person to close as *adopt*, *migrate* or *nothing to do*. Versions before 2.1.355 were not reviewed |
| Workspace `ANTHROPIC_BASE_URL` redirect check, in `mhw status --project` and ~~`mhw scan`~~ the outbound scan script (#600) ([ADR-0003](docs/adr/0003-distribution-requirements-access-modes.md) h1, [#27](https://github.com/tedeuxx/mhw/issues/27)) | written and tested: names an `env.ANTHROPIC_BASE_URL` in a workspace's `.claude/settings.json` or `.claude/settings.local.json` as `file:line` and the category `anthropic-base-url`, never the value; a check you run, not *enforced*: no exit code changes and nothing blocks a session | not covered: Codex has no such workspace setting checked here | not covered | none | macOS, Linux (~~`mhw scan`~~ the outbound scan script and `mhw status --project`; on Windows `mhw status` is `install-windows --check`, which does not run it) | not installed |
| Provenance stamp ([ADR-0029](docs/adr/0029-provenance-stamp-in-every-installed-file.md)) | written; stamped files loaded, probed | written; loaded, probed | written; documented | none | macOS, Linux, Windows (CI) | not installed. A record, not a protection |
| `./mhw` (formerly `./workstation`), version key, `status` and `check` ([ADR-0030](docs/adr/0030-version-key-and-one-entry-point.md)) | written; the version-key instruction in the loaded brief, probed | written; in the model-visible prompt, probed | written; documented | none | macOS, Linux | not run. A report, never a block. Since [#38](https://github.com/tedeuxx/mhw/issues/38) the runtime summary (`status --summary`) names user- and admin-layer `--check` drift on its `protections` line, by category only, with `mhw install` as the next step: written and tested, not installed. Since [#453](https://github.com/tedeuxx/mhw/issues/453) a target whose content matches but carries another source's stamp is its own `stamp: N target(s) from <stamp>` clause, never counted as `drift:`, and the `workstation` line names the source it compared with (`package <release> @ <commit>` or `checkout <release> @ <commit>`): written and tested, not installed. Windows has no `status --summary` (read from `bin/mhw.js`, which maps `status` to ~~`install.ps1 -Check`~~ `mhw install-windows --check` (#497) and refuses `--summary`; not run on Windows), so this change does not reach it |
| npm install from GitHub by tag, `mhw` command ~~and its `postinstall`~~ (no postinstall since [#584](https://github.com/tedeuxx/mhw/issues/584)), and the one install command `npx -y github:tedeuxx/mhw install` ([ADR-0034](docs/adr/0034-npm-distribution-from-github-by-tag.md)) | not an agent harness control | | | | macOS, Linux, Windows (CI) | written. Probed in throwaway prefixes and HOMEs from GitHub at the branch head (npm 11.13.0, macOS): the postinstall installed the stamped user layer and printed the sudo line; upgrade from v4.1.0, a local install and `npm uninstall -g` measured; not installed on the reference machine. Since [#113](https://github.com/tedeuxx/mhw/issues/113) the postinstall installs nothing and `mhw install` is the one door (RETURN, the password once, next steps): tested in throwaway prefixes, HOMEs and admin roots, and in a pty; the real `sudo` prompt is not exercised by any test. Since [#584](https://github.com/tedeuxx/mhw/issues/584) `npx -y github:tedeuxx/mhw install` is the one command (macOS and Linux): one confirmation, `npm install -g` of the copy npx ran, then the installed `mhw install --yes`; tested with the real npm and npx offline in throwaway prefixes and HOMEs, and probed once from GitHub at the branch head (npm 11.13.0, Node 25.9.0, below the `engines` floor of 26, which npm only warned about; macOS; throwaway prefix, HOME and admin root; no terminal, so with `--yes`): `mhw` on PATH as a real package directory, `Installation successful!`, no installed file naming npx's cache, and `mhw check` exit 0 with that cache moved away. A terminal's RETURN and the real `sudo` prompt were not exercised by the probe; a failure can still leave a partial install, which the next `mhw install` in a terminal offers to roll back (#551, written and tested, not installed); the install steps' file writes are recorded in a write journal (#550) |
| `mhw install` detects the machine it runs on, with no option ([ADR-0051](docs/adr/0051-install-detects-the-machine-it-runs-on.md), [#580](https://github.com/tedeuxx/mhw/issues/580)): the agent harnesses present, root, a Claude Code cloud VM (`CLAUDE_CODE_REMOTE=true`) | always configured | its user-layer files skipped when neither `codex` is on PATH nor its home (`CODEX_HOME`, else `~/.codex`) is a directory | its user-layer files skipped when neither `kiro-cli` nor `kiro` is on PATH nor `~/.kiro` is a directory | not reached | macOS, Linux (CI); not on Windows (`mhw install-windows` is unchanged) | written and tested in throwaway HOMEs and admin roots (`test/install/environment.test.js`): a cloud VM with neither harness gets the brief, the user and managed Claude Code layers and no Codex, Kiro or shell start-up file, exit 0, and `mhw status` names the cloud runtime; a harness installed later is named MISSING by `mhw install-user --check`. As root the managed layer is applied with no `sudo`: ~~tested only as unit cases, never run as root~~ tested as unit cases, and run as root in a cloud VM (#582, #711). The managed layer still writes the Codex and Kiro admin documents. ~~Not run in a cloud VM~~ Installed in fresh cloud sessions (#680, #711); not installed on the reference machine |
| Prerequisites check, check-only ([#89](https://github.com/tedeuxx/mhw/issues/89)) | not an agent harness control | | | | macOS, Linux | written and tested with fake tools; one read-only run of `gh auth status` and the merge-settings check. Applies nothing |
| GitHub repository standard: merge commits only, no squash ([#82](https://github.com/tedeuxx/mhw/issues/82)) | not an agent harness control | | | | any | ~~written and tested against a stub; `--apply` is the owner's act~~ *Since [#206](https://github.com/tedeuxx/mhw/issues/206):* `mhw check` reads it with `gh repo view --json mergeCommitAllowed,squashMergeAllowed,rebaseMergeAllowed` (written and tested against a stub gh); applying it is the owner's `gh repo edit OWNER/REPO --enable-merge-commit --enable-squash-merge=false --enable-rebase-merge=false` |
| MCP active set: servers outside the local definition turned off ([ADR-0041](docs/adr/0041-mcp-active-set-native-switch-off-per-harness.md), [#219](https://github.com/tedeuxx/mhw/issues/219)) | written: once the local definition declares `active_set`, `mhw install` appends a `deniedMcpServers` entry to `~/.claude/settings.json` for each server outside it: `serverName` for a `~/.claude.json` server and for a claude.ai connector declared `off`, `serverUrl` or `serverCommand` for a plugin server (installed and synced plugins). The switch is documented, not probed. A plugin server whose launch line carries `${...}`, or whose command or URL host equals a server kept on, is reported, not denied (a deny would block the kept one too); connectors are declared by hand and cannot be read locally; `mhw mcp render --active --mode=check` names each connector declared `off` and whether its entry is written ([ADR-0059](docs/adr/0059-a-local-mcp-server-over-a-claude-ai-connector-where-it-covers.md), [#627](https://github.com/tedeuxx/mhw/issues/627): a local server stays where it covers a capability, a connector is off only there) | written: `enabled = false` on the server's table in `config.toml`, verified with tomllib; probed (0.163.0): `codex mcp list` shows it disabled | written: `"disabled": true` in `~/.kiro/settings/mcp.json`; documented, not probed (the CLI needs a login) | Claude desktop: report only, no per-server switch | macOS, Linux | not installed. Written and tested in throwaway homes: undeclared turns nothing off; uninstall turns back on only what install turned off (Codex byte for byte); exempt: `node_repl`, ~~`claude-in-chrome`~~ (since [ADR-0058](docs/adr/0058-chrome-devtools-is-the-one-browser-tool.md), [#626](https://github.com/tedeuxx/mhw/issues/626): the browser tools other than `chrome-devtools` are withdrawn, so under a declared set `claude-in-chrome` is denied in Claude Code whether or not a file names it, `computer-use` and `claude-in-chrome` are turned off wherever Codex or Kiro configures them, and a declared set that names either still validates (the name is left out with a `REPORT` line, the rest renders); documented, not probed in a signed-in session); `mhw status` names what is on outside the set and what is missing, by name and count, and says `not read` for an agent harness it could not read; ~~`mhw status --mcp-connect`~~ `mhw mcp check` (since v11, #595; opt-in, never in the status view) starts each set member as each agent harness has it and prints name and result (`ok`, `needs login`, `fail: ...`), never stderr or a body; written and tested against synthetic stubs, not run on the reference machine |
| MCP definition ([ADR-0017](docs/adr/0017-single-source-mcp-with-secret-indirection.md)) | written | written | written | written (Claude desktop) | macOS | not run. Not part of the main line |
| Site analytics read server `analytics-read`, a read-only credential for the `funnel-review` rite ([ADR-0064](docs/adr/0064-site-analytics-read-through-a-keychain-launched-read-only-server.md), proposed; [#443](https://github.com/tedeuxx/mhw/issues/443)) | written: `src/mcp/analytics-read.js`, one read-only tool (`run_report`) over the analytics Data API with the `analytics.readonly` scope, started by the Keychain launcher from an entry in the owner's local MCP definition; its key is the login Keychain item `mcp.google-analytics.GA_SERVICE_ACCOUNT_KEY`. Tested against a stubbed `fetch` and a synthetic key, and through the launcher with an `env:` source; the stored key is its JSON or a one-line base64 of it; a missing key stops the launch by name; a credential, definition or service failure is a `BLOCKER` line naming what failed, never a value or an upstream body. No call to Google made. A render dry run in a throwaway home showed the entry for this column with no value | written, the same entry; the dry run showed it with no value | written, the same entry; not covered by the dry run (no Kiro in the throwaway home) | written (Claude desktop), the same entry; not covered by the dry run | macOS (the Keychain); a cloud session has no route | not installed: no credential exists, the entry is not in the local definition, and the parity run against the browser has not happened |
| Container session mode ([ADR-0067](docs/adr/0067-container-session-mode-install-time-default-and-runtime-adapters.md), proposed; [#620](https://github.com/tedeuxx/mhw/issues/620), Runtime 1/5 of [#79](https://github.com/tedeuxx/mhw/issues/79)): `mhw install` records the default session mode (host or container) and the container runtime in the local overlay, `<data dir>/local-overlay/session.local.json` (`host` without a terminal), `mhw uninstall` removes it; the session launcher is an installed file, `<data dir>/session/launcher.js`, run with `node`, `--mode=host\|container`; one definition, `global/container/Containerfile`, its base pinned by digest and the three agent harnesses by version (Kiro CLI also by SHA-256), rebuilt by the launcher with `--no-cache` when more than seven days old; Podman and Docker adapters only where they diverge, any other runtime refused | written and tested; the image runs `claude --version` headless (Podman, *measured* once on the reference machine) | same (`codex --version`) | Kiro CLI only, same (`kiro-cli --version`); ~~its login in a container not measured~~ its login in a container *measured* once ([#623](https://github.com/tedeuxx/mhw/issues/623); see the login volumes row below), and Kiro CLI is supported in container mode | not reached | macOS and Linux hosts; Podman measured on macOS arm64 (5.7.1, 2026-12-11), Docker *measured (CI, ubuntu-latest, once)*: `container-image` run [48983202856](https://github.com/tedeuxx/mhw/actions/runs/48983202856), Docker 29.4.2 | written and tested; **not installed**. ~~**A container session carries no firewall layer yet** (no deny floor, brief or managed settings inside, no login volume; Runtime 2/5), and the launcher warns before it starts one.~~ The firewall layers reach it since [#621](https://github.com/tedeuxx/mhw/issues/621) (next row). The probe image is removed after the measurement |
| Firewall layers in the container ([ADR-0069](docs/adr/0069-firewall-layers-in-the-container-read-only-mount-and-a-copy-at-each-start.md), proposed; [#621](https://github.com/tedeuxx/mhw/issues/621), Runtime 2/5 of [#79](https://github.com/tedeuxx/mhw/issues/79)): the session launcher mounts each layer mhw renders read-only, the managed layer at `/etc/claude-code`, `/etc/codex` and `/etc/kiro` (on macOS from a stage under the home, because the runtime's virtual machine does not see `/Library`, *measured*), and copies the Claude Code and Codex user layer and brief into their login volumes at each start; a layer not placed is printed as a `GAP` line | written and tested; the managed path read in the image (*measured*, 2.1.341); the user layer and brief copied at each start, restored after a change (*measured*, Podman); **its deny-floor canary needs the owner's login, not measured** | written and tested; `/etc/codex/requirements.toml` read in the image (*measured*, 0.177.1); the deny floor copied at each start and evaluated in the image: `git push --force` forbidden, `git status` not (*measured*, `codex execpolicy check`, offline, not a session) | Kiro CLI only: the managed file, deny floor, allow agent and brief mounted read-only (written and tested); not read by Kiro CLI in the image, not measured; its login needs the owner | not reached | macOS and Linux hosts; Podman measured on macOS arm64 (5.7.1, 2026-12-12); Docker run by the `container-image` workflow | written and tested; **not installed**. **While a container runs, the copy in `~/.claude` and `~/.codex` is writable, so the policy there is only as strong as the agent's restraint**; the login volumes outlive the container, so each start first removes the paths each harness reads policy from (Claude Code: settings, `CLAUDE.md`, agents, skills, commands, hooks, plugins, output styles, rules; Codex: `config.toml`, `managed_config.toml`, `workstation.config.toml`, `AGENTS.md`, `AGENTS.override.md`, `hooks.json`, rules, prompts, skills), then copies the host policy (*measured*, Podman: an added rules file and `hooks.json` removed, the login kept). The login, the history and Claude Code's memory persist; the full list is in ADR-0069. The managed layer and Kiro's files are read-only (a write fails, *measured*). ~~The hooks do not run inside the container (their commands name host paths).~~ Since #621 (2026-12-13) the managed layer's hooks run there: the launcher rewrites their host `node` and bin directory to the image's and mounts the scripts read-only at `/opt/mhw/hook-bin` (*measured* in the image, Podman: the `PreToolUse` hook ran and let `git status` through; in a real Claude Code or Codex session, *not measured*, the owner's canary). A user-layer hook naming a host path still fails to start there (a `GAP` line). This route does not carry to the cloud |
| Login volumes, the ephemeral clone and open egress ([ADR-0067](docs/adr/0067-container-session-mode-install-time-default-and-runtime-adapters.md) 2026-12-12 amendment, proposed; [#622](https://github.com/tedeuxx/mhw/issues/622), Runtime 3/5 of [#79](https://github.com/tedeuxx/mhw/issues/79)): one named volume per agent harness and one for `gh` (`mhw-login-claude`, `-codex`, `-kiro`, `-gh`), each on the directory its Linux build keeps the login in, and nothing else of the home but the firewall's read-only mounts (the mount list read with `inspect`, *measured*, Podman); the repository cloned fresh into `/home/node/work` in the container's own layer, removed with it (*measured*: no clone path on the host, no container after `--stop`); a commit that is not pushed leaves nothing on the remote or the host (*measured*, a local bare remote); before a `git push`, git's pre-push hook runs the installed fixed-pattern check, mounted read-only, and refuses a synthetic credential before it reaches the remote (*measured*); at each start, Claude Code's `.claude.json` loses each project's `mcpServers`, `allowedTools` and `hasTrustDialogAccepted` and keeps the login (*measured*) | written and tested; `.credentials.json` *documented*, and `.claude.json` kept in the volume with `CLAUDE_CONFIG_DIR` (*measured* in the image); logs in once inside the container, as the Keychain is out of reach (*assumed*) | written and tested; `auth.json` *documented* | Kiro CLI only: the `auth_kv` table of `data.sqlite3` (*read from the image*); ~~a login not measured~~ the device-flow login (`kiro-cli login --use-device-flow`) and its survival in a fresh container on the volume *measured* once ([#623](https://github.com/tedeuxx/mhw/issues/623): Kiro CLI 3.10.2, macOS arm64, Podman 5.7.1, Builder ID, 2026-12-12), so the launcher starts Kiro CLI in container mode; Identity Center, Docker, the `KIRO_API_KEY` route and a Linux host not measured | not reached | macOS and Linux hosts; Podman measured on macOS arm64 (5.7.1, 2026-12-12); Docker run by the `container-image` workflow on a GitHub-hosted Linux runner | written and tested; **not installed**. **Open egress: the container uses the runtime's default network and does not guard against exfiltration**; the content controls are the installed ones, the firewall layers (Runtime 2/5) and the outbound check before `git push`. **~~Inside the container only a `git push` is checked: a command's text, and what the logged-in `gh` sends (a pull request's or Issue's title and body, a `--body-file`), are not.~~** *(Amended 2026-12-13, #621: the managed layer's hooks run there now, so a `git push` and a `gh pr create` are checked before the tool call as on the host (*measured* in the image; in a real session, *not measured*); what `gh issue create` or a comment sends is still not checked.)* An agent inside can skip the push check (`--no-verify`, another hooks path, rewriting the hook, a `node` earlier on `PATH`), as the owner can push from his own terminal. A login surviving a fresh container needs the owner's accounts: **not measured**, it is the owner check on #622. The `gh` token is in plain text in its volume (gh 2.23.0, no keyring); ADR-0017 does not cover a file an agent harness writes into its own volume. The user-scope MCP servers in Claude Code's `.claude.json` persist across containers |
| Removed from the source: restart guard, expiring switches, `/breaking-glass`, picker guard, session-type intake ([ADR-0028](docs/adr/0028-remove-restart-guard-and-expiring-switches-os-privilege-only.md)) | written: the installers delete what an earlier version wrote; `--check` reports it as `STALE` | same | none was installed | none | macOS, Linux | still *installed* until the owner reinstalls both layers in a fresh session |

Outside mechanical reach, on every row: the desktop apps' chat surfaces, Windows beyond the brief, the
deny floor, the method and the #145 install steps, files read by path, pasted images, ~~and sessions not started through the
wrapper~~ and, since [#590](https://github.com/tedeuxx/mhw/issues/590) removed the paste wrapper, any paste
before it is submitted (on Codex and Kiro, even after). Every protection that is an instruction is best effort: whether a model follows it is not
measured.

## Codex and Kiro: what the next install removes

*Written and tested* against homes written by the real v11.4.0, in throwaway directories; not run on the
reference machine and not on macOS.

`mhw install` over an earlier release removes, for both harnesses (`mhw uninstall` does the same, by the same rules):

- **your user files**: the global brief, the deny floor and allow rules, the hook files, the model pins, the
  method's agents, skills and prompts, the MCP entries mhw wrote, and mhw's own ownership records;
- **the system-wide files**: `/etc/codex/requirements.toml` and Kiro's `managed-settings.json`, under the same
  single confirmation and password as the rest of the admin layer. Their copies are in
  `/Library/Application Support/personal-multi-harness-workstation-configuration/retired-harnesses/<n>/` (Linux:
  `/etc/personal-multi-harness-workstation-configuration/retired-harnesses/<n>/`), readable only by root.

In a file you share with mhw (`config.toml`, `permissions.yaml`, `mcp.json`, `cli.json`), only the entries on mhw's
record go; your settings stay, and so does an MCP server you or Codex added inside mhw's block of `config.toml`.
Your comments stay too, with one exception: in `permissions.yaml` mhw's rules go as whole lines, and a comment you
wrote at the end of one goes with it. A key you added inside a server mhw wrote goes with that server; the output
names it. Both are in the copy. A model mhw had replaced comes back, unless you changed it since. A `CODEX_HOME` you
used at an earlier install is cleaned too, when it is inside your home; outside it, mhw names it and the command to
run. Each removed or changed user file is first copied to
`~/.local/share/personal-multi-harness-workstation-configuration/retired-harnesses/<n>/`, readable only by you; no
existing copy is overwritten.

mhw **leaves and names** a file it cannot be sure about: one edited since mhw wrote it, a symbolic link, one it
cannot parse, one it did not write, or a mhw skill or agent you copied under another name.
A skill or agent file Claude Code reaches through a link into one of these directories is Claude Code's own: this
cleanup only names it, and mhw may update or remove it with Claude Code's other files. mhw overwrites and removes the
skills and agents it installed for Claude Code, edited or not, without a copy.

**In a project**, `mhw install --project=DIR` removes what an earlier release rendered from `DIR/.mhw/method/` into
the project's own `.codex`, `.agents` and `.kiro`, by the same rules: each file is copied first to the user
directory above, never into the project, and named; one you changed stays and is named, when this machine still has
mhw's record of writing it. Without that record (an install more than 20 runs ago, or a project that came with a
clone) it goes too: its line says an edit cannot be told, and your text is in the copy. Claude Code's files in the
project are not part of this. Run it once for each such project: nothing else cleans or reports a project's files,
`mhw uninstall`, `mhw check` and `mhw status` included.

Some edits it cannot see, and they go with mhw's content. When mhw no longer has a record of what it wrote in a
file, the file goes even if you edited it, and the output names the file. A value you changed, or an `env` entry you
added, inside a server mhw wrote goes without being named, and so does a pattern you added inside one of mhw's own
system-wide deny rules. In every case your text is in the copy.

While something is left, `mhw check` and `mhw status` each print one line for your files and one for the system-wide
files, naming what is left for you. For your files the line gives the command that clears it once you have resolved
it. mhw never removes a system-wide file it left for you: the line says to delete it, or to take your content out and
install again. With `--no-admin` the system-wide files stay and are named. A run that
stops part-way is offered for rollback by the next `mhw install`, like any other.

## Install in detail

New machine: start with [Install on another workstation](docs/new-workstation.md), which previews the
controls without inheriting the reference owner's overlay.

**With npm, from GitHub** ([ADR-0034](docs/adr/0034-npm-distribution-from-github-by-tag.md),
[runbook](docs/runbooks/npm-install.md)). Nothing is published to the npm registry. You need Node.js ~~18~~ 26
or later (`engines` in `package.json`) and git, and nothing else: ~~on macOS and Linux also Python 3.9+ (still
listed as a prerequisite until S32; since [#496](https://github.com/tedeuxx/mhw/issues/496) no installer runs it,
and none runs `jq`)~~ since [#502](https://github.com/tedeuxx/mhw/issues/502) (S32 of #470) this source runs one
runtime, Node, and needs no Python, PowerShell or `jq` ([ADR-0050](docs/adr/0050-one-node-runtime.md), proposed).
That is this source; a release tag needs what its own `package.json` and README state, so v10.1.1 needs
Node.js 18 or later, and on macOS and Linux Python 3.9+ and `jq` ([Install](#install)). The package and its command are `mhw`
(multi-harness managed workstation). In this source, not yet released, one command installs it
([#584](https://github.com/tedeuxx/mhw/issues/584), macOS and Linux):

```sh
npx -y github:tedeuxx/mhw#vX.Y.Z install   # X.Y.Z: v11.0.0 or later, once released
```

Pin the release: the bare `npx -y github:tedeuxx/mhw install` takes `main`, which is v10.1.1 until v11
ships, and v10.1.1 has no npx route (it runs its own install from npx's cache and leaves no `mhw` on PATH; inferred from v10.1.1's code; not measured).
It asks once, puts `mhw` on PATH with `npm install -g` of the copy npx downloaded, then runs that
installed `mhw install --yes`: one RETURN, the password once and only when the system-wide protections
change (never with `--no-admin`), and the workstation is set up from the installed copy, never from npx's
cache. **It is not atomic:** a failure part way can leave a partial install. The next `mhw install`, in a
terminal, offers to roll it back from its backups after one `y`, and checks each restored file's content by its digest; with
`--yes` or no terminal it never rolls back and finishes the run instead
([#551](https://github.com/tedeuxx/mhw/issues/551), *written and tested*, not installed). Since
[#550](https://github.com/tedeuxx/mhw/issues/550) the file writes of `mhw install`'s steps (macOS and Linux)
are recorded as they happen in a journal under `${XDG_STATE_HOME:-~/.local/state}/personal-multi-harness-workstation-configuration/journal/` (paths and SHA-256 digests only, never content;
[ADR-0053](docs/adr/0053-install-records-every-write-in-a-journal.md)), and `mhw status` opens with an
`install run` line naming a run that stopped part-way, its journal and the command that rolls it back or finishes it
(*written and tested*, not installed). The npx route's own steps (`npm pack`, `npm install -g`) run before
the journal opens, so a failure there leaves no run file and `mhw status` names nothing; the other
exclusions are in [ADR-0053, Consequences](docs/adr/0053-install-records-every-write-in-a-journal.md#consequences). ~~On Windows, and~~ For any release up to v10.1.1, the npx
route does not apply; on Windows under Git Bash it is not measured ([#606](https://github.com/tedeuxx/mhw/issues/606)), and the CI job there runs the two steps; use the two steps:

```sh
npm install -g github:tedeuxx/mhw#vX.Y.Z   # puts the mhw command on PATH; installs nothing else
mhw install                                # sets up this workstation
```

npm installs `mhw` like any global package and ~~says one thing: run `mhw install`~~ runs no script of
mhw since #584 ([#113](https://github.com/tedeuxx/mhw/issues/113)). `mhw install` is the one door. It lists what will
change, waits for RETURN, asks for your administrator password once on macOS and Linux (only when the system-wide
protections change, and it says why), installs them and then your settings, and ends with
`Installation successful!` and numbered next steps. `--verbose` shows every file it writes; `--no-admin`
installs your settings only, with no password. Without a terminal it only says what it would do;
`--yes` skips the question, but the system-wide protections still need your password, typed for that
run (`mhw` never relies on a cached `sudo` credential). `mhw update` runs the npm update itself, then the new package's install.
`mhw install --method` also renders the working method.

- **Remove:** `mhw uninstall` **before** `npm uninstall -g mhw`. npm 11.13.0 runs no uninstall script
  (measured), so after `npm uninstall -g` alone every user-level resource stays and no `mhw` command is
  left to remove it. ~~That is macOS and Linux: on Windows there is no `mhw uninstall` (v10.1.1 and
  this source alike).~~ v10.1.1 has no `mhw uninstall` on Windows: there, `npm uninstall -g mhw` removes
  the command and the files mhw wrote stay (inferred; not measured on Windows). On `rc/next` (#606),
  under WSL or Git Bash, `mhw uninstall` removes what install wrote (CI-tested under Git Bash).
- ~~**`--ignore-scripts`** (or `ignore-scripts=true` in an npmrc): from GitHub the install **fails** and
  leaves a dangling `mhw` link, because npm's git preparation links a temporary clone that only the
  postinstall puts right (measured, npm 11.13.0). Install again without it. From a packed tarball the
  install succeeds, and `mhw install` sets up the workstation as usual.~~ *Since #584* mhw has no
  lifecycle script, so npm does not prepare the git dependency and `--ignore-scripts` changes nothing for it.
- **From v4.1.0**, whose package was named `personal-multi-harness-workstation-configuration`:
  remove the v4.1.0 package first: `npm uninstall -g personal-multi-harness-workstation-configuration`, then run the npm line and `mhw install`. ~~Otherwise npm refuses with `EEXIST`, because the old package owns the
  `workstation` alias name (measured). Do not use `--force`.~~ *Since v7 ([#206](https://github.com/tedeuxx/mhw/issues/206)):*
  mhw has no `workstation` bin, so npm installs it beside the old package without complaint (measured,
  npm 11.13.0, from a tarball); both then stay installed, and `mhw status` names the one to remove.
- ~~`workstation` is a deprecated alias of `mhw` until the next major; it prints one notice.~~ *Removed in v7
  ([#206](https://github.com/tedeuxx/mhw/issues/206)):* type `mhw` (`./mhw` in a checkout).
- The install line names this repository. It changes when the repository is renamed (a separate step).

The first installable tag is the first release that carries `package.json`; older tags fail in npm.
`mhw` takes the same subcommands as `./mhw` below. **The public commands are six** (#596,
[ADR-0057](docs/adr/0057-the-cli-only-distributes-six-public-commands.md)): `install`, `update`, `uninstall`,
`status`, `check` and `mcp` (`render`, `launch`, `check`); every command but `mcp` takes `--overlay=DIR|none`
(the `mcp` subcommands refuse it), and
`mhw --help` lists them. `install-user` and `install-admin` are documented internals that `mhw install`
runs, outside the public interface (ADR-0002, 2026-11-23 amendment). ~~`profile` and `chrome-debugging`~~
were internals too until the owner's ruling «Remover agora» on #596: they run inside `mhw install-user`, in
process (install checks the profile and refuses a stale one; the compiler is the script
`node src/commands/profile.js`); both words are refused. Any other
word is refused. ~~On Windows `install`, `check` and `status` run `mhw install-windows`, in Node (~~`install.ps1`~~ until [#497](https://github.com/tedeuxx/mhw/issues/497)).~~ On Windows, run it under WSL or Git Bash: the same commands as on macOS and Linux ([#606](https://github.com/tedeuxx/mhw/issues/606), [ADR-0055](docs/adr/0055-windows-through-wsl-or-git-bash.md)); `mhw install-windows` is removed.

**Or from a git clone**, the alternative. macOS and Linux, from the repository root (Node.js 26 or
later and git; ~~Python 3.9+ listed as a prerequisite until S32;~~ no Python since #502; `./mhw` is a Node
file since #495, the same command as the npm `mhw`, and since #496 neither installer runs Python or `jq`). The
same conversation as above, from the checkout
([runbook](docs/runbooks/deny-floor-admin-layer.md)):

```sh
./mhw install          # what will change, RETURN, the password once, admin layer then user layer, next steps
./mhw status           # installed release per layer, protections, the version key, the runtime, and the open owner-action count (label owner-action in mhw)
./mhw status --verbose # the same, plus every target and each agent harness's version
./mhw status --project=DIR  # read DIR as the workspace (its .workstation-version and its own settings); default: the git root of the current directory
./mhw mcp check [--timeout=SECONDS]  # connection test, opt-in: start each MCP active-set server and say whether it answers an MCP initialize (ADR-0041); exit 1 when one fails (status --mcp-connect until v11, #595); on a Windows node (Git Bash) it prints SKIP and starts nothing
./mhw mcp render --check  # drift check: exit 1 when an installed MCP configuration differs from the definition; starts nothing
./mhw check            # run every installer's --check, then the prerequisites; exit non-zero on any finding
./mhw check --prerequisites  # tools and subscriptions only: present, authenticated, drift (docs/prerequisites.md)
./mhw check --verify   # after an install: measure each check that needs no person, one line each; a MANUAL line per item it cannot measure; writes nothing in HOME (#429; `mhw verify` until #596, now refused with a line naming this option)
node .github/scripts/outbound-scan.js [--base=REF | PATH... | --file=PATH]  # the outbound scan, a CI script since #600 (mhw scan left the CLI): file:line, category, length; never the text; informs, never blocks
./mhw update [vX.Y.Z]  # fetch tags, check out the newest release (or the one given), install it
./mhw uninstall        # the same conversation: removes the admin layer (password once) and the user layer
```

`update` refuses while a tracked file is modified and leaves the checkout detached at the release tag.
Updating to a release from v4.0.0 to v10.1.1 (before #495) runs that release's own installer,
`global/workstation.py`, so it needs that release's prerequisite `python3`; without it `update` refuses with
a line. A release before v4.0.0 has no `global/workstation.py`: its installer was `global/install.sh`,
which `update` runs through `sh`, with that release's own prerequisites.
In an npm install (no `.git`) it runs the npm update, then `mhw install` from the new package.
`uninstall` removes only files carrying this repository's marker and, in `~/.claude/settings.json`, only
its hook entries, the deny-floor rules the installer itself added (recorded in an ownership key, so a
rule you wrote yourself stays even when it equals a floor rule), and its two keys. A single backup
stays beside the file and is overwritten by the next install or uninstall.

`--overlay=DIR|none` selects a profile other than the repository's `overlay/`. `mhw install-user` (the
user layer, `src/commands/install-user.js`; it was `global/install.sh` until
[#503](https://github.com/tedeuxx/mhw/issues/503)) and `mhw install-admin` (the admin layer,
`src/commands/install-admin.js`; it was `global/install-managed.sh` until
[#496](https://github.com/tedeuxx/mhw/issues/496)) stay as the internals
([#67](https://github.com/tedeuxx/mhw/issues/67)). ~~With `mhw profile` (the profile compiler `install-user`
runs before writing) and `mhw chrome-debugging` (the Chrome toggle it runs) since #596.~~ *(Struck the same
day, #596: both run in process inside `install-user` and have no command.)* Run with no `--hooks=`,
`mhw install-user` takes the hooks mode `mhw install` would pass: managed when our stamped admin layer is
installed, user otherwise; its `--check` and `--dry-run` print that mode and its source on a `HOOKS` line
([#714](https://github.com/tedeuxx/mhw/issues/714)). Each takes its script's flags and exit codes, and runs on
the node that runs mhw. The admin layer's prompt hook names that node by absolute path; on Homebrew or nvm it
is owner-writable, which the owner accepted (#536); its lock is open, with three options, in
[ADR-0050](docs/adr/0050-one-node-runtime.md): `mhw install-admin` names its ownership, and
`mhw status` flags an owner-writable one.
The `sudo` route to turn a hook off is in the [breaking-glass runbook](docs/runbooks/breaking-glass.md).

**What `check` reports.** `./mhw check` runs `mhw install-user --check` (with the hooks mode it
detects), `mhw install-admin --check` whenever any admin layer of this repository is on disk (stamped,
or installed by an earlier release without the #66 stamp), and the prerequisites section. When the
admin layer differs, `check`, `install` and `status` name each `STALE` and `DRIFT` target, each removed
control still installed (restart guard, picker guard, session intake, timed breaking-glass) and the
next step, `./mhw install`; `status` says "matches this checkout" ("this package" in an npm install)
only when the user layer and any admin layer both match
([#52](https://github.com/tedeuxx/mhw/issues/52)). The installers' check exits non-zero when a target is missing, differs from this checkout,
is not managed by this repository, carries another release's provenance stamp, or is left over from a
removed control (`STALE`). The prerequisites section exits non-zero when a required item is missing.
It changes nothing.

**What `status` and `check` do not see** (Issue #65, measured in a throwaway home):

- **A rule removed from the deny floor stays orphaned** in `~/.claude/settings.json`. The installer
  merges the floor as a union and never removes a deny entry, so after an update the old rule is still
  in `permissions.deny` and in the ownership key, and `check` exits 0. `uninstall` removes it, because
  it is in the ownership key.
- **An exported `WORKSTATION_OVERLAY` changes the default.** `./mhw` passes `--overlay` to the
  installers through that variable, and `mhw install-user` and the prerequisites check read it when no
  `--overlay` is given. If it is exported in your shell, a plain `mhw install-user` or `./mhw
  install` uses that profile instead of the repository's `overlay/`, and no output line says so. With
  `WORKSTATION_OVERLAY=none` exported, `install.sh` dropped the overlay's deny rules and still exited 0
  (measured before #503; `mhw install-user` reads the variable the same way):
  `jq '.permissions.deny | length' ~/.claude/settings.json` in the throwaway HOME read 215 for a
  default install and 194 with the variable exported (the floor's 206 or 185, plus the allow list's
  own denies). Unset it, or pass `--overlay=` explicitly.

**Version key.** A project names the workstation release range it expects in `.workstation-version`
(for example `>=10.0 <11`, what this repository expects since v10.0.0). `./mhw
status` compares it with the installed release, and the user brief tells the agent to do the same at
session start. On a mismatch both print one line, required and installed, and the command to run;
nothing blocks ([#57](https://github.com/tedeuxx/mhw/issues/57)).
An install from an untagged checkout of `rc/next` stamps `unreleased, after vX.Y.Z`, which compares as
X.Y.Z, so it matches here only when that last release is inside the range.

**Windows means WSL or Git Bash** (owner decision 2026-11-23 on
[#606](https://github.com/tedeuxx/mhw/issues/606), [ADR-0055](docs/adr/0055-windows-through-wsl-or-git-bash.md)).
mhw runs the same commands there as on macOS and Linux, with no Windows-native installer and no PowerShell:

- **WSL** is Linux, so everything in this README for Linux applies, the fixed-pattern hooks and the admin
  layer included. The Ubuntu CI runners stand in for it; no WSL distribution is started in CI (not measured).
- **Git Bash** runs the Windows node. `mhw install` writes the user layer: the briefs, the deny floor, the session-start model and effort, the allow list and, with `--method`, the
  working method. It registers **no fixed-pattern hook** there and says so in one `NOTE` line: the hooks'
  command lines need POSIX paths the Windows node cannot name, so a pasted credential is not caught on
  submit under Git Bash; use WSL for that. There is no admin layer on Windows outside WSL. The windows CI
  job measures, on a Windows runner under Git Bash with a throwaway HOME and no agent harness installed:
  `install --yes --method` (the briefs, the deny floor, the allow list and the method written), `check`,
  `status` (the brief found) and `uninstall`. ~~`verify`~~ `check --verify` (since #596) prints one `prompt hooks` line saying the
  prompt-hook items do not apply there, with no `/hooks` step; that line is asserted, its other items are
  not. Not measured there: the model pins (the job runs with no overlay) and `update`.

```bash
mhw install --yes
mhw check
mhw status
```

~~Windows (tested in CI on a Windows runner; since [#497] the same Node CLI, `mhw install-windows`, which
replaced `install.ps1`) rendered the brief, the deny floor, the model pins and the method, with no uninstall
and owner-only backups by access list.~~ *Struck 2026-12-06 ([#606](https://github.com/tedeuxx/mhw/issues/606)):
`mhw install-windows` is removed; `mhw install-windows` now exits 2 with a line naming WSL and Git Bash.*

~~Paste wrapper, the primary paste cleaner: the installer writes a snippet of shell functions and, since
[#145](https://github.com/tedeuxx/mhw/issues/145), one marked block that sources it in the start-up file
of your shell.~~ *Struck 2026-11-24 ([#590](https://github.com/tedeuxx/mhw/issues/590)).* **There is no
paste wrapper and nothing cleans a paste when you paste it.** The owner reversed *"it has to be cleaned on
its own"* (*"tem que ser limpo sozinho"*) with *"only the hook on submit"* (*«Só hook no envio»*). A pasted
credential, e-mail address, card, CPF, CNPJ or phone number is caught only when you **submit** the prompt,
by the fixed-pattern check's prompt hook on Claude Code: it blocks the prompt and shows a redacted copy,
which you resend. **Codex and Kiro get no paste protection at all** since #756. `mhw paste-wrapper` is an unknown subcommand, and
the pty library it ran on is no longer shipped. `mhw install` no longer writes the snippet or a shell
start-up block: on a HOME an earlier install left them in, it removes the snippet and takes the block out of
`~/.zshrc` (`$ZDOTDIR/.zshrc` when set inside your home directory), `~/.bashrc`, `~/.bash_profile` and
`~/.bash_login`, keeping each changed file as `<file>.pmhwc-backup` (0600), or `<file>.pmhwc-backup.N` when a
backup is already there, so an existing backup is never overwritten; `--check` names a block still there as
`STALE`. `~/.profile` was never written and is never read. `--shell-rc=FILE` names one more file to clean.

~~Client and employer terms, colleague names and health data are not registered anywhere: since
[#589](https://github.com/tedeuxx/mhw/issues/589) ([ADR-0047](docs/adr/0047-third-party-terms-judged-by-the-model.md))
the model judges them, through the global brief and, on Claude Code on macOS and Linux, a `prompt`-type hook
install renders (~~ ~~Windows gets none~~ ~~since [#606](https://github.com/tedeuxx/mhw/issues/606) also on Windows under Git Bash, written, not measured; WSL is Linux). It is best effort: a term can pass, a common word can be flagged, and
the hook lets a prompt through when its evaluator fails.~~ Since [#733](https://github.com/tedeuxx/mhw/issues/733)
([ADR-0072](docs/adr/0072-listed-terms-matched-locally-the-model-judge-retired.md), ~~proposed~~ accepted) the model hook
is retired and install removes it. Client and employer terms, colleague names and health data are judged by
the agent through the global brief; on Claude Code on macOS and Linux you may also list terms yourself, by
hand, in the `env` of `~/.claude/settings.json`:

```json
{ "env": { "MHW_BLOCK_TERMS": "employer-client=Examplecorp Holdings;colleague=Jane Placeholder" } }
```

The fixed-pattern check's prompt hook then blocks a prompt carrying a listed term (whole words, case and
accents ignored) and never prints the term. Unset or empty blocks nothing, and install never writes it.
List the distinctive form: a common word blocks every prompt that uses it. The settings `env` reaches
tool subprocesses, so never ask an agent to fill or print it. `mhw add-term`, the hashed term lists and
their salt are gone. Install moves a list or salt an earlier install left aside, as `<file>.pmhwc-backup`
(0600), and says so; delete the backup when you no longer need it.

Every installation on the owner's machine is his act, in a fresh session.

## Decisions and versioning

- Significant decisions are Architecture Decision Records in MADR format in [`docs/adr/`](docs/adr/).
  A record becomes `accepted` only when the owner ratifies it. The [index](docs/adr/README.md) lists
  each record's status and the owner asks still pending.
- Slices merge into the integration branch `rc/next`, by an agent, after the review gate. Only the
  release-candidate pull request `rc/next` → `main` waits for the owner. Every merge to `main` cuts a
  numeric SemVer tag and a GitHub Release through CI; that pull request carries exactly one
  `semver:major`, `semver:minor` or `semver:patch` label
  ([ADR-0002](docs/adr/0002-automatic-semver-cut-policy.md), [ADR-0021](docs/adr/0021-workspace-session-intake-and-ci-publication.md)).
- The session and publication contract for agents working here is in
  [`workspace/README.md`](workspace/README.md).

## Further reading

- [Product Requirements Document](docs/mhw-product-requirements-document-project.md)
- [CLI native baseline requirements](docs/mhw-product-requirements-document-cli-native-baseline.md) (v11)
- [Cloud environments requirements](docs/mhw-product-requirements-document-cloud-environments.md)
- [Agent harness baseline vocabulary](docs/harness-baseline.md)
- [Local persistence inventory](docs/persistence-inventory.md)
- [Support script deprecation evaluation](docs/script-deprecation-evaluation.md)
- [Evidence provenance study](docs/evidence-provenance-study.md)
