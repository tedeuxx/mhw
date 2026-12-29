# How phw is built, and why

This page says what each piece of phw is for, where it is installed, and why it stands there. It also says how the
same design maps to a company. What each control has been proven to do is in [Current state](../README.md#current-state).

## What phw is

**phw is a governance reference for working with AI agents.** It proves, on one developer's daily work, a model
that a company could adopt: one versioned baseline that sets how agents work, what they may do alone and what
stops them.

**The baseline carries the mechanisms; each developer's profile carries the rules that are theirs**, including
what they owe to employers, clients and other third parties.

**Another developer can install it without inheriting anyone's personal rules.** Every claim is stated at its
evidence level, and so is what does not work.

Today it covers Claude Code, for one developer at a time. Company-wide rollout is not covered.

## The idea behind the design

Two questions place every piece:

1. **What happens when the model gets it wrong?** If the harm cannot be undone or reaches other people, a rule that
   the model does not decide on has to stop it. Everything else is an instruction, and is called one.
2. **Who should be able to change it?** What protects others belongs to the administrator. What is taste belongs to
   the person who works on the machine.

phw runs no program of its own beside Claude Code. It writes files in the places that Claude Code already reads, so an
improvement by the vendor arrives with no work here, and removing phw leaves nothing running.

## Two layers: what is common and what is yours

phw writes in two of Claude Code's layers. One question decides where a rule goes: **should another developer follow it
too?**

| | Managed layer | User layer |
| --- | --- | --- |
| Holds | **The baseline**: what is the same for everyone. One exception: the rules a profile adds to auto mode | **The profile**: what is yours, with the method and the session defaults |
| Brief that Claude Code reads | `CLAUDE.md` in the managed folder | `~/.claude/CLAUDE.md` |
| Source in this repository | `global/` | `overlay/`, or the directory you name |
| Who changes it | An administrator, with a password | You, by editing the profile and installing again |

Two developers, You and Ana, install the same release:

| Rule | You | Ana | Layer |
| --- | --- | --- | --- |
| Never say "done" without the evidence | yes | yes | managed |
| `sudo` is refused | yes | yes | managed |
| A prompt with a credential is blocked | yes | yes | managed |
| Talk to me in | Portuguese | English | user |
| My principles | Stoic ethics | her own, or none | user |
| What I owe to my employer and clients, as an instruction | your rules | her rules | user |
| The same, as rules for auto mode's check | your rules, in `auto-mode.json` | hers, or none | managed: install adds them after the baseline's |

Ana gets the first three from phw and writes the others herself. She never sees yours.
[Install with your own profile](new-workstation.md) has the steps.

Claude Code loads the managed brief first and the user's after it. On a machine with no managed layer, the user brief
carries both, so nothing is lost. A profile with no third-party rules is allowed, and install says so: phw does not know
what a developer owes to others.

## The six pieces

| Piece | What it does | Source | When the model ignores it |
| --- | --- | --- | --- |
| **Permission rules** | Deny commands and file reads by pattern; ask before a listed connector tool reaches other people | `global/permissions.json` | Claude Code still refuses or asks |
| **Data filter** | Blocks a prompt, a push or a pull request that carries a credential or personal data | `src/hooks/pattern-check.js` | The hook still blocks |
| **Common brief** | Says when to ask, how to state evidence and what never leaves in a prompt | `global/AGENTS.md` | Nothing stops it |
| **Profile** | Says how this developer wants to work: language, principles, what they owe to others | `overlay/` | Nothing stops the brief; its auto mode rules are judged on each action, by a model |
| **Working method** | Agents and skills, loaded when a task needs them | `method/` | Nothing on the machine stops it; a repository's own rulesets and CI can |
| **Session defaults** | Model, effort, commands allowed without a question, the browser server | `overlay/` and `global/mcp/` | Not an instruction: Claude Code reads them as settings |

The permission rules and the data filter are the only ones that block. They compare text, so a command written in another way can pass: they
lower a risk and are not a wall.

## Where each piece is installed

```mermaid
block-beta
  columns 1
  P["Project: its own settings and AGENTS.md"]
  U["User layer: profile, method, session defaults"]
  A["Managed layer: common brief, permission rules, data filter"]
  V["Claude Code defaults"]
  classDef admin fill:#F9D8C4,stroke:#D55E00,stroke-width:2px,color:#1d2228
  classDef project fill:#CDEDE2,stroke:#009E73,stroke-width:2px,color:#1d2228
  classDef user fill:#CFE3F2,stroke:#0072B2,stroke-width:2px,color:#1d2228
  classDef vendor fill:#E3E5E8,stroke:#6b7178,stroke-width:2px,color:#1d2228,stroke-dasharray:5 4
  class P project
  class U user
  class A admin
  class V vendor
```

*Read bottom-up. Grey dashed: the vendor changes it. Orange: only an administrator. Blue: the machine's user. Green:
the project's contributors.*

**The managed layer**, which phw's commands call the admin layer, is on the machine's own disk, outside the user's home. There is no server and no console.

| | macOS | Linux and cloud sessions |
| --- | --- | --- |
| Common brief | `/Library/Application Support/ClaudeCode/CLAUDE.md` | `/etc/claude-code/CLAUDE.md` |
| Permission rules and hook registration | `/Library/Application Support/ClaudeCode/managed-settings.d/` | `/etc/claude-code/managed-settings.d/` |
| The filter's script and settings | `/Library/Application Support/personal-multi-harness-workstation-configuration/` | `/etc/personal-multi-harness-workstation-configuration/` |

Writing there takes the administrator's password, which is why `phw install` asks for it once. An agent runs as the
user and is denied `sudo`, so it cannot loosen its own limits. In a cloud session the agent runs as root, and file
ownership does not hold it back.

**The user layer** is `~/.claude`, which the user can edit at any time. An install without the managed layer
(`--no-admin`) puts the common brief, the deny list and the filter here, where they are weaker. The profile becomes
`~/.claude/CLAUDE.md`, read at the start of every session. To change a preference, change the profile and install
again: an edit to that file is reported as drift.

## Where phw cannot be installed: the plugin

phw was designed for sessions that read the machine's files: first the workstation, then the cloud environments, where a setup
script installs it before each session. claude.ai projects then brought threads, which improve the cloud experience that phw was
looking for: one project keeps its instructions, its memory and its files, and each piece of work gets its own thread. They also
brought a new requirement. **Of what phw installs, a thread reads only the skills**: the brief, the deny list, the hooks and the
agents do not reach it, so phw can be installed there and still protect nothing.

What a thread does read is the owner's account, and the account can carry a plugin. That is why the plugin exists, and why it is the
third step and not the first: it carries less than an install does.

| | `phw install` (workstation, regular cloud session) | The plugin (project thread) |
| --- | --- | --- |
| Deny list | Claude Code's own permission rules | a hook that reads the same list ([ADR-0079](adr/0079-a-generated-plugin-carries-phw-into-project-threads.md)) |
| Connector acts | Claude Code asks | a hook asks; not measured in a thread |
| Prompt check | credentials, personal data in a fixed format, your listed terms | credentials only |
| Push check | the commits that a push sends | the commits, or the command's text alone where the hook cannot read the checkout; in a repository that declares itself, also an open `ready` Issue ([ADR-0088](adr/0088-the-push-hook-asks-for-a-ready-issue.md)) |
| Working rules | in the managed layer, read before the first message | sent at session start; they can arrive after the first action |
| Your profile | the user layer | not in the published plugin: it goes in your account's preferences or the project's instructions. Or in a copy you build for yourself, from a checkout: `node src/plugin/build.js --mine`. Set `WORKSTATION_OVERLAY` to your profile's folder first: ~~without it, the copy takes this repository's `overlay/`, which is its owner's~~ *(2026-12-27:)* without it, the build refuses |
| Agents and skills | installed | all but `/cleanup`, which clears an installed machine; an agent answers to `phw:<name>`. The method asks the project chat to play the main session, with one thread for each Issue: `workflow`, *In a claude.ai project* |
| Files that a skill runs | on the machine | in the plugin; whether a thread's shell can reach them is not measured |
| Model and effort defaults | the user's settings | not in the plugin: each project has its own setting |

**Use one of the two in each place**, or every skill is listed twice, and the older text may answer:

- **On a workstation, the install.** Its rules are native. If the account's plugin also loads there, turn it off on that machine:
  `claude plugin disable phw@synced`.
- **In the cloud, the plugin.** The environment's setup script then does not install phw. A regular cloud session loses the native
  permission rules, and the plugin's hooks refuse in their place; that setup is not measured there yet.

**What the plugin does not cover:** the starting permission mode and the block on the bypass mode, a program whose name is built at run
time, a script file, a path with a wildcard, and a credential file that a recursive search meets. Nobody but the account's
owner is protected by it. It was measured in two project threads, on 2026-12-26: the rules
arrived, and `.env`, `rm -rf` and a forced push were refused. The question before a connector act, a regular cloud session without
the install, and Cowork are not measured.

**To put it in your account**, from v13.0.0:

1. If you uploaded a copy of phw before, remove it: claude.ai > Customize > Plugins > phw > Remove.
2. Put your profile where a thread reads it, because the published plugin holds nobody's: in your account's preferences, or
   in the project's instructions.
3. In Customize > Plugins, choose Add > Add marketplace and type `tedeuxx/phw`. That only lists phw:
   open it, click Add, and turn on *Sync automatically*.
4. Open a new thread. The plugin belongs to the account, so no project needs a setting of its own.

Installed this way on 2026-12-27, v13.0.0 loaded in a new thread and refused a read of `.env`.

The marketplace is this repository: `.claude-plugin/marketplace.json` at its root names `plugins/phw/`. The plugin has no version
number, so its commit serves as the version
([vendor](https://code.claude.com/docs/en/plugins/loading)). The vendor's page does not say which branch a personal account
reads; the default branch, `main`, is assumed. Installing from GitHub was tested with Claude Code's command line on 2026-12-26, from
`rc/next`. ~~Installing through an account, a new version reaching it, and the plugin in a second project are not tested.~~ *(Amended 2026-12-27.)* The
plugin loaded in a second project on 2026-12-27, where `/phw:need-me` ran; its refusals were not tried there. A new version reaching the
account by itself is not tested.

**To try a change, or to carry your profile inside the plugin,** build a copy with `--mine`, zip the `phw` folder that it names,
and upload the zip under Customize > Plugins > Add > Upload plugin. Use it in place of the marketplace's copy, not beside it.

Both come from the same files. `node src/plugin/build.js` writes `plugins/phw/`, and a test fails when the two differ.

## The same design in a company

The managed layer uses Claude Code's managed files, the mechanism that an organization uses for its own policy.
What changes is who delivers it: on one machine, the owner takes the part of the IT team by typing the password.
Claude Code [ranks the ways to deliver a policy](https://code.claude.com/docs/en/managed-settings#how-claude-code-combines-managed-sources):

| Order | Delivery | Who runs it | In phw |
| --- | --- | --- | --- |
| 1 | The claude.ai console (Team and Enterprise plans), or a Claude apps gateway | The organization's administrators | Not covered |
| 2 | Device management (macOS preferences, Windows registry) | The IT team | Not covered |
| 3 | Managed files on the machine | `phw install`, or any tool that copies files | This is what phw does |

- **What a company could take:** the common brief and the permission rules fit all three. The filter also needs its script on each machine.
- **What stays with each person:** the profile.
- **The trap:** by default Claude Code uses the first source that has a policy and ignores the others without a
  warning. With a company account whose console carries a policy, phw's permission rules and filter stop applying.
  `/status` names the source in use, and `managedSourcesBehavior: "merge"` applies all of them. This comes from the
  vendor's documentation; phw has not tested it.

## What this design does not do

- **An install does not protect a claude.ai project thread.** Its brief, permission rules and hooks did not apply
  there when measured ([#798](https://github.com/tedeuxx/phw/issues/798));
  [the plugin](#where-phw-cannot-be-installed-the-plugin) stands in for them, with the limits listed there. From v13.1.0, `phw status` and `phw check` say so in a thread. A regular cloud session loaded the
  brief and refused `sudo`.
- **A session reading the managed brief is not proven.** The file is written and tested in throwaway directories. The
  check on a Mac and in a cloud session is still to be done.
- **It is not the same in every app.** [What works in each app](apps.md) says what reaches each one.
- **It has not been installed by another developer.** ~~By default an install applies this repository's own profile;
  `WORKSTATION_OVERLAY` names yours, and `none` leaves it out.~~ *(2026-12-27:)* A new machine gets no profile until
  `WORKSTATION_OVERLAY` names one; the installed brief records it.
- **Under Git Bash on Windows there is no managed layer and no data filter.** WSL is Linux.
