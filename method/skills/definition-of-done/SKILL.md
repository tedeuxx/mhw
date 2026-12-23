---
name: "definition-of-done"
description: "Design or evaluate a Definition of Done, and apply THIS loop's own — the criteria a slice calls finished, the CI/CD gates and thresholds that are criteria of it (lint and typecheck zero, coverage ≥85%, contract and E2E, scans, SAST and the static-analysis gate, required on every merge with no bypass), and the table naming which of them a gate proves. Use when checking a slice against this loop's criteria, calibrating gates, or diagnosing a red quality gate or a review that reads as subjective. Not for who merges (see github), the pre-merge pass (see quality-gate), workflow wiring (see github-actions), or a work item's readiness (see definition-of-ready)."
user-invocable: false
purpose: "teach what makes a Definition of Done a ruler rather than a phrase, and hold this loop's own criteria and CI gates in one place, so a merge decision rests on written, mechanical checks rather than on impression"
---

> **Written for the selected tool: SonarCloud.** This skill's CI/CD-gates part (the `quality-gates` skill until #698) describes the quality-gate capability as the
> owner runs it today. Everything specific to SonarCloud sits in one section at the end, *Tool section —
> SonarCloud*. To move to another static-analysis service, replace that section only; the gate policy
> above it stays as it is.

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
> native in Claude Code. The session checks that replaced the
> plugin's reporting hooks are in `workflow`, *Session-start and end-of-turn checks*.

# Definition of Done — the ruler that decides when work stops

Apply this SDLC-generic concept in any `<project>` — it defines what makes a Definition of Done a real
mechanism rather than a phrase, independent of which loop, tracker or team runs it. `/definition-of-ready`
and this skill are the two ends of the same lifecycle: **ready** is the entry gate to building, **done**
is the exit gate out of it. Neither substitutes for the other, and a project that only builds one of them
fails at the end it left open — a strong DoD cannot rescue a story that was ambiguous when the builder
started (see *Ready is a precondition of done*, below), and a strong Definition of Ready does not verify
what was actually shipped.

Context: $ARGUMENTS

## Why a Definition of Done is a mechanism, not a phrase

**"Done" is a claim, and a claim needs a ruler or it is just an assertion.** Without one, "done" is
decided by whoever is reviewing, on however much they happened to notice that day — which is a different
bar every time, set by mood and attention rather than by anything the team agreed. A DoD exists to move
that decision from a person's impression to a checkable list: an item either satisfies each stated
criterion or it does not, and the criteria were agreed **before** the work started, not invented while
reading the diff.

That is the whole mechanism, and it is worth stating plainly because it is easy to build a DoD that looks
like this and is not one — see *Failure modes*, below, for the three shapes that fail while still calling
themselves a Definition of Done.

## Designing a DoD from scratch

**The central mistake is starting from the wrong source.** The instinct is to reach for a generic,
industry-standard checklist — or worse, to inherit whatever a previous team or a corporate template
already had — and adopt it wholesale. That checklist was written against a different project's actual
surfaces, and a criterion is only meaningful against what a *specific* project actually delivers. Design
starts from the project's own purpose, not from a template that precedes it — see *My take*, below, for
this stated as the owner's own diagnosis of the failure, in his words.

**The concrete process, once the source is right:**

1. **Read what the project actually produces.** A service with no UI has no screen to certify as
   finished; a library with no runtime has no deploy smoke to run. A criterion naming a surface the
   project does not have is not a stricter bar — it is an unsatisfiable one, and an unsatisfiable
   criterion teaches the team to rubber-stamp it or skip it quietly. This is the same discipline
   `/definition-of-ready` applies on the other end of the lifecycle, and for the same reason.
2. **Ask, for each candidate criterion: is it objective, falsifiable and evidence-producing?** See
   *What makes a criterion well-formed*, below — this is the test that separates a real gate from a
   phrase that sounds like one.
3. **Ask who checks each criterion, and how.** A criterion nobody actually checks is not a criterion,
   it is a sentence — see the second failure mode below for what a DoD that is never actually verified
   looks like in practice.
4. **Know the DoD is complete when every criterion traces to a real cost of skipping it.** If a
   criterion cannot be tied to a specific, nameable failure the project has had or would plausibly have —
   a bug that shipped, a regression nobody caught, a decision nobody could reconstruct — it is decoration,
   and decoration is exactly what makes a DoD heavy enough that a team routes around it (the fourth
   failure mode below).

## What makes a DoD criterion well-formed

**Objective, falsifiable, evidence-producing** — the same three properties, stated once so every
project-specific DoD can be checked against them rather than re-derived. A criterion is well-formed when:

- **Objective** — two different reviewers, reading the same evidence, reach the same verdict. "Works
  well" fails this; "the suite named in the CI config is green" does not.
- **Falsifiable** — there exists a concrete way for the criterion to be *unmet*, and that way is
  checkable by someone who disagrees with the reviewer. A criterion that is always satisfied whatever
  the diff contains is not a criterion; it is a formality wearing a checkbox.
- **Evidence-producing** — satisfying it leaves behind something a later reader can point at: a command's
  real output, a passing check's name, a line in the diff. "I looked and it's fine" is not evidence; a
  named artifact is.

