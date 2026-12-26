# ADR-0015's first concrete lock: the coverage report

What carries [ADR-0015](adr/0015-master-of-first-principles-ethical-locks-on-own-aims.md)'s first
concrete lock, per capability of [#192](https://github.com/tedeuxx/mhw/issues/192), at its real evidence level.

## Said first

**The lock stays a rule, and no mhw gate checks it. Each project's own pipeline must.** Its agent half is an
instruction in the owner's profile. Its deployment half is written policy: the contract, its validator and the gates
that read it left mhw on 2026-12-24 ([#700](https://github.com/tedeuxx/mhw/issues/700)). Neither of the owner's other
two repositories names `project-policy.json` or the delivery gates Action on its default branch (code search,
2026-12-24). A copy somewhere else was not looked for. No mhw gate enforces the lock now. What is lost is the
ready-made
check a project could have adopted. No hook carries any of it, by design.

Evidence words, strongest last: *written* (in the source), *tested* (a suite in mhw's CI), *installed*,
*loaded*, *enforced*. The last three are claims about a place, so each says where.

## Per capability

| #192 capability | Carrier now | Evidence level | What was lost on 2026-12-24 |
| --- | --- | --- | --- |
| 1. The material-advancement refusal and its uncertainty rule (#243) | the owner's profile (`overlay/principles.md`), on Claude Code; pasted by hand in the desktop apps | written and tested (generated-source drift). An instruction: no agent harness can check intent, so never *enforced* | nothing |
| 2. The versioned project-policy contract (#244) | none. The project's MADR, which the owner ratifies, holds the same facts in prose | written, as policy | the file, its schema and its examples |
| 3. Conservative validation, fail closed (#245) | none | written, as policy | the `contract` gate, and its refusal of a coverage threshold below 85% |
| 4. Exact-revision evidence before STG and PROD, and from the installed STG before PROD (#246) | the project's own pipeline ([what to check](reference-cicd.md)) | written | the `container` and `installed-stg` gates |
| 5. Risk-based authorisation: low risk automatic, high risk with the owner's approval of the exact revision (#246) | the risk rule in the `github` skill, and the Action's `environment` gate, which checks that an environment has a required reviewer | the skill is an instruction; the gate is written and tested, never against a real protected environment | the `classify` gate: nothing blocks an unclassified change |
| 6. Recovery: automatic rollback by default, manual only with an objective, a tested runbook and an operator (#247) | the project's own pipeline ([what to write](recovery-reference.md)) and the [runbook template](templates/recovery-runbook.md) | written. No rollback has run anywhere | the `recovery-plan` and `prod-validation` gates |
| 7. This coverage report (#247) | this page and the README's [Current state](../README.md#current-state) | written. A report, not a control | nothing |

## What no carrier reaches

- **Truth.** A check reads evidence. A project command that writes `pass` without testing passes.
- **People.** Whether a reviewer is the owner, or an operator is available: names and settings can be read, presence
  cannot.
- **The rollback environment without a reviewer.** An automatic rollback needs one, and any job on the trunk that names
  it deploys to PROD without the owner's approval. Only a review of the project's workflows holds that
  ([how to narrow it](recovery-reference.md#the-rollback-environment)).
- **Another repository.** mhw installs nothing in a project, and cannot see whether its pipeline makes these checks.
- **A deploying project without an STG.** It cannot prove an installed revision before PROD, and needs its own decision.

## What each deploying project owes

This page opens none of these; each is that repository's own Issue.

- A MADR the owner ratifies, with the coverage threshold, the critical journeys, the risk scenarios and the risk model.
- Pipeline checks for each point of [what to check](reference-cicd.md#what-a-projects-pipeline-checks), as required
  checks, and an environment with the owner as reviewer.
- STG and PROD that report the commit they run.
- The recovery jobs and, for manual recovery, a filled and tested runbook.
