---
# managed-by: personal-multi-harness-workstation-configuration; source: method/skills/sprint-planning/SKILL.md; plugin phw; do not edit, re-run the installer
name: "sprint-planning"
description: "Assemble everything that could enter the next iteration — the eligible open work, and what the closing rites filed — have it ranked by a context that did not run the session, compose the iteration, and put the WHOLE composition to the owner as ONE activation he confirms or changes. Use when an iteration is about to open, or when the drain hands off at its terminal condition. It assembles, ranks and proposes; it never places. It takes the title of the iteration being composed, named in the request."
user-invocable: false
metadata:
  purpose: "give iteration composition an object, so the pool the owner rules on is assembled and ranked by a fresh context rather than remembered by the session that produced it, and so what the closing rites filed reaches a moment where the owner can rule on it"
---

The phw plugin loaded this skill: dispatch an agent that it names as `phw:<name>`.

> **The owner does not type this skill's name**: `/sprint-planning` does nothing. He asks for the rite in his own words, or `/autonomy`
> reaches it, or the model loads it. The steps are the same on every route.

Run the planning rite for the iteration the owner named in his request. If he named none, ask him for its title before step 1.

**The rite assembles, ranks and composes on its own, and puts the result to him once.** After he confirms, it creates the iteration and
places the items, with no other question. **Never run step 4 without his confirmation: nothing would stop you.**

**The iteration is this rite's product.** A planning that ends without a milestone has not finished. The one exception is the owner
admitting nothing: an empty composition creates no milestone.

## The trigger

- **The drain's handoff**, after `/sprint-retrospective`, whose Issues this rite reads.
- **The owner asks for it.**

Nothing fires it.

## Step 0 — read the loop mode, in every repository its record names

```
grep -m1 '^loop-mode-repos: ' docs/loop-mode.md
grep -m1 '^loop-mode: ' docs/loop-mode.md
grep -m1 '^loop-mode: ' ../<sibling-repo>/docs/loop-mode.md   # only for a sibling that loop-mode-repos names
```

- **The rite covers the repositories on the `loop-mode-repos:` line, and no others.** A missing or empty line is refused by name.
- **Never infer the mode from what a query returns.** A missing or unrecognised value is refused by name, with no default.
- **When two records disagree, stop**, and say which repository says what.

**If this planning changes the mode, change it in every one of those repositories in the same batch**: `loop-mode:`,
`loop-mode-since:`, and the prose in each record that the new value makes false. Date `loop-mode-since` to the day the decision lands. Use
an earlier date only for a mode that had lapsed unrecorded: then use the earliest date that can be shown.

## Step 1 — assemble the pool

**Never type a milestone title into a query**: a title that matches nothing returns empty and exits 0, like a drained pool. For each
repository named on the `loop-mode-repos:` line step 0 read:

```
gh api repos/<owner>/<repo>/issues -X GET -f state=open -f milestone=none -f per_page=100 -f page=<page> --jq '"\(length) on this page", (.[] | select(.pull_request | not) | [.number, .updated_at, ([.labels[].name] | join(",")), .title] | @tsv)'
```

Read page 1, 2 and so on until a page says fewer than 100.

| class | predicate | what to do |
|---|---|---|
| **eligible** | (`product` or `loop`) and `ready` | composable now |
| **awaiting the owner** | (`product` or `loop`) and no `ready` | show it; do not rank it |
| **not drained** | `content` | he selects it one piece at a time; present it only if he asks |

**`blocked` takes an item out of the pool.**

### What the closing rites filed

**The Issues that `sprint-review` and `sprint-retrospective` filed are in the pool, as awaiting the owner**: no `ready`, no milestone
(`sprint-coordination`, *What a closing rite files*). That filing by agreement is the one exception to who opens work. The `Result of` lines of
the milestone that closed name them. **A missing result line is a finding about the handoff.**

### Candidate rules from the funnel reports

**The content lane is project-level.** `content-writer`, `content-reviewer`, `published-voice`, `content-publishing`,
`positioning-sync` and `funnel-review` are not shipped by the method. A project that carries the lane keeps them in
its own `.claude/agents/` and `.claude/skills/`. **A project carries the content lane when those directories hold
these files.** Where the project carries no content lane, none of them exists: do not dispatch or load one, and say
so.

