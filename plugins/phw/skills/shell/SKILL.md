---
# managed-by: personal-multi-harness-workstation-configuration; source: method/skills/shell/SKILL.md; plugin phw; do not edit, re-run the installer
name: "shell"
description: "Apply the platform's working-files and shell discipline in any `{project}` repo — where scratch files go, one atomic Bash call per invocation, the `gh --repo` flag position, and `--body-file` for any multi-line PR/issue body. Use whenever a persona writes a working file, runs a shell command, or composes a PR/issue comment. Not for the loop's state machine (see workflow) or what a merge verdict must contain (see quality-gate)."
user-invocable: false
metadata:
  purpose: "state the working-file and shell discipline once, because the same procedure copied into every brief is exactly what a preloaded skill exists to remove"
---

Where a working file goes, and how a shell command is spelled, in any `<project>` repository and for every agent that writes a file or runs a
command.

Context: $ARGUMENTS

## Working files

**Every scratch file goes in the session scratchpad**: the path the harness gives you at session start, outside every tracked tree. That covers commit
messages, pull request and Issue bodies, drafts and verdict text.

**Write it with `Write`, or with `Edit` when the file exists.** Never with a shell redirect. If no tool you hold can write the file, report that as a
failure; do not fall back to an inline argument.

## Commands

The harness reads a composed command element by element. It runs when every element is approved, and it stops at the first one that is not. So a chain
of approved commands costs nothing, and these three spellings stop for a person whatever the command is:

- **`$(...)` and backticks.**
- **A `VAR=x cmd` prefix**, at the start or after a separator: it hides the command from its allow rule. Use the repository's own script
  (`npm --prefix <app> run <script>`). An `=` inside an argument, such as `make FOO=1 target`, is not a prefix.
- **A redirect that creates a file** (`>`, `>>`, `2> file`). Compose content with `Write`; for a command's own output, run it without the redirect and
  `Write` what it returned. `2>&1` and `/dev/null` create no file and are fine.

And in general:

- **Prefer one command per call**: one call, one verdict, one thing to read.
- **`git -C <dir>` and `npm --prefix <dir>`, never `cd X && …`**, which can leave the shell in the wrong directory for the next call.
- **Put the repository after the subcommand**: `gh run list --repo <owner>/<repo>`, never `gh -R <owner>/<repo> run list`. An allow rule matches a
  command's prefix.
- **`gh api`: the endpoint first, then the method.** No allow rule matches the other order.

## Which form reads GitHub

**In a local session, read an Issue or a pull request with the local form: the allow list that phw installs lets it run without asking. In a cloud
session those forms, all but `gh pr diff`, are refused with HTTP 403: use `gh api`.** This holds too where another skill writes only the `gh api` form.

| Read | Local session | Cloud session, after `gh api repos/<owner>/<repo>/` |
|---|---|---|
| an Issue | `gh issue view <n> --repo <owner>/<repo> --json number,state,title,body,labels,milestone,comments` | `issues/<n>`, `issues/<n>/comments` |
| the Issues | `gh issue list --repo <owner>/<repo> --state open --limit 200 --json number,state,title,labels,milestone,updatedAt` | `issues` |
| a pull request | `gh pr view <n> --repo <owner>/<repo> --json number,state,title,body,headRefOid,headRefName,baseRefName,mergeStateStatus,comments` | `pulls/<n>`, `issues/<n>/comments` |
| the pull requests | `gh pr list --repo <owner>/<repo> --state open --limit 200 --json number,title,headRefName,headRefOid,baseRefName,isDraft` | `pulls` |
| its diff | `gh pr diff <n> --repo <owner>/<repo>` | `pulls/<n>/files` |
| the checks on its head | `gh pr checks <n> --repo <owner>/<repo> --json name,state,startedAt` | *The checks on a commit* |

- **Name the `--json` fields that you need.** A list that returns as many as its `--limit` may be cut: raise it.
- **Neither form is a way around the other's refusal by a permission rule or a person.** Only the 403 of a cloud session sends you to `gh api`.
- **A write is `gh api` in both**, and so is a read of milestones.

## A body goes from a file

**Write any body longer than one line, or that carries a backtick or a `$`, to a file in the session scratchpad, and post it from there.** The shell
silently eats both characters from an inline string. There is no exception: if the file cannot be written, report a posting failure.

```
gh api repos/<owner>/<repo>/issues/<n>/comments -X POST -F body=@<path> --jq .html_url
```

`-F body=@<path>` reads the file; `-f` would post the text `@<path>`. With `gh issue` and `gh pr`, the option is `--body-file <path>`. The one case
without a file is an agent whose shell is limited to a list, below: it sends the text on standard input.

## The checks on a commit

For the head of a pull request, in a local session, use `gh pr checks`: it reads both kinds. Otherwise two reads, because a check is either a run or a
status. Read page 1, 2 and so on of each until the lines are as many as the count that comes first;
a read that fails, or prints fewer, proves nothing.

```
gh api repos/<owner>/<repo>/commits/<sha>/check-runs -X GET -f per_page=100 -f page=<page> --jq '.total_count, (.check_runs[] | [.name, .status, .conclusion, .started_at] | @tsv)'
gh api repos/<owner>/<repo>/commits/<sha>/status -X GET -f per_page=100 -f page=<page> --jq '.total_count, (.statuses[] | [.context, .state] | @tsv)'
```

A name can come more than once, because a re-run adds a run. **Only the newest `started_at` of each name counts**, or `startedAt` in the local form. A run
still queued has no result yet, whatever ran before it. The status read already gives the newest of each context.

