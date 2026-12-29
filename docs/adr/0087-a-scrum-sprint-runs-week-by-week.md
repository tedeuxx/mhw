# ADR-0087: A scrum sprint runs week by week, and stops only for a verdict that waits for the owner

- **Status:** ~~proposed~~ accepted (2026-12-29; the owner's answer on a decision card, «Aceitar, mas parar no que é meu»,
  recorded on [#859](https://github.com/tedeuxx/phw/issues/859#issuecomment-8192480296))
- **Deciders:** the owner, through his decisions of 2026-12-28 on [#859](https://github.com/tedeuxx/phw/issues/859)
  and on its decision card; written by the developer lane for #859
- **Date:** 2026-12-28
- **Amends:** [ADR-0056](0056-sprint-admission-is-offered-to-the-owner-never-automatic.md), whose offer it retires, and
  [ADR-0043](0043-backlog-grooming-batch-confirmation-and-scrum-for-mhw.md), whose `scrum` sprint gets a date

## Context and problem

The owner plans week by week and wants the work to flow as fast as it can. In his words:

> «sprints podem ser planejados semana a semana, porém o objetivo é trabalhar asap e não contar com toda delimitação. eh
> uma mistura de scrum e kanban.»

`scrum` gave him most of it. It set no date, it left open work undefined at the end of a week, it asked him about each
Issue filed midweek with *Admit* recommended (ADR-0056), and one item without an estimate stopped the whole drain. On the
midweek Issue he said that it «deveria esperar o próximo sprint», and on unfinished work he chose, on a decision card,
that it returns to the queue and that he decides again at the next planning.

## Decision drivers

- The work of one item that waits must not hold the others, ~~whatever it waits for~~ unless what it waits for is the
  owner's ok on its verdict (2026-12-29).
- Nothing enters a running sprint without the owner: the rule that ADR-0056 kept stays.
- No third loop mode where the difference is a date and two defaults.
- No new mechanism: a GitHub milestone already has a due date, and it was unset (measured on #859). That nothing native
  ends a sprint is assumed.

## Considered options

1. **Change `scrum` (chosen).** Planning sets the date, the sprint ends on exhaustion or on it, and midweek Issues wait.
   Trade-off: every project that declares `scrum` gets the change with the plugin.
2. **A third mode, `scrumban`.** #859 first proposed it. Rejected: once the owner ruled that a midweek Issue waits, the
   pool, the entry rule and the trigger were `scrum`'s, and a new value would add a branch to every reader.
3. **A scheduled job or a hook that ends the sprint on the date.** Rejected: the workstation adds hooks only for
   existential risk (ADR-0035), and nobody asked for one. The accepted price is that nothing fires by itself.
4. **Skip an item whose verdict waits for the owner too**, so that no item ever stops the drain. The first version of this
   record proposed it. Refused by the owner on 2026-12-29: the card he chose said «Mantém prazo e fila, mas o trabalho para
   quando um item espera seu ok. Nada passa batido, só que a sprint trava com você fora.»

## Decision outcome

Option 1. The wording in force is in the skills: `sprint-coordination`, *The end of the sprint*; `github-milestones`,
*The due date*; `sprint-planning`; `autonomy`; `new-issue`; and `workflow`, *The loop-mode contract*.

- **The date.** Planning sets the milestone's `due_on`, seven days after the planning day by default, the same in every
  repository of the sprint. The owner may name another.
- **The end** is the first of: no item in the sprint can be worked, or its date. From the date on nothing new starts, work
  in flight finishes, the other open items return to the pool without a milestone, and the closing rites start. The next
  planning follows them without waiting for a date.
- **Midweek.** An Issue filed or made `ready` while a sprint runs waits for the next planning, and nobody asks. The owner
  can place one by naming it. **Never automatic** stands, as ADR-0056 recorded it.
- ~~**One item never stops the drain.** The agents estimate first; an item that is `blocked`, not `ready`, without an
  estimate or with a verdict that waits for the owner is skipped and named. A held pull request stays held.~~ (first
  version, refused in part on 2026-12-29)
- **Only a verdict that waits for the owner stops the drain.** While an item of the sprint has one at its current head,
  the drain does not enter, or starts nothing new; work in flight finishes; the item is put to him, and the drain goes on
  once he has answered. It keeps the sprint open until the date; then the pull request stays open and held and its item
  returns to the pool. The agents estimate first, and an item that is `blocked`, not `ready` or without an estimate is
  still skipped and named; the card did not ask about these.
- **`kanban` is unchanged**, its preflight included.

## Consequences

- Good: the drain goes on while an item is `blocked`, not `ready` or unestimated, nothing that waits for the owner's ok is
  passed over, and a sprint has a day on which he decides again.
- Bad: with the owner away, one held verdict stops the sprint until he answers or the date comes.
- Good: the admission question, its candidate block, its marker and its preflight row are removed.
- Bad: nothing fires the date or the rites. A session reads the date; with no session, the sprint stays open.
- Bad: items that return to the pool leave the milestone, so its committed total and `/autonomy status` no longer count
  them. A line in the milestone's description names them.
- Bad: an owner who is away when an Issue arrives is no longer reminded of it before the next planning.
- Bad: the rites leave a gap between two sprints. #859 measures it in the first real sprint, which needs a release first.

## Links

- [#859](https://github.com/tedeuxx/phw/issues/859), [#532](https://github.com/tedeuxx/phw/issues/532)
- [ADR-0056](0056-sprint-admission-is-offered-to-the-owner-never-automatic.md),
  [ADR-0043](0043-backlog-grooming-batch-confirmation-and-scrum-for-mhw.md),
  [ADR-0035](0035-workstation-blueprint-reconciliation.md)
