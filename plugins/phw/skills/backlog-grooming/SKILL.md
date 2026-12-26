---
# managed-by: personal-multi-harness-workstation-configuration; source: method/skills/backlog-grooming/SKILL.md; plugin phw; do not edit, re-run the installer
name: "backlog-grooming"
description: "Refine the whole open backlog of the current repository before a sprint: read every open Issue in read-only dispatches, give each one verdict (keep, rewrite, merge, close, type, propose ready, owner action, cross-repository twin), find duplicates, write a dated record, and put the whole proposal to the owner as ONE activation before any write. It then applies his rulings and hands off to sprint-planning; it never creates a milestone. Use when the owner asks to groom, refine or consolidate the backlog."
user-invocable: true
metadata:
  purpose: "give backlog refinement one bounded pass with one confirmation, so consolidation and closing are reviewed together, no acceptance criterion is lost in a merge, and sprint planning starts from a backlog that says what it means"
---

The phw plugin loaded this skill: dispatch an agent that it names as `phw:<name>`.

Refine the whole open backlog of the current repository, then hand off to `/sprint-planning`.

The Scrum Guide calls this activity *Product Backlog refinement*: breaking down and further defining backlog items. This
command is one bounded pass of it before a sprint.

## When to use

- The owner asks to groom, refine or consolidate the backlog, or to plan one sprint that drains it.
- Before `/sprint-planning`, when the open backlog has drifted: duplicates, untyped Issues, stale premises, items only
  the owner can do.

Not for filing new work (`/new-issue`) and not for composing the sprint (`/sprint-planning`). Not for
`content`: a `content` piece is selected one at a time and never drained, so it never enters the sprint.

## The shape: unattended, then ONE confirmation, then the writes

Steps 1 to 5 are the loop's work and write nothing on the tracker. Step 6 is the owner's, once. Steps 7
and 8 run only after he confirms. **No comment, label, edit or close happens before step 6.**

## Steps

### 1 · Read the loop mode and its scope

Read the record of the repository you are in:

```
grep -m1 '^loop-mode: ' docs/loop-mode.md
grep -m1 '^loop-mode-repos: ' docs/loop-mode.md
```

Refuse an unrecognised or missing `loop-mode:` value by name. The backlog this command grooms is the
current repository's. `loop-mode-repos` names the repositories `/sprint-planning` will plan over;
record it for the handoff. Never infer the mode from what a query returns (the `workflow` skill,
*The loop-mode contract*).

### 2 · Enumerate every open Issue, and prove the list complete

```
gh api 'repos/<owner>/<repo>/issues?state=open&per_page=100&page=<page>' --jq '"\(length) on this page", (.[]|select(.pull_request|not)|[.number,([.labels[].name]|join(",")),(.milestone.title//"-"),.updated_at,.title]|@tsv)'
gh api repos/<owner>/<repo> --jq .open_issues_count
gh api 'repos/<owner>/<repo>/pulls?state=open&per_page=100&page=<page>' --jq '"\(length) on this page", .[].number'
```

Read page 1, 2 and so on until a page says fewer than 100.

**The number of Issues listed must equal the second read minus the open pull requests of the third. If it does not, stop
and say so**: grooming a subset while
reading it as complete is the failure this step exists to prevent. Never type a milestone or a label you have not seen into a query.

### 3 · Read them in partitioned read-only dispatches

Bodies and comments are long, so do not read them all in the main session. Split the numbers into
partitions of a size one dispatch can read whole (about 40k characters of body and comments each).
Dispatch one read-only reader per partition, isolated: `harness-engineer` for `loop` and untyped Issues,
`product-lead` for `product` and `content` ones (a `content` Issue still gets its one verdict; it is
only kept out of the sprint). Each reads `gh api repos/<owner>/<repo>/issues/<n>` and
`gh api 'repos/<owner>/<repo>/issues/<n>/comments?per_page=100&page=<page>'`, page by page until one holds fewer than 100, for its partition and returns, per Issue, a summary of at most five lines and exactly one proposed verdict
(below), with its evidence.

**A reader writes nothing.** It returns its summaries; it posts no comment and applies no label.

### 4 · The verdicts, and the seam pass over the summaries

Each Issue gets **exactly one** verdict:

| verdict | what it proposes |
|---|---|
| **keep** | unchanged |
| **rewrite** | a corrected body; the old body is kept verbatim in the record |
| **merge into #M** | the source is folded into the target and closed |
| **close** | with one named closing criterion: superseded, implemented elsewhere, premise no longer holds, or tracking costs more than rediscovering |
| **type** | a proposed routing label (`loop`, `product` or `content`) for an Issue that has none |
| **propose ready** | the description is closed on its lane; it needs `sp:N` before it can be planned |
| **owner action** | only the owner can do it (a credential, an install, an external surface); it stays outside the sprint |
| **cross-repository twin** | a counterpart in another repository; flag it, never consolidate across repositories |

Rules the verdicts obey:

- **"Premise no longer holds" needs a measured command and its output.** Without one, the verdict is
  **keep**, with a note to re-verify. A stale-looking item may still be true.
- **An Issue the owner opened is never closed on a reader's opinion alone.** Every closing comment names its
  criterion and its evidence. A delivered Issue is closed by `post-merge`; any other close is proposed to the
  owner, and nothing closes before his confirmation in step 6.
