# phw — the brief for agents that work in this repository

sphere: personal

This line only declares the sphere; the stop-on-undeclared default is not adopted, so a workspace without the line is
not treated as client work on that ground.

worklog-cost: public

**This file is the brief for any agent harness that reads `AGENTS.md`** (Claude Code and whatever comes next). It is
authored, not generated.

## Mission

**phw is a governance reference for working with AI agents.** It proves, on one developer's daily work, a model
that a company could adopt: one versioned baseline that sets how agents work, what they may do alone and what
stops them.

**The baseline carries the mechanisms; each developer's profile carries the rules that are theirs**, including
what they owe to employers, clients and other third parties.

**Another developer can install it without inheriting anyone's personal rules.** Every claim is stated at its
evidence level, and so is what does not work.

Today it covers Claude Code, for one developer at a time. Company-wide rollout is not covered.

### The two layers

Before you add or change a rule, ask: **should another developer follow it too?**

- **Yes: it is baseline.** The common brief is [`global/AGENTS.md`](global/AGENTS.md), and the permission rules are
  `global/permissions.json`. They go to the managed layer.
- **No: it is profile.** It goes in [`overlay/`](overlay/), which is the profile of this repository's owner and an example
  for others, and to the user layer: `profile.json` for preferences, `principles.md` for his principles, `third-party.md`
  for what he owes to others.

Never write a personal rule, a name or a gender into the baseline. [How phw is built, and why](docs/architecture.md)
explains the design.

### What the protections cover

- **Security of the machine:** secrets and credentials in what you send, and commands that cannot be undone.
- **Personal data**, sensitive data such as health data included.
- **Acts that reach other people** through a connector: they ask first.
- **Third parties' property**, by the rules of each developer's profile.

On detection the response is **human-in-the-loop only, with no auditable record kept on the workstation**. **Nothing cleans a
paste when it is pasted:** a credential or another fixed-format finding, and a term listed in `PHW_BLOCK_TERMS`, is caught
only when the prompt is **submitted**. A prompt hook on Claude Code blocks it and shows a redacted copy to send again.

Operational judgement is delegated to the agent harness to minimise human error; legal responsibility stays with the owner.

### What this repository protects for its owner

For the owner of this repository, it must keep three things true on his machine:

1. **Client and employer confidentiality is never breached.** Material belonging to a current or past client or employer —
   code, documents, data, credentials, names, internal context — does not reach a personal repository, a public surface, a
   third-party service or an agent context that was not cleared for it.
2. **His civil identity carries no avoidable liability.** What agents publish, send or commit under his name is something he
   would sign: no leaked personal data, no unattributed third-party IP, no action on an external service he did not
   authorise.
3. **The controls are the same on every machine and environment.** One policy, expressed in Claude Code's own mechanisms, and
   where an app does not carry one, the gap is stated.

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
   - **major** — only a break of the **public interface**: a command or option of the `phw` CLI is removed or changes
     meaning, or the overlay schema the user writes becomes incompatible;
   - **minor** — a new functionality, including a new control, skill or harness;
   - **patch** — a fix or an incremental change to something that exists (method, skills, briefs, controls, docs, tests, CI).

   A control removed or weakened is minor or patch, and the release notes must say so. The part is declared on the pull
   request as exactly one `semver:major|minor|patch` label; without exactly one, a check fails and names the three rows. The
   only pull request into `main` is the release candidate from `rc/next`; slices merge into `rc/next`. The release candidate's
   label is the largest part among the changes it contains.

## This repository and the method

**This repository holds the protections** that every session passes through, and the source of
the **way of working**, in `method/`: agents, the delivery loop and skills. The method may add controls and must never weaken
the floor. `phw install` carries it to the workstation, and the account's plugin in `plugins/phw/`, generated from the same
sources, carries it to cloud sessions and project threads. No other repository is a
source of it, and no copy elsewhere is kept up to date.

The common brief is in the managed layer, which a project cannot exclude (the vendor's documentation, not measured), and it is still an instruction. The first
mechanical control is the deny list in Claude Code's admin layer (`global/permissions.json`). It matches command
text, so it is not a wall.

## The model: corporate governance, proven on one person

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
- **`quality-assurance` merges slices into `rc/next` and the release candidate into `main`, a high-risk one included; a
  change that gives the gate more authority waits for the owner.** This repository is not a production environment, so the
  contract's `gate-decides` leaves the release candidate and a lens's escalation to the gate (`github`, *Where the gate
  decides a hold itself*). It counts as it stands on `main`: until a release carries it there, a high-risk candidate waits
  for his comment. The other holds stand. A slice PR into `rc/next` merges, with a real merge commit, once its checks, the
  review gate and any lens the change requires pass at its current head, on the written criteria only (DoR, DoD, the
  Issue). The gate still classifies the candidate with `node .github/scripts/release-risk.js` and pastes the output. On a
  hold that is the owner's, ask here for his comment, whose URL the verdict cites: neither ruleset has a bypass, so
  GitHub's rules refuse his own merge while the verdict is `APPROVE-PENDING-HUMAN` (not yet seen). An unmet criterion
  is rework of the same Issue on the same PR, and every owner act is asked with its full URL. The install and canary after a
  release are his. A pause for questions publishes nothing.
- Follow `workspace/README.md` and `workspace/session-policy.json`. The route is GitHub's own protection plus the `github`
  method skill. The rulesets in `global/github-repo-settings.json` require, on `rc/next` and `main`, `delivery-ci`, `scan`,
  `semver-label`, Sonar, `review/route` and `review/quality-assurance`, and on `rc/next` also
  `review/harness-engineer` and `review/issue` (declared, not applied yet), a pull request, merge
  commits only and an up-to-date head. `review-status.yml` posts two statuses from verdict comments (an approving
  `quality-assurance` verdict that counts at that head; on harness paths, the `harness-engineer` lens CLOSED at that head or carried forward; templates in
  `workspace/README.md`), `review/route` from the branches (into `main` only from `rc/next`) and `review/issue` from
  Issue label and worklog.
- The executor merges with `gh pr merge N --merge --match-head-commit SHA`, or, where a cloud session refuses that,
  `gh api repos/O/R/pulls/N/merge -X PUT -f merge_method=merge -f sha=SHA`. The rulesets are active on
  this repository. They do not check who decides a hold: that is an instruction nothing enforces.
- Never announce a release complete before the `post-merge` skill's proof holds (a successful version workflow, a newer published
  SemVer release containing the merge, and `delivery-ci` green on the merged head); report a blocker instead of calling local
  commits a delivery.

