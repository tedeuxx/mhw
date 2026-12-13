# Install on another workstation

This repository already installs part of the workstation policy and compiles a portable preference
profile. The unified commands, MCP management, pre-authorizations and native model/effort workflow is still a
[proposed design](adr/0018-portable-personal-profile-and-unified-harness-management.md).
The commands below install only the existing components described in the [README](../README.md#install).

## Obtain and review the source

```sh
git clone https://github.com/tedeuxx/mhw.git
cd mhw
```

Choose a reviewed release tag before applying configuration. Review the README's component and OS
coverage. Git, the intended harnesses and their own subscriptions/authentication must be available;
the policy installer does not purchase plans or sign in to accounts. ~~Python 3 is still listed as a
prerequisite until S32~~ Node.js 26 or later is the one runtime since #502 (ADR-0050): no Python,
PowerShell or `jq` (the user settings merge is Node since #491, the admin layer since #496); prerequisite detection is not yet a
unified guided flow.

## Preview without inheriting the reference owner's profile

macOS/Linux:

```sh
node bin/mhw.js install-user --overlay=none --dry-run
```

~~Windows (PowerShell or any shell; `install.ps1` until #497): `node bin\mhw.js install-windows --overlay=none --dry-run`~~
*Struck 2026-12-06 ([#606](https://github.com/tedeuxx/mhw/issues/606), ADR-0055):* on Windows, open WSL or
Git Bash and run the `sh` lines above; `install-windows` is removed.

For a personal profile, copy `global/profile/profile.example.json` into a directory you control and
edit its choices. ~~Validate and render it with the [profile compiler](../global/profile/README.md):~~
~~`node /path/to/repository/bin/mhw.js profile validate --source profile.json`, then
`... profile render --source profile.json --output .`; after an npm install, `mhw profile` was the same
command.~~ *Struck 2026-12-08 ([#596](https://github.com/tedeuxx/mhw/issues/596), the owner's ruling
«Remover agora», [ADR-0057](adr/0057-the-cli-only-distributes-six-public-commands.md)): `mhw profile` left
the CLI.* Compile it with the compiler's script, which ships in the package: from a checkout,
`node /path/to/repository/src/commands/profile.js`; after an npm install,
`node "$(npm root -g)/mhw/src/commands/profile.js"`:

```sh
cd /path/to/my-profile
node /path/to/repository/src/commands/profile.js validate --source profile.json
node /path/to/repository/src/commands/profile.js render --source profile.json --output .
```

Then pass the directory to `mhw install --overlay=PATH`. Install checks the compiled files before writing
any target and refuses a stale or uncompiled profile (ADR-0018); nothing in mhw writes the overlay.
Paths are placeholders; on Windows, use WSL or Git Bash.
Pass the generated directory with `--overlay=PATH` (on Windows too since #497; ~~`-Overlay PATH`~~ was install.ps1's) for preview, apply and check.
The repository's `overlay/` is the reference owner's profile, not a universal default for every adopter.
Hand-authored overlays remain supported; the compiler refuses to overwrite their unmarked files.
Both installers verify structured profiles before writing. ~~If you edit `profile.json`, regenerate
before installation; otherwise the stale-output check refuses the run.~~ *(A strike of 2026-12-08 said
install regenerates a stale profile itself; that was reverted the same day, #596.)* If you edit
`profile.json`, regenerate with the script's `render` before installation; otherwise the stale-output check
refuses the run. ~~Python 3.9+ must be available
when installing a structured profile, including on Windows.~~ The profile compiler is ~~`mhw profile`~~ `src/commands/profile.js` (its `check` run by `mhw install` since #596), in
Node since #479; no Python is needed (#502, ADR-0050).

## Apply and check existing components

Return to the repository root after preparing an external profile. After reviewing the preview,
macOS/Linux:

```sh
./mhw install --overlay=none
./mhw status --overlay=none
./mhw check --overlay=none
```

`./mhw install --overlay=none` in your own terminal also installs the admin layer: it asks for your
administrator password once, after RETURN. `--no-admin` leaves it out.

~~Windows (PowerShell or any shell; `install.ps1` until #497): `node bin\mhw.js install --overlay=none`,
then `node bin\mhw.js check --overlay=none`.~~
*Struck 2026-12-06 ([#606](https://github.com/tedeuxx/mhw/issues/606), ADR-0055):* on Windows, open WSL or
Git Bash and run the `sh` lines above; the native PowerShell route is removed.

Use the same overlay choice in preview, apply and check. The installer refuses unmanaged conflicts;
resolve them deliberately instead of deleting existing configuration. A successful check establishes
file/configuration agreement, not that every harness loaded or enforced the policy. Its last section
lists the prerequisite tools and subscriptions, with the manual step for each gap, and fails when a
required one is missing ([prerequisites](prerequisites.md)). Follow the
README's separate hook-trust ~~and paste-wrapper activation~~ instructions where applicable (the paste wrapper
is removed since [#590](https://github.com/tedeuxx/mhw/issues/590); there is nothing to activate).

## Restart after installation

Save a sanitized handoff before applying active customization. After installation, open a new
session in each affected harness; restart desktop applications when needed. Do not continue work
in a session that still has the old configuration. Codex hook trust remains an owner action in
`/hooks`. ~~On macOS and Linux, `mhw verify`~~ `mhw check --verify` (`mhw verify` until #596) first measures what needs no person and prints the
manual step for each item it cannot measure (#429). Then follow the disposable fresh-session canary in
[ADR-0022](adr/0022-restart-after-active-customization-changes.md) before claiming enforcement.
The macOS/Linux installer registers restart hooks for Claude Code and Codex. Kiro, Windows and
desktop routes without verified native hooks retain the same rule as instructions only.

## Current limits and updates

- Windows installs fewer controls than macOS/Linux; see the README's feature coverage.
- MCP rendering is a separate mechanism. Remote account connectors and synchronized allow/ask/deny
  permissions are not installed by the commands above.
- Slash commands for workstation management are proposed, not available commands.
- Unified model and reasoning-effort defaults remain under design; the installer does not implement
  native settings across vendors. The profile records the selected intent, which is **balanced** for
  the reference owner; exact model and effort values remain pending.
- For an update, review the new release, select it, and repeat preview, apply and check with your
  profile. Recheck behavior in fresh harness sessions.
- There is no unified rollback command yet. Existing installers preserve certain backups and managed
  markers; inspect the affected component before restoring anything. A Git checkout alone does not
  roll back installed files, credentials, account consent or external actions.
