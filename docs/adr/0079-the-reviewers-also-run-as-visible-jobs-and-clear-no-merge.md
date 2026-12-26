# ADR-0079: The reviewers also run as visible jobs on GitHub Actions, and clear no merge

- **Status:** proposed; it waits for the owner's merge of its pull request
- **Deciders:** the owner, in his project thread of 2026-12-26 ("so you can run in an action a session with a Claude agent
  customised by you", translated); the mechanism is Claude's
- **Date:** 2026-12-26
- **Builds on:** [ADR-0045](0045-delivery-on-github-rulesets-and-a-skill-with-review-verdicts-as-statuses.md) (the verdicts as statuses),
  [ADR-0062](0062-the-model-graded-skills-eval-runs-locally-before-the-release-candidate.md) (a token that only `main` can use)

## Context and problem

`quality-assurance` and `harness-engineer` review each pull request as subagents of the session that wrote it. GitHub Actions only reads
the verdict that they post. A round takes from 5 to 25 minutes, and during it the owner sees nothing: he thought that the reviews already ran on GitHub.

The repository is public. A reviewer reads text that a pull request chose, and a job that calls Claude holds a token of the owner's subscription.

## Decision drivers

- The owner can watch a review: that it started, what it reads, how long it took, what it said.
- No text of a pull request reaches the token, or clears its own merge.
- What a merge requires does not get weaker.
- One source for the reviewers: the agents and skills of `method/`.

## Considered options

1. **Jobs of our own that inform, beside the verdicts that the merge reads today (chosen).** Trade-off: until the owner decides that they count, a pull
   request is reviewed twice.
2. **The same jobs, and their approval clears the merge.** Rejected for now: no review of theirs has been compared with today's, they run nothing, and an
   approval that a pull request talks the reviewer into would merge.
3. **[Code Review](https://code.claude.com/docs/en/code-review.md), Anthropic's own service.** Rejected: it needs a Team or Enterprise plan (read 2026-12-26). It would
   also apply its own review, not this method's.
4. **`anthropics/claude-code-action`.** Rejected here: it gives the session a GitHub token, and this reviewer needs none. The job calls the Claude Code it wraps, directly, as `skills-eval` does.

## Decision outcome

Option 1: `.github/workflows/agent-review.yml` and `.github/scripts/agent-review.js`.

- **When:** after `tests` passes on a pull request of the owner's, not a draft, into `rc/next` or `main`. `harness-engineer` runs only into `rc/next`, when a harness path changed.
- **What runs is `main`'s**: the workflow, the script, the agents and the skills. The pull request is written as text files from git's objects, and nothing of it is checked out or run.
- **The reviewer only reads.** It has Read, Grep, Glob and Skill. Claude Code's `--restricted` holds the file tools in the folder of the evidence and ignores what the pull request carries for
  Claude Code. With no shell, no network tool and no way to write, its one way out is its answer.
- **The ways out are tried on every run**, before the token is there: ten calls against a local stand-in for the API, with the arguments of the real review and a made-up token. One that opens stops the job.
- **The token** is the secret `CLAUDE_CODE_OAUTH_TOKEN` of the environment `agent-review`, limited to `main`. One step holds it, with no GitHub token. An answer that holds a piece of it is not published.
- **The result** is the status `agent-review/<agent>` and one comment for each reviewer, posted by a job that has no Claude token. No ruleset requires the status. The comment has an envelope of its own and its
  author is `github-actions`, which `review-status.js` does not trust.
- **With no environment nothing is reviewed**, and the first job says so.

### What a reviewer that only reads loses

Today `quality-assurance` runs commands: it breaks code on purpose to see whether a test notices, and tries inputs of its own. The job cannot.

- **`revert-check`, a job of `tests.yml` with no secret, covers a part.** It puts back each changed file, one at a time, runs the test files that the pull request changes, and reports whether they went red. The reviewer reads that report.
- **Not covered:** a mutation finer than a whole file, a payload that the reviewer thinks of, a command it would like to run. It must name them as not verified, and what is not verified is never an approval.
- **The pull request's own code prints that report**, so it can be forged. The reviewer is told to read it as the author's claim.

This loss is one reason why the job clears no merge.

## Consequences

- Good: a review is a job with a name, a clock and a log that grows; its answer is in the run and on the pull request.
- Bad: each push to a pull request that is ready spends the owner's allowance twice more. The ceiling of USD 10 for each review bounds a runaway; the real cost is not known.
- Bad: every pull request waits for `revert-check`, which starts no new try after 6 minutes. A large one leaves files not tried, and the report lists them.
- Bad: a draft that becomes ready starts nothing: run its last `agent-review` run again.
- Bad: whoever can push to `main`, or administer the repository, reaches the token.
- A pull request can still talk the reviewer into a wrong answer. The answer informs only, so the cost is a wrong status.

### Evidence

| Claim | Level |
| --- | --- |
| The ways out are closed on Claude Code 2.1.355 | measured on Linux, in a cloud session, against a stand-in for the API |
| The evidence is gathered from a real pull request | measured on #801, in a cloud session; not on a runner |
| `revert-check` tells an asserted change from one that no test asserts | tested on a small repository made for it |
| A review by a model, its quality, its cost and its time | **not measured**: nothing has run |
| The workflow on GitHub | **not run**: it acts only once it is on `main` and the environment exists |

## Open, for the owner

- Whether the job's verdict replaces the one from the session, once some pull requests have both.
- Whether a change of text only gets a lighter review.
