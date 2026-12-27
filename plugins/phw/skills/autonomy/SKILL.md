---
# managed-by: personal-multi-harness-workstation-configuration; source: method/skills/autonomy/SKILL.md; plugin phw; do not edit, re-run the installer
name: "autonomy"
description: "Hand the wheel to the loop, take it back, or read where the sprint stands: `on` drains the ready pool the loop mode selects without asking on in-pattern work, `off` finishes what is in flight and posts a closing summary, `status` reads the active iteration's items and points. Use when the owner says to work the backlog or keep going, when in-pattern work keeps stalling for permission, when he wants the wheel back, or asks for the sprint status. Not for capturing a new request (see new-issue), nor for what is left (see what-else)."
argument-hint: "on [repo] | off [repo] | status [repo] | (no argument prints help and does nothing)"
user-invocable: true
metadata:
  purpose: "put both directions of the autonomy decision, and a read-only status of the active sprint, behind one canonical command whose first token names the mode, so the mode cannot be entered by accident and an unresolved token fails loudly instead of guessing"
---

The phw plugin loaded this skill: dispatch an agent that it names as `phw:<name>`.

# Autonomy

## Load `workflow` first

**Before any mode runs, load the `workflow` skill, and follow it.** In `scrum`, load `github-milestones` too. **Load `escalation` too before
you put anything to the owner or raise something for him**: the route, the form, and every act with its full URL, never a bare `#N`. **Load
`github` too before anything about a merge**; the criteria and the CI gates are in `definition-of-done`. A criterion not met goes back to
`software-engineer`, on the same Issue and the same pull request. **Where this command and those skills ever differ, the skills win.**

**In a claude.ai project the chat runs this command** (`workflow`, *In a claude.ai project*); a thread hands it over.

**These rules are instructions: nothing starts, watches or records a drain.** Only the deny floor, the user-level rules and each agent's own
tool list are mechanical, where the workstation installed them.

## The modes

Resolve `$ARGUMENTS` to exactly one row. **The first token is the mode. Nothing else is.**

| mode | what it does | ends with |
|---|---|---|
| `on` | drains the entry snapshot of the pool the loop mode selects, one Issue per worktree, reviews in parallel, merges one at a time, without asking on in-pattern work | the snapshot exhausted, then the closing rites in `scrum` and nothing in `kanban` |
| `off` | finishes every in-flight slice to merge, starts nothing new | the closing summary, as the final message of the turn |
| `status` | prints the active iteration's items by state, and points delivered against committed, from fresh reads | the screen |
| *(no argument)* | prints this table and stops | nothing |

- **A `[repo]` may follow the mode**, and defaults to the current one. `/autonomy <some-repo>` is an unrecognised mode.
- **Bare `/autonomy`** does not say whether autonomy is on: nothing records that.
- **An unrecognised first token is refused by name.** Print the table and stop. Never guess a mode.

# Mode: `on`

Drain the backlog of the repository named after the mode through the full loop. **Done means that the entry snapshot is exhausted.**

## The queue

**1. Read the loop mode from its record, before any pool query.** First the repositories, then the value in every repository that line names, and
in no other:

```
grep -m1 '^loop-mode-repos: ' docs/loop-mode.md
grep -m1 '^loop-mode: ' docs/loop-mode.md
```

**Stop on a disagreement between them, and say which repository says what.** A missing, empty or unrecognised value on either line is refused by
name: no default.

**2. Read the pool.** Open Issues labelled `product` or `loop`, **and `ready`**, in both modes; **in `scrum` only, also carrying the active
iteration's milestone**. Derive that milestone as `github-milestones`, *The active sprint*, says, never from a date or a typed title. If the
repository has no such labels, say so and stop.

**`ready` on `loop` is the owner's decision**, which the main session applies. An Issue without `ready` is not executable: say so and run its
intake; do not build it.

**3. Take the snapshot.** Run the pool query **once, at entry**, after the preflight passes, and hold the Issue **numbers**, not a count, in this
session. That set is what this drain works. A second `/autonomy on` takes a fresh one.

**An Issue that arrives later is outside the snapshot: it blocks nothing and escalates nothing.** The next entry's preflight meets it. Its
admission is asked only with the owner present, at filing, at session start or in the preflight, never in the middle of a drain.

**4. Follow the order; do not invent one.**

- **`scrum`:** the ranked order in the milestone's description. `product-lead` orders within what the owner composed; it does not compose, and it does
  not move the `loop` block from ahead of `product`. **Starting work that is not at the top requires `product-lead` to have returned a new order, or
  the session records that the order is unchanged.** Ask it at session start.
- **`kanban`:** arrival order, `loop` first and then `product`.
- Never sort by what flows without a human.

