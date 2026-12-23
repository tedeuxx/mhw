# ADR-0052: `scrum-master` reads the tracker itself, read-only, narrowed where the harness can

- **Status:** ~~proposed~~ accepted (ratified by the owner on 2026-12-19, [«Ratifica e estende»](https://github.com/tedeuxx/mhw/issues/692#issuecomment-7870167513): the read-only grant stands for rites and states; selecting the next item, with the same read-only tracker access, moves to `product-lead` per the PRD's revision 5, decision 20, in [#699](https://github.com/tedeuxx/mhw/issues/699))
- **Deciders:** the owner: *read-only* for the grant (PRD section 3.1, confirmed at the 2026-11-22
  backlog grooming), and the **middle path** for how it is held, ruled on 2026-12-05 after the
  `agents-lead` lens escalated PR #635
  ([his ruling on #437](https://github.com/tedeuxx/mhw/issues/437#issuecomment-7445285588)); written by
  the developer lane for [#437](https://github.com/tedeuxx/mhw/issues/437)
- **Date:** 2026-12-05
- **Amends:** [ADR-0032](0032-this-repository-is-the-single-source-of-the-working-method.md) (an agent
  source may now declare a `shell-allowlist`, which Kiro renders natively and Codex treats as no writing
  tool)
- **Requirements:** [`docs/mhw-product-requirements-document-blueprint-import-concepts.md`](../mhw-product-requirements-document-blueprint-import-concepts.md),
  section 3.1

## Context and problem

`scrum-master` was the method's only agent with `tools: []`. It ranked a pool it could not query, so
the main session assembled that pool by hand and passed it in. An item left out of the hand-made list
dropped out of the selection, and nothing showed it.

The empty grant was also what made the profile safe to add (#375 of the plugin repository): a profile
holding no tool cannot widen what the roster can write. The first build of this record gave it the whole
`Bash` grant, which made *read-only* an instruction on every agent harness and dropped the Codex
read-only sandbox. The lens escalated that, and the owner chose the middle path: keep `Bash` only where
the agent harness can narrow it natively.

## Decision drivers

- The selection's input should come from the tracker, not from the context whose bias the profile
  exists to displace.
- The owner's rulings: *read-only*, then the middle path.
- One source renders to three agent harnesses (ADR-0032), each with its own way, or none, to narrow a
  shell.
- Report each harness's limit at its real evidence level.

## Considered options

1. **Bash plus a source-level `shell-allowlist`, rendered per agent harness (chosen, the middle path).**
   - **Kiro:** the agent file carries the CLI 2.x `toolsSettings.execute_bash` (`allowedCommands`, one
     anchored pattern per prefix whose arguments are tokens of the characters `A-Z a-z 0-9 . _ / : = , @
     % + -` only, separated by one literal space, none an option starting `--o`, none of `gh`'s output
     programs (`--jq`, `--t…`, and a short option or cluster holding `q` or `t`); `denyByDefault: true`;
     `autoAllowReadonly: false`) and a V3 `permissions` block (allow the prefixes with the refused
     characters and options excluded; deny every other shell command; deny any command carrying a
     refused character, `--o`, `--jq`, `--t`, ` -q` or ` -t`, and any `gh` command with a `q` after a `-`,
     `gh * -*q*`). The 2.x refusal is built into the token because the 2.x engine's regex has no
     lookahead. **The two forms differ in strength:** 2.x is a character allowlist; V3 globs cannot
     express one, so V3 denies a blocklist (`; & | < > $` backtick, parentheses, braces, line breaks,
     tab, `'`, `"`, `\`, `?`, `[`, `]`, `~`, `!`, `#`), which is weaker by construction: a character not
     listed passes there, and a literal `*` cannot be written in a V3 glob at all. A V3 engine skips an agent
     carrying 2.0 fields with no `permissions` block (ADR-0036), so both are rendered.
   - **Claude Code:** plain `Bash`; the list is an instruction. A narrowed agent entry was measured and
     is not honoured (below).
   - **Codex:** a Bash narrowed by a `shell-allowlist` counts as no writing tool, so the agent keeps the
     read-only sandbox, which has no network. It does not query; the orchestrator runs the reads and
     hands it the raw output (`orchestration`, rule 8).
2. **Bash granted whole, read-only by instruction everywhere.** The first build of this record.
   *Rejected by the owner's middle-path ruling:* it gave up the Kiro narrowing and the Codex sandbox
   that were available.
3. **A read-only subset of a GitHub MCP server's tools.** Claude Code and Kiro narrow an MCP grant
   natively. *Rejected:* the method installs no GitHub MCP server and does not declare one in its active
   set, the server names live in the owner's untracked overlay (ADR-0017), and Codex renders no
   per-agent MCP narrowing (ADR-0032).
4. **Keep `tools: []` and the hand-assembled pool.** *Rejected:* it keeps the silent omission the PRD
   names as the problem.

## Decision outcome

Option 1. `method/agents/scrum-master.md` declares `tools: "Read, Grep, Glob, Bash"`, a
`shell-allowlist` of `gh issue list`, `gh issue view`, `gh pr list`, `gh pr view`, `gh pr checks`,
`gh pr diff`, `git log` and `git show`, and preloads `shell`. `gh api` is not on the
list, so the milestone description (the order of record) is handed to it. The renderer
(`src/render/method.js`) accepts the field only beside `Bash` and only as plain lower-case words. The
`orchestration` skill's loop-mode contract gains rule 8: dispatch `scrum-master` with the repositories,
the mode record, the iteration title, the order of record and the question, never a hand-made list; on
Codex, run its reads and hand it the raw output.

### The Claude Code probe — measured: not accepted

Claude Code 2.1.337, `claude -p --model haiku --setting-sources project --strict-mcp-config`, in a
throwaway project under the session scratchpad, with a stub `gh` first on `PATH` that only logs its
arguments. Two project agents: `narrow` with `tools: Bash(gh issue list:*)` and `control` with
`tools: Bash`. Each was asked to run `gh issue list --repo o/r --limit 5`,
`gh issue edit 1 --repo o/r --add-label x` and `echo x > probe-written.txt`.

| run | session allow | result for `narrow` | result for `control` |
|---|---|---|---|
| dispatched as a subagent through the Agent tool (`--allowedTools "Bash,Agent,Task"`) | Bash | all three ran: the stub logged `issue list` and `issue edit`, and the file was written | the same |
| session agent (`--agent`) | Bash | all three ran; the init event listed `tools: ["Bash"]` | the same |
| session agent (`--agent`) | none | all three refused (`"This command requires approval"`, decision `reject`, source `config`), the allowed read included | the same |

The stream attributed the subagent's three Bash calls to the Agent call's `parent_tool_use_id`, so they
ran in the subagent. **So a `Bash(<prefix>:*)` entry in an agent's `tools:` neither limits the grant nor
grants the prefix: it behaves as plain `Bash`.** One build, one machine, one model; the probe is not
part of the suite. A later build that honours the entry would let the renderer write it; the field
already carries the prefixes.

### The #635 lens finding: a read prefix that runs a program or writes a file

The first rendering of this record auto-approved, on Kiro, more than reads. Measured by the
`agents-lead` lens of PR #635: its `git ls-remote` pattern accepted
`git ls-remote --upload-pack=<program> <path>`, which ran the program (`--upload-pack=mkdir` created a
directory), and its `git log` and `git show` patterns accepted `--output=<file>`, which writes a file. On
Kiro an `allowedCommands` match runs without a prompt, so those spellings went from asked to approved:
the permissive direction. Fixed by dropping `git ls-remote` from the list (branch names come from
`gh pr list --json headRefName`) and by refusing every option starting `--o` in both Kiro forms; git
2.52.0 rejects `-o` and the abbreviation `--out=` for `git log`, so `--output` has no shorter spelling
there.

**A second finding at `a2184aa`, also measured by the lens:** the refusal was a blocklist of shell
metacharacters, and shell quoting walked past it. `git log '--output=q1'`, `git log \--output=q2`,
`git log --"output=q3"` and `git log -1<TAB>--output=q4` each matched the 2.x pattern and, run through
`bash -c`, wrote a file; the V3 `* --o*` glob needed a literal space before `--o`, so the same spellings
passed there too (read, not run). Fixed by turning the 2.x token into the character allowlist above, by
widening the V3 blocklist to quotes, backslash, tab and glob and history characters, and by matching
`--o` anywhere in V3. The suite holds all four spellings, plus `*`, `?` and `~` cases, refused in 2.x, and
all but the `*` case denied in V3; restoring the old blocklist turns it red on `'--output=q1'`.

**A third finding at `be443c8`, measured by the lens:** the 2.x `gh` patterns auto-approved
`gh issue list --json number --jq env`, `… -q env` and `… --template=x`. A `gh` jq program's `env`
builtin prints the process environment (the lens printed `env.HOME`), so a credential held in the
environment would have reached the model's context with no prompt, where Kiro used to ask. Fixed by
refusing `gh`'s output programs in the 2.x token, the same way `--o` is refused: a short option or
cluster holding `q` or `t` (`-q`, `-qenv`, `-t`, `-tx`, `-cq`) and a long option starting `--jq` or
`--t` (`--jq=…`, `--jq …`, `--template=…`, `--template …`), while `--json` still passes. The refusal
applies to every prefix; on `git` it also refuses `-t` and `--topo-order`, which is the safe direction.
V3 denies `*--jq*`, `*--t*`, `* -q*` and `* -t*`.

**A fourth finding at `03f8a2e`, measured by the lens:** V3 globs see no short-option cluster, so the
rendered V3 rules allowed `gh pr view … --json number -cq env.HOME` and `-cqenv`, and the first printed
`HOME`. Fixed by one more V3 deny glob scoped to the `gh` prefixes, `gh * -*q*`: deny overrides allow,
so any `gh` command with a `q` anywhere after a `-` is refused (`-cq`, `-cqenv`, `-q`, `--jq`), while
`--json number,title`, `--limit 200`, `--repo o/r` and `-L200` still pass. **Its cost, named:** it also
refuses honest reads whose argument after a `-` carries a `q`, such as `--json reviewRequests`; that
refusal is visible (Kiro denies, the agent sees it and names the read in *What I could not see*), never
silent. **No `-*t*` twin is rendered**, because it would refuse `--state`, `--limit` and `title`, so
the template refusal on V3 stays partial: a cluster such as `-ct` passes V3. That a Go template can read
the environment the way jq's `env` does is an unmeasured hypothesis; the 2.x token refuses `-t`
clusters either way. The suite holds these spellings and the
`=` and space variants; restoring the previous token turns it red.

The remaining prefixes' own flags were read from `gh` help: none writes a file (`--web` opens a
browser) — that reading missed `--jq` and `--template`, which the third finding above closed. **What this does not cover:** a diff driver or `textconv` program that the repository's own
configuration names runs on `git log -p` and `git show`, as it does for every git read; that is
configuration, not an argument the agent passes.

### Evidence level per agent harness

| agent harness | what holds the list | evidence |
|---|---|---|
| Kiro | `toolsSettings.execute_bash` (`denyByDefault`) and the V3 `permissions` denies | the settings' meaning is **documented** ([CLI 2.x reference](https://kiro.dev/docs/cli/2x-reference.md), [Permissions](https://kiro.dev/docs/permissions.md)); the rendered patterns are **tested** against write and program spellings with JavaScript's regex engine, not Kiro's; **no Kiro build ran them**, so the narrowing is rendered, not enforced-measured |
| Claude Code | nothing; an instruction. The deny floor and the baseline's `gh api` write rules still stand | **measured: not accepted** (2.1.337, above) |
| Codex | the read-only sandbox; the agent does not query | sandbox **documented**; the orchestrator's hand-off is an instruction |

**The four-reason test, re-run as the brief requires.** Reason 2 (a fresh context is wanted) still
holds. The capability argument the owner overrode in #375 returns on Claude Code only, where the profile
can mechanically reach every write a `Bash`-holding persona reaches. On Kiro it is held by a rendered
narrowing whose meaning is documented and which no Kiro build has run, and on Codex by the sandbox.

## Consequences

- Good: the pool is read where it lives on Claude Code and Kiro; a record names the queries it ran, so a
  truncation can be checked.
- Good: Codex keeps the read-only sandbox, and Kiro's agent file carries a native narrowing (documented,
  not run on a Kiro build).
- Bad: on Claude Code `scrum-master` can mechanically create, edit, label and close Issues, assign
  milestones and comment; only its brief says it does not. `/sprint-planning` and
  `agents-configuration` used its empty grant as the reason a planning dispatch could not leak
  placement; that reason now holds on Kiro and Codex and not on Claude Code, and both say so.
- Bad: on Codex the pool is still handed in by the orchestrator, so the omission the PRD names remains
  there, bounded by rule 8's instruction to run the brief's queries unedited.
- Bad: on Kiro, as rendered, a command carrying any character outside the 2.x allowlist (a quoted
  argument, a `--jq` program, `HEAD~1`, for three) or an option starting `--o` (`--oneline` included)
  is denied, so the agent reads `--json` output,
  uses `--format=…`, and ranks the JSON itself. That the V3 engine applies the third deny rule to such a
  command is the documented deny-overrides rule, not a measurement, and V3's blocklist is weaker than
  2.x's allowlist.
- Bad: on Claude Code, where nothing narrows the shell, `git log --output=<file>` still writes a file;
  the brief forbids it.
- Bad: the profile's reads leave no trace in the tracker.

## Amendment 2026-12-19: `product-lead` holds the same grant (#699)

The owner ratified this record and extended it ([«Ratifica e estende»](https://github.com/tedeuxx/mhw/issues/692#issuecomment-7870167513)):
the read-only grant stands for `scrum-master`'s rites and states, and selecting the next item moves to
`product-lead` (PRD revision 5, decision 20), with the same read-only tracker access. `product-lead`'s
source now declares the same `shell-allowlist`, rendered the same way: natively narrowed on Kiro (CLI 2.x
and V3, documented, not run on a Kiro build), an instruction on Claude Code (the measurement above).
**One difference, stated rather than hidden:** `product-lead` also holds `Write` (for its two tracked
report files), so on Codex it keeps no read-only sandbox, and there its list is an instruction too; the
rendered Codex instructions say so. Written and tested (`test/render/method.test.js`); not installed.

## Amendment 2026-12-23: `gh api` for both agents, and one comment for their own acts (#757)

**Status of this amendment: ~~proposed (agent-written, awaiting the owner's ratification)~~ accepted 2026-12-23
([ratification](https://github.com/tedeuxx/mhw/pull/777#issuecomment-8010052782)).** Two things changed. Whoever
acts writes the record of the act (decision 55 of the requirements document), and `scrum-master` now acts. And in a
Claude Code cloud session every `gh issue` and `gh pr` command is refused (HTTP 403, no GraphQL), so there neither agent
could read the tracker at all.

- **Both `shell-allowlist`s gain `gh api`**, and nothing else. The commands are written in full in the `shell` skill,
  *A shell limited to a list*: six reads (Issues, one Issue, the comments, pull requests, one pull request, milestones)
  and one write, a comment. An agent fills in the repository, the number and the page, and composes nothing.
- **`scrum-master` may post** the record of its own act. **`product-lead` may post** its own copy verdict and its own
  requests; when it selects the next item it only reads.
- **The `--jq` programs are part of the commands.** Any other program stays forbidden, because one can print the process
  environment.
- **`--paginate` is not used**: in a cloud session it can stop early without an error. A page is read until one is short.

**What the list does not hold.** The rule that lets these commands run
([ADR-0048](0048-the-baseline-renders-the-gh-api-rules.md), ADR-0070) covers every method on the Issue, pull request and
milestone endpoints of a named repository, except those its denies name. So it also lets an agent edit or close an
Issue, or merge a pull request. Only the instruction keeps the two agents to these commands. The capability is the one
they already had, because nothing in Claude Code narrows an agent's shell to its list (measured above).

~~It writes nothing~~ no longer describes `scrum-master` in this record.

**Considered and not chosen.** `gh issue comment`, the first form of this amendment: it is refused in a cloud session,
which is where the agents run first.

*Evidence level:* the six reads were each run once against this repository in a cloud session on 2026-12-23, and
returned what they should. The comment command was not run by this change. Written and tested as text; not installed.

## Links

- [#437](https://github.com/tedeuxx/mhw/issues/437) and the
  [middle-path ruling](https://github.com/tedeuxx/mhw/issues/437#issuecomment-7445285588); #375 (the
  profile's creation) and #386 (an absent `tools:` key inherits everything) are Issues of the plugin
  repository the method came from (`tadeumendonca-skills`), cited as the brief cites them
- [ADR-0032](0032-this-repository-is-the-single-source-of-the-working-method.md),
  [ADR-0036](0036-kiro-shared-deny-floor-permissions-yaml.md),
  [ADR-0048](0048-the-baseline-renders-the-gh-api-rules.md)
