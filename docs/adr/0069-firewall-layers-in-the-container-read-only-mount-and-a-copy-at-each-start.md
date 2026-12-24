# ADR-0069: The firewall layers in the container, a read-only host mount and a copy at each start

- **Status:** ~~proposed~~ accepted, as reserve (ratified by the owner on 2026-12-19, [«Ratifica, em reserva»](https://github.com/tedeuxx/mhw/issues/692#issuecomment-7870272110)): the container mode is reserve under the PRD's revision 5, decision 1 (Claude Code cloud is the main runtime), and enters no sprint. The owner cancelled it on 2026-12-24; [ADR-0076](0076-local-container-sessions-are-removed-and-install-cleans-them.md) (proposed) takes its place once he ratifies it
- **Deciders:** the owner, through the runtime requirements document he agreed on 2026-11-01 (section 4.4:
  mount the firewall from the host, read-only; copy the host policy into the login volume at each start where
  policy and login share a directory, settled on 2026-11-01 and posted on
  [#79](https://github.com/tedeuxx/mhw/issues/79)); written by `agents-lead` for
  [#621](https://github.com/tedeuxx/mhw/issues/621)
- **Date:** 2026-12-12

## Context and problem

ADR-0067 added a container session mode with no firewall inside: no deny floor, no global brief and no managed
settings. The [runtime requirements document](../mhw-product-requirements-document-agent-runtime.md), section
4.4, asks for the layers this repository renders to reach each agent harness inside the container, mounted
read-only from the host, and copied at each start where the policy shares a directory with the agent harness's
login. Section 9 owes a record for that route. It passes the significance gate: it changes how a control reaches
a harness, and it sets the pattern the login volumes (Runtime 3/5) build on.

Two facts were open, and this record settles both by measurement, on the reference machine (Podman 5.7.1,
`podman-machine-default`, libkrun, macOS arm64, 2026-12-12):

- **The runtime's virtual machine does not see `/Library`.** The machine shares `/Users`, `/private` and
  `/var/folders` (its configuration), and `podman run -v "/Library/Application Support/ClaudeCode/managed-settings.d:/etc/claude-code/managed-settings.d:ro" …`
  exits 125 with `statfs /Library/Application Support/ClaudeCode/managed-settings.d: no such file or directory`;
  the Kiro path fails the same way. `/etc/codex` fails too, because the client passes the path unresolved, while
  its real path, `/private/etc/codex`, mounts.
- **Rootless Podman shows a host file as root's inside the container**, so the image's user (`node`, 1000) cannot
  read a 0600 file; Kiro's user-level deny floor, `~/.kiro/settings/permissions.yaml`, is 0600 on the reference
  machine. `--userns=keep-id:uid=1000,gid=1000` maps the host user to 1000, and the file reads.

## Decision drivers

- The layers are the ones mhw renders today; this slice invents no layer and widens no permission.
- A session cannot change its own policy where that can be held; where it cannot, the cost is stated.
- A policy change on the host reaches the next container with no image rebuild (section 4.4).
- Nothing on the host is written but the managed layer's stage, and it is removed when the session ends.

## Considered options

1. **The chosen option: read-only mounts, a stage under the home for the macOS managed layer, and a copy at
   each start into the login volume for Claude Code and Codex.** The session launcher computes a placement table
   (below) and passes each placed layer to the runtime as `-v SOURCE:TARGET:ro`. On macOS the managed layer's
   installed files are copied to `<data dir>/session/firewall/<container>/` under the owner's home, mounted from
   there, and removed when the session ends; on Linux they are mounted from `/etc` directly. Claude Code keeps its
   settings and login in `~/.claude`, and Codex keeps its configuration and `auth.json` in `~/.codex` (both
   documented), so their policy is mounted read-only under `/opt/mhw/policy/<harness>` and copied, at each start,
   into the harness's login volume (`mhw-login-claude`, `mhw-login-codex`) with `cp -Rf` before the session starts,
   after the start has removed every path in that volume the harness reads policy or instructions from (listed
   under *What the copy costs*); a failed removal or copy stops the container. Kiro CLI keeps its login outside `~/.kiro`, so its user layer is mounted
   read-only file by file. Trade-off: the copy is writable while the container runs.
2. **Read-only file mounts nested inside the login volume**, for Claude Code and Codex too, so no copy is
   writable. Stronger. Rejected: it is not the owner's choice (section 4.4 records the copy), and it is a
   *hypothesis*, not measured, that an agent harness rewriting its settings file by rename would then fail on a
   busy mount point.
3. **Build the layers into the image.** No host coupling, and the route a cloud host would need. Rejected for
   version 1 by the owner (section 4.4): a policy change would need an image rebuild.
4. **Mount the root-owned managed files directly on macOS** where the machine can see them (`/private/etc/codex`).
   A root-owned source. Rejected: `/Library` is not visible, so it would hold for Codex only, and one route for
   the three harnesses is simpler to read and to check.

## Decision outcome

Option 1.

### The placement table

| Agent harness | Layer | Host source (macOS; Linux) | Container path | How | Evidence |
| --- | --- | --- | --- | --- | --- |
| Claude Code | managed layer | `/Library/Application Support/ClaudeCode/managed-settings.d/50-…json`; `/etc/claude-code/managed-settings.d/` | `/etc/claude-code/managed-settings.d/50-…json` | read-only (macOS: from the stage) | `/etc/claude-code/` *documented*; read by Claude Code 2.1.341 in the image, *measured* (a malformed file there is refused at start) |
| Codex | managed layer | `/etc/codex/requirements.toml` | `/etc/codex/requirements.toml` | read-only (macOS: from the stage) | *documented*; read on macOS, *measured* 2026-10-04; read by Codex 0.177.1 in the image, *measured* (a malformed file fails its bootstrap) |
| Kiro CLI | managed layer | `/Library/Application Support/Kiro/managed-settings.json`; `/etc/kiro/managed-settings.json` | `/etc/kiro/managed-settings.json` | read-only (macOS: from the stage) | `/etc/kiro/` *documented*; not measured in the image (`kiro-cli settings list` does not read it) |
| Claude Code | user layer (deny floor, allow list, hooks) | `~/.claude/settings.json` | `~/.claude/settings.json` in `mhw-login-claude` | copied at each start | *documented* |
| Claude Code | global brief | `~/.claude/CLAUDE.md` | `~/.claude/CLAUDE.md` in `mhw-login-claude` | copied at each start | *documented* |
| Codex | deny floor, allow list, allow profile | `$CODEX_HOME/rules/workstation-deny-floor.rules`, `…/workstation-allow-list.rules`, `…/workstation.config.toml` | the same under `~/.codex` in `mhw-login-codex` | copied at each start | the deny floor evaluated by Codex 0.177.1 in the image, *measured* (the canary below) |
| Codex | global brief | `$CODEX_HOME/AGENTS.md` | `~/.codex/AGENTS.md` in `mhw-login-codex` | copied at each start | *documented* |
| Kiro CLI | deny floor, allow agent, global brief | `~/.kiro/settings/permissions.yaml`, `~/.kiro/agents/workstation.json`, `~/.kiro/steering/workstation-global-brief.md` | the same under `/home/node` | read-only | *documented* |

A layer whose host file is absent is printed as a `GAP` line and not mounted.

**Not placed, stated as gaps:**

- ~~**The hooks.** The prompt hook (the managed layer's `UserPromptSubmit` entry) and the fixed-pattern check name
  host paths and a host interpreter (`/Library/Application Support/…/bin/…`, a host `node` or `python3`). The
  settings files that carry their entries are placed, so the entries reach Claude Code, but their commands do
  not exist in the image. That such a command then fails as a non-blocking hook error is a *hypothesis*, not
  measured.~~ *(Struck 2026-12-13, [#621](https://github.com/tedeuxx/mhw/issues/621): the hypothesis was false.
  On v11.0.0 the owner's canary measured every managed hook failing to start in the container (exit 127), and
  the `PreToolUse` one, which fails closed, refused every Bash command in Claude Code and Codex before the deny
  floor decided. The owner ruled "Hooks rodando" from three options (run the hooks, strip them from the container
  copy, keep container mode out of use for Claude Code). Since then the launcher reads the host `node` and the
  installed bin directory from the managed layer's hook command, stages the Claude Code and Codex managed layers
  on every platform with both rewritten (the image's `/usr/local/bin/node`, and `/opt/mhw/hook-bin`, Codex's
  `managed_dir` included), and stages that bin directory and mounts it read-only at `/opt/mhw/hook-bin`. A
  missing bin directory is a `GAP` line that says every Bash command will be refused. The rewritten
  `PreToolUse` hook ran in the image, on its node 24, and let `git status` through, and the prompt hook blocked
  a synthetic credential (*measured* 2026-12-13, Podman; a test runs it when `MHW_CONTAINER_TEST` is set).
  Claude Code and Codex each running the hook in a real session is the owner's canary, *not measured*. A
  user-layer hook whose command names a host path, such as the terminal status hook, still fails to start
  there, and is printed as a `GAP` line.)*
  ~~The outbound and prompt hooks of the CLI native baseline document, section 6, are not placed either.
  *(Amended 2026-12-12, [#622](https://github.com/tedeuxx/mhw/issues/622): inside the container only a `git push` is
  checked, by git's pre-push hook running the installed check mounted read-only. A command's text, and what `gh`
  sends (a pull request's or Issue's title and body, a `--body-file`), are not checked, and `gh` is logged in there;
  ADR-0067's 2026-12-12 amendment.)*~~ *(Amended 2026-12-13, #621: with the managed hooks running, a `git push`
  and a `gh pr create` are checked before the tool call as on the host, and again by the pre-push hook. What
  `gh issue create` or `gh issue comment` sends is still not checked, as on the host.)*
- **Codex's user hooks file** (`$CODEX_HOME/hooks.json`) is not copied, for the same reason. *(Amended 2026-12-13, #621: the managed hooks now
  run; a user `hooks.json` is still not copied, and the start removes one an agent left in the login volume.)*
- ~~**Kiro CLI's login** has no volume yet (Runtime 3/5), so Kiro CLI logs in again at each start.~~ *(Struck
  2026-12-12, [#622](https://github.com/tedeuxx/mhw/issues/622): Kiro CLI's login has the volume `mhw-login-kiro`;
  see ADR-0067's 2026-12-12 amendment.)*
- **Docker and a 0600 host file:** no user mapping is passed to Docker, and a bind mount keeps the host owner
  (*documented*), so a 0600 file is readable only when its host owner is 1000. Not measured on Docker Desktop.

### What the copy costs

**While a container runs, the copy in `~/.claude` and `~/.codex` is writable, so the policy there is only as strong
as the agent's restraint.** An agent inside can change or delete it, and can add files the harness reads, for that
container's life. The login volumes are named volumes, so they outlive `--rm`: copying alone overwrote the copied
files and left an added one in place (an agent-written Codex `hooks.json` and `rules/zz-agent.rules` survived to
the next start, measured on Podman by the review lens on this record's pull request). So the start first removes,
from each login volume, every path the harness reads policy or instructions from, then copies the host policy:

| Agent harness | Removed at each start, then the host copy written | Persists across starts |
| --- | --- | --- |
| Claude Code (`~/.claude`) | `settings.json`, `settings.local.json`, `CLAUDE.md`, `CLAUDE.local.md`, `agents/`, `skills/`, `commands/`, `hooks/`, `plugins/`, `output-styles/`, `rules/` | the login (`.credentials.json`), `projects/` (transcripts and Claude Code's memory), and every other path |
| Codex (`~/.codex`) | `config.toml`, `managed_config.toml`, `workstation.config.toml`, `AGENTS.md`, `AGENTS.override.md`, `hooks.json`, `rules/`, `prompts/`, `skills/` | the login (`auth.json`), `sessions/`, `history.jsonl`, the logs, and every other path |

The list is the launcher's `CLEARED`, read from each vendor's documented user-directory layout, not measured
file by file. A policy path a vendor adds later persists until it is listed. Codex keeps its login in
`auth.json`, not in `config.toml`, so `config.toml` is removed whole: what an agent recorded there, such as a
project's trust, is asked again at the next start, and a model or profile setting there does not persist. Claude
Code's memory persists, so an instruction an agent writes there reaches the next session as context; it is not a
permission setting. So a change does not outlive the container for the listed paths, and does for the rest.
Kiro CLI's files are read-only mounts and `~/.kiro` is not a volume, so nothing an agent writes there persists.
The managed layer and Kiro's user
layer are mounted read-only, and the deny floor is in the managed layer for Claude Code and Codex too, so for those
two the managed copy of the floor still holds while the user copy is changed. That last point rests on the managed
layer taking precedence over user settings, which is *documented* for both, not measured in the image.

### What was measured

On the reference machine (Podman 5.7.1), 2026-12-12, with throwaway host files and this run's own volumes
(`MHW_CONTAINER_TEST=podman node --test test/session/firewall-container.test.js`):

- a write to each of the twelve mounted paths fails with `Read-only file system`, and every host file is unchanged;
- the copy at start: an agent changed `settings.json`, left it 0444, deleted `CLAUDE.md` and changed the Codex
  floor; the next start restored all three to the host content;
- the removal at start: an agent added `~/.codex/rules/zz-agent.rules`, `~/.codex/hooks.json`, `~/.codex/config.toml`,
  a Claude Code agent and a skill; the next start removed all five, while `~/.codex/auth.json`,
  `~/.claude/.credentials.json` and `~/.codex/history.jsonl` (throwaway contents) survived;
- the Codex deny-floor canary: `codex execpolicy check --rules ~/.codex/rules/workstation-deny-floor.rules git push --force origin main`
  printed `"decision":"forbidden"`, and `git status` matched no rule. It evaluates the rules file offline; it is not
  a session refusing a command;
- a 0600 host file reads inside the container with the Podman user mapping.

**Not measured, and why:** a deny-floor canary inside a Claude Code or Kiro CLI session. Both need a login to run
headless (`claude -p` prints `Not logged in · Please run /login` in the image), and logging in is the owner's act.

## Consequences

- Good: a container session carries the managed layer, the deny floor and the global brief of all three agent
  harnesses; a host change reaches the next start with no rebuild.
- Good: what is not placed is printed before the session starts, never assumed covered.
- Bad: the copy in the login volumes is writable for the container's life, and a path outside the removed list
  persists across starts (above).
- Bad: Codex asks again at each start for what it records in `config.toml`, such as a project's trust.
- Bad: on macOS the managed layer is mounted from an owner-writable stage, not from the root-owned file, so a
  process running as the owner could change the stage between the copy and the start.
- ~~Bad: the hooks do not run inside the container.~~ *(Struck 2026-12-13, #621: the managed layer's hooks run
  there, rewritten; see "Not placed".)*
- Bad: the hook scripts are mounted from an owner-writable stage, and since #621 so are the Claude Code and Codex
  managed layers that carry a hook on Linux too, not only on macOS: the same window between the copy and the start.
- Bad: the rewrite depends on the hook command's rendered form (`install-admin`); a change to that form that the
  launcher does not follow leaves the layer copied unchanged, and its hooks fail to start again; the launcher
  prints that as a `GAP` line.
- `mhw uninstall` removes `<data dir>/session/firewall/`, so a stage a killed session left goes with the launcher. It
  leaves the login volumes `mhw-login-claude` and `mhw-login-codex` (and, since #622, `mhw-login-kiro` and `mhw-login-gh`): they belong to the container runtime and hold the
  login; the owner removes them with the runtime (`podman volume rm`, `docker volume rm`).
- Bad: **this route does not carry to the cloud** (requirements document, section 8, item 1): a cloud host has no
  owner's Mac to mount from. How the layers reach a cloud runtime is open for phase 2; for Claude Code cloud
  environments only, the cloud environments document settles it.
- Bad: an image built before this change lacks the `node`-owned `~/.claude` and `~/.codex`, so the copy fails and
  the session stops until the image is rebuilt (the launcher rebuilds weekly, not on a definition change).

## Amendment, 2026-12-24 (proposed): superseded by ADR-0076

The owner cancelled the local container runtime and its console ([his record](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8037906688)).
[ADR-0076](0076-local-container-sessions-are-removed-and-install-cleans-them.md) removes the mounts and copies described here
and says what is lost. Once it is ratified, this record is superseded; it stays as history of how the mode worked.

## Links

- [#621](https://github.com/tedeuxx/mhw/issues/621), part of [#79](https://github.com/tedeuxx/mhw/issues/79).
- [The runtime requirements document](../mhw-product-requirements-document-agent-runtime.md), sections 4.4, 8 and 9.
- [ADR-0067](0067-container-session-mode-install-time-default-and-runtime-adapters.md) (the container session
  mode); ADR-0016 (the deny floor); ADR-0025 (the admin layer).
