# ADR-0049: The editorial harness writes the site as an ongoing book, signed `THIS IS WHAT I THOUGHT`, with a cover and a reflective footer on every article

- **Status:** ~~proposed, for the owner's ratification~~ accepted (ratified by the owner on 2026-12-19, [«Ratifica e move»](https://github.com/tedeuxx/mhw/issues/692#issuecomment-7870152637): the rules stand, and where they live is now the consumer project, not this repository's method, per [ADR-0066](0066-the-content-lane-is-project-level-in-its-one-consumer.md) and the PRD's revision 5, decision 14; the rules themselves are his, ruled on
  [#129](https://github.com/tedeuxx/mhw/issues/129) and its refinements; this record states where they
  live, what was rejected and what they cost)
- **Date:** 2026-12-05
- **Deciders:** the owner (written by developer)
- **Issue:** [#129](https://github.com/tedeuxx/mhw/issues/129)

## Context and problem

The method's editorial ruler, the `published-voice` skill, already held journey over authority, two
audience tiers, source-bounded authorship, explicit takeaways reinforced visually (rule 16) and a
textual signature (rule 17). Its frame for the site was a living portfolio. Rule 17 left the English
signature open, scoped it to *themed* articles and made it the last line after the sign-off. The
publishing lane, the `content-publishing` skill, carried the drafting pair, the held preview, a
pre-post OG check and the social pair, but no images: the consuming site's card was a title over shared
art.

The owner changed that frame on #129: the site is an ongoing book, each article a situated chapter, the
reader learning alongside him, and every article signed with the exact English mark
`THIS IS WHAT I THOUGHT · tadeumendonca.io` after an article-specific open reflection. Every article
also carries an AI-generated cover below the title and a reflective footer after the final substantive
act, the cover sourcing the social card. Five later refinements followed: canonical technical terms stay
in English, acronyms are expanded at first use, a cited person's profile is linked only on a confirmed
identity, an argument-carrying video plays inline, and a restrained pull quote may expose an earned
conclusion. None of this had a carrier in the method.

This passes the significance gate because it changes the rules every future public piece is shaped by
(a boundary-class change to the editorial machinery).

## Decision drivers

- The owner's rulings on #129, binding as written; nothing in them is re-decided here.
- One ruler for the drafting pair: `content-writer` and `content-reviewer` must judge against the same
  sentences, and the reviewer may only repair on a clause it can quote (ADR-0002's thirty-second
  amendment in the plugin's library). A rule kept in a brief or in the lane alone could not be repaired
  on.
- Honest force: the method has no hooks (#61). Every new rule is an instruction, and the record says so.
- No claim of product capability that the consuming product has not shown.

## Considered options

1. **Canonical clauses in `published-voice` (rules 27–35), the sequence and artifacts in
   `content-publishing` (step 4a and step 10), the intake question in `new-issue`, and nothing copied
   into either persona brief (chosen).** Both content personas already preload both skills, so one
   edit reaches both. Trade-off: the ruler grows again (it is the largest skill in the method), and
   nothing reads a draft, so every clause is an instruction.
2. **Take the current article's subject and tone — its film, hardware and family-memory material, and
   its emotional register — as the house style (rejected).** It would make the recurring identity
   cheap to check, because a reviewer could compare a draft against one model piece. It lost because it
   turns one chapter's sourced material into a template every later chapter must imitate, which breaks
   the sourcing constraint (a register the owner did not supply for this piece) and the ongoing-book
   rule itself (chapters situated in their own moment). The recurring identity is the images'
   **function**, not a cast, a scene or a tone.
3. **Copy the contract into both persona briefs (rejected).** It would make each brief self-contained,
   and it creates two rulers that drift, which is the failure the shared skill exists to prevent.
4. **A second, exact-SHA approval artifact for the held preview, as one intake refinement proposed
   (not adopted).** The Issue's closed description keeps the existing rule — the owner reads in the
   preview mode and his comment on the release merge request names the URLs he read — and adds no
   second artifact.

## Decision outcome

Option 1. `published-voice` carries rules 27–35 and strikes or reconciles the clauses they contradict:
rule 17's open English wording, its *themed* scope and its *last line after the sign-off* reading; rule
23's sentence that left the English signature to him; rule 16's *a pull-quote must not be asked for*;
and the portfolio frame, which stays the strategy while the reader relationship becomes the book. ~~Rule
17's Portuguese line is kept, and no Portuguese ruling is made from the English mark.~~ *Amended
2026-12-05, the owner's decision on [#129](https://github.com/tedeuxx/mhw/issues/129) («Igual nas
duas»):* the mark `THIS IS WHAT I THOUGHT · tadeumendonca.io` is invariant and in English in both the
English and the Portuguese editions, as a brand signature; rule 17's Portuguese line leaves the rule, and
there is no translated mark.
`content-publishing` carries the visual brief, the committed assets, the manifest handoff to the
product, the cover as the card's source, the held-preview read of the images, the native attachment
with prose that anticipates it, and per-surface evidence. `new-issue` asks for the visual direction one
question at a time, only when the source does not settle it.

## Consequences

- Good: one ruler for both personas, with clauses the reviewer can quote and repair on; the old
  signature clauses no longer contradict the new terminal sequence; every limit is stated where the
  rule is.
- Good: the method test asserts the clauses are written and reach every agent harness carrier, and that
  the struck clauses are no longer live; deleting a clause turns it red.
- Bad: presence is not obedience. No hook or check judges whether an image is truthful, carries the
  argument, implies nothing about a third party, whether the owner approved, or what a social network
  displayed. Those stay editorial reads, the owner's read at the held preview and surface evidence.
- Bad: the product half is not built here. The per-article asset manifest, its checks, the cover-based
  card, the inline video player and the pull-quote treatment are the consuming product's work, tracked
  there; until they exist the lane's visual steps are instructions with no product evidence behind them.
- Bad: the ruler now carries the site's domain inside the signature literal, a consumer-specific string
  in a method skill, because the owner ruled the mark verbatim.
- ~~Open, and the owner's: how the English mark and rule 17's Portuguese line sit together in the
  Portuguese edition, and where the warm sign-off sits relative to the footer image.~~ *Amended
  2026-12-05:* nothing is open. The owner decided both on
  [#129](https://github.com/tedeuxx/mhw/issues/129): the same English mark in both editions, with no
  translated mark («Igual nas duas»); and the closing order, after the act, is the warm sign-off, the
  reflective footer image, the open reflection as a quotation, and the mark as the last line («Antes da
  imagem»).

## Links

- [#129](https://github.com/tedeuxx/mhw/issues/129), its intake refinements and the owner refinements
  of 2026-10-01.
- `method/skills/published-voice/SKILL.md`, *The ongoing book — rules 27–35*.
- `method/skills/content-publishing/SKILL.md`, step 4a and step 10.
- `method/commands/new-issue.md`, step 2.
- [ADR-0032](0032-this-repository-is-the-single-source-of-the-working-method.md): the method's source
  is this repository.
