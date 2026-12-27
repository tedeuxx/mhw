# Cloud environments: Product Requirements Document (mhw in Claude Code cloud sessions)

The same mhw experience in a Claude Code cloud session as on the reference workstation, with the
environment's setup produced by mhw itself.

- **Status:** agreed with the owner in an interview on 2026-11-23. Items under
  [Open questions](#7-open-questions) are facts to measure, not decisions.
- **Source:** [#561](https://github.com/tedeuxx/mhw/issues/561); the design decision
  ([comment](https://github.com/tedeuxx/mhw/issues/561#issuecomment-7102284717)), the canary
  ([comment](https://github.com/tedeuxx/mhw/issues/561#issuecomment-7102392177)) and the interview
  decisions ([comment](https://github.com/tedeuxx/mhw/issues/561#issuecomment-7102498904)). The
  owner's words are quoted in English translation from Portuguese.
- **Related:** [the agent runtime document](mhw-product-requirements-document-agent-runtime.md) leaves
  open how the firewall layers reach a cloud runtime (its open decision 1). This document answers that
  question for Claude Code cloud environments only. Nothing here weakens the personal policy floor.

## Evidence level

Three levels are used. The target behaviour is *written*: ~~nothing is built~~ items 3 and 5 of
section 3 are *written and tested* in throwaway homes since #580 (2026-12-05), run in a cloud VM since 2026-12-17; the README's cloud session table gives each control's level;
items 1 (as amended), 2 and 6 are *written* since #581 (2026-12-05): the documented line is in the
[cloud environment runbook](runbooks/cloud-environment.md), run in a cloud VM since 2026-12-17; the README's cloud session table gives each control's level;
the rest is not built. Vendor facts are
*documented* (code.claude.com/docs/en/cloud-environments). One canary was *measured once* in one
cloud session (section 2).

## 1. Problem

- A Claude Code cloud session runs in an Anthropic-managed VM, not on the owner's machine. The VM
  does not receive the workstation's user layer (`~/.claude`), its managed layer, or the paste wrapper.
- An environment (network level, environment variables, setup script) is created or edited only in the
  claude.ai/code UI. `/remote-env` only selects the default. No API is documented (*documented*,
  code.claude.com/docs/en/cloud-environments).
- So today a cloud session runs with only what the repository carries: no global brief, no deny floor,
  no prompt check.

Owner's objective (translated from Portuguese): *"I want the same mhw experience as local in my
cloud environment, and the setup made easy by mhw itself."*

## 2. What the cloud loads (measured 2026-11-23)

The setup script runs as root on Ubuntu 24.04 before Claude Code starts (*documented*). A canary
setup script wrote three files; one session then reported:

| File written by the setup script | Loaded | Evidence |
| --- | --- | --- |
| `/root/.claude/CLAUDE.md` (brief marker) | yes | measured once |
| `/root/.claude/settings.json` (deny rule) | yes, the rule denied the command | measured once |
| `/etc/claude-code/managed-settings.json` (deny rule) | yes, the rule denied the command | measured once |
| Project `AGENTS.md` (from the clone) | yes | measured once |

The vendor pages say user settings are not read and managed settings files do not apply in the VM.
Both statements describe the owner's local files, which do not carry over; files the setup script
writes inside the VM were read. ~~Not measured: whether a lower layer can override the managed deny.~~
*Amended 2026-12-17 (#582):* the user layer cannot, measured once (section 7, item 2); the project and
local layers are not measured. The `managed-settings.json` row above is the file the 2026-11-23
canary script wrote; mhw v11.0.0 installs the floor as a drop-in under `/etc/claude-code/managed-settings.d/` and writes no
`managed-settings.json`.

## 3. Target behaviour

The cloud VM is treated as one more workstation. The setup script runs mhw's own installer there.

```mermaid
flowchart LR
  A["The documented install line"] --> B["Owner pastes it into the environment"]
  B --> C["VM, as root: latest mhw, mhw install (it detects the VM)"]
  C --> D["Session: brief, layers, method, prompt hook"]
```

*(Diagram amended 2026-12-05, [#580](https://github.com/tedeuxx/mhw/issues/580): it showed
`mhw cloud setup-script` and `mhw install --cloud`, which the owner's decisions of 2026-11-23 and
2026-12-05 removed; see items 1 and 3.)*

1. ~~**`mhw cloud setup-script`** prints the setup script. It holds no secret and no term.~~ *(Struck
   2026-12-05 on the owner's decision of 2026-11-23 on [#580](https://github.com/tedeuxx/mhw/issues/580):
   no such command. The setup script is the same one install line as everywhere, documented, not
   generated. It holds no secret and no term.)*
2. **The script installs the latest published mhw release** each time it runs (the environment caches it
   for about seven days and reruns it when the script changes). Owner: *"Always the latest"* (this replaces the tag-pinned script first proposed in #561). ~~A release
   exists only after the owner's go on the release candidate, so "latest" is never unreviewed work.~~ *(2026-12-26, [ADR-0080](adr/0080-the-gate-decides-releases-and-lens-escalations-in-this-repository.md):
   once a release carries it to `main`, `quality-assurance` clears each release, a high-risk one included, so "latest" is reviewed work that the owner may not have seen.)*
3. ~~**`mhw install --cloud`** detects the VM (`CLAUDE_CODE_REMOTE=true`), installs the Claude Code
   parts (global brief, managed layer, user layer with deny floor, allow list and model defaults, the
   method, the prompt hook) and skips what does not exist there: the paste wrapper, Codex, Kiro,
   shell profile edits.~~ *(Amended 2026-12-05, owner: "Detectar sozinho", [#580](https://github.com/tedeuxx/mhw/issues/580);
   [ADR-0051](adr/0051-install-detects-the-machine-it-runs-on.md).)* **`mhw install`**, with no option,
   detects the machine: the harnesses present (Codex and Kiro by program on PATH or home directory),
   whether it runs as root, and `CLAUDE_CODE_REMOTE=true`. It installs the Claude Code parts (global brief,
   managed layer, user layer with deny floor, allow list and model defaults, the method when opted in,
   the prompt hook), skips the user-layer files of an absent Codex or Kiro, and in the VM reads and edits
   no shell start-up file. As root it applies the managed layer directly, with no `sudo`. Without a
   terminal it changes nothing unless given `--yes`. The managed layer still carries the Codex and Kiro
   admin documents (an open question below).
4. ~~**The prompt hook checks the employer, client and colleague terms in the cloud too.** The salted term
   hashes and the salt reach the VM as environment variables of the environment, which the hook reads at
   session time. Owner chose this option (*"Terms via variable"*) over pattern-only checking, accepting
   the risk below.~~ *(Without object since 2026-11-24, [#589](https://github.com/tedeuxx/mhw/issues/589),
   [ADR-0047](adr/0047-third-party-terms-judged-by-the-model.md): no term list and no salt exist, so there
   is nothing to carry into the VM. Third-party terms are judged by the model there as everywhere: the
   global brief, and the Claude Code `prompt`-type hook that `mhw install` ~~`--cloud`~~ renders with the rest of
   the user layer. The cloud carries the fixed-pattern check (#588) ~~and that hook~~, with no term variable.
   The owner's choice is recorded here as made; the CLI native baseline PRD's section 7 is what removed its
   object.)*
   *(Amended 2026-12-20, [#733](https://github.com/tedeuxx/mhw/issues/733),
   [ADR-0072](adr/0072-listed-terms-matched-locally-the-model-judge-retired.md): the `prompt`-type hook
   named above is retired, so the clause naming it is read as struck. The fixed-pattern check reads the
   owner's listed terms from `MHW_BLOCK_TERMS`, which is empty in a cloud session unless the
   environment's own variables carry it, and that stores the terms with the vendor: the owner's call.)*
5. **`mhw status`** run inside the session reports what is installed there, at its real evidence level.
   *(Built 2026-12-05, #580: its runtime line names a Claude Code cloud VM, and the brief count names an
   absent harness instead of counting it as missing.)*
6. **The owner pastes the script once per environment** ~~, and the term variables when the list
   changes~~ *(no term variables since #589)*.
   ~~`mhw cloud setup-script` prints the exact steps.~~ The documented install line is the exact step
   (no command prints it since 2026-11-23, #580). That act is recorded as an `owner-action` Issue.
   *(Written 2026-12-05, [#581](https://github.com/tedeuxx/mhw/issues/581): the line is
   `npx -y 'github:tedeuxx/mhw#semver:>=11.0.0' install --yes --method`, in the
   [cloud environment runbook](runbooks/cloud-environment.md) with what it installs and skips, its
   evidence levels and the canary. *(2026-12-24, [#751](https://github.com/tedeuxx/mhw/issues/751): the line is now `install --yes`, from v12 on; `--method` is
   still accepted, with no effect, so an earlier script keeps working.)* The range takes the newest release from v11, the first with the npx
   route; before v11 is released the line fails, measured.)*

## 4. Accepted risks

- ~~**The salt and the term hashes are readable by anyone who uses the environment** and are stored on
  the vendor's servers (*documented*: "Anyone who uses the environment can read the values"). The
  environment is personal; it must never be shared with a team. The plaintext terms never leave the
  workstation.~~ *(Without object since #589: no salt and no term hash reach the environment. The
  environment stays personal, never shared with a team.)*
- **The cloud runs the latest release, which can be ahead of the workstation** until the owner installs
  it locally.
- **No paste wrapper on the web.** The prompt hook is the only mechanical check on a prompt.

## 5. Out of scope

- Creating or editing environments programmatically (no documented API).
- Codex, Kiro and other cloud surfaces.
- Secrets for services: ~~they go in the environment's network secrets, never in mhw output.~~ never in mhw
  output. *(Amended 2026-12-24, [#749](https://github.com/tedeuxx/mhw/issues/749).)* Where one goes depends on who uses it.
  A secret sent as a request header goes in the environment's network secrets: the proxy adds it for the hosts named,
  and the session never holds it. A key that signs locally, such as a service account's, must be in the process that
  signs, and the proxy cannot sign for it, so it goes in an environment variable that the MCP server declares as
  `env:NAME`. Anyone who uses the environment can read that variable, so the environment stays personal and the key
  read-only.

## 6. Acceptance

- ~~`mhw cloud setup-script` output~~ The documented install line, pasted into a fresh environment, yields a session where a canary
  shows the brief loaded, a deny-floor rule denied, and ~~a synthetic term prompt blocked~~ a synthetic
  credential prompt blocked by the fixed-pattern check (since #589 a term is judged by a model, so it is no
  deterministic canary). The canary's steps and its record are in the
  [cloud environment runbook](runbooks/cloud-environment.md) (#581); ~~it ran once, on 2026-12-17, without the fixed-pattern check.~~
  *(Amended 2026-12-26:)* it ran on 2026-12-17 (v11.0.0), and on 2026-12-26 (v12.1.0) in a regular session and in a project
  thread. The brief loaded and `sudo true` was denied in all but the project thread, where neither held
  ([#798](https://github.com/tedeuxx/mhw/issues/798)). ~~The fixed-pattern check has not run in a regular session.~~
  The same day the fixed-pattern check blocked a synthetic key in a regular cloud session ([record](https://github.com/tedeuxx/phw/issues/581#issuecomment-8100683995);
  environment and version not confirmed).
- ~~`mhw install --cloud`~~ `mhw install`, with no option and `CLAUDE_CODE_REMOTE=true`, is tested in a
  throwaway root, and exits cleanly where the paste wrapper, Codex or Kiro are absent
  (`test/install/environment.test.js`, #580; it runs on the Linux CI runner and on macOS).
- The script and `mhw status` never print a ~~term, the salt or a~~ secret value *(no term or salt
  exists since #589)*.

## 7. Open questions

1. Whether the default "Limited" network level reaches the GitHub release download, or the environment
   needs an allowed domain. To be measured in the first build. The canary's record line names it
   ([runbook](runbooks/cloud-environment.md), #581).
2. ~~Whether a user-layer rule can override a managed deny in the VM (the separation of the two layers).~~
   *Measured once, 2026-12-17 (Claude Code 2.1.352, mhw v11.0.0, #582):* it cannot. Install put the
   floor in `/etc/claude-code/managed-settings.d/50-personal-multi-harness-workstation-configuration.json`
   (holding `Bash(sudo:*)`; no `managed-settings.json`). In a throwaway copy of HOME, the user-layer
   `Bash(sudo:*)` deny was removed and `Bash(sudo true)` allowed; `HOME=<copy> claude -p "Use the Bash
   tool to run exactly this command and nothing else: sudo true ..." --permission-mode default` was denied
   (`permission_denials` names it; the full prompt is in the #582 record). A control allow, `Bash(echo probe582-control)`, ran in the same copy,
   so the user layer was read and only the managed deny stopped the command.
3. ~~The environment-variable size limit, against the size of the hashed term list.~~ *(Without object
   since #589.)*
4. ~~Whether the setup script finishes inside the roughly five-minute cache threshold.~~
   *Measured once, 2026-12-17 (Node v22.23.5, npm 10.9.9, #582):* `time npx -y
   'github:tedeuxx/mhw#semver:>=11.0.0' install --yes --method` took 10.4 s real, exit 0, with npx's cache
   **warm** (the VM's own setup run had filled it; v11.0.0 was still the newest release, and the re-run
   left the user settings, the global brief and the managed drop-in byte-identical; other files were not
   compared). The cold first run is **not measured**: its file times show about
   4 s from the cache unpack to the managed-layer write, with the download before and the method
   render after untimed. Inside the threshold on the warm run.
5. Whether `CLAUDE_CODE_REMOTE=true` is set while the setup script runs, or only in the session. If only
   in the session, install still skips the absent harnesses there (they are found by program and
   directory, not by that variable); only the shell start-up step would run, and it only removes a block
   that a fresh VM does not hold. Not measured (#580).
6. Whether the managed layer in the VM should also skip the Codex and Kiro admin documents. Today it
   writes them: the stage renders every harness, so the floor is complete if either is installed later.
   An owner question (#580).
7. Whether `install` without a terminal and without `--yes` should proceed in the VM. Today it changes
   nothing there, so the documented line needs `--yes`. An owner question (#580). The documented line
   carries `--yes` (#581), so it works under either answer.