**At session open, report how many `ready` Issues carry no milestone**, in every repository of the record: the size of the backlog, not a
defect. For it and the reports below, read page 1, 2 and so on until a page says fewer than 100:

```
gh api repos/<owner>/<repo>/issues -X GET -f state=open -f per_page=100 -f page=<page> --jq '"\(length) on this page", (.[] | select(.pull_request | not) | [.number, .updated_at, (.milestone.number // "none"), ([.labels[].name] | join(","))] | @tsv)'
```

## Preflight: outstanding owner work blocks entry

**Before the drain begins, the work of the active iteration that waits on the owner must be zero.** If any exists, **the drain does not enter**: surface
one item at a time, never a list, as `escalation`, *How to ask the owner*, says, and wait.

| Pendency | How to see it |
|---|---|
| a description not closed | open, in the active iteration, no `ready` |
| no estimate, in both modes | open, in the active iteration, no `sp:` label; `planning-poker` sets it |
| a decision pending on the owner | the `blocked` label |
| an outstanding `APPROVE-PENDING-HUMAN` at the current head | the verdict comments, as `workflow`'s end-of-turn check 6 reads them |
| **a sprint admission candidate** | the `# sprint-admission: candidates` block of `github-milestones`, *Sprint admission candidates*; none in `kanban` |

- **A candidate is answered with `/new-issue`'s admission picker**, one per activation. Record the answer as that skill says, and enter only when the
  set is empty: any answer empties it.
- **When the block exits 4, *not read***, **report that once as a finding and do not block entry on it**. Any other non-zero exit is a failed
  read: report it as a failure, never as an empty set, and do not enter on it.
- **This is not a check for the middle of a drain.** An item being worked that turns out to need the owner escalates immediately, through
  `scrum-master` (the `escalation` skill, *The route*); the item is parked and the others continue.

## Decisions first, then work

**Collect the pending owner decisions across the whole queue and ask them before choosing what to build, one at a time.** In the same report,
name what is stale: open Issues with no activity for weeks, and Issues with no type label. `backlog-grooming` has the criterion for closing one.

## When a slice hits an owner decision it did not expect

1. **Do not stop.** Write the question **on the issue** at once, in the form the owner answers in one line, with the trade-off named, unless it is a
   confidentiality or safety finding, which never goes in a tracker comment. Then send it through the `escalation` skill's *The route*.
2. **A slice is merged or it is not started.** If the rest is independent, ask to cut the slice to it; with his yes, merge it, and the blocked part
   becomes its own Issue. Otherwise, **close the branch and move on**, and write on the Issue what was already built. Leave no open pull request that cannot merge.
3. Take the next item, and surface the question at the next natural break, never at the end.

## Per slice

Follow `/workflow`. Nothing here relaxes it.

- **Plan first** for anything non-trivial; the leads consolidate **one** demand before the build.
- **A thin vertical slice, end to end, finished through merge.**
- **One Issue, one git worktree, one branch, one pull request**, and any number of them at once. Remove the worktree after its merge.
- **Reviews run in parallel and merges one at a time**: you give the turn to merge (`workflow`, *The loop-mode contract*, rules 5 and 6).
- **Every gate green, with real evidence.** A skipped job counts only when the repository's aggregate check accepts that skip for the pull request's
  base branch.
- **`quality-assurance` on every pull request**; green CI does not replace it. It merges the safe and the boundary class, and escalates only
  the four holds in `github`, *Merge authority*, and a production merge, left open. At a break, say **what went live**.
- **The copy review, before you dispatch `quality-assurance`:** load `copy-review` and, where it says one is owed, check that `product-lead`'s verdict
  is on the pull request.
- **The worklog.** Each agent posts its own event on the Issue, as `worklog` says: the implementation start, which freezes the estimate; a checkpoint
  or handoff; the outcome, with public evidence. The main session records `usage` on each Issue it dispatched work for.
- **Adjacent debt is named in the report, never filed by a review.** No subagent but `software-engineer` files Issues. The main session may open what
  the owner asked for, and he decides on each (`workflow`, *Review does not open work*).

## What autonomy does NOT extend to

**This command grants nothing.** These stay forbidden under autonomy:

- pushing or merging to `main` outside the reviewer's verdict;
- merging to any other branch outside it, `rc/next` included;
- `terraform apply` and `terraform destroy`;
- direct cloud mutation;
- `rm -rf`;
- the hard reset, `git reset --hard`;
- force-push;
- secret writes, GitHub's and AWS's;
- repository deletion, archive and rename: `gh repo delete`, `gh repo archive`, `gh repo rename`;
- `--dangerously-skip-permissions`;
- a squash merge;
- what else the deny floor refuses by pattern: a forced recursive `rm`, `git clean -f`, a forced `git worktree remove`, rewriting history,
  releases, package publishing, `sudo` and a `gh api` DELETE.

