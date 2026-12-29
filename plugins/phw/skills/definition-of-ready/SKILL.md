---
# managed-by: personal-multi-harness-workstation-configuration; source: method/skills/definition-of-ready/SKILL.md; plugin phw; do not edit, re-run the installer
name: "definition-of-ready"
description: "Set the bar a work item must clear before a builder can pick it up, generically and for THIS loop — what `ready` asserts and which of its criteria anything actually checks. Use when writing acceptance criteria, running intake, sizing a backlog, or diagnosing why in-progress work stalls on undecided scope. Not for what \"done\" means at delivery (see definition-of-done), or the state machine of who acts at each transition (see workflow)."
user-invocable: false
metadata:
  purpose: "set the bar a work item clears before a builder picks it up, so the gate at the other end has something external to itself to measure against"
---

# Definition of Ready

The bar a work item clears before anyone builds it, in any `<project>`, and this loop's own list. `definition-of-done` is the other end. Neither
replaces the other: a strong Definition of Done cannot repair an item that was ambiguous when its builder started.

Context: $ARGUMENTS

## What ready means

**A builder never has to make a product or architecture call in the middle of a build.** An item is ready when someone who did not write it, and will not
build it, can read it and know what to build, what acceptable looks like from the outside, and where the item stops against its neighbours. If
one of the three needs a conversation, it is not ready.

## The checklist follows the project's surfaces

Each item on the list removes ambiguity from one surface. **An item that names a surface the project does not have is not a higher bar: it can never be
met**, and it teaches people to tick it unread. So first ask which surfaces exist.

| Project | What ready needs |
|---|---|
| a product with screens | the user story, a navigable prototype of the screens, the documentation of every external API it integrates with, acceptance criteria, an estimate |
| a service with no screen | the same without the prototype; the criteria state the request and response, or the event contract |
| a command line tool, a library, a set of skills | a clear statement of the mechanism or convention, criteria stated as an artifact one can observe or a check that passes, an estimate where size matters |

## The seam between two items

**An item that looks ready and is not usually has undefined edges.** Its centre is clear; where it starts and stops is not. The common case is one
behaviour split over two Issues, half claimed by both or by neither, and found in the middle of the second build.

**Before you mark two related Issues ready, read them against each other**: if both are built exactly as written, does any behaviour belong to both, or to
neither? No check of a single Issue can see this. Read again when a related Issue is filed later.

## Ready and the estimate

An item can only be sized when its scope is clear, so **an item the estimators cannot agree on is usually not ready**. Send it back to its
description; do not add estimation rounds. How to estimate is `planning-poker`.

## This loop's list

**`ready` says that the description is closed on the item's lane.** An item without it is not built. Who acts at each step, and what records it, is
in `workflow`. A slice whose Issue lacks the label fails *Traceability* (`definition-of-done`). Where the repository posts `review/issue`,
that status reads the label, not this list:

- **A clear statement of what is added or changed.** Not "improve X".
- **Acceptance criteria**, each stated as an artifact one can observe or a check that passes.
- **The seam read** against the neighbouring Issues.
- **An estimate**, as one `sp:N` label.
- **An `invocable:` line**: what a reader will be able to type or open, or `none`, which is a real and common answer.
- **On a `loop` Issue, a `native:` line**: the native feature of the agent harness that covers the need, with its source and its evidence level, or why
  none does. `new-issue` says how to write it.

**Nothing enforces this list.** No hook stops a build. With phw's plugin, in a repository that its `docs/loop-mode.md` names on
`loop-mode-repos:`, a push whose commits name no open `ready` Issue is stopped: that checks the label, never the list. In `scrum`, `/autonomy on` has the agents estimate first, then skips an
item with no `ready` or still no `sp:N`; in `kanban` it refuses to enter while one is in the iteration, and `workflow`'s end-of-turn checks report an Issue closed with an unmet `invocable:` line: both are steps a session follows. Whether the description is
really closed, whether the criteria can be observed and whether the seam was read are checked by nobody, so say that you checked them.
