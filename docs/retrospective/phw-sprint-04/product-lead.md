# phw-sprint-04 — retrospective · product-lead

commit: 529ab82181ad1f5ad0d8ea94a7d9eb23892ba1e7
fed-with: my 39 copy verdicts on #861, #862, #865, #866, #868, #869, #870, #871, #873, #874, #875 and #876; my worklog
events on #852, #853, #857, #858 and #859; `docs/planning/phw-sprint-04.md`; `00-scope.md`; `docs/iteration-sweep/phw-sprint-04.md`.
I also counted my events on #818 and #872, and read `copy-review`, `quality-gate` and `worklog` at this commit.

## Finding 1 — my own verdicts caused most of the repeated repairs

**What I saw.** After the first repair on a pull request, I returned `ADJUST` again six times. In five, my own verdict says that
an earlier verdict of mine was at fault:

| Verdict | What I had done before |
|---|---|
| [#861, `d08e7cc3`](https://github.com/tedeuxx/phw/pull/861#issuecomment-8153207091) | my direction invited the new false wording |
| [#862, `3b47e3bf`](https://github.com/tedeuxx/phw/pull/862#issuecomment-8154156618) | the false sentence followed an advisory of mine, "loosely worded" |
| [#868, `de68cd58`](https://github.com/tedeuxx/phw/pull/868#issuecomment-8169511483) | I proposed one false wording, and missed another |
| [#871, `04f729d3`](https://github.com/tedeuxx/phw/pull/871#issuecomment-8171242178) | I accepted an "only in these cases" list after trying some of its paths |
| [#871, `d06ceeec`](https://github.com/tedeuxx/phw/pull/871#issuecomment-8170700221) | I called a false sentence stale and only advised |

The sixth, [#871 at `78f93c5e`](https://github.com/tedeuxx/phw/pull/871#issuecomment-8171532399), was another "only" that one case
defeated, in text new at that head.

**What it costs.** Up to five more rounds of repair and copy review, on four pull requests. From each `ADJUST` to the verdict
that cleared it took 2 to 22 minutes, waiting included. I cannot say that each round would have been avoided: on #871 at `04f729d3`, the
machinery lens had found part of the same fault. Three of the five followed an `APPROVE` of mine, so the word was less safe than it looked.

**The change I propose.** Two sentences in `copy-review`, *How the lens judges*:

- **Check a direction as you check a finding.** Before posting, hold the wording it invites against the same evidence, for an
  `ADVISORY` too. If you did not, say that the direction is not checked.
- **A closed claim (`only`, `never`, `except`, a complete list) is true when every path was tried.** Try them all at the first
  reading, or name the ones you did not. Where the text does not need to be closed, point to open wording.

The skill does not say either today: it asks for evidence for the finding, not the direction, and its line on `every` and `never` is about the
author's own work. The last row of the table needs no new rule: "truth blocks" already covered it, and I did not apply it.

## Finding 2 — half of my reviews left no worklog event

**What I saw.** 39 verdicts, one of them a replacement at the same head, so 38 reviews. I recorded 19 events. The other 19 have none:

| Pull request | Issue | Reviews without an event |
|---|---|---|
| #865, #868 | #818 | 7 of 7 |
| #862 | #858 | 4 of 5 |
| #869 | #852 | 2 of 3 |
| #873, #875 | #872 | 4 of 4 |
| #876 | #852, #853 | 2 of 2 |

My brief and `worklog` both ask for the event before I return. I cannot see from these artifacts why it was skipped.

**What it costs.** Someone who audits the sprint from the worklog sees half of the copy review, and none on #818. Nothing marks
the gap: the scope record shows it only because it counts both. No verdict was lost, and no consumption, since my events carry no `usage`.

**The change I propose.** Not the rule again, but a place where its absence shows. In `copy-review`, the lens returns the URL of its
event beside the URL of its verdict, and the main session checks both before it dispatches the gate. The price is one more
read for each review. The cheaper alternative is to drop the event for a review whose verdict is posted, because the verdict already has the
head, the time and the finding; the worklog would then no longer show reviews by itself. Left as it is, its count of reviews cannot be trusted.

## What I would leave alone

- **"Truth blocks, craft advises."** The first reading found something false on 10 of the 12 pull requests, and no advisory held a merge.
- **The ranking kept apart from the composition.** The planning record shows where the owner's aim changed my order, and why.
- **A new reading when the head moves.** On #871 it found false text that the merge of the base had brought into play.
