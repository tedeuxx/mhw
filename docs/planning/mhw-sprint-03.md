# mhw-sprint-03 — planning

commit: f50327dc66621080c2219670c383072df7836b82
assembled: 2026-12-12 · repositories: tedeuxx/mhw. tedeuxx/tadeumendonca-io runs its own product-only sprints and is not part of this pool.

Loop mode: `scrum` in both repositories (`grep -m1 '^loop-mode: ' docs/loop-mode.md` in each tree).

## The pool as assembled

```
gh issue list --repo tedeuxx/mhw --state open --limit 300 --json number,title,labels,milestone \
  --jq '.[]|select(.milestone==null)|"\(.number)\t\([.labels[].name]|join(","))\t\(.title)"'
```

The query returned 20 unmilestoned open Issues, in four classes:
- **Eligible (3):** #564, #567, #624.
- **Awaiting the owner (10)**, `loop` without `ready`: #79, #131, #220, #224, #428, #466, #470, #531, #561, #597.
- **Blocked (5):** #26, #31, #32, #33, #251. #251 also carries `ready`.
- **No routing label (2):** #607 (`owner-action`) and #670 (no labels).

The query cannot see #574, which is carried over in mhw-sprint-02 and labelled `blocked`.

Proposals read from `docs/retrospective/mhw-sprint-02/`: 4 findings across 2 files (agents-lead, quality-assurance).

Funnel candidates: 0. mhw has no `docs/funnel-review/`, and funnel review does not apply here.

## The ranking as returned

`scrum-master`, dispatched once, returned:

1. #564 `loop`: tiebreak only; no ratified rule orders within this class.
2. #567 `loop`: tiebreak only; no ratified rule orders within this class.
3. #624 `loop`: tiebreak only; no ratified rule orders within this class.

Its process findings:
- None of the three carried `sp:N`.
- #624 conflicts with the owner's 2026-12-11 exclusion of the web console.
- #131, #220 and #224 carry `sp:N` but no `ready`.
- #670 is untyped.
- #607 may relate to #32 and #251.
- #564 and #567 may touch neighbouring skill surfaces.

It recorded under *What I could not see*: "No ratified rule orders within a class. The intra-class sequence above is a filing-order tiebreak (issue number ascending), not a ranking."

## The composition as proposed

| # | item | in/out | why |
|---|---|---|---|
| 1 | #564 published-voice social-post format catalog | in | eligible (`loop` AND `ready`); tiebreak only. No ratified rule orders within this class |
| 2 | #567 positioning-sync procedure as a skill | in | eligible; tiebreak only. No ratified rule orders within this class |
| 3 | #624 web console on localhost | out (proposed) | eligible, but the owner excluded the web console from the mhw-sprint-02 composition on 2026-12-11, with cloud compatibility as the priority |
| — | the rest of the pool | out | not eligible by predicate (no `ready`, `blocked`, or no routing label) |

## The activation log

Activation 1 (2026-12-12) offered three options:
- **Sem #624** (#564 and #567), recommended;
- **Os três**;
- **Nenhum agora**.

The owner answered «Sem #624 (Recomendado)». No retrospective finding was named for filing, so none becomes an Issue. That is the default.

The ruling on #624 is recorded on the Issue: https://github.com/tedeuxx/mhw/issues/624#issuecomment-7660716939

## The composition as confirmed

#564 and #567, in milestone `mhw-sprint-03` (number 3, created 2026-12-12T21:58:51Z with `milestone-create.py --description-file`). Both are admitted.

## Worklog snapshot

- **Repository:** tedeuxx/mhw.
- **Milestone:** number 3 (`mhw-sprint-03`).
- **Counting unit:** open Issues in the milestone, weighted by `sp:`.
- **Counted Issues:** #564 and #567 (2).
- **Commitment:** 4 story points (2 + 2). Provenance: planning poker, with agents-lead and quality-assurance dispatched in isolation, median.
- **Timezone:** America/Sao_Paulo.
- **Boundaries:** start `null`, end `null`.
- `docs/planning/mhw-sprint-03.worklog.json` is not written, for the same reason as in mhw-sprint-02: no acting context prepares worklog events.

## Estimates (planning poker, agents-lead and quality-assurance in isolation; median)

Both estimators returned identical figures: #564 sp:2 and #567 sp:2. These estimate the remaining work, not the original scope.

Both estimators found that each Issue's build is already merged into `rc/next`: #564 by PR #573 and #567 by PR #575. What remains:
- **#564:** the release, the install and a fresh-session canary.
- **#567:** a pointer in the consumer's brief.

Commit `457f458` (Refs #577, ADR-0066) moved `published-voice`, `funnel-review` and `positioning-sync` to the consumer project. That remaining work now resolves in the consumer repository.

## Estimation pendency this leaves

none.

## What could not be assembled

- **#564 and #567: possible split.** Both estimators would weigh one: close the mhw build half and track the consumer-side remainder on Issues in the consumer repository. Only the owner opens work, so this is left for him.
- **#574** stays in mhw-sprint-02, blocked on the owner's ruling on PR #586.
- **#670** carries no routing label, so it matches no class here.
