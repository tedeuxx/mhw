# personal-multi-harness-workstation-configuration — the harness-neutral brief

sphere: personal

This line only declares the sphere; the stop-on-undeclared default is not adopted, so a workspace without the line is
not treated as client work on that ground.

**This file is the brief for any agent harness that reads `AGENTS.md`** (Claude Code and whatever comes next). It is
authored, not generated.

## Fundamental purpose

This repository is the **master of first principles** for the owner as an individual interacting with his AI
workstation. It protects him from third-party risk, and it also places **ethical locks on what he himself seeks to
achieve**. The first concrete lock is ratified: autonomy inside recoverable work, blocking evidence at the STG/PROD
delivery boundary, and owner approval for a high-risk PROD change. Its words are in [`global/AGENTS.md`](global/AGENTS.md).

### Mission

In the owner's words:

> *"a sua missao como projeto de manutencao de configuracao de harness em workstation pessoal é me
> resguardar de violacoes de direitos comercials e propriedade intelectual de terceiros ao longo das
> minhas atividades profissionais pessoais. somente meu conheicmento individual e aprendizado ao longo
> da minha atividade profissional e qualquer ambiente é de minha propriedade individual e isso que me
> ajude a respeitar."*

In English: protect him from **violating third parties' commercial rights and intellectual property** in his personal
professional activity. **Only his individual knowledge and learning**, gained in any environment, is his own property,
and this project exists to help him respect that line. The working test for where the line falls, and the mission itself,
reach every session through one source, [`global/AGENTS.md`](global/AGENTS.md).

### How: the LLM firewall

This repository is the owner's **LLM firewall**: a protection layer for his individual liability, enforcing ethical
principles that he defines and regulates. It sits between him and every AI agent harness on his personal workstation (a
Mac mini), as that workstation's governed configuration. It exists to protect him, as a private individual, from
**individual, civil and intellectual-property risk** arising from his personal activity tied to his public professional
persona.

It covers Claude Code, the Claude desktop app, including Cowork and its local MCP/extension config, and the ChatGPT desktop
app's agentic "work" surfaces. The session-start default model and effort is standardised at user level.

Its job is to **sanitise prompts** in both directions it can reach:

- **external**: prompts that leave the machine for an LLM provider or any other service;
- **internal**: prompts passed between agents (agent ↔ subagent).

What it removes from them:

- workstation security risks (secrets, credentials);
- personal data and PII;
- client and employer confidential data;
- sensitive personal data, such as health data and the other categories LGPD treats as *dados pessoais sensíveis*.

Its ethical foundation is **Stoic ethics, the good life**. On detection the response is **human-in-the-loop only, with no
auditable record kept on the workstation**. The reference workstation is personal by policy and never persists employer or
client confidential data.

**Nothing cleans a paste when it is pasted.** A credential or another fixed-format finding, and a term listed in
`MHW_BLOCK_TERMS`, is caught only when the prompt is **submitted**: a prompt hook on Claude Code blocks it and shows a
redacted copy, which the owner resends.

Operational judgement is delegated to the agent harness to minimise human error; legal responsibility stays with the owner.
How agents escalate to him is calibrated here: generic rules in the global brief, his language and limits in
[`overlay/`](overlay/). All of them are instructions.

Concretely, it must keep three things true on this machine:

1. **Client and employer confidentiality is never breached.** Material belonging to a current or past client or employer —
   code, documents, data, credentials, names, internal context — does not reach a personal repository, a public surface, a
   third-party service or an agent context that was not cleared for it.
2. **His civil identity carries no avoidable liability.** What agents publish, send or commit under his name is something he
   would sign: no leaked personal data, no unattributed third-party IP, no action on an external service he did not
   authorise.
3. **The controls are uniform across harnesses.** One policy, expressed in each harness's own mechanism, so that switching
   tools never silently drops a protection.

## Principles

