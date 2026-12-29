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

Read the local log; in a claude.ai project thread, then the thread's own record; else `unavailable`. Both hold the conversation: never copy,
quote or post anything from them but the numbers and identifiers named here.

### The local log

Run the block. It prints one `usage` object and writes nothing.

It reads the main session's log and every subagent log under it, and counts each message once. `tokens_input` counts every input token
processed: uncached, written to the cache and read from it. The effort is the session's `CLAUDE_EFFORT`.

```sh
# worklog-usage: claude-code
find "$HOME/.claude/projects" \( -name "${CLAUDE_CODE_SESSION_ID:-none}.jsonl" -o -path "*/${CLAUDE_CODE_SESSION_ID:-none}/subagents/agent-*.jsonl" \) -exec cat {} + | jq -s --arg effort "${CLAUDE_EFFORT:-}" '
  [.[] | select(.type == "assistant" and (.message.usage | type) == "object" and ((.message.model // "") | test("^[A-Za-z0-9]")))]
  | group_by(.message.id) | map(last.message)
  | (length > 0) as $any
  | { usage_provenance: (if $any then "native" else "unavailable" end),
      model: ([.[].model] | unique | if length == 1 then .[0] else null end),
      effort: (if $effort == "" then null else $effort end),
      tokens_input: (if $any then (map(.usage | .input_tokens + (.cache_creation_input_tokens // 0) + (.cache_read_input_tokens // 0)) | add) else null end),
      tokens_output: (if $any then (map(.usage.output_tokens) | add) else null end),
      credits: null }'
```

If `CLAUDE_CODE_SESSION_ID` is empty in your shell, it prints an `unavailable` record. Never take the newest log on the machine instead: it may
be another session's.

### The thread's own record

A thread's shell has no log. Where `CLAUDE_CODE_REMOTE_SESSION_ID` is set and you hold `list_events` of the `claude-code-remote` server, that
value is the thread's session id and the event's `run_id`. **Read only that session, never another's.**

1. **The totals.** Call `list_events` with that id, `kinds` `["result"]` and `limit` 100. The filter runs after a page is read, so a page may
   hold none: while there is none and `has_more` is true, call again with `before_id` set to `first_id`. Take the newest `result` event, and
   from its `result.internal_anthropic_catchall` copy `total_cost_usd` and, for each model of `modelUsage`, only `inputTokens`, `outputTokens`,
   `cacheCreationInputTokens`, `cacheReadInputTokens`, `costUSD` and `costBasis`. **Never copy its `result`, which is reply text.**
2. **The agents**, only where the project publishes cost (below). Read the `assistant` events older than that one, the same way. Write one row
   for each: its `message.id`, the three input counts of `message.usage`, and as `agent` `main` when `parent_tool_use_id` is null, or else its
   `subagent_type`. A message comes as several events: the block counts each id once. Rows left unread make `by_agent` partial.
   **`by_agent` is optional, and each page you read costs context**: the events carry the conversation, and a dozen can take thousands of
   tokens. In a long thread, leave `messages` empty, which gives no `by_agent`, or stop early and keep it partial. Do not spend much to measure
   what was spent.

Write what you copied, numbers and identifiers only, with the `Write` tool, in the session scratchpad, as `worklog-thread.json`:

```
{"modelUsage": {"<model>": {"inputTokens": 0, "outputTokens": 0, "cacheCreationInputTokens": 0, "cacheReadInputTokens": 0, "costUSD": 0, "costBasis": <copied>}},
 "total_cost_usd": <copied>,
 "messages": [{"id": "<message id>", "agent": "<name>", "input_tokens": 0, "cache_creation_input_tokens": 0, "cache_read_input_tokens": 0}]}
```

Then run the block, with `<repo root>` the checkout of the Issue's repository. With no file it prints an `unavailable` record, and so it does for
a record that shows no token yet. It stops on a count that is missing.

