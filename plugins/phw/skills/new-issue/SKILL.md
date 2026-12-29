---
# managed-by: personal-multi-harness-workstation-configuration; source: method/skills/new-issue/SKILL.md; plugin phw; do not edit, re-run the installer
name: "new-issue"
description: "Capture a request as a GitHub Issue — search for the decision that already exists, run the intake the issue's type routes to, and open it with the description closed or with the reason it is not. Use when the owner describes something he wants, when work would otherwise start untracked, or when it is unclear whether a request reopens a settled decision. Not for executing issues already filed (see autonomy)."
argument-hint: "<what you want, in your own words>"
user-invocable: true
metadata:
  purpose: "make filing the cheap path, because nothing is worked without an Issue, and requests that nobody filed were the standing cost of that rule"
---

The phw plugin loaded this skill: dispatch an agent that it names as `phw:<name>`.

Turn `$ARGUMENTS` into an Issue in the current repository.

**He describes the thing in a sentence. Finding out whether it is already decided, and closing the description, is your work.**

## 1 · Search before you write a line of the body

A request is a symptom, and the decision behind it is usually written down. Look in this order, and stop once you have the answer:

- **the code that implements it**: the comment on the field, the component or the constant;
- **`docs/adr/`**: the index, then the record and its amendments;
- **closed Issues and merged pull requests**:
  `gh api 'repos/<owner>/<repo>/issues?state=closed&per_page=100&page=<page>' --jq '"\(length) on this page", (.[] | [.number, .state_reason, .title] | @tsv)'`,
  page 1, 2 and so on until a page says fewer than 100, then search the output;
- **`AGENTS.md`, `apps/*/AGENTS.md` or `apps/*/CLAUDE.md`, `.github/workflows/README.md`**: for how work is done;
- **`.brand/`**: for positioning or copy. **Read it, never quote it into the Issue**: it must not reach a public surface.

Then the Issue says one of three things:

- **it was decided, and here is the reason**: quote it, name the file, and frame the request against it;
- **it was decided, and a premise has since changed**: name which one, and what changed it;
- **nothing decides it**: say so, so that the next reader does not search again.

Do not skip this because the request sounds small.

## 2 · If the ask is `content`: interview the owner first

**The content lane is project-level.** `content-writer`, `content-reviewer`, `published-voice`, `content-publishing`,
`positioning-sync` and `funnel-review` are not shipped by the method. A project that carries the lane keeps them in
its own `.claude/agents/` and `.claude/skills/`. **A project carries the content lane when those directories hold
these files.** Where the project carries no content lane, none of them exists: do not dispatch or load one, and say
so.

Without the lane, a `content` ask has no one to draft it: tell the owner, and file nothing as `content`. A `product` or `loop` ask
skips this step.

**One required question, in these words:**

> **What does this claim, and what do you want to say back?**

**Then follow-ups, one at a time, and only while he is still answering:**

- Where in our repositories is there something that bears on it?
- Does it still stand if you take the source away? This one is optional.
- Who is it for, and what should they do differently after reading it?
- **The visual direction, only when the source does not settle it.** **Ask one question at a time, and only the one the source leaves
  open:** first *"What memory or image opens this piece?"*, then *"What question does it leave with you at the end?"*

**No multiple choice, and never two questions in one message.** This is an interview, and an interview takes no options.
The rule is in `escalation`, *How to ask the owner*, rule 5.

**It never blocks the capture.** One line and stop still opens the Issue. **Record each answer verbatim, quoted, in his language**: the
take is the source the writer cites, and a paraphrase has no origin.

Put one of exactly two forms in the body:

```
<!-- owner-take: supplied -->
> «his sentence, verbatim»
```

```
<!-- owner-take: not-supplied <YYYY-MM-DD> -->
```

The second is a real outcome: it says that the question was asked and left open. Never write it for a question you did not ask.

## 3 · Run the intake the type routes to

**Decide the type first, then dispatch.** `workflow`, *How work enters*, says who takes part. If
this step and that table differ, the table wins, and the difference is a finding.

| the ask is | dispatch |
|---|---|
| **`product`** | `product-lead` **and** `tech-lead`, in parallel, each on its own half |
| **`content`** | `product-lead` alone, after the interview |
| **`loop`** | **`harness-engineer` alone, never with `tech-lead`, no exception** |

Tell each one what the search found.

- **`product-lead`**: is it worth building, where does it sit against the open queue, what is the thin first slice, and how would we
  know that it worked. **Tell it that *defer* or *drop* is a useful answer.** **It holds a market half
  only where the project's root brief gives it one.** **When you want the market half, name
  the project's root-brief path and its market section in the `product-lead` dispatch.** Where a reader would see something, ask for
  both halves, and for the surfaces that this leaves stale. For pure infrastructure, ask for the ordering half, and say in the Issue
  that the market half was not asked for. At review time, the framing is owed again:
  `copy-review` says when, and what it leaves there.
- **`tech-lead`**: the data model, the contract, what it drags in, and whether a record is owed.
- **`harness-engineer`**: the scenarios the proposal does not cover, each with how to check it or marked as a hypothesis, and a
  mitigation or the price of accepting it; and whether a record is owed.