1. **Compatible distributions and environments.** The owner's macOS machine is the reference installation and must stay
   fully supported. The policies must be **replicable by other people on their own workstations, Windows and Linux
   included**. The repository is a portable policy set, not a dump of one machine:
   - owner-specific values (paths, accounts, his own repositories) live in an **overlay** kept separate from the generic
     policy;
   - every control declares **which OS × harness combinations enforce it**, and where one cannot, the gap is stated rather
     than hidden;
   - the repository declares, **per harness, the minimum harness version** that supports every feature the policy set relies
     on, and **how that minimum was established**: *measured* (exercised on that version), *documented* (taken from the
     vendor's documentation or changelog) or *assumed* (neither). Those are three different evidence levels and are never
     presented as one. No minimum is declared yet; none has been measured.

2. **Decisions are recorded.** Significant policy and architecture decisions about this repository are **Architecture
   Decision Records in MADR format**, in [`docs/adr/`](docs/adr/):
   - **when** — a change alters the personal policy floor, adds or removes a control, changes how a harness or OS is
     supported, introduces a new tool-class or dependency, alters a previously recorded decision, or sets a cross-cutting
     pattern; a routine in-pattern change records none;
   - **format** — title, status, context and problem, decision drivers, considered options (the chosen path and at least the
     strongest rejected alternative, each with its trade-off), decision outcome, consequences (good and bad), links;
   - **numbering** — zero-padded and sequential, filename `NNNN-kebab-title.md`;
   - **status** — `proposed → accepted → superseded` (or `rejected`); a record becomes `accepted` only on the owner's
     ratification;
   - **changing a decision** — an accepted record is amended by appending and striking in place, never rewritten; a reversed
     decision is superseded by a new record, and a record leaves the library only with a recorded trace of what replaced it;
   - **the record names the element it changes, never the other way round**: a skill, an agent or a brief, this file
     included, states only the rule in force, in full, with no history, no struck text and no citation of a record.

3. **Automatic versioning.** Every merge to `main` cuts a **purely numeric SemVer** tag (`vMAJOR.MINOR.PATCH`, no
   pre-release suffix) with the Node script `src/commands/release-bump.js`, configured in
   [`.bumpversion.toml`](.bumpversion.toml). The part bumped:
   - **major** — only a break of the **public interface**: a command or option of the `mhw` CLI is removed or changes
     meaning, or the overlay schema the user writes becomes incompatible;
   - **minor** — a new functionality, including a new control, skill or harness;
   - **patch** — a fix or an incremental change to something that exists (method, skills, briefs, controls, docs, tests, CI).

   A control removed or weakened is minor or patch, and the release notes must say so. The part is declared on the pull
   request as exactly one `semver:major|minor|patch` label; without exactly one, a check fails and names the three rows. The
   only pull request into `main` is the release candidate from `rc/next`; slices merge into `rc/next`. The release candidate's
   label is the largest part among the changes it contains.

## This repository and the method

**This repository is the firewall**: the personal protection floor every session passes through. It also holds the source of
the **way of working**, in `method/`: agents, the delivery loop and skills. The method may add controls and must never weaken
the floor. `mhw install --method` carries it to the workstation. The `tadeumendonca-skills` plugin is a mirror generated from
`method/` that nobody installs.

"Last barrier" is the firewall's purpose. The global brief is a user-level instruction, and user level is low precedence in
Claude Code. The first mechanical control is the user-level deny floor rendered to Claude Code. It is a prefix floor, not a
wall.

## The model: corporate workstation governance, applied to one person

Corporate organisations govern workstations in **layers with precedence**. This repository reproduces them **for one person's
development and public-professional scope**:

| Corporate layer | Equivalent here |
| --- | --- |
| Organisation policy (MDM / managed settings, non-overridable) | The owner's **personal policy floor** — protections no project, plugin or session may weaken |
| User preferences | Global per-harness user config (`~/.claude`) |
| Project / repository config | Each repository's own harness config (e.g. `tadeumendonca-io`) — must sit **inside** the floor |
| Local overrides | Per-clone, untracked, never a place where a protection is relaxed |

The source of truth for every layer lives here, versioned; what is installed on the machine is a **rendering** of it, and drift
between the two is a defect.

## Hard rules for any agent working in this repository

### Delivery contract

- There is **no session-type intake**. A session starts on the owner's first prompt, with no picker and no startup hook.
- **`quality-assurance` merges slices into `rc/next` and the release candidate into `main`; only a high-risk release
  candidate waits for the owner.** A slice PR into `rc/next` merges, with a real merge commit, once its checks, the review gate
  and any lens the change requires pass at its current head, on the written criteria only (DoR, DoD, the Issue). A release
  candidate is high risk on `semver:major` or a change to the deny floor, the hooks, the global brief, the admin installer or
  the merge route, per the `github` skill and `node .github/scripts/release-risk.js`; what it cannot compute is high. A
  high-risk one merges only once the verdict cites the URL of his own comment giving the go,
  or he merges it himself while the newest verdict is `APPROVE-PENDING-HUMAN` (the fallback is in `github`). An unmet criterion
  is rework of the same Issue on the same PR, and every owner act is asked with its full URL. The install and canary after a
  release are his. A pause for questions publishes nothing.
- Follow `workspace/README.md` and `workspace/session-policy.json`. The route is GitHub's own protection plus the `github`
  method skill. The rulesets in `global/github-repo-settings.json` require, on `rc/next` and `main`, `delivery-ci`, `scan`,
  `docs-baseline`, `semver-label`, Sonar, `review/route` and `review/quality-assurance`, and on `rc/next` also
  `review/harness-engineer`, a pull request, merge commits only and an up-to-date head. `.github/workflows/review-status.yml`
  posts the three `review/` statuses from the strict-header verdict comments: a `quality-assurance` verdict approving that exact
  head and, on harness paths, the `harness-engineer` lens CLOSED at that head or carried forward to it (templates in
  `workspace/README.md`); a PR into `main` from any branch but `rc/next` is refused.
- The executor merges with `gh pr merge N --merge --match-head-commit SHA`, or, where a cloud session refuses that,
  `gh api repos/O/R/pulls/N/merge -X PUT -f merge_method=merge -f sha=SHA`. The rulesets are *written and tested*, **not
  applied** (an `owner-action` Issue), so until then the skill's conditions are the whole check, and the high-risk rule is an
  instruction nothing enforces.
- Never announce a release complete before the `post-merge` skill's proof holds (a successful version workflow, a newer published
  SemVer release containing the merge, and `delivery-ci` green on the merged head); report a blocker instead of calling local
  commits a delivery.

