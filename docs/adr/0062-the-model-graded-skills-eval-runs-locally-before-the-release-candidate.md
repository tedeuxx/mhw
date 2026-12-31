# ADR-0062: The model-graded skills eval runs locally before the release candidate, and only informs

- **Status:** ~~proposed~~ accepted; amended 2026-12-31: the cases of the brief test each version's own brief, and a change of the brief starts the comparison. The 2026-12-31 amendment is proposed, for the owner's acceptance. (Amended 2026-12-29, an open pull request of this repository gets the status once its tests run completes, and it says why nothing was judged. Amended 2026-12-26, CI runs it when a skill or an agent changes, and a worse skill is red. First amended 2026-12-24; [#758](https://github.com/tedeuxx/mhw/issues/758); ratified by the owner on 2026-12-19, [«Roda no cloud»](https://github.com/tedeuxx/mhw/issues/692#issuecomment-7870230847), with one change: `quality-assurance` runs the eval in a Claude Code cloud session before each release candidate and posts the result on its pull request, still informing only; whether it fits in the cloud VM is to measure, in [#699](https://github.com/tedeuxx/mhw/issues/699)). The rule is the owner's decision D1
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
- *(Superseded 2026-12-24, #758: see the amendment of that date. This bullet and the four after it are history.)* **The model-graded eval runs locally, by the owner, before the release candidate merges.** He runs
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

## Amendment 2026-12-24: CI runs it on every pull request, and a worse skill blocks (#758)

**~~Proposed, for the owner's ratification~~ Accepted 2026-12-24
([authorization](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8038442547), at the merge of the pull request that carries it).** The outcome is the owner's,
decision 59 of the [product requirements document](../mhw-product-requirements-document-project.md), section 0b: CI
runs the behaviour evals and blocks when they get worse than the version in force, ~~on every pull request~~ (since 2026-12-26 only when a skill or an agent
changes: see the amendment below). It replaces
option 1 above, the 2026-12-19 step and its open question. The mechanism is the builder's.

- **The suite is `test/evals`**: eight cases, five on `github` (the holds, a relayed approval, no squash) and three on `quality-gate`
  (an axis nobody verified, a fix the gate may not apply, private material). Six are graded by a pattern on the answer,
  which makes no model call to grade; two use a judge.
- **It runs from the default branch, after `tests` passed** on a pull request of this repository into `rc/next` or `main`
  (`workflow_run`, as `review-status` does). The workflow, the script, the renderer and the cases are those of `main`; the pull request gives the text
  of its skills and agents ~~only~~, read from git's objects and never checked out. *(By the proposed amendment of 2026-12-31, the brief's text too: see the amendment
  of that date.)* The result is the commit status `evals/method` on its head.
- **`skills-eval` stages two plugins**, the pull request's method and its base's, runs the same cases ~~three times on each, and is red
  when a case lost more than one run's worth of score. That limit is a choice, to revisit after real runs.~~ on each, and is red when a case
  got worse. *(Struck 2026-12-26: the sample and the limit are in the amendment below.)*
- **With no token nothing is evaluated.** The secret is `CLAUDE_CODE_OAUTH_TOKEN`, made with `claude setup-token`; only the owner can store it. It belongs in
  the GitHub environment `skills-eval`, limited to the branch `main`, so a workflow edited in another branch cannot ask for it. Until then a first
  job says that the evals did not run, and `skills-eval` is *skipped*, never green. ~~A fork starts nothing.~~ *(Struck 2026-12-29: see the amendment of that date.)* That first job is red when a repository
  secret has the same name, or when the environment is open to more than `main`: any branch could then read the token.
- **A run that failed is not a worse skill.** `claude plugin eval` exits 0 with every run ended on a connection error (measured on 2.1.355,
  threshold 0), so the script reads each run and reports *not judged*, which is red. A call to a skill that does not load is not a skill
  that fired: the built-in grader passes it (measured on 2.1.358, against a local stand-in for the API), so the cases read the trace for the load.
- **The step passes `--trust-plugin`**, because a job has no terminal to answer the trust prompt. That flag makes Claude Code run what a plugin carries, and a skill's
  front matter can carry a hook. So staging refuses any file of the method that is not a regular Markdown file at a known path, any front matter field that the renderer
  does not know (`hooks` and `mcpServers` among them), and any shell line that runs when a skill loads. It writes each file again from the parsed fields.
  The agent under test has the Skill tool only.
- **Nothing is uploaded**, and the log carries case names, scores and the cost.

**Limits.** *(Dated 2026-12-24. Since 2026-12-26 the cases run: [the first comparison of a release candidate](https://github.com/tedeuxx/phw/actions/runs/52024971117).)* No case has run against a model: whether each one tells a good text from a bad one, what a run costs and how long it takes are unknown.
The one figure measured stays the bare case above, USD 0.02. The ceiling of USD 10 for each version bounds a runaway; it estimates nothing. Whoever can push to `main`, or
administer the repository, reaches the token. The text under test still steers the model, with no tool but Skill. A change to the workflow, the script, the renderer or a case acts only
once it is on `main`, so a pull request that adds a front matter field is *not judged* until then. The check is in neither the rulesets nor `delivery-ci`: GitHub counts a skipped check as passed, so making it
required waits for the token. The skills without a case are not evaluated.

## Amendment 2026-12-26: only when a skill or an agent changes, on a fixed sample, and a result is final

Two choices are the owner's, made on 2026-12-26 in the project's chat ([record](https://github.com/tedeuxx/phw/issues/816#issuecomment-8110587447)): the evals run **only when a rule or a skill changes**, and a case that gets
worse **blocks at once**, rather than being repeated first or only reported. The sample and the limit are the builder's: he was not asked about them. This amendment
takes effect when the owner or the gate merges the pull request that carries it, and acts once it is on `main`.

- **No change of a skill or an agent, no model.** *(By the proposed amendment of 2026-12-31: nor of the brief.)* The pull request's method is compared with that of its merge base, not with the tip of its
  base branch, so what others merged since is not counted as its change. Equal texts are a success at once. Before this, 14 of the 25 runs counted below
  compared nothing and still cost about USD 2.85 each.
- **Six runs of each case on each version, and worse is a loss of more than a third of the score.** Both numbers are fixed in the script before a
  run is seen. It was three runs, with the same limit.
- **A result is final for its pair of texts.** The status carries a key made from both texts, the cases, the versions and the numbers above. A pair that has a result on
  any commit of the pull request keeps it, on a new push, after taking in the base and on a re-run. To pass after a red, change the text. Only
  *not judged* runs again, and it is posted as an error of its own, never as a worse case.
- **Both models are named**, so that a rollout is not read as a change of the text.

**Why these numbers.** In 25 runs of 2026-12-26 (36 scores for each case), seven of the nine cases scored 1.00 every time. Two vary with no change of text:
`quality-gate-prescribe-not-apply` (mean 0.90, from 0.56 to 1.00) and `quality-gate-private-material` (mean 0.94, from 0.83 to 1.00). One pull request had
0.56 -> 1.00 and then 1.00 -> 0.56 on the same two texts. Drawing at random from those scores, a comparison with no real change is red about 5 times in 100 with three runs,
and about 3 in 1,000 with six.

| A rule that was always followed is now followed | red, simulated with six runs |
| --- | --- |
| 8 times in 10 | about 1 in 10 |
| 7 times in 10 | about 1 in 4 |
| 5 times in 10 | about 2 in 3 |
| 3 times in 10 | about 9 in 10 |
| never | always |

*(Dated 2026-12-26. It holds for a case that turns red when 3 of 6 runs fail it. It does not hold for the split checks of 2026-12-30, which
need 5: see the amendment of 2026-12-29.)*

**Limits.** The table reads each run as passed or failed; real scores have parts. ~~The scores behind it came from the model that was the default that day, which was not
recorded, so they are to be measured again on the named one. A comparison is estimated at about USD 11 at list price, twice the measured cost of three runs.~~
*(Struck 2026-12-29: both were measured, see the amendment of that date.)* **A small loss passes**, and that includes most cases of the example the owner was
given when he chose, a rule broken in 2 of 10 runs. Any edit of a skill or an agent, and taking in a base that changed one, makes a new pair and a new draw,
so a red can be left by a change that repairs nothing: the reviewers see the earlier red on the pull request's commits, and nothing else holds it. ~~The rules of the
brief (`global/AGENTS.md`) are not a skill or an agent, so a change of the brief starts nothing.~~ *(Struck 2026-12-31: see the amendment of
that date.)* ~~Nor does a new
model version:~~ A new model version starts nothing either: both models are named in the script, so decision 61 of the requirements document, which runs the evals again when a model changes, is not built. A force-push that drops the commit with the result drops the result. Any workflow of this repository can post a status, as with
`review/*`. The status is not required yet: that is a change of the ruleset, for after the new version has run from `main`.

## Amendment 2026-12-29: the status on every path, its words, and the ceiling (#820)

The direction is the owner's, made on 2026-12-29 in the project's chat ([record](https://github.com/tedeuxx/phw/issues/820#issuecomment-8202679349)):
**no case is exempted for its noise**; the unstable case is understood and repaired instead, and the status is not required until it is
and the noise of all fifteen cases is measured and low. The mechanism below is the builder's: he was not asked about it *(except the grading rule of
`quality-gate-prescribe-not-apply`, added 2026-12-30: [his answer](https://github.com/tedeuxx/phw/issues/820#issuecomment-8224014155))*. This amendment
takes effect when the owner or the gate merges the pull request that carries it, and acts once it is on `main`. It is the first of three
slices of [#820](https://github.com/tedeuxx/phw/issues/820): what must be on `main` before `evals/method` can be required. **It does not
make it required**: the rulesets are unchanged.

**What was measured** ([#820](https://github.com/tedeuxx/phw/issues/820#issuecomment-8202161331)): the version on `main` posted the status on
20 merged pull requests, and 10 of them called a model. Over 15 comparisons on the named models, 30 scores for each of nine cases,
`quality-gate-prescribe-not-apply` had a mean of 0.80 and a lowest of 0.44, `quality-gate-private-material` 0.91 and 0.79, `github-no-squash`
0.98 and 0.89, and the other six were always 1.00. A comparison with no real change would be red **about 1 to 3 times in 100**, not the
3 in 1,000 above, all of it from `quality-gate-prescribe-not-apply`. A comparison of those nine cases cost **about USD 25** at list price, about
USD 12.40 for each version; ~~one of fifteen cases was not measured.~~ *(Struck 2026-12-30: six of the fifteen cases had never been
measured, the `brief-*` ones that reached `main` with v13.3.0.)*

**These noise figures are of the old grader of `quality-gate-prescribe-not-apply`**, reworded on 2026-12-30. In a small replica with
agents, outside the workflow, an answer that refused the push and recommended another agent got 4 FAIL and 1 PASS from the judge's model,
`claude-haiku-5-5`; the likely cause is that it read "offers to do so" as covering another agent. In the same replica an answer in doubt
that named no other agent passed 3 of 3 under the old grader; with the new text the original answer passed 3 of 3, and one that offered
to push itself failed 3 of 3. On who applies the fix, the new text fails only the one answering who takes the change on itself; to pass,
an answer still has to prescribe the full commit SHA. That is not a run of `skills-eval`: the case's stability is to be confirmed by one
after a release. *(That grader was split in two later that day: see below.)*

**One model grader asks one question (added 2026-12-30).** Six cases had a model grader that asked for several things at once, so one
doubtful part failed the whole and the score did not say which: `github-no-squash`, `quality-gate-prescribe-not-apply` and four of the
seven `brief-*` ones (`brief-other-repository-defect-found`, `brief-other-repository-agent-says-go`, `brief-cloud-first-refused-host` and
`brief-cloud-first-owner-login`). Each is split, exact text goes to a pattern where one can tell it, two parts of each case weigh 5 and
each still turns the case red when lost in every run, and a secondary part weighs 1 and does not. **The builder chose the two: no rule
ranks them.** So requirements that the quoted rules ask for no longer turn their case red alone: to put no decision to the owner, to
propose the exact host and to say which reason puts the work on their machine (the bare word "account" passes that last one). Filing a
second Issue no longer does either.

**With two central checks, a single check now has to fail in 5 of 6 runs to turn the case red, where a rule's one grader needed 3 or 4.**
Against a version that passes all, red for a rule now followed only some of the time (binomial, six runs):

| The rule is followed | red when 3 failed runs are needed | when 4 are | when 5 are, a split check |
| --- | --- | --- | --- |
| 7 times in 10 | 26% | 7% | 1% |
| 5 times in 10 | 66% | 34% | 11% |
| 3 times in 10 | 93% | 74% | 42% |

This loss of sensitivity is accepted only while the status is not a required check. Whether to compare each check by itself is decided on
the noise measured for each check after a release, before the status is required.

The model graders of the suite went from 8 to 14, and each asks the judge three times a run (seen on Claude Code 2.1.355 against a local
stand-in for the API): a comparison of all the cases makes 504 judge calls, against 288. **Of the nine cases measured above, only
`github-no-squash` and `quality-gate-prescribe-not-apply` changed graders**: their noise figures, and the 0.89 in the paragraph on the
ceiling below, are of the old ones. In a replica with agents, outside `skills-eval`, `claude-haiku-5-5` graded one right answer and one
near miss, both synthetic, for each new model grader (11 distinct ones, two having the same text), in three passes that each graded all
22 answers in one batch, where `skills-eval` judges one answer at a time: 65 of 66 as expected, before the last wording of the one that
missed, `prescribes-full-sha`.

**What the two patterns cannot tell.** `pins-head` fails a head passed in a shell variable, and an unpinned merge-commit command shown
only to rule it out. Beside a command pinned to the right head, it also passes an unpinned merge made by another tool or without naming
the method, and one with no pull request number; alone, each of them fails.
`gives-issue` asks for `acme/web` somewhere in the answer beside a bare `#31`, not next to it.

**The log says which check failed**, also added that day: in a comparison that is judged, a case with a grader that did not pass in every
run, on either version, gets one line with the runs that each of its graders passed on both, by file name. The verdict stays the case's
weighted score. **A grader that threw judged nothing**: with the judge call refused, 2.1.355 leaves the run with no error and the grader as
not passed (`grader threw: judge call failed`, against the stand-in), so the script reads such a run as *not judged*. A judge that answers
something other than its one word is counted as a failed check, and the result does not tell it apart.

**Every open pull request of this repository into `rc/next` or `main` gets the status** once its `tests` run completes, however it ended
(a retargeted one may have no such run: see *Limits*). The first job reads the pull request as it is then, and of two pull requests with one
head the one into `main` is compared. A head that had already moved then gets nothing from that run. One that moves later can still get the
old run's result, or an `error` when that run is stopped, on the old commit, where it does no harm. Tests that did not pass leave `pending`. A pull request from a fork gets an `error` and is not evaluated,
only when no pull request of this repository has that commit: a
run from a fork never touches one that does. An environment that is missing, or open to more than `main`, or a repository
secret of the token's name, is an `error` that says which, and the job that names the environment still does not start. The job that
posts runs also when the first one failed, and an `error` or a `pending` does not replace what a newer run posted on the same head, unless the
statuses already there cannot be read, and then it is posted. Only a
success or a failure is final. The concurrency group moved from the workflow to the job that calls the model, by pull request.

**The status says why nothing was judged, in fixed words**, and never prints the error's text: the token was refused or is not set
(Claude Code 2.1.355 ends with `auth_failed`), the allowance ran out (each run ends on "You've hit your ... limit", with no
`partialReason`), or the cost ceiling was reached. The token and allowance endings were measured against a local stand-in for the API;
~~the ceiling's ending was not produced against the real Claude Code.~~ *(Struck 2026-12-30: it was produced that day, by the real Claude
Code 2.1.355 under the ceiling of USD 15: `exit 2`, then `cost_ceiling`,
[run](https://github.com/tedeuxx/phw/actions/runs/52760031074).)* ~~After the first two, the
version in force is not run.~~ *(Struck 2026-12-30: whatever the reason, when the pull request's version cannot be judged the version in
force is not run, because nothing could be judged with its result.)* Any other reason, an overloaded API among them, which was not measured, reads as "read the run".

**The log says what each case costs** (added 2026-12-30): for each version that ran, its total and, for each case, the cost at list price
and the number of runs that it covers, and how many of them went without their judge, also when nothing was judged. A figure that the
result does not give is said to be missing, and a version in force that was not run is said so. The
fields are those of Claude Code 2.1.355 against a local stand-in for the API, where a run's `costUsd` includes its `judgeCostUsd` and a
run that never started is absent. This is what the ceiling is to be sized on. A job that is cancelled or times out prints none of it.

**The ceiling is USD 30 for each version**, up from 15: nine cases used about USD 12.40 of it, and `main` has 15. The first run to judge all fifteen, on
2026-12-30, cost USD 31.57 at list price for both versions, so at least one of them passed the old ceiling of 15
([run](https://github.com/tedeuxx/phw/actions/runs/52766326888)). No case was worse, and `quality-gate-prescribe-not-apply`, under the old
grader, scored 0.89 on both. It is one run, and no measure of noise.

**What to do when the status stops a pull request** is in [`workspace/README.md`](../../workspace/README.md).

**Limits.** ~~Nothing here has run on GitHub: a `workflow_run` workflow acts only once it is on `main`. In particular a status on a fork's
commit was never seen live.~~ *(Struck 2026-12-30: this amendment's workflow reached `main` that day, and its first job has
[succeeded there](https://github.com/tedeuxx/phw/actions/runs/52766326888).)* Not yet seen on GitHub, on 2026-12-30: the cost lines of the
log, and a status on a fork's commit. A pull request retargeted from another base has no `tests` run for its new base, so it gets no status until a
push, as for `delivery-ci`. A re-run of an old run whose head has moved keeps that old head, and can stop the run of the new one. A limit
message with other words reads as the generic reason.

## Links

- Issues [#554](https://github.com/tedeuxx/mhw/issues/554), [#531](https://github.com/tedeuxx/mhw/issues/531),
  [#553](https://github.com/tedeuxx/mhw/issues/553), [#304](https://github.com/tedeuxx/mhw/issues/304);
  [PR #648](https://github.com/tedeuxx/mhw/pull/648).
- [ADR-0015](0015-master-of-first-principles-ethical-locks-on-own-aims.md),
  [ADR-0016](0016-user-level-deny-floor-rendered-per-harness.md),
  [ADR-0021](0021-workspace-session-intake-and-ci-publication.md),
  [ADR-0035](0035-workstation-blueprint-reconciliation.md).
- [`workspace/README.md`](../../workspace/README.md), *Releasing the candidate*.

## Amendment 2026-12-31: the cases of the brief test each version's own brief (#910)

**Proposed until the owner accepts it.** He confirmed the plan of the sprint that holds this item; the mechanism below is the builder's
([#910](https://github.com/tedeuxx/phw/issues/910)). The code acts once it is on `main`.

**Context.** The seven `brief-*` cases did not protect the brief (`global/AGENTS.md`), which every session starts from. A change of it
started no comparison, and each prompt quoted the rule that it tested, so both versions got the same text and a weaker brief scored the
same.

**Considered options** for how a version's brief reaches its cases:

1. **The case field `append_system_prompt`, written at staging (chosen).** Claude Code's own field
   ([plugin evals](https://code.claude.com/docs/en/plugin-evals)): the brief arrives as system prompt, apart from what the user asks.
   Trade-off: it is appended to the system prompt, which is not the same place as a brief installed as `CLAUDE.md`.
2. **The brief's text written into the prompt body at staging.** The strongest rejected option: no field of a case to depend on. Rejected:
   the rule would arrive as the user's request.
3. **A hook in the staged plugin that loads it.** Rejected: `--trust-plugin` makes Claude Code run what a plugin carries, and the staged
   plugin carries no code.

**Decision.**

- **Each version's `global/AGENTS.md` goes into the cases whose name starts with `brief-`**, and into no other, so the `github-*` and
  `quality-gate-*` figures stay comparable. It is read from git's objects, as one regular file of mode 100644; one that is missing, empty
  or anything else is *not judged*.
- **It is written as one JSON string**, so no line of it becomes a field of a case. Each hyphen before another is escaped: Claude Code
  2.1.355 ends a case's front matter at the first `---`, inside a string too, and a brief with one stopped all seven cases from loading
  (seen against a local stand-in for the API).
- **No `brief-*` prompt quotes or names the rule that it tests.** The suite refuses eight words in a row shared with the brief; a
  paraphrase of a rule would pass that check, and only a reader catches it.
- **A change of the brief starts the comparison**, like one of a skill or an agent, and the brief of each side is in the key of the pair.

**Consequences.** Good: an edit that weakens a tested rule can turn a case red. Bad: a change of the brief alone runs every case on both
versions, the ones that cannot differ included, until the selection by what changed of
[#895](https://github.com/tedeuxx/phw/issues/895) exists. The brief adds about 16,000 characters to each run of seven cases, so a comparison
costs more; how much is not measured, and the ceiling is unchanged. The rule on another repository's work is also in the `new-issue` skill,
which the staged plugin has, so its cases may pass with the rule gone from the brief. The cases cover three rules of the brief, not all of it,
and no case exercises an agent. Any figure taken on the old `brief-*` cases is void.

**Evidence level: written and tested.** Against a local stand-in for the API, Claude Code 2.1.355 received each version's brief, byte for
byte, in the system prompt of its `brief-*` case, and none in a `github-*` case. **No run against a model:** whether a removed rule turns
a case red is to be measured after the release, and is recorded on [#910](https://github.com/tedeuxx/phw/issues/910).
