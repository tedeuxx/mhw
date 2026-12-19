# ADR-0053: `mhw install` records every write in a journal, and `mhw status` names a run that stopped part-way

- **Status:** ~~proposed, for the owner's ratification~~ accepted (ratified by the owner on 2026-12-19, [«sim, ratifico a ADR-0053»](https://github.com/tedeuxx/mhw/issues/692#issuecomment-7870173403); the direction is his, *"record and recover"*, in the
  [requirements document](../mhw-product-requirements-document-blueprint-import-concepts.md#11-recoverable-install);
  the journal's shape, what it leaves out and the interim recovery command are the agents')
- **Deciders:** the owner (written by developer)
- **Date:** 2026-12-06
- **Issue:** [#550](https://github.com/tedeuxx/mhw/issues/550) (slice (a) of
  [#428](https://github.com/tedeuxx/mhw/issues/428); slice (b), ~~`mhw recover`~~ the roll-back inside
  `mhw install`, is [#551](https://github.com/tedeuxx/mhw/issues/551); amended 2026-12-06 by #551, see
  [Amendment](#amendment-2026-12-06-551-the-roll-back-is-inside-mhw-install))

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
  again writes every target again and closes a new run, after which status names nothing. ~~When #551 lands
  the line names `mhw recover` instead.~~ *(Struck 2026-12-06, #551: there is no `mhw recover`. The owner
  ruled the roll-back goes inside `mhw install` (*"Dentro do install"*,
  [comment on #551](https://github.com/tedeuxx/mhw/issues/551#issuecomment-7464577137)), so the CLI keeps
  its six commands. The line still names `mhw install`, now as the command that offers the roll-back in a
  terminal or finishes the run; see the amendment below.)*

## Consequences

- Good: a run that stops part-way is visible in `mhw status`, with the file that lists what it wrote.
- Good: the journal holds paths, digests, error codes and times only; a test writes a sentinel into the
  brief and the settings and finds it in neither the journal nor any key outside the fixed set.
- Bad: what is not recorded. Directories the steps create, mode changes, the npx route's own `npm pack` and
  `npm install -g` (they run before the journal opens, so a failure there leaves no run file and `mhw
  status` names nothing), writes made by `mhw update`, `mhw uninstall` or an installer run on its own (no
  `MHW_JOURNAL`; `mhw update` and `mhw uninstall` drop an inherited one), the admin step's throwaway stage
  (its child runs without `MHW_JOURNAL`)~~, and the Windows installer (`mhw install-windows`), which is not
  instrumented~~. *(Struck 2026-12-06, #606: `mhw install-windows` is removed; see the amendment of that date
  below.)*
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
- Bad: `mhw uninstall` stays as it is, so it leaves the journal directory behind (*amended 2026-12-06,
  #551: it now appends one `superseded` line to a run that had stopped part-way, so status stops naming
  it; see the amendment below*), and an admin-only install
  (`--admin`) now creates `~/.local/state/<project>/journal` where it created nothing in HOME before.
- Evidence: *written and tested* in throwaway homes and admin roots; not installed on the reference
  machine.

## Amendment 2026-12-06 (#551): the roll-back is inside `mhw install`

The owner ruled where the roll-back lives: *"Dentro do install"* (inside install), recorded on
[#551](https://github.com/tedeuxx/mhw/issues/551#issuecomment-7464577137). There is no `mhw recover`; the
CLI native baseline's six commands stand.

- **What it does.** Before its own plan, `mhw install` reads the newest run. If that run stopped part-way,
  install says so. In a terminal without `--yes`, it lists every file it would restore or remove, then
  asks once. Only `y` or `Y` rolls the run back. `src/lib/rollback.js` brings each file the run recorded
  back to the **content** it had before the run's first write to it:
  - A file that existed before gets its bytes back from a file the run recorded with that digest (a
    backup, in practice). Those bytes are read and checked before anything is written.
  - A file the run created is removed. Removals run after every restore. A file is never removed while it
    holds the earlier content of a target that did not end restored or unchanged, because it may be that
    target's only backup.
  - Each target is digested again just before it is touched, and left if it changed since the plan. So an
    edit made while the question was open is never overwritten.
  - Before anything is written, install checks the run is still the newest stopped one. If another install
    ran meanwhile, it changes nothing.
  - Each target is then checked by its content digest. A `rollback` line closes the run's journal,
    `rolled-back` or `partial`, with counts and no paths. Install stops there and names `mhw install` as
    the next step.
- **What it leaves, and says so.** A file left as it is is named, or, for the system-wide files, counted:
  - a file outside HOME and the absolute `XDG_CONFIG_HOME`, `XDG_DATA_HOME`, `XDG_STATE_HOME` and
    `CODEX_HOME`. The bound is on real paths, not on spelling: the target's parent and each root are
    resolved through symbolic links first, so a directory linked from inside HOME to somewhere outside it
    is outside;
  - a file whose current content is not one the run recorded for it, because it changed after the run
    stopped or after the plan (it is never overwritten);
  - a file whose earlier content has no backup, and any backup still holding the earlier content of a
    file not restored;
  - the system-wide files root wrote (`apply` entries), counted, not listed. They have no backup, and
    rolling back protections is not something the owner's process should do.

  Any of these makes the roll-back `partial`. Status keeps naming the run and shows how many files were
  left. Only content is compared:
  - Directories are not in the journal, so a directory the run created stays.
  - A file that existed before is restored with its backup's mode, which is `0600` for mhw's backups.
  - A symbolic link the run replaced with a regular file comes back as a regular file holding the earlier
    content, not as the link.
- **The question, and a run with no terminal.** Install never rolls back without asking and never waits
  for an answer it cannot get:
  - With `--yes` or with no terminal, install asks nothing and rolls nothing back. It says so in a
    three-line notice (the stopped run, its start and journal, and why it is not rolled back) and goes on.
    The install that goes on finishes the stopped run, as before.
  - In the npx route, the npx copy asks. When the owner declines there, the installed mhw it runs with
    `--yes` is told so: the notice says he declined instead of offering again. The variable that carries
    this names the run's journal file, so it shortens only that run's notice.
  - Any key other than `y` also goes on with the install.
  - A run whose process is still alive is not offered, and neither is any run when install runs as root
    and the journal is not root's.
  - In a terminal, a run with nothing left to undo is recorded as rolled back without a question, because
    nothing is written.
- **Uninstall supersedes a stopped run** (lens advisory on PR #644). When `mhw uninstall` has removed the
  settings, it appends `{"event":"superseded","by":"uninstall"}` to a run that had stopped part-way.
  Status stops naming that run, and no later install offers to roll it back over the uninstalled state.
  This is the one change to uninstall: it writes this line, and only into a journal that already holds a
  stopped run.
- **Rejected: a seventh command, `mhw recover`.** This was #428's wording. It is rejected by the owner's
  ruling and by the CLI native baseline requirements document, section 4.
- **Rejected: roll back on `--yes`.** `--yes` answers the install's question, not this one. A roll-back
  that no one confirmed would be a silent change to the owner's files.
- **Bad:** a re-install whose files have no backups (most generated files) can only be rolled back in
  part. The interrupted run itself is never atomic: a failure still leaves a partial install until the next
  `mhw install` rolls it back or finishes it.
- **Windows:** ~~never reached there. `mhw install` on Windows runs `mhw install-windows`, which writes no
  journal, so there is no stopped run to offer.~~ *(Struck 2026-12-06, #606: see the amendment of that date
  below.)* The roll-back's library tests run on Windows CI too; the
  end-to-end ones are POSIX only.
- Evidence: *written and tested* in throwaway homes and admin roots, including a real `mhw install` killed
  mid-run (`test/install/rollback.test.js`). Not installed on the reference machine.

## Links

- [Requirements document, 1.1 Recoverable install](../mhw-product-requirements-document-blueprint-import-concepts.md#11-recoverable-install)
- [ADR-0005](0005-detection-response-hitl-without-log.md), [ADR-0008](0008-personal-workstation-no-confidential-persistence.md)
- `src/lib/journal.js`, `src/lib/rollback.js`, `src/commands/install.js`, `src/commands/status.js`, `test/install/journal.test.js`, `test/install/rollback.test.js`

## Amendment 2026-12-06: Windows under Git Bash (#606)

[ADR-0055](0055-windows-through-wsl-or-git-bash.md) removes `mhw install-windows`. On Windows `mhw install`
now runs the same journaled install under WSL or Git Bash, so the *Windows: never reached there* bullet
above, now struck, describes the native path until #606. Under Git Bash the journal is *written and CI-tested* only
through the install the windows job runs; a stopped run and its roll-back are not exercised there.