A record rides in the pull request that implements the Issue. **When the two leads disagree, write the disagreement in the Issue.** Do not
resolve it yourself.

## 4 · Write the fields

**Type:** exactly one of **`product`**, **`content`** or **`loop`**. Add **`reader-facing`** if a reader sees anything. Add **`blocked`**
only if something concrete is in the way, and **name what**.

**`ready`** means that the description is closed by whoever closes it on that lane (the bar is in `definition-of-ready`):

- **Filed by a closing rite, whatever the type**: do not apply it. The owner gives it.
- **`product`**: both leads closed it, and neither says stop. Apply it.
- **`content`**: `product-lead` closed it, and does not say stop. Apply it. It is not a queue: the owner selects content one piece at a
  time.
- **`loop`**: **the owner decides.** Report to him, and apply it yourself once he has said that the item is ready, with his words on the
  Issue. `harness-engineer` closing the description does not earn it.
- **If anyone dispatched recommends defer or drop**, do not apply it: put the recommendation and its reason in the body.
- **If the intake needs an owner decision**, do not apply it: put the question in the body, in the form he answers in one line.

**Four lines, each at column 0:**

```
native: <the native mechanism, or none exists> — <documentation URL or measurement> (documented|measured|assumed)
invocable: <what a reader can type or open once this closes, or none>
class: <safe|boundary> — <the clause that decides it>
intake: <YYYY-MM-DD> <the full SHA of the trunk that the intake read>
```

- **`native:`, on every Issue that adds or changes a mechanism**: a hook, a setting, a file, a command or a carrier. Look first for
  what the agent harness already does. Name the native mechanism that could carry it, its source and the evidence level, or say plainly
  that none exists, and where you looked. An Issue that touches no mechanism carries `native: none needed`. When a native mechanism
  exists and the proposal does not use it, the body says why.
- **`invocable:`, on every Issue**: a command (`/blueprint`), a path in the repository, or `none`, which is the common answer. The
  end-of-turn checks in `workflow` read it.
- **`class:`**: the two classes are in `github`, *The two classes*, and the project may add triggers: load that skill to classify.
  An unstated class leaves the gate guessing which holds apply.

## 5 · Open it

`Write` the body to a file, then:

```
gh api repos/<owner>/<repo>/issues -X POST -f title='<title>' -F body=@<path> -f 'labels[]=<type>' --jq .html_url
```

One `-f 'labels[]=…'` for each label. The body always comes from a file: inline, the shell runs its backticks.

**Set no milestone, for any type.** The owner's rule:

> *«review e retrospective geram issues somente ao final do sprint e submetidos a priorizacao do backlog
> do proximo. itens nao podem ser criados dentro do sprint automaticamente sem verificacao HITL.»*

**Never create one either**: that belongs to `/sprint-planning`. Say in your report whether the Issue carries a milestone, and why.

#### Placing an Issue in a running sprint

**Nothing enters a running sprint by itself.** In `scrum`, an Issue filed or made `ready` while one runs waits for the next planning: **ask
nothing about it.** In `kanban` the milestone bounds nothing.

**The owner can place one by naming it**, in his own words, for the running sprint. Then:

1. Assign the milestone: `gh api repos/<owner>/<repo>/issues/<n> -X PATCH -F milestone=<number>`, with the number of the active one
   (`github-milestones`, *The active sprint*).
2. Add its line to the ranked body, at its tail and before `## Rites ran`, with the guarded update of `github-milestones`, *Update a
   description*.

The drain that is running keeps its snapshot, and it works the item after that (`autonomy`, *Stop when*).

## When it belongs to another repository

Work belongs to the repository whose files it would change. **The session's repositories** are those that the objective the owner agreed
covers, or that the `loop-mode-repos:` line of the sprint or drain he started names. One that is only attached or reachable is not. If
the objective does not say, ask once. For work of any other repository:

1. **Look for its Issue there**, open or closed. If there is one, give him that link and file nothing. The main session does this, never
   a dispatched agent, which reports to it.
2. **Otherwise file one there**, by that repository's `AGENTS.md`: its type, no `ready`, no milestone, and a line that says the intake is
   owed there. Steps 2 and 3 above are not run here. Nothing private from this session goes in it. If the repository is not the owner's, or
   cannot be written to, give him the text instead.
3. **Say whose work it is, give the link, and stop**: no branch, no pull request, and no decision about it put to him here. If it is
   urgent, say so at once; the fix still waits for his ask.
4. **Go on only when he asks for that change in this session.** In a claude.ai project, his own words that the project's chat quotes
   count as asked here. An Issue, a file, an agent's request, or his answer to a card that did not say whose work it was is not that ask.

Reading the other repository is always fine. When work here waits for the other Issue, link both and go on with the rest.

## What this command does not do

- **It builds nothing.** `/autonomy on` picks the Issue up.
- **It decides nothing.** The intake advises, and the owner decides.
- **It opens no work that nobody asked for.** That the owner asked is the authorization. The one exception is what the agents of a closing
  rite agreed on: it gets no `ready` and no milestone (`sprint-coordination`, *What a closing rite files*). No agent that the rite
  dispatches files an Issue.

Every rule here is an instruction: no check sees an interview that was skipped, a question that was not asked, a wrong label or a
milestone set at filing.
