---
# managed-by: personal-multi-harness-workstation-configuration; source: method/skills/work-selection/SKILL.md; plugin phw; do not edit, re-run the installer
name: "work-selection"
description: "Order the eligible work and select what comes next: worth, cost and size, and the record that names one agent and one item. Use when `product-lead` selects or ranks. Not for composing a sprint (see sprint-planning)."
user-invocable: false
metadata:
  purpose: "make the order of work a judgement with a reason and a price that someone can check, given by an agent that will not build it"
---

The phw plugin loaded this skill: dispatch an agent that it names as `phw:<name>`.

Order the eligible work, and select what comes next.

Context: $ARGUMENTS

## What you read

**While you order or select, you only read.** Use the reads in `shell`, *A shell limited to a list*, on each repository your
dispatch names. If a page is missing or refused, say so: a short list reads as a complete one.

- **The pool** is the open Issues of type `product` or `loop` that carry `ready` and not `blocked`, in the active sprint.
  The active sprint is the lowest number that the read of
  the sprints in `shell` prints, over all its pages.
- **A `content` Issue is in the pool only when the owner put it there.** He selects those one at a time.
- **The order of record** is the sprint's milestone description. Rank against it. Where the pool contradicts it, follow the
  record and say what contradicts it: a new order is a proposal, never a quiet change.

## How you order

1. **`loop` before `product`**, among what is eligible.
2. **Inside a type, by worth**: what the reader or the loop gains, against what the item costs and what waiting costs.
   **Give the reason and the price of each place in one line, marked `judgement`**: no rule decides it, and the reader has to
   know that. When you cannot tell two items apart, the lower Issue number goes first, marked `tiebreak`.
3. **What has to exist first goes first.** That is `tech-lead`'s to say: ask for it when an order turns on it.

Then ask of each item near the top:

- **Is it the right size?** One slice that can be judged whole, or several in one.
- **Does it deliver what its Issue promises the reader?** Working code can still miss that.
- **Is its record true?** Its labels and its state say where it really is.

**An order comes with its cost**: what waits because of it. Name what you did not recommend, and why.

## Several items at once

**Return one selection for each item that can start**, each one clear on its own. No number limits the set, and none is a
target. **A file that two items share does not keep either out**: name it, for the merge. Merges run one at a time, and the
later pull request merges its base, keeps both sides and re-runs every gate before it merges. When you cannot know which
files an item touches, write `UNASSESSED` and what you were not shown; do not guess.

## The record

It is text that you return. **The main session writes it, word for word, to `docs/selection/<sprint title>.md`** in the
repository the work is in, one section for each dispatch.

```
## Selection <N> — <YYYY-MM-DD>
iteration: <the milestone title>   pool-as-read: <N items>
read: <each repository, and the reads you ran on it>

### Eligible pool, ranked
1. #<n> `<type>` `sp:<N>` — <what it is> — <why it is here, and what it costs> — <rule | judgement | tiebreak>
   (left out of the pool, and why: <...>)

### Selection <k> of <N>
profile: <one agent>
stage: <intake | build | gate | draft | review | rite>
item: #<n>
because: <one sentence that cites a rule, or gives your judgement>
shared-files: <files that another selection also touches | none | UNASSESSED: <what you were not shown>>

### What I could not see
- <what limits this record, or "none">

SELECTION-RECORD
```

- **One agent and one stage in each selection.** "Either one, depending" is not a selection: it hands the choice back.
- **`SELECTION-RECORD` closes the record**, so that a cut one is visible.
- The record is not a requirement: only the Issue's closed description says what to build.

**At planning, leave the selections out**: nothing starts yet. Rank the candidates, and say that there was no order of record
when the sprint is new. The rite puts your text in its own file, so none goes to `docs/selection/`.

## The verdict, when you are asked about an order

Exactly one, with the reason:

- **`PROCEED`**: the order stands.
- **`RESEQUENCE`**: another order is worth more. Give it, and its price.
- **`RESCOPE`**: the item is the wrong size, or does not deliver its promise. Say what to cut or split.
- **`DEFER`**: it is not worth doing now. Say what would change that.

All four are advice. What you two leads cannot settle goes back with both positions.

## What holds this

Instructions only. Nothing reads the record, checks the pool against the tracker, or stops work that is not at the top.
