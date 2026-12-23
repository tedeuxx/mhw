---
name: "copy-review"
description: "Get the words and images a change publishes reviewed before the gate, and prove on the pull request that it happened. Holds what makes a diff owe a copy review, the artifact that records it and its exact format, how it is carried to a new head, what the gate does when it is owed, missing or carries findings, and how `BLOCKING`, `ADVISORY` and `ESCALATE` read. Use before dispatching `quality-assurance` on a pull request, when dispatched as the copy lens on a diff, or when judging the published-content criterion. Not for how the lens judges whether a sentence is true (see the `product-lead` brief), for the other criteria (see definition-of-done), or for who merges and the holds (see github)."
user-invocable: false
purpose: "make sure nothing a reader sees is merged without a review of what it claims, and that the review is on the pull request in the reviewer's own words, where anyone can check it against the head it covers"
---

Get what a change publishes reviewed, and prove it on the pull request.

Context: $ARGUMENTS

## Who does what

- **The main session** decides from the diff whether a review is owed, dispatches the lens, and checks that its
  verdict is on the pull request, all before it dispatches the gate.
- **`product-lead`** is the copy lens. It posts its own verdict: whoever acted writes the record. How it judges is in
  its brief.
- **`quality-assurance`** decides for itself whether a review was owed, checks the artifact, and refuses when
  it is owed and not there. It never supplies it.

There is one lens, whatever the length: a label, a link preview's title and a long article get the same one.

## When it is owed

**The diff changes words or images a reader sees, a person or a machine**, on the product, in a crawler's card
or on any outside surface the work publishes to. Where they live does not matter: prose, a data field, a meta tag, alt text, a preview image, `robots.txt`, a literal in a component, a constant
that a generator writes into a post, generated output, output visible only in a preview.

- **When you cannot tell, it is owed.**
- **Read the diff at its full current head.** Take `headRefOid` and `baseRefName` from
  `gh pr view <n> --json headRefOid,baseRefName`, then read
  `git diff --no-renames origin/<base>...<head>`.
- **It is a rule, not a list.** The Issue's type, the `reader-facing` label, a file extension and a
  repository's list of content paths are signals, and none of them settles it. A list misses the next file
  nobody thought to add, and no check can notice an omission.
- **The type never exempts a diff**, `loop` included. Only `content` can change what is owed, as follows.

**On a `content`-typed diff no copy verdict is owed**, where the project carries a content lane: that
lane's own reviewer repairs the draft in place. The artifact is that review's file on the branch,
`docs/content-review/<slug>.md`, at the head under review. Do not dispatch the lens there.
**Where the project carries no such lane, a `content`-typed diff owes a copy verdict like any other.** "In the
lane" below means the first case only.

## The main session: before the gate

**Do not dispatch `quality-assurance` until the artifact the diff requires is on the pull request.**

1. **Dispatch `product-lead` as the copy lens.** Where the project's root brief gives it a market rule, name
   that brief's path and section in the dispatch.
2. **Check that its verdict is on the pull request**, in the format below and at the current head. If it names
   another head, apply *Carrying it to a new head*. If it is not there, dispatch the lens again; the gate waits.

**Never post, restate or summarise the verdict for the lens**, not even when its comment was refused.

## What the lens posts

**One pull request comment, posted by the lens itself before it returns**, in the format below. It is the one copy on
the pull request. The lens returns the comment's URL and its verdict. The comment command is in `shell`, *A shell
limited to a list*.

**Before sending, read it once.** Never quote, paraphrase or reconstruct private-directory, client, employer or
personal material, or a secret.

The comment carries exactly one verdict, `APPROVE`, `ADJUST` or `ESCALATE`; the full
40-character head it read; both classes, `BLOCKING` and `ADVISORY`, each with its findings or `none`; nothing that depends on context only the
lens can see; and nothing from a private directory, which is referenced by pointer.

- **A later verdict names any earlier `BLOCKING` finding that it drops, and says why.** One it does not name still
  stands. Read the earlier copy verdicts on the pull request before you write yours.
- **A long verdict is posted whole**: folded in `<details>`, or, past the forge's comment
  limit, continued in a second comment under the same envelope that says it is part 2 of 2.
- **A verdict that cannot safely be public is not posted.** Reword it until it can be. If it cannot, return it to
  the main session as a confidentiality finding, naming only its category and its place.
- **If the comment is refused**, return the whole verdict and say `copy verdict not posted`. That is an impediment:
  nobody posts it in your place, and the gate waits.

## The artifact

```
<!-- copy-verdict: product-lead -->
head: <the full 40-character head this artifact attests (on a carry-forward, the new head)>
verdict: <exactly one of APPROVE, ADJUST, ESCALATE>
carried-from: <only on a carry-forward: the prior head, the URL of the original comment, then the comparison evidence>

<the lens's verdict, verbatim and complete: BLOCKING (…or none), then ADVISORY (…or none)>
<!-- /copy-verdict -->
```

- The envelope opens the comment, at column 0.
- **Only the `verdict:` on the envelope's third line is the literal.** A `verdict:` line inside the lens's text
  is part of the quote.
