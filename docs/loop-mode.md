# The loop mode of record

loop-mode: scrum
~~loop-mode: kanban~~
loop-mode-since: 2026-11-20
~~loop-mode-since: 2026-10-01~~
loop-mode-enum: scrum kanban
loop-mode-repos: tedeuxx/phw
~~wip: 1~~

This file records which loop mode is in force here, and decides nothing else. The working method lives in this
repository, under `method/`: its agents in `method/agents/` and its skills in `method/skills/`
([ADR-0032](adr/0032-this-repository-is-the-single-source-of-the-working-method.md)). The
[`workflow`](../method/skills/workflow/SKILL.md) skill, *The loop-mode contract*, says what a mode may vary, and the
[`autonomy`](../method/skills/autonomy/SKILL.md) skill runs the loop in that mode. A declaration line counts only at
column 0 (`grep -m1 '^loop-mode: '`), so a struck line is history. The skills that name the line they read:

- `loop-mode:` is read by `autonomy`, `backlog-grooming` and `sprint-planning`.
- `loop-mode-repos:` is read by the same three, by `new-issue` and by `sprint-retrospective`. It names the repositories that a drain or
  a planning run covers, and here that is this repository alone. phw's plugin reads it too, from the revision that a
  `git push` sends: a repository that names itself there has the push stopped when its commits name no open Issue with
  `ready`.
- `loop-mode-since:` is read by none. `sprint-planning` sets its date when a planning changes the mode.
- `loop-mode-enum:` is read by none. It lists the values the mode can take.

`workflow` and `sprint-coordination` send the reader to this file for the mode, and name no line.

The `wip:` line is retired (2026-10-19, #216, the owner's decision), and no skill reads it. Development runs one Issue
per git worktree with no count; reviews run in parallel and merges one at a time (the same contract, rules 5 to 7).
Nothing mechanical enforces the worktree rule or the turn to merge.

**Correction, 2026-12-26 (#803):** the dated section below is kept as written, except its query (#805), and its last
paragraph says that nothing mechanical reads this record. That is no longer true. The status block of `autonomy` and
the admission block of `github-milestones` are commands that parse it, and `test/render/method-commands.test.js` checks
three of its lines. ~~No hook and no CI workflow file reads it~~ *(2026-12-29, #853: the plugin's push hook reads
`loop-mode-repos:`; the block of `github-milestones` is gone since #859)*, no CI workflow file reads it, and nothing makes a session follow the mode.

## 2026-12-28: the sprint has a date (#859)

In `scrum`, planning sets the sprint's due date, seven days ahead by default, and the sprint ends when no item in it can
be worked or on that date, whichever comes first
([ADR-0087](adr/0087-a-scrum-sprint-runs-week-by-week.md), accepted). A verdict that waits for the owner stops the
drain and keeps the sprint open until that date. `github-milestones` no longer holds a block that
reads this record. The mode and its scope do not change.

This replaces the end of the sprint that the 2026-11-20 section below describes, the exhausted entry snapshot of a drain.
The admission block that the 2026-12-26 correction above names is gone.

## 2026-11-20: switched to `scrum` (#522)

The owner's ruling, verbatim, given through the decision picker on 2026-11-20 and recorded on
[Issue #522](https://github.com/tedeuxx/phw/issues/522#issuecomment-7049476494):

> «mhw passa a scrum»

In English: tedeuxx/phw runs `scrum`, scoped by `loop-mode-repos` to this repository alone. The
switch is an **act**, so `loop-mode-since` is dated to the day it lands, not back-dated. Not chosen:
`kanban` with a machine-readable dependency field, and `kanban` with the sprint as a label only.

What it changes here:

- **The sprint is a commitment.** The pool is open issues labelled `loop` (or `product`) **and**
  `ready` **and** carrying the active iteration's milestone, where the active iteration is the oldest
  open milestone that holds an eligible item. It is derived from the items and never from a typed title.
  Read page 1, 2 and so on until a page says fewer than 100: the active iteration is the lowest number
  over all the pages, and `none` on every page means that there is none:

  ```
  gh api repos/tedeuxx/phw/issues -X GET -f state=open -f per_page=100 -f page=1 \
    --jq '"\(length) on this page",
          ([.[]|select((.pull_request|not) and .milestone!=null)
            |select((.labels|map(.name)|index("ready"))
                    and ((.labels|map(.name)|index("product")) or (.labels|map(.name)|index("loop"))))
            |.milestone.number]|min // "none")'
  ```

  The order inside it is the ranked body composed at `/sprint-planning`, not arrival order.
- **The closing rites run** when the drain exhausts its entry snapshot: `/sprint-review`,
  `/sprint-retrospective`, then `/sprint-planning`.
- **This sprint is this repository's own.** It is not composed with tadeumendonca-io's sprint, and
  `loop-mode-repos` keeps it apart. For this repository, the ruling supersedes the owner's 2026-11-01
  ruling that sprints are a tadeumendonca-io construct and that phw runs an independent kanban tracker
  ([ADR-0043](adr/0043-backlog-grooming-batch-confirmation-and-scrum-for-mhw.md)).

Nothing mechanical reads this record. The mode is an instruction the `autonomy` command and the rites
follow.
