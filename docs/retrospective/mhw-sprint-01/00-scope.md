# mhw-sprint-01 retrospective: scope record

Step 1 of the `sprint-retrospective` rite. Query output only: no findings, and no reading of any
persona's artifacts. Each figure carries the command that produced it. Queries run on
2026-12-11 at about 20:49 UTC, from branch `loop/retro-mhw-sprint-01` at `a41710b`.

**This is a lower bound.**

## The iteration: one repository

mhw's iteration is one repository, `tedeuxx/mhw`, milestone number 1, `mhw-sprint-01`.
`tedeuxx/tadeumendonca-io` runs its own sprints (product only) and has no `mhw-sprint-01` milestone.
Its milestone titles, enumerated from its Issues rather than named:

```
gh issue list --repo tedeuxx/tadeumendonca-io --state all --limit 1000 --json milestone \
  --jq '[.[]|select(.milestone!=null)|.milestone.title]|unique'
→ ["sprint-01","sprint-02","sprint-05","sprint-06","sprint-07","sprint-08","sprint-09"]
```

The milestone, read directly:

```
python3 /Users/tadeumen/.local/share/personal-multi-harness-workstation-configuration/method/scripts/milestone-read.py --repo tedeuxx/mhw 1
→ state: open · open_issues: 36 · closed_issues: 40 · title: mhw-sprint-01
```

The reader returns no creation date.

### Issues in the milestone: 76, 40 closed and 36 open when the rite ran

```
gh issue list --repo tedeuxx/mhw --milestone mhw-sprint-01 --state all --limit 200 \
  --json number,state --jq 'group_by(.state)|map({(.[0].state):length})|add'
→ {"CLOSED":40,"OPEN":36}
```

The milestone title was taken from the reader's output above, not typed from memory. Both sources
agree (40 and 36).

```
gh issue list --repo tedeuxx/mhw --milestone mhw-sprint-01 --state all --limit 200 \
  --json number,state,closedAt,labels \
  --jq 'sort_by(.number)|.[]|"\(.number) \(.state) \(.closedAt // "-") \([.labels[].name]|join(","))"'
```

**Closed (40):** #27, #433, #434, #435, #436, #438, #439, #485, #487, #488, #489, #490, #491, #492,
#493, #494, #495, #496, #497, #498, #499, #500, #501, #503, #522, #523, #550, #554, #579, #587, #588,
#589, #590, #591, #592, #594, #595, #599, #600, #628.

**Still open when the rite ran (36):** #129, #429, #430, #431, #432, #437, #440, #441, #443, #502,
#532, #551, #552, #553, #555, #556, #565, #566, #568, #569, #570, #576, #577, #578, #580, #581, #582,
#584, #593, #596, #598, #606, #609, #625, #626, #627.

All 76 carry `loop` and `ready`. #576 carries no `sp:N` label.

## Open `loop` items with no milestone: 24

```
gh issue list --repo tedeuxx/mhw --state open --label loop --limit 500 --json number,milestone \
  --jq '[.[]|select(.milestone==null)]|length'
→ 24
```

This is the backlog awaiting composition, not a defect signal: an Issue is filed with no milestone.

## The window

The milestone reader returns no `created_at`, and `gh api` is not used. The window starts at the
earliest closed Issue's pull request: #490 closed at 2026-11-20T22:03:10Z, through PR #519, merged
into `rc/next` at 2026-11-20T22:03:01Z.

```
gh pr list --repo tedeuxx/mhw --state merged --search "490 in:body" --limit 10 \
  --json number,mergedAt,baseRefName,title
→ 519 2026-11-20T22:03:01Z rc/next S19: move the allow-list renderer to Node (#490)
```

Window: `merged:2026-11-20..2026-12-11`, base `rc/next`. It selects by merge date, so a pull request
reviewed in the iteration and merged after 2026-12-11 is outside it, and one merged in the window for
work outside the milestone is inside it.

## The derived consult set

### Source: the verdict markers on the pull requests merged into `rc/next` in the window

```
gh pr list --repo tedeuxx/mhw --state merged --base rc/next --search "merged:2026-11-20..2026-12-11" \
  --limit 200 --json number,comments \
  --jq '{prs:length,
         gatekeeper:[.[]|select(any(.comments[];.body|contains("<!-- gatekeeper-verdict:")))|.number]|length,
         harness:[.[]|select(any(.comments[];.body|contains("<!-- harness-lead-verdict:")))|.number]|length}'
→ {"prs":89,"gatekeeper":89,"harness":74}
```

- `quality-assurance`: attested by a `gatekeeper-verdict` marker on 89 of 89 pull requests.
- `agents-lead`: attested by a `harness-lead-verdict` marker on 74 of 89 pull requests.