```sh
# worklog-usage: claude-code-thread
{ cat "<scratchpad>/worklog-thread.json" 2>/dev/null; grep -x 'worklog-cost: public' "<repo root>/AGENTS.md" 2>/dev/null | jq -R '{public: true}'; } | jq -s --arg effort "${CLAUDE_EFFORT:-}" '
  def usd: . * 1000000 | round / 1000000;
  def n: if type == "number" and . >= 0 then . else error("worklog: a count is missing") end;
  def agent: if type == "string" and (test("^phw:[a-z0-9-]+$") or IN("main", "general-purpose", "Explore", "Plan", "claude", "claude-code-guide", "statusline-setup", "fork")) then . else "custom" end;
  any(.[]; .public == true) as $public
  | (map(select(has("modelUsage")))[0] // {}) as $r
  | (($r.modelUsage // {}) | all(.[]; .costBasis == "list")) as $list
  | [($r.modelUsage // {}) | to_entries[] | .value as $v
     | { model: (.key | sub("\\[[^\\]]*\\]$"; "")), cost: $v.costUSD, tokens_output: ($v.outputTokens | n),
         tokens_input: (($v.inputTokens | n) + ($v.cacheCreationInputTokens | n) + ($v.cacheReadInputTokens | n)) }]
  | group_by(.model)
  | map({ model: .[0].model, tokens_input: (map(.tokens_input) | add), tokens_output: (map(.tokens_output) | add),
          list_price_usd_estimate: (if $public and $list and all(.[]; .cost != null) then (map(.cost) | add | usd) else null end) }) as $m
  | (($m | map(.tokens_input + .tokens_output) | add // 0) > 0) as $any
  | [$r.messages[]?] | unique_by(.id | if type == "string" then . else error("worklog: a message id is missing") end)
  | map({ agent: (.agent | agent), tokens_input: ((.input_tokens | n) + (.cache_creation_input_tokens | n) + (.cache_read_input_tokens | n)) })
  | group_by(.agent) | map({ agent: .[0].agent, tokens_input: (map(.tokens_input) | add) }) as $a
  | { usage_provenance: (if $any then "native" else "unavailable" end),
      model: (if $any and ($m | length) == 1 then $m[0].model else null end),
      effort: (if $effort == "" then null else $effort end),
      tokens_input: (if $any then ($m | map(.tokens_input) | add) else null end),
      tokens_output: (if $any then ($m | map(.tokens_output) | add) else null end),
      credits: null }
    + (if $any then { by_model: $m } else {} end)
    + (if $any and $public then { list_price_usd_estimate: (if all($m[]; .list_price_usd_estimate != null) then ($m | map(.list_price_usd_estimate) | add | usd)
                                  elif $list and ($r.total_cost_usd // 0) > 0 then ($r.total_cost_usd | usd) else null end) } else {} end)
    + (if $any and $public and ($a | length) > 0 then { by_agent: $a } else {} end)'
```

- **`list_price_usd_estimate` is list price, not money spent**: what the tokens cost at the published price. What a person pays depends on their
  plan. The block gives it only where `costBasis` is `list` for every model, and null otherwise.
  The vendor documents `costBasis` as describing the model's latest request, so a price table that changed during the session can leave other
  rates in the sum. Never write it as `credits`.
- **The record stops at the last finished turn**, so say in `evidence` that the usage is a `lower bound`.
- **When `by_agent` adds to less than `tokens_input`**, say `by_agent partial` in `evidence`.
- **The cost and the split of tokens by agent are published only where the project says so**: a line `worklog-cost: public`, alone, in its root `AGENTS.md`. Without it the
  block gives tokens, in total and by model: no estimate, and no `by_agent`.
- With no such tool or `result` event, keep the `unavailable` record and say in `evidence` that the usage was not measured. Never copy a number
  from the app's screen.

