# phw-sprint-04 retrospective: scope record

commit: 529ab82181ad1f5ad0d8ea94a7d9eb23892ba1e7 (`origin/rc/next`)

Steps 1 and 2 of the `sprint-retrospective` rite. Query output only, no findings. Queries ran on 2026-12-29, up to about
21:55 UTC. Below, `R` stands for `repos/tedeuxx/phw`; type it out to run a command.

**This is a lower bound: at least these ran.**

## The iteration

One repository: `grep '^loop-mode-repos: ' docs/loop-mode.md` prints `loop-mode-repos: tedeuxx/phw`.

```
gh api R/milestones/5 -X GET --jq '[.title,.state,.open_issues,.closed_issues,.due_on]|@tsv'
→ phw-sprint-04  open  0  6  2027-01-04T00:00:00Z
gh api R/issues -X GET -f state=all -f milestone=5 -f per_page=100 --jq '.[]|[.number,.state,.closed_at]|@tsv'
→ 798, 818, 821, 852, 853, 857: all closed, the last at 2026-12-29T18:44:40Z
```

- **Start:** 2026-12-28, 13:46 UTC, from the activation log of `docs/planning/phw-sprint-04.md`.
- **End:** 2026-12-29, from the [closing comment on #859](https://github.com/tedeuxx/phw/issues/859#issuecomment-8200988493), 21:49 UTC.
- **Still open in the milestone:** none.
- **Returned to the pool**, from the milestone's description: «Returned to the pool 2026-12-29: #854 #858 #859».
  `gh api R/issues/<n>/events` shows each `demilestoned` at 21:49 UTC. All three are open.

## Open `loop` items with no milestone: 14

```
gh api R/issues -X GET -f state=open -f milestone=none -f labels=loop -f per_page=100 \
  --jq '[.[]|select(.pull_request|not)|.number]|length, .'
→ 14: 749 811 819 820 839 849 854 855 856 858 859 860 864 877
```

The three returned Issues are among the 14.

## Merged pull requests: 12

```
gh api 'R/pulls?state=closed&per_page=100&page=<page>' --jq '"\(length) on this page",
  (.[]|select(.merged_at != null and .merged_at[0:10] >= "2026-12-28" and .merged_at[0:10] <= "2026-12-29")|.number)'
→ 851 861 862 865 866 868 869 870 871 873 874 875 876   (read to the last page, which had 18)
```

#851 is taken out: it merged on 2026-12-28 at 13:27 UTC, before the sprint started.
Checked against the Issues with `gh api R/pulls/<n> --jq .body`:

| Issue | Pull requests | Issue | Pull requests |
|---|---|---|---|
| #818 | 865, 868 | #858 | 862 |
| #852 | 869, 876 | #859 | 870, 874 |
| #853 | 871, 876 | #872, release v13.3.0, not in the sprint | 873, 875 |
| #857 | 861, 866 | #854, #821, #798 | none is the subject of one in the window |

#866 has no `Refs` line; its body names #857. #875 is the only one into `main`. The rest went into `rc/next`.

## Review cost

The first five columns: the `# review-cost: read` block of the `sprint-retrospective` skill, with `<owner>/<repo>` as `tedeuxx/phw`, run once
for each number. The ceiling is work plus waiting, never effort. The copy column is not part of that block:

```
gh api R/issues/<n>/comments -X GET -f per_page=100 \
  --jq '[.[]|select(.body|startswith("<!-- copy-verdict: product-lead -->"))]|length'
```

| PR | gate rounds | lens rounds | ceiling (h) | gaps (h) | copy verdicts |
|---|---|---|---|---|---|
| #861 | 1 | 3 | 0.37 | 0.04, 0.04, 0.06, 0.23 | 4 |
| #862 | 1 | 5 | 0.88 | 0.07, 0.16, 0.27, 0.06, 0.19, 0.13 | 5 |
| #865 | 3 | 3 | 8.74 | 0.27, 0.63, 0.26, 0.41, 0.07, 7.09 | 3 |
| #866 | 1 | 2 | 6.85 | 0.02, 6.67, 0.17 | 2 |
| #868 | 2 | 2 | 1.01 | 0.14, 0.24, 0.47, 0.15 | 4 |
| #869 | 1 | 3 | 0.55 | 0.1, 0.11, 0.14, 0.2 | 3 |
| #870 | 1 | 3 | 1.32 | 0.25, 0.15, 0.57, 0.36 | 3 |
| #871 | 2 | 7 | 1.39 | 0.1, 0.18, 0.19, 0.05, 0.22, 0.15, 0.23, 0.14, 0.12 | 7 |
| #873 | 1 | 1 | 14.06 | 0.18, 13.88 | 2 |
| #874 | 1 | 2 | 0.86 | 0.51, 0.05, 0.31 | 2 |
| #875 | 1 | 0 | 0.67 | 0.67 | 2 |
| #876 | 1 | 0 | 0.29 | 0.29 | 2 |
| **Total** | **16** | **31** | | | **39** |

One of the four on #861 replaces another at the same head, and says so.

## Worklog events on the Issues: 73

```
gh api R/issues/comments -X GET -f since=2026-12-28T13:46:00Z -f per_page=100 -f page=<page>   (215 comments, 3 pages)
```

Kept: bodies that start with `<!-- worklog-event`; counted by `attribution.persona` and `stage` of their JSON. Every
`provenance` is `declared`: the event says who ran, and nothing proves it.

| Persona | Stage | Events | By Issue |
|---|---|---|---|
| `harness-engineer` | review | 25 | #818: 5, #852: 1, #853: 7, #857: 5, #858: 1, #859: 5, #872: 1 |
| `product-lead` | review | 19 | #852: 1, #853: 7, #857: 5, #858: 1, #859: 5 |
| `software-engineer` | build | 11 | #852: 1, #853: 5, #858: 1, #859: 4 |
| `quality-assurance` | review | 9 | #852: 1, #853: 2, #857: 3, #858: 1, #859: 2 |
| `orchestrator`, the main session | build, review, close | 9 | #852: 1, #853: 2, #857: 2, #858: 1, #859: 2, #872: 1 |

## The consult set

**At least these ran: `quality-assurance`, `harness-engineer`, `product-lead`, `software-engineer`.**

| Agent | Why it is in | Pull requests | Issues |
|---|---|---|---|
| `quality-assurance` | gate marker | all 12 | #818, #852, #853, #857, #858, #859, #872 |
| `harness-engineer` | lens marker | the 12 without #875 and #876 | #818, #852, #853, #857, #858, #859, #872 |
| `product-lead` | added: copy verdicts, and the order in the planning record | all 12 | #818, #852, #853, #857, #858, #859, #872 |
| `software-engineer` | added: 11 build events, and a comment on #857 for #861 | 861, 862, 869, 870, 871, 874 | #852, #853, #857, #858, #859 |

The Issues are those of the pull requests in the table above.

- **#861** has no build event. [A comment on #857](https://github.com/tedeuxx/phw/issues/857#issuecomment-8153734757) says that
  `software-engineer` built it.
- **Not in the list of `software-engineer`:** #866, whose body says that the main session made the edit; #873 and #876, whose
  build events name `orchestrator`; #865, #868 and #875, where nothing that was read names a builder.
- **`tech-lead` is not added:** no verdict, no worklog event and no pull request body shows a run.
- **`scrum-master` is taken out:** it has no `Write` (`grep '^tools:' method/agents/*.md`). No event shows a run either.

## What was not read

- Formal reviews of the pull requests: a phw rule refuses the read of `pulls/<n>/reviews`. There are no inline review
  comments: `gh api R/pulls/<n> --jq .review_comments` prints 0 for each of the 12.
- The records of the sessions: a run that posted nothing is not in this file.
