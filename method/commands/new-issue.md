---
name: "new-issue"
description: "Capture a request as a GitHub Issue — search for the decision that already exists, run the intake the issue's type routes to, and open it with the description closed or with the reason it is not. Use when the owner describes something he wants, when work would otherwise start untracked, or when it is unclear whether a request reopens a settled decision. Not for executing issues already filed (see autonomy)."
purpose: "make filing the cheap path, because the owner is the only origin of work and untracked requests were the standing cost of that rule"
example: "/new-issue the install summary should name the backup it kept"
argument-hint: "<what you want, in your own words>"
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
> plugin's reporting hooks are in `workflow`, *Session-start and end-of-turn checks*.

Turn `$ARGUMENTS` into an Issue in the current repo.

**This command exists because the owner is the only one who opens work, and that rule was costing him
the quality of the Issue rather than protecting it.** He describes the thing in a sentence; the expensive
part — finding out whether it is already decided, and closing the description — is the agent's.

## Why the search comes before the writing

Two Issues opened on 2026-08-03 are the evidence, and both would have been *reopening a settled decision*
without this step:

- **#345** ("the `-skills` card shows RELEASES where `-io` shows its tag") — `src/data/catalog.ts` carried
  the reason **on the field itself**: a build-time GitHub API call had been refused by the owner because
  rate-limiting could red a healthy `main`. The Issue that got opened said *"here is why it was
  deliberate, and here is which half of that reasoning just stopped being true"*. That is executable. *"The
  card doesn't show a tag"* is a complaint.
- **#346** ("two navbar items have no border") — `AppShell.tsx` recorded the alternation as **deliberate**,
  from #315, with the reason. The Issue could then be about *retiring a rule* rather than *fixing a bug*,
  and it named what would be lost.

**A request is a symptom. The decision behind it is usually written down somewhere in this repo, and the
person asking is the least likely to remember where.**

## What to do

### 1 · Search before writing a single line of the body

Look for the thing already being decided, in this order — stop widening once you have the answer:

- **the code that implements it** — a doc comment on the field, the component, the constant. This repo
  puts reasons next to the thing they govern, so this is the highest-yield place and the least obvious;
- **`docs/adr/`** — read the index, then the record. An ADR *amendment* is where a decision most often
  changed without the surrounding prose moving;
- **closed Issues and merged PRs** — `gh issue list --state closed --search`, `gh pr list --state merged`;
- **`AGENTS.md`, `apps/*/AGENTS.md` or `apps/*/CLAUDE.md`, `.github/workflows/README.md`** — the guides, for anything about how
  work is done rather than what the product does;
- **`.brand/`** — for anything touching positioning or copy. **Read it, never quote it into the Issue**;
  it is gitignored and must not reach a public surface.

Then say, in the Issue, one of three things:

- **it was decided, and here is the reason** — quote it, cite the file and line, and frame the request
  against it;
- **it was decided, and a premise has since changed** — name which one and what changed it. This is the
  strongest shape an Issue takes, and it is the one that cannot be written without the search;
- **nothing decides it** — say so explicitly. That is a finding too, and it stops the next reader
  repeating the search.

**Do not skip this because the request sounds small.** #346 was "two buttons look wrong" and the border
turned out to encode route-vs-anchor by design.

### 2 · If the ask is `content`-typed: interview the owner FIRST

