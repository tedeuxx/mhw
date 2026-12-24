# ADR-0055: Windows means WSL or Git Bash; the native Windows installer is removed

- **Status:** ~~proposed, for the owner's ratification~~ accepted (ratified by the owner on 2026-12-19, [«sim, ratifico a ADR-0055»](https://github.com/tedeuxx/mhw/issues/692#issuecomment-7870182015); the decision is his, ruled on
  [#606](https://github.com/tedeuxx/mhw/issues/606) on 2026-11-23; this record states how it is carried,
  what was rejected and what it costs)
- **Deciders:** the owner (written by developer)
- **Date:** 2026-12-06
- **Issue:** [#606](https://github.com/tedeuxx/mhw/issues/606) (CLI v11, slice 2c of the
  [CLI native baseline requirements](../mhw-product-requirements-document-cli-native-baseline.md))

## Context and problem

Until this record mhw had two installers for the user layer. On macOS and Linux, `mhw install`, `check`,
`status` and `uninstall` ran `mhw install-user` (`src/commands/install-user.js`). On Windows, `src/cli.js`
mapped `install`, `check` and `status` onto `mhw install-windows` (`src/commands/install-windows.js`, #497;
it was `global/install.ps1`), refused `uninstall`, `install --admin`, `verify` and the npx route, and
printed its own usage line. The Windows installer was a second implementation of the same layer with
fewer steps (no hooks, no allow list, no uninstall), its own tests, its own golden transcripts (S27) and
its own CI step under PowerShell.

The owner ruled on #606 on 2026-11-23, translated from Portuguese: *"mhw's Windows compatibility should be
based on WSL or Git Bash"*; asked what then happens to the native path, he chose **«Só WSL/Git Bash»** and
added: *"that way it simplifies."* The decision record on #606 (its consequences, below his quoted words)
names the change a break of the public interface, so a major.

This passes the significance gate: it changes how an operating system is supported and removes a command.

## Decision drivers

- One implementation of the user layer, so a control added on macOS and Linux reaches Windows without a
  second port.
- The CLI's public interface (ADR-0002, 2026-11-23 amendment): a removed command is a major, and the word
  must not fail silently.
- Report at the real evidence level: WSL and Git Bash are two different routes and are measured separately.

## Considered options

1. **Remove the native path; Windows runs the same commands under WSL or Git Bash (chosen).** `src/cli.js`
   has one route on every OS. `mhw install-windows` exits 2 with one line naming WSL and Git Bash, and runs
   nothing. Under Git Bash the node is the Windows node (`process.platform` is `win32`): `mhw install-user`
   then registers no fixed-pattern hook, because the hooks' `/bin/sh -c` command lines name POSIX paths
   (`/usr/bin/env`, the node, the script) that the Windows node cannot check or name, and says so in one
   `NOTE` line without failing the install. Trade-off: Git Bash gets the user layer without the prompt
   check, as the native path had none; the full set needs WSL.
2. **Keep `mhw install-windows` as an internal fallback for PowerShell and cmd.** Rejected: it keeps the
   second implementation and its tests, which is what the owner removed, and it would leave a Windows shell
   the owner did not name supported by default.
3. **Refuse to run on a Windows node at all, so only WSL is supported.** Rejected: the owner named Git Bash,
   and the user layer works there.

## Decision outcome

Option 1.

- `src/commands/install-windows.js`, its tests (`test/install/windows*.test.js`, `test/helpers/s27-windows.js`)
  and its golden transcripts (`test/golden/S27/`) are deleted. `src/cli.js` keeps no platform mapping;
  `WORKSTATION_LAUNCHER_PLATFORM`, which let tests run the mapping on every runner, is gone with it. The
  S01 parity cases that ran the mapping are retired in `test/golden/S01/cases.json`, each with this reason.
- `mhw install-windows` is refused by name (exit 2, nothing written), so a user with an old instruction
  meets the route that replaced it.
- `mhw status` names the fixed-pattern check's prompt hook as `fixed-pattern check (<harness>)` on its
  hooks line, no longer `paste filter`; the wrapper that name also covered left with #590. The S22 golden
  reads both names as one, declared in its `expected-differences.json`.
- The windows CI job runs the npm package under Git Bash on a Windows runner (git archive, `npm pack`,
  `npm install -g` into a throwaway prefix), then `mhw install --yes --method`, `check`, `status`,
  `verify --overlay=none` and `uninstall --yes` with a throwaway HOME and no overlay. It asserts the NOTE line
  and the absence of a `/hooks` step in the install output, `brief: installed in 3/3` in status, verify's one
  `prompt hooks` line (on a Windows node the three prompt-hook items do not apply, so none is printed and no
  MANUAL step names `/hooks`), the absence of the NOTE in the uninstall output, and the refusal of
  `install-windows`. Verify's exit and its other items are printed, not asserted. It replaces the
  PowerShell step and the native installer's suites.
- WSL is Linux: the ubuntu legs of the node and suites jobs stand in for it, and that is stated where the
  claim is made. No WSL distribution is started in CI.

## Consequences

