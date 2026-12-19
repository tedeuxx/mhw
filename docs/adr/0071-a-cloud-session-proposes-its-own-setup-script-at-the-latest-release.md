# ADR-0071: A cloud session proposes its own setup script at the latest release

- **Status:** ~~proposed~~ accepted (the owner ratified it on 2026-12-19,
  [«ratifiquei a ADR-0071»](https://github.com/tedeuxx/mhw/issues/680#issuecomment-7857466962))
- **Deciders:** the owner, who set freshness as a directive on 2026-12-17 and scoped it on 2026-12-18
  ([#680](https://github.com/tedeuxx/mhw/issues/680)); written by the session agent for his ratification
- **Date:** 2026-12-18
- **Amends:** [ADR-0007](0007-session-start-model-and-effort-defaults.md) only in that the session-start
  summary it relies on now carries the latest release; nothing it decided changes

## Context and problem

The owner's directive on #680: a cloud session starts on the latest release of mhw, and a running
session checks the installed release against the latest and proposes the update.

Three facts shape how that can work in a Claude Code cloud environment:

1. The environment runs its setup script when a container is built fresh, and reuses the result of a
   previous run for about seven days, rerunning it only when the script itself changes (*documented*).
   A script that asks for "the latest" by a fixed text (`github:tedeuxx/mhw` or `#semver:>=11.0.0`) is
   therefore not rerun when a new release is published. Observed on 2026-12-18: a child session created
   after v11.1.0 was published came up on v11.0.0 (#682).
2. A running session cannot be updated in place. Its configuration was loaded at start (the restart
   rule, ADR-0022), and anything it writes is lost with its container.
3. A session can read and propose a change to its own environment: the harness exposes an environment
   read tool and an update tool whose approval prompt is shown to the owner every time, in every
   permission mode (*documented* in the tools' own descriptions; used once on 2026-12-18, when the owner
   approved the script change to `#semver:>=11.1.0`).

A fourth case came up on 2026-12-18: a session on the `Default` environment, which has no setup script,
had no mhw at all (`workstation none`, no deny floor, Node 22 against `engines.node >=26`). "Behind" is
not the only failure; "absent" is the worse one, and in that case no user brief of mhw is loaded to
carry any instruction.

`mhw status` showed only the installed release, so no session could know it was behind.

## Decision drivers

- The fix must reach the next session, since the running one cannot be changed.
- No widening of what a session may do on its own: the owner approves every environment change.
- Hooks only for existential risk (ADR-0035): freshness is not one.
- Never a false "current": a release that cannot be read is said as not read.
- Report at the real evidence level: what is *written and tested* here is not *measured* in a cloud.

## Considered options

1. **`mhw status` names the latest release and the fix; the session proposes it** (chosen).
   `mhw status` reads the latest published release with `gh api repos/tedeuxx/mhw/releases/latest`
   (REST: a cloud VM refuses gh's GraphQL commands and serves `gh api`) and says `current`, `BEHIND`,
   `NOT INSTALLED` or `not read (<reason>)`, with one `fix:` for where it runs. In a cloud VM the fix
   is a setup script whose floor is the latest release (`npx -y 'github:tedeuxx/mhw#semver:>=X.Y.Z'
   install --yes --method`): the changed text clears the cached setup, so the next fresh container
   installs that release. The global brief tells the session to propose that fix through the
   environment tools in its first reply; the approval prompt is the owner's decision. Locally the fix
   is `mhw update`. Trade-off: one owner approval per release, and the running session stays on the
   old release; the gain is a fresh next session with no new permission and no hook.
2. **A setup script that does not change between releases** (`github:tedeuxx/mhw`, the default
   branch, which is the latest release since only the release candidate merges into `main`). No
   approval per release. Rejected: the cached setup is reused for up to a week because the script
   text never changes, which is exactly the lag observed on #682.
3. **A SessionStart hook that runs `mhw update`.** Considered on #680 and set aside: it cannot update
   the running session, its writes are lost with the container, and hooks are reserved for existential
   risk (ADR-0035).
4. **Let the session update the environment without asking.** Not available and not wanted: the
   update tool always asks, and an agent changing what every future session runs on its own judgement
   is the kind of widening the policy floor leaves to the owner.

## Decision outcome

Option 1.

- `mhw status` (both views) names the latest release beside the installed one and, when behind or
  absent, the one fix for where it runs. The summary keeps its ten-line limit: the latest release
  rides on the workstation item.
- The global brief's session-start summary section tells the session to propose that fix in its first
  reply, as one action, through the environment tools in a Claude Code cloud session.
- **The no-mhw case.** Where mhw is absent no user brief is loaded, so the instruction must come from a
  carrier loaded without mhw. Two exist:
  - a repository's own root brief: in this repository the root `AGENTS.md` tells a session here to run
    `./mhw status --summary` from the checkout and propose its fix; another repository is covered only
    if its own root brief says the same, which this record does not require;
  - the owner's account-level preferences on claude.ai, which reach a Claude Code cloud session
    (*observed* once: the 2026-12-18 session's context carried them). This repository renders
    `overlay/desktop-instructions.md` for the desktop surfaces, and since this change it holds the
    Freshness paragraph; whether and how the owner pastes it into his account preferences is his act.
    The no-mhw trigger reads the `managed-by` line of the user brief *file*, so the comment at the top of
    that rendering, pasted whole, does not suppress it.
  Until one of them is in place, a cloud session in another repository with no mhw has nothing that tells
  it to propose the setup script. That residual is declared here, not hidden.
- **No repeat proposal.** A session skips the proposal when the environment's script already names the
  latest release as its floor: the change is made, and the running session stays behind until the next.
- Codex and Kiro clouds come after the Claude family (the owner's order on #680); their mechanisms
  differ (Codex has a maintenance script that runs on a cached resume, *documented*) and are not
  decided here.

## Consequences

- Good: a session knows it is behind or bare, and the owner gets one approval that makes the next
  session current. No new permission, no hook. The reader uses REST, so it works in the cloud VM.
- Good: the reader never says "current" on a failed read.
- Bad: one approval per release, and the session that finds the gap stays on the old release.
- Bad: the latest-release read needs `gh` signed in; elsewhere it says `not read (gh not found)` or
  similar, and no fix is proposed.
- Bad: outside this repository, a cloud session with no mhw is covered only once that repository's root
  brief or the owner's account-level preferences carry the instruction.
- Evidence: the status reader and its rendering are *written and tested*; the brief paragraph is
  *written*; whether a session follows it, and whether a fresh container after the script change
  starts on the new release, are *not measured* by this record (the 2026-12-18 session on the changed
  script did start on v11.1.0, recorded on #680, which is one observation, not a measurement).

## Links

- [#680](https://github.com/tedeuxx/mhw/issues/680) (parity and freshness), [#682](https://github.com/tedeuxx/mhw/issues/682)
  (the v11.0.0 container observed after v11.1.0)
- [ADR-0007](0007-session-start-model-and-effort-defaults.md), [ADR-0022](0022-restart-after-active-customization-changes.md),
  [ADR-0035](0035-workstation-blueprint-reconciliation.md)
- Code: `src/lib/readers/latest-release.js`, `src/commands/status.js`; brief: `global/AGENTS.md`,
  section "Session-start runtime summary"
