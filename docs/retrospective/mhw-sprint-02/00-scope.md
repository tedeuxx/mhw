# mhw-sprint-02 retrospective: scope record

Step 1 of the `sprint-retrospective` rite. Query output only: no findings, and no reading of any
persona's artifacts beyond counting markers. Each figure carries the command that produced it. Queries
run on 2026-12-12 at about 21:38 UTC, from branch `loop/retro-mhw-sprint-02` at `e2ce143`.

**This is a lower bound.**

## The iteration: one repository

mhw's iteration is one repository, `tedeuxx/mhw`, milestone number 2, `mhw-sprint-02`.
`tedeuxx/tadeumendonca-io` runs its own sprints (product only) and has no `mhw-sprint-02` milestone.
Its milestone titles, enumerated from its Issues rather than named:

```
gh issue list --repo tedeuxx/tadeumendonca-io --state all --limit 1000 --json milestone \
  --jq '[.[]|select(.milestone!=null)|.milestone.title]|unique'
→ ["sprint-01","sprint-02","sprint-05","sprint-06","sprint-07","sprint-08","sprint-09"]
```

The milestone, read directly:

```
python3 /Users/tadeumen/.local/share/personal-multi-harness-workstation-configuration/method/scripts/milestone-read.py --repo tedeuxx/mhw 2
→ state: open · open_issues: 7 · closed_issues: 0 · title: mhw-sprint-02
```

The reader returns no creation date. Its description names the planning record,
`docs/planning/mhw-sprint-02.md`, and states that #574 is `blocked` until the owner rules on #586.

### Issues in the milestone: 7, 0 closed and 7 open when the rite ran

```
gh issue list --repo tedeuxx/mhw --milestone mhw-sprint-02 --state all --limit 200 \
  --json number,state --jq 'group_by(.state)|map({(.[0].state):length})|add'
→ {"OPEN":7}
```

The milestone title was taken from the reader's output above, not typed from memory. Both sources
agree (7 open, 0 closed).

```
gh issue list --repo tedeuxx/mhw --milestone mhw-sprint-02 --state all --limit 200 \
  --json number,state,closedAt,labels \
  --jq 'sort_by(.number)|.[]|"\(.number) \(.state) \(.closedAt // "-") \([.labels[].name]|join(","))"'
→ 442 OPEN - loop,ready,sp:8
  565 OPEN - loop,ready,sp:2
  574 OPEN - loop,ready,blocked,sp:1
  620 OPEN - loop,ready,sp:13
  621 OPEN - loop,ready,sp:8
  622 OPEN - loop,ready,sp:5
  623 OPEN - loop,ready,sp:3
```

**Still open when the rite ran (7):** #442, #565, #574, #620, #621, #622, #623. All seven carry `loop`,
`ready` and one `sp:N` label; #574 also carries `blocked`.

**Why the rite runs with every Issue open.** The rite's trigger is the exhaustion of the drain's entry
snapshot, not an empty milestone. Per the dispatch that opened this step: the snapshot holds no
buildable item, the Issues stay open by design until the owner's checks, and #574 is held by its
`blocked` label. An open count of 7 is therefore not a count of unbuilt work, and this record does not
claim the iteration is complete.

## Open `loop` items with no milestone: 18

```
gh issue list --repo tedeuxx/mhw --state open --label loop --limit 500 --json number,milestone \
  --jq '[.[]|select(.milestone==null)]|length'
→ 18
```

This is the backlog awaiting composition, not a defect signal: an Issue is filed with no milestone.

## The iteration's merged pull requests

