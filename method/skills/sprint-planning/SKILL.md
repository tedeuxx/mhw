---
name: "sprint-planning"
description: "Assemble everything that could enter the next iteration — the eligible open work plus the proposals the closing rites produced — have it ranked by a context that did not run the session, compose the iteration from that ranking against the ratified rules, and put the WHOLE composition to the owner as ONE activation he confirms or changes. Use when an iteration is about to open, or when the drain hands off at its terminal condition. It assembles, ranks and proposes; it never places. It takes the title of the iteration being composed, named in the request."
user-invocable: false
purpose: "give iteration composition an object, so the pool the owner rules on is assembled and ranked by a fresh context rather than remembered by the session that produced it, and so the retrospective's proposals reach a moment where they can be ruled on at all"
---

> **The owner does not type this skill's name**: `/sprint-planning` does nothing. He asks for the rite in his own words, or `/autonomy`
> reaches it, or the model loads it. The steps are the same on every route.

Run the planning rite for the iteration the owner named in his request. If he named none, ask him for its title before step 1.

**The rite assembles, ranks and composes on its own, and puts the result to him once.** After he confirms, it creates the iteration and
places the items, with no other question. **Never run step 4 without his confirmation: nothing would stop you.**

**The iteration is this rite's product.** A planning that ends without a milestone has not finished. The one exception is the owner
admitting nothing: an empty composition creates no milestone.

## The trigger

- **The drain's handoff**, after `/sprint-retrospective`, whose proposals this rite reads.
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
gh api 'repos/<owner>/<repo>/issues?state=open&milestone=none&per_page=100' --paginate \
  --jq '.[]|select(.pull_request|not)|{n:.number,t:.title,l:[.labels[].name],u:.updated_at}'
