# ADR-0082: A merge that publishes to production waits for the owner

- **Status:** accepted (the owner's [approval on PR 813](https://github.com/tedeuxx/phw/pull/813#issuecomment-8107938510), 2026-12-27)
- **Deciders:** the owner; written by Claude
- **Date:** 2026-12-26
- **Amends:** [ADR-0015](0015-master-of-first-principles-ethical-locks-on-own-aims.md), on a low-risk PROD deployment, and the merge contract
  of [ADR-0032](0032-this-repository-is-the-single-source-of-the-working-method.md)

## Context and problem

In a project with one long-lived branch, the merge into `main` deploys. The merge contract lets `quality-assurance` do almost
every one of those merges, a published article included. It stops only for its own authority, a missing harness review,
`iac/` and a reviewer's escalation.

On 2026-12-26 the owner was asked which merges should wait for him in his site's repository, where every merge publishes. He answered
«somente merges em ambiente produtivo» ("only merges in a production environment"). He had said the same as a general rule that day:
he takes part only in approvals and merges in production. [ADR-0080](0080-the-gate-decides-releases-and-lens-escalations-in-this-repository.md)
writes the other half, for a repository that is not production.

A project cannot add this rule for itself: the contract does not let a project add a hold.

**ADR-0015 considered this and refused it.** Its option 2, his approval on every PROD deployment, lost to automatic promotion of a low-risk change,
because it would make him a permanent bottleneck. This record replaces that choice for a merge that is itself the deployment.

## Considered options

1. **A hold in the contract, for any merge that publishes to production (chosen).** The project declares the fact; the contract says what
   follows. Trade-off: one go for each change, small ones and dependency updates included.
2. **A hold that applies only where the project declares production.** Rejected: a project that forgot the line, or a session that did
   not load `AGENTS.md`, would publish without him.
3. **Require a reviewer on the forge's deployment environment.** It is enforced, unlike this. Not chosen as the rule: it stops the deployment after
   the merge, so `main` holds changes that are not live, and an environment that also serves pull request jobs would stop those too. A
   project may still use it, and then the merge itself publishes nothing.
4. **Leave it to the boundary class**, as in `gitflow-multi-env`. A safe change would still publish without him.

## Decision outcome

Option 1, in version 6 of the contract, ~~which no release carries yet~~ which v13.1.0 is the first release to carry *(2026-12-27)*.

- **Both models gain `where-the-merge-publishes`**, with the hold `production`, so that a project does not leave it by naming the other model. The branch the change goes into decides, not the class or the size.
- **The project declares it** in one line of its root `AGENTS.md`, read on the base branch. Without the line, the gate reads what a push to
  that branch starts, and in doubt the hold applies. A project's text never takes it off.
- **A merge into a branch that publishes nothing stays with the gate.** Slices that accumulate for a restructuring therefore reach him once, on
  the pull request into `main`.
- **His go on a merge also covers its revert** while a check after it fails (`delivery-ci` on the merged head, the deployment run or the smoke),
  when the request said so. The revert changes nothing else but the version. ADR-0015 already wants an automatic
  return to the last good version. A forward fix waits, and so does a revert that another hold stops, such as one in `iac/`.
- **A release that each user installs is not a deployment.** A repository that `gate-decides` names is not production, by the owner's word.
- **He is asked with a summary**, the form that he chose for his phone. His comment on the pull request is the go, as for every hold.
- **Where the forge makes the deployment itself wait for his approval, the merge does not wait as well.** The gate reads that setting; it does not assume it.

*(Agent's choices: the line's wording, what to do without it, the revert, and that a hidden article counts, because its text is already public.)*

## Consequences

- Good: the contract asks for his go before each merge that publishes, and a project needs one line to say so.
- Good: a forgotten declaration does not remove the hold. The gate then judges from what a push starts, and it can read that wrongly.
- Bad: one go per slice, where he merges slices one at a time.
- Bad: with production broken, a forward fix waits for him, and so does a revert that another hold stops.
- Bad: a change that no user sees, such as a README, waits too when it goes into that branch.
- Bad: under `gitflow-multi-env` a boundary change into `develop` still waits for him although it publishes nothing. It gives the gate more authority
  to change that, and nobody asked for it, so it stays.
- Bad: it is an instruction. No status or ruleset reads this hold. A project that wants enforcement uses option 3 as well.

*Evidence level:* written and tested as text and as a parsed contract. Not installed, and no project declares the line yet.

## Links

- [ADR-0045](0045-delivery-route-on-github-rulesets-and-a-skill.md) (how a hold that is his is discharged where the ruleset has no bypass)
