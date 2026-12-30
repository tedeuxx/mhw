---
# managed-by: personal-multi-harness-workstation-configuration; source: method/skills/workflow/SKILL.md; plugin phw; do not edit, re-run the installer
name: "workflow"
description: "How work moves through this loop: who does what, who closes a description, the states and their labels, the review a pull request gets for its type, what a loop mode may never change, and the checks of a session. Use before dispatching a review, before any pool query or rite, when picking up a slice, at session start, or when proposing a change to the loop itself. Not for reaching the owner (see escalation), the sprint's milestone (see github-milestones), or who merges (see github)."
user-invocable: false
metadata:
  purpose: "give the main session and every agent one short text on who acts next and what shows that it happened"
---

The phw plugin loaded this skill: dispatch an agent that it names as `phw:<name>`.

# Workflow

Every rule here is an instruction. Checks read some of what it asks for, such as the `ready` label and the review verdicts:
`definition-of-ready` and `github` say which. If you skip a step, say so.

**Load each part before you need it:** `escalation` before you raise or put anything to the owner; `github-milestones` to find, read or
write a sprint; `github` before you merge, classify a change, read a gate verdict, or tell the owner that a merge waits for him;
`worklog` when work that you dispatched on an Issue ends; `sprint-coordination` for the parallelism plan and the closing rites.

## Who does what

| Who | Does | Never does |
|---|---|---|
| main session | orchestrates, dispatches, records | builds, judges readiness, merges |
| `product-lead` | orders the work and selects the next item; the copy lens | builds, merges |
| `tech-lead` | the architecture, with its records | builds, merges |
| `software-engineer` | builds the slice, with its tests, whatever the type | reviews, merges |
| `harness-engineer` | closes the description of a `loop` Issue, and is its lens | builds, merges |
| `quality-assurance` | judges readiness on the written criteria and executes the merge | merges on a criterion that is not written |
| `scrum-master` | keeps the sprint moving; every escalation passes through it | selects or ranks, builds, gives a verdict, merges, loosens a criterion |
| owner | generates demand, ratifies, does the acts that only he can | the routine merge |

**The main session is the orchestrator and nothing more.** It dispatches `software-engineer` to build and `quality-assurance` to judge and
merge. When it builds, judges or merges in place, it is acting outside its row, and says so.

**The gate merges on written criteria only**: the Definition of Ready, the Definition of Done and the Issue's own acceptance criteria. The CI
regression is required for every merge, with no bypass.

## How work enters

**Nothing is worked that is not in the issue tracker.** No exception, and no size threshold. The owner decides what enters, and the main
session files it (one exception: *Review does not open work*).

**Who closes a description, and who says it is ready:**

| Type | What it changes | Who closes the description | `ready` |
|---|---|---|---|
| `product` | the repository's own deliverable | `product-lead` and `tech-lead`, dispatched in parallel; they disagree first, then agree one text | the two leads; on a rite's Issue, the owner |
| `content` | what is published in the owner's voice | `product-lead`, alone, after the owner's interview | `product-lead` |
| `loop` | how the work is done | `harness-engineer`, alone. `tech-lead` never co-signs, with no exception | the owner decides; the main session applies the label |

**No `ready`, no work.** `definition-of-ready` says what the label asserts. What the leads cannot settle goes to the owner; it never goes to
the builder as two demands. A slice also needs its builder's `build` worklog event (`worklog`).

**A change to the loop goes to `harness-engineer` before it is built, and how work is decided is the owner's.** For each rule that it adds,
answer: which types, which states, who acts, and **what a reader can look at to see that it was applied**. A rule with no such answer is
applied differently by every reader.

**Work that you discover goes first only when the requested work ships wrong, or not at all, without it.** Otherwise it waits in the order
that `product-lead` gives.

## Review does not open work

**Only the owner decides what enters the queue.** A closing rite is the exception: the main session files what its agents agree on, with no
`ready` (`sprint-coordination`, *What a closing rite files*). Any other review names its findings, and he decides whether one becomes an
Issue. **A dispatched agent files no Issue.** **The one exception: `software-engineer` splits a story into tasks**, on three conditions:

- the story carries `ready`: check it with `gh api repos/<owner>/<repo>/issues/<n> -X GET --jq '.labels[].name'`. With no `ready`, or no
  story, there is no task;
