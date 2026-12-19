# ADR-0051: `mhw install` detects the machine it runs on: the harnesses present, root, and a Claude Code cloud VM

- **Status:** ~~proposed, for the owner's ratification~~ accepted (ratified by the owner on 2026-12-19, [«Ratifica, admin grava tudo»](https://github.com/tedeuxx/mhw/issues/692#issuecomment-7870160241), which also settles the open choice: the admin layer keeps rendering every harness; the decision is his, ruled on
  [#580](https://github.com/tedeuxx/mhw/issues/580) on 2026-11-23 and 2026-12-05; this record states how it
  is carried, what was rejected and what it costs)
- **Deciders:** the owner (written by developer)
- **Date:** 2026-12-05
- **Issue:** [#580](https://github.com/tedeuxx/mhw/issues/580) (slice 1 of 4 of
  [#561](https://github.com/tedeuxx/mhw/issues/561))

## Context and problem

The cloud environments requirements document planned `mhw install --cloud`: an option that would install
the Claude Code parts inside a Claude Code cloud VM (Ubuntu, as root) and skip what the VM does not have.
The owner removed the option twice. On 2026-11-23: installing locally or in the cloud must be transparent,
the same one command everywhere, configuring the harnesses present and skipping the absent ones, and
applying the admin layer directly when it already runs as root. On 2026-12-05, asked again at intake:
*"Detectar sozinho"* (detect it by itself).

Until this record, `mhw install-user` wrote every Codex and Kiro user-layer file on every machine, and the
admin step always ran through `/usr/bin/sudo`, which a process that is already root does not need and a
minimal image may not carry. Without a terminal the admin step was never attempted, so a root run with
`--yes` ended `Partly installed`.

This passes the significance gate: it changes how a harness is supported (a harness can now be skipped)
and how the admin layer is reached.

## Decision drivers

- One command on every machine, no option (the owner's words).
- A protection must not go missing silently: if a harness skipped today is installed tomorrow, someone
  must see it.
- The existing suites, and every machine that carries all three harnesses, behave as before.

## Considered options

1. **Detection inside the user-layer installer, with no option.** `src/lib/environment.js` answers three
   questions: is Codex present (`codex` on PATH, or `CODEX_HOME`, else `~/.codex`, is a directory), is Kiro
   present (`kiro-cli` or `kiro` on PATH, or `~/.kiro` is a directory), and is this a Claude Code cloud VM
   (`CLAUDE_CODE_REMOTE=true`). `mhw install-user` asks it once, so `install`, `check`, `status` and
   `update`, which all reach the user layer through it, agree. An absent harness gets one `SKIP` line per
   file and none of its files; `--check` asks nothing of it. In a cloud VM the shell start-up step is
   skipped. `src/lib/lifecycle.js` runs the admin step directly when the process is root, with no `sudo`,
   terminal or not. *Trade-off:* a harness installed after mhw has no user-layer floor until the next
   `mhw install`. In the meantime `mhw check` names each of its files `MISSING` and `mhw status` counts them
   among the targets that differ, so the gap is reported, never silent. Claude Code is never skipped.
2. **Detection in `mhw install` only, passing a flag to the installer.** Rejected: `check` and `status` run
   the installer's `--check` without going through `install`, so in a cloud VM they would report every
   Codex and Kiro file as missing and the view would contradict the install.
3. **Skip by `CLAUDE_CODE_REMOTE=true` alone (Codex and Kiro absent in any cloud VM, present everywhere
   else).** Rejected: it contradicts the owner's words (*the harnesses present*), and it reads one vendor
   variable as a statement about two other vendors' tools.

## Decision outcome

Option 1. The admin layer is not narrowed: its stage still renders every harness (the stage home holds
both harnesses' directories), so `/etc/codex/requirements.toml` and the Kiro managed settings are written
whatever this machine carries. ~~Whether the admin layer should skip them too is left to the owner (below).~~ *(2026-12-19: the owner chose that it does not skip them, so a harness installed later starts under the floor.)*

## Consequences

- Good: the same line installs a laptop and a cloud VM; a cloud VM gets the brief, the user and managed
  Claude Code layers and nothing for absent harnesses; `mhw status` names the cloud runtime and does not
  count an absent harness against the brief; a root setup script no longer needs `sudo`.
- Good: a machine that has all three harnesses is unchanged.
- Bad: presence is a heuristic. A harness kept off PATH and never started (no home directory) reads as
  absent; one whose directory remains after an uninstall reads as present.
- Bad: as root the admin layer is written with no password; the barrier the password was is replaced by
  root itself. Tested only as unit cases: no test runs as root.
- Bad: `mhw check`'s prerequisites still list the Codex CLI as required, so in a cloud VM `mhw check`
  exits non-zero on that section alone.
- Open, for the owner: whether the admin layer in a cloud VM should also skip the Codex and Kiro
  documents; whether `install` without a terminal should proceed there without `--yes`; whether
  `CLAUDE_CODE_REMOTE=true` is set while the setup script runs (not measured).

## Links

- [Cloud environments requirements document](../mhw-product-requirements-document-cloud-environments.md),
  section 3 items 3 and 5, section 6, section 7
- [CLI native baseline requirements document](../mhw-product-requirements-document-cli-native-baseline.md),
  open question 5
- [ADR-0016](0016-user-level-deny-floor-rendered-per-harness.md) (the deny floor),
  [ADR-0025](0025-hook-layers-in-the-native-admin-layer.md) (the admin layer)
