# ADR-0057: The mhw CLI only distributes: six public commands and two documented internals

- **Status:** ~~proposed, for the owner's ratification~~ accepted (ratified by the owner on 2026-12-19, [«sim, ratifico a ADR-0057»](https://github.com/tedeuxx/mhw/issues/692#issuecomment-7870213874); the decisions are his: the CLI native baseline
  interview of 2026-11-23 and his two rulings on [#596](https://github.com/tedeuxx/mhw/issues/596) of
  2026-12-08, each recorded on the Issue by the orchestrator from his answer to a decision picker in
  session; this record states how they are carried, what was rejected and what it costs)
- **Deciders:** the owner (written by developer)
- **Date:** 2026-12-08
- **Issue:** [#596](https://github.com/tedeuxx/mhw/issues/596) (CLI v11, slice 10 of 10 of the
  [CLI native baseline requirements](../mhw-product-requirements-document-cli-native-baseline.md))

## Context and problem

The CLI native baseline requirements document records the owner's principle that *"the CLI has one
single purpose: managing the multi-harness configuration on a workstation"* and that *"its focus is
distribution"* (section 2). Its section 4 keeps six commands: `install`, `update`, `uninstall`, `status`,
`check` and `mcp` (`render`, `launch`, `check`). Section 5 sends every other command to a native carrier:
a harness rule, a skill or a CI/CD pipeline. Section 9 owes a record of the CLI's scope. Slices 1 to 9 of
v11 removed those commands one by one. This record closes the set.

Two things were still open when this slice started:

