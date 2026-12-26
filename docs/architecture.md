# How mhw is built, and why

This page says what each piece of mhw is for, where it is installed, and why it stands there. It also says how the
same design maps to a company. What each control has been proven to do is in [Current state](../README.md#current-state).

## What mhw is

**mhw is a governance reference for working with AI agents.** It proves, on one developer's daily work, a model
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

mhw runs no program of its own beside Claude Code. It writes files in the places that Claude Code already reads, so an
improvement by the vendor arrives with no work here, and removing mhw leaves nothing running.

## The five pieces

| Piece | What it does | Source | When the model ignores it |
| --- | --- | --- | --- |
| **Permission rules** | Deny commands and file reads by pattern; ask before a listed connector tool reaches other people | `global/permissions.json` | Claude Code still refuses or asks |
| **Data filter** | Blocks a prompt, a push or a pull request that carries a credential or personal data | `src/hooks/pattern-check.js` | The hook still blocks |
| **Brief and profile** | Say when to ask, how to state evidence, and how this developer wants to work | `global/AGENTS.md` and `overlay/` | Nothing stops it |
| **Working method** | Agents and skills, loaded when a task needs them | `method/` | Nothing on the machine stops it; a repository's own rulesets and CI can |
| **Session defaults** | Model, effort, commands allowed without a question, the browser server | `overlay/` and `global/mcp/` | Not an instruction: Claude Code reads them as settings |

The first two are the only ones that block. They compare text, so a command written in another way can pass: they
lower a risk and are not a wall.

## Where each piece is installed

```mermaid
block-beta
  columns 1
  P["Project: its own settings and AGENTS.md"]
  U["User layer: brief and profile, method, session defaults"]
  A["Admin layer: permission rules, data filter"]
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

**The admin layer** is on the machine's own disk, outside the user's home. There is no server and no console.

| | macOS | Linux and cloud sessions |
| --- | --- | --- |
| Permission rules and hook registration | `/Library/Application Support/ClaudeCode/managed-settings.d/` | `/etc/claude-code/managed-settings.d/` |
| The filter's script and settings | `/Library/Application Support/personal-multi-harness-workstation-configuration/` | `/etc/personal-multi-harness-workstation-configuration/` |

Writing there takes the administrator's password, which is why `mhw install` asks for it once. An agent runs as the
user and is denied `sudo`, so it cannot loosen its own limits. In a cloud session the agent runs as root, and file
ownership does not hold it back.

**The user layer** is `~/.claude`, which the user can edit at any time. An install without the admin layer
(`--no-admin`) puts the deny list and the filter here, where they are weaker. The brief and the profile become one file,
`~/.claude/CLAUDE.md`, read at the start of every session. To change a preference, change the profile and install
again: an edit to that file is reported as drift.

## The same design in a company

The admin layer uses Claude Code's managed settings, the mechanism that an organization uses for its own policy.
What changes is who delivers it: on one machine, the owner takes the part of the IT team by typing the password.
Claude Code [ranks the ways to deliver a policy](https://code.claude.com/docs/en/managed-settings#how-claude-code-combines-managed-sources):

| Order | Delivery | Who runs it | In mhw |
| --- | --- | --- | --- |
| 1 | The claude.ai console (Team and Enterprise plans), or a Claude apps gateway | The organization's administrators | Not covered |
| 2 | Device management (macOS preferences, Windows registry) | The IT team | Not covered |
| 3 | Managed files on the machine | `mhw install`, or any tool that copies files | This is what mhw does |

- **What a company could take:** the permission rules fit all three. The filter also needs its script on each machine.
- **What stays with each person:** the profile.
- **The trap:** by default Claude Code uses the first source that has a policy and ignores the others without a
  warning. With a company account whose console carries a policy, mhw's permission rules and filter stop applying.
  `/status` names the source in use, and `managedSourcesBehavior: "merge"` applies all of them. This comes from the
  vendor's documentation; mhw has not tested it.

## Proposed: the baseline moves to the admin layer

*Not decided and not built.* The brief still mixes rules for any developer with rules that are its owner's, in a file
that the user can edit or exclude. The proposal separates them:

| Content | Goes to | Why |
| --- | --- | --- |
| Rules for any developer | The managed `CLAUDE.md`, beside the permission rules | A project or a user cannot exclude it with [`claudeMdExcludes`](https://code.claude.com/docs/en/memory#exclude-specific-claude-md-files), and a company could deliver it as it is |
| One developer's rules: language, tone, ethics, third parties | The profile, in `~/.claude/CLAUDE.md` | Nobody else inherits them |

It would still be an instruction, not a control. Its cost is a password for each change of the baseline, and a new file
to prove on macOS and in the cloud.

## What this design does not do

- **It does not protect a claude.ai project thread.** mhw installs there, but its brief, permission rules and hooks
  did not apply when measured ([#798](https://github.com/tedeuxx/mhw/issues/798)). A regular cloud session loaded the
  brief and refused `sudo`.
- **It has not been installed by another developer.** By default an install applies this repository's own profile;
  `WORKSTATION_OVERLAY=none` leaves it out.
- **Under Git Bash on Windows there is no admin layer and no data filter.** WSL is Linux.
