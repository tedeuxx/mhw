# ADR-0058: `chrome-devtools` is the one browser tool, in Claude Code, Codex and Kiro

- **Status:** ~~proposed~~ accepted. The decision is the owner's
  ([#626, 2026-12-05](https://github.com/tedeuxx/mhw/issues/626#issuecomment-7436161827)); ~~this record of
  it waits for his ratification~~ he ratified this record with its 2026-12-19 amendment on 2026-12-19
  ([«sim, ratifico a ADR-0058 com a emenda»](https://github.com/tedeuxx/mhw/issues/692#issuecomment-7870128941)).
- **Deciders:** the owner, answering the intake question on #626 with *"Só chrome-devtools"* ("Only
  chrome-devtools"), under the rule he ratified on
  [#625](https://github.com/tedeuxx/mhw/issues/625#issuecomment-7436147965) the same day; written by the
  developer lane for #626
- **Date:** 2026-12-08
- **Issues:** [#626](https://github.com/tedeuxx/mhw/issues/626) (One tool per capability 2/4), part of
  [#597](https://github.com/tedeuxx/mhw/issues/597)
- **Amends:** [ADR-0041](0041-mcp-active-set-native-switch-off-per-harness.md), decision 2 (the exemption
  of the agent harness apps' own browser and computer-use servers), and
  [ADR-0038](0038-chrome-devtools-mcp-at-user-scope-bounded-by-origin.md) (the policy server's surfaces).

## Context and problem

The owner's ask on #597 (2026-11-23, summarised): one tool per capability, the one that works the same in
Claude Code, Codex and Kiro. He ratified that rule on #625. *(Appended 2026-12-09,
[#625](https://github.com/tedeuxx/mhw/issues/625): its record is now
[ADR-0060](0060-one-tool-per-capability-github-through-gh-only.md); this record applies it to the browser,
and "the rule of #625" below means ADR-0060's rule.)* #597 found three browser tools on this
workstation:

- `chrome-devtools`, mhw's tracked policy server (ADR-0038). Since #224 it attaches to his own running
  Chrome, so it drives a browser holding his logins. Rendered to Claude Code only.
- Claude in Chrome, Claude Code's built-in Chrome server (`claude-in-chrome`), driven through a browser
  extension.
- `computer-use`, a server in the Codex configuration.

ADR-0041, decision 2, exempted by name the servers an agent harness app writes for its own built-in
browser or computer use: `claude-in-chrome` was named, so the active set never touched it.

The owner decided on #626: `chrome-devtools` is the one browser tool, rendered to the three agent
harnesses; Claude in Chrome ~~and Codex `computer-use` are~~ is switched off, and ~~their~~ its exemption is withdrawn.
*(Struck 2026-12-19: `computer-use` stays on; see the amendment of that date.)*
This record holds that decision and how it is carried.

**The hypothesis the Issue asked to check first: is `computer-use` an exempt app server?** By ADR-0041's
own rule, no. The exemption matches by name, and its list named `node_repl` and `claude-in-chrome` only
(`src/commands/mcp-active.js`, `EXEMPT`, at `origin/rc/next` before this change). So a `computer-use`
table in `config.toml` was already outside the set and turned off under a declared set, unless the
owner's local definition named it. Whether the Codex app writes that table itself was not checked: that
needs his installed `config.toml`, which this slice does not read. The decision does not depend on it.

## Decision drivers

- The rule of #625: one tool per capability, the same in the three agent harnesses.
- Native mechanisms first: each switch is the vendor's own documented key (ADR-0041).
- The browser that depends on this (product-lead's sweep, the funnel review, the social posts) must
  still have a route.
- Report each switch at its real evidence level.

## Considered options

1. **`chrome-devtools` in the three agent harnesses; Claude in Chrome and `computer-use` off (chosen by
   the owner).** One tool, tracked in this repository and pinned to one package version; it already
   attaches to his Chrome with his logins (#224). Trade-off: the Claude in Chrome extension route, the
   one route that has read an authenticated analytics surface in this method (the funnel review's
   sprint-05 collection, from the root session), is given up; whether `chrome-devtools` reads the same
   surfaces is not measured yet.
2. **Keep the exemption; report the overlap only.** Rejected by the owner: it leaves three browser tools
   on, and the rule of #625 asks for one.
3. **Claude in Chrome as the one tool.** Rejected: it exists in Claude Code only, so it fails the rule
   (the same tool in the three agent harnesses).

## Decision outcome

**Chosen: option 1.**

### `chrome-devtools` is rendered to Claude Code, Codex and Kiro

`global/mcp/policy-servers.json` names `"surfaces": ["claude-code", "codex", "kiro"]`. The policy render
(`mhw mcp render --policy`, run by every `mhw install`) writes it:

- **Claude Code** and **Kiro**: the same JSON route as before (`~/.claude.json`, `~/.kiro/settings/mcp.json`),
  with the backup `<file>.pmhwc-mcp-policy-backup`. A Kiro copy that the local definition's render wrote
  earlier (recorded in the manifest's `surfaces`) is replaced by the policy's, because a name the policy
  renders on a surface is the policy's there (ADR-0038, amendment of 2026-10-26). A copy nobody recorded
  is still refused, exit 3.
- **Codex**: a second managed block in `config.toml`, apart from the local definition's, between
  `# >>> managed-by: … (policy mcp servers)` and `# <<< managed-by: … (policy mcp servers)`. It is edited
  in place, and a new one is put just above the local block, so the local block stays last and
  `mhw mcp render --check` does not read the policy's write as drift. A policy server still in the local
  block is refused by name, exit 3 (Codex refuses a config that holds one table twice), and the message
  names the fix: make the local copy match the policy's, or leave `codex` and `kiro` out of its
  `surfaces`, then run `mhw mcp render`, then `mhw install` again. A render alone does not end it when the
  local copy differs: the local render refuses that copy and keeps it in its block (tested). A hand table of the same name, and damaged
  markers, are refused the same way. Every edit is proved by a parse before it is written.

**An owner action comes first on his machine.** If his local MCP definition lists `chrome-devtools` on
Codex or Kiro with another launch than the policy's (ADR-0038 recorded an `--isolated` copy there on
2026-10-24), the local render refuses that copy on every surface and keeps the old one in its Codex
block, so the policy install refuses Codex until he drops `codex` and `kiro` from that entry's
`surfaces` (or deletes the entry), runs `mhw mcp render`, then `mhw install`. mhw does not edit his
overlay.

### The other two are switched off, under a declared active set

ADR-0041, decision 2, is amended: only `node_repl` stays exempt. The browser tools other than
`chrome-devtools` are named `BROWSER_WITHDRAWN` (`src/render/mcp.js`): `claude-in-chrome` ~~and
`computer-use`~~. ~~Once the local definition declares `active_set`:~~ *(Struck 2026-12-19: `computer-use`
leaves the list and the switch no longer waits for a declared set; see the amendment of that date.)*

| Agent harness | `claude-in-chrome` | `computer-use` | Evidence |
| --- | --- | --- | --- |
| Claude Code | a `{ "serverName": "claude-in-chrome" }` entry in `deniedMcpServers` (`~/.claude/settings.json`), written **whether or not a file names the server**: it is built in. Recorded in the manifest, so uninstall removes it | ~~denied like any user-scope server outside the set, where `~/.claude.json` names it~~ | documented (settings reference: *"A `deniedMcpServers` entry for `claude-in-chrome` still blocks the server"*, read 2026-12-08); not probed in a signed-in session |
| Codex | `enabled = false` where `config.toml` names it | ~~`enabled = false` on its table~~ | documented; the switch probed on codex-cli 0.163.0 (ADR-0041) |
| Kiro | `"disabled": true` where `mcp.json` names it | ~~the same~~ | documented, not probed |
| Claude desktop app | report only (ADR-0041) | ~~report only~~ | stated limit |

- **A declared set that names them still validates.** When `active_set` is declared and `servers` names
  `claude-in-chrome` or `computer-use`, both renders (`mhw mcp render` and `--active`) print one `REPORT`
  line naming them, leave them out (not rendered, not a set member, so turned off where configured) and
  render the rest, exit 0. Nothing that validated before stops validating. Without `active_set` the
  definition renders them as before.
- **A copy an earlier render left in the local Codex block** is turned off there by `mhw install`
  (`enabled = false`, recorded like any other), though tables inside that block are otherwise the
  renderer's; the next `mhw mcp render` drops the table and the record with it. Until install, the check
  reports it as drift and exits 1.
- **`mhw mcp render --active --mode=check`** ~~(and so `mhw status`)~~ (not `mhw status`, which shows no `NOTE` line; struck 2026-12-08, #627) prints one `NOTE` line per agent
  harness where a withdrawn tool stands, with its state (`off`, or `on, install …`) and the evidence
  level above. The Claude Code line is always printed under a declared set, since the server is built
  in.

### What depends on the browser

`git grep` for each withdrawn name in `method/` now finds no live instruction to use it:
`funnel-review` names `chrome-devtools` as the route on every host, `content-publishing` names it as the
posting route, and `sprint-review` no longer says the policy is not rendered on Codex and Kiro. Earlier
records are struck, not rewritten.

## Consequences

### Good

- One browser tool, tracked and pinned, in the three agent harnesses, through the vendors' own files.
- A browser act in Claude Code is now an MCP tool call (`mcp__chrome-devtools__…`), which the agent
  harness's tool list and permission layer see. An extension act was seen by neither. That is
  visibility, not containment: nothing here refuses a bad post.

### Bad, and the limits

- ~~**Opt-in, as ADR-0041.** Without a declared `active_set`, nothing is switched off: Claude in Chrome and
  `computer-use` stay on, and only the render of `chrome-devtools` to the three agent harnesses applies.~~
  *(Struck 2026-12-19: the amendment of that date removes the opt-in.)*
- **The extension stays installed.** The deny stops Claude Code from loading its built-in server. The
  extension in his Chrome, its use from another Anthropic app, and `claudeInChromeDefaultEnabled` are not
  touched.
- **The funnel review's measured route is given up.** The one authenticated read in this method went
  through Claude in Chrome. `chrome-devtools` attaches to the same logged-in Chrome (#224), but no read of
  an analytics surface through it is recorded. The funnel review's step 0 is now that read: it passes
  when it reads the surface's content, and asks the owner otherwise.
- **On Codex, `product-lead`'s read-only exclusions are an instruction only.** Its brief excludes the
  input-carrying `chrome-devtools` tools natively in Claude Code and Kiro; Codex custom agents carry no
  tool list, so there the exclusion is a sentence. Rendering the server to Codex widens what a Codex
  session can do in the owner's logged-in Chrome, by his decision.
- **Codex runs the server inside its sandbox.** Whether `--autoConnect` reaches the owner's Chrome from
  there is not measured.
- **The canary is not run.** The Issue's check (a page opened and its title read, in a fresh session of
  each agent harness, ADR-0022) needs `mhw install` on his machine; it is his act.
- **macOS and Linux only**, as ADR-0038 and ADR-0041: nothing is rendered or switched on Windows.

### Evidence

| Claim | Level |
| --- | --- |
| The policy renders `chrome-devtools` to Claude Code, Codex and Kiro; the Codex block is edited in place, kept above the local block, refused when the local block or a hand table holds the name | written and tested in throwaway homes (`test/render/mcp.test.js`, group "the policy servers (ADR-0038)") |
| Codex parses the two blocks together | probed: `codex mcp list --json` on codex-cli 0.163.0, in a throwaway `CODEX_HOME`, lists the policy's `chrome-devtools` beside the local servers (same file, group "the real Codex binary") |
| `claude-in-chrome` denied under a declared set, none without; `computer-use` and Kiro's `claude-in-chrome` turned off; uninstall restores; a declared set naming one validates, leaves it out with a `REPORT` line and renders the rest | written and tested (`test/mcp/active.test.js`) |
| Any of it installed, loaded or enforced on the reference machine | **not**: needs his `mhw install`, a fresh session and the canary |

The parity goldens of S13 and S14 (`test/golden/`) were recorded from the deleted Python originals against
the policy file of that day. They now run the head against that recorded policy file
(`recordedPolicyRoot`, `test/helpers/mcp-golden.js`), and every difference the withdrawn exemption makes
is declared in their `expected-differences.json`, with its reason.

## Links

- Issues [#626](https://github.com/tedeuxx/mhw/issues/626), [#625](https://github.com/tedeuxx/mhw/issues/625),
  [#597](https://github.com/tedeuxx/mhw/issues/597); [#224](https://github.com/tedeuxx/mhw/issues/224)
  (the attach to his Chrome), [#566](https://github.com/tedeuxx/mhw/issues/566) (tool-per-surface rules).
- [ADR-0038](0038-chrome-devtools-mcp-at-user-scope-bounded-by-origin.md),
  [ADR-0041](0041-mcp-active-set-native-switch-off-per-harness.md),
  [ADR-0022](0022-restart-after-active-customization-changes.md) (fresh session),
  [ADR-0060](0060-one-tool-per-capability-github-through-gh-only.md) (the rule, added 2026-12-09).
- Vendor documentation read on 2026-12-08: <https://code.claude.com/docs/en/settings-reference>
  (`deniedMcpServers`, `allowClaudeInChromeWithManagedMcp`), <https://code.claude.com/docs/en/managed-mcp>.
- `global/mcp/policy-servers.json`, `src/render/mcp.js` (`renderPolicy`, `policyCodexPlan`,
  `policyCodexText`, `BROWSER_WITHDRAWN`), `src/commands/mcp-active.js` (`EXEMPT`,
  `CLAUDE_BUILTIN_BROWSER`).

## Amendment 2026-12-19: Claude in Chrome off on every install; `computer-use` stays on ([#701](https://github.com/tedeuxx/mhw/issues/701), ~~proposed~~ accepted)

- **Status of this amendment:** ~~proposed, awaiting the owner's ratification (#692).~~ accepted: the owner ratified it on 2026-12-19 ([«Ratifico»](https://github.com/tedeuxx/mhw/issues/692#issuecomment-7869902773)). The decision is his:
  PRD revision 5, section 0a, decision 29 (branch `claude/prd-revision-5-loop-vision`). His words:
  *"in practice the Claudes keep preferring Claude in Chrome; I don't think it is effective"*, *"computer
  use is not replaced by chrome-devtools"*, *"yes, record it"*.

**Context.** The decision above did not take effect where it mattered:

- Claude in Chrome is switched off only when the local definition declares `active_set`, and the
  desktop app is report-only (this record, *Bad, and the limits*). *Read from this record and the code.*
- PR #652, which built this record's switch, first ships in v11.0.0 (`git tag --contains e7b85fd` lists
  v11.0.0 and v11.1.0, not v10.1.0). *Measured.* His Mac runs v10.1.0, so none of it is installed there.
  *Reported in decision 29, not measured here.*
- Sessions still choose Claude in Chrome: a session's own environment carries a skill telling it to use
  Claude in Chrome for browser tasks. *Reported by the owner; that skill was not inspected for this record.*
- `computer-use` controls the desktop (apps, windows, the screen). `chrome-devtools` drives one browser
  and replaces none of that. Putting it on the switched-off list was a mistake of this record.

**Decision.**

1. `chrome-devtools` is the browser by default, and Claude in Chrome is switched off on **every**
   install, with no `active_set` opt-in: the Claude Code `deniedMcpServers` entry, Codex
   `enabled = false` and Kiro `"disabled": true` where a file names it, apply whether or not a set is
   declared. The opt-in limit above is struck.
2. `computer-use` stays on. It leaves `BROWSER_WITHDRAWN` and the table above; ~~under a declared set it is
   an ordinary server, kept on when the set names it. ADR-0041's exemption list is not widened by this.~~
   *(Struck 2026-12-24: it is exempt; see the amendment of that date.)*
3. Whether the Claude desktop app and Cowork have a native setting that turns Claude in Chrome off is
   **to be verified**. This record does not claim one exists; until it is checked they stay report-only.

**Considered options.**

- **Chosen: switch Claude in Chrome off on every install.** One browser in practice, not only on paper.
  Trade-off: a workstation that never declared a set loses Claude in Chrome on its next install, with
  no opt-out short of editing the deny back out; the extension and the desktop app are still untouched.
- **Rejected: keep the opt-in**, so a workstation without a declared active set keeps Claude in Chrome.
  Smallest change and no surprise for a user who never chose a set, but it is the state that produced
  the problem: the switch exists and does not fire, and sessions keep the tool the rule retired.

**Consequences.**

- Good: the rule of ADR-0060 holds by default; the desktop tool is no longer lost to a browser rule.
- Bad: install now changes a user setting nobody opted into (recorded in the manifest, so uninstall
  removes it); the skill that steers sessions to Claude in Chrome is outside this switch and keeps
  doing so where the server still loads (the desktop app, Cowork); the funnel review's measured route
  stays given up.

**Evidence level.** *Written* (this text). The implementation is slice #701: nothing here is tested,
installed, loaded or enforced until it merges and the owner installs it, in a fresh session (ADR-0022).

## Amendment 2026-12-24: the 2026-12-19 amendment is built, and `computer-use` is exempt ([#701](https://github.com/tedeuxx/mhw/issues/701), accepted)

- **Status of this amendment:** accepted, on the owner's [authorization](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8038442547).

`mhw install` now writes the `deniedMcpServers` entry for `claude-in-chrome` with no local definition, with an
undeclared set and with a declared one. A definition that is refused (invalid, or in a place that could be
committed) still exits 2, and the entry is written all the same; what an earlier run turned off stays off.
"Every install" means macOS and Linux, Windows through WSL included: under Git Bash the step is skipped,
because Windows is out of support for it. Uninstall takes the entry out, and the key too when mhw added it.

Item 2 of the 2026-12-19 amendment said `computer-use` is an ordinary server under a declared set, kept on
when the set names it, and that the exemption list is not widened. Issue #701 asks for more: it stays on under
a declared set that does not name it. So `computer-use` joins the exemption list of ADR-0041, and a deny an
earlier install wrote for it is taken back. The rest of that item stands.

Item 3 (a native switch in the Claude desktop app and Cowork) is dropped: the desktop chat and Cowork receive
nothing from mhw. In a cloud session with no display `chrome-devtools` runs its own headless Chrome
([ADR-0017, 2026-12-24 amendment](0017-single-source-mcp-with-secret-indirection.md), item 6).

*Written and tested* in throwaway homes; not installed, and the deny is not probed in a signed-in session.

**The answer to item 3, checked in the vendor's documentation on 2026-12-25.** There is a native switch on both surfaces, and it is
in the app or in the organization's settings. No documented file, policy key or command sets it, so install has nothing to write.

| Surface | What turns Claude in Chrome off | Can install write it? |
|---|---|---|
| Claude desktop app, chat | the *Claude in Chrome* connector in **Settings > Connectors**. Once connected, it is still off in each conversation until turned on there ([Get started](https://support.claude.com/en/articles/12012173-get-started-with-claude-in-chrome)) | no |
| Cowork | **Settings > Cowork > Preferred browser** chooses between Claude in Chrome and the app's built-in browser (same page). It chooses one; the page does not say that it blocks the other | no |
| A Team or Enterprise organization | the *Claude in Chrome* toggle in **Organization settings > Capabilities**, for everyone in it ([Admin controls](https://support.claude.com/en/articles/13065128-claude-in-chrome-admin-controls)) | no |
| Desktop app, through a device policy | nothing: the [policy keys](https://support.claude.com/en/articles/12622667-enterprise-configuration-for-claude-desktop) name no Claude in Chrome, and the two managed keys that limit the built-in browser leave the extension on ([Desktop](https://code.claude.com/docs/en/desktop#external-browsing-settings-also-apply-to-cowork-and-chat)) | no |

*Documented*, not measured: no signed-in app was opened. Removing the extension from Chrome turns it off everywhere.
