# phw-sprint-05 — planning

commit: 7f604b09b57eb2408091b373780a110d6911ed8f
assembled: 2026-12-29 · repositories: tedeuxx/phw

Loop mode: `scrum`, read from `docs/loop-mode.md`.

## The pool as assembled

eligible: 6 · awaiting the owner: 9 · content (not drained): 0
proposals read from `docs/retrospective/phw-sprint-04/`: 8 findings across 4 files, and one change to ADR-0087

- **Eligible:** #854, #859, #858, #820, #849, #819. #854 still carries `blocked`, whose cause is gone; the owner was asked to
  remove the label. Until he does, it is out of the pool by the predicate.
- **Awaiting the owner, with no `ready`:** #877, #811, #856, #855, #864, #860, #863, #839, #749.
- **In no class:** #701, #755, #757, #758, #759 and #867 carry no type label. #691 is an `owner-action` for his Mac.
- **Funnel candidates:** none. The project carries no content lane.

## The ranking as returned

By `product-lead`, dispatched once. The ranked list, word for word:

1. #854 `loop` `sp:` none — require `review/issue` to merge into `rc/next` — it turns "phw is followed" from a visible status into a lock. Price: it needs at least four more pull requests, one going red to green, plus one use of the way out and the owner's ruleset act, so it finishes late — judgement
2. #859 `loop` `sp:` none — one real `scrum` sprint on v13.3.0 — running this sprint is the proof, so it adds almost no work. Price: part of its evidence is this sprint's own end, so it probably cannot close inside it — judgement
3. #858 `loop` `sp:8` — five days of the panel reader's counts against GitHub — the scheduled task carries it to 2027-01-02. Price: a missed or hand-corrected day restarts the five days; the second person's run has no one named — judgement
4. #820 `loop` `sp:` none — make `evals/method` required — stops a worse skill from merging. **It is the first item to build**: its pull requests also feed #854. Price: a new noise measurement and a deliberately broken skill spend the owner's model allowance; if the noise is worse than ADR-0062's, it stops for a decision — judgement
5. #849 `loop` `sp:` none — cloud first; the rule is merged and the two eval cases must run once — the cases reached `main` with v13.3.0. Price: one run. Below #820 because a skill change there may run them — judgement
6. #819 `loop` `sp:` none — live reviewers for pull requests into `main` (draft #802) — it informs and clears no merge, so waiting costs least. Price: #802 conflicts with its base and is `gate-authority`, so its verdict **stops the whole drain** until he comments — judgement

It advised taking 1 to 5 and leaving #819 out, because #819 needs an environment token whose known route is a terminal, and the
owner is away with a phone until 2027-01-11. It would ask him for `ready` on #877 and #811 now, with #811 built last.

Process findings, summarised:

- #854, #858 and #859 may return to the pool again at the end of this sprint.
- #858 asks for a second person's run, and nobody is named. No daily comment is on the Issue yet.
- #859 asks to see an item without an estimate skipped, and the agents now estimate first, so that case may never occur.
- Five of the six have no estimate.
- One ruleset act could serve #854 and #820.
- Three candidates of earlier sprints are still not filed (`phw-sprint-04.md`).

**The candidates**, none an item: `product-lead` would file five and leave one.

| Candidate | From | Its advice |
|---|---|---|
| An item that waits only for proof in use is proposed in the next sprint by default (ADR-0087) | the owner's answer that ended phw-sprint-04 | file |
| Removing a stop that waits for the owner needs his word | `quality-assurance` 1, `software-engineer` 2 | file as one |
| A reviewer returns the URL of its worklog event, or why there is none | `product-lead` 2, `quality-assurance` 2 | file as one |
| The harness lens is renewed once, when the head stops moving | `harness-engineer` 1 | file |
| Closed claims and full lists of cases | `product-lead` 1, `software-engineer` 1 | file as one |
| The harness lens asks for the whole class | `harness-engineer` 2 | wait for a second case |

## The composition as proposed

| # | item | in/out | what decided it |
|---|---|---|---|
| 1 | #854 | in | ranked first; enters once `blocked` is off |
| 2 | #859 | in | ranked second |
| 3 | #858 | in | ranked third |
| 4 | #820 | in | ranked fourth, the first to build |
| 5 | #849 | in | ranked fifth |
| 6 | #877 | in | needs the owner's `ready`; its description was closed on 2026-12-29 |
| 7 | #811 | in | needs the owner's `ready`; he had queued it after stage 2, and `gate-authority` holds it for his comment |
| | #819 | out | ranked last; needs a token whose known route is a terminal |
| | #856, #855 | out | the owner queued them after stage 2 |
| | #864, #860, #863, #839, #749 | out | no `ready`, and `product-lead` would not ask for it now |

All seven are `loop`. Proposed due date: 2027-01-05.

## The activation log

- **1, 2026-12-29:** put to the owner on a decision card in the project thread, with three options: only the five that are
  ready, the seven above (recommended), or eight with #819. He chose the eight, with #819: «As oito, com a 819 (QA ao vivo)». That answer also marked #877 and #811 `ready`.

## The composition as confirmed

In milestone [phw-sprint-05](https://github.com/tedeuxx/phw/milestone/6), created on 2026-12-29 and due on 2027-01-05, in this order:
#854, #859, #858, #820, #849, #877, #811, #819. #819 goes last, where the ranking had it below the other five eligible items.

The card told him that #819 may stop until he is back, because its known route needs a token made in a terminal.

## Worklog snapshot

- **Counting unit:** open Issues in the milestone.
- **Counted Issues:** 8.
- **Commitment:** `null`. Only #858 carries an estimate (`sp:8`).
- **Boundaries:** start `null`, end 2027-01-05, the milestone's due date.
- `docs/planning/phw-sprint-05.worklog.json` is not written: with one estimate in eight Issues there is no commitment to count
  against.

## Estimation pendency this leaves

Seven of the eight Issues have no `sp:` label: #811, #819, #820, #849, #854, #859 and #877. #854 also carries `blocked`, so a drain
skips it until the owner removes the label.

## What could not be assembled

- Which files #820 and #819 would touch against each other: not assessed.
- The live rulesets and the environments' settings were not read.
- That the owner can apply a ruleset from a phone is assumed.

## The due date took two calls

`github-milestones` gives `due_on=<date>T00:00:00Z`. Sent for 2027-01-05, it read back as 2027-01-04. `T12:00:00Z` read back as
2027-01-05. The read-back that the skill asks for caught it, and the call goes to #859 to be repaired.
