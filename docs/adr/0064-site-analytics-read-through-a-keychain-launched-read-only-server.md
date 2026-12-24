# ADR-0064: Site analytics are read through a read-only MCP server the Keychain launcher starts

- **Status:** ~~proposed~~ accepted with a change (ratified by the owner on 2026-12-19, [«Vai para o site»](https://github.com/tedeuxx/mhw/issues/692#issuecomment-7870249440)): the credential decision stands, and the read-only server leaves mhw for the consumer project that uses it, as the social server did (#566); its removal here is [#700](https://github.com/tedeuxx/mhw/issues/700). The credential type is the owner's decision
  ([#443, 2026-12-05](https://github.com/tedeuxx/mhw/issues/443#issuecomment-7436052604): *"Service account
  Viewer"*, translated); the read path below is this record's proposal ~~and waits for his ratification~~.
- **Deciders:** the owner (the credential type); written by the build lane for #443
- **Date:** 2026-12-09
- **Issues:** [#443](https://github.com/tedeuxx/mhw/issues/443); seam with
  [#131](https://github.com/tedeuxx/mhw/issues/131) (the retrospective always carries the audience
  analysis) and [#8](https://github.com/tedeuxx/mhw/issues/8) (the Keychain launcher and its rotation)

## Context and problem

The `funnel-review` rite reads the site's own analytics by driving the owner's authenticated browser
(the `chrome-devtools` server, [ADR-0058](0058-chrome-devtools-is-the-one-browser-tool.md)). The owner
asked on #443 (2026-11-07, translated): *"can't we generate a GA token so you no longer need to scrape
the screen with chrome devtools in some of the loop's rites?"* On 2026-12-05 he chose the credential (translated:
*"Service account Viewer"*): a Google Cloud service account holding only the Viewer role, its key in the login Keychain.

#443 asks for one read path, either an MCP server surfaced through the existing Keychain launcher or a
script the rite runs, and for this choice and its rejected alternative to be recorded. A new tool class
and a new credential pass this repository's significance gate.

## Decision drivers

- **Least privilege, held by the credential itself.** The service account holds the Viewer role on the
  analytics property and no Google Cloud role; the only OAuth scope requested is
  `https://www.googleapis.com/auth/analytics.readonly`. A credential that cannot write bounds every
  route that uses it, including routes no permission rule sees.
- **The key never on disk in plain text** (#443, criterion 1). It lives in the login Keychain.
- **The CLI only distributes** ([CLI native baseline PRD](../mhw-product-requirements-document-cli-native-baseline.md),
  section 2, principles 3 and 4: *"No CLI in the runtime path"*; *"The CLI has one single purpose:
  managing the multi-harness configuration on a workstation."*). The same PRD keeps `mcp launch` and
  `mcp render` (section 4).
- **One tool per capability, the same in Claude Code, Codex and Kiro**
  ([ADR-0060](0060-one-tool-per-capability-github-through-gh-only.md)).
- **A missing or refused credential is a blocker reported by name, never a silent skip** (#443,
  criterion 4; #131).

## Considered options

1. **A small read-only MCP server shipped here, `src/mcp/analytics-read.js`, declared in the owner's
   local MCP definition and started by the Keychain launcher (chosen).** The launcher
   ([ADR-0017](0017-single-source-mcp-with-secret-indirection.md), `mhw mcp launch`) reads the key from
   the login Keychain when the server starts and hands it over as an environment value, so it is never
   written to a file. The server signs a JWT with the key in memory, exchanges it for a token with the
   read-only scope, and exposes one tool, `run_report` (the Data API's `runReport`), annotated
   read-only. It sends requests to exactly two URLs, the token endpoint and the property's
   `runReport`. It needs no third-party package, so no third-party code runs in the process that holds
   the key. The renderer already carries a local server to Claude
   Code, Codex, Kiro and the Claude desktop app. *Trade-off:* it is custom code, under 300 lines, where
   a vendor server exists (option 2); and the renderer does not install it, so the owner's definition
   names the file inside the installed mhw package (see Consequences).
2. **Google's own analytics MCP server, through the same launcher.** It is the vendor's, more complete,
   and maintained by someone else. *Rejected* on one point: as read from its documentation (not
   measured here), it authenticates through Application Default Credentials, which take a service-account
   key as a **file path** (`GOOGLE_APPLICATION_CREDENTIALS`) or from the `gcloud` credential file. Either
   puts the key, or a refresh token, on disk in plain text, which criterion 1 forbids, and the launcher
   hands over values, not files. **What would reverse this:** reading its authentication code and finding
   that it accepts the key's content without a file. Then it replaces option 1, and option 1's file is
   deleted. **An alternative not measured:** pointing `GOOGLE_APPLICATION_CREDENTIALS` at `/dev/fd/N`, a
   pipe the launcher would fill, keeps the key off disk if the library reads that path once and nowhere
   else; that is a hypothesis about its code, and it would also need a launcher change. Option 2 also runs
   a third-party package, fetched at start, in the process that holds the key; option 1 runs none.
3. **A script the rite runs** (an `mhw` command or a script installed with the method). *Rejected:* it
   puts the CLI in the runtime path, which the CLI native baseline PRD removes (principles 3 and 4), and
   the method installs no script since #489. A script also has to be told the period, the dimensions and
   the property each time, which the MCP tool's arguments already carry.
4. **A launcher that writes the key to a temporary file for the vendor server.** *Rejected:* a key on
   disk, however briefly, and in any backup or snapshot taken meanwhile.
5. **A policy server** ([ADR-0038](0038-chrome-devtools-mcp-at-user-scope-bounded-by-origin.md),
   `global/mcp/policy-servers.json`, the way `chrome-devtools` is rendered). *Rejected:* a policy server
   is tracked and rendered to every workstation, so it may not name a secret (the renderer refuses one),
   and this server needs the owner's key and his property id, which belong in his untracked local
   definition.
6. **Keep the browser** (status quo). *Rejected* by the owner's ask on #443. The browser stays the route
   for the post metrics (LinkedIn), which this credential does not reach.

## Decision outcome

**Chosen: option 1**, pending the owner's ratification.

- **The credential (the owner's act).** A Google Cloud service account with no project role, added to
  the analytics property with the Viewer role, and the Data API enabled on its project. Its JSON key is
  stored in the login Keychain as the generic password with service name
  `mcp.google-analytics.GA_SERVICE_ACCOUNT_KEY`, **as a one-line base64 of the JSON**, and the downloaded
  key file is deleted. No key value enters any agent context, file or repository.
- **Why base64, and how it is stored (the owner's act, in his own terminal).** The typed prompt of
  `security add-generic-password -w` reads through `getpass`, which takes at most 128 characters, and a
  service-account key is about 2,000 characters of JSON with quotes and escaped line breaks. A
  `-w <value>` or `-X <hex>` argument puts the key in a process's argv, and a value `security` returns as
  hex the launcher refuses. A one-line base64 is printable, carries no quote, and the server decodes it in
  memory (`decodeKey`; the raw JSON is accepted too). It goes in through `security`'s own command reader
  on standard input, so it is in no process's argv and not in the shell history:

  ```sh
  { printf 'add-generic-password -U -a %s -s mcp.google-analytics.GA_SERVICE_ACCOUNT_KEY -w ' "$USER"
    base64 -i "<the downloaded key file>" | tr -d '\n'; printf '\n'; } | security -i
  ```

  `printf` is a shell builtin, so its arguments start no process. **Measure it first against a throwaway
  keychain** (append ` "<throwaway>.keychain-db"` after the value on that line, then launch with
  `mhw mcp launch --keychain "<throwaway>.keychain-db" --secret
  GA_SERVICE_ACCOUNT_KEY=keychain:mcp.google-analytics.GA_SERVICE_ACCOUNT_KEY -- <node>
  <the installed mhw package>/src/mcp/analytics-read.js --check-key`), then repeat both against the login
  Keychain. `--check-key` decodes the key and signs once, locally, sending nothing, and prints
  `OK analytics key usable: …` or the `BLOCKER` line. **Not measured here:** an agent may not run
  `security add-generic-password` (the deny floor), so whether `security -i` takes a line this long is
  the owner's measurement; the base64 decoding and `--check-key` are tested with a synthetic key.
- **The definition (the owner's act, in his untracked local overlay).** One server entry, named for
  example `google-analytics`:

  ```json
  "google-analytics": {
    "description": "Site analytics, read-only (ADR-0064).",
    "command": "<the absolute path of node>",
    "args": ["<the installed mhw package>/src/mcp/analytics-read.js"],
    "env": { "GA_PROPERTY_ID": "<the property's numeric id>" },
    "secrets": { "GA_SERVICE_ACCOUNT_KEY": "keychain:mcp.google-analytics.GA_SERVICE_ACCOUNT_KEY" }
  }
  ```

  then `mhw install` (or `mhw mcp render`), and a fresh session. Measured in a throwaway home with a
  synthetic path and property: `mhw mcp render --dry-run` renders this entry for Codex and Claude Code
  as the launcher with `--secret GA_SERVICE_ACCOUNT_KEY=keychain:mcp.google-analytics.GA_SERVICE_ACCOUNT_KEY`,
  and no value. An absolute `node` path matters because a desktop app's `PATH` may not hold the shell's.
- **Blockers by name.** Every message names what failed, never a value or an upstream body. When the
  tool is absent, the server did not start: the Keychain item is missing or empty (the launcher refuses
  and names `GA_SERVICE_ACCOUNT_KEY` and its source), the definition has no entry for it, the entry names
  a server path that moved (Node exits `MODULE_NOT_FOUND`), or the session predates the last
  `mhw install`; `mhw mcp check` starts each server of the declared active set and tells these apart.
  When the server runs, an error starting with `BLOCKER` is one of three kinds:
  - **the credential**: `BLOCKER analytics credential missing`, `… credential unusable` (not a
    service-account key, cannot sign, or a foreign token endpoint), `… credential refused by <endpoint>:
    HTTP <n> <code>` (token endpoint 400, 401 or 403; Data API 401 or 403);
  - **the definition**: `BLOCKER analytics property not declared` (`GA_PROPERTY_ID` missing or not
    numeric), `… property not found: HTTP 404`;
  - **the service**: `BLOCKER analytics unreachable` (no answer) and `BLOCKER analytics service failing`
    (5xx, 429, no token, or an unreadable report). The credential is not the cause, and the rite does not
    ask the owner to store it again.

  Any other error (a 400 on the report) is a request the rite corrects and retries. The `funnel-review`
  rite routes each kind to its own blocker (its step 0).

## Consequences

- Good: the site's analytics are read with no browser, by a credential that cannot write anything.
- Good: the read is the same in the three agent harnesses on the local workstation, because it is one
  local MCP server the existing renderer carries. ADR-0060's criterion also asks for the cloud: there this
  route fails, as the browser route does, because neither the Keychain nor the owner's local definition
  reaches a cloud session; the rite reports the blocker.
- Good: the key's only home is the login Keychain; rotation is the launcher's (#8).
- Bad: custom code where a vendor server exists, and so a maintenance cost; option 2's reversal clause
  is the exit.
- Bad: the owner's definition names a path inside the installed package, under the global npm prefix
  (`npm root -g`). The one install command (#584) ends with `npm install -g`, and `npm pack --dry-run`
  ships `src/mcp/analytics-read.js`, so the path survives an `mhw update`; it moves when Node is
  reinstalled or a version manager switches Node, and then the server does not start
  (`MODULE_NOT_FOUND`) until the entry is corrected. Installing the server beside the launcher copy, as
  the renderer does for the launcher, would remove this and is not built.
- Bad: a tool call to an MCP server is not a shell command, so the deny floor does not see it
  (ADR-0060). That is acceptable here because the credential is read-only; it is the credential, not a
  permission rule, that bounds the act.
- Bad: the Keychain is macOS only, so a cloud session and the other operating systems have no route;
  there the rite reports the blocker. A Windows or Linux secret store is not covered.

## Evidence level

*Written and tested*: the server, against a stubbed `fetch` and a synthetic key generated per test run
(raw and base64), `--check-key`, the SIGUSR1 listener (no inspector opens in the process holding the
key), and through the launcher with an `env:` source standing in for the Keychain. The render dry run
covered Codex and Claude Code only. **Not measured:** no call
to Google was made, no credential exists yet, and the parity run the rite asks for (the same period's
figures through this server and through the browser) has not happened. Google's endpoints, the scope's
effect and the Viewer role's limits are *documented* (vendor documentation), not measured.

## Amendment 2026-12-24: the server left mhw, and install takes it out ([#700](https://github.com/tedeuxx/mhw/issues/700))

**Status of this amendment: accepted 2026-12-24 ([authorization](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8038442547), at the merge of the pull request that carries it).**

`src/mcp/analytics-read.js` and its tests are removed, as the ratification of 2026-12-19 decided. The project that reads
its own analytics carries its own server.

- **`mhw install` takes the server out of the MCP configuration of this machine**: Claude Code's, Claude desktop's and
  the local definition. An entry goes when it starts mhw's own copy of that file, whatever its name: the path is in
  an mhw package, or nothing is there any more and mhw's record says mhw wrote the entry. An entry that starts another
  file of that name, a site's own server for one, is named and left, and so is an entry of one project in
  `~/.claude.json`. A copy of each file is kept first, readable by the owner only. A linked file, or one mhw cannot parse, is named
  and left. `uninstall` does the same.
- **The credential stays in the Keychain.** install names the item and does not remove it.
- *Cost:* until that project has its own server, no session on this machine reads the analytics through MCP.

*Evidence level:* written and tested with synthetic configurations; not installed.

## Links

- [#443](https://github.com/tedeuxx/mhw/issues/443), the owner's decision on it, and the
  `funnel-review` skill (`method/skills/funnel-review/SKILL.md`), which applies this record.
- [ADR-0017](0017-single-source-mcp-with-secret-indirection.md) (the launcher),
  [ADR-0058](0058-chrome-devtools-is-the-one-browser-tool.md) (the browser route this narrows),
  [ADR-0060](0060-one-tool-per-capability-github-through-gh-only.md) (one tool per capability).
