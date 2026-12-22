---
name: "worklog"
description: "Record one worklog event on an Issue from the agent harness's own usage data: tokens, model and effort, read from the session's own log by the command below, never estimated. Use when your work on an Issue ends (a checkpoint, a handoff or the outcome), when the owner asks what an Issue cost, or when a rite sums consumption per Issue. It posts one comment on the Issue and nothing else."
user-invocable: false
purpose: "track agent harness consumption per Issue (commandment 8) from the harness's native usage data, recorded on the issue tracker, with no CLI in the path"
---

# Worklog: one event on the Issue, from the harness's own usage data

**What this records.** One worklog event, in the contract's envelope, as a comment on the Issue the work
was for. The event carries a `usage` object: numbers and fixed identifiers only, copied from the agent
harness's own session log. Never a prompt, an output, a summary or a note. The contract is the JSON Schema
[`event.schema.json`](https://github.com/tedeuxx/mhw/blob/main/method/scripts/worklog-contract/event.schema.json)
and its [README](https://github.com/tedeuxx/mhw/blob/main/method/scripts/worklog-contract/README.md) in
the workstation repository. Since mhw#594 nothing else produces the event: `mhw worklog` is gone.

**Who records it: the session that talks to the owner**, when its work on the Issue ends. A dispatched
agent does not record usage; its consumption is in the main session's log already. **One `usage` object per run** (`run_id`) on an Issue, on the event that ends
the run's work there: a `checkpoint`, a `handoff` or the `outcome`. Never on `implementation_start`.
**An orchestrating session records one event on each Issue it dispatched work for** (mhw#556); when, and
which Issue carries the session total, is the `workflow` skill's *Record usage on each Issue you
dispatched work for*.

**What the numbers are.** The harness reports a running total for the whole session. So the record is
what the session consumed up to the moment you read it. If one session worked on more than one Issue,
record the total on the Issue it was opened for (when it was opened for none, on the last Issue whose
work ends in it) and say so in `evidence`; never split a total by guess. **A session opened for no
Issue posts all of its events before its session-close line (`Objective reached:` or what is left)**,
the total on the last Issue whose work ended, read at that moment; until then the holder is not known.
It records each pending Issue in a scratchpad file as that Issue's work ends, so the list survives
compaction. A session that ends without the close line (terminal closed, process killed) posts nothing
for any of its Issues; compaction and resume are not an end.
Each other Issue gets its event with `usage_provenance: unavailable` and every number null, naming in
`evidence` the Issue that carries the total.
A number the harness did not show is never estimated and never written as zero:
`usage_provenance` is then `unavailable` and every number is null.

## Step 1. Read the usage

Run the block. It prints one `usage` object as JSON and writes nothing. It reads
only numbers and identifiers out of the session log; the log itself holds the conversation and must never
be copied, quoted or posted.

**Claude Code.** The main session's log and every subagent log under it, deduplicated by message (the log
writes one line per content block, with the same usage on each). `tokens_input` counts every input token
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

If `CLAUDE_CODE_SESSION_ID` is empty in your shell, the block prints an `unavailable` record. Never take
the newest log on the machine instead: it may be another session's.

Save the printed object with the `Write` tool, in the session scratchpad, as `worklog-usage.json`.

## Step 2. Write the event

Write the event with the `Write` tool, in the session scratchpad, as `worklog-event.json`. This is a
`checkpoint`. For a `handoff`, set `event_type` to `handoff` and add `next_act` (one line, at most 280
characters). For the `outcome`, set `event_type` to `outcome`, `stage` to the stage that ended, and add
`outcome`, plus `completion_sprint` and `acceptance_evidence` when it is `accepted` (the contract's
README, *Accounting*). Every `<…>` is a value you fill; nothing else changes shape.

```json
{
  "schema_version": 1,
  "event_id": "<repo>-<n>-<event type>-<UTC time, digits only>",
  "issue": "<owner/repo>#<n>",
  "timestamp": "<UTC time, RFC 3339, such as 2026-11-24T10:00:00Z>",
  "event_type": "checkpoint",
  "stage": "<the stage: build, review, intake, ...>",
  "run_id": "<the session id>",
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

**Public only.** `evidence`, `acceptance_evidence` and `next_act` never carry a machine-local path
(`/tmp/`, `~/`, `/var/folders/`, `/home/`, `/Users/`, `/private/`, `file://`, a Windows drive such as
`C:\`), a `.brand` reference or copied private content. The check block in Step 3 refuses the paths and
`.brand`; nothing runs the schema in the session, and the schema's own `evidence` filter is narrower
(it misses `~/`, `/tmp/` and a path inside parentheses, for example). **Copied content is detected by
nothing**: a sentence copied out of a private file carries none of these strings.

## Step 3. Post it

Join the two files; the output is the event with its `usage`, keys sorted:

```sh
# worklog-join
jq -S --slurpfile usage "<scratchpad>/worklog-usage.json" '. + {usage: $usage[0]}' "<scratchpad>/worklog-event.json"
```

Then check the event for machine-local and private paths, in every field that is posted as free text,
in the event and in a correction's `corrected_event`. **If this block exits non-zero, do not post**: fix
the field and run it again. It prints `true` and exits 0 when the event is clean; it names no matched
text.

```sh
# worklog-check
jq -e '[.evidence[]?, .acceptance_evidence[]?, .next_act?, .corrected_event.evidence[]?, .corrected_event.acceptance_evidence[]?, .corrected_event.next_act?]
  | map(select(type == "string" and test("/tmp/|~/|/var/folders/|/home/|/users/|/private/|file://|\\.brand(?![a-z0-9_-])|\\b[a-z]:\\\\"; "i")))
  | if length > 0 then error("private or machine-local material in a posted field") else true end' "<scratchpad>/worklog-event.json"
```

This is the strict filter `mhw worklog prepare-event` applied before mhw#594, spelled as the schema's
`next_act` pattern, case-insensitive. It is a string check, held by you running it: nothing stops a
`gh issue comment` that skips it.

Write the comment body with the `Write` tool, in the session scratchpad, as `worklog-comment.md`: the
marker alone on the first line, then a `json` fence holding the joined event, exactly:

````
<!-- worklog-event:v1 -->
```json
<the joined event>
```
````

Read it back once. Then post it:

```sh
gh issue comment <n> --repo <owner/repo> --body-file "<scratchpad>/worklog-comment.md"
```

## Summing an Issue's consumption

What an Issue cost, from its own comments: the number of `usage` records, how many are native, and each
metric's sum over the records that report it. A sum is a lower bound whenever a record is `unavailable`
or a run has none. Corrections are not applied here: a corrected usage record counts as it was posted.

```sh
# worklog-sum
gh issue view <n> --repo <owner/repo> --json comments | jq '[.comments[].body
  | capture("<!-- worklog-event:v1 -->\\s*\\x60{3}json\\s*(?<j>\\{[\\s\\S]*?\\})\\s*\\x60{3}"; "g").j
  | fromjson? | select(type == "object") | .usage // empty]
  | { records: length, native: (map(select(.usage_provenance == "native")) | length),
      tokens_input: (map(.tokens_input // empty) | if length > 0 then add else null end),
      tokens_output: (map(.tokens_output // empty) | if length > 0 then add else null end),
      credits: (map(.credits // empty) | if length > 0 then add else null end) }'
```

## Evidence level, and what nothing enforces

| Agent harness | Where the numbers come from | Evidence |
| --- | --- | --- |
| Claude Code | `~/.claude/projects/<project>/<CLAUDE_CODE_SESSION_ID>.jsonl` and its `subagents/agent-*.jsonl`: `message.usage` and `message.model`; effort from `CLAUDE_EFFORT` | measured, 2.1.331: the variables set in a dispatched agent's shell, the fields read from a real log |

**Instructions, held by you.** Nothing makes a session record usage, and nothing compares the numbers
with the harness. The shape is fixed by the block above, and mhw's test
(`test/method/worklog-skill.test.js`) runs them on synthetic logs and validates the result against the
schema, and runs the check block on private and public spellings. In the session, the check block is
the only thing that runs on the event; the schema does not. The log layout is the vendor's
undocumented file: a release can change it silently, and the block then records `unavailable` or a
wrong number with nothing to notice.