```

| class | predicate | what to do |
|---|---|---|
| **eligible** | (`product` or `loop`) and `ready` | composable now |
| **awaiting the owner** | (`product` or `loop`) and no `ready` | show it; do not rank it |
| **not drained** | `content` | he selects it one piece at a time; present it only if he asks |

**`blocked` takes an item out of the pool.**

### The proposals of the closing rites

- **The retrospective.** `ls -d docs/retrospective/*/`, select the directory from what comes back, and read every `## Finding` in it.
- **The sweep report** that `/sprint-review` wrote. Read its judgement half only: the owner acts on the mechanical half directly.
- **A missing directory or report, or one with no finding, is a finding about the handoff.** Name the path you read.

Each one is a **candidate**, not an item: it has no Issue, no `ready` and no estimate. **Candidates enter the one activation of step 3
as a count, and the default is that none becomes an Issue.** The detail is in the artifact. When he names one, file it with no milestone
and with the column-0 line `rite-output: /sprint-planning <iteration>` in its body. It can enter the next planning, not this one.

### Candidate rules from the funnel reports

**The content lane is project-level.** `content-writer`, `content-reviewer`, `published-voice`,
`content-publishing`, `positioning-sync` and `funnel-review` are not shipped by the method. A project that
carries the lane renders them from its own `.mhw/method/` with `mhw install --project=<dir>`. **A project
carries the content lane when its own `.mhw/method/` carries these files**; a user-level copy still `HELD`
from an older install does not count. Where the project carries no content lane, none of them exists: do
not dispatch or load one, and say so.

Without the lane, write *"funnel candidates: none — the project carries no content lane"* and go on. With it:

```
grep -nE '^(Candidate rule|Evidence|Ruled):' docs/funnel-review/*.md
```

**A candidate is open when no `Ruled:` line other than `held` follows its `Evidence:` lines**, whichever period it came from. Open ones
enter the activation as a count, and the default is that none is adopted. After his answer, write one line under each, in the pull request
of step 5:

| his answer | the line | what follows |
|---|---|---|
| he adopts it | `Ruled: adopted <date> at /sprint-planning <iteration>` | file it as an Issue, like a finding he names |
| he holds it | `Ruled: held <date> at /sprint-planning <iteration>` | it is counted again at the next planning |
| he does not name it | `Ruled: not adopted <date> at /sprint-planning <iteration>` | it is closed |

When there is none, write *"funnel candidates: 0 — no report in docs/funnel-review/ carries one"*.

## Step 2 — `product-lead` ranks

**Dispatch `product-lead` exactly once, to rank. It is the rite's only dispatch.** You ran the session, so you are the one least able to
see the bias in your own order.

- **Give it** the repositories, the iteration title and the candidates. Do not hand it the pool:
  **it runs step 1's query itself, read-only, and derives the three classes.** If its pool differs from yours, write the difference in
  *What could not be assembled*.
- **It returns** the ranked eligible pool and its process findings, in its `SELECTION-RECORD` shape, without the `### Selection` block:
  at planning nothing is selected to act. The record goes in the planning artifact only, never in `docs/selection/`.
- **It ranks by the ratified rules alone**, because the order of record, the milestone's description, does not exist yet. When you
  re-plan an iteration that has one, that description applies as usual.

**The ratified rule orders between classes: `loop` before `product`.** None orders within a class. There, the sequence is the Issue number,
ascending, and it is a **declared tiebreak**, not a judgement of worth. Say so in the record.

## Step 3 — compose, then ask once

### 3a · compose

Write the ordered list of what the iteration would hold, and the list of what it would leave out. Apply the pool's predicates, the
ratified rule and the tiebreak. **Invent no other rule.** For every item of the pool, in or out, the artifact says which predicate or rule put
it there, or `tiebreak only`.

### 3b · activate

**One question about the whole composition, never a walk through the items.** The form is the `workflow` skill's *How to ask the owner*. This
is a rite's own confirmation, not an escalation. Say how many items go in, the split between `loop` and `product`, how many stay out, how
many candidates wait, and offer:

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
List the titles first:

```
gh api repos/<owner>/<repo>/milestones -X GET -f state=all -f per_page=100 --paginate --jq '.[].title'
gh api repos/<owner>/<repo>/milestones -X POST -f title=<iteration> -F description=@<path>
```

- **If the title is already there, do not create a second one.** Stop and say so.
- **Type the same title in every repository**: the title is all that joins the milestones of one iteration.
- **Spell every call with the endpoint first and the method after it.** The other order is refused.
- **If the new milestone's JSON is not printed, there is no milestone. Stop: do not enter 4b**, and record the failure.

**Where you update a milestone that exists**, use the **expect-before-update guard**, by hand, because nothing compares the texts for you:

1. Keep the description you composed against, word for word:
   `gh api repos/<owner>/<repo>/milestones/<number> --jq .description`.
2. Leave out of the new body the footer that a cloud session appends: `---` and then
   `_Generated by [Claude Code](https://claude.ai/code)_`.
3. Read the description again just before you write. **If it changed in any way, do not write**: show both texts, and compose again.
4. `gh api repos/<owner>/<repo>/milestones/<number> -X PATCH -F description=@<path>`, and give the prior text in your report. A write that
   lands between your read and yours is still lost: this is not a lock.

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
proposals read from docs/retrospective/<previous>/: <n findings across <n> files>
funnel candidates open in docs/funnel-review/: <n> — each ruled in the activation log below (where the project carries a content lane)

## The ranking as returned
<product-lead's ranked list, word for word, and its process findings>

## The composition as proposed
| # | item | in/out | the predicate or rule that decided it, or `tiebreak only` |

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

Once `docs/planning/<iteration>.md` is committed and pushed, write this rite's line in the milestone of step 4a. Session-start check 3 of
`workflow` reads it as the proof that the rite ran. The section is `## Rites ran`, with one line for each rite,
`- sprint-planning <YYYY-MM-DD> <report link>`; a second run replaces its line. Use today's UTC date, and link the report at its commit
(`https://github.com/<owner>/<repo>/blob/<commit>/<path>`). Compose the new description:

```
# rite-record: sprint-planning
gh api repos/<owner>/<repo>/milestones/<number> | jq -rs --arg rite sprint-planning --arg date <date> --arg link <report-link> '
def footer: "_Generated by [Claude Code](https://claude.ai/code)_";
def unfooter: . as $a | [range(length) as $i | select((($a[$i] == "---" and $a[$i + 1] == footer)
  or ($i > 0 and $a[$i] == footer and $a[$i - 1] == "---")) | not) | $a[$i]];
def lines: (.description // "") | gsub("\r"; "") | split("\n") | unfooter | until(length == 0 or .[-1] != ""; .[:-1]);
def section_end: (map(test("^## ")) | index(true)) // length;
if length != 1 or (.[0] | type != "object" or (has("number") | not))
then error("rite record: the milestone read failed") else .[0] end
| if ($rite | test("^(sprint-review|funnel-review|sprint-retrospective|sprint-planning)$") | not)
  or ($date | test("^[0-9]{4}-[0-9]{2}-[0-9]{2}$") | not)
  or ($link | test("^https://[^[:space:]]+$") | not)
then error("rite record: a bad rite name, date or report link") else . end
| lines as $ls
| ("- " + $rite + " " + $date + " " + $link) as $row
| ($ls | index("## Rites ran")) as $h
| if $h == null then
    (if ($ls | length) == 0 then [] else $ls + [""] end) + ["## Rites ran", $row]
  else
    ($ls[$h + 1:] | section_end) as $n
    | $ls[:$h + 1]
      + [$ls[$h + 1:$h + 1 + $n][] | select(. != "" and (startswith("- " + $rite + " ") | not))]
      + [$row]
      + (if $n < ($ls | length) - $h - 1 then [""] + $ls[$h + 1 + $n:] else [] end)
  end
| join("\n")'
```

It keeps the rest and drops the cloud session's footer. On a failed read, a bad date or a bad link it prints nothing and exits non-zero.
`Write` the text to a file, and update under the guard of step 4a. **If the update fails, say so to the owner**: until the line is there, the
rite reads as not run.

## Step 6 — say what the drain will refuse on

`/autonomy on` does not enter while an item of the iteration lacks `sp:N`, or a `loop` item lacks `ready`. List the admitted items with no
`sp:N`, one line each, and dispatch nothing: the estimation is the next act.

**After the closing rites, close the iteration's milestone** when `gh api repos/<owner>/<repo>/milestones/<number>` reads `open`, with
`-X PATCH -f state=closed` on the same endpoint. Do not hand that to the owner.

## What this rite does NOT do

- **It places nothing that he has not confirmed**, and it does not estimate.
- **It opens no work of its own.** A proposal becomes an Issue only when he says so.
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
