# mhw-sprint-02 — planning

commit: a41710b (origin/rc/next)
assembled: 2026-12-11 · repositories: tedeuxx/mhw only (tadeumendonca-io runs its own sprints) · loop-mode: scrum

## The pool as assembled
- carried over from mhw-sprint-01: 36 open Issues, reconciled by quality-assurance against rc/next a41710b — 12 delivered and closable, 15 delivered awaiting an owner check, 3 partial, 1 not started, 5 owner-blocked
- unmilestoned: 24 — eligible 8, awaiting the owner (no `ready`) 9, blocked or owner-action 6, excluded by the owner 1 (#624; #79 is also excluded)
- proposals read from docs/retrospective/mhw-sprint-01/: 6 findings across 3 files; none filed (default)
- funnel candidates: 0 — mhw has no docs/funnel-review/

## The ranking as returned
scrum-master: every eligible item is `loop`, so no ratified rule orders them; the sequence is a filing-order tiebreak, not a ranking. Process findings: 27 delivered Issues still open; #129, #564, #567 have a moved premise; #577, #578 wait on another tracker; 11 of 12 eligible items had no estimate.

## The composition as proposed
| # | item | in/out | rule |
|---|---|---|---|
| 442 | Portable suite in a native-arch container | in | eligible; tiebreak only |
| 565 | Move agent-facing instructions out of the consumer's private README | in | eligible; tiebreak only |
| 574 | Hold 2 recognises the method repository by a path | in | eligible; tiebreak only |
| 620–623 | Runtime 1/5–4/5 | in | eligible; blocking order stated in each body (#620 → #621 → #622 → #623) |
| 131 220 224 428 466 470 531 561 597 | awaiting the owner | in at activation, then out | loop intake (agents-lead, 2026-12-11) found all nine delivered on rc/next; what remains is owner acts; `ready` withheld |
| 577 578 | partial | out, `blocked` | wait on tadeumendonca-io#852/#855 and the canary |
| 129 564 567 | moved premise | out | targets moved to the consumer by #663 / ADR-0066; the owner closes |
| 12 delivered | — | closed | quality-assurance closed #609 #606 #598 #580 #556 #555 #553 #551 #441 #437 #431 #430 with per-criterion evidence |
| 15 owner-check, 5 owner-blocked | — | out | owner acts |
| 607 251 33 32 31 26 | blocked / owner-action | out | not eligible |
| 79 624 | web console | out | excluded by the owner |

## The activation log
Activation 1 (2026-12-11): three options — Núcleo (7 items), Tudo (16 items), Só limpeza. The owner answered «Tudo, 16 itens». The milestone was created and the 16 admitted. Loop intake then showed the nine non-ready items delivered, so they were taken out of the milestone; the composition that drains is the seven eligible items. No second activation: removing delivered items changes no scope the owner traded.

## The composition as confirmed
#442 #565 #574 #620 #621 #622 #623 (milestone mhw-sprint-02, number 2).

## Estimates (planning-poker, agents-lead and quality-assurance in isolation; median)
#442 sp:8 · #565 sp:2 (prior) · #574 sp:1 (already delivered by #586; closing only) · #620 sp:13 · #621 sp:8 · #622 sp:5 · #623 sp:3. Both estimators returned identical figures.

## Estimation pendency this leaves
none.

## What could not be assembled
- #574 was delivered by PR #586, whose merge into rc/next carries no release verdict (retrospective finding 1); its closure waits on the owner's ruling on #586.
- #620 states "Blocked by #470"; intake found #470 delivered on rc/next, with ADR-0050 still proposed.
- #620 at sp:13: both estimators suggest weighing a split; a split is new work only the owner opens.
