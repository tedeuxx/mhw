# ADR-0077: The baseline brief goes to the managed layer, and personal rules go to the profile

- **Status:** accepted (the owner's [approval on PR 799](https://github.com/tedeuxx/phw/pull/799#issuecomment-8098882076), 2026-12-26)
- **Deciders:** the owner, in his project thread of 2026-12-26 ("you can split it", translated); written by Claude
- **Date:** 2026-12-26
- **Amends:** [ADR-0010](0010-global-brief-rendered-to-each-harness.md) (where the brief is installed) and
  [ADR-0018](0018-portable-personal-profile-and-unified-harness-management.md) (what a profile holds)

## Context and problem

`~/.claude/CLAUDE.md` mixed two kinds of rule. Some are for any developer who works with agents: how to state evidence,
when to ask, what never leaves in a prompt. Others are the owner's alone: his ethical foundation, the lock on his own
aims, and what he owes to his employers and clients.

The project is now a governance reference that another developer can install without inheriting anyone's personal rules
(PRD, section 0c). With one mixed file, a second developer would get the owner's ethics and contracts as their own. And
a common rule stood in a file that the user can edit or exclude.

## Decision drivers

- Another developer must be able to replace every personal rule without touching the common ones.
- A company could deliver the common part as it is.
- Native mechanisms only: Claude Code already reads a managed `CLAUDE.md`.
- No text may be lost on a machine that has no managed layer.

## Considered options

1. **Two files in two layers.** The baseline is the managed `CLAUDE.md`; the profile is `~/.claude/CLAUDE.md`. A change to
   the baseline needs an administrator password.
2. **One user file with two marked sections.** No password. Rejected: the common rules stay where the user can edit or
   exclude them, and a company has nothing to deliver as it is.
3. **The baseline as the `claudeMd` key of the managed settings.** One file fewer. Rejected: a brief of some 200 lines
   inside JSON is hard to read and to review.

## Decision outcome

Option 1.

- **The test for each rule: should another developer follow it too?** If so it is baseline, in `global/AGENTS.md`. If
  not it is profile, in `overlay/`.
- **The profile has two hand-written files beside `profile.json`:** `principles.md`, which opens with `## Principles`, and
  `third-party.md`, which opens with `## Third-party rules`. Both are optional. A file that is there and cannot be used is refused.
- **The baseline carries no third-party rule of its own**, in the brief or in auto mode's prose. It tells the agent to
  follow the profile's. Install prints one `NOTE` when a brief has none.
- **A profile's auto mode rules are in a third hand-written file, `auto-mode.json`.** `mhw install-admin` adds them after
  the baseline's in the managed settings, so they keep the layer they had. A profile only adds.
- **`mhw install-admin` writes the managed `CLAUDE.md`**, with the same stamp, hash, check and removal as its other files.
  One that mhw did not write is never replaced or removed, because it may be a company's.
- **The user brief leaves the baseline out only when the managed file carries the same text.** Without a managed layer,
  with an older baseline there, or with another owner's file, the user brief carries both.
- **The ten commandments stay in the baseline.** They say how anyone works with an agent harness.

## Consequences

- Good: a developer changes three files of their own and inherits nothing personal from the owner.
- Good: a project or a user cannot exclude the baseline (vendor's documentation, not measured).
- Bad: a change to the baseline needs the administrator password, where a user install was enough.
- Bad: it is still an instruction. The layer changes who may edit it, not whether a model follows it.
- Bad: protections that were in every install are now in a profile. A developer who writes no `third-party.md` and no `auto-mode.json` has none,
  by the owner's decision that each developer states their own.
- An install with `WORKSTATION_OVERLAY` unset still applies this repository's own profile.

## Evidence

| Claim | Level |
| --- | --- |
| The two files are written, checked, updated and removed as described | tested in throwaway homes and roots |
| A new profile leaves none of the owner's rules in the installed briefs | run once, 2026-12-26, in a throwaway home with a new profile |
| A managed `CLAUDE.md` loads before the user's and cannot be excluded | [documented by the vendor](https://code.claude.com/docs/en/memory), not measured here |
| A session reads the managed baseline on macOS and in the cloud | not measured; the canary's to show |

## Links

- [How mhw is built, and why](../architecture.md)
- [Install with your own profile](../new-workstation.md)
