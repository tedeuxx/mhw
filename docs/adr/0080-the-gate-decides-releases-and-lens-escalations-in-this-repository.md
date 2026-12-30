# ADR-0080: The gate decides releases and lens escalations in this repository

- **Status:** accepted (the owner's [approval on PR 813](https://github.com/tedeuxx/phw/pull/813#issuecomment-8107938510), 2026-12-27)
- **Deciders:** the owner; written by Claude
- **Date:** 2026-12-26
- **Amends:** [ADR-0015](0015-master-of-first-principles-ethical-locks-on-own-aims.md), on what PROD is for phw itself, and the merge
  contract of [ADR-0032](0032-this-repository-is-the-single-source-of-the-working-method.md)

## Context and problem

The merge contract stops `quality-assurance` on a set of holds until the owner gives his go. On 2026-12-26 he said, in the
project chat, that he takes part only in approvals and merges in production environments, that this repository is not one,
and that `quality-assurance` controls the criteria and decides the approval (translated).

Asked in which cases the gate should still stop for him in this repository, he chose the option *Só o poder do QA* ("only the
gate's power") on a decision card. Its text said, translated: releases and alerts stay with the gate, he comes in only when a change
increases its authority, and infrastructure stays as it is.

Two things stand in the way of writing that down as a plain edit:

- **The contract travels.** `phw install` and the phw plugin carry the `github` skill to every project and to any other person who
  adopts phw. Removing a hold there would remove a human approval from repositories that are production.
- **ADR-0015 says that, for phw, PROD is the release on `main`**, and that a high-risk PROD deployment needs the owner's approval. Only a
  record that he ratifies may change a lock, so this is a record of its own.

## Decision drivers

- What he decided, for this repository and no other.
- A production repository, a fork and another person's copy keep every hold with no action of theirs.
- No repository can take a hold off by its own text, and the gate cannot widen its own mandate.

## Considered options

1. **The contract names the repository and the holds that the gate decides there (chosen).** One place, read by every agent, checked by
   the contract's parser. Trade-off: the shared method carries the name of one repository, and a rule for it.
2. **Take the two holds out of the contract.** Shorter, and wrong: it takes the approval away in production repositories too.
3. **Let a project declare itself "not production" in its `AGENTS.md`.** Another person could adopt it without a change to phw.
   Rejected: a pull request in a production repository could then loosen the rule that judges it, which the contract refuses today.
4. **Make every release candidate of this repository low risk.** The risk rule would stop saying what it measures, and escalations
   would still wait.

## Decision outcome

Option 1, as version 6 of the contract.

- **`gate-decides`** maps `tedeuxx/phw` to `lens-escalate` and `release-candidate`. There, `quality-assurance` decides both and says in its
  verdict what it decided and why.
- **Nothing else moves.** An expansion of the gate's authority, a missing `harness-engineer` marker and anything in `iac/` hold as before.
  So does `APPROVE-EXECUTOR-BLOCKED`. The parser refuses an entry that names any other hold, or no single repository.
- **The repository is the pull request's `base.repo.full_name`, read from the forge.** When that read fails, every hold waits.
- **The entry counts as it stands on `main`.** The release that first carries it there is therefore judged by the older rule, and needs his
  go if it is high risk. This is how the risk rule already works: a candidate does not loosen what judges it.
- **An expansion of authority is asked once.** It holds on its slice. The release candidate that contains it cites that slice's
  verdict; without a cited go, it holds again. *(Agent's choice: otherwise each such change would ask him twice.)*
- **A published claim shown to be false still fails its criterion.** What moves is who answers a truth finding of `product-lead` that the gate
  shows to be wrong. A finding of `harness-engineer` is not covered.
- **What only he may do stays his**: ratifying a record, an install, a credential. So does every confidentiality or safety finding.
- **The risk is still computed** and its output pasted in the verdict.

**How ADR-0015 reads for phw from now on.** This repository is not a production environment, and a release on `main` is not a
PROD deployment. That replaces the status line of ADR-0015's 2026-11-08 amendment. Its bullet that calls the owner's install phw's
PROD stays true for his workstation, where the install is his own act. **It does not cover every
cloud session.** Where an environment's setup script installs phw with an open version range, the newest release arrives with no act of
his. Where the account's plugin carries phw, a release arrives when he uploads a new copy, or by itself when the account syncs the marketplace of this repository. The
lock is unchanged for every project, and so is the evidence required here before a merge: the regression stack has no bypass.

## Consequences

- Good: his approvals here are the ones that he asked to keep.
- Good: elsewhere nothing changes, and a fork is safe with no step to take.
- Bad: a release that changes the deny list, the hooks or the common brief reaches `main` with no human reading it first.
- Bad: **an update that runs by itself leaves nothing of his between that merge and his sessions.** A cloud setup script with an open
  version range is one, and a plugin marketplace that syncs from this repository would be another. His install on the workstation, and a
  plugin copy that he uploads, are still stops. Asked about it the same day, he chose that a version `quality-assurance` approved may enter his sessions directly, over a trial in a test thread first or his own go.
- Bad: the high-risk candidate no longer catches a slice whose hold was judged wrong. Whether loosening a deny rule that also binds the
  gate expands its authority is not written; until it is, the contract's rule for doubt applies, and it holds.
- Bad: another person who adopts phw and wants the same in a fork changes the contract there, which their own gate holds.
- Bad: it is an instruction. No status or ruleset reads which hold applied or who decided it.

**What this leaves open on [#811](https://github.com/tedeuxx/phw/issues/811).** A high-risk release candidate here no longer needs his merge,
which GitHub's rules refuse. For a hold that is still his, this repository asks for his comment, as ADR-0045 already says. ~~What the
method should ask of him in other repositories, and what to do on `APPROVE-EXECUTOR-BLOCKED`, are not decided here.~~
*(2026-12-30: what the method asks of him in any repository, and what happens on `APPROVE-EXECUTOR-BLOCKED`, are in the
2026-12-30 amendment of [ADR-0032](0032-this-repository-is-the-single-source-of-the-working-method.md), accepted 2026-12-30 by [the owner's
comment](https://github.com/tedeuxx/phw/pull/902#issuecomment-8231604166).)*

*Evidence level:* written and tested as text and as a parsed contract. Not installed, and no release has been judged by it.

## Links

- [#811](https://github.com/tedeuxx/phw/issues/811), [#699](https://github.com/tedeuxx/phw/issues/699) (the risk rule)
- [ADR-0045](0045-delivery-route-on-github-rulesets-and-a-skill.md) (the rulesets)