Autonomy is about **not asking on in-pattern work**, never about widening the floor.

**A mitigation that reads *"it becomes a prompt"* does not fire under autonomy**: autonomy mode answers that prompt, and the act runs with nobody
asked. Only a deny holds.

## Between dispatch and verdict

While a reviewer runs, **begin the next slice: any eligible Issue that is not the same Issue and not the pull request in review**, whatever files
it shares. Do not end a turn with the next action only named: do it. If there is nothing to start, say *"Waiting on X, no other eligible Issue in
the queue"*.

## Reporting

**Report state, not narration**: how many `product` Issues are open, how many merged in this session, and what is blocked on the owner: the
`blocked` label, freshly read, never your memory of the queue.

**Never report an act you have not performed.**

### Do not hand the owner a link he cannot act on

- **He gets a pull request link only when it is ready to merge and every check is complete and successful.** A skipped job counts as above. A
  running or red pipeline is the loop's work, not his.
- **Ready for him is a verdict**: `APPROVE-PENDING-HUMAN`, where the decision is his, or `APPROVE-EXECUTOR-BLOCKED`, where only the act is (`github`,
  *The four verdicts*). `REQUEST-CHANGES` goes to the builder, and `APPROVE-AND-MERGE` is the gate's own.
- **Do not end a turn owing him that link** (`workflow`, end-of-turn check 7). **The ask goes first in the message.**
- **One other case**: the ask is a decision he holds, such as a title, and the sentence states that decision.
- **Otherwise name an item without a link.**

### Report in delivery, not in Issues closed

**Every session report states product slices against hygiene slices.** In a product slice, a reader can do, see or read something different. Everything
else is hygiene: comments, dead code, tests, process rules. **A session with zero product slices is a finding, not a status.** Say it in those words.
Take hygiene only when it blocks a product slice, or in one bounded batch.

## Stop when

- **the entry snapshot is exhausted**; or
- a slice shows that the plan behind it was wrong: say what changed; or
- the owner interrupts.

**On the first one only, and in `scrum` only, run the closing rites**, in the order of `sprint-coordination`, *The closing rites*:
`/sprint-review <iteration>`, `/sprint-retrospective <iteration>`, then `/sprint-planning <iteration>`, whose composition the owner confirms. They run
against the iteration, not the snapshot, so late arrivals are in it. In `kanban`, report that the snapshot is exhausted and stop: **never key a rite on
an empty pool**.

# Mode: `off`

## Stop after the slices in flight

Finish every slice already in flight, through its Definition of Done and its merge, one merge at a time. **Pick up nothing new.** Stop when each one has merged,
or was closed as *When a slice hits an owner decision it did not expect* says.

## What this does NOT do

**It revokes nothing that the floor denies, and it grants nothing**: mode `on` never allowed any act in *What autonomy does NOT extend to*.

## The closing summary: required, as the final message

When every in-flight slice is settled, post it to the owner, never in a commit message or a pull request body:

