# phw-sprint-04 — retrospective · quality-assurance

commit: 529ab82181ad1f5ad0d8ea94a7d9eb23892ba1e7
fed-with: my 16 gate verdicts on #861, #862, #865, #866, #868, #869, #870, #871, #873, #874, #875 and #876; my 9 worklog
events on #852, #853, #857, #858 and #859 (none exists on #818 or #872); the review-cost table of `00-scope.md`. To check
them I also read the bodies of #870 and #874, the text and comments of #859, and the skills and briefs in `plugins/phw/`.

## Finding 1 — I approved the removal of an owner stop that the Issue did not name, and he then refused it

**What I saw.** #870 made the `scrum` drain skip a pull request whose verdict waits for the owner. Until then, that stopped
the drain. Its body said that #859 does not name this case, that the reading came from the Issue's title, and that the gate
should judge whether that was enough. I wrote "#859 is enough, and no change is needed", because the behaviour "follows from
the promise". I merged, and said that his answer on ADR-0087 would settle it. He accepted the rest and refused that part.

**The artifact that shows it.** [My verdict on #870](https://github.com/tedeuxx/phw/pull/870#issuecomment-8170465364), *The
narrowed phrase*; [his recorded answer](https://github.com/tedeuxx/phw/issues/859#issuecomment-8192480296), 15 hours after the
merge; [my verdict on #874](https://github.com/tedeuxx/phw/pull/874#issuecomment-8194219599), which put the stop back.

**What it costs.** #874: 17 files, one gate round, two lens rounds, two copy verdicts, a ceiling of 0.86 h. It had to land
before the v13.3.0 candidate, or the refused rule would have been released. The reversal came in time because he answered
before the release, not because the gate held anything.

**The cause.** `software-engineer` may not invent a requirement, and `definition-of-done` says that the gate does not supply a
missing criterion. Neither says what the gate does when the author declares such a choice openly. The harness text check
printed no `LOOSENED` line, because the protected words had not changed, only the modes that they apply to.

**The change I propose.** One rule in `quality-gate`, *What makes a finding blocking*: a diff that removes or narrows a stop
that waits for the owner, where neither the Issue's text nor a cited answer of his names that stop, fails *Scope*. A title or
an inference does not count. The repair is to keep the old stop and ask, so the rest of the slice still merges. On #870 that was
one row of the preflight. The skill is at its recorded size limit (22,542 characters), so the rule needs an equal cut.

**The price of leaving it.** The next inferred loosening merges on my reading, and is caught only if he answers before the release.

## Finding 2 — Half of my verdicts have no worklog event, and nothing on the tracker says so

**What I saw.** My brief says to record my own event before I return. I posted 16 verdicts, and 8 have an event. The other 8 are
the three on #865, the two on #868, and those on #873, #875 and #876. Four of those five pull requests come from one branch,
`claude/project-thread-6v8m9z`; #875 is the release candidate. On every other branch, each verdict has its event.

**The artifact that shows it.** The comments of #818 and #872 hold no event with the persona `quality-assurance`, and none on
#852 or #853 names #876. `00-scope.md` counts 9: the 8, and one check after the merge of #861. A verdict is posted before
its event, so it cannot report the miss; I did not see what those runs returned to the session that dispatched them.

**What it costs.** No review was lost: each verdict is on its pull request, with its head. The audit trail is wrong, though. A
reader who counts reviews by the worklog finds no gate on #818, which changed the merge contract, nor on the release. The
event is also my only record of the `run_id`, so the tracker does not tie those 8 reviews to a session.

**The cause is not determined.** One thread accounts for the pattern, which suggests its dispatches. My artifacts do not hold
the dispatches, so I cannot confirm it.

**The change I propose.** In the `quality-assurance` brief, the return line becomes: the verdict's URL, literal and head,
**the URL of your worklog event, or why there is none**, and whether you merged. The rule exists already; this makes a miss
visible to the session that dispatched me, while it can still be repaired. No hook and no new check.

## What I would leave alone

- **The re-reviews after a `REQUEST-CHANGES`.** All three (#865, #868, #871) named something false or unmet, and I sent
  none of them back a second time. That counts my own rounds only: before my next verdict, the lenses sent back one repaired head
  on #868 and two on #871. On #868 it was one sentence, which the copy lens had marked advisory. That strictness cost a round, and
  `definition-of-done` asks for it.
- **Mutating the source on a separate clone.** On #861 and #862 it found conditions that no test
  held, where CI was green.
- **Pull requests that mainly mark a record `accepted`** (#866 and #876, eight verdicts between them). #866 also closed #857, and the
  copy lens found two blocking errors in the first head of #876. Look again if the next sprint repeats it.
- **The round number.** No dispatch gave me one, and only the second verdict on #871 states a round. I sent no pull
  request back twice, so the gate's two-round budget was never tested.