- the task's body names the story;
- the task divides the story and never extends it. Work outside what the story promised is a finding in the report.

It opens nothing else: no adjacent debt, no defect seen in passing, no follow-up. `quality-assurance` checks a task against its story,
on the task's own pull request.

## The states

| Transition | Type | Who acts | What records it |
|---|---|---|---|
| → **filed** | all | the owner decides, or a rite (above); the main session files it | the Issue |
| filed → **description closed** | all | the table above | the closed description in the Issue |
| description closed → **ready** | all | the table above | the `ready` label |
| ready → **in progress** | `product`, `loop` | `software-engineer` | an open pull request |
| ready → **in progress** | `content` | where the project carries a content lane, that lane's writer; otherwise nobody: say so | an open pull request |
| in progress → **reviewed** | all | `quality-assurance` | its verdict on the pull request, with the head it read; on `loop`, the marker of `harness-engineer` too |
| reviewed → **closed** | all | `quality-assurance`; on a hold, as `github`, *Merge authority*, says | the merge |
| any → **blocked** → back | all | whoever finds that it waits on the owner or on something outside the loop | the `blocked` label |

`blocked` attaches at any point, and the Issue then returns to where it was. **A delivered Issue is closed by `post-merge`.** Any other close
is proposed to the owner with its reason: `backlog-grooming` lists the four.

## The labels

| Label | Says | Who sets it | What reads it |
|---|---|---|---|
| `product`, `content`, `loop` | the type; one for each Issue | the owner, at filing | the pool, the review route |
| `ready` | the description is closed | the table above | the pool; the builder refuses an Issue without it |
| `blocked` | it waits on the owner, or on something outside the loop | anyone | the list of what waits for him |
| `reader-facing` | the change shows words or images to a reader | the owner or the leads | the copy review: a signal, never a gate |
| `sp:N` | the estimate | `planning-poker` says who | the drain: without it `scrum` skips the item, and `kanban` does not start |

**A label needs something that queries it.** Do not add one that nobody reads.

## The loop-mode contract

`docs/loop-mode.md` in each repository records which mode is in force. **Read it before any pool query, and never infer it from a result**: an
empty sprint ends the iteration in one mode and means nothing in the other, and both results look the same. A missing or unknown value is
refused by name. Where a record and this contract disagree, this contract wins, and you report it.

1. **A mode fixes only what the iteration's milestone means and which rites run at its edges.**
   - `scrum`: the milestone is a commitment with a due date. The pool is what it holds, ranked at planning. The iteration ends when no
     item in it can be worked, or on its date, whichever comes first, and the closing rites start then.
   - `kanban`: the milestone names a period and bounds nothing. No rite runs at a boundary, and work is taken in arrival order, with `loop`
     first.
2. **A mode never touches** the permission floor, the gate and its lenses, verdicts tied to a head, who opens work, the readiness bar (`sp:N`
   in both modes), the type labels, or the existence of the milestone. `content` is never in the pool: the owner selects each one.
3. **In `scrum`, the sprint's end triggers the rites**: no item in it can be worked, or its date has come. A `blocked` item does not hold it
   open; a verdict that waits for the owner does, until the date (`sprint-coordination`, *The end of the sprint*).
4. **A mechanism that needs the mode is reviewed before it is written.**
5. **Development and review run in parallel; merges run one at a time.** **One Issue, one git worktree, one pull request; no count bounds
   development.** Each pull request has its own `quality-assurance`, in a context of its own, and several may review at once.
   - **The main session gives the turn to merge, to one pull request at a time**, in the order of the parallelism plan,
     and says so in the dispatch. A gate without the turn posts its verdict and does not merge.
   - **The turn passes on when that pull request has merged, was sent back, or waits for the owner.** A held one asks
     for the turn again once the owner's act discharged the hold.
   - **After a merge, only the next in line takes in the base** (rule 6). The others wait for their turn, because
     every update costs a CI run, the copy artifact where one is owed, and a new lens marker and verdict where none carries.
   - **With the turn, an approval already posted at the current head stands** while the base has not moved, whichever
     instance of the gate posted it. The gate reads that verdict itself, and reads the base again before it merges
     (`github`, *One merge at a time*). One that carries to the head counts as posted there.