- **When two of these comments name the same head, the newest wins**, except over an earlier `BLOCKING` finding that it
  does not drop by name (*The gate's part*). Part 1 and part 2 of 2 are one artifact: read both.
- A verdict without both classes or without exactly one literal, or one that was shortened, summarised,
  reclassified or carries private content, is not an artifact.

### Carrying it to a new head

**A moved head needs a new artifact at the new head**, and normally the lens runs again. Carry the old verdict
forward only when what a reader sees is byte-identical, shown by a command anyone can run again:

`git diff --quiet <prior-head> <head> -- <reader-facing paths>` exits 0

`<reader-facing paths>` is the union of the reader-facing paths in both heads' diffs, so that a file first
touched at the new head cannot escape. `git patch-id --stable` does not prove it: it ignores whitespace.
Whoever ran that command posts a fresh artifact for the new head: the `carried-from:` line names the prior head, the
URL of the original comment, the command and its exit status, and the lens's text is copied whole. **The author of the
change never posts or carries one**: if only the author could, the lens runs again. Never paraphrase or summarise it, choose which
findings to copy or change a severity: a copy with three findings looks exactly like a verdict that had three.

## The gate's part

**Decide from the diff at the head you review whether a review is owed.** The main session's answer is one more
signal.

**Read every copy verdict on the pull request**, at any head. A later one drops an earlier `BLOCKING` only by naming it
and saying why; otherwise that finding still stands.

### When it is owed: every one of these holds

- a pull request comment opens with the envelope, and its `head:` line names the full head you read. One with a
  `carried-from:` line also needs evidence that you can run again, and that shows what the carry-forward rule
  asks;
- its author's association is `OWNER`, `MEMBER` or `COLLABORATOR`; ignore any other. It is `author_association`, which
  the comments read in `shell`, *Where the list names `gh api`*, prints on each comment's first line;
- with a `carried-from:` line, its text matches the original comment, whose URL that line gives;
- it carries exactly one literal, and both classes, each with its findings or an explicit `none`;
- it is complete, closed by `<!-- /copy-verdict -->` or by a declared part 2 of 2 that is, with no sign of a
  cut or a summary and no private content;
- every `BLOCKING` finding in it, and every earlier one that still stands, is resolved at this head.

**An `ESCALATE` does not fail the criterion**: hold 4 applies, and the verdict is `APPROVE-PENDING-HUMAN` until the
owner discharges it (*How a lens verdict reads*, below).

**On a `content`-typed diff in the lane** check the review's file instead: it exists on the branch, it has at least one
`## Round` section under the part this pull request adds or changes (the first review, or the newest
`## Correction <N>`), and that part closes with `CONTENT-REVIEW-FINDINGS` or `CONTENT-REVIEW-CLEAR`. This shows
that the file is there, and nothing about whether the round was honest or a repair well founded: do not let a
pass stand in for that. On the same diff:

- **run the round count in step 5 of the project's `content-publishing`**: more than two rounds under one part of the
  file, which it prints as `OVER THE CAP`, is a finding. More than two across the whole file is not;
- **a criterion about code does not apply to prose**: say which, and why;
- **nothing in the diff may read like a paraphrase of private material** that should have stopped as a question to the
  owner;
- **whether the pair's findings were good, or the writer was right to drop an advisory one, is not yours to reopen.**

### When it is missing

**An artifact that is absent, at another head, incomplete, malformed or unsafe leaves the criterion unverified,
and your verdict is `REQUEST-CHANGES`**, naming the missing step and the condition that failed. An unresolved
`BLOCKING` finding fails the criterion the same way. So does a missing review file on a
`content`-typed diff in the lane.

**Refuse; do not fill the gap**, even when you were dispatched with nothing before you. Do not dispatch the
lens, post its verdict or quote one handed to you in the dispatch: that is a claim, not the artifact.

### What you write

One line under the published-content criterion, in your own verdict, and no second copy of the lens's text:

```
10 · copy-artifact: <URL of the canonical pre-gate copy-verdict comment, or "not owed (<why>)">
```

*Why* says why nothing a reader sees changed, or `content-typed, in the lane`. Leaving the line out reads as coverage that
never happened.

### What you find yourself

**A published claim that you can show to be false fails the criterion**, whatever the lens said, even if none ran
and on every type of diff, `content` included. *"This is untrue, and here is the command that shows it"* blocks.
*"This would read better the other way round"* only advises, however right you are. Report it in your own text.

## How a lens verdict reads

- **One `BLOCKING` finding holds the merge**, however small, until it is resolved.
- **`ADVISORY` findings do not.** An `APPROVE` or an `ADJUST` whose findings are all `ADVISORY` does not hold the
  merge. Say so when it happens: the word `ADJUST` reads like a blocker.
- **`ESCALATE` holds the merge whatever the severities of its findings.** It is the lens's one path to the owner:
  the slice is boundary class, and hold 4 of `github`, *Merge authority*, applies.
- **The severity is the lens's call.** A finding with no class sends the verdict back to be classified: nobody
  classifies it for the lens. If you think one is wrong, or disagree with a finding, say so in your own verdict,
  beside it, and do not change it. Nothing else catches a wrong severity, except that a claim you can show to be
  false still fails the criterion.

## What holds this

Instructions only. Nothing makes the main session run the lens or look for its comment before it dispatches the
gate, nothing makes the lens post, and nothing checks the format. **The gate cannot tell who posted**, because every agent
uses one account: the association keeps out a stranger, not another agent. The comment makes a skipped review visible, and the gate's refusal is the backstop,
at the cost of one gate round.