### Added by hand: `product-lead`

`product-lead` posts no marker. Its copy verdicts were relayed by the orchestrator as
`<!-- copy-verdict: product-lead -->` comments. Counted with a selector on that literal at the start
of a line:

```
gh pr list --repo tedeuxx/mhw --state merged --base rc/next --search "merged:2026-11-20..2026-12-11" \
  --limit 200 --json number,comments \
  --jq '[ .[] | .number as $n | .comments[]
          | select((.body // "") | split("\n") | any(startswith("<!-- copy-verdict: product-lead -->")))
          | $n ] | {comments: length, prs: (unique | length)}'
→ {"comments":106,"prs":34}
```

A `contains` selector on the same literal returns 110 comments on the same 34 pull requests; the
four extra comments quote the envelope away from the start of a line. The 34 pull requests:
#549, #601, #610, #629, #630, #632, #633, #635, #636, #638 to #655, #657 to #663.

### Builder personas

Every pull request in the window is authored by the same account:

```
gh pr list --repo tedeuxx/mhw --state merged --base rc/next --search "merged:2026-11-20..2026-12-11" \
  --limit 200 --json author --jq '[.[].author.login]|group_by(.)|map({(.[0]):length})|add'
→ {"tedeuxx":89}
```

No pull request body states which persona built it. A search for an explicit builder line
(`agents-lead built|implemented|wrote|authored`, `built by agents-lead`, `builder: `, `author: `)
returns nothing. The bodies that name `developer` (#559, #610, #643, #663) or `tech-lead` (#648,
#661, #663) name them as files or subjects the change edited, not as builders.

- `agents-lead` as builder: stated by the orchestrator that dispatched this step ("built most slices
  in this session"). No pull request artifact attests it. It is in the consult set on its lens markers.
- `developer`: not attested.
- `tech-lead`: not attested.

### Subtracted: profiles with no `Write`

```
grep -H '^tools:' method/agents/*.md
→ scrum-master.md: tools: "Read, Grep, Glob, Bash"
```

`scrum-master` is subtracted by name: its grant carries no `Write`, so it cannot write its own file.
No marker attests it ran, so the subtraction removes nothing from the derived set. The skill text
names its grant as `tools: []`; the file at this head reads `Read, Grep, Glob, Bash`. Either way it
has no `Write`.

### The consult set

**At least these ran: `quality-assurance`, `agents-lead`, `product-lead`.**

## Review cost per merged pull request

Gate rounds and lens rounds use the skill's column-0 reader: a comment counts when a line opens with
the envelope at column 0, outside a fence, posted by `OWNER`, `MEMBER` or `COLLABORATOR`; a gate line
wins over a lens line in the same comment. The ceiling is hours from the pull request's creation to its
last counted marker: work plus waiting, never effort.

```
gh pr view <n> --repo tedeuxx/mhw --json comments,createdAt --jq 'def marker($env):
  ((.authorAssociation // "") as $a | ["OWNER","MEMBER","COLLABORATOR"] | index($a) != null)
  and ((.body // "") | reduce (split("\n")[]) as $l ({f: false, h: false};
        if ($l | test("^ {0,3}(```|~~~)")) then .f = (.f | not)
        elif (.f | not) and ($l | startswith($env)) then .h = true
        else . end) | .h);
(.createdAt | fromdateiso8601) as $t0
| [ .comments[]
    | (.createdAt | fromdateiso8601) as $t
    | if marker("<!-- gatekeeper-verdict") then {k: "gate", t: $t}
      elif marker("<!-- harness-lead-verdict") then {k: "lens", t: $t}
      else empty end ] as $m
| { created: .createdAt,
    gate_rounds: ([$m[] | select(.k == "gate")] | length),
    lens_rounds: ([$m[] | select(.k == "lens")] | length),
    ceiling_h: (if ($m | length) == 0 then null
                else (($m | last).t - $t0) / 36 | round / 100 end),
    gaps_h: ([$t0] + [$m[].t] | [range(1; length) as $i | (.[$i] - .[$i - 1]) / 36 | round / 100]) }'
