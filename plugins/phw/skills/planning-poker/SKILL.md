---
# managed-by: personal-multi-harness-workstation-configuration; source: method/skills/planning-poker/SKILL.md; plugin phw; do not edit, re-run the installer
name: "planning-poker"
description: "Run a planning poker estimation round, or diagnose why one produced theater instead of signal. Use when the agents estimate an item's sp:N weight, each dispatched in isolation with the median recorded, when sizing backlog items with a team, choosing between group-consensus estimation and a single person's gut call, or explaining why a session's numbers don't influence anything downstream. It names who estimates each type."
user-invocable: false
metadata:
  purpose: "give the estimating agents one consensus-estimation method, and say plainly what it buys and when a ceremony is not worth running at all"
---

The phw plugin loaded this skill: dispatch an agent that it names as `phw:<name>`.

# Planning poker

How a group sizes an item, and how to tell a real round from theatre.

Context: $ARGUMENTS

## In this loop

**The agents that work a type estimate it.** Each one is dispatched in isolation, without the others' numbers, and the median becomes the item's
label. There is no second vote. The isolation is the simultaneous reveal.

| Type | Who estimates |
|---|---|
| `product` | `product-lead`, `tech-lead`, `software-engineer`, `quality-assurance` |
| `content` | `product-lead`, `quality-assurance`, and where the project carries a content lane its writer and its reviewer |
| `loop` | `harness-engineer`, `software-engineer`, `quality-assurance` |

- **One label, `sp:N`, with one of six values: 1, 2, 3, 5, 8, 13.** Nothing checks the value, or that there is only one.
- **`scrum-master` never estimates.** The author of a `loop` description estimates it too, but never alone.
- **An item is estimated once its description is closed.** With an eligible item that has no `sp:N`, `/autonomy on`
  in `scrum` has the agents estimate it first and skips what still has none; in `kanban` it does not start.
- **The rate is points a week, never points a sprint.**

## A round

1. Every estimator picks a card in private: 0, 1, 2, 3, 5, 8, 13, 20, 40, 100, or `?` for "I cannot size this".
2. **Everyone reveals at the same time.** This is the technique; the cards and the scale are convention. Going round the table is not planning poker.
3. Where the numbers cluster, take the rough number and move on.
4. Where they diverge, **the outliers speak first**, to say what they saw that the others did not. Then vote once more.
5. **Two rounds at most.** A group that still does not converge has a scope problem: send the item back to its description.

## What it is for

**It builds the team's velocity over time; it does not size one item accurately.** One wrong number matters little. What matters is the same relative
scale, kept from sprint to sprint, so that last sprint's points can be planned against.

- The unit is a free choice. Never change silently what a 3 means.
- The result is the series over many sprints, not one session's number.
- A number that no later planning reads is a number nobody needed.

## When it is worth its cost

With people in a room, first ask whether the team needs a velocity at all: one person working now and then, or a team with no fixed iteration, does not.
Where it does, run the full round only on items whose estimates would plausibly diverge, and let one experienced estimate stand for the rest.

## Four ways it fails

None of them outranks the others: fixing one does not protect you from the rest.

- **Anchoring.** A strong voice says a number first, and the others converge on it.
- **A badly scoped item.** Nobody knows what they are sizing. The round can only expose that; it cannot fix it.
- **False, fast convergence.** People play close numbers to avoid a visible disagreement. A group that always agrees at once is probably not voting its
  real numbers.
- **The empty ritual.** The number is written down and never changes a priority or a plan.
