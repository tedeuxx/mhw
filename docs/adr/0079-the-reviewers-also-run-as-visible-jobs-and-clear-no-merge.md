# ADR-0079: The reviewers also run as visible jobs on GitHub Actions, and clear no merge

- **Status:** proposed; it waits for the owner's merge of its pull request
- **Deciders:** the owner, in his project thread of 2026-12-26 ("so you can run in an action a session with a Claude agent
  customised by you"; and of `quality-assurance`: "who controls all of that and takes the approval decision is the qa", translated); the mechanism is Claude's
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
- `quality-assurance` decides the approval on real results: each gate, the regression stack and its own mutations, at the exact head. What has no proof is refused, not noted.
- One source for the reviewers: the agents and skills of `method/`.

## Considered options

1. **Jobs of our own that inform, beside the verdicts that the merge reads today (chosen).** Trade-off: until the owner decides that they count, a pull
   request is reviewed twice.
2. **The same jobs, and their approval clears the merge.** Rejected for now: no review of theirs has been compared with today's. *What a merge by this
   job needs*, below, says what is missing.
3. **[Code Review](https://code.claude.com/docs/en/code-review.md), Anthropic's own service.** Rejected: it needs a Team or Enterprise plan (read 2026-12-26). It would
   also apply its own review, not this method's.
4. **`anthropics/claude-code-action`.** Rejected here: it gives the session a GitHub token, and this reviewer needs none. The job calls the Claude Code it wraps, directly, as `skills-eval` does.

## Decision outcome

Option 1: `.github/workflows/agent-review.yml` and `.github/scripts/agent-review.js`.

- **When:** after `tests` passes on a pull request of the owner's, not a draft, into `rc/next` or `main`. `harness-engineer` runs only into `rc/next`, when a harness path changed.
- **What runs is `main`'s**: the workflow, the script, the agents and the skills. For the reviewer, the pull request is text files written from git's objects.
- **Five jobs in turn:** `lookup`, `ask`, `prove`, `review`, `publish`. `quality-assurance` reads the change and asks for what CI does not prove; a job with no token runs it; then the reviewers judge with the results.
- **The reviewer only reads.** It has Read, Grep, Glob and Skill. Claude Code's `--restricted` holds the file tools in the folder of the evidence and ignores what the pull request carries for
  Claude Code. With no shell, no network tool and no way to write, its one way out is its answer.
- **The ways out are tried on every run**, before the token is there: ten calls against a local stand-in for the API, with the arguments of the real review and a made-up token. One that opens stops the job.
- **The token** is the secret `CLAUDE_CODE_OAUTH_TOKEN` of the environment `agent-review`, limited to `main`. Two steps hold it, neither with a GitHub token. An answer that holds a piece of it is not published.
- **The result** is the status `agent-review/<agent>` and one comment for each reviewer, posted by a job that has no Claude token. No ruleset requires the status. The comment has an envelope of its own and its
  author is `github-actions`, which `review-status.js` does not trust.
- **With no environment nothing is reviewed**, and the first job says so.

### How the reviewer gets proof without a shell

- **The gates:** for each check at the exact head, its result and the end of its own log.
- **Its own runs:** in `ask`, it requests up to 12: a mutation (a file, a text that occurs once, its replacement) and a command, or a command alone. `prove` runs each on a clean copy of the head, in a container
  with no network, no capability and nothing of the job's environment. A mutation counts only when the same command is green without it. The exit code is read outside the container.
- **`revert-check`**, always: each changed file goes back to the base, one at a time, and the test files that the pull request changes must go red.
- The job `prove` has no Claude token and no environment, and its GitHub permission is to read a public repository. A request that a pull request talked the reviewer into runs there, with nothing to take.

### Who decides, and what code takes back

`quality-assurance` answers each of the 12 criteria of the Definition of Done, read from the skill on `main`: `met`, `not met`, `no proof` or `n/a`, with its proof. Then code, not a model, changes an approval:

- to `REQUEST-CHANGES` when a criterion is unanswered, `not met`, `no proof` or has nothing to show it; when a gate that the ruleset requires is not a success, or any other check failed or still runs; or when a run has no result;
- to `APPROVE-PENDING-HUMAN` when hold 2 applies or a release candidate is high-risk, also when either could not be read.

It never makes a verdict looser. The criteria, the holds and the merge contract of the `github` skill are unchanged.

### What a merge by this job needs

`quality-assurance` executes the merge in this method, and that stays: today it does so from a session, on its verdict comment. **No job here can merge**, because the session that decides has read text that the pull request chose. For the merge
to move to GitHub Actions, in a pull request of its own:

- a sixth job, the only one with `contents: write`. It runs no model, checks out only `main`, and reads no text of the pull request: it gets the verdict from the job's own output, not from a comment, plus the number and the head;
- it asks GitHub again for the contract's conditions (the required statuses, no other check red or running, `mergeable_state`, hold 2, the release risk), and merges with the head pinned, so that a push in between is refused;
- `review-status.js` must take this job's verdict without trusting every comment of `github-actions`, which a workflow in any branch can write. This is the change to the gate's authority;
- a merge made with the workflow's own `GITHUB_TOKEN` starts no other workflow, so what runs on a push to `rc/next` and `main` would not run. It needs a GitHub App's token, or those runs started explicitly.

What stays open even then: a pull request that talks the reviewer into calling a criterion `met` with a false proof. Code sees that a proof is written, not that it is true. Only the owner's own pull requests are reviewed, which bounds it.

## Consequences

- Good: a review is a job with a name, a clock and a log that grows; its answer is in the run and on the pull request.
- Bad: each push to a pull request that is ready spends the owner's allowance on up to three sessions, two of `quality-assurance` and one of `harness-engineer`. The ceiling of USD 10 for each bounds a runaway; the real cost is not known.
- Bad: there is one round of requests. A request with a wrong text to replace, or a command that is red before the mutation, has no result, and the approval falls. Running the workflow run again asks anew.
- Bad: the runs are on Linux with no network. A test that needs macOS, Windows, `docker` or a network has its proof from CI's own jobs alone.
- Bad: a draft that becomes ready starts nothing: run its last `agent-review` run again.
- Bad: whoever can push to `main`, or administer the repository, reaches the token.
- A pull request can still talk the reviewer into a wrong answer. The answer informs only, so the cost is a wrong status.

### Evidence

| Claim | Level |
| --- | --- |
| The ways out are closed on Claude Code 2.1.355 | measured on Linux, in a cloud session, against a stand-in for the API |
| The evidence is gathered from a real pull request | measured on #801, in a cloud session; not on a runner |
| `revert-check` tells an asserted change from one that no test asserts | tested on a small repository made for it, and run in the container on #802 |
| A request runs in a container with no network, no variable of the job, and no write outside its copy | measured with Docker on #802, in a cloud session; not on a runner |
| An approval without proof is taken back | tested, with made-up answers |
| A review by a model, its quality, its cost and its time | **not measured**: nothing has run |
| The workflow on GitHub | **not run**: it acts only once it is on `main` and the environment exists |

## Open, for the owner

- Whether the job's verdict replaces the one from the session, once some pull requests have both.
- Whether a change of text only gets a lighter review.
