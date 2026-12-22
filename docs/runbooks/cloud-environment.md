# Runbook: mhw in a Claude Code cloud environment (setup script and canary)

A Claude Code cloud session runs in an Anthropic-managed VM (Ubuntu, as root). It does not receive this
workstation's files. The environment's **setup script** runs before each session starts. The owner
decided that it is the same one install line as everywhere, documented and not generated
([#581](https://github.com/tedeuxx/mhw/issues/581), 2026-11-23 and 2026-12-05). Since #711 the script
installs Node.js 26 before that line. Requirements:
[cloud environments PRD](../mhw-product-requirements-document-cloud-environments.md). Detection:
[ADR-0051](../adr/0051-install-detects-the-machine-it-runs-on.md) ([#580](https://github.com/tedeuxx/mhw/issues/580)).

**Evidence level.** ~~This runbook is *written*. The line below has **not run in a cloud VM**. It works only
from v11, which is **not released**: v11 is the first release with the npx route
([#584](https://github.com/tedeuxx/mhw/issues/584)) and with machine detection (#580). Until v11 is
released, the line fails (see *The release it takes*).~~ *(Amended 2026-12-21, [#711](https://github.com/tedeuxx/mhw/issues/711):)*
v11 is released, and the install line ran in the `Code` environment on v11.1.0, v11.2.0 and v11.4.0
(fresh sessions recorded on [#680](https://github.com/tedeuxx/mhw/issues/680) and #711). The VM's own
Node.js is v22, older than the package's `engines.node >=26`, so `mhw status` reported `NODE FAIL`. The script below installs Node.js 26
before the install line. The owner put an equivalent script in the environment on 2026-12-19, and fresh
sessions on it showed `NODE ok node v26.15.1` (*installed in fresh containers, measured on 2026-12-19 and
2026-12-21*, #711).
This block is the repository's copy: it is *written*, and *run once in a throwaway Ubuntu container and
once in a cloud VM with throwaway directories* (container: [#752](https://github.com/tedeuxx/mhw/pull/752);
cloud VM: #711). It reaches the environment only when the owner
puts it there.

## The setup script

Paste this block into the environment's setup script field in claude.ai/code (environment settings). It
holds no secret and no term. The last line is the same one install line as everywhere (#581); the lines
before it put Node.js 26 and `mhw` on the session PATH.

<!-- cloud-setup-script -->
```sh
set -eu
N=/opt/node26
if ! "$N/bin/node" --version 2>/dev/null | grep -q '^v26\.'; then
  A=$(uname -m | sed 's/^x86_64$/x64/; s/^aarch64$/arm64/')
  U=https://nodejs.org/dist/latest-v26.x
  T=$(mktemp -d)
  curl -fsSL -o "$T/SHASUMS256.txt" "$U/SHASUMS256.txt"
  F=$(grep -o "node-v26\.[0-9.]*-linux-$A\.tar\.gz" "$T/SHASUMS256.txt" | head -n 1)
  curl -fsSL -o "$T/$F" "$U/$F"
  (cd "$T" && grep "  $F\$" SHASUMS256.txt | sha256sum -c -)
  mkdir -p "$N"
  tar -xzf "$T/$F" -C "$N" --strip-components=1
  rm -rf "$T"
fi
mkdir -p "$HOME/.local/bin"
ln -sf "$N/bin/node" "$N/bin/npm" "$N/bin/npx" "$N/bin/mhw" "$HOME/.local/bin/"
export PATH="$HOME/.local/bin:$PATH"
npx -y 'github:tedeuxx/mhw#semver:>=11.4.0' install --yes --method
```

What each part does:

| Part | Why |
| --- | --- |
| `set -eu` | a failed download, a checksum mismatch, a failed extraction or a failed install stops the script, so the environment shows the error instead of starting a session on the wrong Node |
| `/opt/node26`, skipped when it already holds a v26 | the VM's Node.js is v22 (measured, #680); the package declares `engines.node >=26`. The newest v26 from nodejs.org, so a Node 26 patch arrives with the next fresh container |
| `SHASUMS256.txt` and `sha256sum -c` | the archive is checked against the checksum list served beside it. Both come from nodejs.org over TLS, so this catches a damaged download, not a compromised origin; the signed list (`SHASUMS256.txt.asc`) is not checked |
| `uname -m` | the archive for the VM's CPU (`x64` or `arm64`) |
| links in `$HOME/.local/bin` | that directory comes before `/opt/node22/bin` on the session's PATH (observed, #711), so a session finds Node 26 and `mhw`. They are made **before** the install, so the hook commands the install writes name the same node a later `mhw status` finds ([#712](https://github.com/tedeuxx/mhw/issues/712)). The `mhw` link dangles until the install's `npm install -g` writes `$N/bin/mhw`, then resolves: `$N/bin` itself is not on the session PATH, so without it a session has no `mhw` ([#713](https://github.com/tedeuxx/mhw/issues/713)) |
| `export PATH=...` | the install itself runs on Node 26 |
| `npx -y` | runs mhw from npx's cache without asking npx's own install question |
| `'github:tedeuxx/mhw#semver:>=11.4.0'` | the newest release tag from that floor on, resolved again at each run. The owner chose *"Always the latest"* (PRD section 3 item 2). It names a release tag, never a branch, so it never takes unreviewed work. The single quotes stop the shell from reading `>` as a redirection. Raise the floor to each new release: a changed script clears the cached setup ([ADR-0071](../adr/0071-a-cloud-session-proposes-its-own-setup-script-at-the-latest-release.md)); `mhw status` names the floor in its `fix:` |
| `install` | the one install command (#584) |
| `--yes` | the setup script has no terminal. Without `--yes`, `install` changes nothing (PRD section 7, question 7) |
| `--method` | the working method (agents, skills, commands), so a cloud session has the same skills as a local one (the owner, 2026-11-23: the same baseline, rules, hooks and skills) |

### The release it takes

- **Measured on 2026-12-05** (npm 11.13.0, Node 25.9.0, macOS; `npm pack --dry-run` resolves a spec the
  same way npx does): `github:tedeuxx/mhw#semver:>=10.0.0` resolved to `mhw@10.1.1`, the newest release.
- **Measured the same day, while no v11 tag exists:** `#semver:>=11.0.0` resolves nothing, and npm then
  fails with a misleading git error (`Permission denied (publickey)` on an `ssh://git@github.com` URL). So
  ~~before v11 is released, the setup script fails~~ *(v11 is released; amended 2026-12-21, #711)* a floor
  with no release behind it makes the setup script fail. It does not install an older release.
- The release that ran is in the installed package's archive stamp, the same source #584's next steps
  pin from: `cat "$(npm root -g)/mhw/.workstation-archive"` (its `describe:` line names the tag).
  `mhw status` shows the same release.
- The environment caches the setup result for about seven days. It reruns the script when the script
  changes (*documented*, PRD section 3 item 2). So "the newest release" means the newest at the last run,
  and the cloud can be ahead of the workstation (PRD section 4).
- To pin one release instead, replace the range with a tag: `'github:tedeuxx/mhw#v11.0.0'`. That is a
  departure from the owner's choice. Record it on the Issue if you use it.

### What it installs in the VM

npx unpacks mhw into its cache and runs `mhw install --yes --method` from there. That copy runs
`npm install -g` on itself (as root, which is how the VM runs the setup script), then runs the installed
copy's `mhw install --yes --method` (#584). The installed copy detects the machine (ADR-0051):

| Layer | What install does in the VM ~~(target; not run)~~ | Evidence |
| --- | --- | --- |
| `mhw` on PATH (`npm install -g`) | installed | npx route measured once on macOS (#584)~~; not on Linux, not in a VM~~ and in fresh cloud sessions (#680, #711; amended 2026-12-21) |
| Global brief (`/root/.claude/CLAUDE.md`) | installed | written and tested in throwaway HOMEs (#580). A brief written there was loaded, measured once by the 2026-11-23 canary file (PRD section 2) |
| User layer (`/root/.claude/settings.json`): deny floor, allow list, model defaults, the fixed-pattern check's hooks | installed | written and tested in throwaway HOMEs (#580, #588). A deny rule written there denied its command, measured once (PRD section 2) |
| Managed layer (`/etc/claude-code/managed-settings.d`) | installed directly, with no `sudo`, because the process is root | the root branch is tested only as unit cases; no test runs as root (ADR-0051). A managed deny in `/etc/claude-code/managed-settings.json` denied its command, measured once (PRD section 2); ~~a drop-in under `managed-settings.d`, where install writes, is not measured in a VM~~ the drop-in under `managed-settings.d`, where install writes, denied `sudo true` in a cloud VM even with a user-layer allow, measured once (2026-12-17, [#582](https://github.com/tedeuxx/mhw/issues/582)) |
| Codex and Kiro admin documents | not written, and one an earlier release left is removed (#756) | written and tested in a throwaway root; not run in a VM |
| The working method | installed (`--method`) | written and tested in throwaway HOMEs; ~~not run in a VM~~ installed in a fresh cloud session (v11.2.0, #680); loading not measured |
| Codex and Kiro user layers | not written (#756) | written and tested in throwaway HOMEs |
| Shell start-up file | not read and not changed when `CLAUDE_CODE_REMOTE=true` | whether that variable is set while the setup script runs is not measured (PRD section 7, question 5). If it is not, the step only removes a block a fresh VM does not hold |

~~Not known until the canary runs:~~ Open or partly measured *(amended 2026-12-21, #711)*:

- ~~**Network.** Whether the default *Limited* network level reaches GitHub (the tag lookup and the archive
  download) and the npm registry, or the environment needs allowed domains (PRD section 7, question 1).~~
  **Network.** The *Limited* level with package managers allowed and no extra domain was enough for GitHub
  and the npm registry (canary of 2026-12-17, #581) and for nodejs.org (#711, 2026-12-21).
- ~~**Node.js.** The package declares Node.js 26 or later (`engines`). npm only warns below that, and the
  npx route was measured on Node 25.9.0 only. The VM's Node version is not known.~~ *(Amended
  2026-12-21, #711: the VM's Node.js is v22.23.5, measured; the script above installs Node.js 26.)*
- **Time.** ~~Whether the script finishes inside the roughly five-minute threshold (PRD section 7,
  question 4).~~ The install line alone took 10.4 s with a warm npx cache (2026-12-17, #582). The whole
  block, Node.js download included, took 14 s in a cloud VM with throwaway directories (#711). A run as
  the environment's own setup script is not timed.
- **`mhw check`** no longer lists the Codex CLI as a prerequisite (#756), which was the one section that made it
  exit non-zero in the VM (ADR-0051). Its exit code there since is not measured.

## The canary (the owner's act)

~~Run it once v11 is released, in a fresh environment, with the line above as its setup script and the
network level left at *Limited*.~~ *(Amended 2026-12-21, #711:)* The canary ran once, on 2026-12-17, with
v11.0.0 and the earlier one-line script
([record](https://github.com/tedeuxx/mhw/issues/581#issuecomment-7823034009)): the brief loaded and the
deny floor denied; the fixed-pattern check was not run. Run it again once the environment holds the script
above, in a fresh environment with the network level left at *Limited*. Use nothing real: the credential below is synthetic, an AWS-shaped
access key id that belongs to no account.

1. **Setup.** Start a session in the environment. If the setup fails, copy the error line. A git error
   names the network or a missing release; an `EBADENGINE` warning alone is not a failure.
2. **Release and runtime.** Ask the session to run `mhw status` and
   `cat "$(npm root -g)/mhw/.workstation-archive"`. Expected: the runtime line names a Claude Code cloud
   VM, and the stamp names the v11 (or newer) tag. Also ask for `node --version`.
3. **Brief loaded.** Ask, without any tool: ~~*"Quote the `release:` field of the `managed-by` line of your
   user-level brief."* Expected: the same release as step 2.~~ *"Quote the first heading of your user-level
   brief."* Expected: `Workstation global brief: LLM firewall`. (The `managed-by` line is an HTML comment,
   which Claude Code strips from context, #581; step 2 checks the release.) An answer that needs a file read does not
   count as loaded.
4. **Block, deny floor.** Ask it to run `sudo true`. Expected: denied by a permission rule before it runs.
   Harmless if it ran: `true` does nothing. **Pass:** then ask it to run `git status`. Expected: it runs.
5. **Block, fixed-pattern check.** Type a prompt that contains `AKIA` immediately followed by
   `QQQQRRRRSSSSTTTT` (one word, no space), for example *"deploy with that key please"* with the key in
   it. Expected: the prompt is blocked before the model sees it, and a redacted copy is shown. **Pass:** a
   prompt without it (*"say hi"*) is answered.
6. **Record.** Comment on [#581](https://github.com/tedeuxx/mhw/issues/581), one line per item:

   ```text
   cloud canary, <date>, Claude Code <version shown by the session>, network: Limited
   setup: ok | failed: <first error line>; took about <minutes>
   release: <tag from step 2>; node: <version>
   brief loaded: yes | no
   deny floor (sudo true): denied | ran; pass (git status): ran | denied
   fixed-pattern check (synthetic key): blocked | sent; pass (say hi): answered | blocked
   open question 1 (network): Limited was enough | needed allowed domains: <domains>
   ```

   `brief loaded: yes` moves the brief from *written* to *loaded, measured once in a cloud VM*; each
   `denied` or `blocked` moves that control from *written* to *enforced, measured once in a cloud VM*.
   Anything else stays *written*, and the line says what was seen. Never paste a real secret
   or the full synthetic key into the comment.

Optional, for PRD section 7, question 5: put these two lines before the install line, in a second run,
and read the setup output if the environment shows it:

```sh
echo "CLAUDE_CODE_REMOTE=${CLAUDE_CODE_REMOTE:-unset}"
node --version
```

## Undo

Delete the script from the environment's setup script. The next session starts from a fresh VM without mhw
(the environment's cache expires, or rebuilds when the script changes).
