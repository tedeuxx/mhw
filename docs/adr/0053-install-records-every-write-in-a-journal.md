# ADR-0053: `mhw install` records every write in a journal, and `mhw status` names a run that stopped part-way

- **Status:** proposed, for the owner's ratification (the direction is his, *"record and recover"*, in the
  [requirements document](../mhw-product-requirements-document-blueprint-import-concepts.md#11-recoverable-install);
  the journal's shape, what it leaves out and the interim recovery command are the agents')
- **Deciders:** the owner (written by developer)
- **Date:** 2026-12-06
- **Issue:** [#550](https://github.com/tedeuxx/mhw/issues/550) (slice (a) of
  [#428](https://github.com/tedeuxx/mhw/issues/428); slice (b), `mhw recover`, is
  [#551](https://github.com/tedeuxx/mhw/issues/551))

## Context and problem

`mhw install` says what will change, waits for RETURN and keeps a backup of most files it replaces. An
install that stops part-way (a refused password, an error, an interrupt) left nothing that says which files
it had already written, so neither the owner nor a later command could tell a finished install from a
half-done one, nor roll one back. The owner's answer is to record and recover. This record covers the
recording and the status line; the roll-back is #551.

It passes the significance gate: it adds a control (a record of every write the installer makes) and a new
file the installer keeps on the station.

## Decision drivers

- The record must never hold file content: the brief, the settings and the backups it describes can carry
  the owner's own text, and the workstation keeps no copy of it outside the files themselves (ADR-0005,
  ADR-0008).
- A write must be recorded *as it happens*, so that a run killed between two writes still says what it
  touched; a summary written at the end is lost with the run it describes.
- The roll-back (#551) needs, per file: the path, whether it existed before, what it held after, and the
  backup that holds what it held before.

## Considered options

1. **A journal of explicit records at each write site.** `src/lib/journal.js` opens one file per run,
   `${XDG_STATE_HOME:-~/.local/state}/<project>/journal/<UTC start>-<pid>.jsonl` (directory 0700, file
   0600, created exclusively), and
   `mhw install` hands its path to every step it starts in `MHW_JOURNAL`. Each place a step writes, backs
   up, moves aside or removes a station file calls `journaled(op, path, fn)`: an `intent` line with the
   file's SHA-256 before, the write, then a `done` line with the SHA-256 after and, where the write keeps a
   backup, the backup's path and SHA-256 (or a `failed` line with the error code). The run closes with an
   `end` line carrying the exit code and an outcome: `complete`, `partly` (the user layer in place, the
   admin layer not asked for without a terminal) or `incomplete` (a step failed). The newest 20 runs are
   kept. *Trade-off:* every write site in the installer and its renderers carries one call, and a new
   write site that forgets it goes unrecorded; the end-to-end test compares every file an install changes,
   and every write line the steps print, with the journal, so a forgotten site in the exercised paths goes
   red.
2. **A preload that wraps `fs` in every step's process.** Rejected: it records every temporary file and
   work directory as well as the station's files, it cannot say which write a backup belongs to, and it
   changes what `fs` does in code that never asked for it.
3. **A step-level record built from the lines each step prints.** Rejected: a step that dies before it
   prints leaves no record of the file it was writing, which is the case the journal exists for.

## Decision outcome

Option 1. Two further decisions ride on it:

- **The admin layer is recorded from the owner's process, not by root.** Root writing into a file under the
  owner's home is a link-following hazard, so `mhw install` records the admin layer's files (its `bin`
  copies, the three managed documents, the files it retires) with one `intent` before the one root step and
  one `done` after it. The admin layer keeps no backups, so its `done` lines carry none.
- **The status line names `mhw install` as the command that recovers the run, until #551.** `mhw status`
  reads the newest run: with no `end` line, or ending `incomplete`, it prints an `install run` line first
  (the start time, the number of recorded writes, those begun and not finished, and the journal's path) and
  `--summary` adds `INCOMPLETE INSTALL` to its workstation item, so it keeps its ten lines. Running install
  again writes every target again and closes a new run, after which status names nothing. When #551 lands
  the line names `mhw recover` instead.

## Consequences

- Good: a run that stops part-way is visible in `mhw status`, with the file that lists what it wrote.
- Good: the journal holds paths, digests, error codes and times only; a test writes a sentinel into the
  brief and the settings and finds it in neither the journal nor any key outside the fixed set.
- Bad: what is not recorded. Directories the steps create, mode changes, the npx route's own `npm pack` and
  `npm install -g` (they run before the journal opens, so a failure there leaves no run file and `mhw
  status` names nothing), writes made by `mhw update`, `mhw uninstall` or an installer run on its own (no
  `MHW_JOURNAL`; `mhw update` and `mhw uninstall` drop an inherited one), the admin step's throwaway stage
  (its child runs without `MHW_JOURNAL`), and the Windows installer (`mhw install-windows`), which is not
  instrumented.
- Bad: a journal file that cannot be opened or appended to is said once and the install goes on: the
  install matters more than its record, so that run is not fully recorded. When it cannot be opened, an
  inherited `MHW_JOURNAL` is dropped, so no step appends to a file this run did not open; a step's append
  failure is shown by `mhw install` without `--verbose`. A relative `XDG_STATE_HOME` is ignored, as the XDG
  specification requires.
- Bad: `mhw status` run while an install is still going reads that run as incomplete.
- The journal sits in a state directory, not in the data directory: `mhw uninstall` removes the data
  directory once it is empty, and a journal inside it would have kept it, changing what uninstall does (the
  Issue's seam: uninstall stays as it is). The lifecycle golden holds uninstall's output unchanged.
- The journal is a record mhw leaves on purpose, like a backup, and uninstall does not remove it: the Issue
  keeps uninstall as it is, and the roll-back of #551 reads the journal, so removing it would erase what a
  roll-back needs. The prod canary's "uninstall leaves no file of mhw in HOME" check sets aside exactly the
  journal's run files (`.github/scripts/prod-canary.js`, `setAside`), as it sets aside backups; any other
  file still fails it.
- Bad: `mhw uninstall` stays as it is, so it leaves the journal directory behind, and an admin-only install
  (`--admin`) now creates `~/.local/state/<project>/journal` where it created nothing in HOME before.
- Evidence: *written and tested* in throwaway homes and admin roots; not installed on the reference
  machine.

## Links

- [Requirements document, 1.1 Recoverable install](../mhw-product-requirements-document-blueprint-import-concepts.md#11-recoverable-install)
- [ADR-0005](0005-detection-response-hitl-without-log.md), [ADR-0008](0008-personal-workstation-no-confidential-persistence.md)
- `src/lib/journal.js`, `src/commands/install.js`, `src/commands/status.js`, `test/install/journal.test.js`
