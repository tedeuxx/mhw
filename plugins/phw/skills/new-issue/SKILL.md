---
# managed-by: personal-multi-harness-workstation-configuration; source: method/skills/new-issue/SKILL.md; plugin phw; do not edit, re-run the installer
name: "new-issue"
description: "Capture a request as a GitHub Issue — search for the decision that already exists, run the intake the issue's type routes to, and open it with the description closed or with the reason it is not. Use when the owner describes something he wants, when work would otherwise start untracked, or when it is unclear whether a request reopens a settled decision. Not for executing issues already filed (see autonomy)."
argument-hint: "<what you want, in your own words>"
user-invocable: true
metadata:
  purpose: "make filing the cheap path, because the owner is the only origin of work and untracked requests were the standing cost of that rule"
---

The phw plugin loaded this skill: dispatch an agent that it names as `phw:<name>`.

Turn `$ARGUMENTS` into an Issue in the current repository.

**He describes the thing in a sentence. Finding out whether it is already decided, and closing the description, is your work.**

## 1 · Search before you write a line of the body

A request is a symptom, and the decision behind it is usually written down. Look in this order, and stop once you have the answer:

- **the code that implements it**: the comment on the field, the component or the constant;
- **`docs/adr/`**: the index, then the record and its amendments;
- **closed Issues and merged pull requests**:
  `gh api 'repos/<owner>/<repo>/issues?state=closed&per_page=100&page=<page>' --jq '"\(length) on this page", (.[] | [.number, .title] | @tsv)'`,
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

#### Sprint admission

After the Issue is open, ask the owner once whether it joins the running sprint, only when **all** of these hold:

1. `loop-mode: scrum` is read from the record (`grep -m1 '^loop-mode: ' docs/loop-mode.md`), never inferred;
2. the record's `loop-mode-repos:` line names the Issue's repository;
3. there is an **active milestone** and it says when it was planned: the candidate block of `github-milestones`, *Sprint admission candidates*, prints
   this Issue. When it exits 4, *not read*, report that once: the condition fails;
4. **the owner is present**: this is the main session, and his own prompt started this filing. A
   dispatched subagent, a headless run (`claude -p`), an AFK `/autonomy on` drain and a
   harness with no picker are none of them present;
5. the Issue is **not rite output**. What `/sprint-review`,
   `/sprint-retrospective`, `/funnel-review` (where the project carries a content lane) and
   `/sprint-planning` file goes to the next sprint's planning. A rite writes the column-0 line `rite-output: /<rite> <iteration>` into
   the body of what it files, and the block skips it.

When one fails, ask nothing now. If it is only the fourth, `/autonomy on` and the session-start checks find the Issue later.

**No answer is never an admission.** No answer, no picker, a subagent context or a headless run admits
nothing: the Issue keeps no milestone.

**One question, three options**, in the owner's language (the `escalation` skill, *How to ask the owner*). The first two options are the extremes and the third is the middle ground.

- **Stem:** `#<n> foi aberto com a <milestone title> em andamento. Ele entra nesta sprint?`
- `Admit to <milestone title> (Recommended)` / `Admitir na <milestone title> (Recomendado)`: it gets the milestone, at the tail of the
  ranked body. The **next** `/autonomy on` works it, and refuses it until it has `ready` and an `sp:N`.
  *Entra na sprint e vai para o fim da fila; o próximo `/autonomy on` recusa até ter `ready` e estimativa.*
- `Keep for the next planning` / `Manter para a próxima sprint`: no milestone, and not offered again in this sprint.
  *Fica fora desta sprint e entra na pauta do próximo `/sprint-planning`.*
- `Decide when it is ready` / `Decidir quando tiver ready e estimativa`: no milestone now. It is offered again once it has both.
  *Fica fora por enquanto; a pergunta volta quando tiver ready e estimativa.*

**Record every answer** as one comment, whose body is this column-0 line, posted from a file as `shell` says:

```
sprint-admission: admitted|declined|deferred <milestone title> <YYYY-MM-DD>
```

The title is copied from what you read, never typed. **On *admitted*, before you post it:**

1. **Read again.** Run the candidate block, and read the Issue and its comments. If it is no longer a candidate, has a milestone, or
   carries a newer `sprint-admission:` line for this one, write nothing and report it. The newest answer wins.
2. **Assign:** `gh api repos/<owner>/<repo>/issues/<n> -X PATCH -F milestone=<milestone number>`.
3. **Add its line to the ranked body**, before `## Rites ran`. This prints the new description:

   ```
   # sprint-admission: compose
   gh api repos/<owner>/<repo>/issues/<n> | jq -rs --arg n <n> --arg date <date> '
   def trimmed: until(length == 0 or .[-1] != ""; .[:-1]);
   def footer: "_Generated by [Claude Code](https://claude.ai/code)_";
   def unfooter: . as $a | [range(length) as $i | select((($a[$i] == "---" and $a[$i + 1] == footer)
     or ($i > 0 and $a[$i] == footer and $a[$i - 1] == "---")) | not) | $a[$i]];
   if length != 1 or (.[0].milestone | type) != "object" or (.[0].milestone | has("number") | not)
   then error("sprint admission: the milestone read failed") else .[0].milestone end
   | if ($n | test("^[0-9]+$") | not) or ($date | test("^[0-9]{4}-[0-9]{2}-[0-9]{2}$") | not)
   then error("sprint admission: a bad issue number or date") else . end
   | (.description // "") | gsub("\r"; "") | split("\n") | unfooter | trimmed as $ls
   | ("Admitted " + $date + " (sprint admission): #" + $n) as $row
   | ($ls | index("## Rites ran")) as $h
   | if any($ls[]; . == $row) then $ls
     elif $h == null then $ls + [$row]
     else ($ls[:$h] | trimmed) + [$row, ""] + $ls[$h:]
     end
   | join("\n")'
   ```

   It keeps the rest, adds no second line, and drops the footer that a cloud session appends to what it writes. On a failed read or a bad
   value it prints nothing and exits non-zero.
4. **Write it with a guard.** Before composing, keep the description **as `gh` returned it, raw**
   (`gh api repos/<owner>/<repo>/milestones/<number> --jq .description`). Read it the same way just before
   `gh api repos/<owner>/<repo>/milestones/<number> -X PATCH -F description=@<path>`, and compose
   again if the two raw reads differ. **Compare the raw reads, never the compose output:** it drops carriage returns and trailing blank
   lines, so it differs when nobody wrote. If a permission rule refuses the write, do not go round it: post `admitted`, and give the owner
   the line to add.
5. **Read it once more.** If the milestone is missing, say so, and do not post `admitted`. If only the line is missing, report it.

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
- **It opens no work that nobody asked for.** That the owner asked is the authorization.

Every rule here is an instruction: no check sees an interview that was skipped, a question that was not asked, a wrong label or a
milestone set at filing.
