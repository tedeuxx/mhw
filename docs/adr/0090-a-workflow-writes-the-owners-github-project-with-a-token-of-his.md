# ADR-0090: A workflow writes the owner's GitHub Project, with a token that only `main` can use

- **Status:** proposed
- **Deciders:** the owner, through his choices of 2026-12-31 and 2027-01-01 recorded on
  [#913](https://github.com/tedeuxx/phw/issues/913); written by `harness-engineer`
- **Date:** 2027-01-02

## Context and problem

The owner wants to see the health of the sprint in charts, and each Issue with its metrics, inside GitHub. He rejected a page in a
fixed Issue and chose GitHub Projects, knowing that it needs a token of his.

The Project belongs to his user account and is private. GitHub's documentation says that neither a workflow's own `GITHUB_TOKEN` nor
a fine-grained token reaches a user's Project (reported by the session that read it). What is left is a classic token with the scope
`project`. **No workflow here has held a credential that writes as the owner outside this repository**: the one stored today, for
`skills-eval`, only calls Claude, and so will the one planned for `agent-review`.

## Decision drivers

- The Project updates itself: he is on a phone, and no one copies values by hand.
- Code that no release has carried never runs with his token.
- The Project is private, and this repository's run logs are public.
- A failure is seen, and never looks like a healthy sprint.

## Considered options

1. **A classic token, scope `project`, in an environment limited to `main` (chosen).** Trade-off: the scope cannot be narrowed to one
   Project. It writes to every Project its account can write to, those of an organization included (from memory, not checked), and it
   expires.
2. **The same environment, open to `rc/next` too.** Changes would act at once. Rejected: agents merge into `rc/next`, so a change that
   the owner never released would run with his token.
3. **The page in a fixed Issue.** No new credential. Rejected by the owner: «issue fixo não eh uma solução adequada».
4. **GitHub Pages.** One screen, no token. Offered to the owner and not chosen.

## Decision outcome

Option 1. The workflow is `.github/workflows/sprint-project.yml`; its fields and rules are in the description of
[#913](https://github.com/tedeuxx/phw/issues/913).

- **The secret** is `SPRINT_PROJECT_TOKEN`, in the environment `sprint-project`, limited to `main`. One step of one job sees it, and
  that job has only `contents: read` on this repository. With no environment, nothing is written. If the environment is open to
  more than `main`, or a repository secret has the same name, the run is red.
- **The scope is `project` and nothing else**, for 90 days. Adding `repo` would let the token write to his repositories: it needs his
  decision and an amendment here.
- **What it writes:** values of named fields, new items, a new sprint's option in one field, and its own daily status update. It never
  sets Status, because Done would close an open Issue. It never removes an item, or touches one from elsewhere.
- **The lines the scripts log** carry counts and field names, never a title or a value. The plan itself is in the public log,
  compressed, because GitHub prints a step's variables: anyone can decode it. It holds only what this public tracker already shows.

**Left for the owner: whose token it is.** This record holds for both. The separate account was not tried.

| | His own account | A separate account, invited to this one Project |
|---|---|---|
| If the token leaks | Every Project he can write to | This Project only |
| What it costs him | One token | One more account to create and protect, then the token |
| Whose name the status updates carry | His | The robot's |

## Consequences

- Good: the sprint is read in GitHub, with no service outside it and no work by hand during a sprint.
- Good: the token waits in the same kind of environment as the one of `skills-eval`.
- Bad: each change to the workflow or its scripts acts only after a release.
- Bad: every 90 days he makes a new token. Until then the run is red and the Project keeps its last values. The items carry no
  date of writing: an old date on the newest status update is the sign.
- Bad: what the scripts may write is held by their code and their tests. GitHub enforces only the scope and the branch.
- Bad: once the environment exists, the page in #928 is no longer updated, so that both do not spend the same hourly API allowance.
  If the Project then fails, neither is current until that is repaired or the environment is removed.
- Bad: charts have no API, so the chart's period is changed by hand at each new sprint.
- To undo it: revoke the token and remove the environment, which also brings the page in #928 back. Nothing else in the loop reads
  the Project.

## Links

- [#913](https://github.com/tedeuxx/phw/issues/913), [#928](https://github.com/tedeuxx/phw/issues/928) (the page it will replace)
- [ADR-0062](0062-the-model-graded-skills-eval-runs-locally-before-the-release-candidate.md) and
  [ADR-0081](0081-releases-are-also-reviewed-in-visible-jobs-that-clear-no-merge.md), the environments limited to `main`
- [ADR-0084](0084-phw-publishes-what-a-run-cost-at-list-price.md), why the usage figures are already public
