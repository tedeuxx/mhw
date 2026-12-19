---
name: "autonomy"
description: "Hand the wheel to the loop or take it back, or read where the sprint stands — `on` drains the ready pool the loop mode selects, end to end, without asking on in-pattern work, `off` finishes in-flight slices, starts nothing new and posts a closing summary, `status` prints the active iteration's items by state and points delivered against committed (in `scrum`; in `kanban` it says there is no committed figure), every figure with the command that produced it, and writes nothing. Use when the owner says to work the backlog or keep going, when several ready issues are queued, when in-pattern work keeps stalling for permission, when he wants the wheel back, or when he asks for the sprint status. Not for capturing a new request (see new-issue), and not for what is left against the session's objective (see what-else)."
purpose: "put both directions of the autonomy decision, and a read-only status of the active sprint, behind one canonical command whose first token names the mode, so the mode cannot be entered by accident and an unresolved token fails loudly instead of guessing"
example: "/autonomy on"
argument-hint: "on [repo] | off [repo] | status [repo] | (no argument prints help and does nothing)"
---

> **Read this first: hooks named below are the plugin mirror's, not controls you have (#61).** The
> source of this text is the `method/` directory of `tedeuxx/mhw`; `tedeuxx/tadeumendonca-skills` is
> its plugin-form mirror, a harness plugin that carries as much of what mhw maintains as it can
> (the workstation repository's ADR-0061). Where it names a plugin hook, guard rule or test
> (`hooks/…`, `permission-guard.sh` and its numbered rules, `mcp-guard.sh`, `inventory-counts.test.sh`
> and the like), it describes that plugin; **none of those runs in this method**. (If the plugin is
> still enabled beside this method, its hooks do run, and they refuse these bare-named agents' posting,
> merging and filing; that is why installing this method was opt-in until the cutover, which went through #130.) Read any rule they
> held as an **instruction you follow**. What is still mechanical, where the workstation installed it:
> the **deny floor** (native deny rules by command prefix — force-push, `git reset --hard`, recursive `rm`, `git clean -f`,
> the `gh pr merge --squash`/`-s` prefixes, secret writes, `gh api` write methods spelled before the endpoint (since mhw#593 a user-level rule set, not the floor), `gh repo delete`/`archive`/`rename`, releases and
> package publishing, `terraform apply`/`destroy`, `sudo`), and **each agent's own tool list**, which is
> native in Claude Code and Kiro and an instruction in Codex. The session checks that replaced the
> plugin's reporting hooks are in `agents-configuration`, *Session-start and end-of-turn checks*.

Hand the wheel to the loop, or take it back, or read where the sprint stands.

## The ~~three~~ four modes

Resolve `$ARGUMENTS` to exactly one row. **The first token is the mode. Nothing else is.**

| mode | what it does | ends with |
|---|---|---|
| `on` | drains the entry snapshot of the pool **the loop mode selects**, ~~one slice at a time~~ one issue per worktree with the review gate serial (struck 2026-10-19, #216), without asking on in-pattern work | the snapshot exhausted — then the closing ceremonies in `scrum`, and nothing in `kanban` |
| `off` | finishes ~~the in-flight slice~~ every in-flight slice to merge, starts nothing new | the closing summary, as the final message of the turn |
| `status` | prints the active iteration's items by state and points delivered against committed (in `scrum`; in `kanban` it says there is no committed figure), from fresh reads, every figure with the command that produced it (#440) | the screen; it writes nothing and changes no mode |
| *(no argument)* | prints the help below and stops | nothing |

**A `[repo]` may follow the mode**, and defaults to the current repo. The mode is the FIRST token;
`/autonomy <some-repo>` is not a repo argument, it is an unrecognised mode and is refused as one.

**Bare `/autonomy` prints help and does nothing else.** No drain, no wind-down, no implicit effect of
any kind. **It does NOT report the current mode either, and that is a measurement rather than a
preference:** nothing in this repo tracks "the session is in autonomy mode" as state — no flag, no
file, no hook reads it — so there is nothing to report and a bare invocation that answered *"currently
on"* would be inventing its subject. The mode's own *What this does NOT do* section below has said so
since #165; this table is the first place it decides a behaviour.

**An unrecognised first token is refused by name.** Print the table above and stop. Do not guess that
`/autonomy no` meant `off`, and do not fall through to a mode — a mode chosen for the typist is the
failure this dispatch table exists to remove. **`on` is not the default**, because the two modes are
not symmetric in cost: entering the drain by accident spends the queue, leaving it by accident spends
one turn.

~~**The set is closed at two.** `status` was considered and refused for the reason above — there is no
readable state to report. Adding a third mode is a change to this table, deliberately, so the dispatch
fails loudly rather than growing an open-ended guess.~~ **Struck 2026-12-05 (#440, the owner's
decision to build `/autonomy status`: PRD *blueprint import concepts*, section 3.5, his answer «in»).**
The refusal was right about its own subject, and that subject has not changed: the `status` it refused
would have reported **whether autonomy is on**, and nothing records that, so bare `/autonomy` still
reports no mode (the paragraph above stands). **The `status` that enters reports a different object,
the active iteration, and that object is readable**: its items, their labels and their pull requests
are in the tracker, and its branches are in git. It answers the question the owner asked on
2026-11-07, when the sprint table was assembled by hand. It writes nothing, so entering it by accident
costs one screen. Adding a further mode is still a change to this table, deliberately, so the dispatch
fails loudly rather than growing an open-ended guess.

**Both modes were separate typed commands until #368** — `/autonomy-on` and `/autonomy-off`. **Both
identifiers are gone and typing either now returns `Unknown command:`**, which is the correct loud
failure this repository's flat namespace already buys. The precedent is `/blueprint`, which became a
three-mode canonical command at #358 and whose two properties are inherited here on purpose rather than
re-derived: the help form does nothing at all, and a typo is refused by name.

---

# Mode: `on`

Drain the product backlog of the repo named after the mode (default: the current repo), ~~one slice at a
time~~ one issue per worktree with the review gate serial (struck 2026-10-19, #216), through the full
dev-loop, without asking permission for anything in-pattern.

**Done means: the drain's ENTRY SNAPSHOT of the active iteration's pool is exhausted** (#326, amended
#338 — the iteration's pool grows while it drains, so the snapshot is what terminates and the iteration is
not). See *Stop when* below for why the three
earlier answers — *"the backlog is empty"*, *"nothing is left that can be advanced without the owner"*,
and ~~*"no open issue outranks the cost of the session continuing"*~~ — were each wrong, and wrong in
different directions. **The third was not wrong about the whole `ready` queue**, which is what it was
written against; it stopped being the drain's condition when the drain stopped working that queue, and it
survives as the question **planning** asks.

## The queue

### FIRST: read the LOOP MODE from its record — never infer it from what a query returns (#406)

**The loop mode is `scrum` or `kanban`, it lives in `docs/loop-mode.md`, and it is READ before the pool
predicate rather than after it.** The record, its history and the per-mode predicates in full are that
file; the contract that governs what a mode may vary is the `orchestration` skill's *The loop-mode
contract* section (it moved there from each project's root brief, #176). Read the value with one
command:

```
grep -m1 '^loop-mode: ' docs/loop-mode.md
```

**Run it in ~~BOTH repositories~~ every repository the record's `loop-mode-repos:` line names.** *Scoped
2026-11-20 (#522): read `grep -m1 '^loop-mode-repos: ' docs/loop-mode.md` first; a record naming only
its own repository is drained alone and never stops on a repository outside that set, and a missing or
empty line is refused by name.* A mode is a workspace property and this record is a repository object,
so the two copies can disagree in silence — **stop on a disagreement and say which repository says
what.** This drain already reads both trees; nothing else in the harness does, which is why the
comparison is here and not in a hook.

**An unrecognised or missing value is refused BY NAME.** Do not default to `scrum` because it is the
older mode and do not default to `kanban` because it is what the queue happens to look like. A mode
selects a predicate; a session that cannot resolve one has no scope, and draining an unscoped queue is
worse than refusing.

**And nothing may infer the mode from the pool.** Measured at head, in both repositories: the
active-iteration derivation prints **nothing and exits 0** when no eligible item carries a milestone, so
*"`kanban`, correctly no container"* and *"`scrum`, milestones dropped"* are byte-identical results with
opposite correct behaviours. `echo '[]' | jq 'min'` returns `null`, exit 0. **This is the only place in
this design where a wrong guess is silent**, which is why the read is a numbered step rather than a
note.

**`on`/`off` above are THIS COMMAND's modes and are a different enum.** They decide who holds the wheel
for one session; `scrum`/`kanban` decides how work flows and persists in a tracked file. Nothing records
whether autonomy is on; the loop mode is recorded. Do not conflate the two.

### THEN: the pool, which is the one thing the mode selects here

Open issues labelled **(`product` OR `loop`)** **and `ready`** — **and carrying the ACTIVE ITERATION'S
milestone** (#326) **in `scrum` mode only**. **The `ready` limb does not vary by mode** (owner ruling
2026-09-09, *«Mantém o `sp:N` nos dois modos»* — the readiness bar is identical on both sides), and the
milestone limb does: in `kanban` the container is a **period label** rather than a batch commitment, so
it is carried by items and is **not consulted by the predicate**. The owner's words are the ruler —
*«nao ter os ritos do agil e enforcement de iteracao no github issues quando trabalhando em modo
kanban»* — and a predicate limb is enforcement. **Both predicates are published in full in
`docs/loop-mode.md`**; do not derive one from the other by describing an edit to it.

If the repo has no such label, say so and stop
rather than draining every open issue — a command that silently redefines its own scope is worse than
one that refuses.

**The active iteration is derived from the pool, never from a date, and the milestone name is never
typed.** The canonical wording, the predicate, and the measurement behind the tracker object are
`/agents-configuration`'s *The iteration is the unit of work* — read them there rather than trusting a
restatement here. What this command owes on top of that is one line of its own:

> **Report the count of `ready` items carrying NO milestone, at session open.**

~~from the same query~~ — **struck 2026-08-30 (#365): those three words made this line unrunnable, and
it is a falsifier that FAILS OPEN, which is the worst shape a check can have.** "The same query" is the
pool predicate, whose first filter is `select(.milestone!=null)`; items with no milestone are excluded
from it by construction, so a reader following the sentence literally gets an empty result and reads it
as *nothing to worry about*. The predicate is its own, and it is published here rather than described:

```
gh issue list --repo <owner>/<repo> --state open --limit 200 --json number,labels,milestone \
  --jq '[.[]|select(.milestone==null)
          |select(.labels|map(.name)|index("ready"))
          |.number]|length'
```

**Run it in ~~BOTH repositories~~ every repository `loop-mode-repos` names (#522).** This command takes one repo, and the iteration does not — the drain
pool reads both trees, and a session opened in one never counts the other's unassigned items.

**Since #365 this count is a BACKLOG SIZE, not a defect signal, and reading it the old way would be
worse than not reading it.** Nothing is admitted to a running iteration automatically any more, so every
newly-filed item is in this count by construction. *(Amended 2026-12-06, #532: the owner may also admit
a newly-filed item through `/new-issue`'s admission picker. That is his answer, never a default, and an
item he admits leaves this count.)* A non-zero result is the normal state between
plannings; what it tells the owner is how much is waiting to be composed, not that a rule was broken.

**Run the POOL predicate ONCE, at entry, and hold the issue numbers it returned — that set is the drain's
terminal set** (#338). The iteration itself keeps growing while the drain runs; the snapshot does not. See
*The pool grows while it drains* under *Stop when* for why, and for what a second invocation does.
**#365 narrows what makes the pool grow and does not remove it** — the owner still admits items at
planning and, since #532, through the admission picker, `blocked` still clears, `ready` still lands mid-drain — so the snapshot stands unchanged.

Before #326, `ready` was sufficient to be worked. After it, `ready` is necessary and not sufficient — so
**every `ready` item with no milestone silently stops being worked**, and the only thing standing between
that and a queue going quietly dark is that somebody counted it. It is one extra filter on a query the
session already runs, and it is a precondition of this scoping rather than a nicety.

**`ready` means the description is closed by whoever closes it on that lane — and on `loop` it is the
owner's decision, applied by the main session once aligned with him** (~~"owner's transition alone"~~,
struck 2026-09-25, owner ruling 2026-09-25 on #512; ~~"the leads closed the description"~~, struck 2026-08-25 (#329): that was
true of `product` and of no other lane, in the file the loop executes). The canonical wording is
`/agents-configuration`'s `filed → **description closed**` and `filed → **ready**` rows — `product`
closes through both leads, `content` through `product-lead` alone, `loop` through `agents-lead` alone
with ~~the owner applying the label~~ the owner deciding `ready` and the main session applying it. The generic bar
a description must clear to earn that label is `/definition-of-ready`. An Issue
without it is in the tracker but not executable, and the right move is to say so and run the intake pass
— not to build it and discover the missing requirement at the gate.

~~**This command currently REFUSES to run on the harness repo.**~~ **It did until 2026-08-02, and the
fix landed in the same slice that found it.** The first run of the state-model assessment
(`/agents-configuration`) turned up that `tadeumendonca-skills` had no `product` label at all —
it carried a separate 24-label taxonomy that was almost entirely unused — so the repo whose whole
purpose is the loop could not be drained by the command that drains loops. Its backlog got worked by
someone reading and judging, which is the failure the `ready` state exists to remove.

The owner reconciled both repos to one vocabulary (`/agents-configuration`, *One vocabulary across every
repo*), so **this command now runs on either repo.** Kept as a correction rather than deleted, because
the gap is the evidence for why the assessment is a standing rule.

**In `kanban` mode there is no order to state, and that is not a licence to invent one either (#406).**
The ordering act is absent — nothing ranks and nothing estimates — so the order is **FIFO within the
`loop`/`product` partition**: `loop` in arrival order, then `product` in arrival order. That is the
owner's ruling that loop-first survives in both modes, plus the filing-order tiebreak
`skills/sprint-planning/SKILL.md` already defines and labels as arrival order rather than a ranking, so
**`kanban`'s entire ordering rule is a rule this repository already carries**. The predicate that
returns it, ordered, is published in full in `docs/loop-mode.md`. **The paragraphs below are `scrum`'s
answer to the same question** — a ranked body composed at planning — and they are unchanged there.

**Do not invent an order.** `product-lead` owns sequencing ~~(ADR-0002 amendment #5)~~ — **struck
2026-08-28 (#339): that citation is wrong.** Amendment #5's own header reads *"`product-manager` gets a
trigger, and the reviewer's output gets a budget"*; sequencing ownership is not what it decided. Per
`documentation-standard`'s *cite the clause, not the line*, the live wording is
`/agents-configuration`'s *Opening a session — decisions before work*: **"Starting a slice that is not
the top of the stated order requires `product-lead` to have returned a new order, or the session records
that the order is unchanged."** Invoke it at session start; do not substitute a heuristic here.

~~**The Issue's own proposed fix pointed somewhere else and was also wrong**: it proposed citing
`agents/product-lead.md`, and `grep -rn "stated order" agents/ skills/ commands/` returns that file
only at a different clause.~~ **Struck the same day it was written — the assertion was FALSE, and how
it was reached matters more than that it was wrong.** `agents/product-lead.md` **does** carry the
clause, under *What you own — the ordering half*: **"Starting work that is not the top of the stated
order requires you to have returned a new order, or the session to record that the order is
unchanged."** So **both** surfaces carry it, and the Issue's proposal was sound.

**The cause is the finding: the clause WRAPS a line.** One line ends `…the top of the stated`, the next
begins `order requires you…`. A line-oriented `grep` cannot match a phrase spanning two lines, so it
returned nothing — **and a null result was read as an absence.** Use a falsifier that survives the
wrap:

```
grep -rn -A1 "top of the stated" agents/product-lead.md
```

**The multiline shape is the reusable half, not the correction.** A passage arguing *cite the clause,
not the line* had, as its own evidence, a line-based grep that missed a clause **because of a line**.
The routing above is unaffected — amendment #5 genuinely does not decide sequencing ownership, and that
citation stays retired.

**What `product-lead` does NOT order: the `loop` block.** The owner's standing rule fixes it ahead of
every `product` item at planning time. The canonical wording is `/agents-configuration`'s
*Loop before product — a planning-time COMPOSITION rule*, which carries the eligibility escape and
states in its own words that nothing gates it. `product-lead` orders **within** what the owner composed; it does not
compose. In this repo there is no conflict to reconcile at all — `product-lead` is not dispatched on
`loop` intake here (ADR-0002 amendment #14), so the rule fills a vacuum rather than overriding anyone.

**And the `loop` block MAY travel as one branch and one MR** — `/agents-configuration`'s
*The `loop` block MAY be carried as one branch and one MR*. It is a **permission the owner exercises at
planning**, never something this drain composes on its own: read the ordered body, and if it says the
block is one batch, work it as one. **The default is unchanged and per-item.** More than one batch per
iteration is normal — a branch does not cross repositories and the iteration does — so nothing here may
infer *"the loop block is one PR"* from *"the loop block is a batch"*.

The bias it exists to correct, said plainly because it is invisible from inside: **sorting the queue
by what flows without a human is correct for safety and backwards for prioritisation.** It once
produced seventeen closed issues with not one from the owner's product queue.

## Preflight — outstanding HITL work blocks ENTRY (#326)

**Before the drain begins, the outstanding human-in-the-loop work on the active iteration must be zero.**
The owner's rule, in his words:

> *"todas pendencias HITL devem ser zeradas no momento da invocacao do comando"*

**If any exists, the drain does not enter.** It surfaces what is missing — **one thing at a time**, never
as a list — and waits. The canonical form is the `orchestration` skill's *How to ask the owner*
section (#176; it replaces a root-brief block that no longer exists): rule 1 applies to decisions and
owner actions, and remaining asks stay pending for their own later activation rather than moving into
prose.

**The classes, and what queries each:**

| pendency | query |
|---|---|
| a description not closed on its lane | open, in the active iteration, **no `ready`** |
| **an item with no estimate** | open, in the active iteration, **no `sp:` label** |
| a decision pending on the owner | the **`blocked`** label — already queried by the *Reporting* section below |
| an outstanding `APPROVE-PENDING-HUMAN` at the current head | the same artifact `agents-configuration`'s end-of-turn check 6 reads (formerly the plugin's `zombie-loop-detect.sh`) — read it the same way |
| **a sprint admission candidate** (#532) — an Issue filed while the sprint runs, never answered | open, **no milestone**, opened by the repository's owner, filed on or after the day the active sprint's `sprint-planning` line records, not rite output, and no `sprint-admission:` answer for that milestone or a `deferred` one that now carries `ready` and `sp:N`. The query is published once, as the `# sprint-admission: candidates` block of `agents-configuration`'s session-start check 10; run that block. In `kanban` it asks the tracker nothing and returns no candidate |

**The admission class is answered, not resolved by the drain.** Ask `/new-issue`'s admission picker for
each candidate, one per activation, record the answer as that step says, and enter only once the set
is empty. *Keep for the next planning* and *Decide when it is ready* both empty it as surely as *Admit*
does. **When the block exits 4, *not read*** (the active sprint carries no `sprint-planning` line, so
its start is unknown), **report that once as a finding and do not block entry on it**: not read admits
nothing, no answer from the owner can clear it, and refusing on it would stop every drain until a
planning line exists. Any other non-zero exit is a failed read: report it as a failure, never as an
empty set, and do not enter on it. An admitted item joins the active iteration and so becomes subject to the two classes above it:
the drain still refuses until it carries `ready` and `sp:N`.

**The estimate class is the one that is new**, and `/agents-configuration`'s *Estimation* section is where
its vocabulary, its estimator sets per issue type and the median-of-isolated-dispatches rule live. Read
them there; this is the gate, not a second definition.

**And the iteration this preflight reads was composed by `/sprint-planning`, which deliberately produces
no `sp:N`.** So a freshly-composed iteration ordinarily refuses the first drain on the estimate class.
That is the two rites agreeing rather than colliding: the planning rite closes by **listing** the
admitted items carrying no `sp:N`, so what this preflight refuses on is already on record when it
refuses.

**Two things this preflight is not.** It is **not a mid-drain check** — a pendency discovered *during* the
drain escalates immediately and the item is parked while the others continue, which is a different rule
with a different reason (*"todo momento que estiver atuando AFK em dreno e tiver uma pendencia HITL voce
deve escalar para mim o quanto antes"*). And it is **not a mechanism**: nothing fires it, nothing records
that it ran, and a session that skipped it looks exactly like one that found the set empty.

**An ARRIVAL is not a mid-drain pendency, and the distinction has to be stated or the escalation rule
eats the accepted behaviour.** ~~(#338)~~ — **the attribution is struck 2026-08-30 (#365)**: nothing is
filed into the active iteration any more, so #338 is no longer what produces an arrival. **The rule below
is unchanged and its subject is wider than #338 ever was** — an arrival is now the owner assigning an
item at planning, or a `blocked` item clearing, both of which outlive the strike, **or the owner
admitting an Issue filed while the sprint runs, through `/new-issue`'s admission picker (#532)**. An
admission is asked only with the owner present, at filing, at session start or in this preflight,
**never mid-drain**: an Issue filed during an AFK drain waits, unasked, for the next of those. An Issue that joins the
active iteration after the drain entered is
outside the entry snapshot, so it blocks nothing and escalates nothing; it is the *next* invocation's
preflight problem, where it will refuse on `sp:` and — on the `loop` lane — on `ready`. Escalating per
arrival would convert something the owner explicitly accepted into a stream of interruptions, which is the
opposite of what the mid-drain rule is for: that rule is about an item **being worked** turning out to
need him.

**What it will cost on its first real invocation, said now so it does not read as a regression later.**
The estimate class is empty for every item in the backlog until the first estimation pass runs — the
owner's, 128 dispatches, his figure. **So the first preflight after this ships refuses.** That is correct
under the rule he settled, and it is a bootstrap cost paid once: from the second iteration on, the
pendency set is bounded by that iteration's contents rather than by the whole backlog.

## Decisions first, then work

Per `/agents-configuration`, "Opening a session": **collect the pending owner decisions across the
whole queue and ask them as a batch, before choosing what to build.** One conversation unblocks
everything at once; one question per slice produces one stall per slice.

**In the same session-open report, read the open queue and name what is stale** — anything with no
activity for weeks, and anything carrying no ADR-0002 routing label at all.

Measured on 2026-08-23 in the consuming product repo — the criterion is *open, not labelled `content`,
`updatedAt` on or before 2026-08-08* — with the command run from inside that repo:

```
gh issue list --state open --limit 100 --json number,updatedAt,labels
```

(The measurement itself was taken from this repo with `--repo <owner>/<product>` appended, which is the
same query — the flagless form is published because it names no consumer.) **Five** issues meet it —
**#380, #381, #385, #390, #127** — plus **#431**, opened 2026-08-13 with **no
routing label at all**, which makes it invisible to every type-selecting query this loop runs, the queue
above included. **`--limit 100` is part of the claim, not tidiness:** the default page is 30 against 32
open issues, so the same command without it silently drops the tail — which is where stale items live.

**Why the line belongs here and nowhere else.** Nothing in the loop reads the **open** queue — and the
reason is simple in this method: no hook runs at all (#61), so nothing derives the eligible set this
line is about unless a session runs the query.
`/agents-configuration`'s *"Closing an issue is a
step, with a criterion"* already specifies the pruning pass and gives it **no trigger** — a mandate with
no trigger, which is the shape this repo names as a document rather than a mechanism. Naming staleness at
session open is the trigger, and it is the cheapest one: the session is already reading the queue to pick
a slice.

**Named the honest way: this is prose, not a mechanism.** No hook fires it and no artifact records that it
ran, so a session that skips it looks exactly like one that found nothing stale. A `SessionStart` reporter
would close that, and it is deliberately not built here — the line is useful the day it lands, the
reporter is a convenience over it.

That is the timing. What follows is the exception path for what you *discover* mid-slice.

## When a slice hits an owner decision it did not expect

1. **Do not stop.** Write the question **on the issue**, in the form the owner answers in one line,
   with the trade-off named.
2. **Decide whether the slice can still finish end to end.** The invariant is not negotiable: a slice
   is merged or it is not started. If the remainder is genuinely independent, cut the slice down to
   that and merge it, and let the blocked part become its own issue. If it is not, **close the branch
   and move on**, noting on the issue what was already built so it is not rebuilt — do not leave an
   unmergeable branch open. An open PR that cannot merge is the queue forming, which is the thing this
   loop exists to prevent.
3. Move to the next item, and surface the question at the next natural break rather than banking it
   to the end. A decision the owner could have answered an hour ago is latency you chose.

## Per slice — the loop, unchanged

Follow `/agents-configuration`. Nothing here relaxes it:

- Plan first for anything non-trivial; the two leads consolidate **one** demand before the build.
- Thin vertical slice, end to end, finished **through merge**. ~~before opening the next~~ ~~**Struck
  2026-09-26 (#521): at `wip` above 1 a next slice may open while this one is in flight, each in its own
  worktree.**~~ **Where the owner composed the `loop` block as one batch, the slice is the batch** — one
  branch, one MR, one worktree, commits still separated per issue. ~~— and the WIP count is measured
  against that unit, not against each Issue in it.~~ ~~WIP=1 is satisfied either way, since a batch is
  one branch and one PR by construction.~~ ~~**Struck 2026-09-26 (#521): WIP=1 was reversed at #385; a
  batch counts as one unit against the `wip:` bound.**~~
- ~~WIP is bounded by the `wip:` value in `docs/loop-mode.md` — read it there rather than trusting a
  restatement.~~ **Struck 2026-10-19 (#216, the owner's decision): no count bounds development. One
  issue, one git worktree, each on its own branch, and any number of them at once; remove a slice's
  worktree after its merge.** The review gate stays serial: one merge request in review at a time, and
  ~~rebase onto the current trunk before the gate~~ the later merge request merges its base, keeps both
  sides and re-runs every gate before review (#438; the `orchestration` skill, *The loop-mode contract*,
  rules 5 and 6). ~~and note the guard enforcing it may lag the rule (`product-lead` carries the
  caveat)~~ ~~**Struck 2026-09-26 (#521): `wip-guard.sh` was deleted at #383, so there is no guard to
  lag; nothing enforces the bound.**~~ Nothing enforces the serial gate either; it is an instruction.
- Every gate green with real evidence, and the `quality-assurance` on every PR. It merges the safe
  class ~~and escalates the boundary class~~ **and the boundary class, escalating only the four holds
  named in `agents/quality-assurance.md` (ADR-0002 amendment #16)**; a green CI is not a substitute
  for it. **What that changes for an autonomous run:** a content or loop slice no longer parks waiting
  for the owner — it ships, and the owner reviews it live. So the thing to surface at the next natural
  break is *what went live*, not *what is waiting*.
- **Record explicit worklog events when #499's contract is in use:** implementation start freezes the
  estimate and provenance; a checkpoint or handoff records the new segment; an outcome names accepted,
  reopened or non-delivery state with public evidence. ~~Prepare the canonical body with
  `mhw worklog prepare-event` (until mhw#476 the script `method/scripts/worklog.py`)~~ *(struck at mhw#594:
  `mhw worklog` left the CLI.)* Write the event and its `usage` with the `worklog` skill, which reads the
  agent harness's own session log, and publish only through the existing file-backed Issue-comment
  route. This is an instruction, not automatic capture; unknown runtime or plugin evidence stays
  unknown, and `dispatch-metrics` remains a separate instrument. **Whatever else is in use, record
  `usage` on each Issue you dispatch work for** (mhw#556): the `orchestration` skill's *Record usage on
  each Issue you dispatched work for* says when, and which Issue carries the session total.
- `product-lead` on reader-facing copy, long-form prose included — it holds the copy lens since
  `marketing-lead` merged into it (2026-08-04), and its **truth findings block**. ~~**Nothing enforces this
  dispatch** — no check, job or hook — so an undispatched lens fails silently. Where the repo's guide
  makes this the only review of copy, an undispatched one is the whole gate missing.~~ **Struck
  2026-11-07 (mhw#197): the lens runs, and leaves its artifact, before the gate.** Derive the trigger
  from the pull request's actual diff at its full current head, never from the type, the label or a
  path list alone; when unsure, it is reader-facing. Post the lens's verdict verbatim as the one
  canonical copy artifact on the pull request **before you dispatch `quality-assurance`**, and treat the
  gate's round as complete only when a `gatekeeper-verdict` comment names the current head. The steps,
  the artifact's shape, the carry-forward rule and the `content` exception are in the `orchestration`
  skill, *Before the gate: the reader-facing lens leaves its artifact*. **Still nothing enforces the
  dispatch**: it is an instruction, a forgotten one is now visible as a missing comment, and the gate's
  refusal of criterion 10 is the backstop.
- Adjacent debt is **named in the report**, never filed *by the review* — a review has no way to
  know whether anyone wants the work. *(The plugin mirror's guard, which does not run in this method, denies `gh issue create` to every
  subagent but `developer`; in this method that is an instruction.)* The **main loop may open
  issues**, and should: recording something the owner asked for is not generating demand. The owner
  decides per issue. See `/agents-configuration`,
  *Review does not open work* — which is about reviews, not about the queue being unwritable.

## What autonomy does NOT extend to

Unchanged, and this command grants nothing: pushing or merging to `main` outside the reviewer's
verdict, `terraform apply`/`destroy`, direct cloud mutation, `rm -rf`, the hard reset, force-push,
secret writes, repository deletion/archive/rename, `--dangerously-skip-permissions`. Autonomy is
about **not asking on in-pattern work**, never about widening the floor.

~~**Three acts moved from *denied* to *asked* at #383 S3, and autonomy does not cover them either.**
… **Autonomy mode does not pre-answer that prompt.**~~ **STRUCK 2026-09-05 (#383 S3-revert), and the
struck sentence is the one that was measured false.** The three — force-push, AWS secret writes,
`gh repo archive`/`rename` — are **denied again**, because **autonomy mode DOES answer that prompt**.
Measured in the owner's own interactive session: the guard returned `ask` for the exact force-push
command and the act executed with **no prompt at all**. The earlier claim that an unanswerable `ask`
fails closed was measured in a headless session and in a dispatched subagent, and holds there; it does
not describe the mode this command is about. **The general rule this command inherits: a mitigation
that reads *"it becomes a prompt"* does not fire under autonomy.**

## Between dispatch and verdict

While a reviewer runs, ~~**begin the next non-overlapping slice**~~ **begin the next slice: any
eligible Issue that is not the same Issue and not the merge request in review**, whatever files it
shares (#438). Do not end a turn with the next action merely named — naming it and doing it are
indistinguishable from outside, and a turn that ends on a description reads as a stall.

If there is genuinely nothing to start, say so. ~~*"Waiting on X, nothing disjoint in the
queue"*~~ *"Waiting on X, no other eligible Issue in the queue"* is honest status; silence is
indistinguishable from being stuck. *(Struck 2026-12-06, #438: "non-overlapping" and "disjoint" held
back slices that share a file; a shared file no longer bars a slice, and the later merge request
merges its base.)*

## Reporting

Report **state**, not narration: how many `product` issues are open, how many merged this session,
and **what is blocked on the owner — by querying the `blocked` label, not by re-reading the queue**
(`gh issue list --label blocked`). A count is checkable; "making progress" is not, and a list derived by
reading twelve Issues is neither reproducible nor auditable.

That query is what the label is FOR, and saying so here is not decoration: the vocabulary's own test is
that something must read a label or it is not classification. Before this, "what needs the owner" was
assembled by judgement each time, which is how the same four items get described differently in two
consecutive reports.

**And do not report an act you have not performed.** A status report is the least gated artifact in
the loop — no check reads it, and the human reading it cannot verify it. Every claim in one is a claim
someone will act on.

### Do not hand the owner a PR link he cannot act on

**The rule is his sentence, and it ships as his sentence rather than as a paraphrase of it (#327):**

> *"eu apenas quero receber links de PR quando tiver pronto para merge com todos check concluidos com
> sucesso"*

**The condition is CONJUNCTIVE**: *ready to merge* **and** *every check complete and successful*. A PR
whose pipeline is still running does not qualify however green it looks so far; a red pipeline is the
loop's to fix without involving him.

**Mechanically, "ready for him" is a verdict literal, not a hold count.** `agents/quality-assurance.md`'s
*"Your verdict — exactly one of"* enumerates **five** since #374, and **two** of them mean the remaining
~~act~~ step is the owner's: **`APPROVE-PENDING-HUMAN`**, posted when one of the four surviving holds fired or a
criterion resting on his authorization has no cited comment URL (the contract's evidence rule, #133;
not a hold) — what it waits for is his own comment authorizing the merge, after which the gate
re-verdicts citing that comment's URL and executes the merge itself (#133, owner decision 2026-11-01) —
and
**`APPROVE-EXECUTOR-BLOCKED`**, posted when the gate cleared the diff and could not execute the merge —
the decision made, only the act outstanding.
`REQUEST-CHANGES` is also non-merging and is emphatically *not* an owner summons — it routes to the
builder. `APPROVE-AND-MERGE` is the clearance the gate acts on itself, for the safe and the boundary
class alike since #134 (ADR-0002 amendment #16), which is why almost every open PR is one he has nothing
to do with. Its `owner-check:` line names the one live act he should do after the merge, or `none`; a
value other than `none` reaches him on the referenced Issue, not as a merge summons.

**The canonical contract is the `merge-authority` skill (#195).** The literals above are an operational copy of it. The block below is generated from that contract, and a method test holds it equal. A project brief may add boundary triggers; it may not change the executor, the verdicts or the holds. Where a project brief tries to, the contract wins: the conflict is a finding to name, never a hold the contract does not define. The holds the contract defines bind, the release candidate of a declared integration branch included.

<!-- merge-authority:projection v4: generated from the merge-authority skill; do not edit by hand -->
- `trunk-single-env`: `quality-assurance` merges what it clears; safe class -> `APPROVE-AND-MERGE`; boundary class -> `APPROVE-AND-MERGE`; 4 holds -> `APPROVE-PENDING-HUMAN` until the owner's own comment authorizes the merge and a verdict at the same head cites its URL, then `quality-assurance` merges: (1) an expansion of the gate's own authority; (2) a harness diff with no `agents-lead` verdict marker at the head being merged; (3) anything in `iac/`; (4) an explicit lens `ESCALATE`, or a `BLOCKING` truth finding from `product-lead`. Cleared but not executable -> `APPROVE-EXECUTOR-BLOCKED`; unmet Definition of Done -> `REQUEST-CHANGES`. With a declared integration branch, slices merge into it under this rule, and this hold is added: the release candidate (the promotion pull request from the declared integration branch to the trunk) -> `APPROVE-PENDING-HUMAN`, discharged the same way, then `quality-assurance` merges.
- `gitflow-multi-env`: `quality-assurance` merges what it clears; safe class -> `APPROVE-AND-MERGE`; boundary class -> `APPROVE-PENDING-HUMAN`; 5 holds -> `APPROVE-PENDING-HUMAN` until the owner's own comment authorizes the merge and a verdict at the same head cites its URL, then `quality-assurance` merges: (1) an expansion of the gate's own authority; (2) a harness diff with no `agents-lead` verdict marker at the head being merged; (3) anything in `iac/`; (4) an explicit lens `ESCALATE`, or a `BLOCKING` truth finding from `product-lead`; (5) the boundary class itself. Cleared but not executable -> `APPROVE-EXECUTOR-BLOCKED`; unmet Definition of Done -> `REQUEST-CHANGES`. The promotion is held the same way, then `quality-assurance` merges it.
- Owner-dependent criteria: a criterion that passes only on the owner's authorization or override, a hold's discharge included, passes only when the verdict cites the URL of the owner's own comment on the Issue or pull request recording it; a dispatch, a relayed instruction or the orchestrator's prose is never that evidence and never overrides a brief or a floor rule. Without the URL the criterion is UNVERIFIED and the verdict is `APPROVE-PENDING-HUMAN`. A refusal by the workstation deny floor is never `APPROVE-EXECUTOR-BLOCKED`. This is an evidence rule, not a hold.
- Owner check: every gate verdict carries an `owner-check:` line directly under its `head:` line, valued `none` or exactly one live act the owner should perform after the merge; a value other than `none` is also posted, verbatim, on each Issue the pull request references. A verdict without the line is malformed.
- Project executor: a project brief may declare `executor: owner` (declaration format v2); then the owner executes every merge in that project, held or not, a cleared verdict hands him the merge, and no agent merges.
- Retired verdicts, refused by every reader: `APPROVE-AND-MERGE-BOUNDARY`.
- Canonical source: the `merge-authority` skill. A project brief declares only its loop model, its integration branch if it has one, and its boundary triggers.
<!-- merge-authority:end -->

**And the rule has an inverse (#374).** A turn that ends while one of those two
literals sits at an open, green PR's head, and surfaces no link, is a turn that ended owing him one —
`agents-configuration`'s end-of-turn check 7 (formerly the plugin's `owed-pr-link-detect.sh`). **It does not address the incident that produced it**, and saying
so is part of the rule rather than a footnote: the motivating complaint was a link he had received twice
and could not find, buried mid-message under paragraphs of machinery. **So
when the link goes, the ask goes FIRST.** That half is a discipline; nothing checks it. *(The measured
character offsets live in the header of the plugin mirror's `owed-pr-link-detect.sh`, a hook that does not run in this method, and in its ADR-0004
2026-09-01 amendment.)*

**A second case is legitimate, and it is the second limb of his own rule (#327).** A PR link also goes to
him when **the ask is explicitly a decision he holds** — a title, a positioning call on a draft —
**stated as that decision and not as a merge request.** It is not a summons because nothing is waiting on
his approval to *merge*; what waits on him is the decision, and the link is where its object lives. Two
things keep this narrow rather than a loophole. **The decision goes in the sentence, not in the PR** — an
ask that reads *"here is the PR, take a look"* is a merge request wearing a question mark, and the limb
above forbids it. And **such a PR very often has no gate verdict at its head at all**, because the gate
has not run yet: which is precisely why the verdict-literal test cannot be the whole rule, and why the
first limb alone would withhold something he asked to keep.

**No check can tell this case from a violation.** *"Is this ask a decision he holds"* is not
mechanically knowable at any layer; the plugin mirror's `premature-pr-link-detect.sh`, which does not run
in this method, flagged such links anyway. In this method the end-of-turn check is yours, so judge the case rather than the URL.

**The rule is about DIRECTING HIS ATTENTION, not about the character sequence** — and the distinction is
load-bearing rather than pedantic. `gh pr create` prints the PR URL as its own stdout: measured on #327,
tool-result blocks carry the identical five PR URLs at identical counts as the prose blocks. A rule
written against the string would forbid nothing and would fail open exactly where it looked strictest.
A URL the owner watched a tool emit is not a summons; one you **hand** him is. Report **state** in
prose — what shipped, what is in flight, what is blocked — and reach for a bare `#NNN` where an item
needs naming.

**What this rule removes, said plainly because he took the trade knowingly.** The premature PR link was
the informal substitute for an artifact ADR-0002 amendment #16 already books as missing: *"the owner
reviews live, after deploy" has no artifact*. Crude and noisy, but it was how he learned something had
shipped. Removing it without a replacement makes that named residual bite, on published copy in his
voice. The replacement — a boundary-merge notification — was scoped **out** of #327 on his own call.
The argument is ADR-0002's eighteenth amendment.

**This paragraph is STILL TRUE at head and is not a fourth stale surface — checked 2026-09-02 (#379)
rather than assumed, because it reads like one.** `/sprint-review` shipped and amendment #16's residual
is now **partially** discharged, so a sweep for *"amendment #16 books it as missing"* lands here. **The
clause this paragraph depends on is the boundary-merge NOTIFICATION** — *nothing records that the owner
looked*, and *nothing surfaces to him that something boundary shipped* — and **both of those are still
open.** The sweep's report closes only the third clause (a post-deploy look now leaves an artifact) and
it surfaces nothing per-merge, which is exactly what this paragraph is about. **Do not strike it**; if
~~the boundary-literal `SessionStart` arm~~ a `SessionStart` arm reading the `owner-check:` lines of merged
PRs is ever built, that is when this paragraph changes *(amended 2026-11-02, #134: the boundary literal is
retired; what such an arm would read is now the `owner-check:` line)*.

**Enforcement: none in this method.** The plugin's `premature-pr-link-detect.sh` was a `Stop` hook that
read the turn's own prose and flagged a PR URL whose PR was not open-green-and-pending-human — detection,
never prevention. It does not run in this method (#61); the check is now `agents-configuration`'s end-of-turn check 7, an
instruction. And it matches **full URLs only**: GitHub
shares one number space between Issues and PRs, so a bare `#508` cannot be classified without a network
call. **The form this rule recommends was the form that hook, which does not run in this method, could not check.** Read a silent turn as
"nothing was measured", never as "the rule was kept".

## Report in delivery, not in issues closed

**Every session report states product slices against hygiene slices.** *"Ten issues closed"* sounded
like progress on the day it was measured; the honest ruler said **3 of 12** (#104).

- **A product slice** is one where a reader can **do, see or read something different**.
- **A hygiene slice** is everything else — comments, dead code, a test mechanism, a process rule, a
  README. Internal correctness is not delivery, however good; it is the cost of being able to deliver
  again.

**A session with zero product slices is a finding, not a status.** Say it in those words.

This is a **measurement, not a process** — it adds no step, blocks nothing and needs nobody's approval.
That is what makes it agile rather than ceremony, and it is why it earns its place: rules can be argued
with, an outcome that is visible cannot be closed without someone noticing.

*Why the bias needs a counterweight at all:* hygiene work is cheap to justify — found in context,
evidence attached, safe class, merges without the owner — while product work needs decisions and
sometimes the owner's own words. The autonomy gradient therefore sorts the queue by what flows without
a human, which is exactly backwards from what a backlog is for.

**Pick up hygiene when it BLOCKS a product slice, or in one deliberate bounded batch.** Not
opportunistically.

## Stop when

- **the ENTRY SNAPSHOT is exhausted** — mechanical, no judgment; or
- a slice reveals the plan behind it was wrong — a boundary event, with what changed; or
- the owner interrupts.

~~- **the active iteration's pool is exhausted** — mechanical, no judgment; or~~ — **struck 2026-08-29
(#338).** It is kept struck rather than deleted because a drain ran under it. The pool is no longer a
fixed set, so *"the pool is empty"* is not a state a drain can reach by working; the terminal set is the
pool **as it stood at entry**. See *The pool grows while it drains* below.

### On exhaustion, run `/sprint-review` FIRST, then `/sprint-retrospective` (#379) — in `scrum` MODE ONLY (#406)

**The stop condition is mode-invariant; what happens after it is not.** A drain that has drained its
entry snapshot has nothing left to do in either mode, so the bullet above is unchanged. **What the mode
selects is whether exhaustion hands off to the closing rites.**

- **`scrum`** — exhaustion is the iteration's terminal condition, and the two rites run, in the order
  below.
- **`kanban`** — the container is a **period label** and **nothing depends on its emptiness**, so
  exhaustion ends the drain and **fires no rite**. Report that the snapshot is exhausted and stop.

**A rite must never be keyed on the pool being empty in `kanban`, and this is the sentence that would be
violated first.** The owner authorised a **clock** carrier (2026-09-09, *«Constrói o gatilho por
relógio»*) and it is `#406` slice C — not built here. **If a later slice fires a rite on emptiness
instead, `kanban` silently inherits `scrum`'s trigger under a different name**, which is the exact
failure the mode contract exists to make visible.

**What that costs today: nothing that was being collected.** Neither rite has ever fired by this route
in either mode — the trigger is an instruction, no layer here observes a snapshot going empty, and a
hook receives one `cwd` while an iteration is two milestone objects in two repositories. **The honest
comparison for slice C is clock versus nothing, not clock versus boundary.**

**On the FIRST stop condition only** — the entry snapshot exhausted — **run
`/sprint-review <iteration>`, then
`/sprint-retrospective <iteration>`.** Not on a boundary event, and not when the owner
interrupts: neither of those is the end of an iteration, and a rite fired on a stall would report on an
iteration nobody finished.

**The review runs first, and the order is Scrum's own** — Sprint Review precedes Sprint Retrospective —
which is the whole reason the rites carry Scrum names. There is a mechanical reason too, and it points
the same way: **the retrospective feeds each consulted persona its own artifacts, and the sweep's
report is one of them.** Run second, the sweep would produce an artifact after the consultation that
would have read it.

**This is the object, and until #355 there was none.** The sentence three sections below — *"the closing
ceremonies run against the exhausted iteration"* — has stood since #326 with nothing in the tree it
could name. Measured against the commit this slice forked from, **pinned so the answer does not move
when this slice merges**:

```
git grep -l "retrospect" 5cfea0b -- commands skills agents
# → agents/product-lead.md, skills/agents-configuration/SKILL.md — two files that MENTION the word
git cat-file -e 5cfea0b:commands/sprint-retrospective.md
# → exit 128, the path is not in that tree: nothing an owner or a drain could invoke
```

**Two mentions and no object is the exact failure the plugin's `closure-artifact-guard.sh` was built for** — a
promise resolves in prose and not in the tree — and it survived here for a month because the promise
reads like a description of something that already runs.

### The handoff after the ceremonies has an object too — `/sprint-planning` (#378)

**The planning handoff below is no longer a phrase.** `/sprint-planning
<iteration>` assembles the next iteration's candidates — the eligible unmilestoned work in both
repositories plus the proposals the two closing rites just produced — has them ranked by a context
that did not run this drain, and presents them to the owner **one item at a time**.

**It runs AFTER both closing rites, not instead of them**, because their proposal files are its
inputs — the retrospective's per-persona findings and, since #379, the sweep's judgement half.
~~**It composes nothing on its own**: every milestone write is the owner's act at the rite.~~
**Struck 2026-09-29 (#537): the owner still confirms the composition, but the main session executes
the resulting writes through the reviewed milestone routes. Confirmation is the decision; typing each
write is not a second owner act.**
~~every milestone write is the owner answering a `permission-guard.sh` prompt (rule 10 for an
admission, rule 11 for creating the iteration).~~ **Struck 2026-09-04 (#383): both rules are deleted.
~~An admission is now a silent allowlisted write, and creating the iteration prompts only because
`scripts/` is in no allow list — an absence rather than a control. The rule that composition is his
did not change; the mechanism did, and there is none.~~ **Struck 2026-09-29 (#537, round 4): the owner
confirms the composition; creation and admission then execute ~~without another prompt~~ through the
~~already-allowlisted~~ reviewed routes (struck 2026-11-02, mhw#242: the workstation allow list grants
neither `python3` as an interpreter nor `gh issue edit`, so whether they prompt is another settings
layer's answer). The ownership rule remains procedural, while review plus the
blocking behavioral regression carry the unguarded route contract.**

**Nothing fires it either**, for the reason stated one paragraph up: no layer here reads the queue. Read
this as the drain naming where it hands off, never as a chain that runs itself.

~~**HALF the promise now has an object and half still does not.**~~ **Struck 2026-09-02 (#379) — BOTH
halves now have an object, and the plural is finally true.** It is struck rather than deleted because it
is the sentence that told every reader, for two days, which half was owed. `/sprint-retrospective` is
the **method** half: each persona that ran, consulted alone, reasoning from its own artifacts.
`/sprint-review` is the **product** half: a bounded, derived sweep of the running site, which finds a
different class of defect entirely and finds none of the other's.

**Read "the closing ceremonies" as plural-and-satisfied in its COUNT and in nothing else.** Neither rite
is fired by anything, neither is observed by anything, and the sweep is a **lower bound** by its own
declaration. Two objects existing is not two rites running.

**Nothing fires it.** This is an instruction in a command file, and by this loop's own test — *would
something stop me, or only my memory?* — it is not engineered. No hook runs in this method
(#61), so no layer here can observe that a snapshot went empty.

~~**no open issue outranks the cost of continuing**~~ — **struck as the DRAIN's terminal condition at
#326, and moved rather than retired.** It is now what **planning** asks: the criterion for admitting the
next iteration's contents. See below for why both cannot be left standing.

### The pool grows while it drains, so the terminal set is a SNAPSHOT taken at entry (#338)

**The owner's decision, verbatim, and it is a decision about behaviour rather than about a rule:**

> «a gente nao consegue impedir esse comportamento, embora ao longo do tempo esse aumento de escopo dentro
> da iteracao nao é desejavel e deve se normalizar ocm o tempo»

**Three things in it.** The behaviour is **not preventable**, so narrowing the filing rule to filing time
was declined. Scope growth inside an iteration is **accepted, not endorsed**. And it should **normalise
over time**, which makes it a trend.

**What it kills.** `loop` Issues join the **active** iteration at filing (`/new-issue`, *A `loop` Issue is
filed INTO the active iteration*), and `loop` is the class generated by working. So the sentence this
file's terminal condition rested on is false by decision:

~~**An iteration's pool does not grow while it is drained**: its contents are fixed at planning, and
findings route to the *next* iteration.~~ — **struck 2026-08-29 (#338).** Kept struck because the whole
argument below was built on it.

**The replacement: the drain terminates against the pool AS IT STOOD WHEN THE DRAIN BEGAN.**

- **What it is keyed on: the set of issue NUMBERS** returned by the queue predicate at entry, after the
  preflight passes. **Not a count** — a count is satisfied by an arrival replacing a closed item, and the
  drain would then work an item it never admitted while reporting the same arithmetic.
- **Where it lives: session state, for the duration of one invocation.** It needs **no durable home**,
  ~~which is why the constraint #339 measured — a milestone description is not readable from here, so
  a description edit leaves no trace — does not bite this design.~~ **Struck 2026-09-29 (#537): the
  reviewed read route returns the description and the update route prints its prior value.** The
  snapshot still needs no durable home because nothing in this design is written to the tracker.
- **What a second `/autonomy on` in the same iteration does: it takes a FRESH snapshot.** Items the first
  drain did not take are still open, still `ready`, still in the iteration, so they are in the second
  snapshot by construction. **The snapshot defers, it never drops.** This is the question the proposal was
  handed to answer and it is the one that would have killed a snapshot with a durable home: a persisted
  snapshot would have to be invalidated, and nothing here can write one anyway.
- **Both of the owner's asks hold at once.** Items join the active iteration on arrival, **and** the drain
  terminates, because a finite set fixed at entry is exhausted by working it.

**The growth surfaces at the NEXT entry as a refusal, and that is the whole of the visibility — no
instrument is built for it.** An Issue that arrived mid-drain carries no `sp:` label and, on the `loop`
lane, no `ready` either. Both are preflight pendency classes. So the next invocation **refuses to enter**
and surfaces them one at a time. That is not a report anyone has to write; it is the existing preflight
meeting the existing filing rule.

**The arrivals report is NOT built, and the owner retracted it in terms:** «em resumo: as metricas da
iteracao no gitlab vao mostrar o que aconteceu.» **One fact belongs in the record, as a fact and not as a
complaint:** these repositories are on GitHub, whose milestone view shows open-versus-closed and a
completion bar and **does not show when an item joined a milestone** — the quantity the retracted clause
was about. GitLab iterations carry that history natively. On this tracker the growth reads as a **moving
denominator** rather than as an event.

**What nothing observes, said plainly.** No artifact records the snapshot. A drain that terminated against
its snapshot, one that terminated against the live pool, and one that quietly dropped an item are
**indistinguishable** from the tracker and from the diff, because nothing reads the queue on its own:
no hook runs in this method (#61).
**And no detector is proposed**, unlike
#337's closing rule, because the only mechanically checkable signal here — *the drain reported exhaustion
while the iteration still holds open `ready` items* — is **true of every correct snapshot termination that
saw an arrival**. A detector with zero precision by construction is worse than none: it trains the reader
to ignore it. The gate asserts the rule is **present**. That is the whole claim.

### Why exhaustion is terminal again, and why that is not a reversal of #103 (#326)

**Two stop rules would otherwise disagree, and leaving both is the failure this file has already paid for
twice.** A `ready` item in a later iteration can easily outrank the cost of continuing while the active
iteration's pool is dry.

**#103's argument does not reach a set fixed at entry, and the distinction is the whole of it.** It
retired *"drain until the unblocked queue is dry"* because **the backlog** grows faster than it drains —
measured, +19 net in one session, roughly 13 of 32 born inside a review of something else. **The entry
snapshot does not grow while it is drained**, by construction rather than by policy: it is a set of
numbers taken once. So exhaustion is reachable in a way it provably was not for the whole `ready` queue.
**#338 moved this claim off the iteration and onto the snapshot** — the iteration turned out to grow
exactly the way the backlog does, which is why the sentence above reads *"a set fixed at entry"* and no
longer *"an iteration's pool"*.

**And this removes #103's own named residual rather than relocating it.** That section closes on
*"that judgement is not mechanical"* — the honest admission that its terminal condition asks a human
question of a machine. Under #326 the machine's condition is arithmetic (is the entry snapshot empty) and
the judgement moves to **planning**, a stage where the owner is present and is already deciding exactly
that.
Strictly better than what it replaces; the reasoning below stays because it is how the next reader learns
why two arithmetic conditions failed before either of them.

**Exhaustion is no longer the end of the SESSION, only of the drain.** The closing ceremonies run against
the exhausted iteration and the session's stop is the planning handoff, which is the owner's. Two
consequences worth stating because nothing enforces either: an empty pool from a **mistyped** milestone is
indistinguishable from a drained one (`/agents-configuration`, rule 1 — enumerate, never name), and a
ceremony run over an iteration that never existed reads exactly like a completed iteration.

**And a third since #338:** the ceremonies run against the **iteration**, not against the snapshot, so an
iteration that grew mid-drain is closed with items in it the drain never admitted. That is the accepted
behaviour rather than a defect — it is what *"aumento de escopo dentro da iteracao"* looks like from the
closing end, and it is the moving denominator the tracker shows.

### Why the terminal condition changed (#103)

~~*the unblocked queue is dry*~~ **cannot be a terminal condition, and the arithmetic is one line.**
If each slice yields on average more than one new unblocked issue, the unblocked queue never dries up
and this command runs forever. Measured on the day it was raised: **32 issues created against 13 closed
across both repos in one session — net +19**, with roughly 13 of the 32 produced by *reviewing something
else* rather than by requested value.

**Worse, that condition is anti-correlated with execution quality.** A sharper reviewer finds more per
MR; more findings become more issues; the queue grows faster. The better the loop works, the less it
terminates.

It replaced *"until the backlog is empty"* (#97) on the argument that the first fails because of the
**human** and is therefore unreachable. True, and it shipped a version that fails because of the
**loop** — which is worse, because it looks reachable.

**What makes the new condition reachable is the pruning step** (`/agents-configuration`, *Closing an
issue is a step*): a loop that only ever adds has no terminal state at any threshold. With a closing
criterion, the queue can shrink, and "no open issue outranks the cost of continuing" becomes a real
question rather than a formality.

**Named residual:** that judgement is not mechanical. It is the honest shape — the alternative is
another arithmetic condition, and this section is what an arithmetic condition that looked reachable
cost.

---

# Mode: `off`

End the drain for the repo named after the mode (default: the current repo).

## Ratified reading (B) — stop after ~~the current slice~~ the slices in flight

The invariant mode `on` enforces does not bend for this mode either: **a slice is merged or it
is not started.** So `off` does not cut a branch off mid-build to comply faster — it finishes
~~whatever slice is already in flight~~ every slice already in flight, each through its Definition of
Done and its merge, exactly as mode `on` would have. What it changes is what happens **next**: do not pick up the next item in the
queue. Once ~~the in-flight slice reaches~~ every in-flight slice has reached a terminal state (merged,
or closed per mode `on`'s own "when a slice hits an owner decision it did not expect" rule), stop.
*(Plural since 2026-10-19, #216: with one issue per worktree and no count, several slices can be in
flight; each still reaches the gate one at a time.)*

If nothing is in flight when this is invoked, there is nothing to finish — go straight to the closing
summary.

## What this does NOT do

- It does not revoke anything the permission floor already denies. Mode `on` never granted
  `terraform apply`/`destroy`, direct cloud mutation, `rm -rf`, `git reset --hard`, GitHub secret
  writes, or merging outside the gatekeeper's verdict — this mode has nothing to take back on that
  axis. ~~Nor did it ever grant the acts that now **ask** rather than deny … neither mode answers
  it.~~ **Struck (#383 S3-revert): there are no such acts any more — all three are denies again,
  precisely BECAUSE autonomy mode answers an `ask`.** See *What autonomy does NOT extend to* above.
- **It is not a mechanism.** Nothing in this repo tracks "the session is in autonomy mode" as state —
  no flag, no file, no hook reads it. `on` and `off` are both **instructions to the
  agent reading them**, not a state machine. A session transcript that never invokes either mode
  never entered or left autonomy in any sense a machine can check; the pair only works because the
  agent honors it. Say this plainly rather than let the existence of an "off" mode imply an "on/off"
  switch actually exists somewhere. **It is also why bare `/autonomy` cannot report the current
  mode**, which the dispatch table above states as a decision rather than leaving to be re-derived.

## The closing summary — required, posted as the final message

Once ~~the in-flight slice is settled~~ every in-flight slice is settled, post a summary before
ending the turn. This is what makes the
off-switch an artifact rather than a mood — per mode `on`'s own reporting rule (state, not
narration), reused here rather than restated differently:

- **Merged this session** — count and list, by issue number.
- **Still open** — any PR that did not reach merge, and why (awaiting the gatekeeper, awaiting the
  owner, blocked).
- **Blocked on the owner** — queried via `gh issue list --label blocked`, not assembled by re-reading
  the queue.
- **Product vs. loop vs. content**, per mode `on`'s own delivery framing: a session with zero
  product slices is a finding, not a status — say so if it applies here too.

Do not bury this in a commit message or a PR body. It is the final message of the turn, addressed to
the owner.

---

# Mode: `status`

Print where the active iteration of the repo named after the mode (default: the current repo) stands,
from fresh reads, and stop. Added at #440 (PRD *blueprint import concepts*, section 3.5): on 2026-11-07
the owner asked for the sprint backlog and the table was assembled by hand. **Distinct from
`/what-else`**, which answers what is left against the session's objective; this answers what the
iteration holds, whatever the session is doing.

## It writes nothing

No label, comment, milestone, Issue, branch, file or mode. Every command it runs is a read: one `grep`,
two `gh` list calls and two `git` reads. It starts no drain and ends none, and it does not report
whether autonomy is `on` (nothing records that; see the dispatch table). This is an instruction and a
property of the block below; no permission rule holds it.

## Run it

It needs `sh`, `gh`, `git` and `jq` on `PATH`; if `jq` is missing, say so and stop, because the block
cannot read without it. From the root of a checkout of the repository, with `<owner>/<repo>` filled in
its three places, run the block as it is written. Then print its output to the owner as it is, and stop.

```
# autonomy-status: read
( grep -m1 "^loop-mode: " docs/loop-mode.md && echo '@@ok:mode'
  gh issue list --repo <owner>/<repo> --state all --limit 2000 --json number,state,stateReason,labels,milestone && echo '@@ok:issues'
  gh pr list --repo <owner>/<repo> --state open --limit 1000 --json number,headRefName,isDraft,body && echo '@@ok:prs'
  git ls-remote --heads origin && echo '@@ok:remote'
  git worktree list --porcelain && echo '@@ok:worktrees'
) | jq -rRs --arg r <owner>/<repo> '
def fail($m): error("autonomy status: " + $m);
def segs: reduce (split("\n")[]) as $l ({cur: [], out: {}};
  if ($l | startswith("@@ok:")) then .out[$l[5:]] = (.cur | join("\n")) | .cur = [] else .cur += [$l] end) | .out;
def count($a): ($a | length) as $k | "\($k) item\(if $k == 1 then "" else "s" end)";
def sp: [.labels[].name | select(test("^sp:(1|2|3|5|8|13)$")) | ltrimstr("sp:") | tonumber]
  | if length == 1 then .[0] else null end;
def names($n): test("(^|/)\($n)(-|$)");
def refs($n): (.headRefName | names($n))
  or ((.body // "") | test("\\b(refs?|close[sd]?|fix(e[sd])?|resolve[sd]?):? #\($n)\\b"; "i"));
def bucket($p; $b): .number as $n
  | if .state == "CLOSED" then (if .stateReason == "COMPLETED" then "merged" elif .stateReason == "NOT_PLANNED" then "closed, not planned"
      elif .stateReason == "DUPLICATE" then "closed, duplicate" else "closed, other reason" end)
    elif (.labels | map(.name) | index("blocked")) then "blocked"
    elif any($p[]; refs($n) and (.isDraft | not)) then "in review"
    elif any($p[]; refs($n) and .isDraft) then "in build"
    elif any($b[]; names($n)) then "in build"
    else "not started" end;
def list($a; $limit; $i; $src): ($a | try fromjson catch null) as $j
  | if ($j | type) != "array" or ($j | length) >= $limit
    then fail("the read is not one complete list: \($src[$i])") else $j end;
segs as $s
| ["grep -m1 \"^loop-mode: \" docs/loop-mode.md",
   "gh issue list --repo \($r) --state all --limit 2000 --json number,state,stateReason,labels,milestone",
   "gh pr list --repo \($r) --state open --limit 1000 --json number,headRefName,isDraft,body",
   "git ls-remote --heads origin",
   "git worktree list --porcelain"]
| to_entries | map("[\(.key + 1)] \(.value)") as $src
| ($s.mode // fail("the read failed: \($src[0])")) as $raw
| reduce ([["issues", 1], ["prs", 2], ["remote", 3], ["worktrees", 4]][]) as $k (null;
    if $s[$k[0]] == null then fail("the read failed: \($src[$k[1]])") else . end)
| list($s.issues; 2000; 1; $src) as $iss
| list($s.prs; 1000; 2; $src) as $prs
| $raw | sub("^loop-mode: "; "") | gsub("[\r ]"; "") as $mode
| if $mode == "kanban" then
    "/autonomy status: \($r), loop mode kanban [1]",
    "no committed figure: in kanban an iteration is a label and commits nothing [1]",
    "sources:", $src[0]
  elif $mode != "scrum" then fail("unrecognised loop mode \"\($mode)\": \($src[0])")
  else
    ([($s.remote + "\n" + $s.worktrees) | split("\n")[]
        | select(test("\\srefs/heads/")) | capture("\\srefs/heads/(?<b>.+)$").b] as $br
    | [$iss[] | select(.state == "OPEN" and .milestone != null)
        | (.labels | map(.name)) as $l
        | select(($l | index("ready")) and (($l | index("product")) or ($l | index("loop"))))
        | .milestone.number] | min as $m
    | if $m == null then
        "/autonomy status: \($r), loop mode scrum [1]",
        "no active iteration: no open issue labelled ready and product or loop carries a milestone [2]",
        "sources:", $src[0], $src[1]
      else
        [$iss[] | select(.milestone.number == $m)] | sort_by(.number)
        | map(. + {bucket: bucket($prs; $br), points: sp}) as $it
        | ($it[0].milestone.title) as $title
        | ($it | map(.points // 0) | add) as $committed
        | "/autonomy status: \($r), iteration \($title) (milestone \($m)), loop mode scrum [1][2]",
          ([["merged", "[2]"], ["in review", "[2][3]"], ["in build", "[2][3][4][5]"], ["blocked", "[2]"],
            ["not started", "[2][3][4][5]"], ["closed, not planned", "[2]"],
            ["closed, duplicate", "[2]"], ["closed, other reason", "[2]"]][]
           | .[0] as $k | .[1] as $c | [$it[] | select(.bucket == $k)] as $a
           | "\($k): \(count($a)), \($a | map(.points // 0) | add // 0) sp"
             + (if $a == [] then "" else ": " + ($a | map("#\(.number)") | join(" ")) end) + " \($c)"),
          "delivered: \($it | map(select(.bucket == "merged") | .points // 0) | add // 0) of \($committed) sp committed (the current sp:N total of the iteration) [2]",
          ([$it[] | select(.points == null)] as $u
           | if $u == [] then empty
             else "no single sp:N label: \(count($u)): \($u | map("#\(.number)") | join(" ")) (counted as 0) [2]" end),
          "sources:", $src[]
      end)
  end'
```

**What each figure means, so a reader can re-derive it from the cited source:**

- **The active iteration** is the one `/agents-configuration`'s rule 1 derives: the lowest milestone
  number carried by an open issue labelled `ready` and (`product` or `loop`). The milestone is never
  named in a query; the block reads every issue once [2] and selects by that number.
- **One state per item, first match wins:** closed as completed → `merged`; closed as not planned → `closed, not
  planned`; closed as a duplicate → `closed, duplicate`; closed with any other or no reason → `closed, other
  reason`; open with `blocked` → `blocked`; an open pull request that names it
  (its head branch, matched as stated below, or `Refs`, `Closes`, `Fixes` or `Resolves #<n>` in its body) and is
  not a draft → `in review`; such a pull request as a draft, or a branch matched the same way on `origin` or
  in a local worktree → `in build`; anything else → `not started`.
- **Committed** is the current total of the iteration's `sp:N` labels when the screen is read, closed
  items included. The owner chose this on 2026-12-05 (*«Total atual»*): no planning snapshot is
  recorded, so it is the moving denominator accepted at #338. **Delivered** is the `merged` items'
  share of it. An item with no `sp:N` label, or with more than one, counts 0 and is named on its own
  line.
- **Every line cites its sources** by number, and the screen ends with each source's exact command.

**A failed read exits non-zero and prints nothing, in either loop mode**: each command's sentinel line
is printed only when that command exits 0, and every sentinel is checked before the mode is acted on,
so a failure never reads as an empty iteration or as a kanban screen. A list that comes back as long as
its limit is refused as possibly truncated, also before the mode. An unrecognised or missing loop mode
is refused by name.
In `kanban` it prints that there is no committed figure and stops, because there an iteration is a
label and commits nothing.

**What it cannot tell, said before anyone reads the screen as more than it is:**

- `merged` reads the tracker's *closed as completed*, not a merge. ~~In this repository a slice's Issue
  is not closed at its merge into `rc/next`: closing keywords run only on the default branch, and #434,
  which would make `mhw delivery merge` close it, is still open.~~ Closing keywords run only on the
  default branch, so after a slice merges into `rc/next` the executor closes its Issues by the
  `merge-pull-request` skill's *After the merge* step (#434). That step is an instruction: a slice
  whose Issue was not closed there reads `in build` while its branch remains, or `not started` once
  the branch is deleted, ~~until the release candidate lands or~~ until someone closes the Issue by
  hand. The release candidate's merge does not close it: its body carries no closing keyword, and
  commits use `Refs #N` by convention (a stray closing keyword in a commit message would still close
  its Issue then). An Issue closed as completed by hand reads as merged.
- `in build` sees only what reached `origin` or a worktree of this checkout. A build on another machine
  that has pushed nothing reads as `not started`, and a branch left on `origin` after its pull request
  merged keeps an Issue that is still open in `in build` (seen on this repository's first live run,
  2026-12-05).
- `in review` means a pull request is open and not a draft; it does not read the gate's verdict, so a
  pull request sent back with `REQUEST-CHANGES` still reads as `in review`.
- A pull request that names the Issue only another way (a bare `#<n>`, another repository's form) is
  not matched. A branch is matched only when `<n>` stands as a whole path segment followed by `-` or the
  end of the name (`<type>/<n>-…`, `<n>-…`, `<type>/<n>`); any other branch name is not matched.
- It reads one repository. An iteration that spans two repositories is two milestones, and the screen
  shows the one in the repository it ran in.
