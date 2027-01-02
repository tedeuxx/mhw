---
# managed-by: personal-multi-harness-workstation-configuration; source: method/skills/worklog/SKILL.md; plugin phw; do not edit, re-run the installer
name: "worklog"
description: "Record one worklog event on an Issue: tokens, model, effort and list-price estimate, read from the session's log or a thread's record, never guessed. Use when your pull request opens or your work on an Issue ends, when the owner asks what an Issue cost, or when a rite sums consumption per Issue. It posts one comment on the Issue and nothing else."
user-invocable: false
metadata:
  purpose: "track agent harness consumption per Issue (commandment 8) from the harness's native usage data, recorded on the issue tracker, with no CLI in the path"
---

The phw plugin loaded this skill: dispatch an agent that it names as `phw:<name>`.

# Worklog: one event on the Issue

**What this records.** One event, as a comment on the Issue the work was for: who did what, the evidence, where the item is and, on one
event of each run, a `usage` object. `usage` holds numbers and fixed identifiers only, copied from the agent harness's own session log or
session record. Never a prompt, an output, a summary or a note. The contract is the JSON Schema
[`event.schema.json`](https://github.com/tedeuxx/phw/blob/main/method/scripts/worklog-contract/event.schema.json)
and its [README](https://github.com/tedeuxx/phw/blob/main/method/scripts/worklog-contract/README.md).

**Who records it: whoever did the work, at that moment, and never another on their behalf.** A dispatched agent that built, reviewed or closed
the description of an Issue writes its own event before it returns, with its own name as the persona. It leaves `usage` out: its
consumption is already in the log of the session that dispatched it. `scrum-master` records only its own acts, and that comment is its entry.

**Whoever builds posts the `build` checkpoint once the pull request is open, before its review**, with the pull request's URL in `evidence`:
where the repository runs `review-status`, `review/issue` reads it. No dispatch suppresses it.

**An orchestrating session records one event on each Issue it dispatched work for**, with `usage` and with the persona `orchestrator`: it is the
only one that can read the session's total. It records it when the work it dispatched on that Issue ends: its pull request merged or was sent back,
the Issue was handed off, or the session closes with the Issue still open.

**One `usage` object per run** (`run_id`) on an Issue, on the run's last event there: a `checkpoint`, a `handoff` or the `outcome`. Never on
`implementation_start`, which freezes the estimate and where it came from, and never on a `build` checkpoint.

**What the numbers are.** The harness reports a running total for the whole session, up to the moment you read it.

- **More than one Issue in the session:** the total goes on the Issue it was opened for, or, when it was opened for none, on the last Issue whose
  work ends in it. Say so in `evidence`. Never split a total by guess, and never post the same total twice.
- **Each other Issue** gets its event with `usage_provenance: unavailable` and every number null, naming in `evidence` the Issue that carries the total.
- **A session opened for no Issue posts all of its events before its session-close line (`Objective reached:` or what is left)**,
  the total on the last Issue whose work ended, read at that moment. It records each pending Issue in a scratchpad file as that Issue's work ends, so the list survives compaction.
  A session that ends without the close line (terminal closed, process killed) posts nothing for any of its Issues; compaction and resume are not an end.
- **A session that also served another project** posts `unavailable` on each Issue and says `mixed session` in `evidence`.
- **A number the harness did not show is never estimated and never written as zero**: `usage_provenance` is then `unavailable`, and every number is
  null.

## Step 1. Read the usage

A script takes the numbers from the session's own record, which holds the conversation: **never copy, quote or post anything from it but what the
script prints.** It reads the local logs by itself. In a claude.ai project thread, give it the pages of the thread's record:

1. Where `CLAUDE_CODE_REMOTE_SESSION_ID` is set and you hold `list_events` of the `claude-code-remote` server, call it with that value as the
   session id, `kinds` `["assistant", "user", "result"]` and `limit` 100. **Read only that session, never another's.** While `has_more` is true, call again
   with `before_id` set to `first_id`.
2. A full page is too long for the context, and the harness saves it to a file and names it: give that path as a `--page`. **Do not open the file.**
3. A short page stays in your context and goes to no file. Write only its identifiers and counts, with the `Write` tool in the session scratchpad,
   and give that file as a `--page`. Put in `modelUsage` only when the page holds the newest `result` event, from its
   `internal_anthropic_catchall`, with that event's `created_at` beside it. Each message keeps its own event's `created_at`: one newer than the totals is
   not in them, and the script leaves it out. `agent` is `main` when `parent_tool_use_id` is null, or else the `subagent_type`:

```
{"modelUsage": {"<model>": {<its token counts, costUSD and costBasis, as they are>}}, "created_at": "<of the result event>",
 "messages": [{"id": "<message id>", "created_at": "<of its event>", "model": "<model>", "agent": "<name>", "input_tokens": 0, "cache_creation_input_tokens": 0,
   "cache_read_input_tokens": 0, "cache_creation": {"ephemeral_5m_input_tokens": 0, "ephemeral_1h_input_tokens": 0}}]}
```

Pages left unread make the split by agent partial, never wrong, and each costs a request: stop early in a very long thread. Then run it, with one
`--page` for each page, or none for the local logs. `<repo root>` is the checkout of the Issue's repository:

```sh
# worklog-usage
node "${CLAUDE_PLUGIN_ROOT}/scripts/method/worklog-usage.mjs" --repo-root="<repo root>" --main-role=<role> --out="<scratchpad>/worklog-usage.json" --page="<page>"
```

**`<role>` is what you, the main session, did**: "orchestration" when you dispatched the work, "build" when you wrote it, "both", or "unknown".

It prints `run_id`, the `usage` object and the lines that `evidence` owes. **Keep what it prints as it is**, an `unavailable` record included.
Exit 1: the record it printed is `unavailable`; post that, and report the reason it gave. Exit 2: it printed nothing; correct the command and run it again.

- **`list_price_usd_estimate` is list price, not money spent.** What a person pays depends on their plan. Each model keeps its own where its
  `costBasis` is `list`, and is null otherwise; the total is null when one model has none. The basis describes the latest request only; totals that
  the record repeats without one keep it. Never write it as `credits`.
- **Cost, and the split by agent, are published only where the project says so**: a line `worklog-cost: public`, alone, in its root `AGENTS.md`.
  Without it the script gives tokens, in total and by model.
- **An agent's row can hold the list price of its input**, only where the published rates give back the record's own cost of the model, within 1%. Output by agent
  is not known.

## Step 2. Write the event

Write it with the `Write` tool, in the session scratchpad, as `worklog-event.json`. This is a `checkpoint`. For a `handoff`, set `event_type`
to `handoff` and add `next_act` (one line, at most 280 characters). For the `outcome`, set `event_type` to `outcome`, `stage` to the stage that
ended, and add `outcome`, with `completion_sprint` and `acceptance_evidence` when it is `accepted` (the contract's README, *Accounting*). Every
`<…>` is a value you fill; nothing else changes shape.

```json
{
  "schema_version": 1,
  "event_id": "<repo>-<n>-<event type>-<UTC time, digits only>",
  "issue": "<owner/repo>#<n>",
  "timestamp": "<UTC time, RFC 3339, such as 2026-11-24T10:00:00Z>",
  "event_type": "checkpoint",
  "stage": "<the stage: build, review, intake, ...>",
  "run_id": "<the session id; in a project thread, a dispatched agent too: the value of CLAUDE_CODE_REMOTE_SESSION_ID>",
  "attempt_id": "<initial, or the retry's name>",
  "attribution": {
    "harness": "Claude Code",
    "runtime_version": "<the harness version it reports>",
    "plugin": { "version": "<the workstation release>", "source_revision": "<its commit, or unknown>" },
    "persona": "<the persona, or orchestrator>",
    "provenance": "declared"
  },
  "revision": { "repository": "<owner/repo>", "branch": "<branch>", "commit": "<the full or short SHA>" },
  "evidence": ["<a public reference: the pull request URL, a check run, a verdict comment>"],
  "handoff": { "state": "<in plain words: what happened, and where the item is>", "to": null }
}
```

**Public only.** `evidence`, `acceptance_evidence`, `next_act` and `handoff.state` never carry a machine-local path (`/tmp/`, `~/`, `/var/folders/`, `/home/`,
`/Users/`, `/private/`, `file://`, a Windows drive such as `C:\`), a `.brand` reference or copied private content. The check in Step 3 refuses the
paths and `.brand`. **Copied content is detected by nothing.**

## Step 3. Post it

This block writes the comment body: one line for people, made from the event's own fields, and the event collapsed under it, joined with the
usage. An event with no `usage`, or with its own `unavailable` one, leaves `worklog-usage.json` out of the command.

```sh
# worklog-body
cat "<scratchpad>/worklog-event.json" "<scratchpad>/worklog-usage.json" | jq -rS -s '
  def commas: tostring | [while(length > 0; .[:-3]) | .[-3:]] | reverse | join(",");
  def plain: gsub("\\s+"; " ") | gsub("<"; "&lt;") | gsub("@"; "@\u200b");
  (.[1] // {}) as $u
  | .[0] + (if $u.usage then {usage: $u.usage} else {} end) + (if $u.run_id then {run_id: $u.run_id} else {} end)
  | .evidence += ($u.evidence // [])
  | "**" + ((.event_type | gsub("_"; " ")) + ", " + .stage | plain) + "**, by `" + (.attribution.persona | plain) + "`: " + (.handoff.state | plain | sub("\\.$"; "")) + "."
      + (if .usage == null then "" elif .usage.usage_provenance != "native" then " Usage not measured, or recorded on another Issue: see the record."
         else " Usage so far: " + ([(.usage.tokens_input | values | commas + " input tokens"), (.usage.tokens_output | values | commas + " output tokens"),
           (.usage.list_price_usd_estimate | values | (if . > 0 and . < 0.01 then "under USD 0.01" else "USD " + (. * 100 | round / 100 | tostring) end) + " at list price")] | join(", ")) + "." end)
      + "\n\n<details><summary>Record</summary>\n\n<!-- worklog-event:v1 -->\n\u0060\u0060\u0060json",
    ., "\u0060\u0060\u0060\n\n</details>"' > "<scratchpad>/worklog-comment.md"
```

An agent whose shell is limited to a list writes no file and does not run the check below: it reads its own fields against the list in *Public only*,
and sends the same body, written by hand, with the comment command in `shell`:

````
**<event type>, <stage>**, by `<persona>`: <what happened, and where the item is; no @name>.

<details><summary>Record</summary>

<!-- worklog-event:v1 -->
```json
<the event>
```

</details>
````

**Nothing but space may stand between the marker and the `json` fence**: the required status and the reports would not find the event.

Then check that file, which is what gets posted. **If this block exits non-zero, do not post**: fix the event and run it again. It prints `true`
and exits 0 when the event is clean: no key that the contract does not name, no private material in a free-text field, and usage figures that
add up. It names no matched text.

```sh
# worklog-check
jq -Rse '
  "schema_version event_id issue timestamp event_type stage run_id attempt_id predecessor_event_id resume_of_event_id attribution attribution/harness attribution/runtime_version attribution/plugin attribution/plugin/version attribution/plugin/source_revision attribution/persona attribution/provenance revision revision/repository revision/branch revision/commit evidence handoff handoff/state handoff/to frozen_estimate frozen_estimate/points frozen_estimate/provenance frozen_estimate/commitment_points usage usage/usage_provenance usage/model usage/effort usage/tokens_input usage/tokens_output usage/credits usage/list_price_usd_estimate usage/by_model usage/by_model/[]/model usage/by_model/[]/tokens_input usage/by_model/[]/tokens_output usage/by_model/[]/list_price_usd_estimate usage/by_agent usage/by_agent/[]/agent usage/by_agent/[]/tokens_input usage/by_agent/[]/input_list_price_usd_estimate usage/main_role next_act outcome completion_sprint acceptance_evidence supersedes_event_id corrected_event" as $known
  | def unknown: any(paths; (.[-1] | type) == "string" and ((.[-1] | contains("/"))
        or ((map(if type == "number" then "[]" else . end) | join("/") | sub("^(corrected_event/)+"; "")) as $p | $known | split(" ") | index([$p]) == null)));
    def private: [.evidence, .acceptance_evidence, .next_act, .handoff.state?, .line? | .. | strings]
      | any(.[]; test("/tmp/|~/|/var/folders/|/home/|/users/|/private/|file://|\\.brand(?![a-z0-9_-])|\\b[a-z]:\\\\"; "i"));
    def figures: [.evidence[]? | strings] as $ev | .usage // {} | . as $u
      | (select(.usage_provenance == "unavailable" and (has("list_price_usd_estimate") or has("by_model") or has("by_agent")))
          | "an unavailable record carries no new field"),
        ((., (.by_model // [] | .[]) | .list_price_usd_estimate), (.by_agent // [] | .[].input_list_price_usd_estimate) | select(. != null and (type != "number" or . < 0))
          | "an estimate is not a number of 0 or more"),
        (.by_model // [] | select(length > 0) | . as $m
          | (select((map(.tokens_input) | add) != $u.tokens_input or (map(.tokens_output) | add) != $u.tokens_output
               or (all(.[]; .list_price_usd_estimate != null) and ($u.list_price_usd_estimate == null
                    or ((map(.list_price_usd_estimate) | add) - $u.list_price_usd_estimate | fabs) > 0.00001)))
              | "by_model does not add up to the totals"),
            (select(any($ev[]; test("lower bound"; "i")) | not) | "evidence does not say lower bound")),
        (.by_agent // [] | select(length > 0) | (map(.tokens_input) | add) as $sum
          | if $u.tokens_input == null or $sum > $u.tokens_input then "by_agent adds to more than tokens_input"
            elif $sum < $u.tokens_input and (any($ev[]; test("by_agent partial"; "i")) | not) then "evidence does not say by_agent partial"
            else empty end);
    ((try (capture("^(?:(?<line>[^\\n]+)\\n\\n<details><summary>Record</summary>\\n\\n)?<!-- worklog-event:v1 -->\\s*\\x60{3}json\\s+(?<j>\\{[\\s\\S]*\\})\\s*\\x60{3}\\s*(?<end></details>\\s*)?$")
        | select(((.line // "") == "") == ((.end // "") == ""))) catch null) // null) as $c
  | ((try ($c.j | fromjson) catch null) // null) as $e
  | (if ($e | type) != "object" then ["the file is not one event in a form of this skill"]
     else try [ ($e | select(unknown) | "a key that the contract does not name"),
                ($c | select(private) | "private or machine-local material in a posted field"),
                ($e, ($e.corrected_event // empty) | (select(private) | "private or machine-local material in a posted field"), figures) ]
       catch ["the event is not shaped as the contract says"] end) as $why
  | if ($why | length) > 0 then error("worklog: " + ($why | unique | join("; "))) else true end' "<scratchpad>/worklog-comment.md"
```

Read it back once. Then post it:

```sh
gh api repos/<owner/repo>/issues/<n>/comments -X POST -F body=@"<scratchpad>/worklog-comment.md" --jq .html_url
```

## Summing an Issue's consumption

This prints the number of `usage` records, how many are native, and each metric's sum over the records that report it. The estimate is list
price, not money spent, and `estimate_records` says how many records carry it. A sum is a lower bound whenever a record is `unavailable` or a
run has none. A corrected record counts as it was first posted.

```sh
# worklog-sum
{ p=1; while r=$(gh api repos/<owner/repo>/issues/<n>/comments -X GET -f per_page=100 -f page=$p) && printf '%s\n' "$r" | jq -c '.[]|{body}'; do
    [ "$(printf '%s\n' "$r" | jq length)" = 100 ] || { echo '{"read":"complete"}'; break; }; p=$((p+1)); done; } | jq -s '
  if .[-1].read != "complete" then error("worklog: the read failed") else .[:-1] end
  | [.[].body
  | capture("<!-- worklog-event:v1 -->\\s*\\x60{3}json\\s*(?<j>\\{[\\s\\S]*?\\})\\s*\\x60{3}"; "g").j
  | fromjson? | select(type == "object") | .usage // empty]
  | { records: length, native: (map(select(.usage_provenance == "native")) | length),
      tokens_input: (map(.tokens_input // empty) | if length > 0 then add else null end),
      tokens_output: (map(.tokens_output // empty) | if length > 0 then add else null end),
      credits: (map(.credits // empty) | if length > 0 then add else null end),
      list_price_usd_estimate: (map(.list_price_usd_estimate // empty) | if length > 0 then add * 1000000 | round / 1000000 else null end),
      estimate_records: (map(select(.list_price_usd_estimate != null)) | length) }'
```

## What nothing enforces

Nothing makes anyone record an event, and nothing compares a posted number with the harness. In the session, the check
block is the only thing that runs on the event; the schema does not. The session log and the session record are the vendor's undocumented data:
when a release changes their layout, the script is built to stop and say `unavailable`, and a change that keeps the names and alters their meaning
is not seen.
