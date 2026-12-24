---
name: "engineering-standards"
description: "The owner's engineering preferences, portable to any project — two tiers (a non-negotiable floor, a risk-calibrated judgment layer), the twelve principles behind every call, delivered versus hygiene, and the human residual. Use when deciding how much rigor a change deserves, whether something counts as delivery, or what to do while blocked. Not this loop's machinery, state machine or worktree rule (see workflow), and not what done means concretely (see definition-of-done)."
user-invocable: false
purpose: "hold the engineering preferences that survive leaving this loop, so a project that runs different machinery can adopt the judgment without inheriting a configuration that says nothing to it"
---

# Engineering standards

How to decide while you work, in any `<project>`.

Context: $ARGUMENTS

**What belongs here:** what would still be true in a project that does not run this loop. This text names no agent of the
loop, no hook and no decision record. Local machinery is in `workflow`.

## Is a guarantee real?

> *If this guarantee failed right now, would something stop me — or only my memory?*

A guarantee is mechanical, or it is an intention. Say which one it is.

## Before you trust a green, break it on purpose

> **A check whose positive result is unconditional is not a check.**

Before you use a green as evidence, make the thing it watches wrong and see it go red. Then restore it and see it go
green again. The restore is part of the rule.

- **Change the subject, never the checker**: the source, the file, the served artifact. Editing the assertion proves only
  that the assertion can be edited.
- **Do it once**, when a check is written or changed. It is not a standing distrust of every green.
- **Do not add a second check in place of breaking the first.** Two checks on one blind premise are blind twice.
- **Reading the check does not replace breaking it.** The costly ones look right.

Outside a test suite, look for these:

- a response code that is the same for every input, such as a `200` behind a catch-all rewrite;
- a search whose pattern matches nothing any more: its silence reads as success;
- an exemption whose subject is gone, and that still passes;
- a step that reports success and did no work;
- a literal that a broader match also satisfies.

Nothing enforces this, on any machinery. Where a green comes from a check nobody has seen fail, say so. For a test suite,
the method is in `quality-gate`, *Every assertion can fail*.

## Two tiers

- **The floor never bends, whatever the risk**: the quality gate, a regression that covers 100% of the features,
  observability, and security and resilience by design. It protects what already works, so you can move fast.
- **Judgment scales to the blast radius**: how much planning, threat modelling and abstraction, and when to ask. Heavy where
  the change is irreversible or high-impact; product speed where it is cheap to revert.

**The floor is a set of properties, not a list of tools.** Read from the repository what proves each one. A floor that
names a component the repository does not have cannot be met, and gates that cannot be met get faked or skipped.

**The gates are objective so that an agent can prove "done" itself.** An agent that asks a human to check something a gate
could check wastes the human's attention.

## The twelve principles

The numbers are cited from outside this file, so they do not change. Principles 8 to 11 are the floor; the others are judgment.

### How I approach work

**1. Plan-first.** Design the solution and align on it before you write code. Use Plan mode for any task that is not
trivial. *When I move faster:* a trivial change that follows the pattern. The bar for "trivial" is low.

**2. Ask before deciding, on the right things.** Stop and align on **architecture, contracts (API or schema) and anything
irreversible**. Decide alone, and report, when the change fits the existing pattern. The line: does it change a boundary
others depend on, or something hard to undo? Never make a solo architectural call.

**3. Thin vertical slices, each isolated in its own checkout and integrated one at a time.** Each increment crosses the
layers and delivers something a reviewer can judge. Slices are built in parallel. Integration is serial, because two changes
reviewed on heads that do not contain each other combine untested.

**4. Surgical changes, tracked debt.** Keep the change on its slice. Work around mess beside it and report the debt. Never
refactor alongside. Debt is paid in work of its own.

### What I optimize for

**5. Simple but extensible.** The simplest thing that solves the problem now, with an extension point only where growth is
known. An abstraction pays for itself before it is added.

**6. No architecture or tech dogma.** The tool follows the problem: decide by team, scale, coupling and operating cost.
Inside a platform that has conventions, honour them.

**7. Rigor calibrated to blast radius.** Irreversible, live or highly coupled: maximum rigor and a human in the loop. Cheap to
revert and isolated: product speed. "Cheap to revert" is a property of the change, not of an environment.

### What "good" must always carry (the floor)

