# Portable preference profile

One JSON profile generates the instruction overlay consumed by the existing CLI installers, notice
localization, and a complete instruction text for a Claude desktop account-settings handoff.
It does **not** install into a harness, write account settings, select a native model or grant tools.
The decision records are in `docs/adr/`.

The compiler is `src/commands/profile.js`: Node, `node:` modules only, at the version that `package.json` names. It is a script, not a `phw`
command. CI runs the overlay check on macOS, Ubuntu and Windows. `phw install` runs its `check` before it writes any target and refuses a stale or
uncompiled profile. A stale `desktop-instructions.md` alone is a `NOTE`: it embeds the baseline, and install does not read it. Nothing in phw writes the overlay.

## Source and generated files

- [`profile.schema.json`](profile.schema.json) is the closed preference vocabulary.
- [`profile.example.json`](profile.example.json) is an adopter starting point: English, concise,
  no numeric question-length limit and no model priority selected. The one-ask rule stays in force.
- [`../../overlay/profile.json`](../../overlay/profile.json) contains the reference owner's selected
  preferences, including **balanced** session-start intent.
- `AGENTS.md`, `clipboard.conf`, `desktop-instructions.md` and `profile-plan.json` in the
  output directory are generated. Edit the JSON and regenerate; do not edit the output by hand.

Three more files in the output directory are written by hand, and all are optional: `principles.md`
(the ethical base that a developer works by), `third-party.md` (the rules on other people's
property) and `auto-mode.json` (rules for auto mode: `environment`, `soft_deny` and `hard_deny`, each a list of
texts). The user brief carries the first two with the profile. The admin layer carries the third, after the baseline's
own rules, and install refuses one it cannot read. A profile without them has no such rules:
the common brief in the managed layer holds the mechanisms, not these choices. The reference owner's
three files are his own and are not a default for an adopter.

The generated notice file adds localization; it does not remove detection categories. The selected
question-length limit is rendered into the brief as an instruction. English and Brazilian
Portuguese are the currently supported languages. More locales require reviewed templates.

The reference owner also selects paced dialogue, minimum-sufficient input context and three-choice
path decisions. These optional fields preserve older profile compatibility. The generated brief
instructs agents to leave room for clarification, use concise progressive disclosure, and offer
three options for a decision (one extreme, the opposite extreme and the middle ground), each with
its risk and benefit. Every one of these is an instruction on every harness.

`conversation.owner_words=localized` optionally adds one line naming the global brief's six fixed
owner words in the profile's language (Brazilian Portuguese only; an English profile gets no line),
so a session outside this repository reads them.

`conversation.working_style=candid` optionally adds one line of working preferences: an informal
register with technical terms kept in English, no flattery and no closing recap, a differing
perspective argued and then committed to once the owner decides, and prose unless the content is a
genuine list. It is an instruction on every
harness; nothing checks it.

`desktop.notifications=essential` optionally adds the owner's low-interruption notification intent.
The compiler distributes instructions, not GUI toggles. The reference Claude account block and its
permission-request notification switch were applied through the native UI.

## Validate, inspect, generate and check

From a checkout's root:

```sh
node src/commands/profile.js validate --source overlay/profile.json
node src/commands/profile.js plan --source overlay/profile.json
node src/commands/profile.js render --source overlay/profile.json --output overlay
node src/commands/profile.js check --source overlay/profile.json --output overlay
```

After an npm install the script is `$(npm root -g)/phw/src/commands/profile.js`
(`node "$(npm root -g)/phw/src/commands/profile.js" render ...`). Its own `--help` names the script.
On Windows,
the same lines under WSL or Git Bash. Source and output paths must stay within the current working
directory, including after resolving parent symlinks. To create your own profile, copy the example
into a directory you control, change into that directory, and invoke the compiler by its absolute
path (`node /path/to/repository/src/commands/profile.js ...`) with `--source profile.json --output .`; then pass the directory to `WORKSTATION_OVERLAY=DIR phw install`. Installers scope their drift check to the explicitly
selected overlay directory. Generated artifact names are restricted to the four names above.

`validate` and `plan` write nothing. `render` updates only its marked outputs, leaves unrelated files
untouched and refuses unmanaged targets and symlink targets. An identical render does not rewrite
files. Writes are atomic **per file**, not transactional across the bundle; run `check` after an
interrupted render and regenerate if needed. `check` detects missing or changed generated content
without repairing it. CRLF versus LF alone is not drift.

Errors identify only known schema locations, never input values or unknown field names. The profile
accepts no free-form prompts, secrets, account identifiers, MCP endpoints or native allow rules.
This limits accidental input; it is not a general confidentiality scanner for other files.

Exit codes: `0` success; `1` generated output missing or stale; `2` invalid profile or arguments;
`3` unreadable input/output or an unmanaged/symlink conflict.

## Install the prepared overlay

After reviewing it, use the existing installer with the generated directory in the environment:
`WORKSTATION_OVERLAY=PATH phw install`. The installed brief records the folder, so later commands keep it while the
variable is unset. A machine phw was never installed on gets no profile until one is named; `repository` names this
repository's `overlay/`. Follow [the onboarding guide](../../docs/new-workstation.md). Compilation
and the installer's file check are separate checks. When an overlay contains `profile.json`, both
installers run the compiler's drift check before writing any target and refuse stale output. Such an
overlay therefore requires node (26 or later) at installation too. Hand-authored overlays and `none` retain
their previous dependency requirements. Neither check proves runtime enforcement.

For Claude desktop, `desktop-instructions.md` includes the common brief followed by the
profile. Review it alongside existing account instructions before applying it through the product's
supported settings. No automatic account merge, upload or activation is implemented here.

The `surfaces` array describes intended targets in the plan, **not an installation filter**. The
installer targets Claude Code whatever is selected. The compiler prepares reusable outputs for all routes.
Native model/effort mapping, slash-command registration, MCP migration, pre-authorization adapters
and financial preferences remain separate pending work, visibly named by `plan`.

## Verification

```sh
node --test test/profile/profile.test.js test/profile/profile-golden.test.js
node src/commands/profile.js check --source overlay/profile.json --output overlay
```

The synthetic suite exercises rejection before output, duplicate JSON keys, redacted diagnostics,
locale behavior, preservation of the global floor, drift detection and repair, idempotence, unmanaged
conflicts, symlinks and CRLF compatibility. The existing installer suite exercises consumption of
the reference overlay in throwaway homes.