### Always

- **Cloud, no mhw**: no `mhw` on PATH, no `managed-by` in `~/.claude/CLAUDE.md`? Run `./mhw status --summary`, propose its
  `fix:`.
- **No secret value is ever committed here** — not tokens, API keys, passwords, OAuth client secrets, service-account files, nor
  a config file copied verbatim from a machine that contains them. Reference secrets by name and location only.
- **No client name, client artefact or employer-confidential content** is ever written into this repository, even as an example.
  Describe by sector or category.
- **In every repository the owner authors, the root instruction file is `AGENTS.md` alone.** Do not add a `CLAUDE.md`,
  `.claude/CLAUDE.md` or `CLAUDE.local.md`, not even an `@AGENTS.md` bridge: any one of them makes Claude Code ignore
  `AGENTS.md`. Keep `AGENTS.md` under 30,000 bytes (the suite holds it). `mhw status` names the first case; it is a check you
  run, not a hook. The user-level brief stays `~/.claude/CLAUDE.md`.
- **A control is reported at its real evidence level**: written, installed, loaded, enforced — four different claims. Never state
  the stronger one on evidence for the weaker.
- **Policy decisions are the owner's.** Agents propose, implement what was decided, and verify; they do not widen a permission or
  drop a protection on their own judgment.

## Status

**What each control reaches, per agent harness surface and operating system, at its real evidence level, is one table:
[README, "Current state"](README.md#current-state).** The decision records, their status and the owner asks still pending are
indexed in [`docs/adr/README.md`](docs/adr/README.md).

The short form, so an agent reading only this file does not over-claim: everything on `rc/next` is *written and tested* (and probed
in throwaway homes where the table says so); **none of it is installed on the owner's reference machine**. That machine runs an
earlier release until the owner merges the release-candidate pull request, installs it and runs the canary, in a fresh session.

- **Install.** `npx -y github:tedeuxx/mhw install` is the one install command: one confirmation, the password once, on macOS and
  Linux. Nothing is published to the npm registry. A failure can leave a partial install; the next `mhw install`, in a terminal,
  offers to roll it back from its write journal, after one `y`.
- **The CLI** is six public commands (`install`, `update`, `uninstall`, `status`, `check`, `mcp`) and two documented internals
  (`install-user`, `install-admin`). The profile and Chrome debugging steps run inside `mhw install`, which refuses a stale
  profile; the compiler is the script `node src/commands/profile.js`.
- **Session-start model and effort.** Claude Code's model is pinned by ID, at medium effort, from `overlay/model-defaults.json`
  through `src/render/model-defaults.js`. Install writes the pin over any value, reports old -> new and records the replaced
  value, which uninstall restores. No default has been checked in a new session.
- **The allow list.** Install removes the wildcard allows of `find` and `awk` from the Claude Code user allow list
  (`global/allow-retired.conf`), keeping a backup. It also takes out the shell start-up block that an earlier install wrote.
  A leftover `aws-api` table or an enabled plugin is removed by hand; `mhw status` names the plugin.
- **Outbound scan.** In an agent harness, the fixed-pattern check's `PreToolUse` hook blocks a `git push` or `gh pr create` that
  would send a fixed-format finding. The `outbound-scan` CI check runs the same engine from `.github/scripts/outbound-scan.js` on
  every pull request and prints `file:line`, the category and the length, never the text. The CI check never blocks; employer and
  client terms are not checked on the runner, and a push from the owner's own terminal is checked by nothing on the workstation.
- **Owner-action queue.** Actions only the owner can take are Issues in mhw labelled `owner-action`, and `mhw status` shows their
  open count, or `not read` with a reason, never a false 0. Not shown on Windows.
- **CI's operating systems.** The tests run on Linux on every pull request, on macOS only on the release candidate, and never on
  Windows. A defect only macOS shows is therefore found at the release candidate, not on the slice that brought it.
- **Codex and Kiro.** `mhw install` writes nothing for either and removes what an earlier release wrote. That retirement awaits the
  owner's ratification.
- **Windows** means WSL or Git Bash, running the same `mhw install`. Under Git Bash everything is *written*, not tested by CI, and
  no fixed-pattern hook is registered; WSL is Linux, not measured.
