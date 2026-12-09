# ADR-0060: One tool per capability; GitHub only through `gh`

- **Status:** proposed. The rule is the owner's decision
  ([#625, 2026-12-05](https://github.com/tedeuxx/mhw/issues/625#issuecomment-7436147965)); this record of
  it waits for his ratification.
- **Deciders:** the owner, answering the intake question on #625 with *"Ratificar, gh só"* ("Ratify, gh
  only"); written by the developer lane for #625
- **Date:** 2026-12-09
- **Issues:** [#625](https://github.com/tedeuxx/mhw/issues/625) (One tool per capability 1/4), part of
  [#597](https://github.com/tedeuxx/mhw/issues/597)
- **Applied by:** [ADR-0058](0058-chrome-devtools-is-the-one-browser-tool.md) (2/4, the browser) and
  [ADR-0059](0059-a-local-mcp-server-over-a-claude-ai-connector-where-it-covers.md) (3/4, a local server
  over a claude.ai connector). Both were written before this record and cited the ratifying comment
  directly; they now point here.

## Context and problem

The owner's ask on #597 (2026-11-23, translated): *"ideally we should have only one tool to talk to GitHub
in our harness project, the most complete among them"*, taking into account *"the supported environments
(cloud and local) and interoperability between harnesses (Kiro, Claude Code and Codex)"*, and *"evaluate
whether the same overlap case happens with other tools."*

#597 found GitHub reachable two ways on this workstation:

- **`gh`**, the GitHub CLI. It is a prerequisite of every install (`global/prerequisites.json`, item
  `github`). It covers the whole REST and GraphQL API through `gh api`, and it is a shell command, so each
  agent harness's native permission layer sees it: the deny floor (ADR-0016) and the `gh api` rule set
  (`global/gh-api.conf`, [ADR-0048](0048-the-baseline-renders-the-gh-api-rules.md)) are
  written on its prefixes.
- **A GitHub MCP server.** #597 read one, on 2026-11-23, in the installed Claude Code and Codex
  configurations. It covers a curated subset of the API (no milestone tools in the session #597 looked
  at). It needs one configuration per agent harness and per environment, and user MCP configuration does
  not reach Claude Code cloud sessions (#597). A tool call to it is not a shell command, so the prefix
  rules above do not see it.

The owner ratified the general rule and its first application on #625. This record holds both.

## The rule

**One tool per capability.** Each capability (talking to GitHub, a browser, music, maps and so on) uses
one tool: the one that works the same in Claude Code, Codex and Kiro, and in both environments, local and
cloud. **A claude.ai account connector is kept only where no equivalent works in all three**, because a
connector reaches Claude Code only (ADR-0041).

The criterion is that sameness, not which tool is more capable in one agent harness. Where two tools
serve one capability, the one that fails the criterion leaves the active set
([ADR-0041](0041-mcp-active-set-native-switch-off-per-harness.md)), which switches it off natively in
each agent harness. This record changes the set, not that mechanism.

## Decision drivers

- The owner's ask on #597 and his ruling on #625.
- Native mechanisms first: the switch-off is ADR-0041's, already built.
- A control must see the act it governs. The deny floor and the `gh api` rule set read command prefixes,
  so a GitHub write through an MCP tool call is outside both.
- No server name of the owner's in a tracked file: the active set lives in his untracked overlay
  (ADR-0041).

## Considered options (the GitHub case)

1. **GitHub only through `gh`; the GitHub MCP server leaves the active set (chosen by the owner).** One
   tool, already a prerequisite, the same in the three agent harnesses, in CI and in a cloud VM, and seen
   by the permission rules already written. Trade-off: an agent writes `gh api` calls by hand where the
   MCP server offered named, typed tools, and the structured output those tools return is given up.
2. **Keep the MCP server for the operations it curates; `gh` for the rest.** The strongest rejected
   option: named tools for issues and pull requests are easier for a model to call well. Rejected: it
   keeps two tools for one capability, the MCP route needs its own configuration in each agent harness
   and in each cloud environment, and its writes bypass the prefix rules (the evaluation's hypothesis 1,
   below), which would remove a control silently.
3. **The GitHub MCP server only.** Rejected: its subset has no milestone tools (#597), and the method's
   rites read and write milestones (ADR-0048); it does not reach a Claude Code cloud session from user
   configuration.

## Decision outcome

**Chosen: option 1.**

- **The method names `gh` as the GitHub tool.** No method file or document tells an agent to use a
  GitHub MCP server. The one live instruction that offered it, the CLI native baseline document's
  section 5, row `milestone` (*"`gh api` or the GitHub MCP"*), is struck in place to `gh api` only.
- **The evaluation's hypothesis 1 is closed.** `docs/script-deprecation-evaluation.md` asked whether
  moving milestone writes to a GitHub MCP server would put them where the floor does not see them. This
  record does not take that route, so the question no longer decides anything: milestones go through
  `gh api` under ADR-0048's rule set.
- **The server leaves the owner's active set. That is his act, never a tracked change.** The set lives in
  his untracked overlay (ADR-0041). He removes the GitHub server from his local MCP definition and runs
  `mhw install` in a fresh session (ADR-0022). Under a declared `active_set`, install then turns it off
  in each agent harness by the vendor's own key (ADR-0041): a `deniedMcpServers` entry in Claude Code,
  `enabled = false` in Codex, `"disabled": true` in Kiro. `mhw mcp render --check` confirms it.
- **`gh` reaches every environment the rule names.** Locally it is a prerequisite. In a Claude Code cloud
  environment, the setup script must install and authenticate it; that is #581's to build and to verify
  in its canary. This record states the dependency and verifies nothing in the cloud.

## Consequences

### Good

- One GitHub tool in the three agent harnesses, local and cloud, through a CLI every install already
  requires.
- Every GitHub act is a shell command the native permission layer sees, so the deny floor and the
  `gh api` rule set cover all of it.
- One rule for the next overlap, instead of a new argument each time. 2/4 and 3/4 applied it to the
  browser and to the claude.ai connectors.

### Bad, and the limits

- **Nothing here switches the server off.** Until the owner edits his overlay and runs `mhw install`,
  every GitHub MCP server he configured stays on. Read 2026-12-09 for #628: the Kiro file
  `~/.kiro/settings/mcp.json` on the reference machine names an enabled GitHub server (config read, not a
  running session); and a GitHub MCP server's instructions were loaded in a Claude Code session the same
  day.
- **Opt-in, as ADR-0041.** Without a declared `active_set`, nothing is switched off.
- **A claude.ai GitHub connector was not looked for.** If the owner connects one, this rule declares it
  `off` in his overlay, as ADR-0059 does for any connector a tool that works in all three agent harnesses
  covers.
- **The cloud half is unverified.** Whether `gh` is installed and authenticated in a Claude Code cloud
  environment is #581's canary.
- **Nothing enforces the rule itself.** A new MCP server that overlaps a capability is not refused by any
  layer; the rule is an instruction applied at intake and review.

### Evidence

| Claim | Level |
| --- | --- |
| The rule and its GitHub application are the owner's | his comment on #625, cited above |
| No method file or document tells an agent to use the GitHub MCP | written: the published command in #625's pull request, calibrated against the struck row at the base |
| The GitHub MCP server off in each agent harness on the reference machine | **not**: his overlay edit, `mhw install` and `mhw mcp render --check`, in a fresh session |
| `gh` in a Claude Code cloud environment | **not**: #581 |

## Links

- Issues [#625](https://github.com/tedeuxx/mhw/issues/625), [#597](https://github.com/tedeuxx/mhw/issues/597),
  [#626](https://github.com/tedeuxx/mhw/issues/626), [#627](https://github.com/tedeuxx/mhw/issues/627),
  [#628](https://github.com/tedeuxx/mhw/issues/628) (4/4, the baseline set),
  [#593](https://github.com/tedeuxx/mhw/issues/593), [#581](https://github.com/tedeuxx/mhw/issues/581).
- [ADR-0016](0016-user-level-deny-floor-rendered-per-harness.md),
  [ADR-0022](0022-restart-after-active-customization-changes.md),
  [ADR-0041](0041-mcp-active-set-native-switch-off-per-harness.md),
  [ADR-0048](0048-the-baseline-renders-the-gh-api-rules.md),
  [ADR-0058](0058-chrome-devtools-is-the-one-browser-tool.md),
  [ADR-0059](0059-a-local-mcp-server-over-a-claude-ai-connector-where-it-covers.md).
- [CLI native baseline document](../mhw-product-requirements-document-cli-native-baseline.md), section 5;
  [script deprecation evaluation](../script-deprecation-evaluation.md), hypothesis 1.
