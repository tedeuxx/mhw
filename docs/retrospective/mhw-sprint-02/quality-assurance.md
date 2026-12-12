# mhw-sprint-02 — retrospective · quality-assurance

commit: e2ce143
fed-with: my `<!-- gatekeeper-verdict:` comments on tedeuxx/mhw PRs #665, #666, #667, #668, #669 and #671
(8 verdicts), the merge commits of those PRs (70ccb71, 08ef72f, b30c12e, 87d994d, 111dd5f, e2ce143),
the Issues they reference (#565, #442, #620, #621, #622, #623) with their comments, and the output of
the rite's step-2 column-0 round command on each PR:

| PR | gate rounds | lens rounds | ceiling (h) | gaps (h) |
|---|---|---|---|---|
| #665 | 2 | 1 | 0.64 | 0.34, 0.04, 0.26 |
| #666 | 1 | 2 | 14.00 | 0.07, 13.9, 0.03 |
| #667 | 2 | 2 | 0.66 | 0.05, 0.5, 0.08, 0.03 |
| #668 | 1 | 2 | 0.65 | 0.24, 0.28, 0.12 |
| #669 | 1 | 2 | 0.71 | 0.17, 0.42, 0.12 |
| #671 | 1 | 2 | 0.66 | 0.37, 0.25, 0.03 |

The figures are a lower bound (step 2, limit 2): a run that posted nothing is not in them.

## Finding 1 — A held merge (#666, hold 1) closed with no artifact showing the hold was discharged

**What I saw.** My only verdict on #666 is `APPROVE-PENDING-HUMAN` at head `94a7a12`, posted
2026-12-12T13:11:04Z, naming hold 1 (the PR changes the gate's own brief). Its own text says the merge
waits on the owner's comment authorizing it, after which the gate re-verdicts at the same head and
merges. The PR merged at 13:18:31Z, seven minutes later, as merge commit 08ef72f. After 13:11 the PR
carries no comment at all, and Issue #442's only recent comment is the 2026-12-11 "Isentar a nuvem"
ruling, which my verdict cites as covering the shape of requirement 3 and says outright that it
"authorizes no merge and discharges no hold". There is no second gate verdict, so step 2 counts 1 gate
round.

**The artifact that shows it.**
`gh pr view 666 --repo tedeuxx/mhw --json comments,mergedBy,mergedAt --jq '{mergedBy: .mergedBy.login, mergedAt, after: [.comments[]|select(.createdAt>"2026-12-12T13:11:05Z")]|length}'`
returns `mergedBy: tedeuxx`, `mergedAt: 2026-12-12T13:18:31Z`, `after: 0`.

**What it costs.** The record cannot tell apart the two stories that fit it: the owner merged it
himself (legitimate, and his to do), or an agent merged a held PR on a go given only in chat. Every
agent posts and merges through the same account, so `mergedBy` does not help (the residual the
`merge-authority` contract already names). The state table says a held merge is recorded by the owner's
own comment, cited by URL on a re-verdict's `authorization:` line. Here neither exists, on exactly the
hold that exists to stop the gate's authority growing without his visible consent. #667 shows the
route working (verdict at 14:41:42Z, owner comment, re-verdict citing it at 14:43:25Z, merge 14:43:30Z),
so the cost is not the rule. The cost is that one of the two held merges this sprint left no trace.

**The change I propose.** When the owner gives a go on a held PR in the session, the orchestrator posts
his words on the PR as it already did for the #442 ruling, and then dispatches me for the re-verdict
that cites it. If he merges in the browser himself, one line from him or the orchestrator on the PR
saying so closes the gap. Either way, the state table's artifact exists. **The price of leaving it:**
the next hold-1 merge reads the same way, and the only control on the gate's own mandate stays
unauditable after the fact.

## Finding 2 — The gate is dispatched without its two inputs: the round count, and a lens already closed at head

**What I saw.** Seven of my eight verdicts this sprint say the round count was "not supplied by the
dispatch, so it is unavailable". Only #665's second verdict had one. On #665 I was also dispatched
before any `agents-lead` marker existed on the PR. My first verdict (22:36:50Z, 6,338 bytes) ran the
full DoD and found it green, and its only outcome was `APPROVE-PENDING-HUMAN` on hold 2: a missing
reviewer. The lens marker landed 2 min 24 s later (22:39:14Z) at a different head, and I re-ran at
22:54:52Z. On the other five PRs the lens went first, and four of them took one gate round. The lens
markers also show it reached `OPEN` with a blocking finding before my first verdict on #666, #668,
#669 and #671. So the lens-then-gate order paid off where it was used.

**The artifact that shows it.**
`gh pr view <n> --repo tedeuxx/mhw --json comments --jq '.comments[]|select(.body|startswith("<!-- gatekeeper-verdict"))|.body|test("not supplied";"i")'`
over the six PRs returns `true` 7 times out of 8. The #665 timestamps are in the step-2 gaps above
(0.34 h to my first verdict, 0.04 h to the lens marker).

**What it costs.** One wasted gate round on #665, about a quarter of that PR's review wall-clock. More
important, the two-round budget in my brief cannot work: from round 3 I owe a decision request, and I
cannot know I am in round 3 without the count. The brief forbids me to guess it from earlier comments.
That would have mattered on the PRs that had several lens rounds plus a gate round, and it was never
tested this sprint because no PR reached a third gate round.

**The change I propose.** Every gate dispatch carries a short preamble: the round number for this gate
on this PR, and, on a harness diff, the URL of the `agents-lead` marker that is CLOSED at the current
head (or "none yet", in which case the gate is not dispatched). **The price of leaving it:** the round
budget stays a rule nobody can apply, and a gate dispatched too early keeps costing a full round to
report a precondition the orchestrator could have read with one `gh` call.

## What I would leave alone

- **The lens before the gate on harness diffs.** On four of six PRs the `agents-lead` lens found the
  blocking defect (a false persistence claim on #668, a red Docker run and an overstated coverage claim
  on #669, an e-mail mask regression on #671, an unrouted rule on #666) and the gate closed in one
  round after it. That is the division of labour working as designed.
- **The owner-evidence rule (#133) as practised on #667.** I refused to clear an owner-dependent
  acceptance criterion without his comment. The comment came, and the re-verdict cited it and merged,
  all within two minutes. The rule cost almost nothing and left a complete record.
- **The `owner-check:` line.** It was present on every verdict and posted on the Issues where it was
  not `none`. One inconsistency of my own: #620 received an install-time owner action from my
  14:41:42Z verdict, while that verdict's `owner-check:` line reads `none`. That is a wording slip to
  watch, not a rule to change.