**A concrete instance of this rule, rather than an abstract restatement of it:** this plugin's own
CI/CD-gates section (below; the `quality-gates` skill until #698) states its review discipline as *"a finding blocks only if it names a criterion and
a falsifier"* — the exact same property, applied at the point a finding is judged rather than at the
point a criterion is written. Read that skill for the worked, mechanical form (evidence required per
criterion, a stated falsifier, severity set by whoever found it) rather than re-deriving it here; this
skill states the general rule, the gates section is one project's concrete implementation of it.

## Common DoD shapes

There is no one correct shape — the right one depends on how many kinds of work the DoD has to cover and
how much the team can afford to run per item.

- **A fixed checklist.** One list, applied identically to every item — lint clean, tests written,
  reviewed, documented. Simple to state and simple to audit, and it is where most teams start. It
  breaks down when the work is heterogeneous: a checklist item that makes sense for a feature ("user-
  visible change has an end-to-end test") is either vacuous or actively wrong for a dependency bump or a
  documentation fix, and a DoD that cannot tell the two apart either exempts items informally (which
  erodes the checklist's authority) or blocks trivial work on decoration.
- **Per-item-type criteria.** The checklist branches on what kind of item it is — a feature's criteria
  differ from a bugfix's, which differ from an infrastructure change's, which differ from a
  content/copy change's. This is heavier to design and maintain (more than one list to keep current), but
  it is what an unsatisfiable-criterion problem actually asks for: the criteria that apply are the ones
  that make sense for the surface the item touches. This plugin's own loop is an instance of a related
  idea one level up — its gate table branches on loop model rather than item type, but the principle
  (branch on what actually varies, rather than force one list to cover everything) is the same move.
- **An automated gate.** The criteria are encoded as CI checks, and "done" is defined as "every required
  check is green." This is the strongest form of *objective and evidence-producing* — a human cannot
  misjudge a check that either ran and passed or did not — but it only covers what can be automated, and
  a criterion nobody wrote a check for silently has no enforcement at all, however confidently the team
  believes it is covered. The trade-off worth naming explicitly: automation converts "was this checked"
  from a judgment call into a fact, at the cost of upfront engineering per criterion, and it can quietly
  narrow "done" to "what the pipeline happens to measure" if nobody periodically asks what the pipeline
  is *not* measuring.

**These are not mutually exclusive, and most working DoDs are a fixed core plus one of the other two
layered on top** — a small fixed checklist that applies to everything (lint, review, a merge to the
trunk), with either type-specific additions or automated enforcement carrying the weight for what the
fixed core cannot express on its own.

## Failure modes of a badly-made DoD

Four, named together rather than ranked — a real DoD can fail any of these independently, and a DoD that
avoids one is not thereby safe from the others.

- **Vague, unfalsifiable criteria.** "Works well," "is stable," "looks good" — nothing here is
  objectively testable, so the criterion decides nothing; it just relocates the same impression-based
  judgment the DoD exists to remove, now wearing a checkbox.
- **A DoD nobody actually checks item-by-item.** The list exists, and review happens anyway as "looks
  good to me" rather than as a walk through each stated criterion. The DoD is real on paper and
  ceremonial in practice — which is worse than no DoD, because it lets everyone believe a check happened
  that did not.
- **A DoD copied from another team or project without adapting it.** The criteria were well-formed
  *somewhere else*, against a different project's surfaces, and inherited wholesale rather than checked
  against what this project actually delivers. This is the central mistake named in *Designing a DoD from
  scratch* above, and it is listed again here as a failure mode because it is also the most common
  starting condition of a DoD that later exhibits the other three.
- **A DoD so heavy the team routes around it.** Every criterion added has a cost paid on every item, and
  a checklist that grew past what any given item actually needs teaches the team to fill it in
  perfunctorily or skip it under deadline pressure. A DoD that is honored in the breach is functionally
  no different from having none, except that it also cost the discipline of maintaining it.

**The common thread across all four:** each one produces a DoD that *looks* like a mechanism — a
document, a checklist, a gate in CI — while not actually functioning as the ruler it claims to be. The
test in *Why a Definition of Done is a mechanism, not a phrase* (does a criterion decide, or does a
person still decide and the criterion just gets cited afterwards?) is what separates a real DoD from any
of these four.

## THIS loop's concrete Definition of Done — the criteria, and which of them a gate proves

**Moved here from the CI/CD-gates skill (`quality-gates`, absorbed here at #698) at #380, on the owner's own definitions, quoted because they are the
ruler rather than a preference:**

> *«quality gates para mim sao mais relacionados a metricas de ci/cd.»*
> *«definition of done para mim sao relacionado a completude de um issue.»*

A reader asking *"what is this project's Definition of Done?"* used to open the skill called
`definition-of-done` and find only theory, while the actual list lived in the skill named after CI/CD
mechanisms. **Nothing above this heading changed and no threshold moved** — the CI/CD-gates section kept
the gate tables, the thresholds and the enforcement wiring, which are CI/CD metrics. *(Since #698 that
section is part of this skill, below: one file, two halves, the seam table still between them.)*

### The criteria (a slice is "done" only when all hold)

| # | criterion | is it PROVED by a gate? |
|---|---|---|
| 1 | Unit/integration tests written alongside the code, **coverage ≥ 85%**, green | **yes** — CI, threshold in Part II of the CI/CD gates, below |
| 2 | **Regression added for the feature** (the 100% invariant below) | **partly** — CI proves the suite is green, nothing proves a regression was *added for this feature* |
| 3 | Lint + typecheck clean | **yes** — CI |
| 4 | **Observability instrumented for the new behaviour**, in whatever form this repo's runtime supports | **no** — a reviewer's judgement |
| 5 | Security/resilience posture applied (least-privilege, idempotency, fail-fast/open, retries) | **partly** — SAST and dependency scanning catch a subset; the posture is not enumerable |
| 6 | **Docs/Mermaid updated**; debt named in the review | ~~**no**~~ **partly** (#523) — where the repository declares `docs/documentation-baseline.json`, the `docs-baseline` check proves a touched capability changed one of its documents by more than whitespace, or that the body declares why not; whether the change is the right one stays the reviewer's |
| 7 | **Conventional-commit** subject (the commit log is the changelog) | **no** — a convention this repo keeps and does not enforce; the derived commit↔issue coverage check that would is deliberately deferred, per `/workflow` |
| 8 | **Validated locally**, with real command output rather than a claim | **no** — the report is the only artifact |
| 9 | **Where the slice's consumer is an artifact somebody has to AUTHOR, that artifact is named and its existence stated** (#362) | **no, and it cannot be** — see below; the row is admitted knowing that |

Anything short of all of these is in-progress, not done.

### Row 9 — the DoD accepted CORRECT as DELIVERED, and this is the narrowest honest repair (#362)

**The gap, as a property rather than as an incident: the criteria above verify that a change is
CORRECT. Until row 9, nothing asked whether it is USED.** For most slices those coincide — a guard that
denies denies, a rule that is written is written. **They come apart exactly where a feature's consumer
is an artifact somebody has to author**, and there the loop had no criterion at all.

**The measured instance, and it passed every layer.** A slice shipped two review affordances behind a
preview parameter; one of them renders only when an article declares a field in its front matter. Only
the test fixture written to prove the feature declared one. **So the feature worked for its own fixture
and for nothing else** — with six E2E tests, a mutation-checked assertion suite, and the limitation
*disclosed in the builder's own report*. The builder was right about the diff. The gate was right about
the diff. The relay was right about what it relayed. **Nobody owned whether the feature reached its
consumer**, and the owner found it by opening the page himself.

**This is not "it was not tested."** The mechanism was proven and the outcome was never looked at.

#### What row 9 deliberately is NOT

**It is not a blanket *"prove it is used."*** That would block every mechanism built ahead of its
consumer, which this repo does deliberately and correctly — `published-voice` was extracted ahead of its
second consumer and that is recorded as an accepted exception, not a defect (it left the method with the
content lane at mhw#577 and lives at project level where a project carries the lane). The scope is the narrow
one: **a slice whose consumer is an authored artifact.** Where the consumer is code, a caller, a hook or
a reader following a link, rows 1–8 already cover it and row 9 has no subject.

**It is not gateable, and saying so is the point rather than an apology.** *"Does this reach its
consumer"* has no mechanical form in the general case, and a criterion nobody can check is the shape
this repository names as its worst. Row 9 is admitted to the list **with its right-hand column reading
`no, and it cannot be`** — which is precisely what the seam table exists to make sayable. A criterion
that is honest about having no gate is worth more than one that implies it has one.

**It is not the existing `invocable:` field under another name, and the difference is the predicate.**
The plugin mirror's `closure-artifact-guard.sh`, which does not run in this method, read a declared `invocable:` line and checked that the
named artifact exists; in this method that check is an instruction (`workflow`, end-of-turn
check 8). **Its predicate is EXISTENCE; row 9's is REACH.** In the measured
instance an honest `invocable:` declaration would have named a component path that resolves perfectly —
the guard would have passed, and the feature would still have reached nobody. Read row 9 as covering
what that guard cannot see rather than as a tightening of it.

#### How it is actually satisfied, and by whom

**At review, in one sentence, in the verdict.** The reviewer asks: *what has to exist, outside this
diff, for this change to do anything for a reader — and does it exist?* Three honest answers, and the
third is the one this row was written for:

- **"Nothing must — the consumer is code, and it is `<path>`."** **The object is named even here, and
  that requirement is the answer to this criterion's own sharpest weakness.** Left as a bare *"nothing
  must"*, this is unfalsifiable, it is the cheapest thing to write, and it is available on exactly the
  class row 9 exists for — **the measured instance below would have accepted it.** A criterion whose
  cheapest passing answer is indistinguishable from its failure mode is not gating anything. Naming the
  path costs a reviewer nothing when the answer is true and is impossible to write when it is not.
- **"X exists."** Name it. That is the evidence.
- **"X does not exist yet."** *This is the answer that used to pass silently as a disclosed
  limitation.* It does not stop the merge — building a mechanism ahead of its consumer stays legitimate
  — but it is a finding the owner is handed as a **question**, not as a sentence in a report. The
  measured instance reached him twice as prose and neither time as a question.

#### The residual, named because nothing catches it

**Nothing observes that anyone asked.** No hook can: the question is about an artifact outside the diff,
in another repository more often than not, and a `PreToolUse` guard reads a command string while a
`Stop` hook reads committed state. **By this loop's own test — *would something stop me, or only my
memory?* — row 9 is not engineered.** It is a criterion with a reviewer behind it and no instrument,
which is exactly what four of the other eight rows already are; it is listed with them rather than
pretending to be a ninth gate.

**And the sweep will not cover it either.** The iteration-close review rite derives its target list
from the application's own route generator, and a held or unpublished artifact is by construction not
in that list — so the rite that looks most like a backstop here is structurally blind to the very case
row 9 names. That is stated so nobody closes this gap twice by pointing at the sweep.

### The seam — a green gate is not a met DoD, and this is the sentence that makes it visible

**This is the most valuable line in the move, and it was not statable while the two lived in one file.**
Read the right-hand column above as the whole of the claim, and **read the members rather than a count**
— a tally beside a table is a second source of truth for one fact, and it is the arrangement this
repository's own gate exists because it rots:

- **fully proved by a gate:** rows 1 and 3;
- **proved in part, with the uncovered part named in the row:** rows 2 and 5, and since #523 row 6
  where the repository declares a documentation baseline;
- **not proved by anything mechanical:** rows 4, ~~6,~~ 7, 8 and 9 (and row 6 where no baseline is
  declared) — and row 9 is the one that **cannot** be, by construction rather than for want of someone
  building it.

A pipeline that is entirely green has established rows 1 and 3, part of 2, part of 5 and, with a
declared baseline, part of 6, **and nothing else**.

The consequence runs in both directions, and the second one is the one that gets missed:

- **A DoD criterion with no gate is not thereby weaker** — it is checked by a person, at review, and its
  evidence is whatever that person can point at. It fails the way a person fails: quietly, under time
  pressure, on the day it matters.
- **A gate that proves no DoD criterion is not thereby pointless, and must not be read as delivery
  evidence.** `hooks/scripts/inventory-counts.test.sh` proves inventory consistency; nothing in the list
  above depends on it. Its green says something true and says nothing about whether a slice is done.

**The failure this prevents is a category error, not a missing check:** a DoD living inside the gates
file inherits the gates' authority, so *"CI is green"* silently reads as *"the DoD is met"*. It is not,
it never was, and the table above is the cheapest form of saying so.

#### A second seam, on one lane only: a met DoD is not a delivered PIECE (#399)

**This is a DISCLOSURE, not a tenth row, and the distinction is the whole of it.** The DoD governs a
**diff and its Issue**. On the content lane the *piece* keeps travelling after the merge — promotion,
then the social pair on both networks — and **nothing carries that remainder**: no criterion, no gate,
no hook, ~~and no artifact that says it happened~~. *(Struck 2026-11-02, mhw#238: the lane now asks
for one artifact, the Issue's closing comment carrying both post URLs. It is written by instruction
and no gate reads it.)* So on that lane the DoD's exit gate is the **merge**, and the merge is not the
audience. A met DoD there is a *release*, never a publication: `/content-publishing` step 10, where the
project carries a content lane, defines *published*.

**The content lane is project-level (mhw#577).** `content-writer`, `content-reviewer`, `published-voice`,
`content-publishing`, `positioning-sync` and `funnel-review` are not shipped by the method. A project that
carries the lane renders them from its own `.mhw/method/` with `mhw install --project=<dir>`. **A project
carries the content lane when its own `.mhw/method/` carries these files**; a user-level copy still `HELD`
from an older install does not count. Where the project carries no content lane, none of them exists: do
not dispatch or load one, and say so.


**Do not close this by adding a posting criterion.** It would put an obligation on the gatekeeper that
it cannot check, on **every** lane, to cover one — and a criterion with no ruler behind it is the exact
shape this file spends its length arguing against. Row 9 (*Reach*) already carries the nearest
obligation the DoD can honestly hold, and its column already reads `no, and it cannot be`. **The
remainder belongs to the lane's own document** (`/content-publishing`, its steps 9 and 10, where the
project carries a content lane), which
names it step by step and states there, in its own table, that nothing enforces any of it.

**Why it is written here anyway:** a reader who meets the nine rows and the seam table above, and
nothing else, concludes that a green pipeline plus a reviewer's read is the whole distance to done.
On eight of nine lanes-worth of work that is true. On this one it stops one step short of the reader,
and the gap is invisible from inside the list.

### The regression invariant — 100% functional coverage

The regression suite must **functionally cover 100% of the repo's implemented features** — not a
representative sample. Every feature that ships adds its own regression; the collective suite is the
proof that *nothing already working broke*. This is the one criterion that does **not** bend to
blast-radius — it is the floor that lets the platform be evolved incrementally without fear. A change
that adds behaviour without its regression breaks the invariant and is not done.

**Which suites this means is per repo.** E2E (browser) always, where there is a UI. An **API/contract
suite only where an API exists.** Demanding coverage of a surface the repo does not have is not rigor —
it is an unsatisfiable gate, and an unsatisfiable gate teaches the agent to fabricate evidence or quietly
skip the check. This is *Designing a DoD from scratch* step 1 applied to this repo rather than restated;
read the repo, then name the suites.

**Observability (row 4) is scoped the same way.** "Instrumented" means structured logs, metrics and
tracing where there is a server to emit them; for a static frontend it means analytics, the client-side
error surface, and a build/prerender smoke. Neither is a lesser standard — both must prove the change is
working where it runs.

### Local validation, and post-deploy

Development is validated **locally and automatically before the deploy** — not by a manual
click-through. Run the repo's regression against the local environment; what "locally" requires depends
on the loop model (a static repo runs fully offline; a repo with backing services points at them per
`/github-actions` and `/terraform`). *"The regression passes locally"* is the concrete pre-deploy gate.

**A deploy is not finished at "merged."** After it lands — in every environment it lands in — run a smoke
and confirm health through the repo's observability before considering it complete. That closes the loop
with row 4: the proof a change works is that you can *see* it working where it runs.

## The gate merges on three written rulers, and the CI regression stack is one of them (#698)

**This skill absorbed `quality-gates` at #698** (PRD revision 5, decision 17: the CI gates and
thresholds become criteria of the Definition of Done). Its body follows below, under *The CI/CD gates —
criteria of this Definition of Done*, unchanged in substance: no threshold moved and no gate changed.

**The Definition of Ready, this Definition of Done and the Issue's own acceptance criteria are the only
basis the gate merges on** (decision 4). `quality-assurance` judges merge readiness against those three,
objectively, and nothing else; an impression, a preference or a criterion written nowhere is not a
ground to merge or to refuse. Where one is missing it says so; it does not supply it.

**The CI regression stack is required for every merge, with no bypass** (decision 5). Every gate of the
tables below that the repository runs (tests, lint and typecheck, coverage, the static-analysis quality
gate, the scans) is green at the head being merged, on every pull request: a slice, and the release
candidate. No label, class, hold discharge or owner comment turns a red or missing gate into a pass; an
owner's go discharges a hold, never a gate. A gate that skipped is not a gate that passed, with one
exception: a job counts as skipped and fine only when the repository's aggregate check (the one required
check that waits for the others) accepts that skip for the pull request's base branch. Any other skipped
job is a gate that did not pass, and so is every skipped job where the repository has no such check.
Where the forge's rulesets are not yet applied, nothing mechanical requires the checks, and this holds by
instruction only.

**When a criterion is not met, the work is rework of the same Issue on the same pull request** — never
a new Issue and never an escalation to the owner. The loop step is stated in `workflow`.

## Ready is a precondition of done

**A DoD cannot rescue an item that was never properly ready.** This is not a general truism weakened for
effect — it is a specific, observed failure: a project whose User Stories were never well-defined, only
arbitrary Acceptance Criteria attached to something that stayed ambiguous throughout, reaches the point
where *any* DoD applied at the end is inert. The checklist can be perfectly well-formed and still certify
nothing, because there was never a stable, agreed statement of what "this item" was for the checklist to
be checked against. See *My take*, below, for this stated in the owner's own words, and
`/definition-of-ready` for the entry-gate discipline this depends on.

**The practical implication:** when a DoD seems to be failing — findings keep surfacing that no criterion
anticipated, review keeps re-litigating scope — the fix is not always a heavier DoD. Check the item's
readiness first. A DoD that keeps needing new criteria to catch what a vague story keeps producing is
treating a Definition-of-Ready failure as a Definition-of-Done problem, and no amount of checklist
tuning at the exit gate fixes an ambiguity that should have been resolved at the entry gate.

## Pros & cons

**Pros**
- Converts "is this done" from an impression, decided anew by whoever is looking, into a checkable
  property that two different reviewers reach the same verdict on.
- Makes the cost of "done" visible and negotiable *before* work starts, rather than discovered as a
  surprise at review time.
- A DoD shaped per project (rather than inherited generically) scales down honestly — a project with
  fewer surfaces gets a shorter, still-complete list, the same move `/definition-of-ready` makes on its
  own checklist.

**Cons**
- Designing it well needs judgment the first time, and re-judgment whenever the project's surfaces
  change — a DoD that is never revisited eventually drifts into one of the four failure modes above.
- A DoD, however well designed, still depends on a well-formed item to check it against — see *Ready is
  a precondition of done*.
- The automated-gate shape trades a judgment-call risk for a coverage-gap risk: what the pipeline does
  not measure is invisible, not merely unmeasured, unless someone periodically asks what is missing.

## My take

*(Elicited directly from the owner — not scaffolded, not generalized.)*

**The most common failure, and he named all four together rather than picking one:** vague or subjective
criteria that name nothing testable ("works well," "is stable"); a DoD that exists on paper but is never
actually checked item-by-item, so review degrades back into "looks good"; a DoD copied from another team
or project without adapting it to what *this* project actually delivers; and a DoD so heavy the team
routes around it or fills it in perfunctorily rather than actually clearing it. All four are real, all
four happen, and none of them is "the" failure mode — that is the origin of *Failure modes of a badly-made
DoD*, above, named together rather than ranked because that is how he answered.

**The central mistake, in his words:** *"o grande erro cometido é seguir uma regulamentação corporativa ou
algo genérico que não é ajustado ao propósito do projeto"* — the big mistake is following a corporate
regulation or something generic that isn't adjusted to the project's own purpose. Asked where to start
when designing a DoD from scratch, this was his answer — not "write more criteria" or "add more gates,"
but a warning about the *source* the criteria come from. That is why *Designing a DoD from scratch* above
opens on where the DoD's criteria come from, before it says anything about what a well-formed criterion
looks like: getting the source right is upstream of getting any individual criterion right.

**The concrete failure story, in his words:** *"um projeto que não tinha USs bem definidas, só tinha CAs
arbitrários, ficava ambíguo e com isso ao final qualquer DOD (checklist de completude) era inócuo"* — a
project that had no well-defined User Stories, only arbitrary Acceptance Criteria, stayed ambiguous
throughout, and because of that, by the end, any DoD (a completeness checklist) was inert. He offered
this unprompted as the answer to what makes a DoD fail in practice, and it is the origin of *Ready is a
precondition of done* above, verbatim to what he described rather than a general principle this skill
invented and attributed to him. The direct implication he is naming: a Definition of Done is downstream
of intake quality, and `/definition-of-ready`'s own discipline — closing the ambiguity at the edges of a
story before it is built — is not a separate concern from this skill, it is the concern that determines
whether this skill's checklist means anything at all.

## The CI/CD gates — criteria of this Definition of Done

*(The `quality-gates` skill until #698, decision 17. Where this part says `/definition-of-done`, "that
pair" or "the other file", read the first half of this skill, above: the two were separate files from
#380 to #698.)*

Apply the platform's verification model and deploy gates in any `<project>` repo. This defines the mechanical gates and where they sit — the enforcement half of the principles layer (`/engineering-standards` carries the judgment, `/workflow` the flow — one file until #381 split them). **What makes a slice COMPLETE is `/definition-of-done` since #380**, on the owner's definitions quoted below; this file is the CI/CD metrics half of that pair and nothing else.

**Two bodies of content, kept legible as two sections rather than blended (#257).** Part I is the
*verification model and the gate tables* — the thesis, the gate table per loop model, the merge-class
rules, and where enforcement lives. ~~the *definition* of done — the thesis, the DoD, the 100%
functional-regression invariant, the gate table per loop model~~ — **struck #380: the DoD, the
regression invariant and local/post-deploy validation moved to `/definition-of-done`.** Part II is the
*concrete, stack-agnostic policy* that satisfies it — the actual
thresholds, and what each check is for. They were split into two skills at #230 specifically so
`quality-assurance` could preload the concrete policy independent of stack; the split was folded back
into one file at #257, on the owner's call, once the two skills sat next to each other under
near-identical names (`quality-gates`, absorbed into this skill at #698, next to `coverage`, whose own doc already opened "# Quality
gates") — a naming collision, not a judgment that the two kinds of content were the same thing. Read
Part I for *which gate sits where and who merges what*; read Part II for *the numbers each gate checks*.

### Part I — The verification model and the gate tables

**This section narrowed twice, and the second cut is the one that matters.** At #265 the *generic* case
for a Definition of Done — why "done" needs a ruler, what makes a criterion well-formed, the shapes a
DoD can take — moved to `/definition-of-done`. **At #380 the CONCRETE Definition of Done followed it**,
so the two halves of one concept stopped living in two skills. What is left here is what the owner's own
definitions put here: **CI/CD metrics.**

**Read `/definition-of-done` for what a slice must satisfy to be complete** — both the generic
discipline and this loop's own criteria, with the table saying which of them a gate proves. **Read
this file for the gates themselves.** The two are a pair and neither is sufficient: a slice can clear
every gate below and still fail the DoD, which is exactly what the seam table in the other file is for.

#### The thesis: agent-led verification, human-residual
The point of this model is that **agents perform the majority of verification and humans are left only the residual.** Every gate below is objective and mechanical *on purpose* — so an agent can prove "done" by itself, and a human's scarce attention goes only to what can't be automated with confidence: irreversible/architectural judgment and the final go/no-go.

**Trust comes from the harness, not the agent's word.** For this to hold, verification must be *enforced by the machine* — hooks and CI required checks that actually run and block — never accepted as the agent's self-report. An agent can hallucinate a green check; a required check cannot. So the agent **reports with real evidence** (actual command output) and the **hook / CI is the source of truth**. If a gate is only "the agent said it ran," the human residual silently grows back, because now someone has to check whether it really verified. Keep the gates inescapable and mechanical.

#### The Definition of Done lives in `/definition-of-done` — MOVED at #380

~~**Definition of Done (a slice is "done" only when all hold)** — the eight criteria, the 100%
functional-regression invariant, local validation, and post-deploy verification.~~ **MOVED 2026-09-02
(#380) to `/definition-of-done`, where the concrete list now sits beside the generic discipline that
governs it.** Struck rather than deleted because this is where every persona in this roster looked for
it for weeks, and an absence here with no marker reads as a deletion.

**The owner's definitions are the ruler, and they are what forced the move:**

> *«quality gates para mim sao mais relacionados a metricas de ci/cd.»*
> *«definition of done para mim sao relacionado a completude de um issue.»*
> *«eu queria que os nomes seguissem conceitos claros de agil. quality gates e definition of done tem
> uma intersecao mas servem a propositos distintos.»*

**What stayed here is exactly what those definitions put here: CI/CD metrics.** The gate tables per loop
model, the thresholds in Part II, the enforcement wiring, the merge-class rules. **No threshold moved and
no gate changed** — this was a relocation, not a retuning.

**What you must read there and cannot read here:** the criteria themselves, and the table stating
**which of them a gate proves and which it does not**. That table is the sentence neither file could
carry while both halves lived in one of them — *a green pipeline is not a met Definition of Done* — and
it is the reason the split was worth the churn rather than a naming preference.

**If you are `quality-assurance`, `/definition-of-done` is now in your preload beside this file** (added
in the same slice; a ruler the gate cannot see is not a ruler). If you are reading this skill for the
DoD and it is *not* in your preload, that is a finding — say so rather than reconstructing the list.

#### Gates — calibrated to blast-radius
The gate set is the same; **where it sits** follows the loop model (`/workflow`). The organizing rule: **the heavy gates sit at the point of no return.**

##### `gitflow-multi-env`
| Gate | Staging (merge → integration branch) | Production (promote → release branch) |
|---|---|---|
| Coverage (≥85%) | **required** | required |
| Static analysis / quality gate | **required** | required |
| Security (dependency audit / SAST) | **required** | required |
| Lint + typecheck | — | required |
| **Full regression** | runs (local pre-push + staging post-deploy); not a merge-blocker *into* staging | **required, blocking check on the promotion PR** |
| Human review + branch protection | — | required |
| Version bump label | — | required (drives tag + Release) |
| **Manual approval** | — | **required — promotion always asks** |

Staging stays light so integration is fast and cheap to revert. Production layers on the heavy gates because it's expensive and irreversible — the green staging regression is the prerequisite that makes the promotion safe.

##### `trunk-single-env`
| Gate | PR → `main` (the only gate) |
|---|---|
| Coverage (≥85%) | **required** |
| Static analysis / quality gate | **required** |
| Security (dependency audit / SAST) | **required** |
| Lint + typecheck | **required** |
| **Full regression** | **required, blocking** |
| Human review + branch protection | required |
| Version bump | on merge (auto-bump + tag + Release) |
| **The gatekeeper approves** | **required, every MR — `quality-assurance`, holding both lenses in one pass: was every requirement of the issue met, and can this cause a problem in production. It absorbed the `security` persona on 2026-08-04; the second question did not go away, it stopped being a second dispatch** |
| **Merge asks a HUMAN** | **only for the four surviving holds** (ADR-0002 amendment #16) — not for the boundary class as such — see below. What it asks for is his authorization comment; the gate then executes the merge (#133). Or he merges it himself while the gate's newest verdict at that head is `APPROVE-PENDING-HUMAN`: his merge is his go, with no comment and no re-verdict; a merge with no such verdict (none, `REQUEST-CHANGES` or a malformed one) gets a post-merge `quality-assurance` record, and a finding there takes the failure path (#737) |
| **`delivery-ci` on the merged head** | **required after every merge, whoever merged** (#737): a merge can land before the `tests` workflow finishes, so the after-merge proof in `github` reads its conclusion on the merged head; `merged_by` does not attribute the merge |

There is no downstream tier to defer to, so **nothing is deferred**: a gate skipped on this PR is a gate that never runs. With a declared integration branch there is one later hop, the release candidate: a job may be skipped on a slice only when the repository's aggregate check accepts that skip for the integration branch, and it must run on the release candidate. This is not a heavier model than `gitflow-multi-env` — it is the same total rigor, collapsed onto one hop.

**The merge is the go/no-go; that is not the same as the merge always asking a human.** This table used to read *"Merge asks — required"*, which contradicted `quality-assurance`'s own definition and made an agent's conclusion depend on which file it happened to read (#62). The merge needs a **judgement**; who supplies it is set by the class. `quality-assurance` merges the **safe** class itself once both of its lenses are green; ~~it never merges the **boundary** class — infrastructure and anything threatening continuity, a change to the loop's own rules, publishing in the owner's voice~~ **and since 2026-08-23 (ADR-0002 amendment #16) it merges the boundary class too, ~~under its own verdict literal~~ under `APPROVE-AND-MERGE`, the one clearance literal since #134, with a mandatory `owner-check:` line naming what the owner should look at live (or `none`), and the owner reviewing live after deploy.** The argument is the loop model itself — under `trunk-single-env` there is no preview to hold for, so the hold delayed publication without producing anything to inspect. **That reasoning is confined to this table on purpose and is NOT carried into the `gitflow-multi-env` one**, where an integration branch is exactly the place to hold a change and look at it. **Four holds survive, and ~~the gate still never merges them~~ the gate merges none of them until the owner's own comment authorizes it** (#133, owner decision 2026-11-01): it returns `APPROVE-PENDING-HUMAN`, and once his comment exists it re-verdicts at the same head citing the comment's URL and executes the merge itself, on any branch. The holds are: an expansion of its own authority, a harness diff carrying no `harness-engineer` verdict marker, anything in `iac/` (where the merge applies and the PR's plan is the preview), and an explicit lens `ESCALATE`. When the class is unclear, it is boundary — and when what is unclear is whether a hold applies, it applies.

**The canonical contract is the `github` skill (#195).** The paragraph above and the two tables are operational copies of it. The block below is generated from that contract, and a method test holds it equal. A project brief may add boundary triggers; it may not change the executor, the verdicts or the holds. Where a project brief tries to, the contract wins: the conflict is a finding to name, never a hold the contract does not define. The holds the contract defines bind, the release candidate of a declared integration branch included.

<!-- merge-authority:projection v5: generated from the github skill; do not edit by hand -->
- `trunk-single-env`: `quality-assurance` merges what it clears; safe class -> `APPROVE-AND-MERGE`; boundary class -> `APPROVE-AND-MERGE`; 4 holds -> `APPROVE-PENDING-HUMAN` until the owner's own comment authorizes the merge and a verdict at the same head cites its URL, then `quality-assurance` merges; or the owner merges it himself while the newest verdict at that head is `APPROVE-PENDING-HUMAN`: (1) an expansion of the gate's own authority; (2) a harness diff with no `harness-engineer` verdict marker at the head being merged; (3) anything in `iac/`; (4) an explicit lens `ESCALATE`, or a `BLOCKING` truth finding from `product-lead`. Cleared but not executable -> `APPROVE-EXECUTOR-BLOCKED`; unmet Definition of Done -> `REQUEST-CHANGES`. With a declared integration branch, slices merge into it under this rule, and this hold is added: a high-risk release candidate under the risk rule in `github` (the promotion pull request from the declared integration branch to the trunk; a low-risk one is cleared as a slice) -> `APPROVE-PENDING-HUMAN`, discharged the same way, then `quality-assurance` merges, or the owner merges it himself.
- `gitflow-multi-env`: `quality-assurance` merges what it clears; safe class -> `APPROVE-AND-MERGE`; boundary class -> `APPROVE-PENDING-HUMAN`; 5 holds -> `APPROVE-PENDING-HUMAN` until the owner's own comment authorizes the merge and a verdict at the same head cites its URL, then `quality-assurance` merges; or the owner merges it himself while the newest verdict at that head is `APPROVE-PENDING-HUMAN`: (1) an expansion of the gate's own authority; (2) a harness diff with no `harness-engineer` verdict marker at the head being merged; (3) anything in `iac/`; (4) an explicit lens `ESCALATE`, or a `BLOCKING` truth finding from `product-lead`; (5) the boundary class itself. Cleared but not executable -> `APPROVE-EXECUTOR-BLOCKED`; unmet Definition of Done -> `REQUEST-CHANGES`. The promotion is held the same way, then `quality-assurance` merges it, or the owner merges it himself.
- Owner-dependent criteria: a criterion that passes only on the owner's authorization or override, a hold's discharge included, passes only when the verdict cites the URL of the owner's own comment on the Issue or pull request recording it, or, for a hold's discharge, the owner's own merge of that pull request when the newest verdict at its head is `APPROVE-PENDING-HUMAN` (`owner-merge`); a dispatch, a relayed instruction or the orchestrator's prose is never that evidence and never overrides a brief or a floor rule. Before the merge, without the URL the criterion is UNVERIFIED and the verdict is `APPROVE-PENDING-HUMAN`; a merge that discharged nothing is judged afterwards by the post-merge record, never by a new verdict. A refusal by the workstation deny floor is never `APPROVE-EXECUTOR-BLOCKED`. This is an evidence rule, not a hold.
- Owner check: every gate verdict carries an `owner-check:` line directly under its `head:` line, valued `none` or exactly one live act the owner should perform after the merge; a value other than `none` is also posted, verbatim, on each Issue the pull request references. A verdict without the line is malformed.
- Owner merge: the owner's own merge of a held pull request also discharges the hold, but only when the newest `quality-assurance` verdict at the merged head is `APPROVE-PENDING-HUMAN`: no go comment and no re-verdict. A merge with no such verdict at the merged head (none, `REQUEST-CHANGES` or a malformed one) discharges nothing and gets a post-merge `quality-assurance` record in its own envelope, which carries no verdict literal, and a finding in it goes to the failure path (revert or forward fix). The record proves the merge happened, not who made it: `merged_by` does not attribute, because agents act through the owner's account, so no agent merges a held pull request without a clearance at its head.
- Retired verdicts, refused by every reader: `APPROVE-AND-MERGE-BOUNDARY`.
- Canonical source: the `github` skill. A project brief declares only its loop model, its integration branch if it has one, and its boundary triggers.
<!-- merge-authority:end -->

(Infrastructure repos, both models: format + validate + policy scan + a reviewed plan; apply only on merge, pipeline-only.)

#### Where enforcement lives
- **Hooks** (deterministic, fire on every relevant action): fast local feedback — formatting, lint-on-edit, guardrails. Shipped close to the agent.
- **CI required checks** (the blocking source of truth): coverage, quality gate, security, and the regression — on the promotion PR under `gitflow-multi-env`, on the PR to `main` under `trunk-single-env`. These are what actually gate merges; the agent's job is to make them green and report the evidence, not to *be* the gate.
- **Pipelines are independent per repo** — never trigger one repo's pipeline from another.

The agent's contract: self-verify against these locally, show the real output, and only hand the human the residual — the judgment calls and the go/no-go.

### Part II — The concrete gate policy (stack-agnostic thresholds)

**Framework-agnostic, and stack-agnostic on purpose.** Where Part I says a slice must have "coverage
≥85%" and "the regression passes," this is the actual policy that satisfies those lines — the gate
list and the thresholds, specialized per stack only in the runner configuration, never in the number.
Originally extracted from the former `backend` family's `coverage` skill (#230) precisely so this
policy did not get pulled into the backend reference pattern (a BFF-on-Lambda architecture with no live
consumer) and so `quality-assurance` could preload it on every merge request regardless of which stack,
or whether either stack is even backend-shaped — folded into this file at #257 without losing that
independence, since it is now a section of the skill every reviewing persona already preloads rather
than a second file to preload alongside it.

CI **blocks deploy** if any gate fails — no artifact upload, no CDN invalidation, no function update.
IaC has its own gate (`checkov`; see `/terraform`) and is not covered here.

**Quality — identical on both sides:** lint (zero errors), typecheck (zero type errors). No variation —
these are the cheapest gates in the set and the ones most often made advisory "for now".

**Test — one threshold, two kinds of proof.** **Unit coverage ≥ 85%** on lines/functions/branches/
statements, on **both** sides; below threshold blocks. The number is deliberately the same so neither
stack can argue it is the special case. Above the unit line the stacks diverge, because what counts as
*the behaviour actually working* differs — for this backend, that is unit/integration via vitest (see
the Framework section) plus an **API/contract run** — the Postman collection executed against a deployed
API: 401 without a bearer token, 200 with it, schema checks (see the Contract tests section). **Only
what exists is required** — a service with no browser surface owes no E2E journey, but the row that
*does* apply is blocking, and "not applicable" is a claim to be checked once, not a default answer.

**Security — same four checks, different location for the secret.** Dependencies: block on
high/critical advisories, dependency review and automated update PRs. SAST + quality gate: the
static-analysis quality gate blocks merge and imports the unit-coverage report, so SAST, coverage and
smells are judged together — the mechanics of that import are in the *Tool section* below (they were in
the former `devops` skill until #97 merged them here). Secrets: secret scanning,
nothing sensitive committed — on the server a sensitive value is fetched at runtime from a secret store
(see the Secrets section); in a browser bundle there is no such place at all, so client configuration is
non-secret by construction (see the Config section). Automated review: an automated code-review action
on every pull request, advisory rather than blocking.

**Conventions:** do not lower a threshold to go green — fix the gap; an assertion that cannot fail is
worse than no assertion (coverage counts lines executed, not behaviour verified).

#### Decision & trade-off
- **One threshold across both stacks, rather than tuning each.** *Why:* a per-stack number invites the
  argument every time a suite is inconvenient. A single shared number converts a recurring negotiation
  into a one-time decision. *Trade-off:* it is arbitrary for at least one of the two stacks, and it will
  occasionally be too strict for glue code and too lax for a core module.
- **Gates block the deploy rather than warn.** *Why:* an advisory gate is a gate that is red on the day
  it matters and has been red for weeks. *Trade-off:* a flaky suite can stop a correct change, so
  flakiness has to be treated as a defect in the gate rather than a cost of having one.
- **Coverage is imported into the SAST gate rather than checked separately.** *Why:* one verdict, one
  place to look, smells cannot be traded off against coverage silently. *Trade-off:* an outage or
  misconfiguration in that one service blocks every merge.
- **This policy folded into the CI/CD-gates skill rather than staying a standalone `coverage` skill (#257).**
  *Why:* the owner's call, made once the rename that produced that skill's name (#255) put it next to a
  near-identically-named skill. *Trade-off:* named and accepted at filing — the preload-independence
  rationale the extraction bought at #230 is now carried by this file being one preload rather than two,
  not by a separate file; see the note opening this Part for how that preload wiring was re-verified
  rather than assumed to still hold.

#### Pros & cons (of the concrete policy)
**Pros:** deterministic merge gate, one policy, one place to change it; unit + contract + SAST together,
so a change that is covered but broken still fails; framework-agnostic — the policy survives changing
the runner.
**Cons:** an 85% threshold can incentivize trivial tests that raise the number and assert nothing; gates
add latency to every merge, including the ones that could not possibly break anything.

## Tool section — SonarCloud

Everything below is specific to SonarCloud. A tool switch replaces this section only. It was the
*SonarCloud — the quality-gate mechanics* section of the former `devops` skill until #97 merged it here,
so the gate policy and the tool that enforces it are one skill.

SonarCloud runs on every pull request and on push to the long-lived branches as the **Quality Gate** —
static analysis (bugs, code smells, **vulnerabilities/SAST**, security hotspots), coverage and
duplication. A failing gate **blocks the merge and the deploy**.

#### Analysis mode — CI-based, never Automatic
Analysis runs **in CI**, not as SonarCloud Automatic Analysis. **Automatic Analysis must be OFF** per
project, or the CI scanner is rejected.

#### Setup (per repo)
- `sonar-project.properties`: `sonar.projectKey`, `sonar.organization`, `sonar.sources` (plus
  `sonar.tests` and `sonar.coverage.exclusions` for code repos).
- Coverage import (code repos): `sonar.javascript.lcov.reportPaths=coverage/lcov.info`, produced by the
  test step (covers TS/TSX too). Infrastructure repos have no coverage.
- Secret **`SONAR_TOKEN`** — **per repo under a personal account**, since organization-level secrets do
  not exist there; under an org, define it once and grant it to the repos that need it. *The cost of the
  personal-account shape is rotation:* one token change is N repo edits, so keep a list of the repos
  that hold it. Same secrets standard as `/github-actions`.
- **A repository with nothing to analyze is not a Sonar project** (a library of Markdown guides).

#### The CI step
The legacy `sonarcloud-github-action` is **deprecated/archived**; use the unified scan action. One step
both scans and gates through `qualitygate.wait` (no separate quality-gate action):
```yaml
- uses: SonarSource/sonarqube-scan-action@<sha>   # v7, pinned to a full commit SHA (/github-actions)
  env:
    SONAR_TOKEN: ${{ secrets.SONAR_TOKEN }}
    SONAR_HOST_URL: https://sonarcloud.io   # SonarCloud host
  with:
    args: -Dsonar.qualitygate.wait=true     # poll + FAIL the job on a red gate
```
Checkout needs `fetch-depth: 0` (full history → accurate new-code and blame attribution). Code repos
run it **inside the build/test workflow** after lint, typecheck and tests, because it consumes their
`coverage/lcov.info`. An infrastructure repo runs it in a **standalone `sonar.yml`**: no coverage to
consume, and it must not trigger the cloud plan on push. There SonarCloud's IaC analysis scans the
Terraform **in addition to** `checkov`; the two are complementary.

#### Gate wiring and thresholds
- The built-in **"Sonar way"** gate (default) on **new code** (clean-as-you-code), including **Coverage
  on New Code ≥ 80%**.
- `qualitygate.wait=true` fails the *job*; to actually **block the merge**, the workflow check (`ci`
  for app repos, `sonar` for an infrastructure repo) must also be a **required status check** (`/github-actions`).
- The test runner still enforces the local **≥85%** on the whole codebase as a fast pre-check; Sonar owns
  the authoritative gate on **new code** (≥80%). Two scopes, not a contradiction.

#### Diagnosing a red gate
The gatekeeper returns the **cause** of a red gate, not the colour. Read the failed **condition** first
(the scan step's log prints the gate status and links to the analysis; the pull request's Sonar check
names the conditions), then match it:
- **Coverage on new code is 0% or implausibly low** → the coverage report was not imported: the test
  step did not write `coverage/lcov.info`, or `sonar.javascript.lcov.reportPaths` points elsewhere.
  Fix the import, not the threshold.
- **Coverage below 80% with the report imported** → new lines are untested. Add the tests.
- **New-code issues attributed to old code, or the reverse** → a shallow checkout; set
  `fetch-depth: 0`.
- **The scanner is rejected before analysing** → Automatic Analysis is on for the project, or
  `SONAR_TOKEN` is missing or expired in this repo.
- **Bugs, vulnerabilities, smells or duplication on new code** → fix them in the diff. A security
  hotspot is reviewed in SonarCloud by a human; marking one safe is a judgement to state in the
  verdict, never a silent way to go green.
- **Never lower the gate or exclude a path to go green.** That is a change to the gate, reviewed as
  one.

**Trade-offs:** SAST, coverage and smells in one gate that blocks merge, free for public repos, with
trend tracking — against false positives to triage, another account and token to manage, and
thresholds that need tuning.
