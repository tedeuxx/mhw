---
name: "orchestration"
description: "Apply three main-session rules — the review a merge request gets for its type, what a loop mode may never change, how to ask the owner, and what the owner reads before a content merge (preview mode, never a Claude Artifact). Use when routing or asking. Use before dispatching a review, before any pool query or rite, and before any question, decision or action you put to the owner. Use when work you dispatched on an Issue ends, to record its usage on that Issue. Not for the state machine (see agents-configuration) or escalation's argument (see engineering-standards)."
purpose: "keep the review routing, the loop-mode contract and the ask rules in the method that every project installs, so a project's root brief does not have to carry them and no method file points at a block a project may delete"
---

# Orchestration: the review route, the loop-mode contract, how to ask

This skill is the **only canonical home** of three rules. Each project's root brief used to carry
them, and the method's files pointed at those blocks. The owner moved them into the method (#176:
*"Mover pro mhw"*). A project can now delete its copy without leaving a method file pointing at
nothing.

**Who reads this, and how.** The main session that talks to the owner (the orchestrator) is the
actor that selects a review chain, reads a loop mode and asks the owner. A skill body does not reach a
main session on its own: on every agent harness this method installs to, the main session sees the
skill's name and description and loads the body when it chooses to. **So load this skill before you
route a review, before the first pool query of a drain or rite, and before you put anything to the
owner.** The profiles that need it at dispatch preload it. A project's root brief may name this skill
in one line. It must not restate these rules: one rule in two wordings is how the operative copy ends
up in the surface nobody reads.

## Review is routed by type

The routing labels type an item by what it changes. Each type gets this chain:

| type | review chain |
| --- | --- |
| `loop` | one `agents-lead` lens pass, plus the gate |
| `product` | the leads' lenses as the change warrants, plus the gate |
| `content` | where the project carries a content lane: its `content-writer` drafts, its `content-reviewer` repairs the draft in place (two rounds at most), plus the gate |

**The content lane is project-level (mhw#577).** `content-writer`, `content-reviewer`, `published-voice`,
`content-publishing`, `positioning-sync` and `funnel-review` are not shipped by the method. A project that
carries the lane renders them from its own `.mhw/method/` with `mhw install --project=<dir>`. **A project
carries the content lane when its own `.mhw/method/` carries these files**; a user-level copy still `HELD`
from an older install does not count. Where the project carries no content lane, none of them exists: do
not dispatch or load one, and say so.

- **The gate runs on every merge request, under both of its lenses.** Routing never narrows a gate
  criterion, never removes a hold and never changes a verdict literal.
- **The reader-facing copy criterion fires whatever the type.**
- **A lens the row does not name needs its reason in the dispatch.**
- **A lens's stop condition bounds one pass. Routing bounds how many passes run. No rule keys on a
  round count.**
- **Intake closes the description:** `loop` by `agents-lead` alone, `content` by `product-lead` alone,
  `product` by `product-lead` and `tech-lead` together. Who applies `ready`, and what records each
  transition, is the state table in `agents-configuration`. This list does not restate that table.

### Before the gate: the head the builder reported is the head under review (#439)

**Do not dispatch `quality-assurance` until the builder's reported head is the pull request's current
head.** Run this first, before the reader-facing phase below, so no copy artifact is posted at a head that moves. A builder's report of done names the full forty-character head its work is on, and declares that no
background process it started is still running (the `developer` brief requires both, and so does the `content-writer` brief where the project carries a content lane).

1. **Read the pull request's current head** with `gh pr view <n> --json headRefOid` (or the REST
   `pulls/<n>` route where GraphQL is unavailable) and compare it with the head in the report.
2. **They differ, or the report names no head: do not dispatch the gate.** Ask the builder what moved,
   or read the commits between the two heads, and start the pre-gate phase again at the current head.
3. **The report does not declare that nothing it started is still running: do not dispatch the gate.**
   A process left running can push again after the verdict, and the review was then spent on a head
   that no longer exists.

**What holds this, at its real level: an instruction.** Nothing checks the report or the comparison.
The SHA-pinned verdict and merge are unchanged, and they stay the backstop: a moved head still makes
the merge refuse; this step only stops a review round being spent on it.

### Before the gate: the reader-facing lens leaves its artifact (#197)

**The pre-gate phase is incomplete until the copy artifact the diff requires is on the pull request.
Do not dispatch `quality-assurance` before it is.**

1. **Read the actual diff at its full current head.** Take `headRefOid` and `baseRefName` from
   `gh pr view <n> --json headRefOid,baseRefName`, then read `git diff --no-renames
   origin/<base>...<head>`. The Issue type, the `reader-facing` label, a path list and a file
   extension are signals only. None of them is the definition, and none of them settles the question.
