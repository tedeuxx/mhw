---
name: "sprint-planning"
description: "Assemble everything that could enter the next iteration — the eligible open work plus the proposals the closing rites produced — have it ranked by a context that did not run the session, compose the iteration from that ranking against the ratified rules, and put the WHOLE composition to the owner as ONE activation he confirms or changes. Use when an iteration is about to open, or when the drain hands off at its terminal condition. It assembles, ranks and proposes; it never places. It takes the title of the iteration being composed as its argument, typed after its name."
purpose: "give iteration composition an object, so the pool the owner rules on is assembled and ranked by a fresh context rather than remembered by the session that produced it, and so the retrospective's proposals reach a moment where they can be ruled on at all"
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
>
> **Not shipped by this method:** `scripts/milestone-create.sh` and `scripts/milestone-update.sh`,
> the scripts the plugin carried before #537 as the predecessors of the Python routes, since deleted
> there too; named below only as history.

> **A skill, not a command, since 2026-10-26** (the owner: *"para mim sao skills"*). Invoke it by name:
> Claude Code `/sprint-planning`, Codex `$sprint-planning`, Kiro `/sprint-planning`. Any agent harness may also load it
> on its own when the task matches its description; the rite's steps and its owner acts are
> unchanged by that.

Run the planning rite for the iteration the owner named when he invoked this skill: the text
after its name. If he named none, ask him for its title before step 1.

**This rite is the consumer the closing rites never had.** `skills/sprint-retrospective/SKILL.md` produces
per-persona proposal files whose stated consumer is *"a proposal the owner rules on at planning"* — and
until this rite shipped there was no planning to rule in. **`/workflow` said so in its own
words, and that sentence is STRUCK IN THAT FILE by the same slice that adds this one:**
*"PLANNING is genuinely unbuilt and no claim is made about it."* **Read it as the state this rite
closed, not as a live claim** — a rite file whose opening argument rested on a sentence its own
merge falsifies would be exactly the defect this repository blocks on, and the strike is what keeps
the citation honest in both directions.

## What this is, and the one thing it is not

