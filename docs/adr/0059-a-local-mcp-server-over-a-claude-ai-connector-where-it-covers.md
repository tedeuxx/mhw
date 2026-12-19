# ADR-0059: A local MCP server over a claude.ai connector, where the server covers the capability

- **Status:** ~~proposed~~ accepted (ratified by the owner on 2026-12-19, [«sim, ratifico a ADR-0059»](https://github.com/tedeuxx/mhw/issues/692#issuecomment-7870217665)). The decision is the owner's
  ([#627, 2026-12-05](https://github.com/tedeuxx/mhw/issues/627#issuecomment-7436185646)); ~~this record of
  it waits for his ratification~~ he ratified this record.
- **Deciders:** the owner, answering the intake question on #627 with *"Local onde cobre"* ("Local where
  it covers"), under the rule he ratified on
  [#625](https://github.com/tedeuxx/mhw/issues/625#issuecomment-7436147965) the same day; written by the
  developer lane for #627
- **Date:** 2026-12-08
- **Issues:** [#627](https://github.com/tedeuxx/mhw/issues/627) (One tool per capability 3/4), part of
  [#597](https://github.com/tedeuxx/mhw/issues/597)
- **Amends:** [ADR-0041](0041-mcp-active-set-native-switch-off-per-harness.md) (the active-set check names
  each connector declared off).

## Context and problem

The owner ratified *one tool per capability* on #625: each capability uses the tool that works the same
in Claude Code, Codex and Kiro, local and cloud; a claude.ai connector only where nothing else does. #597
listed two overlaps this record settles, read from the installed Claude Code and Codex configurations and
from the connectors visible in a session (2026-11-23): Spotify, and a *Google* row.

#627 asked for a record that amends the one from One-tool-per-capability 1/4. ~~**That record is not
written yet**: #625 is open and no ADR on `rc/next` holds the rule. So this is its own record, as
[ADR-0058](0058-chrome-devtools-is-the-one-browser-tool.md) is for 2/4, and it cites the owner's ratifying
comment directly. When 1/4's record lands, it can point here.~~ *Struck 2026-12-09
([#625](https://github.com/tedeuxx/mhw/issues/625)): 1/4's record is now
[ADR-0060](0060-one-tool-per-capability-github-through-gh-only.md), which holds the rule and its
criterion. This record applies it to the claude.ai connectors, and "the rule of #625" below means
ADR-0060's rule. It stays its own record, as ADR-0058 does for 2/4.*

The two kinds of tool reach differently. A claude.ai connector reaches Claude Code only (ADR-0041:
Claude Code fetches the connectors itself; the Claude desktop app and claude.ai hold them at account
level). A local MCP server, rendered from the owner's local definition (ADR-0017), can reach the three
agent harnesses.

## Decision drivers

- The rule of #625, and the owner's answer on #627: local servers stay where they run the same in the
  three agent harnesses; a claude.ai connector is switched off only for a capability a local server
  covers. Drive, Gmail and Calendar keep their connectors.
- Capabilities, not product names: *Google* is several capabilities.
- Native mechanisms first: the switch is ADR-0041's `deniedMcpServers` entry, already built.
- No server name of the owner's in a tracked file: the active set lives in his untracked overlay
  (ADR-0041). This record names capabilities and public vendor products only.

## The capabilities, one by one

"Measured" below means the presence was read from installed files by #597 on 2026-11-23 (Claude Code and
Codex; Kiro was not read), or seen as a connected connector in a session on 2026-12-08. "Documented"
means the claim rests on a vendor's text, not on a call through both tools.

| Capability | Tools that cover it on this workstation | Overlap | Evidence | Outcome |
| --- | --- | --- | --- | --- |
| Music | a local Spotify MCP server (Claude Code, Codex); the claude.ai Spotify connector (Claude Code) | **yes** | presence measured (#597); that both cover the same capability is #597's reading, not compared call by call | the local server stays; the connector is declared `off` |
| Maps | a local Google Maps MCP server (Claude Code, Codex) | no | presence measured (#597); no claude.ai maps connector was found | the local server stays |
| Spreadsheets | a local Google Sheets MCP server (Codex only); the claude.ai Google Drive connector reads a spreadsheet as a file | partial: reading a spreadsheet's content | presence measured (#597); the Drive connector's reach: a reading of the connector's own server instructions in a session on 2026-12-08, not a call through it | the local server stays for spreadsheets; the Drive connector stays for files, by the owner's answer |
| Files | the claude.ai Google Drive connector | no | measured (connected in a session, 2026-12-08) | stays |
| Mail | the claude.ai Gmail connector | no | measured (connected in a session, 2026-12-08) | stays |
| Calendar | the claude.ai Google Calendar connector | no | measured (connected in a session, 2026-12-08) | stays |

The Drive connector's instructions also name separate Google Docs, Sheets and Slides connectors. #597 did
not find a Sheets connector on this workstation, so nothing here acts on one. If the owner connects one
while a local spreadsheet server covers spreadsheets, this rule declares it `off` too.

## Considered options

1. **A local server where it covers the capability; a connector off only there (chosen by the owner).**
   One tool per capability, reaching the three agent harnesses. Trade-off: the local servers need the
   owner's own credentials in his Keychain or environment (ADR-0017) and their parity in Kiro is not yet
   measured; a connector needs only his claude.ai sign-in.
2. **The connectors everywhere a connector exists; the local servers off.** Rejected: a connector reaches
   Claude Code only, so Codex and Kiro lose the capability, and the rule of #625 asks for the same tool
   in the three.
3. **Keep both and report the overlap.** Rejected by the rule: it leaves two tools on for one capability.

## Decision outcome

**Chosen: option 1.** Nothing new switches a connector off: ADR-0041 already turns a connector declared
`off` into a `{ "serverName": "claude.ai <Name>" }` entry in `deniedMcpServers` (`~/.claude/settings.json`),
under a declared active set. What this record adds:

- **The rule, applied per capability**: the table above.
- **The check names each connector declared off, and whether its deny entry is written.** Under a
  declared set with a connector declared `off`, `mhw mcp render --active` prints one `NOTE` line on
  Claude Code naming each connector declared off, with its evidence level. In `--mode=check` and
  `--mode=dry-run` the state is read from `~/.claude/settings.json`: `off, by a deniedMcpServers entry`
  when the entry is there, `on, install denies it` when it is not. In `--mode=install` it reads `off`,
  which is the entry install is writing, not a read-back. Whether a connector of that name exists in
  his claude.ai account is not read: a wrong name is reported `off` all the same and denies nothing.
  Before, the check only counted the entries mhw had written (`OK … (N turned off by mhw)`). Before
  install, the connector is also in the `DRIFT` line, which `mhw status` shows; `mhw status` shows no
  `NOTE` line.

### What the owner does on his machine

The active set and the local definition are his untracked overlay; mhw does not edit them. The acts,
named on the verdict's `owner-check:` line:

1. In the local MCP definition, declare the Spotify connector `off` under `active_set.connectors`, by the
   display name claude.ai shows. That name is not confirmed: the record cannot read it, and no Spotify
   connector was visible in a session on 2026-12-08. A wrong name denies nothing and the check still
   reports it `off`.
   Declare Google Drive, Gmail and Google Calendar `on`, or leave them out: a connector the overlay does
   not name is not acted on.
2. Keep the local Spotify, Google Maps and Google Sheets servers as set members with no `surfaces`, or
   with `codex`, `claude-code` and `kiro` in them. Under a declared set, validation refuses a member that
   leaves out one of the three (ADR-0041, parity). A server that is not a set member is turned off.
3. Run `mhw install` in a fresh session (ADR-0022), then `mhw mcp render --active --mode=check`: it must
   print the `NOTE` line with the Spotify connector `off, by a deniedMcpServers entry`, and no `ABSENT`
   line for the three servers.
4. In a fresh session of each agent harness, one read-only call per kept server (a search on the music
   server, a geocode on the maps server, a read of a spreadsheet he owns). An agent harness where one
   cannot run is named on the Issue.
5. In a fresh Claude Code session, `/mcp` lists no `claude.ai Spotify` server and none of its tools is
   available. This is the only step that proves the connector is off; the check in step 3 proves only
   that the deny entry is written.

## Consequences

### Good

- One tool per capability for music; maps and spreadsheets reach Codex and Kiro as well as Claude Code
  once their parity is in place.
- The check names each connector declared off and whether its deny entry is written, so the owner
  reads a name, not a count. It does not prove the connector exists or is stopped; step 5 does.

### Bad, and the limits

- **The Claude desktop app and claude.ai keep the connector.** Connectors are account-level; ADR-0041
  only reports the desktop app. Switching the Spotify connector off everywhere means disconnecting it in
  the claude.ai settings, which also removes it from Claude Code; that is the owner's call, not this
  record's.
- **The deny follows the display name.** If claude.ai renames the connector, the entry stops matching
  and nothing reports it (ADR-0041).
- **Kiro is not measured.** #597 did not read Kiro's set (One-tool-per-capability 4/4 does). Whether the
  three servers start and answer in Kiro is the canary in step 4, not run here. *Appended 2026-12-09
  ([#628](https://github.com/tedeuxx/mhw/issues/628)): 4/4 read Kiro's configuration file, not a running
  session. It names an enabled music server and an enabled maps server, and no spreadsheet server
  ([ADR-0041](0041-mcp-active-set-native-switch-off-per-harness.md), amendment of 2026-12-09). Whether
  they start and answer is still the canary in step 4.*
- **The local servers carry their own credentials.** A token for each lives in his Keychain or
  environment (ADR-0017); the record names none.
- **Opt-in, as ADR-0041.** Without a declared active set, nothing is switched off.
- **macOS and Linux only**, as ADR-0041.

### Evidence

| Claim | Level |
| --- | --- |
| The capability table | presence measured by #597 (2026-11-23) and in a session (2026-12-08); same-capability pairings read, not compared call by call |
| A connector declared `off` becomes a `deniedMcpServers` entry; the check names it, `on, install denies it` before install and `off, by a deniedMcpServers entry` after; uninstall prints no such line | written and tested in throwaway homes (`test/mcp/active.test.js`); the line is declared in the S13 and S14 parity goldens' `expected-differences.json` |
| The deny stops the connector in Claude Code | documented (settings reference; managed MCP page, `claude.ai Slack` example); not probed in a signed-in session |
| The overlay acts, installed, loaded or enforced on the reference machine | **not**: his acts, in a fresh session |

## Links

- Issues [#627](https://github.com/tedeuxx/mhw/issues/627), [#625](https://github.com/tedeuxx/mhw/issues/625),
  [#597](https://github.com/tedeuxx/mhw/issues/597), [#626](https://github.com/tedeuxx/mhw/issues/626).
- [ADR-0017](0017-single-source-mcp-with-secret-indirection.md),
  [ADR-0041](0041-mcp-active-set-native-switch-off-per-harness.md),
  [ADR-0058](0058-chrome-devtools-is-the-one-browser-tool.md),
  [ADR-0060](0060-one-tool-per-capability-github-through-gh-only.md) (the rule, added 2026-12-09),
  [ADR-0022](0022-restart-after-active-customization-changes.md) (fresh session).
- `src/commands/mcp-active.js` (`Run.claude`, the connector `NOTE` line), `test/mcp/active.test.js`.