Without the lane, write *"funnel candidates: none — the project carries no content lane"* and go on. With it:

```
grep -nE '^(Candidate rule|Evidence|Ruled):' docs/funnel-review/*.md
```

**A candidate is open when no `Ruled:` line other than `held` follows its `Evidence:` lines**, whichever period it came from. Open ones
enter the activation as a count, and the default is that none is adopted. A candidate he names is filed with no milestone: it can enter the
next planning, not this one. After his answer, write one line under each, in the pull request
of step 5:

| his answer | the line | what follows |
|---|---|---|
| he adopts it | `Ruled: adopted <date> at /sprint-planning <iteration>` | file it as an Issue, with no milestone |
| he holds it | `Ruled: held <date> at /sprint-planning <iteration>` | it is counted again at the next planning |
| he does not name it | `Ruled: not adopted <date> at /sprint-planning <iteration>` | it is closed |

When there is none, write *"funnel candidates: 0 — no report in docs/funnel-review/ carries one"*.

## Step 2 — `product-lead` ranks

**Dispatch `product-lead` exactly once, to rank. It is the rite's only dispatch.** You ran the session, so you are the one least able to
see the bias in your own order.

- **Give it** the repositories, the iteration title, the Issues the closing rites filed and the funnel candidates. Do not hand it the pool:
  **it runs step 1's query itself, read-only, and derives the three classes.** If its pool differs from yours, write the difference in
  *What could not be assembled*.
- **It returns** the ranked eligible pool and its process findings, in its `SELECTION-RECORD` shape, without the `### Selection` block:
  at planning nothing is selected to act. The record goes in the planning artifact only, never in `docs/selection/`.
- **It ranks as `work-selection`, *How you order*, says**: `loop` before `product`, and inside a type by worth, each place with its
  reason and price marked `judgement`. The order of record, the milestone's description, does not exist yet. When you
  re-plan an iteration that has one, that description applies as usual.

## Step 3 — compose, then ask once

### 3a · compose

Write the ordered list of what the iteration would hold, and the list of what it would leave out. Apply the pool's predicates, the
order that `product-lead` returned. **Do not reorder it yourself.** For every item of the pool, in or out, the artifact says which predicate, rule,
judgement or tiebreak put it there.

### 3b · activate

**One question about the whole composition, never a walk through the items.** The form is the `escalation` skill's *How to ask the owner*. This
is a rite's own confirmation, not an escalation. Say how many items go in, the split between `loop` and `product`, how many stay out, how
many funnel candidates wait and, in `scrum`, the due date. Name the Issues that the closing rites filed: **he may name those that become
`ready`**. Each one he names gets the label, with his words on the Issue, and joins the end of the composition; naming them as he
confirms is `confirm`, not `change`. Offer:

| option | what the rite does |
|---|---|
| **confirm** | step 4 runs on this composition |
| **change** | he names what moves, or which candidates to file; recompose |
| **defer or drop an item** | record it, and recompose without it. **Drop means withhold, never close** |
| **stop** | record the composition and his answer; create no milestone |

Where the owner overlay sets an exact number of options, fold *defer or drop* into *change*. When he says that an item needs a decision
first, that is a change: record the question on the Issue, apply `blocked`, and recompose without it.

### 3c · at most two activations

A change recomposes and asks once more, and that second question is **confirm or stop**. If the second composition is still wrong, stop and
record it: the pool or the rules are at fault, and another round does not mend them.

**The rite does not estimate.**

## Step 4 — create the iteration, then admit the items

**Before this step, write and commit the pool, the ranking, the composition and the activation log** (step 5), because the writes
below are live even if that pull request never merges. If nothing was admitted, skip this step, and say so in the artifact with the pool he
ruled out.

### 4a · create the milestone, in each repository that has admitted items

`Write` the ordered body to a scratchpad file. **It never travels as a shell argument**: the shell would run what a public Issue title carries.
`github-milestones`, *Create,
read and close*, has the calls: list the titles, then create. If the title is already there, stop and say so.

