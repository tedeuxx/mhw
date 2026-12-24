# Agent runtime: Product Requirements Document (container mode and web console)

Agent harness sessions that run either on the host or in a local container, orchestrated from a web
console on the owner's machine, and shaped so the same setup can later move to the cloud.

- **Status:** ~~agreed~~ cancelled by the owner on 2026-12-24 ([record](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8037906688)), with [#79](https://github.com/tedeuxx/mhw/issues/79)
  and [#624](https://github.com/tedeuxx/mhw/issues/624). The code is removed
  ([ADR-0076](adr/0076-local-container-sessions-are-removed-and-install-cleans-them.md), proposed); this document stays as
  history, and nothing below describes what mhw does now. It was agreed with the owner in an interview on 2026-11-01; amended on 2026-11-23 (session
  mode default, container runtime choice, runtime compatibility layer, see
  [Settled after the first draft](#settled-after-the-first-draft)). Items under
  [Open decisions](#8-open-decisions) are not decided.
- **Source:** [#78](https://github.com/tedeuxx/mhw/issues/78) (optional container mode) and
  [#79](https://github.com/tedeuxx/mhw/issues/79) (agent runtime of local containers, cloud-ready,
  orchestrated from a web console), and the owner interview of 2026-11-01.
- **How to read it:** this document states the target behaviour and why. Each decision carries the
  owner's words, translated to English, beside it. The order of the work will live in Issues, and the
  decision records owed by the build are named in [section 9](#9-decision-records-owed-by-the-build).
- **Parent document:** [the project requirements document](mhw-product-requirements-document-project.md).
  Nothing here weakens the personal policy floor it describes.

## Evidence level

**Everything in this document is *written*. Nothing is built, installed, loaded or enforced.** Where a
statement rests on a measurement, a vendor document or an assumption, it says which. ~~No container
image, launcher or console exists in this repository today.~~ *Amended 2026-12-11 ([#620](https://github.com/tedeuxx/mhw/issues/620)):*
the container definition, the session launcher and the install-time default are *written and tested*
([ADR-0067](adr/0067-container-session-mode-install-time-default-and-runtime-adapters.md)); the image was
built and smoke-tested once on Podman on the reference machine (*measured*). Nothing is installed there, and
no console exists.

## 1. Problem

- Agent harness sessions run today as plain terminal processes on the owner's machine, under his user.
  Each slice is isolated only by a git worktree
  ([#216](https://github.com/tedeuxx/mhw/issues/216)): one issue, one worktree.
- A session can read and write anything his user can, including other repositories and the home
  directory. Only the deny floor and each agent harness's own permission prompts stand in the way.
- Running several sessions in parallel means several terminals, each tracked by hand.
- Nothing in the current setup can move to a cloud host: it is the configuration of one Mac.

## 2. What the agent harnesses offer natively

From [the native enforcement matrix](native-enforcement-matrix.md), section *Sandbox and container
support, for #78*, re-read for this document:

| Agent harness | Native isolation | Evidence |
| --- | --- | --- |
| Claude Code | OS-level sandbox (Seatbelt on macOS, bubblewrap on Linux) and a vendor reference dev container | documented |
| Codex | OS-level sandbox; read-only mode refused a write, workspace mode also opened temporary directories | measured (0.160.0) |
| Kiro CLI | no local sandbox; sandboxed execution only for cloud sessions | documented |

**No agent harness runs a session in Podman or Docker natively.** A container mode is therefore a
launcher this repository would write. The native sandboxes stay available and are not replaced: they
work inside the process, the container works around it.

On the reference machine, Podman (5.7.1) and Podman Desktop are installed; Docker is not (checked
2026-11-01 with `podman --version` and `which docker`).

## 3. Goals

The owner's answer to *what is the container for*, translated: **"all three"**.

1. **Isolate the host.** A session sees only its own container, the mapped login state and the policy
   mounted read-only, never the rest of the home directory.
2. **Cloud portability.** The container definition and the console are shaped so that phase 2 can run
   the same sessions on a cloud host.
3. **Parallel sessions.** Several sessions run at once, each in its own container, each on one issue.

Scope of version 1: the owner chose **container mode and the web console together**, over a container
mode alone first and over relying on the native sandboxes only.

## 4. Target behaviour: container mode (#78)

### 4.1 One switch per session

- A session starts in one of two modes: **host** (today's behaviour, stays available) or
  **container**. Podman Desktop and Docker Desktop are both valid runtimes (owner, 2026-10-05, on #78:
  "leave Docker Desktop support as another valid option").
- **The install sets the default mode; each session can switch** (owner, 2026-11-23, on
  [#79](https://github.com/tedeuxx/mhw/issues/79#issuecomment-7102638662)). `mhw install` asks host or
  container and records the answer as that workstation's default, in its overlay. The owner, on the
  consequence: "I think this changes the harness configuration blueprint that mhw will manage" on each
  workstation.
- **The container runtime is the user's choice** (owner, 2026-11-23, on
  [#79](https://github.com/tedeuxx/mhw/issues/79#issuecomment-7102660246): "Podman, Docker or
  equivalents. It is the user's choice."). No single runtime is a prerequisite; the install records the
  chosen one in the overlay beside the default mode.
- **A compatibility layer covers the commands that differ between runtimes** (owner, 2026-11-23, on
  [#79](https://github.com/tedeuxx/mhw/issues/79#issuecomment-7102668595): "you should have in mhw some
  compatibility layer for the commands that differ between each container host distribution").
  Its shape, ratified by the owner on 2026-11-23
  ([#79](https://github.com/tedeuxx/mhw/issues/79#issuecomment-7103501623): "yes"): native first, mhw
  drives the
  command-line subset Podman and Docker share (`run`, `build`, `ps`, `stop`, `rm`, the Compose
  specification), and a small adapter per runtime covers only where they diverge (socket path, rootless
  user mapping, the macOS virtual machine: `podman machine` or Docker Desktop). The build is to list
  each divergence with its evidence level; ~~none is measured yet~~ *since #620 the table is in ADR-0067, the
  Podman rows measured on macOS*. An equivalent runtime mhw has not mapped is reported as unsupported,
  never guessed.
- **One runtime-neutral container definition** serves every supported runtime. Any difference between
  them is stated where it applies, never hidden.
- **Base image:** the owner chose **an official Linux image, pinned by digest, rebuilt weekly** so it
  picks up agent harness updates. The pin makes each build reproducible; the weekly rebuild is what
  moves it forward.
- **Parallel ceiling:** the owner chose **a configurable ceiling, default 3**, held in the overlay. The
  console refuses to start a session beyond it.

### 4.2 Agent harnesses in the container

- **All three command-line agent harnesses** in version 1: Claude Code, Codex and Kiro CLI, on Linux,
  each able to run headless.
- ~~**Kiro CLI login inside a container is not measured.** It is an open item to measure before Kiro is
  declared supported in container mode ([section 8](#8-open-decisions)).~~ *Measured 2026-12-12
  ([#623](https://github.com/tedeuxx/mhw/issues/623)):* Kiro CLI logs in headless in the container through
  the device flow, and the login survives a fresh container on its volume. Kiro CLI is supported in container
  mode. Measured once, on macOS arm64 with Podman 5.7.1 and a Builder ID login; Identity Center, Docker, the
  `KIRO_API_KEY` route and a Linux host are not measured.

### 4.3 What persists and what is ephemeral

Owner, translated: *"For authentication, cookies and session, mapping a volume makes sense. Git and
the rest must be ephemeral inside the container; that is one of the advantages."*

- **Persisted, in mapped volumes:** each agent harness's login and session state, and the GitHub CLI's
  login. One volume per agent harness, so a fresh container does not ask for a new login.
- **Ephemeral:** the repository is **cloned fresh inside each container** and discarded with it, along
  with every other file the session writes.
- **Work leaves the container only by `git push`.** A session that did not push left nothing behind.
- **Claude Code on macOS keeps its login in the Keychain**, which a Linux container cannot read. That
  storage is *documented* by the vendor; that the container cannot read it is *assumed* from how the
  two operating systems work; neither is *measured* here. The consequence is that Claude Code logs in
  once inside the container, and that login lives in its mapped volume.
- Built in [#622](https://github.com/tedeuxx/mhw/issues/622): the volumes, each credential store and its
  evidence level, the clone and the push route are in the 2026-12-12 amendment of
  [ADR-0067](adr/0067-container-session-mode-install-time-default-and-runtime-adapters.md).

### 4.4 The firewall inside the container

The owner chose **to mount the firewall from the host, read-only**, rather than to build it into the
image: a policy change on the host reaches the next container with no image rebuild.

- The mounted layers are the ones this repository renders today: the managed (admin) layer, the user
  layer with the deny floor, and the global brief.
- **The macOS admin paths do not exist in Linux.** The mount must place the admin layer where each
  agent harness reads it on Linux (`/etc/claude-code/` and `/etc/kiro/` are documented; Codex read
  `/etc/codex/` on this machine, measured by the 2026-10-04 canary). Where a layer cannot be placed,
  the gap is stated, never assumed covered.
- **Where the policy and the login share a directory, the policy is copied, not mounted.** On Linux,
  Claude Code keeps both its settings and its login under one user directory, so a read-only policy
  mount and a writable login volume would sit on the same path. The owner chose **to copy the host
  policy into the login volume at each container start**.
- **What the copy costs, stated plainly:** **the copy is writable, so an agent inside the container can
  alter it for that container's life.** The next container start copies the host policy again, ~~so the
  change does not outlive the container,~~ but while it runs the policy in that directory is only as
  strong as the agent's restraint. *(Struck 2026-12-12, #621: the login volume outlives the container,
  so a copy alone left an added file in place. Each start now first removes the paths each harness reads
  policy from; what is removed and what persists is listed in
  [ADR-0069](adr/0069-firewall-layers-in-the-container-read-only-mount-and-a-copy-at-each-start.md).)*
- **This is in tension with the read-only mount above, and the tension is named, not resolved.** The
  mount decision was chosen so a session cannot change its own policy; the copy reopens that for the
  layers that live in the shared directory. Which layers are copied and which stay mounted read-only is
  stated per agent harness when it is built. Built in [#621](https://github.com/tedeuxx/mhw/issues/621): the
  placement table is in [ADR-0069](adr/0069-firewall-layers-in-the-container-read-only-mount-and-a-copy-at-each-start.md)
  (Claude Code and Codex copy their user layer and brief; the managed layer and Kiro CLI's files stay read-only).
- **What the host mount costs, stated plainly:** the container is coupled to the host it runs on. **This choice
  does not carry to the cloud**: a cloud host has no owner's Mac to mount from. How the firewall layers
  reach a cloud runtime is an open decision for phase 2.

### 4.5 Network

The owner chose **open egress, as on the host today**.

- **What it costs, stated plainly:** **the container does not guard against exfiltration.** A session
  inside it can send anything it can read to any address, exactly as a host session can. The container
  isolates the host's files from the session; it does not isolate the internet from the session's
  content.
- The content controls stay what they are on the host: ~~the paste cleaning (where it applies) and the
  outbound scan (`mhw scan`) before every push and pull request.~~ *(Amended 2026-12-12,
  [#622](https://github.com/tedeuxx/mhw/issues/622): the paste wrapper and `mhw scan` left the workstation in
  #590 and #600.)* the ones the installed baseline carries: the firewall layers Runtime 2/5 places, and the
  installed fixed-pattern check, which runs before `git push` inside the container as git's pre-push hook.

### 4.6 Layer view

```mermaid
block-beta
  columns 1
  C5["Session: Claude Code · Codex · Kiro CLI"]
  C4["Repository clone (ephemeral, discarded with the container)"]
  C3["Login and session state (mapped volume per agent harness)"]
  C2["Firewall: managed layer, user layer, deny floor (from the host: read-only mount, or a copy per start)"]
  C1["Container runtime: Podman, Docker or an equivalent · vendor"]
  classDef admin fill:#F9D8C4,stroke:#D55E00,stroke-width:2px,color:#1d2228
  classDef project fill:#CDEDE2,stroke:#009E73,stroke-width:2px,color:#1d2228
  classDef user fill:#CFE3F2,stroke:#0072B2,stroke-width:2px,color:#1d2228
  classDef vendor fill:#E3E5E8,stroke:#6b7178,stroke-width:2px,color:#1d2228,stroke-dasharray:5 4
  class C5 user
  class C4 project
  class C3 user
  class C2 admin
  class C1 vendor
```

*Read bottom-up. Grey dashed: vendor. Orange: administrator only. Blue: machine user. Green: project
contributors.*

## 5. Target behaviour: the web console (#79)

### 5.1 Access

- The owner chose **localhost only**: the console listens on `127.0.0.1` and has **no login of its own
  in version 1**. Reaching the loopback interface is enough to observe and to start or stop sessions.
- **Every merge or approve action needs a passkey (WebAuthn, Touch ID).** The owner chose this so that
  a process on the host, including a host-mode agent session, cannot perform those actions by reaching
  the console. Other console actions need no extra step.
- Hosting the console in the cloud is phase 2, and it will need its own authentication then.

### 5.2 What it does

The owner chose **full orchestration** in version 1:

- **Observe:** list running sessions, their mode, issue, branch and state.
- **Session lifecycle:** start a session (host or container, defaulting to the workstation's mode) on an issue, stop it, remove its
  container.
- **Trigger the drain:** start the loop's autonomous drain over the ready queue.
- **Approve gates:** give the approvals that are the owner's, such as a high-risk PROD deployment under
  [ADR-0015](adr/0015-master-of-first-principles-ethical-locks-on-own-aims.md).
- **Merge:** the owner's merge act, under the rules in [section 6](#6-the-console-and-the-delivery-contract).
- **Open a terminal:** the owner, translated: *"it also needs a TTY session with the container, I think
  from the console."* The console opens an interactive terminal (TTY) attached to a running session's
  container.
- **Paste into that terminal is cleaned in the console.** The owner chose that a paste runs through the
  shared detection engine (the one the paste wrapper uses) before it reaches the TTY.

### 5.3 Sequence: one session, end to end

```mermaid
flowchart LR
  A["Owner starts a session in the console"] --> B["Container starts, policy mounted"]
  B --> C["Repository cloned inside"]
  C --> D["Agent works on one issue"]
  D --> E["Push and pull request into rc/next"]
  E --> F["Container discarded"]
```

## 6. The console and the delivery contract

**The console is an owner surface. It adds no new merge path for agents.**

- **Slices:** agents merge slices into `rc/next` only through the checked route
  (~~`python3 -B workspace/delivery.py merge --pr N`~~ `./mhw delivery merge --pr N` since #474), with its checks, the review gate and, on harness
  paths, the `harness-engineer` lens, exactly as [`AGENTS.md`](../AGENTS.md) states. A session running in a
  container follows the same route; the console does not shortcut it.
- **Release candidate:** `rc/next` → `main` merges only on the owner's explicit act. The console may be
  where he performs that act; it is still his act, taken by him at the console, and it goes through the
  same checked command and verifier.
- **No agent drives the console's owner actions.** No session, in a container or on the host, can merge
  or approve through the console: each such action needs the owner's passkey
  ([section 5.1](#51-access)), which no agent holds.
- **ADR-0015 holds unchanged:** recoverable work stays autonomous; a high-risk PROD change needs the
  owner's explicit approval for that exact change. An approve button is how he gives it, never a way
  around it.
- **No hook is added** for any of this. The workstation reserves hooks for existential risk.

## 7. Phase 2: the cloud, named but not designed

- The same container definition runs on a cloud host.
- The console moves off localhost and gains its own login.
- **The firewall layers need a new route**, because the host mount of
  [section 4.4](#44-the-firewall-inside-the-container) does not carry. This is open.

## 8. Open decisions

~~Nothing in the numbered list is decided for this document's runtime.~~ Items 1 and 3 are not decided for
this document's runtime. Each was written as open rather than guessed. Item 1 is settled for Claude Code cloud environments only, by another document. Item 2 was
settled by a measurement on 2026-12-12 and is struck in place.

1. **How the firewall layers reach a cloud runtime in phase 2.** Version 1 mounts them from the host,
   which a cloud host cannot do. Candidates (built into the image, fetched at start from a release,
   another route) are for a later interview. For Claude Code cloud environments only, the
   [cloud environments document](mhw-product-requirements-document-cloud-environments.md) settles it:
   the environment's setup script installs the latest mhw release inside the VM.
2. ~~**Kiro CLI login inside a container.** To be measured: whether Kiro CLI can log in headless inside a
   Linux container, and whether that login survives in a mapped volume.~~ *Settled 2026-12-12 by
   measurement; see* [Settled after the first draft](#settled-after-the-first-draft).
3. **The console's technology stack.** *A recommendation from the tech lead, not the owner's decision:*
   a small server in Python's standard library or in Node, talking to the container runtimes (Podman,
   Docker or an equivalent) through their command-line tools rather than a runtime-specific API, so one
   code path serves every runtime, with a
   browser terminal for the TTY. Reasons: this repository already ships Python scripts and an npm
   package, so no new language enters; the runtime CLIs are the runtime-neutral surface. Cost: a CLI
   wrapper is slower and less structured than an API client.

### Settled after the first draft

Five points found while writing the first draft were put to the owner and settled on 2026-11-01 (also
posted on [#79](https://github.com/tedeuxx/mhw/issues/79)). Each is now stated in the section it
belongs to:

| Point | The owner's choice | Where |
| --- | --- | --- |
| Settings and login share one directory on Linux | Copy the host policy into the login volume at each container start; the copy is writable for that container's life | [4.4](#44-the-firewall-inside-the-container) |
| Host agents reaching the console's owner actions | A passkey (WebAuthn, Touch ID) per merge or approve action; other actions need no step | [5.1](#51-access) |
| Paste in the console's terminal | Cleaned in the console by the shared detection engine before it reaches the TTY | [5.2](#52-what-it-does) |
| Parallel sessions | A configurable ceiling, default 3, held in the overlay; the console refuses beyond it | [4.1](#41-one-switch-per-session) |
| Base image | An official Linux image pinned by digest, rebuilt weekly | [4.1](#41-one-switch-per-session) |

Three more were settled on 2026-11-23 (posted on [#79](https://github.com/tedeuxx/mhw/issues/79)):

| Point | The owner's choice | Where |
| --- | --- | --- |
| Where the host or container choice lives | The install sets the workstation's default mode; each session can switch | [4.1](#41-one-switch-per-session) |
| Container runtime | The user's choice: Podman, Docker or an equivalent; none is a prerequisite | [4.1](#41-one-switch-per-session) |
| Commands that differ between runtimes | A compatibility layer: the shared command subset, plus a small adapter per runtime for the divergences (shape ratified on #79) | [4.1](#41-one-switch-per-session) |

One more was settled on 2026-12-12 by a measurement, not a choice
([#623](https://github.com/tedeuxx/mhw/issues/623)):

| Point | The result | Where |
| --- | --- | --- |
| Kiro CLI login inside a container | Supported: the device-flow login completes with no browser in the container, and a fresh container on the same volume needs no new login (Kiro CLI 3.10.2; measured once, macOS arm64, Podman 5.7.1, Builder ID; Identity Center, Docker, the `KIRO_API_KEY` route and a Linux host not measured) | [4.2](#42-agent-harnesses-in-the-container) |

## 9. Decision records owed by the build

Each of these crosses the significance gate (a new tool class or dependency, or a cross-cutting
pattern) and is owed in the same pull request as the change it justifies:

- the container mode as a supported session mode, the install-time default mode, and the
  runtime-neutral definition with its per-runtime compatibility adapters;
- the read-only host mount as the route for the firewall layers in version 1, and the writable
  per-start copy where policy and login share a directory;
- the web console as an owner surface, and the per-action passkey that keeps agents off its owner
  actions.

## 10. Related

- [#216](https://github.com/tedeuxx/mhw/issues/216): one issue per worktree, the review gate serial.
  A container per session is the same isolation one level further out.
- [#193](https://github.com/tedeuxx/mhw/issues/193): binding green evidence to the checkout, runtime and
  preview under test. A container is a runtime that evidence would need to name.
- [ADR-0015](adr/0015-master-of-first-principles-ethical-locks-on-own-aims.md): autonomy inside
  recoverable work; owner approval for high-risk PROD.
- [The native enforcement matrix](native-enforcement-matrix.md): what each agent harness enforces
  natively, including the sandbox rows for #78 and #79.