6. **The later pull request merges its base, keeps both sides and re-runs every gate before it merges.** Its author resolves each conflict by
   the intent of both sides, generates generated files again instead of merging them by hand, and runs the tests and CI again; then the review gate rechecks that head, unless its verdict carries (`github`, *When only the base moved*). Files in
   common never bar parallel work. Never a rebase: it rewrites the commits a reviewer read. **A conflict whose two intents cannot both
   survive is not merged: raise it as `escalation` says.**
7. **Inside an iteration there is no approval for each item.** `product-lead` proposes the order, and the main session opens a worktree for
   each slice and dispatches. Remove the worktree after its merge.
8. **`product-lead` reads the pool from the tracker itself; you do not assemble it.** Dispatch it with the repositories, the path of the mode
   record, the iteration title and the question, never with a list of Issues made by hand: an item left out of one disappears with no
   sign. The order of record is the milestone's description. If its reads fail, run them yourself exactly as `shell`, *A shell limited to
   a list*, spells them, and hand it the output unedited.

**Nothing enters a running iteration by itself**, and composing one is the owner's act. In `scrum`, an Issue filed or made `ready` while one
runs waits for the next planning, and nobody asks; the owner can still place it by naming it (`new-issue`).

## In a claude.ai project

The loop is the same there. This section, and the passage on threads in other skills, is about a thread that runs in the cloud: one that runs on the
owner's machine through Remote Control uses that machine's install. The project's chat and its threads take these parts:

| In this method | In a project |
|---|---|
| the main session of the sprint | **the project chat**: it orders, opens the threads, gives the turn to merge and runs the drain |
| a slice's worktree and its dispatch | **one thread for each Issue**, on its own branch. Inside it, the thread is the main session of that Issue: it dispatches the builder and the reviewers |
| the picker | the decision card of the thread that needs the answer, one at a time |
| `/goal` | the thread's title and its progress list |

- **The chat opens a thread with all that it needs**: the Issue's URL, the objective, the branch it targets, and what waits for it.
  A thread reads neither the chat nor another thread by itself.
- **While a drain is on, when a thread finishes the chat reads the state again and opens the next Issue of the drain's snapshot** by the
  parallelism plan, without being asked, unless `autonomy`, *Preflight*, stopped it. With no drain, or after `/autonomy off`, it opens none by itself.
- **The turn to merge covers every pull request to the branch that slices target**, also one from outside the sprint. A thread asks the chat for it once
  its lenses are posted and its checks are green.
- **There, `quality-assurance` starts with the turn, on the current base.** `harness-engineer` and `product-lead` review before it, in parallel.
  With the turn, if the base moved, the thread takes it in, waits for CI and has the lens marker and the copy verdict renewed where they
  are owed and do not carry (`github`, *When only the base moved*); then the gate starts. A gate that ran earlier is work lost each time another thread merges.
- **In `scrum`, when the sprint ends, the chat opens one closing thread** for the rites (`sprint-coordination`, *The closing rites*). None starts by itself.
- **Before a long step, the thread names it in the progress list**, and tells the chat when a step ends: a thread that waits for a
  reviewer shows nothing else.

This is an instruction. Whether the chat goes on while nobody writes in it, and resumes after a stop, is not measured.

## Review is routed by type

| Type | Review |
|---|---|
| `loop` | one `harness-engineer` lens pass, plus the gate |
| `product` | the leads' lenses as the change warrants, plus the gate |
| `content` | where the project carries a content lane, that lane's own review, plus the gate |

- **The gate runs on every pull request, under both of its lenses.** The type never narrows a criterion, removes a hold or changes the words
  of a verdict.
- **A lens that the row does not name needs its reason in the dispatch.**
- **No rule counts rounds.** A lens says when its own pass is done.

### Before every dispatch of the gate or the harness lens: the project does not replace them

**No project replaces `quality-assurance` or `harness-engineer`. Before dispatching either, the main session checks that
the checkout's `.claude/agents/` defines neither; if it does, stop and tell the owner.** A project agent of the same name
is dispatched in place of phw's, with no warning. Run two commands, each as its own call:

```
git worktree list
find -L <checkout> <main checkout> <added folder> -path '*/.claude/agents/*' -name '*.md'
```

