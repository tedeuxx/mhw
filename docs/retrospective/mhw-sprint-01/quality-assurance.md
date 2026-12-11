# mhw-sprint-01 — retrospective · quality-assurance

commit: 8be303fd2f2a9611361e503c9f760ba2a0f4a532
fed-with: my own `<!-- gatekeeper-verdict` comments on the 89 pull requests merged into `rc/next`
from 2026-11-20 to 2026-12-11 (read with the dispatch's `gh pr list … --search "merged:2026-11-20..2026-12-11"`
query); the per-PR gate rounds and ceilings in `docs/retrospective/mhw-sprint-01/00-scope.md`
(review-cost table only); PR #586's comment record and Issue #574, which my verdict on #586 touches.
No other persona's comment is used as evidence beyond what my verdicts quote.

## Finding 1 — A held merge reached `rc/next` with no clearance verdict and no cited authorization (#586)

**What I saw.** My only verdict on #586 is `APPROVE-PENDING-HUMAN` at `b43f68e…`, hold 1 (an expansion
of the gate's own authority: the diff edits hold 2), posted 2026-11-24
(https://github.com/tedeuxx/mhw/pull/586#issuecomment-7118151588). It names what clears it: an owner
comment authorizing that head, then my re-verdict citing it, then my merge. None of the three exists.
The PR merged on 2026-12-05 at that head. Its comment record has nothing after my verdict, it has zero
reviews, and Issue #574 carries only the `ready` ruling and is still open.

**The artifact that shows it**, and the command is calibrated: it returns #586, the site I found by
reading, and none of the other 88 pull requests, all of whose newest verdict is `APPROVE-AND-MERGE`
naming the merged head.

```
gh pr list --repo tedeuxx/mhw --state merged --base rc/next --search "merged:2026-11-20..2026-12-11" \
  --limit 200 --json number,headRefOid,comments --jq '.[] | .headRefOid as $h
  | ([.comments[]|select(.body|startswith("<!-- gatekeeper-verdict"))|.body|split("\n")] | last) as $v
  | select(($v[1] != "APPROVE-AND-MERGE") or ($v[2] != "head: "+$h)) | "\(.number) \($v[1]) \($v[2])"'
# -> 586 APPROVE-PENDING-HUMAN head: b43f68eb7f16dd96d1d9ce50753c735972a841d0
```

**What I cannot tell.** Who merged it. Agents post and merge through the owner's own account, so
`mergedBy` reads the same for his hand and for an agent's. If he merged it himself, the merge is his
right and only the record is missing. If an agent merged it, the gate's one unconditional hold was
crossed. The record does not distinguish the two, and that is the defect.

**What it costs.** Hold 1 exists so that a change to what the gate may do is never ratified by the gate
alone. Here the change is in `rc/next` and will ride the next release candidate with nothing on record
saying the owner saw it. One in 89 in this window. It is also the case where the cost is highest. It
happened after #608 (merged 2026-11-23) removed `mhw delivery merge`, the one route that refused a merge
without a clearance verdict at the head. Since then, nothing refuses it.

**The change I propose.** Run the command above as a step of the merge skill before every merge, and at
session end over the window. It is read-only, needs no new token scope, and turns a silent merge on a
pending verdict into a visible line. Separately, the owner states on #586 whether he merged it. If he
did, his comment is cited there after the fact. If he did not, the merge is reverted out of `rc/next`
before the next release candidate. **The price of leaving it:** a held merge is indistinguishable from
a cleared one in the record, and the next one will be found, as this one was, only if someone happens
to run the query.

## Finding 2 — About one extra gate round in four was a base move, not a defect

**What I saw.** Of the 123 gate rounds, 89 were first rounds, which leaves 34 extra. At least nine of
those 34 re-attested a head whose only change was a merge of `rc/next`:

- the second `APPROVE-AND-MERGE` on #519, #527, #557, #558, #559 and #602;
- the third on #560;
- the second on #575, whose first approval "did not merge because `rc/next` moved"
  (https://github.com/tedeuxx/mhw/pull/575#issuecomment-7117264483);
- round 3 on #608, a `REQUEST-CHANGES` whose stated reason is "This is not a finding on the content"
  (https://github.com/tedeuxx/mhw/pull/608#issuecomment-7117339731).

The second verdict on #529 is mostly the same thing, plus a five-line docs edit. On #519 the base move
also refused the lens marker's carry, which cost a lens round as well.

**The artifact that shows it.** Each of those verdicts opens with "Re-review after a base merge",
"Re-verdict at the new head" or the equivalent, and then proves the same thing: the head is a two-parent
merge of the approved head and the base tip. On #529 I recorded the decisive check in one line: its tree
equals `git merge-tree --write-tree <approved head> <base tip>`, so no hand resolution exists.
In the review-cost table the stack #557 to #560 shows the cause. All four were approved between 00:04
and 00:43 on 2026-11-23 and re-approved 19 to 21 hours later. Their ceilings are 19.28 h to 21.53 h,
for slices whose first verdicts each took under an hour.

**What it costs.** Nine gate dispatches, each reading a full brief to verify a merge that changed none
of the PR's own files, plus a lens round where the carry was refused. It also adds queue time:
approving ahead of the merge creates a stack of approvals that the next merge invalidates. That is the
serial gate being broken in practice: four pull requests were "approved" at once and merged one at a
time.

**The change I propose, cheapest first.** Dispatch the gate only for the pull request that merges
next, and merge it in the same step. Rebase or merge the base before the dispatch, not after the
approval. This is ordering only and touches no rule.
If that ordering cannot hold, the alternative is a mechanical carry: a clearance verdict carries
across a head whose only change is a base merge, when the merge-tree equality above holds and the PR's
own file list and content are unchanged. That loosens what a merge requires, so it is hold 1 and the
owner's to ratify. **The price of leaving it:** about a quarter of extra gate rounds keep paying for a
merge commit, and every approved-but-unmerged pull request keeps going stale under its neighbours.

## What I would leave alone

- **Head-scoped verdicts.** Finding 2 is a cost of how pull requests are ordered, not of scoping. The
  scoping is what made #586 detectable at all.
- **The multi-round `REQUEST-CHANGES` chains on #605 and #608.** Each round closed the previous
  blocker and found a different one, and none of them was a further example of a class already
  named. The class-enumeration rule (#523) was not the gap there.
- **The owner-evidence rule.** #618, #635 and #653 each went from `APPROVE-PENDING-HUMAN` to a
  cited `authorization:` line, then to the merge, as designed.

One self-observed slip, reported rather than filed: my final verdict on #653 put an orchestrator's
correction comment on an `authorization:` line. The rule says an orchestrator's prose is never that
evidence. The verdict did not rely on it to discharge anything, but the line should have been prose.
This reached its conclusion once. A second reading would have re-run the Finding 1 query against
`main` as well as `rc/next`.
