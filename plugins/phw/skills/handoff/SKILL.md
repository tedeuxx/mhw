---
# managed-by: personal-multi-harness-workstation-configuration; source: method/skills/handoff/SKILL.md; plugin phw; do not edit, re-run the installer
name: "handoff"
description: "Print one block that opens a fresh session continuing this one, with the objective, anchored Issue, revision, state and next act re-derived from the tracker: on a machine, one command to paste in a terminal, with the prompt inline; in a cloud session or a project thread, the prompt alone, unless the owner names the target harness. Use when the context is heavy or the owner wants to resume in a clean session. Prints only; posts nothing. Not for asking what is left (see what-else)."
argument-hint: "[claude-code] [objective, used only when none is anchored]"
user-invocable: true
metadata:
  purpose: "a session can be continued in a fresh one without losing its anchor or publishing anything"
---

Print one block that opens a fresh session continuing this one. Where the session runs decides what the block holds:

| The session runs | `/handoff` | `/handoff claude-code` |
|---|---|---|
| on a machine | the command | the command |
| in the cloud: `CLAUDE_CODE_REMOTE` is `true` in the shell, or it is a claude.ai project thread | **the prompt alone**, for a new session or for the project chat, which opens the thread | the command with no `cd`: the checkout here is not on the owner's machine |

**The command.** The block is exactly one command: `cd` into the checkout the work stands in, then `claude` with the prompt inline as
its argument. Pasted into a terminal, it starts the right session; nothing else is typed. A thread that runs on the owner's machine
through Remote Control is on a machine.

## The arguments

`$ARGUMENTS` is the objective, used only when none was anchored. When its first word is exactly
`claude-code` or `claude`, that word is not part of the objective. It names the target harness, and in the cloud it
asks for the command instead of the prompt alone.

## When to use

- The context is heavy, or the owner wants to resume the same work in a clean session.
- In a claude.ai project thread, a heavy context alone is no reason: the thread is compacted and goes on.
- Not to ask what is left: that is `what-else`. Not to branch a second, parallel session: a
  continuation replaces this one.

## Build the prompt

Re-derive every field from the tracker, not from memory of this conversation:

1. **Objective.** The native goal (`/goal`) when it is set; otherwise
   the objective agreed at session start; otherwise the objective from the arguments. If there is none
   at all, say so in one line and stop: a prompt with no objective cannot be continued.
2. **Anchored Issue.** The Issue the objective names, read with `gh api repos/<owner/repo>/issues/<n>` and
   `gh api 'repos/<owner/repo>/issues/<n>/comments?per_page=100&page=<page>'`, page by page until one holds fewer than 100. With no Issue anchored, the prompt still prints, built from the objective alone, and
   says that no Issue is anchored.
3. **Revision.** The repository, branch and commit the work stands at (`git -C <repo> rev-parse HEAD`
   and the branch name). `unknown` when there is none.
4. **Checkout.** The top of the work tree the work stands in (`git -C <repo> rev-parse
   --show-toplevel`), a worktree included. It goes into the block's `cd`, never into the prompt. With
   no repository at all there is nothing to change into: say so in one line and stop. In the cloud, skip this field and its
   check, and take the revision from what is pushed: another session cannot see this one's files. If some work is not
   pushed, say so in one line before the block.
5. **Handoff state and next act.** The latest effective `handoff` or `checkpoint` worklog event's
   `handoff.state` and `next_act`, read as the worklog contract's *Resuming* section reads them. If no
   event carries one, compose both from the tracker: the open pull request, its head, its checks and the
   verdict naming that head. The next act is one act, stated as an act.
6. **Evidence.** Public references only: a pull request, a check run, a verdict comment, a path inside
   the repository.

The worklog continuity contract bounds every field: **one line each, at most 280 characters**, facts and
the next act and nothing else. No reasoning, drafts or notes for next time. Sanitise it under the
workstation brief: no secret, no personal data, no employer or client material, and no machine-local
path (`/Users/`, `/tmp/`, `~/`, `/home/`, `/private/`, `/var/folders/`, `file://`, a drive path,
`.brand`). Name a file by its path inside the repository.

## The prompt

Fill this template. Drop a line whose field is empty; keep the first line and the last two. Nothing is
typed in the new session before it starts working: the prompt is its first message.
The prompt opens with the objective as plain text, never with `/goal`.

```
Objective: <the objective, one line>
Continue <owner/repo>#<n> in this fresh session; the session that printed this prompt stops now.
Revision: <owner/repo> <branch> <commit>
State: <handoff state>
Next act: <the one act to perform first>
Evidence: <one public reference>
Before acting, re-derive the state from the tracker: every page of repos/<owner/repo>/issues/<n>/comments, read with gh api.
This prompt says where the work was; the tracker says where it is.
```

The command changes into the checkout itself, and the session that printed it stops, so the two never share it.