- **In `scrum`, pass the due date: seven days after the planning day (UTC)**, unless the owner names another, and the same in every repository of
  the sprint. Read the milestone back: its `due_on` must show that date (`github-milestones`, *The due date*). In `kanban`, set none.
- **Type the same title in every repository**: the title is all that joins the milestones of one iteration.
- **If the new milestone's JSON is not printed, there is no milestone. Stop: do not enter 4b**, and record the failure.

Where you update a milestone that exists, follow *Update a description* there, and give the prior text in your report.

### 4b · admit each item, one call for each

```
gh api repos/<owner>/<repo>/issues/<n> -X PATCH -F milestone=<number>
```

**None of these calls asks him anything.** His confirmation in step 3 is the only control over them.

## Step 5 — the artifact

Write `docs/planning/<iteration>.md` on a branch of its own. It goes through a pull request like any other change.

```
# <iteration> — planning

commit: <the SHA of the repo state the pool was assembled from>
assembled: <YYYY-MM-DD>  ·  repositories: <all, named>

## The pool as assembled
eligible: <n> · awaiting the owner: <n> · content (not drained): <n>
filed by the closing rites: <n> (<#n>), and <#n> that he made `ready`
funnel candidates open in docs/funnel-review/: <n> — each ruled in the activation log below (where the project carries a content lane)

## The ranking as returned
<product-lead's ranked list, word for word, and its process findings>

## The composition as proposed
| # | item | in/out | the predicate, rule, judgement or tiebreak that decided it |

## The activation log
<each activation, at most two: what was put to him, and his answer>

## The composition as confirmed
<the ordered body, as written in the milestone's description, or why it could not be>

## Worklog snapshot
<the path to docs/planning/<iteration>.worklog.json>

## Estimation pendency this leaves
<the admitted items with no sp:N>

## What could not be assembled
<what the queries could not see>
```

**The snapshot, `docs/planning/<iteration>.worklog.json`**, is written only after the composition is confirmed: repository and milestone
numbers, the Issues that count, the unit, each committed estimate and where it came from, the time zone and the boundaries. A boundary the
owner did not set is `null`, never inferred. Whoever acts on an item records its events with the `worklog` skill.

### Step 5a — record the run in the milestone

Once `docs/planning/<iteration>.md` is committed and pushed, write this rite's line in the milestone of step 4a: `github-milestones`, *Rites ran*,
with `sprint-planning` as the rite, today's UTC date, and the report's link at its commit. **If the update fails, say so to the owner**: until the line
is there, the rite reads as not run.

## Step 6 — say what the drain will not work

In `scrum`, `/autonomy on` does not enter while a verdict on a sprint item waits for the owner; otherwise it has the agents estimate first, then
skips and names each item that is `blocked` or lacks `ready` or `sp:N`. In
`kanban`, it does not enter while an item of the iteration lacks `sp:N`, or a `loop` item lacks `ready`. List the admitted items with no
`sp:N`, one line each, and dispatch nothing: the estimation is the next act.

**After the closing rites, close the iteration's milestone** with the calls of `github-milestones`. Do not hand that to the owner.

## What this rite does NOT do

- **It places nothing that he has not confirmed**, and it does not estimate.
- **It opens no work of its own.** A candidate becomes an Issue only when he says so. What the closing rites filed by agreement gets
  `ready` only when he names it.
- **It does not judge the work.** That is the gate's. Whether an order serves his objective is `product-lead`'s.

## What nothing enforces, said before any green is read

No layer sees that the rite ran correctly, that the ranking was dispatched, or that he was asked at most twice. The activation log is
written by the one who would have broken the bound.

It also cannot see:

- **a repository that nobody named**, or a milestone under a near-miss title;
- **an open item that still carries the last iteration's milestone**: step 1 reads only items with none. To list them, use step 1's
  query with `milestone=*`. The owner takes one out with `-X PATCH -F milestone=null` on the Issue;
- **an Issue with none of the labels `product`, `loop` or `content`**: it falls in no class. Read the labels that step 1 prints, and name any
  such Issue in *What could not be assembled*.
