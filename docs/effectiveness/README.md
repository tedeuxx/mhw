# Effectiveness aggregates

Each `<since>_<until>.json` file here is the aggregate of one effectiveness report over that window. The
owner's ruling D2 on [#531](https://github.com/tedeuxx/mhw/issues/531) decides the split: the raw signals
stay on the tracker as the source, the aggregate is generated on demand into this directory, and no tracker
comment is written. The generator is slice (d), [#555](https://github.com/tedeuxx/mhw/issues/555).

## Generate one

```sh
node method/scripts/effectiveness-aggregate.js --repo=tedeuxx/mhw --since=YYYY-MM-DD --until=YYYY-MM-DD
```

This runs the read-only report of `method/scripts/effectiveness-report.js` (#552) in process and writes
`docs/effectiveness/<since>_<until>.json`. To aggregate a report you already saved, pass
`--input=REPORT.json` instead. `--out=DIR` changes the directory, and `--git=DIR` and `--ref=REF` choose
the clone and the history the merge reverts are read from. The script calls `gh pr list|view`,
`gh issue list|view`, `git rev-parse` and `git log`, and never `gh api`. It writes nothing to the tracker.
The file carries no timestamp of the run, so a re-run over the same report writes the same bytes. Commit
the file like any other change.

## What a file carries

Only counts, sums, medians and maxima, closed enums, the window's dates, the commit the history was read
at, the repository's `OWNER/REPO` and the provenance legend. PRs are named by number. No URL, no comment
text and no author is copied. An input that is not an effectiveness report is refused whole, so free text
in a malformed input cannot reach the file. Firewall interventions are never counted (ADR-0005).

| key | what it counts | provenance |
| --- | --- | --- |
| `gate` | gate rounds, the verdict literals (strict header only), reversals (`REQUEST-CHANGES` rounds) | gate marker, model, cross-context |
| `lens` | lens rounds and their states | lens marker, model, cross-context |
| `ceiling_h` | hours from a PR's creation to its last marker: median and maximum. This is work plus waiting, never effort | gate or lens marker |
| `merge_reverts` | revert commits of a PR's merge commit in the history read; `unknown` counts PRs whose merge commit is not in it | git, objective |
| `reopened` | always unknown: a reopen is visible only in the Issue's event timeline, which the report cannot read without `gh api` | unavailable |
| `owner_authorizations` | `authorization:` URLs on gate rounds that point at a comment in this repository | owner comment, human |
| `usage` | summed worklog `usage` records, and how many PRs or Issues have complete, partial or no coverage | worklog, self-reported |
| `issues` | Issues closed in the window or referenced by a PR in it, and the closed ones' state reasons | tracker state |

## Limits

- The figures are only as good as the markers on the tracker. A comment added after the file was generated
  is not in it; generate again to include it.
- `usage` is self-reported and today usually empty (#556 is the instruction to record it). A
  `coverage.none` count is the true state, not a zero.
- Evidence level: *written and tested* on synthetic data. The committed file was generated once from the
  real tracker on 2026-12-06. No check regenerates it, so it can go stale.
