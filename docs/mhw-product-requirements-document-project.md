# ~~mhw~~ phw: Product Requirements Document (project)

*Renamed on 2026-12-26 (decision 82, [ADR-0078](adr/0078-mhw-is-renamed-phw-with-one-major-of-alias.md)). In this document mhw is phw, and this file keeps its name.*

A governance reference for working with AI agents. The mission in force is in [section 0c](#0c-revision-7-a-governance-reference-another-developer-can-adopt-2026-12-26).

- **Status:** approved by the owner, revision 3, 2026-10-05. Revision 4 (2026-10-05, Issue #65) mirrors
  the decisions taken since on the Issues, without new ones: the `rc/next` route, the interaction
  standards, paste cleaning, the capability skills, the pre-authorisation tiers, prerequisites as
  check-only, GitHub as the only code host, no per-request waivers, and perimeter defence. Items marked
  *open decision* or *draft* are not yet decided. **Revision 5 (2026-12-19, [#682](https://github.com/tedeuxx/mhw/issues/682)
  and [#680](https://github.com/tedeuxx/mhw/issues/680))** adds the product vision the owner set in a
  cloud-session interview (section 0a) and replaces the delivery route of section 3b. **Approved by the
  owner on 2026-12-19** ("yes, I approve the PRD"), in the same session; the ADR amendments it names
  (ADR-0015, ADR-0058, ADR-0070) are ratified separately.
  **Revision 6 (2026-12-22)** narrows the product to Claude, cloud first (section 0b). **Approved by the
  owner on 2026-12-22** ("I approve revision 6, open the PR and cut the Issues"), in the session that
  held the interview; the decision records it names are ratified separately.
  **Revision 7 (2026-12-26)** replaces the mission, makes adoption by another developer a requirement and splits the
  baseline from the profile (section 0c). Its mission text is approved; the revision is approved with its merge.
- **Source:** the setup review on [#52](https://github.com/tedeuxx/mhw/issues/52),
  the owner interview on [#54](https://github.com/tedeuxx/mhw/issues/54),
  and the slices [#55](https://github.com/tedeuxx/mhw/issues/55)
  to [#69](https://github.com/tedeuxx/mhw/issues/69).
- **How to read it:** this document describes the target behaviour and why. The decisions taken to get
  there, and the order of the work, live in the Issues and in the decision records
  ([`docs/adr/`](adr/)).

This repository is the single, versioned source of agent harness configuration for the owner's devices.
A thin protection core is enforced in the ~~admin~~ managed layer, which also carries the common brief (revision 7).
Interaction standards and the working method are distributed at user level to Claude Code~~, Codex and Kiro~~. ~~The `tadeumendonca-skills` plugin is not a
source: it is a CI-generated artifact of this repository.~~ This is the only harness repository (decision 83, 2026-12-26).

## 0. Introduction

*Superseded by [section 0c](#0c-revision-7-a-governance-reference-another-developer-can-adopt-2026-12-26) where it states the mission,
and by section 0b where it names Codex or Kiro.*

- **What this is:** the managed workstation, a single versioned source for how agent harnesses (Claude
  Code, Codex and Kiro) behave on the owner's devices. One release installs the same protection,
  standards and working method into every agent harness, on any of his machines.
- **Why it exists:** to make sure that work done with AI agents respects other people: clients' and
  employers' confidential material, third parties' commercial rights and intellectual property, and
  everyone's personal data. It is a **defence layer for groups of agents**: when many agents work in
  parallel, the same protection applies to every one of them, so no single agent can leak what the
  others are kept from leaking. More broadly, it **reduces security risk at run time**: credential
  reads, irreversible commands and unsafe actions are stopped while the agents run, not discovered
  afterwards. On that foundation it keeps the owner's own work clean, because only his own knowledge is
  his. It also lets him work with agents every day in a way that is fast, consistent and verifiable.
- **A rehearsal for corporate adoption:** the same layers, enforcement mechanisms and workflow that a
  company would roll out to its engineers are practised here on one person's workstations first. What
  works, what each agent harness can really enforce, and what it costs are learned before anyone
  proposes this approach at company scale.
- **Who it is for:** first the owner. Then anyone who wants to replicate the setup on their own
  workstation, with owner-specific values kept apart in an overlay.

## 0a. Product vision (revision 5, 2026-12-19)

*Where this section says "firewall", read the protections of the managed layer: revision 7 replaced the name and the
mission ([decision 66](#0c-revision-7-a-governance-reference-another-developer-can-adopt-2026-12-26)). No repository loosens them; that has not changed.*

**mhw is the environment layer that enables the owner's harness-session workflow on any workstation,
harness and supported environment; it programs the autonomy rules of the agentic loops, and carries the
firewall as the core no repository loosens.** It is the default loop environment of his projects: every
repository that runs the loop inherits from mhw how work is done (the profiles, their mandates, the
Definitions of Ready and Done, the merge route) and the protections that keep it safe. The mission
stays on top, unchanged: the loop is how the projects work, and the firewall is the core no repository
loosens. The owner's words (translated) and where each was decided:

| # | Decision | Owner's words | Record |
|---|---|---|---|
| 0 | mhw is the default loop environment of his projects | "it is the default loop environment setup we use in our projects" | [#682](https://github.com/tedeuxx/mhw/issues/682) |
| 0′ | ~~The mission stays on top; the loop is the product, the firewall its non-loosenable core~~ Replaced by decision 66 (2026-12-26) | «Missão no topo» | this interview |
| 1 | Claude Code cloud is the main runtime; a session knows when it is behind the latest release and proposes the environment's setup script | «Cloud principal» | [ADR-0071](adr/0071-a-cloud-session-proposes-its-own-setup-script-at-the-latest-release.md), [grooming record](backlog-grooming/2026-12-19.md) |
| 2 | Merge readiness is judged objectively and `quality-assurance` executes the merge | "merge readiness must be objective, executed by QA" | [#682](https://github.com/tedeuxx/mhw/issues/682#issuecomment-7869154185) |
| 3 | That covers slices into `rc/next` and the release candidate into `main` *(2026-12-26: a merge that publishes to production waits for the owner, once a release carries [ADR-0082](adr/0082-a-merge-that-publishes-to-production-waits-for-the-owner.md) to `main`)* | «QA mergeia tudo» | same |
| 4 | The criteria are written in the Definition of Ready, the Definition of Done and the Issue | "the criteria must be clear in DoR, DoD, Issue" | [#682](https://github.com/tedeuxx/mhw/issues/682#issuecomment-7869157352) |
| 5 | The CI regression stack is required for every merge, with no bypass | "the CI regression stack must always be required" | same |
| 6 | A release candidate merges on its own when low risk; ~~a high-risk one waits for his go (ADR-0015)~~ *(2026-12-26: in this repository the gate decides a high-risk one too, once a release carries [ADR-0080](adr/0080-the-gate-decides-releases-and-lens-escalations-in-this-repository.md) to `main`)* | «Regra de risco» | [#682](https://github.com/tedeuxx/mhw/issues/682#issuecomment-7869154185) |
| 7 | High risk: `semver:major`, or a change to the deny floor, the hooks, the global brief, the admin installer or the merge route itself | «Major ou proteção» | this interview |
| 8 | Each agent and profile acts only inside its mandate | "the agents/profiles have clear mandates" | [#682](https://github.com/tedeuxx/mhw/issues/682#issuecomment-7869162358) |
| 9 | A project may override the method rules, never loosen the firewall | «Só método» | [#682](https://github.com/tedeuxx/mhw/issues/682#issuecomment-7869178333) |
| 10 | The override is the harnesses' own hierarchy: a project-level agent ~~or skill~~ in `.claude/` ~~(or the Codex and Kiro equivalents)~~ replaces mhw's of the same name in that repository. A project skill of the same name does not: Claude Code loads mhw's copy ([measured, 2026-12-23](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8007210240)). A project adjusts a skill with one of its own, under another name, and a line in its `AGENTS.md` | "can't this be done with the hierarchy of agents and skills in the .claude folder or equivalents" | this interview |
| 12 | mhw is where the work-autonomy rules of the agentic loops are programmed: who decides, who acts, when an agent acts alone and when it stops and asks | "I want to program in mhw the work-autonomy rules for the agentic loops" | this interview |
| 13 | mhw is the environment layer that guarantees the whole setup his harness-session workflow needs is enabled on any workstation, across the supported harnesses and environments (local macOS, Linux and Windows, and the cloud) | "mhw is the environment layer that guarantees all the setup my harness-session workflow needs is enabled on any workstation, across the supported harnesses and environments" | this interview |
| 11 | The owner leaves the routine flow: he ratifies, ~~gives the go on a high-risk release candidate~~ *(2026-12-26: here, gives the go on a change that gives the gate more authority, once a release carries [ADR-0080](adr/0080-the-gate-decides-releases-and-lens-escalations-in-this-repository.md) to `main`)*, and does the acts only he can do | (follows from 2 to 8) | — |

### The final configuration inventory (review of 2026-12-19, in progress)

The owner reviews the name and role of every element mhw installs before one drain implements them
([inventory](https://claude.ai/artifact/FZe5A8KNsDdZAAP8DoxFyP) as a working page). Settled so far:

| # | Decision | Owner's words |
|---|---|---|
| 14 | mhw maintains only user-level (global, workstation) elements; anything at project level belongs to the repository. `mhw install --project` and the content lane's mhw-maintained copy in the consumer project are outside that rule and change in the final version | "all agents maintained by mhw are user/global/workstation level" |
| 15 | One name on disk: every installed file and directory uses the `mhw` prefix (no `personal-multi-harness-workstation-configuration`, no `workstation`); install migrates and removes the old names | «Tudo mhw» |
| 16 | The merge rules live in the `scm` skill, which absorbs `merge-authority` and `merge-pull-request` | "merge should be in scm" |
| 17 | The CI gates and thresholds become criteria of the `definition-of-done` skill, which absorbs `quality-gates` | «Dentro da DoD» |
| 18 | One skill named `workflow` holds the autonomy rules of the loop, absorbing `agents-configuration` and `orchestration`; the `/autonomy` command invokes it | "I thought it would be aggregated into the autonomy command; being separate, maybe the skill should be one, called workflow or loop", then «workflow» |
| 19 | `product-lead` stays a global agent | "keep product-lead global" |
| 20 | `scrum-master` keeps only process (rites, states, impediments); choosing the next item moves to `product-lead`, the product owner | «Só processo» |
| 21 | `agents-lead` is renamed `harness-engineer`, a job title like `developer` (the `review/agents-lead` status follows) | «harness-engineer» |
| 22 | The global `product-lead` is generic; a repository specialises its own at project level, overriding it | "the product-lead specialisation can be done at the git project level" |
| 23 | mhw creates and versions no configuration structure of its own per project | "I don't want to create specialised per-project configuration structures supported by a versioned mhw" |
| 24 | Always each harness's standard mechanisms | "I always want to use each harness's standard mechanisms" |
| 26 | `/blueprint` stays, with a new role: it renders the session's effective configuration, the workstation level (what mhw installs) merged with the repository level (what the project overrides) by each harness's own precedence, naming where each element comes from | "the blueprint needs to apply the merged view of the workstation and repo levels, that is, the effective configuration in the harness session" |
| 27 | ~~The account-level preferences of claude.ai and ChatGPT (the chat surfaces that read no file: claude.ai on the web, the Claude desktop and mobile chat, the ChatGPT desktop app) are written by mhw through the `chrome-devtools` MCP in his logged-in Chrome, as a step he approves each time, with a read-back; rules go in the preferences field, style and context may go in an editable memory block~~ **Given up** ([his choice, 2026-12-25](https://github.com/tedeuxx/mhw/issues/701#issuecomment-8073657666)). mhw writes no account preference: he pastes the text by hand when it changes, so the copy there can be old | "the account-level preferences of Claude or ChatGPT you could configure with chrome-devtools, writing these preferences for the user in the global memory block", then "yes, mhw writes the preferences" |
| 28 | One browser across harnesses, the `chrome-devtools` MCP, never the vendors' own Chrome interfaces (Claude in Chrome, Codex `computer-use`): [ADR-0058](adr/0058-chrome-devtools-is-the-one-browser-tool.md), built in PR #652, awaiting his ratification and the Codex and Kiro canary (#626) | "I also want to standardise browser use across harnesses with the chrome-devtools MCP, not depending on Claude's or Codex's default Chrome interface" |
| 29 | `chrome-devtools` is the browser by default and Claude in Chrome is switched off on every install, with no opt-in (today it is off only when a local `active_set` is declared, the desktop app is report-only, and his Mac runs v10.1.0, so in practice sessions still choose Claude in Chrome). `computer-use` stays on: it controls the desktop, which `chrome-devtools` does not replace, so ADR-0058 needs his amendment to take it off its switched-off list. Whether the desktop app and Cowork have a native setting for Claude in Chrome is to verify | "in practice the Claudes keep preferring Claude in Chrome; I don't think it is effective", then "computer use is not replaced by chrome-devtools", then "yes, record it" |
| 30 | The baseline's `gh api` rule set allows the merge endpoint (`gh api repos/*/pulls/*/merge*`) so `quality-assurance` can execute a merge from a cloud session, where `gh pr merge` is refused; the review endpoint (`pulls/*/reviews*`) stays denied. An amendment of [ADR-0070](adr/0070-agents-may-make-the-tracker-acts-through-gh-api.md), his to ratify | "yes, record it" |
| 31 | Every request for an owner act (a merge, a ratification, an install, a credential) carries its full URL, never a bare `#N`: made explicit in the global brief's escalation rules and in the `workflow` skill, so every agent that hands him an act follows it. An instruction: no harness has a native mechanism that checks a reply's text before it reaches him | "when you ask me for a merge it must always have a link; that should be a discipline of the harness configuration", then "yes, record decision 31" |
| 25 | Implementations stay compatible across harnesses through explicit equivalence patterns: each element is written once and reaches each harness through that harness's equivalent mechanism; a harness with no equivalent has the gap declared, never filled by an invented mechanism. Section 3a becomes the full equivalence table, one row per element type of the inventory | "I want to keep the implementations compatible across harnesses using equivalence patterns between them" |

Reading of 23 and 24, to be confirmed with this revision: the release candidate's risk rule (decision 7)
lives in a global skill (`scm`, with the merge rules), ~~overridable by a repository through its harness's
own hierarchy~~ which no repository overrides (amended 2026-12-23, below); and the four per-project structures mhw versions today leave in the final version, each
behaviour moving to a native element: `project-policy.json` (ADR-0015 lock 2, ratified: ~~needs the
owner's amendment~~ amended 2026-12-24, [ratified](https://github.com/tedeuxx/mhw/issues/700#issuecomment-8047509846)), the `merge-authority` block in a project's `AGENTS.md`, `docs/documentation-baseline.json`
and `.workstation-version`. *They left on 2026-12-24 ([#700](https://github.com/tedeuxx/mhw/issues/700)); [3a](#3a-the-element-map-on-claude-code) says what does the job of each.*

Open: whether a naming and mandate standard for the agents is written down (none was found in the
repository; decisions 20 and 21 move the names toward job titles). The inventory review is otherwise
complete.

### Mandates on the merge route

| Profile | Does | Never does |
|---|---|---|
| `developer` | builds the slice, with its tests | reviews or merges |
| `agents-lead` | the lens on harness paths | merges |
| `quality-assurance` | judges readiness on the written criteria and the CI, executes the merge (slice, low-risk release candidate, and a high-risk one ~~once the owner's go is cited~~ *(2026-12-26: here, on its own verdict, once a release carries [ADR-0080](adr/0080-the-gate-decides-releases-and-lens-escalations-in-this-repository.md) to `main`)*) | merges on a criterion that is not written |
| main session | orchestrates, dispatches, records | builds, judges readiness, merges |
| owner | ratifies, ~~gives the go on a high-risk release candidate~~ *(2026-12-26: here, gives the go on a change that gives the gate more authority, once a release carries [ADR-0080](adr/0080-the-gate-decides-releases-and-lens-escalations-in-this-repository.md) to `main`)*, does owner-only acts | the routine merge |

```mermaid
flowchart LR
  I[Issue meets DoR] --> D[developer builds]
  D --> CI{CI regression stack green}
  CI -- no --> D
  CI -- yes --> L{harness path?}
  L -- yes --> AL[agents-lead lens CLOSED]
  L -- no --> Q
  AL --> Q[quality-assurance: DoD and Issue criteria]
  Q --> S[merge into rc/next]
  S --> RC{release candidate risk}
  RC -- low --> M[quality-assurance merges into main]
  RC -- high --> O[owner's go, cited] --> M
```

*(2026-12-26: in this repository the high branch goes to `quality-assurance` too, once a release carries [ADR-0080](adr/0080-the-gate-decides-releases-and-lens-escalations-in-this-repository.md) to `main`.)*

### What a project may override, and what it may not

- **May override (method):** ~~who merges,~~ its ~~Definitions of Ready and Done~~ Definition of Ready, criteria added to its Definition of Done, the profiles' mandates (never those of `quality-assurance` and `harness-engineer`)~~, its
  release risk rule, by placing an agent or skill of the same name at project level~~. mhw installs
  project-level agents and skills ~~for the three harnesses~~ (#576).
- **How (amended 2026-12-23, [#757](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8007210240)).** An agent of
  the same name in the project's `.claude/agents/` replaces mhw's whole agent. A skill of the same name is ignored,
  so a project writes its own skill under another name and says in its `AGENTS.md` that it replaces mhw's. For a small
  difference it needs no skill: it writes the difference in the section `## Adjustments to phw skills` (~~mhw~~, still read; decision 82) of its `AGENTS.md`
  ([owner, 2026-12-23](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8013279545)). The
  explanation for a project is in the `repository-onboarding` skill.
- **Uniformity is the default.** An override needs a real case, and there is none today: "today we want uniformity
  across the projects"; "the override scenario is possible, but we have no case for it today"; "the point is that a
  project-level override is viable". A project may have skills that mhw does not have, and that needs no mechanism.
- **May not override (amended 2026-12-23):** the merge rules, the release risk rule included, the Definition of
  Done, the holds, the verdicts and the safety rules. A project may add to them, and its Definition of Done may only add
  criteria; it never loosens one. No project replaces `quality-assurance` or `harness-engineer`, because a project agent
  of the same name would replace the whole gate or the whole lens: the main session checks for one before it dispatches
  either. This is an instruction: nothing refuses a project agent or skill that loosens a rule.
- **May not loosen (firewall):** the deny floor, the hooks, the CI regression stack, and the owner's
  approval of a high-risk PROD deployment (ADR-0015) and, once ADR-0082 is in force, of a merge that publishes to production, whatever its risk. The floor lives in the user and admin settings,
  not in agents or skills, so a project folder cannot replace it ([ADR-0014](adr/0014-purpose-boundary-firewall-vs-plugin.md)).

### To verify before the build (facts, not decisions)

- **Precedence on a name clash~~, per harness~~.** Documented for Claude Code subagents (project over user);
  ~~not checked here for Claude Code skills, for Codex or for Kiro. Measure each in a throwaway home.~~ measured for
  Claude Code skills on 2026-12-23, in a throwaway home: the user-level copy wins, with no warning.
- *(Removed 2026-12-24, [#700](https://github.com/tedeuxx/mhw/issues/700).)* **The `merge-authority` check.** `mhw check --project` refused a project that changes the
  executor through its brief; ~~with decision 10 the override is a project agent or skill, so the check
  must accept that and still refuse a loosened firewall.~~ since the 2026-12-23 amendment above no project changes who
  merges, so the refusal stands.
- **The merge act in a cloud session.** The baseline's `gh api` rule set denies the merge endpoint
  ([ADR-0070](adr/0070-agents-may-make-the-tracker-acts-through-gh-api.md)) and `gh pr merge` is refused
  there, so `quality-assurance` cannot merge from the cloud until ADR-0070 is amended.
- **"Required" CI.** ~~The rulesets that make the checks required are declared and not applied (#607); until
  they are, decision 5 holds by instruction only.~~ Since 2026-12-25 the rulesets that make the checks
  required are active on this repository (#607, read from the GitHub API).

### Open decisions

None from this interview. Decision 0′ leaves the mission text in `AGENTS.md` unchanged; the product
statement that names the loop is the owner's to approve with this revision.

## 0b. Revision 6: Claude only, cloud first (2026-12-22)

**Status: approved by the owner, 2026-12-22.** Written from an interview with him on 2026-12-21 and
2026-12-22, held in a Claude Code cloud session, and from his decisions of
[2026-12-24](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8037906688). What is built and what is left is in
[Order of the work](#order-of-the-work). This section wins over any other section of this document that contradicts it;
those sections, listed at the end, are corrected by the slices.

**Why.** Claude is the only subscription he intends to keep paying for, and he works mostly from the
desktop app, a tablet and a phone, in cloud sessions rather than local ones. The mission does not
change: the firewall stays the core that no repository loosens. What changes is where it has to reach. *(The mission
changed in revision 7, section 0c.)*

### Decisions

His words are translated from Portuguese.

| # | Decision | Owner's words |
|---|---|---|
| 33 | **Claude is the one supported harness.** Codex and Kiro leave the code, the tests and the documents; git history keeps them. Install first removes what earlier releases wrote for them | "the only subscription I intend to keep paying for is Claude's"; "not having Kiro supported today is not a problem"; on Codex, "I have no plans to use it again" |
| 34 | **Claude Code in the cloud is the first target**, and the Mac mini, through the same `mhw install`, is the second | "I also intend to use cloud sessions more than local ones" |
| 35 | **mhw stays a user-level install.** The method is not distributed as a plugin, so its commands keep their short names (`/handoff`, not `/plugin:handoff`). *(Since 2026-12-26 this holds for the install only: where phw cannot be installed, the account's plugin carries the method, and its agents answer to `phw:<name>`: [ADR-0079](adr/0079-a-generated-plugin-carries-phw-into-project-threads.md))* | "that is why I still prefer distribution at user, global, workstation level over a plugin" |
| 36 | **One cloud environment, `Default`, carries mhw.** The `Code` environment is retired once `Default` is proven and carries the analytics credential (decision 64). *(Since 2026-12-26 `Default` installs only Node.js, and phw comes from the account's plugin: [ADR-0079](adr/0079-a-generated-plugin-carries-phw-into-project-threads.md))* | "a different environment from the default that already carries mhw makes no sense" |
| 37 | ~~**Cowork is for local tasks on the Mac and receives nothing from mhw.** He may paste the confidentiality rules into its account instructions by hand~~ Replaced by decision 76 (2026-12-26): Cowork is fully supported, on the Mac and remote | "Cowork would stay mainly for local use within our strategy" |
| 38 | **MCP servers live in the claude.ai account as connectors**, which Claude Code and Cowork both read. mhw stops rendering MCP servers, with one exception, decision 39 | "the MCP configuration must serve both Claude Code and Cowork" |
| 39 | **`chrome-devtools` stays the default browser tool**, as a local server with two forms: attached to his running Chrome on the Mac, and driving the VM's own Chromium without a screen in the cloud | "I understood default browser access is better with chrome-devtools than with Claude in Chrome" |
| 40 | **Work that needs his authenticated accounts runs on the Mac mini.** No cookie, password or session is carried to the cloud | "what needs configuration with authentication is reasonable to run in a local session on the Mac mini" |
| 41 | **The pre-authorisation list is no longer a requirement in the cloud**, where the harness's Auto mode covers most calls. The existing list stays as it is and is not extended | "working in the cloud environment, I understood that pre-authorising permissions and tools is no longer vital" |
| 42 | **Everything is a skill, and each one declares who invokes it.** The slash commands that stay (decision 47) move from `.claude/commands/`, the older format, to skills with the same short names, and declare `user-invocable: true`. Every other skill, the sprint rites and `onboard` included, declares `user-invocable: false` and leaves the slash menu; the model still loads it when the subject calls for it. A new skill declares `false` unless it is one of the owner's typed commands. **The declaration is always explicit:** the field defaults to true, so the render and CI refuse a skill that omits it | "I want to convert everything to the current syntax"; "this whole list, to me, is not manual-invocation commands, according to the harness UX we follow"; "you must explicitly declare every new skill as false from now on, so this problem does not happen again" |
| 43 | ~~**Three repositories.** `mhw`: protections, brief, method and `chrome-devtools`. `skills`: `tadeumendonca-skills`, renamed and reduced to the reusable `backend`, `frontend` and `cloud-infrastructure` skills. `tadeumendonca-io`: only what belongs to the site, written directly in `.claude/`, with no generated copies. Each item lives in one repository, so nothing is synchronised between them~~ *Replaced by decision 83 (2026-12-26)* | "I would have a repository called skills as my plugin" |
| 44 | ~~**The plugin published from `skills` is named `tedeuxx-skills`**~~ *Replaced by decision 83 (2026-12-26)* | "I would like my plugin to be called tedeuxx-skills" |
| 45 | **CI on mhw:** Linux on every pull request, macOS on the release candidate only, no Windows. The method Issue sync, the container image and the three delivery-gates workflows are removed | "yes", to the proposal |
| 46 | **mhw follows Claude's changelog.** Every change there to a customised configuration element (skills, agents, hooks, settings, plugins, MCP) is evaluated for adoption or migration as soon as possible, and the result is recorded even when it is "nothing to do" | "every changelog change in Claude concerning customised harness configuration elements, we must always evaluate for adoption and migration as soon as possible. Do not forget that" |
| 47 | **`/session-lessons` is removed; the other 11 commands stay:** `autonomy`, `backlog-grooming`, `blueprint`, `cleanup`, `handoff`, `need-me`, `new-issue`, `new-prd`, `prd-to-issues`, `welcome` and `what-else`. It is removed before the conversion, and install clears the copy an earlier release wrote | "I would remove only session lessons" |
| 48 | **A configuration item states only the rule in force.** Skills, agents and briefs keep no history: no struck text and no dated amendment. A rule change is recorded in its MADR, where amending by striking stays; a wording fix that changes no rule needs no record. A reason stays in the item only when the rule would be misapplied without it, in one sentence. CI refuses struck text in these files | "harness configuration items do not need to keep history of changes. That was an unintentional drift. Changes should always be recorded in MADRs" |
| 49 | **Configuration elements are self-contained and cite no decision record.** No skill, agent or brief points at an ADR, neither mhw's nor the project's: it states its rule in full. The same goes for Issue numbers used as justification. A record names the element it changes, never the other way round. mhw's MADRs serve only the sessions that change mhw, and each repository that uses mhw keeps its own. An agent whose work is to write or read records (`tech-lead`) still does so; its brief describes the practice and names no record. CI refuses an ADR citation in these files, the repository's own `AGENTS.md` included | "no harness configuration element should point at any ADR. They need to be self-contained"; "mhw's MADRs serve only the purpose of harness sessions modifying this project"; "each project that runs mhw has its own MADR" |
| 50 | **An agent states its mandate; its skills state how the work is done.** The agent's description and brief delimit what it decides, what it does, what it never does and what it returns. Every procedure, checklist, command and template moves to a skill associated with that agent. A procedure is written once, in one skill, whichever agents use it | "agent descriptions should delimit their mandate. Skills associated with agents say how each thing is done" |
| 51 | **A skill is named after the tool or the capability it configures, whenever possible,** so that anyone can tell which one to change to customise an action. Renamed: `scm` to `github` (this replaces the name in decision 16), `ci` to `github-actions`, `provisioning` to `terraform`, `onboard` to `repository-onboarding`, and `code-review` to `quality-gate`, which holds ~~the criteria,~~ the evidence and the verdict (the criteria stay in `definition-of-done`, one list and no copy: [his choice, 2026-12-23](https://github.com/tedeuxx/mhw/issues/757#issuecomment-7996625251)) and frees the name of Claude Code's native `/code-review`, used to find defects. One new skill, `copy-review`, holds the review of reader-facing text. The other names stay | "skills should have tool or capability names whenever possible. That makes it easier for anyone to know where to reconfigure each action when customising"; "yes, settle on those names, scm becomes github" |
| 52 | **The agents are slimmed down.** Most of what they hold today is removed when it repeats another element, or moves to a skill | "possibly much of what is in agents today should be dehydrated and converted into skills" |
| 53 | **The `developer` agent is renamed `software-engineer`** ([#735](https://github.com/tedeuxx/mhw/issues/735)), in the same slice that slims it, so its file changes once. Install removes the old name | "the developer should be called software-engineer" |
| 54 | **`scrum-master` stays an agent.** Its goal is to finish the sprint as early as possible, whatever the planned date. Its mandate is to ensure the drain, the sprints and the rites, to assess whether work can run in parallel and press the leads to agree a parallelism plan, and to try to resolve impediments, not only name them. It judges what can be resolved in a meeting with the agents concerned, and holds it; when it cannot be, it triggers the human-in-the-loop escalation protocol. It never writes code, gives a verdict, merges or loosens a criterion to unblock work. Choosing the next item stays with `product-lead` (decision 20). This replaces the read-only design in which it returned a record and stopped | "to me the scrum master is still an agent; it ensures the drain, the sprints and the rites"; "you are forgetting a clear role of the scrum master, which is to try to resolve impediments"; "it needs to understand what it can resolve in a meeting with other agents, and trigger the HITL escalation protocol when necessary"; "assess whether there is any possibility of parallelism and instigate the leads to align a parallelism plan too; the goal of the scrum master is to make the sprint end as soon as possible, regardless of the planned date" |
| 55 | **Whoever acted on a task updates the tracker, at that moment.** State changes, evidence and the worklog entry are written by the agent that did the work, never by another on its behalf, so `scrum-master` writes only the record of its own process acts | "tracker updates must always be made by whoever acted on the task at that moment, so that the worklog is trustworthy" |
| 56 | **Every human-in-the-loop escalation passes through `scrum-master`,** who assesses it and agrees to it before it reaches the owner. No other agent escalates to him directly. The limit: on an act that only the owner may perform, and on a confidentiality or safety finding, `scrum-master` prepares the escalation and cannot hold it back | "the HITL escalation decision always needs the agreement and assessment of the scrum master"; "I confirm the limit" |
| 57 | **Reviews run in parallel; merges run one at a time.** Each pull request has its own `quality-assurance`, in a separate context. After a merge, the next branch is updated, CI runs again on the new head, and `quality-assurance` rechecks what changed before giving the verdict at that head. This replaces the serial review gate. *(2026-12-28, #818, proposed: an approval also counts at the new head when only the base moved, by [ADR-0085](adr/0085-a-review-stays-valid-when-only-the-base-moved.md), in force once a release carries it to `main`.)* | "I agree with parallel review" |
| 58 | **CI holds a size ceiling on configuration elements.** Targets, in estimated tokens: 1,000 for an agent, 5,000 for a skill, 20,000 for everything an agent starts with, except `quality-assurance`, whose ceiling is 22,500 ([his choice, 2026-12-25](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8073668628)). The count is of instructions: the definitions of an agent's tools, about 2,000 to 2,400 tokens more, are not in it. The elements are slimmed first; the ceiling is then set from the measured result and switched on. It measures size only: clarity stays with the `harness-engineer` review. Raising a ceiling is the owner's decision. A skill that is too large is split into separate skills, each `user-invocable: false`, never into support files that need a new read permission | "I agree with the ceiling"; "go with separate skills" |
| 59 | **CI on a harness project carries every quality and correctness protection over the configuration a pull request changes,** in four layers. (1) The rules of this revision: explicit `user-invocable`, no struck text, no record citation, the size ceiling, no name that hides a native feature. (2) Claude Code's own validation, on its latest version. (3) A protection that is removed or weakened is shown and needs the owner's go. (4) Behaviour: `claude plugin eval` runs every case ~~on every pull request~~, several times, and blocks when they get worse than the version in force *(2026-12-26, [the owner's choice](https://github.com/tedeuxx/phw/issues/816#issuecomment-8110587447): only when a rule or a skill changes; built for skills and agents, once a release carries the amendment of that date of [ADR-0062](adr/0062-the-model-graded-skills-eval-runs-locally-before-the-release-candidate.md) to `main`)*. The first cases cover `github` and `quality-gate`. Layer 4 needs a token the owner stores, and is reported as not running until then; it replaces the earlier ruling that the model-graded evaluation runs only on his machine and only informs | "the CI solution of a harness project needs to have all quality and assertiveness protections over the configuration evaluated in the PR"; "agreed", to the recommended option; "complete, on every pull request" |
| 60 | **Acts through a connector are ruled by their effect.** Reading, and writing only for the owner, are free. An act that reaches another person, becomes public or deletes always asks him. Taking client or employer data out is blocked even when he asks. Two native mechanisms carry it: `permissions.ask` rules for the known tools, and `autoMode` rules in prose, which also cover a new connector. To test before it is built: whether both apply to connectors in a cloud session, and the tool names on each surface. Cowork is not covered | "I agree with the division" |
| 61 | **Models are set by alias, one per role,** so each family's new version arrives on its own. Main session: `opus`, medium effort. `quality-assurance`: `opus`, high. `tech-lead`, `harness-engineer` and `product-lead`: `opus`, medium. `software-engineer` and `scrum-master`: `sonnet`, medium. The behaviour evaluation (decision 59) runs again when a model version changes, and the usage recorded per agent (decision 55) shows whether the split pays. The split is a judgement, not a measurement. This replaces model defaults pinned by ID | "I agree with alias and models per role" |
| 62 | **Permissions in three layers, each on what it does well.** GitHub rulesets protect `main` and `rc/next`. A short deny list, in the admin layer only, covers what is irreversible or exposes a secret (~~about 60 rules~~ 112 patterns as built, from 294 rules in the user layer and 252 repeated in the admin one; and 8 more against a direct push to `main`, until every repository whose `main` deploys has a ruleset seen refusing one). The user settings carry a copy only while the admin layer is missing or incomplete. Claude Code's auto mode, set as the default, judges the rest, with the owner's rules in prose on top. The order is fixed: the rulesets are applied and tested first, the list is cut after. The outbound hook stops refusing a command that only quotes a push | "I agree with the three layers" |
| 63 | **Claude's memory is an inbox, not a home.** A rule the owner states is saved in memory at once. If it holds for every project, it is promoted by pull request to the mhw element that covers the subject; if for one project, to that repository's own configuration. After the merge, Claude proposes removing the memory and removes it only with his yes. `sprint-retrospective` reads the memory and proposes what to promote; an urgent rule is promoted when he asks. What stays in memory is context, not working rules. The reason: memory is kept per repository, so a rule given in one is unknown in the others | "I agree with memory as an inbox" |
| 64 | **Site analytics can be read from the cloud environment.** The site's review needs its audience data where he works, so the credential is available to cloud sessions. It is a service account, not a login of his, so decision 40 does not cover it. The access is read-only and limited to the site's own analytics; the current key's reach is checked, and it is replaced by a key with only that access. mhw provides and checks the secret in the same way on both targets ([#749](https://github.com/tedeuxx/mhw/issues/749)); the server that reads the data belongs to the site's repository | "I need the cloud environment to have this capability" |
| 65 | **`project-policy.json` and the gates that read it are removed** ([#700](https://github.com/tedeuxx/mhw/issues/700#issuecomment-8042926286), [ratified by the owner](https://github.com/tedeuxx/mhw/issues/700#issuecomment-8047509846)): `container`, `contract`, `installed-stg`, `classify`, `recovery-plan` and `prod-validation`. The delivery-gates Action keeps `version`, `version-tag` and `environment`, and never takes a publishing token. ADR-0015's lock stays written; a project that delivers to production builds its evidence check in its own pipeline | "remove everything now", the option he chose |

### What reaches each surface

| Surface | Protections, brief and method | Reusable skills | MCP servers |
|---|---|---|---|
| Claude Code in the cloud (desktop app, tablet, phone), a regular session | `mhw install`, run by the `Default` environment's setup script | plugin on the account | account connectors, and `chrome-devtools` on the VM's Chromium |
| A claude.ai project thread, since 2026-12-26 | the plugin on the account ([ADR-0079](adr/0079-a-generated-plugin-carries-phw-into-project-threads.md)); of an install there only the skills load, and `phw status` and `phw check` say that the rest is not applied (from v13.1.0) | plugin on the account | account connectors |
| Claude Code on the Mac mini | `mhw install` | plugin on the account | account connectors, and `chrome-devtools` on his Chrome |
| Cowork | ~~none~~ required since decision 76, not built. On the Mac it reads the managed settings, not measured | plugin on the account | account connectors |
| Plain chat | none | not a target | account connectors |

A new release reaches the cloud on its own: the setup script resolves the newest release from its floor
on, and the vendor documents that the environment's cache expires after about two days
([cloud environments](https://code.claude.com/docs/en/cloud-environments)). The script changes only when a
release is urgent.

### What was checked, and what was not

- **Measured in a cloud session, 2026-12-22.** `chrome-devtools` as mhw installs it today cannot connect
  there: it looks for a running Chrome. Launched headless on the VM's Chromium, it opened a page served
  inside the VM and read its console. External sites opened only when the environment's network allows
  their hosts.
- **Measured, 2026-12-22.** The `Default` environment has no setup script. The repository has no ruleset
  applied. No skill mhw installed declared `user-invocable`; since decision 42 was built, every one does.
- **Measured, 2026-12-23, Claude Code 2.1.357 against a local mock.** A dispatched agent rendered by mhw runs with
  the `model` alias and `effort` of its role (decision 61) and, with `Skill` among its tools, loads a skill it does not
  preload. The agents carry these fields.
- **Measured, 2026-12-24, Claude Code 2.1.358 against a local mock.** In the main session `opus` and
  `opus[1m]` sent the same request, for `claude-opus-5-6` at medium effort. mhw sets `opus[1m]`, which keeps the request
  for the long context window. The model and the window on his subscription are read from `/status` in the canary.
- **Documented by the vendor, not measured here.** Cowork does not read `~/.claude`; account connectors
  and account plugins reach both Claude Code and Cowork.
- **Not known.** Whether Cowork honours `user-invocable: false`; whether the desktop app shows a plugin's
  own name in the slash menu.

### How the changelog review stays true (decision 46)

An instruction alone has already failed here: commands were merged into skills in Claude Code 2.1.3, and
mhw still used the older format at 2.1.354. So:

- A file in the repository records the last Claude Code version reviewed.
- A scheduled job compares it with the
  [public changelog](https://github.com/anthropics/claude-code/blob/main/CHANGELOG.md). When there are
  newer entries about configuration elements, it opens one Issue listing them, or updates the open one.
- Each entry is closed as *adopt*, *migrate* or *nothing to do*, with the reason, and the recorded version
  moves forward.

This absorbs the vendor-facing half of [#734](https://github.com/tedeuxx/mhw/issues/734) (native first).

### What it costs

- **Returning to another vendor gets expensive.** The method stays Markdown, but the renderers for Codex
  and Kiro would have to be written again.
- **A macOS-only defect is found at the release candidate**, not on the slice that caused it.
- **Cowork has no ~~mechanical~~ proven protection from mhw.** ~~Whatever it does there rests on instructions.~~ Decision 76
  requires it.
- **Connectors are outside the deny floor.** Its rules cover shell commands and files, not a connector
  that sends an e-mail or shares a file. Decision 60 covers the connectors with its own rules; whether they hold in his
  signed-in session waits for the canary.
- **Lock 4 of ADR-0015 loses its ready-made tool** (decision 65). The rule stays: evidence before production. mhw no
  longer checks, in any repository, that the evidence is complete and tied to the exact revision.

### Order of the work

Built first, and released with v12.0.0: connector acts (60), the removal of Codex and Kiro (33), the pipelines (45), the
changelog review (46), the commands as skills (42, 47), the settled skill names (51), a model alias per agent (61), the
version inside the release pull request, and the removal of local container sessions.

1. **Two large pull requests into `rc/next`.** One carries the method's text with the checks that judge it (48 to 50, 52 to
   59 and 63, with [#680](https://github.com/tedeuxx/mhw/issues/680) and [#734](https://github.com/tedeuxx/mhw/issues/734)). The other
   carries the installer: MCP reduced to `chrome-devtools` (38), one secret declaration
   ([#749](https://github.com/tedeuxx/mhw/issues/749)), the main session's model by alias (61), no structure of mhw's own in a project, `project-policy.json` included
   (65), and the smaller CLI ([#751](https://github.com/tedeuxx/mhw/issues/751)). Each lists its rules before and after, and passes
   the same CI, reviews and verdict as any other.
2. **Release v12**, then the owner installs it and runs the canary
   ([#691](https://github.com/tedeuxx/mhw/issues/691)).
3. **Protect `main` and `rc/next` on the server.** The owner applies the rulesets
   ([#607](https://github.com/tedeuxx/mhw/issues/607)) and they are tested.
4. **Turn on what waits for him:** the token of the behaviour evaluation (59), and the `Default` environment (36) with the
   analytics credential (64), proven in a fresh session.
5. **Cut the permission lists and make auto mode the default** (62), only after step 3 is proven.
6. **Last release and its canary.** It also carries what v12 leaves open: the cloud form of `chrome-devtools` (39).
7. ~~**The other two repositories** (43, 44): rename and reduce `skills`, publish `tedeuxx-skills`, then remove the generated
   copies from the site.~~ *Replaced by decision 83 (2026-12-26).* **The site:** remove the generated
   copies, and end its two workflows' use of the old repository.

What is not done at the end is cancelled, not kept as backlog. Until the cutover, the agents merge every pull request of
this list, high-risk release candidates included, once CI is green and the reviews and the verdict hold at its head, and
the merge ratifies the decision records it amends, except ADR-0015 and ADR-0046's `project-policy.json` amendments, ~~which wait for his own comment~~ which he ratified in [his own comment](https://github.com/tedeuxx/mhw/issues/700#issuecomment-8047509846) on 2026-12-24
([the owner's authorization](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8038442547)).

### Later, not in this revision

- A dedicated, persistent Chrome profile for the MCP server on the Mac mini, holding only the logins the
  agent may use. It would remove the approval prompt that today needs him in front of the Mac.

### Closed

Cancelled by the owner ([record](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8037906688)):

- **The local container runtime and its web console** ([#79](https://github.com/tedeuxx/mhw/issues/79),
  [#624](https://github.com/tedeuxx/mhw/issues/624)). The code is removed, and
  install cleans what earlier releases wrote ([ADR-0076](adr/0076-local-container-sessions-are-removed-and-install-cleans-them.md)). Local sessions lose their isolation from the rest of the Mac.
- **One `mhw` prefix for every installed file** ([#697](https://github.com/tedeuxx/mhw/issues/697)), and with it decision 15:
  the names on disk stay as they are.
- **The check that `semver:major` touches the public interface** ([#678](https://github.com/tedeuxx/mhw/issues/678)). The rule for
  a major stays; a reviewer applies it.
- **The false `DRIFT` when the hook's Node is reached through a symlink**
  ([#712](https://github.com/tedeuxx/mhw/issues/712)).
- **The consumer-side acts tracked here** ([#694](https://github.com/tedeuxx/mhw/issues/694)): they belong to the site's
  repository.

### What this revision changes elsewhere

- **Sections of this document:** 1b, 3, 3a, 3b, 4, 4b, 6, 7, 8, 9 and 10; decision 15, cancelled; decisions 16 and 21 on the names `scm` and
  `developer`; and decisions 13, 25, 27 and 28 to the extent that they name Codex, Kiro or ChatGPT.
- **Records to amend or supersede:** ADR-0006, ADR-0007, ADR-0013,
  ADR-0016, ADR-0017, ADR-0030, ADR-0031, ADR-0032, ADR-0035 (decision 8), ADR-0036, ADR-0038, ADR-0041, ADR-0044, ADR-0046, ADR-0057, ADR-0058, ADR-0061, ADR-0062, ADR-0064 and
  ADR-0066, and
  ADR-0067 and ADR-0069, superseded by ADR-0076.

## 0c. Revision 7: a governance reference another developer can adopt (2026-12-26)

**Status: written from the owner's decisions of 2026-12-26; approved with the merge of its pull request, which is his.**
This section wins over any other section of this document that contradicts it.

### Mission

The owner approved this text word for word. It replaces the "LLM firewall" as the identity of the project.

> **mhw is a governance reference for working with AI agents.** It proves, on one developer's daily work, a model
> that a company could adopt: one versioned baseline that sets how agents work, what they may do alone and what
> stops them.
>
> **The baseline carries the mechanisms; each developer's profile carries the rules that are theirs**, including
> what they owe to employers, clients and other third parties.
>
> **Another developer can install it without inheriting anyone's personal rules.** Every claim is stated at its
> evidence level, and so is what does not work.
>
> Today it covers Claude Code, for one developer at a time. Company-wide rollout is not covered.

### Decisions

His words are translated from Portuguese. Where the words are the option he picked, the last column says so.

| # | Decision | Owner's words |
|---|---|---|
| 66 | **The mission is rewritten whole**, and no text in force calls mhw an LLM firewall. This replaces decision 0′ | "all the documentation and messages are still not updated to the project's current goal"; option "rewrite the whole mission" |
| 67 | **mhw is first of all a governance reference.** His daily use is the pilot | option "governance reference" |
| 68 | **This version closes when another developer can adopt it.** An install that carries none of his personal rules is a requirement to prove, with a test by another person | option "another dev can adopt it" |
| 69 | **What a developer owes to third parties is that developer's to state.** The baseline carries the mechanisms and no such rule, in the brief or in auto mode's prose; install says so when a profile's brief has none | option "each dev defines their own" |
| 70 | **The baseline goes to the managed layer and the profile to the user layer.** The test for a rule: should another developer follow it too? If so, it is baseline. His principles, his third-party rules and his preferences are profile ([ADR-0077](adr/0077-the-baseline-brief-in-the-managed-layer-personal-rules-in-the-profile.md)) | "you can split it"; "I understood that it uses the managed layer and the user layer" |
| 71 | **The documentation explains the two layers, and why each piece stands where it does** | "I think it is important to explain all this intent in the project's documentation"; "just make this clear in the documentation" |
| 72 | **A new user has instructions to replace the profile with their own** ([new-workstation](new-workstation.md)) | "as well as instructions for new users to reconfigure" |
| 73 | **The cloud environment is his default in the desktop app and in the command line** | "another important point for me is being able to use both the desktop app and the code CLI with the cloud environment by default" |
| 74 | **The default model and effort are stated for each app**, with what sets them | "another point is the default model and effort in sessions across the different apps" |
| 75 | **One page says what works in each supported app** ([apps](apps.md)), for his own choices now and for future users | "we need to have the view of how what works in each supported app"; "all of this needs to be documented" |
| 76 | **Cowork is fully supported, on the Mac and remote.** This replaces decision 37. It is a requirement of this version and is not built | option "full support" |
| 77 | **The profile holds the list of connectors and plugins a developer wants, with the reason.** Each developer has their own and connects them on the account by hand; mhw refuses nothing that is off the list | option "keep the list in your profile" |
| 78 | **Whoever installs mhw chooses which apps to support.** The choice is kept in the profile, and `mhw status` checks only what was chosen. With Claude Code on the machine, the protections are not part of the choice. Someone who does not program can take Cowork alone. The terminal, the IDE extensions and the desktop app's Code tab read the same files, so they are one option | "the person, when installing mhw, chooses which apps they want supported" |
| 79 | **mhw splits into a base package and a developer package.** Integrations (connectors, plugins, MCP servers) are in both, because Cowork benefits too. For the browser, the base package uses Claude in Chrome. The developer package uses `chrome-devtools`, and Claude in Chrome stays blocked there ([ADR-0058](adr/0058-chrome-devtools-is-the-one-browser-tool.md)). Today's skills and agents are in the developer package only. ~~Not built~~ *(2026-12-27: the basic package has its first lesson, in a plugin of its own that is not published, [ADR-0083](adr/0083-the-basic-package-is-a-plugin-of-its-own.md))* | "I see value in the integrations in the basic package too"; "today's skills and agents only make sense in the dev package"; "in the basic one it should also use Claude in Chrome instead of chrome-devtools"; "Claude in Chrome cannot be used in dev mode" |
| 80 | **Office support is on by default in the base package**: the Word, Excel, PowerPoint and PDF skills that come with Claude, the Microsoft 365 connector, and Claude's add-ins for the Office apps. "By default" means listed and proposed at setup: a plugin [does not connect or sign in](https://claude.com/docs/cowork/guide/plugins) a connector, and the person installs the add-ins from Microsoft's store. The Adobe connector, with its PDF tools, is proposed too; Claude's own PDF skill comes first, because it sends no file to Adobe. Not built | "in Claude Cowork / the basic package, all Office support through integrations/MCPs is desirable, on by default"; "Adobe PDF support can be an advantage too" |
| 81 | **`welcome` finishes the setup.** It first explains what mhw is and what will happen, and the person can stop there. Then it asks who the person is and which apps and services they use, writes the profile, proposes the integrations, points to each one that needs a sign-in, and can run again to show what is missing. The developer package adds today's tour of the commands at the end. The skill covers both packages now; it shows the text of the preferences and writes no file. Whether it can read what is connected in each app is to measure. *(2026-12-27: [ADR-0083](adr/0083-the-basic-package-is-a-plugin-of-its-own.md), proposed, gives the basic package a `welcome` of its own, a lesson over an invented job that writes no profile)* | "maybe /welcome can help to finish the configuration of plugins/connectors/MCPs?"; "a slash command to explain the onboarding would be valid" |
| 82 | **mhw becomes phw, personal harness workstation.** "Harness workstation" names the governance and "personal" names its scope. The rename has its own pull request after this one: the command, the package, the installed folders and the texts in force, with `mhw` kept as an alias for one version. The owner renames the repository, and that is part of this work. Records keep the old name. ~~Not done~~ Built in [ADR-0078](adr/0078-mhw-is-renamed-phw-with-one-major-of-alias.md), but the installed folders: they never carried the name mhw, and keep theirs | "it materialises the governance (harness workstation in the name), within the right scope (personal)"; "updating the repository's name on GitHub has to be part of it" |
| 83 | **phw is the only harness repository.** `tadeumendonca-skills` is abandoned: it is not a source, a mirror or a distribution of anything here, and nothing is carried to it. Its README will point here, and the owner archives it. The reusable `backend`, `frontend` and `cloud-infrastructure` skills that decision 43 kept there are already in the site's own `.claude/skills/`. Two of the site's workflows still read the old repository; that ends the next time the site is changed. This replaces decisions 43 and 44 | "I want to abandon the old repository"; "I only want to keep phw" |
| 84 | **phw is ready when it is distributed from GitHub and works in another project.** Two things have to be seen: the account installs the plugin from the marketplace in this repository, with no uploaded file, and the plugin works in a Claude project other than the one where phw is developed. The first client project is tadeumendonca.io, in a cloud environment. It adds to the criterion of 2026-12-24 and comes before the adaptation of the skills to threads. The account reads the marketplace from the repository, so it needs the release that puts `.claude-plugin/marketplace.json` on `main`. ~~Not done~~ The first was seen on 2026-12-27, with v13.0.0; the second was seen the same day: `/phw:need-me` ran in the site's project. The refusals were not tried there | "we will only be ready when we finish the marketplace distribution straight from GitHub and activate the plugin in another project"; "phw's first client project will be tadeumendonca.io"; "the tadeumendonca.io project with the plugin must run in a cloud environment" |
| 85 | **The cloud comes first when a session chooses where work runs.** A session proposes a cloud session before the owner's machine, and proposes the one setting that would remove what stops the cloud before it gives the cloud up. The machine keeps what needs a sign-in kept there, local files, a private network or its own operating system, and what a third-party rule keeps out of the cloud. It is in the common brief, so it applies to everyone who installs phw, and a profile may set another order. An instruction: nothing enforces it ([#849](https://github.com/tedeuxx/phw/issues/849)) | "if we can run it in the cloud, that must always be the first option, by phw's harness configuration" (2026-12-27); the scope, picked on a card on 2026-12-28: everyone, and a profile may change it |
| 86 | **Work that belongs to another repository gets an Issue there, and the session stops.** Work belongs to the repository whose files it would change. When the objective that the owner agreed does not cover that repository, the session finds or files its Issue there, gives the link and stops, with no pull request and no decision put to the owner. It goes on only if the owner asks for that change in the session. It is in the common brief, so it applies to everyone who installs phw. An instruction, with no hook ([#850](https://github.com/tedeuxx/phw/issues/850)) | "that's it" («isso», 2026-12-28), to the proposal: "if the work belongs to another repository, file the Issue there, give you the link and stop. Go on only if you ask for that change in the session itself", an instruction, not a block |

### What each layer holds

| | Managed layer | User layer |
|---|---|---|
| Holds | The baseline: the common brief, the permission rules, the data filter. Also the rules that a profile adds to auto mode | The profile: language, tone, principles, third-party rules. Also the method and the session defaults |
| File Claude Code reads as the brief | `CLAUDE.md` in the managed folder | `~/.claude/CLAUDE.md` |
| Same for every developer | yes, apart from those added rules | no |
| Changed by | an administrator password, with a release of mhw | the developer, by editing the profile and installing again |

### What is required and not done

1. **Adoption is not proven.** No other person has installed mhw. ~~An install with `WORKSTATION_OVERLAY` unset still
   applies the owner's profile, which is a trap for an adopter: the default must change, or install must ask.~~
   *(2026-12-27, [#842](https://github.com/tedeuxx/phw/issues/842): a new machine with no profile named gets none, and
   an installed one keeps the profile its brief records. Written and tested in throwaway homes, not installed.)*
2. ~~**The repository has no licence.** Without one, nobody else has permission to use it. The choice is the owner's.~~
   *(Done 2026-12-27, [#843](https://github.com/tedeuxx/phw/issues/843): the owner chose the Apache License 2.0. It covers
   the releases that carry the `LICENSE` file.)* *(2026-12-27: it is not the MIT default because phw is meant for a
   company to adopt, and this licence also grants patent rights.)*
3. **The managed brief is written and installed in a throwaway root, not loaded.** That a session reads it, on the
   Mac and in the cloud, waits for the canary.
4. **Cowork (76).** On the Mac, Cowork reads the managed settings by default; that mhw's rules hold there is not
   measured. Remote Cowork reads nothing from the machine, so mhw needs a plugin on the account to reach it. Cowork
   loads a plugin's skills, agents and hooks ([vendor's table](https://claude.com/docs/plugins/platform-support)), and
   whether hooks run in the remote form is to measure. Two consequences to settle first: decision 35 keeps mhw out of
   plugins, and a plugin on the account also reaches Claude Code, where it would repeat what install writes. A plugin
   carries no permission rules, so the deny list has no known way into remote Cowork. *(Later on 2026-12-26: the
   plugin exists, for project threads, with hooks in place of the deny list
   ([ADR-0079](adr/0079-a-generated-plugin-carries-phw-into-project-threads.md)). In Cowork it is not measured.)*
5. **The default effort is written where recent models ignore it.** `mhw install` writes `effortLevel` in the user
   settings, and Claude Code ignores that key there for Opus 5.5 and later. It does no harm today, because `medium` is
   those models' default. The setting has to move to one that is read.
6. **The list of decision 77 is not built.** The profile has no field for it, and the owner's own list is being settled
   with him. mhw goes on installing one MCP server, `chrome-devtools` (38, 39).
7. **The choice of apps in decision 78 is not built.** The profile has a `surfaces` list with two values, and install does
   not read it. The options are Claude Code on the machine, cloud sessions (a setup script to paste), Cowork (a plugin)
   and Chat (a text to paste). It is built with Cowork.
   Cowork alone must need no terminal, repository or administrator password. So its plugin is the base package of
   decision 79: the common rules, the hooks that Cowork accepts, the preferences and the person's list of integrations
   from decision 77. Proposed, not settled by the owner: this version proves adoption by another developer, and adoption by someone who does not
   program comes in the next one.
8. **A claude.ai project thread gets none of the protections** when measured
   ([#798](https://github.com/tedeuxx/mhw/issues/798)). *(Later on 2026-12-26: that is of an install. The account's
   plugin stands in there, with hooks in place of the deny list
   ([ADR-0079](adr/0079-a-generated-plugin-carries-phw-into-project-threads.md)).)*

### Where each decision was taken

In the owner's project thread of 2026-12-26 on claude.ai, as choices on decision cards or in his own messages. The
pull request of this revision links it.

## 1. Problem

- Configuration is split across three places (this repository, the plugin, each project), with a
  different distribution mechanism per agent harness. Manual invocation, hooks and skills behave
  differently in each one, so behaviour drifts and replication to another device is manual.
- The plugin and this repository both carry protections, and some of them overlap (secret writes and
  force-push, the one-question picker guard, stale-install checks).
- Several controls cost more than they protect. The restart guard locked the owner out and blocks
  commits after routine edits; the picker guard refuses yes/no questions; installation needs remembered
  flags and five steps per preference change.
- The front page and status text describe an old version and over-claim coverage: subagent sanitising
  and health-data detection are instruction only.
- Configuration management for agent harnesses is a high-complexity problem in its own right.

## 1a. Why the command line first

The workstation is built around the command-line agent harnesses: Claude Code, Codex CLI and Kiro CLI.

### The main reasons (owner)

1. **Speed.** A terminal session starts and responds faster than a desktop app.
2. **Responsive tiling.** Terminal windows tile cleanly with a window manager (Rectangle on macOS), so
   several sessions sit side by side and stay usable at any size.
3. **Sessions that scale.** Many sessions run in parallel. Each one is just a process, so it can run in
   its own container.
4. **The right mindset for working with AI.** The terminal frames the work as giving direct,
   executive-level instructions to a machine. The stance is *trust but verify*: every command the agent
   runs, and its output, is on screen to check.

### What the command line also makes possible

- **Configuration is files.** Files can be versioned, stamped with a release, installed by one command
  and replicated on another device. Desktop apps keep much of their configuration in their own interface
  and account.
- **Enforcement is documented and testable.** Admin-managed settings, permission rules and hooks can be
  exercised in a throwaway home in CI before they reach the owner's machine.
- **The terminal is where paste cleaning can happen**, before the agent harness sees the text.

What this leaves out, stated rather than hidden: the Claude and ChatGPT desktop apps receive the brief by
manual paste and carry no mechanical control. Windows receives only the brief and the deny floor.
Whether the IDE extensions read the same files as their command-line tools is measured in the
[enforcement matrix](#10-native-enforcement-matrix).

## 1b. Business case

### Why several agent harnesses

Running the same behaviour on three agent harnesses is the strategy that best protects a company
against changes at each vendor:

- **Cost changes:** pricing, plan limits and token rates move. Work shifts to whichever agent harness
  gives the best cost for the job, and the [worklog](#measurement-for-an-economic-drive) shows the
  numbers.
- **Feature changes:** a capability added, changed or removed in one agent harness does not stop the
  work. The same agents, commands and standards exist in the others.
- **Outages:** when one vendor is down, the session continues in another agent harness with the same
  configuration. Paid working hours are not lost waiting for a single vendor to come back, for internal
  and external collaborators alike.

This is the business reason for the single source and its rendering into each agent harness. Changing
agent harness costs one command, not a migration.

> **To be completed with the owner**, one question at a time: value proposition, audiences, costs,
> returns, metrics and risks. Also to decide: which parts are public in this repository and which stay
> private.

## 1c. Ten commandments for working with an agent harness every day

Ratified by the owner on 2026-11-01, one at a time ([#77](https://github.com/tedeuxx/mhw/issues/77)):
the six principles he added on that Issue were consolidated with the draft ten into ten, and
commandment 2 is his rewrite. They are the behavioural anchor of every agent harness on the
workstation and are carried at the top of the ~~user-level~~ common brief, [`global/AGENTS.md`](../global/AGENTS.md),
which the installer renders to Claude Code~~, Codex and Kiro~~, in the managed layer since revision 7. That revision takes
the other vendors out of commandment 1, following decision 33; the new wording is his to ratify with it. That brief is the operative copy; this
section restates it. They are instructions, not enforced by any hook.

1. **Native first, thin on top, one source for all.** Use the agent harness's own mechanisms before
   building anything custom, and render one versioned source into every machine and environment. A thin
   layer benefits most from how the agent harness evolves: each vendor improvement arrives for free,
   and there is less custom code to retest along the way.
2. **Talk plainly with your agents.** Direct instructions in, direct results out, in both directions; a
   clarifying question only when a decision truly needs one. Fewer words each way also saves tokens.
3. **No build without an agreed document.** An idea becomes a requirements document before it becomes
   code, because that document is the refined context the agents work from: a clear, agreed brief
   instead of a scattered conversation.
4. **The issue tracker is the bus; where a session runs does not matter.** Every piece of agent work is
   tied to an Issue, and sessions in any agent harness, machine or stage coordinate by reading and
   writing the tracker, not by where they run.
5. **The orchestrator talks, the agents work, each with least privilege for its purpose and full
   autonomy within it.**
6. **Defend the perimeter, teach the behaviour, clean without asking.** Hard mechanical controls only at
   the perimeter (managed layer, OS privilege, native deny rules, later the container) and only for
   irreversible or third-party harm; inside it behaviour is taught and best effort; sensitive content is
   cleaned automatically, never logged or sent back for approval.
7. **Probe, don't pretend.** Verify a claim by probing real behaviour in a throwaway environment; keep
   only mutation-checked regression tests beside the probes.
8. **Track agent harness consumption per Issue.** Every task done with an agent harness records its cost
   (tokens, model and effort) on its Issue. This builds cost observability over time, and that evidence
   can change how the workflow itself is configured: which agent harness, model and effort each kind of
   task gets.
9. **Less is more, and design the context for attention.** Plain words, simple diagrams, one decision at
   a time; the objective and hard rules where attention is strongest, small relevant context,
   distinctive markers, each agent only the context its task needs.
10. **Use conflict between agents to reach consensus.** Where it adds value, agents with opposing lenses
    disagree first and agree on one answer. When speed matters more, use fewer agents per layer of the
    workflow.

## 2. Goals and principles (from the owner)

1. **Thin protection.** In the owner's words (translated): "the smallest intervention already covers
   most of the harmful scenarios". Start small, mature through use.
2. **One layer, every agent harness.** Configuration lives at the workstation user level, not at plugin
   or project level, so one mechanism serves Claude Code, Codex and Kiro, and behaviour is managed,
   versioned and replicable across workspaces and devices.
3. **Practise corporate enforcement.** Use the same layers a corporate administrator uses
   (admin-managed settings, user settings, project settings) to learn what each agent harness can
   enforce.
4. **Soft before hard.** In the owner's words (translated): "steer the agent harness toward good
   behaviour and prevent bad behaviour". Hard locks only for irreversible or third-party harm.
   Everything else works through instructions, good defaults, automatic cleaning and visible notices.
   No grace periods or change rituals at this layer.
5. **Clean, don't ask.** Pasted sensitive content is cleaned automatically, not logged or sent back for
   approval.
6. **Golden rule: native first, the same level across agent harnesses.** Written into the user-level
   brief, so every agent in every agent harness applies it. One general behavioural baseline for every
   agent harness, built from each agent harness's own native components (agents, skills, commands,
   steering, permission rules) and preferring them. Custom code fills a gap only where no native
   component exists, and the gap is recorded in the [enforcement matrix](#10-native-enforcement-matrix).
7. **Teach rather than lock.** Hooks are mechanical locks. Keep them to the minimum and replace them with
   behaviour taught through briefs, skills and agent instructions, accepting a best-effort result. Every
   hook that remains must pass the [hook budget](#4a-hook-budget).
8. **Perimeter, not behaviour.** ~~*Draft, proposed on #77, pending the owner's ratification.*~~ *Ratified on 2026-11-01 as part of commandment 6 (#77).* In the owner's words (translated, #77): "every attempt to build
   explicit blocking of agent behaviour, or hard control over how agents behave, has proved
   ineffective. Perimeter defence is therefore the right approach." The workstation protects the
   boundary: the managed layer that only an administrator changes, the operating system's privilege
   model, and native deny rules on irreversible actions. Inside that perimeter, behaviour is taught and
   accepted as best effort. ~~Until he ratifies it, this principle is not installed anywhere~~ It is
   carried in the user-level brief as commandment 6
   ([1c](#1c-ten-commandments-for-working-with-an-agent-harness-every-day)).
9. **No per-request waivers; exceptions only through `sudo`.** In the owner's words (translated, #52):
   "no mechanical lock may require individual, temporary waiver requests unless the waiver is tied to a
   privilege level that stays valid for the whole session. `sudo`/`su` serves that purpose." A
   protection in the managed layer is changed or switched off only by an administrator with `sudo`, as
   any operating-system policy is. There is no expiring switch and no per-request exception
   ([ADR-0028](adr/0028-remove-restart-guard-and-expiring-switches-os-privilege-only.md)).
10. **GitHub is the only code host.** In the owner's words (translated, #89): "GitLab is not a target of
    this distribution; focus on GitHub only." The source-control and CI skills, the repository-settings
    standard and the prerequisites declaration name GitHub and nothing else.

### Non-goals

- Uniform mechanical enforcement on every surface. Desktop apps and Windows stay at instruction level,
  and the gap is stated.
- Tamper resistance against the owner himself.
- Legal advice. The owner's contracts govern.

## 3. Architecture: four layers

Read bottom-up. Each layer names who can change it, and the colour says the same: grey dashed, the
vendor; orange, an **administrator** only; blue, the ordinary **machine user**; green, the repository's
contributors. Layer names follow the vendors' own documentation; Claude Code and Codex call the
Workspace layer "Project". Who wins on a conflict differs per agent harness
([3a](#3a-the-element-map-on-claude-code)).

```mermaid
block-beta
  columns 1
  L5["Session (command line) · machine user"]
  L4["Workspace (git repository / multi-root) · project contributors"]
  L3["User (global) · machine user"]
  L2["Managed (admin policy) · administrator only"]
  L1["Built-in defaults: Claude Code · Codex · Kiro · vendor"]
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

*Read bottom-up. Grey dashed: vendor. Orange: administrator only. Blue: machine user. Green: project
contributors.*

**Managed versus User is administrator versus ordinary user.** The User layer lives in the owner's home
folder, so his account can change it, and so can every agent, because agents run as his user. The
Managed layer lives in a system folder owned by root, so only an administrator (`sudo`) can change it.
Agents cannot, because `sudo` is denied to them. That is why the protection core sits in Managed: no
agent can switch it off.

Precedence follows the corporate model: managed overrides user, user overrides workspace, and where two
layers disagree on a protection the stricter one wins. Kiro has no admin-managed carrier for these
controls, so it receives the user and workspace layers only (stated in the
[enforcement matrix](#10-native-enforcement-matrix)).

| Layer | Lives in | Installed by | Holds | Who can change it |
| --- | --- | --- | --- | --- |
| **Managed** (admin) | this repository | the admin-layer install, one `sudo` line | The thin protection core only ([4](#4-protection-core-managed-layer)) | root; never the agent (`sudo` is in the deny floor) |
| **User** | this repository | the installer, rendered per agent harness | Global brief, owner overlay, interaction standards ([5](#5-interaction-standards-user-layer)), working method ([6](#6-working-method-user-layer)) | the owner, through a release of this repository |
| **Workspace** | each project | the project itself | What only that project needs ~~, plus the version key ([7](#7-version-key-per-project))~~ *(struck 2026-12-24, [#700](https://github.com/tedeuxx/mhw/issues/700))* | that project's own flow |
| **Plugin** | ~~`tadeumendonca-skills`~~ `plugins/phw/`, in this repository | ~~generated by CI from this repository~~ the claude.ai account, from this repository's sources | ~~A packaged copy of the method for plugin users; never protections~~ The brief, the method and the checks a hook can carry, for sessions the installer does not reach ([ADR-0079](adr/0079-a-generated-plugin-carries-phw-into-project-threads.md)) | nobody by hand ~~(read-only mirror)~~: it is generated |

**Placement rule** (ADR-0026, ~~proposed, to be ratified~~ accepted 2026-10-11): an artifact lives in exactly one layer; a copy in
a lower layer is a defect; where two layers disagree, the stricter applies; new protection is installed
before the old copy is removed.

## 3a. The element map, on Claude Code

Claude Code is the only agent harness mhw configures ([#696](https://github.com/tedeuxx/mhw/issues/696)). One row per element type:
its native mechanism, which level wins, and the evidence. The words are those of the README's
[Current state](../README.md#current-state), which holds the detail of each control. *Measured* here means in a throwaway home, unless the row says otherwise.

| Element | Mechanism | Workstation and repository | Evidence |
| --- | --- | --- | --- |
| Brief | `~/.claude/CLAUDE.md`; a repository's `AGENTS.md` | both are read. A `CLAUDE.md` in the repository hides its `AGENTS.md` | loading *measured* (2.1.286; hiding, 2.1.296); an instruction, never *enforced* |
| Deny floor | `permissions.deny` in `managed-settings.d`; a copy in the user settings only when the admin layer is missing or incomplete | a deny at any level wins, and the admin layer cannot be overridden (*documented*) | user layer *measured*; `--setting-sources project` drops it (2.1.289). Admin layer *measured* once, in a cloud session, against a user-level allow, with the longer list of v11.0.0. The shorter list: its pattern shapes *measured* through `--settings` (2.1.358) |
| Auto mode | `permissions.defaultMode` and the `autoMode` prose rules in `managed-settings.d` | the admin layer beats the user's file (*documented*); the user can change the mode in a session | the starting mode *measured* through `--settings` (2.1.358); the prose is best effort: a model decides |
| Allow list | `permissions.allow` in the user settings; the wide part only with the admin floor | the rules of every level add up (*documented*) | *written*. It sets no permission mode |
| `gh api` rules | `permissions.allow`, for the repositories the overlay names; the refusals are in the deny floor | as the rows above | the allows *measured* in sessions of 2.1.337; the refusal patterns through `--settings` (2.1.358), but not those on secrets, rulesets and branch protection, which are *written* |
| Model default | `model` and `effortLevel` in the user settings | the repository's value wins (*documented*) | *written*; not checked in a new session |
| Hooks | `hooks` in `managed-settings.d`, or in the user settings without an admin layer: the fixed-pattern check | the hooks of every level run (*documented*) | the mechanism *measured* (2.1.289, admin layer); the check *written* |
| MCP server | `mcpServers` in `~/.claude.json`: `chrome-devtools`; a repository's `.mcp.json` | on the same name, the user's own private entry for that repository wins, then the repository's, then the user's (*documented*) | *written*; the server itself *measured* in a live probe |
| Agents | `~/.claude/agents/<name>.md`; a repository's `.claude/agents/` | on the same name, **the repository's wins**. The `name:` field decides | *measured* (2.1.357, 2026-12-23) |
| Skills | `~/.claude/skills/<name>/SKILL.md`; a repository's `.claude/skills/` | on the same name, **the user's wins** and the repository's is ignored, with no warning | *measured* (2.1.357, 2026-12-23) |
| Owner commands | a skill with `user-invocable: true` | as the skills | listing *measured* (2.1.289); typing one with an argument, 2.1.355 |
| Account preferences | **gap**: no file and no setting reaches the preferences of claude.ai, and mhw does not write them (decision 27, given up) | a repository cannot set them | *none*. The owner pastes the text by hand |

`/blueprint export` names each agent and skill that both levels define, and which one wins. How those two were measured is in the
[native enforcement matrix](native-enforcement-matrix.md).

**On any other setting**, the admin layer beats everything, session flags included; below it, session, then the repository's local file,
then its shared file, then the user's (*documented*: [settings](https://code.claude.com/docs/en/settings),
[memory](https://code.claude.com/docs/en/memory), [MCP](https://code.claude.com/docs/en/mcp)). Where a plugin ranks was not found there.

### What replaced each structure a project declared to mhw

Since 2026-12-24 ([#700](https://github.com/tedeuxx/mhw/issues/700)) mhw reads, checks and writes no file a project declares.

| Removed | What does its job |
| --- | --- |
| The merge-authority declaration in a project's `AGENTS.md`, and `mhw check --project` | GitHub rulesets with required checks on the project's own branches; the merge rules are in the `github` skill, which no project overrides |
| `docs/documentation-baseline.json` and the `docs-baseline` gate | the method's Definition of Done, read at the review gate; the project's own linters and link checks in its CI |
| The version key, `.workstation-version` | `mhw status`, which compares the installed release with the latest one and names the command that updates it |
| `mhw install --project` and a project's `.mhw/method/` | the project's own `.claude/agents` and `.claude/skills`, which Claude Code reads there. A project agent replaces the user-level one of the same name; a project skill of the same name is ignored (measured) |
| `project-policy.json`, its schema and the gates that read it | the risk rule in the `github` skill; the project's workflow, required checks and protected environments ([ADR-0015](adr/0015-master-of-first-principles-ethical-locks-on-own-aims.md), 2026-12-24 amendment, ~~waiting for the owner~~ [ratified by the owner](https://github.com/tedeuxx/mhw/issues/700#issuecomment-8047509846)) |

*Cost:* what a schema or a gate of mhw refused is now refused by the project's own CI and settings, or by a reviewer.

## 3b. Workflow

**Goal:** any idea becomes a released, verified change in any of the three agent harnesses. The owner
makes the decisions; the agents do the rest.

```mermaid
flowchart LR
  W1["Idea"] --> W2["Requirements document"] --> W3["Issues"] --> W4["Build and gate"] --> W5["Release"]
  classDef owner fill:#CFE3F2,stroke:#0072B2,stroke-width:2px,color:#1d2228
  classDef agents fill:#CDEDE2,stroke:#009E73,stroke-width:2px,color:#1d2228
  class W1,W2,W3 owner
  class W4,W5 agents
```

*Read left to right. Blue: the owner decides. Green: the agents carry the work to the end.*

### The orchestrating session

**Its one job:** to make communication between the owner and the group of agents simple. It is the
single session he talks to, and it dispatches the working method's agents ([6](#6-working-method-user-layer))
as subagents.

- **Toward the agents:** turns what he says into a minimal, sanitised brief for the right agent
  (the owner's rule that work stays separate from what is not his).
- **Toward him:** turns what the agents return into a short answer, and brings him only the decisions
  that are his, one at a time.
- **Nothing else lives at its level.** Building, reviewing, gating and ordering the work belong to the
  agents, each with its own skills and tool list. The orchestrator keeps no logic of its own beyond
  relaying.
- **It keeps its own level light.** Any task that lands on it (reading files, editing, running commands,
  research) is handed to a subagent. Its own context stays small, so the conversation with him stays
  fast and focused.
- **Where it runs:** in any of the three agent harnesses, with any model and effort. Subagents use each
  agent harness's native agent mechanism (golden rule); the gaps are measured in the
  [enforcement matrix](#10-native-enforcement-matrix).

| Step | What happens | Command | Agents | Skills |
| --- | --- | --- | --- | --- |
| 1. Idea | An interview, round by round, settles every decision; facts are looked up by the agent, decisions are his. A one-off request goes straight to a single Issue. | `/new-prd` (~~`/new-idea`~~) · `/new-issue` | product-lead, tech-lead | engineering-standards, documentation-standard |
| 2. Requirements document | The agreed target behaviour and why, versioned as `<repo>-product-requirements-document-<subject>.md`. | `/new-prd` (~~`/new-idea`~~, writes it) | tech-lead | documentation-standard |
| 3. Issues | The document is cut into vertical slices with acceptance criteria and blocking order; each slice must clear the definition of ready. | `/prd-to-issues` (~~`/idea-to-issues`~~) | agents-lead, tech-lead, product-lead | definition-of-ready |
| 4. Build and gate | The loop takes ready Issues one at a time; a builder implements with tests and checks itself; one gate verifies against the definition of done and the quality thresholds. | `/autonomy on` · `off` · `status` | scrum-master (orders), developer or agents-lead (builds), content-writer and content-reviewer (published text), quality-assurance (gate) | agents-configuration, shell, definition-of-done, quality-gates, published-voice |
| 5. Release | Slices accumulate on `rc/next`. `quality-assurance` also merges the release-candidate pull request to `main`; ~~only a high-risk one waits for the owner~~ a high-risk one too, once a release carries [ADR-0080](adr/0080-the-gate-decides-releases-and-lens-escalations-in-this-repository.md) to `main`. Its merge cuts a numeric SemVer release through CI, and the session reports the release link only once it is verified. | none (automatic) | quality-assurance; ~~the owner when the risk is high~~ | scm, ci |

### Delivery route: slices into `rc/next`, only the release candidate into `main`

*Revision 5 (2026-12-19): replaced by section 0a. `quality-assurance` executes every merge on written
criteria and a required CI; a low-risk release candidate merges without the owner, a high-risk one waits
for his go (since 2026-12-26 not in this repository, once a release carries [ADR-0080](adr/0080-the-gate-decides-releases-and-lens-escalations-in-this-repository.md) to `main`). The text below is kept as history.*

In the owner's words (translated, #52 and #60): "only make pull requests for release candidates" and
"the agents merge into `rc/next`; only the RC waits for me".

- **Slices.** Each slice is a pull request into the integration branch `rc/next`, cut from `main`. An
  agent merges it with a real merge commit, never squash, once its checks, the review gate and any
  lens the change requires pass at its current head. No owner approval is needed for that.
- **The release candidate.** When `rc/next` is mature, one pull request `rc/next` → `main` carries a
  single `semver:` label. It is the only pull request into `main`, and only the owner merges it. Its
  merge cuts the purely numeric tag and the GitHub Release ([ADR-0002](adr/0002-automatic-semver-cut-policy.md),
  unchanged: every merge to `main` still cuts a tag).
- **One release standard for every project (amended 2026-12-23,
  [his choice](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8010101221)).** The version travels in the pull request
  into the trunk, or in the release candidate where there is one. After the merge a job tags the merge commit and publishes,
  and nothing is pushed to the trunk. A project that has not moved keeps its own release workflow until one pull request
  moves all of it.
- **After it.** The owner installs the release in a fresh session and runs the canary. Only that
  release is ever installed on his machines.
- **Carrier.** The workspace brief and ~~`workspace/delivery.py`~~ `mhw delivery` (Node since #474), whose checked merge refuses a pull
  request into `main` from any branch other than `rc/next`. The rule itself is an instruction
  ([ADR-0021](adr/0021-workspace-session-intake-and-ci-publication.md), 2026-10-05 amendment).

### Measurement for an economic drive

- **What is measured:** tokens used, per model, per effort level, per Issue, recorded in a **worklog**.
- **Why:** continuous improvement of the agent harness configuration with an economic drive. Which model
  and effort a kind of work really needs is decided from cost data, not habit.
- **How (golden rule):** numbers come from each agent harness's native usage reporting or telemetry,
  wherever it exists. When an Issue closes, the agent appends one worklog entry (model, effort, tokens,
  Issue) as an instruction-driven step, not a hook. Which agent harnesses expose per-session token
  counts is measured in the [enforcement matrix](#10-native-enforcement-matrix).
- **Confidentiality:** the worklog holds numbers and Issue references only, never prompt or output content
  (the brief's rules on personal data and secrets).
- **Use:** the worklog is read when the configuration is reviewed. It informs decisions such as the
  default model and effort per agent harness (ADR-0007).
- **Version 1 has no default on entry:** the orchestrating session can start in any of the three agent
  harnesses, with any model and any effort. The worklog shows what each choice costs, and defaults are
  set later from that evidence. Slice: [#76](https://github.com/tedeuxx/mhw/issues/76).

### Session goal anchor

- **At the start of every session:** the session's objective is agreed in one line before any work
  begins. Where the agent harness has a native goal command (`/goal`), the agent teaches the owner to use
  it and the goal lives there; elsewhere the objective is stated in the first reply (golden rule:
  native first).
- **Carrier:** an instruction in the user-level brief, not a hook. It is soft: no layer can make him type
  a command.
- **During the session:** `/what-else` answers what is left against that objective. If an agent
  harness's native goal command already shows progress, the command is not built there.
- **Evidence:** all three command-line agent harnesses have a native `/goal`: listed in Claude Code
  2.1.289 and enabled as a feature in Codex 0.160.0 (measured), documented for the Kiro CLI; none was
  exercised ([enforcement matrix](#10-native-enforcement-matrix)). The instruction is the user brief's
  section *Session goal anchor*; ~~`/handover` tells a child session to anchor its objective the same way.~~
  (`/handover` was removed at [#196](https://github.com/tedeuxx/mhw/issues/196); `/handoff`, [#198](https://github.com/tedeuxx/mhw/issues/198), replaces it:
  ~~the prompt it prints opens with the native `/goal`, so the fresh session anchors the same objective.~~
  *Struck 2026-11-01 ([#198](https://github.com/tedeuxx/mhw/issues/198), owner: a fresh session does
  not start with `/goal`):* the prompt opens with the objective as plain text, and `mhw launch-line` (`launch-line.py` until #476)
  refuses one whose first line opens with `/goal`. Since [#599](https://github.com/tedeuxx/mhw/issues/599) the command
  has left the CLI and the session applies that refusal itself (`/handoff`, *Check it*).)
  `/what-else` is [#74](https://github.com/tedeuxx/mhw/issues/74). This continues
  [#11](https://github.com/tedeuxx/mhw/issues/11).

### Around the main flow

- ~~`/handover`: branches a focused child session, which anchors its objective with the native `/goal`
  where it exists, and brings its result back through a return prompt
  ([#73](https://github.com/tedeuxx/mhw/issues/73)).~~ Command removed at [#196](https://github.com/tedeuxx/mhw/issues/196); `/handoff`, [#198](https://github.com/tedeuxx/mhw/issues/198), replaces it.
- `/handoff`: prints one command that opens a fresh session continuing this one: `cd` into the
  checkout, then the agent harness's start command with the prompt inline (owner, 2026-11-01), with the
  objective, the anchored Issue, its revision, handoff state and next act re-derived from the tracker. It
  posts nothing and launches nothing (owner, 2026-10-18: print only, never publish). In the cloud it prints the prompt
  alone, and the command only when the owner names the target harness (owner, 2026-12-27)
  ([#198](https://github.com/tedeuxx/mhw/issues/198)). Typed with no argument while the session's last
  message asks the owner to act in another agent harness, it prints that harness's start command with
  the ask inline instead, and the printing session keeps running; any argument, or any doubt, gives the
  continuation ([#454](https://github.com/tedeuxx/mhw/issues/454)).
- `/blueprint`: exports a project's effective agent harness setup as a requirements document, or imports
  one after an alignment interview ([#75](https://github.com/tedeuxx/mhw/issues/75)).
- `agents-configuration` is the rulebook behind every step: which agent acts, with which skills and
  which components.

## 4. Protection core (managed layer)

| Control | What it does | Harm it addresses | Coverage |
| --- | --- | --- | --- |
| **Global brief** | Policy instructions loaded by every agent harness in every session: no third-party material, sanitise what is sent, clean proactively, report every intervention. | Employer or client material entering prompts, commits or publications; acting on an external service without the owner's go. | Claude Code, Codex, Kiro; desktop apps by manual paste. Instruction only. |
| **Paste cleaning: wrapper** (primary) | Terminal launcher for `claude`, `codex` and `kiro-cli` that redacts bracketed pastes before the agent harness sees them; typing passes through unchanged. It marks the session it cleans. The installer prints an opt-in shell start-up line, or appends it to a file the owner names. | Pasting a credential, personal data (e-mail, card, CPF/CNPJ) or a registered client or employer name. | Terminal sessions started through it, macOS and Linux. Out of reach: desktop apps, files read by path, images ([ADR-0033](adr/0033-paste-cleaning-wrapper-primary-hook-safety-net.md)). |
| **Paste cleaning: prompt hook** (safety net) | Checks the prompt before it reaches the model; can only block and show a redacted copy (hooks cannot rewrite the prompt). It passes silently in a session the wrapper marked. | The same, for sessions not opened through the wrapper. | Claude Code and Codex (Codex after the owner trusts it). The single justified hook, by the owner's decision on [#58](https://github.com/tedeuxx/mhw/issues/58) ([ADR-0033](adr/0033-paste-cleaning-wrapper-primary-hook-safety-net.md)). |
| **Client and employer terms** | ~~The owner registers the names to catch; stored salted, never in plain text.~~ *Since #589 ([ADR-0047](adr/0047-third-party-terms-judged-by-the-model.md)): no list; the model judges them, through the global brief and, on Claude Code, a `prompt`-type hook. Best effort.* | The mission's first rule. | ~~Empty until terms are registered; status shows the count, including a visible "0 terms" notice.~~ Every agent harness by the brief; the hook on Claude Code only. Status names a list or salt an earlier install left. |
| **Deny floor** | Native deny rules (counted per agent harness by the `FLOOR` lines of `install.sh --check`): `sudo`, reading `~/.ssh` and `~/.aws`, GitHub and AWS secret writes, force-push, `rm -rf`, bypass flags; it also carries the irreversible-action rules that used to live in the plugin. | Irreversible damage and credential reads. | Claude Code and Codex. Prefix match: `git -C dir push --force` is not caught. ~~*Open decision* ([#59](https://github.com/tedeuxx/mhw/issues/59)): whether it sits in the managed layer.~~ Decided on #59: rendered into the managed layer, user copy kept until that one is installed ([ADR-0016](adr/0016-user-level-deny-floor-rendered-per-harness.md), 2026-10-05 amendment). |
| **Connector access per agent** | Each agent declares its allowed tools (native per-agent tool list), so access to account connectors (mail, files, professional network) is granted per agent; a brief instruction says the same. No hook. | A subagent reading or sending through the owner's accounts. | Claude Code natively; other agent harnesses per the [enforcement matrix](#10-native-enforcement-matrix). |
| **Breaking glass** | ~~A root-owned, expiring switch; the agent only prints the `sudo` line.~~ No switch and no expiry: the administrator edits or removes the managed documents with `sudo`, as with any OS-managed policy ([ADR-0028](adr/0028-remove-restart-guard-and-expiring-switches-os-privilege-only.md), [runbook](runbooks/breaking-glass.md)). Exists only while a hook exists. | A protection misfiring with no way out. | macOS and Linux. Scope follows the paste prompt hook decision ([#56](https://github.com/tedeuxx/mhw/issues/56), [#58](https://github.com/tedeuxx/mhw/issues/58)). |
| **Stale configuration** | ~~Covered by the version key ([7](#7-version-key-per-project)) and~~ Covered by the release line of `mhw status` *(2026-12-24, [#700](https://github.com/tedeuxx/mhw/issues/700))* and the restart rule of ADR-0022 as an instruction; no restart-guard hook. | A session running on stale configuration. | All three agent harnesses, best effort. |

The protection core carries nothing that protects against no harm: code and names left from withdrawn
mechanisms are not part of it.

## 4a. Hook budget

**Target: no custom hooks.** What remains is native configuration (permission rules, agent tool lists)
and instructions. A hook stays only if all three hold:

- the harm it stops is irreversible or reaches a third party;
- no native component covers it;
- an instruction would act too late, because the harm happens before the model reads anything.

| Behaviour | Carrier in the target |
| --- | --- |
| Paste cleaning outside the wrapper | The prompt hook, which blocks only where the wrapper's marker is absent (decided on [#58](https://github.com/tedeuxx/mhw/issues/58), 2026-10-05). It is the only candidate that passes the test, because once a secret is sent the provider already has it. |
| Stale configuration | Brief instruction (ADR-0022 rule) plus `./mhw status` |
| One-question, short pickers | Owner overlay instruction, calibrated by the interaction interview ([5](#5-interaction-standards-user-layer)) |
| ~~Session-type intake~~ | ~~The workspace brief asks; native session-start context where the agent harness offers it without a hook~~ Removed on the owner's interview (#60) |
| Version-key check | Project brief instructs the agent to compare the key with the installed stamp at session start; `./mhw status` on demand |
| Irreversible actions and secret writes | Native deny rules (deny floor) |
| Connector access | Native per-agent tool lists |
| Session-start checks (open pull requests, rite cadence, stale worktrees) | The method skill `agents-configuration` tells the agent to check them at session start |
| End-of-session and dispatch checks | The rules they checked are instructions in the method skills |

Consequence: ~~`/breaking-glass` and the admin-layer hook installation exist only if the paste prompt hook
stays.~~ `/breaking-glass` is removed
([ADR-0028](adr/0028-remove-restart-guard-and-expiring-switches-os-privilege-only.md)). The admin-layer
hook installation exists only while a hook stays: the paste prompt hook (#58). ~~and the picker guard
(until #60)~~ The picker guard is removed (#60). The deny floor is native configuration, not a hook, and stays.

## 4b. Pre-authorisation for autonomy (user layer, behind the managed barrier)

In the owner's words (translated, #83): this project "also organises the pre-authorisation of the tools
and commands needed to reach the intended level of autonomy by design, relying on the protective
barrier of the proposed managed workstation."

- **One source, rendered natively.** `global/allow-list.conf`, plus the owner overlay's test suites,
  becomes Claude Code `permissions.allow` ~~and permission mode~~, a Codex rules file and `workstation`
  profile, and a Kiro `workstation` agent. Deny always wins over allow.
- **Two tiers.**

| Tier | When it is rendered | What it pre-authorises |
| --- | --- | --- |
| **Narrow** | Always | Read and inspect only: `git status`, `git rev-parse`, reading Issues and pull requests, and similar. Nothing that writes or publishes. |
| **Wide** | Only while the root-owned admin deny floor is complete for that agent harness | The full inner loop (owner, #83): ~~git read routes,~~ `git add --`, `git commit -m`, branch creation, ~~fetch,~~ the repository's own test suites by script, ~~`acceptEdits` in Claude Code and~~ `workspace-write` in Codex. A test runner executes repository code without a prompt; that is the owner's accepted trade-off. The starting mode is the admin layer's (`auto`); Claude Code runs read-only git without a rule. |

- **Never pre-authorised, in any tier:** `git push`, publishing routes (`gh pr create`, comments, `gh
  api`), `./mhw` (and the `mhw`/`workstation` commands), a shell or interpreter as a standalone entry, an option as the word right
  after `git` or `gh` (`git -c`, `git -C`, `gh -R`), `-R` or `--repo` in any position and spelling
  (`gh pr -R`, `--repo=`), a leading environment assignment (`GIT_CONFIG_PARAMETERS=… git log`), and
  tool-wide `Edit`, `Write` or `Read`. The installer refuses such an entry before writing anything
  (each case is in ~~`global/allow-list.test.sh`~~ `test/render/allow-list.test.js` since #490, mutation-checked). Other spellings it does not list
  are not claimed refused.
- **Kiro** receives the narrow tier only, because it carries no deny floor.
- **Where it lives:** the user layer, a convenience the owner can tune. The barrier it relies on is
  the managed layer ([4](#4-protection-core-managed-layer)).
- Decision record: [ADR-0031](adr/0031-pre-authorisation-allow-list-behind-the-admin-floor.md).

## 5. Interaction standards (user layer)

> ~~**To be calibrated in an owner interview before anything here is built**~~
> ~~([#60](https://github.com/tedeuxx/mhw/issues/60)).~~
> ~~The rows are a starting proposal, not decisions.~~
> Calibrated in the owner interview of 2026-10-05, recorded on
> [#60](https://github.com/tedeuxx/mhw/issues/60).

| Element | Target behaviour | Status |
| --- | --- | --- |
| Owner overlay (language, tone, escalation limits, pacing; since revision 7 also his principles and third-party rules) | Rendered into ~~each agent harness's~~ the user brief by the profile compiler; the single place for owner-specific text (no owner language hard-coded in generic code) | Agreed |
| Picker behaviour | Instruction in the owner overlay only: one question per message, a stem of at most 280 characters, reasoning in a linked artifact; a decision gets three options (one extreme, the opposite extreme, the middle ground); no hook | Decided 2026-10-05 (#60) |
| Language | Portuguese with the owner; English for everything published | Decided 2026-10-05 (#60) |
| Session-type intake | ~~Workspace brief instruction only; `workspace/session-policy.json` is the single source; the global brief keeps one generic sentence~~ Removed entirely: no hook, no command, no brief copy | Decided 2026-10-05 (#60) |
| Merge authority | Agents merge slices into `rc/next` after the review gate; only the release-candidate PR to `main` waits for the owner, and since 2026-12-19 only a high-risk one; the gate decides that one too once a release carries [ADR-0080](adr/0080-the-gate-decides-releases-and-lens-escalations-in-this-repository.md) to `main` | Decided 2026-10-05 (#60), amended 2026-12-19 (#699) and 2026-12-26 |
| MCP definition renderer | Not part of the main line; it returns as a standard if use asks for it | Agreed |

## 5a. Documentation standards (user layer, every repository)

The documentation standard for every repository on the workstation lives in one place: the
[`documentation-standard`](../method/skills/documentation-standard/SKILL.md) skill, Part I, which the
method installs at user level for Claude Code~~, Codex and Kiro~~
([#69](https://github.com/tedeuxx/mhw/issues/69)). It carries the rules first agreed here on
2026-10-05 and the owner's additions on #69:

- **Diagrams:** Mermaid only, always simple; two kinds (layer diagrams with no arrows, sequential
  diagrams as a left-to-right flow with arrows); colour encodes who can change a layer, with a
  colour-blind-safe palette and a one-line legend.
- **Names:** vendors' documentation terms for layers; plain words a speaker of any language understands.
- **Editorial line for commands.**
- **Documents:** English by default, one language per document, requirements-document file naming,
  the README mirrors the requirements document, and a rationale names the concrete problem it prevents.

This section no longer restates the rules, so a change to them is made in the skill alone.

## 6. Working method (user layer)

The method used by every project lives in this repository's user layer. Parts used only by the site
project live in `tadeumendonca-io`'s workspace layer
([#61](https://github.com/tedeuxx/mhw/issues/61)).

**Every agent, skill and command works in all three agent harnesses.** Each is rendered into the agent
harness's own native mechanism:

- Claude Code: `agents/`, `skills/` and `commands/`.
- Codex: custom agents and skills; a command is a skill with implicit invocation off.
- Kiro: custom agents, steering and skills; a command is a skill, which is a slash command in both the
  CLI and the IDE.

Where an agent harness lacks the native component, the gap is measured and stated in the
[enforcement matrix](#10-native-enforcement-matrix), never filled by a hook.

### Agents and their preloaded skills

| Agent | Role | Preloaded skills | Layer |
| --- | --- | --- | --- |
| agents-lead | Pair on agent harness configuration; names uncovered scenarios before building | agents-configuration, engineering-standards, documentation-standard, definition-of-ready, shell, scm, ci | user |
| tech-lead | Architecture, cost of choices, decision-record author | documentation-standard, agents-configuration, engineering-standards, definition-of-ready, shell, scm, ci, provisioning | user |
| developer | Builds a slice end to end with tests | definition-of-done, quality-gates, agents-configuration, engineering-standards, shell, scm, ci, provisioning | user |
| quality-assurance | Single merge gate: definition of done plus production risk | quality-gate; it loads the others it needs before a review | user |
| scrum-master | Reads the pool from the tracker itself, read-only, ranks it, names who acts next; writes nothing (#437, ADR-0052) | agents-configuration, engineering-standards, orchestration, shell | user |
| product-lead | Product and market side of the owner's public presence; uses the browser connector | agents-configuration, engineering-standards, definition-of-ready, shell | user (decided on #61, ADR-0032) |
| content-writer | Drafts what the owner publishes, in his voice, in every external channel | agents-configuration, engineering-standards, shell, published-voice | ~~user~~ project (consumer), mhw#577 / [ADR-0066](adr/0066-the-content-lane-is-project-level-in-its-one-consumer.md) |
| content-reviewer | Repairs drafts against the voice skill before the owner reads them | same as content-writer | ~~user~~ project (consumer), mhw#577 / [ADR-0066](adr/0066-the-content-lane-is-project-level-in-its-one-consumer.md) |

Optional: a calibration interview for the content agents under the wider lens (public persona and
digital marketing across all external interaction). The owner is open to it.

### Skills, grouped by category

**Capability skills carry a tool disclaimer.** The former `devops` skill is split by capability, not by
vendor (owner, #97): `scm` (GitHub), `ci` (GitHub Actions), `quality-gates` (SonarCloud for static
analysis) and `provisioning` (Terraform Cloud). In his words (translated): "naming by capability is
right, with a disclaimer inside that it is written for the selected tool and can easily be reconfigured
to other options." So each of the four opens with a disclaimer naming its current tool, and keeps
everything tool-specific in one closing *Tool section*; switching tools replaces that section only. The
renderer's suite fails on a capability skill without both.

Categories: **General** applies to any way of working; **Agile (Scrum)** is the Scrum method the loop
follows; **Public persona** is what the owner publishes; **Technical stack** holds reference patterns for
a technology stack; **Reference** holds unused patterns.

| # | Skill | What it is for | Category | Preloaded by | Layer | Why |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | agents-configuration | The loop's design and its component map | General | all ~~8~~ 6 agents (mhw#577) | user | The map of every customised agent harness component, linked to the defined agents: the rules of the agent harness and the loop. It also carries, as instructions, the session-start and end-of-session checks ([4a](#4a-hook-budget)). |
| 2 | shell | Working-file and shell discipline | General | agents-lead, tech-lead, developer, quality-assurance, product-lead~~, content-writer, content-reviewer~~ (the two left for project level, mhw#577) | user | The behavioural anchor for how agents use the shell and the terminal. It carries no rule that exists only to avoid a hook. |
| 3 | documentation-standard | READMEs, diagrams, decision records, requirements documents | General | agents-lead, tech-lead | user | The owner's documentation preferences, including [5a](#5a-documentation-standards-user-layer-every-repository). Every repository uses it. |
| 4 | engineering-standards | A non-negotiable floor plus risk-calibrated judgement | General | all ~~8~~ 6 agents (mhw#577) | user | The owner's technical preferences behind every new solution, given to the agents that build and review it. Portable to any project. |
| 5 | definition-of-ready | The bar an item clears before it is built | Agile (Scrum) | agents-lead, tech-lead, product-lead | user | Stops work from starting on undecided scope, so the owner is not pulled back in mid-build. |
| 6 | definition-of-done | What "done" means and which criteria a gate proves; includes an author's self-check section (mutation-check new assertions, run the gates before submitting) | Agile (Scrum) | quality-assurance, developer | user | Keeps "the agent finished" and "the work is done" as two different claims: the gate proves each criterion with evidence. The author's self-check lives here, not in a separate skill. |
| 7 | quality-gates | CI/CD gate policy and thresholds, with the static-analysis gate (SonarCloud) in its tool section (#97) | Technical stack | developer, quality-assurance | user | One set of thresholds that every repository's CI applies, so a merge means the same thing everywhere; project-specific thresholds stay in that project's CI. |
| 8 | scm | Source control (GitHub): repositories, pull requests, merge commits only, the PR-only path to `main`, the integration branch `rc/next`, labels, the numeric SemVer release flow, the repository-settings standard, the Claude Code GitHub App | Technical stack | agents-lead, tech-lead, developer, quality-assurance | user | Split from the former `devops` by capability (#97). Named by capability; the GitHub specifics sit in one tool section behind a disclaimer, so a tool switch replaces that section only. |
| 8a | ci | Continuous integration (GitHub Actions): workflows, required checks, runners, pinned actions, the release workflow | Technical stack | agents-lead, tech-lead, developer, quality-assurance | user | Split from the former `devops` (#97); same disclaimer and tool-section shape. |
| 8b | provisioning | Provisioning (Terraform Cloud): remote state and runs, the pipeline-only IaC floor | Technical stack | tech-lead, developer, quality-assurance | user | Split from the former `devops` (#97); same disclaimer and tool-section shape. The SonarCloud part of `devops` went to `quality-gates` (row 7). |
| 9 | published-voice | The owner's published voice and the lane from draft to published, in every channel | Public persona | content-writer, content-reviewer | ~~user~~ project (consumer), mhw#577 / [ADR-0066](adr/0066-the-content-lane-is-project-level-in-its-one-consumer.md) | The single skill that anchors both content agents: his voice in every external interaction, plus the drafting pair, the review bound and the social pair. Site release steps (preview, deploy) stay in the site project. |
| 10 | backend | Reference pattern for a BFF on Lambda | Technical stack | none (on demand) | site | The site's stack. |
| 11 | frontend | React + Vite SPA end to end | Technical stack | none | site | The site's stack. |
| 12 | cloud-infrastructure | AWS in Terraform, per service | Technical stack | none | site | The site's stack. |
| 13 | planning-poker | How the agents estimate an item's `sp:N` weight: each estimator dispatched in isolation, the median recorded | Agile (Scrum) | none (on demand) | user | Kept by the owner on #61: *"planning-poker é usado pelos agentes"* (planning-poker is used by the agents). |

### Slash commands

| # | Command | What it does | Layer | Why |
| --- | --- | --- | --- | --- |
| 1 | `/autonomy` | `on` drains the ready pool end to end; `off` finishes the slice in flight and hands control back; `status` prints the active iteration by state and points delivered against committed (in `scrum`; in `kanban` it says there is no committed figure), and writes nothing (#440) | user | The owner hands the backlog to the loop and takes it back with one word, instead of approving each in-pattern step. |
| 2 | `/new-prd`, ~~`/new-idea`~~ (renamed 2026-10-26; ~~the old name is a deprecated alias for one release~~ the old name was removed on 2026-11-20, [#524](https://github.com/tedeuxx/mhw/issues/524)) ([#71](https://github.com/tedeuxx/mhw/issues/71)) | Turns a new idea, or a plan to refine, into an agreed requirements document. Interviews the owner in rounds until every decision is settled: each round asks every question that is now answerable, each with a recommended answer; facts are looked up by the agent, decisions are his. Ends by writing the requirements document ([5a](#5a-documentation-standards-user-layer-every-repository)). | user | A plan reaches building only after shared understanding, and that understanding lands in the versioned document instead of staying in the chat. Concept from Matt Pocock's MIT-licensed skills (grilling and to-spec), adapted. |
| 3 | `/prd-to-issues`, ~~`/idea-to-issues`~~ (renamed 2026-10-26; ~~the old name is a deprecated alias for one release~~ the old name was removed on 2026-11-20, [#524](https://github.com/tedeuxx/mhw/issues/524)) ([#72](https://github.com/tedeuxx/mhw/issues/72)) | Breaks a requirements document into vertical slices, each a complete path through every layer, small enough for one fresh session and demonstrable alone; asks the owner about granularity and blocking order; opens one Issue per slice with acceptance criteria and blocked-by links. | user | Turns an agreed document into tracked scope he can sequence, so work never starts untracked. Concept from Matt Pocock's MIT-licensed to-tickets skill, adapted to GitHub Issues. |
| 4 | `/new-issue` | Captures a request as an Issue after searching for an existing decision | user | Every request becomes tracked scope before work starts, in every repository. |
| 5 | ~~`/handover`~~ ([#73](https://github.com/tedeuxx/mhw/issues/73)) | Removed ([#196](https://github.com/tedeuxx/mhw/issues/196)); `/handoff` ([#198](https://github.com/tedeuxx/mhw/issues/198)) replaces it. ~~Writes a handover prompt the owner pastes to open a new session derived from the current one. That prompt instructs the new session to write a **return prompt** for the parent session when its objective is done.~~ | user | ~~Work branches into focused child sessions and comes back without losing context. Both prompts carry only the minimum context and are sanitised under the firewall rules.~~ |
| 6 | `/what-else` ([#74](https://github.com/tedeuxx/mhw/issues/74)) | Restates the session's objective and answers what is still missing: what is done (with its evidence), what is left, what is blocked on the owner (that ask first) and the next step. | user | The owner can check at any moment how far the session is from its goal. |
| 7 | `/blueprint` ([#75](https://github.com/tedeuxx/mhw/issues/75)) | `export` writes the project's effective agent harness configuration as a requirements document; `import` brings one into another project. | user | Carries a project's setup to other projects. The text it exports, and the text it accepts, is a requirements document in the [5a](#5a-documentation-standards-user-layer-every-repository) format: target behaviour and why, in English, with Mermaid diagrams, named `<repo>-product-requirements-document-*`. Import applies nothing before an expectation-alignment interview with the person running the session. |
| 8 | ~~`/breaking-glass`~~ | ~~Prints the `sudo` line that switches a hook layer off, with expiry~~ Removed ([ADR-0028](adr/0028-remove-restart-guard-and-expiring-switches-os-privilege-only.md)): the [runbook](runbooks/breaking-glass.md) gives the `sudo` route | user | ~~Exists only if the paste prompt hook stays ([4a](#4a-hook-budget), #58).~~ No expiring waiver is allowed; `install-managed.sh --uninstall` already prints the removal line. |
| 9 | `/handoff` ([#198](https://github.com/tedeuxx/mhw/issues/198)) | *(In the cloud, since 2026-12-27: the prompt alone, unless the owner names the target harness.)* Prints one fenced block holding exactly one command the owner pastes into any terminal: `cd` into the checkout the work stands in, then the launch environment and the target agent harness's start command, with the continuation prompt inline: the objective (~~opened with `/goal`~~ plain text; a `/goal` first line is refused since 2026-11-01), the anchored Issue with its revision, handoff state and next act re-derived from the tracker. With no Issue anchored it still prints, from the objective. With no argument and a pending ask of this session for another agent harness, it targets that harness with an ask prompt instead (the result goes back to the Issue, owner-only acts stay his, the printing session keeps running; #454). The block is quoted by a script; the target is the first word of the arguments when it names an agent harness, else the one the copy was rendered for. ~~For Kiro one line before the block covers the IDE, whose `kiro chat` takes the same prompt (read from its `--help`, not run).~~ Nothing is printed around the block (2026-11-01); the Kiro IDE's `kiro chat` is named in the command's prose. | user | A heavy session continues in a clean one without losing its anchor. It prints only and posts nothing (owner, 2026-10-18); every field is one line of at most 280 characters with no machine-local path, under the worklog continuity contract. |
| 10 | `/need-me` | Answers the owner's "do you need me for anything?": gathers what is pending on him (this session, the session's Issues and pull requests, the open `owner-action` Issues in this repository) and puts each item to him one at a time under the user brief's *Escalating to the owner* and the owner overlay: a decision as one native picker with exactly three options (two extremes and the middle ground, each with risk and benefit, one recommended), an action as one line with the act and the link. Records his answer on the Issue or pull request it belongs to, then offers the next. With nothing pending it says so in one line. | user | The owner pulls every pending ask on demand, in his own words (2026-10-26): *"eu quero ter um comando aqui para te perguntar se precisa de mim para alguma coisa e entrar no modo de escalonamento de pendencias hitl com a disciplina existente hoje com 3 opcoes de resposta."* It adds no escalation rule and never manufactures an ask; it writes only the record of his answer and never merges, publishes or releases. |
| 11 | `/backlog-grooming` ([#522](https://github.com/tedeuxx/mhw/issues/522)) | One bounded *Product Backlog refinement* pass (the Scrum Guide's term; the name is the owner's): enumerates every open Issue (stopping at `--limit 200`), reads them in partitioned read-only dispatches, gives each exactly one verdict (keep, rewrite, merge, close with a named criterion, type, propose ready, owner action, cross-repository twin), writes a dated record keeping touched bodies and criteria verbatim, and puts the whole proposal to the owner as ONE activation (confirm, confirm with changes, discard) before any write. Then it applies the rulings and hands off to `/sprint-planning`; it creates no milestone. | user | The owner asked for it (2026-11-20): *"quero um comando para /backlog-grooming que inicia uma sessao onde o foco é refinar todo backlog existente"*. One confirmation for the whole pass, and no acceptance criterion lost in a merge ([ADR-0043](adr/0043-backlog-grooming-batch-confirmation-and-scrum-for-mhw.md), proposed). |
| 12 | `/welcome` ([#432](https://github.com/tedeuxx/mhw/issues/432)) | The first-run tour: one short card per owner command (what it is for and a one-line example), ending with the glossary of loop terms. The cards are generated from each command's `purpose` and `example` and the glossary's tables by `node src/render/welcome.js`, and a test fails while the tour is stale. | user | Nothing introduced the commands to a first-time user; the policy set must be replicable by other people ([blueprint-import requirements](mhw-product-requirements-document-blueprint-import-concepts.md), section 1.3). It prints only and writes nothing. |
| 13 | ~~`/session-lessons`~~ ([#441](https://github.com/tedeuxx/mhw/issues/441)) | Removed (decision 47); install removes the copy an earlier release wrote. | user | The owner kept the other eleven commands and removed only this one. |
| 14 | `/cleanup` ([#435](https://github.com/tedeuxx/mhw/issues/435)) | Clears the merged worktrees and merged local branches of the repository: a scan, read-only after a fetch, shows per class the count and the size each would free and what is kept and why, and lists a worktree with no commit of its own apart, outside the default selection; one owner confirmation covers exactly the listed items; each item is re-checked just before `git worktree remove` or `git branch -d`, never forced; a locked worktree is reported, never unlocked; the remote is not touched; the report gives names and sizes, never contents. Its proof is the merge skill's *After the merge* proof (#433). | user | The clone held 53 worktrees and 159 merged branches with the disk at 83% ([blueprint-import requirements](mhw-product-requirements-document-blueprint-import-concepts.md), section 2.2). Removing local paths is a new tool class ([ADR-0054](adr/0054-the-method-removes-local-git-paths-proven-merged.md), proposed). ~~Caches, container images and backups are the next Issue's classes.~~ Since [#436](https://github.com/tedeuxx/mhw/issues/436) the same scan and confirmation also cover the npm, pip and Go build caches, dangling images no container uses, and old install backups (not the MCP configuration backups the MCP scan reads), moved to a restorable hold, never deleted; no step reads a file's content ([ADR-0063](adr/0063-cleanup-clears-regenerable-caches-dangling-images-and-holds-old-backups.md), proposed). |

Not in the command set, because they were never designed for the owner's use of the loop: sprint
planning, sprint retrospective, sprint review, funnel review, and session start and finish commands.
Publication follows the workspace brief and the delivery gate; no command is needed for it.

### Commands in each agent harness

**Rule:** a command is something the owner invokes by hand. It is a **skill** that declares
`user-invocable: true` (decision 42); the vendor documents command files as the older form of the same
thing. One source text per command, `method/skills/<name>/SKILL.md`, is rendered.

| Agent harness | Native carrier (user level) | How the owner invokes `/new-issue` | Arguments |
| --- | --- | --- | --- |
| Claude Code | Skill `~/.claude/skills/new-issue/SKILL.md`, with `user-invocable: true` | `/new-issue fix the release script` | Yes (`$ARGUMENTS`) |
| Kiro (CLI and IDE) | Skill `~/.kiro/skills/new-issue/SKILL.md`, a slash command in both | `/new-issue fix the release script` | Free text after the name; placeholder substitution is documented for the CLI only |
| Codex (CLI and IDE) | Skill `~/.agents/skills/new-issue/`, with implicit invocation switched off so it behaves like a command | `$new-issue fix the release script`, or pick it from `/skills` | No documented syntax: the rest of the message is read as context |

- **Why Codex differs:** its native command file (custom prompts, `/prompts:name`) is deprecated by the
  vendor in favour of skills.
- **Why Kiro uses a skill, not a prompt file:** the Kiro IDE slash menu lists skills, agents and
  steering, not prompt files, and prompt-file arguments are documented for the CLI's V3 engine only. A
  skill is a slash command in both ([enforcement matrix](native-enforcement-matrix.md), finding 3). A
  Kiro skill cannot switch off implicit invocation, so its description tells the agent to run it only
  when the owner types it.
- **Claude Code note:** `/name argument` works the same from a skill as it did from a command file
  (measured in a cloud session, #757). When both exist under one name, the skill wins. Install removes
  the command file an earlier release wrote; one the owner wrote himself stays, and the skill hides it.
- **Same pattern for every command:** Claude Code and Kiro use `/name`; Codex uses `$name`.
- **Text that differs per agent harness:** one source text per command still holds. Where a command must
  name its own agent harness, its body carries the token `{{agent-harness}}`, which the renderer replaces
  in each carrier with `claude-code`, `codex` or `kiro` ([#198](https://github.com/tedeuxx/mhw/issues/198)).
  `/handoff` uses it as the default target and prints one fenced block for the target agent harness:
  `cd '<checkout>' &&`, the launch environment, then `claude '…'`, `codex '…'` or `kiro-cli chat '…'`
  with the prompt inline (the `cd` since 2026-11-01, #198).
  The owner can name another target as the first word of the arguments (`claude-code`, `claude`,
  `codex`, `kiro`, `kiro-cli`). The prompt argument is read from `claude --help` (2.1.311), `codex
  --help` (0.163.0) and `kiro-cli chat --help` (2.34.1) on the reference machine; none launched. The
  Kiro IDE's `kiro chat [prompt]` is read from `kiro chat --help` (1.3.11), not run. ~~and the Kiro output
  says in one line before the block that the IDE takes it with `kiro chat` in place of `kiro-cli chat`.~~
  *Struck 2026-11-01 (#198): nothing is printed around the block; the command's prose names the IDE.*
- **Arguments:** commands work with free text after the name, so nothing depends on syntax that Codex
  lacks.
- **Gaps:** the Codex desktop app's syntax is not documented; Kiro Web has no user-level files; Codex
  `$name` invocation is not measured.
- **Evidence:** Claude Code 2.1.289 lists the command files, and Codex 0.160.0 keeps the command skills
  out of the model-visible list (measured in throwaway homes); every Kiro cell is documented, because
  measuring it needs a login ([enforcement matrix](#10-native-enforcement-matrix),
  [#55](https://github.com/tedeuxx/mhw/issues/55)).
  [Claude Code skills and commands](https://code.claude.com/docs/en/skills) ·
  [Kiro prompts](https://kiro.dev/docs/cli/chat/manage-prompts/) ·
  [Codex skills](https://learn.chatgpt.com/docs/build-skills) ·
  [Codex custom prompts (deprecated)](https://learn.chatgpt.com/docs/custom-prompts)

### Hooks in the method

The method carries no hooks. What the plugin's hooks enforced is carried by native configuration or by
instructions, as listed in the [hook budget](#4a-hook-budget). The browser MCP server goes wherever
product-lead lands: the user level (decided on #61).

## 7. Version key per project

*Removed 2026-12-24 ([#700](https://github.com/tedeuxx/mhw/issues/700), decision 23): `mhw status` compares the installed release with the latest one instead.
This section is what was built until then.*

- **What:** a small file in each project declaring the workstation version range it needs, for example
  `>=3.1 <4`. It is a range, not an exact pin, because a device has one user-level version and several
  projects.
- **Check:** no hook. The project brief tells the agent to compare the range with the installed version
  stamp at session start, and `./mhw status` does the same on demand. Best effort by design.
- **On mismatch:** one line naming the required version, the installed version and the command to run.
  **It never blocks** (owner choice). It is made stricter only if use shows the warning is not enough.
- **Covers:** stale configuration and stale installs.
- **Coverage:** the same instruction in all three agent harnesses; `./mhw status` is the
  deterministic check.

- **As built (2026-10-05, [ADR-0030](adr/0030-version-key-and-one-entry-point.md)):** the file is
  `.workstation-version` at the project root; comparators `>=`, `>`, `<=`, `<`, `=` separated by blanks.
  The instruction sits in the **user** brief (one copy reaches every project), not in each project
  brief. The installed release is the provenance stamp ([9a](#9a-provenance-stamp-in-every-installed-file));
  `unreleased, after vX.Y.Z` compares as X.Y.Z. This repository carried `>=4.0 <5`: the release candidate cuts v4.0.0 (Issue #65). It carried `>=5.4 <6` from v5.4.0 (Issue #62), and carries `>=10.0 <11` since v10.0.0.

Slice: [#57](https://github.com/tedeuxx/mhw/issues/57).

## 8. Plugin as a generated artifact

> **Replaced 2026-12-26 by decision 83 and [ADR-0079](adr/0079-a-generated-plugin-carries-phw-into-project-threads.md).** The
> plugin is generated into `plugins/phw/` in this repository. Nothing is pushed to `tadeumendonca-skills`, and no
> credential for it is needed. The text below is the earlier plan, kept as a record.

- **Source:** the method is edited only in this repository.
- **Pipeline:** after each release, `version-main` runs a packager that builds the plugin layout
  (manifest, agents, skills, commands; never protections, and no hooks beyond the
  [hook budget](#4a-hook-budget)) and pushes it to `tadeumendonca-skills` with the same version. The push
  uses a write credential scoped to that repository only.
- **Mirror:** that repository is marked "generated, do not edit"; its README and AGENTS.md carry the
  notice, and a decision record there points here.
- **Root brief:** the generated package emits `AGENTS.md` only, never `CLAUDE.md`
  ([ADR-0037](adr/0037-agents-md-is-the-only-root-brief.md)).
- **Guard:** a CI test loads the generated package as a plugin before it is pushed.
- **Owner act:** create the credential and store it as a repository secret. The agent names it and its
  scope and never sees the value.

Slices: [#62](https://github.com/tedeuxx/mhw/issues/62),
[#63](https://github.com/tedeuxx/mhw/issues/63).

## 9. Site project (`tadeumendonca-io`)

- The plugin is disabled at project scope.
- The project keeps only its own items: site-stack skills, site commands, the browser MCP server where
  the open decision places it~~, and the version key~~ *(struck 2026-12-24, [#700](https://github.com/tedeuxx/mhw/issues/700))*.
- ~~The content agents (content-writer, content-reviewer) and the voice skill (published-voice) are not
  site items: they live at user level, because they manage the owner's public persona in every external
  interaction, not only the site ([6](#6-working-method-user-layer)).~~ *(Struck 2026-12-11, mhw#577:
  the owner ruled on [#571](https://github.com/tedeuxx/mhw/issues/571) on 2026-11-23 that the content
  lane moves to project level in its one consumer, and «Vão junto» on #577 sends `positioning-sync` and
  `funnel-review` with it.)* The content agents, `published-voice`, `content-publishing`,
  `positioning-sync` and `funnel-review` are project items of this site, ~~rendered from its
  `.mhw/method/` by `mhw install --project=<dir>`~~ kept by the site in its own `.claude/` *(2026-12-24, [#700](https://github.com/tedeuxx/mhw/issues/700))*
  ([ADR-0066](adr/0066-the-content-lane-is-project-level-in-its-one-consumer.md)). The trade it gives up:
  content work started from a session outside this repository no longer finds `content-writer` or its
  skills.
- Its README states the strategy and intent explicitly: its agent harness behaviour comes from the
  managed workstation ~~at a declared version range~~, why that is, and that the plugin is not used.
- It is changed through that repository's own delivery flow.

Slice: [#64](https://github.com/tedeuxx/mhw/issues/64).

## 9a. Provenance stamp in every installed file

Owner requirement: every agent harness customisation file the repository installs, for any of the three
agent harnesses, carries the commit SHA and the SemVer tag it came from, written automatically
([#66](https://github.com/tedeuxx/mhw/issues/66)).

- **Where it is written:** the installer and the plugin packager write the stamp at install or package
  time. Nothing is edited by hand, and the source files hold only a placeholder.
- **Format per file type:**
  - Markdown (briefs, agents, commands, steering): a comment line.
  - `SKILL.md`: a front-matter field.
  - Shell, Python, TOML and Codex rules: a `#` comment.
  - Stamp text: `managed-workstation v3.2.0 @ 1a2b3c4 — generated, do not edit`.
- **Files that cannot carry a comment:** JSON settings are shared with the owner's own settings and have
  no comment syntax, so the repository's merged entries cannot be stamped inside the file. They are
  recorded in an installed manifest (`installed.json`: file, layer, tag, SHA, content hash).
- **Which tag is stamped:** installs are made from a release tag by default. An install from an untagged
  commit stamps the nearest tag plus the SHA and the word `unreleased`, so it is never mistaken for a
  release.
- **Drift check:** `status` compares each file's stamp and content hash with the manifest and names any
  file that was edited by hand or left behind by an older version.
- ~~**Generated plugin:** every file in the `tadeumendonca-skills` mirror carries the same stamp.~~ *(struck 2026-12-26, decision 83)*
- **As built for the installers (2026-10-05, [ADR-0029](adr/0029-provenance-stamp-in-every-installed-file.md)):**
  the JSON files carry the stamp in a field the agent harness ignores (Codex `hooks.json`
  `description`; one top-level key in the Claude Code settings and admin drop-in), measured to load,
  instead of an installed manifest. `install.sh --check` and `install-managed.sh --check` report the
  stamp. `install.ps1` does the same (CI-verified on Windows). The MCP renderer stamps its launcher and
  Codex block. For the entries it writes into the apps' JSON files, it records the stamp in its own
  manifest.

## 9b. One install command, managed by the repository

Owner requirement: an easy install mechanism run from the git repository itself
([#67](https://github.com/tedeuxx/mhw/issues/67)).

- **One entry point, `./workstation`** (renamed `./mhw` on 2026-10-06, #68)**:**
  - `install [version]`: checks out the release tag (latest by default), renders the user layer for
    every agent harness found, detects the admin layer and prints its single `sudo` line only when admin
    content changed, then verifies.
  - `update`: fetches tags and installs the newest release.
  - `status`: installed version against the latest release, plus stamp and drift per file.
  - `uninstall`: removes only the files it manages.
- **One step:** remembered flags, a separate admin-layer installer, a separate profile render and
  separate check runs are not needed.
- **Version source:** git tags. The numeric SemVer releases cut by CI are what `install` and `update`
  select, and what `mhw status` compares the installed release with.
- **Boundaries:**
  - The admin layer still needs the owner's `sudo`, because the agent cannot run `sudo`.
  - Pasting the desktop-app instructions stays manual, but `status` flags when they are stale.
  - No automatic install on `git pull`: installing stays an explicit act.

- **As built (2026-10-05, [ADR-0030](adr/0030-version-key-and-one-entry-point.md)):** `install`,
  `install --admin`, `status [--verbose]`, `check`, `update [vX.Y.Z]` and `uninstall`. `install` works
  from the current checkout, writes the user layer for all three agent harnesses and moves the hooks to
  the admin layer when it detects one; `install --admin` prints the `sudo` line. `update` refuses a
  modified tracked file, fetches tags, checks out the newest numeric release (or the one given) and
  installs with that release's own code; selecting a version is `update vX.Y.Z`, not `install [version]`.
  `uninstall` removes the user layer and prints the admin layer's `sudo` removal line. `status` does not
  yet compare with the latest published release.

~~Easier distribution beyond this command (for example a bootstrap line or a package-manager formula) is a
later discussion ([#68](https://github.com/tedeuxx/mhw/issues/68)).~~
*(Struck 2026-10-06: decided on #68; see the distribution bullet below.)*

- **Distribution through npm (owner, 2026-10-06, [#68](https://github.com/tedeuxx/mhw/issues/68):
  *"siga com a adequacao da distribuicao com npm"*; [ADR-0034](adr/0034-npm-distribution-from-github-by-tag.md)):**
  - Install straight from this GitHub repository by tag:
    ~~`npm install -g github:tedeuxx/mhw#vX.Y.Z`~~
    `npm install -g --foreground-scripts github:tedeuxx/mhw#vX.Y.Z`
    (flag added 2026-10-06), or
    `#semver:^X.Y.Z`. Nothing is published to the npm registry; `package.json` is `private`.
  - The package exposes ~~the `workstation` command~~ the `mhw` command (renamed 2026-10-06;
    ~~`workstation` stays a deprecated alias for one minor~~; the alias was removed in v7, #206). On macOS and Linux it runs ~~`./workstation`~~
    `./mhw`; on Windows a small Node launcher runs `install.ps1`.
  - The npm version follows `.bumpversion.toml`, so the git tag stays the one release source.
  - The provenance stamp holds without `.git`: GitHub's archive fills in `.workstation-archive`
    (`export-subst`) with the commit and its `git describe`. Unlike a checkout, it carries no
    `-dirty`, so a locally edited package still stamps as its release (measured).
  - In an npm install, `update` prints the npm command rather than using git.
  - The admin layer still needs the owner's `sudo` line, by design.
  - The first installable tag is the first release that carries `package.json`.
  - Git clone stays the alternative.
- **npm manages every user-level resource (owner, 2026-10-06, #68:** *"a expectativa é que todos recursos
  de managed workstation instalados na maquina fossem gerenciados pelo npm diretamente."* **Agreed design,
  [ADR-0034](adr/0034-npm-distribution-from-github-by-tag.md) 2026-10-06 amendment):**
  - The package is `mhw` (multi-harness managed workstation), and so is its command. The install line keeps
    this repository's current name until the repository is renamed, a separate step.
  - `npm install -g --foreground-scripts …#vX.Y.Z` installs and updates the user layer itself through a `postinstall`, with no
    separate `mhw install`. It never prompts and never runs `sudo`. It skips a non-global install and
    says why. `MHW_METHOD=1` opts into the working method.
  - At the end it prints the admin layer's `sudo` line when that layer is absent or stale, a reminder to
    open fresh sessions, and the runtime summary. `--foreground-scripts` is part of every documented line,
    because without a terminal npm hides that output; `mhw status` repeats the admin step if it was missed.
  - Stated limits, measured with npm 11.13.0: npm runs no uninstall script, so `mhw uninstall` comes
    before `npm uninstall -g mhw`; the admin layer stays the owner's separate `sudo` step, never
    `sudo npm`; with `ignore-scripts`, nothing runs. From a tarball, `status` then says
    `installed by npm but postinstall did not run`; from GitHub the install fails and is repeated without
    it.
  - ~~Upgrading from v4.1.0 (package `personal-multi-harness-workstation-configuration`) works with the same
    line~~ *(struck 2026-10-06: npm refuses it with `EEXIST`, measured)*. Upgrading from v4.1.0: remove the v4.1.0 package first: `npm uninstall -g personal-multi-harness-workstation-configuration`, then
    install `mhw`. `status` repeats that instruction if both packages are installed.

## 9c. Prerequisites: declared and checked, never applied

Owner requirement (#89): the managed workstation manages every subscription and tool that working
this way needs. By his decision of 2026-10-05, the release candidate carries it **check-only**.

- **Declaration:** `global/prerequisites.json`, one versioned list of the tools and subscriptions
  (GitHub, the agent harness subscriptions, SonarCloud, Terraform Cloud and others), with the preferred
  settings for each, calibrated from the site project's current stack. Credentials are named by their
  variable names only; values never enter the repository.
- **Check:** `./mhw check` ~~(and `check --prerequisites` alone)~~ *(struck 2026-12-24, [#751](https://github.com/tedeuxx/mhw/issues/751))* reports, per item: present or
  missing, authenticated or not, and drift from the preferred settings (for example the GitHub merge
  standard: merge commits on, squash off). A missing required item exits non-zero.
- **Never applied by the check.** Applying settings to real accounts comes after the owner tests the
  release candidate; the one existing apply route, ~~`github-repo-settings.sh --apply`~~ `gh repo edit` with the three
  merge flags (the script was removed, #206), is his act.
- **GitHub only** for code hosting ([2](#2-goals-and-principles-from-the-owner), principle 10).
- Details: [`docs/prerequisites.md`](prerequisites.md).

## 10. Native enforcement matrix

The first deliverable, and the basis of the behavioural baseline shared by every agent harness
([#55](https://github.com/tedeuxx/mhw/issues/55)). For each
agent harness it lists the **native components** available and what each can carry: agents, per-agent
tool lists, skills, commands or prompts, steering or briefs, permission rules and admin-managed
settings. It also records what each component can impose, and what stays instruction only:

- Claude Code: agents, skills, commands, the user brief, permission rules, admin-managed settings (deny
  rules, managed plugins and marketplaces).
- Codex: custom agents, skills, prompts, `AGENTS.md`, rules, `requirements.toml`.
- Kiro: custom agents, steering, prompts, settings.
- The desktop apps.

A behaviour is brought to the same level across agent harnesses through the closest native component in
each one. Where an agent harness has none, the cell says so; it is not filled with a hook.

Each cell is labelled *documented*, *measured* or *assumed*. Measurement runs in throwaway homes. The
matrix decides the mechanism for sections 4 to 6, and it is the learning product of the "practise
corporate enforcement" goal.

The matrix itself, with its findings against this document, is
[`docs/native-enforcement-matrix.md`](native-enforcement-matrix.md) (2026-10-05).

## 11. Delivery slices

| Issue | Slice | Release | Owner act |
| --- | --- | --- | --- |
| [#55](https://github.com/tedeuxx/mhw/issues/55) | Native enforcement matrix | patch (docs) | none |
| [#56](https://github.com/tedeuxx/mhw/issues/56) | Stale configuration through the version key; breaking glass reduced to what remains | major | admin install, fresh session |
| [#57](https://github.com/tedeuxx/mhw/issues/57) | Version key, warning mode | minor | none |
| [#58](https://github.com/tedeuxx/mhw/issues/58) | Paste cleaning: wrapper first; the prompt hook per the hook budget | ~~minor or major~~ major (the hook stops judging wrapped sessions) | allow the shell start-up line |
| [#59](https://github.com/tedeuxx/mhw/issues/59) | Deny floor carries the irreversible-action rules | minor | install |
| [#60](https://github.com/tedeuxx/mhw/issues/60) | Interaction standards as instructions, after the interview | major | interview, install |
| [#61](https://github.com/tedeuxx/mhw/issues/61) | Working method at the user layer (one pull request per block) | minor each | install |
| [#62](https://github.com/tedeuxx/mhw/issues/62) | CI mirror into `tadeumendonca-skills` | minor | create the credential |
| [#63](https://github.com/tedeuxx/mhw/issues/63) | `tadeumendonca-skills` marked as generated | in that repository | none |
| [#64](https://github.com/tedeuxx/mhw/issues/64) | `tadeumendonca-io` on the workstation user level | in that repository | none |
| [#65](https://github.com/tedeuxx/mhw/issues/65) | Current-state table, decision-record index | patch | none |
| [#66](https://github.com/tedeuxx/mhw/issues/66) | Provenance stamp and installed manifest ([9a](#9a-provenance-stamp-in-every-installed-file)) | minor | install |
| [#67](https://github.com/tedeuxx/mhw/issues/67) | `./workstation` install, update, status, uninstall ([9b](#9b-one-install-command-managed-by-the-repository)) | minor | first run |
| [#68](https://github.com/tedeuxx/mhw/issues/68) | npm distribution from GitHub by tag, ~~`workstation` command~~ `mhw` command and postinstall ([9b](#9b-one-install-command-managed-by-the-repository)) | minor | first npm install |
| [#69](https://github.com/tedeuxx/mhw/issues/69) | Documentation standard, workstation-wide ([5a](#5a-documentation-standards-user-layer-every-repository)) | minor | install |
| [#71](https://github.com/tedeuxx/mhw/issues/71) | Command `/new-idea` (now `/new-prd`) | minor | none |
| [#72](https://github.com/tedeuxx/mhw/issues/72) | Command `/idea-to-issues` (now `/prd-to-issues`) | minor | none |
| [#73](https://github.com/tedeuxx/mhw/issues/73) | Command `/handover` (removed at #196) | minor | none |
| [#74](https://github.com/tedeuxx/mhw/issues/74) | Command `/what-else` | minor | none |
| [#75](https://github.com/tedeuxx/mhw/issues/75) | `/blueprint` reshaped: export and import as a requirements document | minor | none |
| [#76](https://github.com/tedeuxx/mhw/issues/76) | Per-Issue agent harness consumption record (worklog) | minor | none |
| [#77](https://github.com/tedeuxx/mhw/issues/77) | Ten commandments in the user-level brief, after ratification | minor | ratify, install |
| [#80](https://github.com/tedeuxx/mhw/issues/80) | Session-start runtime summary | minor | install |
| [#83](https://github.com/tedeuxx/mhw/issues/83) | Pre-authorisation tiers ([4b](#4b-pre-authorisation-for-autonomy-user-layer-behind-the-managed-barrier)) | minor | admin install first |
| [#89](https://github.com/tedeuxx/mhw/issues/89) | Prerequisites, check-only ([9c](#9c-prerequisites-declared-and-checked-never-applied)) | minor | none |
| [#97](https://github.com/tedeuxx/mhw/issues/97) | Capability skills `scm`, `ci`, `quality-gates`, `provisioning` | minor | install |
| [#198](https://github.com/tedeuxx/mhw/issues/198) | Command `/handoff` (print only) | minor | install |

The release column is the part each slice would cut on its own. Since 2026-10-05 a slice cuts no
release: it merges into `rc/next`, and the release-candidate pull request cuts one release for all of
them, at the highest part any of them carries ([3b](#delivery-route-slices-into-rcnext-only-the-release-candidate-into-main)).
~~Since 2026-10-06 the parts follow plain SemVer ([ADR-0002](adr/0002-automatic-semver-cut-policy.md),
2026-10-06 amendment): major only for a breaking change a consumer must act on, minor for a feature,
including adding or removing a control when no consumer has to change anything, patch for a bug fix or a change with no behaviour change (docs, tests, CI).~~
Since 2026-10-10 ([ADR-0002](adr/0002-automatic-semver-cut-policy.md), 2026-10-10 amendment): major
for a breaking change (something that worked stops working the same way for an existing user), minor
for a new functionality, patch for a bug fix or an incremental change to something that already
exists, docs, tests and CI included.
The new rule applies **forward only**, from the next release candidate on. The parts above for slices
that already shipped are not re-cut; #56 (`/breaking-glass` removed, v3.0.0) and #60 (`/session-start`
removed, v4.0.0) are breaking under the new rule as well.


Order rule: install the new protection before removing the old copy. Every installation on the machine
is the owner's act, in a fresh session.

## 12. Success criteria

- A second device reaches the same behaviour with two commands (user install, then admin install) and
  no plugin installation.
- No session in this repository is blocked by routine edits; there is no lockout during the review
  period.
- A synthetic credential pasted in a wrapper session arrives cleaned; outside the wrapper it is caught.
- Every protection appears once, in one layer; nothing is duplicated between repositories (a CI check
  enforces it).
- The README shows one current-state table whose claims match the evidence levels.
- *(Revision 7)* Another developer installs mhw from its documentation, with their own profile, and nothing personal to
  the owner reaches their machine.

## 13. Risks

- **User level applies everywhere.** Method agents and skills load in every repository on the device,
  including cloned third-party repositories. Mitigation: keep the user-level method generic and the
  site-specific parts in the site.
- **Gap during a change of layer.** Mitigation: install first, remove second; the plugin stays installed
  until the user-layer copy is verified.
- **Cross-repository credential.** Mitigation: scoped to one repository, stored as a secret, rotated by
  the owner.
- **Kiro and desktop parity.** Instruction only; stated in the matrix, not hidden.
- **Best effort is best effort.** Behaviour taught by instruction can be skipped by the model. The owner
  accepts this trade. Mitigations: keep instructions short and specific, put each rule in the component
  the agent harness loads natively, and report the evidence level honestly (an instruction is not
  enforcement).
- **Bigger repository.** The protection core stays small; the method lives in its own directory, so
  "thin" is measured on the managed layer.

## 14. Open decisions (one at a time)

1. ~~Paste prompt hook: the single justified hook, or removed ([4a](#4a-hook-budget),
   [#58](https://github.com/tedeuxx/mhw/issues/58))?~~
   Decided: kept, as the safety net for sessions not opened through the wrapper (#58; ADR-0033).
2. ~~Deny floor: in the managed layer
   ([#59](https://github.com/tedeuxx/mhw/issues/59))?~~
   Decided: yes (#59; ADR-0016, 2026-10-05 amendment).
3. ~~product-lead: user layer or site
   ([#61](https://github.com/tedeuxx/mhw/issues/61))?~~
   Decided: user level (#61, ADR-0032).
4. ~~Skill `devops`: split between user and site, or kept whole (#61)?~~
   Decided: kept whole at user level (#61), then split by capability into `scm`, `ci`, `quality-gates`
   and `provisioning`, all at user level (#97).
5. ~~Skill `planning-poker`: kept or dropped (#61)?~~ Decided: kept at user level; the agents use it
   to estimate (#61).

### Interviews owed

- ~~Interaction standards ([5](#5-interaction-standards-user-layer)), before anything there is built
  ([#60](https://github.com/tedeuxx/mhw/issues/60)).~~
  Held on 2026-10-05 (#60).
- ~~The agent runtime: local containers, cloud-ready, a web console
  ([#79](https://github.com/tedeuxx/mhw/issues/79)); a new
  idea that goes through the requirements route first.~~ Cancelled by the owner on 2026-12-24.
- Content agents under the persona-wide lens: optional; the owner is open to it.
- Business case ([1b](#1b-business-case)) ~~and the ten commandments ([1c](#1c-ten-commandments-for-working-with-an-agent-harness-every-day))~~: to be completed and ratified with the owner. The ten commandments were ratified on 2026-11-01 (#77).

Decided: connector access is granted through native per-agent tool lists, not a hook.

Separately pending in the decision-record library: the ratification of every proposed record, listed
with the other owner asks (~~the ten commandments,~~ the plugin-mirror credential for #62~~, the runtime
interview~~) in the [decision-record index](adr/README.md). Each is raised only when a slice reaches it.
