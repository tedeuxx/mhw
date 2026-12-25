# 0017 — One MCP definition, rendered per surface, with credentials read from the OS secret store at launch

- **Status:** ~~proposed~~ accepted (2026-11-17, the owner's ratification recorded on [Issue #24](https://github.com/tedeuxx/mhw/issues/24#issuecomment-6956096209); see the amendment "2026-11-17: accepted" below). The owner asked for the mechanism (Issue #8). Installing it into his real
  configuration files is his act, from his own terminal, and has not happened.
- **Date:** 2026-10-01
- **Deciders:** the owner

## Context and problem

The owner, in Issue #8: standardise workstation-level harness configuration across all surfaces
(ADR-0006). *"Observed: the same local MCP servers are configured independently in the Claude desktop
app and in Codex, and some carry credentials inline in plain-text config."* Done when *"a single-source
MCP definition (in the untracked overlay — server names and credentials never enter this public repo)
renders to each surface, credentials move to the OS secret store or to environment indirection, and
--check detects drift. Changes to the owner's real config files happen only with his go."*

ADR-0006 already listed this as a candidate control (*"a single source for MCP configuration across
surfaces, rendered into each surface's config. Not decided"*). The persistence inventory found
credential-named keys in the Codex user config (plaintext) and in the desktop app's MCP config (key
names only, `docs/persistence-inventory.md`), and found that the desktop app keeps **timestamped
backups** of that config which are never pruned.

Two facts shape the design. **This repository is public**, so the definition (server names, launch
commands) cannot live in it, and its tracked `overlay/` directory is public too. And **a credential in
a config file is a credential on disk**: in every backup of that file, in any agent context that reads
the file, and in every copy the OS makes of it.

## Decision drivers

- No server name, command or credential enters this repository. The repository ships only the generic
  mechanism and a synthetic example.
- No rendered file holds a credential value. That must be measured, not argued.
- One definition, several surfaces, and drift between them is reported (`--check`), as for ADR-0010.
- Never weaken: the renderer touches only its own entries. Every other key, server and comment in a
  surface's file survives, with a backup.
- Report each surface at its real evidence level (documented, measured, enforced).

## Considered options

1. **A JSON definition in the untracked local overlay, a renderer per surface, and a launcher that reads
   each credential from the macOS Keychain (or from a named environment variable) when the server
   starts (chosen).** The rendered configs name the launcher, the secret's NAME and its source, never a
   value. Trade-off: one more process in every secret-bearing server's start, and the Keychain read
   depends on the launching process's `HOME` (measured, below).
2. **Each surface's own environment indirection** (Codex `env_vars`, Claude Code's `${VAR}` expansion).
   No launcher. Rejected: a GUI app inherits only the login session's environment, so the secret would
   have to be set there (`launchctl setenv`), where every process of the session can read it; and the
   desktop app and Kiro document no expansion. The launcher's `env:` source keeps this available where
   it fits.
3. **The renderer reads the Keychain and writes the value into each config.** Simplest for the apps.
   Rejected: it recreates the plaintext credential the Issue exists to remove.
4. **Codex: render a separate file and include it from `config.toml`.** Rejected on measurement:
   Codex 0.155.0-alpha.16.3 accepts an `include = ["extra.toml"]` key and **silently ignores it**; the
   included file's server was absent from `codex mcp list --json` in a throwaway `CODEX_HOME`. So the
   Codex rendering is a marked block inside `config.toml`.
5. **Drive the vendors' CLIs** (`claude mcp add --scope user`, `codex mcp add`). Rejected: `claude mcp`
   is in the owner's deny list, the CLIs record no ownership (so nothing can tell a rendered entry from a
   hand one, and nothing can detect drift), and they are not idempotent syncs.
6. **Edit the TOML with a TOML-writing library.** Rejected: it is a third-party dependency, and this
   repository ships none. The standard library's `tomllib` (Python 3.11+) reads TOML, and the renderer
   uses it to prove every edit before writing.

## Decision outcome

**Chosen: option 1.**

### The definition: only in the untracked local overlay

`${XDG_DATA_HOME:-~/.local/share}/personal-multi-harness-workstation-configuration/local-overlay/mcp-servers.json`,
the same directory that already holds the clipboard guard's term list (ADR-0011), outside every
repository. `--source=FILE` points elsewhere. The renderer **refuses a definition inside a git work
tree that does not ignore it**, and `.gitignore` here ignores `mcp-servers.json` at any depth, so a
copy dropped into this repository is not committable by accident. The repository ships:

