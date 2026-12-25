# ADR-0025: Hook layers in each harness's native admin layer (workstation v2)

- **Status:** ~~proposed~~ accepted (2026-11-17, the owner's ratification recorded on [Issue #24](https://github.com/tedeuxx/mhw/issues/24#issuecomment-6962031588); see the amendment "2026-11-17: accepted" below); its restart-guard and switch parts superseded by [ADR-0028](0028-remove-restart-guard-and-expiring-switches-os-privilege-only.md) (2026-10-05)
- **Date:** 2026-10-04
- **Amends:** [ADR-0013](0013-hitl-escalation-calibration.md), [ADR-0022](0022-restart-after-active-customization-changes.md),
  [ADR-0011](0011-clipboard-prompt-anonymisation.md) (where their hooks are registered, and two v1 defects)
- **Builds on:** [ADR-0024](0024-breaking-glass-per-layer-expiring-switches.md) (switches);
  **ends, once installed and verified,** the total breaking glass of [ADR-0023](0023-breaking-glass-all-layers-native-switch.md)

## Context and problem

v1 registered the three hook layers (paste filter, HITL guard, restart guard) in user files, which any
process running as the owner can change. A defect then locked the owner out (ADR-0023). Three v1
defects were diagnosed on 2026-10-04 with read-only replays:

1. **HITL guard refused the 2-option session intake.** The exception was gated on the event `cwd`
   resolving to a git repository holding `workspace/session-policy.json`. From the multi-folder
   workspace root, which is not a repository, the intake was refused.
2. **The restart guard locked out read-only tools.** It recomputed the project part of its fingerprint
   from the hook's working directory, which follows a `cd` in Claude Code's persistent shell, and it
   denied every tool, `Read` included, on any mismatch or missing baseline.
3. **Bash command substitution was refused.** This was not v1. It is the substitution rule of the
   owner's plugin permission guard. All hooks off, `$(…)` runs. It is fixed in that plugin, not here.

Defects 1 and 2 share one cause: **workspace identity derived from the current working directory.**

## Decision drivers

- No lockout: a stale or defective state must still allow diagnosis.
- Admin-only floor where the vendor offers one (owner requirement, ADR-0024).
- Native mechanisms first; state every gap.
- Nothing new persisted: no path, no content (ADR-0008).

## Considered options

1. **Keep user-level registration and fix the defects.** Cheapest. Rejected as the end state, because
   any agent running as the owner can remove a user-level hook. It is the first rollout stage below.
2. **Admin layer registers the hooks; the scripts live in a root-owned directory (chosen).**
   - Claude Code: a `managed-settings.d/` drop-in. Documented: drop-ins merge alphabetically, hook
     lists combine across sources, and file-based managed settings are "read at startup and reloaded
     when a file changes".
   - Codex: `/etc/codex/requirements.toml` `[hooks]`, documented as "trusted by policy, and can't be
     disabled", with no `/hooks` trust step.
   - Trade-off: installing or changing it needs sudo, and a defective admin hook cannot be removed
     from the user layer. That is why read-only tools are never denied and the switches exist.
3. **`allowManagedHooksOnly` / `allow_managed_hooks_only`.** Rejected: it would also silence the
   owner's plugin and project hooks, which are his way of working (ADR-0014).

## Decision outcome

Option 2, with the defect fixes:

- ~~**HITL (defect 1):** a configured `intake_exception=Session type|Melhoria de harness|Bugfix` in
  `global/hitl.conf` holds in any directory. It is exact on header, labels and order, and
  single-select. The `session-policy.json` route stays.~~
- ~~**Restart guard (defect 2):**~~
  - ~~The project anchor is Claude Code's session-stable `CLAUDE_PROJECT_DIR`. Codex keeps its hook~~
    ~~working directory, because its shell commands are separate processes.~~
  - ~~On any non-match, `Read`, `Grep`, `Glob`, `LS`, `NotebookRead`, `TodoWrite` and~~
    ~~`AskUserQuestion` pass with a notice.~~
  - ~~So does one simple read-only shell command. It must have no shell metacharacters, start with~~
    ~~`cat`, `ls`, `head`, `tail`, `wc`, `grep`, `rg`, `pwd`, `stat` or `find`, or be~~
    ~~`git status|diff|log|show|rev-parse`, and carry no executing or writing flag.~~
  - ~~This allowlist is the owner's choice for Codex (2026-10-04), and it applies to Claude Code's Bash~~
    ~~too.~~
  - ~~The baseline is still one aggregate hash.~~
- ~~**Switches:** every layer reads its ADR-0024 switch on every call. The restart guard's SessionStart~~
  ~~message announces every switched-off layer.~~
- **Installer:** `global/install-managed.sh` renders the hook files through `install.sh` into a
  throwaway home, validates both admin documents, and prints one sudo line. That line carries the
  stage's SHA-256, and `--apply` copies the stage before verifying the copy. Then
  `install.sh --hooks=managed` removes the user-level duplicates. ~~Brief and deny floor stay at user
  level.~~ The brief stays at user level. The deny floor is also rendered into the same admin
  documents since ADR-0016's 2026-10-05 amendment (proposed); its user copy stays until that copy is
  installed and verified.
- **Kiro:** no admin layer for hooks is documented, so it has no v2 hook. It keeps the brief and the
  paste wrapper.
- **Windows:** not supported.

### Rollout (each stage a fresh session; ADR-0022)

1. `install.sh` (user level, v2 hooks), end the total breaking glass (runbook), fresh session, canary.
2. The sudo line from `install-managed.sh`, then `install.sh --hooks=managed`, fresh session, canary.

## Consequences

- Good: the three defects have regression tests, each safety assertion is mutation-checked, and the
  floor is admin-only on Claude Code and Codex.
- Good: the paste filter, HITL guard and restart guard keep running beside the owner's plugin hooks.
- Bad, open:
  - Codex. Without a `[features] hooks = true` pin, a user-level `hooks = false` may still silence the
    managed hooks. This is unmeasured, and pinning would also force the plugin's hooks on. It is a
    decision for the owner after the canary.
  - The restart-guard state, the paste-filter term list and the salt live in user-writable
    directories, so an agent could tamper with them. Accepted: these are hygiene controls, not
    anti-tamper ones.
  - The sudo line runs the repository's `install-managed.sh`. Installation trusts the checked-out
    commit, which should be a merged, released one.
- Evidence level: *written and tested* in throwaway roots and homes (`global/install-managed.test.sh`,
  CI on ubuntu and macOS). Not installed. Hot reload of the Claude drop-in and Codex managed-hook
  routing are *documented* only, not *measured* here.

## Links

- Claude Code managed settings: code.claude.com/docs/en/managed-settings
- Codex managed configuration and hooks: learn.chatgpt.com/docs/enterprise/managed-configuration, learn.chatgpt.com/docs/hooks
- Kiro hooks and governance: kiro.dev/docs/hooks, kiro.dev/docs/enterprise/governance

## Amendment 2026-10-05: restart guard and switches removed (ADR-0028)

The admin layer stays: the paste prompt hook (pending #58), the HITL picker guard (until #60) and the
deny floor are still installed there by `install-managed.sh`. The restart guard and the ADR-0024
switches are removed, and the two bullets above are struck in place
([ADR-0028](0028-remove-restart-guard-and-expiring-switches-os-privilege-only.md), owner's words quoted
there). The only way to turn an admin-layer hook off is the administrator editing or removing the
managed documents with `sudo`. "That is why read-only tools are never denied and the switches exist"
under option 2 no longer applies: no remaining hook denies a tool on configuration state. `--apply`
and `--remove` delete the restart guard and switch files an earlier release installed.

## Amendment 2026-10-05: the HITL picker guard leaves the admin layer ([Issue #60](https://github.com/tedeuxx/mhw/issues/60))

On the owner's interview of 2026-10-05 the picker guard is removed (ADR-0013, 2026-10-05 amendment)
and the session-type intake with it (ADR-0021, 2026-10-05 amendment); the "HITL (defect 1)" bullet is
struck in place. The Claude Code drop-in now registers only the paste prompt hook, beside the deny
floor. `install-managed.sh` lists `hitl-escalation-guard.sh` and `hitl.conf` as legacy files: `--check`
reports them as `STALE`, and `--apply` and `--remove` delete them. The admin layer otherwise stays as
amended above. *Written and tested* in throwaway roots; not installed.

## Amendment 2026-11-17: accepted ([Issue #24](https://github.com/tedeuxx/mhw/issues/24#issuecomment-6962031588))

The owner ratified this record on 2026-11-17, answering a picker in session with *"Todas de uma vez"*, which ratified the sixteen records listed
in the [agent's reading on Issue #24](https://github.com/tedeuxx/mhw/issues/24#issuecomment-6962024135) as they stood at `rc/next`, every part still
marked proposed; the ruling is recorded on [Issue #24](https://github.com/tedeuxx/mhw/issues/24#issuecomment-6962031588). The status moves from proposed to
accepted. Parts already struck or superseded stay so. Earlier sentences here saying the status stays
proposed, or that a part awaits ratification, are dated readings that this amendment supersedes.
Ratification changes no evidence level stated above: it installs, loads or enforces nothing.

Its restart-guard and switch parts stay superseded by [ADR-0028](0028-remove-restart-guard-and-expiring-switches-os-privilege-only.md).

## Amendment 2026-11-22: the admin hook's interpreter, and the lock-in criterion (#502, [ADR-0050](0050-one-node-runtime.md), proposed)

*S32 of #470.* The admin-layer prompt hook runs Node, not `/usr/bin/python3` (since #488 and #496). Its
JavaScript is a root-owned copy; the node and libraries it names are owner-writable on a Homebrew or nvm
install, and so are the node and the script the sudo apply line runs. The owner accepted that residual
until the end of the migration («Aceitar agora, travar no fim», PR #536). ADR-0050 carries the acceptance
criterion that locks it, states what is locked now and how `mhw status` reports the rest, and lists the
options, which are the owner's to choose and are open.

## Amendment 2026-12-19: `mhw install-user` with no `--hooks=` follows the admin layer ([Issue #714](https://github.com/tedeuxx/mhw/issues/714))

The user-layer installer defaulted to `--hooks=user` whatever the admin layer held. `mhw install`,
`update`, `check` and `status` always passed `--hooks=managed` when our stamped admin drop-in is
installed, so only a direct run hit the default: on a machine with the admin layer, `mhw install-user
--check` reported a false `DRIFT` on `~/.claude/settings.json`, and a plain `mhw install-user` wrote the
user-level hook entries and the Codex `hooks.json` again beside the admin ones. On the owner's decision
(fix A), with no `--hooks=` the mode is now derived the way those callers derive it: managed when our
stamped drop-in is under the admin root (`--managed-root`, else what `WORKSTATION_MANAGED_ROOT` or `/`
names), user otherwise; an unstamped admin layer stays user, as `mhw install` treats it. An explicit
`--hooks=user` or `--hooks=managed` wins. `--check` and `--dry-run` print one `HOOKS` line with the mode
in use and its source. The admin installer's stage render passes `--hooks=user` explicitly, since it
must render the hook files whatever this machine's admin layer holds. *Written and tested* in throwaway
roots; not installed on the reference machine.

## Amendment 2026-12-22 (~~proposed~~ accepted): the Claude Code drop-in also carries the connector acts ([Issue #755](https://github.com/tedeuxx/mhw/issues/755), [ADR-0073](0073-connector-acts-are-ruled-by-effect.md))

~~Proposed, not ratified.~~ Accepted with the merge of the pull request that marks it, under the owner's [standing authorization](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8038442547) of 2026-12-24, as it carries out decision 60 of revision 6. The drop-in holds `permissions.ask` and `autoMode` beside the hooks and
`permissions.deny`, both copied from `global/connector-acts.json`. The installer's validation accepts exactly
four top-level keys (`hooks`, `permissions`, `autoMode` and the marker) and refuses the document when either part is missing or not in
the form ADR-0073 states. The Codex `requirements.toml` and the Kiro `managed-settings.json` do not change. A
drop-in an earlier release installed reads as `DRIFT` until the admin layer is installed again. *Written and
tested* in throwaway roots; not installed on the reference machine.