**It ASSEMBLES and RANKS. It does not PLACE.** Placement — an item acquiring a milestone — is the
owner's act (mhw#325, transferred from tadeumendonca-skills#365): here at the confirmation, and between plannings through `/new-issue`'s admission
picker (#532). ~~held by `permission-guard.sh` rule 10, whose prompt reaches him and nobody else.
Nothing in this rite may set a milestone without his answer to that prompt~~ — **STRUCK 2026-09-04
(#383): rules 10 and 11 are deleted, on the owner's own pricing of the act
(*«mexer em milestones nao é um risco crucial a iniciativa»*).**

**READ THIS BEFORE RUNNING THE RITE.** Setting a milestone is now **allowlisted and silent** — no
prompt, no denial, no record. **The rule that placement is his did not change; the mechanism that
enforced it did, and there is none.** So every placement this rite performs is performed on his
authority as expressed in the rite's own confirmation step, and nowhere else. If you are running this
without him present, you are violating #365 and nothing will stop you.

**Since #393 it also COMPOSES, and composing is not deciding.** It applies rules that are already
ratified to a pool it already assembled, and puts the result to him as one thing to confirm. Read the
three verbs as a sequence with the boundary at the end: **assemble · rank · compose** is AFK,
**confirm** is HITL, **place** is his prompt. A rite that walked him through the pool moved the first
three onto the human, and its first real run stopped at item 1 of 15.

### THE ITERATION IS THIS RITE'S PRODUCT, and that is a completion condition rather than a step

**Owner's ruling, 2026-09-01, verbatim:**

> *«bom, o rito deveria sim criar a iteracao como produto ao final dela»*

**Read the wording exactly: «como produto ao final dela».** The iteration object is what this rite
**produces**, not something it is permitted to create along the way. **A planning that ends without an
iteration object has produced nothing** — it assembled, it ranked, it collected rulings, and it has no
deliverable. That is a statement about whether the rite finished, and it is why step 4a is not
optional and not a nicety at the end of a list.

**One branch is exempt, and naming it is what stops a legitimate outcome reading as a violation: the
owner admitting NOTHING.** Step 3's activation permits *defer*, *drop* and *stop*, so an empty composition is
a real answer — and it creates no milestone, because a milestone with no items is an object nothing
reads. See step 4a. **Every other path through this rite ends with the object or has not finished.**

~~**This does NOT loosen the sentence above it, and the two are about different objects.** *Placement*
is an **item** acquiring a milestone; *creation* is the **iteration object itself**. Both are still his
by rule.~~ **Struck 2026-09-29 (#537): the premise was the behaviour anchor this route removes.** The
owner still confirms the composition; after that confirmation the orchestrator executes milestone
reads and writes without handing an action to him. Producing the iteration remains the rite's product.

**It also supersedes #378's own body**, which reads *"It does not create an iteration. Milestone
creation has no route from here (#375)."* That line was correct when written and its **reason** lapsed
when #386 merged the route the same day — and a lapsed reason is not a widened scope, which is why this
build stopped and asked rather than inferring the decision from what had become convenient. The ruling
above is the widening, made explicitly, and it is recorded on #378 rather than only here.

**The failure it closes, measured here rather than imported.** Eligible items sat unmilestoned with
nothing presenting them; the loop-first composition rule (#339) depended on the owner remembering it;
and the `sprint-01` retrospective's proposal files had no consumer at all.

**The count ships with the command that produces it, or not at all.** Re-derived 2026-09-01, and it is
the same predicate step 1 uses:

```
gh issue list --repo <owner>/<repo> --state open --limit 200 --json number,labels,milestone \
  --jq '[.[]|select(.milestone==null)
          |select((.labels|map(.name)|index("ready"))
                  and ((.labels|map(.name)|index("product")) or (.labels|map(.name)|index("loop"))))
          |.number]'
```

**Run it rather than reading a count here.** The class's population moves with the backlog, so this
file publishes the predicate and no number; the dated measurement that motivated the rite lives in
ADR-0002's twenty-ninth amendment, where a record belongs.

**None of those three is a missing decision** — the decision is his and stays his. What was missing is
the thing that puts the decision in front of him — **once, over a finished composition**, with the pool
already assembled, ranked and composed. ~~item by item~~ **struck #393: that form stopped at item 1 of
15 on the rite's first real run**, and the correction is step 3.

**It is executed in the ORCHESTRATOR's context because the owner confirms the composition there.**
~~Only one of its writes is mechanically out of a persona's reach, by accident.~~ **Struck 2026-09-29
(#537): all reviewed milestone routes run as ~~`python3 method/scripts/milestone-*.py`~~
~~`mhw milestone <verb>` (since mhw#475)~~ `gh api` against the milestones endpoint (since mhw#593), which
~~the project allow layer permits without a prompt for the
orchestrator and every persona holding Bash~~ any persona holding Bash can reach; whether one prompts
is the settings layers' answer (~~the workstation pre-authorises only `mhw milestone read`~~ since
mhw#593 the workstation's `gh api` rule set pre-authorises the milestone calls, read and write, on
Claude Code and Kiro, and none on Codex).** That reach is intentional under the owner's pricing of
milestone acts as non-critical.

## The rite is unattended; only its CONFIRMATION addresses him (#393)

**The owner's ruling, verbatim:**

> *«a sprint planning nao é uma atividade hitl»* · *«ela é confirmada pelo hitl»*

**Assembling, ranking and composing are the loop's work. The confirmation is his, once.** ~~Placement
is his prompt, per item, and is a separate control that the confirmation does not replace.~~
**Struck 2026-09-29 (#537): after confirmation, placement and the reviewed milestone routes execute
without another prompt.** That is the
whole of the split, and step 3 is where it is executed.

**The confirmation qualifies as a trade**, which is what makes it his under
`/engineering-standards`' escalation standard rather than by courtesy: composing an iteration moves
**scope** — which items are in, which wait — and scope moves cost and time with it. *Defer* and *drop*
in step 3b are the two options that name that trade outright.

~~**One tension survives and is NOT resolved here, deliberately.** `permission-guard.sh` rules 10 and 11
prompt on **placement** and **creation** — and once the composition is confirmed, neither of those acts
trades anything: the composition already made the call. **They are the #365 floor and this slice
changes neither**; see *What was never elicited* at the foot of this file.~~

**STRUCK 2026-09-04 (#383): rules 10 and 11 are deleted, so there is no floor here to be in tension
with.** The tension it named is resolved by the removal rather than by a decision about the rite — the
owner priced the act below the bar (*«mexer em milestones nao é um risco crucial a iniciativa»*), so the
prompt whose justification was in question no longer fires.

~~**What still prompts, and it is one of the two, from a different source.** Placement
(`gh issue edit --milestone`) draws no decision from any layer. Creation
(`bash scripts/milestone-create.sh …`) still prompts — because `scripts/` matches no `allow` entry in
either settings layer, which is **an absence, not a control**: an unrelated `allow` entry added later
removes it silently and nothing would say so.~~ **Struck 2026-09-29 (#537): creation is now
~~`python3 method/scripts/milestone-create.py …`; the existing `python3` permission reaches it without a prompt
for the orchestrator and for every Bash-holding persona. No settings entry was added.~~** ~~Since mhw#475
creation is `mhw milestone create …`, which no workstation allow entry pre-authorises.~~ Since mhw#593
creation is `gh api repos/<owner>/<repo>/milestones -X POST …`, pre-authorised by the workstation's
`gh api` rule set on Claude Code and Kiro. Step 4a carries the operative call.

## The trigger

**Two routes, and neither is mechanical.**

- **The drain's handoff.** `commands/autonomy.md` states that *"the session's stop is the planning
  handoff, which is the owner's"* — this rite is what that handoff hands off to. It runs **after**
  `/sprint-retrospective`, because the retrospective's proposals are one of this rite's two inputs.
- **The owner types it**, against an iteration he is about to open. That is the ordinary route while the
  loop is being reconfigured outside any iteration, and it is not a lesser path.

**Nothing fires it.** No registered hook reads the queue — ~~every `gh issue` call there is a write
path~~, **struck as false at head** (`closure-artifact-guard.sh` reads an Issue body by number and lists
**closed** Issues in a rolling window). The surviving reason is narrower and sufficient: **no registered
hook selects a `--label` or a `--milestone`**, so no layer can derive an eligible pool — and a
`SessionStart` or `Stop` hook receives one `cwd` while an iteration is two milestone
objects in two repositories. By this loop's own test — *would something stop me, or only my memory?* —
**this rite is not engineered**, and it must not be described as if it were.

## Step 0 — read the LOOP MODE from its record, ~~in BOTH repositories~~ in every repository its `loop-mode-repos` names, before assembling anything

**Scoped 2026-11-20 (#522).** *"Both repositories"* below means **the repositories named on the
`loop-mode-repos:` line of the record in the repository where the rite runs**, and no others. Read that
line first:

```
grep -m1 '^loop-mode-repos: ' docs/loop-mode.md
```

A record naming two repositories keeps the two-repository behaviour unchanged; a record naming only
its own repository is planned alone, so its rite neither reads nor stops on a repository outside its
scope. **A missing or empty `loop-mode-repos:` line is refused by name**, like a missing mode: the
scope is read, never guessed. The struck words in this step's heading and in step 1's are struck for
that reason; the rule they stated stands inside the named set.

**Added 2026-09-11 after `sprint-02`'s planning changed the mode with no step telling it to.** Until then
this rite named the mode nowhere — `grep -c 'loop-mode' commands/sprint-planning.md` returned **0** — so
the field belonged to no step, inherited no checklist, and the two-repository obligation its own record
states three times was never on one. `-skills` was switched to `scrum`; `-io` was left on `kanban`. **That
is not an oversight that happened to co-occur with the gap; it is what the gap produces.**

**Read the value. Never infer it from what a pool query returns** — that is the one place in this design
where a wrong guess is silent, because the `scrum` derivation prints nothing and exits 0 over an empty
set, exactly like a drained iteration.

```
grep -m1 '^loop-mode: ' docs/loop-mode.md
grep -m1 '^loop-mode: ' ../<sibling-repo>/docs/loop-mode.md   # only for a sibling loop-mode-repos names
```

**Run it in ~~BOTH trees~~ every repository `loop-mode-repos` names and stop on a disagreement**, naming which repository says what. A mode is a
**workspace** property and the record is a **repository** object, so the copies can disagree; the drain
already makes this comparison at entry (`commands/autonomy.md`) and **halts** on a mismatch, before the
pool predicate. A planning that composes an iteration under a mode the sibling does not share has
produced a composition the drain will refuse to enter.

**An unrecognised or missing value is refused BY NAME.** Do not default to `scrum` because it is the
older mode, and do not default to `kanban` because it is what the queue happens to look like.

### If this planning CHANGES the mode, the switch is a TWO-REPOSITORY act in the same batch

**A mode switch is not complete when one record is edited.** Both copies carry the value and **nothing
mechanical checks that they agree** — no registered hook reads either file, deliberately. The only reader
is the drain, and its response to a disagreement is to stop.

So a switch at planning owes, in the same sitting:

- **both** `docs/loop-mode.md` declaration lines — `loop-mode:` and `loop-mode-since:`;
- **prose in each copy that the new value falsifies**, struck in place rather than rewritten. The two
  copies are **not** byte-identical by design — each carries its own measurements and its own derivation
  — so this is a per-file read, never a copy;
- **`loop-mode-since` dated by the KIND of switch.** An **act** — a ruling, landed with a composition —
  is dated to the day it lands. An **omission** — a mode that lapsed because nothing recorded it — is
  back-dated to a derived lower bound. **Back-dating exists because an omission cannot be dated, not
  because records prefer older dates**, and applying it to an act publishes a mode as having started
  before the decision that started it.

**Nothing enforces any of this.** No hook reads the record, no gate asserts the two copies agree, and
this step is an instruction in a rite nothing fires. By this loop's own test — *would something stop me,
or only my memory?* — **this is memory, now written where the act happens.** What it removes is the
dependency on a fresh context happening to know the obligation, which is the dependency that failed.

## Step 1 — assemble the pool, ~~from BOTH repositories~~ from every repository `loop-mode-repos` names, enumerated and never named

**Never type a milestone title into a query** (`/workflow`, rule 1: a milestone name that
matches nothing returns empty with exit 0, which is indistinguishable from a drained pool). At planning
the iteration does not exist yet, so the assembly is over **unmilestoned open work** rather than over a
milestone.

Per repository ~~in the workspace~~ named on the `loop-mode-repos:` line step 0 read (#522):

```
gh issue list --repo <owner>/<repo> --state open --limit 200 \
  --json number,title,labels,milestone,updatedAt \
  --jq '[.[]|select(.milestone==null)
          |{n:.number,t:.title,l:(.labels|map(.name)),u:.updatedAt}]'
```

**`--limit` is part of the predicate, not tidiness.** The default page is 30, and an assembly that
silently truncates composes an iteration out of a subset while reading as complete.

**Three classes come out of that query and they are not interchangeable:**

| class | predicate | what it is |
|---|---|---|
| **eligible** | `(product OR loop) AND ready` | composable now |
| **awaiting the owner** | `(product OR loop) AND NOT ready` | his decision on the `loop` lane, applied by the main session once aligned with him (record 0015's Corollary 4; #512, 2026-09-25); surface it, do not rank it |
| **not drained at all** | `content` | selected by him one piece at a time and never batch-drained; present only if he asks |

**`blocked` is orthogonal and removes an item from the pool wherever it sits.**

### The second input — the closing rites' proposals

**ENUMERATE, then select — the same discipline step 1 states for milestones, and it applies here for
the identical reason.** The directory name is not derivable: no command available to this loop reads a
milestone's `state`, so *"the previous iteration"* would otherwise be typed, and a typed directory that
matches nothing makes the glob return zero files. **Zero files and an honest empty retrospective are
indistinguishable** — a plausible zero, which is the failure mode this rite exists to close arriving
through its own second door.

```
ls -d docs/retrospective/*/
```

**Select from what came back. Then read every `## Finding` section in the selected directory.** If the
selected directory holds **zero** `## Finding` sections, do not report a count — **say it as a finding
about the handoff**, naming the directory that was read, because a producer whose output arrives empty
is exactly the thing that must not pass silently. The same applies if `ls` returns nothing at all.

**Since #379 there are TWO closing rites and this step reads BOTH.** `/sprint-review` runs first and
writes one report per iteration into the **consuming** repo, at the path `agents/product-lead.md`
names. Read its **judgement** half only: its mechanical half is evidence the owner acts on directly,
often before this rite runs, and carrying it here would present a fixed-or-not question as a
composition candidate. **A missing sweep report is a finding about the handoff, not an empty pool** —
say so, naming the path that was read, exactly as the paragraph above requires of the retrospective's
directory.

Each finding is a **candidate**, not an item: it has no Issue, no `ready` and no estimate.

**A candidate cannot be composed into the iteration, and it does not get an activation of its own.** It
has no Issue, so there is nothing to admit; and a second activation for the proposals is the queue
returning through the second door — the exact shape step 3 exists to close. **So the candidates enter
step 3's ONE activation as a COUNT, and the default is that none becomes an Issue.** He names any he
wants filed under the *change* option; **an Issue exists only where he says so**, it is filed with **no
milestone** like every other Issue (#365), and it reaches a composition at the **next** planning rather
than this one — it has no `ready` and no estimate, so it is not eligible for this pool by predicate.
**Its body carries the column-0 line `rite-output: /sprint-planning <iteration>`** (#532), so the
sprint admission check never offers it for the sprint this rite just created: rite output belongs to
the next planning, by the owner's mhw#325 (transferred from tadeumendonca-skills#365) rule. The same holds of a candidate rule filed from the funnel
reports below. The per-finding detail lives in `docs/planning/<iteration>.md`, where he pulls it if he wants it.

**The handoff shape is unexercised and this rite is its first test.** `sprint-01`'s rite produced seven
files and none of them has ever been ruled on. Read a mismatch between what those files carry and what
this step expects as a finding about the handoff, not as a defect in the ruling.

### The third input — open candidate rules from the funnel reports (#473)

**The content lane is project-level (mhw#577).** `content-writer`, `content-reviewer`, `published-voice`,
`content-publishing`, `positioning-sync` and `funnel-review` are not shipped by the method. A project that
carries the lane renders them from its own `.mhw/method/` with `mhw install --project=<dir>`. **A project
carries the content lane when its own `.mhw/method/` carries these files**; a user-level copy still `HELD`
from an older install does not count. Where the project carries no content lane, none of them exists: do
not dispatch or load one, and say so.

**So this input exists only where the project carries a content lane.** Elsewhere write
*"funnel candidates: none — the project carries no content lane"* and go on.

**`/funnel-review` may attach a candidate rule for `published-voice` to a finding. The owner ruled on
2026-09-25 that those candidates wait for THIS rite**: *«Fila no planning»*, recorded on #473. So this
step reads them. The queue is the reports themselves, with no separate store, and
the project's `funnel-review` skill defines the shape. Its step 3 defines the column-0 `Candidate rule:` and
`Evidence:` lines, and its step 4 defines the `Ruled:` lines:

```
grep -nE '^(Candidate rule|Evidence|Ruled):' docs/funnel-review/*.md
```

**A candidate is OPEN when no `Ruled:` line other than `held` follows its `Evidence:` line(s).**
Every open candidate counts, including one an earlier planning marked `held`, whichever period it
came from.

**They take the retrospective findings' shape, and for the same reason.** Open candidates enter step
3's ONE activation as a COUNT, and the default is that **none is adopted**. He names any he adopts, or
any he wants `held`, under the *change* option. The evidence stays in the report, where he pulls it if
he wants it. The activation itself does not quote it. After his answer the rite writes one `Ruled:`
line under each open candidate, in the same PR as `docs/planning/<iteration>.md`:

| his answer | the line | what follows |
|---|---|---|
| names it adopted | `Ruled: adopted <date> at /sprint-planning <iteration>` | filed as an Issue with **no milestone** and a `rite-output:` line, like a retrospective finding he names. The `published-voice` edit is that Issue's work, and nothing here edits the ruler |
| names it held | `Ruled: held <date> at /sprint-planning <iteration>` | stays open and is counted again next planning |
| does not name it | `Ruled: not adopted <date> at /sprint-planning <iteration>` | closed. His confirmation of the default is the ruling |

**A zero is reported as a zero with its reason, not skipped.** At the time of writing the command
above prints nothing, because both reports in the store are `FUNNEL-REVIEW-NOT-COLLECTED`. Write
*"funnel candidates: 0 — no report in docs/funnel-review/ carries one"*, naming the directory read, so
that an empty queue and an unread one do not look alike.

## Step 2 — the ranking is DISPATCHED to ~~`scrum-master`~~ `product-lead`, and here is why

**Since #699 the ranking is `product-lead`'s** (PRD revision 5, decision 20: `scrum-master` keeps only
process, and choosing the next item moves to the product owner). Where this step and its record below
still say `scrum-master` in a measurement or a quotation, that is the history of the act, not who runs
it now. `product-lead` holds the same read-only tracker list (ADR-0052, extended 2026-12-19), and on
Claude Code and Codex, where it also holds `Write`, only its brief keeps it from a write.

**This rite dispatches ~~`scrum-master`~~ `product-lead` exactly once, to rank the ~~assembled~~ pool. It is the only dispatch
the rite makes.** *(Struck 2026-12-05, #437: the profile reads the pool from the tracker itself with step
1's query; see *What it is given* below.)* The decision is recorded here rather than left to a reader, because #378 made it a
condition of building this rite at all.

**Why dispatched rather than ranked in place.** The orchestrator has seen the whole session and is
therefore the context least able to see its own bias in an ordering it produces. That is the same
argument `/sprint-retrospective` already accepts as its mechanism, applied one step earlier —
`agents/scrum-master.md` states it in its own words (the argument now carries `product-lead`'s ranking, #699): *"Selection is otherwise decided by the
orchestrator, which has seen the whole session and is therefore the context least able to see its own
bias in a ranking."*

~~**Why dispatching it cannot leak placement, which is the property that makes this safe.** It holds
`tools: []` — no `Bash`, no `Edit`, no dispatch — so it cannot assign a milestone, file an Issue or
apply a label even if it tried.~~ **Struck 2026-12-05 (#437, ADR-0052): it holds `Read, Grep, Glob,
Bash` now, with a `shell-allowlist` of reads.** Kiro narrows that shell natively and Codex keeps it in a
read-only sandbox, but **on Claude Code nothing narrows it, so there it CAN reach a milestone write, an
Issue and a label, and only its brief says it does not.** The owner ruled *read-only* on #437, then the
middle path for how it is held ([ruling](https://github.com/tedeuxx/mhw/issues/437#issuecomment-7445285588)). The paragraphs below are the record of the empty grant; their warning is now the
current state. ~~And rule 10 denies `--milestone` to **every** non-empty `agent_type`
regardless. Two independent layers, neither of which depends on the brief being obeyed.~~

**STRUCK 2026-09-04 (#383): rules 10 and 11 are deleted, so there is ONE layer, not two.** Re-measured
against the head guard, same payloads, one per line:

```
[scrum-master] gh issue edit 5 --repo o/r --milestone "s2"      -> NO decision from any layer
[scrum-master] gh api repos/o/r/milestones -X POST -f title=s2   -> reachable if the profile held Bash
[scrum-master] gh api repos/o/r/milestones/2 -X PATCH -F description=@f -> reachable if the profile held Bash
```

**The paragraph below already argued that the surviving layer is the one doing the work, and that
argument is why this removal is tolerable here rather than alarming.** It read: *"What makes the
dispatch safe today is the FIRST layer — `tools: []`, so there is no `Bash` to spell anything with. The
second is a floor over one act, not a fence around the profile."* That is now the whole of it. **A
subagent holding `Bash` reaches every spelling, because there is no rule left to name one and no
permission layer reads inside a script.** So the warning it ended on is no longer about a future
loosening — **it is the current state, and ~~the only thing standing between this profile and a milestone
write is its empty `tools:` line~~ since #437 nothing mechanical stands between this profile and a
milestone write on Claude Code: it holds `Bash`, and its brief's read-only list is the whole of the limit.** ~~That
line is declared explicitly rather than omitted for exactly this reason~~ Its `tools:` line is still
declared explicitly rather than omitted (#386: an absent `tools:` key inherits everything the parent
holds, `Write` and `Edit` included).

~~**What it is given:** the three classes from step 1, verbatim,~~ ~~both repositories~~ ~~every repository
`loop-mode-repos` names (#522), with labels and
`sp:N` where present.~~ **Struck 2026-12-05 (#437). What it is given:** the repositories
`loop-mode-repos` names, the iteration title and the second input's candidates; **it runs step 1's
query itself, read-only, and derives the three classes.** On Codex it cannot (a read-only sandbox
with no network, ADR-0052), so there the rite hands it step 1's raw query output, unedited. Step 1 stays the rite's own record in the
planning artifact; a difference between the pool the rite assembled and the pool the profile read is a
process finding, written in *What could not be assembled*, never reconciled silently. **What it returns:** a ranked eligible pool and its process findings, in its
own `SELECTION-RECORD` shape.

### The ratified rules ORDER BETWEEN CLASSES AND NOT WITHIN ONE, and that has to be said here

**The rules it applies are ratified** — `loop` before `product` among the eligible (#339), and
eligibility as the pool predicate defines it. **They partition. They do not sequence.** Nothing
ratified anywhere in this loop orders two `loop` items against each other.

**On the pool that exists this is not a corner case, it is the whole pool.** Re-derived 2026-09-01 with
step 1's own predicate: **7 eligible items, every one `loop`, all in one repository, and `[]` in the
other.** Loop-before-product partitions nothing here, so if the rite asked for a ranked sequence with a
per-item rationale it would be asking the profile to compose an order no rule determines — and to
return it under the word *"ratified"*, from the profile built to be the bias-free one, into a milestone
description that becomes the order of record. **That launders, which is strictly worse than ranking in
the orchestrator's context where everyone can see whose order it is.**

**So the sequence within a class is a DECLARED TIEBREAK and is labelled as one: issue number ascending,
which is filing order.** It is mechanical, checkable by anyone, and it is **not** a ruling about worth.
The record says so in those terms, and *What I could not see* carries the sentence **no ratified rule
orders within a class; the intra-class sequence below is a filing-order tiebreak, not a ranking.**

**Why a declared tiebreak rather than "return the classes unordered".** The composition step 3a
produces IS an order, and it goes into the milestone description as the order of record; an unordered
set makes that order the orchestrator's again, silently. A stated mechanical rule has known provenance, which is the property the dispatch
exists to protect. **Why not ratify the tiebreak as an ordering rule:** filing order is not an argument
about what matters, and promoting it would put a rule in the loop that nobody decided.

### The one adaptation planning forces, and it is a circularity

~~`agents/scrum-master.md`~~ `agents/product-lead.md` (#699) tells it to rank against **the order of record**, and states that the order of
record is *the milestone description*. **At planning that description does not exist yet — this rite is
what produces it.** So on a composition there is nothing to rank against and the instruction is circular.

**Resolution: at planning it ranks by the ratified rules alone, plus the declared filing-order
tiebreak above, and says so in its record's *What I could not see* section.**
~~`agents/scrum-master.md`~~ `agents/product-lead.md` (#699) carries the same sentences, so the two surfaces agree rather than needing to
be reconciled by whoever reads them. Where an iteration is being **re-planned** and a description
already exists, the ordinary instruction applies unchanged.

**Two more adaptations, because a mandatory field with no legitimate value is the same improvisation
class this section exists to close, one field over:**

- **The `### Selection` block is OMITTED at planning.** Its brief mandates exactly one `profile:`, one
  `stage:` and one `item:`, and forbids hedging — correctly, for a record that names who acts next.
  **At planning nothing is being selected to act**, so there is no honest value for any of the three.
  Omitted, and the brief says so; the alternative — a `profile: none` sentinel — invents a value for a
  field whose whole point is that it never has one.
- **The record lands in ONE file and it is not `docs/selection/`.** The brief's ordinary landing spot
  is `docs/selection/<iteration>.md`; at planning the ranking is embedded verbatim in
  `docs/planning/<iteration>.md` (step 5) and **no selection file is written**. One ranking, one
  artifact. Two files would be two sources of truth for one act, and only one of them would be read.

### Its ranking is advisory and the owner overrules it in the activation

Nothing reads `SELECTION-RECORD` — its own brief says so — and this rite does not make it a gate. The
ranking is the input step 3a composes from, and nothing else. Every admission is still his, at rule
10's prompt, one per item.

## Step 3 — COMPOSE the iteration, then put the whole composition to him as ONE activation

**The rite COMPOSES. It presents ONE activation, not a queue.** This is the inversion of #393, made on
the owner's correction on the rite's first real run, which stopped at item 1 of 15:

> *«a sprint planning nao é uma atividade hitl»* · *«ela é confirmada pelo hitl»*

**Read those two sentences as one rule with a boundary in it.** Composing an iteration is **AFK work** —
it applies rules that are already ratified to a pool that is already assembled, and every input it needs
is in the tracker. What is HITL is the **confirmation**, once, over the finished composition. A rite
that walks him through the pool has moved the AFK half onto the human, which is the loop's own
*"a loop that asks the human on in-pattern work is a design defect"* arriving inside a rite.

**Nothing about assembly or ranking changes.** Steps 1 and 2 are untouched: the same predicates, the
same classes, the same single dispatch, the same ratified rules, the same declared filing-order
tiebreak. What changes is who walks the list — the rite does, and then asks once.

### 3a · compose

Take the ranked eligible pool and produce a **proposed composition**: the ordered list of items the
iteration would hold, and the list it would leave out. Apply only what is already ratified — `loop`
before `product` among the eligible (#339), the pool predicate's eligibility, and the declared
tiebreak. **Invent no ordering rule and no worth judgement**; where nothing ratified decides, the
tiebreak decides and the artifact says so in those words.

**What the rite proposes must be defensible without him, and the defence goes in the ARTIFACT.** For
every item in the pool — admitted and not — `docs/planning/<iteration>.md` carries one line: the
number, the title, in or out, and **the predicate or ratified rule that put it there**, or the literal
`tiebreak only — no ratified rule orders within this class`. **That reasoning does not go in the
activation.** It is the depth he pulls if he wants it, and the whole point of writing it down is that
he does not have to be shown it to rule.

### 3b · activate — once, and in the form `/engineering-standards` fixes

**It takes the FORM of `/engineering-standards`' escalation standard, and it is NOT an instance of
it — say both or the standard gets stretched.** That standard governs an escalation rising out of a
**running** iteration, from a dispatched subagent, about an item in flight. **Planning is none of
those**: it runs between iterations, on a pool, from the orchestrator. What the rite borrows is the
form, because the form is right for any moment that interrupts him — and borrowing a form is not
membership in a class.

Succinct, direct, objective — a tweet at most; at most four options; his technical register, naming
the objects; terse, because depth is pulled and it is already written down in 3a.

The shape, and it is a ceiling rather than a template: **what the iteration is** (count, and the
`loop`/`product` split), **what it leaves out** (count), **and four options.**

| option | what the rite does |
|---|---|
| **confirm** | step 4 runs against this composition |
| **change** | he names what moves — an item out, an item in, an order — and the rite RECOMPOSES (3c) |
| **defer / drop an item** | the ruling is recorded and the composition is recomposed without it. **DROP means withhold, never close** — an Issue he opened is not closed on a rite's advice |
| **stop** | the rite ends, the rulings and the composition are recorded, and no milestone is created |

**`needs a decision first` is not a fifth option and did not survive as one.** Where the rite already
knows an item is waiting on him, it is not eligible and never reached the composition — step 1's
`awaiting the owner` class. Where *he* says an item needs a decision, that is a **change**: the rite
records the question on the Issue, applies `blocked`, and recomposes without it.

**The standing «one question at a time, no multiple choice» rule is NOT broken by the four options, and
the two rules govern different acts.** *No multiple choice* governs an **interview** — eliciting what
he thinks, where a menu puts words in his mouth. *At most four options* governs an **activation** — a
decision he has to take, where the options are what make it fast. This rite now asks **one** question,
which is the strictest reading of the standing rule it has ever satisfied; it is the fifteen-question
form that broke it.

**That paragraph is this rite's APPLICATION of rule 5 of the HITL escalation format; the canonical
statement of the rule is the workstation's user-level brief, *Escalating to the owner* (rule 3: a
decision gets a structured picker of at most four options), with the owner's limits in his overlay**
(#409; in the plugin it was rule 5 of the plugin repository's root brief, and until #562 a section of its
vendor-named predecessor). It is left standing
verbatim rather than replaced by a bare pointer for two reasons: a gate arm in
`hooks/scripts/inventory-counts.test.sh` pins its opening clause as a literal, and it is the one place
the two rules are shown colliding on a concrete act. **It is not an independent source** — if it ever
disagrees with the user-level brief or the `workflow` skill's *How to ask the owner* (#176),
they win and this paragraph is the defect.

### 3c · recompose, and the loop terminates at TWO activations

**A change recomposes and re-activates once. That is the bound.** The second activation carries the
recomposed iteration and is **confirm or stop**: he confirms and step 4 runs, or he stops and the rite
ends with everything recorded and no milestone.

**Two, because the bound has to be a number and not a judgement.** An unbounded confirm-change loop is
the fifteen-turn walk arriving one round later and wearing a different name — which is the failure this
step exists to close, so a rite that could reproduce it has not closed it. If the second composition is
still wrong, that is a finding about the ratified rules or about the pool, not something another round
of activation fixes: **stop, record it, and the next planning starts from a corrected input.** The
count is visible in the artifact's activation log and by nothing else.

**It does not estimate.** No `sp:N` is produced, requested or required here; estimation is
`/workflow`'s *Estimation* section, with its own estimator sets and its own trigger.

**Placement is still his, and this step changes none of it.** ~~The confirmation is what precedes the
placement prompts; it does not replace them. Step 4 still creates the milestone under rule 11's prompt
and still admits each item under rule 10's, one prompt per item, his answer each time. **A confirmation
is not an authorisation to place** — the two controls are independent, and this rite performs neither
without him.~~

**STRUCK 2026-09-04 (#383), and this is the strike with the most operational consequence in the rite.**
Rules 10 and 11 are deleted. **The confirmation is now the ONLY thing standing between this rite and N
milestone writes** — the per-item prompts it was explicitly described as *not replacing* do not exist,
so it replaces them by default rather than by design. ~~Step 4a still prompts (the milestone script is
in no allow list — an absence, not a control); step 4b's per-item admissions are silent.~~ **Struck
2026-09-29 (#537, round 4): after the owner confirms the composition, step 4a and step 4b both execute
without another prompt through their existing allowlisted routes. Review plus the blocking behavioral
regression carry the unguarded route contract under the accepted non-critical pricing. Read "a
confirmation is not an authorisation to place" as the rule it always was and as the only remaining
carrier of it: there is no second control to be independent of.**

## Step 4 — produce the iteration, then admit the items, in that order

**This step is where the rite's PRODUCT is made** (see *the iteration is this rite's product* above),
so the order below is not a sequencing preference — 4a is the deliverable and 4b is what fills it.

~~**The order is load-bearing because there is a CREATE route BUILT and no UPDATE route BUILT.**~~
**Since 2026-09-29 (#537), read, create, description update and close routes are all built.** ~~The
update was described here as compare-and-swap.~~ **Corrected 2026-09-29 (#537, repair round): it is
check-then-write because this endpoint cannot make PATCH conditional.** Create-before-admit remains the ordinary sequence because creation produces the object that
the admissions name, not because a later update is impossible.

**Read *built* literally, because the convenient reading of this is false.** It is not that the harness
*cannot* amend a milestone description — 5f denies the *convenient* spelling of a raw-API write and not
the *available* one, and this rite already depends on the available one for CREATE. Probed against the
head guard, one payload per line:

```
[ORCH]         gh api -X PATCH repos/o/r/milestones/2 -f description=x  -> deny (5f)
[ORCH]         bash scripts/milestone-update.sh 2 --repo o/r …          -> NO decision from any layer
[scrum-master] bash scripts/milestone-update.sh 2 --repo o/r …          -> NO decision from any layer
```

~~**PATCH is blocked in the same spelling POST is blocked in, and reachable in the same spelling POST
is reachable in.** So the correct statement is: **no update route is built. The same hole is open, and
anyone may write one.** What the CREATE-then-ADMIT order actually rests on is that no such script
exists today — a fact about this tree, re-checkable with `ls scripts/`, not a property of any control.~~
**Struck 2026-09-29 (#537): the update route is built. ~~It performs an exact compare-and-swap against
the prior description supplied by file, prints that prior description, and refuses a stale write.~~**
**Corrected 2026-09-29 (#537, repair round): it compares the file with a GET result, refuses when that
read is already stale, prints it, then performs an unconditional PATCH. It cannot see a write between
the GET and PATCH.**

~~**The invitation is guarded PRE-EMPTIVELY. Rule 11 now matches
`milestone-[a-z0-9-]*.sh`.**~~ **Struck 2026-09-29 (#537): rule 11 was deleted on 2026-09-04, so this
present-tense claim was false in the permissive direction.** The Python routes are not guarded; they
are reviewed capabilities reachable without a prompt by every persona holding Bash.

**If NOTHING was admitted, 4a does not run and the rite has still finished.** Step 3's activation
permits *defer*, *drop* and *stop*, so the owner ruling everything out — or stopping at the first
activation — is a legitimate outcome, not a failure — and **an empty composition creates no milestone**, because a milestone with no items is an
object nothing reads. **That is the one branch where "a planning that ends without an iteration object
has produced nothing" does not apply**, and it is named here so a legitimate outcome cannot read as a
violated completion condition. Say it in the artifact — *nothing admitted, no iteration created, and
here is the pool he ruled out* — and stop; the rulings are the product of that run.

**4a · create the iteration, once per repository that has admitted items. The ordered body goes to a
FILE first — `Write` it to the session scratchpad — and the file's PATH is what the command carries.**
~~`mhw milestone create "<iteration>" --repo <owner>/<repo> --description-file <path>`~~ *(struck
2026-11-24, mhw#593: `mhw milestone` left the CLI; the rite calls `gh api` itself, ADR-0048 of mhw)*.
**List first, and stop on a duplicate title:**

```
gh api repos/<owner>/<repo>/milestones -X GET -f state=all -f per_page=100 --paginate --jq '.[].title'
gh api repos/<owner>/<repo>/milestones -X POST -f title=<iteration> -F description=@<path>
```

**Spell every milestone call this way: the endpoint first, the method after it.** That is the spelling
the workstation's `gh api` rule set pre-authorises on Claude Code and Kiro; the same call spelled
method first (`gh api -X POST repos/…`) is denied on Claude Code, because a deny beats an allow,
forbidden on Codex, and asked on Kiro. On Codex no
rule pre-authorises a milestone call (a prefix rule's token is exact, and the repository varies), so
it reaches the approval prompt. `-F description=@<path>` makes `gh` read the file, so the body never
travels as a shell argument. **Read the title list before the create, and if `<iteration>` is already
there, do not create a second one: stop and say so.** The create prints the new milestone as JSON;
its `number` is what a later read, update or close uses (4b admits by title).

**The ordered body NEVER travels as a shell argument, and this is a production rule rather than a style
one.** `/shell`'s `--body-file` rule has no per-case exception, and this flag is exactly that class.
Three things make it sharper here than the general shape:

- **A double-quoted argument is INTERPRETED, not merely mangled.** Measured, one call, the argument
  quoted exactly as this step wrote it before this round — and re-run against the file route with the
  identical payload:

  ```
  inline:      "order: 1. #383 `id -u` end · 2. #378 $HOME end"
    -> order: 1. #383 501 end · 2. #378 /Users/... end       # id -u RAN; $HOME expanded
  file route:  description="$(cat -- <path>)"
    -> 1. #383 `id -u` end · 2. #378 $HOME end                # bytes, verbatim
  ```

- **The text is not trusted.** Both repositories are public (`gh repo view --json isPrivate` → `false`,
  twice), so the Issue titles step 1 reads and step 3 composes are attacker-supplied strings, and step
  4a is where they would have been composed into that argument.
- ~~**The corruption is unrecoverable from here.**~~ **Struck 2026-09-29 (#537).** ~~The compare-and-swap
  update route can repair it without losing a concurrent edit~~ **struck 2026-09-29 (#537, repair
  round): the update can repair it, but may overwrite an edit concurrent with its GET/PATCH interval**;
  file-only input remains the safe default.

~~**The inline `--description <text>` form is REMOVED from the route, not left beside the file route.**
Measured at head: `mhw milestone create "probe" --description "x"` → `unrecognized argument:
--description`, exit 2 (mhw#475; its suite holds it).~~ *(Struck 2026-11-24, mhw#593: with the command
gone, nothing refuses `-f description=<text>`; that the body goes only through `-F description=@<path>`
is now an instruction.)* Keeping both spellings in use is how a later caller picks the convenient one,
which is the whole reason `/shell`'s rule is written without exceptions.

~~**This still PROMPTS because `scripts/` matches no allow entry.**~~ **Struck 2026-09-29 (#537): the
route uses the ~~already-allowlisted~~ `python3` interpreter ~~and runs without a prompt~~.** **Struck
2026-11-02 (mhw#242): the workstation allow list does not grant `python3` as an interpreter, so whether
this prompts is another settings layer's answer.** ~~The script fails
loudly if listing existing milestones fails, refuses a duplicate title and prints structured JSON.~~
*(Struck 2026-11-24, mhw#593: there is no script; the duplicate-title refusal is the list-first step
above, an instruction.)*

~~**It works because a hole is open, and this rite repeats that rather than relying on the script's own
header to say it.** Neither the settings matcher nor `permission-guard.sh` looks inside a script, which
is the same blindness that makes `python3 -c "…gh api -X POST…"` reach the write API.~~ *(Struck
2026-11-24, mhw#593: the hole the route used is gone with the route; the call is a plain `gh api` that
the permission layer sees, under the rule set the owner chose, ADR-0048 of mhw.)* **No document here
may claim the raw-API route is closed**: a write spelled endpoint first to any other endpoint is asked,
not denied, and under Claude Code's auto mode an ask is its classifier's decision, not a person's.

**Where the milestone already exists**, read it by number, write the proposed ordered body to a
scratchpad file, then update it under the **expect-before-update guard** (it was `--expect-file` of the
deleted `mhw milestone update`; it is now an instruction, and nothing compares the two texts for you):

```
gh api repos/<owner>/<repo>/milestones/<number> --jq .description
gh api repos/<owner>/<repo>/milestones/<number> -X PATCH -F description=@<new-path>
```

**Drop the footer before you write** (mhw#716): a Claude Code cloud session's `gh` appends
`---` and `_Generated by [Claude Code](https://claude.ai/code)_` to every body it writes, so the
description you read may end with that pair. Leave it out of the proposed body; `gh` adds one back at
the end on the write. Keep the expected prior text as read, footer included, for the comparison below.

1. **Keep the description you composed against.** The first read, when you started composing, is the
   expected prior text; keep it, word for word, in its own scratchpad file.
2. **Read it again immediately before the PATCH and compare.** If the description now differs from the
   expected prior text in any way, **do not update**: someone changed it while you composed. Stop, show
   both texts, and recompose against the new one.
3. **Say the prior text in your report** once the PATCH returns, as the old command printed it.

~~The update prints the prior description and refuses if `--expect-file` no longer matches, so a
concurrent planning cannot be overwritten silently.~~ **Struck 2026-09-29 (#537, repair round): it
refuses only when the GET already differs from `--expect-file`. GitHub's milestone PATCH has no
documented conditional-write support, so a change after the GET can still be overwritten silently.
Treat `--expect-file` as a best-effort preflight, never as a lock or CAS.** The same holds of the guard
above: a write landing between the second read and the PATCH is overwritten.

**If 4a fails after the human has approved it, STOP. Do not enter 4b.** `gh api` exits non-zero on an
unresolvable repository, a refused request and every other failure; the create prints the new
milestone as JSON on success. **If that JSON is not printed, there is no milestone**, and
4b would then issue N `gh issue edit --milestone` calls against a title that does not exist: N more
prompts, N failures, and a half-executed planning whose artifact says a composition landed. Record the
failure in step 5 and hand it back.

**4b · admit each item, one call per item:**

```
gh issue edit <n> --repo <owner>/<repo> --milestone "<iteration>"
```

~~**Each one prompts under rule 10, and each prompt is his verification of that admission.** N items is N
prompts, which is the cost #365 priced and accepted: planning is owner-present by construction, so there
is no path where this prompt fires at a moment he is absent.~~

**STRUCK 2026-09-04 (#383): rule 10 is deleted and `gh issue edit` is allowlisted, so NONE of these
prompt. N items is N silent writes.** The cost #365 priced has been replaced by its inverse: instead of
N interruptions at a moment he is present, there are zero interruptions whether he is present or not.
**His verification of each admission is now the confirmation in step 3 and nothing else** — one answer
covering N writes, given before any of them happen, rather than N answers given as each one does.
Whether that is acceptable is his call and he made it; what must not happen is a reader believing the
per-item verification still occurs.

**An iteration is TWO milestone objects paired by nothing but their title.** Type it identically in both
repositories or the iteration silently becomes two, each derivation succeeding and each reporting a
healthy pool. Nothing detects this.

## Step 5 — the artifact, and what it is standing in for

**The orchestrator writes `docs/planning/<iteration>.md`** on a branch, and ~~**it is the only durable
record that this rite ran**~~ **it is the rite's report**; the line step 5a writes into the new
milestone, linking it, is what session check 3 reads as the run *(struck 2026-12-05, mhw#598)* — no
`docs/selection/` file is written, per step 2.

**This rite costs a branch, a PR and a gate pass**, exactly as `/sprint-retrospective` says of itself.
That is correct rather than regrettable — it is a `loop` diff and it is reviewed like one. Two things
follow that the retrospective does not have to face, and they are stated rather than inherited:

- **The branch does not exist when the rite starts.** Planning precedes work by construction, so the
  branch is cut *for the artifact*, not found.
- **The tracker writes in step 4 are LIVE and the artifact is not.** If the PR carrying this file is
  rejected, the milestone and the N admissions stand and the ~~only~~ record that the rite ran does not
  *(struck 2026-12-05, mhw#598: step 5a's milestone line stands with the milestone, and its link then
  names a commit on a branch that never merged)*.
  **So write and commit the pool, the ranking, the proposed composition and the activation log BEFORE
  step 4 runs**, and append the confirmed composition, the pendency and the failures after. That does not make the writes reversible — nothing
  here does; `--remove-milestone` is the corrective act and it is the owner's — it makes them
  *recorded* even in the branch that never merges.

The shape:

```
# <iteration> — planning

commit: <the SHA of the repo state the pool was assembled from>
assembled: <YYYY-MM-DD>  ·  repositories: <both, named>

## The pool as assembled
eligible: <n> · awaiting the owner: <n> · content (not drained): <n>
proposals read from docs/retrospective/<previous>/: <n findings across <n> files>
funnel candidates open in docs/funnel-review/: <n> — each ruled in the activation log below (where the project carries a content lane)

## The ranking as returned
<product-lead's ranked list, verbatim, and its process findings>

## The composition as proposed — every item in the pool, in or out, with WHY
| # | item | in/out | the predicate or ratified rule that decided it, or `tiebreak only` |

## The activation log
<activation 1: what was put to him, in the form it was put · his answer · activation 2 if there was
one, and the bound is two — see step 3c>

## The composition as confirmed
<the ordered body, as written into the milestone description — or the reason it could not be>

## Worklog snapshot
<the path to docs/planning/<iteration>.worklog.json; explicit repository/milestone numbers,
counting units, commitment estimates and their provenance, timezone, and known or null boundaries>

## Estimation pendency this leaves
<the admitted items carrying no sp:N — see step 6>

## What could not be assembled
<what the queries could not see, said as a bound on everything above>
```

**This is NOT the iteration Issue `/workflow` specifies, and it must not be read as one.**
That section specifies *"one Issue per iteration, opened by the owner at planning, whose body is the
ordered list of the items admitted"*, and it was never built; the same file already calls the milestone
description a **weak home** for the order. This file is a third home, and it is better than the milestone
description in exactly one way — it is versioned, diffable and goes through the gate — and worse in one
way: nothing else in the loop reads it either. **The specified object is still owed.**

**The adjacent `.worklog.json` is a different artifact and is machine-readable by design (#499).**
Write it only after the whole composition is confirmed. Its stable sprint key maps the explicit
repository/milestone numbers and counted Issues; matching milestone titles is insufficient. Preserve
the commitment estimate and provenance. A boundary the owner did not set is `null`, never inferred
from the first implementation timestamp or a milestone date. This artifact activates no observer:
the acting contexts still prepare explicit events, ~~and `mhw worklog` (until mhw#476 `method/scripts/worklog.py`) only reads retained files~~
with the `worklog` skill. *(Struck at mhw#594: `mhw worklog` left the CLI, and with it the only reader
of this file. Nothing computes a sprint report from it now; whether one is owed belongs to the reusable
workflow, mhw#592.)*

### Step 5a — record the run in the new iteration's milestone (mhw#598)

**When the rite has finished, once `docs/planning/<iteration>.md` is committed and pushed, record the run in the iteration created in step 4a's milestone description.**
This line is what proves the rite ran (owner, 2026-11-23: «Seção no milestone»), and session check 3 of
`workflow` reads it. The section is `## Rites ran`, one line per rite,
`- sprint-planning <YYYY-MM-DD> <report link>`; a second run for the same iteration replaces this rite's line.
Planning writes into the milestone it created, which it can only do after step 4a; if 4a failed,
there is no milestone and no line, and step 4a's failure is already the report.
Use today's UTC date and a link to the report at its commit
(`https://github.com/<owner>/<repo>/blob/<commit>/<path>`), so the link survives the branch. Compose
the new description from the current one:

```
# rite-record: sprint-planning
gh api repos/<owner>/<repo>/milestones/<number> | jq -rs --arg rite sprint-planning --arg date <date> --arg link <report-link> '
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

## Step 6 — report the pendency the drain will refuse on, and do not resolve it

`/autonomy`'s **preflight** refuses to enter while any item in the active iteration lacks `sp:N`, or
lacks `ready` on the `loop` lane. This rite admits items and produces no estimates, so **the composition
it leaves will ordinarily refuse the first drain**.

**That preflight is the command's own self-check and is NOT `hooks/scripts/preflight.sh`.** The names
collide and nothing but this sentence separates them. The hook is #342's dependency door-check;
measured, `grep -cE 'sp:|milestone|iteration' hooks/scripts/preflight.sh` returns **0**, so it has no
opinion about estimates, iterations or this rite. **The estimate preflight is prose in
`commands/autonomy.md` executed by the session**, which means the word *refuses* here describes a rule
someone follows, not a hook that fires.

**That is correct rather than a defect, and naming it is the whole obligation here.** The rite closes by
listing the admitted items carrying no `sp:N` — one line each, no dispatches — so the estimation pass is
a known next act instead of a surprise at the drain's door.

## What this rite does NOT do

- ~~**It does not place work.** He rules; the prompt is his answer.~~ **Struck 2026-09-29 (#537): the
  owner confirms the composition once; the main session then creates or updates the milestone and
  applies each admission without another prompt.**
- **It does not decide what an iteration should contain — it PROPOSES what an iteration should
  contain, and the distinction is the whole of #393.** It assembles, ranks, composes against rules that
  are already ratified, and asks once. **A composition nobody confirmed is not an iteration**: the
  ~~milestone and every admission still go through his prompt~~ **milestone writes execute only after
  that confirmation**, and *stop* at the activation ends the rite
  with nothing placed.
- **It does not estimate.** Step 6.
- **It does not open work of its own.** A proposal becomes an Issue only on his ruling, and never a
  finding of this rite's own — *Review does not open work* applies to a rite exactly as it applies to a
  review.
- ~~**It does not close an iteration.** No command available to this loop can read whether a milestone
  is open or closed; closing is a click in a browser.~~ **Struck 2026-09-29 (#537).** Read state with
  ~~`mhw milestone read`~~ `gh api repos/<owner>/<repo>/milestones/<number>` (its `state`,
  `open_issues` and `closed_issues`); after the closing rites, close it ~~with `mhw milestone close`~~
  only when that read says `open`, with `gh api repos/<owner>/<repo>/milestones/<number> -X PATCH -f
  state=closed` (mhw#593). Neither act is handed to the owner.
- **It does not judge the work.** Whether a slice is correct is `quality-assurance`'s, whether an order
  serves the owner's objective is `product-lead`'s.

## What nothing enforces, said before any green is read

- **Nothing fires this rite**, and no hook can. See *The trigger*.
- **Nothing observes that it ran, or that it ran correctly.** A planning skipped, a planning run over a
  mistyped iteration title, and a planning that composed three items out of thirty are
  indistinguishable from the tracker.
- **Nothing observes that ~~`scrum-master`~~ `product-lead` (#699) was dispatched for the ranking.** `dispatch-metrics-stop.sh` reads an Issue
  number out of the branch name, and a planning branch need not carry one; ~~the profile holds no tools,
  so it leaves no other trace~~ its reads since #437 leave no trace in the tracker either.
- **Nothing observes the ONE-ACTIVATION rule or the two-activation bound.** Both are disciplines,
  checkable by reading the artifact's activation log and by nothing else — and the log is written by
  the same context that would have broken the bound. **A rite that walked him through fifteen items
  and then wrote `activation 1` in its own artifact would be green everywhere**, which is the honest
  statement of what #393 did and did not close: it fixed the instruction, and there is no layer that
  could hold it. A `PreToolUse` hook sees a command string and this act is a message to a human; no
  hook in this harness observes a turn at all.
- **`hooks/scripts/inventory-counts.test.sh` asserts this file's rules are WRITTEN.** It cannot assert
  that a session obeyed any of them, and no arm anywhere claims otherwise.

## What this rite cannot see

- **An item in a repository nobody enumerated.** The assembly is per repository and the list of
  repositories is supplied, not derived — a third tree would be invisible and nothing would say so.
- **A milestone that already exists under a near-miss title.** `sprint-01` against `sprint-1` is two
  iterations that each read healthy, and the create route only refuses an exact duplicate **within one
  repository**.
- **Whether the pool it was handed is the pool that exists.** ~~`scrum-master` is shown a pool and cannot
  query one, so a truncated assembly produces a confident ranking of the wrong set.~~ **Struck
  2026-12-05 (#437): it queries the pool itself now (`product-lead` since #699), so a hand-made truncation no longer reaches it.** A
  query of its own without `--limit 200`, or over a repository nobody named, still ranks the wrong set
  confidently; its record names the queries it ran so that can be checked.
- **AN ITEM CARRIED OVER FROM THE PREVIOUS ITERATION.** Step 1 assembles `milestone == null`, so an open
  item still carrying the last iteration's milestone is **invisible to this rite entirely** — not
  presented, not ruled on, and silently still in a closed iteration's contents. **The class is
  REACHABLE, and its population is a moving number — run the predicate, do not read a count here:**
  `gh issue list --repo <owner>/<repo> --state open --limit 200 --json number,milestone --jq '[.[]|select(.milestone!=null)|.number]'`
  over both repositories. It is populated whenever an iteration does not fully drain, which is the
  ordinary case planning exists for. **The corrective act exists and is his:**
  `gh issue edit <n> --remove-milestone`, which rule 10 deliberately did not match precisely because
  taking an item back out is what the loop wants to be easy — **and that asymmetry is what retired rule
  10 at #383: an act undone by one command is reparable, and the audit's criterion is irreparable.** **The rite does not do it and does not
  surface it**, and closing that is its own slice — it needs a second assembly pass over milestoned
  open items, and a rule for which iteration they return to.
- **AN ISSUE CARRYING NO ROUTING LABEL.** Step 1's three classes are keyed on `product`, `loop` and
  `content`, so an Issue with none of them matches nothing, appears in no class, and is dropped without
  a word. **The class is REACHABLE and has already been populated — run the predicate rather than
  reading a count here:**

  ```
  gh issue list --repo <owner>/<repo> --state open --limit 200 --json number,labels \
    --jq '[.[]|select((.labels|map(.name)|index("product")|not)
                  and (.labels|map(.name)|index("loop")|not)
                  and (.labels|map(.name)|index("content")|not))|.number]'
  ```

  **A vacuity assertion is the wrong SHAPE for this claim, and that is the finding rather than the
  number.** An earlier draft published *"vacuous today — the negation of that predicate returns `[]` in
  both repositories"*, and it was already false when it shipped: an Issue filed at 16:11:32Z on
  2026-09-01 carried only `reader-facing`, so the predicate returned one member **before** the head
  that published the emptiness was pushed — and the command printed beside the claim is what showed it.
  **One forgotten label falsifies a vacuity claim**, which makes such a claim a promise that the world
  will stay still. What is stable is the property: **an Issue with no routing label matches no class
  here and is dropped without a word**, and the predicate above is how anyone reads who is in that
  state now.

## What was never elicited — the questions, left as questions (#393)

**This rite was authored without the elicitation step this repository's own process mandates** —
*scaffold, elicit the owner's layer, iterate* — which governs `commands/` as much as `skills/`. The
owner's diagnosis, verbatim: *«voce saiu desenhando ritos sem me entrevistar como gostaria de trabalhar
no scrum movido pelo loop»*. The fifteen-turn walk was a consequence of that, not the whole of it.

**These are open questions, not deferred work, and none of them is answered by inference.** Where a
premise is missing, the honest act is to name the question rather than invent the answer — which is the
same discipline the rest of this file applies to a count.

1. ~~**Do rules 10 and 11 still prompt for the right reason?** Under the trade-off rule, **placement and
   creation trade nothing once the composition is confirmed** — the composition made the call and these
   two acts execute it. **Both rules stay exactly as they are: they are the #365 floor and this slice
   changes neither.** But the prompt at 4a is now justified by *the floor requires a human
   verification*, not by *this is a decision he is taking* — and N admissions is N prompts on a
   composition he has already confirmed once. **Whether that is the right shape is his call**, and it
   is the tension this rite most wants him to look at.~~

   **ANSWERED 2026-09-04 (#383) — and it is recorded as an answer rather than struck, because a struck
   question and an answered one read differently to the next person and only one of them closes.** The
   owner ruled on the premise: *«mexer em milestones nao é um risco crucial a iniciativa»*. Rules 10 and
   11 were deleted in that slice, so the shape he was being asked about no longer exists — **N
   admissions is now zero prompts, not N.** ~~What survives is the *creation* prompt at 4a, and its
   source is not a rule: `scripts/` matches no `allow` entry in either settings layer, which is an
   absence rather than a control.~~ **Struck 2026-09-29 (#537): the route now runs through the
   ~~already-allowlisted~~ `python3` interpreter ~~, so creation also executes without a prompt~~
   (struck 2026-11-02, mhw#242: the workstation allow list does not grant `python3` as an interpreter,
   so whether creation prompts is another settings layer's answer). No guard
   inspects it and none is required under the owner's non-critical pricing; review and the blocking
   route regression carry it. The question is closed.**
2. **What is the right size of an iteration?** Nothing anywhere bounds how many items may be admitted,
   and this rite composes without a target. An over-filled iteration reproduces the unbounded drain
   inside one milestone — `/workflow` names that residual and proposes no mechanism.
3. **What should the activation actually contain?** The four options and the tweet bound are his rule;
   the specific four in step 3b are this file's reading of it and were never put to him.
4. **Is two the right activation bound?** It is a number chosen because the bound had to be a number.
   He has not ruled on it, and the artifact's activation log is the only place it is visible.

**None of these blocks the rite.** They are named here so that the next person to change this file
knows which of its rules are ratified and which are a build's best reading.
