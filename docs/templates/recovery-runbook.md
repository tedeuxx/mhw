# Recovery runbook: <project> PROD (TEMPLATE)

<!-- ADR-0015 lock 5 of 5, phw Issue #247. A project copies this file through its own adoption Issue and
fills every <...> value. Read docs/recovery-reference.md in phw first. A project needs this runbook only
when automatic rollback is not reliable there. No phw gate reads this file (#700): the project's own
pipeline checks that it exists and that a test is on record. -->

## When this runbook applies

A critical production validation failed after a PROD deployment, or the deployment job failed or was
cancelled, and this project recovers by hand because automatic rollback is not reliable here. The reason
is recorded in the project MADR, `<madr path>`.

## Who and how fast

- **Recovery-time objective:** `<minutes>` minutes, from the failed validation to PROD running the
  previous known-good version again. The project MADR states the same number.
- **Operator:** `<@handle>`. Available for the whole deployment and the observation period that follows
  it, `<observation period>`.
- **Fallback when the operator cannot be reached:** `<who, or "none: do not deploy">`.

## 1. Stop further exposure

<the steps that stop new traffic, users or rollout stages reaching the failed revision: pause the
rollout, shift traffic, enable maintenance mode. Each step is a command or a console action, with the
account it needs>

## 2. Return to the previous known-good version

The version to return to is the commit PROD ran before the deployment, which the project's pipeline
prints before it deploys: `<where the run prints it>`. When this was the first deployment there is none,
and recovery is to withdraw it.

<the steps that redeploy that version, or withdraw the first deployment, each with its command and the
credential it needs>

## 3. Confirm recovery

<the command that reads the commit PROD now runs, and the validation that must pass again at that
version: every critical user journey and risk scenario the project MADR names>

## 4. After recovery

- Open a bug Issue for the failed validation and link the failed run.
- Record the time taken against the recovery-time objective in the log below.

## Test log

A test is a rehearsal of steps 1 to 3 against a non-production copy or a planned PROD exercise. After
each test, add one record line in this form, so that the project's pipeline can read it. The latest test
must be within the recovery-time objective. Strike an invalid record with `~~...~~` rather than deleting it.

- Tested: <YYYY-MM-DD>; recovered in <minutes> minutes; by <@handle>
