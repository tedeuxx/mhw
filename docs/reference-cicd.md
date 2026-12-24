# The delivery gates at the STG/PROD boundary (ADR-0015 lock 4 of 5)

[ADR-0015](adr/0015-master-of-first-principles-ethical-locks-on-own-aims.md)'s first concrete lock says
what must be true before a deploying project's revision reaches STG and PROD. This page is how a
project's own CI/CD can carry it: the delivery gates Action, one step per gate, the evidence each gate
reads, and the jobs a project writes around them. mhw ships no ready delivery workflow.

| File | What it is |
| --- | --- |
| `actions/delivery-gates/action.yml` | The delivery gates Action ([ADR-0046](adr/0046-delivery-gates-as-a-reusable-github-action.md)): one composite action, one `gate` input, that every gate step runs; a project references it as `uses: tedeuxx/mhw/actions/delivery-gates@<ref>` with no mhw installed |
| `src/action/gates.js` | The Action's engine: it builds each gate's arguments from the inputs and runs the gate code below |
| `src/commands/delivery-gate.js` | The gates themselves: they apply a valid contract to one revision's evidence |
| `test/project-policy/delivery-gate.test.js` | Their suite: a benign pass per gate and one test per blocking class |
| `test/project-policy/delivery-gate-golden.test.js` | Parity with the deleted Python gates, on the cases recorded in `test/golden/S29/` |
| `global/project-policy/reference/fixture/` | The synthetic project the suites gate |

The npm package leaves out `global/project-policy/reference/`. Nothing reads the gates from the npm package:
the Action runs from GitHub's copy of mhw at the ref a workflow names.

## Evidence level, said first

**Written and tested, in the suites only. No project runs the gates, and no workflow in mhw runs these.**
mhw's own CI does not call the Action (its `docs-baseline` gate was removed, #700). The lock's deployment half is not
installed, loaded or enforced in any repository.

## The gates

Each gate is one step of the delivery gates Action, `gate: <gate>`, named by its pin
(`uses: tedeuxx/mhw/actions/delivery-gates@<mhw-commit-sha>`). Every gate re-validates the contract first
with the validator's own check, in the same process: the gate starts no other program, so nothing on PATH
and no environment variable can stand in for the validator. `version` and `version-tag` do not: they read
no contract. A validator that throws, or answers anything but its own exit 0, 1 or 2 with its lines (an
exit 0 with its `OK` line), is exit 2. The Action sets up Node 26 with `actions/setup-node` (pinned)
before each gate. The `container` gate runs inside the project's image, which must therefore be one
`actions/setup-node` can run in: a glibc-based Linux image with `tar` and gzip (an image without them is
not measured). Exit 0 passes, 1 blocks with one `BLOCK` line per reason, 2 means it cannot decide, and
the Action's step fails on 2 as it does on 1.

