# The evidence a project's pipeline checks before STG and PROD (ADR-0015 lock 4 of 5)

[ADR-0015](adr/0015-master-of-first-principles-ethical-locks-on-own-aims.md)'s first concrete lock says
what must be true before a deploying project's revision reaches STG and PROD. **The lock stays a rule, and
no phw gate checks it. Each project's own pipeline must.** This page lists what to check.

## What was lost on 2026-12-24

[#700](https://github.com/tedeuxx/phw/issues/700) removed `project-policy.json` and every gate that read it:
`contract`, `container`, `installed-stg`, `classify`, `recovery-plan` and `prod-validation`. A project that
wants one of these checks now writes it:

| Removed gate | What it checked, and nothing in phw does now |
| --- | --- |
| `contract` | the project declared its coverage threshold, journeys, risk scenarios, security controls and recovery, none of them below the common floor, and its MADR was accepted |
| `container` | complete evidence, bound to the exact revision and to a test image pinned by digest |
| `installed-stg` | STG ran that revision, and every journey and risk scenario passed there |
| `classify` | the change had a risk class; an unclassified one blocked |
| `recovery-plan`, `prod-validation` | recovery was ready before PROD, and PROD worked after it ([recovery](recovery-reference.md)) |

Neither of the owner's other two repositories names `project-policy.json` or the delivery gates Action on its default
branch (code search, 2026-12-24). A copy somewhere else was not looked for. A step that still names one fails, and
says so.

## What the Action still checks

`uses: tedeuxx/phw/actions/delivery-gates@<ref>`
([ADR-0046](adr/0046-delivery-gates-as-a-reusable-github-action.md)) has three gates. Exit 0 passes, 1 blocks, and 2
means it cannot decide; the step fails on both 1 and 2.

| Gate | When | It blocks when | What it does not check |
| --- | --- | --- | --- |
| `version` | on every pull request into the trunk | the merge does not carry the trunk's version plus the part in every listed file, or the trunk's version has no release tag as the highest one | which label is right |
| `version-tag` | after the merge, on the merge commit | the same rule fails; a tag at another commit is exit 2 | sending the tag and publishing the release: the caller's job, with its own token |
| `environment` | before an owner-approval deployment | the environment does not exist, or it has no required reviewer | that the reviewer is the owner |

**Evidence level.** *Written and tested* (`test/action/gates.test.js`). phw's own CI does not call the Action. The
lock's deployment half is not installed, loaded or enforced in any repository that this page knows of.

## What a project's pipeline checks

ADR-0015 holds the rule in full. In a pipeline it reads:

1. **Before STG, and again before PROD:** every test layer that can run locally or in a container is green in the
   CI/CD pipeline, in a container, for the exact revision. A local run authorises nothing.
2. **Coverage and risk, both:** the project's own threshold is met, and every critical journey, security control and
   risk scenario it names passed.
3. **Security:** quality scans, SAST, OWASP coverage, authentication, authorisation and encryption have evidence. A
   finding of medium severity or higher, an unclassified one and an inconclusive result block. A tolerated low finding
   has a bug Issue first.
4. **Before PROD:** STG reports the commit it runs, it is the revision under test, and the tests for an installed
   environment passed there. When STG cannot say which commit it runs, block; do not infer it.
5. **Risk class:** a change with no class blocks. A low-risk one may go on its own once every check passed, unless the merge is
   what deploys it: that merge waits for the owner. A high-risk
   one waits for the owner's approval of that exact revision, in an environment with a required reviewer.
6. **Recovery** is ready before the deployment ([recovery](recovery-reference.md)).

The project's MADR, which the owner ratifies, holds its threshold, its named journeys and scenarios and its risk model.
Use required checks and protected environments on GitHub for the stops.

Three habits keep such a pipeline safe:

- Give each job the least privilege: `contents: read` to check, `id-token: write` only to deploy.
- Pin each action by its full commit SHA, and put no input or output inside a `run:` block.
- Read a missing, malformed or unknown result as a failure.

## Limits

- **A check reads evidence, not truth.** A command that writes `pass` without testing passes.
- **A job that names an environment that does not exist creates it, with no protection.** Run `environment` first.
- **Required reviewers on a private repository need a paid GitHub plan.**
- **A project with no STG cannot meet point 4.** It needs its own decision first.
- **A workflow that calls phw's former `reference-delivery-gate.yml`** works while its pin names a commit that has the
  file. After that the run fails when it starts, and nothing deploys.
