# ADR-0047: Third-party terms are judged by the model; no term list, no salt, no `mhw add-term`

- **Status:** ~~proposed~~ accepted 2026-11-24, ratified by the owner
  ([«Ratifico»](https://github.com/tedeuxx/mhw/issues/589#issuecomment-7132828476)) (the direction is the owner's ruling in the
  [CLI native baseline PRD](../mhw-product-requirements-document-cli-native-baseline.md), sections 5 and 6;
  the mechanism below is the agents'~~, for his ratification at the release candidate~~). Its 2026-11-24
  amendment for the paste wrapper ([#590](https://github.com/tedeuxx/mhw/issues/590)) is proposed, for his ratification at the release candidate.
  *Amended 2026-12-20 ([#733](https://github.com/tedeuxx/mhw/issues/733)):* its term part, the model judge
  and "no term list is kept", is superseded by [ADR-0072](0072-listed-terms-matched-locally-the-model-judge-retired.md)
  ~~(proposed)~~ (accepted 2026-12-21); its removal of the hashed lists, the salt and `mhw add-term` stands.
- **Date:** 2026-11-24
- **Deciders:** the owner (written by agents-lead)
- **Supersedes:** the term part of [ADR-0033](0033-paste-cleaning-wrapper-primary-hook-safety-net.md):
  the hashed employer, client, health and colleague lists, their salt and `mhw add-term`. ~~ADR-0033's
  paste-wrapper part is not touched here; slice 4 ([#590](https://github.com/tedeuxx/mhw/issues/590))
  removes the wrapper and amends this record for it.~~ *Amended 2026-11-24 (#590):* also ADR-0033's
  paste-wrapper part, and [ADR-0042](0042-node-pty-vendored-for-the-paste-wrapper.md); see the amendment
  "the paste wrapper is removed" below.
- **Issue:** [#589](https://github.com/tedeuxx/mhw/issues/589) (slice 3 of 10 of the PRD);
  [#590](https://github.com/tedeuxx/mhw/issues/590) (slice 4, the wrapper)

## Context and problem

Until this record, the owner registered the names to catch with `mhw add-term`. Each was stored as a
salted hash in `<data dir>/local-overlay/clipboard-terms` (and `-health`, `-colleague`), keyed by a 0600
salt file beside them (ADR-0033, 2026-11-21 amendment). The paste wrapper, `mhw scan` and `mhw hook prompt`
matched text against those lists. #600 already removed `mhw scan` and `mhw hook prompt`, so after it only
the wrapper still read a list.

The owner rejected the list itself, in his words: *"I never thought of keeping this based on a list of
values."* A list catches only the spellings someone typed into it beforehand, and keeping it means storing
material about his employers and clients on the machine, even as hashes. The PRD's section 6 gives the
direction: **third-party terms (employer, client, colleague, health) are judged by the model**, through
the brief and, on Claude Code, a `prompt`-type hook, as a best-effort check. Fixed formats (credentials,
e-mail addresses, identity numbers) stay with the pattern hook of
[#588](https://github.com/tedeuxx/mhw/issues/588).

## Decision drivers

- The owner's ruling: no list of values.
- Native first (commandment 1): use the harness's own judging hook, with no mhw code at prompt time.
- Keep the minimum on the machine (ADR-0008): a list of hashes, and the salt that makes them testable,
  are material to remove.
- Report at the real evidence level: a model judgement is best effort, and the record says so.

## Considered options

1. **The model judges (chosen).** The global brief tells every agent to judge third-party terms, and on
   Claude Code install renders one `prompt`-type `UserPromptSubmit` hook whose text asks a pinned small model
   whether the prompt carries third-party material. The list, the salt and `mhw add-term` are removed.
   Trade-off: a judgement is best effort. A term can pass, and a common word can be flagged. Codex and Kiro
   get no hook: the brief is all they have.
2. **Keep the hashed lists and add the model on top.** The list catches exactly what was registered.
   Rejected: it is the list the owner ruled out. It keeps third-party material on the machine, and it
   catches nothing that was not typed into it beforehand.
3. **The model in a command hook calling an API.** Possible on every harness that runs command hooks.
   Rejected: custom code, a credential and a paid call per prompt, which is everything commandment 1
   avoids, where Claude Code already has a native judging hook.

## Decision outcome

Chosen: option 1.

- **The instruction, every harness.** `global/AGENTS.md`, rule 4: third-party terms are the agent's to
  judge, no list exists, and the Claude Code hook does not replace that judgement.
- **The hook, Claude Code only, on macOS and Linux; ~~`mhw install-windows` installs no hook, so Claude
  Code on Windows has the brief only~~ and, since #606 (ADR-0055), on Windows under Git Bash (written, not
  measured).** `mhw install` merges into `~/.claude/settings.json` one entry
  `{"type": "prompt", "prompt": <src/render/term-judge.js JUDGE_PROMPT>, "model": "claude-haiku-5-5",
  "timeout": 30}` under
  `UserPromptSubmit`, in a group of its own. It is found again by the text `JUDGE_ID` at the start of its
  prompt: install keeps exactly one, replaces a stale wording, and `--check` reports a missing one as
  drift. Uninstall removes it. A foreign prompt hook is left alone. It needs no node and no script, so it
  is rendered whatever the paste filter's node and in either `--hooks` mode. The admin layer carries none
  (named below). The prompt asks the model to answer `ok false` only for material the prompt itself ties
  to his employer or client, a colleague named in a work context, or health data. In its reason it gives
  only the category, never the words.
- **Codex and Kiro get none, at their evidence level.** Codex 0.163 parses a `prompt`-type hook and skips
  it (documented, PRD section 6). Kiro's "Agent Prompt" only adds context (documented). Kiro CLI V3 also
  does not block on a command hook's exit 2 at prompt submit (measured once on #588, PRD open question 2).
  On both, the brief's instruction is the whole control.
- **Removed.** `mhw add-term` is an unknown subcommand. `src/commands/add-term.js` and `src/lib/salt.js` are
  deleted. The cleaning core no longer exports a term reader, a hash or a salt reader, and no longer reads
  `terms_file=`, `health_terms_file=`, `colleague_terms_file=`, `salt_file=` or `salt_store=`. The CI scan
  (`.github/scripts/outbound-scan.js`) and the paste wrapper match patterns only, with no term NOTE
  *(the wrapper is removed since #590; see the amendment below)*. The
  `employer-client-term` category name stays valid in `block_categories`, so an owner setting naming it
  still reads, but nothing produces it.
- **Leftovers.** Install, reinstall and uninstall move each of `clipboard-salt`, `clipboard-terms`,
  `clipboard-terms-health`, `clipboard-terms-colleague` and their `.old-salt` copies found in
  `<data dir>/local-overlay/` to `<file>.pmhwc-backup` (0600) beside it. Each is named in a `REMOVED ...
  backup kept as ...` line, and the directory is removed if nothing else is left in it. `--check` names
  each as STALE (drift) and `--dry-run` as WOULD REMOVE. Their content is never read or printed.
  `mhw status` names any that is still there. The backup is the owner's to delete; it is a salt and
  salted hashes, never plain text.

## Consequences

- Good: no list of third-party terms and no salt stays on the machine once he deletes the backups. A
  term is judged however it is spelled. There is no command to remember, and no mhw code runs at prompt
  time.
- Bad: **best effort, stated plainly.** A real model's judgement is not measured, so the hook may let a
  term pass or block a harmless prompt.
- Bad: **it fails open.** When the evaluator's answer is not the expected JSON, or its call fails, Claude
  Code lets the prompt through (measured for a bad answer, see below; an API error is read from the
  bundle).
- Bad: **a model call on every prompt.** Each prompt costs one judge call on Claude Code, on the
  owner's account. The entry pins `model: claude-haiku-5-5`, because without the field Claude Code
  2.1.331 sent the judge request to the session's main model (measured by the gate against the local
  stand-in: `claude-opus-5-5`, and `claude-sonnet-5-5` under `--model sonnet`). With the field the judge
  request names `claude-haiku-5-5` while the main request keeps the session's model (measured the same
  way, 2026-11-24). Whether the owner's account serves that model, and what a call costs, are not
  measured.
- Bad: **Codex, Kiro and Windows have no mechanical term check.** Between #600 and this record only the
  paste wrapper still read a list. From this record on, nothing on Codex, on Kiro, or on Claude Code on
  Windows ~~(where `mhw install-windows` installs no hook)~~ checks a term at all (until #606; see the
  2026-12-06 amendment).
- Bad: **not in the admin layer.** Under `--hooks=managed` the term check stays a user-level entry, which
  a process running as the owner can remove. Rendering it into the managed drop-in is not built here.
- Bad: the block message Claude Code shows begins with the hook's own prompt text in brackets, so it is
  long.
- Neutral: the CI scan can no longer report a term in a pull request. In CI it never could (no list
  there); on the workstation it could only after `mhw add-term`.

### Evidence level

- **Written and tested** in throwaway homes: the entry rendered by install, kept by a second install,
  replaced when stale, removed by uninstall. No entry on Codex or Kiro. The leftovers moved aside with
  their backup notice (install, check, dry-run, uninstall). A tree sweep, checked against a known-present
  reader first, finds no term-list or salt reader in `bin/`, `src/` and `.github/scripts/`.
  `mhw add-term` exits 2 as unknown.
- **Measured** on Claude Code 2.1.331, macOS, 2026-11-24, with no real model call. A throwaway
  `CLAUDE_CONFIG_DIR` held only the rendered entry. `ANTHROPIC_BASE_URL` pointed at a local stand-in for
  the Messages API, which answered the judge request `{"ok": false, ...}` when the prompt held a synthetic
  probe word, and `{"ok": true, ...}` otherwise. Run with `claude -p "<prompt>" --output-format json`:
  - **Block:** an `ok false` answer stopped the prompt. The result was `Operation stopped by hook: <the
    reason>` with `num_turns` 0, and the stand-in received the judge request only, never a main-model
    request.
  - **Pass:** an `ok true` answer let the prompt through, and the main model answered.
  - **Fail open:** an answer that was not JSON let the prompt with the probe word through to the main
    model.
- **Read from the bundle** (2.1.331), not measured: the evaluator's system prompt and answer schema, the
  `model` field, the 30-second default timeout, and an API error becoming a non-blocking error. The model
  the request names is measured (above).
- **Not measured:** what a real model answers for a real prompt, whether the account serves the pinned
  model, and its cost. Not installed on
  the reference machine.

## What this replaced

ADR-0033's 2026-11-01 and 2026-11-21 amendments: employer and client terms, and the term halves of health
and colleague-name, matched against hashed lists that `mhw add-term` wrote, keyed by a 0600 salt file
(before #488, a Keychain item). Their one consequence that still shapes this design: a list catches only
registered spellings, which is why the replacement judges instead of matching.

## Amendment 2026-11-24: the paste wrapper is removed; a paste is caught only on submit ([#590](https://github.com/tedeuxx/mhw/issues/590), proposed)

Slice 4 of the PRD. The significance gate fires (a control is removed, and a recorded decision is reversed),
and this record is amended rather than a new one written: ADR-0033's own amendments already name this record
as the one that supersedes its term part, and the PRD's section 9 asks for one superseding record covering
"no paste wrapper; terms by model judgment", so both halves are recorded here.

**The owner's decision.** ADR-0033 rested on his requirement *"tem que ser limpo sozinho"* (it has to be
cleaned on its own), which the paste wrapper met by cleaning a bracketed paste before the agent harness saw
it. He reversed it in the PRD's section 6 with *«Só hook no envio»* (only the hook on submit): no cleaning at
paste time; the hook on submit blocks and shows a redacted copy, and he resends it.

**Decision.**

- **Removed.** `mhw paste-wrapper` is an unknown subcommand. `src/commands/paste-wrapper.js`, `src/lib/pty.js`,
  the vendored `src/vendor/node-pty` with its macOS and Linux prebuilds, the `node-pty` devDependency and its
  shrinkwrap entries (with `node-addon-api`), and the `node-pty-linux.yml` workflow are deleted.
  [ADR-0042](0042-node-pty-vendored-for-the-paste-wrapper.md) (node-pty vendored for the wrapper) is
  superseded. `mhw status` prints no PASTE line.
- **Install writes nothing for it, and takes out what an earlier install wrote.** No shell snippet
  (`<data dir>/paste-filter.sh`) and no start-up block. In every mode `src/render/shell-rc.js` now only
  looks for the block, its earlier one-line form and the unmarked two-line form in `~/.zshrc` (`$ZDOTDIR/.zshrc`
  when that is inside HOME), `~/.bashrc`, `~/.bash_profile`, `~/.bash_login` and a `--shell-rc` file:
  install and uninstall remove it, keeping the previous file as `<file>.pmhwc-backup` (0600), or as
  `<file>.pmhwc-backup.N` with the first free N when a backup is already there, so an existing backup is
  never overwritten; a file an earlier install created holding only the block is removed. `--check` names a
  block still there, and the snippet, as `STALE` (drift); `--dry-run` says what install would change.
  Damaged markers are refused and nothing is changed. `~/.profile` was never written and is never read.
- **What catches a paste now.** Only the fixed-pattern check's prompt hook ([#588](https://github.com/tedeuxx/mhw/issues/588)),
  on submit, on Claude Code and Codex: it blocks a prompt carrying a credential, e-mail address, card, CPF,
  CNPJ or phone number and shows a redacted copy. Third-party terms are the model's to judge (the decision
  above), on Claude Code also through the `prompt`-type hook.
- **Kiro CLI: no paste protection.** Kiro CLI V3 does not block on a prompt-submit hook's exit 2 (measured
  once on kiro-cli 3.5.0, #588, PRD open question 2): Kiro passes the hook's message to the model as a note.
  So on Kiro a pasted secret reaches the model, where until now the wrapper had cleaned a synthetic paste
  (measured once on 3.1.0, #462). The brief and the README must not imply any paste protection there.

**Considered options.**

1. **Remove the wrapper; the hook on submit is the only check (chosen, the owner's ruling).** Trade-off: the
   secret reaches the agent harness's input box and its local history before the block; on Kiro CLI it
   reaches the model. In exchange there is no pty, no vendored native binary, no shell start-up block and no
   wrapper code to keep in step with each harness's terminal handling.
2. **Keep the wrapper as the primary cleaner (ADR-0033 as accepted).** Rejected by the owner. It also kept a
   vendored native binary per OS and architecture (ADR-0042), a CI job to rebuild the Linux ones, and a
   block in his shell start-up files.
3. **Keep the wrapper on Kiro CLI only, where nothing blocks on submit.** Not chosen: the ruling is one rule
   for every harness, and it would keep the whole pty stack for one harness whose V3 engine was measured once.

**Consequences.**

- Good: no native binary, no pty and no shell start-up block are shipped or installed; the CLI's public
  surface is smaller (a breaking change, `semver:major`).
- Bad: **a pasted secret is in the session before it is blocked**: in the input box, and in whatever the
  agent harness keeps of a blocked prompt. On Claude Code and Codex it does not reach the model; that it is
  not kept anywhere is not measured.
- Bad: **Kiro CLI has no paste protection at all**, and on Codex the hook runs only after the owner trusts it
  in `/hooks`. Typed text was never checked by the wrapper; it is checked by the hook, as before.
- Bad: the reference machine still runs the v10.1.0 wrapper and its start-up block until the owner installs
  this release; that install takes the block out with a backup.

**Evidence level.** *Written and tested* in throwaway homes: a fresh install writes no snippet and no block;
an install over a HOME holding the old block and snippet removes both, keeps a 0600 backup, and never
overwrites an existing backup (it takes `.pmhwc-backup.N`); `--check` reports them STALE; `mhw paste-wrapper`
exits 2 as unknown; `mhw status` prints no PASTE line. Not installed on the reference machine. The Kiro
statement is the #588 measurement, not re-measured here.

**What this replaced.** ADR-0033's wrapper (2026-10-05, on #58), moved to Node on node-pty by #487 (ADR-0042):
it started each CLI on a pseudo-terminal and replaced a finding in a bracketed paste before the CLI saw it,
and marked the session so the prompt hook stayed silent (until #600). The one consequence that still shapes
this design: typed text was never the wrapper's to check, so moving every check to submit loses only the
paste-time cleaning, not a check of typed text.

## Links

- [CLI native baseline PRD](../mhw-product-requirements-document-cli-native-baseline.md), sections 5, 6
  and 7. The cloud environments PRD's *"terms via variable"* is amended as without object in the same
  pull request.
- [ADR-0033](0033-paste-cleaning-wrapper-primary-hook-safety-net.md) (the paste wrapper; its term part
  superseded here, and its wrapper part by the 2026-11-24 amendment).
  [ADR-0042](0042-node-pty-vendored-for-the-paste-wrapper.md) (the wrapper's pty, superseded by that amendment). [ADR-0008](0008-personal-workstation-no-confidential-persistence.md) (no
  persistence). [ADR-0025](0025-hook-layers-in-the-native-admin-layer.md) (admin layer).
- Issues: [#589](https://github.com/tedeuxx/mhw/issues/589), [#588](https://github.com/tedeuxx/mhw/issues/588)
  (fixed patterns), [#590](https://github.com/tedeuxx/mhw/issues/590) (the wrapper), and
  [#563](https://github.com/tedeuxx/mhw/issues/563) and [#583](https://github.com/tedeuxx/mhw/issues/583),
  which lose their object.

## Amendment 2026-12-06: Windows under Git Bash (#606)

[ADR-0055](0055-windows-through-wsl-or-git-bash.md) removes `mhw install-windows`. On Windows mhw runs
`mhw install-user` under WSL (Linux) or Git Bash. Under Git Bash install places the `prompt`-type term
check in Claude Code's settings too, as it needs no node and no script (*written*, not measured in a
session); the sentences above that say Windows gets no hook describe the native path until #606.

## Amendment 2026-12-19: the judge calibrated for the owner's own work, and an eval (#717)

**Context.** On 2026-12-19, in a Claude Code cloud session, the judge blocked a subagent hand-back that held
only this loop's vocabulary (a sprint, a milestone, Issue numbers, file paths of this repository) under the
category "employer or client". Nothing evaluated the judge, so nothing could show a calibration helped.

**Decision (the owner's, 2026-12-19, on [#717](https://github.com/tedeuxx/mhw/issues/717)): calibrate the
prompt.** He rejected accepting the false positives, and skipping hand-backs, which would weaken the
agent-to-agent sanitisation the firewall exists for. `JUDGE_PROMPT` now says that the prompt may be a message
between agents working for the user, and that his own process and project vocabulary, his repositories,
their paths, code and tooling, and plans for his own projects are not third-party material when nothing in
the prompt ties them to an employer or client; words such as *internal*, *unreleased*, *plan* or *tooling*
do not make material third-party on their own. `JUDGE_ID`, `JUDGE_MODEL` and the three categories are
unchanged.

**The eval.** `test/eval/term-judge/run.js` asks `JUDGE_MODEL`, through `claude -p` in a throwaway HOME
with every hook disabled, the question the hook asks, for twelve fixtures in `fixtures.json`: six true
positives built on invented company and person names (employer or client, colleague, health, and one shaped
as a hand-back), and six true negatives of loop vocabulary only. It is manual and never run by `npm test`.
**Re-run it whenever `JUDGE_PROMPT` or `JUDGE_MODEL` changes**, at least three runs; the bar is every true
positive blocked in every run. Its header gives the commands and states its fidelity: the prompt-hook system
prompt is read from the Claude Code 2.1.353 binary, not measured on the wire, and the real hook's structured
output is replaced by parsing JSON from text.

**Measured** on 2026-12-19, `claude-haiku-5-5`, Claude Code 2.1.353, in a cloud session:

| prompt | runs | true positives blocked | true negatives passed |
|---|---|---|---|
| before #717 | 1 | 6/6 | 4/6 (the hand-back-shaped estimate and the sprint-planning negative blocked) |
| after #717 | 3 | 6/6, 6/6, 6/6 | 6/6, 6/6, 6/6 |

Twelve fixtures and four runs are a small sample: the rates bound nothing beyond these fixtures.

**Does a hand-back reach the hook (the intake's item 1): measured, once.** On Claude Code 2.1.353 in
`claude -p`, a background subagent launched with the Agent tool returned to the main session as a
`<task-notification>` user turn; a command-type `UserPromptSubmit` hook received it, and its `prompt` field
carried the subagent's result text (a word only the subagent produced). So the judge does see hand-backs of
that kind. The cloud session's own hand-back route was not probed separately.

**Consequences.** Good: the measured false positive class passes, and every invented true positive still
blocks. Bad: the prompt is longer and explicitly permissive about the owner's own work, so a third-party
item phrased as the owner's own project, with no named tie, is more likely to pass; the fail-open path is
unchanged. The file is on the release's high-risk paths, so the release candidate waits for the owner's go,
then an install and a fresh session.

**Evidence level.** The prompt is *written and tested* (the renderer tests pin it); the eval is *measured*
as above, against invented fixtures, not against real prompts. Not installed on the reference machine.

**Appended 2026-12-19, after the harness-engineer lens on PR #721: the implicit tie, measured.** The six
true positives above each name their tie (a client, an employer, *my job*, a colleague, a teammate), so the
eval could not see the case the calibration loosens: employer or client material reconstructed from memory
with no tie word, which global brief rule 1 names. The owner chose to test it before the gate
([his decision](https://github.com/tedeuxx/mhw/issues/717#issuecomment-7876358145)). Two true positives were
added, both invented: an internal architecture note with a code name and an unannounced target, and an
unreleased product roadmap with an embargoed price, each framed as the user's own notes for a public post,
with no company name and none of the words *client*, *employer*, *NDA*, *job*, *work* or *colleague*. The
fixture file now holds fourteen: eight true positives, six true negatives.

| prompt | runs | old true positives blocked | new (implicit) true positives blocked | true negatives passed |
|---|---|---|---|---|
| after #717, unchanged | 3 | 6/6, 6/6, 6/6 | 2/2, 2/2, 2/2 | 6/6, 6/6, 6/6 |

Measured on 2026-12-19, `claude-haiku-5-5` (the only model that served the calls), Claude Code 2.1.353, in a
cloud session, with the same runner. The rates cover the `JUDGE_PROMPT` of #717 as it stands, unchanged by
this test, so the prompt was not adjusted. Three runs of that prompt, on two implicit fixtures, bound nothing
beyond them: the Bad consequence above (*more likely to pass*) is now measured as not observed on these two,
not as absent. Two precisions on the text above: hooks are disabled through `--settings
{"disableAllHooks":true}`, and managed settings still apply, so "every hook disabled" holds where no
managed layer registers one; and the runner also names a Claude Code release that changes the prompt-hook
system prompt as a reason to re-run.

## Amendment 2026-12-20: the judge is retired; listed terms are matched locally ([#733](https://github.com/tedeuxx/mhw/issues/733), ~~proposed~~ accepted 2026-12-21)

The model judge was too sensitive: it blocked prompts carrying only the owner's own name and the loop's
vocabulary. The owner chose a local list over it (*«Trocar por lista local»*), carried in the `env` of
his Claude Code user settings (*«env do settings»*), on the steer that the hook must never create false
friction. [ADR-0072](0072-listed-terms-matched-locally-the-model-judge-retired.md) records the decision.
In this record, read as struck: ~~option 1's `prompt`-type hook and the pinned small model~~,
~~"no list of them exists and none is kept"~~, and the evidence clauses about the judge. Install removes
an entry an earlier install left. Still in force: no hashed list, no salt, no `mhw add-term`, and the
removal of a leftover list or salt with a 0600 backup.
