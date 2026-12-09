---
name: "funnel-review"
description: "Read the content funnel end to end for one period — the site's own analytics and the post metrics for what was published — and return at most two findings about where the funnel breaks. Use when the retrospective runs at the close of an iteration, or when the owner types it against a period worked by hand. It returns observations for the owner, never a ruling, and it gates nothing. It takes an optional period as its argument, typed after its name; without one it uses the active iteration."
purpose: "give published content a feedback loop the loop itself can run, because every gate in this harness reads a diff and not one of them can see whether anything published was reached, read or acted on"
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
> session checks that replaced the plugin's reporting hooks are in `agents-configuration`, *Session-start
> and end-of-turn checks*.
>
> ~~**The scripts this rite runs ship with the method (#170).** `{{method-scripts}}` in this text is the
> directory the method installs them to, the same for every agent harness, so the rite runs them from
> any repository.~~ *(Struck 2026-11-21, #489: the method installs no script; the rite runs `mhw`
> commands.)* ~~Where `{{method-scripts}}` appears in this text, it is the directory the method installs
> the documents a rite reads to, the same for every agent harness.~~ *(Struck 2026-11-24, mhw#599: this
> rite names no installed document; the collection file's contract is in step 1.)*

> **A skill, not a command, since 2026-10-26** (the owner: *"para mim sao skills"*). Invoke it by name:
> Claude Code `/funnel-review`, Codex `$funnel-review`, Kiro `/funnel-review`. Any agent harness may also load it
> on its own when the task matches its description; the rite's steps and its owner acts are
> unchanged by that.

Run the funnel review for the period the owner named after this skill's name (default: the active
iteration, derived from the pool per `/agents-configuration` rule 1 — **enumerate, never type a milestone name**).

**This rite exists because it already ran once, by hand, and found something nothing else would
have.** On 2026-09-04 one session read the site's acquisition and landing-page reports, read the post
metrics, compared both against the published corpus, and located a defect neither the owner nor the
loop had named — that a teaser asserting nothing earns no comment, and that the failure sits in the
first line. **That sitting is the rite.** What it was not, until now, is repeatable: it had no
questions written down, no store, no baseline, no cap and no way to tell a run that found nothing
from a run that could not read anything.

## What this is, and the four things it is not

**It is a READ of one period's funnel, end to end** — reach, click, read, share, contact — against
the pieces published in that period, returning where it breaks.

**It is NOT a dashboard.** The value of the prototype sitting was a *located defect*, not a set of
numbers. A rite that renders metrics and stops has replaced a finding with a chart, and a chart is
the thing that gets looked at instead of acted on.

**It is NOT a gate, and it returns no ruling.** Marketing judgement has no ruler, and this
repository's own rule is that a gate with no ruler grades taste. Every observation here is advisory
and droppable. This is the same constraint `/sprint-review` carries, for the same reason, and it is
not a posture that could be tightened later — it is what makes the rite admissible at all.

**It is NOT a generator of work.** The prototype produced three tracked items from one sitting; a
rite producing three items per period is a machine for generating work, which is the failure this
loop names first. **The cap is two findings**, declared as a number in this skill's report templates (step 2; in
`mhw funnel-review` until mhw#599) and printed into every report.

**It is NOT a publisher of unbounded numbers.** Every figure ships with its sample size and the
ceiling that bounds it, or it is printed as unusable and not as a figure.

## The cadence is the RETROSPECTIVE's — it has no clock of its own

**Owner ruling, 2026-09-11, verbatim:**

> *«a avaliacao de metricas considerando que deveriamos estar trabalhando em sprints de 1 semana
> deveria ser feita no momento da sprint retrospective acho.»*

So this rite runs **at the moment `/sprint-retrospective` runs**, and the iteration length he named is
**one week**. It declares no interval of its own ~~, and `docs/loop-cadence.md` carries no per-rite
interval field~~ — a second interval axis with one member would be a configuration surface with no
reader. *(Struck 2026-10-16, #128: that record was the plugin's; this method ships none, and nothing
here declares an interval for any rite.)*

**It is a fourth rite, not a fourth step of the retrospective.** The retrospective consults each
persona that ran, in isolation, about the **method**; this reads the **audience**. Neither finds the
other's class, which is the same reason `/sprint-review` is a separate rite rather than a section of
one. The order is `/sprint-review` → `/funnel-review` → `/sprint-retrospective` → `/sprint-planning`:
this rite's report is evidence the retrospective can feed back, exactly as the sweep's report is, so
running it after the consultation would produce evidence the consultation could not read.

**The conditional in his own sentence is carried rather than resolved.** *«considerando que
deveríamos estar trabalhando em sprints de 1 semana»* presupposes a ceremony that fires at a
container boundary. Read the mode from `docs/loop-mode.md` **before** assuming one does — and note
that under the lighter mode no rite runs at a boundary at all, so the anchor would be an anchor to
something that does not currently happen. That is a decision about the mode, not about this rite, and
nothing here resolves it.

~~**The clock carrier NOTICES this rite and cannot fire it.**~~ **The clock NOTICES this rite and
cannot fire it.** ~~`docs/loop-cadence.md` carries~~
~~`cadence-rite: docs/funnel-review /funnel-review here`, so `hooks/scripts/cadence-notice.sh` — a~~
~~`SessionStart` hook — reports how long since a report last landed in the store.~~
~~`cadence-rite: docs/funnel-review /funnel-review here FUNNEL-REVIEW-RAN`, so~~
~~`hooks/scripts/cadence-notice.sh` — a `SessionStart` hook — reports how long since a report carrying~~
~~`FUNNEL-REVIEW-RAN` last landed in the store.~~ ~~**Struck and narrowed at #473, because the struck
form was false in the direction that hides absence:** the carrier dated the newest commit under the
root, so a README and two reports that each say `FUNNEL-REVIEW-NOT-COLLECTED` were reported as this
rite's freshness while it had never read the funnel once. It now dates **only a tracked file carrying
the marker as a whole line** — *ran and found nothing* counts, *never read anything* does not — and
until one lands the notice says *"has NEVER landed a file carrying FUNNEL-REVIEW-RAN"*. The mechanism
is `docs/loop-cadence.md`'s *optional FOURTH token*. **Noticing is not firing: a hook cannot
dispatch.** And no interval is decided anywhere — the record ships with `cadence-interval-days`
undeclared and the carrier refuses to conclude rather than defaulting, which stays true until the
owner declares one.~~ *(Struck 2026-10-16, #128. The carrier record `docs/loop-cadence.md`, its
fourth token and its `cadence-interval-days` field, and the `cadence-notice.sh` hook are all the
plugin's; this method ships none of them and registers no hook at all. The #473 narrowing described
above stays true of the plugin, and its rule, that only a file carrying the marker counts, is carried
by session check 3 below. The original wording is in the plugin's `commands/funnel-review.md` at
`4882b911`.)*

**In this method the clock is session check 3** in `agents-configuration`, *Session-start and
end-of-turn checks*. It is an instruction the session follows, not a hook. The check runs
~~`mhw rite-cadence --repo <repo> docs/funnel-review FUNNEL-REVIEW-RAN` (a Python script until mhw#477), which
considers only the files under the store whose committed content at `HEAD` carries
`FUNNEL-REVIEW-RAN` as a whole line, and dates them by the author date of the latest commit that added
more of those lines to one of them than it removed. It prints
`docs/funnel-review: last ran <date> (<commit>), dated by files carrying FUNNEL-REVIEW-RAN`, or
`docs/funnel-review: never landed a file carrying FUNNEL-REVIEW-RAN` while there is none, and it exits
1 on a git failure, so a failure does not read as *never*. So *ran and found nothing* counts, and a
README or a `FUNNEL-REVIEW-NOT-COLLECTED` report does not.~~ *(Struck 2026-12-05, mhw#598: `mhw rite-cadence`
left the CLI.)* **The check now reads the `## Rites ran` section of the iteration's milestone, and this
rite writes its line there in step 3a only for a report carrying `FUNNEL-REVIEW-RAN`.** So *ran and found
nothing* still counts, and a `FUNNEL-REVIEW-NOT-COLLECTED` report still does not. **Noticing is not firing:** the check
reports and dispatches nothing, and it runs only when a session runs it. It decides no interval
either: it prints a date, and nothing in this method says how old is too old.

## The route: a read-only credential for the site's analytics, the browser for the post metrics (#443)

*(This heading read "The route is the owner's own authenticated browser — and there is no credential"
until mhw#443. Both halves changed for the site's own analytics; the browser half stands for the post
metrics.)*

**Owner ruling, 2026-09-10, verbatim:**

> *«hoje o chrome do host esta autenticado. o claude in chrome consegue acessar.»*

*(The tool he named is no longer the carrier. His ruling of 2026-12-05 on mhw#626, «Só chrome-devtools»,
made the `chrome-devtools` server the one browser tool on every host, and the workstation switches Claude
in Chrome off under a declared MCP active set: mhw ADR-0058. The quote stays as he said it; the route
table below carries the change.)*

He was offered two routes — an attended fetch he drives by hand, or a read credential held by the
harness — and took neither. ~~**The harness holds no credential of its own and will not.**~~ *(Struck
2026-12-09, mhw#443: the owner reversed it on 2026-12-05, below.)* ~~Claude in
Chrome drives a session that is already authenticated as him; nothing is stored and nothing is
granted to this plugin.~~ The host's authenticated-browser capability drives a browser session that
is already authenticated as him; nothing is stored and nothing is granted to this method. The
examination a harness-held credential would have owed is therefore **not owed**, because there is no
credential surface to examine.

**Since mhw#443, the site's own analytics have a credential route, and the browser is not used for
them.** The owner, 2026-11-07 (translated): *"can't we generate a GA token so you no longer need to
scrape the screen with chrome devtools in some of the loop's rites?"*; and on 2026-12-05 he chose the
credential, *"Service account Viewer"* (translated): a Google Cloud service account holding only the Viewer role on
the analytics property, its key in the login Keychain as the item
`mcp.google-analytics.GA_SERVICE_ACCOUNT_KEY`. mhw ADR-0064 (proposed) records the read
path: a read-only MCP server (mhw's `src/mcp/analytics-read.js`, which reports itself as
`mhw-analytics-read`), declared in the owner's local MCP definition under an entry name he chooses (the
record's example is `google-analytics`), which the Keychain launcher starts with that key. It exposes one
tool, `run_report`, over the analytics Data API with the read-only scope.

- **The collection runs in the root session.** That session holds the owner's MCP servers;
  `product-lead`, the only persona with a browser grant, is granted `chrome-devtools` and not
  `run_report`. A dispatched persona does not read these surfaces.

- **Its surfaces are `ga4` and `site`.** Everything this rite reads there (sessions, the acquisition
  split, landing pages, funnel events, per piece × per language) goes through `run_report`.
- **The post metrics stay on the browser route** (`linkedin`); this credential does not reach them.
- **The credential, not a permission rule, bounds the act.** It cannot write; no deny rule sees an MCP
  tool call.
- **Creating the account, granting the Viewer role and moving its key into the Keychain are the
  owner's acts.** No key value enters this rite, its collection file or any report. The key is stored
  as **a one-line base64 of its JSON** (a typed prompt takes at most 128 characters, and a `-w` argument
  would put the key in a process's argv), through `security`'s command reader on standard input, in his
  own terminal; `printf` is a shell builtin, so the value is in no argv and not in the history:

  ```sh
  { printf 'add-generic-password -U -a %s -s mcp.google-analytics.GA_SERVICE_ACCOUNT_KEY -w ' "$USER"
    base64 -i "<the downloaded key file>" | tr -d '\n'; printf '\n'; } | security -i
  ```

  Then he checks it with the server's `--check-key`, through the launcher, which decodes the key and
  signs once, locally, sending nothing; mhw ADR-0064 gives that line and the throwaway-keychain run to
  make first. Whether `security -i` takes a line this long is **his measurement; no agent has made it**
  (the deny floor forbids an agent to store a secret).

**The route is a capability, not a product.** His 2026-09-10 sentence names the carrier of the host
he was on. His ruling of 2026-09-30
([#128](https://github.com/tedeuxx/mhw/issues/128#issuecomment-6099743451)) makes browser collection
a capability requirement that each supported host resolves through its own native carrier, with
evidence at the real runtime boundary. Where a host does not carry it yet, the gap is stated and the
rite records its honest state on that host; the procedure does not send the work to another host.
Step 0 states, per host, what is established.

**Two consequences, and the second is this rite's sharpest property.**

1. **The rite is CONDITIONALLY COLLECTABLE.** It reads when a session runs with an authenticated
   browser present; with none, it reads nothing. Nothing in this harness can open one.
2. **So the two states print DIFFERENT LITERALS**, at column 0, in the report:

   | literal | what it means |
   |---|---|
   | `FUNNEL-REVIEW-NOT-COLLECTED` | **nothing was read.** There is no findings section at all — not an empty one, none |
   | `FUNNEL-REVIEW-RAN` | **the surfaces were read.** The findings section exists and may say it is empty, which is a result |

   **A rite that quietly does nothing is indistinguishable from one that ran and found nothing.** That
   is this repository's own named worst shape and it is the whole reason the two literals exist.
   Step 2's two report templates carry one literal each, and mhw's `test/method/funnel-review.test.js`
   asserts that each template carries its own literal and **not** the other's (a check of the text, not
   of a report a session wrote).

## The containment is STATED, not implied — ~~measured, at head~~ at this method's real level

~~**No hook in this plugin observes the browser route.** Every registered hook sits on one of three
explicit matchers or on an unfiltered event, and a browser-extension act is none of them:~~

~~**Both figures are true and they answer different questions** — 16 registrations across 15 distinct
scripts, because `preflight.sh` is registered twice. Publish whichever you mean, with its selector.~~

~~**And no registered hook reaches an external surface of its own:**~~

*(Struck 2026-10-16, #128. These three passages were measured over the plugin's hook registry, which
this method does not ship. Two fenced blocks are removed rather than struck, because a fenced command
cannot carry a strike and would read as one to run here: the block after the first passage, three
`jq` reads of `hooks/hooks.json` (its matchers, 16 registrations, 15 distinct scripts), and the block
after the third, a `curl`/`wget`/`nc` search over the registered scripts (no output) with its `gh`
calibration (11). Both are in the plugin's `commands/funnel-review.md` at `4882b911`, this text's
source. The plugin's `mcp-guard.sh` measurement that followed them is struck below.)*

**No hook observes the browser route, because this method registers no hook.** The workstation's
rule is hooks only for existential risk, and the method's tree carries no hook registry:
`git ls-files | grep -c hooks.json` prints `0` in the method's source repository. What the
workstation does install is the deny floor, and it is not a browser control: its rules are shell
command patterns and credential file paths (the `cmd`, `glob` and `file` lines of
`global/deny-floor.conf` there). A browser act is neither a shell command nor a file access, so no
floor rule names it.

**So reads and writes travel the same ungated road**, and that is a fact this rite carries rather
than a boundary it implies. Nothing verifies that the rite ran, nothing verifies what it read, and
nothing would notice a fabricated collection file.

~~**What IS mechanical, and it is a different surface entirely.** The only browser a *dispatched
persona* can reach in this plugin is `product-lead`'s read-only `chrome-devtools` subset, and
`hooks/scripts/mcp-guard.sh` denies it to every other persona by default — measured, same payload
shape, only the `agent_type` varying: `product-lead` + `navigate_page` draws no decision, and
`quality-assurance` + the same tool comes back denied with *"holds no MCP grant"*. That guard is
**not** what contains this rite's route; it contains a different one, and saying so is the point.~~
*(Struck 2026-10-16, #128: that guard is the plugin's and does not run here.)*

**What limits a different surface, and it is each agent's own tool list.** `product-lead` is the
only agent whose `tools:` line names the shipped `chrome-devtools` server (`grep -n '^tools:'
agents/*.md` in the method), and its brief records that the input-carrying tools are excluded
natively in Claude Code and Kiro and by instruction in Codex. That list limits the shipped server;
~~it is **not** what contains this rite's route, which is the host's authenticated browser, and the
root session that usually holds that browser is bound by no agent's tool list.~~ *(Struck 2026-12-08,
mhw#626: since mhw ADR-0058 the shipped server is this rite's route.)* For `product-lead` it is now the
route's limit too. The root session, which usually runs the collection, is bound by no agent's tool
list, so there the route is as open as it was.

## The steps

### 0 · Before anything is dispatched — are the routes reachable on THIS host? (#473; the analytics credential since mhw#443)

**~~Every record this store holds is~~ The plugin's store held two records before 2026-10-10, both
`FUNNEL-REVIEW-NOT-COLLECTED`, and both times the rite learned the browser was missing only after its
driver had been dispatched** (`docs/funnel-review/sprint-02.md`,
`docs/funnel-review/sprint-04.md`; the sprint-03+04 retrospective's `product-lead` finding 2, carried
onto #473 and incorporated by the owner — *«pode incorpora-los e estima-los»*, 2026-09-24). So the
context that is about to run this rite checks the route **first**, and a dispatch that can only write
the not-collected literal is not made.

**Two routes are checked, one per kind of surface (mhw#443).**

**The site's analytics (`ga4`, `site`): the `run_report` tool.** The check is one call for the period,
metric `sessions`, no dimension. **It passes when the call returns a report** (a `rowCount`, zero
included); the rite then reads every `ga4`/`site` figure through the same tool. **Every failure below is
a blocker raised to the owner by name, never a silent skip** (#443, as #131 requires), except a
rejected request, which is the rite's own to correct. Quote the line the server or the launcher
printed: it names what failed, never a value or an upstream body.

| what the session shows | the cause | the blocker raised |
|---|---|---|
| **the tool is absent**: the server did not start | the Keychain item `mcp.google-analytics.GA_SERVICE_ACCOUNT_KEY` is missing or empty (the launcher names `GA_SERVICE_ACCOUNT_KEY` and its source); no entry for the server in the local MCP definition; the entry names a server path that moved (Node exits `MODULE_NOT_FOUND`); or the session started before the last `mhw install`. Run `mhw mcp check`, which starts each server of the declared MCP active set and says whether it answers (so the entry must be in `active_set`), to tell them apart | **the credential or the definition**: the cause `mhw mcp check` named |
| `BLOCKER analytics credential missing`, `BLOCKER analytics credential unusable`, `BLOCKER analytics credential refused by <endpoint>: HTTP <n> <code>` | the key is absent, is not a service-account key (JSON, or a one-line base64 of it), cannot sign, names a foreign token endpoint, or Google refused it (token endpoint 400, 401 or 403; Data API 401 or 403) | **the credential**: store it again, or grant the Viewer role |
| `BLOCKER analytics property not declared`, `BLOCKER analytics property not found: HTTP 404` | `GA_PROPERTY_ID` in the definition entry is missing or not the numeric id, or names no property | **the definition**: correct `GA_PROPERTY_ID` |
| `BLOCKER analytics unreachable: <endpoint> did not answer`, `BLOCKER analytics service failing: <what>` | no network, or Google answered 5xx or 429, or returned no token or an unreadable report. **The credential is not the cause** | **the service**: retry later. Never ask the owner to store the credential again for this |
| an error with no `BLOCKER` prefix: `the report request was rejected: HTTP <n> …` | the rite's own call is wrong (a dimension or metric name, a filter) | none: correct the call and make it again. It is not a reason to write `collected: no` |

For a **credential** or **definition** blocker, ask the owner the step-0 picker below with **Connect**
reading **Store the analytics credential** or **Correct the analytics definition** (then `mhw install`
and a fresh session). For a **service** blocker, **Connect** reads **Retry when the service answers**.
**Do not fall back to the browser for `ga4` or `site`**: mhw#443 retired that route for them. *Skip*
and *I fill* keep their consequences.

**The first run with the credential is a parity run, once.** Read one period's `ga4` figures through
`run_report` and the same figures through the browser, and record both in the report with their
sources. They must agree; a difference is the run's first finding, and the browser figure is not
carried into the collection file. No parity run is recorded yet (#443, criterion 3), so until one is,
say in every report that the credential route is not yet calibrated against the browser.

**The post metrics (`linkedin`): the browser route below.** The table and the picker that follow apply
to it unchanged.

**Stated per host, because the route is a property of the host and not of this rite.** ~~*"Claude in
Chrome"* is one host's name for it; it does not exist on the other.~~ Each host carries the
capability through its own native carrier, or does not carry it yet; ~~*"Claude in Chrome"* is Claude
Code's carrier and names nothing on another host.~~ *(Struck 2026-12-08, mhw#626: since mhw ADR-0058
the carrier is the same on every host, the `chrome-devtools` server, which attaches to the owner's own
running Chrome and its logins (`--autoConnect`, mhw#224). Claude Code's built-in Claude in Chrome server
is switched off under a declared MCP active set.)* No row
below is a substitute for another: when the route is not reachable on this host, the picker below is
asked on this host.

| host | the route | the check, and how settled it is |
|---|---|---|
| **Claude Code, Codex, Kiro** (since mhw#626) | the `chrome-devtools` server, rendered by the workstation to the three agent harnesses and attached to the owner's own running Chrome | **one read-only read of the analytics surface's content** through the server (a snapshot or the page text of the authenticated analytics tab, never a form, a click or a script). **It passes when that read returns the surface's content**, and then the rite continues to step 1; otherwise the route is not reachable here and the picker below is asked. No such read is recorded on any host yet, so the first run is the measurement, and its outcome is said in the report |
| ~~**Claude Code**~~ (before mhw#626; Claude Code's built-in server for it is switched off under a declared MCP active set) | the Claude in Chrome extension, driven by the session that holds it | one read-only call to the extension. **Measured failure form:** *"Browser extension is not connected"* — the exact text ~~`docs/funnel-review/collected/sprint-04.tsv` records~~ the plugin's store records in `docs/funnel-review/collected/sprint-04.tsv`. **One collection file declares a read** from the root session through this extension: the plugin's store, `collected/sprint-05.tsv`, reported as `FUNNEL-REVIEW-RAN` in `docs/funnel-review/sprint-05.md`, committed 2026-10-10. No collection file in that store declares a read by a dispatched persona (`collected/sprint-02.tsv`, written by one, collected nothing) |
| ~~**Codex**~~ (before mhw#626; replaced by the first row) | its native Chrome carrier. The probe of 2026-09-30 ([#128, probe](https://github.com/tedeuxx/mhw/issues/128#issuecomment-6099743491); [#128, correction](https://github.com/tedeuxx/mhw/issues/128#issuecomment-6099743514)), from the **root session**: carrier reachable, **observed**; the authenticated analytics tab discovered, **observed**; its content read, **not observed** (each bounded read timed out). From a **dispatched persona**: **not observed**, per the correction, which supersedes the probe's dispatched-persona lines | none that has passed — treat the route as **not reachable** until one attempt reads an analytics surface's content and says so. The probe proves only its bounded failures, not that the page is unreadable from Codex; the probe records that a clean attempt must let the collector own the tab first |
| ~~**Kiro**~~ (before mhw#626; replaced by the first row) | not measured | treat as not reachable |
| **any other host** | ~~unmeasured~~ not measured | treat as not reachable |

~~**Codex** · **not established.** Its extension browser drove the production site for the sprint-03
sweep (`-io` `docs/iteration-sweep/sprint-03.md`), unauthenticated; whether that browser carries the
owner's analytics login is **unmeasured** · none that can pass today — treat the route as **not
reachable** until one attempt reads an analytics surface and says so.~~ *(The Codex row before
2026-10-16, #128. The 2026-09-30 probe replaced its last clause; the sweep clause is not re-verified
here.)*

~~**The shipped `chrome-devtools` server is NOT this route on any host**, and must not be tried as a
fallback: it holds no authenticated session to any analytics or post-metrics surface (the sprint-04
record says so in its own reason), and it has not completed a sweep of any kind (#525).~~ *(Struck
2026-12-08, mhw#626: it IS the route on every host since mhw ADR-0058. Its first reason stopped being
true with mhw#224, which attached it to the owner's own Chrome and its logins; the sprint-04 record
describes the isolated launch before that. That it has not read an analytics surface yet is what the
first row of the table says.)*

~~**If the route is not reachable, send the owner ONE line — an ACTION, not a menu:**~~

~~`Connect <the route above> on <host> for /funnel-review <period> — or reply "skip", or fill docs/funnel-review/collected/<period>.tsv yourself.`~~

**Struck 2026-09-25: this is a DECISION, and the struck line called it an action.** It offers three
different acts, and a second one is clearly defensible: `skip` trades a period's reading for no wait.
By the HITL escalation format (the `orchestration` skill's *How to ask the owner* since #176; a root-brief section before that, `CLAUDE.md` until #562), rule 4, that makes it a decision. Rule 3 then requires a
picker, not options numbered or listed in prose. The struck wording came from the retrospective
proposal the owner incorporated (*"one ACTION line: connect, or skip"*). The agents-lead lens on
PR #528 found that it contradicts his own escalation rules. Those rules bind the context that asks
(the root brief then, the `orchestration` skill since #176), so they win. The struck line stays visible, even though it never reached `main`.
The lens marker on PR #528 quotes it, and the retrospective proposal still carries the wording, so a
reader coming from either should find it here and see why it changed.

**If the route is not reachable, ask the owner ONE question, as a picker with these three options.
Each option states its consequence, and that consequence is the whole preamble:**

| option | its consequence, stated in the option |
|---|---|
| **Connect** `<the route above>` on `<host>` | the check runs again once he says it is connected, and the rite continues to step 1 on this host |
| **Skip** `<period>` | one `collected: no skipped by the owner` line is written, step 2 prints the not-collected report, and that period has no reading and no baseline |
| **I fill** `collected/<period>.tsv` | no browser is involved. His file runs step 2 unchanged, and he types the figures himself |

- **One question, three options: rule 1 and a ceiling of four.** The question is the whole
  activation. The host and the route go into the option labels, not into a paragraph before them.
- **Bounded exactly as rule 3 is.** A picker is absent from a headless session, and there the model
  falls back silently to the prose numbering this forbids. This step addresses the context that holds
  the browser route, which today is an interactive session. A headless run of this rite would break
  the rule, and nothing would say so.
- **`Skip`** — record it in **one line**: the collection file is
  `collected: no skipped by the owner on <date>: <route> not reachable on <host>`, and step 2 turns it
  into the not-collected report. **A skip is a result with a reason; an absent file is not.**
- **He fills the collection file himself** — the owner's alternative, and it needs no browser in the
  loop at all. His file declares `collected: yes <date> owner` and carries `figure:` lines in the
  collection file's shape (step 1); step 2 reads it unchanged. **Nothing here can tell his file from a driver's, and
  nothing needs to**: both are assertions by whoever wrote them, which is the bound the store already
  carries.

**An unreachable browser is a blocker raised to the owner, never a silent skip (#131).** Owner
requirement, 2026-10-10, verbatim: *«lembre-se que a retrospectiva deve contemplar sempre analise dos
dados de google analytics que temos sobre audiencia e tendencias de consumo dos conteudos para
alinhamento de rota.»* On the sprint-05 close the browser looked unreachable and this rite was skipped
without asking him; he corrected it in the same session. So:

- **The picker above is asked before anything is written.** No collection file, no report and no
  dispatch comes first. The context that ran the check asks it, in the same turn it found the route
  missing.
- **`FUNNEL-REVIEW-NOT-COLLECTED` is legitimate only after his answer**: his **Skip**, or his
  confirmation that the route cannot be made reachable on this host for this period. Record that
  confirmation the way a skip is recorded, with his reason:
  `collected: no owner confirmed on <date>: <route> cannot be made reachable on <host>`.
- **A not-collected report written before he answered is the defect**, whatever the reason in its
  line. "The browser looked unreachable" is the check's result, not his decision.
- **Connecting the route is his act, and nothing stands in for it.** The rite does not fall back to
  another route while it waits for his answer. ~~the shipped `chrome-devtools` server is not this route
  (above).~~ *(Struck 2026-12-08, mhw#626: it is the route now; there is no other to fall back to.)*

**Evidence level: an instruction.** Nothing fires this rite, nothing checks that the picker was asked
before the file was written, and a `collected: no` line written without asking him reads exactly like
one written after. The order is held by whoever runs the rite.

**What this check does NOT establish, said so it is not over-read.** It proves reachability for the
context that ran it — the one holding ~~the extension~~ the host's browser route. **Whether a
dispatched subagent can drive ~~that extension~~ that route is still ~~unmeasured~~ not established on any host** (per the
correction cited in the table, the traced Codex dispatch made no browser call), which is why step 1 below says collection happens wherever the
browser is reachable rather than *"in the driver"*. ~~One attempt with the extension connected would
settle it; this slice did not have one.~~ One attempt on a host, with that host's route connected,
would settle it for that host.

### 1 · Collect — the site's analytics through `run_report`, the post metrics where the authenticated browser is

**The output of this step is a file, not a paragraph:**
`docs/funnel-review/collected/<period>.tsv` in the consuming repository, in the shape *The collection
file* below declares. ~~in the contract the method installed beside its scripts~~ *(struck
2026-11-24, mhw#599: the contract left with the command; its declarations are below.)* Until #181 this sentence pointed
at a README inside the store, and that README lived only in the plugin's own store, in the mirror repository, which
a rite installed from the method cannot read. The store is the consuming
repository's; a store kept in another repository before #181 stays there, as history, and the
baseline restarts in the consumer's.

**Read the consumer's declarations first.** Beside its store, the consuming repository declares what
this rite must not name: the analytics dimensions that carry the **piece** and the **language** of a
read, how an edition's key is derived from them, the name of its internal-traffic marking and filter,
and the saved reports the driver may read. If a declaration is missing, collect what does not need it
and say in the collection file what could not be split.

Read, for the period:

- **the site's own analytics** — sessions, the acquisition split, the landing pages, and every funnel
  event the site declares, **through `run_report` since mhw#443; the browser is never the source of a
  `ga4` or `site` line in the collection file** (step 0; the one-time parity run reads it for comparison). Declare
  that route in the provenance: `collected: yes <date> run_report` (`run_report+browser` when the post
  metrics were read too). Read the event names out of the consuming repository rather than typing a
  list here: a list rots, and the declared set is in that repo's own analytics module;
- **every per-piece read and engagement figure, per piece × per language**, using the per-piece and
  per-language dimensions the consuming repository declares. Group editions by the key that repository
  derives. Write each one with the qualified metric spelling `<metric>:<piece>:<language>`; whole-site
  figures stay unqualified. The report prints a language caveat on every qualified figure, because a
  link pinned to one language sets that value by the link, not by the reader. **A neutral share
  address**, one that carries no language of its own, **stays a page-path figure**: it is reported
  under its path, never assigned a language;
- **the post metrics** ~~for each piece published in the period~~ for **each post** published in the
  period, whatever its format — impressions, reactions, comments. *(Widened 2026-11-23, mhw#564: a
  rotation post has no piece behind it, so "each piece" missed it.)* **Each
  post figure carries the post's format code** from `published-voice` rule 26, read from the post
  record the consuming repository keeps, in the post spelling
  `<metric>.<format>.<post>` (for example `reactions.F2.<post>`). A post whose record carries no code is
  written with the format `unlabelled`, **never with a guessed code**;
- **nothing else.** X analytics are out of scope by name; they were not read even in the prototype.

**Declare the internal-traffic state; never leave it to be assumed.** The collection file carries one
column-0 line, `internal-traffic: <none|testing-excluded-by-query|active> <effective-date> <how>`, and
the report header prints it. A file without it prints an UNDECLARED line saying the figures may
include the owner's own sessions. By the state of the property's internal-traffic filter:

- **in Testing** — exclude marked traffic in every query, declare `testing-excluded-by-query`, **and**
  collect the count of marked sessions in the window as a `figure:` line of its own. That count is the
  calibration figure: it says how much the exclusion removed;
- **Active** — declare `active` with the date it took effect. From then on the property drops marked
  sessions before any query sees them, so **the calibration count can no longer be observed**. A
  window that starts before the effective date is **only partly filtered**: say so in the report, and
  do not compare it with a fully filtered period as if the two were alike;
- **no marking exists** — declare `none`, and read every figure as including the owner's own sessions.

#### The collection file — its shape, read literally

**This section is the collection file's contract.** ~~The store contract the method installed
beside its scripts~~ *(struck 2026-11-24, mhw#599: that contract, its fixtures and `mhw funnel-review`
left the CLI together; what they declared is here.)*
Each declaration is positional, at column 0, read literally. A token that can also occur inside
wrapped prose is not a declaration; a **position** is.

```
collected: yes <date> <provenance>                                   the surfaces were read
collected: no  <reason>                                              they were not, and this is NOT "no findings"
internal-traffic: <none|testing-excluded-by-query|active> <effective-date> <how>
figure: <surface> <metric> <value> <sample-size>
```

- Lines starting with `#` and blank lines are ignored. Only the first `collected:` and the first
  `internal-traffic:` line count.
- **A skipped period** is `collected: no skipped by the owner on <date>: <reason>`; **a file the owner
  filled in himself** declares `collected: yes <date> owner`.
- **`<surface>` is a closed set:** `ga4` and `site` (the site's own analytics), `linkedin` and `x`
  (platform-reported). Any other surface is UNDECLARED (step 2).
- **`<metric>`** is a whole-site name, or `<metric>:<piece>:<language>` for a per-piece, per-language
  figure, or `<metric>.<format>.<post>` for a post figure. No part carries a space or a `:` beyond
  these separators. A post figure carries no language, so it gets no language caveat.
- **`<sample-size>` is mandatory and is digits only.** A line without one is not a figure.
- **The period name is any string that sorts.** The prior period is the greatest collected name
  lexically below this one; lexical on purpose, so mix no two naming conventions in one store.
- **The two files of a period are different kinds of thing.** `collected/<period>.tsv` is the only
  record that a surface was read, and what the next period compares against; `<period>.md` is the
  report, derived from it. Keep both.

~~**Write `collected: no <reason>` and stop when the browser is not authenticated.**~~ *(Struck
2026-11-01, #131: it let the not-collected file be written without asking him.)* **When the browser
is not authenticated, go back to step 0's picker; write `collected: no <reason>` and stop only after
his Skip or his confirmation.** That is the
honest output of a step that could not run, and it is what makes the not-collected literal reachable.
Do not guess a number, do not carry one forward from the prior period, and do not omit the file.

**Whether a dispatched subagent can drive ~~the Claude in Chrome extension~~ the host's authenticated
browser at all is UNMEASURED — that is a hypothesis, in those words**, and this rite is shaped so the answer does not matter: collection
happens wherever the authenticated browser is reachable, and every step after it needs no browser.
What would settle it is one dispatch attempting the act and reporting what came back.

### 2 · Analyse — you compute it, against the committed file, and every figure cites its line

~~`mhw funnel-review <period>`~~ *(struck 2026-11-24, mhw#599: the command left the CLI. The owner
accepted the trade on 2026-11-23, «Aceito, com fonte»: the driver computes the figures, each citing its
source, and the report is no longer byte-for-byte repeatable.)* **No network call, no credential, no
browser:** read `docs/funnel-review/collected/<period>.tsv` and the prior period's file, both committed,
and nothing else.

**1. Decide the state from the `collected:` line, and nothing else.**

- No collection file at that path, a file with no column-0 `collected:` line, or one that says neither
  `yes` nor `no` → **NOT-COLLECTED**, with that reason.
- `collected: no …` → **NOT-COLLECTED**, quoting the line as the reason. No figure below it is used.
- `collected: yes …` → **RAN**.

**2. On RAN, turn each `figure:` line into one figure, and cite it.** For every figure, write:

```
- <surface> · <metric> = <value> · n=<sample-size> · <baseline> · <ceiling>[ · <locale caveat>] · source: collected/<period>.tsv line <L>
```

- **`source:` is the line number in the committed collection file**, so the owner can check the figure
  against the line it came from. A figure with no source line is not written. A number you derived
  yourself (a ratio, a sum, a per-format group) is written as derived and names every source line it
  used: `derived from collected/<period>.tsv lines <L1>, <L2>`.
- **`<baseline>`**: the prior period's line with **the same surface and the same metric, compared as
  plain strings** (a `.` matches only itself): `prior <prior> = <value> (n=<n>), collected/<prior>.tsv
  line <L>`; `not measured in <prior>` when it has no such line; `no prior period on record` when there
  is no prior file.
- **`<ceiling>`**, by surface, and it rides with every figure:
  - `ga4`, `site`: `consent-ceiling: consenting sessions only — the consent banner gates analytics on
    this site, so a reader who declined is invisible by design`;
  - `linkedin`, `x`: `consent-ceiling: does not apply to <surface> — this figure is platform-reported,
    the consent banner gates nothing there, and the platform's own sampling is unstated and
    unverifiable from here`;
  - anything else: `consent-ceiling: UNDECLARED for surface <surface> — read the figure as unbounded,
    and declare the surface before quoting it`.
- **The locale caveat**, only on a `<metric>:<piece>:<language>` figure: `locale-caveat: a link pinned
  to one language sets this value by the link, not by the reader`.
- **A `figure:` line with fewer than four fields, or a sample size that is not digits, is UNUSABLE**:
  quote it verbatim under `## Unusable collection lines`, with its line number, and never as a figure.
  Dropping it would hide that a collection came back wrong.

**3. The internal-traffic line.** Copy the file's `internal-traffic:` line verbatim into the header when
its state is one of the three and it carries a date and a `<how>`. Otherwise write
`internal-traffic: UNDECLARED — figures may include the owner's own sessions`, quoting what the file
declared, if anything.

**Check before you land it**, because nothing else will: every figure's value and n are the ones on its
source line, every baseline is the prior file's line it names, and no figure lacks a `source:`. The
figures are your reading of the file, not a computation anyone can re-run byte for byte; the source
citation is what makes each one checkable.

### The report — two templates, one per state

**NOT-COLLECTED** (no findings section at all):

```
# <period> — funnel review

commit: <git rev-parse HEAD of the store's repository>
collection: docs/funnel-review/collected/<period>.tsv
cap: 2 findings, the ceiling and not a quota
<the internal-traffic line, or UNDECLARED>

FUNNEL-REVIEW-NOT-COLLECTED

Nothing was read this period. Reason: <the reason>

This is NOT "the funnel is healthy" and it is NOT "no findings". No surface was reached, so this
report makes no claim about the funnel at all.
```

**RAN**:

```
# <period> — funnel review

commit: <git rev-parse HEAD of the store's repository>
collection: docs/funnel-review/collected/<period>.tsv
cap: 2 findings, the ceiling and not a quota
<the internal-traffic line, or UNDECLARED>

FUNNEL-REVIEW-RAN

## Figures

<one line per figure, as above; or "None. The surfaces were read and returned no usable figure.">

## Unusable collection lines

<only when there is one>

## Findings

<at most 2, or "None this period">

## What I would leave alone
```

The literal is written **at column 0, exactly once**, and the two never appear in one report. The cap
line is in every report. **The candidate-rule shape (step 3) goes under Findings only, and only at
column 0 when it is a real candidate**: never paste it as an example, or the planning queue counts it.

### 3 · Report — at most two findings, into the store

`product-lead` writes `docs/funnel-review/<period>.md`. It is the driver where the project's root
brief gives it the market side: since mhw#578 its method brief carries none, and a consuming project
that runs this rite carries that half as a rule in its own brief (this rite leaves the method with the
content lane, mhw#577). **In a project with no such rule, do not dispatch it for this rite: say so.**
The owner named that view for exactly this work. It holds `Write` and `Bash`, so it does step 2 and
lands the file itself; nothing
is relayed through the orchestrator, because relaying is what turns a rite's own artifact into
somebody else's summary of it.

**When the report compares posts, it compares them BY FORMAT CODE (mhw#564).** Read the format
segment of each post figure and group by it: `F1` against `F1`, `F2` against `F2`, each `F3` variant
on its own, on **reactions and comments**, which are what a post is measured on; impressions are
context, not the score. Never pool formats into one average, and never compare a rotation post with
an `F1` post as if alike: one carries a link and an article, the other carries neither. **`unlabelled`
posts are reported as such and left out of every per-format comparison.** Say the n of each group
beside it; one post per format is a story about one post. A per-format group is a derived figure
(step 2): it names every source line it used.

**A finding is:** what the numbers show · the figure that shows it · what it costs · the change
proposed, or the price of leaving it. **At most two, the driver choosing which** — and *"None this
period"* under the heading is a result, where a deleted heading is a step that silently did not run.

**A finding MAY carry a candidate rule for `published-voice` (#473)** — the one path from what the
audience did to the ruler that governs the next draft. Before this, the ruler was recalibrated from
one source only: the owner's own rejections, relayed by hand (#471, #472). **The shape, and each part
is what #471 and #472 already did by hand:**

```
Candidate rule: <the rule, one sentence, in the ruler's own register>
Evidence: <each `figure:` line it rests on, quoted verbatim from collected/<period>.tsv, n included>
```

- **Evidence is quoted, never paraphrased, and only from a committed collection file.** A candidate
  whose evidence is not a `figure:` line in this period's collection — or the prior period's, for a
  movement — **is not proposed.** An observation with no citable figure is still a finding; it is not
  a candidate.
- **It is a candidate inside a finding, not a third finding.** The cap is unchanged.
- **The not-collected branch carries none**, because it carries no findings section at all.
- **`Candidate rule:` and `Evidence:` are written at COLUMN 0**, exactly as above. The position is
  what `/sprint-planning` reads the queue by (step 4). ~~It is also what keeps the shape that
  `mhw funnel-review` prints as guidance from counting as a candidate.~~ *(Struck 2026-11-24, mhw#599:
  the command left the CLI, and no report carries the shape as guidance any more.)* Write the shape
  only for a real candidate: a pasted example at column 0 is counted as an open one.

**The honest bound on a candidate, stated with it rather than discovered later:** the samples are
small — #473's own body reports one read event reaching a single-digit number of users over four
weeks, a figure it publishes without a command, so nothing in this tree can re-derive it — so **a
candidate is a story
about that n**, and its evidence line shows the n precisely so the owner can weigh it.

### 3a · Record the run in the iteration's milestone (mhw#598)

**When the rite has finished, once the report is committed and pushed, record the run in the description of
the milestone of the iteration whose retrospective this rite runs beside.**
This line is what proves the rite ran (owner, 2026-11-23: «Seção no milestone»), and session check 3 of
`agents-configuration` reads it. The section is `## Rites ran`, one line per rite,
`- funnel-review <YYYY-MM-DD> <report link>`; a second run for the same iteration replaces this rite's line.
**Only a report carrying `FUNNEL-REVIEW-RAN` is a run.** A `FUNNEL-REVIEW-NOT-COLLECTED` report
writes no line.
Use today's UTC date and a link to the report at its commit
(`https://github.com/<owner>/<repo>/blob/<commit>/<path>`), so the link survives the branch. Compose
the new description from the current one:

```
# rite-record: funnel-review
gh api repos/<owner>/<repo>/milestones/<number> | jq -rs --arg rite funnel-review --arg date <date> --arg link <report-link> '
def lines: (.description // "") | gsub("\r"; "") | sub("\n+$"; "") | split("\n");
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
exits non-zero and prints nothing. `Write` that text to a scratchpad file, then update under the expect-before-update
guard of `/sprint-planning` step 4a: keep the description the compose read, read it again
(`gh api repos/<owner>/<repo>/milestones/<number> --jq .description`), and only if it is unchanged run
`gh api repos/<owner>/<repo>/milestones/<number> -X PATCH -F description=@<path>`. If it changed,
compose again. **If the update fails, say so in the rite's report to the owner**: until the line is
written, session check 3 reads this rite as not having run. Nothing writes the line but this step.

### 4 · The output is a PROPOSAL, and the owner opens whatever becomes work

**A candidate rule reaches `published-voice` only by the owner's ruling.** He holds the voice; a
metric does not get to change how he writes, and the loop's job is to put a defensible candidate in
front of him, not to adopt one. So nothing in this rite edits the ruler, and a candidate he has not
ruled on stays in its report.

~~**How a ruled candidate then lands is NOT decided** — one at a time, each on its own ruling, or as a
queue ruled at `/sprint-planning`. #473's body leaves it open and the build asked him rather than
choosing: the question is on #473. Until he answers, a candidate reaches him inside the period's
report and nothing moves it further.~~ **Struck 2026-09-25: he answered.** The question was put to him
on #473 as a picker (*"Uma por vez"* · *"Fila no planning"*), and he chose **Fila no planning**.
Candidates accumulate as a queue, and he rules on them together at `/sprint-planning`. A candidate may
wait up to one sprint, and that cost was stated in the option he picked.

**Decided by the build, not by his ruling: the `held` carry-over, and it lengthens that wait.** A
candidate he marks `held` stays open and is counted again at the next planning, and he can hold it
again there. So a held candidate can wait **more than one sprint**, with no upper limit. The option he
picked quoted one sprint. `held` exists so that a candidate he wants to see again does not have to be
closed as `not adopted`. Each extra sprint of waiting is his explicit act at a planning, never a
default. It is reversible: dropping `held` from the three rulings below restores the one-sprint bound.

**The queue is the reports themselves. No new store exists.** A candidate waits where the rite
wrote it, in `docs/funnel-review/<period>.md`. A candidate is **open** until a `Ruled:` line other
than `held` follows its `Evidence:` line(s), at column 0. A `held` line records the planning that
deferred it, and the candidate stays open under it:

```
Ruled: adopted <YYYY-MM-DD> at /sprint-planning <iteration>
Ruled: not adopted <YYYY-MM-DD> at /sprint-planning <iteration>
Ruled: held <YYYY-MM-DD> at /sprint-planning <iteration>
```

**Why the ruling goes in the report and not somewhere new.** The candidate, its evidence and its
ruling then sit in one versioned file, so the queue is readable with one `grep`:

```
grep -nE '^(Candidate rule|Evidence|Ruled):' docs/funnel-review/*.md
```

A separate queue file would be a second copy of each candidate. Nothing would keep the copy
aligned with the report, which is the drift this repository keeps paying for. **At the time of
writing that command prints nothing.** ~~Both reports in the store are `FUNNEL-REVIEW-NOT-COLLECTED`,
so no candidate has ever been proposed.~~ *(Struck 2026-10-16, #128: the store gained a RAN report.)*
As of 2026-10-10 the plugin's store held three reports: two `FUNNEL-REVIEW-NOT-COLLECTED` (sprint-02,
sprint-04) and one `FUNNEL-REVIEW-RAN` (sprint-05) with no `Candidate rule:` line, so that command
still printed nothing there. As of 2026-10-16 the consuming repository's `main` holds no file under
`docs/funnel-review/`, so its store has not run. The zero is real, not a dead pattern:
the `candidate queue` test of mhw's `test/method/funnel-review.test.js` runs the selector over a
synthetic report with a column-0 candidate and asserts it finds it.

**`held` keeps the candidate open.** It is his explicit *"ask me again next planning"*, and the next
planning's count includes it. **`adopted` does not edit the ruler either.** An adopted candidate is
filed as an Issue, with no milestone, in the same way `/sprint-planning` files a retrospective finding
he names. The `published-voice` edit then goes through the normal lane like any other change to the
ruler.

Nothing here files an Issue and nothing here changes anything. **Only the owner opens work** — and
~~this is already mechanical rather than promised: `hooks/scripts/permission-guard.sh`, registered on~~
~~`PreToolUse` against the `Bash` matcher, denies `gh issue create` to every subagent but `developer`~~
~~(rule 5c), and denies this rite's driver three subcommands by name (rule 5e). Read that as three subcommands, not as *"every public surface"*: `gh pr create`, `gh pr edit`~~
~~and a `git push` are untouched by it.~~ *(Struck 2026-10-16, #128: that guard is the plugin's and
does not run here.)* In this method it is an **instruction**, the one `agents-configuration` states
under *Review does not open work*: a dispatched agent other than `developer` does not run
`gh issue create`. No method layer holds it. The deny floor carries no `gh issue` prefix, and an agent's
tool list cannot split `Bash` by subcommand, so nothing in this rite's driver's tool list, which
grants `Bash`, keeps it from the command; it is told not to run it.

## The questions this rite answers — the corpus, and what it costs

**Read the published corpus out of the consuming repository, never from a list here.** The pieces are
in that repo's own content tree, and a list in this file would rot the way a route list rots. Per
period, against that corpus:

1. **Reach** — did anything published in this period get in front of anyone, and from where?
2. **Click** — did reach become a visit?
3. **Read** — did a visit become a read? *(The prototype found this unmeasured; whether the site's
   declared read events actually fire is a question about the consuming repository, not this rite.)*
   **And did the read reach the DEPTH?** The owner's ruling recorded on #473 is that a piece is layered — accessible
   on the surface, with the detail and references underneath for whoever descends. The depth sits
   later in a piece than the opening, so whether readers reach it is a question the read-depth
   percentages already answer per piece, with no new measurement. *(A question to read, not a
   threshold: no number here says what depth is enough.)*
4. **Share and contact** — did a read become anything at all?
5. **Against the prior period** — which step moved, and is the movement bigger than the sample?

**The honest bound on all five: the per-piece numbers are small.** The prototype's per-article
figures rested on single-digit session counts, and a finding drawn from six sessions is a story about
six sessions. Say the n beside the number or do not say the number — which is why the analysis half
refuses to print a figure that arrived without one.

## What nothing enforces, said before any green is read

- **Nothing fires this.** `/sprint-retrospective` names the moment; that is an instruction in a
  command file. ~~The clock carrier reports that the artifact is stale, one session late~~ Session
  check 3 reports when the rite last ran, when a session runs the check, and **cannot dispatch** — noticing is not firing, and the two words must not be collapsed.
- **Nothing observes that it ran, or that it read anything.** A collection file asserting
  `collected: yes` with invented numbers produces a byte-identical run to one read off a live
  console. Nothing in this harness can tell them apart, and no layer could: the browser act reaches
  no matcher at all.
- **Nothing pairs a report with its collection.** A report with no collection file beside it passes
  every check in this repository.
- **Nothing recomputes a figure (mhw#599).** The driver reads each figure off the collection file and
  cites its line; no command re-derives it, so a misread value or a wrong baseline line passes every
  check here. The `source:` citation is what lets the owner check one against its line. The owner
  accepted this on 2026-11-23 (*«Aceito, com fonte»*) in place of `mhw funnel-review`'s byte-for-byte
  output.
- **The cap is held over LANDED artifacts only.** mhw's `test/method/funnel-review.test.js` counts
  `## Finding` headings in the reports that exist under the store root; mhw's own tree holds no store, so
  there it counts nothing. A period that was never
  reported is invisible to it, and no shell anywhere can count findings inside a model's prose.
- **Nothing makes the step-0 check run before a dispatch.** It is an instruction to the context about
  to dispatch; no layer observes a dispatch, so a driver sent without the check is caught only by the
  not-collected report it then writes.
- **Nothing checks a candidate's evidence against the collection file.** A candidate quoting a
  `figure:` line that is not in `collected/<period>.tsv` passes every check here; the owner reading
  the two side by side is the only comparison.
- **Nothing makes `/sprint-planning` read the queue, or write the `Ruled:` lines.** Both are
  instructions in that rite's step 1. A planning that skips them leaves the candidates open, and they
  stay visible to the next planning's `grep`. That is the one property the shape buys. Nothing reads a
  `Ruled:` line mechanically.
- **Nothing observes whether a piece improved after a candidate became a rule.** No layer reads a
  draft against a prior one, and at these sample sizes a movement in the next period is not evidence
  of a cause. A later period's funnel is what there is, and this rite already says it cannot attribute.
- **Nothing checks that a figure was actually split (#181).** The report prints the language caveat
  on every figure spelled `<metric>:<piece>:<language>` and on nothing else, so a per-piece figure
  collected unsplit, under a whole-site name, prints as a whole-site figure with no caveat and no
  warning.
- **Nothing checks that the declared internal-traffic state is true (#181).** The header prints what
  the collection file declares. A file that says `testing-excluded-by-query` over queries that
  excluded nothing reads exactly like one whose queries did.
- **The calibration count disappears once the filter is Active (#181).** While the filter is in
  Testing, the count of marked sessions says how much the exclusion removed. Once it is Active the
  property no longer keeps those sessions, so nothing can be counted, and from then on there is no
  figure that shows the exclusion is working.
- ~~**`hooks/scripts/inventory-counts.test.sh` asserts this file's rules are WRITTEN.** It cannot~~
  ~~assert that a session obeyed any of them, and no arm anywhere claims otherwise.~~ *(Struck
  2026-10-16, #128: that suite is the plugin's.)* **What reads this file's text in the method's source
  repository is narrow, and it reads strings.** ~~`global/method/method_commands_test.py`~~ `test/render/method-commands.test.js` (#489) asserts that
  it carries the headings `## The steps` and `## What this rite cannot see`. mhw's `test/method/funnel-review.test.js`
  asserts that it carries no verdict literal and no decision field, that it publishes the
  candidate-queue selector verbatim, and that it carries the collection file's shape, both report
  templates and the source citation. Other suites there check
  every method file for pointers, mentions and rendering. None asserts that a session obeyed any rule
  here.

**By this loop's own test — *would something stop me, or only my memory?* — this rite is an
instruction.** What it changes is that ~~the analysis is repeatable~~ every figure cites the line it
came from (struck 2026-11-24, mhw#599: the model computes it now), the baseline has a home, and the
two states that used to look identical now print different strings — and, since #473 in the plugin
and #128 here, that the clock counts only the second of them, and that a finding has a written shape by which it can reach the
owner as a candidate rule.

## What this rite cannot see

- **Anyone who declined consent.** The site's banner gates its analytics entirely, so every
  site-side figure is a count of consenting sessions and a reader who declined is invisible by
  design. That ceiling rides with every site-side figure the analysis prints.
- **Anything a platform does not report.** A post's own metrics are the platform's numbers, with the
  platform's own unstated sampling, unverifiable from here — which is why the ceiling clause is
  surface-aware and says something different on those lines rather than pasting the site's.
- **Whether a number caused anything.** It reads a funnel; attribution is not in the data and
  inventing it is the failure mode this rite's *not a dashboard* clause is aimed at.
- **Every defect in the method, and every defect a reader would meet on the page.** Those are
  `/sprint-retrospective`'s and `/sprint-review`'s classes respectively. Four rites, four blind
  spots, none covering another's.