**The content lane is project-level (mhw#577).** `content-writer`, `content-reviewer`, `published-voice`,
`content-publishing`, `positioning-sync` and `funnel-review` are not shipped by the method. A project that
carries the lane renders them from its own `.mhw/method/` with `mhw install --project=<dir>`. **A project
carries the content lane when its own `.mhw/method/` carries these files**; a user-level copy still `HELD`
from an older install does not count. Where the project carries no content lane, none of them exists: do
not dispatch or load one, and say so.

**The interview runs only where the project carries a content lane**; the skills it names below are that
lane's, at project level. Where the project carries none, a `content` ask has no drafting pair to reach:
say so to the owner and file nothing as `content`.

**Scope: `content` only.** A `product` ask skips this step entirely and goes straight to the **two-lead**
dispatch in step 3; a `loop` ask skips it and goes straight to the **`harness-engineer`-alone** dispatch in the
same step. Nothing in it changes either of those two intakes.

**Why it sits before the dispatch and not after it.** In the consuming product repo, `#503`'s body carries a section
headed, literally, *"The one line for the owner"* — **two full lead dispatches were spent producing one
question**, and the question was for the person who had the answer before either agent started. Asking it
first collapses that: the `content` lens then judges against a stated take instead of reconstructing one.

**One required question. Ask it in these words:**

> **What does this claim, and what do you want to say back?**

Its **first clause** is the one `#503`'s own one line opens on — *"What does this video claim about how
forward-deployed engineering is done…"* — reached only after both lenses had run. **The second half is not
`#503`'s wording.** That Issue's one line is a three-way question, and the two clauses following its first
are the leads reconstructing a position the owner already held; *"what do you want to say back"* is the
generalisation of what that reconstruction was for, asked of him directly instead.

**Then follow-ups — one at a time, and only while he is still answering.** The moment he stops, stop
asking and open the Issue.

- **Where in these two repos is there something that bears on it?** → ADR-0046 gate 1's input (*"Name the
  artifact in these two repositories that proves the video's claim right or wrong"*). **The only follow-up
  with a named downstream consumer**, which is why it is first.
- **Does it still stand if you delete the video?** → ADR-0046 gate 2 (*"Delete the video. Is it still an
  article?"*). Optional here — the intake lens can run this one itself.
- **Who is it for, and what should they do differently after reading it?** → `published-voice`'s goal and
  filter: connection with the two personas is the goal, value to them is the filter.
- **The visual direction, only when the source does not settle it** (mhw#129) → `published-voice` rule
  30's cover and reflective footer, and the visual brief of `content-publishing` step 4a. **Ask one
  question at a time, and only the one the source leaves open:** first *"What memory or image opens this
  piece?"* (the cover), then, if he is still answering, *"What question does it leave with you at the
  end?"* (the footer and the terminal quotation of rule 28). Record each answer verbatim, like the take.
  If the source already settles the direction, ask nothing; if he does not answer, the Issue still
  opens, and the drafting pair raises the gap at the draft rather than inventing an image.

**Two standing owner constraints, both stated by him and both broken at least once:** **one question at a
time**, and **no multiple choice**. A questionnaire is not an interview — four questions in one message is
a form, and offering options to pick from decides the answer for him.

**This is the interview half of the HITL escalation format, and the canonical statement of that rule is
the workstation's user-level brief, *Escalating to the owner*, with the owner's limits in his overlay,
and the method's `workflow` skill, *How to ask the owner*, whose rule 5 is this one (#176)
— not this paragraph** (#409). It is cited here
rather than restated independently, because the rule governs the orchestrator and a brief is the only
surface measured to reach it; three surfaces each stating a rule with no canonical home is drift this
repository has already paid for. **What is local here is the application, not the rule:** an interview
takes no options, and an escalation always does.

**And it must not block the capture.** He is often mid-something else. **One line and stop still opens the
Issue**: question 1 unblocks the machine, the rest only improve the piece. An interview that costs him a
sitting is one he routes around inside a week, and then there is no interview at all.

**Record his answer verbatim, quoted, as his words** — not paraphrased, not tidied, not translated.
`published-voice`'s sourcing constraint is why: *"A draft shapes, cuts, structures and translates an
experience, an opinion, or a result the owner already has. It never originates one."* The recorded take
**is** the source `content-writer` cites for the stance, and a paraphrase is a stance with no attributable
origin — which its brief forbids it from using.

#### The marker — and recording the absence is the design, not the fallback

Put one of exactly two forms in the Issue body. There is no third spelling. (The plugin's
`inventory-counts.test.sh` asserted that; in this method it is an instruction.)

```
<!-- owner-take: supplied -->
> «his sentence, verbatim»
```

```
<!-- owner-take: not-supplied 2026-08-23 -->
```

**The second form is a first-class outcome, not a failure path.** Forcing a take means denying a capture
at the worst possible moment — which is how a mechanism gets routed around inside a week, and a mechanism
nobody uses records nothing. `not-supplied <date>` is a fact a later reader acts on: it says the question
was asked and left open, and it dates the asking. Silence says neither.

**The hole, stated here in the file where the rule lives and not only in the PR that shipped it: a model
that never asks can write `not-supplied` and pass.** No layer closes that. The gate reads the literal, not
the conversation; nothing in the harness can distinguish an interview that happened and got one line from
an interview that never started. This is a discipline with a marker, not an enforcement — treat a
`not-supplied` marker as a claim about the process, and claims about the process are exactly what this
loop does not verify.

### 3 · Run the intake the TYPE routes to — branch before dispatching

**Decide the type first (step 4's three exclusive labels), then dispatch. There is no default intake.**
Who takes part is not this file's to state: the canonical wording is the `filed → **description closed**`
rows of the states table in `/workflow`, and this step **defers** to it rather than restating
it. If this step and that table ever disagree, **the table wins and the disagreement is a finding** — two
surfaces stating the same operative rule independently is precisely what produced eleven days of drift
with nothing able to contradict either (#329).

| the ask is | dispatch | in this file |
|---|---|---|
| **`product`** | `product-lead` **and** `tech-lead`, in parallel | 3a below |
| **`content`** | `product-lead`, alone — after the step-2 interview | 3a below, its `product-lead` half only |
| **`loop`** | **`harness-engineer`, alone — never `tech-lead`, no exception** | 3b below |

**Why the `loop` row is unconditional, stated here because this is the file that executes it.** The
owner's ruling on #329 was one word — **"nunca"**. There is no straddling case and no test to apply at
dispatch time. His reason, and it is the reason this row must not grow a qualifier: *almost every*
machinery change can be described as having an architecture edge, so a loose exception does not stay
loose — it becomes the default case, because the reading that admits it is always available. That is how
the pairing came back once already, on 2026-08-13. **A rule with a judgement-call escape hatch is the
escape hatch.**

#### 3a · `product` and `content` — the lead intake

Dispatch **`product-lead`** and **`tech-lead`**, in parallel, each on its own half — **`product-lead`
alone when the type is `content`**. Brief them with what the search found, so neither re-derives it.

- **`product-lead`** — is it worth building, where does it sit against the open queue, what is the thin
  first slice, and how would we know it worked. **Tell it explicitly that recommending *defer* or *drop*
  is a useful answer**, or it will optimise for agreeing with the request. **It holds a market half
  only where the project's root brief gives it one** — positioning, cross-surface coherence, the
  owner's career. Since mhw#578 that half is a rule in the consuming project's own brief, not method
  text; where the project has no such rule, do not ask for it. **When you want the market half, name
  the project's root-brief path and its market section in the `product-lead` dispatch.**
- **`tech-lead`** — the data model, the contract, what it drags in, and whether a record is owed. It
  writes the **product/system-architecture** ADRs — not every ADR: authorship is split by domain since
  #223, and `harness-engineer` writes the loop/machinery ones. If either writes one, that file rides in the
  implementing MR, not here.

**Which half of `product-lead` applies is a briefing instruction, not a dispatch decision.** This used to
say *"dispatch the copy lens only if a reader would see anything, and skip it for pure infrastructure"*.
There is nothing left to skip — the persona runs either way — so say in the brief which half you want:

- **A reader would see something** (copy, a label, a route name, a visual change) → ask for **both**
  halves, and, where the project's rule gives `product-lead` the market side, ask explicitly for the
  **surfaces this leaves stale** if it ships alone. In such a project that list is the highest-value
  line in the Issue and nobody else is holding it.
- **Pure infrastructure** → ask for the ordering half only, and, where the project's rule gives
  `product-lead` the market side, **say in the Issue that the market half was not asked for**. Saying so is the point: it is the difference between a lens that found nothing and
  a lens that was never pointed at anything, and the old *"say you skipped it"* rule existed for exactly
  that reason. It survives the merge.

Note what this changes at review time, in the other direction: on the **MR**, `quality-assurance`'s
criterion 10 still requires the copy lens to have returned a verdict on any reader-facing diff, and its
**truth findings block**. Intake is where the framing is decided; the merge gate is where it is owed.

**They are meant to disagree.** Where the two leads reach opposite conclusions, put the disagreement in
the Issue as a disagreement — do not resolve it yourself. #166's route-vs-section split is the shape: the
Issue is more useful carrying both arguments than carrying a resolution nobody ratified.

#### 3b · `loop` — `harness-engineer` alone

Dispatch **`harness-engineer`**, and dispatch nothing else. Brief it with what the search found. What it
returns is its own mandate, not a lead's: **the scenarios the proposal does not cover, each with how to
check it or labelled a hypothesis**, and a mitigation or the price of accepting each one.

- **Do not dispatch `tech-lead` alongside it**, on any reading of the ask. See the ruling above.
- **`product-lead` is not dispatched either.** Its boundary is the product (ADR-0002 amendment #14); on a
  `loop` ask it may block only on a false *published* claim, which is a merge-gate act, not an intake one.
- **`harness-engineer` may be the record's author.** A `loop` decision significant enough to record is its ADR
  to write (#223), and that file rides in the implementing MR, not here.
- **It gates nothing and files nothing.** It holds no merge, opens no Issue, and its return is advice the
  owner acts on — ~~which is why the `ready` transition below is his alone on this lane~~ — **struck
  2026-09-25 (#512, owner ruling *«Eu, após alinhar»*): which is why the decision is his on this lane;
  the main session applies the `ready` label once aligned with him, and no dispatch applies it.**
- **Filing a `loop` Issue does NOT reserve it a branch.** The iteration's `loop` block may be composed as
  one batch — one branch, one MR, commits separated per issue — per `/workflow`'s *The `loop`
  block MAY be carried as one branch and one MR*. It is a **permission the owner exercises at planning**,
  so nothing at filing time promises a per-Issue MR and nothing at filing time may assume one either.
  *"Rides in the implementing MR"* above means whichever MR implements it.

### 4 · Label it honestly, and `ready` is not automatic

**`ready` means the description is closed by whoever closes it on that lane** (the SDLC-generic bar a
description must clear to earn it is `/definition-of-ready`). It does not mean the Issue exists, and
**who closes it is per-type — the `filed → **description closed**` rows of `/workflow`'s
states table are canonical**:

- **`product`** — both leads closed it and neither says stop → apply `ready`.
- **`content`** — `product-lead` closed it and does not say stop → apply `ready`. **`ready` on a
  `content` Issue is not a queue**: the owner selects content one piece at a time, and `/autonomy on`
  excludes the lane deliberately.
- **`loop`** — ~~**`ready` is the owner's transition and nobody else's**~~ **`ready` is the owner's
  decision, and you apply the label once aligned with him** (struck 2026-09-25, owner ruling 2026-09-25 on #512: *«Eu, após
  alinhar»*; ADR-0002, record 0015's Corollary 4 and its 2026-09-25 amendment). `harness-engineer` closing
  the description does **not** earn the label; ~~report to the owner and let him apply it~~ report to
  the owner, and apply it once he has said the item is ready — with his words recorded on the Issue.
  Handing him the labelling act is the deviation, not caution.

And on every lane:

- **Any dispatched persona recommends defer or drop** → **do not apply `ready`.** Record the
  recommendation in the body with its reason. An Issue carrying "the intake says don't build this" is a
  real artifact; the same Issue labelled `ready` is a lie that `autonomy on` will act on.
- **The intake needs an owner decision to close its half** → no `ready`, and put the question in the body
  in the form the owner answers in one line.

Also apply exactly one type, required: **`product`**, **`content`**, or **`loop`** — the three types are
exclusive routing labels, not independently optional (ADR-0002). Also apply **`reader-facing`** if a
reader sees anything; **`blocked`**
only if something concrete is in the way, and **name what** — a `blocked` label whose blocker is not
written down reads as *waiting on the owner* forever. (#166 carried one for over a week after its stated
blocker had shipped.)

**Declare what closing this Issue will make invocable, on its own line at column 0.** The field is a
parsing contract, not prose — `workflow`'s end-of-turn check 8 reads it literally
(formerly the plugin's `closure-artifact-guard.sh`):

```
invocable: /blueprint                    a plugin identifier a reader can type
invocable: hooks/scripts/detector.sh     a repo-relative path
invocable: none                          this Issue promises nothing invocable
```

**Write it on every Issue, and `none` is the common answer** — the field exists so *promised* and
*promised nothing* stop looking alike. Without it, an Issue can close on a merge with the half a reader
can actually use missing, which happened three times before this field existed (#337, and see
`/workflow`'s *Closing an issue is a step* for the measurement and the limits). **Nothing
mechanical forces this line; this instruction is the only thing that puts it there.**

**Stamp the intake.** Record the date and the `main` SHA whoever ran the intake read. A closed description ages: the
tree it was closed against moves, and a reader in November needs to know whether August's closure still
describes the code.

### 5 · State the class

**safe** or **boundary**, per the repo's guide, with the clause that decides it. Boundary is: anything
touching `iac/` or the site's continuity, a change to the dev-loop's own rules, and publishing an article.
*Significance beats in-pattern* — when the class is unclear, it is boundary.

**What the class decides changed on 2026-08-23 (ADR-0002 amendment #16), so state it for the right
reason.** `boundary` no longer means *the owner merges it*: the gate merges the boundary class too,
~~under its own verdict literal~~ under `APPROVE-AND-MERGE`, the one clearance literal since #134, and
the owner reviews live after deploy. It still selects which of the four surviving holds can apply
~~, which literal ends up in the merge record,~~ and what the verdict must write down: the trigger that
fired, and an `owner-check:` line naming what the owner should look at live. **Do not drop the field**
— ~~an Issue whose class is unstated is one whose merge record cannot say whether anything shipped
unseen~~ an Issue whose class is unstated leaves the gate guessing which holds can apply and whether
its `owner-check:` owes the owner a look *(struck and amended 2026-11-02, #134: the literal no longer
records the class)*.

### 6 · Open it

`gh issue create --body-file <path>`. **Always a file, never `--body`** — a multi-line body through
`--body` loses every backtick to command substitution, silently, and this repo has paid for that four
times in one session.

#### No Issue is filed with a milestone — nothing enters a running iteration automatically (#365)

**The owner's rule, verbatim, 2026-08-30:**

> *«review e retrospective geram issues somente ao final do sprint e submetidos a priorizacao do backlog
> do proximo. itens nao podem ser criados dentro do sprint automaticamente sem verificacao HITL.»*

~~**So this command sets no milestone, for any type.** An Issue is born unassigned; composing it into an
iteration is the owner's act at planning, where he is present and the iteration exists.~~ *(Struck
2026-12-06, #532, ADR-0056: the sentence went further than the rule it quotes. The rule forbids
admission that is **automatic** and **without HITL verification**; an admission the owner confirms at
the moment it happens is neither.)* **So the filing itself still sets no milestone, for any type**, and
an Issue is still born unassigned. What changed is the step after it: when a sprint is running, the
owner is asked, once, whether the Issue joins it (*Sprint admission*, immediately below). **Say in your
return whether the Issue carries a milestone, and why** — an omission the reader has to notice is how
the rule quietly stops being applied.

#### Sprint admission — the owner confirms, the default is a recommendation, nothing is automatic (#532)

**The owner's ask, verbatim, 2026-11-20:**

> *«verifiquei que itens abertos no issue tracker por fora da sessao nao sao refletidos automaticamente
> em um sprint atual que esteja em vigor em outra sessao. gostaria de pensar solucoes para assim que
> abrir um issue caso tenha um sprint em andamento na abertura voce possa confirmar se ele deve
> integrar-se ao sprint atual. algo como enter para seguir com esse comportamento por default.»*

**After `gh issue create` returns, ask the admission picker once, and only when ALL of these hold:**

1. `loop-mode: scrum` is **read from the record** (`grep -m1 '^loop-mode: ' docs/loop-mode.md`), never
   inferred from what a query returns. In `kanban` no picker runs: the container is a label there and
   bounds nothing, so there is nothing to admit into;
2. the Issue's repository is named on the record's `loop-mode-repos:` line;
3. an **active milestone** exists, and it records when it was planned: the candidate check below
   (`workflow`, session-start check 10) derives it and reads the `- sprint-planning <date>`
   line its description carries. It returns a candidate line for this Issue, or exits 4 with *not
   read* when the sprint carries no planning line, which counts as a failed condition (report it once;
   it is a finding, not a pendency);
4. **the owner is present**: this is the main session, and his own prompt started this filing. A
   dispatched subagent, a headless run (`claude -p`, `codex exec`), an AFK `/autonomy on` drain and a
   harness with no picker are none of them present;
5. the Issue is **not rite output**. The rule's first sentence still applies: what `/sprint-review`,
   `/sprint-retrospective`, `/funnel-review` (where the project carries a content lane) and
   `/sprint-planning` file belongs to the **next**
   sprint's prioritisation and is never offered. A rite that files an Issue writes the column-0 line
   `rite-output: /<rite> <iteration>` into its body, and the candidate check below skips that line.

**When any condition fails, the Issue keeps no milestone and nothing is asked now.** Conditions 1 to 3
and 5 failing means there is no admission to offer. Condition 4 failing does not lose the question: the
candidate check in `workflow` (session-start check 10) and `/autonomy on`'s preflight find
the Issue at the next session the owner opens.

**No answer is never an admission.** The *default* is only the option the picker recommends, which
the owner still has to choose. No answer, no picker, a subagent context or a headless run admits
nothing, and the Issue keeps no milestone. ADR-0056 states the same rule.

**The picker: one question, exactly three options, the first recommended.** It follows the owner's
escalation rules (the `workflow` skill, *How to ask the owner*): it is rendered in the owner
overlay's language, the stem is at most 280 characters, and each option states its consequence. The
canonical labels, and this owner's Brazilian Portuguese rendering:

- **Stem:** `#<n> foi aberto com a <milestone title> em andamento. Ele entra nesta sprint?`
- `Admit to <milestone title> (Recommended)` / `Admitir na <milestone title> (Recomendado)`.
  The Issue gets the milestone and goes to the tail of the ranked body. It is worked from the
  **next** `/autonomy on` (a running drain's entry snapshot is fixed). Until it carries `ready` and an
  `sp:N`, the next drain's preflight refuses on it.
  PT-BR: *Entra na sprint e vai para o fim da fila; o próximo `/autonomy on` recusa até ter `ready` e
  estimativa.*
- `Keep for the next planning` / `Manter para a próxima sprint`. No milestone. It reaches the
  next `/sprint-planning` pool and is not offered again for this sprint.
  PT-BR: *Fica fora desta sprint e entra na pauta do próximo `/sprint-planning`.*
- `Decide when it is ready` / `Decidir quando tiver ready e estimativa`. No milestone now, so no
  drain refuses on it. It is offered again once it carries `ready` and an `sp:N`.
  PT-BR: *Fica fora por enquanto; a pergunta volta quando tiver ready e estimativa.*

The first two options are the extremes and the third is the middle ground. Admission is recommended
because the owner asked for it as the default. Admission trades scope for time on the sprint, which is
why it is his.

**What Enter does is a hypothesis, not a measurement.** In Claude Code, `AskUserQuestion` highlights
the first option, so Enter is expected to choose *Admit*. Nobody has watched that happen. The probe
owed by #532's criterion 9 settles it, and until then nothing here claims Enter admits.

**Record every answer, then act on it.** Post one comment on the Issue whose body is one column-0
line, through a file (`gh issue comment <n> --repo <owner>/<repo> --body-file <path>`):

```
sprint-admission: admitted|declined|deferred <milestone title> <YYYY-MM-DD>
```

*Admit* is `admitted`, *Keep for the next planning* is `declined` and *Decide when it is ready* is
`deferred`. The title is copied from the milestone read, never typed. The date is the last token, so a
title that contains spaces still parses. **On *admitted*, before posting the marker:**

1. **Re-read just before writing.** Run the candidate check again and read the Issue
   (`gh issue view <n> --repo <owner>/<repo> --json milestone,comments`). If the Issue is no longer a
   candidate, already has a milestone, or carries a newer `sprint-admission:` line for this milestone,
   write nothing and report it. The newest marker wins, because another session may have answered
   first. Neither read calls `gh api`.
2. **Assign:** `gh issue edit <n> --repo <owner>/<repo> --milestone "<milestone title as read>"`.
3. **Add the line at the tail of the ranked body**, which ends where `## Rites ran` begins: the line
   `Admitted <YYYY-MM-DD> (sprint admission, #532): #<n>` goes just before that heading, never after
   it, because `/sprint-planning` writes `## Rites ran` last and a line appended at the end would land
   inside the rite record. Compose the new description from the milestone as the Issue you just
   assigned returns it (no `gh api` read):

   ```
   # sprint-admission: compose
   gh issue view <n> --repo <owner>/<repo> --json milestone | jq -rs --arg n <n> --arg date <date> '
   def trimmed: until(length == 0 or .[-1] != ""; .[:-1]);
   def footer: "_Generated by [Claude Code](https://claude.ai/code)_";
   def unfooter: . as $a | [range(length) as $i | select((($a[$i] == "---" and $a[$i + 1] == footer)
     or ($i > 0 and $a[$i] == footer and $a[$i - 1] == "---")) | not) | $a[$i]];
   if length != 1 or (.[0].milestone | type) != "object" or (.[0].milestone | has("number") | not)
   then error("sprint admission: the milestone read failed") else .[0].milestone end
   | if ($n | test("^[0-9]+$") | not) or ($date | test("^[0-9]{4}-[0-9]{2}-[0-9]{2}$") | not)
   then error("sprint admission: a bad issue number or date") else . end
   | (.description // "") | gsub("\r"; "") | split("\n") | unfooter | trimmed as $ls
   | ("Admitted " + $date + " (sprint admission, #532): #" + $n) as $row
   | ($ls | index("## Rites ran")) as $h
   | if any($ls[]; . == $row) then $ls
     elif $h == null then $ls + [$row]
     else ($ls[:$h] | trimmed) + [$row, ""] + $ls[$h:]
     end
   | join("\n")'
   ```

   It keeps the rest of the description, prints the new text, and adds no second line if the line is
   already there; a failed read, a bad number or a bad date exits non-zero and prints nothing. It also
   drops the footer a Claude Code cloud session's `gh` appends to every body it writes (mhw#716): each
   line `---` directly followed by `_Generated by [Claude Code](https://claude.ai/code)_`, so the line
   is not written after a footer and the footer does not pile up. `Write`
   that text to a scratchpad file. Then use `/sprint-planning`'s expect-before-update guard (step 4,
   *Where the milestone already exists*): keep the description **as `gh` returned it, raw**, with
   `gh issue view <n> --repo <owner>/<repo> --json milestone --jq .milestone.description`, read it again
   the same way just before the
   `gh api repos/<owner>/<repo>/milestones/<number> -X PATCH -F description=@<path>`, and compose
   again if the two raw reads differ. **Compare the raw reads, never the compose output:** the compose
   strips carriage returns and trailing blank lines, so its text differs from the stored description
   even when nobody wrote in between, and a CR-only edit would be invisible to it. **This PATCH is the one `gh api` call in the sequence, and `gh` has no other
   route to a milestone description.** Where a settings layer refuses it (an owner rule denying
   `Bash(gh api:*)`), do not route around it: the assignment stands, post `admitted`, and report that
   the ranked body was not updated, as an action for the owner (the line to add, and the milestone).
4. **Re-read to confirm.** Read the Issue's milestone and its description again with the same
   `gh issue view`. The PATCH is not a compare-and-swap, so a write that landed between your read and
   your PATCH is only visible here. If the milestone is missing, say so and do not post `admitted`; if
   only the line is missing, report it as in step 3.

**Admission moves the sprint's completion bar.** That is the scope change mhw#325 (transferred from tadeumendonca-skills#365) objects to when it
happens silently. Here the owner chooses it and a marker records it. `gh issue edit --remove-milestone`
reverses it, and the owner priced milestone acts as non-critical at mhw#338 (transferred from tadeumendonca-skills#383).

**Permission friction is expected and is not this rule's to remove.** `gh issue edit` is not on the
workstation allow list, so a native permission prompt may follow the picker. The allow list is not
widened here; that is the owner's call.

**What nothing enforces.** No layer observes the picker, the conditions or the marker. A session that
skips the picker looks the same as one that found no sprint running, and a `--milestone` added without
an answer still executes silently. This is an instruction.

~~#### A `loop` Issue is filed INTO the active iteration (#338)~~

~~**The owner's ask, verbatim: «tudo de loop deveria estar na iteracao corrente.»** `loop` work is never
scheduled out to a later iteration, so the milestone is set **at filing** and not left for planning.~~
~~**Scope: `loop` only.**~~ ~~**Derive the milestone from the pool; never type its name and never read a
date.**~~

**Struck 2026-08-30 (#365). It stood for one day, it was acted on — `commands/blueprint.md`'s adoption
step was written against it six hours later — and it is the sentence that produced the act the owner
objects to, which is why it is struck here rather than deleted.**

**The two rules are opposite instructions about the same act, and #338 loses on a MEASUREMENT rather
than on a preference: its own failure mode cannot occur.** #338's argument was that a `loop` Issue born
outside the pool is invisible to `/autonomy on` and silently never worked. The drain's queue is
`(product OR loop) AND ready AND active-iteration`, and **a `loop` Issue is filed WITHOUT `ready`** —
that transition is the owner's decision (record 0015's Corollary 4, applied by the main session once
aligned with him since the 2026-09-25 ruling on #512), stated in step 4 above. **The item falls
out of the pool on the `ready` predicate before the milestone predicate is consulted.** So the milestone
set at filing is inert until he acts, and when he acts he is present.

**It changed exactly one observable thing: the running iteration's contents and its completion bar** —
which is the scope change the owner objects to. It bought nothing and cost the objection. He had already
applied the new rule by hand, removing #357 from `sprint-01` on 2026-08-30 (*«a principio isso nao
deveria influenciar a iteracao corrente»*); that was read as a one-off and it was the rule appearing for
the first time.

**What #338 got right and is kept:** an unassigned Issue must not be lost. It is not — see the count
`/autonomy on` reports at session open, immediately below.

**The derivation predicate is NOT deleted, it is relocated to where it is still used.** `/autonomy on`
and `skills/sprint-retrospective/SKILL.md` both derive the active iteration to build a pool; that is a **read** and
nothing here narrows it. What is gone is deriving a milestone in order to **assign** one:

```
gh issue list --repo <owner>/<repo> --state open --limit 200 --json number,labels,milestone \
  --jq '[.[]|select(.milestone!=null)
          |select((.labels|map(.name)|index("ready"))
                  and ((.labels|map(.name)|index("product")) or (.labels|map(.name)|index("loop"))))
          |{n:.milestone.number,t:.milestone.title}]|min_by(.n)|.t'
```

**`min_by(.n)` and not `min` on the titles** — rule 1 says *oldest*, and oldest is the milestone **number**.
Sorting titles is alphabetical, which agrees with the number for `sprint-01 … sprint-09` and stops
agreeing at `sprint-10`. That is a defect that cannot appear until the tenth iteration, which is the worst
kind.

~~Then file with it: `gh issue create --body-file <path> --milestone "<the title that came back>"`.~~
**Struck 2026-08-30 (#365) — this is the line that performed the act.** The filing command is
`gh issue create --body-file <path>`, with no `--milestone`, always.

~~**And it is no longer only an instruction: `permission-guard.sh` rule 10 holds it.** A
`gh issue create`/`gh issue edit` carrying `--milestone` (or `-m`) is **denied** to every dispatched
persona and **asked** of the orchestrator, so the owner's answer to the prompt *is* the HITL
verification his rule demands. **That is why this rule is prevention rather than the one-turn-late
detection its Issue expected**~~ — **STRUCK 2026-09-04 (#383): rule 10 is deleted, on the owner's own
pricing of the act (*«mexer em milestones nao é um risco crucial a iniciativa»*). IT IS ONLY AN
INSTRUCTION AGAIN, and this is the sentence that said otherwise.**

**File without `--milestone` because the rule says so, not because anything will stop you.** The
command is allowlisted and the hook that used to answer first is gone, so a `--milestone` on a filing
now **executes silently** — no prompt, no denial, no record, and no detection either, since no hook
here reads the queue.

**What survives the strike, and it is worth more than the rule was:** the wall that stopped #337, #339
and #363 is that a guard cannot tell *he told me* from *I did it myself*, and **a guard that is allowed
to ask does not have to.** That finding is untouched and is the reason to reach for `ask` on the next
obligation that needs a human's answer. `--remove-milestone` was deliberately unmatched — taking an
item back out is the corrective act — and that reparability is precisely why the rule lost.

**A wrong milestone name FAILS LOUDLY, and this was the open unknown #338 flagged.** Kept because it is
still true of the assignment the owner makes at planning, and because the next person to type a
milestone name deserves to know it. Measured
2026-08-28 against `tedeuxx/tadeumendonca-skills`:

```
gh issue edit 332 --repo <owner>/<repo> --milestone "nonexistent-probe-338"
→ failed to update …/issues/332: 'nonexistent-probe-338' not found
→ failed to update 1 issue        (exit 1)
```

The issue was left unchanged (`gh issue view 332 --json milestone,updatedAt` → `milestone: null`, its
`updatedAt` unmoved). **So a bulk assignment cannot appear to succeed and not have** — the failure mode
the Issue asked about does not exist on this command. It does exist one step earlier, in *selecting* the
wrong iteration, which is why the predicate above enumerates instead of naming.

**If the query returns nothing, file with no milestone and say so in the body.** That is the state right
after an iteration is fully drained, and it was the bootstrap state until the owner created the first
iteration. ~~no milestone exists in either repository~~ — **struck 2026-08-28: it does.** The command
above returns `sprint-01` in this repository, and the same query against the product repo returns
`sprint-01` there too — **two distinct milestone objects sharing a title**, which is the concrete form of
*"the current iteration is two objects"* and the reason the repo is named in the predicate rather than
assumed. **Do not invent a milestone and do not create one**: ~~`gh api` is denied in the owner's
user-level settings (`Bash(gh api:*)`, kept by his decision, mhw#242), deny from any layer wins, and there
is no `gh milestone` subcommand, so~~ *(struck 2026-11-24, mhw#593: the owner moved that deny into the
workstation's `gh api` rule set, which pre-authorises the milestones endpoint; the reason below is the
one that stands)* ~~**creating an iteration is an owner-only act performed in the
browser**~~ **creating an iteration belongs to `/sprint-planning`, which runs
~~`mhw milestone create` (a Python script until mhw#475)~~ `gh api repos/<owner>/<repo>/milestones -X POST …`
(mhw#593) with the owner present (struck 2026-11-02, mhw#242: the
browser clause went stale at #537, when that route landed); filing never creates one**. An unassigned `loop` Issue is not lost — it is counted by
`/autonomy on`'s *"`ready` items carrying NO milestone"* line at session open, which exists for exactly
this.

**What nothing enforces.** No hook runs in this method (#61), so nothing selects a `--milestone` or a
`--label` on its own, and an Issue filed with the wrong milestone, or with none while one existed, is
invisible to the tracker and to the diff. This is an instruction, and nothing asserts even that it is
present.

## What this command does NOT do

- **It does not build anything.** It opens an Issue. `autonomy on` picks it up.
- **It does not decide.** The intake advises, the owner decides, and an Issue that resolves a disagreement
  the owner has not seen is worse than one that surfaces it.
- **It does not open work nobody asked for.** The owner invoked it; that is the authorization, and it is
  the whole reason this command can exist while *only the owner opens work* still holds.

## The cost, stated once because the owner accepted it knowingly

Running the leads at capture time pays for an intake on Issues that may sit for months or never be
built. On 2026-08-03 the #166 intake cost **three** agents to conclude **defer** — that is what it cost
on the day, and the roster has since shrunk: the same intake now costs two, because `marketing-lead`
merged into `product-lead` on 2026-08-04. The trade below is unchanged; only the price moved.

That is the deliberate trade: a described-but-unclosed Issue is a decision the owner has to make again
later, at a worse moment, with less context. The alternative — intake at pick-up time — is cheaper per
Issue and puts the thinking in the path of the person trying to ship. The owner chose to front-load it.