With no Issue anchored, the second line reads `No Issue is anchored; continue the objective above in
this fresh session; the session that printed this prompt stops now.`, and the tracker line names the
open pull requests and Issues the objective mentions instead.

The template opens with `Objective:` and never with a slash command. *Hypothesis, not measured:* a
prompt passed as the start command's argument that opens with `/` (such as `/hooks`) may run as Claude
Code's own command instead of reaching it as a message. Do not put a slash command first.

## Native resume or a fresh launch

**A handoff is a fresh launch: the block below starts a new session with the prompt inline.** Claude Code
also has a native resume, which reopens an earlier conversation **with its whole
context**. That is the opposite of what a handoff is for, so use it only when the owner asks to reopen
this same conversation (a closed terminal, say) and the context is not the reason for the handoff.
Never use it after a configuration change: the workstation brief says resume is not a substitute for a
fresh session.

The forms below come from Claude Code's own `--help`; none was run to check it.

- Fresh launch, the prompt inline: `claude '<prompt>'`, the `[prompt]` argument.
- Native resume: `claude --continue` (the most recent conversation in the current directory) or
  `claude --resume <session-id>`. It reads the current directory, so a resume block is
  `cd '<checkout>' && <the resume form>`, with no prompt.

## Quote it

**You quote the block yourself, by this rule, for a POSIX shell (zsh, bash). Never improvise it.**

- **The whole prompt goes inside one pair of single quotes**, `'…'`. Inside single quotes the shell
  changes nothing: `$`, backticks, `"`, `\`, `!` and newlines reach Claude Code as typed.
- **Each single quote in the prompt becomes the four characters `'\''`**: close the quote, an escaped
  quote, reopen. Nothing else in the prompt is escaped, and nothing is removed.
- **The checkout is quoted the same way**, whatever it holds.
- The block is one line of shell (the prompt's own newlines stay inside its quotes):
  `cd '<checkout>' && claude '<prompt>'`.
- **Fence it with one more backtick than the longest run of backticks in the line**, three at least, so
  a backtick run in the prompt cannot close the fence.
- **No launch environment.** The method declares no launch variable, so the block carries no
  `NAME=value` prefix. If the next act needs a variable at launch, say so to the owner instead of adding one: declaring a
  launch variable is a reviewed change to this command. A secret the next act needs stays where it lives
  and is named in the prompt by its name only.

## Check it

**Before you print, check the filled prompt and the checkout. If any check fails, fix the prompt and
check again; never print a block that fails one.**

- the prompt is not empty, and its first line never opens with `/goal`;
- no line is over 280 characters;
- no machine-local path anywhere (`/Users/`, `/tmp/`, `~/`, `/home/`, `/private/`, `/var/folders/`,
  `file://`, a drive path such as `C:\`, `.brand`), in any letter case;
- no control character: a terminal control such as `^C`, ESC, TAB or a carriage return, and no
  bidirectional control (U+202A to U+202E, U+2066 to U+2069). The prompt's own line breaks are the
  only control it carries;
- the checkout is an absolute path to an existing directory holding a `.git` entry, with no control
  character or line break in it.

This is a string check you make by reading, not a guarantee: copied private content carries none of
those strings and passes, and the sanitising rule in *Build the prompt* is what covers it.

## Print it

1. Fill the prompt, check it (*Check it*) and quote it (*Quote it*) into one fenced block, with the
   checkout from *Build the prompt*.
2. End your reply with that block, and nothing after it. Do not print the prompt separately, do not
   refer to it from another line and add no instruction around the block: the prompt is inside it.
   The output is the block alone, but for the one line on unpushed work.
   **On Windows, end your reply instead with the filled prompt in one fenced block, and nothing after
   it.** The block is for a POSIX shell: PowerShell reads its `'\''` differently, so an apostrophe in
   the prompt would arrive corrupted. Check the prompt anyway, but do not print its output.
   Fence the prompt with more backticks than any run of backticks
   inside it. The owner opens a new session and pastes the prompt as its first message.
   **In the cloud, with no target harness named, end your reply the same way**, with the prompt alone. With one named, print the
   command without its `cd`, for a POSIX shell: the owner runs it from his own checkout, at the branch that the prompt names.
3. Then stop working in this session. Two sessions on one checkout overwrite each other's work.

Nothing cleans a prompt passed as
an argument, so the sanitising above is the clean-up. On Windows, and in the cloud with no target named, the command does not apply:
step 2 prints the prompt instead.

**What holds this, at its real level: an instruction.** Nothing runs the checks or the quoting for
you, and nothing verifies that the block you print parses. The method's test suite checks the
quoting rule itself; whether a session follows it is not checked.

## What this command never does

- It posts nothing: no comment, worklog event, label, Issue or pull request. It prints only.
- It never launches the new session itself; the owner opens it.
- It never merges, publishes or releases anything, and it never adds a hook.
- It never widens the objective; new work goes to the owner as a proposal.