- `global/mcp/mcp_render.py`, the renderer (standard library only);
- ~~`global/mcp/mcp-launch.sh`, the launcher (POSIX `sh`);~~ the launcher, `mhw mcp launch`
  (`src/commands/mcp-launch.js`, Node, since #483; see the 2026-11-19 amendment);
- `global/mcp/mcp-servers.schema.json`, the schema (the renderer enforces the same rules itself, and a
  test keeps the two vocabularies equal);
- `global/mcp/mcp-servers.example.json`, three synthetic servers named `example-*`.

Per server: `command`, `args`, `env` (non-secret values only), `secrets` (`NAME` →
`keychain:<service>` or `env:<VAR>`), `surfaces` (default all), `not_secret`. **Checks a schema
cannot express, all loud, all naming a location and never a value:**

- **By name:** an `env` name that looks like a credential (`TOKEN`, `SECRET`, `PASSWORD`, `PWD`,
  `API_KEY`, `AUTH`, `DSN`, a `PAT` or `KEY` word such as `GH_PAT` or `STRIPE_KEY`, …) and an `args` flag
  that does (`--api-key=…`). The owner can list a reviewed name in `not_secret`.
- **By value, whatever the key is called:** an `env` value, an argument or the command carrying userinfo
  or a credential query parameter in a URL (`postgres://user:pass@…`, `?access_token=…`), an
  Authorization-style header (`Authorization: Bearer …`, `X-Api-Key: …`), a bearer or basic scheme, a
  private-key block, or a well-known token prefix (GitHub, GitLab, OpenAI-style `sk-`, Stripe, Slack,
  AWS access key id, Google API key, npm). There is no escape for these: the whole value goes into the
  Keychain under `secrets`. So a `--dry-run` or `--check` of such a definition stops at validation and
  shows nothing of it.
- **The limit, stated:** a credential with no recognisable shape, under a name that suggests nothing,
  passes. Both checks are heuristics, and the miss is silent.

Only local `stdio` servers are in the schema.

### The launcher: the value is read at process start

A server with `secrets` is rendered as `mcp-launch.sh --secret NAME=keychain:<service> … -- <command>
<args>`. The launcher reads each value (`/usr/bin/security find-generic-password -s <service> -w`, or
the named variable), exports it as `NAME`, and `exec`s the server. The value travels through the tool's
stdout into the launcher's shell, never through any process's argv. The launcher switches tracing off
before anything else, because an inherited `SHELLOPTS=xtrace`, `sh -x` or `bash -x` would otherwise
print each value to stderr, which the surfaces keep in their MCP server logs (the suite runs all three
and asserts the value never appears). `-w` prints a value that is not printable text as hex,
**byte-identical** to a printable value that happens to be hex (measured with synthetic items), so the
launcher first reads the form with `-g` and refuses the hex case with exit 3. **A missing, locked or empty secret
stops the launch** with a message naming `NAME` and its source, never the value, so the surface shows a
failed server instead of starting one without its credential. The renderer installs the launcher, with
the usual marker line, beside the other managed files. It refuses to render anything if an unmanaged
file sits at the launcher's path, because every secret-bearing entry would execute that file.

### Per surface

| Surface | File and key | How it is merged | Evidence |
| --- | --- | --- | --- |
| **Codex** CLI 0.155.0-alpha.16.3 | `${CODEX_HOME:-~/.codex}/config.toml`, `[mcp_servers.<name>]` | One block between two marker comments, always placed last. Text outside the block is never edited. Before writing, `tomllib` must show that (a) the old file minus the old block means exactly what the text outside the block means, (b) the new file minus our servers equals that outside content, and (c) each of our servers parses to exactly the intended entry. A same-named table outside the block is refused: **Codex refuses to load a config with a duplicate table** (measured: `duplicate key`, exit 1, nothing loaded). `env:` secrets are forwarded with `env_vars` | **Rendered and parsed by Codex, measured**: `codex mcp list --json` in a throwaway `CODEX_HOME` returns every rendered server with the launcher as its command, its `env` and its `env_vars`. This runs in the suite wherever `codex` is on `PATH`. **Not measured:** Codex actually spawning the launcher, which needs a signed-in session |
| Codex in the ChatGPT desktop app | the same file | — | documented to share `CODEX_HOME` (persistence inventory); not measured |
| **Claude Code** CLI | `~/.claude.json`, top-level `mcpServers` (user scope), entries with `"type": "stdio"` | JSON merge (below) | **documented**: *"User-scoped servers are stored in `~/.claude.json`"* ([MCP scopes](https://code.claude.com/docs/en/mcp)). Not measured: `claude mcp` is denied on the reference machine and a headless run needs a signed-in session. User scope is the lowest MCP scope: a project or local entry of the same name wins, whole-entry (same page) |
| **Claude desktop app** (macOS; Windows by path) | `claude_desktop_config.json` in the app's application-support directory, `mcpServers` | JSON merge | documented: macOS `~/Library/Application Support/Claude/claude_desktop_config.json`, Windows `%APPDATA%\Claude\claude_desktop_config.json` ([Connect to local MCP servers](https://modelcontextprotocol.io/docs/develop/connect-local-servers)); not measured. No Linux app is published, so Linux is skipped |
| Cowork | — | not rendered separately | **not established** whether a Cowork session starts the desktop config's local servers (ADR-0003 h4) |
| **Kiro IDE and Kiro CLI** | `~/.kiro/settings/mcp.json`, `mcpServers` | JSON merge | **documented** ([Kiro MCP configuration](https://kiro.dev/docs/mcp/configuration/): *"User Level: `~/.kiro/settings/mcp.json`"*); capped at documented, no subscription (ADR-0003). A workspace file can override it |
| ChatGPT desktop chat, claude.ai web and mobile | — | nothing | no local MCP configuration is known |
| **Remote connectors** in every Claude client | — | **not covered** | connectors run *"from Anthropic's cloud infrastructure, rather than from your local device"* (ADR-0003 h4). No local file can carry them, and the schema has no remote servers |

**The JSON merge** (Claude Code, desktop, Kiro): only `mcpServers` changes. Which entries are ours is
recorded in a manifest of names beside the launcher (`mcp-managed.json`, outside the repository), so a
server removed from the definition is removed from the surface and a hand-written server is never
touched. A same-named hand entry is refused unless it is already identical; `--adopt` replaces it
(JSON only: the TOML block cannot safely take over hand-written text). The file is re-serialized with
two-space indentation; `--dry-run` says so.

**Every surface:** a surface whose directory does not exist is skipped (the app is not installed). Each
write keeps one backup (`<file>.pmhwc-backup`), writes atomically, keeps the file's mode, and creates a
new file `0600`. An unreadable or wrongly shaped file is refused (exit 3) and left untouched.
`--dry-run` prints, per file, the servers to add, update and remove, and this project's rendered
entries. **It never prints a current value**, because a textual diff would show the neighbouring hand
entries, which may hold credentials. `--check` reports drift per file (exit 1). Exit codes are
`install.sh`'s.

### The migration helper: `--scan`, owner-run only

`mcp_render.py --scan` reads each surface's MCP section, **and each `.pmhwc-backup`**, and prints
`surface · config|backup · file · server · location`, where location is a key path (`env.X`,
`headers.Authorization`, `bearer_token`, `args[3] --api-key <value>`, `args[2] <credential-looking
value>`, a URL with userinfo or a credential-like query parameter). It applies the same value shapes as
validation, so a token under an innocuous name is listed too. It also lists any leftover
`<file>.new.<pid>` temporary copy, which an interrupted write could leave beside a config. **It never
prints a value**; a test plants seven synthetic values and asserts none reaches its output. It refuses to run when the process carries an agent session's
environment markers (`CLAUDECODE`, `CLAUDE_CODE_ENTRYPOINT`, `CODEX_SANDBOX`,
`CODEX_SANDBOX_NETWORK_DISABLED`). Like validation, it misses a credential with no recognisable name
or shape, and nothing announces that miss.

### Measured: no rendered file holds a secret value

In throwaway HOMEs on macOS (the suite, `global/mcp/mcp_render_test.py`):

1. ~~A namespaced Keychain item~~ *(struck 2026-10-05, issue #58: the test wrote the owner's real login
   Keychain. It now uses a throwaway keychain file; see the amendment below.)* A Keychain item with a
   random synthetic value is created through `security -i` on stdin,
   the definition references it, and the renderer runs. **A byte search of every file under the
   throwaway HOME** (configs, backups, manifest, launcher) **does not find the value.** The renderer's
   own output does not carry it either.
2. The rendered Codex entry is executed as Codex would execute it. A fake server hashes the variable it
   received, and the hash equals the value's: the server gets the credential that no file holds.
3. The item is deleted, and the same launch exits 3 with *"no readable Keychain item"*, without the
   value.
4. **Calibration:** the same byte search finds a value deliberately written as plain `env` (reviewed as
   `not_secret`). So the search can see a value when one is there.
5. The same, with an `env:` source, on every OS the suite runs on.

The renderer never reads a secret by construction: no code path calls the Keychain or reads an `env:`
source. A mutation that makes it do so turns the suite red (see the pull request).

**Measured surprise:** `security` resolves the user's Keychain search list from `HOME`. Under a
throwaway `HOME` the launcher found no login Keychain and refused to start the server. ~~In the test,
only the launcher runs with the real `HOME`.~~ *(Struck 2026-10-05, issue #58; see below.)* In use, a
surface that started MCP servers with a rewritten `HOME` would get a failed server, loudly. Whether any
surface does is not measured.

**Amendment 2026-10-05 (issue #58): the suite no longer touches the real Keychain.** The launcher takes
an optional `--keychain PATH` (absolute, before every `--secret`) and passes it to each `security`
read. The renderer never writes it, so in use the launcher reads the login Keychain exactly as before.

**By default, the suite never runs the real `security` binary.** `security create-keychain` adds the
new keychain to the user's search list, and a throwaway `HOME` does not prove that list is untouched,
so a throwaway keychain file alone is not isolation. The Keychain test runs against
`global/security.test.stub`, which records its argv and simulates a keychain as a JSON file. The
launcher names `/usr/bin/security` by absolute path, so a stub on `PATH` would never be reached. The
test therefore runs a copy of the launcher whose `security` calls go to the stub. The real binary
runs **only** with `PMHWC_REAL_KEYCHAIN_TESTS=1` on a GitHub Actions macOS runner, which is ephemeral.
That variable is set in `tests.yml` only.

**Either way, every keychain is a throwaway file under the test's base directory, named explicitly,
under a throwaway `HOME`.** A guard installed for the whole run refuses, before anything executes:

- the real binary, or the real launcher reading the Keychain, without the opt-in;
- a `security` call that does not name a keychain file under the base directory;
- a verb outside a short list, such as `list-keychains` or `default-keychain`;
- an inherited `HOME`;
- a Keychain launch without `--keychain`.

The guard is one module shared with the paste-filter suite, `global/keychain_test_guard.py`. This suite
adds only the launcher's checks. One test, which executes no process, is mutation-checked:

- six mutations of the shared module turn it red;
- so do four of this suite's own: either launcher read drops the path, a launch without `--keychain`
  is allowed, or the real launcher runs without the opt-in.

## Consequences

- Good: the credentials leave the config files, so they leave every later backup of those files, any
  agent context that reads them, and any accidental commit or sync of them.
- Good: one definition for four config files, with drift reported and hand-written entries untouched.
- Good: the repository holds no server name, command or credential, and the renderer refuses a
  definition that could be committed.
- **Bad, and the most important limit: the Keychain is not a wall against the same user.** An item
  created with the `security` tool is readable by that tool without a prompt, and the launcher is a
  script, so an agent running as the owner can call it (or `security`) and print a value. ADR-0016's
  deny floor denies `security find-generic-password` as a command prefix, and it already states that a
  script is not matched. So this moves credentials **out of files**; it does not protect them from a
  determined process of the same user. Creating an item with `-T ""` should make every read ask the
  owner, which would turn such a read into a visible prompt (**hypothesis, not measured**; it would also
  prompt at every server start).
- Bad: the value still ends up in the server's environment, as it did before, where a same-user process
  can inspect it.
- **Bad: what was already on disk stays there.** The renderer's own backup, the desktop app's
  timestamped backups, Time Machine and any transcript that read the old config keep the plaintext
  value. `--scan` lists the renderer's backups; the remedy for the rest is to **rotate** each migrated
  credential.
- Bad: an app that edits its own config (Codex toggling a server, the desktop app's settings) shows as
  drift, and the next install reverts it. A running app may overwrite a file the renderer just wrote, so
  the apps are quit before installing.
- Bad: Windows renders only credential-free servers (no launcher there) and is untested; Linux has
  `env:` only, no secret-store source; `install.ps1` is not extended. The Codex surface needs Python
  3.11+ (macOS's stock `/usr/bin/python3` is 3.9, so it refuses there with a message).
- Bad: a server that takes its credential as a command-line argument cannot be migrated without putting
  the value in argv, which the launcher deliberately does not do.
- Bad: the agent-session refusals read environment markers. Under them, `--scan` refuses, and an
  install refuses unless **every** write target (the launcher, the manifest, the Codex config and each
  JSON config) is inside `HOME` and `HOME` neither is nor contains the real home. `CODEX_HOME`,
  `XDG_DATA_HOME` and `APPDATA` move targets, so `HOME` alone was not the boundary (an independent review
  measured a write outside it; the suite now covers both variables). It is still a speed bump, not a
  control: a process can unset the markers. The two Codex names are strings in the shipped Codex
  binary; that a Codex session sets them is **not measured**.
- Version cut (ADR-0002): **minor**: a new control, and nothing an adopter had is weakened.

## Installing it is the owner's act

From inside an agent session the renderer refuses any write outside a throwaway `HOME`. From his own
terminal, the steps are:

1. `python3 global/mcp/mcp_render.py --scan`: the list of credential-looking keys.
2. For each credential: `security add-generic-password -s <service> -a "$USER" -w`, typing the value at
   the prompt, so it never reaches argv, the shell history or an agent.
3. Write the definition in the local overlay (start from `global/mcp/mcp-servers.example.json`).
4. Remove the hand-written Codex tables that the definition now owns. For the JSON surfaces,
   `--adopt` replaces them.
5. Quit the apps that write these files: the Claude desktop app, the ChatGPT desktop app (Codex),
   Kiro, and **every running Claude Code CLI session**, which rewrites `~/.claude.json` while it runs.
   Then `--dry-run`, install, and `--check`.
6. Delete the backups and leftover temporary copies that still hold plaintext values (`--scan` lists
   them), and rotate those credentials.

## Amendment 2026-10-13: one tracked definition beside the local one ([ADR-0038](0038-chrome-devtools-mcp-at-user-scope-bounded-by-origin.md))

The definition is no longer only in the untracked local overlay. `global/mcp/policy-servers.json` is tracked and holds
servers that carry no secret and no owner value (today `chrome-devtools`, Claude Code only). `mcp_render.py --policy`
renders it on every `mhw install`, records its names apart in the manifest, and refuses a local definition that reuses
one of them. The local definition, its secret indirection and its owner-run install are unchanged.

## Amendment 2026-10-24: the definition also names the MCP active set ([ADR-0041](0041-mcp-active-set-native-switch-off-per-harness.md))

A definition that carries an `active_set` key makes its servers the MCP active set (Issue #219): `mcp_render.py
--active`, run on every `mhw install`, turns off every other MCP server through each agent harness's own switch, and
uninstall turns them back on. Under a declared set a server's `surfaces` must include Codex, Claude Code and Kiro
(parity). Without the key, rendering is unchanged and nothing is turned off.

## Amendment 2026-11-17: accepted ([Issue #24](https://github.com/tedeuxx/mhw/issues/24#issuecomment-6956096209))

The owner ratified this record on 2026-11-17, answering a picker in session with *"Ratificar"*; the ruling is recorded on
[Issue #24](https://github.com/tedeuxx/mhw/issues/24#issuecomment-6956096209). The status moves from proposed to
accepted. Parts already struck or superseded stay so. Earlier sentences here saying the status stays
proposed, or that a part awaits ratification, are dated readings that this amendment supersedes.
Ratification changes no evidence level stated above: it installs, loads or enforces nothing.

## Amendment 2026-11-19: the launcher is Node, `mhw mcp launch` ([#483](https://github.com/tedeuxx/mhw/issues/483), S12 of #470)

`global/mcp/mcp-launch.sh` is deleted. The launcher is `src/commands/mcp-launch.js`. It runs as `mhw
mcp launch` and, in use, as the copy the renderer installs beside its other managed files
(`<data dir>/mcp-launch.mjs`, 0700, with the marker line; the unmanaged-file refusal is unchanged). A
server with secrets is now rendered as `<node> <that copy> --secret NAME=SOURCE ... -- <command>
<args>`. Node is named by absolute path, so a harness whose `PATH` has no node still starts it: the
node that runs mhw (`MHW_NODE`), rendered as node on `PATH` when that is the same file, else node on
`PATH`. With no node, or an absolute `MHW_NODE` that is not an executable file (the lookup `install.sh`
uses since #481), the render is refused (exit 2) before anything is written. The active set
(`--active`) only compares entries, so it never refuses on a node condition.

**The node path is baked into every secret-bearing entry.** If that file moves or goes away (a
Homebrew upgrade that removes a versioned Cellar path, an nvm version that is uninstalled), those
servers fail to start until the owner re-renders. It shows in the agent harness's own MCP status, and
`mcp_render.py --check` reports DRIFT, because the desired entry resolves node again. Rendering the
stable `PATH` name rather than `process.execPath`, which `bin/mhw.js` passes and which is the resolved
Cellar path, keeps a Homebrew upgrade from causing this. An nvm path is versioned either way.

An earlier release's `mcp-launch.sh` in the data directory is removed on install, after every surface
is rendered, only when it carries the marker, the run refused nothing and no surface config still
names its path. A refused surface keeps its entries, and a refused server keeps its earlier copy;
either may still start the shell launcher, so the file is then reported `KEPT`. `--check` names it
`STALE` while it exists.

Every argument and source rule, and every message naming `NAME` and its source, is the shell
launcher's, and so is every exit code except those listed in `test/golden/S12/expected-differences.json`
(a command that cannot start exits 127, and the `NODE_DEBUG` refusal exits 2). The golden transcripts
in `test/golden/S12/` hold that, with each intended difference and its reason. A `NAME` or `VAR` that
`Object.prototype` owns (`constructor`, `__proto__` and ten more) is an ordinary variable, as it was to
the shell. Two more differences, both on the server's side, are declared there:

- The shell added `PWD` (and, as bash, `SHLVL`) to the server's environment. It also let its own
  variables leak: it emptied an inherited `keychain`, overwrote `name` and removed `value`. The Node
  launcher passes the environment as it got it, plus the secrets.
- Only the signals listed below are forwarded; job-control signals stop or continue the launcher, not
  the server.

**What changed because Node cannot `exec` in place:** the launcher stays as the server's parent.

- **Stdio:** the server inherits stdin, stdout and stderr themselves, so it is still the process the
  harness talks to, byte for byte.
- **Signals:** SIGINT, SIGTERM, SIGHUP, SIGQUIT, SIGUSR1, SIGUSR2, SIGWINCH, SIGALRM and SIGPIPE are
  forwarded to the server (SIGINT, SIGTERM and SIGHUP on Windows), and its exit code is the launcher's. A server killed by a signal makes the launcher die of the same signal, except for
  SIGUSR1 and SIGPIPE: then the launcher exits 128+n. Node opens its inspector on SIGUSR1 and ignores
  SIGPIPE. The launcher always listens for SIGUSR1, so the inspector never opens in the process that
  read the secrets (an unhandled SIGUSR1 opened `127.0.0.1:9229`, measured on node 25.9).
- **No orphan:** a watcher process holds only a pipe from the launcher and the server's pid. When the
  launcher is killed in a way no handler sees, the watcher stops the server: SIGTERM, then SIGKILL two
  seconds later. It skips the SIGKILL when the server has already gone, so a reused pid is not signalled.
- **`set +x` in Node:** `NODE_DEBUG=child_process` makes node print every spawn's environment, secrets
  included (measured on node 25.9). Node reads it at startup, so the launcher refuses a launch that
  carries a secret while `NODE_DEBUG` is set.
- **`security`'s environment:** it now gets the launcher's own environment, without the values read so
  far. The shell passed them on as exported variables.

Secrets stay refused on Windows, as before; the message now says the launcher is not rendered there.

*Written and tested* (`test/mcp/launch.test.js` on the Node security stub, the Python suite on its
stub and, on the macOS CI runner, on a throwaway keychain). Not installed on the reference machine.

## Amendment 2026-11-19: the renderer is Node, `mhw mcp render` ([#484](https://github.com/tedeuxx/mhw/issues/484), S13 of #470)

`global/mcp/mcp_render.py` and its suite are deleted. The renderer is `src/render/mcp.js`, run as
`mhw mcp render` (or `node src/render/mcp.js`, which `global/install.sh` runs for `--policy` and
`--active`). The arguments, output lines, exit codes and files it writes are the original's, recorded as
golden transcripts in `test/golden/S13/` from the Python original on throwaway HOMEs and compared on
every run (`test/render/mcp-golden.test.js`). This record's decisions do not change:

- **Secret indirection is unchanged.** The definition names a secret and its source; the renderer renders
  the launcher with names only and never reads a value. `test/render/mcp.test.js` plays every parity case
  with a synthetic value in every `env:` source the cases name and finds none in any file under the
  throwaway HOME; a calibration case shows the same search finds a value that is written.
- **The Codex TOML is still edited as one marked block and proved before it is written**, now with the
  vendored smol-toml and the TOML 1.0 guard of S10 (`src/render/toml-guard.js`) where it used tomllib.
- **What differs, declared in `test/golden/S13/expected-differences.json`:** the block's opening line
  says `re-run mhw mcp render` (an existing block is reported DRIFT, no server change, by
  `mhw mcp render --check` until the owner runs it once; install does not run that mode); a TOML parse
  refusal quotes smol-toml's message instead of tomllib's; the usage lines and the POLICY line name
  `mhw mcp render`; two active-set report lines name it instead of the deleted file.
- ~~**The active set and its connection check stay Python until S14 (#485)**: `mhw mcp render --active`
  runs `global/mcp/mcp_active.py` with the python3 on PATH (SKIP, exit 2, without one; the Codex surface
  still needs 3.11+ for tomllib, as before), and that file reaches
  the renderer only through the CLI, `src/render/mcp.js --lib=<op>` (JSON in, JSON out), never by import.~~
  *Struck 2026-11-20 (#485, S14):* both are Node (`src/commands/mcp-active.js`, `mcp-connect.js`), call
  the renderer in-process, and need no python3; the `--lib` bridge is removed (ADR-0041, 2026-11-20
  amendment).
- **`global/private_copy.py` is deleted** with its last Python user; backups are written by
  `src/lib/private-copy.js`, held equal to `install.sh`'s shell form by `test/lib/private-copy.test.js`.
- The evidence against the real `security` binary is unchanged in level (the 2026-10-05 amendment): with
  `PMHWC_REAL_KEYCHAIN_TESTS=1`, set only on the ephemeral macOS GitHub Actions runner, a node:test arm of
  `test/render/mcp.test.js` runs the production launcher the renderer installs against `/usr/bin/security`
  in a throwaway keychain it creates and deletes, with a throwaway HOME. It checks that the value reaches
  only the server, that a deleted item exits 3, and that a non-printable value is refused. Every other run,
  local runs included, uses the Node security stub and never the real binary or a real Keychain.
- The credential-value and credential-name detectors use Python's whitespace set, word boundary and
  `re.I` letter sets (the tables of `src/lib/clean.js`, S15), and are held to the original patterns'
  answers recorded from CPython 3.14.6, non-ASCII input included (`test/golden/S13/credential-oracle.json`).

*Written and tested* in throwaway HOMEs (macOS locally; Linux and Windows in CI). Not installed on the
reference machine.

## Amendment 2026-12-24: mhw renders `chrome-devtools` only, and one secret declaration serves every target ([#759](https://github.com/tedeuxx/mhw/issues/759), [#701](https://github.com/tedeuxx/mhw/issues/701), [#749](https://github.com/tedeuxx/mhw/issues/749), [#750](https://github.com/tedeuxx/mhw/issues/750), accepted)

- **Status of this amendment:** accepted, on the owner's [authorization](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8038442547). It builds PRD decisions 38, 39
  and 64, decision 39's headless form for a cloud session included (item 6).

**Context.** The local definition was rendered into each surface by `mhw mcp render`, an act of the owner. The
servers he uses are now connectors of his claude.ai account, which no local file holds, so the render had
nothing left to do but `chrome-devtools`, which the tracked policy file already carries. A secret was declared
with one source, so a declaration that worked on macOS did not start on a cloud machine.

**Considered options.**

- **Chosen: remove the local render, keep the launcher.** One server is rendered, by install. Trade-off: a
  user with a local server adds it himself, with `claude mcp add`.
- **Rejected: keep the local render and take it into `mhw install`** (#750 as filed). It keeps a second
  source for servers the account already provides, and a step that must refuse inside an agent session.

**Decision.**

1. `chrome-devtools` is the only server mhw renders. `mhw install` removes each server the manifest says an
   earlier release rendered, and keeps the previous file as `<config>.pmhwc-backup`. It touches no server the
   manifest does not name. A rendered server that was changed since is kept and named (`KEPT`), and so is one
   the local definition no longer describes (absent, invalid, or without that server): nothing then says
   whether it was changed. In an agent
   session with the real home the servers stay and the line says why: the refusal of the first decision is
   unchanged.
2. `mhw mcp render` leaves the CLI and is refused by name, with the route. `src/render/mcp.js` stays as the
   program install runs. `--adopt`, `--check` and `--dry-run` of the local render are gone with it; `--scan`
   stays, run by the owner from a checkout, with its agent refusal.
3. The local definition stays only to declare the active set (ADR-0041) and is written into no file.
4. The launcher takes `NAME=env:VAR,keychain:SERVICE`: the variable where it is set and not empty, else the
   Keychain item. It prints on stderr the secret's NAME and which kind of source it used, and exits 3 when
   neither has one. No message, here or in `mhw status`, shows what a declaration holds after `env:` or
   `keychain:`: a value typed there by mistake would reach a log. A malformed declaration is refused unshown.
   That order is the only chain. Every install writes the launcher, whether or not a server uses it.
5. `mhw status` reads the servers of the workspace's `.mcp.json` and of `~/.claude.json` that start through
   the launcher (by `node`, directly, or in a `sh -c` line), and names each declared secret that is missing on
   this machine, with the fix. An entry that names the launcher in a form it cannot read is reported as not
   read; a wrapper script that calls the launcher from its own file is not seen. On macOS it asks
   the Keychain whether the item exists and does not read the value.
6. The one entry chooses its form when it starts. On Linux with neither `DISPLAY` nor `WAYLAND_DISPLAY`, a cloud
   session, it starts its own headless Chrome with a temporary profile and no login (`--headless --isolated`).
   Everywhere else it attaches to the owner's running Chrome (`--autoConnect`), as before. The two variables are
   only tested for being empty; no value of theirs reaches the command line. Where Chrome is missing the server
   still answers, so `mhw mcp check` can pass with no browser; the first tool call names the missing path.

**Consequences.**

- Good: one declaration, committed in a project, serves macOS and the cloud. An install needs no MCP command.
- Bad: removing a public command is a breaking change (`semver:major`). `mhw uninstall` keeps the
  launcher while a server in `~/.claude.json` or the desktop app's file starts through it, and names both; a
  server declared only in a project's `.mcp.json` is not seen, and stops starting. A server an agent session could not remove stays
  until the owner's next install.
- The presence check says an item exists, not that its value is well formed or that the launcher may read it.
- **The premise behind the chain:** no solution is specific to one target (the owner, 2026-12-21, on #749). It is held by a test
  that resolves one declaration on macOS and on a cloud session (`test/lib/declared-secrets.test.js`), and by `mhw status`, which
  names on each machine a declaration that has no source there. It is a report: nothing refuses such a declaration.
- mhw has no command that stores or checks the value: the owner [cut both](https://github.com/tedeuxx/mhw/issues/749#issuecomment-8073580593) on
  2026-12-25. He stores it by hand, with [the runbook](../runbooks/declared-secret.md), and a badly pasted value shows only when the server fails.

**Evidence level.** *Written and tested* in throwaway homes on Linux, with a stand-in for the Keychain. The arm
that uses the real `security` binary runs in CI on macOS only. The headless form was *measured* once, on this
cloud VM on 2026-12-24: the rendered entry started chrome-devtools-mcp 1.8.0, opened a local page and read it,
where the attach form failed for want of a running Chrome. The attach form was not opened again here. Not measured: one declaration starting a real
server on both macOS and a cloud session. Not installed.

## Links

- Issue #8. ADR-0003 (h4: connectors are cloud-side). ADR-0006 (surfaces; this record discharges its
  candidate control). ADR-0008 and `docs/persistence-inventory.md` (credential-named keys, desktop
  config backups). ADR-0010 (managed-file marker). ADR-0011 (the local overlay directory). ADR-0016
  (the deny floor and its script limit).
- `global/mcp/`, `.gitignore`, `.github/workflows/tests.yml`.
