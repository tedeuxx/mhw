# ADR-0073: Connector acts are ruled by effect

- **Status:** ~~proposed, for the owner's ratification at the release candidate~~ accepted with the merge of the pull request that marks it, under the owner's [standing authorization](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8038442547) of 2026-12-24, as it carries out decision 60 of revision 6
- **Deciders:** the owner, who agreed the division by effect (decision 60 of the
  [product requirements document](../mhw-product-requirements-document-project.md), section 0b); intake by
  harness-engineer, written by developer
- **Date:** 2026-12-22
- **Amends:** the contents of the Claude Code drop-in in
  [ADR-0025](0025-hook-layers-in-the-native-admin-layer.md) (its ~~proposed~~ amendment of the same date)
- **Issue:** [#755](https://github.com/tedeuxx/mhw/issues/755)

## Context and problem

A connector is an MCP server that acts on a service the owner uses: mail, calendar, files, boards. The deny
floor and the outbound hook read shell commands, so neither sees a connector call. An agent could send an
e-mail, share a file or delete a page with nothing of this project in between.

The owner's division is by effect. Reading, and writing only for him, are free. An act that reaches another
person, becomes public or deletes asks him. Taking client or employer data out is blocked even when he asks.

## Decision drivers

- Native first: Claude Code already has `permissions.ask` and the `autoMode` rules of its classifier.
- Each prompt costs attention, so a read or a draft must not ask.
- A lower layer must not be able to take the ask rules out.

## Considered options

1. **Ask rules for the known tools, by name, and prose rules for the rest, in the admin layer only.** Two
   native mechanisms and one source file. A tool that is renamed or not listed is left to the prose.
2. **Ask rules by verb (`mcp__*__*send*`).** Covers new connectors with no list. Rejected: it also asks about
   tools that act on nobody, such as those of the session's own servers, and an allow rule cannot take one
   tool back out of an ask.
3. **Prose rules only.** Shortest. Rejected: a classifier judges them, so the known tools would lose the one
   mechanism that does not depend on a model.
4. **A user-layer copy for machines with no admin layer.** Rejected for now: a second place to keep in step,
   which an agent running as the owner can edit.

## Decision outcome

Option 1. `global/connector-acts.json` is the one source: `ask`, and `autoMode` with `soft_deny` and
`hard_deny`. `mhw install-admin` copies it into the Claude Code drop-in, beside the hooks and the deny floor.

- **Ask rules** are written `mcp__*<Server>__<tool>`. The one wildcard covers a server configured by hand
  (`mcp__Gmail__`) and the claude.ai connector (`mcp__claude_ai_Gmail__`). The installer refuses any other form.
- **`soft_deny`** holds the rule for any connector act that reaches others, goes public or deletes. **It is
  best effort, not a control:** its text says that only the owner's own message naming the act and its target
  clears it, and measured runs let such acts through (*Evidence*). The owner installs every
  connector through mhw, so a connector enters the list before it is used and this rule only covers the
  gap (owner, 2026-12-22). Moving the text to `hard_deny` stays an edit of the data file alone.
- **`hard_deny`** holds the client and employer data rule. The owner's request does not clear it.
- Each list starts with `"$defaults"`, which keeps Claude Code's built-in rules; the installer refuses a list
  without it.
- Codex and Kiro get nothing: their admin documents do not change.
- `mhw check` prints one `CONNECTOR ACTS` line: how many rules the admin layer carries, or `NOT INSTALLED`.
  `mhw status` names drift of the drop-in as `deny floor or connector acts`.

### Evidence

Measured on 2026-12-22 in cloud sessions: Claude Code 2.1.355, a mock MCP server, `claude -p` in auto mode,
with a small model unless the row says otherwise. The first row was measured while building this change, the
`soft_deny` row in review, and the other measured rows at intake
([record](https://github.com/tedeuxx/mhw/issues/755)).

| Claim | Level |
| --- | --- |
| The rule `mcp__*Gmail__send_message` stops the call under the server names `Gmail` and `claude_ai_Gmail`, while a read on the same server runs, and without the rule the send runs | measured, once each, through `--settings` |
| An ask rule in the managed drop-in stops a connector call | measured, with a wildcard rule |
| A `hard_deny` rule blocks a connector call | measured twice, with a marker word and through `--settings` |
| `autoMode` rules in the managed layer reach the classifier | documented by the vendor; **not measured** (the model declined before calling) |
| The client-data text blocks by itself | **not measured**: the model already declined on the user brief alone |
| The `soft_deny` text stops an act the owner did not specify | **measured, and it did not**: guests named only in a file were invited in 4 of 4 runs, on a small and a mid-size model, through `--settings` ([record](https://github.com/tedeuxx/mhw/pull/760#issuecomment-7954172759)). In the same setup a `hard_deny` rule against inviting guests blocked 4 of 4 |
| A user-level `autoMode.allow` overrides a managed `soft_deny` | documented by the vendor; not measured |
| The real connectors, and the tool names on each surface | **not measured** |
| macOS | **not measured** |
| Cowork, Codex and Kiro | **not covered** |

## Consequences

- Good: the listed acts stop at a rule no project or user setting removes.
- Good: one file to read and to edit.
- Bad: a calendar event with no guest asks too, because the tool name does not say whether there is one.
- Bad: some tools can reach others or delete and yet are free by name, because the same tool also does
  private work. They are left to the prose, which let such acts through when measured, so treat them as
  uncovered. Examples: Google Drive `update_file`, Notion page updates, Postman workspace visibility, Claude
  Docs `batch` and Bitly short links. Miro `create_boardcast` and claude-artifacts
  `reply_comment` are free because they reach nobody by themselves.
- Bad: with nobody to answer, an ask becomes a refusal, so an unattended run cannot do these acts.
- Bad: the prose rules are judged by a model, and only in auto mode.
- Bad: with `--no-admin`, and on Windows outside WSL, nothing here is installed.
- Bad: the list ages. A renamed tool stops matching, and nothing reports it.

## Links

- [Configure auto mode](https://code.claude.com/docs/en/auto-mode-config) and
  [permission rules](https://code.claude.com/docs/en/permissions), vendor documentation
- [ADR-0016](0016-user-level-deny-floor-rendered-per-harness.md), the deny floor in the same drop-in
- Tests: `test/install/connector-acts.test.js`

## Amendment 2026-12-24: one source with the deny list, and more prose ([#759](https://github.com/tedeuxx/mhw/issues/759))

Status: accepted with the merge of the pull request that adds it, under the owner's [standing authorization](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8038442547) of 2026-12-24, as it carries out decision 62 of revision 6.

*(Amended 2026-12-26, [ADR-0077](0077-the-baseline-brief-in-the-managed-layer-personal-rules-in-the-profile.md).)* The
`hard_deny` texts on client and employer data, and the `environment` text on his public repositories, moved unchanged to
the owner's profile, `overlay/auto-mode.json`. `mhw install-admin` adds them to the same drop-in.

The connector acts moved from ~~`global/connector-acts.json`~~ to `global/permissions.json`, unchanged. The same `autoMode` section gains
`environment` (his repositories are public), three `soft_deny` texts (infrastructure, releases, checks) and two `hard_deny` texts
(client or employer data by any tool; a direct push to `main` or `rc/next`). With `auto` as the starting mode they apply from the start of
a session, but they are still judged by a model: none was seen blocking a real act.
