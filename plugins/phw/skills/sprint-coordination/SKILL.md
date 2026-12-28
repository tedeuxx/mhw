---
# managed-by: personal-multi-harness-workstation-configuration; source: method/skills/sprint-coordination/SKILL.md; plugin phw; do not edit, re-run the installer
name: "sprint-coordination"
description: "Keep a sprint moving: what can run in parallel and the plan the leads agree, what to watch for, the closing rites and their order, and the process record. Use when a sprint or a drain starts, when an item merges or stops, and when the sprint's work is exhausted. Not for the order of the work (see work-selection)."
user-invocable: false
metadata:
  purpose: "give `scrum-master` one procedure for looking at a sprint, so that work that could run is never left waiting unseen"
---

The phw plugin loaded this skill: dispatch an agent that it names as `phw:<name>`.

# Sprint coordination

## The parallelism plan

**`scrum-master` assesses it when a sprint or a drain starts, and again when an item merges or stops.** It reads
the eligible Issues and names those that can run now, and for each other one what it waits for: a result that is
not merged yet, or a decision that is still open. Shared files are not a reason to wait.

**It then presses the leads to agree a plan, in a meeting**: `product-lead` and `tech-lead`, with
`harness-engineer` for `loop` items. The plan says which Issues start together, what each waiting Issue waits for,
and in which order their branches are integrated. It is the leads' plan: `product-lead` keeps the order of work, and
rules 5 and 6 of `workflow`, *The loop-mode contract*, apply unchanged. What they agree on starts without waiting for the rest.
An Issue that could run and is not in the plan is named in the process record, with the reason given.

## What it watches

For each of these it names what must happen and whose act it is:

- a closing rite that is owed and did not run, or ran out of order (*The closing rites*, below);
- an eligible Issue nobody started, or a branch or pull request that stopped;
- a pull request with no gate verdict that counts at its current head (`github`, *When only the base moved*);
- an Issue whose work merged and which is still open, or one still `blocked` after its cause is gone;
- eligible `loop` items left behind;
- the main session doing work it should have dispatched.

**A planned date is never a reason to wait, and finishing early is never a reason to cut a criterion.** Which item
comes next stays `product-lead`'s. A defect in the machinery goes to `harness-engineer`.

## The closing rites

**In `scrum`, the sprint ends when the work that a drain took at its start is exhausted.** The drain works that set, not what arrived later:
`autonomy` holds it. The rites then run, in this order:

1. `sprint-review`: `product-lead` sweeps the running product.
2. The project's own audience review, where the project carries a content lane.
3. `sprint-retrospective`: the agents that ran are asked, each one alone. It reads the two reports before it.
4. `sprint-planning`: it reads the retrospective, and the owner confirms the next sprint.

**The main session runs each rite; `scrum-master` names the one that is owed.** Nothing starts them. In a claude.ai project the chat opens
one closing thread, which runs them all. In `kanban` none runs at a boundary.
`github-milestones`, *Rites ran*, shows which ones ran.

## The process record

When it is dispatched to look at the sprint rather than to answer a request, `scrum-master` returns this text. The
main session appends it, unedited, to `docs/selection/<iteration-title>.md`.

```
## Process <N> — <YYYY-MM-DD>
iteration: <the milestone title>   mode: <scrum | kanban, read from docs/loop-mode.md>
read: <each repository, and the reads run on it>

### Rites owed
- <the rite, in order, or "none">
### Work that stopped
- <the Issue or pull request, why, and whose act moves it, or "none">
### Can run in parallel
- <the Issues that can run now; for each other one, what it waits for; the plan agreed, or the meeting called>
### Impediments
- <what stands in the way, and the answer: resolved, meeting or to the owner; or "none">
### What I could not see
- <what could not be read>

PROCESS-RECORD
```

## What it writes on the tracker

**Whoever acted writes the record, so `scrum-master` writes only its own acts**: one comment on the Issue that a
meeting settled, or whose request it resolved or prepared for the owner. An act about the whole sprint stays in the
process record. The agents who met record their own work; it never writes a state change, evidence or a verdict for
them, and nobody posts its record for it.

```
scrum-master record
act: <meeting | resolved | declined | to the owner>
result: <what was agreed or cited, and who acts next>
```

An act on a confidentiality or safety finding has no record there. It posts with the comment command in `shell`,
*A shell limited to a list*, and never edits or deletes a comment. If the post is refused, it says
`record not posted` in what it returns.