- **`mhw verify`** ([#429](https://github.com/tedeuxx/mhw/issues/429), PR #636, merged 2026-12-05) landed
  after the interview, so section 4 never weighed it, and it was a seventh public command. The owner
  ruled on #596 (2026-12-08, translated from Portuguese: «Dentro do check», inside check): the surface
  stays at six, and `mhw verify` becomes `mhw check --verify`
  ([comment](https://github.com/tedeuxx/mhw/issues/596#issuecomment-7535702613)). It is the same choice he
  made for the roll-back on [#551](https://github.com/tedeuxx/mhw/issues/551) (inside `install`, not a
  `mhw recover`).
- **`profile` and `chrome-debugging`** were dispatched like public commands. Section 5 puts them inside
  `install` with no separate command, and `install-user` and `install-admin` off the surface as internals.
  The first draft of this slice (PR #653 at 5358856) kept both as documented internals; the gate held it on
  that deviation, and the owner ruled on #596 (2026-12-08, «Remover agora», remove now): both leave the
  dispatch and `mhw install` runs them in process, losing `mhw profile render`
  ([comment](https://github.com/tedeuxx/mhw/issues/596#issuecomment-7537183151)).

This passes the significance gate: it sets the public interface ADR-0002's 2026-11-23 amendment refers
to, and removes commands.

## Decision drivers

- One purpose: distribution. A command that is not distribution has a native carrier instead (section 5).
- A public interface that can be enumerated, because a break of it is the one thing that makes a major
  (ADR-0002, 2026-11-23 amendment).
- A removed word must not fail silently, and must not run anything.
- ~~No mechanism removed in this slice (#596's seams): every behaviour stays reachable.~~ *(Struck
  2026-12-08 on the owner's second ruling: the `mhw profile` command is removed on purpose; the compiler
  stays reachable as a script.)*
- A stale profile refuses installation, as accepted [ADR-0018](0018-portable-personal-profile-and-unified-harness-management.md)
  says; nothing in mhw writes the overlay.

## Considered options

1. ~~**Six public commands in one table, four internals in a second, and every other word refused
   (chosen).**~~ **Six public commands in one table, four internals (`install-user`, `install-admin`,
   `profile`, `chrome-debugging`) in a second.** Not chosen: the owner's second ruling on #596 chose
   option 2. What it would have kept: `mhw profile render` and `mhw chrome-debugging` as typed commands,
   documented as internals; what it cost: a deviation from section 5 for those two, and internals that
   answer when typed, so "internal" was a documented status, not a lock.
2. **Six public commands, two internals, and `profile` and `chrome-debugging` run inside install, in
   process (chosen on the owner's ruling «Remover agora»).** ~~Rejected for this slice: it changes how the
   installer spawns its steps (the profile check runs before any target is written) and it removes
   `mhw profile render`, which an adopter uses for compiling his own profile. That is a mechanism change,
   which #596's seams exclude.~~ The owner accepted those costs. Trade-off: an adopter who edits
   `profile.json` compiles it with the script `node src/commands/profile.js render` (in a checkout; after an
   npm install, `$(npm root -g)/mhw/src/commands/profile.js`) instead of an mhw command.
3. **Keep `mhw verify` as a seventh public command.** Rejected by the owner on #596.

## Decision outcome

Option 2.

- **The public interface** is the six commands with their options, as `mhw --help` lists them. Every
  command but `mcp` takes `--overlay=DIR|none`; the three `mcp` subcommands refuse it (exit 2, measured
  and held by `test/cli-surface.test.js`). `check --verify` is the post-install measurement of #429, with the
  same lines, evidence levels and exit codes; it takes `--overlay` only and refuses `--prerequisites` and
  `--project` beside it. `mhw verify` exits 2 with `mhw: verify is now an option of check (#596): run
  \`mhw check --verify\`` and measures nothing.
- **The internals** are `install-user` and `install-admin`. They stay in the dispatch because the
  commands spawn them as child processes: `install`, `check`, `status` and `uninstall` run `install-user`
  and summarise its captured lines, and `install-admin` is the program `sudo` runs for the admin layer, so
  it must be a command line of its own. They are named as internals in the whole usage text (`mhw` with no
  argument) and in the README, and are outside the public interface: changing or removing one is not a
  major.
- **`profile` and `chrome-debugging` run inside install.** `src/cli.js` no longer dispatches them; each
  word exits 2 with one line saying it runs inside `mhw install`. `mhw install-user` imports both modules
  and runs them in this process instead of spawning `bin/mhw.js profile check` and
  `bin/mhw.js chrome-debugging`:
  - the Chrome toggle's lines, exit codes and written file are the same; it no longer needs a node of its
    own, so with no node on PATH and no `MHW_NODE` it runs instead of printing a SKIP;
  - the profile step is the check, as before: it prints what `mhw profile check` printed, and a stale or
    uncompiled profile refuses the run in every mode, with nothing written (ADR-0018). ~~install compiles
    it when the generated files are missing or stale~~ *(written at 6076a47 and reverted the same day for
    a measured defect: during `mhw check`, the admin layer's stage, which runs `install-user` in install
    mode, wrote the real overlay, unjournaled. The compile was not the owner's option: the ruling record's
    "compiled by `mhw install`" sentence was the orchestrator's addition, corrected on #596
    ([comment](https://github.com/tedeuxx/mhw/issues/596#issuecomment-7538027701)); the owner chose only to
    remove the two commands and have install call the modules directly)*. No route of mhw
    (install, check, dry run, `mhw check`, the admin stage) writes the overlay, and a test holds that.
  - The compiler's own command line stays as a script, `node src/commands/profile.js`
    (`validate|plan|render|check`), with its own `--help` naming the script: the owner regenerates an
    overlay with it, and the CI byte-for-byte check of the committed overlay runs it. It ships in the npm
    package at `$(npm root -g)/mhw/src/commands/profile.js`. It is not an mhw command.
- **The help** is rewritten: the `--method` text no longer waits for the plugin cutover (done, #130);
  `--overlay` and `status --project` are shown; `mcp check` (the connection test) is told from
  `mcp render --check` (the drift check), and the help says that on a Windows node (Git Bash, ADR-0055)
  `mcp check` prints SKIP and starts nothing.
- **Open question 5** of the requirements document (cloud setup) stays settled as recorded there
  (ADR-0051): no cloud command and no cloud option.

## Consequences

- Good: the public interface is a list a test reads. `test/cli-surface.test.js` turns red when a word is
  added to either table, when `main` or the lifecycle module routes on a literal word outside the six
  (in single quotes, double quotes or backticks), and when a few unlisted probe words stop getting the unknown-subcommand line.
  It does not see a route spelled another way (a computed word, a module that reads `argv` on its own):
  that one is held by review, not by the test.
- Good: an old instruction naming `mhw verify`, `mhw profile` or `mhw chrome-debugging` meets a line naming
  what replaced it.
- Good: section 5 is followed literally; no command but the six is reachable for a user.
- Neutral: `check --verify` reads its arguments as `check` does, so two edges differ from the old
  `mhw verify`: an unknown argument is refused as `unknown argument for check: X` (it was `... for
  verify: X`), and of several `--overlay=` only the last is read and validated (`verify` validated each
  one, so an invalid earlier one was refused; the last valid one won in both).
- ~~Bad: the internals answer when typed, and nothing but the help and this record says they are not
  interface. An adopter who scripts `mhw profile render` relies on an internal.~~ *(Struck on the second
  ruling.)* Bad: `install-user` and `install-admin` still answer when typed.
- Bad: an adopter loses `mhw profile validate|plan|render|check`; the same four run as
  `node <package>/src/commands/profile.js`, a path he has to know (the docs name it for a checkout and an
  npm install).
- ~~Bad: install now writes into the overlay directory when its profile is stale.~~ *(Reverted the same
  day; install, as before, only reads the overlay.)*
- Bad: `mcp check` still tests nothing under Git Bash; the help now says so, and the test itself is
  unchanged (it needs process groups the Windows node does not have).
- Neutral: `mhw verify` never shipped in a release (v10.1.1 does not carry #636), and it was outside the
  public interface ADR-0002 declares, so its removal is not a major. `check --verify` is a new option: a
  minor. `profile` and `chrome-debugging` were outside it too (section 4 never listed them).

## Effects on other records

Strike-and-append, not rewritten:

- [ADR-0055](0055-windows-through-wsl-or-git-bash.md): its 2026-12-08 amendment reads `verify` as
  `check --verify` in the windows CI job.
- The [blueprint import requirements](../mhw-product-requirements-document-blueprint-import-concepts.md),
  section 1.2: amended to name `mhw check --verify`.
- The [CLI native baseline requirements](../mhw-product-requirements-document-cli-native-baseline.md):
  section 4 is unchanged (the owner's ruling); section 5's row for `profile` and `chrome-debugging` and
  section 9's scope bullet point here.
- [`docs/new-workstation.md`](../new-workstation.md) and [`global/profile/README.md`](../../global/profile/README.md):
  the `mhw profile render` instructions are struck; the profile is compiled with the script
  `node src/commands/profile.js render`, and install refuses a stale one.
- [ADR-0018](0018-portable-personal-profile-and-unified-harness-management.md) (accepted): unchanged; a
  stale profile still refuses installation.
- [ADR-0038](0038-chrome-devtools-mcp-at-user-scope-bounded-by-origin.md): its sentence naming
  `mhw chrome-debugging` is struck and amended to the module `mhw install-user` runs in process.

## Amendment 2026-12-24: each option left after the wizard is removed ([#751](https://github.com/tedeuxx/mhw/issues/751))

**Status of this amendment: accepted 2026-12-24 ([authorization](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8038442547), at the merge of the pull request that carries it).** The six commands do not change. The options below leave the public interface, so the change is
`semver:major`.

| Removed | Instead |
| --- | --- |
| `install --method` (accepted, no effect) | every install brings the working method ([ADR-0032](0032-this-repository-is-the-single-source-of-the-working-method.md)); the plan says so before it asks |
| `install --project=DIR`, `check --project=DIR` | nothing: mhw writes and checks nothing in a project |
| `status --project=DIR` | run `mhw status` in the project |
| `check --prerequisites` | `mhw check`, which always checks them |
| `--overlay=DIR\|none` on every command | `WORKSTATION_OVERLAY`, which was already read |

- **Each but `install --method` is refused by name with its replacement**, exit 2, and nothing runs. `status
  --mcp-connect`, removed in v11, is refused the same way.
- **`install --method` is accepted, does nothing and prints one line that says so.** It is not in the help. The setup
  script mhw documented up to 11.4.0, and the one `mhw status` proposes from 11.2.0 on, run `install --yes --method` under
  `set -eu` and take any later release. A refusal there would stop every cloud session from opening on the day v12 is
  released. *Rejected:* refusing it like the others, for that reason; accepting it in silence, which tells nobody to
  change the script.
- **What an 11.x release can still send to v12.** `mhw update` runs the new version's `install` with `--verbose` and
  `--yes` alone, and passes the overlay in the environment (read in 11.0.0 to 11.4.0).

  | Removed | An 11.x command | The documented setup script |
  | --- | --- | --- |
  | `install --method` | no | **yes** |
  | `install --project`, `check --project`, `check --prerequisites`, `status --mcp-connect`, `--overlay` | no | no |
  | `status --project` | no command; the 11.x global brief tells a session to run it, until v12's install writes the new brief | no |
- `--overlay=` stays on `install-user` and `install-admin`, the internals.
- *Cost:* **a cloud environment whose setup script passes `--project` or `--overlay`, which mhw never documented for it,
  fails at that line** until the script changes. The release notes carry the new line.

*Evidence level:* written and tested; not installed.

## Amendment 2026-12-24: `mhw mcp render` leaves the public surface ([#750](https://github.com/tedeuxx/mhw/issues/750), [#759](https://github.com/tedeuxx/mhw/issues/759), accepted)

- **Status of this amendment:** accepted, on the owner's [authorization](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8038442547).

`mhw mcp` alone runs the MCP step of `mhw install`: it says what will change, waits for RETURN and writes it, with no flag; without a terminal it only informs. `mcp check` stays the connection test. `mcp launch`, what a server's declaration runs, still works and leaves the help: it is internal. ~~`mcp render`~~
is refused by name with the route: `mhw install` renders the one server, `mhw check` reports drift. The reasons
are in [ADR-0017, 2026-12-24 amendment](0017-single-source-mcp-with-secret-indirection.md). Removing a public command is a
major release. Not built from #750: `mcp check` covering drift (`mhw check` reports it).

*Written and tested*; not installed.

## Links

- [#596](https://github.com/tedeuxx/mhw/issues/596) and the owner's two rulings on it of 2026-12-08.
- [#429](https://github.com/tedeuxx/mhw/issues/429): the post-install measurement.
- [#479](https://github.com/tedeuxx/mhw/issues/479), [#480](https://github.com/tedeuxx/mhw/issues/480):
  the profile compiler and the Chrome toggle in Node.
- [ADR-0002](0002-automatic-semver-cut-policy.md), 2026-11-23 amendment: the public interface.
- [ADR-0018](0018-portable-personal-profile-and-unified-harness-management.md): the portable profile.
- [ADR-0051](0051-install-detects-the-machine-it-runs-on.md), [ADR-0053](0053-install-records-every-write-in-a-journal.md),
  [ADR-0055](0055-windows-through-wsl-or-git-bash.md).
