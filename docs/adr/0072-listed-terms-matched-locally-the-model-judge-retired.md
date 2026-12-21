# ADR-0072: Listed third-party terms are matched locally on Claude Code; the model judge is retired

- **Status:** ~~proposed, for the owner's ratification at the release candidate~~ accepted 2026-12-21, ratified by
  the owner ([«ratifico a ADR-0072»](https://github.com/tedeuxx/mhw/issues/733#issuecomment-7912353637))
- **Deciders:** the owner, who chose the local list over the model judge and its carrier on 2026-12-20
  ([#733](https://github.com/tedeuxx/mhw/issues/733),
  [intake and decisions](https://github.com/tedeuxx/mhw/issues/733#issuecomment-7896955804)); written by
  harness-engineer from its own intake
- **Date:** 2026-12-20
- **Supersedes:** the term mechanism of [ADR-0047](0047-third-party-terms-judged-by-the-model.md): the
  `prompt`-type `UserPromptSubmit` hook a pinned small model answered, and the decision that no term list
  is kept. ADR-0047's removal of the hashed lists, their salt and `mhw add-term` stands, and so does its
  2026-11-24 amendment for the paste wrapper.
- **Issue:** [#733](https://github.com/tedeuxx/mhw/issues/733)

## Context and problem

ADR-0047 retired the hashed term lists and let a model judge each prompt on Claude Code, through a
`prompt`-type hook. **The main reason to retire it is the hook's own objective**, which the owner stated
on 2026-12-20 ([#733](https://github.com/tedeuxx/mhw/issues/733)): *«o objetivo do hook era não trazer
dados confidenciais ou sensíveis para inferência no prompt»* (the hook exists to keep confidential or
sensitive data out of inference), and *«o hook só faz sentido previnir inferencia»* (a hook only makes
sense to prevent inference). The judge sent the prompt to a model (`claude-haiku-5-5`) to decide, so the
data reached inference before any block: it could not meet that objective. A local match decides with no
model call. In use the judge was also too sensitive: it blocked prompts that carried only the owner's
own name and the loop's own vocabulary, and #717's calibration of its prompt did not stop that. A blocked
prompt the owner cannot explain is false friction.

The owner's steers, in his words: *«menos eh mais nesse hook»* (less is more in this hook), *«alguma
proteção já eh melhor que nenhuma»* (some protection is better than none) and *«mas não podemos gerar
fricção falsa com usuário»* (but we cannot create false friction for the user). Read together: the
minimum design, on Claude Code only, and never a false block. A missed term is better than a false block.
He chose a local list over keeping or removing the judge (*«Trocar por lista local»*), and chose the
Claude Code settings `env` as its carrier (*«env do settings»*).

This reverses one clause of ADR-0047, whose context quotes him rejecting a list of values. That clause
is superseded here by his later decision; the argument against keeping material on the machine is
answered below rather than ignored.

## Decision drivers

- Zero false blocks: the check blocks only what the owner listed himself.
- Less is more: no model call, no new file, no new command, no new hook entry.
- Native first: the variable reaches the hook through Claude Code's own settings `env`.
- Keep the minimum on the machine (ADR-0008): no list ships, install never writes one, and the term is
  never printed.

## Considered options

1. **A local list in the settings `env`, matched by the existing prompt check (chosen).** The owner writes
   `MHW_BLOCK_TERMS=category=term;category=term` by hand into the `env` of his Claude Code user settings.
   The fixed-pattern check's prompt mode (`src/hooks/pattern-check.js`, #588) reads it and blocks a prompt
   carrying a listed term. Trade-off: it catches only what he listed, and the variable reaches every tool
   subprocess, so an agent could print it (see Consequences).
2. **The list as an argument on the hook command** (`--terms`). Not chosen: the owner chose the settings
   `env` over it and gave no reason against it. Its trade-off, the agents' reading: the hook command is
   written by install, so the list would sit in an entry install owns and rewrites.
3. **Remove the judge and keep no list at all.** Rejected by the owner: some protection is better than
   none, and the brief's instruction alone was already in place.
4. **Keep the model judge, recalibrated.** Rejected: #717 recalibrated it and it still blocked the owner's
   own vocabulary; a judgement cannot promise zero false blocks.

## Decision outcome

Chosen: option 1.

- **Retire the judge.** `src/render/term-judge.js`, its eval and the `--term-judge` flag are removed.
  `JUDGE_ID` stays in `src/render/settings-merge.js`, and every merge places nothing under it, so
  `mhw install` removes an entry an earlier install left (and uninstall removes it too).
- **Match in the prompt mode only.** `MHW_BLOCK_TERMS` is split on `;`; each entry splits on its first
  `=`. The category is `employer-client` or `colleague` (or the full category name,
  `employer-client-term` or `colleague-name`); an entry with no `=`, another category or a term with no
  word is skipped. Unset or empty blocks nothing. No default ships, and install never writes the key.
- **Whole words, case and accents ignored.** Each term becomes the cleaning core's normalised word
  sequence (`tokens()` in `src/lib/clean.js`: NFKD, case folded, letters and digits) and is matched
  against consecutive words of the prompt. No regular expression, stoplist or fuzzy match.
- **Reported outside the fixed filter.** A hit is `employer-client-term` or `colleague-name` and blocks
  whatever `block_categories` says. The heuristic colleague and health patterns stay off.
- **Never printed.** The block message names the categories and shows a redacted copy of the prompt, in
  which each listed term is replaced; the list itself is never shown.
- **The pre-tool mode reads no term.** The push check stays fixed-format only.

### Evidence level

Measured once by the intake (Claude Code 2.1.353, print mode, a throwaway HOME): a `type: command`
UserPromptSubmit hook sees a variable set in the user `settings.json` `env`; the blocked prompt had
`input_tokens: 0`, so no inference ran; a renamed key reads as unset. Not measured: interactive mode, and
a managed-settings hook reading the user `env`. The match itself is *written and tested*
(`test/hooks/pattern-check-terms.test.js`). Nothing is installed on the reference machine.

## Consequences

Good:

- No false block from a judgement: only a listed term blocks.
- No model call per prompt, no pinned model, no eval to re-run.
- Less code: one function pair in a script that already ran on every prompt.

Bad, stated as gaps rather than hidden:

- **Only what is listed.** An unlisted term, a misspelling or an inflected form passes. The brief's
  instruction stays the main control.
- **A common word blocks every prompt that uses it.** List the distinctive, multi-word form.
- **An agent's hand-back quoting a listed term is blocked** (a true positive, still friction).
- **Exposure.** The settings `env` reaches tool subprocesses, so `printenv`, or a read of
  `settings.json`, can put the list into inference (*read from the documentation, not measured*). It is
  held by instruction only: the owner fills the list by hand, never through an agent, and the global
  brief tells agents never to print or quote a settings `env` value.
- **Codex and Kiro.** No native carrier was checked. If the variable is in the shell that starts the
  harness, the same prompt check would read it there: a hypothesis, not measured.
- **Cloud sessions.** The list is empty there unless the environment's own variables carry it, which
  stores the terms with the vendor: the owner's call.
- **Material on the machine.** The list is third-party material in plain text in the owner's own settings
  file, and in every backup install keeps of that file: `settings.json.pmhwc-backup` (0600) beside it
  holds the same `env` list, so a term deleted from the settings stays in the backup until an install
  that writes the file replaces it, or the owner deletes the backup. A dry run prints a diff of the file
  with every `env` value masked (`src/lib/env-mask.js`), so the list is not shown there. ADR-0047 removed hashed lists for that reason; the owner chose to keep a short local list anyway.

## What this replaced

ADR-0047's judge: a `prompt`-type `UserPromptSubmit` hook in `~/.claude/settings.json`, found by its
`JUDGE_ID` text, asking `claude-haiku-5-5` whether the prompt carried third-party material and failing
open on an evaluator error. It removed the hashed lists; this record keeps them removed and replaces the
judgement with the owner's own plain list.

## Links

- [ADR-0047](0047-third-party-terms-judged-by-the-model.md), whose term mechanism this supersedes.
- [ADR-0033](0033-paste-cleaning-wrapper-primary-hook-safety-net.md) and
  [ADR-0035](0035-workstation-blueprint-reconciliation.md) decision 7: the fixed-pattern check.
- [#588](https://github.com/tedeuxx/mhw/issues/588), [#589](https://github.com/tedeuxx/mhw/issues/589),
  [#717](https://github.com/tedeuxx/mhw/issues/717), [#733](https://github.com/tedeuxx/mhw/issues/733).