- Good: one user-layer installer. Windows under Git Bash gains `uninstall`, the allow list ~~and the Claude
  Code term check (`prompt`-type, no node or script)~~, which the native path did not carry. *(Amended
  2026-12-20, #733: the `prompt`-type term check is retired by ADR-0072; a listed term is matched by the
  fixed-pattern check's prompt hook, which Git Bash does not register.)*
- Good: the PowerShell step, the last `shell: pwsh` in this repository's workflows, is gone.
- Bad: a user who ran `mhw install` from PowerShell or cmd has no supported route; the same code runs there
  (it is the same Windows node as under Git Bash), but only Git Bash is measured.
- Bad: under Git Bash no fixed-pattern hook is registered, so a pasted credential is not caught on submit
  there. That is a declared gap, as it was on the native path, not a regression.
- Bad: what runs under Git Bash is measured only by the windows CI job, with no agent harness installed
  on the runner: *written and CI-tested*, not loaded or enforced anywhere. WSL is not measured at all
  beyond its Linux stand-in. Under Git Bash the model pins (the job runs with no overlay), `mhw update` (now the npm
  update itself, as on macOS and Linux) and `verify`'s harness checks are not measured.
- Neutral: the user-layer suites still skip on a Windows runner, because their throwaway trees are POSIX;
  `test/install/windows-git-bash.test.js` runs the win32 branch of install-user on a POSIX runner with
  `process.platform` read as `win32`, a simulation of the platform word only.

## Amends

Each record below carries an appended 2026-12-06 amendment pointing here. Its sentences that state the native
Windows path as current are struck in place, each with a pointer here. Three kinds of sentence still name the
removed files and stay unstruck, because they are true of their date: a quotation of the Issue a record
answered (ADR-0016's context), a record's list of links, and a statement of what an earlier amendment
removed (ADR-0035's 2026-10-18 amendment).


- [ADR-0016](0016-user-level-deny-floor-rendered-per-harness.md), [ADR-0034](0034-npm-distribution-from-github-by-tag.md)
  and [ADR-0035](0035-workstation-blueprint-reconciliation.md)'s 2026-10-11 Windows parity amendment: the
  Windows installer they name (`install.ps1`, then `mhw install-windows`) is removed; Windows runs
  `mhw install-user` under WSL or Git Bash.
- [ADR-0047](0047-third-party-terms-judged-by-the-model.md): "`mhw install-windows` installs no hook" no
  longer applies; ~~under Git Bash install places the `prompt`-type term check too (written, not measured)~~
  *(struck 2026-12-20, #733: that check is retired by [ADR-0072](0072-listed-terms-matched-locally-the-model-judge-retired.md); install now removes an earlier entry instead)*.
- [ADR-0053](0053-install-records-every-write-in-a-journal.md): Windows is no longer "never reached"; under
  Git Bash `mhw install` is the journaled install.

## Amendment 2026-12-08: `verify` is `check --verify` ([#596](https://github.com/tedeuxx/mhw/issues/596))

The owner ruled on #596 that the CLI keeps six public commands
([ADR-0057](0057-the-cli-only-distributes-six-public-commands.md)), so `mhw verify` became
`mhw check --verify`. Where this record names `verify` as a command the windows CI job runs (Decision
outcome, Consequences), read `check --verify --overlay=none`: the job runs that, and asserts the same one
`prompt hooks` line. Nothing else in this record changes.

## Amendment 2026-12-22: CI does not run on Windows, and runs on macOS on the release candidate only ([#759](https://github.com/tedeuxx/mhw/issues/759), ~~proposed~~ accepted)

~~**Proposed, for the owner's ratification.**~~ **Accepted with the merge of the pull request that marks it, under the owner's [standing authorization](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8038442547) of 2026-12-24, as it carries out decision 45 of revision 6.** The direction is his: [PRD](../mhw-product-requirements-document-project.md) decision 45. Nothing above is rewritten; where
this record names the windows CI job as what measures Git Bash, this amendment replaces it once ratified.

- **Linux** runs every suite on every pull request.
- **macOS** runs only on the pull request into `main`, in three jobs, `macos-node`, `macos-suites` and
  `macos-canary`. `delivery-ci` accepts them as skipped on a pull request into `rc/next` and fails when one
  is skipped, failed or was cancelled on a pull request into `main`.
- **Windows** has no job. The windows job and the Windows legs of the `node` and `profiles` jobs are removed.
  Windows still means WSL or Git Bash; that decision does not change.

**Rejected:** keeping macOS on every slice, which finds a macOS defect one step earlier and pays for macOS
runners on every push.

**Consequences.**

- Good: a slice waits for Linux only.
- Bad: a defect only macOS shows is found at the release candidate, among all the slices it carries. The
  golden suites recorded on macOS compare only there. The optional local pass on the Mac
  ([ADR-0068](0068-a-local-pass-marker-at-the-head-is-a-review-precondition.md)) is the one earlier check.
- Bad: Git Bash support becomes *written*, no longer *CI-tested*. A break there is found by whoever runs it.
- Bad: the owner chose on 2026-11-07 to run the install canary on every pull request
  ([ADR-0015](0015-master-of-first-principles-ethical-locks-on-own-aims.md), Links). Its Linux half still
  does; its macOS half does not.

**Evidence level.** *Written and tested*: `test/ci/delivery-ci.test.js` runs the workflow's own script on each
result, base branch and job, mutation-checked. The workflow has not run on GitHub at this change.

## Links

- [#606](https://github.com/tedeuxx/mhw/issues/606), the owner's decision of 2026-11-23 on it.
- [#497](https://github.com/tedeuxx/mhw/issues/497): `install.ps1` became `mhw install-windows`.
- [#588](https://github.com/tedeuxx/mhw/issues/588): the fixed-pattern check's hooks.
- [CLI native baseline requirements](../mhw-product-requirements-document-cli-native-baseline.md), section 5.