Method: every pull request merged into `rc/next` after the mhw-sprint-01 retrospective pull request
(#664, merged 2026-12-11T22:34:42Z), cross-checked against the bodies' references to the seven
milestone Issues.

```
gh pr list --repo tedeuxx/mhw --state merged --base rc/next --search "merged:>=2026-12-11T22:34:43Z" \
  --limit 50 --json number --jq '[.[].number]|sort'
→ [665,666,667,668,669,671]
```

```
gh pr list --repo tedeuxx/mhw --state merged --base rc/next --limit 30 --json number,mergedAt,title,body \
  --jq 'sort_by(.mergedAt)|.[]|select(.number>=660)
        |"\(.number) \(.mergedAt) refs: \([.body|scan("#(442|565|574|620|621|622|623)\\b")[]]|unique|join(","))"'
→ 664 2026-12-11T22:34:42Z refs:
  665 2026-12-11T22:55:05Z refs: 565
  666 2026-12-12T13:18:31Z refs: 442,620
  667 2026-12-12T14:43:30Z refs: 620
  668 2026-12-12T15:40:59Z refs: 621
  669 2026-12-12T16:46:04Z refs: 620,621,622
  671 2026-12-12T17:47:12Z refs: 620,622,623
```

Both methods return the same six: #665, #666, #667, #668, #669, #671. Number 670 is not a pull request
(`gh pr view 670` → `Could not resolve to a PullRequest`). No merged pull request references #574.
#665 was created at 2026-12-11T22:16:18Z, before #664 merged; the window selects by merge time, so it
is inside.

## The derived consult set

### Source: the verdict markers on the six merged pull requests

```
gh pr list --repo tedeuxx/mhw --state merged --base rc/next --search "merged:>=2026-12-11T22:34:43Z" \
  --limit 200 --json number,comments \
  --jq '{prs:length,
         gatekeeper:[.[]|select(any(.comments[];.body|contains("<!-- gatekeeper-verdict:")))|.number]|sort,
         harness:[.[]|select(any(.comments[];.body|contains("<!-- harness-lead-verdict:")))|.number]|sort}'
→ {"gatekeeper":[665,666,667,668,669,671],"harness":[665,666,667,668,669,671],"prs":6}
```

- `quality-assurance`: attested by a `gatekeeper-verdict` marker on 6 of 6 pull requests.
- `agents-lead`: attested by a `harness-lead-verdict` marker on 6 of 6 pull requests.

### Checked by hand: `product-lead`

`product-lead` posts no marker; its copy verdicts are relayed as `<!-- copy-verdict: product-lead -->`
comments. Counted with a selector on that literal at the start of a line:

```
gh pr list --repo tedeuxx/mhw --state merged --base rc/next --search "merged:>=2026-12-11T22:34:43Z" \
  --limit 200 --json number,comments \
  --jq '[ .[] | .number as $n | .comments[]
          | select((.body // "") | split("\n") | any(startswith("<!-- copy-verdict: product-lead -->")))
          | $n ] | {comments: length, prs: (unique)}'
→ {"comments":0,"prs":[]}
```

No copy-verdict artifact is on any of the six. `product-lead` is not added.

### Builder personas

Every pull request in the window is authored by the same account:

```
gh pr list --repo tedeuxx/mhw --state merged --base rc/next --search "merged:>=2026-12-11T22:34:43Z" \
  --limit 200 --json author --jq '[.[].author.login]|group_by(.)|map({(.[0]):length})|add'
→ {"tedeuxx":6}
```

A search of the six bodies for a builder line (`built by`, `builder:`, `author:`,
`agents-lead built|implemented|wrote|authored`, or any mention of `developer` or `tech-lead`) returns
nothing. `agents-lead` is in the set on its lens markers; no artifact attests it as builder.
`developer` and `tech-lead` are not attested, and nothing is added by hand.

### Subtracted: profiles with no `Write`

```
grep -H '^tools:' method/agents/*.md
→ scrum-master.md: tools: "Read, Grep, Glob, Bash"
  (every other profile's grant carries Write)
```

`scrum-master` is subtracted by name: its grant carries no `Write`. No marker attests it ran, so the
subtraction removes nothing from the derived set.

### The consult set

**At least these ran: `quality-assurance`, `agents-lead`.**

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

Run once for each of the six pull requests. Totals: 8 gate rounds, 11 lens rounds; every pull request
has at least one of each.

| PR | created | gate rounds | lens rounds | ceiling (h) | gaps (h) |
| --- | --- | --- | --- | --- | --- |
| #665 | 2026-12-11T22:16:18Z | 2 | 1 | 0.64 | 0.34, 0.04, 0.26 |
| #666 | 2026-12-11T23:11:12Z | 1 | 2 | 14 | 0.07, 13.9, 0.03 |
| #667 | 2026-12-12T14:03:51Z | 2 | 2 | 0.66 | 0.05, 0.5, 0.08, 0.03 |
| #668 | 2026-12-12T15:01:55Z | 1 | 2 | 0.65 | 0.24, 0.28, 0.12 |
| #669 | 2026-12-12T16:03:12Z | 1 | 2 | 0.71 | 0.17, 0.42, 0.12 |
| #671 | 2026-12-12T17:07:42Z | 1 | 2 | 0.66 | 0.37, 0.25, 0.03 |

Limits that travel with these figures: markers count review rounds, not tokens; a gate or lens run
that never posted is invisible, so the counts are a lower bound and a ceiling can hide a run between two
markers; `product-lead`, `tech-lead`, `developer` and the content pair post no round marker, so their
rounds are not in this table; only the pull request's conversation is read, not reviews or Issue
comments; the set is selected by merge time after #664, so a pull request reviewed in the iteration and
merged later is outside it.

## Sprint review

Not applicable: mhw has no live site, so there is nothing for `/sprint-review` to sweep.

## Funnel review

Not applicable: mhw has no content lane, so there is no published funnel for `/funnel-review` to read.

**This is a lower bound.** A persona that ran and posted nothing is indistinguishable from one that
never ran.
