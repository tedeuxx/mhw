---
# managed-by: personal-multi-harness-workstation-configuration; source: method/skills/sprint-retrospective/SKILL.md; plugin phw; do not edit, re-run the installer
name: "sprint-retrospective"
description: "Run the iteration retrospective as a rite — consult each persona that ran, one at a time and in isolation, on what should change in how we work, each reasoning from its own artifacts rather than from memory. Use when the sprint ends, or when the owner asks for it against an iteration that was worked by hand. Produces a proposal he rules on at planning, never an Issue and never a change. It takes an optional iteration title, named in the request; without one it uses the sprint that ended and still owes its rites, or else the active iteration."
user-invocable: false
metadata:
  purpose: "give the closing of an iteration an object, so improvement stops being invented by the one role that saw the whole iteration and is therefore the least able to see its own bias in the list it produces"
---

The phw plugin loaded this skill: dispatch an agent that it names as `phw:<name>`.

> **The owner does not type this skill's name**: `/sprint-retrospective` does nothing. He asks for the rite in his own words, or `/autonomy`
> reaches it, or the model loads it. The steps are the same on every route.

Run the retrospective for the iteration the owner named in his request. Without one, use the open milestone whose sprint ended and has no line
of this rite under `## Rites ran` (`sprint-coordination`, *The end of the sprint*), or else the active iteration: list the milestones, and
never type a name from memory.

**It is a consultation, not a report.** Each agent that worked in the iteration is dispatched once, alone, with the artifacts it produced
itself, and is asked one question: *here is what you produced; what does it say should change in how we work?* The main session saw the
whole iteration, so it is the one least able to see its own bias, and it writes no finding.

## The trigger

- **The sprint ended** (`sprint-coordination`, *The end of the sprint*): use the title noted there, because its open items have left it.
- **The owner asks for it**, for an iteration worked by hand.

**The scope is the iteration as it stands at that moment. The output is a proposal.** The milestone is closed after all the closing rites, as
`/sprint-planning` says. Nothing fires the rite, and it may be asked for twice: a file that already exists is left as it is.

**The order of the closing rites matters**, because each one's report is evidence for the next. A report written after the consultation is
evidence the
consultation could not read. The full order is `/sprint-review` → `/funnel-review` (where the project
carries a content lane) → `/sprint-retrospective` → `/sprint-planning`.

### The funnel review comes first

**The content lane is project-level.** `content-writer`, `content-reviewer`, `published-voice`, `content-publishing`,
`positioning-sync` and `funnel-review` are not shipped by the method. A project that carries the lane keeps them in
its own `.claude/agents/` and `.claude/skills/`. **A project carries the content lane when those directories hold
these files.** Where the project carries no content lane, none of them exists: do not dispatch or load one, and say
so.

Elsewhere there is no `/funnel-review` to run: skip it, say so in the report, and start step 1. With the lane:

- It is a rite of its own: it reads the audience, and this one reads the method.
- **An unreachable browser is a blocker for the owner.** `/funnel-review` asks him first. Do not start step 1 while that question is open. A
  not-collected report stands only after he skipped it or confirmed that the route cannot be made reachable.
- A report that reads `FUNNEL-REVIEW-NOT-COLLECTED` is not a finding about the funnel. Never give it to step 3 as one.

## Step 1 — the scope record

**`harness-engineer` writes `docs/retrospective/<iteration>/00-scope.md` before any consultation.** It holds the output of queries only, each
with the command that produced it:

- the iteration in every repository that `loop-mode-repos:` names, what is still **open** in it, and what its
  description lists as returned to the pool;
- how many `loop` items carry **no milestone**: the backlog that waits for planning;
- the consult set from step 2, with who was added or taken out, and why;
- the review cost of each merged pull request, from step 2;
- the words **"this is a lower bound: at least these ran"**.

## Step 2 — who ran, and what each review cost

**Derive the set; never consult a fixed one.** List the pull requests merged in the iteration:

```
gh api 'repos/<owner>/<repo>/pulls?state=closed&per_page=100&page=<page>' \
  --jq '"\(length) on this page", (.[]|select(.merged_at != null and .merged_at[0:10] >= "<start>" and .merged_at[0:10] <= "<end>")|.number)'
```

Read page 1, 2 and so on until a page says fewer than 100. Where you can list them from the iteration's Issues, prefer that: this window misses one merged after it. Then, for each one:

```
# review-cost: read
{ gh api repos/<owner>/<repo>/pulls/<n> --jq '{created_at}' \
  && p=1 && while r=$(gh api repos/<owner>/<repo>/issues/<n>/comments -X GET -f per_page=100 -f page=$p) && printf '%s\n' "$r" | jq -c '.[]|{body, created_at, author_association}'; do
    [ "$(printf '%s\n' "$r" | jq length)" = 100 ] || { echo '{"read":"complete"}'; break; }; p=$((p+1)); done; } | jq -s 'def marker($env):
  ((.author_association // "") as $a | ["OWNER","MEMBER","COLLABORATOR"] | index($a) != null)
  and ((.body // "") | reduce (split("\n")[]) as $l ({f: false, h: false};
        if ($l | test("^ {0,3}(```|~~~)")) then .f = (.f | not)
        elif (.f | not) and ($l | startswith($env)) then .h = true
        else . end) | .h);
if .[-1].read != "complete" then error("review cost: a read failed") else . end
| .[0].created_at as $created
| ($created | fromdateiso8601) as $t0
| [ .[1:-1][]
    | (.created_at | fromdateiso8601) as $t
    | if marker("<!-- gatekeeper-verdict") then {k: "gate", t: $t}
      elif marker("<!-- harness-lead-verdict") then {k: "lens", t: $t}
      else empty end ] as $m
