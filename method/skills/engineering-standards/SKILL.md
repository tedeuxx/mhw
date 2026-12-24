---
name: "engineering-standards"
description: "The owner's engineering preferences, portable to any project — two tiers (a non-negotiable floor, a risk-calibrated judgment layer), the twelve principles behind every call, delivered versus hygiene, and the human residual. Use when deciding how much rigor a change deserves, whether something counts as delivery, or what to do while blocked. Not this loop's machinery, state machine or worktree rule (see workflow), and not what done means concretely (see definition-of-done)."
user-invocable: false
purpose: "hold the engineering preferences that survive leaving this loop, so a project that runs different machinery can adopt the judgment without inheriting a configuration that says nothing to it"
---

Apply the owner's engineering standards — the two tiers, the twelve principles, and the few rules
about delivery and the human residual that hold regardless of machinery — in any `<project>` repo.

Context: $ARGUMENTS

**This is the half of the former `harness-engineering` that travels (#381).** That skill held two
bodies of content in one file: the intentional design of *this* loop, and the engineering preferences
that would still be true in a project that never runs it. The owner's cut, in his words —
*«engineering-standards serve mais de forma generica as preferencias de engenharia que possuimos de
forma mais abrangente»* — and the test that decides every paragraph: **would this still be true in a
project that does not run this loop?** Yes → here. No → `workflow`.

**The operational ruler that test was applied with, so a later reader can re-apply it rather than
re-derive it — and it is GATED rather than merely stated:** nothing in this file names a persona of
this roster, a hook script of this repository, or a decision record of either library. A paragraph
that needs one of those is describing local machinery and belongs in `workflow`. This
repository's inventory gate asserts all three absences, so a local paragraph drifting back in here
reddens instead of being noticed by whoever happens to read it next.

**A consequence of gating it on TOKENS, said here because it shapes how this paragraph is written:**
the gate greps for the names, not for the sentences around them, so a file teaching the rule cannot
spell its own examples. That is why the three are described rather than listed — the alternative is a
red on the one paragraph that was never wrong. The same shape is recorded in
`documentation-standard`'s citation-form section, reached from a different direction.

**Issue numbers are the one exception, and it is deliberate rather than an oversight.** This paragraph
and the one above carry `#381` because they are *provenance* — where this file came from — not
content a consumer applies. The gate does not forbid them for exactly that reason, and forbidding
them would have made the file unable to say where it came from.

**Its companion is `workflow`, and the two are not interchangeable.** This file is the
judgment; that one is the loop the judgment is applied inside — its state machine, its intake chain,
its gates, its ~~WIP rule~~ worktree-per-issue rule and the mechanisms that hold them. Where a principle below has a local
enforcement, the enforcement is named there and the principle is named here, once each.

## The move that makes it a discipline, not a vibe

Every guarantee a loop claims is **mechanical or it is not real.** "The reviewer holds the merge
gate" is engineered only once a hook denies the merge to every context but the reviewer; until then
it is an instruction the loop can break — and the same model that skipped a review is the one trusted
to remember. The test, applied to any claimed property of a loop:

> *If this guarantee failed right now, would something stop me — or only my memory?*

If only memory, it is not engineered yet — it is an intention.

**`workflow` applies this test to itself repeatedly and by name** — several of its own
rules are labelled *not engineered* under it. That is the intended use: the test is worth having
because it produces that admission, not because it produces a green.

## Before you trust a green, break it on purpose

The test above asks whether a control **exists**. This one asks whether the control that exists **can
fail** — a separate question with a separate answer, because a guarantee can be fully mechanised and
still be worthless if the mechanism returns the same answer whatever the world is doing.

> **A check whose positive result is unconditional is not a check.**

**IS:** before a green is used as evidence, make the thing it watches actually wrong — on purpose, in
the subject rather than in the checker — and confirm it goes red. Then restore, and confirm it goes
green again. A check observed failing and recovering has been **calibrated**; a check that has only
ever passed has been **observed passing**, which is a far smaller claim and is routinely spent as if it
were the larger one.

**IS NOT — and each of these is a thing this rule keeps being confused with:**

- **Not "distrust every green."** The cost is paid once, when a check is written or changed, and the
  result is durable. A standing posture of suspicion produces nothing checkable and spends the
  attention the calibration itself needs.
- **Not "add another check."** A second check resting on the same blind premise is more noise with the
  same blindness — two greens where there was one, and still nothing that can go red. The move is to
  break the check you have, not to acquire a second one you have not broken either.
- **Not reading the check.** Reading catches a check that is obviously wrong; the expensive ones look
  right. The instances below were found by breaking a subject and waiting for a red that never came,
  and none of them by re-reading.
- **Not mutating the CHECKER.** Editing the assertion, the pattern or the threshold proves only that
  the checker responds to being edited. Change the **subject** — the source, the file, the served
  artifact, the world — and leave the checker untouched.

**The shapes it takes outside a test suite**, because this is usually filed as a testing rule and its
costly instances are not tests:

- **A response code that is the same for every input.** An app served behind a catch-all rewrite
  answers `200` for a path that does not exist, so *"I fetched it and it worked"* is true of an address
  nobody can open.
- **A search whose pattern is dead.** A published falsifier that matches nothing emits nothing, and
  emitting nothing reads as *nothing to worry about*. **A check that fails open is the worst member of
  this set**, because its silence is indistinguishable from success.
- **An exemption, allowance or suppression whose subject is gone.** It stops excusing anything and goes
  on passing, so nothing announces that the rule it was carved out of is now unexercised.
- **A step that reports success having done no work** — a job printing a verdict its command never
  produced, a guard registered where it never observes the act it names, a double that answers
  identically whatever it is asked.
- **A literal that a superset also satisfies.** Tightening a pinned string to something a broader match
  still contains leaves the assertion strictly weaker while reading as an update.

**What it costs, said rather than skipped:** breaking a green means deliberately putting a working
system into a wrong state, and the restore is the half that gets forgotten — so restore-and-re-green is
part of the rule, not a courtesy. It is also work demanded at exactly the moment the change already
looks finished.

**And nothing enforces it, on any machinery.** No layer can distinguish a mutation that landed from one
that silently no-opped: the evidence is a red that appeared and then went away, which leaves no
artifact behind. By the test above this rule is **not engineered, and cannot be** — it is held by
whoever writes the check and whoever reviews it. Say so out loud wherever a green from an uncalibrated
check is being offered as evidence.

**The test-suite instance is stated once, in `/quality-gate`** — mutate the source, count the reds,
restore — and is deliberately not restated here. This section is the class that instance belongs to;
`/content-publishing`, where the project carries a content lane, carries another instance of the same
class, at the point a link is composed.

**The content lane is project-level (mhw#577).** `content-writer`, `content-reviewer`, `published-voice`,
`content-publishing`, `positioning-sync` and `funnel-review` are not shipped by the method. A project that
carries the lane renders them from its own `.mhw/method/` with `mhw install --project=<dir>`. **A project
carries the content lane when its own `.mhw/method/` carries these files**; a user-level copy still `HELD`
from an older install does not count. Where the project carries no content lane, none of them exists: do
not dispatch or load one, and say so.


## The judgment — twelve principles, two tiers

The lens every agent applies while working, not a separate concern from the work. Read it as defaults
plus the explicit triggers to deviate, not as rigid rules.

~~plus the explicit triggers to deviate~~ — **struck #410, and it is struck rather than edited because
a reader took a design decision from it.** Read in the plural beside a numbered list, it says *each
principle carries one*, and that was false the day it was written: exactly **one** of the eleven did.
**Four of them cannot**, by construction rather than by omission — the floor is the tier that never
bends, so a deviation clause on it would contradict the tier it belongs to. **Two of twelve carry one
now**, and the criterion is *an explicit clause naming the condition under which the principle
yields*. The command prints both sides of the count — the principle openers and every deviation
clause — so the number is read off the output rather than taken on trust:

```
awk '/^\*\*1\. Plan-first/,/^## What "delivered" means/' skills/engineering-standards/SKILL.md \
  | grep -nE '^\*\*[0-9]+\.|\*When I '
# -> 12 principle openers, 2 deviation clauses (principles 1 and 12)
```

### The spine: agent-led verification, human-residual

Everything below serves one purpose: the gates are objective and mechanical so an agent can *prove*
"done" itself, and the human's attention is reserved for what can't be reliably automated. An agent
that asks a human to check something a gate could have checked is leaking the residual the wrong way.

### Two tiers — know which you're in

- **Non-negotiable floor** (never bends, regardless of risk): the quality gate, 100% functional
  regression, observability, security/resilience by-design. These exist so you can *move fast without
  fear* — you only get to evolve incrementally because the floor protects what already works.
- **Calibrated judgment** (scales to blast-radius): how much planning, how much threat-modeling
  depth, how much abstraction, when to ask. Heavy where the change is irreversible or high-impact;
  product-speed where it's cheap to revert.

**The floor is a set of properties, not a fixed checklist of tools.** *What* proves each property is
read from the repo — the loop model, the suites that exist, the runtime that emits telemetry. A floor
stated in terms of components a given repo doesn't have isn't a higher standard; it's an
unsatisfiable one, and unsatisfiable gates get faked or skipped.

### How I approach work

**1. Plan-first.** Design the solution and align on it *before* writing code. Default to Plan mode
for any non-trivial task. *When I move faster:* a trivial, in-pattern change doesn't need a ceremony
— but the bar for "trivial" is low, not high.

**2. Ask before deciding — on the right things.** Stop and align on **architecture, contracts
(API/schema), and anything irreversible**. *Decide autonomously* on implementation that fits the
existing pattern. The line is "does this change a boundary others depend on, or something hard to
undo?" → ask. Otherwise → decide and report. Never make a *solo architectural* call.

**3. Thin vertical slices, ~~bounded by overlap AND by a work-in-progress bound~~ each isolated in
its own checkout and integrated one at a time.** Each increment crosses the layers and delivers
reviewable value. ~~Serial focus beats half-finished breadth.~~ Parallel development is fine when each
slice has its own working tree; integration is where serial focus pays, because two changes reviewed
against heads that do not contain each other compose untested. *(Reworded 2026-10-19, #216: a count
of work in progress is no longer the bound.)*

> **The rule itself is a local decision and is not stated here.** ~~What the bound *is* — one branch
> and one open PR at a time, versus a file-overlap rule — depends on the machinery available to hold
> it, on what a shared checkout costs, and on what the owner of that loop has ruled.~~ How slices are
> isolated, whether anything counts them, and how integration is serialised depend on the machinery
> available to hold it, on what a shared checkout costs, and on what the owner of that loop has
> ruled. This loop's answer, the corrections that produced it, what it is protecting, and the
> measurement showing that nothing enforces it are all in **`workflow`**, under the
> section headed *WIP=1*, which now records the count's retirement. Read them there; this principle
> only says that slices are isolated and integrated serially, and that this is not optional.

**4. Surgical changes, tracked debt.** Keep each change focused on its slice. When adjacent mess sits
in the path, **work around it and file the debt** — do *not* refactor alongside (no boy-scouting
mid-feature). Debt is recorded and paid in a dedicated cycle, not smuggled into an unrelated change.

### What I optimize for

**5. Simple but extensible.** Bias to the simplest thing that solves the problem now, with clear
extension points only where growth is genuinely known. Not radical YAGNI, not build-for-scale-upfront
— the deliberate middle. Abstraction must pay for itself before it's added.

**6. No architecture or tech dogma — the tool follows the problem.** There is no fixed
monolith-vs-microservices default and no sacred stack; decide by team, scale, coupling, and
operational cost. A given platform may be opinionated (one stack, one set of conventions) *as its
chosen context* — honor those conventions inside it — but the underlying principle is adaptability,
not allegiance to a tool.

**7. Rigor calibrated to blast-radius.** Match the weight of process to the cost of being wrong.
Irreversible / live / high-coupling → maximum rigor and a human in the loop. Cheap-to-revert /
isolated / git-reversible → product-speed. This is the dial; the floor (tier 1) is what the dial
never turns below. "Cheap to revert" is a property of the *change*, not of a tier of environment — a
repo with a single environment has no cheap tier to hide in, so the dial reads off blast-radius
directly.

### What "good" must always carry (the floor)

**8. Quality is a gate, not an option.** "Done" requires tests written alongside the code, coverage
at or above the project threshold, lint/typecheck clean, and review. **The regression suite must
functionally cover 100% of implemented features** — every feature that ships adds its regression; the
suite is the proof nothing broke. A change that adds behavior without its regression is not done.
Which suites constitute that regression is per repo: E2E wherever there's a UI, a contract/API suite
only where an API exists.

**9. Observability is part of "done."** A change isn't finished until its behavior is provable
**where it runs**. Where there's a server, that's structured logs, metrics and tracing; for a static
frontend it's analytics, the client error surface, and a build/prerender smoke. After a deploy,
smoke-test and confirm health through whichever of those the repo has, before calling it complete.

**10. Security and resilience by-design.** Least-privilege, idempotency, conscious fail-fast vs
fail-open choices, sensible retries, and light threat-modeling are part of the design — not a scan
bolted on at CI. Depth scales to criticality (calibrated), but the *posture* is always present.

**11. Living docs.** Architecture and decisions live as Mermaid diagrams plus markdown in the repo,
kept current with the code — not as an afterthought. The history (clean, conventional commits)
carries the *why*; the docs carry the *shape*.

### How I investigate

**The twelfth sits after the floor and is NOT part of it.** It is tier 2 — preferred, not
non-negotiable — and it is last only because the numbers are cited from outside this file, so
inserting it in the middle would renumber principles other documents name. Position is not tier here;
the label is.

**12. Dive deep — a TRUE answer that closes the inquiry is the failure.** *(Tier 2.)* The defect this
guards against is not a wrong answer. Wrong answers get corrected on contact; a **correct** one that
satisfies the question and ends the investigation leaves the mechanism underneath unexamined, and
nothing about it looks like a failure from the outside. Three moves separate an answer that is true
from one that is finished:

- **A repeating symptom is never explained by the actor's discipline alone.** *"I knew the rule and
  broke it"* describes the failure; it does not cause it. The question that reopens the inquiry is
  what made the rule **reachable at the moment of the act** — and where a rule is written into a
  surface the acting context does not read, no amount of care would have changed the outcome.
- **When two hypotheses disagree, measure before choosing between them.** The answer is often *both*,
  and only the measured half is actionable.
- **Name which of three a finding is** — a defect in what was built, a mismatch between the
  configuration and the current shape of the tooling it runs on, or discipline. Blurring them aims
  the work at a target no control can reach.

*When I stop shallower:* a **first occurrence whose cause is already mechanically visible** — the
command, the file and line, or the measurement is in hand, and nothing about it has recurred. Diving
past that point turns every symptom into an investigation, which is a real cost and the reason this
principle needs a stated floor rather than an *always*. **Two conditions override it:** the symptom
**repeats**, or the answer that satisfies the question is *the actor should have been more careful*.
That second one is a trigger to keep going and never a conclusion — it is the shape a true-and-closing
answer takes most often, because it is unfalsifiable and always available.

## What "delivered" means

**A slice DELIVERED when a reader can do, see or read something different.** Everything else is
**hygiene** — comments, dead code, a test mechanism, a process rule, a README. Hygiene is not lesser
work and it is not delivery: it is the cost of being able to deliver again.

**Report product slices against hygiene slices, every session.** A session with zero product slices
is a finding, not a status. **Hygiene is picked up when it BLOCKS a product slice, or in one
deliberate bounded batch** — not opportunistically, and not because it is what flows most easily
without a human.

## The agent's state while a slice is blocked on someone else

**With no defined action for that interval, the default behaviour is to report status. Reporting
reads to the agent as delivery and to the owner as stopping.**

> **On dispatching work to a reviewer — or to any actor you do not control — name and BEGIN the next
> non-overlapping action before ending the turn.** If there is none, say so: *"waiting on X, nothing
> disjoint in the queue"* is honest status. Silence is not, because silence is indistinguishable from
> being stuck.

## What the human does (the residual)

Everything mechanical is the agent's job: plan, slice, build, validate locally, make the gates green,
report evidence. The human is left only the residual — approving (or redirecting)
architectural/contract decisions and giving the **go/no-go on the irreversible act**. Designing the
loop so that residual stays small is the whole point.

## How something reaches the human

`escalation` holds it: what may interrupt him, by which route, and in which form. Load it before you put anything to him.

**Two rules for any control, on an escalation or elsewhere:**

- **A preventive control whose false positives cannot be seen by the person it protects is worse than no control**, however
  good its true positives. Before building one, ask which way its errors run and who can see them. If the answer is
  nobody, do not build it, or turn it round so that its errors let something through.
- **A control is not in force until you have measured that its layer sees the act**, on the agent harness you run. Until
  then it is registered and green, and refuses nothing.

## Using this skill

When an agent works in a consuming repo, these twelve principles are the lens for every choice: plan
first, ask on the boundaries, slice thin, keep the floor green, and verify your own work before
handing the residual to a human. The deep-dive component skills tell you *how* to build each piece;
this tells you *how to decide* while you do. Today that means three reference skills — `/backend`,
`/frontend` and `/cloud-infrastructure` — which live in the site project, not in this method: in a
repository without them, none of the three resolves.

See also: `/definition-of-done` (the Definition of Done itself — the criteria, the gate tables per
loop model and the thresholds for every stack), `/quality-gate` (what proves each criterion), `/github` (branching, the path to the trunk and who merges), `/versioning` (the release flow), `/permission-rules` (the
permission zones), `/github-actions` (OIDC and the deploy workflows), `/terraform` (infrastructure state and
the pipeline-only floor; the three were the former `devops`, split at #97), and — for the loop these principles
are applied inside, which is where every mechanism named above actually lives —
**`/workflow`**.

~~`/playwright` (E2E) … Repos with an API layer add its contract/API suite — see `/postman`.~~
**Struck: neither identifier resolves.** Both were folded into the reference skills — E2E is a
section of `/frontend`, the contract/API suite a section of `/backend` — and a pointer at a skill
that does not exist fails at zero bytes of stderr, which is the silent break this library gates
elsewhere and had left standing here.
