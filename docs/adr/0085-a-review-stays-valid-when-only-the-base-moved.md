# ADR-0085: A review stays valid when only the base moved

- **Status:** accepted (2026-12-28, by [the owner's comment](https://github.com/tedeuxx/phw/pull/865#issuecomment-8168172634); the owner chose to build
  [#818](https://github.com/tedeuxx/phw/issues/818)). In force once a release carries it to `main`.
- **Deciders:** the owner; written by Claude
- **Date:** 2026-12-28
- **Amends:** [ADR-0045](0045-delivery-route-on-github-rulesets-and-a-skill.md), on what turns a review status green, and the
  merge contract of [ADR-0032](0032-this-repository-is-the-single-source-of-the-working-method.md) (version 6 to 7)

## Context and problem

Merges run one at a time, and each one moves the base under every other open pull request. Taking the base in gives a new
head, so the gate's verdict and often the lens marker have to be posted again, although not one line of the pull request's
own change is different. That review costs tokens and time, and it reads what was already read.

The lens marker already carried over later commits that touch no harness path, but only while the base stayed where it was.

## Decision drivers

- A review is about a change. When the change is the same, the review still says what it said.
- A program decides it, never a reader's eye. Anything it cannot read refuses.
- Where a wrong answer cannot be undone, nothing carries.

## Considered options

1. **Carry when only base merges followed and the raw diff from the merge base is the same (chosen).** The reviewed commit is
   on the head's own line, everything after it is a merge of the base branch, each side has one merge base, and
   `git diff --raw --no-renames --abbrev=40 --ignore-submodules=none` from it prints the same. The pull request's own diff is
   the same at every commit since the review, not only at the last one. An empty diff refuses. Trade-off: the diff names the
   objects before and after, so a base that touched a file of the pull request refuses, even in another part of that file.
2. **Compare with `git patch-id`.** Rejected: it ignores line numbers and whitespace, so two different changes can read alike.
3. **Keep a new review for every head.** Rejected: it spends a review on an unchanged change, once for each merge ahead of it.

## Decision outcome

An `APPROVE-AND-MERGE` and a `harness-engineer` marker given at commit A count at head B as option 1 says. For the marker it
is one more way to carry. For the verdict it is the only one.

**Never carried by this rule:** a verdict with an `authorization:` line, and any review of a release candidate, of a merge that publishes
to production or of a diff in `iac/`. The older way for a lens marker, over an unmoved base, does not have these exclusions.

Where a copy review is owed, its artifact is required at B. Every required check is
green at B. A shallow clone gets no answer.

`method/scripts/hold-2.mjs` holds the rule, prints whether a verdict carries (`--verdict`), and is imported by
`.github/scripts/review-status.js`. A merged pull request is judged against the merge commit's first parent, because the
base branch then holds the head and every diff against it would be empty.

The script reads the `**Production:**` line of the base branch's `AGENTS.md`. It does not read workflows or deployments, the
checks, or whether a copy review is owed: the gate reads those. A pull request whose base branch was ever changed carries
nothing by this rule: the script reads that from GitHub's list of events, and refuses when it cannot.

## Consequences

- Good: taking in the base no longer costs a review when the pull request's own change is untouched.
- Bad: two changes that are each right can be wrong together. After this, only the tests look at the combination.
- Bad: what the gate may merge on one reading grows. It is a change of the gate's own authority.
- Unchanged: any account with write access can post a comment in either form (ADR-0045).

## Links

- [#818](https://github.com/tedeuxx/phw/issues/818), with the acceptance criteria.
