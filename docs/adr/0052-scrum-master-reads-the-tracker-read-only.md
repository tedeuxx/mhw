# ADR-0052: `scrum-master` reads the tracker itself, read-only

- **Status:** proposed
- **Deciders:** the owner (the grant: *read-only*, PRD section 3.1, confirmed at the 2026-11-22 backlog
  grooming); written by the developer lane for [#437](https://github.com/tedeuxx/mhw/issues/437)
- **Date:** 2026-12-05
- **Amends:** [ADR-0032](0032-this-repository-is-the-single-source-of-the-working-method.md) (its
  statement that `scrum-master` is the one agent granted no writing tool, and so the one Codex agent
  rendered with a read-only sandbox)
- **Requirements:** [`docs/mhw-product-requirements-document-blueprint-import-concepts.md`](../mhw-product-requirements-document-blueprint-import-concepts.md),
  section 3.1

## Context and problem

`scrum-master` was the method's only agent with `tools: []`. It ranked a pool it could not query, so
the main session assembled that pool by hand and passed it in. An item left out of the hand-made list
dropped out of the selection, and nothing showed it: the record ranked what it was shown and said so in
*What I could not see*, which nobody compared to the tracker.

The empty grant was also what made the profile safe to add (#375): a profile holding no tool cannot
widen what the roster can write. Giving it any tool reopens that argument.

## Decision drivers

- The selection's input should come from the tracker, not from the context whose bias the profile
  exists to displace.
- The owner's ruling is *read-only*: Issues, pull requests and branches, and no write.
- One source renders to three agent harnesses (ADR-0032), each with its own tool vocabulary.
- Report the limit at its real evidence level.

## Considered options

1. **Grant `Read, Grep, Glob, Bash` and state the read-only list in the brief (chosen).** The profile
   runs `gh issue list|view`, `gh pr list|view|checks|diff`, `gh api` GET calls on milestones (no method
   or field flag), and `git` reads (`ls-remote`, `branch -r`, `log`, `show`, `diff`), and reads files in
   the checkout. It writes nothing. *Trade-off:* `Bash` is granted whole, so every write `gh` can make is
   mechanically reachable. The read-only limit is an instruction.
2. **A read-only subset of a GitHub MCP server's tools, narrowed per agent.** Claude Code and Kiro
   narrow an MCP grant natively (`disallowed-tools`, `excludedTools`), so the limit would be held by the
   tool list rather than by an instruction. *Rejected:* it makes the method depend on an MCP server the
   method does not install or declare in its active set, the server's tool names live in the owner's
   untracked overlay (ADR-0017), and Codex renders no per-agent MCP narrowing (ADR-0032), so on one of
   the three agent harnesses it would be an instruction anyway. It is the stronger option if a GitHub
   MCP server is ever declared in the method.
3. **A pattern-scoped grant such as `Bash(gh issue list:*)`.** *Rejected:* the renderer refuses a tool
   name with parentheses, Kiro's `shell` tag and Codex's instruction-only list have no equivalent, and
   it was not measured on Claude Code agent frontmatter.
4. **Keep `tools: []` and the hand-assembled pool.** *Rejected:* it keeps the silent omission the PRD
   names as the problem.

## Decision outcome

Option 1. `method/agents/scrum-master.md` declares `tools: "Read, Grep, Glob, Bash"` and preloads
`shell`. Its brief lists the reads it may run and the writes it never runs. The `orchestration` skill's
loop-mode contract adds rule 8: the main session dispatches `scrum-master` with the repositories to read,
the mode record's path, the iteration title and the question, never with a hand-made list.
`/sprint-planning` keeps its step-1 assembly as its own record, and a difference between that and the
pool the profile read is a process finding.

**The four-reason test, re-run as the brief requires.** Reason 2 (a fresh context is wanted) still holds
and is unchanged. What changed is the capability argument the owner overrode in #375: the profile can
now mechanically reach every write any `Bash`-holding persona reaches. The owner priced that against
the hand-assembled pool and ruled *read-only*.

**Evidence level: written and tested.** The test is a render test of the source (the grant, the absent
`Write` and `Edit`, the read-only list in the brief, the orchestration rule). Nothing here is installed,
loaded or enforced. What still stands mechanically is what stands for every agent: the workstation deny
floor and, where installed, the baseline's `gh api` write rules (ADR-0048). In Kiro every shell call
prompts, because nothing is auto-approved there.

## Consequences

- Good: the pool is read where it lives; a record names the queries it ran, so a truncation can be
  checked.
- Good: the record's *What I could not see* section now bounds a read the profile made, not a list it
  was handed.
- Bad: `scrum-master` can mechanically create, edit, label and close Issues, assign milestones and
  comment. Only its brief says it does not. `/sprint-planning` and `agents-configuration` used its empty
  grant as the reason a planning dispatch could not leak placement; that reason is gone and both now say
  so.
- Bad: on Codex the agent loses the read-only sandbox it ran in while it held no tool, because a shell
  that reaches the tracker needs network and that sandbox has none. No agent is rendered with that
  sandbox now.
- Bad: the profile's reads leave no trace in the tracker, so nothing observes that it read rather than
  was handed a pool.

## Links

- [#437](https://github.com/tedeuxx/mhw/issues/437); #375 (the profile's creation) and #386 (an absent
  `tools:` key inherits everything) are Issues of the plugin repository the method came from
  (`tadeumendonca-skills`), cited as the brief cites them
- [ADR-0032](0032-this-repository-is-the-single-source-of-the-working-method.md),
  [ADR-0048](0048-the-baseline-renders-the-gh-api-rules.md)
