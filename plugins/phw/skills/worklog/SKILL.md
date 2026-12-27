---
# managed-by: personal-multi-harness-workstation-configuration; source: method/skills/worklog/SKILL.md; plugin phw; do not edit, re-run the installer
name: "worklog"
description: "Record one worklog event on an Issue from the agent harness's own usage data: tokens, model and effort, read from the session's own log by the command below, never estimated. Use when your work on an Issue ends (a checkpoint, a handoff or the outcome), when the owner asks what an Issue cost, or when a rite sums consumption per Issue. It posts one comment on the Issue and nothing else."
user-invocable: false
metadata:
  purpose: "track agent harness consumption per Issue (commandment 8) from the harness's native usage data, recorded on the issue tracker, with no CLI in the path"
---

The phw plugin loaded this skill: dispatch an agent that it names as `phw:<name>`.

# Worklog: one event on the Issue

**What this records.** One event, as a comment on the Issue the work was for: who did what, the evidence, where the item is and, on one
event of each run, a `usage` object. `usage` holds numbers and fixed identifiers only, copied from the agent harness's own session log. Never
a prompt, an output, a summary or a note. The contract is the JSON Schema
[`event.schema.json`](https://github.com/tedeuxx/phw/blob/main/method/scripts/worklog-contract/event.schema.json)
and its [README](https://github.com/tedeuxx/phw/blob/main/method/scripts/worklog-contract/README.md).

**Who records it: whoever did the work, at that moment, and never another on their behalf.** A dispatched agent that built, reviewed or closed
the description of an Issue writes its own event before it returns, with its own name as the persona. It leaves `usage` out: its
consumption is already in the log of the session that dispatched it. `scrum-master` records only its own acts, and that comment is its entry.

**An orchestrating session records one event on each Issue it dispatched work for**, with `usage` and with the persona `orchestrator`: it is the
only one that can read the session's total. It records it when the work it dispatched on that Issue ends: its pull request merged or was sent back,
the Issue was handed off, or the session closes with the Issue still open.

**One `usage` object per run** (`run_id`) on an Issue, on the event that ends the run's work there: a `checkpoint`, a `handoff` or the
`outcome`. Never on `implementation_start`, which freezes the estimate and where it came from.

**What the numbers are.** The harness reports a running total for the whole session, up to the moment you read it.

- **More than one Issue in the session:** the total goes on the Issue it was opened for, or, when it was opened for none, on the last Issue whose
  work ends in it. Say so in `evidence`. Never split a total by guess, and never post the same total twice.
- **Each other Issue** gets its event with `usage_provenance: unavailable` and every number null, naming in `evidence` the Issue that carries the total.
- **A session opened for no Issue posts all of its events before its session-close line (`Objective reached:` or what is left)**,
  the total on the last Issue whose work ended, read at that moment. It records each pending Issue in a scratchpad file as that Issue's work ends, so the list survives compaction.
  A session that ends without the close line (terminal closed, process killed) posts nothing for any of its Issues; compaction and resume are not an end.
- **A number the harness did not show is never estimated and never written as zero**: `usage_provenance` is then `unavailable`, and every number is
  null.

## Step 1. Read the usage

Run the block. It prints one `usage` object and writes nothing. It reads only numbers and identifiers out of the session log. The log holds the
conversation: never copy, quote or post it.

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

**In a claude.ai project thread the log is not where the shell runs**, so the block prints an `unavailable` record. Post the event with it, and say
in `evidence` that the usage was not measured. The thread is the orchestrating session of its Issue. Never copy a number from the app's screen.

If `CLAUDE_CODE_SESSION_ID` is empty in your shell, it prints an `unavailable` record. Never take the newest log on the machine instead: it may
be another session's.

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

Then check every field that is posted as free text. **If this block exits non-zero, do not post**: fix the field and run it again. It prints
`true` and exits 0 when the event is clean, and it names no matched text.

```sh
# worklog-check
jq -e '[.evidence[]?, .acceptance_evidence[]?, .next_act?, .corrected_event.evidence[]?, .corrected_event.acceptance_evidence[]?, .corrected_event.next_act?]
  | map(select(type == "string" and test("/tmp/|~/|/var/folders/|/home/|/users/|/private/|file://|\\.brand(?![a-z0-9_-])|\\b[a-z]:\\\\"; "i")))
  | if length > 0 then error("private or machine-local material in a posted field") else true end' "<scratchpad>/worklog-event.json"
```

Write the comment body with the `Write` tool, in the session scratchpad, as `worklog-comment.md`: the marker alone on the first line, then a
`json` fence with the event, exactly:

````
<!-- worklog-event:v1 -->
```json
<the event>
```
````

Read it back once. Then post it:

```sh
gh api repos/<owner/repo>/issues/<n>/comments -X POST -F body=@"<scratchpad>/worklog-comment.md" --jq .html_url
```

## Summing an Issue's consumption

This prints the number of `usage` records, how many are native, and each metric's sum over the records that report it. A sum is a lower bound
whenever a record is `unavailable` or a run has none. A corrected record counts as it was first posted.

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
      credits: (map(.credits // empty) | if length > 0 then add else null end) }'
```

## What nothing enforces

Nothing makes anyone record an event, and nothing compares the numbers with the harness. In the session, the check block is the only thing that
runs on the event; the schema does not. The session log is the vendor's undocumented file: a release can change its layout silently, and the first
block then records `unavailable` or a wrong number.
