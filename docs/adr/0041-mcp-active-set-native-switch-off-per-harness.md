# ADR-0041: The MCP active set, turned off natively in each agent harness outside it

- **Status:** ~~proposed~~ accepted (2026-11-17, the owner's ratification recorded on [Issue #24](https://github.com/tedeuxx/mhw/issues/24#issuecomment-6962031588); see the amendment "2026-11-17: accepted" below). The owner took the five decisions it rests on in his interview of 2026-10-24
  ([Issue #219](https://github.com/tedeuxx/mhw/issues/219)); ~~the mechanism below, its opt-in key and its
  limits wait for his ratification~~ the mechanism below, its opt-in key and its limits are ratified. ~~The 2027-01-02 amendment is proposed.~~
  The owner accepted the 2027-01-02 amendment on 2027-01-02 ([the record of his choice](https://github.com/tedeuxx/phw/issues/946#issuecomment-8309880006)).
- **Date:** 2026-10-24
- **Deciders:** the owner (decisions 1 to 5); written by the implementing agent
- **Issues:** [#219](https://github.com/tedeuxx/mhw/issues/219)
- **Amends:** [ADR-0017](0017-single-source-mcp-with-secret-indirection.md), whose local definition now
  also names the active set, and whose renderer gains a mode for it.

## Context and problem

Each agent harness starts the MCP servers it finds in its own files: servers the owner added by hand,
servers a plugin brings, servers a claude.ai account syncs into Claude Code, and the claude.ai
connectors Claude Code fetches itself. Nothing on the workstation says which of them are wanted, so a
server the owner never chose runs with his credentials and his data in reach, and a server he does
want is on in one agent harness and missing in another.

The owner settled the policy in five decisions on Issue #219 (2026-10-24):

1. **Parity.** Every server in the active set is on in all three agent harnesses: Claude Code, Codex
   and Kiro.
2. **Exempt.** A server an agent harness app writes for its own built-in browser or computer use is
   never turned on, never turned off and never counted as drift.
3. The cloud API server [ADR-0035](0035-workstation-blueprint-reconciliation.md) decision 2 retired
   stays outside the set; its entry left in the Claude desktop configuration is drift.
4. No server a synced vendor plugin adds, and no claude.ai connector he never authenticated, is in the
   set. The set is the one derived from his current configuration, plus the connectors he connected.
5. **Native switch-off.** `mhw install` turns off each server outside the set through each agent
   harness's own mechanism, and uninstall reverses it. He chose this over report-only and over a
   managed allowlist.

This adds a control and changes how each agent harness is configured, so a record is owed
([ADR-0001](0001-record-decisions-as-madr.md)).

## Decision drivers

- No server name, URL, command or credential of the owner's enters this repository: the set lives in
  the untracked local overlay ([ADR-0017](0017-single-source-mcp-with-secret-indirection.md)), the tests
  use synthetic names, and the output carries names and counts, never a value.
- Native mechanisms first: each switch is the vendor's own documented key, never a hook.
- Never weaken and never lose: only what mhw turned off is turned back on, a server the owner turned
  off himself stays off, and every write keeps a backup.
- A set nobody declared must turn nothing off: an empty or missing set is not a set of zero servers.
- Report each switch at its real evidence level.

## Considered options

1. **A declared set in the local definition, and each agent harness's own per-server switch (chosen).**
   The servers of the local definition are the set once the definition carries an `active_set` key.
   Trade-off: four mechanisms, three files written that mhw did not write before
   (`config.toml` tables outside the managed block, `~/.claude/settings.json`, `~/.kiro/settings/mcp.json`
   entries outside the managed names), and a snapshot that ages until the next install.
2. **Report only.** `mhw status` names the servers outside the set; the owner turns them off.
   Rejected by the owner (decision 5): it leaves the servers running.
3. **A managed allowlist.** Claude Code's `allowedMcpServers` (or a `managed-mcp.json`) in the admin
   layer would admit only the set. Rejected by the owner (decision 5). It also has no Codex or Kiro
   counterpart, and in Claude Code an allowlist blocks every server added later, including one he
   wants, until the list is edited as root.
4. **Remove the servers from the files.** Rejected: a removed entry is gone with its configuration, a
   plugin or a sync writes it back, and uninstall cannot restore it without keeping copies of entries
   that may carry credentials.
5. **Match a plugin server in Claude Code by its `plugin:<plugin>:<server>` label (`serverName`).**
   Rejected: the settings reference documents `serverName` as the user-assigned label and the claude.ai
   display name; a match on the plugin label is not documented. The plugin's own URL (`serverUrl`) or
   command (`serverCommand`) is, so those are used. *(2027-01-02, accepted: a plugin server is matched by its
   label after all; see the amendment of that date.)*
6. **Read the connected claude.ai connectors from a local cache.** Rejected: connectors are
   account-level ([ADR-0017](0017-single-source-mcp-with-secret-indirection.md), *Remote connectors*);
   no documented local file lists them. They are declared in the overlay instead (below).

## Decision outcome

**Chosen: option 1.** `mcp_render.py --active --mode=install|check|dry-run|uninstall`, in
`global/mcp/mcp_active.py`, run by `global/install.sh` on every `mhw install`, check and uninstall,
after the policy servers ([ADR-0038](0038-chrome-devtools-mcp-at-user-scope-bounded-by-origin.md)).

### The set is declared, and parity is the default

The set is the `servers` of the local definition, `active_set` opts in, and the owner writes it:

```json
{ "version": 1,
  "servers": { "<name>": { "command": "…" } },
  "active_set": { "connectors": { "<claude.ai display name>": "on", "<another>": "off" } } }
```

- **Opt-in.** With no definition, or a definition without `active_set`, ~~nothing is turned off~~ only `claude-in-chrome` is turned off (2026-12-24), and
  what an earlier install turned off is turned back on. So an install on a machine that renders a
  definition for [ADR-0017](0017-single-source-mcp-with-secret-indirection.md) alone keeps every other
  server running, as before.
- **Parity is the default, and enforced under a set.** A server with no `surfaces` already renders to
  every surface (unchanged), which covers the three agent harnesses. Once `active_set` is declared, a
  server whose `surfaces` leaves out `codex`, `claude-code` or `kiro` is refused at validation: decision
  1 does not admit a per-harness list. The alternative, making parity an explicit flag, was not taken:
  a default that already meets the decision needs no second switch.
- **The policy servers** ([ADR-0038](0038-chrome-devtools-mcp-at-user-scope-bounded-by-origin.md)) are
  never treated as outside the set on the surfaces they name, ~~and they are not part of parity:~~ and a
  policy server the local definition does not name is not part of parity: they are tracked, not the owner's, and ~~`chrome-devtools` is Claude Code only by that record~~
  `chrome-devtools` is on Claude Code, Codex and Kiro by that record since ADR-0058. *Amended 2026-10-26:* a policy server the local definition also
  names is a set member, extended to the other surfaces by the local copy, and the policy's surfaces
  count towards its parity (amendment below).
- **claude.ai connectors** are declared by display name, `on` (in the set) or `off` (denied). A
  connector the overlay does not name is not acted on: nothing local can list it.

### Per agent harness

| Agent harness | Outside the set | The switch | Evidence |
| --- | --- | --- | --- |
| **Codex** | a `[mcp_servers.<name>]` table in `config.toml`, outside the renderer's managed block | `enabled = false` written on the table, carrying a `managed-by` comment; an `enabled = true` line is replaced and recorded. Every edit is proved with `tomllib` before writing. A server not written as its own table (an inline table under `[mcp_servers]`) is refused, exit 3, and the other agent harnesses still apply | documented (config reference: *"Disable an MCP server without removing its configuration"*); **probed**: codex-cli 0.163.0 lists the server `enabled: false` (`codex mcp list --json`, a throwaway `CODEX_HOME`, in the suite wherever `codex` is on `PATH`). Not measured: a signed-in session not starting it |
| **Claude Code** | a server in `~/.claude.json` (user scope); a server a plugin provides, read from each installed plugin's `.mcp.json` or inline `plugin.json` (`installed_plugins.json`) and from `~/.claude/plugins/synced/*/*/.mcp.json`; a connector declared `off` | an entry appended to `deniedMcpServers` in `~/.claude/settings.json`: `serverName` for a user-scope server and for `claude.ai <Name>`; ~~`serverUrl` (exact) or `serverCommand` for a plugin server. A plugin server whose URL or command carries `${…}`, a `*` or a credential-looking value is never copied into the settings; it is reported. **A plugin entry that would also match a server kept on** (a set member as configured or as rendered, the policy server, an exempt one: the same command, or a URL on the same host) is never written, because Claude Code refuses a matching server *wherever it's defined*; it is reported.~~ `serverName: plugin:<plugin>:<server>` for a plugin server (2027-01-02, accepted). A set member that an entry mhw did not write blocks is named (`ABSENT`). The owner's own entries are kept, and so is the key itself: an owner's `[]` stays as written, and a list mhw emptied is left as `[]`, which blocks nothing (the meaning is restored, not the absence of the key) | documented (settings reference: *"Claude Code refuses to load a matching server wherever it's defined, including plugin servers, … and the claude.ai connectors it fetches itself"*, *"Scope: Any file"*; managed MCP page: *`{ "serverName": "claude.ai Slack" }` blocks the Slack connector*). Not probed: `claude mcp` is in the owner's deny list and a headless session needs a login. *(2027-01-02, accepted: this cell is about the user-scope and connector names. That a deny by name applies to a plugin server is not documented; it was probed on 2027-01-02, see the amendment of that date.)* |
| **Kiro** IDE and CLI | a server in `~/.kiro/settings/mcp.json` | `"disabled": true` on the entry; a `"disabled": false` is recorded and restored | documented ([Kiro MCP configuration](https://kiro.dev/docs/mcp/configuration/): *"disabled — Whether the server is disabled (default: false)"*). Not probed: kiro-cli 2.34.0 refuses `mcp list` in a throwaway HOME without a login |
| **Claude desktop app** | a server in `claude_desktop_config.json` | **none: report only.** The file has no per-server switch, and its connectors are account-level | stated limit |

**Exempt (decision 2):** `node_repl` (the Codex app's own REPL server, named on the Issue) ~~and
`claude-in-chrome` (Claude Code's built-in Chrome server, named in the settings reference)~~. Matched by
name on every agent harness, so a server of the owner's under ~~one of these names~~ that name is exempt
too. *(Amended 2026-12-08, ADR-0058: the exemption of the browser and computer-use servers is
withdrawn; see the amendment of that date.)*

**Every write** keeps the previous file as `<config>.pmhwc-mcp-active-backup` (0600) and prints the
names it turned off or back on. What was changed is recorded in the manifest (`mcp-managed.json`,
`"active"`): the Codex line an `enabled` key held, the Kiro `disabled` value, the Claude Code entries
mhw added. Install turns back on a server that joined the set; uninstall turns back on all of them, so
the Codex file comes back byte for byte (tested). A server the owner turned off himself is neither
recorded nor turned back on.

### `mhw status`

`install.sh --check` prints one line per agent harness, tagged `(MCP active set)`, and `mhw status`
shows them under `mcp active set`: every server on outside the set (`DRIFT`, counted as a target
`mhw install` fixes), every set member not configured or turned off by hand on an agent harness
(`ABSENT`), and what has no switch (`REPORT`: the desktop app~~, and a plugin server with no documented
match~~; struck 2027-01-02, accepted). Names and counts only. An agent harness that is installed but was not read (Codex without
Python 3.11+; `/usr/bin/python3` on the reference macOS is 3.9.6, measured 2026-10-24) makes the line say
`not read for codex`, so it never reads clean.

**`owner_act_refusal` is not applied**, as for `--policy`. The renderer's default mode refuses, inside an
agent session, to write outside a throwaway HOME, because it is run standalone. `--active` runs as one
step of `install.sh`, whose other steps (the brief, the deny floor, the models, the policy servers) carry
no such guard; guarding this step alone would leave an agent-run install half applied rather than
refused. So nothing mechanical stops an agent session from running it against the real HOME: that an
install is the owner's act, from his own terminal, is an instruction, as for every other install step.

## Consequences

### Good

- A server the owner did not choose stops loading in the three agent harnesses, through switches the
  vendors document, and the same command reverses it.
- Drift is visible: a server a plugin or a sync adds after install shows in `mhw status` until the next
  install turns it off.
- Nothing changes for a machine that declares no set.

### Bad, and the limits

- ~~**Connection is not checked (follow-up, Issue #219 stays open for it).** The Issue's done-when asks
  `mhw status` to name any server in the set that fails to connect. This slice does not build it:
  status names what is configured, missing or blocked, never whether a server starts or answers.~~
  *Struck 2026-10-24: built, opt-in; see the amendment below.* The default `mhw status` still never
  starts a server.
- ~~**A plugin server that collides with a kept server stays on.** When its command, or its URL's host,
  equals a kept server's, a deny would block both, so none is written and the server is reported. The
  host test is deliberately wider than Claude Code's own match, so it reports more than it must rather
  than block a kept server.~~ *(Struck 2027-01-02, accepted: a deny by name does not name the kept server. That the kept one stays beside
  the denied one is probed as far as the amendment of that date says.)*
- **Snapshot.** The switches are computed at install. A server a synced plugin adds afterwards loads
  until the next `mhw install`; `mhw status` names it meanwhile.
- **Connectors are declared by hand and cannot be checked.** A connector the overlay does not name is
  neither denied nor reported. A connector declared `on` cannot be verified as connected. A
  `serverName` deny follows the display name, which claude.ai can change; the deny then stops matching.
- **Connectors break parity.** A claude.ai connector exists only in Claude clients; it cannot be
  rendered to Codex or Kiro, which would need its URL and its sign-in. Parity holds for the local
  definition's servers only.
- **The Claude desktop app is not switched**, and Claude Code's denylist does not reach the connectors
  the desktop app delivers in-process to its own sessions (managed MCP page). The retired cloud server
  of decision 3 is reported there, not removed.
- **Every plugin server is outside the set**, including one from a plugin the owner installed himself.
  There is no key to keep one; disabling the plugin, or a new decision, is the route.
- ~~**A plugin server matched by URL or command only**: one whose launch line carries `${CLAUDE_PLUGIN_ROOT}`
  or another variable is reported, not denied, because whether that variable expands before matching
  is not documented.~~ *(Struck 2027-01-02, accepted: it is denied by name.)*
- **Exemption by name** is a heuristic: an app that names its built-in server differently is treated as
  outside the set until the list is extended.
- **Scope:** user scope only. A project's `.mcp.json`, a project-scoped entry in `~/.claude.json`, a
  Kiro workspace `mcp.json` and a Codex project config are not read. The denylist does reach a
  project's server of the same name ~~or URL~~, because Claude Code matches it wherever it is defined.
  *(Struck 2027-01-02, accepted: phw writes no URL.)*
- **macOS and Linux only.** `install.ps1` does not run it; on Windows nothing is turned off, and the
  connection check does not run.
- **Evidence:** written and tested in throwaway homes; the Codex switch probed. Not installed on the
  reference machine, and not checked in a signed-in session of any agent harness.

## Amendment 2026-10-24: the connection check, opt-in (Issue #219, done-when bullet 3)

**Decided (the coordinator's design, recorded here):** `mhw status --mcp-connect[=SECONDS]`, which runs
`mcp_render.py --active --mode=connect [--timeout=SECONDS]` (`global/mcp/mcp_connect.py`) after the status
view. Chosen surface: a `status` flag, because the result is a status finding, and opt-in, because it is
never part of the default view: starting a server has side effects (a process, a package fetch, a sign-in
prompt) and costs up to the timeout per server. Default timeout 30 seconds.

- **Scope:** each set member, on each agent harness where it is configured and enabled (Codex
  `enabled` not false, Kiro `disabled` not true, Claude Code and the desktop app as configured). Not
  checked: ~~the policy server~~ a policy server that is not a set member (it fetches a package at every
  start; amended 2026-10-26: one the local definition names is a set member and is checked, the policy's
  copy on the policy's surfaces) and the exempt servers (they belong
  to their apps). A set member not configured on an agent harness is the check's `ABSENT`, not this one's.
- **stdio:** the configured command, args and env, as the agent harness has them, with `${VAR}` and
  `${VAR:-default}` expanded for Claude Code and Kiro. A secret-bearing server runs through
  `mcp-launch.sh`, which reads its secret; the probe never does. One `initialize` request on stdin; the
  result is `ok` on the matching result, `fail: error response` on the matching error, `fail: exited
  <code>` or `fail: timeout`. The server's whole process group is killed afterwards, answered or not,
  and also when the leader exited first and left a child behind (tested on both paths; the first build
  killed the group only while the leader was alive, found by the PR #225 lens).
- **http:** a POST of `initialize` with the client User-Agent `mhw-mcp-connect/1` and **no configured
  header**: a header can carry a credential, and the probe sends none. 2xx is `ok`; 401 with
  `WWW-Authenticate` is `needs login` and counts as reachable; any other status or a network error fails.
  **sse** (the legacy transport) is a GET of the event stream instead, read for its status only: such an
  endpoint is opened with a GET and typically refuses a POST, so a POST would report a working server as
  failed.
- **Output:** one line per server per agent harness, `<harness>: <name>: <result>`. Never stderr, a
  response body, a command or a URL (tested with canaries). Exit 1 when a set member fails.

**Limits, also:**

- An OAuth server that is already signed in in the agent harness still reads `needs login`: the probe
  sends no token.
- Codex may start a server with a restricted environment; the probe passes its own full environment, so
  `ok` can be optimistic for Codex.
- ~~A 30x answer to the POST is followed by Python's `urllib`, so the result is that of the redirect target.~~
  *Amended 2026-11-20 (#485):* a 301, 302 or 303 answer is followed as a GET, as `urllib` followed it, so
  the result is that of the redirect target; a 307 or 308 answer to the POST, a loop, or more than ten
  redirects is `fail: http <status>`.
- A member that a `deniedMcpServers` entry blocks in Claude Code is still probed, from its configuration:
  read this check together with the `check`'s `ABSENT` line, which names it.

**Limits:** a server that needs a configured header to answer shows as `needs login` or fails, though the
agent harness, which sends the header, may connect. `ok` means it answered `initialize` from this
process, with this environment: the agent harness's own environment (a GUI app's in particular) can
differ. Not run on Windows~~, and on Python before 3.11 the Codex surface is skipped~~ (*struck 2026-11-20,
#485:* Node reads config.toml, so no Codex surface is skipped for that). Evidence: written
and tested against a synthetic stdio stub and a local HTTP stub, in throwaway homes; not run on the
reference machine.

## Amendment 2026-10-26: a policy server in the set ([Issue #219](https://github.com/tedeuxx/mhw/issues/219#issuecomment-6427936169))

On v8.1.0 the renderer refused the whole render when a set member was also a policy server, so no set
member reached any agent harness. The owner decided the local definition may extend a policy server to
the surfaces the policy does not name; the rule is [ADR-0038](0038-chrome-devtools-mcp-at-user-scope-bounded-by-origin.md)'s
amendment of this date. What it changes here, so that `--mode=check` and `mhw status` agree with the
render:

- **A set member is expected where it is configured**: on the surfaces its own `surfaces` list names,
  and on the policy's surfaces for a policy server. `ABSENT` is reported only there, so a member that
  leaves the desktop app out is no longer `ABSENT` on the desktop app, and a policy server whose local
  copy leaves `claude-code` out is still expected on Claude Code, through the policy's copy.
- **A conflicting member is reported.** When its local copy differs from the policy's on a surface both
  name, the render refuses it, and the check prints `REPORT  <surface>: set member(s) whose local copy
  differs from the policy server's here … : <name> (1)` on that surface; `mhw status` lists it as a
  finding. Where the refused copy is not configured, the existing `ABSENT` names it.
- **A differing copy off the policy's surfaces is reported, not refused** (follow-up of the same date,
  advisory 1 of the gate's verdict on PR #228). A local copy whose `surfaces` leave the policy's out
  renders, because the render compares only where both apply. Where its command, args or env differ from
  the policy's copy, the check prints, on each such surface, `REPORT  <surface>: set member(s) whose local
  copy here runs another command, args or env than the policy server's copy on <policy surfaces> …:
  <name> (1)`, and `mhw status` lists it. Names and surfaces only, never a value. A conflicting member is
  reported once, as the conflict.
- **Nothing outside the set changes.** A policy server stays "not outside the set" on its surfaces,
  whether or not the local definition names it; on Claude Code the deny list keeps excluding it.
- **The connection check** starts such a member like any other set member, including the policy's copy
  on Claude Code. This was read from the code (`mcp_connect.main` probes every set member configured
  on a surface); ~~no test starts a policy server~~ since the follow-up, tested in a throwaway
  home with a stub server standing in for the policy's copy (`test_connect_starts_a_policy_server_in_the_set_where_each_harness_has_it`).

Evidence: written and tested in throwaway homes (`global/mcp/mcp_render_test.py`, class
`PolicyExtension`), each new assertion checked against a mutation of the source; not run on the
reference machine.

## Amendment 2026-11-17: accepted ([Issue #24](https://github.com/tedeuxx/mhw/issues/24#issuecomment-6962031588))

The owner ratified this record on 2026-11-17, answering a picker in session with *"Todas de uma vez"*, which ratified the sixteen records listed
in the [agent's reading on Issue #24](https://github.com/tedeuxx/mhw/issues/24#issuecomment-6962024135) as they stood at `rc/next`, every part still
marked proposed; the ruling is recorded on [Issue #24](https://github.com/tedeuxx/mhw/issues/24#issuecomment-6962031588). The status moves from proposed to
accepted. Parts already struck or superseded stay so. Earlier sentences here saying the status stays
proposed, or that a part awaits ratification, are dated readings that this amendment supersedes.
Ratification changes no evidence level stated above: it installs, loads or enforces nothing.

## Amendment 2026-11-20: the active set and the check are Node ([#485](https://github.com/tedeuxx/mhw/issues/485), S14 of #470)

`global/mcp/mcp_active.py` and `global/mcp/mcp_connect.py` are deleted; their Node forms are
`src/commands/mcp-active.js` and `src/commands/mcp-connect.js`, run by `mhw mcp render --active` exactly as
before, with no python3. Same lines, exit codes and files: the transcripts recorded from the originals are
`test/golden/S14`, and every difference is declared in `test/golden/S14/expected-differences.json`. The two
that change behaviour: a configured URL with no scheme is `fail: unreachable` (the original ended the
whole check with a traceback there), and an I/O error writing a config or the manifest is a refusal,
exit 3. The probes no longer use the proxy environment or Python's certificate store: they connect
directly and verify TLS against Node's. The `--lib` bridge the original used to reach the renderer is
removed. *Written and tested* in throwaway homes (macOS locally; Linux in CI); not installed on the
reference machine.

## Amendment 2026-12-08: the browser exemption withdrawn ([Issue #626](https://github.com/tedeuxx/mhw/issues/626), ADR-0058)

The owner made `chrome-devtools` the one browser tool and switched the others off, withdrawing their
exemption ([#626, 2026-12-05](https://github.com/tedeuxx/mhw/issues/626#issuecomment-7436161827));
[ADR-0058](0058-chrome-devtools-is-the-one-browser-tool.md) holds the decision. Decision 2 now reads:
only the server an agent harness app writes for its own REPL (`node_repl`) is exempt. Under a declared
set:

- **`claude-in-chrome` is denied in Claude Code by name, whether or not a file names it**: it is built
  in, so no configuration lists it. The entry is written, recorded and removed like any other the active
  set writes. Documented (settings reference: a `deniedMcpServers` entry for `claude-in-chrome` blocks
  the server); not probed in a signed-in session.
- **`computer-use`**, and `claude-in-chrome` where Codex or Kiro configures it, are turned off by the
  switches above. `computer-use` was never on the exempt list, so where it was configured outside the set
  the code already turned it off.
- **A declared set that names either still validates**: both renders print a `REPORT` line, leave the
  name out (not rendered, not a set member) and render the rest. Without `active_set` it renders as
  before. A copy an earlier render left in the local Codex block is the one exception to "a managed-block
  server is never switched": it is turned off there until the next `mhw mcp render` drops it.
- **`--mode=check` prints one `NOTE` line per agent harness** where a withdrawn tool stands, with its
  state and evidence level; ~~`mhw status` shows it with the other active-set lines~~ `mhw status` shows no `NOTE` line (struck 2026-12-08, #627).

The opt-in is unchanged: with no declared set, nothing is switched off, these two included.

Evidence: written and tested in throwaway homes (`test/mcp/active.test.js`). The parity goldens of S13 and
S14 declare each difference the withdrawal makes (`test/golden/S13`, `S14`, `expected-differences.json`).
Not installed on the reference machine.

## Amendment 2026-12-08: the check names each connector declared off ([Issue #627](https://github.com/tedeuxx/mhw/issues/627), ADR-0059)

The owner decided that a local server stays where it covers a capability in the three agent harnesses,
and a claude.ai connector is switched off only there
([#627, 2026-12-05](https://github.com/tedeuxx/mhw/issues/627#issuecomment-7436185646));
[ADR-0059](0059-a-local-mcp-server-over-a-claude-ai-connector-where-it-covers.md) holds the decision and
the per-capability table. The switch is unchanged: a connector declared `off` is a `serverName`
`claude.ai <Name>` entry in `deniedMcpServers`. What changes is what the check says about it: under a
declared set with a connector declared `off`, `--mode=check`, `--mode=dry-run` and `--mode=install` print
one `NOTE` line on Claude Code naming each connector declared off and whether its deny entry is written:
`off, by a deniedMcpServers entry` or `on, install denies it` (read from the settings file in check and
dry-run; in install, `off` is the entry being written, not a read-back), with its evidence level.
Whether a connector of that name exists in the account is not read. `mhw status` shows no `NOTE` line;
before install it shows the connector in the `DRIFT` line.

Evidence: written and tested in throwaway homes (`test/mcp/active.test.js`); the line is declared in the
S13 and S14 parity goldens (`expected-differences.json`). Not installed on the reference machine.

## Amendment 2026-12-09: the tracked baseline and the overlay set ([Issue #628](https://github.com/tedeuxx/mhw/issues/628), ADR-0060)

**Status of this amendment: proposed**, for the owner's ratification. The record's earlier decisions stay
accepted. It applies the rule of [ADR-0060](0060-one-tool-per-capability-github-through-gh-only.md) (one
tool per capability, the same in Claude Code, Codex and Kiro, local and cloud) to what is tracked here,
as #628 asks; ADR-0058 and ADR-0059 settled the content, so this amendment makes no product call.

**Two layers, one parity rule.**

- **The tracked baseline is `global/mcp/policy-servers.json`.** It carries only public vendor tools and
  the capability each serves, rendered the same into the three agent harnesses by the policy render
  (ADR-0038, ADR-0058). Today it holds one server: `chrome-devtools`, the browser, with
  `"surfaces": ["claude-code", "codex", "kiro"]`. Every entry names its surfaces explicitly and its set is
  exactly those three; `test/render/policy-baseline.test.js` holds that on the file. A public tool that
  cannot run on one agent harness is left out of the file, or listed in that test's `EXCEPTIONS` and on
  the line below, which the test parses and compares with `EXCEPTIONS` in both directions:

  Exceptions: none.
- **The owner's own servers stay in his untracked overlay**, the local MCP definition and its
  `active_set`, as decision 1 already requires: under a declared set, every member is on in the three
  agent harnesses, and validation refuses a member whose `surfaces` leaves one out. Nothing about them
  enters the repository: not a name, a URL, a command or a credential.
- **GitHub is not an MCP entry in either layer.** Under ADR-0060 its tool is the `gh` CLI, a prerequisite
  (`global/prerequisites.json`), not a server; the GitHub MCP server is to leave the active set.

**Kiro's set, read for #628 on 2026-12-09.** One read-only `jq` over `~/.kiro/settings/mcp.json` on the
reference machine, printing keys, the `disabled` flag and field names, never values. Evidence level:
*read from the installed configuration file*, not a running session. It holds 5 servers, all local
(stdio), all enabled, one capability each: talking to GitHub, a browser, maps, music and video. Against
the decisions of 2/4 to 4/4:

- the GitHub server is on, and ADR-0060 turns it off once the owner acts;
- the browser copy differs from the policy's command and arguments (a boolean comparison, values not
  printed). The policy render to Kiro ([#626](https://github.com/tedeuxx/mhw/issues/626), ADR-0058) is
  in no release yet: the newest tag, v10.1.1, renders the policy server to Claude Code only. So that copy
  was not written by the policy render. mhw's own manifest on the reference machine (read for one
  membership, no values) records it as written by the render of his local definition, which ADR-0058's
  owner action covers: make the local copy match the policy's, or drop `codex` and `kiro` from that
  entry's `surfaces`, then `mhw mcp render`. A copy written by hand instead, which no manifest records,
  is refused: measured by the `agents-lead` lens on #628's pull request, in a throwaway HOME,
  `mhw mcp render --policy --mode=check` printed `REFUSE` and exited 3, and `mhw install` refuses the
  same way, until the entry is removed;
- the spreadsheet capability that ADR-0059 keeps on a local server has no server in Kiro, so parity there
  is missing;
- the video capability is matched to no decision of 2/4 to 4/4 (ADR-0058, ADR-0059 and ADR-0060 do not
  name it). It is the owner's own server: under a declared set it is turned off unless he makes it a
  member, on the three surfaces.

All four are owner acts in his overlay and a fresh `mhw install` of a release that contains #626, named
on the verdict's `owner-check:` line, not tracked changes.

**The cloud, stated rather than implied.** User MCP configuration does not reach a Claude Code cloud
session (#597), and `chrome-devtools` attaches to the owner's running Chrome (#224), which a cloud VM does
not have. So, derived from those two facts and not measured in a cloud session, **no MCP server of the
baseline reaches a cloud environment.** What reaches one is `gh`,
installed and authenticated by the cloud setup script; that is #581's to build and to verify in its
canary, and this amendment verifies nothing in the cloud. Codex and Kiro cloud environments were not
read.

**What checks what.** Three checks, each seeing something the others do not:

- `mhw mcp render --check` confirms that the servers mhw rendered match the local definition. It does
  not check cross-harness parity: without `active_set`, a server on two surfaces passes (measured by the
  `agents-lead` lens on #628's pull request).
- `mhw mcp render --policy --mode=check` is the only one that sees the tracked baseline in each agent
  harness. A copy of a policy server that mhw did not write is refused there (`REFUSE`, exit 3), while
  `--check` reports OK and `--active` says nothing, because a policy name counts as inside the set
  (measured by the same lens). Pass: no `DRIFT` and no `REFUSE` line.
- `mhw mcp render --active --mode=check` is the only one that sees a server outside the set, such as a
  hand-configured GitHub server (measured on #625's pull request, ADR-0060). Pass: no `DRIFT` line, and
  no line carrying `MCP active set: not declared`.

All three are the owner's to run in a fresh session, after installing a release that contains #626.

Evidence: the baseline parity is written and tested (`test/render/policy-baseline.test.js`). The Kiro
reading is a configuration read. Parity on the reference machine is **not** measured: it needs the
owner's overlay acts, `mhw install` and the three checks above.

## Amendment 2026-12-24: one entry with no declared set, and `computer-use` exempt ([#701](https://github.com/tedeuxx/mhw/issues/701), [#759](https://github.com/tedeuxx/mhw/issues/759), accepted)

- **Status of this amendment:** accepted, on the owner's [authorization](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8038442547).

An undeclared set, or a definition that is refused, turns off `claude-in-chrome` only, on every macOS and Linux install
([ADR-0058](0058-chrome-devtools-is-the-one-browser-tool.md)). `computer-use` joins `node_repl` on the
exemption list. The commands this record names as `mhw mcp render ...` left the CLI: `mhw install` runs the
active set, `mhw check` reports its drift, and a set member that is missing is added by the user
([ADR-0017, 2026-12-24 amendment](0017-single-source-mcp-with-secret-indirection.md)).

*Written and tested* in throwaway homes; not installed.

## Links

- Issue [#219](https://github.com/tedeuxx/mhw/issues/219) (decisions 1 to 5 and the consolidated
  design).
- [ADR-0017](0017-single-source-mcp-with-secret-indirection.md) (the local definition and its renderer),
  [ADR-0038](0038-chrome-devtools-mcp-at-user-scope-bounded-by-origin.md) (the policy servers),
  [ADR-0035](0035-workstation-blueprint-reconciliation.md) decision 2 (the retired cloud server).
- Vendor documentation read on 2026-10-24: <https://code.claude.com/docs/en/settings-reference>
  (`deniedMcpServers`), <https://code.claude.com/docs/en/managed-mcp> (matching by URL, command or name),
  <https://developers.openai.com/codex/config-reference> (`mcp_servers.<id>.enabled`),
  <https://kiro.dev/docs/mcp/configuration/> (`disabled`).
- ~~`global/mcp/mcp_active.py`, `global/mcp/mcp_render.py`, `global/mcp/mcp_render_test.py` (class
  `ActiveSet`)~~ `src/commands/mcp-active.js` (class `ActiveSet`), `src/commands/mcp-connect.js`,
  `src/render/mcp.js`, `test/mcp/active.test.js`, `test/mcp/connect.test.js` (since #484 and #485), `global/install.sh` (`mcp_step`), `global/install.test.sh` (section 19c),
  `global/workstation.py` (`mcp_active_lines`).

## Amendment 2027-01-02: a plugin server is denied by its name ([Issue #946](https://github.com/tedeuxx/phw/issues/946))

**Status of this amendment:** ~~proposed until the owner accepts it.~~ accepted 2027-01-02, on a decision card
([the record of his choice](https://github.com/tedeuxx/phw/issues/946#issuecomment-8309880006)). The record's earlier decisions stay accepted.

**Context.** A `serverUrl` entry blocks every server at that address, not only the plugin's. After the update of 2027-01-02 an entry
written for a plugin's Notion server made the claude.ai Notion connector unavailable, reported as blocked by managed policy
([Issue #946](https://github.com/tedeuxx/phw/issues/946)). That contradicts this record: a connector the overlay does not name is
not acted on. Option 5, the plugin label, was rejected because a match on it was not documented. The registered name is documented
now (the MCP page), and a deny by `serverName` is documented (the managed MCP page). That the two combine is not documented; it was
probed.

**Decision.** This replaces how option 5 was rejected, not the decision to switch off natively.

- **Every plugin server outside the set is denied by `serverName: plugin:<plugin>:<server>`, and never by URL or command.**
  `<plugin>` is the `name` in `.claude-plugin/plugin.json`; without a readable one, the folder or the install key. `<server>` is the
  server's key, a space kept.
- **One entry for each plugin and server.** Two plugins with one URL get two entries.
- **A connector is blocked only when the overlay declares it `off`,** by `claude.ai <Name>`.
- **The two reports of a server left on are removed**, with the collision test: a server with a `${VAR}`, a wildcard or a
  credential-looking value in its URL or command, and one that shares a kept server's command or URL host, are now denied by name.
- **A name that starts or ends with whitespace gets no entry.** The managed MCP page accepts a denied `serverName` only without it,
  and Claude Code drops that one entry. phw reports the server as left on, in the install, the check and the status. Where an entry
  by URL or command had turned such a server off, that entry is removed all the same, because it also blocks a connector at that
  address, and the output says that the server is on again. Only the whole name counts: a server key that starts with a space sits
  inside `plugin:<plugin>:<server>` and is denied.
- **Migration.** The first install over an earlier record removes the URL and command entries phw recorded and writes the names, in
  one run, and says it is a migration. An identical entry phw did not record stays. Before that install the check reports `DRIFT`.
- **A name from a third party's file** goes into the settings as it is; in the output, a control character or a line separator in it
  is printed as `?`.

**Evidence.** *Probed* on 2027-01-02 ([the table](https://github.com/tedeuxx/phw/issues/946#issuecomment-8308016045)): Claude Code 2.1.358, macOS 26.6.2,
signed in, minimal copies of two of the five plugins that ship the Notion URL, loaded with `--plugin-dir`, one valid run of each
case. Two results come from two runs. With a deny by name alone the connector stayed connected. The block of the plugin's server is
shown with the connectors off, because beside a connected connector that server is not listed even with no deny. The name blocked
only the plugin it named, and the folder name `marketing~g2` blocked nothing. `plugin:marketing:notion` was listed with the
connectors off; a deny of it there was not tested.

*Probed* too on 2027-01-02, on Linux, Claude Code 2.1.358, a throwaway home, not signed in: servers were seen listed or not listed
at session start, never connected.
[The harness review](https://github.com/tedeuxx/phw/pull/947#issuecomment-8308441884), with fixture plugins installed from a local
marketplace: the manifest name wins over the marketplace entry; with no manifest the install key matches; a server started by a
command is blocked by name, with a `${CLAUDE_PLUGIN_ROOT}` argument too; user servers with the plugin's command and URL stay listed.
The author of the change, with fixture plugins loaded with `--plugin-dir`: a deny of a name that ends in a space is dropped and the
server stays; one with a space after `plugin:<plugin>:` is blocked; a plugin whose manifest name holds a space does not load.

Not probed: the other three plugins, the loading of synced plugins, and a server with a `${VAR}` in its URL. The migration and the
entries are written and tested in throwaway homes; not installed on the reference machine.

**Consequences and limits.**

- A connector and another server at a plugin server's address are no longer blocked by phw.
- **A plugin that renames itself or a server comes back on** until the next install; the check shows the drift. This is the
  snapshot limit above, and a rename is now what ends a match, as a change of URL did.
- A `serverUrl` entry the owner wrote himself for a connector declared `on` stays: phw does not remove what it did not write, and
  cannot read a connector's URL to report it.
- A plugin server with the same command, or a URL on the same host, as a server kept on is now denied. That the kept one still
  connects beside it was probed for a claude.ai connector; a server in `~/.claude.json` was seen listed, not connected.
- **A plugin added later at a denied address starts until the next install.** An entry by address blocked it at once.
- **A deny by `serverName` is not a security control**, in Anthropic's words
  ([managed MCP page](https://code.claude.com/docs/en/managed-mcp.md), *How `serverName` entries match*). It keeps the declared tool
  set small; it does not keep an address unreachable.
