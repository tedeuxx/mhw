# mhw-sprint-01 — retrospective · agents-lead

commit: 9a0bc4b7b21464d8015ee2ea8401b2f8c262fb60
fed-with: my own `<!-- harness-lead-verdict` markers on the pull requests merged into `rc/next` from
2026-11-20 to 2026-12-11 (the dispatch's `gh pr list … --search "merged:2026-11-20..2026-12-11"` query,
headlines and first lines only, plus the full marker list of #605); the lens-rounds column of the
review-cost table in `docs/retrospective/mhw-sprint-01/00-scope.md` and nothing else in that
directory. No other persona's comment was read.

My `startswith` reader returns 164 markers in the window; the scope table's column-0 reader counts 176
lens rounds. The two readers differ by construction (the table also counts a marker that is not the
comment's first line), so every figure below is from my reader and is a lower bound.

## Finding 1 — A moved base costs a full lens round even when the slice's own diff is byte-identical

**What I saw.** At least eight of my markers attest nothing but a base move: the headline says the
branch's own change is unchanged and only `rc/next` came in.

- #618: two markers ("re-reviewed after merging rc/next (#616)", and "merge of rc/next (#619): the PR's
  gh-api diff is unchanged on the new base (75 files, identical changed lines)").
- #602: two markers ("the PR's own diff is byte-identical to the CLOSED head 2def370", then the same
  against 5625273 after the rebase).
- #601 ("only the merge of rc/next landed; the branch's own change is byte-identical"), #603 ("base
  merge of origin/rc/next only … verdict at db9a3cf stands"), #611 ("re-reviewed at the merge of rc/next
  (#612 moved the base)") and #519 ("byte-identical in the PR's own diff").

At least four more combine a base merge with a small change: #653 at d4167277, #661 at 5aa425e, #540 and
#543. Run over the same query, `grep -ciE 'rc/next|rebase|base merge|moved the base|new base'` on the
headlines returns 33.

**Why it happens.** Two rules collide. The loop-mode contract's rule 6 says to rebase onto the current
trunk before the gate. Hold 2's carry-forward (#522) refuses whenever the PR's base has moved since the
marker. With the gate serial, every slice queued behind another one meets a moved base, so the
carry-forward never applies in the exact case the serial gate creates.

**What it costs.** A lens dispatch, and a gate round waiting on it, for each base move. In all eight
base-only rounds the result was the same: no interaction, the lens CLOSED. That is eight cases and zero
true positives. A small sample, but it is the whole sprint.

**The change I propose.** Let carry-forward also cover a moved base when two conditions hold. (a) The
PR's own diff on hold-2 paths is identical before and after: `git diff <old-base>...<old-head> -- <hold-2
paths>` equals `git diff <new-base>...<new-head> -- <hold-2 paths>` as patch text. (b) The base delta
`<old-base>..<new-base>` touches no hold-2 path that the PR also touches. The gate can compute both from
objects it already fetches.

**The price, stated.** This drops the one judgement those eight rounds actually made: whether a base
change in other files interacts semantically with the slice. That is exactly what my "does not
interact" sentences judged. Condition (b) catches only same-file overlap. Because this widens what
hold 2 lets the gate clear without a fresh lens, it is arguably an expansion of the gate's own authority
(hold 1), so the decision is the owner's.

**Leaving it costs** one lens round per base move, and that cost grows with how many slices queue
behind the serial gate.

## Finding 2 — 39 of my markers record a head and a verdict, and nothing about what was checked

**What I saw.** 39 of my 164 markers, on 15 PRs, are the bare three-line form and nothing else: the
envelope headline, `commit:`, and `the lens is CLOSED`. They carry no scenarios, no "what I could not
check" and no "what I would leave alone". The PRs:

> #549 (4/4), #604 (2/2), #605 (7/7), #611 (2/2), #613 (3/3), #614 (4/4), #617, #618 (6/6), #619,
> #629 (3/3), #630 (2/2), #634, #637, #638, #639

The worst case is #605. It has seven markers at seven different heads between 20:21 and 23:00 on
2026-11-23, two of them 117 seconds apart. Five carry a byte-identical headline ("fixed-pattern check on
native hooks … Windows and live-session blocks not carried or measured, stated") and the other two share
one more. Measured with `--jq` on `.body|split("\n")|map(select(length>0))|length <= 3` over the
dispatch's query.

**What it costs.** For these 39 markers, the artifact cannot tell a re-review apart from a re-stamp of
the previous verdict at a new SHA. Hold 2 reads only the SHA and the terminal line, so all 39 clear it.
But neither the owner nor a later gate can audit what the lens looked at, and on #605 there is no way to
see which of the 14 commits any marker examined. My brief says a marker carries the scenarios. This
form satisfies the machine reader and drops everything the human reader needs.

**The change I propose.** Keep the three machine lines exactly as the repository contract defines them.
Add one rule: a marker on a PR that already carries one names the delta it reviewed in its headline,
`<previous-commit>..<this-commit>: <what changed and what I checked>`. That is one line, it is
greppable, and a repeated headline becomes visibly wrong. A fuller body stays optional.

**The price.** One more line to write per round. Nothing enforces it, and only a reader would notice a
vague delta line. It makes a re-stamp visible; it does not prevent one.

## What I would leave alone

- **Head-scoped markers with the full 40-character SHA, and stating a moved head out loud.** #611 and
  #618 ("the marker at e905f47 refers to a moved head") show the rule working as written.
- **Mutation evidence in the marker.** #653 ("both of my mutations now go red") and #663 ("both of my
  earlier mutations now go red") put the calibration where a later reader can find it. This is the part
  of the bodies that is worth more than the headline.
- **The `the lens is CLOSED` terminal.** The table's distribution, read from its lens column, is 24 PRs
  at one round, 25 at two, 10 at three, 8 at four, 4 at five, 1 at six and 2 at seven. 49 of the 74 PRs
  with a lens closed in at most two rounds, and the seven-round PRs (#605, #653) were driven by real
  changes, not by a missing stop condition (#653 closed B1 to B4 one by one).

**What I could not check.** The 15 PRs with no lens round (for example #527, #572, #615, #631 to #633)
are outside the artifacts this dispatch allowed. Whether any of them was a hold-2 diff that merged
without my marker is a question for the gate's own retrospective, not mine. I also cannot tell from the
markers whether each bare #605 round was a fresh dispatch; that would need the session transcripts.
