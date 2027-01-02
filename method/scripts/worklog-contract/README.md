# The worklog event

One event records what one agent did on one Issue at one stage. The contract is [`event.schema.json`](event.schema.json). The method's
`worklog` skill produces it: [`worklog-usage.mjs`](../worklog-usage.mjs) reads the usage from the agent harness's own session log or, in a claude.ai project
thread, from the saved pages of the thread's own session record; the skill fills the event from a template, checks it and posts it as a comment on
the Issue. `test/method/worklog-skill.test.js` and `worklog-usage.test.js` run both on synthetic data and validate the result against the schema.

No producer runs by itself, and nothing runs the schema in the session that posts. No command validates or exports events. The skill's
*Summing* block adds up the usage of one Issue, and [`follow-up-report.js`](../follow-up-report.js) adds it up by session, model, agent and Issue, read only. Comments of the kind `dispatch-metrics` are a separate instrument, and are neither read nor migrated.

## The envelope

- One event is `<!-- worklog-event:v1 -->` followed by one fenced JSON block. A comment may carry more than one whole envelope; each marker pairs
  with one valid event.
- **The marker stands alone on its own line.** A marker quoted inside a sentence is prose, not an event. A marker alone on its line with no event
  after it is malformed.
- **For people, one readable line comes first and the event is collapsed under it**, in this form, which the skill's *Step 3* writes from the event's
  own fields:

  ```
  **<event type>, <stage>**, by `<persona>`: <where the item is>. <the usage, when there is one>

  <details><summary>Record</summary>

  <the marker, and the fenced JSON block right after it>

  </details>
  ```

  Nothing but space may stand between the marker and the fence: with text or `<details>` there, no reader finds the event, `review/issue` included. An
  older comment that holds only the marker and the block stays valid.
- A record is appended and never edited: a mistake is repaired by a `correction` event that names the one it replaces.

## The `build` checkpoint

**Whoever builds posts a `build` checkpoint once the pull request is open**, before its review, with the pull request's whole URL in `evidence`.
No dispatch suppresses it. In a claude.ai project thread, `run_id` is the value of `CLAUDE_CODE_REMOTE_SESSION_ID`, for a dispatched agent too.

Where a repository runs the `review-status` workflow, its `review/issue` status reads this event on a slice. It takes a `build` event of type
`checkpoint`, `handoff` or `outcome`, from a trusted author, whose `issue` names a referenced Issue that is open and `ready`. It never reads
`usage`. It shows that such an event was posted, not that it is true.

## Continuity between sessions

**State that must survive a session lives on the Issue being worked, as a `handoff` or `checkpoint` event.** Never in a scratch file: the
session scratchpad goes when the session ends, and a shared temporary directory is seen by no other harness and no gate.

**The format is bounded, because the Issue is public** and a comment's edit history cannot be repaired. A record carries facts and the next act, and
nothing else:

| field | what goes in it | bound |
|---|---|---|
| `revision` | repository, branch, and the commit the work stands at | a SHA, `unknown` or `null` |
| `handoff.state` · `handoff.to` | where the item is, and who acts next (`null` if anyone may) | non-empty string |
| `evidence` | public references: a pull request, a check run, a verdict comment, a file path in the repository | **one line, at most 280 characters each, and none of the refused strings below** |
| `next_act` | **the one act a resuming session performs first**, stated as an act; a handoff always has one | **one line, at most 280 characters, none of the refused strings below; checkpoint and handoff only** |

**The check also refuses a key that the contract does not name**, anywhere in the event, and usage figures that do not add up (below). It runs on
the comment body, which is the event as it is posted, with its readable line.

