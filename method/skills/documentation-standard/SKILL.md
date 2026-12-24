---
name: "documentation-standard"
description: "Write or review documentation for any <project> repo — general docs (README, architecture pages, diagram kinds and colours, Markdown + Mermaid only, plain-word naming, English by default) AND Architecture Decision Records (MADR format, the significance gate, the methodology/product library split, numbering and status, and the current-codebase rule for a reversed decision). Use when adding a README or architecture page, choosing a diagram type, naming a command, skill or document, reviewing drifted docs, writing or superseding an ADR, or judging architectural significance."
user-invocable: false
purpose: "keep documentation diffable and decisions durable, so a fresh context can load what was already decided instead of re-deciding it"
---

# Documentation — the general standard and the ADR practice

Part I says how to document a system. Part II says how to record one decision about it.

Context: $ARGUMENTS

# Part I — General documentation

**All documentation is Markdown and Mermaid.** No static image of a diagram, so that every diagram can be compared and versioned.

## Where a document lives

**A `docs/` folder belongs to the smallest unit that owns the thing described, and travels with it**, so that the pull request
that touches the code reaches the page beside it.

1. **The deployable unit owns its docs**: `docs/` in a standalone repository, `<unit>/docs/` in a monorepo. Never one shared
   folder that describes every unit.
2. **Name the file for the question it answers**, not for the unit: `architecture.md`, `data-model.md`, `sequences.md`.
3. **A diagram that spans two units is drawn once in each**, from that unit's side. Nobody owns a single "system" diagram.

ADR libraries are the exception: one per repository, at `docs/adr/` in its root.

## Diagrams

- **Mermaid only, and always simple**, even if the drawing leaves questions open. The detail goes in the text.
- **Layer diagrams**, for architecture: stacked, labelled layers, one short label each, **no arrows**. Use `block-beta` with
  **one column**, so that every layer has the same width.
- **Sequential diagrams**, for a workflow or a process: **always arrows**, as a left-to-right flow of labelled steps
  (`flowchart LR`).
- **Reading direction:** left to right when possible, otherwise top-down or bottom-up. **An agent harness stack reads bottom-up,
  with the harness as the base layer.** `block-beta` draws the first block at the top, so write the base last.
- **Colour says who can change a layer.** Nothing else is coloured. The colour is a **2px border** over a **light fill** with
  **dark text**, which holds in light and dark themes.

  | Who can change the layer | Border colour | Border style |
  |---|---|---|
  | administrator | orange `#D55E00` | solid |
  | project contributors | green `#009E73` | solid |
  | owner or machine user | blue `#0072B2` | solid |
  | vendor | grey `#6b7178` | dashed |

- **Legend:** one line under the diagram names the reading direction and what each colour means.

```mermaid
block-beta
  columns 1
  L4["Project settings · project contributors"]
  L3["User settings · machine user"]
  L2["Managed settings · administrator only"]
  L1["Built-in defaults of the agent harness · vendor"]
  classDef admin fill:#F9D8C4,stroke:#D55E00,stroke-width:2px,color:#1d2228
  classDef project fill:#CDEDE2,stroke:#009E73,stroke-width:2px,color:#1d2228
  classDef user fill:#CFE3F2,stroke:#0072B2,stroke-width:2px,color:#1d2228
  classDef vendor fill:#E3E5E8,stroke:#6b7178,stroke-width:2px,color:#1d2228,stroke-dasharray:5 4
  class L4 project
  class L3 user
  class L2 admin
  class L1 vendor
```

*Read bottom-up. Grey dashed: vendor. Orange: administrator only. Blue: machine user. Green: project contributors.*

| Diagram | Mermaid | Where | What it shows |
|---|---|---|---|
| Architecture of the infrastructure or a unit | `block-beta`, one column | `docs/architecture.md` | infrastructure: edge, compute, data, network; API: gateway, compute, store, secrets, object storage; SPA: pages, hooks, store, services. Module order and network topology go in the text |
| Workflow or process | `flowchart LR` | next to what it describes | the steps |
| Flows between units | `sequenceDiagram` | `docs/sequences.md`, in each unit that takes part | API: the auth exchange, one write path, any request that leaves the normal path; SPA: login, one authenticated fetch, one paginated read |
| Data model | `erDiagram` | `docs/data-model.md` in the API unit | the persisted entities, fields and types; on a document store, above all the implicit relations |

