# ADR-0067: Container session mode, an install-time default, one runtime-neutral definition and per-runtime adapters

- **Status:** ~~proposed~~ accepted, as reserve (ratified by the owner on 2026-12-19, [«Ratifica, em reserva»](https://github.com/tedeuxx/mhw/issues/692#issuecomment-7870272110)): the container mode is reserve under the PRD's revision 5, decision 1 (Claude Code cloud is the main runtime), and enters no sprint. The owner cancelled it on 2026-12-24; [ADR-0076](0076-local-container-sessions-are-removed-and-install-cleans-them.md) (proposed) takes its place once he ratifies it
- **Deciders:** the owner, through the runtime requirements document he agreed on 2026-11-01 and amended on
  2026-11-23 (on [#79](https://github.com/tedeuxx/mhw/issues/79): the install sets the default mode and each
  session can switch; the runtime is the user's choice; a compatibility layer of the shared command subset plus
  a small adapter per runtime, ratified with *"yes"*); written by `agents-lead` for
  [#620](https://github.com/tedeuxx/mhw/issues/620)
- **Date:** 2026-12-11

## Context and problem

Every agent session on this workstation runs on the host. The
[runtime requirements document](../mhw-product-requirements-document-agent-runtime.md) (section 4.1, section
4.2) asks for a second mode, a session in a local container, with Podman, Docker or an equivalent as the
user's choice, Claude Code, Codex and Kiro CLI in the image, and a base image that is an official Linux image
pinned by digest and rebuilt weekly. Its section 9 owes a record for the container mode as a supported
session mode, the install-time default and the runtime-neutral definition with its per-runtime adapters.
It passes the significance gate: it adds a tool class (a container runtime), changes how a harness is run,
and sets a pattern the console (Runtime 5/5) builds on.

## Decision drivers

- One switch per session: host stays today's behaviour, and the workstation's default is the owner's choice,
  recorded once by `mhw install`.
- No single runtime is a prerequisite; a runtime mhw has not mapped is refused, never guessed.
- The CLI only distributes (the CLI native baseline document, principles 3 and 4): no new `mhw` subcommand.
- One runtime, Node (ADR-0050): no shell or Python file.
- Reproducible builds, with the agent harnesses still kept current.

## Considered options

1. **The chosen option: a record in the local overlay, an installed launcher, one Containerfile, adapters only for
   the divergences.** `mhw install` asks host or container and Podman, Docker or another runtime, and writes
   both to `<data dir>/local-overlay/session.local.json`, the per-machine overlay outside the package; without a terminal or with
   `--yes` it records `host`, and `MHW_SESSION_MODE` and `MHW_CONTAINER_RUNTIME` answer a scripted install.
   `mhw uninstall` removes the file. `mhw install-user` places the launcher (`src/session/launcher.js`, with
   `record.js`, `runtime.js` and the definition) under `<data dir>/session/`, stamped like every managed
   file; it is run with `node`, takes `--mode=host|container`, and defaults to the record. The definition is
   `global/container/Containerfile`, passed to either runtime with `-f`; its base is
   `docker.io/library/node:24-bookworm-slim` pinned by the digest of its multi-architecture index. The agent
   harnesses are pinned too: Claude Code and Codex by exact npm version, installed with `--ignore-scripts`
   (Claude Code's own install script is then run by name, to place its platform binary), and Kiro CLI by
   version and by the SHA-256 of its archive, copied from the vendor's version index and checked before the
   archive is unpacked; no download is piped into a shell. The
   launcher drives only the shared subset (`build`, `run`, `ps`, `stop`, `rm`, `image inspect`) and rebuilds
   the image with `--no-cache` when it is more than seven days old. Trade-off: one more file the owner runs
   by path, and a record kept apart from the overlay profile, so `--overlay` does not move it.
2. **An `mhw session` subcommand.** One command to remember. Rejected: it contradicts the CLI baseline's
   rule that the CLI only distributes, and it would put the session's lifetime inside the CLI's process.
3. **A runtime-specific API client (the Docker Engine API, the Podman libpod API).** Structured answers.
   Rejected: two code paths and a socket per runtime, where the shared command line serves both
   (requirements document, section 8, item 3, gives the same reason for the console).
4. **A tag-only base, rebuilt weekly with `--pull`.** Operating-system updates arrive by themselves.
   Rejected: a build is no longer reproducible, and the base moves without review.

## Decision outcome

Option 1. The weekly rebuild, and the digest moving only through a reviewed pull request, are this slice's
choices, open to the owner's override (Issue #620, Readiness).

*Amended on the pull request (SonarCloud security findings S8482, S8543, S6505 and S6506 on the definition):* the
agent harness versions are pinned in the definition and move, like the digest, only through a reviewed pull
request. The weekly rebuild therefore no longer moves the harnesses forward; it re-runs `apt-get` against the
pinned base. This departs from the requirements document's reason for the weekly rebuild (section 4.1: it
*"picks up agent harness updates"*), and that trade is the owner's to confirm.

### The divergences, each with its evidence level

| Divergence | Podman | Docker | Evidence | Used by this launcher |
| --- | --- | --- | --- | --- |
| `image inspect --format {{.Created}}` | `2026-12-11 22:04:21.49751598 +0000 UTC` | RFC 3339, `2026-12-11T22:04:21.497Z` | Podman *measured* (5.7.1, macOS arm64, 2026-12-11); Docker *measured (CI, ubuntu-latest, once)*, run 48983202856 | yes: the weekly rebuild parses both |
| The macOS virtual machine | `podman machine inspect --format {{.State}}` prints `running` | Docker Desktop must run; `docker info` fails otherwise | Podman *measured* (5.7.1); Docker *documented* | yes: checked before a container starts, on macOS only |
| The API socket path | macOS: `podman machine inspect --format {{.ConnectionInfo.PodmanSocket.Path}}`; Linux: `$XDG_RUNTIME_DIR/podman/podman.sock` | `/var/run/docker.sock` | Podman macOS *measured* (5.7.1); the rest *documented* | no: recorded in `runtime.js` for the console |
| Rootless user mapping | `--userns=keep-id` | `--user <uid>:<gid>` | *documented* | ~~no: nothing is mounted yet (Runtime 2/5)~~ *(Amended by [ADR-0069](0069-firewall-layers-in-the-container-read-only-mount-and-a-copy-at-each-start.md), #621:)* yes for Podman, as `--userns=keep-id:uid=1000,gid=1000` (*measured*, 5.7.1); none for Docker |
| Compose | `podman compose` hands off to an external provider | `docker compose` (plugin) | *documented* | no |
| The base entrypoint | the base image's `docker-entrypoint.sh` hands an unknown first word to `node` | the same | *measured* on Podman 5.7.1; the definition sets `ENTRYPOINT []` | yes |

A runtime name without an adapter (anything but `podman` and `docker`) exits 2 with `container runtime
"NAME" is unsupported`.

### What the build measured

On the reference machine (Podman 5.7.1, `podman-machine-default`, libkrun, macOS arm64), on 2026-12-11: the
definition built from scratch, and `launcher.js --smoke --runtime=podman` printed `claude --version` →
`2.1.341 (Claude Code)`, `codex --version` → `codex-cli 0.177.1`, `kiro-cli --version` → `kiro-cli 3.10.2`, each
exit 0; a second run reused the image (`built 2026-12-11T22:04:21.497Z, less than seven days ago`). On 2026-12-12
the pinned definition was built again with Podman 5.7.1 (`--no-cache`): the Kiro CLI archive passed its SHA-256
check, a wrong SHA-256 failed the build, and the three harnesses printed `2.1.341`, `codex-cli 0.177.1` and
`kiro-cli 3.10.2`, each exit 0. Docker is *measured (CI, ubuntu-latest, once)*: `container-image` run
[48983202856](https://github.com/tedeuxx/mhw/actions/runs/48983202856), Docker 29.4.2, printed
`2.1.346 (Claude Code)`, `codex-cli 0.177.3` and `kiro-cli 3.10.2`, each exit 0. That run built the definition
before its versions were pinned, so it measured the Docker adapter and the build, not these pins.

### Amendment, 2026-12-12: which credentials enter the container, and how ([#622](https://github.com/tedeuxx/mhw/issues/622), Runtime 3/5)

Defining the container mode includes what crosses into it from the owner's home. Section 4.3 of the requirements
document settles it; this amendment records how the launcher carries it. Section 9 owes no separate record.

**Credentials enter only as named volumes, one per agent harness and one for `gh`.** No host credential file and
no keychain is mounted: a login is made once *inside* a container and kept in its volume, so a fresh container
does not ask again. Nothing else from the owner's home is mounted but the firewall's read-only layers
([ADR-0069](0069-firewall-layers-in-the-container-read-only-mount-and-a-copy-at-each-start.md)), and since this
amendment the installed outbound check (below).

| Volume | Mounted at | The credential store inside it, as each Linux build keeps it | Evidence |
| --- | --- | --- | --- |
| `mhw-login-claude` | `~/.claude` | `.credentials.json`. Claude Code on macOS keeps its login in the Keychain, which the container cannot read, so it logs in once inside the container | storage *documented*; the Keychain out of reach *assumed* (section 4.3) |
| `mhw-login-claude` | `~/.claude` | `.claude.json` (account and onboarding state), with `CLAUDE_CONFIG_DIR=/home/node/.claude` | *measured* in the image (Claude Code 2.1.341): without the variable it is written to `~/.claude.json`, outside the volume; with it, inside |
| `mhw-login-codex` | `~/.codex` | `auth.json` | *documented* |
| `mhw-login-kiro` | `~/.local/share/kiro-cli` | the `auth_kv` table of `data.sqlite3` | *read from the image*: the table exists in the database Kiro CLI 3.10.2 creates, and the key name `kirocli:odic:token` is in its binary; ~~a login is not measured~~ a device-flow login, and its survival in a fresh container on this volume, *measured* once (2026-12-12, [#623](https://github.com/tedeuxx/mhw/issues/623); macOS arm64, Podman 5.7.1, Builder ID). Its settings (`~/.kiro/settings/cli.json`) are written outside the volume (*measured*) |
| `mhw-login-gh` | `~/.config/gh` | `hosts.yml`, the token in plain text: gh 2.23.0 (the base's Debian package, added to the image) has no keyring there | *documented* |

**A login surviving a fresh container is not measured**: it needs the owner's own accounts. It is the owner check
named on #622: log in once per agent harness and once for `gh`, start a second container, and confirm no login is
asked.

**ADR-0017 does not cover these files, and this record does not claim it.** ADR-0017 keeps credentials out of the
plain-text configuration *mhw* writes. A credential file an agent harness or `gh` writes into its own volume is
not mhw's configuration: mhw neither writes nor reads it, and the `gh` token in `hosts.yml` is in plain text.

**What persists in a volume, beyond the login.** The start command clears the paths each harness reads policy
from, as ADR-0069 lists, and for `gh` its `config.yml` (aliases, which can run a shell command). In Claude Code's
`.claude.json` it removes each project's `mcpServers`, `allowedTools` and `hasTrustDialogAccepted`: every repository is
cloned to the same path, so a grant an agent made for one would otherwise apply to the next. The rest of the file,
the login included, is kept; a file that is not readable JSON stops the container before the agent harness starts,
and the file is never printed (*measured*, Podman 5.7.1). The rest persists: session history, Claude Code's memory,
Kiro CLI's conversations, and the user-scope MCP servers an agent may add to `.claude.json`. Those reach the next
container; the user layer's `deniedMcpServers`, copied at each start, still applies to them. The Kiro volume has no
cleared list: no Kiro CLI policy file was found in it.

**The repository is cloned fresh, and work leaves only by `git push`.** The launcher passes the repository
(`--repo=URL`, else the `origin` of the directory it runs in; a GitHub SSH address becomes HTTPS, because no SSH
key is in the container; any `user:password@` of a URL is dropped before it is printed or passed) as `MHW_REPO`, and the start command clones it into `/home/node/work`, the container's own
writable layer, never a mount. `--rm` and the launcher's `--stop` remove the container and the clone with it. `gh`
is git's credential helper for `https://github.com`. A failed clone is printed and the session still starts, so
`gh auth login` can run first; git never asks on a terminal during the clone.

~~Inside the container only a `git push` is checked. The agent harnesses' own hooks do not run there (their
commands name host paths, ADR-0069), so nothing checks a command's text, and nothing checks what `gh` sends: the
title and body of `gh pr create` or `gh issue create`, a `--body-file`, a comment. On the host the fixed-pattern
check covers those; in the container it does not, and this amendment puts a logged-in `gh` there. That is a gap,
not a control.~~ *(Amended 2026-12-13, [#621](https://github.com/tedeuxx/mhw/issues/621), the owner's ruling "Hooks
rodando": the managed layer's hooks now run inside the container, their host paths rewritten by the launcher
(ADR-0069), so a command's text before a `git push` or a `gh pr create` is checked there as on the host (*measured* in the image;
in a real Claude Code or Codex session, *not measured*). What `gh issue create` or a comment sends is still not checked.)* The one trigger left is git's native pre-push hook (`core.hooksPath`, written at each start). It runs a small adapter, `pre-push.js`, installed beside the
launcher, which hands the commits the push sends to the fixed-pattern check `mhw install` placed
(`<data dir>/pattern-check`, mounted read-only with its settings). It adds no check of its own, and it fails
closed: a finding, a malformed ref line, or a check that is not placed or does not finish refuses the push.
**It is a check placed, not a wall.** An agent inside the container can skip it: `git push --no-verify`; another
`core.hooksPath`, global or in the clone's own configuration; rewriting the hook file, which lives in the
container's writable home; or a `node` placed earlier on `PATH`, which the hook calls by name. The owner can also
push from his own terminal on the host. The user deny floor, copied into Claude Code's and Codex's volumes at each
start, refuses `git push --no-verify` and its listed spellings by prefix (ADR-0016); it reaches none of the other
routes.

**Open egress, stated.** The launcher passes no network argument: the container uses the runtime's default network,
as a host session uses the host's (section 4.5). **The container does not guard against exfiltration.** A session
can send anything it can read to any address. The content controls are the ones the installed baseline carries,
placed by Runtime 2/5 and this amendment: the firewall layers, and the outbound check before `git push`, which
covers neither a command's text nor what `gh` sends. The launcher prints this as an `EGRESS` line before every container session.

## Consequences

- Good: a session can run in a container on either runtime, and the default is the owner's, recorded once.
- Good: an unmapped runtime is named and refused; the shared subset keeps one code path.
- Good: the base and the agent harness versions are reproducible, and every download is verified or pinned.
- Bad: ~~**a container session carries no firewall layer yet.** No deny floor, no global brief and no managed
  settings run inside the container, and each agent harness logs in again (no login volume). That is
  section 4.3 and 4.4 of the requirements document, the following slices of #79. The launcher prints a
  `WARN` line saying so before it starts a container; until then container mode is for trying the image,
  not for real work.~~ *(Amended by [ADR-0069](0069-firewall-layers-in-the-container-read-only-mount-and-a-copy-at-each-start.md),
  #621:)* the firewall layers now reach the container, read-only or copied at each start; the hooks do not run
  inside it, ~~and Kiro CLI logs in again at each start (its login volume is Runtime 3/5).~~ *(struck 2026-12-12,
  #622: Kiro CLI's login has a volume; see the amendment above)*
- Bad: base operating-system updates arrive only when someone moves the pinned digest.
- Bad: the agent harnesses move forward only when someone moves their pins in a pull request, so a session can
  run an outdated harness; the weekly rebuild no longer updates them.
- Good: the record lives in the data directory, not in the package, so an `npm update` of mhw keeps it.
- Bad: the record is not part of the overlay profile; an overlay copied to another machine does not carry
  the session mode, and that machine's `mhw install` asks again.
- Bad: ~~Kiro CLI login inside a container is not measured (requirements document, section 8, item 2); only its
  `--version` is.~~ *(struck 2026-12-12, [#623](https://github.com/tedeuxx/mhw/issues/623): measured once, macOS
  arm64, Podman 5.7.1, Builder ID, device flow; the login and its survival in a fresh container held, so the
  launcher records Kiro CLI supported in container mode. Identity Center, Docker, the `KIRO_API_KEY` route and a
  Linux host are not measured.)*
- Good *(amendment, #622)*: each agent harness and `gh` keeps its login in a named volume, so a fresh container need
  not ask again; the clone goes with the container, and a commit that is not pushed leaves nothing behind (*measured*,
  Podman 5.7.1, with a local bare remote).
- Bad *(amendment, #622)*: the container does not guard against exfiltration (open egress); the `gh` token sits in
  plain text in its volume; only `git push` is checked inside (not a command's text, not what an authenticated `gh`
  sends), and that check can be skipped from inside; the user-scope MCP servers in `.claude.json` and the other
  non-policy paths of a volume persist across containers; whether a login survives is the owner's check, not measured.

## Amendment, 2026-12-24 (proposed): superseded by ADR-0076

The owner cancelled the local container runtime and its console ([his record](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8037906688)).
[ADR-0076](0076-local-container-sessions-are-removed-and-install-cleans-them.md) removes the launcher, the image, the question at install
and says what is lost. Once it is ratified, this record is superseded; it stays as history of how the mode worked.

## Links

- [#620](https://github.com/tedeuxx/mhw/issues/620) and, for the 2026-12-12 amendment,
  [#622](https://github.com/tedeuxx/mhw/issues/622), part of [#79](https://github.com/tedeuxx/mhw/issues/79);
  [#78](https://github.com/tedeuxx/mhw/issues/78).
- [The runtime requirements document](../mhw-product-requirements-document-agent-runtime.md), sections 4.1,
  4.2, 8 and 9.
- ADR-0050 (one runtime, Node); ADR-0057 (the CLI's six public commands); ADR-0017 (MCP credentials kept out of
  plain-text configuration by indirection, which the amendment does not extend to a harness's own volume).
