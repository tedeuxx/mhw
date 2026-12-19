---
name: "sprint-retrospective"
description: "Run the iteration retrospective as a rite — consult each persona that ran, one at a time and in isolation, on what should change in how we work, each reasoning from its own artifacts rather than from memory. Use when the drain reports its entry snapshot exhausted, or when the owner types it against an iteration that was worked by hand. Produces a proposal he rules on at planning, never an Issue and never a change. It takes an optional iteration title as its argument, typed after its name; without one it uses the active iteration."
purpose: "give the closing of an iteration an object, so improvement stops being invented by the one role that saw the whole iteration and is therefore the least able to see its own bias in the list it produces"
---

> **Read this first: hooks named below are the plugin mirror's, not controls you have (#61).** The
> source of this text is the `method/` directory of `tedeuxx/mhw`; `tedeuxx/tadeumendonca-skills` is
> its plugin-form mirror, a harness plugin that carries as much of what mhw maintains as it can
> (the workstation repository's ADR-0061). This rite came from the mirror's `main` at `4882b911` (#130). Where
> it names a plugin hook, guard rule or test (`hooks/…`, `permission-guard.sh` and its numbered rules,
> `mcp-guard.sh`, `inventory-counts.test.sh` and the like), it describes that plugin; **none of those runs
> in this method**. Read any rule they held as an **instruction you follow**. What is still mechanical,
> where the workstation installed it: the **deny floor** (native deny rules by command prefix), and
> **each agent's own tool list**, which is native in Claude Code and Kiro and an instruction in Codex. The
> session checks that replaced the plugin's reporting hooks are in `workflow`, *Session-start
> and end-of-turn checks*.
>
> ~~**The scripts this rite runs ship with the method (#170).** `{{method-scripts}}` in this text is the
> directory the method installs them to, the same for every agent harness, so the rite runs them from
> any repository.~~ *(Struck 2026-11-21, #489: the method installs no script; the rite runs `mhw`
> commands.)* Where `{{method-scripts}}` appears in this text, it is the directory the method installs
> the documents a rite reads to, the same for every agent harness.

> **A skill, not a command, since 2026-10-26** (the owner: *"para mim sao skills"*). Invoke it by name:
> Claude Code `/sprint-retrospective`, Codex `$sprint-retrospective`, Kiro `/sprint-retrospective`. Any agent harness may also load it
> on its own when the task matches its description; the rite's steps and its owner acts are
> unchanged by that.

Run the retrospective rite for the iteration the owner named after this skill's name (default: the
active iteration, derived from the pool per `/workflow` rule 1 — **enumerate, never type a milestone name**).

**This file is the object `/autonomy on` has been promising.** That command has said *"the closing
ceremonies run against the exhausted iteration"* since #326 with no ceremony anywhere in the tree. This
is the retrospective half. ~~**The sprint review half is still unbuilt**~~ — **struck 2026-09-02
(#379): it is built, and it is `/sprint-review`, which runs BEFORE this rite.** The last section
records what its refusal demanded and how the built rite satisfies it.

## What this is, and the one thing it is not

**It is a CONSULTATION, not a report.** Each persona that ran during the iteration is dispatched once,
alone, fed the artifacts it itself produced, and asked one question: *what did you see in this iteration
that should change in how we work?*

**The isolation is the mechanism, not a courtesy.** Its purpose is to stop the improvements being
invented by the orchestrator — the one role that saw the whole iteration, therefore the most likely to
produce a plausible list and the least able to see its own bias in it. A subagent cannot see another
subagent's output, so isolation costs nothing extra here: it is a property of dispatch rather than a
discipline anyone has to keep.

**But isolation alone buys nothing, and this is the finding the rite is built around.** A consulted
persona is a **fresh context with no memory of the iteration**. Handed only a question, N personas
produce N plausible lists — which is the orchestrator's bias relocated to N contexts, not
removed. **Isolated speculation is still speculation.** So the dispatch feeds each persona its own
evidence, and asks it to reason from that. That is what step 3 is for, and it is the reason this rite is
worth running at all.

## The trigger

**The drain reaching exhaustion of its ENTRY SNAPSHOT** — the owner's ratified end-of-sprint signal
(«o gatilho para fim de sprint é o fim dos itens do dreno»), read against `/autonomy on`'s own terminal
condition rather than against a second definition invented here.

**Three things are decoupled deliberately, and keeping them apart is what stops the snapshot-versus-
iteration question being load-bearing:**

> **The TRIGGER is the entry snapshot's exhaustion. The SCOPE is the iteration as it stands at that
> moment. The OUTPUT is a proposal. The iteration's CLOSE stays the owner's, at planning.**

**Why not "the sprint ended".** ~~No command available to this loop can read whether a milestone is
open or closed; the iteration's close is a click in a browser.~~ **Struck 2026-09-29 (#537):
~~`mhw milestone read` reads state and `mhw milestone close` closes it~~ `gh api
repos/<owner>/<repo>/milestones/<number>` reads its state, and the same endpoint with `-X PATCH -f
state=closed` closes it, once that read says `open`** (the Python scripts of `method/scripts/` until
mhw#475, `mhw milestone` until mhw#593; the procedure is `/sprint-planning`'s).
The close is still not the trigger: snapshot exhaustion fires the rites first, and closing the
milestone is an output after those rites have run.

**Why not "the iteration is empty".** ~~Unreachable by working. `loop` Issues join the **active**
iteration at filing (#338) and `loop` is the class generated by working, so a rite keyed on an empty
iteration would never fire.~~ **The reason is REPLACED, not the decision — struck 2026-08-30 (#365),
which removed the premise this rested on.** With nothing admitted to a running iteration automatically,
the pool no longer grows by working, so *"the iteration is empty"* stops being unreachable and this
option **genuinely re-opens**. It is re-decided here rather than left to inherit a dead argument, because
a rejected option kept alive by a struck sentence is how a design decision gets un-made by accident.

**It is still rejected, on two grounds that never depended on #338:**

- **Emptiness of an iteration is not observable as a terminal condition.** The pool predicate requires
  `ready`, and `ready` on the `loop` lane is the owner's decision (applied by the main session once
  aligned with him, #512). An iteration holding an open item he has not decided `ready` never empties
  by working — so the rite would sit un-fired behind ~~a label only he can apply~~ a label only his
  decision releases, which is the same wedge under a different name.
- **The trigger must be an event the running thing produces.** The drain is what runs; its snapshot going
  empty is a fact it observes about itself, at the moment it observes it. Iteration-emptiness is a fact
  about the tracker that nothing in the loop is watching. ~~`grep` any hook for a queue read and every
  `gh issue` call in `hooks/scripts/` is a write path.~~ **Struck: that instruction returns the opposite
  of what it promises.** `grep` the registered hooks and two live READS come back, both in
  `closure-artifact-guard.sh` — an Issue body by number, and **closed** Issues in a rolling date window.
  **The conclusion is unchanged and its real reason is one grep further in:** neither read selects a
  `--label` or a `--milestone`, and no registered hook does, so nothing watches the *eligible* set. This
  site is struck rather than reworded because it told the reader to run a check — and a check whose
  published result is the reverse of its actual output is worse than no check.

**What #365 does change here is the SCOPE clause, and it changes it in the rite's favour:** an iteration
whose contents are fixed at planning makes *"the iteration as it stands at that moment"* a far more
stable object than it was. The decoupling above is unaffected; it simply costs less to defend.

**The typed fallback is this file's `argument-hint`, and it is not a lesser path.** An iteration worked
without `/autonomy on` never reaches the mechanical trigger, so the owner types `/sprint-retrospective
<iteration>` and the rite runs identically. **Nothing distinguishes the two runs in any artifact**, and
nothing needs to: the artifact records the iteration, not the route.

**The rite may fire twice for one iteration, and nothing can stop it.** «The drain exhausted» is a
**per-repo** event — `/autonomy on` takes one repo and builds its pool from one milestone — while the
iteration is two milestone objects in two repositories paired by title alone. A `Stop` hook receives one
`cwd` and therefore sees one repository, which `/workflow` has already measured for the
loop-first detector and called *"a heuristic and the weakest part"*. **The artifact is what makes a
second firing idempotent rather than duplicative**: step 4's files already exist, so the second run
finds them and appends nothing.

## `/funnel-review` runs at THIS moment — the owner anchored it here (#401)

**The content lane is project-level (mhw#577).** `content-writer`, `content-reviewer`, `published-voice`,
`content-publishing`, `positioning-sync` and `funnel-review` are not shipped by the method. A project that
carries the lane renders them from its own `.mhw/method/` with `mhw install --project=<dir>`. **A project
carries the content lane when its own `.mhw/method/` carries these files**; a user-level copy still `HELD`
from an older install does not count. Where the project carries no content lane, none of them exists: do
not dispatch or load one, and say so.

**So this section applies only where the project carries a content lane.** Elsewhere there is no
`/funnel-review` to run: skip it, say so in the report, and start step 1.

**Owner ruling, 2026-09-11, verbatim:** *«a avaliacao de metricas considerando que deveriamos estar
trabalhando em sprints de 1 semana deveria ser feita no momento da sprint retrospective acho.»*

**It is a separate rite, not a step of this one, and the distinction is load-bearing.** This rite
consults the contexts that ran about the **method**; `/funnel-review` reads the **audience** — one
period's published funnel, end to end, against the pieces published in it. Folding it in would put an
audience reading inside a consultation whose whole mechanism is that each persona reasons from its own
artifacts, and the funnel is nobody's artifact.

**Run it BEFORE the consultation**, for the reason `/sprint-review` already runs before it: its report
is evidence step 3 can feed back, and a report produced after the consultation is evidence the
consultation could not read. The full order is `/sprint-review` → `/funnel-review` (where the project
carries a content lane) → `/sprint-retrospective` → `/sprint-planning`.

**Nothing fires it either, and its collection step can fail in a way this rite's cannot.** It reads
through the owner's own already-authenticated browser (owner ruling, 2026-09-10) — no credential is
held by the harness — so with no authenticated session it reads nothing and says so in a distinct
literal. **A funnel report reading `FUNNEL-REVIEW-NOT-COLLECTED` is not a finding about the funnel and
must not be fed to step 3 as one.**

**The audience analysis is part of every retrospective, and an unreachable browser is a blocker for
the owner, not a reason to proceed without it (#131), where the project carries a content lane.**
`/funnel-review`'s step 0 asks him before
anything is written; a not-collected report is legitimate only after his Skip or his confirmation
that the route cannot be made reachable. Do not start step 1 of this rite while that question is
unanswered. *Evidence level: an instruction; nothing checks the order.*

## Step 1 — the scope record, written before any consultation

**`harness-engineer` writes `docs/retrospective/<iteration>/00-scope.md` first**, and it contains **query
output only** — no findings, no reading of anyone's artifacts. It is the machinery persona because the
scope record is machinery: the queries, the repositories, the snapshot the rite ran against.
~~It is the machinery persona because the orchestrator cannot write it:
`hooks/scripts/orchestrator-write-guard.sh` denies the orchestrator any edit inside a git working tree,
keyed on its empty `agent_type`.~~ **Struck 2026-08-31 (#375): that hook is deleted and the orchestrator
CAN now write this file.** The instruction is unchanged and the reason for it is weaker — it is a
routing convention held by whoever reads the diff, not a deny that would refuse the alternative.

The scope record carries, each with the command that produced it:

- **the iteration, in BOTH repositories**, enumerated and never named from memory, with what was still
  **open** at the moment the rite ran. Exhaustion of a snapshot is not emptiness of an iteration, and a
  rite that does not say so is claiming a completeness it does not have;
- **the count of `loop` items carrying NO milestone**, in both repositories. An unmilestoned `loop` item
  is invisible to the pool predicate, so it is not drained, not retrospected and not reported — it sits
  outside every iteration-scoped mechanism at once, silently. ~~#338's filing rule was already unapplied
  on the very first Issue filed after it merged, so this is a measured class and not a worry.~~
  **Re-authored 2026-08-30 (#365), because the class went from exceptional to universal and the sentence
  would have read as reassurance.** Nothing is admitted to a running iteration automatically now, so
  **every** newly-filed `loop` item is in this count by construction. The number is therefore no longer
  a defect signal — it is the size of the backlog awaiting composition, and reporting it is how that
  backlog stays visible between plannings rather than how a rule-break gets caught;
- **the derived consult set**, from step 2, with the limits step 2 states;
- **the review cost per merged PR** — gate rounds, lens rounds and the wall-clock ceiling — from
  step 2's round command, with that command printed beside the figures (#138);
- **the fact that this is a lower bound**, in those words.

## Step 2 — the consult set is DERIVED, and it is a lower bound

**Do not consult a fixed set.** ~~`hooks/scripts/dispatch-metrics-stop.sh` posts one comment **per stop,
onto every Issue the dispatch resolved**, under the marker
`<!-- dispatch-metrics: <plugin>:<agent_type> #<issue> -->`. Per Issue in the iteration:~~

**Struck 2026-11-01 (#138): in this method nothing writes `dispatch-metrics` comments any more.** Their
producer was a plugin hook, which does not run in this method (#61; the plugin mirror still registers
`dispatch-metrics-stop.sh`), and no harness this method installs to registers it.
**The live source is the PR verdict markers**, in the next subsection; derive the set from them and
read the round command below for review cost. The query and the six limits that follow are kept as
history: they explain the comments an iteration before the retirement carries, and they say how far
those comments can be trusted. **Do not run the query as a live source.** On an iteration after the
retirement it returns `{}` for every Issue, and an empty result reads as *nobody ran*.

```
gh issue view <n> --repo <owner>/<repo> --json comments \
  --jq '[.comments[]|select((.body//"")|contains("dispatch-metrics:"))
          |((.body|split("\n")[0])|capture("dispatch-metrics: (?<a>[^ ]+)").a)]
        |group_by(.)|map({(.[0]):length})|add // {}'
```

Measured across `sprint-01` in this repository: **six of seven personas ran; `content-reviewer` ran zero
times.** Consulting the fixed roster instead would spend a dispatch asking a persona that was never in
the iteration to report on it. *(The measurement above is dated and is left at its own denominator: the
roster held seven when `sprint-01` ran and holds **eight** since #375, which is exactly why the consult
set is derived rather than written down.)*

**Measured limits travel WITH the set, and the artifact states them rather than implying them. One of
the three was REPAIRED at #382 and is struck rather than deleted, because a reader who took it from
here adjusted their reading of `sprint-01`'s numbers by it:**

1. ~~**The Issue number comes from the branch, by a fragile grep** —
   `printf '%s' "$branch" | grep -oE '[0-9]+' | head -1`. Probed directly:
   `fix/adr-0002-rewrite-355` yields `0002`, `feat/v2-api-355` yields `2`, and `main` yields nothing at
   all. So a branch carrying an earlier number **misattributes the record to another Issue**~~ —
   **STRUCK 2026-09-02 (#382), and the misattribution half is now FALSE.** The hook resolves a **set**,
   unioned from the PR's own `closingIssuesReferences` and from the branch name tokenised on
   non-alphanumerics, keeping only all-digit tokens with no leading zero and at most five digits. Each
   clause is asserted by its own arm in `hooks/scripts/dispatch-metrics-stop.test.sh` and each was
   mutation-checked on the source. **The `main` half SURVIVES and is not struck:** a dispatch whose
   branch carries no qualifying token and has no PR still posts nothing — chiefly intake work — so the
   recorded set is still *builders and gates* rather than *intake*, and that gap is now asserted
   (`no-issue-resolved`) rather than merely known.
   **The defect this repaired is the one that produced a whole batch reading as one slice:** on PR
   #391 a four-Issue batch branch put every comment on the first number and none on the other three,
   and this step then read *no persona ran* for three quarters of the batch.
2. **`agent_type` is namespaced** — `tadeumendonca-skills:harness-engineer`. A consumer matching the bare
   name returns nothing.
3. **It is per-repository.** The other half of the iteration carries its own comments and must be
   queried separately.
4. **The record is CUMULATIVE AT ONE STOP, not one per dispatch — so never sum across comments.**
   `SubagentStop` fires more than once per dispatch and every firing re-reads the same cumulative
   transcript. Group by the `dedupe_key` field (the `agent_id`), keep the record with the greatest
   `duration_seconds`, then sum across `agent_id`s. Measured on `#342`: the naive sum reads 8,931 s
   against a true 5,292 s, **+69%**. The hook's own header claimed one-per-dispatch until #382; every
   comment now carries this rule in its own trailer, so a future consumer gets it from the artifact
   rather than from this file.

5. **The records went dark from 2026-09-11 to 2026-09-24 and were partly MISATTRIBUTED after that
   — repaired at #513, and the window is not re-derivable from them.** Measured from a captured live
   `SubagentStop` payload (build 2.1.283): the payload's `cwd` is the session's **primary checkout**,
   never the slice's worktree, so the hook read whatever branch the primary held at stop. On `main`
   that is silence (`no-issue-resolved`); on another slice's branch it is the **wrong Issue** —
   `-wt-510`/`-wt-512` work landed on `#473`, `-wt-531` work on `#511`, and a `-io` branch named for
   a `-skills` Issue put 17 records on an unrelated `-io` Issue. **So *"no records"* for an Issue in
   that window means nothing, and records on the Issue the primary checkout held are a superset.**
   Since #513 the hook reads the working tree the dispatch's own tool calls used, plus the PRs it
   wrote to; each record carries `worktree:`, `worktree_resolution:`, `payload_cwd:`,
   `prs_written:`, `worktrees_rejected:` and `attribution:` so an attribution can be audited
   instead of trusted. **The misattribution is NARROWED, not closed.** When the dispatch wrote to a
   PR that names an Issue and named no worktree other than the primary, the primary's branch is
   dropped (`attribution: prs-written-only`). This applies even when the dispatch referenced the
   primary, because reviewers read it while it holds an unrelated branch. **A dispatch that names no
   worktree AND writes to no PR still gets the primary checkout's branch**, and so does one that
   writes only to a PR naming no Issue (a chore or rite PR): its record gets `attribution: union`
   with the primary's branch. So while the primary holds another slice's branch, either record still
   lands on that slice's Issue.
   **Read `worktree_resolution: payload-cwd` with `attribution: union` on a record as *unverified*:**
   it is exactly the shape the residual produces. **And several silent shapes survive #513, so *"no
   records"* is still not proof of absence.** At least four are known, and the hook's header
   names three of them. The first is a read-only dispatch on `main` that touched no worktree and
   wrote to no PR. The second is a merge whose PR number follows a flag (`gh pr merge --merge <n>`).
   The third is the sibling-outranking shape: a dispatch whose absolute `git -C` reads of a sibling
   repository outrank its relative-path work in the primary resolves to the sibling, and a PR it
   wrote in the primary's repository is then filtered as foreign. The PR 519 gate lost its record
   this way. The fourth, not in the header, is a dispatch on `main` that writes only to a PR naming
   no Issue.
6. **Codex emits NO records, on any Issue.** `codex-hooks.json` registers `PreToolUse` and
   `UserPromptSubmit` only — there is no `SubagentStop` equivalent and no reference to this hook:

   ```
   jq -r '.hooks|keys[]' codex-hooks.json          # -> PreToolUse, UserPromptSubmit
   grep -c 'dispatch-metrics' codex-hooks.json     # -> 0
   ```

   **An iteration run on Codex derives an EMPTY set from this source by construction**, which is the
   reason the second source below is not optional there.

### ~~The SECOND source~~ The live source — the PR verdict markers, and it answers for two personas only (#513)

~~**Read the verdict markers on the iteration's merged PRs and UNION them with the records above.**~~
**Read the verdict markers on the iteration's merged PRs.** *(Struck 2026-11-01, #138: there are no
records after #61 to union with. On an older iteration that still carries them, the union stands.)* A
marker is posted by the persona itself, on the PR, and names nothing about a working tree, so it
survives every failure in limit 5 and does not depend on the host at all:

```
gh pr list --repo <owner>/<repo> --state merged --search "merged:<start>..<end>" --limit 200 \
  --json number,comments \
  --jq '{prs:length,
         gatekeeper:[.[]|select(any(.comments[];.body|contains("<!-- gatekeeper-verdict:")))|.number],
         harness:[.[]|select(any(.comments[];.body|contains("<!-- harness-lead-verdict:")))|.number]}'
```

Measured 2026-09-25 over `-skills`, merged `2026-09-11..2026-09-22` (sprint-02's window): **36 PRs,
35 carrying a `gatekeeper-verdict`, 36 a `harness-lead-verdict`** — against a derived set of *none*
from the records, which is what `docs/retrospective/sprint-02/00-scope.md` published. **The selector
can return zero**: the same query for the literal `<!-- product-lead-verdict:` returns `0`, because
no such marker exists.

**What it attests, exactly: `gatekeeper-verdict` → `quality-assurance` ran; `harness-lead-verdict` →
`harness-engineer` ran.** Nothing else. `product-lead` posts no marker (rule 5e denies it the comment
subcommands), and `developer`, `tech-lead` and the content pair post none either, so ~~**their presence
still comes from the records alone** — the second source raises the floor for two personas and leaves
the lower bound a lower bound.~~ **no live source attests their presence** *(struck 2026-11-01, #138:
the records stopped with #61)*. Add each of them by hand when the owner or the iteration's PRs show
it ran, and say in the scope record that you did. It is per repository.

**The `contains` selector above is a presence test, and it is looser than the round command below.**
It also matches a marker quoted inside a fence or mid-line, such as a gate verdict discussing hold 2.
For *which personas ran* that over-reads in the safe direction, a persona already shown to run. For
*how many rounds* it would over-count, so rounds use the column-0 reader below and never this one.

### Review cost per PR — rounds and a wall-clock ceiling, from the same markers (#138)

**Measure what each merged PR cost in review from the markers already on it, one read per PR:**

- **gate rounds** = comments carrying a line that opens with `<!-- gatekeeper-verdict` at column 0;
- **lens rounds** = comments carrying a line that opens with `<!-- harness-lead-verdict` at column 0,
  counted separately and never added to the gate rounds;
- **the wall-clock ceiling** = the time from the PR's creation to its last marker, with the gaps
  between consecutive markers (the first gap runs from creation to the first marker).

**The column-0 rule is hold 2's reading, and the reader is hold 2's `def`** (`agents/quality-assurance.md`,
*WHICH COMMENTS ARE LENS MARKERS*): the line opens with the envelope at column 0, outside a fenced code
block, and the comment's author association is `OWNER`, `MEMBER` or `COLLABORATOR`. A marker quoted
inside a fence, indented, put in a blockquote or written mid-line does not count. One deliberate
difference: a comment is counted once, and a gatekeeper line wins, so a gate verdict that quotes a lens
marker at column 0 is a gate round and not a lens round. Hold 2 excludes only a comment whose body
*opens* with the gatekeeper envelope. The command is read-only:

```
gh pr view <n> --repo <owner>/<repo> --json comments,createdAt --jq 'def marker($env):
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

Hours are rounded to two decimals. `ceiling_h` is `null` on a PR with no counted marker.

**Calibrated 2026-11-01 on `tedeuxx/mhw`:** PR 409, with two gate verdicts, returns
`gate_rounds: 2, lens_rounds: 0, ceiling_h: 0.89, gaps_h: [0.68, 0.21]`; PR 411, with one lens marker
and one gate verdict, returns `gate_rounds: 1, lens_rounds: 1, ceiling_h: 1.55, gaps_h: [1.2, 0.35]`.
A fixture with one real gate marker, one real lens marker, and the same two envelopes quoted in a fence,
indented, blockquoted, mid-line and posted by an account with association `NONE` returns one round of
each. With the fence limb removed from the filter, the same fixture returns two gate rounds, so the limb
is what keeps the quote out.

**The same reader, in Node, behind the effectiveness report (mhw#552).** In the workstation repository,
`method/scripts/effectiveness-report.js` ports this filter and extends it into a read-only, per-PR JSON
report over a window: rounds, each round's verdict literal (from lines 1 to 3 of the strict verdict header only, so
`REQUEST-CHANGES` in prose is never a reversal), merge reverts from git, owner authorization URLs and the
summed worklog `usage`, each metric naming its provenance. Reopened Issues are reported as unknown: the
script does not call `gh api`, and no other read exposes a reopen. Its test runs this command's jq, read
out of this file, on a fixture built from the calibration described above, and compares the port's four
figures with the jq's. The fixture adds a `CONTRIBUTOR` author, a tilde fence and an indented fence, so a
widened trusted set or a narrowed fence pattern, on either side, changes a figure and goes red. That holds
where `jq` is installed; without it the comparison is skipped locally and fails in CI. Evidence level:
*written and tested* against synthetic data. It is a script, not an `mhw` subcommand: the CLI only
distributes.

**Its aggregate, in a versioned file (mhw#555).** `method/scripts/effectiveness-aggregate.js` reduces that
report to one file, `docs/effectiveness/<since>_<until>.json` in the workstation repository: counts, sums,
medians, closed enums, dates and PR numbers, with no URL and no comment text, and a provenance legend
keyed per group of figures, with one group added for Issues. It runs the report in process or reads a saved one, writes nothing to the tracker, and writes the
same bytes on a re-run over the same report. When a retrospective wants the window's review cost in one
place, generate the file for the iteration's dates and read it; the raw figures stay on the tracker.
Evidence level: *written and tested* against synthetic data.

**Read the ceiling as work plus waiting, never as effort.** A gap holds the build, the review, the
author's next push and any time nobody was working. It bounds review time from above; it does not
measure it.

**The limits, stated with the figures and not only here:**

1. **Markers count review rounds, not tokens.** Consumption per Issue is a different instrument
   (mhw#76), and neither converts into the other.
2. **A gate or lens run that never posted is invisible.** A run that crashed, was refused, or returned
   only in a chat leaves no marker, so the counts are a lower bound on rounds and the ceiling can hide a
   run between two markers.
3. **Codex and Kiro runs count exactly as Claude Code runs do.** The marker is a PR comment the persona
   writes, whatever harness ran it, so the count does not depend on the host. That is also why it
   replaced the records, which Codex never produced (limit 6).
4. **`product-lead`, `tech-lead`, `developer` and the content pair post no marker**, so their rounds are
   not in these figures.
5. **The comment list is the PR's conversation only.** A verdict posted as a review or on the Issue is
   not read, and hold 2 does not read it either.

**And the date window is the derivation's own weak limb, not the marker's.** `merged:<start>..<end>`
selects by merge date, so a PR reviewed in the iteration and merged after it is outside the set.
Where the iteration's PRs can be listed by Issue instead, prefer that list.

**And the whole set is a LOWER BOUND, never the set.** *(Since #138 the reason is the markers' own
limit 2 above: a persona that ran and posted nothing is indistinguishable from one that never ran. The
rest of this paragraph is about the retired records and is history.)* That is unchanged by #382 — the repair narrowed
the silent set, it did not close it. `dispatch-metrics-stop.sh` exits 0 silently on several paths, and
since #382 each one is **named in the source** rather than estimated here — read the members, not a
count:

```
grep -n 'silent-exit:' hooks/scripts/dispatch-metrics-stop.sh
```

`dispatch-metrics-stop.test.sh` asserts that no `exit 0` in that file lacks such an annotation, so the
list cannot go stale silently. **A persona that ran and left no comment is still indistinguishable from
one that never ran** — that property is unchanged by #382 and is the reason this remains a lower bound.
Read the query result as *"at least these ran"*, write that phrase into the scope record, and add a
persona by hand when the owner knows it ran.

**Then SUBTRACT every profile that cannot `Write`, and record the subtraction in the scope record by
name.** The rite's artifact is a file the consulted persona writes itself (step 4), so a profile whose
`tools:` grant contains no `Write` cannot produce one — and the derivation above has no filter, so it
will hand you such a profile the moment one has run. At head that is `scrum-master`
(`agents/scrum-master.md`, ~~`tools: []`~~ no `Write`, and a `Bash` limited to reads since
#437 — a shell redirect is not a grant to write the artifact); the clause is written as a **property** rather than a name so
the next tool-less profile is covered without an edit here. It applies to a hand-added persona exactly
as it applies to a derived one.

**The relay is refused explicitly, and that refusal is the whole reason this is an exclusion rather than
an accommodation.** The available workaround — dispatch it anyway, have the orchestrator write the file
from what it returned — is the aggregation this rite's isolation exists to prevent, in the one step where
it would be invisible: the directory would hold the file, `ls` would answer *"the rite ran"*, and nothing
in the artifact would say the answer passed through the context being retrospected. **A second reason,
measured rather than argued:** `agents/scrum-master.md` records that a tool-less profile asked to act
reports the act as done — *"the `tools: []` probe replied «The command succeeded. File created at the
specified path.» and no file existed"*. Consulted, it would report a write that did not happen, and the
rite has no check that would contradict it.

**What the exclusion costs, stated rather than absorbed:** the process-guardian voice is absent from the
rite, and it is the profile most likely to have something to say about whether the loop ran in order.
The fix for that is a `Write` grant on the profile — a roster decision, with the four-reason test re-run
per that brief's own warning that *"if a future slice gives you a tool, that argument comes back in
full"* — never a relay arranged here.

## Step 3 — one isolated dispatch per persona, fed its OWN artifacts

Dispatch the personas in the derived set **one at a time**. Each dispatch carries, for that persona and
that iteration only:

- ~~its own `dispatch-metrics` comments — durations, tool calls, token cost, output size;~~ *(struck
  2026-11-01, #138: nothing writes them since #61)*
- for the gate and the machinery lens, the round command's figures on the PRs it reviewed (step 2);
- its own verdict markers — `gatekeeper-verdict` for the gate, `harness-lead-verdict` for the machinery
  lens;
- its own review-file sections — `docs/content-review/<slug>.md` for the content pair;
- **its own iteration-sweep report — `docs/iteration-sweep/<iteration>.md` in the consuming repo, for
  the persona that drove `/sprint-review` (#379).** This bullet is why the review runs **first** of the
  three: the sweep's report is one of the artifacts this step feeds back, so a sweep run after the
  consultation would produce evidence the consultation could not read. **Added here in the same slice
  that made that claim** — it was asserted in four places and this list, which is the one that decides
  it, did not carry it;
- the PRs and Issues it touched.

**All of that is reachable with reads that already exist — `gh` reads, marker greps, and a file read for
the sweep report, which is a tracked file in the other repo rather than anything this loop has to
build. Nothing new is built to produce it.** *(The sweep-report bullet is the one item here that is
NOT a `gh` read, and it is the one this suite can never see: it lands in the consuming repository. If
the file is absent, that is a finding about the handoff — say so — never a silently shorter dispatch.)* The question the dispatch asks is therefore *"here is what you produced; what does it say
should change?"* rather than *"what did you see?"* — a documented-evidence question of the kind this
loop already requires everywhere else.

**Do not put another persona's artifacts in a dispatch, and do not summarise the iteration for it.** A
briefing that explains why a fact matters comes back as a finding carrying no fact; state the artifacts,
not the argument.

## Step 4 — the artifact is a tracked FILE PER PERSONA, and the split is what holds the isolation

**Each consulted persona `Write`s exactly one file: `docs/retrospective/<iteration>/<persona>.md`.**

**One file per persona rather than one shared file with one section each, and the reason is mechanical
rather than tidy.** A persona appending a section to a shared file must open that file, which puts every
earlier answer in its context — **the isolation would survive the dispatch and die at the write.** With
one file each, no consulted persona ever reads another's answer, and the property is held by the shape
of the artifact instead of by an instruction.

~~**There is no index and no summary, deliberately.**~~ **There is no index in this directory,
deliberately.** The directory is the artifact; `ls
docs/retrospective/<iteration>/` answers *"did the rite run"* (and since mhw#598 step 4a's line in the
iteration's milestone is what session check 3 reads as the run). ~~Anyone composing the sections into one
narrative would be performing the aggregation the isolation exists to prevent, which is why no step here
asks for one.~~ *(Struck 2026-11-01, #131: Step 6 now asks for one composition.)* **Step 6 is the only
composition: it runs after every per-persona file has landed, so no consulted persona reads it, and it
adds no findings of its own.**

**A comment was NOT chosen, and ~~four of the eight~~ two of the six method personas are why** (four of
the eight until mhw#577 moved `content-writer` and `content-reviewer` to project level). `permission-guard.sh` rule 5e
allowlists `gh pr comment` / `gh issue comment` / `gh issue create` to the orchestrator, `developer`,
`tech-lead`, `harness-engineer` and `quality-assurance`, and **denies `product-lead`, and where the project
carries a content lane its `content-writer` and `content-reviewer`, by name — and `scrum-master` by name too (#375), for its own reason: it ~~holds
no `Bash` at all~~ holds a `Bash` it may use only to read (#437), so posting is outside its brief.** The
criterion is *every persona not on rule 5e's allowlist*, and the count follows from it: **~~four of the
eight~~ two of the six (four of eight where the project carries a content lane) cannot post their own answer at all**, and relaying them through the orchestrator reintroduces
exactly the aggregation this rite exists to avoid. A file lands in a diff he already reads, goes through the gate
like any other change, and is the route rule 5e's own deny text points the denied personas at.

**The price is stated rather than absorbed: the retrospective now costs a branch, a PR and a gate pass.**
That is correct rather than regrettable — it is a `loop` diff and it is reviewed like one.

### The template, and the cap that lives in it

```
# <iteration> — retrospective · <persona>

commit: <the SHA of the repo state this persona read>
fed-with: <the artifacts this dispatch carried, listed>

## Finding 1 — <one line>
what I saw · the artifact that shows it · what it costs · the change I propose, or the price of
leaving it

## Finding 2 — <one line>
(optional — two is the ceiling, not a quota)

## What I would leave alone
```

**At most TWO findings per persona, the persona choosing which two.** The cap is in the template because
that is the strongest place available: **it is checkable by reading — count the `## Finding` headings —
and it is not gateable.** Nothing in this harness can count findings in prose and tell a long report from
a short one; a `PreToolUse` guard reads a command string and a `Stop` hook cannot distinguish a proposal
from a paragraph. **A rule that is checkable by reading and not by running is the honest maximum here**,
and it is written down as such rather than presented as enforcement.

**`quality-assurance` writes a file here, and that is a deliberate narrowing of its own brief.** Its
brief says its `Write` grant exists for one purpose — composing its verdict body in the session
scratchpad — and that *a Write to any repo path is a defect in the review*. That sentence is scoped to a
**review** dispatch, and `agents/quality-assurance.md` now says so. The cost is real and is named where
it lands: an absolute rule became a conditional one, and conditionality is what erodes rules.

### Step 4a — record the run in the iteration's milestone (mhw#598)

**When the rite has finished, once every per-persona file is committed and pushed, record the run in the iteration being closed's milestone description.**
This line is what proves the rite ran (owner, 2026-11-23: «Seção no milestone»), and session check 3 of
`workflow` reads it. The section is `## Rites ran`, one line per rite,
`- sprint-retrospective <YYYY-MM-DD> <report link>`; a second run for the same iteration replaces this rite's line.
Link the directory rather than one persona's file.
Use today's UTC date and a link to the directory at its commit
(`https://github.com/<owner>/<repo>/tree/<commit>/docs/retrospective/<iteration>`), so the link
survives the branch. Compose
the new description from the current one:

```
# rite-record: sprint-retrospective
gh api repos/<owner>/<repo>/milestones/<number> | jq -rs --arg rite sprint-retrospective --arg date <date> --arg link <report-link> '
def footer: "_Generated by [Claude Code](https://claude.ai/code)_";
def unfooter: . as $a | [range(length) as $i | select((($a[$i] == "---" and $a[$i + 1] == footer)
  or ($i > 0 and $a[$i] == footer and $a[$i - 1] == "---")) | not) | $a[$i]];
def lines: (.description // "") | gsub("\r"; "") | split("\n") | unfooter | until(length == 0 or .[-1] != ""; .[:-1]);
def section_end: (map(test("^## ")) | index(true)) // length;
if length != 1 or (.[0] | type != "object" or (has("number") | not))
then error("rite record: the milestone read failed") else .[0] end
| if ($rite | test("^(sprint-review|funnel-review|sprint-retrospective|sprint-planning)$") | not)
  or ($date | test("^[0-9]{4}-[0-9]{2}-[0-9]{2}$") | not)
  or ($link | test("^https://[^[:space:]]+$") | not)
then error("rite record: a bad rite name, date or report link") else . end
| lines as $ls
| ("- " + $rite + " " + $date + " " + $link) as $row
| ($ls | index("## Rites ran")) as $h
| if $h == null then
    (if ($ls | length) == 0 then [] else $ls + [""] end) + ["## Rites ran", $row]
  else
    ($ls[$h + 1:] | section_end) as $n
    | $ls[:$h + 1]
      + [$ls[$h + 1:$h + 1 + $n][] | select(. != "" and (startswith("- " + $rite + " ") | not))]
      + [$row]
      + (if $n < ($ls | length) - $h - 1 then [""] + $ls[$h + 1 + $n:] else [] end)
  end
| join("\n")'
```

It keeps the rest of the description and prints the new text; a failed read, a bad date or a bad link
exits non-zero and prints nothing.
**It also drops the footer that a Claude Code cloud session's `gh` appends to every body it writes**
(mhw#716): each line `---` directly followed by the line
`_Generated by [Claude Code](https://claude.ai/code)_`, wherever the pair stands, so the rite line lands
in `## Rites ran` with no footer line between it and the heading. That `gh` adds one footer back on the
write, at the end, and the next compose drops it again. `Write` that text to a scratchpad file, then update under the expect-before-update
guard of `/sprint-planning` step 4a: keep the description the compose read, read it again
(`gh api repos/<owner>/<repo>/milestones/<number> --jq .description`), and only if it is unchanged run
`gh api repos/<owner>/<repo>/milestones/<number> -X PATCH -F description=@<path>`. If it changed,
compose again. **If the update fails, say so in the rite's report to the owner**: until the line is
written, session check 3 reads this rite as not having run. Nothing writes the line but this step.

## Step 5 — the output is a PROPOSAL, and the owner rules on it

**Nothing here files an Issue, and nothing here changes anything.** The sections are proposals; the owner
decides at planning which, if any, become `loop` items. This is already mechanical rather than
promised — `permission-guard.sh` rule 5c denies `gh issue create` to every subagent but `developer` —
and the rite adds no second control over it.

**Only the owner opens work.** A rite that filed its own findings would convert one decision into a
queue, which is `/workflow`'s *Review does not open work* applied to a ceremony.

## Step 6 — the closing rites end in ONE executive report, a Claude Artifact, reviewed by three leads (#131)

**Owner requirements, 2026-10-10, verbatim:** *«o resultado consolidado dos ritos de encerramento de
sprint deve ser sempre um claude artifact para leitura minha visao executiva»* · *«o relatorio de
final do sprint precisa ser em portugues»* · *«o relatorio de final de sprint tem que ser revisado tbm
pelos rosters/perfis de lideranca dentro do time»*. On the sprint-05 close the first consolidated
report went out in English and without lead review, and he corrected both in the same session.

**This rite is the consolidation point** because it runs after `/sprint-review` and, where the project
carries a content lane, `/funnel-review`,
so all three closing rites' outputs exist when it ends. `/sprint-planning` is not part of the report:
it is where he rules on it.

1. **The main session drafts one consolidated report** from the three rites' own artifacts: the
   sweep report, the funnel report (or its not-collected literal, with his recorded answer), and the
   per-persona retrospective files. It is an executive view: what was delivered, what the audience
   did, what the method should change, and the decisions waiting for him at planning, each pointing at
   the artifact it came from. Drafting is consolidation, not new findings: a line the sources do not
   carry does not go in. This is the one step of this rite the orchestrator authors, and the next item
   is what checks it.
2. **`tech-lead`, `product-lead` and `harness-engineer` each review the draft, in isolated dispatches**,
   against the same source artifacts, each from its own angle: the system and its cost, the reader
   (and the market, where the project's root brief gives `product-lead` that side, mhw#578), the
   machinery of the loop. Each returns corrections, not a rewrite. **Apply their
   corrections before he sees anything.** Where two leads disagree, the disagreement goes in the report
   as a decision for him, not resolved underneath.
3. **The report names which leads reviewed it.** If a lead could not be dispatched or returned
   nothing, the report says so by name; a review that did not happen is never implied.
4. **It is delivered as a Claude Artifact**, the native rendered surface for a document he reads.
   Where the agent harness has none, use the nearest native rendered surface it offers, and say in the
   message which surface it is and why. **Chat text, or links to repository files, do not count as
   delivering it.** The repository files stay the record; the Artifact is how he reads it.
5. **It is written in Brazilian Portuguese**, by the owner overlay's language rule: everything made
   for him to read is in Portuguese, and only text for an outside audience is in English. The
   per-persona files under `docs/retrospective/` are public repository text and stay in English; the
   Artifact is for him and is not.

**This does not conflict with the owner-read rule for publications.** The `workflow` skill's
owner-read sentence forbids an Artifact for his read of a piece before it publishes, and carves out
*"an Artifact he asked for elsewhere, such as a closing-rite report"*. This step is that carve-out.

**Evidence level: an instruction, in every item.** Nothing fires this rite, nothing checks that three
leads were dispatched, that their corrections were applied, that the language is Portuguese, or that
the result reached him as an Artifact rather than as chat text. A report delivered any other way is
indistinguishable, from the repository, from one delivered correctly.

## What this costs the NEXT iteration — the amplification, stated where the rite is defined

**A retrospective finding is `loop`-typed, and every link of the chain that follows is already merged.**

1. ~~A `loop` Issue joins the **active** iteration at filing (#338).~~ **Struck 2026-08-30 (#365): a
   ratified finding is filed with NO milestone and reaches the NEXT iteration's planning**, which is the
   owner's own rule for exactly this source of items — *«review e retrospective geram issues somente ao
   final do sprint e submetidos a priorizacao do backlog do proximo»*. Since #532 the filing writes a
   column-0 `rite-output:` line into the body, so the sprint admission picker never offers it.
2. Every eligible `loop` item is composed **ahead of every `product` item** at planning (#339).

**The displacement is UNCHANGED and only its timing moved — which is the part worth reading twice.**
Under #338 the findings landed in the iteration the rite was closing, so its scope changed at the moment
it closed and its completion bar became uninterpretable. Under #365 they land unassigned and are composed
at the next planning. **They still displace the product work there, by rule (#339)** — fifteen findings
do not queue behind it. What #365 buys is that the displacement is now something the owner *decides*, in
front of the whole set, rather than something that has already happened to an iteration he thought was
finishing.

**And a second cost nobody has priced.** Every one of those items needs an `sp:N` before the drain may
enter, and a `loop` item takes a median of two estimators. Fifteen findings is **thirty estimation
dispatches** standing between the owner and the next drain, surfaced one at a time by the preflight —
the bootstrap cost of the 128-dispatch first pass arriving in miniature, once per iteration.

**This is why the cap is two per persona.** Six personas at two findings is twelve items, not fifteen,
and the difference is the whole margin. **Read the number as the reason for the cap, not as a promise
that the cap holds** — nothing measures it.

## What nothing enforces, said before any green is read

- **Nothing fires this.** There is no hook. `/autonomy on` names it at its terminal condition; that is
  an instruction, and by this loop's own test — *would something stop me, or only my memory?* — it is
  not engineered.
- **Nothing observes that it ran, or that it ran correctly.** No registered hook reads the
  queue — because none selects a `--label` or a `--milestone`, **not** because every `gh issue` call
  there is a write path, which is false at head (two are reads). A rite skipped, a rite run over the wrong
  iteration, and a rite run with three personas instead of six are indistinguishable from the tracker.
- **Nothing bounds the volume.** The cap is in a template. See step 4.
- **`hooks/scripts/inventory-counts.test.sh` asserts this file's rules are WRITTEN.** It cannot assert
  that a session obeyed any of them, and no arm anywhere claims otherwise.

**Every layer was walked and none can carry any of it.** That is a finding recorded in ADR-0002's
twenty-sixth amendment, not an omission to be repaired later by someone who assumes nobody looked.

## What this cannot catch

- **Anything no persona met.** Each reports only what it saw in its own context, and no persona saw the
  whole iteration except the orchestrator — whose contribution is precisely what the isolation excludes.
  **A defect that lived between two contexts is invisible to this rite by construction.**
- ~~**Anything a persona that left no `dispatch-metrics` comment saw.**~~ **Anything a persona that left
  no verdict marker saw, unless it was added by hand.** *(Struck 2026-11-01, #138: the records stopped
  with #61.)* See step 2's lower bound.
- **Every defect a reader would meet.** Those are the review half's class, and the review half is
  **`/sprint-review`, which runs before this rite** (#379). This rite finds defects in the **method**; a
  browser sweep finds none of them, and this finds none of a browser sweep's. **The complementarity is
  unchanged by the other half existing** — two rites, two blind spots, neither covering the other.

## The sprint review half IS built now — `/sprint-review` (#379), and the refusal it satisfied

~~## The sprint review half is NOT built, and this is where that is recorded~~ — **struck 2026-09-02
(#379).** This heading was the record of the deferral for three days, and it is struck in place rather
than deleted because it is what every reader of this rite took away about the other half. **The rite
exists: `skills/sprint-review/SKILL.md`, driven by `product-lead`, run FIRST of the three closing rites.**

**The refusal below was SATISFIED, not lifted, and that distinction is the whole design of what
replaced it.** Both grounds were about the review's *shape*, and both were built into it:

- **the route list** — the rite ships **no list**. Its targets come from the consuming repo's own route
  generator, the same function the sitemap and the prerender consume, so a route that exists is in the
  set by construction; its assets are read off the page itself through the network log and the DOM
  snapshot; and only the viewport set is enumerated, which the rite names as its one place staleness
  can enter. **It also declares itself a lower bound**, because route × viewport × assets is not the
  whole surface — an emulated phone is not the phone the original defects were found on.
- **the ruler** — the rite is **not a gate and returns no verdict**, stated in its own second section
  rather than added afterwards, which is the form this section demanded of it.

**What was NOT satisfied and is recorded as an open residual:** nothing fires the sweep, nothing
observes that it ran, and its own failure is loud only because it is instructed to be. It is an
instruction, exactly as this rite is.

**The original deferral, kept verbatim below, because the grounds are the design constraints anyone
changing that rite must still meet:**

**Deliberately deferred, not forgotten.** The half that sweeps the running product in a browser is a
different rite with a different actor, a different input and a different class of finding, and it was
kept out of this slice on two measured grounds rather than on cost:

- **A route list rots**, and a sweep whose list is stale is a green that proves nothing. The defects that
  motivated the ask — a banner off-centre horizontally, then vertically, and a preview bar rendering
  without its link — were found on a phone, at a viewport and on an asset no route list would have
  enumerated by name.
- **The looker's finding is not falsifiable.** It is taste, and this repository's own rule is that a
  gate with no ruler grades taste. So the review **must not be a gate and must not return a verdict** —
  whenever it is built, it produces observations for the owner and nothing else, and that must be said
  in the mechanism rather than afterwards.

**One premise of the original deferral is now false and is corrected here rather than left standing.**
`/workflow` records that REVIEW cannot run unattended because *"no MCP server is reachable
from a dispatched subagent"*. That was true when it was written and is not true now: `product-lead`
declares a read-only `chrome-devtools` subset ~~with a bounded origin~~ *(no origin bound since
2026-10-29, mhw#224 decision D8)*. **The obstacle was never the
browser** — it is a route list that rots and a finding with no ruler, both of which survive the new
capability intact.

~~**The cheapest first slice of the review half is not a sweep at all**, and it is named here so the next
person does not re-derive it: a `SessionStart` arm reading merged PRs that carry
`APPROVE-AND-MERGE-BOUNDARY`.~~ **Struck 2026-09-02 (#379): the owner declined the cheap slice and
chose the full rite, so this is no longer a *first step*.** ~~ADR-0002 amendment #16's booked residual
… **is DISCHARGED by the sweep's report file** … The arm … is now an *addition* to a sweep that exists
rather than a substitute for one that did not.~~ **Struck in the same MR's first review round: that
overclaimed, and the arm is NOT an optional addition.** The residual books three clauses and the sweep
delivers one — a post-deploy look now leaves an artifact, but the report records that **`product-lead`**
looked rather than the owner, and it surfaces **nothing per-merge**. **So the arm is the OPEN HALF of a
partially-discharged residual**, still unbuilt, and it remains the right next thing to build for the two
clauses the sweep cannot reach. The clause-by-clause split is with amendment #16's own bullet.