### Always

- **Cloud, no phw**: no `phw` on PATH, no `managed-by` in `~/.claude/CLAUDE.md`? Run `./phw status --summary`, propose its
  `fix:`.
- **No secret value is ever committed here** — not tokens, API keys, passwords, OAuth client secrets, service-account files, nor
  a config file copied verbatim from a machine that contains them. Reference secrets by name and location only.
- **No client name, client artefact or employer-confidential content** is ever written into this repository, even as an example.
  Describe by sector or category.
- **In every repository the owner authors, the root instruction file is `AGENTS.md` alone.** Do not add a `CLAUDE.md`,
  `.claude/CLAUDE.md` or `CLAUDE.local.md`, not even an `@AGENTS.md` bridge: any one of them makes Claude Code ignore
  `AGENTS.md`. Keep `AGENTS.md` under 30,000 bytes (the suite holds it). `phw status` names the first case; it is a check you
  run, not a hook. The user-level brief stays `~/.claude/CLAUDE.md`.
- **A control is reported at its real evidence level**: written, installed, loaded, enforced — four different claims. Never state
  the stronger one on evidence for the weaker.
- **Policy decisions are the owner's.** Agents propose, implement what was decided, and verify; they do not widen a permission or
  drop a protection on their own judgment.

## Status

**What each control reaches, per agent harness surface and operating system, at its real evidence level, is one table:
[README, "Current state"](README.md#current-state).** The decision records, their status and the owner asks still pending are
indexed in [`docs/adr/README.md`](docs/adr/README.md).

The short form, so an agent reading only this file does not over-claim: what `rc/next` adds after the last release is *written
and tested* (and probed in throwaway homes where the table says so); **none of that is installed on the owner's reference
machine** until the release candidate merges and he installs it and runs the canary, in a fresh session.

- **Install.** `npx -y github:tedeuxx/phw install` is the one install command: one confirmation, the password once, on macOS and
  Linux. Nothing is published to the npm registry. A failure can leave a partial install; the next `phw install`, in a terminal,
  offers to roll it back from its write journal, after one `y`.
- **The CLI** is six public commands (`install`, `update`, `uninstall`, `status`, `check`, `mcp`) and two documented internals
  (`install-user`, `install-admin`). The profile and Chrome debugging steps run inside `phw install`, which refuses a stale
  profile; the compiler is the script `node src/commands/profile.js`.
- **Session-start model and effort.** Claude Code's model is the alias `opus[1m]`, at medium effort, from `overlay/model-defaults.json`
  through `src/render/model-defaults.js`. Install writes it over any other value, reports old -> new and records the replaced
  value, which uninstall restores. No default has been checked in a new session.
- **The allow list.** Install removes the wildcard allows of `find` and `awk` from the Claude Code user allow list
  (`global/allow-retired.conf`), keeping a backup. It also takes out the shell start-up block that an earlier install wrote.
  A leftover `aws-api` table or an enabled plugin is removed by hand; `phw status` names the plugin.
- **Outbound scan.** In an agent harness, the fixed-pattern check's `PreToolUse` hook blocks a `git push` or `gh pr create` that
  would send a fixed-format finding. The `outbound-scan` CI check runs the same engine from `.github/scripts/outbound-scan.js` on
  every pull request and prints `file:line`, the category and the length, never the text. The CI check never blocks; employer and
  client terms are not checked on the runner, and a push from the owner's own terminal is checked by nothing on the workstation.
- **Owner-action queue.** Actions only the owner can take are Issues in phw labelled `owner-action`, and `phw status` shows their
  open count, or `not read` with a reason, never a false 0. Not shown on Windows.
- **CI's operating systems.** The tests run on Linux on every pull request, on macOS only on the release candidate, and never on
  Windows. A defect only macOS shows is therefore found at the release candidate, not on the slice that brought it.
- **Codex and Kiro.** `phw install` writes nothing for either and removes what an earlier release wrote.
- **Windows** means WSL or Git Bash, running the same `phw install`. Under Git Bash everything is *written*, not tested by CI, and
  no fixed-pattern hook is registered; WSL is Linux, not measured.
