# ADR-0065: `product-lead` keeps the method-wide core, and a consuming project carries its market side as a rule in its own brief

- **Status:** proposed
- **Deciders:** the owner, through his rulings on [#571](https://github.com/tedeuxx/mhw/issues/571)
  (ruling 3, 2026-11-23: *"Núcleo fica, mercado sai"*, the core stays and the market side leaves) and on
  [#578](https://github.com/tedeuxx/mhw/issues/578) (2026-12-05: *"Brief + procedimentos"*, what leaves
  is the brief text plus the consumer-specific procedures, which move with #577, and `sprint-review`
  stays as a generic rite); the classification below is the agents', for his ratification; written by
  `agents-lead` for #578
- **Date:** 2026-12-09

## Context and problem

The method ships one `product-lead` brief to every project on all three agent harnesses. Until this
record it carried two kinds of text. One is the method-wide core the method itself depends on: the copy
lens the `orchestration` skill dispatches before the gate on every reader-facing diff, `loop` included;
hold 4 of the `merge-authority` contract (*"a `BLOCKING` truth finding from `product-lead`"*); the
owner-read sentence pinned in three surfaces; the ordering half the session-opening rule cites; and the
`/sprint-review` sweep. The other is the market side of one consuming project, whose product is the
owner's public presence: its repository name as the boundary, its private positioning directory and file
names, its route generator path, its surface list, and the career audit.

The #571 audit
([comment](https://github.com/tedeuxx/mhw/issues/571#issuecomment-7103806097), section 4) showed the
persona cannot leave the method whole: hold 4 and the pre-gate copy lens would name an agent the method
does not ship. The owner ruled the split instead. This changes what a method agent is responsible for and
sets a pattern for the other consumer-coupled briefs, so it passes the significance gate (a cross-cutting
pattern, and it alters the persona's recorded mandate).

## Decision drivers

- The method names no consumer: a project that is not the owner's presence must not receive another
  project's paths, names and private-directory references on every dispatch.
- The method's own machinery that names `product-lead` (copy lens, hold 4, owner-read, ordering, sweep)
  keeps working unchanged.
- The market side stays reachable in the one project that uses it, on Claude Code, Codex and Kiro alike
  (#571 ruling 4 rules out a Claude-Code-only carrier).
- One copy of the core: no second text that drifts from the method's.

## Considered options

1. **The core stays in the method brief, consumer-free; the market side becomes a rule in the consuming
   project's root brief, which the brief tells `product-lead` to read (chosen).** A root brief
   (`AGENTS.md`) is loaded natively by all three agent harnesses, so the rule needs no new carrier. The
   method brief keeps a generic PART THREE saying where the market side lives and what to do when a
   project has none. Trade-off: whether a dispatched subagent receives the project's root brief on its own
   is not measured on any harness, so the brief instructs it to read the rule and the dispatch should name
   it; that is an instruction, not a load.
2. **A same-name project-level `product-lead` in the consumer, through the #576 project target.**
   Rejected: a project agent with the same name fully replaces the user one (measured on Claude Code
   2.1.330 in the #571 audit, section 3), so the consumer's copy would have to duplicate the whole core,
   and the two copies would drift with no check between them. The owner rejected this option by name on
   2026-11-23.
3. **Leave the brief as it is.** Rejected by the owner on 2026-11-23.
4. **A project-level skill holding the market rule, through #576.** Not chosen for the brief text: the
   owner's 2026-12-05 ruling sends the brief text to the consumer's brief and the procedures
   (`positioning-sync`, `funnel-review`) to project level with the content lane (#577). A skill is a
   procedure carrier; the market side of this brief is a standing rule.

## Decision outcome

Option 1. The classification, part by part (section names as they stood at `origin/rc/next`
`b0539adbba5a8ce30d37cfcf91812d602722ad8d`):

| part of the brief | class | reason |
| --- | --- | --- |
| front matter: name, tools, browser exclusions, skills | core | the sweep and the copy lens use them; render tests pin the exclusions |
| description and purpose | split | the product-side clauses stay; *"the product IS the owner's presence: positioning, voice, cross-surface coherence, and the owner's career"* is market |
| mirror notice | core | ADR-0061 wording, guarded by `test/render/mirror-notice.test.js` |
| tool-floor comments | core, generalised | the no-posting instruction and the #197 pre-gate relay serve the copy lens everywhere; the private directory is now "the one the project's root brief names" |
| what's preloaded; working files | core, generalised | the private-directory rule is generic; its struck history named the consumer and its ignore file |
| the one thing you can block; report format | core | the truth veto is hold 4's source and criterion 10's input |
| the terminal instruction | core | copied verbatim with `agents-lead` |
| your peer; `agents-lead` is not your peer | core | the intake pairing in the states table |
| scope on the content stream | core for now | the content lane moves as a whole with #577; it holds the owner-read sentence the tests pin |
| scope: the boundary is the consumer | split | the narrowing on the method's own repositories (block on falsity, recommend on communication, never functioning) is method-wide; the consumer's name and the owner's quote naming it are market |
| the iteration-close sweep | core, generalised | `/sprint-review` stays a generic rite (2026-12-05); the consumer's route generator path, its route count and its CDN are market |
| the intake chain | core, one line split | closing the description is core; *"which surfaces it puts out of sync"* is the market rule's |
| read the positioning source | split | reading a project-named ruler by pointer is core; `positioning.md`, `surfaces.md` and the private directory's name are market |
| the ordering half | core | the session-opening rule and `/autonomy` cite it |
| PART ONE, truth (checks 1 to 4) | core, generalised | truth blocks everywhere; the surface list and the career-specific examples are market |
| PART TWO, craft | core | generic copy craft |
| PART THREE, career | market | the hiring read, the machine screens, evidence proximity and cross-surface sync judge one presence |
| verdicts; not your job; how to be useful; `scrum-master` | core | `ESCALATE` on a positioning decision becomes conditional on the project's rule |

Method files that dispatched `product-lead` for the market half are made conditional on the project's
rule: `commands/new-issue.md` (the market half at intake), `skills/positioning-sync`, `skills/funnel-review`
(both leave with #577), `skills/sprint-review` (the route generator is named by the consuming project),
`skills/sprint-retrospective` (the reviewing angle) and `skills/agents-configuration` (the funnel rite's
driver). `agents-lead`'s description of the boundary names no consumer either.

`test/render/method.test.js`, suite *product-lead: the core stays, the market side is the project's
(#578)*, fails if a consumer path, name or private-directory reference returns to the brief (the method's
own repository and its plugin mirror are masked first), if the market part returns, or if a repointed
dispatch site loses its condition.

## Consequences

- Good: a project that is not a public presence receives no other project's names, paths or private
  directory on any harness. The method's own uses of `product-lead` are unchanged and still tested.
- Good: the market rule is in the one project that uses it, in a file every harness loads natively.
- Bad: until the consuming project adds its rule, its market lens is dark: an installed method brief at
  or after this change runs the core only there. The consumer-side Issue and its rule text are in the
  pull request that carries this record.
- Bad: whether a subagent sees the project's root brief without being told is not measured; the brief
  tells it to read the rule, and that is an instruction.
- Bad: the brief's struck history that named the consumer (its boundary quote, its private directory's
  ignore status, the origin bound's CDN note) is deleted rather than struck, because criterion 4 of #578
  forbids the names. It remains in git history:
  `git show b0539adbba5a8ce30d37cfcf91812d602722ad8d:method/agents/product-lead.md`.
- Bad: `positioning-sync` and `funnel-review` still ship in the method until #577 moves them, now
  conditional on a project rule that only one project has.

## Links

- [#578](https://github.com/tedeuxx/mhw/issues/578), [#571](https://github.com/tedeuxx/mhw/issues/571)
  and its [audit](https://github.com/tedeuxx/mhw/issues/571#issuecomment-7103806097)
- [#576](https://github.com/tedeuxx/mhw/issues/576) (project-level install) and
  [#577](https://github.com/tedeuxx/mhw/issues/577) (the content lane and the two procedures)
- [ADR-0061](0061-the-plugin-is-a-mirror-of-the-method.md) (the plugin mirror is not a consumer)
