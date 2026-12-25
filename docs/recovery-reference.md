# Recovery, prepared before PROD (ADR-0015 lock 5 of 5)

[ADR-0015](adr/0015-master-of-first-principles-ethical-locks-on-own-aims.md)'s first concrete lock says
recovery is prepared before exposure:

> A critical production validation failure stops further exposure and triggers automatic rollback to
> the previous known-good version. If reliable automatic rollback is unavailable, manual recovery is
> allowed only when the project's MADR defines its recovery-time objective, the runbook has been
> tested, and an identified operator is available for the deployment and observation period.

**The lock stays a rule, and no mhw gate checks it. Each project's own pipeline must.** This page is how to write
that, with a [runbook template](templates/recovery-runbook.md).

## What was lost on 2026-12-24

[#700](https://github.com/tedeuxx/mhw/issues/700) removed two gates, because they read `project-policy.json`, which is
gone too:

- `recovery-plan` stopped a PROD deployment when nobody knew which commit PROD ran, or when the manual runbook had no
  test record inside the recovery-time objective.
- `prod-validation` failed a deployment when PROD did not report the new revision, or when a critical journey or risk
  scenario did not pass.

Neither of the owner's other two repositories names `project-policy.json` or the delivery gates Action on its default
branch (code search, 2026-12-24). A copy somewhere else was not looked for. Nothing in mhw makes either check now.

**Evidence level.** *Written.* mhw has no workflow with the jobs below, and no rollback has run or been measured here.

## The two paths

| | Automatic rollback (the default) | Manual |
| --- | --- | --- |
| When it is allowed | always | only when automatic rollback is not reliable for this project, and every condition below holds |
| What returns PROD | a job, with no human step | the operator, with the runbook |
| What it returns to | the commit PROD ran before the deployment; a first deployment is withdrawn | the same |
| How long it may take | the project's own deployment time | the recovery-time objective in the project's MADR |

### The conditions for manual recovery

1. The project's MADR says why automatic rollback is not reliable there.
2. The MADR gives the recovery-time objective.
3. The runbook is in the project, and a test of it is on record, inside the objective.
4. A named operator is available for the deployment and the observation period.

A pipeline can check that the runbook and its test record exist. No check can tell whether the test happened, or whether
a person is present.

## The jobs a project writes

- **Before the deployment**, read the commit PROD runs and keep it as the version to return to. Stop when it cannot be
  read: an unknown version is not the same as none. For manual recovery, check the runbook's test record too. The
  deployment job needs this one.
- **After the deployment**, check that PROD reports the new revision and that every critical journey and risk scenario
  passes there. A missing or malformed result is a failure.
- **Recover** when the deployment started, whatever its result, and that validation did not succeed. Automatic:
  stop further exposure, deploy the kept version (or withdraw a first deployment) and validate again. Manual: write the
  operator, the runbook and the objective in the run's summary, and fail.
- **A `concurrency` group** with `cancel-in-progress: false` keeps a second delivery from starting over a recovery.

### The rollback environment

An automatic rollback names an environment with no required reviewer, because waiting for an approval would defeat it.
**That environment is a standing way to PROD without the owner's approval**: any job on the trunk that names it can
deploy. Only a review of the project's workflows holds that. Narrow it:

- give it a credential that can only point PROD at an artifact already deployed there;
- limit its deployment branches to the trunk;
- tie the cloud's OIDC trust to the environment and to the `job_workflow_ref` of the project's delivery workflow.

GitHub documents the OIDC claims; they were not measured here.

## Limits

- **"Known-good" means "what PROD ran before".** Nothing proves that version was good.
- **A rejected approval** may read as a failed deployment and start a recovery to the version PROD already runs. Not
  measured.
- **Nothing here watches PROD after the validation passes.** The observation period is the operator's.
- **A staged rollout** needs its own step to stop exposure.
