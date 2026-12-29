# ADR-0035: Reconcile the workstation harness blueprint item by item

- **Status:** ~~proposed~~ accepted (2026-10-11, the owner's ratification of all eight implementation
  amendments on [Issue #125](https://github.com/tedeuxx/mhw/issues/125#issuecomment-6114071072); see the
  amendment "accepted" below)
- **Date:** 2026-10-10
- **Deciders:** the owner (each decision below, 2026-10-10, in the reconciliation interview); written
  by tech-lead
- **Issues:** none (owner request in session, 2026-10-10)

## Context and problem

On 2026-10-10 the owner pasted a zero-identity "workstation harness blueprint" into a session in this
repository. It carries a target configuration and a reconciliation-interview procedure. By its own account (the
pasted blueprint's text, not verified here), it comes from his own method layer on another workstation
of his. It names no person, employer or client.

The agent ran the interview in three phases:

1. **Sphere.** The owner answered the phase-1 picker *"Só pessoal"* (only personal).
2. **Inventory and matrix.** A read-only inventory of the installed configuration, then a
   reconciliation matrix of each blueprint item against it: already in place, divergent, or absent.
3. **Decisions.** One decision per pending item, each through a three-option picker
   ([ADR-0019](0019-paced-conversation-and-three-path-decisions.md)).

This record keeps the outcome. It does not reproduce the blueprint. Each item is summarised in one
line in the table under "Decision outcome".

A record is owed because the outcome alters recorded decisions (the deny floor, the allow list, the
model and effort defaults, the hook set) and adds a control (the outbound scan).

## Decision drivers

- The mission's core risk is third-party confidentiality. Every hook and every control has to answer to it.
- Accepted records are amended, never contradicted in silence. Where the blueprint diverges from an
  accepted decision or from the owner's stated preference, the divergence is declared.
- Report each control at its real evidence level. A gap a mechanism cannot close is declared, not
  implied away.
- Thin harness: the smallest mechanism that covers the most harm, native mechanisms first.

## Considered options

### Option A: adopt the blueprint wholesale

Install the blueprint's target configuration as written.

- Good: one step, and this workstation would match the source station exactly.
- Bad: several items conflict with accepted records here. Examples: the PR-label SemVer cut
  ([ADR-0002](0002-automatic-semver-cut-policy.md)), the paste filter
  ([ADR-0033](0033-paste-cleaning-wrapper-primary-hook-safety-net.md)), and the standing publication
  route, which stays (ADR-0021, 2026-10-05 amendment): agents merge slices into `rc/next` after review;
  `main` waits for the owner ([ADR-0021](0021-workspace-session-intake-and-ci-publication.md)). Others
  conflict with preferences the owner stated in the interview: medium effort rather than high, and the
  blueprint's stop-on-undeclared rule, which he declined (he accepted the sphere declaration itself). Wholesale adoption would overwrite those records without amending them.

### Option B: reconcile item by item (chosen)

Put each pending item to the owner as its own decision. Adopt, adapt or decline it. Record each
divergence.

- Good: every change has an owner decision behind it. Accepted records are amended in the open.
  Divergences are named where the next reader looks.
- Bad: slower, twelve decisions instead of one. The workstation will still differ from the source
  station, so a future blueprint refresh needs another reconciliation.

## Decision outcome

Chosen: **Option B.** The owner's words are quoted verbatim where he gave them, followed by an English
rendering.

| # | Blueprint item (one line) | Decision |
| --- | --- | --- |
| 1 | Every workspace declares its sphere; an undeclared one is treated as client work and the agent stops | Adapted |
| 2 | Cloud access through the CLI, not through an MCP server | Adopted |
| 3 | A broad deny floor for infrastructure state, project secrets, hook bypass, login and inline interpreters | Adopted in part |
| 4 | A narrow pre-authorisation allow list | Adapted |
| 5 | A default model and high reasoning effort in every harness | Adapted |
| 6 | Hooks kept to a minimum | Adopted, with a stated principle and one exception |
| 7 | An outbound content check before anything leaves the machine | Adopted, informing only |
| 8 | Model defaults pinned by ID, never by alias | ~~Adopted~~ Reversed 2026-12-24 (#757) |
| 9 | A queue of owner actions | Adopted |
| 10 | A defined way to close a session | Adapted |
| 11 | Version bump from Conventional Commits | Not adopted |
| 12 | Commit only when asked | Not adopted |

### 1. Sphere

The owner's repositories (mhw, tadeumendonca-io, tadeumendonca-skills) declare `sphere: personal` in
their `AGENTS.md`. Owner: *"pode marcar os repos como pessoal"* (you may mark the repos as personal).

Not adopted: the blueprint's rule that an undeclared workspace means client work, and the agent stops.
The declaration is added. The stop-on-undeclared default is not.

### 2. Cloud access

The `aws-api` MCP server is removed from the Codex user configuration. Cloud access goes through the
CLI only. Owner: *"pode remover, não uso"* (you may remove it, I don't use it).

### 3. Deny floor: the moderate option

Amends [ADR-0016](0016-user-level-deny-floor-rendered-per-harness.md). Added to the floor:

- **Terraform and OpenTofu:** everything beyond `fmt`, `validate` and `version`. That is `init`,
  `plan`, `state`, `import`, `refresh`, `output`, `show`, `console`, `workspace`, `login`, `logout`,
  `force-unlock`, `taint`, `untaint`, `test`, `get`, `providers`, `graph`, `metadata`, and the global
  option `-chdir`.
- **Project secrets:** `--with-decryption`, and the files `**/.env`, `**/.env.*`, `**/*.pem` and
  `**/credentials*`.
- **Hook bypass:** `--no-verify`.
- **Interactive login:** `aws sso login`.

**Every `init` is blocked (owner, 2026-10-10).** The prefix floor cannot tell `init` apart from
`init -backend=false`, so the choice was to allow both or block both. The owner picked *"Bloquear todo
init"* (block every init). Consequence: the agent cannot run `validate` on a fresh project, which needs
an initialised working directory. The owner runs `init` once, or leaves validation to CI.

Not adopted: blocking inline interpreters (`bash -c`, `sh -c`, `eval`, `python -c`, `node -e`). Three
gaps are declared instead:

- **A prefix floor cannot see a command wrapped in an interpreter.** A blocked command passed to
  `bash -c` or `python -c` arrives as an argument string, which no prefix entry matches.
- **Codex has no file deny inside the workspace.** The secret-file patterns hold on Claude Code. On
  Codex they do not stop a read inside the working tree.
- **A prefix floor cannot allow `init -backend=false` alone.** An allow for it would also allow plain
  `init`, so every `init` is denied.

### 4. Allow list

Amends [ADR-0031](0031-pre-authorisation-allow-list-behind-the-admin-floor.md). Only `find:*` and
`awk:*` are removed. They can delete or execute: `find -delete` or `-exec`, and `awk`'s `system()`.
Everything else stays. Owner: *"voce conseguiria somente tirar essas brechas extremas que mencionou
no 3?"* (could you remove only those extreme loopholes you mentioned in 3?).

A prefix floor cannot block only `find -delete`, so the whole command now asks.

*Added 2026-10-10 (slice A):* `find:*` and `awk:*` are not owned by mhw. They are in neither
`global/allow-list.conf` nor `overlay/allow-list.conf`, nowhere in mhw's git history as an allow entry,
and not under mhw's ownership key in `~/.claude/settings.json`. They are present in the
tadeumendonca-skills plugin's project settings. ~~Their removal is therefore an owner action, not code
in this repository.~~ *Struck 2026-10-11 (#145):* the user-level removal is installer work, see the
amendment of that date below. The two project files stay outside this repository.

### 5. Model and effort

Amends [ADR-0007](0007-session-start-model-and-effort-defaults.md). Every harness starts on its top
model with reasoning effort **medium**. Owner: *"eu queria um modelo top esforco medio em todos harness
por padrao. ex opus 5.5 medium"* (I wanted a top model at medium effort in every harness by default,
e.g. Opus 5.5 medium).

- Codex drops from high to medium.
- Kiro gets a pinned model. ~~Which models Kiro offers is **not verified yet**.~~ *Struck 2026-10-10
  (slice B):* measured, see the slice B amendment below. Kiro CLI 2.29.0 lists `claude-sonnet-4.5` as
  its top model, and Kiro takes no effort here.
- Not adopted: the blueprint's "high" effort.

### 6. Hooks

Owner principle: *"hooks somente devem ser utilizados para mitigacao de riscos existenciais"* (hooks
should only be used to mitigate existential risks).

- **The paste filter stays.** Third-party confidentiality is the mission's core risk.
- **The iTerm `cc-status` status hooks are a declared exception**, chosen by the owner. ~~In the agent's
  assessment (not verified), they are visual only and spend no model tokens.~~ *Struck 2026-10-10
  (#126):* measured, see the decisions 6 and 10 amendment below. They make no permission decision,
  and their one-line output is added to the model's context on each prompt submit and at session
  start. The owner kept the exception with that cost declared.
- **The four removed controls still registered in the legacy admin layer** are cleared by installing
  v5.0.0.

### 7. Outbound scan

~~A new `mhw scan` command. The agent runs it by rule before every push and PR, and a CI check runs it
on every PR.~~ *(Amended 2026-11-23, [#600](https://github.com/tedeuxx/mhw/issues/600): `mhw scan` and the
rule that ran it, brief rule 8, are removed; the native hook of #588 runs before a push or pull request in
an agent harness, and the CI check runs the engine from `.github/scripts/outbound-scan.js`. See that
amendment below.)*

- Design proposed by the agent, not the owner's words: it reuses the paste filter's detection engine,
  and it reports `file:line`, the rule and the match length. It never prints the matched text
  ([ADR-0005](0005-detection-response-hitl-without-log.md)).
- ~~**It informs. It never blocks.**~~ *(Amended 2026-11-23, [#588](https://github.com/tedeuxx/mhw/issues/588): `mhw scan` still informs and never blocks; the native hook before a push or pull request blocks. See that amendment below.)*

### 8. Model IDs, not aliases

~~Every harness pins its model default by ID, never by alias. For example `claude-opus-5-5[1m]`, not
`opus[1m]`. The IDs are versioned in mhw, so a vendor alias moving to a new model shows up as a
reviewed change instead of a silent one.~~ *(Reversed 2026-12-24, [#757](https://github.com/tedeuxx/mhw/issues/757): the
default is an alias. See the amendment of that date below.)*

### 9. Owner-action queue

Actions only the owner can take are GitHub Issues in mhw with an `owner-action` label. `mhw status`
shows the open count.

### 10. Session close

A session ends with *"Objective reached: <objective>"* and the evidence. The agent never asks whether
to close.

### 11. Version bump

The bump stays on the PR's `semver:*` label
([ADR-0002](0002-automatic-semver-cut-policy.md)). This is a declared divergence from the blueprint's
Conventional-Commits bump. Under the owner's 2026-10-10 rule an incremental change is a patch, and a
`feat:` prefix would turn it into a minor.

### 12. Commit and push

The standing publication route stays (ADR-0021, 2026-10-05 amendment): agents merge slices into
`rc/next` after review; `main` waits for the owner
([ADR-0021](0021-workspace-session-intake-and-ci-publication.md)). This is a declared divergence from the blueprint's "commit only
when asked".

### Not covered by the interview

A read-only inventory could not verify these items. They stay open:

- read-only production access through IAM;
- how AWS credentials are renewed;
- an "always ask" list for MCP write tools;
- Kiro still has no deny floor.

## Consequences

### Good

- Every change here traces to an owner decision, and every divergence from the blueprint is written
  where a later reconciliation will find it.
- The floor gains the infrastructure-state, secret and bypass routes the inventory found open.
- The allow list loses its two entries that could delete or execute.
- Model defaults become reviewed, versioned values instead of vendor aliases.
- Outbound content gets a check that names where a finding is without repeating it.

### Bad

- **Declared gaps** (decision 3): the floor does not see a command wrapped in an inline interpreter,
  Codex has no file deny inside the workspace, and the floor cannot allow `init -backend=false` alone.
- The agent cannot run `validate` on a fresh Terraform or OpenTofu project. The owner runs `init` once,
  or CI validates.
- `find` and `awk` now ask every time, including for harmless reads.
- The outbound scan informs and never blocks, so a finding the agent ignores still ships.
- ~~The Kiro model choice rests on an unverified list of Kiro's models.~~ *Struck 2026-10-10 (slice
  B):* the list was measured. The residual gaps of decisions 5 and 8 are in the slice B amendment.
- The four items not covered by the interview stay open, Kiro's missing floor among them.
- The configuration diverges from the source station on purpose (decisions 1, 5, 11 and 12), so the
  next blueprint refresh needs its own reconciliation.

### Implementation plan

Each decision lands as its own reviewed slice into `rc/next`, and amends the record it changes in the
same pull request. One line per slice, with the files it touches:

1. **Deny floor** (decision 3): `global/deny-floor.conf`, plus the declared gaps in
   [ADR-0016](0016-user-level-deny-floor-rendered-per-harness.md).
2. **Allow list** (decision 4): `global/allow-list.conf`. Neither `global/allow-list.conf` nor
   `overlay/allow-list.conf` carries a `find` or `awk` entry at this base (`af15e02`), so the slice
   first finds where the rendered entries come from.
3. **Model and effort, pinned by ID** (decisions 5 and 8): ~~the overlay profile (`overlay/profile.json`,
   `overlay/profile-plan.json`) and its renderer under `global/profile/`.~~ *Struck 2026-10-10 (slice
   B):* `overlay/model-defaults.json` and its renderer ~~`global/models/model_defaults.py`~~
   `src/render/model-defaults.js` (struck 2026-11-19, #481: see the amendment of that date); see the slice
   B amendment below for why the carrier changed.
4. **Codex MCP removal** (decision 2): the `aws-api` entry in the Codex user configuration, and in the
   untracked local MCP overlay ([ADR-0017](0017-single-source-mcp-with-secret-indirection.md)) if it
   is there. *Appended 2026-10-10 (RC review, advisory A1): ~~the entry lives in the owner's own
   configuration, so this item is an owner action, not code in this repository.~~ It became
   owner-action Issue [#124](https://github.com/tedeuxx/mhw/issues/124).* *Struck 2026-10-11 (#145):
   the Codex removal is installer work, see the amendment of that date below.*
5. **Hook principle and session close** (decisions 6 and 10): the brief and overlay text,
   `global/AGENTS.md` and `overlay/AGENTS.md`.
6. **Outbound scan** (decision 7): the new `mhw scan` in `global/workstation.py`, reusing the paste
   filter's engine, and a CI check in `.github/workflows/`.
7. **Owner-action queue** (decision 9): the `owner-action` label in mhw, and the open count in
   `render_status` in `global/workstation.py`.
8. **Sphere lines** (decision 1): `AGENTS.md` in mhw, tadeumendonca-io and tadeumendonca-skills.

Decisions 11 and 12 change nothing. They keep [ADR-0002](0002-automatic-semver-cut-policy.md) and
[ADR-0021](0021-workspace-session-intake-and-ci-publication.md) as they are.

## Amendment 2026-10-10: implementing decision 3 (slice A)

**1. A new floor entry kind, `glob`.** `global/deny-floor.conf` gains the kind `glob`, rendered for
Claude Code only, as `Bash(<words>)` ending in a trailing `*`. It exists because a prefix rule cannot
catch `terraform -chdir=DIR`: the option and its value are one token. Measured on Claude Code 2.1.296,
`Bash(terraform -chdir:*)` let `terraform -chdir=. version` run, while `Bash(terraform -chdir=*)`
blocked it. The entry blocks every `-chdir` form, `fmt` and `validate` included. Codex has no
equivalent, so on Codex `-chdir` is a declared gap.

**2. Where the Terraform and OpenTofu list comes from.** It was taken from `terraform -help` on
Terraform 1.12.1: 22 subcommands per binary. OpenTofu is not installed on the reference machine, so its
list mirrors Terraform's. A subcommand that exists only in OpenTofu is not covered.

**3. Further declared gaps.** Slice A closes none of these:

- **Flags placed mid-command are not caught.** A prefix entry matches from the program name, so
  `aws ssm get-parameter --name X --with-decryption`, `git commit -m msg --no-verify`, combined short
  flags, `git -C <dir> …` and `aws --profile <p> …` all pass the floor entries written for them.
- **Terraform global options, `TF_CLI_ARGS` and wrappers.** An option before the subcommand, a
  subcommand injected through the environment, or a wrapper script that calls the binary is not seen.
- **Claude Code `**/` file denies apply only inside the working directory.** A secret file outside it
  is not covered. And `**/.env.*` also blocks `.env.example`, a file that holds no secret.

## Amendment 2026-10-10: implementing decisions 5 and 8 (slice B)

Pull request #119, into `rc/next`. Its evidence level is: *written and tested* in throwaway homes;
**not installed** on the reference machine; no default checked in a new session of any harness.

**1. The carrier changed from the plan.** Item 3 of the implementation plan named the overlay profile
and `global/profile/`. That renderer compiles instruction text into the overlay and, by its own
contract, *"Never install[s] into a harness"*. Decisions 5 and 8 need the opposite: a value written
into each harness's own native user-level key, without disturbing the rest of the file. So the slice
ships its own carrier, run as one step of `global/install.sh`:

- **Policy:** `overlay/model-defaults.json`, owner-specific because the IDs depend on his
  subscriptions. The generic layer pins nothing: with no overlay file the policy is empty.
- **Renderer:** ~~`global/models/model_defaults.py`, standard library only, Python 3.9 or later~~
  `src/render/model-defaults.js`, Node 26 or later (struck 2026-11-19, #481: see the amendment of that date). It
  writes only `model` and `effortLevel` (Claude Code, `~/.claude/settings.json`), `model` and
  `model_reasoning_effort` (Codex, top-level keys of `${CODEX_HOME:-~/.codex}/config.toml`) and
  `chat.defaultModel` (Kiro CLI, `~/.kiro/settings/cli.json`). The policy loader refuses any other
  field~~, and refuses an alias (decision 8)~~ (struck 2026-12-24, #757: an alias is accepted).
- **Ownership record:** the keys mhw set, with the provenance stamp, in
  `${XDG_DATA_HOME:-~/.local/share}/personal-multi-harness-workstation-configuration/model-defaults.json`.

| Harness | Pinned model | Effort | Evidence |
| --- | --- | --- | --- |
| Claude Code | ~~`claude-opus-5-5[1m]`~~ `opus[1m]` (2026-12-24) | `medium` | the keys documented and read from the bundle; not checked in a new session |
| Codex | `gpt-5.6-sol` | `medium` | the keys read from the binary; not checked in a new session |
| Kiro CLI | `claude-sonnet-4.5` | not set | the model list measured (`kiro-cli chat --list-models`, 2.29.0): it is the top model offered; not checked in a new session |

**2. Ownership semantics.** ~~A key is written only when it is absent, or still holds the value mhw
recorded writing.~~

- ~~**KEPT.** A key holding any other value is the owner's. It is kept, never overwritten. It changes no
  exit code, it is not a pending write (so a repeated install settles, and `mhw status` does not count
  it), and `mhw install` lists it as an owner next step: delete the key and run install again to hand
  it to mhw.~~ A value the owner set that already equals the policy also stays his.
  *Struck 2026-10-11 (#145):* the pinned value is now written whatever the key holds; see the amendment
  of that date below.
- **REFUSE, exit 3**, only for: a file or value mhw cannot read; an ownership record mhw does not own;
  an edit that would not parse.
- **The TOML parse guard needs Python 3.11 or later** (`tomllib`). Every Codex edit is parsed before
  the atomic replace; below 3.11 the check is skipped and the line editor stands alone. The editor
  finds the bare, `"basic"` and `'literal'` spellings of a key.
- **A recorded file outside `--home` (and `CODEX_HOME`) is never edited.** It is noted and left alone.
- **Backup and format.** Every write leaves the previous file as `<file>.pmhwc-models-backup`, then
  replaces the file atomically with its mode kept. The backup is overwritten on each write, so after a
  second write it no longer holds the pre-mhw original. JSON files are re-serialised whole: the same
  keys and order, but re-indented.
- **Uninstall** removes a key only while it still holds the value mhw recorded. *Appended 2026-10-11
  (#145): when install replaced a value, uninstall restores that value instead of removing the key.*

**3. Declared gaps.**

- **Kiro has no effort setting here.** Its effort is a per-model entry, and whether the pinned model
  accepts one was not verified, so the policy refuses a Kiro effort.
- ~~**Windows:** `install.ps1` does not render these values. The control is macOS and Linux only.~~
  ~~*Struck 2026-10-11: `install.ps1` runs the same script since the #145 follow-up; see the amendment
  "Windows parity and the bash login file".*~~ *(struck 2026-12-06, #606: the native Windows installer is removed; see [ADR-0055](0055-windows-through-wsl-or-git-bash.md) and the amendment of that date below)*
- **A vendor-retired pinned ID passes `--check` and breaks the session, with no fallback.** `--check`
  compares strings only. Measured on Claude Code by the agents-lead review of #119: a retired ID makes
  the session exit with a model error rather than fall back to a default. For Codex and Kiro the
  behaviour is a hypothesis. Kiro already marks retiring models `[EOL]` in its list.
- **A pinned ID implies a minimum harness version, and none is declared yet** (AGENTS.md principle 1).
  The same Claude Code probe reported that an ID outside its model catalog needs an update.
- **Layers above the user file win.** Workspace or project settings, the environment variables
  `ANTHROPIC_MODEL` and `CLAUDE_CODE_EFFORT_LEVEL`, and Codex profiles and `-m` all override the pin.
  The project layer winning was measured on Claude Code; the rest is read or documented. `mhw status`
  now reports a workspace override instead of saying the policy matches.
- **Kiro's native writer is not used.** `kiro-cli settings chat.defaultModel <id>` exists. The slice
  writes the flat key into `cli.json` itself, and the on-disk shape the native writer produces was
  not measured.

**4. On the reference machine.** The owner's user layer holds his own Claude Code `model` and Codex
`model_reasoning_effort`. ~~Those are KEPT, so those two pins take effect only after he deletes the keys
and installs again.~~ *Struck 2026-10-11 (#145):* the next install replaces them and says old -> new.

## Amendment 2026-10-10: implementing decisions 6 and 10 (brief text)

Pull request #126, into `rc/next`. Its evidence level is: *written and tested*. The tests assert the text is in the brief. Nothing is
installed on the reference machine, and both rules are instructions that no hook enforces.

**1. Where the text lives.** Item 5 of the implementation plan named `global/AGENTS.md` and
`overlay/AGENTS.md`. Both rules are new sections of `global/AGENTS.md` only: *Session close*, after
*Session goal anchor*, and *Hooks only for existential risk*. `overlay/AGENTS.md` is not edited. It is
generated from `overlay/profile.json`, which holds preferences and has no field for a rule. The global
brief already reaches every harness brief, and the profile renderer copies it into
`overlay/desktop-instructions.md`, which this slice regenerates.

**2. One clause is the agent's wording, not the owner's.** Decision 10 states only the close line and
its evidence. The brief adds: *"If the objective is not reached, say what is left instead."* Without
it, the close line would read as the only way to end a session.

**3. Declared gaps.**

- **Nothing enforces either rule.** For decision 6 that is the decision itself: a hook enforcing the
  hook principle would break it.
- **mhw neither installs nor checks the `cc-status` hooks.** `git grep cc-status` finds them only in
  this record, the brief, its test and the regenerated desktop text. ~~The exception is stated, not
  measured: that they are visual only and spend no model tokens is still the agent's unverified
  assessment.~~ *Struck 2026-10-10 (review of #126):* the token premise is measured false, see item 4.
- **The brief takes effect only after `mhw install` and a fresh session**, under the brief's own
  configuration-change rule.
- **Legacy admin-layer hooks stay registered on the reference machine until the admin layer is
  reinstalled.** The managed drop-in still registers the removed restart guard and picker guard.
  `install-managed.sh` retires them, but `mhw install` runs that step only with a terminal and the
  administrator password. Until then the brief's rule and the machine disagree; `mhw status` lists
  them as removed controls still installed.

**4. Review of #126, 2026-10-10.** Two wording fixes from the agents-lead lens and the gate:

- **The opening is a rule, not a description.** *"Hooks on this workstation exist only to mitigate
  existential risk"* was false on the reference machine (the leftovers above). It now reads *"Use
  hooks on this workstation only to mitigate existential risk"*, and the brief adds: *"A hook still
  registered from an earlier install is a leftover to remove, not an exception; `mhw status` lists
  it."* That `mhw status` lists them was read from `global/workstation.py` (`admin_report`) and its
  test, not re-run against the reference machine.
- **The `cc-status` cost is declared.** Measured by the orchestrating Claude Code session on
  2026-10-10: the line it prints appears in the model's context on each prompt submit and at session
  start. The owner kept the exception with that cost declared
  ([decision](https://github.com/tedeuxx/mhw/pull/126#issuecomment-6100239143)). The brief now says
  so and that it makes no permission decision, in place of *"spending no model tokens"*.

## Amendment 2026-10-10: implementing decision 7 (slice F)

**1. Where it lives.** ~~`mhw scan` is dispatched by `main` in `global/workstation.py`. The logic is in
`global/scan.py`, imported on demand as `mhw check` imports `global/prerequisites.py`. It calls the paste
filter's `find_spans` from `global/clipboard/clipboard_guard.py` as it is.~~ *(Struck 2026-11-19, #486:
`mhw scan` is `src/commands/scan.js` on `src/lib/clean.js`; see the 2026-11-19 amendment below.)* There
is no second detector.

**2. What it scans.** By default, the files this branch changed since it left its upstream: the merge
base of `HEAD` and `@{upstream}`, compared with the working tree (*and, appended 2026-10-10, every
commit after that merge base: see item 7*). That covers committed and uncommitted
changes to tracked files. Deleted and untracked files are not scanned. `--base=REF` replaces
`@{upstream}`, and explicit paths replace the git selection. Whole files are scanned, not only the
changed lines, so a finding that predates the branch is reported again in a file the branch touches.

**3. What it prints.** One line per finding: `path:line: category, N chars`. A file it does not scan
(binary, over the paste filter's `max_bytes`, unreadable) is named with the reason. All six categories
are reported, whatever `block_categories` says, because that setting decides what blocks a prompt.
Employer and client terms are matched only when the term list and its salt are readable without a
prompt. On a CI runner there is no term list, so that category is never checked there.
*Appended 2026-10-10 (#120 review, lens finding 2): whenever that category is not checked (no term list,
an empty or unreadable one, or no salt), a NOTE line says so. Its absence is never silent.*

**4. Exit codes.** 0 with or without findings. 2 when the scan cannot run: not a git repository, no
upstream and no `--base`, or an unknown argument. No opt-in blocking flag exists. *Appended
2026-10-10 (#120 review, SonarCloud S8705 and S8707): a `--base` value that starts with `-` or does not
resolve to a commit also exits 2. The ref is verified with `git rev-parse --verify --end-of-options`,
and only the verified id reaches `git merge-base`, after `--end-of-options`. A path that resolves outside
the current directory (explicit paths) or outside the repository (git mode, for example a tracked
symlink) is not opened: it is reported as `SKIPPED` with the reason, and the exit code stays 0.*
*Appended 2026-10-10 (#120, SonarCloud S8707 resolved by construction rather than accepted): an
explicit `PATH` no longer reaches `open()`. `mhw scan` lists the files with
`git ls-files -z --cached --others --exclude-standard` in the current directory; each `PATH` is
normalised only to look a file up in that list, and the file opened is git's own entry joined to the
current directory. A `PATH` git does not list (missing or ignored) is `SKIPPED` as `not a file git
lists`; a directory is `SKIPPED` as `a directory, name its files`, not expanded. Explicit paths
therefore need a git repository now: outside one the scan exits 2. The containment check before
`open()` stays, because a listed symlink can still point out of the directory or the repository.*

**5. CI.** `.github/workflows/outbound-scan.yml` runs `mhw scan --base=origin/<PR base>` on every pull
request. ~~It is not among the needs of the `delivery-ci` gate, so it never blocks a merge.~~
*Corrected 2026-10-10 (#120 review, lens finding 3): findings never block, because the scan exits 0 with
findings. A scan that cannot run, or crashes, turns the `scan` check red. `workspace/delivery.py`
refuses any head check that is not green, so that red check then holds the checked merge. Failing
closed there is intended. The job is still not among the needs of `delivery-ci`.*

**6. The rule.** `global/AGENTS.md` item 8 tells the agent to run `mhw scan` before every push and pull
request. It is an instruction. No hook runs the scan. *Appended 2026-10-10 (#120 review): findings
never block a push or a merge, but a scan that cannot run holds the checked merge (item 5). Item 8 now
says that it is an instruction, that no hook runs it, and that it is macOS and Linux only. It also tells
the agent to fix a finding in an unpushed commit by rewriting that commit, not with a follow-up commit.*

**7. Declared gaps.** ~~On Windows, `bin/mhw.js` does not route `scan`, so the command exists on macOS and
Linux only.~~ *(Struck 2026-12-06, #606: `bin/mhw.js` maps nothing per OS any more
([ADR-0055](0055-windows-through-wsl-or-git-bash.md)), and `mhw scan` itself left the command line at #600;
CI runs the scan from `.github/scripts/outbound-scan.js`.)* ~~The scan reads the working tree, not the commits, so with uncommitted edits it does not
scan exactly what a push sends.~~ *Corrected 2026-10-10 (#120 review, lens finding 1): that sentence
understated the gap. Scanning only the final tree missed content added in one unpushed commit and
removed in a later one, and it missed commit messages. The default mode now also scans the added lines
and the message of every commit between the merge base and `HEAD`. It reports them as
`<short-sha>:path:line: category, N chars` and `<short-sha>:message: category, N chars`. What remains
outside: a merge commit's own diff (its message is scanned, and the commits it brings in are scanned one
by one), file and path names, and untracked files. With uncommitted edits, the working-tree half scans
what is on disk, not what a push sends. A finding in an unpushed commit is fixed by rewriting the commit
that introduced it. A follow-up commit would leave it in the push.*
*Appended 2026-10-10 (#120 review round 2, finding B2): the agent's own attribution instruction puts a
`Co-Authored-By` trailer with the vendor's no-reply address in every commit, and the message scan
reported that address on each one, so item 8 told the agent to strip a trailer it is required to add.
~~In the commit-message path only, a line whose whole form is `Co-Authored-By: <name> <that exact
address>` (the key in any case) is no longer reported.~~ The shared detection engine is unchanged, so
the paste filter still treats the address as it did. The same address elsewhere in a message, in
another trailer, or in a file or a commit's added lines is still reported, and so is a
`Co-Authored-By` line with a different or lookalike address.*
*Corrected 2026-10-10 (#120 review round 3): the struck sentence exempted the whole line, so the name
field was never scanned, and a credential, an email or a CPF placed there was not reported. ~~In the
commit-message path only,~~ the name is scanned; only the vendor no-reply address in that trailer is
exempt. The key and the name stay in the scanned text, the line count is kept, and the exact trailer
still gives no finding.*

*Amended 2026-10-18 (#200): the required attribution can come from either installed agent vendor.
The same exact, ~~commit-message-only~~ exception now also recognises OpenAI's vendor no-reply address in
a `Co-Authored-By` trailer. Both addresses remain findings in the subject, body, another trailer or a
file, and the attribution name remains scanned. This changes no detector and creates no general email
allow list.*

*Amended 2026-12-20 ([#724](https://github.com/tedeuxx/mhw/issues/724)):* the same two vendor
addresses are also exempt in the command text the `PreToolUse(Bash)` check scans, such as a
~~`git commit -m` argument,~~ a heredoc or a `bash -lc` string. Only the address itself is exempt, and ~~only
on a line that starts with~~ *(struck 2026-12-29, #877, below)* `Co-Authored-By:` (the key in any case) and carries a non-blank name, then
exactly one of the two addresses inside `<…>`, followed by optional spaces or tabs and then a quote, a
`)` or the end of the line. The name and everything else on the line and in the command are still
scanned. It is still no general email allow list. ~~A commit message the command text does not carry,
such as `git commit -F <file>` when the commit and the push share one call, remains the residual hole,
tracked in [#725](https://github.com/tedeuxx/mhw/issues/725).~~

*Amended 2026-12-29 ([#877](https://github.com/tedeuxx/phw/issues/877)):* in the command text, the
`Co-Authored-By:` of the #724 exemption starts a line **or comes right after a `"` or a `'`**, so the
trailer passes as the first thing inside its own `-m`, `--message=` or `--trailer`. The struck sentence
stopped being true: a session writes the mandated trailer that way, and the check refused it. The two
addresses, the non-blank name, what may follow the address, and the name still scanned do not move. One
thing narrows: the name stops before another `Co-Authored-By:`, so a trailer whose name holds the key is
scanned whole and refused, at the start of a line too, which is the safe side; a trailer quoted inside
such a name is still read by itself. Without that stop every quote read to the end of its line, the time
grew with the square of the line, and about 1 MB took the check to the hook's 30 s timeout, after which
the harness lets the call through (the vendor's documentation, not measured here). A quote inside a message counts too (`-m "a 'b'<trailer>"`), which is accepted because only a
listed vendor address leaves the scan. The trailer in the middle of a text or indented is still scanned.
When the text is scanned and which calls count as only quoting are unchanged. *Written and tested*; not
probed in a session.

*Amended 2026-12-20 ([#725](https://github.com/tedeuxx/mhw/issues/725), option B, the owner's
[choice](https://github.com/tedeuxx/mhw/issues/725#issuecomment-7877840494)):* the `PreToolUse(Bash)`
check now refuses a call that both creates a commit (`commit`, `merge`, `am`, `cherry-pick`, `revert`,
`commit-tree`) and sends it out (`git push`, `gh pr create`), before any git read, and tells the agent
to split it: commit in one call, push in the next, where the push scans the new commit. Two readings
decide it: the parsed command words, which see through env and wrapper prefixes and Codex's argv form,
and a text reading of a literal commit then `git push` or `gh pr create`, which catches `sh -c`,
`bash -lc`, `eval`, `$(…)` and backticks. That closes the
residual hole struck above, and it means a `git commit -m` beside a push no longer reaches the command
scan, so the #724 exemption applies there no more; it still applies to a message the scan does read
beside an outbound act, such as `git tag -a -m … && git push`. A commit alone has no outbound act and
is not scanned until its push. The residuals are the verbs `rebase`, `pull`, `stash`, `tag` and
`notes`, a git alias (`git ci`, or `git -c alias.p=push p`), a variable as the program word, a wrapper,
function or script that commits and pushes without naming both in the command text, and a push from the owner's own
terminal. It over-refuses on the safe side, for example: ~~a commit message that quotes a literal
`git push`,~~ *(struck 2026-12-22, #759, below)* a `merge`, `cherry-pick` or `revert` that creates no commit, a text search for `git commit`
beside a push, and, in the text after a value-taking git option, a commit verb or `push` read anywhere
before the next `git` word, because a quoted value is cut into words there. Each costs one extra call,
or a message moved to `git commit -F <file>`. *Written and tested* by
calling the exported functions; not probed in a session.

*Amended 2026-12-22 ([#759](https://github.com/tedeuxx/mhw/issues/759), PRD decision 62), ~~**proposed**~~ accepted with the merge of the pull request that marks it, under the owner's [standing authorization](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8038442547) of 2026-12-24, as it carries out decision 62 of revision 6:*
the `PreToolUse(Bash)` check now passes a call that only **quotes** `git push` or `gh pr create`, when the
whole call has one small shape. This narrows the control: two cases it used to scan are no longer seen
(*What it costs*, below).
Until now it read such a quotation as a push from the working directory, and a quoted commit then push as
one call that does both. That over-refusal was the recorded choice above. It also stopped searches, commit
messages and notes, so this amendment reverses it for one small shape of call, matched whole (`quotesOnly`):

- every word is plain (letters, digits and `. / : @ % + , - _`) or quoted from end to end, and a double-quoted
  word holds no `$`, backtick or backslash;
- every command is `cat`, `echo`, `head`, `tail`, `wc`, `ls` or `cd`; `grep` or `rg` with short options other
  than `-z` and `-Q`; or `git`, with at most one `-C DIR`, then `commit`, `add`, `status`, `log`, `show`,
  `diff` or `grep`, each with a few listed options (never `-c`, `--ext-diff`, `--output` or `grep -O`);
- the only redirections are `2>&1` and `2>/dev/null`, and at most one `<<'EOF'` heredoc, which must end the
  call. `cat` may write that heredoc to a file when only `cd` comes before it, because the file could be a git
  hook or a program that the same call runs.

Any other call keeps the refusal above.

*Rejected:* skipping quoted text in general (`sh -c 'git push'` is quoted text); a list of dangerous
programs (one forgotten program is a missed push); and a reader of the shell grammar, with `$(…)`, variables
and unquoted heredocs, which was built first and dropped: it was 300 lines to maintain in a security check, and
bash 3.2 probably reads a heredoc inside `$(…)` differently (not verified). `printf`, `tee` and `gh` are left out: zsh evaluates a
numeric `printf` argument, and `printf -v` assigns a variable; `tee` writes files; and `gh` sends its own
arguments out, so its text is worth the scan.

*What it costs.* Two cases the check used to scan are no longer seen:

- a file written with a push in it (a script, a git hook) is no longer read as a push at that moment, and the
  later call that runs the file names no push; that was already so for a file written by another tool;
- a listed program can still run what was configured **before** the call: a git hook, filter, `fsmonitor`,
  commit editor, external diff, textconv or signing program, or a shell alias or function that replaces a listed name.

A call that quotes a push outside this shape is still refused when the branch or the command text holds a
finding, when it names a commit and then a push, or when the check itself cannot run. That includes a message
given as `git commit -m "$(cat <<'EOF' …)"` (use `git commit -F - <<'EOF'`), any `$` or backtick in double
quotes, a comment, an unquoted `*` or `=`, a long option of `grep` or `rg`, `gh api … -f body="run git push"`,
`sed`, and a heredoc followed by any other command.

*Written and tested* by calling the exported functions; the calls that must pass were also run under bash
with a stub git. Not probed in a session, and not installed.

## Amendment 2026-10-10: implementing decision 9 (owner-action queue)

**1. The label.** `owner-action` exists in `tedeuxx/mhw`, described *"An action only the owner can
take"*. It was created once with `gh label create`; `gh label create` exits 1 on an existing label, so
re-running it is safe but not silent. No owner-action Issue was opened by this slice.

**2. Where the count shows.** `mhw status` gains one line, `owner actions`, naming the label and the
repository. `mhw status --summary` appends `· owner actions: <count>` to its `workstation` line instead
of adding a line, so the summary keeps its ten-line bound. The logic is its own module,
`global/owner_actions.py`; `global/workstation.py` only imports it, stores the text in the gathered
facts and prints it.

**3. How it is read.** Read-only: ~~`gh issue list --repo tedeuxx/mhw --label owner-action --state open
--limit 1000 --json number`, counted in Python. `--limit` is set because gh pages at 30 by default; a
count at 1000 shows as "1000 or more".~~ *(Struck 2026-12-21, #680: read over REST; the amendment of that
date, below.)* Each gh call is bounded by a 5-second timeout. The repository and
label are constants, not an overlay value.

**4. Never a false 0.** When the count cannot be read the view says `not read (<reason>)`, and status
still exits 0. The reasons: gh not found, gh could not run, gh timed out, gh not authenticated (exit 4,
measured with gh 2.93.0; or an HTTP 401 in gh's error text, not measured), offline, gh exited N, output not understood. gh's own error
text is classified and never printed. **An absent label is also "not read":** `gh issue list` with a
label that does not exist prints `[]` and exits 0 (measured), which would read as 0. So a 0 is shown
only after a second read-only call, ~~`gh label list --limit 1000 --json name`,~~ *(REST since
2026-12-21, #680)* finds the label by exact name. `gh label list --search` was not used: right after creation it did not find the new label
(measured).

**5. Declared limits.**

- The count is of open Issues carrying the label. It says nothing about whether each one is still an
  action only the owner can take.
- `mhw status` now makes one or two network calls, so it can wait up to 10 seconds when GitHub is slow
  to answer. A machine with no gh, or with gh not logged in, answers at once.
- Pull requests carrying the label are not counted: ~~`gh issue list` lists Issues only~~ *(since
  2026-12-21, #680)* the REST list includes them and the reader filters them out.
- ~~On Windows, `mhw status` runs `install.ps1`'s check, which does not show the count.~~ *(Amended
  2026-12-06, below: the same status view under WSL or Git Bash.)*

## Amendment 2026-10-10: implementing decision 1 in mhw (sphere line)

**1. The line.** The root `AGENTS.md` of mhw carries `sphere: personal` on a line of its own, directly
under the title and above the first section, so an agent reading the brief meets it first. One
sentence after it says the line is a declaration only.

**2. What is not adopted.** As decided, the blueprint's stop-on-undeclared default is not adopted. No
hook, check or instruction makes an agent stop in a workspace that carries no sphere line.

**3. Test.** `workspace/delivery_test.py` asserts that the root brief carries exactly one
`sphere:` line, that its value is `personal`, that it sits above the first section, and that the
declaration-only sentence is present. Each of those was broken in the source and the test went red.
It asserts the line is written, not that any agent reads it.

**4. Pending.** tadeumendonca-io and tadeumendonca-skills do not carry the line yet. Each gets its own
pull request in its own repository; implementation-plan item 8 is complete only when both land.

## Amendment 2026-10-11: install applies every workstation setting itself (#145)

**1. The owner's rule.** Issue [#145](https://github.com/tedeuxx/mhw/issues/145), in his words:
*"voce tem que corrigir sua distribuicao, o objetivo é nao ter intervencao manual minha na configuracao
da workstation."* (You have to fix your distribution: the goal is no manual intervention from me in the
workstation's configuration.)

It reverses the "owner value is KEPT" rule of slice B (decisions 5 and 8; struck above) and turns three
owner actions into installer work: #123 (the model pins), #124 (the Codex MCP server, decision 2) and
#127 (the allow entries, decision 4), plus the paste wrapper's start-up line (ADR-0033). The four items
share three properties: a backup of the previous file, an output line naming old -> new (`CHANGED`, which
`mhw install` always shows, without `--verbose`), and a way back.

**2. Model and effort (decisions 5 and 8).** ~~`global/models/model_defaults.py`~~
`src/render/model-defaults.js` (struck 2026-11-19, #481: see the amendment of that date) writes the pinned value
whatever the key holds. The owner's latest value is recorded beside the key, under `"replaced"` in the
ownership record, and uninstall restores it: a value he sets after an install replaces the one recorded
earlier (review of #146), and a key he deleted records nothing. A key that had no value is removed. `--check` reports a
held value as `DRIFT … old -> new`, a pending write, so `mhw status` counts it and no longer says the
owner holds it. Unchanged: REFUSE, exit 3, for an unreadable file or value, a foreign record, or a TOML
edit that would not parse (the parse guard needs Python 3.11+, as before).

**3. Codex MCP (decision 2).** `global/mcp/mcp_render.py` (ADR-0017) owns only its managed block, and a
hand-written `aws-api` table sits outside it, so reconciling through the renderer would not reach it. A
targeted removal does: ~~`global/mcp/mcp_retire.py`, run by `install.sh`,~~ *(removed 2026-10-18,
see that amendment)* removes each server listed in
`global/mcp/retired-servers.conf` (only `aws-api`) from `${CODEX_HOME:-~/.codex}/config.toml`, table and
sub-tables, nothing else. The result must parse (tomllib) and equal the original minus that server, or
nothing is written; without tomllib a file naming the server is refused. No server content is ever
printed. A copy listed in the managed block is named, not edited: it comes back from the local MCP
definition on the next render. A `config.toml` that is a symbolic link is written through: the link
stays and its target loses the server. The backup `config.toml.pmhwc-mcp-backup` is the way back, made
owner-only (0600) because it holds the removed server's environment values; uninstall does not re-add a
retired server. A test calibrates the equality guard: an edit that drops one key too many is refused.

**4. Allow list (decision 4).** `allow_retire` in `global/allow-list.sh` removes from `permissions.allow`
in `~/.claude/settings.json` exactly the rules in `global/allow-retired.conf`: for `find` and `awk`,
each of the three wildcard spellings the Claude Code permissions documentation
(https://code.claude.com/docs/en/permissions, read for the review of #146) gives a whole-program allow:
`Bash(x *)`, the current form; `Bash(x:*)`, documented as equivalent; and `Bash(x*)`, which also matches
longer names. The bare `Bash(find)` and `Bash(awk)` match only the command with no argument and stay. The parser's wider refusal set (every
interpreter and dispatcher) is not applied to the owner's own rules: decision 4 removed only these two
("everything else stays"), and a rule the owner wrote that the list does not name stays. The backup
`settings.json.pmhwc-allow-backup` is the way back; uninstall does not re-add a rule the policy retired.
The two project settings files of #127 are outside this repository and untouched.

**5. Paste wrapper (ADR-0033).** `install.sh` writes one marked block that sources the snippet into the
start-up file of `$SHELL`: zsh `${ZDOTDIR:-~}/.zshrc`, bash `~/.bashrc`. It replaces a differing block
whole and the earlier one-line form (Issue #58's opt-in), never duplicates, keeps the previous file as
`<file>.pmhwc-backup` and writes through a symbolic link. Uninstall removes exactly the block: the file
comes back byte for byte, except that a final newline install added to a file that had none stays. Damaged
markers are refused. A file chosen by default must be inside `$HOME`: an inherited `ZDOTDIR` pointing
elsewhere writes nothing and the line is printed with that reason (review of #146: three suites run
under a throwaway HOME had written the block into an exported `ZDOTDIR`; each suite now also pins
`SHELL` and unsets `ZDOTDIR`, and CI asserts an exported sentinel `ZDOTDIR` stays empty). `--shell-rc=FILE` names another file and `--shell-rc=none` writes none; another
shell gets the line printed as an owner step, the one residual.

**6. Evidence level.** *Written and tested* in throwaway homes (`global/install.test.sh` sections 2,
2c'', 17 to 20, ~~`global/models/model_defaults_test.py`~~ `test/render/model-defaults.test.js` (struck 2026-11-19, #481: see the amendment of that date),
`global/mcp/mcp_retire_test.py`,
`global/workstation_test.py`); **not installed** on the reference machine.

**7. Declared gaps.**

- ~~**Windows.** `install.ps1` does none of the four.~~ *Struck 2026-10-11: it does three; see the next
  amendment.*
- ~~**bash on macOS** reads `~/.bash_profile` in a login shell, not `~/.bashrc`, so a bash user there gets
  the block in a file Terminal does not read by default. Not measured.~~ *Struck 2026-10-11: the login
  file gets the block too; see the next amendment.*
- **One backup per file.** Each backup is overwritten by the next write of that item, so after two
  writes it no longer holds the pre-mhw original (the model record keeps the replaced value itself).
- **The MCP and allow backups hold what was removed.** `config.toml.pmhwc-mcp-backup` keeps the removed
  server as it was, any environment value included, at mode 0600.
- **The allow spellings are documented, not measured.** They were read from the vendor documentation
  above; no harness probe matched them.
- **What stays the owner's, by design:** the administrator password, the vendor trust approvals (Codex
  `/hooks`, never forged), ratifying records, and opening a fresh session after an install.

## Amendment 2026-10-11: Windows parity and the bash login file (#145 follow-up)

The two gaps named in item 7 above, and stated on the release candidate PR #148, are closed as far as each
platform allows. Refs #145.

**1. Windows.** ~~`global/install.ps1` now runs three of the four items, through the same Python scripts
`install.sh` runs, in the same order (the MCP step before the model step, so the model backup never holds
the retired server):~~ *Struck 2026-12-06 (#606): item 1, its table and the paragraph after it describe the
native Windows installer, which [ADR-0055](0055-windows-through-wsl-or-git-bash.md) removes; Windows runs
`mhw install-user` under WSL or Git Bash (see the amendment of that date below).*

| #145 item | ~~`install.ps1`~~ |
| --- | --- |
| Codex MCP: `aws-api` leaves `config.toml` | ~~`global/mcp/mcp_retire.py`, unchanged~~ ~~removed 2026-10-18 (#206)~~ |
| Model and effort pins (Claude Code, Codex, Kiro CLI) | ~~`global/models/model_defaults.py --home=%USERPROFILE%`~~ ~~`node src\render\model-defaults.js --home=%USERPROFILE%` (struck 2026-11-19, #481: see the amendment of that date), with the overlay's `model-defaults.json`~~ |
| Retired `find` and `awk` allows | ~~in PowerShell, from `global/allow-retired.conf`: exactly the listed rules leave `permissions.allow`, backup `settings.json.pmhwc-allow-backup`, the same `CHANGED`, `DRIFT` and `WOULD CHANGE` lines~~ |
| Paste wrapper start-up block | ~~**cannot apply**: the wrapper needs a POSIX pty and `/usr/bin/python3` (ADR-0011, ADR-0033). One `NOTE` line says so~~ |

~~Each Python step needs Python 3.9 or later; without it the step prints `SKIP` and the run exits 2, as the
working-method step already did. Declared limits on Windows: there is no `mhw uninstall` (it is refused
there), so the backup beside each file is the way back. Every backup is owner-only on Windows too (a
security finding is fixed, never accepted): 0600 is a POSIX mode, so the empty backup is first given an
access list that grants the current user alone, with inheritance disabled, and only then filled
(`Copy-Private` in `install.ps1`; `owner_only_acl` in `global/private_copy.py`, by SID through `icacls`,
for the Python steps). A failure to set it writes no backup. *Written and tested*: CI runs
`global/install.test.ps1` section 14 under Windows PowerShell 5.1 and PowerShell 7, and asserts the
access list of all six backups there and of the deny-floor backup in section 6. **Not installed** on any
Windows machine.~~ *(Struck 2026-12-06, #606: see above.)*

**2. The bash login file on macOS.** A bash login shell, which Terminal.app opens, reads the first of
`~/.bash_profile`, `~/.bash_login` and `~/.profile` that exists, and never `~/.bashrc`. On macOS with
bash, `install.sh` now also writes the block into that file, with the same merge, marker, backup (0600)
and uninstall as `~/.bashrc`:

- `~/.bash_profile` or `~/.bash_login`, whichever bash reads, gets the block; neither is created over the
  other.
- When neither exists and `~/.profile` does, nothing is written and the line is printed as an owner step.
  `sh` reads `~/.profile` too, where a function named `kiro-cli` is a syntax error, and creating
  `~/.bash_profile` would stop bash reading `~/.profile`.
- When none of the three exists, a new `~/.bash_profile` holds the block.
- Uninstall removes the block from `~/.bash_profile` and `~/.bash_login` on every platform.
- Install records each start-up file it created (`shell-rc-created.list` in the data directory). Uninstall
  deletes such a file when nothing but the block was in it, so an empty `~/.bash_profile` never stays behind
  to stop bash reading a later `~/.profile`. A file that was there before install, even an empty one, is
  never deleted.
- A start-up file that is a symbolic link to a missing file is refused with a `REFUSE` line (exit 3):
  nothing is created through it, and the later install steps still run.

On Linux nothing changes: desktop terminals open non-login shells, and the usual `~/.profile` sources
`~/.bashrc`. *Written and tested* (`global/install.test.sh`, the bash login cases; a real `bash -l` defines
the wrapper functions on macOS); **not installed**.

**3. One backup helper.** The four Python copies of `private_copy` (they had drifted: only the Kiro one used
`O_NOFOLLOW`) are now one, `global/private_copy.py`. Each step puts `global/` first on `sys.path`, so no module
of that name on `PYTHONPATH` or in site-packages can stand in for it (tested). ~~On Windows the exclusive handle
stays open while the access list is set, and the bytes go through that handle.~~ *(Struck 2026-12-06, #606:
no native Windows install path remains; see [ADR-0055](0055-windows-through-wsl-or-git-bash.md).)* The shell form in `install.sh` stays, because
`install.sh` must run without `python3`. It never opens the destination: it refuses anything still there
after the unlink, writes the bytes into a fresh `mktemp` file beside it (exclusive, 0600) and hard-links that
to the destination. `link(2)` is exclusive and does not follow a link already there, so nothing planted
after the check (a FIFO, a link to a FIFO or to a device) is ever written to. A directory planted there
gets the link inside it under POSIX `ln`; that one name is taken back out and the copy refused. The result
must be a regular file, not a link. `global/private_copy_test.py` runs both forms on the same cases (FIFOs
and a link to `/dev/null` included, and things planted after the unlink and after the check) and fails if
they differ, if either blocks on a FIFO, or if any Python file defines its own copy again. Two checks in
the shell form (the absence check after the unlink and the final regular-file check) are defence in depth:
`ln`'s exclusivity already decides every case the suite plants, so removing either one alone leaves it
green.

## Amendment 2026-10-11: accepted ([Issue #125](https://github.com/tedeuxx/mhw/issues/125))

The owner ratified, in session on 2026-10-11, all eight implementation amendments above: slice A,
slice B, the brief text, slice F (including its fail-closed CI check when the scanner cannot run), the
owner-action queue, the sphere line, #145, and the #145 Windows and bash-login follow-up. Recorded on
Issue #125 in [this comment](https://github.com/tedeuxx/mhw/issues/125#issuecomment-6114071072):
*"ratified all eight ADR-0035 implementation amendments"*. The status moves from proposed to
accepted. Nothing in the decisions or the amendments changes; the evidence levels stated in each
amendment stay as written (most items are written and tested, not installed).

## Amendment 2026-10-18: the one-shot removals leave the installer (Issue #206)

Status unchanged (accepted). The owner's decision on Issue #206 (*"Os 4 agora"*) removes two install-time
migrations this record and ADR-0032 added, and the retired-server policy file with them:

- **Decision 2's `aws-api` removal.** `global/mcp/mcp_retire.py`, `global/mcp/retired-servers.conf` and
  the suite are removed, with their calls in `install.sh` and `install.ps1`. Decision 2 itself stands:
  cloud access goes through the CLI. Only the migration that took a hand-written `aws-api` table out of
  the Codex configuration is gone, so a table still there is now removed by hand. An earlier
  `config.toml.pmhwc-mcp-backup` stays the way back.
- **The plugin retirement** (ADR-0032, 2026-10-13 amendment) is removed the same way.
- **Item 6 of the #145 amendment** therefore names one suite fewer, and the Windows table's first row no
  longer runs. `install.test.sh` and `install.test.ps1` now assert that an `aws-api` table is left alone
  and that no MCP backup is written.
- **Evidence.** On the reference machine the Codex user configuration carries no `aws-api` entry (the
  owner's read-only check on #206). Replicator installs were not checked; the release notes ask them to
  run `mhw status` and remove a leftover table by hand.

## Amendment 2026-11-01: decision 7 reaches a post before it is published (Issue #34)

Status unchanged (accepted). This extends decision 7's control to the second exit path the owner
named, posts on the social networks; it changes no detector and no category.

**Context.** The owner's answer on Issue #34 (2026-10-01), on a finding in a post about to go out:
*"limpar sozinho e publicar"*. Decision 7 already informs and never blocks, which matches it, but the
scan reached only what git tracks. A social post is text the orchestrator types through a browser
extension (`content-publishing` step 10), so no scan reached it.

**1. A fourth mode.** `mhw scan --file=PATH` scans exactly one text file, whether or not git tracks it,
inside a repository or outside one. Same engine (`find_spans`, through `scan_text`), same report
(`path:line: category, N chars`, never the matched text), same exit codes: 0 with or without findings;
2 when `PATH` names no regular file (missing, a directory), when `--file` is empty or given twice, or
when it is combined with `--base` or with `PATH` arguments. A binary, too large or unreadable file is
`SKIPPED` with the reason, as in the other modes.

**2. What it gives up, on purpose.** Item 4's 2026-10-10 append made an explicit `PATH` unable to reach
`open()`: only git's own entry is opened. `--file` cannot keep that property, because the file it
exists for is one git does not list. The path the caller names is resolved with `realpath` (a symlink
is followed to the file it names), must be a regular file, and is then read. Reading it only produces
positions and categories. If SonarCloud reports S8707 on this path, that is this trade, stated here
rather than hidden; the other three modes keep item 4's construction unchanged.

**3. The step that uses it.** `content-publishing` step 10 adds a bullet: write each post's exact text
to a scratch file, run `mhw scan --file`, rewrite any finding toward the abstract
([ADR-0012](0012-operational-judgement-delegated-to-the-harness.md)) and scan again; a `[REDACTED:…]`
marker never appears in a public post; the owner is told the category only. It is an instruction.

**4. Declared gaps.** Out of reach: e-mail and other cloud connectors, and text typed straight into a
desktop or web application. Nothing checks that the scan ran or that the posted text is the scanned
file. Employer and client terms are checked only where the term list is readable, with the NOTE line
of item 3 otherwise. macOS and Linux only, as item 7 states for every mode.

**5. Evidence level.** *Written and tested*: `global/scan_test.py` covers an untracked finding inside
and outside a repository, a clean file, a binary file and the exit-2 cases, and it goes red when the
`--file` branch or its regular-file check is disabled in the source. Not installed on the reference
machine; no post has been scanned through it yet.

## Amendment 2026-11-01: five more detection categories (Issue #36)

Status unchanged (accepted). This adds categories to the one detection engine that decision 7 reuses,
`find_spans` in `global/clipboard/clipboard_guard.py`. The paste wrapper, the prompt hook and `mhw scan`
all call it, so all three get the categories at once. It changes no surface's response: the wrapper
still replaces, the hook still blocks, and the scan still informs and never blocks.

**Context.** The owner's ruling on Issue #36 (2026-11-01): a detector for each of five categories, phone,
postal address, contract and salary values, health and colleague names. The first three are patterns.
Health and colleague names are patterns seeded by a private term list where a pattern cannot tell, and
that list stays out of the repository.

**1. The categories.** The engine reports eleven categories, in this order: `employer-client-term`,
`credential`, `email`, `payment-card`, `cpf`, `cnpj`, and since this amendment `phone`, `postal-address`,
`contract-value`, `health` and `colleague-name`. Each new pattern needs a cue that a plain number, date
or identifier does not carry:

- `phone`: the Brazilian `+55` code or a parenthesised Brazilian area code (two digits 1 to 9) and a
  hyphenated number, or another `+` country code; 10 to 15 digits.
- `postal-address`: a hyphenated CEP, `CEP` and eight digits, a Brazilian street line (the street word,
  a capitalised name, the number) or an English one (the number, capitalised words, the street word).
- `contract-value`: an amount with a currency symbol or code (`R$`, `US$`, `€`, `£`, `BRL`, `USD`,
  `EUR`, `GBP`, or `$` with a thousands separator or `k`), counted only with a contract or salary word
  on the same line within 80 characters. A price or a budget alone is not reported.
- `health`: a CID-10 or ICD-10 code with its prefix. A "diagnosed with" pattern was tried and dropped,
  because it is ordinary engineering text. ICD-11 codes are not covered, because their shape collides
  with hexadecimal.
- `colleague-name`: one to four capitalised words right after a possessive and a colleague word ("my
  colleague", "minha gestora" and similar).

**2. The private lists.** Health terms and colleague names that no pattern can tell are matched against
two more term lists, loaded the same way as the employer and client list: salted HMAC hashes, never
plaintext, the same salt, the same matching (up to six words, accents and case folded). Each list has its
own file beside the first: `clipboard-terms-health` and `clipboard-terms-colleague` in the local overlay.
They are written only by `clipboard_guard.py add-term --list health|colleague-name`, from the terminal
with echo off. Where a list or the salt cannot be read, the hook says term matching was not checked,
and `mhw scan` prints a NOTE that names each list and says its category was checked by its pattern
only.

**3. Report-only.** A new setting, `report_categories`, makes a category report-only when it is also
removed from `block_categories`. The prompt hook names it in a notice and sends the prompt unchanged.
The paste wrapper forwards it unchanged and counts it in its session summary, because a notice in the
middle of a session would corrupt the CLI's screen. `mhw scan` reports every category whatever either
setting says. A category in both lists blocks. A name that is not a category empties the setting.

**4. The false-positive threshold, and what it measured.** Threshold: a category ships report-only if
the engine reports even one false positive on the measured corpus. On a false positive the wrapper and
the hook rewrite or block the owner's own prompt. Measured on 2026-11-01 at `98b04f7e6632`, before
this change's own fixtures and comments: 0 findings for each of the five categories over every tracked
text file, 0 over the 80,369 lines added in the history and 0 over its 576 commit messages. The
instrument was checked on the same corpus: the email category, run the same way, reported 12 and 399.
~~So all five block by default, and `report_categories` is empty.~~ *Struck 2026-11-01, gate round 1: two categories are report-only by default; see the next amendment.* The corpus is English engineering text,
not the owner's Portuguese conversation, where these patterns are more likely to fire. That is the gap
the setting exists for: one line makes a noisy category report-only.

**5. Evidence level.** *Written and tested*: `clipboard_guard_test.py` holds synthetic positives, each with
its exact span, and near-miss negatives for each category, plus the private lists, report-only and
`add-term --list` through a pty. `paste_wrapper_test.py` covers a report-only paste through a real
wrapper process, and `scan_test.py` covers the new categories and the list NOTEs. Each detector's source
was mutated to turn its tests red, then restored. Not installed on the reference machine; not probed
in a harness. macOS and Linux, as before.

## Amendment 2026-11-01: two categories ship report-only (Issue #36, gate round 1)

Status unchanged (accepted). This corrects the outcome of item 4 of the amendment above, keeping its
threshold: a category ships report-only if the engine reports even one false positive on the measured
corpus.

**Context.** Item 4 measured English repository text, and it named that corpus as unrepresentative. The
merge gate (`quality-assurance`, round 1 on PR #412) measured the corpus the wrapper and the hook actually
receive: 54 synthetic Portuguese work lines, covering meetings, streets mentioned in passing, prices,
versions, dates, ticket numbers, ID ranges, a colleague by name and code-like tokens. Each hit was
classified as a realistic false positive, a contrived one (deliberately adversarial) or a true finding.

| Category | Lines hit | Realistic false positives | Contrived | True |
| --- | --- | --- | --- | --- |
| `contract-value` | 13 | 12 | 0 | 1 |
| `postal-address` | 12 | 10 | 0 | 2 |
| `phone` | 2 | 1 | 1 | 0 |
| `colleague-name` | 7 | 0 | 6 | 1 |
| `health` | 1 | 0 | 1 | 0 |

**Cause.** In `contract-value`, several cue words also name a price, a plan or a vendor deal, and no
pattern separates a person's pay from a price. In `postal-address`, the bare CEP shape is also the
shape of a five-three ticket or ID number, and the street arm reads a count after a street name as a
house number.

**Decision.** `postal-address` and `contract-value` are report-only by default. They are removed from
`block_categories` and listed in `report_categories`, in `global/clipboard.conf` and in `DEFAULTS` in
`clipboard_guard.py`. `DEFAULTS` is also what a typo falls back to, so a typo never makes them block.
The prompt hook names them and sends the prompt. The paste wrapper forwards them and counts them in its
session summary. `mhw scan` reports them as before. `phone`, `health` and `colleague-name` stay
blocking. `phone`'s one realistic hit was a growth figure, through the arm for other country codes,
and it stays a candidate for report-only if it trips in practice. The default mode of `colleague-name`
is a separate question for the owner.

**Tests.** The suites cover the new default. A default configuration reports, and does not block, each
of the two, with the exact notice line. A typo falls back to the same nine blocking categories. A
category in both lists blocks, with no report-only notice. Each contract cue word is pinned one by one,
and there are near-misses for a phone number over 15 digits and a one-digit health code. Each new test
was turned red by mutating the source, then restored. *Written and tested*; not installed.

## Amendment 2026-11-19: the model defaults renderer is Node ([#481](https://github.com/tedeuxx/mhw/issues/481), S10 of [#470](https://github.com/tedeuxx/mhw/issues/470))

The renderer of slice B moved from `global/models/model_defaults.py` (Python 3.9 or later) to
`src/render/model-defaults.js` (Node 26 or later); the Python file and its suite are deleted. Nothing
the slice B and #145 amendments decided changes: the same policy file, the same native keys per agent
harness, the pinned value written whatever the key holds, the owner's latest value recorded under
`"replaced"` and restored on uninstall, the 0600 backup, and Codex's `config.toml` edited line by
line at top level, never re-serialised.

- **Who runs it.** `install.sh` ~~and `install.ps1`~~ run `node src/render/model-defaults.js`, with the
  node `bin/mhw.js` runs on (`MHW_NODE`, an absolute path), else the first `node` on `PATH`. A
  missing node is `SKIP` and exit 2, as a missing Python was. An absolute `MHW_NODE` that is not an
  executable file is `REFUSE` and exit 2, never replaced by another node. The version is not checked.
  *(`install.ps1` struck 2026-12-06, #606: see [ADR-0055](0055-windows-through-wsl-or-git-bash.md).)*
- **What is the same.** The files written, the exit codes and every output line, except as declared in
  `test/golden/S10/expected-differences.json`: the reason text of the parse-guard refusal comes from
  the vendored TOML parser instead of tomllib, and four residuals are named (the guard always runs,
  where Python 3.9 and 3.10 skipped it; integer-like JSON keys are written first; Windows stdout lines
  end in `\n`; a crash prints a Node stack).
- **Evidence level.** *Written and tested*: `test/render/model-defaults.test.js` against golden
  transcripts recorded from the Python original (CPython 3.14.6, macOS), on macOS, Linux and Windows CI;
  `test/render/model-defaults-install.test.js` for the node lookup in `install.sh`;
  `global/install.test.sh` section 17; `global/install.test.ps1` sections 14 and 15. **Not installed**
  on the reference machine.

## Amendment 2026-11-19: mhw scan and the cleaning core are Node ([#486](https://github.com/tedeuxx/mhw/issues/486), S15 of [#470](https://github.com/tedeuxx/mhw/issues/470))

Decision 7's command moved from `global/scan.py` to `src/commands/scan.js`, and the detection and
redaction engine it calls from `global/clipboard/clipboard_guard.py` to `src/lib/clean.js`; `scan.py` and
its suite are deleted. It calls `clean.js`'s `findSpans`, proven equal to
`clipboard_guard.py`'s. `clipboard_guard.py` stays: the prompt hook and the paste wrapper still run it,
until their slices move. There is still one detector per runtime and one answer.

- **What is the same.** The modes, the report lines, the NOTE lines, the exit codes and the categories,
  except as declared in `test/golden/S15/expected-differences.json`: git missing from `PATH` exits 2 with a
  line where Python crashed; a term list or salt file that is not ASCII reads as unreadable, with its
  NOTE, where Python crashed; the Keychain salt is read by a `python3` child running
  `clipboard_guard.py`'s own non-interactive `SaltStore`, because Node has no equivalent of its
  Security.framework lock probe. That child is isolated (`python3 -I`, run from `clipboard_guard.py`'s
  own directory), so no module of the scanned repository or of `PYTHONPATH` runs; without `python3` a
  NOTE names the missing interpreter. It ends when the prompt hook moves to Node and carries the probe.
  *Amended 2026-11-21 (#488):* ~~the Keychain salt is read by a `python3` child~~. The salt is a `0600`
  file since the owner's ruling (https://github.com/tedeuxx/mhw/issues/488#issuecomment-7062064253), so `mhw scan` reads it in process, starts no
  process for it, and prints a NOTE when it is missing or unreadable. ADR-0033's amendment of that date
  records why and what it costs.
- **Fail-open, the main risk.** Python's `re` and JavaScript's `RegExp` disagree on `\w`, `\d`, `\s`,
  `\b`, case-insensitive matching, and on offsets (code points against UTF-16 units). `clean.js` uses
  none of JavaScript's own: every class, the ignore-case sets and `str.casefold()` are pinned to
  CPython 3.14.6 in `src/lib/clean-unicode.js`, and NFKD is held equal to CPython's. A corpus of 208
  cases from both deleted suites plus those edges gives identical category, offset and length in both,
  and one source mutation per category (and per pinned semantic) turns it red.
- **Throughput, beside ADR-0011's 3.2 s.** On 1,000,000 bytes of synthetic text, Apple M4, best of
  three, `findSpans` with a one-term list: Node 25.9.0 0.30 s; CPython 3.14.6 2.62 s; the Command Line
  Tools 3.9.6 3.65 s (patterns only: 0.03 s, 0.27 s, 0.36 s). Command, recorded in ADR-0011 beside its
  figure: `node test/helpers/s15-throughput.mjs /opt/homebrew/bin/python3 /usr/bin/python3`.
- **CI.** `outbound-scan.yml` runs `node bin/mhw.js scan` on Node 26.13.1; it still never blocks on a
  finding.
- **Evidence level.** *Written and tested*: `test/clean/` and `test/scan/` against goldens recorded
  from the Python original (CPython 3.14.6, macOS), on macOS, Linux and Windows CI, with live arms
  against that CPython in CI. **Not installed** on the reference machine.

## Amendment 2026-11-23: decision 7 gets a native carrier that blocks ([#588](https://github.com/tedeuxx/mhw/issues/588), proposed)

Status of the record unchanged (accepted). Decision 7 above reads *"It informs. It never blocks."* That
stays true of `mhw scan` until slice 2b ([#600](https://github.com/tedeuxx/mhw/issues/600)) removes it, and
is no longer the whole of decision 7: the owner chose a native hook before every outbound act (CLI native
baseline PRD, section 5: *"You should not depend on calling the CLI to implement this mechanism."*), and on
#588 he chose what it reads: *"comando e commits"* (the command and the commits, 2026-11-23). The mechanism
details below are the agents' and await his ratification at the release candidate.

- **The carrier** is the fixed-pattern check, `src/hooks/pattern-check.js`, installed as a file (ADR-0033's
  amendment of the same date names where). A `PreToolUse` command hook on Claude Code, Codex and Kiro CLI
  V3 runs it before a tool call.
- **What triggers it.** A shell command that runs `git push` (any `-C DIR`, `-c`, `--git-dir` and a
  leading `VAR=value`, `env` or `command` read the way sh reads the words) or `gh pr create`. A command
  the word reading cannot see into (`$(...)`, backticks, `eval`, `sh -c`) still triggers on its text and
  is checked in the hook's working directory. Every other call passes at once.
- **What it reads** (the owner's *"comando e commits"*). The command text, a pull request's title and body
  included; the file a `--body-file` or `-F` names; and every commit the push would send, which is every
  commit reachable from the refspecs' sources (HEAD when none is named; `--all`, `--mirror` and `--tags`
  as git reads them) and from no remote-tracking ref: its message and the lines it adds, as `mhw scan`
  reads them, with the vendor no-reply address of the attribution trailer excepted. `gh pr create` checks
  the commits HEAD would send too, since it can push the branch. Only the fixed-format categories.
- **It blocks.** A finding stops the call on every harness: exit 2, the findings on stderr as
  `<where>: <category>, <N> chars`, never the matched text (ADR-0005). The fix it names is ~~brief rule 8's~~ the one brief rule 8 named (the rule itself is removed by #600):
  rewrite the unpushed commit that introduced it, not a follow-up commit.
- **It fails closed.** A check that cannot run blocks the call and says why: no git, a payload it cannot
  read, more to read than the size limit allows (`max_bytes` for one file's added lines, four times it for
  the whole push), a `--body-file` that is not a regular file or is over `max_bytes` (refused before a byte
  is read), or a hook that does not start. The outbound act is the boundary, and the owner can still run
  the command from his own terminal. This is the opposite of the prompt half, which passes visibly on an
  error, as the prompt hook does.
- **The 20 s deadline, stated exactly.** It is not one interrupt over the whole check: the work is
  synchronous, and an asynchronous timer cannot stop it (QA on PR #605 measured a slow git running past
  it and the call passing). What holds it: each git call gets the time left as its timeout and is killed
  (SIGKILL) at it, which blocks the call; the text-level trigger is a linear word scan, not a backtracking
  regular expression; and a pass that arrives after the deadline is turned into a block. What does not:
  the core's own pattern work on the command text and the commits runs to its end, bounded by `max_bytes`
  rather than by the clock. Tested with a git that sleeps 10 s, a FIFO, a device and an oversized body
  file, and a 24 KB command text.
- **What it does not reach.** A push or pull request made outside an agent harness, or through a tool
  that is not a shell command (the GitHub MCP, a browser); a commit whose added text is binary; the files
  of the working tree that no commit carries (they are not sent). Employer and client terms (#589).
- **Windows: not carried by this slice.** ~~`mhw install-windows` installs no hook of any kind today~~
  *(Amended 2026-12-06, below: under Git Bash install registers none of these hooks either, and says so.)* (the
  paste filter was never measured there, D7 of #470), and how Claude Code, Codex and Kiro run a command
  hook on Windows is not measured. Rendering these entries there is left for a later slice of #588's
  scope, named in its pull request, rather than written unmeasured.
- **Evidence level.** Written and tested (per harness payload shape, block and pass, `git -C <dir> push`
  included, each new assertion mutation-checked; the installed commands from a throwaway home). Not
  installed on the reference machine and not measured in a live session of any harness. The script reads
  the payload's `tool_input.command` and `cwd`: the documented shape on Claude Code and Codex; on Kiro the
  field names are read from the 3.1.0 bundle, not observed. Codex asks to trust the changed hooks again,
  which is the owner's act.

## Amendment 2026-11-23: `mhw scan` leaves the CLI; CI calls the engine; brief rule 8 is removed ([#600](https://github.com/tedeuxx/mhw/issues/600), proposed)

Status of the record unchanged (accepted). Slice 2b of the
[CLI native baseline PRD](../mhw-product-requirements-document-cli-native-baseline.md) (section 5:
*"the detectors stay an internal engine; CI calls the engine directly; brief rule 8 is removed"*; the
owner: *"You should not depend on calling the CLI to implement this mechanism."*). The removal is the
owner's decision; the details below are the agents' and await his ratification at the release candidate.

- **`mhw scan` is an unknown command.** ~~Decision 7 above: the new `mhw scan` subcommand.~~ The scan's
  code moved, unchanged in what it detects and prints, to `.github/scripts/outbound-scan.js`, a script of
  this repository's CI. It imports the engine (`src/lib/clean.js`, `src/lib/base-url.js`) and the -U0 patch
  reader and attribution-trailer rule of the fixed-pattern check (`src/hooks/pattern-check.js`, #588), so
  the CI check and the push hook read a commit the same way. It is not in the npm package (`.github/` is
  not in `files`), so no installed command carries it. Its summary line now names it (`outbound-scan:`)
  instead of `mhw scan:`.
- **The `outbound-scan` CI check** runs `node .github/scripts/outbound-scan.js --base=origin/<base>` on
  every pull request. Unchanged otherwise: it informs, exits 0 with findings, goes red only when it cannot
  run, and the delivery rulesets still require its job, `scan`, by name. No term list on the runner.
- **Brief rule 8 is removed** from the global brief (`global/AGENTS.md`), the owner overlay's rendering of it
  (`overlay/desktop-instructions.md`), and so from every brief `mhw install` renders. ~~*"Before every push
  and pull request, run `mhw scan`"*.~~ What carries the act now is the fixed-pattern check's `PreToolUse`
  hook (the amendment above, #588), which blocks before `git push` and `gh pr create` in an agent harness;
  its fix notice keeps the rule's one instruction that still applies (rewrite the unpushed commit, not a
  follow-up commit). The vendor no-reply address of the attribution trailer stays exempt there.
- **What is lost, said plainly.** (1) A push from the owner's own terminal is checked by nothing on the
  workstation; the CI check still reports on the pull request. (2) `mhw scan --file`, which
  `content-publishing` step 10 ran on each social post before posting (#34), has no installed carrier: the
  step now tells the agent to read the post for the fixed-format categories itself and names the gap; a
  publication hook is the PRD's open item. (3) Employer and client terms in outbound text are the model's
  judgement only (#589). From a checkout, `node .github/scripts/outbound-scan.js` still runs every mode the
  command had (`--base=REF`, paths, `--file=PATH`, and the owner's term lists where readable); that is a
  script in a checkout, not an installed control.
- **Evidence level.** Written and tested: the S15 transcripts now run against the script, and a synthetic
  fixture finding is reported by the script and by the workflow's own command line. Not installed anywhere;
  the CI check runs on this pull request.

## Links

- Issues: none (owner request in session, 2026-10-10);
  [#145](https://github.com/tedeuxx/mhw/issues/145) (install applies every setting itself, 2026-10-11);
  [#34](https://github.com/tedeuxx/mhw/issues/34) (decision 7 reaches a post before it is published,
  2026-11-01); [#36](https://github.com/tedeuxx/mhw/issues/36) (five more detection categories,
  2026-11-01); [#588](https://github.com/tedeuxx/mhw/issues/588) (a native carrier that blocks, 2026-11-23);
  [#600](https://github.com/tedeuxx/mhw/issues/600) (`mhw scan` and brief rule 8 removed, 2026-11-23)
- Pull requests: #118 (slice A), #119 (slice B), #120 (slice F), #121 (decision 9, owner-action queue),
  #126 (decisions 6 and 10), #132 (decision 1, mhw sphere line)
- Amends: [ADR-0007](0007-session-start-model-and-effort-defaults.md),
  [ADR-0016](0016-user-level-deny-floor-rendered-per-harness.md),
  [ADR-0031](0031-pre-authorisation-allow-list-behind-the-admin-floor.md)
- Keeps: [ADR-0002](0002-automatic-semver-cut-policy.md),
  [ADR-0021](0021-workspace-session-intake-and-ci-publication.md),
  [ADR-0033](0033-paste-cleaning-wrapper-primary-hook-safety-net.md)
- Related: [ADR-0005](0005-detection-response-hitl-without-log.md),
  [ADR-0017](0017-single-source-mcp-with-secret-indirection.md),
  [ADR-0019](0019-paced-conversation-and-three-path-decisions.md)

## Amendment 2026-12-06: Windows through WSL or Git Bash (#606)

[ADR-0055](0055-windows-through-wsl-or-git-bash.md) removes the native Windows installer (`install.ps1`,
then `mhw install-windows`). Windows runs the same `mhw install-user` as macOS and Linux, under WSL or Git
Bash. What the 2026-10-11 Windows parity amendment gave Windows (the model pins and the retired-allow removal) now comes from that one installer, and that amendment's item 1 is struck; under Git Bash the installer registers no fixed-pattern hook (one `NOTE` line says so), and the model pins your overlay sets are written but not measured there. The sentences struck above describe the native path until #606.

## Amendment 2026-12-21: decision 9 is read over REST ([#680](https://github.com/tedeuxx/mhw/issues/680))

Decision 9 is unchanged: the same label, repository, two views and rule that a count nobody read is never
a 0. Only the calls behind it change. `gh issue list` and `gh label list` use GitHub's GraphQL API, which a
Claude Code cloud session refuses (HTTP 403, measured 2026-12-21), so `mhw status` there always said
`owner actions: not read (gh exited 1)`. `gh api` (REST) is served there and on a workstation alike.

- **The count:** `gh api --paginate 'repos/tedeuxx/mhw/issues?labels=owner-action&state=open&per_page=100'
  --jq 'if type=="array" then .[]|select(.pull_request|not)|.number else error("not a list") end'`.
  The endpoint lists pull requests too, so they are filtered out. A body that is not a list makes gh fail,
  so it is `not read`. Every output line must be a number; anything else is `not read (gh output not
  understood)`.
- **The label, only when the count is zero:** `gh api repos/tedeuxx/mhw/labels/owner-action --jq .name`. An
  absent label still lists nothing with exit 0 (measured over REST, 2026-12-21), so the second call stays.
  Its HTTP 404 reads as `label owner-action absent`; any other failure keeps its own reason.
- **No limit of 1000 any more**, so "1000 or more" is gone. gh follows the pages itself, through the
  cloud session's proxy too (measured with one item per page). A proxy that dropped the page links would
  show only the Issues among the first 100 items: an undercount, and a 0 only if all 100 were pull requests.
- **`/need-me`** (`method/commands/need-me.md`) names the REST list for a cloud session, where its two `gh`
  commands are refused.
- **Evidence level.** *Written and tested* with a stand-in gh, and run once from the branch's checkout in a
  Claude Code cloud session, where both views read `4 open`. *Not installed* anywhere: it reaches a session
  with the next release.

## Amendment 2026-12-24: decision 8 is reversed ([#757](https://github.com/tedeuxx/mhw/issues/757))

- **Status:** accepted, under [the owner's authorization](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8038442547) (ask 60).

The session-start model is set by alias, `opus[1m]`, and no longer pinned by ID. The `[1m]` keeps
the request for the long context window that the old ID made. Against a local mock, `opus` and `opus[1m]` sent the same
request, so the window he gets is read from `/status` in the canary. The ownership rules of slice B do not
change: install writes the policy's value over any other, records the one it replaced, and uninstall restores it. Of
the gaps slice B declares, the two about a pinned ID (a retired one breaks the session, and it implies a minimum
version) now apply only to an overlay that names an ID. The reason, the cost and what was measured are in
[ADR-0007](0007-session-start-model-and-effort-defaults.md), amendment of the same date.
