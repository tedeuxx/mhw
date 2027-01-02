# Effectiveness aggregates

Each `<since>_<until>.json` file here is the aggregate of one effectiveness report over that window. The
owner's ruling D2 on [#531](https://github.com/tedeuxx/phw/issues/531) decides the split: the raw signals
stay on the tracker as the source, the aggregate is generated on demand into this directory, and no tracker
comment is written. The generator is slice (d), [#555](https://github.com/tedeuxx/phw/issues/555).

## Generate one

```sh
node method/scripts/effectiveness-aggregate.js --repo=tedeuxx/phw --since=YYYY-MM-DD --until=YYYY-MM-DD
```

This runs the read-only report of `method/scripts/effectiveness-report.js` (#552) in process and writes
`docs/effectiveness/<since>_<until>.json`. To aggregate a report you already saved, pass
`--input=REPORT.json --repo=OWNER/REPO` instead; a report of any other repository is refused. `--out=DIR` changes the directory, and `--git=DIR` and `--ref=REF` choose
the clone and the history the merge reverts are read from. The script calls `gh api` with `-X GET`,
`git rev-parse` and `git log`. It writes nothing to the tracker.
The file carries no timestamp of the run, so a re-run over the same report writes the same bytes. Commit
the file like any other change.

## What an aggregate file carries

Only counts, sums, medians and maxima, closed enums, PR numbers, the two schema ids, the window's dates,
the commit the history was read at, the repository's `OWNER/REPO` and the provenance legend. Issues are
only counted. No URL, no comment text and no author is copied. The repository, the two dates and the commit
are the only strings copied from the report, and only once their shape passes (`OWNER/REPO` equal to
`--repo`, real calendar dates with since not after until, 40 hexadecimal characters). An input that is not
an effectiveness report, or holds a PR or Issue number twice, is refused whole, so free text in a malformed
input cannot reach the file. Firewall interventions are never counted (ADR-0005).

| key | what it counts | source | class |
| --- | --- | --- | --- |
| `gate` | gate rounds, the verdict literals (strict header only), reversals (`REQUEST-CHANGES` rounds) | gate marker | model, cross-context |
| `lens` | lens rounds and their states | lens marker | model, cross-context |
| `ceiling_h` | hours from a PR's creation to its last marker: median and maximum. This is work plus waiting, never effort | gate or lens marker | model, cross-context |
| `merge_reverts` | revert commits of a PR's merge commit in the history read; `unknown` counts PRs whose merge commit is not in it | git | objective |
| `reopened` | always unknown: a reopen is visible only in the Issue's event timeline, which the report cannot read without `gh api` | unavailable | objective |
| `owner_authorizations` | `urls`: `authorization:` URLs on gate rounds that point at a comment in this repository; `unrecognised`: `authorization:` lines whose value is not such a URL | owner comment | human |
| `usage` | summed worklog `usage` records, and how many PRs or Issues have complete, partial or no coverage. `list_price_usd_estimate` is list price, not money spent, over the `estimate_records` records that carry it | worklog | self-reported |
| `issues` | Issues closed in the window or referenced by a PR in it, and the closed ones' state reasons (`NONE` when the tracker gives none) | tracker state | objective |

## Limits of the aggregate

- The figures are only as good as the markers on the tracker. A comment added after the file was generated
  is not in it; generate again to include it.
- `usage` is self-reported and today usually empty (#556 is the instruction to record it). A
  `coverage.none` count is the true state, not a zero.
- Evidence level: *written and tested* on synthetic data. The committed file was generated once from the
  real tracker on 2026-12-06. No check regenerates it, so it can go stale.

## The follow-up figures

```sh
node method/scripts/follow-up-report.js --repo=tedeuxx/phw --since=YYYY-MM-DD --until=YYYY-MM-DD \
  --time-zone=America/Sao_Paulo
```

Read-only ([#858](https://github.com/tedeuxx/phw/issues/858)): it prints one JSON document and writes nothing. It holds
the iterations, the open backlog in and out of the active one, each local day's counts, the rules followed on the slices
merged to `--slice-branch` (default `rc/next`) with each departure and each rule's number of results that are not readable, and the cost
that worklog events record, split by session, model and agent. Each model says how many of its sessions had a list-price estimate, and
`sessions_with_partial_list_price` counts the sessions that had one for only some of their models. Each day's count names the GitHub search that reproduces
it. The one exception is "had ready", which lists its pull requests instead. The document's `limits` say what the
reading cannot tell. `--time-zone` defaults to UTC.

### The same figures, sprint by sprint

```sh
node method/scripts/follow-up-report.js --repo=tedeuxx/phw --by-iteration
```

Read-only too ([#913](https://github.com/tedeuxx/phw/issues/913)). It takes no window: it reads from the first sprint's creation to
now, where a sprint is a milestone whose title ends in `sprint-<number>`. It prints another JSON document, and the one above does
not change.

- **Which sprint a pull request merged to the slice branch belongs to:** the one that its cited Issue was in when it merged. With none, the only sprint open at
  that moment. Otherwise it is listed under `not_given_to_one_sprint` with the reason, and counts for no sprint.
  Pull requests merged to other branches are only counted, in `merged.to_other_branches`.
- **For each sprint:** the share of its slices that followed each rule, over those that could be read; how many
  of its Issues had measured usage; and tokens and list price for each Issue, over those that recorded the figure. The numbers
  of the pull requests or Issues stand beside every figure.
- **One row for each Issue of the sprint**, in `issues`: its number, its pull requests, its input tokens or why there is no
  figure (`not recorded`, or `a session of several Issues`), and the rules departed from. Its `usage_by_agent` holds the total of
  input tokens over every session recorded on it, split by agent ([#864](https://github.com/tedeuxx/phw/issues/864)). The part that
  no agent was given, and the output, which no record splits, are lines of their own. `main` is the session itself, by the role that it
  declared. `shared_total: true` means that a session whose total is counted here also posted a worklog event on another Issue, so the split
  covers work on both.
- **How many closed Issues have incomplete usage**, in `usage.closed_issues`: with no usage record, with no split, and with a shared
  total, each with its Issue numbers.
- **Usage is for each Issue, not for each pull request**, so a second pull request on an Issue does not read as a saving.
  The Issues are those that the pull request cites at the start of a line, or every one it cites where none is there.
  An Issue counts once, with all its usage, in the sprint of the last pull request merged for it. One that gets a pull request in
  a later sprint moves there, and the earlier sprint's figures change. A session that posted usage on several Issues is
  left out of the averages, with the Issue that carries its total, because that total covers them all. It is counted in
  `sessions_of_several_issues`; each such Issue is named in `recorded_but_left_out`, and where no average is left the page says "not averaged".
- **What was not recorded reads `not recorded`**, never zero. A sprint still open has `partial: true`.
- **It does not say when a rule came into force**, so a rule newer than a sprint reads as not followed there.

On 2026-12-31, over 230 merged pull requests, it made 219 calls and took about two minutes. Both grow with the history, and it stops
with exit code 1 if the repository passes 10,000 comments.

### The sprint's page on GitHub

[Issue #928](https://github.com/tedeuxx/phw/issues/928) is the page a person reads
([#913](https://github.com/tedeuxx/phw/issues/913)). The workflow `sprint-dashboard` rewrites its text at each merge into `rc/next`, and every
three hours once a release carries the workflow to `main`. **The page stops once the environment `sprint-project` exists**: the Project
below replaces it, and the Issue keeps its last text. Nothing outside GitHub is read. To print the same text without writing it:

```sh
node .github/scripts/sprint-dashboard.js --repo=tedeuxx/phw --time-zone=America/Sao_Paulo
```

It answers, for the sprint in progress: will it finish on time, what is stopped and why, and is the process followed. The figures
above follow, for the last six sprints.

- **The word for "on time"** compares the share of points closed with the share of time passed, from the milestone's creation to the
  start of its due day in UTC. *At risk* means that it is on time only when the points merged and still open are counted too.
- **An item waits for the owner** when the newest verdict on its open pull request is `APPROVE-PENDING-HUMAN`, or when the newest
  worklog event of its Issue says `"to": "owner"` in `handoff`. An item that waits for him and has neither
  is not counted as his, and the page says so.
- **What an item changes** is the first sentence of its Issue. The reason beside it is the state in the worklog event posted last.
  Both are as good as what was written there.
- **The share of the weekly allowance is not on the page**: no record on GitHub carries it.
- With fewer than 500 API calls left in the hour, the run leaves the page as it is, because the required review statuses use the
  same allowance.

### The sprint's GitHub Project

[A GitHub Project of the owner](https://github.com/users/tedeuxx/projects/1), number 1 (private, so anyone else gets a 404;
only available in the web interface), holds one item for each Issue of the sprint in progress and of every sprint
from 04 on ([#913](https://github.com/tedeuxx/phw/issues/913)). Its charts are made by hand on GitHub, once, and read the
fields that the workflow `sprint-project` fills. The same rules as the page give the word for "on time", where an item is and
the usage. **It is off until the owner stores a token**, and a run that
writes uses the copy on `main`, so a change to it acts after a release. Create the environment after that release, and store the
token in the same sitting: the page stops once the environment exists.

- **When it runs:** when `sprint-dashboard` ends, when a milestoned Issue is closed, reopened or moved, or by hand.
- **What it writes:** ten fields, whose names are in Portuguese, and one status update a day. It adds items and never removes
  or archives one. It never writes the Status field. The one thing it creates besides is the option of a new sprint in
  "Contada na sprint". Any other missing field or option stops the run with its name.
- **A second status update is created on the day the sprint changes, or when a value has to be removed.**
- **"O que muda" shows the title** when the Issue opens with its attribution line ("Requested by").
- **The status update is edited when what it says changes**, so its "Última mudança em" is the time of the last change.
- **"Espera por" says where each item is**, by the rules of the page, with one state more. An item that the page calls not
  started is "Em construção" when a draft pull request into `rc/next` cites it, or when its trusted worklog has an
  `implementation_start` event, or one of stage `build`, after the last merge and after the newest `intake` event. "Desde" is
  then the earliest of those. Otherwise it is "Começar".
- **The burndown is GitHub's own chart over time**: the sum of "Pontos", filtered by "Sprint atual". It was tried by hand.
  **A new sprint asks for one thing by hand: the chart's fixed period**, which has no API.
- **With fewer than 600 API calls left in the hour, nothing is read or written**, so that one reading, about 230 calls, leaves
  room for the required review statuses, which use the same allowance. On a busy day the Project can then be up to about four
  hours behind a merge (a replay of one week, not a measurement).
- **The lines the scripts log hold counts and field names alone**, because the Project is private. GitHub also prints a step's
  variables in the public log, so the plan is there, compressed, and anyone can decode it. It holds only what the public
  tracker already shows.

To see what it would change, without writing:

```sh
node .github/scripts/sprint-project.js plan --repo=tedeuxx/phw --time-zone=America/Sao_Paulo
```

That prints the wanted state. `write --dry-run` takes it on standard input, needs the token, and prints the counts of what differs.

**The token** is a classic personal access token with the scope `project` only, stored as the secret `SPRINT_PROJECT_TOKEN` of
the environment `sprint-project`, limited to the branch `main`. **It expires after 90 days.** The job `write` then fails and
says that GitHub refused the token. Make a new one, replace the secret in the environment, and run the workflow by hand. The
Project keeps its last values until then.