## A shell limited to a list

An agent whose `shell-allowlist:` names commands runs those prefixes and nothing else. **Claude Code does not
enforce the list**: the grant is the whole `Bash`, so the list is an instruction to follow.

- **Read GitHub with the commands of this skill**: the local forms of *Which form reads GitHub* in a local session, and in a
  cloud session the `gh api` commands below and the two of *The checks on a commit*.
- **A local form takes `--json <fields>` and no output program**: never `--jq`, `-q`, `--template` or `-t`. A `jq` program can
  print the process environment, credentials included. The only programs you may run are the ones written in this skill.
- **Keep a read plain**: outside those programs, arguments made only of letters, digits and `. _ / : = , @ % + -`, one space between them,
  no redirect, and no option that starts with `--o`, because `--output=<file>` makes `git log` and `git show` write
  a file. Use `--format=…` instead of `--oneline`.
- **`git log` and `git show` run in the directory you were given.** Branch names come from
  the pull requests of a repository, below; `git ls-remote` can run a program.
- **A read you need that is not on the list is not improvised.** Say what you could not see.

### Where the list names `gh api`

**Use it in a cloud session, and for the milestones and the comment in both. Run only the commands below, as written.** Fill in
`<owner>/<repo>`, `<n>` and `<page>`, and change nothing else: never compose, extend or shorten a `--jq` program.

**The permission rule does not hold you to them.** The rule that lets these commands run also lets other writes on the
same endpoints run: editing or closing an Issue, changing a pull request, merging one. Only this instruction stops
you.

The Issues of a repository. `state` takes `open`, `closed` or `all`; for one milestone, add `-f milestone=<n>` after it:

```
gh api repos/<owner>/<repo>/issues -X GET -f state=open -f per_page=100 -f page=<page> --jq '"\(length) on this page", (.[] | [.number, (if .pull_request then "pull" else "issue" end), .state, (.milestone.title // "-"), ([.labels[].name] | join(",")), .title] | @tsv)'
```

One Issue, with its body:

```
gh api repos/<owner>/<repo>/issues/<n> -X GET --jq '([.number, .state, (.milestone.title // "-"), ([.labels[].name] | join(",")), .title] | @tsv), (.body // "")'
```

The pool of a planning, the open Issues with no milestone:

```
gh api repos/<owner>/<repo>/issues -X GET -f state=open -f milestone=none -f per_page=100 -f page=<page> --jq '"\(length) on this page", (.[] | select(.pull_request | not) | [.number, .updated_at, ([.labels[].name] | join(",")), .title] | @tsv)'
```

The comments of an Issue or of a pull request, where the verdicts are:

```
gh api repos/<owner>/<repo>/issues/<n>/comments -X GET -f per_page=100 -f page=<page> --jq '"\(length) on this page", (.[] | ([.id, .user.login, .author_association, .created_at, .html_url] | @tsv), (.body // ""))'
```

The pull requests of a repository:

```
gh api repos/<owner>/<repo>/pulls -X GET -f state=open -f per_page=100 -f page=<page> --jq '"\(length) on this page", (.[] | [.number, .state, .head.sha, .head.ref, .base.ref, .draft, .title] | @tsv)'
```

One pull request, with its body:

```
gh api repos/<owner>/<repo>/pulls/<n> -X GET --jq '([.number, .state, .head.sha, .head.ref, .base.ref, .mergeable_state, (.merged_at // "-"), .title] | @tsv), (.body // "")'
```

The diff of a pull request, file by file, against the point where its branch left the base:

```
gh api repos/<owner>/<repo>/pulls/<n>/files -X GET -f per_page=100 -f page=<page> --jq '"\(length) on this page", (.[] | ([.status, .filename, (.previous_filename // "-")] | @tsv), (.patch // "no text shown: binary, too long, or only renamed"))'
```

The milestones, with their descriptions:

```
gh api repos/<owner>/<repo>/milestones -X GET -f state=all -f per_page=100 -f page=<page> --jq '"\(length) on this page", (.[] | ([.number, .state, .open_issues, .closed_issues, (.due_on // "-"), .title] | @tsv), (.description // ""))'
```

The sprints that hold an eligible Issue. The active one is the lowest number over all the pages:

```
gh api repos/<owner>/<repo>/issues -X GET -f state=open -f per_page=100 -f page=<page> --jq '"\(length) on this page", ([.[] | select((.pull_request | not) and .milestone != null) | select(any(.labels[]; .name == "ready") and any(.labels[]; .name == "product" or .name == "loop")) | "\(.milestone.number) \(.milestone.title)"] | unique | .[])'
```

**The one write, a comment on an Issue or a pull request**, only where your brief says what you may post:

```
gh api repos/<owner>/<repo>/issues/<n>/comments -X POST -F body=@- --jq .html_url <<'EOF'
<the text>
EOF
```

- **The endpoint comes first, then the method.** The other order is refused.
- **`-X GET` is never left out**: `-f` without it sends a POST.
- **Read page 1, 2 and so on until a page says fewer than 100.** Never `--paginate`: in a cloud session it can stop
  early without an error, and a cut list reads as complete.
- **The text of a comment goes on standard input**, in a heredoc whose marker is quoted. It needs no file, so it needs
  no `Write`. Never edit or delete a comment.
- **A comment that contains `..`, `hostname` or `DELETE` can be refused** by a permission rule. Word the text without
  them; do not look for another way to send it.