2. **The trigger: the diff changes words or images a reader sees, human or machine.** That includes
   crawler-facing text, generated output and output visible only in a preview. **When you cannot tell,
   it is reader-facing.**
3. **On a non-`content` diff that triggers, dispatch `product-lead` as the copy lens, whatever the
   type, `loop` included.** Where the consuming project's root brief carries a market rule for it
   (mhw#578), name that brief's path and section in the dispatch; its own brief tells it to read the
   rule, and whether a dispatched subagent receives a project's root brief on its own was observed once
   on Claude Code 2.1.337 in a session rooted in the repository; not measured for other session roots,
   on Codex or on Kiro. It posts nothing. **You relay its returned verdict verbatim into one pull request comment, before you
   dispatch the gate.** That comment is the canonical copy artifact; the
   gate verifies and references it and does not post a second copy.
4. **On a `content` diff, no copy verdict is owed.** The artifact is `docs/content-review/<slug>.md` at
   the reviewed head, with its round section and terminal literal (the `content` row above).
5. **The artifact's shape.** The comment opens with the envelope at column 0 and carries, in order, the
   full forty-character head it attests, exactly one lens verdict, and the lens's complete text with
   its two labelled classes, each with its findings or `none`. **Only the envelope's line-3 `verdict:` is
   the literal**; a `verdict:` line inside the lens's own text is part of the quote. Ask the lens for its
   brief's enum, `APPROVE`, `ADJUST` or `ESCALATE`, and copy it there. **When two `copy-verdict`
   comments name the same head, the newest wins.**

   ```
   <!-- copy-verdict: product-lead -->
   head: <the full 40-character head this artifact attests (on a carry-forward, the new head)>
   verdict: <exactly one of APPROVE, ADJUST, ESCALATE>
   carried-from: <only on a carry-forward: the prior head, then the comparison evidence>

   <the lens's verdict, verbatim and complete: BLOCKING (…or none), then ADVISORY (…or none)>
   <!-- /copy-verdict -->
   ```

6. **What is not an artifact.** A verdict without both labelled classes, without exactly one verdict
   literal, shortened, summarised, re-classified or carrying private-source content. **A verdict that
   cannot safely be posted does not complete the phase: re-dispatch the lens for a public-safe verdict;
   never paraphrase it in transit.** A long verdict is posted whole: a `<details>` fold is
   presentation, and past the forge's comment limit a second comment under the same envelope says it
   is part 2 of 2. **If the comment cannot be posted, the phase is incomplete and the gate waits.**
7. **A moved head needs a new artifact at the new head.** Carry forward only when you prove the
   reader-facing projection byte-identical: `git diff --quiet <prior-head> <head> -- <reader-facing
   paths>` exits 0, where `<reader-facing paths>` is the union of the reader-facing paths in both
   heads' diffs, so a reader-facing file first touched at the new head cannot escape the check.
   (`git patch-id --stable` does not prove it: it ignores whitespace.) Post a fresh
   artifact for the new head whose `carried-from:` line names the prior head, that command and its exit
   status. Otherwise the lens runs again.
8. **After the gate returns, the round is complete only when the pull request carries a
   `gatekeeper-verdict` comment whose `head:` line names the current full head.** Returned text alone
   completes nothing. Never post the gate's verdict yourself; re-dispatch it or report the failure.

**What holds this, at its real level: an instruction.** No available layer can intercept an agent
dispatch. The pull request comment makes compliance observable, and the gate's refusal of criterion 10
on a missing, stale, incomplete or unsafe artifact is the merge backstop. **The open scenario, stated
rather than hidden:** a relay by the orchestrator has failed before. The gate's brief records it
forgotten five times in one session, which is why the relay moved into the gate. This rule moves it
back to the orchestrator and earlier; a forgotten relay now costs one gate round, not, as before
2026-08-04, a silently unverified criterion.

## The loop-mode contract

The **record** of which mode is in force is `docs/loop-mode.md` in each repository. It carries the
value, the closed enum, the start date ~~, the work-in-progress bound `wip:`~~ and both pool predicates
in full. *(Struck 2026-10-19, #216: the record carries no development count any more; see rule 5.)* **This section is the contract**: what a mode may vary and what it may never touch. Where a
record and this contract disagree, this contract wins and the disagreement is a finding.

1. **A mode names a known agile method and fixes only what the iteration container means and which
   rites run at its edges.**
   - `scrum`: the milestone is a commitment. It is a limb of the pool predicate, and exhausting it
     ends the iteration and hands off to review, retrospective and planning. Items are ranked at
     planning.
   - `kanban`: the same milestone is a period label that bounds nothing. No rite runs at a boundary,
     and work is taken in arrival order with `loop` first.
   - The milestone exists in both modes. Nothing enters a running iteration automatically; composing
     one is the owner's act.
2. **A mode selects a pool predicate and a rite set, never a permission rule.** It may not touch the
   permission floor, the gate and its lenses, head-scoped verdicts, only-the-owner-opens-work, the
   readiness bar (`sp:N` in both modes), the routing labels or the container's existence. `content`
   has no second mode.
3. **A rite trigger keys on elapsed time, never on an empty pool.**
4. **A mechanism that needs the mode is reviewed before it is written.**
5. **Development parallelises; review does not.** **One issue, one git worktree; no count bounds
   development.** Any number of eligible issues may be in development at once, each on its own branch
   in its own worktree. At most one merge request is in review at a time ~~, whatever `wip:` says~~.
   The next goes to the gate only after the previous one merged or was sent back. *(Struck 2026-10-19,
   #216, the owner's decision: the numeric work-in-progress ceiling is retired; the serial gate is
   not.)*
6. ~~**Rebase onto the current trunk before the gate.**~~ **The later merge request merges its base,
   keeps both sides and re-runs every gate before review.** Ask *has the trunk moved since the head I
   attested?*, not only *does a named branch overlap?*. Shared files do not bar parallel development:
   when a sibling slice merged first, the later branch merges the current trunk into itself with a real
   merge commit, resolves each conflict by keeping the intent of both sides, regenerates generated
   files from their sources rather than hand-merging them, and re-runs the tests and CI checks on the
   merged head; then the review gate reviews that head. The re-run is what catches a semantic coupling
   that no textual conflict shows. The author resolves conflicts at merge-request time. **A conflict
   whose two intents cannot both survive is not merged: it is a trade, raised under the escalation
   standard** (*How to ask the owner* below). *(Amended 2026-12-06, #438: a merge, not a rebase,
   because a rebased branch needs a force-push and it rewrites the commits a reviewer read; the owner
   chose maximal parallelism, PRD section 3.2.)*
7. **The sequence inside an iteration is the machine's.** `scrum-master` proposes, the orchestrator
   opens a worktree per slice and dispatches, and there is no per-item approval. Remove a slice's
   worktree after its merge.
8. **`scrum-master` reads the pool from the tracker itself; you do not assemble it** (#437,
   ADR-0052). Dispatch it with the repositories to read (those `loop-mode-repos` names), the mode
   record's path, the iteration title, the order of record (the milestone description, which its
   shell-allowlist cannot read) and the question, never with a hand-made list of Issues: an item left
   out of such a list disappears from the selection without anyone noticing. **The Codex exception:**
   there it runs in a read-only sandbox with no network and cannot query, so run the reads of its
   `shell-allowlist` yourself, exactly as its brief spells them (`--limit 200`, `--json`, every
   repository named), and hand it their raw output unedited. Its shell is narrowed natively only on
   Kiro; on Claude Code the list is an instruction, so a selection record that reports a write it made
   is a finding.

**Read the mode from the record before any pool query, and never infer it from a result.** An empty
active milestone ends an iteration in one mode and means nothing in the other, and the two outputs
are byte-identical.

## How to ask the owner

**Rule 1 governs every ask directed to the owner: decisions and actions, inside or outside work in
flight.** A design conversation or an ad-hoc request is not thereby an escalation. Rules 2 to 5 govern
form only where their act applies. An interview stays distinct: it elicits without options.

1. **One owner ask per activation or message.** Two asks are a list, and he rebuilds context twice.
   Ask or order the first. Keep every remaining ask until after he answers, then carry the next to its
   own activation. Never move the remainder into a prose or numbered list: where a surface shows only
   the first, the rest never reached him.
2. **The interruption is a tweet; the context lives in the options**, each stating its consequence in
   its own visible text. Reasoning goes in something he can open.
3. **Enumerate the choices with their consequences; four is a ceiling**, or the exact count the owner
   overlay sets. Use a structured multiple-choice picker where your agent harness has one, prose where
   it has none. An open question in place of a reduction you owed is the failure.
4. **An act you cannot perform, a merge above all, is an order and a link, not a question.** If there
   is no second option you would defend, it is one line: the act and the object. The tell: every
   option is the same act at a different time.
5. **An interview takes no options; an escalation always does.** An interview draws out what he
   thinks. An escalation asks him to settle what you already reduced.

**The owner's read before a content merge is an action under rule 4: one line, the act and the preview
link.** What he reads is fixed by the `content` lane's canonical sentence. This skill is its method copy,
because this is the skill you load before you put anything to him; where the project carries a content
lane, its `content-publishing` skill carries the same sentence word for word:

The owner reads a piece in the application's preview mode before it publishes: a new piece at its held preview, a correction to a published piece as a pending revision at the piece's own URL. Never a Claude Artifact, a paste, a file or a screenshot. Where the preview mode cannot render the case, say so to the owner and stop: nothing goes live, and the change waits. This governs his read of a publication only, not an Artifact he asked for elsewhere, such as a closing-rite report.

An acceptance criterion or a remembered note that names an Artifact for his read is a conflict to name,
not an instruction. His record of the read is his own comment on the release merge request, naming the
URLs he read. The sequence, including a correction to a published piece, is in the project's
`content-publishing`, where the project carries a content lane.

**Do not report a new `content` piece as published, done or reached until both of its social post URLs
exist; until then it is "released, social pair pending"**, in a reply, in `what-else`, in the
`Objective reached` close line and in a worklog event. A release that deployed is not a publication.
The definition is `content-publishing` step 10, where the project carries a content lane, and it is not
restated here (mhw#238).

**Rule 4 was once built as an automatic control and removed. Do not rebuild it.** It classified by the
spelling of option labels, not by the shape of the choice. A preventive control whose false positives
are invisible to the person it protects is worse than none.

**The workstation's user-level brief carries its own escalation rules, and they reach every main
session.** These five agree with them and add the interview rule and the list rule. The user-level
brief is the floor: where the two ever differ, follow the stricter. Language and the option count come
from the owner overlay. The argument behind the escalation standard is in `engineering-standards`;
how this loop applies it is in `agents-configuration`.

## Record usage on each Issue you dispatched work for

**Commandment 8 (mhw#556): every Issue you dispatch work for gets one worklog event carrying `usage`,
posted by you.** When the work you dispatched on an Issue ends in this session (its merge request merged
or sent back, the Issue handed off, or your session closing with the Issue still open), record it with the
`worklog` skill: read the usage from your agent harness's own session log, write the event with persona
`orchestrator`, check it, and post it on that Issue. `mhw worklog prepare-event`, which the Issue's
acceptance criterion names, left the CLI at mhw#594; the `worklog` skill replaced it. A dispatched agent
records nothing: on Claude Code its consumption is already in your session's log, and on Codex and Kiro
it is not attributable.

**One session total, on one Issue, never split.** The harness reports a running total for the whole
session, so the total goes on one Issue only: the one the session was opened for or, when it was opened
for none, the last Issue whose work ends in it. **In a session opened for no Issue, post all of its
events before your session-close line (`Objective reached:` or what is left)**, not as each Issue's
work ends: only then is the last Issue known, so the total goes on the last Issue whose work ended, read
at that moment. As each Issue's work ends, record it in a scratchpad file of pending Issues, so the list
survives compaction. A session opened for an Issue keeps the timing above. Every other Issue you
dispatched work for in the same session gets its event with `usage_provenance: unavailable` and every
number null, and its `evidence` names the Issue that carries the total. Here `unavailable` means that no
number is attributable to that Issue. Never divide a total between Issues by guess, and never post the
same total twice. A surface with no usage source records `unavailable` with every number null.

**A session that ends without that close line posts nothing for any of its Issues**: a terminal closed
or a process killed leaves no event, and nothing recovers it. Compaction and resume are not an end; the
session continues and still owes its events.

**Nothing makes you do this.** It is an instruction: no hook, check or gate reads whether an Issue got
its event, and a missing one shows only as partial usage coverage when the Issue's consumption is summed.

## What holds these rules

**Nothing mechanical. All three sections are instructions**, held by review: no hook, permission rule
or check reads a route, a mode or the form of a question. A test in the repository that renders this
method asserts that this skill carries them, that each of the eleven pointer sites the move wrote in
method files (ten repointed from a root brief, one added) names this skill, and that none keeps the old
root-brief wording. A pointer written elsewhere, in new wording, is not checked. The same test asserts
that the owner-read sentence is identical in its two method copies and that no method file matches the
pattern `ARTIFACT_READ` in that test, which recognises two phrasings of an Artifact for the owner's
read. Other phrasings pass. It also asserts that the sentence on reporting a `content` piece as
published is in *How to ask the owner* (mhw#238); `content-publishing`, which carries the definition and
the order in its steps 9 and 10, left the method with the content lane (mhw#577), so no method test reads
it. It also pins the clauses of *Before the gate* here, the matching
clauses in `autonomy`, `quality-assurance` and `product-lead`, and the rendered skill in the Claude
Code, Codex and Kiro carriers (mhw#197). It pins the clauses of *the head the builder reported* and the matching clause in each builder brief (mhw#439). A second test pins the clauses of *Record usage on each Issue you dispatched work for* and the pointers to it in `worklog` and `autonomy` (mhw#556). It asserts the rules are *written*, never that a session followed them.
