# ADR-0062: The model-graded skills eval runs locally before the release candidate, and only informs

- **Status:** ~~proposed~~ accepted (ratified by the owner on 2026-12-19, [«Roda no cloud»](https://github.com/tedeuxx/mhw/issues/692#issuecomment-7870230847), with one change: `quality-assurance` runs the eval in a Claude Code cloud session before each release candidate and posts the result on its pull request, still informing only; whether it fits in the cloud VM is to measure, in [#699](https://github.com/tedeuxx/mhw/issues/699)). The rule is the owner's decision D1
  ([#531, 2026-11-20](https://github.com/tedeuxx/mhw/issues/531#issuecomment-7050884946)); ~~this record of it
  waits for his ratification.~~
- **Deciders:** the owner, answering D1 on #531 with *"Local antes do RC"* ("Local, before the release
  candidate"); written by the build lane for #554
- **Date:** 2026-12-09
- **Issues:** [#554](https://github.com/tedeuxx/mhw/issues/554) (slice (c) of
  [#531](https://github.com/tedeuxx/mhw/issues/531)); it cites the check of slice (b),
  [#553](https://github.com/tedeuxx/mhw/issues/553), merged in
  [PR #648](https://github.com/tedeuxx/mhw/pull/648)

## Context and problem

The owner's ask on #531 (2026-11-20, translated): beyond some test in CI of the effectiveness of skills
before a new mhw version is published for use, he also wants information on the effectiveness of
subagents logged at runtime. This record is about the first half: how the method's skills are evaluated
before a release.

Two kinds of evaluation exist, and they prove different things:

- **A structural eval** is deterministic: the same tree gives the same answer, with no model call, no
  secret and no network. It can prove that front matter loads, references resolve and renders carry
  their source. It cannot prove that a skill triggers, helps or is followed.
- **A model-graded eval** runs prompts through an agent with and without the skills and has a model
  grade the answers. In Claude Code it is `claude plugin eval`. It can say something about triggering
  and helping, but it calls a model on every run: it costs money or subscription allowance, it needs a
  credential, and its result varies between runs (the command has `--runs` and `--threshold` options
  for that reason).

#304, an earlier behavioural evaluation of the plugin, was closed on 2026-08-24 because the command was
early access. The intake on #531 reported that on CLI 2.1.329, `claude plugin eval init --bare
--eval-dir evals discovery` exits 0 and scaffolds a suite. On 2026-12-09, `claude plugin eval --help` on
CLI 2.1.337 lists, among others, `--ablation` (a no-plugin baseline arm), `--threshold` (exit 1 below a
score), `--max-cost-usd`, `--json` and `--no-publish`; the help text says the HTML report is published to
claude.ai by default where the account supports it. That is the help text, read; **no eval run has been
measured**, because a run calls a model.

The question D1 put to the owner: where does the model-graded eval run, and does it block?

## Decision drivers

- The owner's ruling D1 on #531.
- No paid API use without his grant: the owner overlay grants none, and writing a CI secret is his act
  (the deny floor refuses `gh secret set` to agents, ADR-0016).
- A release gate must not turn noise into red or green. A non-deterministic score as a blocking check
  fails or passes a release candidate on a run, not on the change.
- Name a check for what it proves. A structural check called "effectiveness" would be a green that does
  not prove what it says (#531, intake scenario 3).
- This repository is public. An eval report carries prompts, answers and grader text.

## Considered options

1. **Locally, by the owner, before the release candidate merges; informative only (chosen by the
   owner).** CI holds no API secret and makes no model call. The owner runs the eval on his own machine
   with his own credential, and the result informs his go. Trade-off: nothing makes the run happen, and
   a release can merge with no eval at all.
2. **In CI, blocking the release candidate.** The strongest rejected option: it would run on every
   release candidate without anyone remembering it. Rejected: it needs an API secret in CI and paid use
   on every run, and it would make a noisy score a merge condition.
3. **Never.** Rejected: it leaves the only check that says anything about whether a skill helps out of
   the release route entirely.

## Decision outcome

**Chosen: option 1.**

- **CI keeps a structural, deterministic eval, and it blocks.** It is the `skills-structural-check` job
  in `.github/workflows/tests.yml`, running `node .github/scripts/skills-structural-check.js` over the
  method's skill, command and agent sources (#553, PR #648). It is among `delivery-ci`'s `needs`, so a
  finding turns `delivery-ci` red. It prints that it proves structure only. It blocks a merge by a
  required status only once the ruleset requiring `delivery-ci` (`global/github-repo-settings.json`) is
  applied, and that ruleset is written, not applied; until then the merge skill's conditions hold it.
- **The model-graded eval runs locally, by the owner, before the release candidate merges.** He runs
  `claude plugin eval` on his own machine, with his own credential, against the release candidate's head.
  No API secret goes into CI and no CI job calls a model.
- **Its result is an informative comment on the `rc/next` → `main` pull request.** It is not a merge
  condition: no check, status or ruleset reads it, and a missing or failing result does not hold the
  merge. The owner's go does, as before (`workspace/README.md`, *Releasing the candidate*).
- **The comment's form, this record's reading for his ratification:** the command with its options, the
  CLI version, the head it ran against, and the score per case with the threshold result. No prompts,
  transcripts or grader text, because the pull request is public. `--no-publish` keeps the HTML report
  off claude.ai, where by default the command publishes it.
- **The report stays out of the checkout, this record's reading for his ratification.** `--no-publish`
  stops only the upload: the report and the run results (prompts, answers, grader text) are still
  written, by default under the plugin's eval directory or `./evals/results/`, inside a public
  repository's checkout. The step runs with `--output-dir` and `--report` pointing outside the checkout,
  and `.gitignore` carries `evals/results/` so the default location is not committed by a later
  `git add -A`. The ignore entry covers only that path; a run pointed at another path inside the
  checkout is not caught.
- **No eval suite exists yet.** There is no `evals/` directory on `rc/next` and no case file in the
  repository, so until a suite is authored the step has nothing to run. The target is the owner's to
  choose, and none resolves yet: the repository has no plugin manifest, and whether `method/` resolves
  as a skills-dir target is not measured. Authoring a suite and choosing its target are outside this
  record and its slice, and are the owner's to open as work.
- **Where it is written:** `workspace/README.md`, step 1 of *Releasing the candidate*, names the step
  and its evidence level.

## Consequences

### Good

- CI stays free of model calls, secrets and paid use, and its blocking check is deterministic.
- The one check that can say something about whether a skill helps has a named place in the release
  route, where the owner already stops to give his go.
- The structural check and the model-graded eval each claim only what they prove.

### Bad, and the limits

- **It is an instruction, and nothing enforces it.** No hook, check, status or ruleset runs the eval or
  reads its comment. A release candidate can merge with no run and no comment, and nothing reports it.
  Hooks are reserved for existential risk (ADR-0035), so none is proposed.
- **Until a suite exists the step is empty.** The record places the step; it makes no skill measurable.
- **The result is a model's grade of a model's work.** The grader defaults to a smaller model, and a
  score varies between runs. It informs; it proves nothing about the change.
- **The run costs the owner's allowance**, on every release candidate he chooses to evaluate.
  `--max-cost-usd` can cap a run; no ceiling is set here.
- **The comment is a claim nothing verifies.** Nothing checks that its scores came from a run at that
  head.
- **It adds no evidence to ADR-0015's PROD test.** That test is the `tests` job and the PROD canary; this
  step is outside both.

### Evidence

| Claim | Level |
| --- | --- |
| D1 is the owner's ruling | his comment on #531, cited above |
| The structural check runs in CI and turns `delivery-ci` red on a finding | written and tested (#553, PR #648) |
| That check blocks a merge by a required status | **not**: the ruleset is written, not applied |
| `evals/results/` is ignored by git | written: `.gitignore` |
| The local step is named in the release route | written: `workspace/README.md`, *Releasing the candidate*, step 1 |
| The owner runs the eval before a release candidate | **not**: an instruction; no run measured, no suite exists |
| `claude plugin eval` options and default publishing | read from `--help` on CLI 2.1.337, 2026-12-09; not run |

## Amendment 2026-12-19: `quality-assurance` runs it in a cloud session (#699)

The owner ratified this record with one change ([«Roda no cloud»](https://github.com/tedeuxx/mhw/issues/692#issuecomment-7870230847)):
~~the owner runs the eval locally~~ `quality-assurance` runs it in a Claude Code cloud session before each
release candidate and posts the result on the candidate's pull request, still informing only. Everything
else above stands: no check reads the result, `--no-publish`, the report outside the checkout, no
prompts or grader text on the public pull request, and no suite exists yet.

**Whether it fits in the cloud VM, measured for #699 on 2026-12-19:** Claude Code 2.1.353 in a cloud
session on a 4-CPU, 16 GB VM ran `claude plugin eval` over one bare case authored in a scratch
directory (`init --bare`, a one-line prompt and one LLM grader), with `--runs 1 --ablation none
--no-publish --max-cost-usd 0.25 --threshold 0` and `--output-dir`/`--report` outside any checkout: one
run, score 1.00, 4 seconds, USD 0.02, exit 0. A first attempt without `--trust-plugin` exited 1: a
session with no terminal cannot answer the trust prompt (the measuring run passed the flag for its own
two-line scratch suite, which is a measurement, not a decision for the step).

**Proposed, awaiting the owner's ratification: whether the step may pass `--trust-plugin`.** Granting a
plugin and its eval suite trust is his decision, not an agent's; the flag skips the prompt that exists
for exactly that (`--help`: "like --dangerously-skip-permissions"). The reading proposed for his
ratification: in a cloud session, `quality-assurance` passes `--trust-plugin` only for this repository's
own suite at the release candidate's head. **Until he decides, the cloud run is blocked on that
decision**: `quality-assurance` does not pass the flag, and its comment on the release candidate says
the eval did not run for that reason. **Not measured:** a run over the method's skills (no suite exists, and
whether `method/` resolves as a target is unmeasured) and its cost at that size.

Carried by ~~`method/agents/quality-assurance.md` (*Your mandate*) and~~ `workspace/README.md` (*Releasing
the candidate*, step 1), to which the `github` skill sends the gate (struck 2026-12-23, #757: the brief holds the
mandate only). An instruction: nothing runs the eval or reads its result.

## Links

- Issues [#554](https://github.com/tedeuxx/mhw/issues/554), [#531](https://github.com/tedeuxx/mhw/issues/531),
  [#553](https://github.com/tedeuxx/mhw/issues/553), [#304](https://github.com/tedeuxx/mhw/issues/304);
  [PR #648](https://github.com/tedeuxx/mhw/pull/648).
- [ADR-0015](0015-master-of-first-principles-ethical-locks-on-own-aims.md),
  [ADR-0016](0016-user-level-deny-floor-rendered-per-harness.md),
  [ADR-0021](0021-workspace-session-intake-and-ci-publication.md),
  [ADR-0035](0035-workstation-blueprint-reconciliation.md).
- [`workspace/README.md`](../../workspace/README.md), *Releasing the candidate*.
