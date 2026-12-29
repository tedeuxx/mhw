# phw-sprint-04 — planning

commit: dc5994a1749393fbb594172003e5c8e26edf21e2
assembled: 2026-12-28 · repositories: tedeuxx/phw

Loop mode: `scrum`. The owner said on the same day that a sprint sets the priority and that work does not wait for it to
close; Issue #859 brings that to the rules.

## The pool as assembled

Read through GitHub's API from the open Issues of the repository.

- **Taken:** #818, #852, #853, #854, #857, #858, #859, #798 and #821.
- **Stage 2, not in this sprint:** #820 and #819 (evals and live reviewers in continuous integration).
- **Queued by the owner after stage 2:** #811, #855 and #856. #855 and #856 have a first build that is not pushed.
- **Waits for one run, not for work:** #849. Its two eval cases run once.
- **Not eligible, with no `ready`:** #860, #863, #864, #839, #749, #701, #755, #757, #758 and #759.
- **An act on the owner's Mac:** #691, after 2027-01-11.

## The ranking as returned

`product-lead`, dispatched once, returned this order. The sprint had no order of record yet, and none of the five had `sp:N`.
This is a summary, not its text word for word:

1. #818 `loop`: judgement. It saves the 15 to 30 minutes its Issue measured per base move, and #852 waits for it.
2. #820 `loop`: judgement. The workflow already runs from `main`, so the proofs can start.
3. #849 `loop`: judgement. Merged; open only until its two eval cases run once.
4. #850 `loop`: judgement. Merged; the post-merge step closes it.
5. #819 `loop`: judgement. It informs and clears no merge, so waiting costs least.

It also gave a build order, as if these eleven were `ready`: #818, #811, #852, #820, #856, #855, #853, #854, #821 with #798, #819.
It left out #849 and #850, already merged. For #701, #749, #755, #757, #758 and #759 it proposed one closing pass instead of
build work, with the checks that need the Mac moved into #691.

Candidates from earlier retrospectives, none filed:
- a harness review that does not say what it checked (mhw-sprint-01);
- a harness review before CI ends (mhw-sprint-02);
- a personal-data mask replaced without comparing it with the old one (mhw-sprint-02).

Process findings:
- mhw-sprint-03 ran only its planning rite.
- `changelog-review` had no run.
- `new-issue` counts the owner's words quoted by the project chat, and nobody checks the quote.

## The composition as proposed

The first proposal was wider and included #811, #855 and #856. The owner changed the aim: the sprint makes sure that the
mechanisms that prove phw is followed exist, and evals in continuous integration are the second stage of the roadmap.

The composition after that change came from the project chat's session, not from the ranking. It added three items that the
ranking had named without an order, because they had no Issue yet: the cost of a thread on its Issue, the follow-up panel, and the weekly `scrum` that replaces the mixed
mode. They are now #857, #858 and #859. The other six keep the relative order that `product-lead` proposed.

- #852 follows #818, because both edit the same files.
- #853 follows #852.
- #854 waits for a release that carries #852.
- #857, #858 and #859 run in parallel.
- #821 and #798 are measured after the release.

## The activation log

- **2026-12-28, 13:46 UTC:** the owner set the aim above, in the project's chat.
- **2026-12-28, 13:46 UTC:** the composition was put to him as nine items, three of them not filed yet, with #820 and #819 as
  stage 2 and the rest in the queue. He answered «sim». That answer also marked #798 and #821 `ready`. #857, #858 and #859
  were opened right after.

## The composition as confirmed

In milestone [phw-sprint-04](https://github.com/tedeuxx/phw/milestone/5), created on 2026-12-28 and due on 2027-01-04, in this
order: #818, #852, #857, #858, #859, #853, #854, #821, #798.

## Worklog snapshot

- **Counting unit:** open Issues in the milestone.
- **Counted Issues:** 9.
- **Commitment:** `null`. Only #858 carries an estimate (`sp:8`).
- **Boundaries:** start `null`, end 2027-01-04, the milestone's due date.
- `docs/planning/phw-sprint-04.worklog.json` is not written: with one estimate in nine Issues there is no commitment to count
  against.

## Estimation pendency this leaves

Eight of the nine Issues have no `sp:` label: #798, #818, #821, #852, #853, #854, #857 and #859.

## What could not be assembled

- The pool was read again after the composition was confirmed, at the commit named above, so an Issue opened in between is in
  the lists above.
- #701, #755, #757, #758 and #759 carry no type label, so they match no class here.
- mhw-sprint-03 left no retrospective, so there was no finding of it to consider.
