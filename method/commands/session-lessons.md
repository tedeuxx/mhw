---
name: "session-lessons"
description: "Propose the lessons of one session from its tracker artifacts only: read the session's Issues and pull requests (comments, gate verdicts, checks, the owner's recorded corrections) for blocks, rework, owner corrections and rules not followed, then propose at most three lessons, each citing the artifact it rests on. Searches the open Issues first and proposes a note on an existing Issue instead of a duplicate. Opens and posts nothing without the owner's confirmation, one item at a time. Reads no agent harness transcript. Use when the owner asks what this session taught. Does not replace sprint-retrospective."
purpose: "lessons from one session become a short, evidenced list the owner can act on the same day, without waiting for the retrospective and without a finding turning into tracked work he did not decide"
example: "/session-lessons"
---

Propose what this session taught, from its evidence on the issue tracker. `$ARGUMENTS`, when given, is
the list of Issues and pull requests to read (for example `#441 #636`), in place of the session's own.

## When to use

- The owner asks what went wrong, what to change, or what this session taught.
- Not at iteration close: that is the `sprint-retrospective` skill, which consults each persona that
  ran, in isolation, over the whole iteration. This command reads one session and consults no one. It
  does not replace the retrospective, and a lesson it drops may still surface there: the
  retrospective reads the verdicts on the iteration's merged pull requests.
- Not for what is left against the objective (`what-else`) or what waits on the owner (`need-me`).

## The evidence: tracker artifacts only

The owner's decision (2026-12-05, on Issue 441): the evidence is **the session's tracker artifacts
only**, so the command reads the same thing on Claude Code, Codex and Kiro, local or in the cloud.

- **Read:** the comments, labels and checks of the session's Issues and pull requests, the gate
  verdicts posted on them, and the owner's corrections recorded there.
- **Never read:** any agent harness's native transcript, session log, history file or memory store,
  on disk or through a harness command. Do not ask the harness for one.
- **This conversation** decides only **which** Issues and pull requests are in scope. It is never
  evidence: a lesson that rests on something said only here has no artifact, so it is not proposed.

## Read the evidence

Read the minimum, scoped to this session; never the whole backlog.

1. **Scope.** The Issues named in `$ARGUMENTS`; otherwise those named in the session's anchored
   objective (the native `/goal` where the agent harness has one) or worked in this session. Add the
   pull requests that reference them: `gh pr list --repo <owner/repo> --state all --search "<n>" --json
   number,title,url`. If no Issue or pull request is in scope, say so in one line and stop.
2. **Each Issue:** `gh issue view <n> --repo <owner/repo> --json number,title,url,labels,comments`.
3. **Each pull request:** `gh pr view <n> --repo <owner/repo> --json
   number,url,headRefOid,commits,comments,statusCheckRollup`.
4. **The window.** Only artifacts created since this session started. Where the start is not known,
   use the last 24 hours and say which window you used.

Classify what you read into the four kinds below. An artifact that fits none is not a lesson.

| kind | what marks it on the tracker |
| --- | --- |
| **block** | a `blocked` label; a verdict `APPROVE-PENDING-HUMAN` or `APPROVE-EXECUTOR-BLOCKED`; a failed required check |
| **rework** | a `REQUEST-CHANGES` verdict; more than one verdict head on one pull request; commits pushed after the first verdict |
| **owner correction** | a comment that records the owner's own words correcting or reversing the work. Every post goes through his account, so authorship cannot tell his words from an agent's: count only a comment that quotes him and says it is his |
| **rule not followed** | a verdict finding or a correction that names the rule, criterion or Definition of Done item that was not met |

## Sensitive content

The evidence is text agents and people wrote, and it can carry what must not travel. The user brief's
**What you must do** applies to everything this command reads, proposes and posts:

- **Quote at most one short line per lesson, and prefer the link.** Never quote a secret or credential,
  personal data, sensitive personal data, or employer or client material, even when an artifact
  carries it. Abstract the lesson to the method or configuration it is about.
- **When an artifact carries such content**, cite it by link only, do not repeat it, and tell the owner
  which rule and category were about to travel and where (input or output), never the content itself.
- **Keep no record of what you detected**: not in the list, the scratch file, a comment or an Issue.
- **Check every body before you post it.** Where `mhw install` placed it (Claude Code and Codex, on
  macOS and Linux), the fixed-pattern hook checks the prompt you submit and, among tool calls, only
  `git push` and pull request creation. An Issue comment or a new Issue is not checked anywhere, so
  the check of what this command posts is yours.

## Search before proposing

For each candidate lesson, search the **open** Issues first:

```
gh issue list --repo <owner/repo> --state open --search "<two or three distinctive words>" --limit 20 --json number,title,url
```

**An empty result is not yet "no duplicate":** a search with a malformed query also prints `[]`. Run
the same command once with words from an Issue you know is open (one in scope, or any open Issue in
the repository when none in scope is open) and confirm it is found.
If an open Issue already covers the lesson, the proposal is a **note on that Issue**, never a new one.

## The proposal

**At most three lessons.** Fewer is better; none is a valid answer. Each one:

1. the lesson, in one sentence, as a change to the method or the configuration, never as "be more
   careful" (that describes the failure; it does not cause it);
2. the evidence: the kind, and the URL of the artifact you read in this run. **No URL, no lesson;**
3. the proposal: a note on an existing Issue (with its short label), or a new Issue, or nothing to
   file when the lesson is already true at head.

If nothing qualifies, say so in one line and name what you read, for example `No lessons: read #12
(paste wrapper) and PR #34 (deny floor); no block, rework, correction or rule finding.`

## Ask the owner, one item at a time

Show the list, then put **each item** to him as its own ask. This command adds no escalation rule: it
follows the user brief's **Escalating to the owner** and **Talking with the owner**, the owner overlay,
and the `orchestration` skill's **How to ask the owner** where it is installed, and where they differ
it follows the stricter. Each item is a **decision**: the dispositions are a note on the existing
Issue, a new Issue, or nothing filed. Never put a second item before he answers the first.

## After he answers

- **A note:** post it on that Issue with `gh issue comment <n> --repo <owner/repo> --body-file <file>`,
  the file in the session scratchpad, carrying the lesson and the evidence URL.
- **A new Issue:** follow the `new-issue` command's steps from its search onward. It is filed with no
  milestone; do not apply `ready`, whatever `new-issue`'s step 4 says.
- **Nothing filed:** write nothing. The lesson lives only in this conversation; say so.

Then offer the next item. A question, silence or elapsed time is not an answer.

## What this command never does

- It opens no Issue and posts no comment without the owner's confirmation of that item, and it writes
  no label, milestone, branch or file outside the session scratchpad.
- It never reads an agent harness's transcript, session log or memory store.
- It never merges, publishes or releases anything, and it never adds a hook.
- It never acts on a lesson itself: changing the method is normal work, under its normal gates.

This is an instruction: no permission rule or tool list holds it, so whether a session obeys it is not
measured.