| Gate | When | Evidence it reads | It blocks when | What it does not cover |
| --- | --- | --- | --- | --- |
| the validator (lock 3; `mhw policy check` until #592), the first half of the `contract` gate | first, before STG and before PROD | the contract, `project-policy.json` | the contract is missing, malformed, of an unknown version, or breaks the floor | anything but the contract |
| `contract` | right after it | the contract, the MADR file at `madr.path`, the runbook file for manual recovery | the contract governs another repository; the MADR is missing, resolves outside the project (a symbolic link included) or its first status line does not read exactly `accepted`; a manual-recovery runbook file is missing or outside the project | whether the owner really ratified the MADR, or the runbook was really tested on `last_tested` |
| `container` | before STG and before PROD | the evidence the project's test command writes in the digest-pinned container | the image is not pinned by digest or differs from the evidence's; the step is not in a container (`/.dockerenv`; checked by default); the checkout, the evidence and the requested revision are not the same full SHA; any test layer, journey, risk scenario or one of the contract's security controls lacks a `pass`; coverage is missing, of another metric, not a finite percentage from 0 to 100, or below the threshold; a finding breaks the severity rules | whether the project's command told the truth (below) |
| `installed-stg` | after the STG deployment, before PROD | the evidence the project's STG test command writes on the runner | STG does not report the revision under test, or it cannot be read; any reported test layer, every journey and every risk scenario lacks a `pass`; no security validation is reported, or one is not in the contract; a finding breaks the severity rules | which security controls apply to an installed environment: only the reported ones are read |
| `classify` | after `installed-stg` | the rule indices the change matches (`risk-rules`) | no rule is given (an unclassified change blocks); an index is not a rule of the contract | whether the indices are the right ones: `when` is free text a person applies |
| `version` | on every pull request into the trunk | the merge commit, its first parent, the tags, and the `part` the caller read from the label | the merge does not carry the trunk's version plus the part in every listed file, or takes a file off the list while its entry still finds a version in it, or the trunk's version has no release tag as the highest one | which label is right |
| `version-tag` | after the merge, on the merge commit | the same | the same rule; a tag at another commit is exit 2 | sending the tag and publishing the release: the caller's job, with its own token |
| `environment` | for an owner-approval deployment | the environment's protection, read with `gh api` | the environment does not exist (a job that names a missing one creates it unprotected), or it has no required reviewer | that the reviewer is the owner |

### Severity rules, in the evidence

A finding is `{"id", "severity", "bug_issue"}`. It blocks when it has no severity (unclassified), a
severity off the `low`/`medium`/`high`/`critical` scale (unknown), a severity the contract does not
tolerate (medium or higher always), or when a tolerated low finding has no `bug_issue` (`#N` or an
Issue URL). A result other than the literal `pass` blocks; `inconclusive` is named as such.

### Classifying a real change

`schema_version` 1 leaves `when` as free text and the conflict between rules undefined. This reference
does not change the schema. It applies the conservative reading the contract document names:

- the change's matched rules arrive as indices into `risk_classification.rules`; a project can carry them
  as `risk-rule:<index>` labels on the merged pull request;
- **a change that matches any `high` rule is high**, whatever else it matches;
- **a change that matches no rule blocks** before any approval.

So a person still applies the words of each rule, and the gate makes the result unambiguous and
complete. A machine-readable `when` would need a `schema_version` 2.

### Authorisation

The class and the contract's `approval` decide the environment the project's PROD job names:

- low risk with `automatic-after-all-gates`: an environment with no wait, for example `production`;
- high risk, or low risk where the contract asks `owner-exact-revision`: an environment with a required
  reviewer, for example `production-owner-approval`. GitHub then holds the deployment job until a reviewer
  approves **that run**, which runs at that revision, so the approval is for the exact revision and
  deployment (documented by GitHub; not exercised here).

The project's own job makes that choice from the `classify` step's `class` and `approval` outputs, and runs
the `environment` gate on the one with a reviewer.

## The evidence file

The project's test command writes it to `$DELIVERY_EVIDENCE`. Unknown keys block, so a typo cannot
pass silently.

| Key | `container` | `installed-stg` |
| --- | --- | --- |
| `layer` | `container` | `installed-stg` |
| `revision` | the commit tested, full SHA, read from git | same |
| `container_image` | `$DELIVERY_CONTAINER_IMAGE` | not allowed |
| `stg_deployed_revision` | not allowed | the commit STG reports it runs, or `null` when unreadable |
| `test_layers` | every applicable layer, id to result, at least one | same |
| `coverage` | `{"metric", "percent"}` | not allowed |
| `critical_user_journeys`, `risk_scenarios` | every id of the contract, id to result | same |
| `security_controls` | every control of the contract | at least one, each in the contract |
| `findings` | a list, empty when there are none | same |

## What it does not cover

- **The gates check evidence, not truth.** The project's own commands write the results. The gates
  check that they are complete, bound to the exact revision and the pinned image, and inside the
  floor. A command that writes `pass` without testing passes.
- **The STG must report the commit it runs.** [#193](https://github.com/tedeuxx/mhw/issues/193) found
  that a served page can expose its release and not its commit. Where STG cannot report the commit,
  `stg_deployed_revision` is `null` and the gate blocks; it never infers a match.
- **Bug Issues are checked for shape only.** Nothing reads whether `bug_issue` exists or carries the
  contract's `issue_label`.
- **Environments and reviewers are the project's settings.** The reference cannot create them.
  Required reviewers on a private repository need a paid GitHub plan. The gate checks that a reviewer
  is required, not who it is.
- **Risk labels are read at run time.** A label changed on the merged pull request before the run
  changes the class. The class is printed in the run log.
- **Recovery is in [docs/recovery-reference.md](recovery-reference.md)**: two more gates of the same Action,
  `recovery-plan` before the PROD deployment and `prod-validation` after it.
- **Local runs authorise nothing.** The gates (`node src/action/gates.js delivery-gate <gate>` in a
  checkout of mhw) run anywhere, but only the containerised run in
  the pipeline is evidence; outside a container the `container` gate blocks. Its
  `--no-container-check` flag (the Action's `no-container-check` input) exists for the suite only: a
  project that passes it has no container evidence.

## Adopting it

Adoption in any repository is out of scope here and needs that repository's own Issue. It means:

- before the STG deployment, a job that runs `contract`, then the project's tests and `container` in its
  digest-pinned image, at the exact revision;
- after STG and before PROD, the same two again, then the project's STG tests and `installed-stg`, then
  `classify` and, for an owner approval, `environment`;
- around PROD, the recovery jobs of [docs/recovery-reference.md](recovery-reference.md);
- least privilege per job: `contents: read` for a gate, `actions: read` only where a job reads an
  environment's protection, `id-token: write` only on a deployment job; every action pinned by its full
  commit SHA, and no input or output interpolated into a `run:` block;
- the test commands that produce the evidence file, the environments with the owner as reviewer on the
  approval one, and an STG that exposes its commit.

**A caller of mhw's former reusable workflow, `reference-delivery-gate.yml`,** keeps working while its pin
names an mhw commit that carries the file. Moving the pin past its removal fails when the run starts, so
nothing deploys; the project then writes the jobs above.

**Named risk:** the owner's only deploying project runs a single environment with no STG. Adopting the
gates there needs its own decision first: the `installed-stg` gate has nothing to read without an STG, and
it blocks.