Save the object with the `Write` tool, in the session scratchpad, as `worklog-usage.json`.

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
  "handoff": { "state": "<where the item is>", "to": null }
}
```

**Public only.** `evidence`, `acceptance_evidence` and `next_act` never carry a machine-local path (`/tmp/`, `~/`, `/var/folders/`, `/home/`,
`/Users/`, `/private/`, `file://`, a Windows drive such as `C:\`), a `.brand` reference or copied private content. The check in Step 3 refuses the
paths and `.brand`. **Copied content is detected by nothing.**

## Step 3. Post it

Join the two files. A dispatched agent skips the join, and posts `worklog-event.json` itself.

```sh
# worklog-join
jq -S --slurpfile usage "<scratchpad>/worklog-usage.json" '. + {usage: $usage[0]}' "<scratchpad>/worklog-event.json"
```

An agent whose shell is limited to a list writes no file and does not run the check below: it reads its own fields against the list in
*Public only*, and sends the same body with the comment command in `shell`.

Write the comment body with the `Write` tool, in the session scratchpad, as `worklog-comment.md`: the marker alone on the first line, then a
`json` fence with the event, the joined one where there was a join, and nothing else:

````
<!-- worklog-event:v1 -->
```json
<the event>
```
````

Then check that file, which is what gets posted. **If this block exits non-zero, do not post**: fix the event and run it again. It prints `true`
and exits 0 when the event is clean: no key that the contract does not name, no private material in a free-text field, and usage figures that
add up. It names no matched text.

```sh
# worklog-check
jq -Rse '
  "schema_version event_id issue timestamp event_type stage run_id attempt_id predecessor_event_id resume_of_event_id attribution attribution/harness attribution/runtime_version attribution/plugin attribution/plugin/version attribution/plugin/source_revision attribution/persona attribution/provenance revision revision/repository revision/branch revision/commit evidence handoff handoff/state handoff/to frozen_estimate frozen_estimate/points frozen_estimate/provenance frozen_estimate/commitment_points usage usage/usage_provenance usage/model usage/effort usage/tokens_input usage/tokens_output usage/credits usage/list_price_usd_estimate usage/by_model usage/by_model/[]/model usage/by_model/[]/tokens_input usage/by_model/[]/tokens_output usage/by_model/[]/list_price_usd_estimate usage/by_agent usage/by_agent/[]/agent usage/by_agent/[]/tokens_input next_act outcome completion_sprint acceptance_evidence supersedes_event_id corrected_event" as $known
  | def unknown: any(paths; (.[-1] | type) == "string" and ((.[-1] | contains("/"))
        or ((map(if type == "number" then "[]" else . end) | join("/") | sub("^(corrected_event/)+"; "")) as $p | $known | split(" ") | index([$p]) == null)));
    def private: [.evidence, .acceptance_evidence, .next_act | .. | strings]
      | any(.[]; test("/tmp/|~/|/var/folders/|/home/|/users/|/private/|file://|\\.brand(?![a-z0-9_-])|\\b[a-z]:\\\\"; "i"));
    def figures: [.evidence[]? | strings] as $ev | .usage // {} | . as $u
      | (select(.usage_provenance == "unavailable" and (has("list_price_usd_estimate") or has("by_model") or has("by_agent")))
          | "an unavailable record carries no new field"),
        ((., (.by_model // [] | .[])) | .list_price_usd_estimate | select(. != null and (type != "number" or . < 0))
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
    ((try (capture("^<!-- worklog-event:v1 -->\\s*\\x60{3}json\\s+(?<j>\\{[\\s\\S]*\\})\\s*\\x60{3}\\s*$").j | fromjson) catch null) // null) as $e
  | (if ($e | type) != "object" then ["the file is not the marker and one event"]
     else try [ ($e | select(unknown) | "a key that the contract does not name"),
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

Nothing makes anyone record an event, and nothing compares the numbers with the harness. A thread copies them by hand. In the session, the check
block is the only thing that runs on the event; the schema does not. The session log and the session record are the vendor's undocumented data:
a release can change their layout silently, and a block then stops, records `unavailable` or records a wrong number.