| { created: $created,
    gate_rounds: ([$m[] | select(.k == "gate")] | length),
    lens_rounds: ([$m[] | select(.k == "lens")] | length),
    ceiling_h: (if ($m | length) == 0 then null
                else (($m | last).t - $t0) / 36 | round / 100 end),
    gaps_h: ([$t0] + [$m[].t] | [range(1; length) as $i | (.[$i] - .[$i - 1]) / 36 | round / 100]) }'
```

It counts a verdict line only at column 0, outside a code fence, from an owner, member or collaborator. A comment counts once, and a gate
verdict that quotes a lens line is a gate round.

- **A gate round means that `quality-assurance` ran, and a lens round that `harness-engineer` did.** No other agent leaves a marker that this
  reads. Add `product-lead` when its copy verdict is there, and any other when the pull requests or the owner show that it ran. Say in the
  scope record that you did.
- **The ceiling is work plus waiting, never effort**: it runs from the opening to the last marker, and a gap includes the build, the review
  and the time nobody worked.
- **The figures are a lower bound.** A review that never posted is invisible, and so is a verdict posted anywhere but in the conversation.
  Rounds are not tokens: consumption is in the worklog.

In the workstation repository, `method/scripts/effectiveness-report.js` gives the same figures for a window of dates, and
`method/scripts/effectiveness-aggregate.js` writes them to `docs/effectiveness/<since>_<until>.json`.

**Take out every agent that has no `Write`**, today `scrum-master`, and name it in the scope record. Each agent writes its own file. **Never
write one for it from what it returned**: nothing in the file would say that the answer passed through you.

## Step 3 — one dispatch for each agent, with its own artifacts

One at a time. Each dispatch carries, for that agent and that iteration only:

- the pull requests and Issues it touched;
- for the gate and the machinery lens, their verdicts and step 2's figures on the pull requests they reviewed;
- for the content pair, its sections of `docs/content-review/<slug>.md`;
- for the agent that drove `/sprint-review`, `docs/iteration-sweep/<iteration>.md` in the consuming repository. If it is missing, say so as a
  finding about the handoff.

**Never put in another agent's artifacts, and never summarise the iteration.** Give the artifacts, not the argument.

## Step 4 — one file for each agent

**Each one writes exactly one file: `docs/retrospective/<iteration>/<persona>.md`.** Never one shared file: whoever adds to it reads the
earlier answers. There is no index in that directory.

```
# <iteration> — retrospective · <persona>

commit: <the SHA of the repo state this persona read>
fed-with: <the artifacts this dispatch carried, listed>

## Finding 1 — <one line>
what I saw · the artifact that shows it · what it costs · the change I propose, or the price of
leaving it

## Finding 2 — <one line>
(optional: two is the ceiling, not a quota)

## What I would leave alone
```

**At most two findings each.** Every finding that becomes a `loop` item is composed ahead of the `product` items at the next planning, and
needs its own estimate.

**`quality-assurance` writes a file here, and nowhere else in a repository.** On a review dispatch, a `Write` to any path of the
repository is a defect in the review.

The files go through a pull request like any other change.

### Step 4a — record the run in the milestone

Once every file is committed and pushed, write this rite's line in the milestone of the iteration that is closing:
`github-milestones`, *Rites ran*, with `sprint-retrospective` as the rite, today's UTC date, and the link of the directory at its commit
(`https://github.com/<owner>/<repo>/tree/<commit>/docs/retrospective/<iteration>`). **If the update fails, say so to the owner**: until the
line is there, the rite reads as not run.

## Step 5 — read the memory, and propose what to promote

**The memory is an inbox.** The main session reads every note of the project. For each note that states a rule, propose one act:

- **promote it**: name the element that covers it (a skill, an agent, the brief, a setting, or the project's own configuration when the rule
  is for that project only) and the words to add. A pull request carries it;
- **remove it**: the element already says it, and the pull request that added it is merged;
- **keep it**: it is context, not a rule.

**Never remove a note without the owner's yes.**

## Step 6 — the output is a proposal

**Nothing here files an Issue, and nothing here changes anything.** The owner decides at planning what becomes an Issue. It is filed then, with
no milestone.

## Step 7 — one executive report, reviewed by three leads

The three closing rites end in one report for the owner. `/sprint-planning` is not part of it: it is where he rules on it.

1. **The main session drafts it** from the rites' own artifacts: the sweep report, the funnel report or why there is none, the files of step
   4 and the proposals of step 5. It says what was delivered, what the audience did, what the method should change, and which decisions wait
   for him, each with its source. It adds no finding of its own.
2. **`tech-lead`, `product-lead` and `harness-engineer` each review the draft**, in separate dispatches, against the same sources: the system
   and its cost; the reader, and the market where the project's root brief gives `product-lead` that side; the machinery. Each returns
   corrections, not a rewrite. **Apply them before he sees anything.** Where two leads disagree, the report gives him the disagreement as a
   decision.
3. **The report names the leads who reviewed it**, and any who did not.
4. **Deliver it as a Claude Artifact**, or, where there is none, on the nearest rendered surface, and say which and why. Chat text or links to
   files do not count.
5. **Write it in the language the owner overlay sets.** The files of step 4 are public text, and stay in English.

## What this cannot catch

- **What no agent met, and what lived between two of them.**
- **What an agent that left no marker saw**, unless you added it.
- **What a reader would meet**: that is `/sprint-review`'s.

Nothing checks any step of this rite. Skipped, run on the wrong iteration, or run with half its agents, it looks the same from the tracker.
