# phw-sprint-04 — retrospective · harness-engineer

commit: 529ab82181ad1f5ad0d8ea94a7d9eb23892ba1e7
fed-with: my 31 lens verdicts on #861, #862, #865, #866, #868, #869, #870, #871, #873 and #874; my worklog events on
#818, #852, #853, #857, #858, #859 and #872; `00-scope.md`, for the review cost; the commits of those pull requests

## Finding 1 — the lens renews its closed marker on heads that are still going to move

**What I saw.** 14 of my 31 rounds came after a marker of mine that was already CLOSED. 13 of them found nothing that
blocks. By what moved the head: 5 took in the base, 2 were rework, and 7 were text or a refactor alone.

**The artifacts.**
- #862: my first two verdicts both say that SonarCloud is red, and the second closes the lens and adds «so the head will
  move and needs a new marker». Three more rounds followed, one of them for two lines of text.
- #869: round 2 reads text repairs, and round 3 a commit named "clear the three static analysis findings".
- #874: round 2 was not owed. Only `docs/adr/0087-…` changed and the base had not moved, so the first marker already
  carried by `github`, *What each hold covers*. Checked with `harnessPaths` of `hold-2.mjs`: 0 harness paths between
  `0df7d1e9` and `7546593c`. The other 13 did touch harness paths.

**What it costs.** At least 4 rounds that one later reading would have covered: two on #862, one on #869, one on #874.
The tokens are not known: my events carry no `usage`, by rule. The hours of the scope record include waiting.

**The change I propose.** One bullet in `workflow`, *Review is routed by type*: after a CLOSED marker, the main session
runs `hold-2.mjs` first and dispatches no lens where the marker carries. Where it does not, it dispatches one renewal, when
the copy findings and the static analysis findings are repaired and pushed. An OPEN marker is still answered at once, and
the first pass still runs in parallel with the copy review.

**What the skills say today.** `workflow` delays the renewal only for a moved base, and says that no rule counts rounds.
`github` has the carry rule, but it addresses the gate. ADR-0085 covers base merges alone, so it would not remove these.
The price: a defect in a late text repair is seen one step later, still before the merge. It is an instruction; nothing
would enforce it.

## Finding 2 — my findings give examples of a class, and the rule that asks for the whole class does not reach me

**What I saw.** On #871, one criterion, "a repository that does not declare it sees no change", came back three times.

**The artifacts**, all on #871:
- Round 1, finding 8: an undeclared repository can get the line after a `GIT_` prefix (run). I called it not blocking.
- Round 5, OPEN: the same line, for a destination written without a slash. I wrote: «This class should have been in my
  first pass».
- Round 6, OPEN: the same line, for the `GIT_` prefix of round 1, because the ADR no longer named it.
- Round 7 closed it. The builder had repaired the examples I gave each time.

**What it costs.** Rounds 5 to 7, three builds between them and the gate, and 44 minutes from the marker of round 4 to that
of round 7, waiting included. #871 took 7 lens rounds, the most in the sprint. Part of this is not mine: round 5 followed
rework that the gate had asked for.

**The change I propose.** One line in the `harness-engineer` brief, *What you load*, for the diff: also `quality-gate`,
*What makes a finding blocking*. That passage already asks for the whole class: a selector, its calibration and a
table-driven test. It sits under *The gate's review*, which the skill assigns to `quality-assurance`, and my brief does not
load it. So this points to a rule that exists and writes no second one. The price: the skill is read on each lens dispatch.
Leaving it costs a repeat of #871 on the next change that parses commands.

## What I would leave alone

- **First passes.** 5 of the 10 opened the lens, on #861, #862, #865, #870 and #871, each with a defect that was repaired
  before the merge. They earn their cost.
- **The base merges.** 5 renewals; ADR-0085 is the answer, and it needs a release before it can be measured.
- **The `run_id`.** My events on #818, #859 and #872 still use a container id for some runs. The template of `worklog` now
  names the right variable, so there is nothing to add.
- **Missing events.** 31 rounds and 25 events: #858 has 1 for 5 rounds, #852 has 1 for 3. The brief already asks for one
  before each return.

**Not checked:** who dispatched each round and why, since the verdicts do not say; and whether a model would follow either
line.