- **Merged this session**: the count and the Issues.
- **Still open**: each pull request that did not merge, and why.
- **Blocked on the owner**: from the `blocked` label.
- **Requests declined, settled in a meeting, or still waiting**: listed as the `escalation` skill says (*At the session's close*).
- **Product, loop and content slices**, with the finding when no product slice shipped.

# Mode: `status`

Print where the active iteration stands. **It writes nothing**: no label, comment, milestone, Issue, branch or file; and it starts and ends no drain.
It needs `sh`, `gh`, `git` and `jq`; if one is missing, say so and stop. From the root of a checkout, fill in `<owner>/<repo>` in its three places, run it
as written, print its output as it is, and stop.

```
# autonomy-status: read
get() { echo "@@$*"; "$@" && echo && echo '@@ok'; }
every() { echo "@@$*, every page"; p=1; while r=$("$@" -f page=$p) && r=$(printf '%s\n' "$r" | jq -c .); do
  printf '%s\n' "$r"; [ "$(printf '%s\n' "$r" | jq length)" = 100 ] || { echo '@@ok'; break; }; p=$((p+1)); done; }
( get grep -m1 ^loop-mode: docs/loop-mode.md
  every gh api repos/<owner>/<repo>/issues -X GET -f state=all -f per_page=100
  every gh api repos/<owner>/<repo>/pulls -X GET -f state=open -f per_page=100
  get git ls-remote --heads origin
  get git worktree list --porcelain
) | jq -rRs --arg r <owner>/<repo> '
def fail($m): error("autonomy status: " + $m);
def reads: reduce split("\n")[] as $l ([]; if $l == "@@ok" then .[-1].ok = true
  elif ($l | startswith("@@")) then . + [{src: "[\(length + 1)] \($l[2:])", out: ""}] else .[-1].out += $l + "\n" end);
def count: "\(length) item\(if length == 1 then "" else "s" end)";
def total: map(.points // 0) | add // 0;
def ids: map("#\(.number)") | join(" ");
def names: .labels | map(.name);
def sp: [names[] | select(test("^sp:(1|2|3|5|8|13)$")) | ltrimstr("sp:") | tonumber] | if length == 1 then .[0] else null end;
def named($n): test("(^|/)\($n)(-|$)");
def refs($n): (.head.ref | named($n))
  or ((.body // "") | test("\\b(refs?|close[sd]?|fix(e[sd])?|resolve[sd]?):? #\($n)\\b"; "i"));
def bucket($p; $b): .number as $n
  | if .state == "closed" then ({"completed": "merged", "not_planned": "closed, not planned", "duplicate": "closed, duplicate"}[.state_reason // ""]
      // "closed, other reason")
    elif (names | index("blocked")) then "blocked"
    elif any($p[]; refs($n) and (.draft | not)) then "in review"
    elif any($p[]; refs($n)) or any($b[]; named($n)) then "in build"
    else "not started" end;
def pages: .src as $src | .out | (try [split("\n")[] | select(. != "") | fromjson] catch null)
  | if type == "array" and length > 0 and all(.[]; type == "array") and all(.[][]; type == "object" and has("number"))
    then add else fail("the read is not one complete list: \($src)") end;
reads | map(if .ok then . else fail("the read failed: \(.src)") end) as $s
| map(.src) as $src
| ($s[1] | pages | map(select(.pull_request | not))) as $iss
| ($s[2] | pages) as $prs
| ($s[0].out | ltrimstr("loop-mode:") | gsub("[\r\n ]"; "")) as $mode
| if $mode == "kanban" then
    "/autonomy status: \($r), loop mode kanban [1]",
    "no committed figure: in kanban an iteration is a label and commits nothing [1]",
    "sources:", $src[0]
  elif $mode != "scrum" then fail("unrecognised loop mode \"\($mode)\": \($src[0])")
  else
    [$s[3, 4].out | split("\n")[] | capture("\\srefs/heads/(?<b>.+)$").b] as $br
    | ([$iss[] | select(.state == "open" and .milestone != null)
        | select(names | index("ready") and (index("product") or index("loop"))) | .milestone.number] | min) as $m
    | if $m == null then
        "/autonomy status: \($r), loop mode scrum [1]",
        "no active iteration: no open issue labelled ready and product or loop carries a milestone [2]",
        "sources:", $src[0], $src[1]
      else
        ([$iss[] | select(.milestone.number == $m)] | sort_by(.number) | map(. + {bucket: bucket($prs; $br), points: sp})) as $it
        | "/autonomy status: \($r), iteration \($it[0].milestone.title) (milestone \($m)), loop mode scrum [1][2]",
          (("merged", "in review", "in build", "blocked", "not started", "closed, not planned", "closed, duplicate", "closed, other reason") as $k
           | [$it[] | select(.bucket == $k)]
           | "\($k): \(count), \(total) sp\(if . == [] then "" else ": " + ids end) \({"in review": "[2][3]", "in build": "[2][3][4][5]", "not started": "[2][3][4][5]"}[$k] // "[2]")"),
          "delivered: \([$it[] | select(.bucket == "merged")] | total) of \($it | total) sp committed (the current sp:N total of the iteration) [2]",
          ([$it[] | select(.points == null)] | if . == [] then empty else "no single sp:N label: \(count): \(ids) (counted as 0) [2]" end),
          "sources:", $src[]
      end
  end'
```

**What each figure means:**

- **One state for each item, the first match wins**: closed, by its reason; `blocked`, by its label; `in review`, when an open pull request that is not a
  draft names it, by its branch or by `Refs`, `Closes`, `Fixes` or `Resolves #<n>`; `in build`, when a draft or a branch does; else `not started`.
- **Committed** is the current total of the `sp:N` labels, closed items included. **Delivered** is the `merged` share. An item
  without exactly one `sp:N` counts 0 and is named.
- **A failed or incomplete read, or an unknown loop mode, exits non-zero and prints nothing.**

**What it cannot tell:**

- `merged` means closed as completed, not a merge. A slice's Issue is closed by `post-merge`, *Close the Issues*. Where that was skipped, it reads `in build`
  or `not started` until someone closes the Issue by hand. The release candidate's merge does not close it: its body carries no closing keyword, and commits
  use `Refs #N` by convention (a stray closing keyword in a commit message would still close its Issue then).
- `in build` sees only `origin` and this checkout's worktrees, and a branch left after its merge still counts.
- `in review` does not read the verdict: a pull request sent back still counts.
- A branch names an Issue only by `<n>` as a whole path segment, before `-` or the end. A bare `#<n>` in a body does not.
- It reads one repository.
