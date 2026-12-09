# ADR-0064: Site analytics are read through a read-only MCP server the Keychain launcher starts

- **Status:** proposed. The credential type is the owner's decision
  ([#443, 2026-12-05](https://github.com/tedeuxx/mhw/issues/443#issuecomment-7436052604): *"Service account
  Viewer"*); the read path below is this record's proposal and waits for his ratification.
- **Deciders:** the owner (the credential type); written by the build lane for #443
- **Date:** 2026-12-09
- **Issues:** [#443](https://github.com/tedeuxx/mhw/issues/443); seam with
  [#131](https://github.com/tedeuxx/mhw/issues/131) (the retrospective always carries the audience
  analysis) and [#8](https://github.com/tedeuxx/mhw/issues/8) (the Keychain launcher and its rotation)

## Context and problem

The `funnel-review` rite reads the site's own analytics by driving the owner's authenticated browser
(the `chrome-devtools` server, [ADR-0058](0058-chrome-devtools-is-the-one-browser-tool.md)). The owner
asked on #443 (2026-11-07, translated): *"can't we generate a GA token so you no longer need to scrape
the screen with chrome devtools in some of the loop's rites?"* On 2026-12-05 he chose the credential: a
Google Cloud service account holding only the Viewer role, its key in the login Keychain.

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
   `runReport`. It needs no third-party package. The renderer already carries a local server to Claude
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
   deleted.
3. **A script the rite runs** (an `mhw` command or a script installed with the method). *Rejected:* it
   puts the CLI in the runtime path, which the CLI native baseline PRD removes (principles 3 and 4), and
   the method installs no script since #489. A script also has to be told the period, the dimensions and
   the property each time, which the MCP tool's arguments already carry.
4. **A launcher that writes the key to a temporary file for the vendor server.** *Rejected:* a key on
   disk, however briefly, and in any backup or snapshot taken meanwhile.
5. **Keep the browser** (status quo). *Rejected* by the owner's ask on #443. The browser stays the route
   for the post metrics (LinkedIn), which this credential does not reach.

## Decision outcome

**Chosen: option 1**, pending the owner's ratification.

- **The credential (the owner's act).** A Google Cloud service account with no project role, added to
  the analytics property with the Viewer role, the Data API enabled on its project, its JSON key moved
  straight into the login Keychain as the generic password with service name
  `mcp.google-analytics.GA_SERVICE_ACCOUNT_KEY`, and the downloaded key file deleted. No key value enters
  any agent context, file or repository.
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
- **Blockers by name.** With the Keychain item missing, the launcher refuses to start the server and
  names `GA_SERVICE_ACCOUNT_KEY` and its source; the tool is then absent from the session. With the key
  refused, unusable, or the property not declared, the tool returns an error that starts with `BLOCKER`
  and names the variable, the Keychain item and the HTTP status, never a value or an upstream body. The
  `funnel-review` rite raises either as a blocker to the owner (its step 0).

## Consequences

- Good: the site's analytics are read with no browser, by a credential that cannot write anything.
- Good: the read is the same in the three agent harnesses, because it is one local MCP server the
  existing renderer carries.
- Good: the key's only home is the login Keychain; rotation is the launcher's (#8).
- Bad: custom code where a vendor server exists, and so a maintenance cost; option 2's reversal clause
  is the exit.
- Bad: the owner's definition names a path inside the installed package. A global npm install keeps
  that path stable across updates; a one-command `npx` install (#584) leaves it in npm's cache, where it
  can move. Installing the server beside the launcher copy, as the renderer does for the launcher, would
  remove this and is not built.
- Bad: a tool call to an MCP server is not a shell command, so the deny floor does not see it
  (ADR-0060). That is acceptable here because the credential is read-only; it is the credential, not a
  permission rule, that bounds the act.
- Bad: the Keychain is macOS only, so a cloud session and the other operating systems have no route;
  there the rite reports the blocker. A Windows or Linux secret store is not covered.

## Evidence level

*Written and tested*: the server, against a stubbed `fetch` and a synthetic key generated per test run,
and through the launcher with an `env:` source standing in for the Keychain. **Not measured:** no call
to Google was made, no credential exists yet, and the parity run the rite asks for (the same period's
figures through this server and through the browser) has not happened. Google's endpoints, the scope's
effect and the Viewer role's limits are *documented* (vendor documentation), not measured.

## Links

- [#443](https://github.com/tedeuxx/mhw/issues/443), the owner's decision on it, and the
  `funnel-review` skill (`method/skills/funnel-review/SKILL.md`), which applies this record.
- [ADR-0017](0017-single-source-mcp-with-secret-indirection.md) (the launcher),
  [ADR-0058](0058-chrome-devtools-is-the-one-browser-tool.md) (the browser route this narrows),
  [ADR-0060](0060-one-tool-per-capability-github-through-gh-only.md) (one tool per capability).