The first prints the main checkout on its first line. In the second, type those paths, the main checkout only when it is another folder, and
every folder added to the session (`--add-dir`). Then read the `name:` field of each file it prints.

**The `name:` field decides, never the file name**, and Claude Code also reads folders nested inside `.claude/agents/`, every `.claude/agents/`
between the folder the session started in and the top of the repository, the main checkout's when a linked worktree has none, and those of an
added folder. A name you cannot read counts as one of the two. No file printed, with no error and no path left out, means that there is no
project agent.

### Before the gate: the head the builder reported is the head under review

**Do not dispatch `quality-assurance` until the head the builder reported is the pull request's current head**, and the builder declared that no
background process it started is still running. Read the current one with `gh api repos/<owner>/<repo>/pulls/<n> --jq .head.sha`. If they
differ, or the report lacks either, ask the builder first.

### Before the gate: the copy review

**Before you dispatch `quality-assurance` on any pull request, load `copy-review`** and, where it says one
is owed, check that `product-lead`'s verdict is on the pull request. Check the head first.

### After the gate: its verdict is on the pull request

**The round is complete only when the pull request carries a `gatekeeper-verdict` comment whose `head:` line names
the current full head.** One that carries to it counts too (`github`, *When only the base moved*). Returned text alone completes nothing. Never post the gate's verdict yourself;
re-dispatch it or report the failure.

## A criterion not met

**A criterion not met is rework of the same Issue, on the same pull request.** The verdict is `REQUEST-CHANGES` and names each one.
`software-engineer` pushes the fix to the same branch and reports the new head, and the gate judges that head, until every criterion is met. It is
**never a new Issue and never an escalation to the owner**. Only a finding outside what the Issue promised is named to him.

## One slice, start to finish

1. **Plan first.** Ask only about architecture, contracts and what cannot be undone; decide the rest.
2. **Build one thin slice, end to end**, with its tests. Name debt that you find beside it; do not fix it there.
3. **Check it locally**, with the real output, and then run `quality-gate`, *The author's pass*, before the pull request opens.
4. **The review route, then the merge.** `post-merge` has the steps after it.
5. **A merge that fails is reverted**, and the revert deploys. Where the merge published to production, `github` says when the revert waits for the owner. The fix is a new slice.

## Impediments and escalations

**No agent puts to the owner what work on a filed Issue raises, and neither does the main session on its own account:
`scrum-master` assesses it first. Load `escalation` before you raise something, answer a request, call or join a
meeting, or put any question, decision or action to the owner.**

**An act that only the owner may perform, a lens `ESCALATE`, and a confidentiality or safety finding always reach him**,
whatever else happens, and whether or not that skill loads. A confidentiality or safety finding never goes in a tracker
comment. The one exception is an `ESCALATE` that the gate decides (`github`, *Where the gate decides a hold itself*).

## Session-start and end-of-turn checks

**At session start, in a git repository:**

1. **The open pull requests.** Name each one whose newest gate verdict is `REQUEST-CHANGES`, or is for an earlier head and does not carry to the current one.
2. **The sprint's date.** In `scrum`, say each open sprint's due date, whether it has passed, and whether a sprint has ended and still owes
   its closing rites (`github-milestones`, *The due date*). Nothing fires on the date: this check only reports.
3. **The rites.** In `scrum`, say when each one last ran: `github-milestones`, *Rites ran*.
4. **Finished worktrees.** Name each one whose branch is merged. Remove one only as part of its own work; `/cleanup` clears the rest.
5. **Tools.** If `git`, `gh` or `jq` is missing, say so before the first command that needs it.

**At the end of a turn:**

6. **A verdict not acted on.** If an open pull request of this session carries `REQUEST-CHANGES`, or a verdict for an old head that does not carry, say so.
7. **The link to a pull request.** Give him one only when every check is green and the act is his. **Never unless
   the newest verdict at that head is `APPROVE-PENDING-HUMAN`**, where the decision is his, **or `APPROVE-EXECUTOR-BLOCKED`**, where only the
   act is. The one other case is a second refused merge (`github`, *The act to ask of him*). A skipped job is green
   only when the repository's aggregate check accepts it.
8. **A closed Issue without its artifact.** If an Issue closed this turn declares `invocable:` and the artifact is not there, report it.
9. **What you did with your own hands.** List what the main session wrote and posted itself, not through an agent.
