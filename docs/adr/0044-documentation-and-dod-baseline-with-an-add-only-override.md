# ADR-0044: A declared documentation baseline kept current by every merge request, and an add-only test/DoD override

- **Status:** ~~proposed~~ accepted; amended 2027-01-02: a test may compare a list of a document with the files that define it. ~~The 2027-01-02 amendment is proposed, for the owner's acceptance.~~ The owner accepted it on 2027-01-02 ([the record of his choice](https://github.com/tedeuxx/phw/issues/929#issuecomment-8307962975)). (Accepted 2026-11-20; https://github.com/tedeuxx/mhw/issues/523#issuecomment-7053423698). ~~(agent-written, awaiting the owner's ratification).~~ The owner decided where the
  override lives on 2026-11-20 ([his answer on Issue #523](https://github.com/tedeuxx/mhw/issues/523));
  the rest of this record is the implementing agent's design.
- **Date:** 2026-11-20
- **Deciders:** the owner (the request and the override's home); written by `agents-lead`, the lens for
  the `loop` lane
- **Issues:** [#523](https://github.com/tedeuxx/mhw/issues/523)
- **Amends:** [ADR-0015](0015-master-of-first-principles-ethical-locks-on-own-aims.md), by an appended
  amendment: the project-policy contract gains the optional add-only `baseline_override` section and a
  coverage floor of 85.

## Context and problem

The owner, on Issue #523 (2026-11-20):

> «outro ponto importante é que nenhum MR deixe de atualizar o baseline de documentacao existente em
> todo repo com as funcionalidades mantidas pelo repo/app. ao configurar o projeto (onboarding) voce
> deve validar e implementar um baseline de documentacao, com uma proposicao padrao (madrs, prds,
> diagramas mermaid, readme.md). o mesmo deve valer para um baseline de testes/dod, que pode ser
> customizado com override baseado no baseline do mhw.»

In English: no merge request may skip updating the repository's documentation baseline for the
features it maintains; onboarding validates and puts in place a default documentation baseline (MADRs,
requirements documents, Mermaid diagrams, a README); and a test/DoD baseline works the same way, with a
project override on top of mhw's.

Before this record every part of it was an instruction nothing checked: the gate's criterion 7 ("no
doc drift"), the Definition of Done's row 6 ("docs updated", proved by a gate: no) and the
documentation standard's placement rule. And the one override layer that existed weakened the floor:
`mhw policy check` accepted `coverage.threshold_percent: 5` (exit 0, measured on 2026-11-20), while
the Definition of Done asks for at least 85.

## Decision drivers

- A check can hold only what a repository declares. "The docs of the features it maintains" has to be
  written down per repository before anything can read it.
- No hook (the workstation brief: hooks only for existential risk). The control is a CI check and the
  gate's criterion.
- Onboarding must never write an ADR record: a record earns its place by explaining the current code.
- An override that can lower the floor is not an override of a floor.
- The baseline depends on the project's shape: a command-line tool has no screens to draw.

## Considered options

1. **A declared manifest, a pull-request check and an onboarding command (chosen).**
   `docs/documentation-baseline.json` maps each capability to its code globs and its documents and
   names the five baseline items, each a path or not applicable with a reason. `mhw docs-baseline
   check` fails a change that touches a capability without changing one of its documents by more than
   whitespace, unless the body declares `docs-baseline: none — <reason>` or `docs-baseline: in #N`; a
   changed path outside every capability fails with no escape. `mhw onboard` validates read-only and,
   with `--scaffold`, writes only the missing files. Trade-off: a manifest to maintain, and a check
   that a one-word edit or a dishonest `none` satisfies.
2. **The gate's judgement alone, with criterion 7 reworded.** No new artifact, but nothing records
   which documents describe which code, so the judgement has no ruler, which is the state that let
   the request be made.
3. **A step of `/blueprint import` for onboarding.** Rejected: `/blueprint import` carries an agent
   harness setup and, by its own rule, never writes a file before an alignment interview and then
   turns what was agreed into Issues. Scaffolding product documents is a different object, and a
   read-only validation must be runnable by CI and by any agent harness, not only inside that
   interview.
4. **The override as a sibling file of `project-policy.json`.** Rejected by the owner (2026-11-20):
   one file, validated by the existing command.

## Decision outcome

Option 1.

- **The manifest and its default proposal** are in the `documentation-standard` skill, *The
  documentation baseline*: README, requirements document, ADR library (index and template only),
  architecture and sequence diagrams. Architecture and sequences may be declared not applicable, with
  the reason; the other three may not.
- **A changed path belongs to the first capability in manifest order** whose code matches it. That
  keeps ownership deterministic and lets a repository end with a catch-all.
- **The check** is `mhw docs-baseline check`, run by the `docs-baseline` workflow on every pull request
  into `main` or `rc/next`, again on every body edit. "More than whitespace" is a line in
  `git diff -w --ignore-blank-lines --numstat` (measured on git 2.52.0: a whitespace or blank-line edit
  prints none). The escape line is read only at column 0, outside a code fence and outside an HTML
  comment, so a body that quotes the rule does not invoke it, and a line a reader of the rendered pull
  request cannot see does not either. Fences follow CommonMark: an opener indented at most three
  spaces, closed only by the same character at least as long. (Until the lens on PR #528, any line
  opening with three backticks toggled the fence, so a three-backtick line inside a four-backtick
  fence ended it and a quoted escape waived the check; and a comment counted.)
- **A change cannot pass by loosening its own manifest.** Where the merge base holds a manifest, the
  change is judged by it too, and a head manifest that drops a capability, a code glob or a document
  the base had fails unless the body carries `docs-baseline: manifest — <reason>`. Coverage stays the
  head manifest's alone, so new code in a new capability needs no escape. (The lens measured the
  loosening on PR #528: listing a code file as its own capability's document turned a red check
  green.)
- **The delivery route requires the check.** `docs-baseline` is in `REQUIRED` for both bases in
  `src/commands/delivery.js`, so a pull request with no run (a deleted or renamed workflow) is
  refused rather than merged; before, only a red run held the merge. *(Since 2026-12-24 the rulesets that
  replaced that command do not require it: [ADR-0045](0045-delivery-route-on-github-rulesets-and-a-skill.md),
  amendment of that date.)*
- **The gate's criterion 7** reads the check first: a red or missing check fails the criterion, and a
  green one does not pass it on its own. It also says that an additional criterion of a project's
  override never relaxes a mhw criterion, whatever its words.
- **Onboarding** is `mhw onboard`: a new command, not a `/blueprint import` step (option 3). Without
  `--scaffold` it writes nothing. With it, it writes only missing files, never over an existing one
  (an existence test and an exclusive-create write), never through a directory that resolves outside
  the project, and never into the ADR library except its `README.md` and `template.md`. Confinement is
  decided for every file before anything is created, on the real path of each target's nearest
  existing ancestor. The library test is case-folded and by containment, on the manifest path and on
  the resolved one. (Until QA and the lens on PR #528, `mkdir` ran before the confinement test, so a
  linked directory got directories created outside the project before the refusal; and the library
  test compared the exact directory text, so `docs/ADR/0001-x.md` on a case-insensitive file system,
  or a subdirectory of the library, wrote a record-named file.)
- **The test/DoD baseline is mhw's.** The `project-policy.json` contract gains the optional
  `baseline_override` section (`definition_of_done.additional_criteria`,
  `documentation.additional_docs`), which can only add: it carries no key that removes, lowers or
  waives anything, and an unknown key fails. The quantitative floor is tightened through
  `coverage.threshold_percent`, which now has a floor of 85. The free-text fields must carry a letter
  or digit, which closes a blank `when` on the required high-risk rule.
- **mhw declares its own baseline** in the same change, and its suite asserts the manifest is valid and
  covers every tracked file.

## Consequences

- Good: "no doc drift" has a ruler per repository, and part of the Definition of Done's row 6 is now
  proved by a check where a manifest exists.
- Good: a new repository can be given the baseline in one command without inventing a decision record.
- Good: the project-policy override can no longer weaken coverage below the Definition of Done.
- Bad: the check is narrow. A trivial doc edit, or a `none` line with a convenient reason, passes it;
  `in #N` is not resolved against the tracker. The gate's judgement still carries the meaning.
- Bad: a coarse manifest (one catch-all capability whose documents include `docs/**`) makes almost any
  doc edit satisfy almost any code change. In mhw's own manifest the catch-all owns 768 of the 896
  tracked files at this record's writing (86%); the seven specific capabilities own the other 128
  (working-method 60, project-policy 18, mcp 14, outbound-scan 13, delivery-contract 13,
  paste-cleaning 6, documentation-baseline 4). Re-measure with `mhw onboard`, whose `NOTE  tracked
  files each capability owns (first match)` line prints the current split. The manifest
  `mhw onboard --scaffold` writes is one catch-all, so in a freshly onboarded project the check reduces
  to "change some document, or say why not" until the project splits it.
- Bad: the manifest is still edited in the pull request it governs. The base manifest closes
  loosening by dropping or by self-reference, but a change can add a capability whose documents are
  its own code, for new code the base never knew; and the check's code and workflow run from the head
  too, as every `pull_request` check here does. Review holds those.
- Bad: the coverage floor and the non-blank rule tighten `schema_version` 1 in place, which the
  contract's versioning rule reserves for a new version. They stay version 1 because no project
  declares the contract yet; the next such change needs version 2 (the contract's *Versioning*).
- Bad: only repositories that adopt the workflow are checked. No other repository runs it yet.

## Amendment 2026-11-20: the paste wrapper's code joins paste-cleaning ([#487](https://github.com/tedeuxx/mhw/issues/487))

The paste wrapper moved from `global/clipboard/paste_wrapper.py` to Node, so the capability that owned
it lost its code. The manifest now adds these to `paste-cleaning`:

- `src/commands/paste-wrapper.js`
- `src/lib/pty.js`
- `src/lib/salt.js`
- `src/vendor/node-pty/**`
- `test/clipboard/**`
- `.github/workflows/node-pty-linux.yml`

It also adds `src/lib/salt.js` to `outbound-scan`, because both capabilities read the salt through it.
Manifest order still decides which capability owns a file, so `outbound-scan`, listed first, owns
`salt.js`.

No document list changed. The split measured by `mhw onboard` after the change, against the 896 of
this record's writing:

| Capability | Files |
| --- | --- |
| documentation-baseline | 4 |
| project-policy | 18 |
| working-method | 60 |
| delivery-contract | 13 |
| outbound-scan | 14 |
| paste-cleaning | 23 |
| mcp | 14 |
| workstation (the catch-all) | 775 of 921 |

## Amendment 2026-11-24: onboarding is a method skill ([#599](https://github.com/tedeuxx/mhw/issues/599))

`mhw onboard` left the CLI (CLI native baseline PRD, section 5: *"a method skill"*). Its procedure is
the method skill ~~`onboard` (`method/skills/onboard/SKILL.md`)~~ `repository-onboarding`
(`method/skills/repository-onboarding/SKILL.md`; renamed 2026-12-23, #757): the same read-only validation, the same
default manifest and scaffold, the same three write refusals (an existing file, a directory resolving
outside the project, an ADR record), and the same `GAP` and `NOTE` lines, worded for a skill; the
manifest's `GAP` and the `project-policy.json` lines name the delivery gates Action's `docs-baseline`
and `contract` gates as the authorities. The session runs it, so it is an
instruction: nothing refuses a write through a link any more, and the gaps it reports are the session's
reading of the tree. The check itself is unchanged: the Action's `docs-baseline` gate
(ADR-0046) on every pull request. Where this record says *Onboarding is `mhw onboard`* or quotes its
`NOTE` line, read the skill; the measurements above were taken with the command and stay as taken.

## Amendment 2026-11-24: the paste wrapper's code leaves paste-cleaning ([#590](https://github.com/tedeuxx/mhw/issues/590))

The paste wrapper is removed (ADR-0047, 2026-11-24 amendment), so the 2026-11-20 amendment's additions to
`paste-cleaning` that still named it are taken out of the manifest: ~~`src/commands/paste-wrapper.js`,
`src/lib/pty.js`, `src/vendor/node-pty/**` and `.github/workflows/node-pty-linux.yml`~~ (deleted; `src/lib/salt.js`
already left with #589). `src/render/shell-rc.js`, which now only removes the wrapper's old start-up block, and
its test `test/render/shell-rc.test.js` join the capability in their place. No document list changed.

## Amendment 2026-12-24: the declared baseline and its gate are removed ([#700](https://github.com/tedeuxx/mhw/issues/700))

**Status of this amendment: accepted 2026-12-24 ([authorization](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8038442547), at the merge of the pull request that carries it).**

`docs/documentation-baseline.json` and the `docs-baseline` gate with its workflow are removed. The owner does not want configuration structures of mhw's own in each project
(requirements document, revision 5, decisions 23 and 24).

- **The rule stays:** a change updates the documents it makes false, in the same pull request. It is a line of the
  method's Definition of Done, read at the review gate.
- **The rulesets already do not require the check** ([ADR-0045](0045-delivery-route-on-github-rulesets-and-a-skill.md),
  2026-12-24). A `docs-baseline:` line in a pull request's text means nothing any more and refuses nothing.
- The `baseline_override` section leaves with the project contract
  ([ADR-0015](0015-master-of-first-principles-ethical-locks-on-own-aims.md)).
- *Cost:* a forgotten document is found by a reviewer, or not at all. The gate read paths, never whether a document was
  true.

## Amendment 2027-01-02: a test in the project's own suite compares a document's lists ([#929](https://github.com/tedeuxx/phw/issues/929))

**Status of this amendment:** ~~proposed. It is accepted only on the owner's ratification.~~ accepted 2027-01-02, on a decision
card ([the record of his choice](https://github.com/tedeuxx/phw/issues/929#issuecomment-8307962975)).

The rule of 2026-12-24 stands, and was not enough as an instruction alone. It depends on somebody searching: on
2027-01-01 the README said that `changelog-review` had never run on a schedule, four days after
[it had](https://github.com/tedeuxx/phw/actions/runs/52352895663). And some facts change with no pull request, so that no
diff shows them: rows of the README's *Current state* still said "not installed" of things installed days before
([pull request 932](https://github.com/tedeuxx/phw/pull/932)). A reader acts on such a sentence.

- **What returns:** a check that goes red when a document and the files of the repository disagree, in a narrower form.
  It compares names, it is a test of the project's own suite, and it runs when either side changes. phw ships no
  documentation check to a project, and a project declares nothing to phw (in line with decisions 23 and 24 of the
  requirements document).
- **What does not return:** the manifest that mapped code to documents, the `docs-baseline` gate and its workflow, any
  other structure of phw's own in a project, and any check that a change of code touches a document.
- **What the test cannot see:** whether a description is true. It would not have caught the `changelog-review` sentence,
  since a changed trigger in the table leaves it green. Nor does it see a ruleset on GitHub that differs from the file, a
  fact that changed with no pull request, a list that nobody wrote a test for, or anything in a project with no suite.
  The review holds those that a pull request touches. A fact that changes without one has only its date and the command
  or link that reads it.
- **In this repository** the test reads the README's CI section: the workflow files, and the required checks of each
  branch.
- **Rejected:** a scheduled task that reads the merged pull requests and proposes corrections (the *Docs drift* example of
  Claude Code's scheduled tasks). It spends allowance each week, judges with a model what a test compares exactly, and,
  starting from pull requests, may miss the facts that change without one. It stays an option if documents are still found
  false.
- *Cost:* a change of wording or layout in that section can turn the test red, and a green test can be read as proof of
  more than the names.

The rules in force are in the `documentation-standard`, `quality-gate` and `github-actions` skills; the test is
`test/docs/ci-readme.test.js`.

## Links

- Issue [#523](https://github.com/tedeuxx/mhw/issues/523); the owner's decision on the override.
- `method/skills/documentation-standard/SKILL.md`, *The documentation baseline*.
- `method/agents/quality-assurance.md`, criterion 7; `method/skills/definition-of-done/SKILL.md`, row 6.
- `src/commands/docs-baseline.js`, `test/docs-baseline/docs-baseline.test.js`,
  `.github/workflows/docs-baseline.yml`, `docs/documentation-baseline.json`.
- `global/project-policy/project-policy.schema.json` and
  [docs/project-policy-contract.md](../project-policy-contract.md).
- [ADR-0015](0015-master-of-first-principles-ethical-locks-on-own-aims.md), amended.
- The current-codebase rule for decision records is in the `documentation-standard` skill, Part II. It
  was recorded as record 0020 of the plugin repository's methodology library, not of this library,
  whose 0020 is a different record.