## Names

- **A layer takes the name the vendor's documentation gives it** (managed settings, user settings, project settings), never a
  private label.
- **Names are plain words that a native speaker of any language understands**: no slang, idiom or metaphor, in commands, skills,
  documents and diagram labels.
- **A command is a short phrase a software team already says**: two or three plain words, lowercase and hyphenated, with no
  contraction or acronym except `prd`. It names the intent, not the mechanism. Families read alike: `/new-prd` and `/new-issue`.

## Language and documents

- **English is the default** for code, comments, documents and artifacts, and **each document has one language**: a quote in
  another language is translated, or carries its translation. End-user application text follows the project's own standard.
- **A requirements document** is `docs/<git-repo-name>-product-requirements-document-<subject>.md`. The one for the whole
  repository has the subject `project`. Its title spells out "Product Requirements Document".
- **The README mirrors the project requirements document.**
- **A rationale names the concrete problem it prevents**, never a label such as "for consistency".

## The documentation baseline

**No pull request leaves the documentation of the features it touches out of date.** A repository declares its baseline in
`docs/documentation-baseline.json`, so that a check can read it.

| Item | Default path | What it must be |
|---|---|---|
| README | `README.md` | mirrors the requirements document |
| Requirements document | `docs/<repo>-product-requirements-document-project.md` | named as above |
| ADR library | `docs/adr/` | its `README.md` index and `template.md`; **never a placeholder record** |
| Architecture | `docs/architecture.md` | a layer diagram in a `mermaid` block |
| Sequences | `docs/sequences.md` | a sequential diagram in a `mermaid` block |

```json
{
  "schema_version": 1,
  "baseline": { "readme": "README.md", "prd": "docs/<repo>-product-requirements-document-project.md",
                "adr_library": "docs/adr", "architecture": "docs/architecture.md",
                "sequences": { "not_applicable": "<why this shape has no flow to draw>" } },
  "capabilities": [
    { "id": "<capability>", "code": ["src/<capability>/**"], "docs": ["docs/<capability>.md"] },
    { "id": "everything-else", "code": ["**"], "docs": ["README.md", "docs/**"] }
  ]
}
```

- **Only architecture and sequences may be `not_applicable`**, each with its reason. A missing file is a gap; a declared absence
  is not.
- **Globs:** `**` is zero or more whole segments; `*` and `?` stay inside one segment. Nothing else.
- **A path belongs to the first capability, in manifest order, whose `code` matches it.** Order them from specific to general, and
  end with a catch-all if there is one. A catch-all that owns most of the tree makes almost any edit satisfy the check.

**The check is the `docs-baseline` gate of the delivery gates Action**: `uses: tedeuxx/mhw/actions/delivery-gates@<ref>` with
`gate: docs-baseline`, `base: <ref>` and `body-file: <the pull-request body>`, on every pull request.

- Every capability a change touches changes one of its `docs` by **more than whitespace**. Otherwise the body carries one of these
  at column 0:

  ```
  docs-baseline: none — <reason>
  docs-baseline: in #<N>
  ```

  `none` says that no document needed to change, and why. `in` names the sibling task that carries the update. Inside a code fence
  or an HTML comment, a line declares nothing.
- **A changed path outside every capability fails, and no line waives it**: amend the manifest in the same change.
- **A change cannot pass by loosening its own manifest.** It is judged by the base's manifest too. A manifest that drops a
  capability, a code glob or a document of the base needs the line `docs-baseline: manifest — <reason>`. A new capability needs none.
- **The check is narrow**: a one-word edit passes it, and so does a dishonest `none`. Whether the right document changed in the right
  way is the gate's judgement.

`repository-onboarding` checks a repository against the baseline, or writes the missing files. A project adds documents or criteria
through `baseline_override` in its `project-policy.json`, which only adds.

## Licensing

