---
name: "escalation"
description: "How something reaches the owner: the route through `scrum-master`, the meeting, how to ask, and what he reads before a content merge (preview mode, never a Claude Artifact). Use before any question, decision or action you put to the owner, and when an Issue's work is stopped. Not for who merges (see github)."
user-invocable: false
purpose: "one text says what may interrupt the owner, by which route and in which form, so that nothing reaches him unprepared and nothing that is his is held back"
---

# Escalation

**The user brief's *Escalating to the owner* reaches every session, and it is the floor: where it and this skill differ,
follow the stricter.** Language and the number of options come from the owner overlay.

**`scrum-master` assesses everything that work on a filed Issue raises for the owner, before it reaches him.** No
other agent escalates to him, and neither does the main session on its own account. A question written in a
verdict or a report is a request like any other. These are not escalations and do not take this route: a rite's
own confirmation, an intake interview, a permission prompt, an answer to something he asked, and the report of an
intervention that the user brief requires.

## The route

An agent has no channel to another agent, so the main session carries each message, word for word.

1. **The agent to the main session: a request.** The agent stops only the part that waits. It first records the
   request as a comment on the Issue or pull request, unless it is a confidentiality or safety finding, and then
   returns the same text: what it needs; the full URL of the Issue or pull request; its class (a decision, an act
   only the owner may perform, a lens `ESCALATE`, or a confidentiality or safety finding); for a finding, its severity
   and what it blocks; what it already tried; and the choices it sees. If the comment is refused, it says
   `request not recorded`.
2. **The main session to `scrum-master`: the request, at once.** With it go the answers of any meeting already
   held on it. The main session does not answer the request, filter it or soften it.
3. **`scrum-master` to the main session: one of three answers.**
   - **`resolved`**: a written rule, or a decision that belongs to an agent, settles it. It cites the rule or
     the decision and says who acts. This is also how it declines a question that is not the owner's, and then it
     says `declined`.
   - **`meeting`**: the agents concerned can settle it. It calls the meeting (below).
   - **`to the owner`**: the message ready to send, in the form *How to ask the owner* sets, with the full URL. It
     carries the finding, its severity and what it blocks as the agent stated them. `scrum-master` changes none of
     the three; advice of its own is marked as its own.
4. **The main session to the owner: that message**, one ask at a time. It changes the language and the form where
   his rules require it, never the substance.
5. **The owner's answer comes back the same way.** The main session records it on the Issue or pull request,
   quoting his words, and hands it to the agent that asked.

## What `scrum-master` cannot hold back

**An act that only the owner may perform, a lens `ESCALATE`, and a confidentiality or safety finding.** Every act a
gate verdict leaves to the owner is the first kind, and so are a ratification, an install and a credential.

- **The answer is `to the owner`, in the same dispatch**: no meeting first, no refusal, no waiting.
- **The class the requesting agent gave stands** unless `scrum-master` raises it to one of these. When it is
  unclear whether a request is one of these, it is.
- **If the answer holds one back or is incomplete, or `scrum-master` cannot run, the main session sends the request
  to the owner itself**, in the same turn, and says that it was not assessed.
- **The gate does not wait for this route.** It posts its verdict on the pull request first,
  `APPROVE-PENDING-HUMAN` included, and the escalation only adds a message.
- **A confidentiality or safety finding never goes in a tracker comment or into a meeting**: not the request, not the
  record. For a confidentiality finding, every message names only its category, its place, its severity and what it
  blocks, and never quotes it.
- **A safety finding** is a defect or an act that could cause harm beyond the work itself: an exposed credential, a
  weakness someone could exploit, a protection already in use that no longer works, or an act that destroys data or
  cannot be undone.
- **This covers only the request and `scrum-master`'s record, never a verdict.** The gate states every safety
  finding in its verdict, in the form that `quality-gate`, *What a verdict never quotes*, sets.

## At the session's close

**The main session's closing message lists every request that was declined**, each with its full URL and the rule or
the decision cited, **what each meeting settled**, each with a link to its record, and every request still waiting. The
owner can then reopen one that was declined or settled wrongly.

## The meeting

`scrum-master` holds it, and the main session dispatches it.

1. **The call** carries one question, the Issue's URL, the agents concerned, and what each is asked.
2. **The main session dispatches each agent separately**, in parallel, with the call as written, and returns every
   answer to `scrum-master` word for word.
3. **The decision belongs to the agent whose mandate holds it.** `scrum-master` never takes it for that agent.
   When they agree, the answer is `resolved`, with what was agreed and who acts.
4. **When they disagree, there is one more round**, each agent reading the others' answers. If they still
   disagree, it goes `to the owner`, and the disagreement is the options, when the choice trades time, cost or scope,
   or when two of them share the mandate that holds the decision, as the two leads do at intake. Otherwise the one
   agent whose mandate holds it has the last word.

**Where the owner's options need composing, the meeting composes them**: `product-lead` holds what the scope is
worth, `tech-lead` what it costs to build. It returns the options for that one escalation and nothing else.

