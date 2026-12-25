# ADR-0066: The content lane is project-level in its one consumer, and a moved name's user copy stays until its project copy is in place

- **Status:** ~~proposed~~ accepted with a change (ratified by the owner on 2026-12-19, [«Pastas nativas do site»](https://github.com/tedeuxx/mhw/issues/692#issuecomment-7870264259)): the lane leaves the method as decided; it lives in the consumer's own native harness directories, maintained by the consumer, with no `.mhw/method/` copy (the PRD's revision 5, decisions 14, 23 and 24)
- **Deciders:** the owner, through his rulings on [#571](https://github.com/tedeuxx/mhw/issues/571)
  (2026-11-23: move the whole lane to the consumer) and on [#577](https://github.com/tedeuxx/mhw/issues/577)
  (2026-12-05: *"Vão junto"*, `positioning-sync` and `funnel-review` go with the lane; 2026-12-11:
  *"Construir já, sem medir"*, build now with Kiro project-level skills recorded as not measured); written
  by `agents-lead` for #577
- **Date:** 2026-12-11

## Context and problem

The method shipped a `content` lane that only one consuming project uses: two agents, `content-writer`
and `content-reviewer`, and four skills, `published-voice`, `content-publishing`, `positioning-sync` and
`funnel-review`. Every project that installs the method received them on every agent harness, with that
project's voice, publishing route and audience procedures in them. The #571 audit
([comment](https://github.com/tedeuxx/mhw/issues/571#issuecomment-7103806097), section 2) classified
both agents as specific to one consumer; ADR-0065 left `product-lead`'s market side to the consumer and
named the lane's files as owed to #577.

[#576](https://github.com/tedeuxx/mhw/issues/576) gave the renderer a project target:
`mhw install --project=DIR` renders `DIR/.mhw/method/{agents,skills}` into the project carriers of Claude
Code, Codex and Kiro from one source (ADR-0032, 2026-11-23 and 2026-12-09 amendments). This record moves
the lane onto it. It passes the significance gate: it removes shipped agents and skills, changes what the
method dispatches, and sets the pattern for the next consumer-specific move.

## Decision drivers

- The method names no consumer's lane as if every project had it, and never dispatches a name it does not
  ship.
- The lane stays reachable by name in the one project that uses it, on all three agent harnesses, from one
  source (#571 ruling 4 rules out a Claude-Code-only carrier).
- No step of the move leaves the lane undispatchable: the project copy is in place before the user copy
  is removed.

## Considered options

1. **Remove the six from `method/`; every method file that still names one carries a fixed note and each
   site that routes work to the lane is conditional on the project carrying it; the renderer holds a moved
   name's user copy until a project copy is in place (chosen).** Trade-off: the method's text still names
   the lane, so a reader meets names the method does not ship; the note says so in every such file.
2. **Remove the six and strip every mention from the method.** Rejected: the states table, the review
   route, the gate's criterion 10 and the closing-rite order are how the lane works where it exists; a
   project carrying the lane would run it against a method that no longer describes it, and the gate would
   have no rule for a `content` diff.
3. **Keep the role contracts in the method and move only the consumer's facts.** Rejected by the owner on
   2026-11-23 (#571).
4. **Move the files and rely on the documented order alone (no renderer guard).** Rejected: the first
   `mhw install` of the release, run before the consumer renders its copy, would remove every user copy of
   the lane with nothing in its place. The order is the owner's to keep; the guard makes the wrong order
   harmless instead of silent.

## Decision outcome

Option 1.

- **Removed from `method/`:** `agents/content-writer.md`, `agents/content-reviewer.md`,
  `skills/published-voice`, `skills/content-publishing`, `skills/positioning-sync`,
  `skills/funnel-review`, and `test/method/funnel-review.test.js` with them (it tested that skill's text).
  ~~The consumer copies them from the method commit named in its receiving Issue into its own
  `.mhw/method/{agents,skills}/`.~~ *(2026-12-19: the consumer keeps them in its own native harness directories and maintains them; no `.mhw/method/`.)*
- **Every method file that names one** carries the note *"The content lane is project-level (mhw#577)…"*,
  and each routing site (the review route row, the `content` rows of the states and estimator tables, the
  closing-rite order, the rite record's `funnel-review` line, the funnel candidates at planning, the
  interview at `content` intake, `scrum-master`'s stages, `developer`'s routing) says *"where the project
  carries a content lane"*. The note states the predicate once: a project carries the lane when its own
  `.mhw/method/` carries these files; a user-level copy still `HELD` from an older install does not count.
  The owner-read sentence keeps two method copies (`orchestration`,
  `product-lead`); the consumer's `content-publishing` carries the third.
- **The install order** is `mhw install --project=<consumer>` before the release carrying this record is
  installed. The renderer enforces the harmless half: `MOVED_TO_PROJECT` in `src/render/method.js` names
  the six. A user-level copy of one is removed only when this run's `--project`, or a project recorded in
  `project-moves.json` (beside `project-holds.json`), carries the counterpart file in the same harness
  carrier; otherwise it is reported `HELD` and stays. A project run that renders a moved name records the
  project; an install drops a recorded project that no longer carries one. A user-level uninstall removes
  every user copy, held or not, and both records, so it leaves no half state; a project's carriers are
  the project's and stay.
- **The project requirements document** is amended in place: its section 6 rows for the two agents and
  `published-voice` read *project (consumer)* instead of *user*, `shell` no longer lists the two agents
  among its consumers, and section 9's sentence that the lane lives at user level is struck
  ([`docs/mhw-product-requirements-document-project.md`](../mhw-product-requirements-document-project.md)).
- `test/render/method-content-lane.test.js` holds both halves: the six are absent from `method/` and from a
  fresh render, the note is in every naming file, the routing sites carry the condition, and the six
  cases (release first, project first, a missing carrier, a project carrier symlinked to the user carrier,
  a deleted project, uninstall) behave as above.

## Consequences

- Good: a project that does not publish in the owner's voice receives no content lane, on any harness.
- Good: installing the release before the consumer renders its copy loses nothing; the `HELD` lines say
  what to run.
- Bad: on a workstation with an older install and no project that carries the lane, the user copies stay
  `HELD` until the method is uninstalled or a project renders them. They are the older text and are not
  updated.
- Bad: the lane is now the consumer's to keep current. Nothing compares its copy with the text the method
  last shipped, and a later method change that touches the lane's rules (the states table, criterion 10)
  has no test reading the consumer's side.
- Bad: the plugin mirror `tedeuxx/tadeumendonca-skills`, regenerated weekly from `method/`, drops the six
  on its next regeneration. A session that runs the lane through that plugin rather than through the
  consumer's project carriers loses it there, and nothing holds a copy the way the renderer does.
- Bad: content work started from a session outside the consumer no longer finds `content-writer` or its
  skills; that was the reason the requirements document gave for the user level, and it is the trade.
- Bad: Kiro project-level skills are **not measured** (CLI 3.5.0 needs a login, #662); a Kiro agent
  reaches a project skill only as a `skill://` resource, read from binary strings. The per-harness canary
  in the consumer is the owner's after the release candidate.
- Bad: the note and the conditions are text. The test checks the strings, not that a session obeys them;
  a new mention written without the note fails it, a new routing site written without the condition does
  not, unless it is added to the test's list.
- Neutral: `positioning-sync` and `funnel-review` were already conditional on a project rule (ADR-0065);
  they now exist only where that rule does.

## Amendment 2026-12-24: mhw installs nothing into a project, and the held copies go ([#700](https://github.com/tedeuxx/mhw/issues/700))

**Status of this amendment: accepted 2026-12-24 ([authorization](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8038442547), at the merge of the pull request that carries it).**

- **`mhw install --project` and the `.mhw/method/` source are removed**, as the ratification of 2026-12-19 decided:
  a project that uses the lane keeps its own files in its `.claude/`, maintained there.
- **A user-level copy of one of the six names is no longer held.** install and uninstall remove it, with a copy of it beside
  it, readable by the owner only, and say that a project keeps its own. The record of projects (`project-moves.json`) goes.
- **Files mhw rendered into a project stay where they are.** They are the project's.
- *Cost:* a machine whose project does not carry the lane yet loses the installed copy; the copy beside it has the text.

*Evidence level:* written and tested; not installed.

## Links

- [#577](https://github.com/tedeuxx/mhw/issues/577), [#571](https://github.com/tedeuxx/mhw/issues/571)
  and its [audit](https://github.com/tedeuxx/mhw/issues/571#issuecomment-7103806097),
  [#576](https://github.com/tedeuxx/mhw/issues/576) and PR [#662](https://github.com/tedeuxx/mhw/pull/662)
- [Project requirements document, sections 6 and 9](../mhw-product-requirements-document-project.md)
- [ADR-0032](0032-this-repository-is-the-single-source-of-the-working-method.md) (the project target and
  its install-order residual), [ADR-0065](0065-product-lead-keeps-the-method-core-and-a-consumer-carries-its-market-side.md)
  (the files it named as owed to #577)