**The refused strings, exactly: this is the whole of the privacy filter.** The skill's check block refuses a new event when its `evidence`, its
`acceptance_evidence`, its `next_act` or its `handoff.state`, the same field of a `corrected_event`, or the readable line, contains any of `/tmp/`, `~/`, `/var/folders/`, `/home/`,
`/Users/`, `/private/`, `file://`, a Windows drive path such as `C:\`, or `.brand` not followed by an ASCII letter, a digit, `_` or `-`. The match
ignores case and can occur anywhere in the text, so `(/Users/…)`, `../.brand/…` and `<repo>/.brand/…` are covered. The schema holds the same
filter for `next_act`. **It is a string check: copied private content is undetectable by any string filter.** Read the event before you post it.

Reasoning, drafts, conversation, private positioning and notes for next time have **no field**, and that is the bound. What needs more than one
line to hand over belongs in the pull request, in a commit, or in the owner's own comment on the tracker.

**Resuming.** Read the Issue's effective events, oldest to newest by `timestamp`, and start with the latest `next_act`. Each correction is replaced
by its `corrected_event`, and every event that a correction supersedes is dropped:

```
for p in 1 2 3 4 5; do gh api repos/<owner>/<repo>/issues/<n>/comments -X GET -f per_page=100 -f page=$p; done | jq -rs 'if length < 5 or (last | length) == 100 then error("a page is missing") else . end
  | [add[].body
  | capture("<!-- worklog-event:v1 -->\\s*\\x60{3}json\\s*(?<j>\\{[\\s\\S]*?\\})\\s*\\x60{3}"; "g").j
  | fromjson? | select(type == "object")] as $e
  | [$e[] | select(.event_type == "correction") | .supersedes_event_id] as $s
  | [$e[] | if .event_type == "correction" then .corrected_event else . end
          | select(.event_id as $i | any($s[]; . == $i) | not)]
  | sort_by(.timestamp, .event_id) | map(.next_act // empty) | last // empty'
```

The command parses each fenced event rather than searching the comment's text, so a comment that quotes this page is not read as an event. A later
checkpoint without a `next_act` does not hide an earlier one. It prints nothing when no effective event carries one. The order is the effective
event's `timestamp`, never the comment's position, so correcting an old handoff does not overtake a newer one. A fenced block that is not valid
JSON is skipped. `\x60` is a backtick, spelled that way so that the command survives both Markdown and the shell.

Then derive everything else from the tracker rather than trust the record: whether the pull request is still open, which head it points at, and
whether a verdict names that head. **A continuity record says where the work was. The tracker says where it is.** The state of a sprint has no
record of its own: the order is in `docs/planning/sprint-<nn>.md`, and the position of each item is its own Issue's latest event and its pull request.

## Delivery and estimates

- The delivery key is the fully qualified Issue, `owner/repo#number`. A pull request, a dispatch, an attempt, an event or a comment is never one.
  `revision.repository` names the repository of the code and may be a sibling; it makes no second delivery.
- The first `implementation_start` freezes the estimate and where it came from. A later label or milestone does not rewrite it.
- Only the latest effective `accepted` outcome, with its acceptance evidence and its completion sprint, earns points. Reopened work has no credit
  until it is accepted again. Cancelled, superseded and no longer relevant work earns none.
- A correction keeps the original input and names the event it supersedes. Its replacement stays on the same Issue, takes an ID that no other event has, and
  makes no cycle.
- Points are never split between contributors nor counted once for each. A missing estimate stays missing, and an unknown harness stays unknown.
- These are planning measurements of the team. They do not convert points into tokens or hours, score a person, or rank harnesses.

## Consumption: the optional `usage` object

A `checkpoint`, `handoff` or `outcome` event may carry one `usage` object: what the session's work on the Issue consumed, copied by the acting
context from its agent harness's own report when that work ends. It is a closed object: the schema refuses any other key, so there is no field for a
prompt, an output, a summary or a note.

| field | what goes in it | bound |
|---|---|---|
| `usage_provenance` | `native` when the numbers come from the harness's own report, `unavailable` when the harness exposes none for the session, when the session's total is recorded on another Issue, so none is attributable to this one, or when the session also served another project; one of the two values | required |
| `model` · `effort` | the model and effort identifiers the harness shows | a fixed identifier (letters, digits, `.`, `_`, `:`, `-`; at most 64 characters, no spaces) or null |
| `tokens_input` · `tokens_output` | token counts | a non-negative integer or null |
| `credits` | the harness's credit count | a non-negative number or null |
| `list_price_usd_estimate` | **list price, not money spent**: what the tokens cost at the published price, as the harness estimates it, and only where every model has its own estimate. It is not a bill | a non-negative number or null |
| `by_model` | one entry for each model: `model`, `tokens_input`, `tokens_output` and its own `list_price_usd_estimate`, only where the record's `costBasis` of that model is `list`, or was in an older result with the same totals | a fixed identifier, two non-negative integers, a non-negative number or null |
| `by_agent` | one entry for each agent: `agent` and `tokens_input`, cache included, with `input_list_price_usd_estimate`, the list price of that input, where the script's published rates give back the record's own cost of each model within 1%. It has no output, which the record does not split by agent | a fixed identifier, a non-negative integer, a non-negative number |
| `main_role` | what the main session did, as it declares: the row `main` of `by_agent` means nothing without it | one of "orchestration", "build", "both" and "unknown"; absent reads as unknown |

The last four are optional: absent or null means not measured. **A total is null when one model has no estimate**, so that a part is never read as
the whole, and each other model keeps its own. A model's trailing bracket suffix, such as `[1m]`, is left out. `agent` is `main`
(the session itself), a phw agent (`phw:<name>`), a built-in agent, or `custom` for any other. **`by_model` adds up to the totals. `by_agent` adds
up to `tokens_input`, or `evidence` says `by_agent partial`.** The schema cannot say either; the skill's check block holds both.

The estimate and `by_agent` are published only for a repository whose root `AGENTS.md` carries the line `worklog-cost: public`; elsewhere the
record holds tokens, in total and by model, with a null estimate. A thread's record stops at its last finished turn, so its `evidence` says `lower bound`. A session that also served
another project records `unavailable`.

**`unavailable` carries no numbers and, of the optional fields, only `main_role`; `native` carries at least one number.** An `unavailable` record with null values is the honest record. A count the
harness did not show is never estimated, and never written as zero. Three reasons give `unavailable`: a harness that showed no number, a session total recorded
on another Issue, and a session that also served another project. Only the event's `evidence` tells them apart: it names the Issue that holds the
total, or says `mixed session`. An event with no `usage` is valid.

**One record per run.** A run (`run_id`) on an Issue carries at most one `usage` object, on the event that ends its work there. A harness report is
usually a running total for the session, so two records on one run could be two totals or two parts, and nobody could tell which. A correction repairs it.
`implementation_start` cannot carry `usage`.

**Who reads it:** `follow-up-report.js --by-iteration` shows each Issue's total split by agent, and `sprint-retrospective` takes it to the agents it
consults.

A sum over runs that did not all report is a lower bound of what was reported, never an estimate: say how many runs it covers.

## Provenance and privacy

Attribution provenance is `observed`, `declared` or `unknown`. **`harness` is free text; compare it with case folded and every character that is
not an ASCII letter or digit dropped**, so that `Claude Code` and `claude-code` are one harness. A declared identity is metadata, not an authenticated one: never
infer it from the persona, the forge account, the branch or the configuration.

An event contains public evidence only: no transcript, no private material, no secret, no path of the machine. The same rule holds for the acceptance evidence.

## What nothing enforces

Nothing makes a session write a handoff before it ends, makes the next one read it, makes a session write `usage`, or makes it run the skill's check block. The
contract bounds the shape. It cannot tell a true `next_act` from a plausible one, a copied count from a mistyped one, or private content that was copied
from public text.