```

Run once for each of the 89 pull requests listed by the consult-set query. Totals: 123 gate rounds,
176 lens rounds; every pull request has at least one gate round; 15 have no lens round.

| PR | gate rounds | lens rounds | ceiling (h) |
| --- | --- | --- | --- |
| #516 | 1 | 1 | 3.15 |
| #518 | 1 | 1 | 2.58 |
| #519 | 2 | 4 | 21.37 |
| #520 | 1 | 1 | 17.52 |
| #521 | 1 | 3 | 18.9 |
| #525 | 1 | 1 | 0.35 |
| #526 | 1 | 1 | 1.01 |
| #527 | 2 | 0 | 1.31 |
| #528 | 1 | 2 | 1.94 |
| #529 | 2 | 0 | 1.41 |
| #530 | 1 | 3 | 4.43 |
| #533 | 1 | 0 | 9.96 |
| #534 | 1 | 1 | 0.71 |
| #535 | 1 | 1 | 1.66 |
| #536 | 1 | 2 | 3.21 |
| #537 | 1 | 1 | 0.55 |
| #538 | 1 | 2 | 2.77 |
| #539 | 1 | 2 | 2.51 |
| #540 | 1 | 1 | 1.03 |
| #541 | 1 | 2 | 2.68 |
| #542 | 1 | 3 | 3.07 |
| #543 | 1 | 1 | 1.16 |
| #544 | 1 | 1 | 1.48 |
| #545 | 1 | 2 | 1.71 |
| #546 | 1 | 1 | 2.4 |
| #547 | 1 | 1 | 3.43 |
| #548 | 1 | 2 | 1.54 |
| #549 | 2 | 4 | 318.9 |
| #557 | 2 | 0 | 19.28 |
| #558 | 2 | 0 | 19.45 |
| #559 | 2 | 1 | 21.26 |
| #560 | 3 | 1 | 21.53 |
| #562 | 1 | 0 | 0.36 |
| #572 | 1 | 0 | 0.6 |
| #573 | 2 | 4 | 8.69 |
| #575 | 2 | 3 | 9.3 |
| #585 | 1 | 0 | 0.68 |
| #586 | 1 | 5 | 7.29 |
| #601 | 1 | 4 | 372.15 |
| #602 | 2 | 5 | 4.17 |
| #603 | 1 | 5 | 2.07 |
| #604 | 1 | 2 | 1.29 |
| #605 | 3 | 7 | 2.84 |
| #608 | 4 | 5 | 2.43 |
| #610 | 1 | 1 | 276.95 |
| #611 | 2 | 2 | 3.21 |
| #612 | 1 | 1 | 2.24 |
| #613 | 2 | 3 | 9.28 |
| #614 | 2 | 4 | 9.13 |
| #615 | 2 | 0 | 2.58 |
| #616 | 1 | 4 | 1.7 |
| #617 | 1 | 1 | 0.72 |
| #618 | 2 | 6 | 258.68 |
| #619 | 1 | 1 | 0.48 |
| #629 | 1 | 3 | 1.28 |
| #630 | 2 | 2 | 5 |
| #631 | 1 | 0 | 3.99 |
| #632 | 1 | 0 | 10.78 |
| #633 | 1 | 0 | 0.51 |
| #634 | 1 | 1 | 0.58 |
| #635 | 2 | 2 | 22.12 |
| #636 | 1 | 0 | 0.85 |
| #637 | 2 | 1 | 0.71 |
| #638 | 2 | 1 | 0.88 |
| #639 | 1 | 1 | 0.37 |
| #640 | 1 | 0 | 0.29 |
| #641 | 1 | 2 | 0.68 |
| #642 | 2 | 3 | 0.92 |
| #643 | 1 | 2 | 0.99 |
| #644 | 1 | 4 | 0.84 |
| #645 | 1 | 2 | 0.81 |
| #646 | 1 | 2 | 0.43 |
| #647 | 1 | 3 | 0.76 |
| #648 | 1 | 2 | 0.74 |
| #649 | 2 | 2 | 0.82 |
| #650 | 1 | 4 | 49.39 |
| #651 | 1 | 2 | 48.16 |
| #652 | 1 | 3 | 1.59 |
| #653 | 4 | 7 | 2.24 |
| #654 | 1 | 2 | 0.66 |
| #655 | 1 | 2 | 1.23 |
| #656 | 1 | 0 | 0.25 |
| #657 | 1 | 2 | 0.31 |
| #658 | 1 | 1 | 0.36 |
| #659 | 2 | 2 | 0.73 |
| #660 | 2 | 2 | 0.74 |
| #661 | 2 | 3 | 0.65 |
| #662 | 1 | 2 | 0.79 |
| #663 | 1 | 2 | 0.5 |

Limits that travel with these figures: markers count rounds, not tokens; a gate or lens run that never
posted is invisible; `product-lead`, `tech-lead` and `developer` post no round marker, so their rounds
are not in this table; only the pull request's conversation is read; the window selects by merge date.

## Funnel review

`/funnel-review` left the method with mhw#577 (PR #663, merged at `a41710b`), and mhw has no content
lane, so it did not run for this iteration.

**This is a lower bound.** A persona that ran and posted nothing is indistinguishable from one that
never ran.
