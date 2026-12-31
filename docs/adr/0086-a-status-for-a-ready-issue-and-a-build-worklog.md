# ADR-0086: A commit status says whether a slice has a ready Issue and a build worklog

- **Status:** ~~proposed~~ accepted; amended 2026-12-30: `rc/next` requires the status, applied by the owner and so accepted on 2026-12-31. (2026-12-29; the owner's answer on a decision card, «Aceitar como está», recorded on
  [#852](https://github.com/tedeuxx/phw/issues/852#issuecomment-8194864961)). In force since v13.3.0. The answer does not make the status
  required: that is [#854](https://github.com/tedeuxx/phw/issues/854). ~~The 2026-12-30 amendment is proposed.~~
- **Deciders:** the owner; written by Claude
- **Date:** 2026-12-28
- **Amends:** [ADR-0045](0045-delivery-route-on-github-rulesets-and-a-skill.md), on which statuses the review workflow posts
  and which events start it

## Context and problem

On the 26 slice pull requests merged from project threads on 2026-12-26 and 27, the gate's approval at the head, which a
ruleset requires, held on all 26. The referenced Issue was `ready` at the merge on 5, and a `build` worklog event named the
pull request on none, while some worklog event named it on 11 ([#852](https://github.com/tedeuxx/phw/issues/852)). Those two rules were instructions only.

The owner chose to lock what GitHub can prove: a pull request with no ready Issue or no worklog does not enter. Cost and the
agent used are read from the session's log and shown, without blocking.

## Decision drivers

- Fail early: the pull request shows what is missing while it can still be repaired.
- Only what the forge can read counts. A cloud thread cannot read its own usage.
- A new status must never cost the review statuses.

## Considered options

1. **A fourth status from the review workflow (chosen).** `review/issue`, from `main`'s copy of
   `.github/scripts/review-status.js`, on pull requests into `rc/next`. Trade-off: it proves that a label and a well-formed
   event exist, not that either is true.
2. **Ask it of the gate alone, as a Definition of Done line.** Rejected as the only holder: it is an instruction, and the
   instructions are what did not hold.
3. **A workflow that reads usage and cost too.** Rejected: a cloud thread cannot read its own, so it would block every thread.

## Decision outcome

`review/issue` is success when one Issue the pull request references, by the `github` skill's selector, meets all of:

- it is an open Issue of this repository, not a pull request;
- it carries `ready` when judged. When the label came after the pull request opened, the description says so;
- it has a trusted, parseable `worklog-event:v1` for that Issue, stage `build`, of type `checkpoint`, `handoff` or
  `outcome`, whose `evidence` holds this pull request's whole URL.

`usage` is never read. One such Issue is enough, and whether it is the right one stays with the gate (*Traceability*). No pull
request is exempt; a release candidate is not judged, because its slices
were.

When no Issue qualifies, the status is `failure` if the body references none, or each number it references is closed, a
pull request or in another repository. Otherwise it is `pending`: a label or the event is missing, or an Issue cannot be
read.

A label added or removed, a close, a reopen and a comment on an Issue post `review/issue` alone on the open pull requests
that reference it. Whoever builds posts the `build` checkpoint once the pull request is open, not after the merge.

The status is posted by this change. Whether a ruleset requires it is a later change, and applying a ruleset is the owner's
act.

## Consequences

- Good: a slice with no ready Issue or no build event is visible on the pull request before the merge.
- Bad: one more step for whoever builds, and one more run on each comment on an Issue.
- Bad: a second pull request on an already closed Issue, a late revert included, fails until the Issue is reopened or an
  open one is referenced.
- Bad: an umbrella Issue with no `ready` no longer serves, and a version bump or a sync slice is judged like any other.
- Bad: a label removed just before a merge can slip through, and so can a change made between a run's read and its post.
- Unchanged: any account with write access can label an Issue, post an event or write the status (ADR-0045).

## Amendment 2026-12-30: the declaration requires the status on `rc/next` (#854)

**Status of this amendment:** ~~proposed. It stays so until the owner applies the ruleset.~~ accepted 2026-12-31, by the owner's
act of applying the ruleset.

The owner chose the lock on 2026-12-28, as [#854](https://github.com/tedeuxx/phw/issues/854) quotes him: «eh uma boa solução,
travar no pr como critério de done».

`global/github-repo-settings.json` lists `review/issue`, pinned to the GitHub Actions app, among the required statuses of
`delivery: rc/next`. Its schema refuses a declaration without it there, and refuses one that requires it on `main`: a release
candidate is not judged, so every release would block. ~~Declared, not applied yet: applying the ruleset is the owner's act.~~ The owner
applied it on 2026-12-31 (read from the GitHub API). No merge refused by this status alone has been seen yet.

- Good: once applied, a slice with no ready Issue or no build event cannot merge into `rc/next`, within the limits above.
- Bad: neither ruleset has a bypass, so a broken evaluator on `main` can block every slice, its own repair included, until
  the owner removes the status from the ruleset. The way out is in [`workspace/README.md`](../../workspace/README.md).

## Links

- [#852](https://github.com/tedeuxx/phw/issues/852), with the acceptance criteria.