- **`content` Issues are never proposed for the sprint.** Untyped Issues get a proposed type; typing
  is applied only after his confirmation.

Then run **one seam pass over the summaries**, in the main session or one more dispatch: find Issues
that claim the same behaviour, overlap at their edges, or depend on each other in prose (`Blocked by`,
`after #N`). Overlap becomes a **merge** proposal; a dependency is recorded so `/sprint-planning` can
order it. The pass reads summaries, not bodies, so its cost stays bounded.

### 5 · Write the record

Write `docs/backlog-grooming/<YYYY-MM-DD>.md`, in English, on a branch, before the activation:

- the enumeration count and the command that produced it;
- one row per Issue: number, title, verdict, criterion and evidence;
- **for every Issue a verdict would touch (rewrite, merge source and target, close, type), its current
  body and its acceptance-criteria lines, verbatim**, so nothing the verdict removes is lost;
- the dependencies the seam pass found, the owner actions and the twins;
- an empty *Ruling* section, filled in step 6.

Also give the owner a short executive summary in his language (the owner overlay), linking the record.
The record is the depth; the summary is what he reads.

### 6 · ONE owner activation, before any write

This is a decision, so it follows the escalation rules in force (the common brief's **Escalating to the
owner**, the owner overlay, and the `escalation` skill's *How to ask the owner*). One picker, the
counts in the stem (for example *N keep, N merge, N close, N type, N ready, N owner action*), the record
linked, and three options:

| option | what happens |
|---|---|
| **confirm** | step 7 applies every verdict in the record |
| **confirm with changes** | he names what moves; apply his changes to the record, then step 7 applies the result. No second activation |
| **discard** | nothing is written on the tracker; the record stays as the reading, marked discarded |

If he asks a question instead, answer it and wait; a question, silence or elapsed time is not a
confirmation. Record his ruling **verbatim** in the record's *Ruling* section, with the date.

### 7 · Apply, only after confirmation

Every body goes from a file, with `-F body=@<path>` (the `shell` skill). A comment is
`gh api repos/<owner>/<repo>/issues/<n>/comments -X POST -F body=@<path>`, and a close is
`gh api repos/<owner>/<repo>/issues/<n> -X PATCH -f state=closed -f state_reason=<completed, not_planned or duplicate>`.

1. **Merges.** Add a `## Consolidated from #N` section to the target carrying the source's acceptance
   criteria verbatim, after dropping the target's footer as in item 3. **Before closing the source, check every one of its acceptance-criteria lines is
   in the target**: for each line, read the target with
   `gh api repos/<owner>/<repo>/issues/<M> --jq .body`, `Write` it to a scratch file, then run
   `grep -F -- '<line>' <file>`. The `--` is required: a checkbox line starts with `- [ ]`, and without
   it grep reads the line as an option and exits 2. Any miss, or any exit other than 0, stops that
   merge. Then close the source naming the target.
2. **Closes**, each with its criterion and its evidence in the closing comment.
3. **Rewrites** with `gh api repos/<owner>/<repo>/issues/<n> -X PATCH -F body=@<path>`, the old body already in the record. Drop the
   footer a Claude Code cloud session's `gh` appended to the old body (a line `---` directly followed by
   `_Generated by [Claude Code](https://claude.ai/code)_`) before writing the new one: `gh`
   can add one back at the end, and a copied footer would end up in the middle of the body.
4. **Labels**: the confirmed routing types, and `ready` on the `loop` items he confirmed ready (on
   `loop`, `ready` is his decision and the main session applies it).
5. **Estimates.** Each newly ready `loop` item gets `sp:N`: isolated `harness-engineer` and
   `quality-assurance` dispatches, the median applied (`planning-poker`;
   `/planning-poker`). Other lanes use their own estimator sets.
6. **Comment on each Issue whose act was applied**, last, quoting his ruling and linking the record by
   a commit permalink (`https://github.com/<owner>/<repo>/blob/<commit SHA>/docs/backlog-grooming/<date>.md`,
   the SHA of a pushed commit carrying the filled *Ruling*), never by branch, which breaks when the
   branch is deleted. An act that stopped (a merge whose check missed) gets a comment saying it stopped
   and why, not one saying it was applied.

Open the record's pull request with its *Ruling* filled. It goes through the normal review route.

### 8 · Hand off to sprint-planning

Say the handoff in one line the owner can answer: run sprint planning for `<iteration title>` over the
repositories in `loop-mode-repos`. He asks for it in words; `/sprint-planning` is not a name he types.
**This command creates no milestone and admits nothing to one**; composing the sprint is that rite's,
confirmed by the owner there.

## What this command never does

- It writes nothing on the tracker before the owner's confirmation in step 6.
- It never creates, edits or closes a milestone, and never admits an Issue to one.
- It never consolidates across repositories, and never puts a `content` Issue in a sprint.
- It never closes an Issue on "premise no longer holds" without a measured command and its output.
- It never opens a new Issue: findings the owner wants tracked he names, and they are filed by
  `/new-issue`.
- It never merges a pull request, publishes, releases or installs anything, and never adds a hook.

## What nothing enforces

All of it is an instruction. No hook or check observes the activation, the order of the writes, or the
criteria grep. The record's verbatim copies make a lost criterion recoverable; they do not prevent one.
