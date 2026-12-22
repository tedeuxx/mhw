---
name: "handoff"
description: "Print one block the owner pastes into a new terminal to open a fresh session continuing this one: one command that changes into the checkout and starts Claude Code with the continuation prompt inline (objective, anchored Issue, revision, state and next act re-derived from the tracker). Use when the context is heavy or the owner wants to resume in a clean session. Prints only; posts nothing. Not for asking what is left (see what-else)."
user-invocable: true
argument-hint: "[objective, used only when none is anchored]"
purpose: "a session can be continued in a fresh one without losing its anchor or publishing anything"
example: "/handoff"
---

Print one block that opens a fresh session continuing this one. The block is exactly one command: `cd`
into the checkout the work stands in, then `claude` with the prompt inline as its argument. Pasted into
any terminal, it starts the right session; nothing else is typed.

## The arguments

`$ARGUMENTS` is the objective, used only when none was anchored. When its first word is exactly
`claude-code` or `claude`, that word is not part of the objective.

## When to use

- The context is heavy, or the owner wants to resume the same work in a clean session.
- Not to ask what is left: that is `what-else`. Not to branch a second, parallel session: a
  continuation replaces this one.

## Build the prompt

Re-derive every field from the tracker, not from memory of this conversation:

1. **Objective.** The native goal (`/goal`) when it is set; otherwise
   the objective agreed at session start; otherwise the objective from the arguments. If there is none
   at all, say so in one line and stop: a prompt with no objective cannot be continued.
2. **Anchored Issue.** The Issue the objective names, read with `gh issue view <n> --repo <owner/repo>
   --comments`. With no Issue anchored, the prompt still prints, built from the objective alone, and
   says that no Issue is anchored.
3. **Revision.** The repository, branch and commit the work stands at (`git -C <repo> rev-parse HEAD`
   and the branch name). `unknown` when there is none.
4. **Checkout.** The top of the work tree the work stands in (`git -C <repo> rev-parse
   --show-toplevel`), a worktree included. It goes into the block's `cd`, never into the prompt. With
   no repository at all there is nothing to change into: say so in one line and stop.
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
~~The prompt carries its own `/goal` line~~ *(struck 2026-11-01, #198: the owner ruled that a fresh
session does not start with `/goal`, and «o handoff tem que sempre ser um comando de inicio da sessao de
harness com prompt inline». The prompt opens with the objective as plain text, and you refuse a
prompt whose first line opens with `/goal` (*Check it*, below).)*

```
Objective: <the objective, one line>
Continue <owner/repo>#<n> in this fresh session; the session that printed this prompt stops now.
Revision: <owner/repo> <branch> <commit>
State: <handoff state>
Next act: <the one act to perform first>
Evidence: <one public reference>
Before acting, re-derive the state from the tracker: gh issue view <n> --repo <owner/repo> --comments.
This prompt says where the work was; the tracker says where it is.
```

~~`Do not work in the same checkout as the old session.`~~ *(struck 2026-11-01, #198: the command now
changes into the checkout itself, and the session that printed it stops, so the two never share it.)*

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

Each form below was **read from Claude Code 2.1.331's own `--help` (documented); none was run, and no
session was started to measure it.**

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
- **No launch environment.** The method declares no launch variable today, so the block carries no
  `NAME=value` prefix. ~~`LAUNCH_ENV` in mhw's `src/commands/launch-line.js`~~ *(struck 2026-11-24,
  mhw#599: the list left with the command; it was empty.)* ~~today `HARNESS_SWEEP_ORIGIN`, the origin (or
  space-separated origins, mhw#220 D7) the chrome-devtools server is bounded to~~ *(struck 2026-10-29,
  mhw#224 decision D8: the chrome-devtools server has no origin bound, so nothing reads that variable.)*
  If the next act needs a variable at launch, say so to the owner instead of adding one: declaring a
  launch variable is a reviewed change to this command. A secret the next act needs stays where it lives
  and is named in the prompt by its name only.

## Check it

**Before you print, check the filled prompt and the checkout. If any check fails, fix the prompt and
check again; never print a block that fails one.** These are the refusals the deleted command made,
now yours to apply:

- the prompt is not empty, and its first line never opens with `/goal` (#198: a fresh session does not
  start with `/goal`);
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
   The output is the block alone.
   **On Windows, end your reply instead with the filled prompt in one fenced block, and nothing after
   it.** The block is for a POSIX shell: PowerShell reads its `'\''` differently, so an apostrophe in
   the prompt would arrive corrupted. Check the prompt anyway, but do not print its output.
   Fence the prompt with more backticks than any run of backticks
   inside it. The owner opens a new session and pastes the prompt as its first message.
3. Then stop working in this session. Two sessions on one checkout overwrite each other's work.

~~Run `mhw launch-line <target> <that file> --cd <the checkout> [--env NAME=VALUE]...`~~ *(struck
2026-11-24, mhw#599: the command, its prompt file and its 64 KiB read limit left the CLI; *Quote it*
and *Check it* carry what it did.)* ~~The block runs in the terminal's current
directory; open the terminal in a different checkout from the old session's.~~ *(Struck 2026-11-01,
#198: that was a second step handed to the owner. The block now starts with `cd` into the checkout, so
it runs the same from any directory.)* ~~Where the workstation's paste wrapper is installed, a prompt
passed as an argument is not cleaned by it, so the sanitising above is the clean-up.~~ *(Struck
2026-11-24, mhw#590: the workstation has no paste wrapper any more.)* Nothing cleans a prompt passed as
an argument, so the sanitising above is the clean-up. On Windows the block does not apply: step 2 prints
the prompt instead.

**What holds this, at its real level: an instruction.** Nothing runs the checks or the quoting for
you, and nothing verifies that the block you print parses. The method's test suite applies the
quoting rule as written to a synthetic prompt and parses the result under `sh`, `bash` and, where it is
installed, `zsh`, so the rule is checked; whether a session follows it is not.

## What this command never does

- It posts nothing: no comment, worklog event, label, Issue or pull request. It prints only (owner,
  2026-10-18).
- It never launches the new session itself; the owner opens it.
- It never merges, publishes or releases anything, and it never adds a hook.
- It never widens the objective; new work goes to the owner as a proposal.