**Every repository is MIT-licensed**, for reuse without friction. A `LICENSE` file at the root carries the text and
`Copyright (c) <year> <owner>`: the file, not a manifest field, gives it effect. The manifests say the same (`"license": "MIT"` in
`package.json` and `plugin.json`, `info.license` in OpenAPI). Keep the year current, as a range once it spans years. MIT grants no
patent right; where one matters, use Apache-2.0.

# Part II — Architecture Decision Records

An ADR records one architecturally significant decision: the context, the options, the choice and its consequences. A fresh context
cannot remember a decision, so it reads it here.

## When one is owed

Write or amend an ADR when a change crosses a **significance boundary**, any of:

- it touches infrastructure (`iac/`);
- it changes a public contract or schema;
- it alters a decision already recorded;
- it introduces a new dependency or class of tool;
- it sets a cross-cutting pattern that others will follow.

Any other change declares "no ADR". **The lead that holds the decision applies the test at intake and writes the record, in the same
pull request as the change**: `tech-lead` for product and system architecture, `harness-engineer` for the loop and its machinery.
`quality-assurance` checks that a change across a boundary references one.

## Format, library and status

- **MADR**, copied from `docs/adr/template.md`: title, status, context and problem, decision drivers, considered options, decision
  outcome, consequences, links. The rejected options and their trade-offs are half the point.
- **Two kinds of library.** A decision about the method (the loop, the roster, the gates) is recorded where the method is
  maintained, in mhw's `docs/adr/`. A decision about a product is recorded in that product's own `docs/adr/`. The test: does it
  bind this product, or every project that uses the method?
- **Numbers** are zero-padded and sequential in each library; the file is `NNNN-kebab-title.md`.
- **Status:** `proposed → accepted → superseded`, or `rejected`. Only the owner's ratification makes a record `accepted`.
- **Inside a live record, amend by appending and strike in place** (`~~…~~`); never rewrite. This holds for ADRs only: a skill, an
  agent or a brief states the rule in force and nothing else.

## A record earns its place by explaining the current codebase

A whole record about something that no longer exists misleads: a reader infers architecture from it. **A record leaves the library
only by one of these four ways, and never without a trace.** For a reversed decision, choose by the record's **`status` field, never by
its file name**.

1. **Delete it and keep a row in the History table** of the library's `README.md`: the number, what was decided, what replaced it. This
   is the default when the whole subject is gone.
2. **Fold its context into the record that replaced it, before the deletion.** Mandatory when today's decision only makes sense
   against the old one. The new record gets a section `## What this replaced`: what was in place, why it was reversed, and the
   consequence that still shapes the design. Where there is no record to fold into, way 1 applies, and its row is mandatory.
3. **Keep the file** when it is `proposed`, or `accepted` with no instance yet. Neither is a reversed decision.
4. **Absorb it into the document or the code that now governs what it decided**, when the decision is **still in force** and only
   moves. Its reader is still bound by it, so:
   - **No destination, no deletion.** The destination receives the decision as it binds, the rejected options that are still live and
     the consequences still being paid. Leave out superseded narrative: an absorption is not an append.
   - **The History row is mandatory, and its third column begins with a relative link to the destination**, before any section name or
     authority.
   - Every citation of the record moves in the same pull request.

**Write the number bare in the row** (`| 0008 | … |`), and use the placeholder `nnnn` when you write about the citation form: a check
reads a prefixed number as a citation of a live record. Whether the destination really received the decision is a reviewer's judgement;
no check reads it.

## Citations and counts

- **Cite a record by its clause or its heading, word for word, never by a line number.** Check that the content sits under the heading
  you quote.
- **A count or a "complete list" is a claim about a set.** State the criterion that selects the members and give the command that
  returns them, or do not publish the count. Checking the members you named does not check that they are all.

## Before you commit a record

- [ ] One decision for each ADR.
- [ ] The considered options are real: at least the chosen path and the strongest rejected one, each with its trade-off.
- [ ] The consequences include the bad ones.
- [ ] It links to the Issue that drove it, and to each record it supersedes or depends on.
- [ ] It is in the same pull request as the change it justifies.
- [ ] A deletion or an absorption meets every condition above, in this pull request.
