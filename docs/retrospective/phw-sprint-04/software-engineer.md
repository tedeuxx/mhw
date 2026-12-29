# phw-sprint-04 — retrospective · software-engineer

commit: 529ab82181ad1f5ad0d8ea94a7d9eb23892ba1e7

fed-with: pull requests #861, #862, #869, #870, #871, #874 (diffs, commits, bodies, and the verdicts that my later commits answered);
the build worklog events on #852, #853, #857, #858, #859; `00-scope.md`

## Finding 1 — I write the exact list of cases of a behaviour in several places, and each fix leaves one of them false

**What I saw.** On #871 the README, the plugin README, ADR-0088, the plugin brief, `workspace/README.md` and the pull request body each
describe when the push hook refuses, stays silent or prints a line, several with "only" or a list meant to be whole. Three late commits
(`2f8c97e3`, `78f93c5e`, `9341a65a`) changed that behaviour, and each had to edit `ready-check.js` and the prose again. At `04f729d3` and
`78f93c5e` the copy verdict was `ADJUST` on a sentence of ADR-0088 or the plugin README that the code had just made false, and the lens
was open at `78f93c5e` because a `GIT_` case had dropped out of every text. #861 did the same with a count: "Two reasons give
`unavailable`" after a third was added, then "no cost and no agents" repeated in the ADR title, its index, its driver and a skill.

**What it costs.** #871 took 7 lens rounds, 7 copy verdicts (4 `ADJUST`) and 2 gate rounds. Across my six pull requests, 11 of 24 copy
verdicts were `ADJUST`; the blocking findings I read were sentences the code or the same change contradicted.

**The change I propose.** `quality-gate`, *What the change made false*, already tells the author to search for the old claim. It does not
tell the author to make fewer claims. Add to *The author's pass*: "The full list of cases of a behaviour is written in one place, the
decision record or the skill that owns it. Every other surface says what it does for the reader in one sentence, with no 'only', no count
and no list, and links there." It costs a reader of a README one click for the edge cases.

## Finding 2 — A rule I invented was listed in the pull request body, merged, and then refused by the owner

**What I saw.** #859 did not say what `scrum` does with a verdict that waits for the owner. In #870 I decided that the item is skipped,
listed it under "Choices beyond the Issue's words" and wrote in the body that the gate would judge whether #859 was enough. I did not return
it as a question. The gate passed it as following from the Issue's title. The owner then refused that one rule on a decision card
([#859](https://github.com/tedeuxx/phw/issues/859#issuecomment-8192480296)).

**What it costs.** A second pull request, #874: 17 files, +136 −96, 1 gate round, 2 lens rounds, 2 copy verdicts. The refused rule sat on
`rc/next` from 01:29 to 17:37 UTC, and release 13.3.0 would have carried it had #874 not landed first.

**The change I propose.** My brief already says never to invent a requirement, and I did not follow it; a second copy of that rule helps
nobody. The gap is after the slip: `quality-gate` has nothing on a list of choices beyond the Issue. Add to *The gate's review*: "A choice
beyond the Issue's words that changes when the loop waits for the owner is a question to him before the merge, not a reading for the gate."
The price: that pull request waits for his answer. Leaving it costs a repeat of #874 each time the reading is wrong.

## What I would leave alone

- The mutation check of new assertions. #861, #862, #869, #870 and #871 report it, and on #862, #870 and #871 the blocking findings I read
  were about behaviour in untried cases or about prose, not about a test that could not fail.
- The real pushes through the built plugin on #853, and saying in the body what was not measured.
- The `build` checkpoint: it is on #852, #853, #858 and #859. #861 has none on #857, and a comment on #852 already records why.

Not checked: I read no session record, so I do not know what searches the building runs made before each first head.