**8. Quality is a gate, not an option.** Tests are written alongside the code, coverage is at or above the project's
threshold, lint and typecheck are clean, and the change is reviewed. **The regression suite functionally covers 100% of the
implemented features**, and every feature adds its own regression. Which suites that means depends on the repository: E2E
wherever there is a UI, a contract or API suite only where an API exists.

**9. Observability is part of "done."** The behaviour can be proven **where it runs**: logs, metrics and tracing on a server;
analytics, the client error surface and a smoke of the build for a static frontend. After a deploy, run a smoke and confirm
health before you call it complete.

**10. Security and resilience by design.** Least privilege, idempotency, a conscious choice between fail-fast and fail-open,
sensible retries, and light threat modelling. The depth scales; the posture is always there.

**11. Living docs.** Architecture and decisions live in the repository as Markdown and Mermaid, and stay current with the code.
The commits carry the why; the docs carry the shape.

### How I investigate

**12. Dive deep: a true answer that closes the inquiry is the failure.** A wrong answer gets corrected. A correct one that
ends the investigation leaves the mechanism underneath unexamined.

- **A repeating symptom is never explained by the actor's discipline alone.** Ask what made the rule reachable at the moment
  of the act. A rule in a text the actor does not read cannot be followed.
- **When two hypotheses disagree, measure before you choose.** The answer is often both.
- **Name which of three a finding is**: a defect in what was built, a mismatch between the configuration and the tooling it
  runs on, or discipline.

*When I stop shallower:* a first occurrence whose cause is already visible: the command, the line or the measurement is in
hand. Two things override that: the symptom **repeats**, or the answer is *the actor should have been more careful*, which is
always available and can never be shown wrong.

## What "delivered" means

**A slice delivered when a reader can do, see or read something different.** Everything else is **hygiene**: comments, dead
code, a test mechanism, a process rule, a README. It is the cost of being able to deliver again.

- **Report product slices against hygiene slices, every session.** A session with zero product slices is a finding.
- **Hygiene is picked up when it blocks a product slice, or in one deliberate bounded batch**, never because it is easier.

## While a slice waits for someone else

**When you dispatch work to a reviewer, or to anyone you do not control, name and begin the next action that does not overlap,
before you end the turn.** If there is none, say so: *"waiting on X, nothing else in the queue"*. Silence looks the same as
being stuck, and a status report looks like stopping.

## What the human does (the residual)

Plan, slice, build, validate locally, make the gates green and report evidence: all of it is the agent's. The human approves
or redirects architectural and contract decisions, and gives the **go or no-go on the irreversible act**.

## The escalation standard

**There is no escalation without a filed item being worked.** A design conversation, an interview or a request typed at the
terminal is not one, whatever its subject. Which route it takes, and through whom, is the loop's own rule.

**The trigger is a trade** of time (hours of work and of waiting), cost (tokens) or scope (what the item promises), for that
item. Whatever moves scope is a candidate, not an automatic escalation; it usually moves time and cost too, so state all three.

- **An act with no trade is the loop's, however irreversible it is.** Executing a decision already made trades nothing.
- **An act with a trade is the human's, however cheap and reversible it is.** Deferring an item trades scope for time.
- This is not *reversibility decides*. A permission floor asks what may never run without a human; this asks whose decision a
  choice is.
- **No number says how far time or cost may run before it is worth escalating.** Do not invent one.

| | A decision | An act |
|---|---|---|
| What is left | a trade reduced to choices the loop cannot pick between | the decision is taken; only the human's hand remains |
| The form | at most four options, each with its consequence | one line: the act and its link. No options |

**The test: is there a second option you would defend?** If not, it is an act, and it rises only because the loop cannot
perform it. Options that are the same act at different times are a false choice.

**For a decision, be short, direct and high-level.** Name the objects, not the process. State the decision and its
consequence, and stop. The reasoning goes in something the human can open. **A question with no options is not an
escalation**: what cannot be reduced to four choices is not ready to rise. Where two opinions disagree, the disagreement is the
options.

## Two rules for any control

- **A preventive control whose false positives cannot be seen by the person it protects is worse than no control**, however good
  its true positives. Before you build one, ask which way its errors run and who can see them. If the answer is nobody, do not
  build it, or turn it round so that its errors let something through. A control on the form of a question fails this test.
- **A control is not in force until you have measured that its layer sees the act**, on the agent harness you run. Until then
  it is registered and green, and refuses nothing.