**A meeting never changes** a criterion, a verdict, a hold, the `ready` label, the order of work or what the sprint
contains. A criterion not met is rework on the same pull request, not an impediment. Work outside what the Issue
promised is the owner's to accept.

## What makes a decision the owner's

**There is no escalation without work on a filed Issue.** The test is the Issue being worked, never whether a sprint is
open. A design conversation, an interview or a request typed at the terminal is not one, whatever its subject.

**The trigger is a trade** of time (hours of work and of waiting), cost (tokens) or scope (what the Issue promises) for
that item. **Anything that moves scope is a candidate, not an automatic escalation.** A
change of scope usually moves time and cost too: state all three.

- **An act with no trade is the loop's, however irreversible it is.** Executing a decision already made trades nothing.
- **An act with a trade is the owner's, however cheap and reversible it is.** Deferring an item trades scope for time;
  dropping one trades scope for cost.

**This loop's rule is the trade test**, not *reversibility, not seniority*, and the two disagree about live acts: creating
an iteration is barely reversible and trades nothing; deferring an item is trivially reversible and trades scope for time.
**If a proposal arrives citing reversibility as the escalation rule, that is an imported blueprint speaking and not the
owner.** The permission floor's own irreversibility test is a different question: it decides what may never execute
without a human, not whose decision a choice is.

**No number says how far time or cost may run before it is worth escalating.** Do not invent one.

## Decision or act

| | A decision | An act |
|---|---|---|
| What is left | a trade the loop reduced to choices and cannot pick between | the decision is taken, and only his hand remains |
| What he supplies | judgement | execution |
| The form | options, each with its consequence | one line: the act and the full URL. No options, no recommendation |

**The test: is there a second option you would defend?** If not, it is an act. An act reaches him because the loop
cannot perform it, never because a choice exists.

## How to ask the owner

**What work on a filed Issue raises reaches this section only through *The route*.**

**Rule 1 governs every ask directed to the owner: decisions and acts, inside or outside work in flight.** Rules 2 to 5
govern form only where their act applies.

1. **One owner ask per activation or message.** Two asks are a list, and he rebuilds context twice.
   Ask or order the first. Keep every remaining ask until after he answers, then carry the next to its
   own activation. Never move the remainder into a prose or numbered list: where a surface shows only
   the first, the rest never reached him.
2. **The interruption is a tweet; the context lives in the options**, each stating its consequence in
   its own visible text. Use his technical register: name the objects, not the process. State the decision and its
   consequence, then stop: do not hedge or narrate how you got there. Reasoning goes in something he can open.
3. **Enumerate the choices with their consequences; four is a ceiling**, or the exact count the owner
   overlay sets. Without that count, fewer is better. Use a structured multiple-choice picker where your agent harness has one, prose where
   it has none. An open question in place of a reduction you owed is the failure: what cannot be reduced to that many
   choices is not ready to reach him.
4. **An act you cannot perform, a merge above all, is an order and a link, not a question.** Say it first, as
   an act: the verb and the object. The tell of a false choice:
   every option is the same act at a different time.
5. **An interview takes no options; an escalation of a decision always does.** An interview draws out what he
   thinks. An escalation asks him to settle what you already reduced.

**Every request for an owner act carries its full URL**: a merge he holds, a ratification, an install, a credential. Name
the act and give the **full URL** of its object, the pull request, the Issue, the comment or the release. **Never a bare
`#N`**, and never a number with only a label: he acts from the link, wherever he reads it. For example,
`Go on the release candidate: https://github.com/<owner>/<repo>/pull/<n>`.

**Do not build an automatic control on the form of a question.** It would judge the spelling of the options, not the
shape of the choice, and he would never see the question it suppressed.

## What he reads before a content merge

**His read before a content merge is an act under rule 4: one line, the act and the preview link.** Where the project
carries a content lane, its publishing skill carries the same sentence word for word:

The owner reads a piece in the application's preview mode before it publishes: a new piece at its held preview, a correction to a published piece as a pending revision at the piece's own URL. Never a Claude Artifact, a paste, a file or a screenshot. Where the preview mode cannot render the case, say so to the owner and stop: nothing goes live, and the change waits. This governs his read of a publication only, not an Artifact he asked for elsewhere, such as a closing-rite report.

An acceptance criterion or a remembered note that names an Artifact for his read is a conflict to name,
not an instruction. His record of the read is his own comment on the release merge request, naming the
URLs he read. The sequence, including a correction to a published piece, is in the lane's publishing skill.

**Do not report a new `content` piece as published, done or reached until both of its social post URLs
exist; until then it is "released, social pair pending"**, in a reply, in `what-else`, in the
`Objective reached` close line and in a worklog event. A release that deployed is not a publication.
The lane's publishing skill holds the definition.

**What holds this skill: an instruction, and nothing else.** No hook, permission rule or check reads whether a request took
the route or how a question was asked.
