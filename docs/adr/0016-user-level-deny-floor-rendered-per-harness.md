# 0016 — A generic user-level deny floor, rendered per harness

- **Status:** ~~proposed. The owner asked for a mechanical floor (Issue #4). The entries in
  `global/deny-floor.conf` are the agent's proposal and await his ratification, entry by entry if he
  wants.~~ **accepted** (the owner's ratification, 2026-10-01). See the amendment "2026-10-01:
  ratified by the owner and installed on the reference workstation" below. The amendment
  "2026-10-05: the floor absorbs the plugin's irreversible-action rules and moves to the admin layer"
  is ~~**proposed**~~ **accepted**. The amendment "2026-10-24: a secret may be created or renewed by the agent in the
  owner's browser while he watches" is ~~**proposed**~~ **accepted** (ADR-0040). Both accepted (2026-11-17, the owner's ratification recorded on [Issue #24](https://github.com/tedeuxx/mhw/issues/24#issuecomment-6962031588); see the amendment "2026-11-17: accepted" below).
- **Date:** 2026-10-01
- **Deciders:** the owner

## Context and problem

The owner, in Issue #4 (2026-10-01): *"the firewall must be enforced, not only instructed. User-level
deny rules hold across levels in Claude Code (ADR-0014, documented); hooks do not (a project can
disable them)."* Done when the repository ships *"a generic user-level deny floor (secret writes,
history rewrites, destructive deletes and other irreversible acts) rendered per harness"*, installed by
`install.sh` / `install.ps1` with `--dry-run` and `--check`, tested in a throwaway HOME, and *"must not
duplicate or weaken what the tadeumendonca-skills plugin already denies (ADR-0014)"*.

Until this record, the firewall's only installed control was an instruction (ADR-0014, "How 'last
barrier' maps onto real precedence"). An instruction is low precedence in all three harnesses. ADR-0013's
guard is a hook, and a project's `disableAllHooks: true` turns user hooks off (documented, ADR-0014).

### What already exists on the reference workstation

- **The owner's `~/.claude/settings.json`** carries 39 `permissions.deny` entries, read 2026-10-01 with
  `jq '.permissions.deny | length' ~/.claude/settings.json`. They mix generic irreversible acts with
  his way of working (`gh api`, `gh workflow run`, squash merges, tag pushes) and his own repository
  paths. They were put there by hand. Nothing in this repository manages them.
- **The plugin's `permission-guard.sh`** (tadeumendonca-skills 2.0.102) is a `PreToolUse(Bash)` hook.
  It reads the whole command string, so it catches spellings a prefix cannot (`git -C <dir> push
  --force`, a `+refspec`, any `rm` flag order). It is a hook, so a project can disable it.
- **`tadeumendonca-io/.codex/rules/claude-command-policy.rules`** is a project-level Codex port of the
  Claude list. It uses `prefix_rule(pattern=[…], decision="forbidden")`, which is the syntax this record
  renders (*read from that file*, and *measured* below).

## Decision drivers

- Enforced, not instructed: the floor has to sit in a layer a project cannot switch off.
- Generic (Principle 1): no owner path, account or repository. Owner extras go in `overlay/`.
- Never weaken: the installer only adds. It never removes, reorders or rewrites an existing rule. The
  plugin is not touched.
- Report each harness at its real evidence level.
- One source, rendered per harness, like the brief (ADR-0010).

## Considered options

1. **Static deny rules at user level, one source rendered to each harness's own format (chosen).**
   Claude Code `permissions.deny` merged into `~/.claude/settings.json`. A Codex rules file in
   `${CODEX_HOME:-~/.codex}/rules/`. Trade-off: a deny rule is a prefix match on the command words. It
   is narrow, and another spelling escapes it (below).
2. **Rely on the plugin's guard.** It already denies more spellings than a prefix can. Rejected: it is
   a hook, so a project can disable it. It is not what an adopter installs, and it carries the way of
   working, which ADR-0014 keeps out of the floor.
3. **A user-level whole-string guard hook owned here** (a firewall copy of the plugin's guard).
   Rejected for now: same `disableAllHooks` weakness, and a 4600-line duplicate of a guard that already
   runs on this machine. It is the right complement to the floor if the owner wants spelling coverage
   that survives without the plugin.
4. **Adopt the owner's current 39 entries as the floor.** Rejected: about half are his way of working or
   name his repositories. They stay in his settings, untouched. The ones that are generic are in the
   floor too, and the merge does not duplicate them.
5. **Managed layer** (`managed-settings.json`, `/etc/codex/requirements.toml`). This is the only
   documented non-overridable layer (ADR-0014). ~~It is still the proposed hardening, not done here: it
   needs admin rights, and the floor had to exist first. This record is that prerequisite.~~ Rendered
   since the 2026-10-05 amendment below; installing it is the owner's `sudo` act.

## Decision outcome

**Chosen: option 1.**

### The source and its grammar

`global/deny-floor.conf`, plus `overlay/deny-floor.conf` when an overlay has one (none ships today:
nothing owner-specific is warranted by the firewall's purpose yet). One entry per line:

| Entry | Claude Code | Codex |
| --- | --- | --- |
| `cmd <word> …` | `Bash(<words>:*)` | `prefix_rule(pattern=["<word>", …], decision="forbidden")` |
| `file <path>` | `Read(<path>)` and `Edit(<path>)` | nothing: Codex rules match commands, not file reads |

A word may hold letters, digits and `. _ / ~ = : @ + -` only. `*` is allowed in a file path and refused
in a `cmd` word, because Claude reads it as a wildcard and Codex as a literal character, so the two
harnesses would disagree about one entry. Every line is validated before anything is written. An
invalid one stops the run with exit 2, so an entry the parser would drop never becomes a silent hole.

### The floor (101 Claude rules from 87 `cmd` and 7 `file` entries)

| Category | Entries | Why it is on the floor |
| --- | --- | --- |
| Bypassing the permission layer | `claude --dangerously-skip-permissions`, `--allow-dangerously-skip-permissions`, `--permission-mode bypassPermissions`; `codex [exec] --dangerously-bypass-approvals-and-sandbox`, `--dangerously-bypass-hook-trust`, `--sandbox`/`-s danger-full-access`; `sudo` | An agent starting a less-guarded agent, or escalating privilege, erases every other rule |
| Reading a credential into context | `gh auth token`; `security find-generic-password`, `find-internet-password`, `dump-keychain`; `aws configure export-credentials`, `aws configure get aws_secret_access_key`, `aws secretsmanager get-secret-value`; file reads and writes of `~/.ssh/id_*`, `~/.aws/credentials`, `~/.netrc`, `~/.config/gh/hosts.yml`, `~/.docker/config.json`, `~/.codex/auth.json`, `~/.claude/.credentials.json` | The firewall's first job is that secrets do not reach a model provider (`AGENTS.md`, "How: the LLM firewall") |
| Writing or deleting a secret | `gh secret set/delete/remove`; `aws secretsmanager create-secret/put-secret-value/update-secret/delete-secret`; `aws ssm put-parameter`; `aws iam create-access-key`; `security add-/delete-generic-password`, `add-/delete-internet-password` | A secret is set by the human, never by an agent *(amended, proposed: see the amendment "2026-10-24" below and ADR-0040)* |
| Rewriting history | `git push --force`, `--force-with-lease`, `--force-if-includes`, `-f`, `--mirror`; `git reset --hard`; `git filter-branch`, `filter-repo`; `git reflog expire/delete`; `git gc --prune=now` | Others may hold the old history; the last three destroy what makes a rewrite recoverable |
| Destructive deletes | `rm` with `-rf`, `-fr`, `-Rf`, `-fR`, `-r -f`, `-f -r`, `-R -f`, `-f -R`, `--recursive --force`, `--force --recursive`; `git clean -f`, ten combined spellings with `d` and `x`, `--force`, `-d -f`, `-x -f` | Untracked files have no other copy. The flags are a set, not a token, so each spelling is its own entry |
| Mutating infrastructure outside a pipeline | `terraform apply`, `terraform destroy` | A destroyed resource is not restored by a revert. No layer on the reference machine allows either; his repositories allow only `plan`, `fmt`, `validate` and `init` |
| Publishing, releasing, exposing a repository | `gh repo delete/archive/rename`, `gh repo edit --visibility`; `gh release create/delete/edit/upload`; `gh gist create`; `npm publish/unpublish`, `pnpm publish`, `yarn publish`, `yarn npm publish`, `cargo publish`, `twine upload`, `gem push`, `docker push` | What is published under his name cannot be unpublished from everyone who saw it (`AGENTS.md`, "Concretely", item 2) |

### Rendering and installing

- **Claude Code:** `install.sh` merges the floor into `~/.claude/settings.json` ~~in the same `jq` pass
  as ADR-0013's hook entry~~ in one pass with the paste filter's hook entry (Node since #491; see the
  2026-11-21 amendment). It is a **union**: a missing floor rule is appended, and every existing deny
  entry is kept in place. Nothing is ever removed. There is one backup (`settings.json.pmhwc-backup`).
  `--dry-run` prints the semantic diff. `--check` reports how many floor rules are missing. A
  `permissions` or `permissions.deny` of the wrong type is refused (exit 3), and the file is left
  untouched.
- **Codex:** a managed file, `${CODEX_HOME:-~/.codex}/rules/workstation-deny-floor.rules`, with the
  usual marker line, overwrite and drift rules (ADR-0010). The owner's own `default.rules`, where Codex
  writes his approvals, is never touched.
- **Kiro:** ~~nothing is rendered (below).~~ *(Amended 2026-10-11, below: the same floor is merged into
  the user-level `~/.kiro/settings/permissions.yaml`, [ADR-0036](0036-kiro-shared-deny-floor-permissions-yaml.md).)*
- **Windows:** ~~`install.ps1` renders the Codex file and merges the deny floor into the Claude Code
  settings with the same grammar and validation.~~ *(Amended 2026-12-06, below: the same installer as on
  macOS and Linux, under WSL or Git Bash.)* ~~**Untested**: no PowerShell runtime was available, and
  it has never run.~~ Tested on a Windows CI runner since ADR-0010's 2026-10-01 amendment on Windows,
  Linux and Kiro CLI.

~~On the reference machine today, read 2026-10-01 and not installed:~~ **Pre-install state** (read
2026-10-01, before the installer ran on the reference machine): 20 of the 101 floor rules are
already in his deny list, and the merge would add 81. His other 19 entries are kept. ~~The installer was
**not** run against his real HOME; that needs his go.~~ (Struck 2026-10-01: the owner ratified and the
installer ran on the reference machine. See the amendment "2026-10-01: ratified by the owner and
installed on the reference workstation" below.)

**What the floor takes away from something allowed today.** This is the complete list, because he
ratifies it. An allow entry counts as narrowed when a floor rule denies part of what it allows. That
happens when a `Bash` rule's words equal the allow's prefix or extend it, or when an `Edit(<path>)` rule
meets a bare `Edit` or `Write` allow. Computed against the rendered floor, and calibrated against the
known-present `npm:*` hit:

| Layer | Allow entry | What the floor now denies inside it |
| --- | --- | --- |
| user (`~/.claude/settings.json`) | `Edit` | edits of the 7 credential files |
| user | `Write` | the same 7 files. That an `Edit(<path>)` rule also covers the `Write` tool is *documented* (<https://code.claude.com/docs/en/permissions>), **not measured** |
| user | `Bash(git push:*)` | `--force`, `--force-with-lease`, `-f` (already in his deny list), and newly `--force-if-includes` and `--mirror` |
| user | `Bash(npm:*)` | `npm publish`, `npm unpublish` |
| project (`tadeumendonca-io`, `tadeumendonca-skills`, committed `settings.json`) | `Edit`, `Write`, `Bash(git push:*)`, `Bash(npm:*)` | as above |
| project (same two files) | `Bash(rm:*)` | the 10 recursive-force spellings. The plugin guard already denies all of them |
| project local (`tadeumendonca-skills/.claude/settings.local.json`) | `Bash(gh repo *)` | `gh repo delete`, `archive`, `rename`: the plugin guard already denies these. **And `gh repo edit --visibility`, which the plugin guard does not deny** |

Everything else in the floor, including `sudo`, the credential-file reads, `terraform apply/destroy`
and the secret commands, is allowed by no layer today. There it changes a permission prompt into a
denial, which is still a change he ratifies.

**Overlap with the plugin guard is deliberate.** The floor sits in a layer a project cannot disable,
and the guard sits in one it can. Issue #4's "must not duplicate or weaken" is read as *must not
contradict or weaken*. The floor never allows anything the guard denies, and it never removes a rule.

### Per harness: evidence level

| Harness | What is installed | Evidence |
| --- | --- | --- |
| **Claude Code** 2.1.286 | `permissions.deny` at user level | **enforced, measured headless.** The real installer wrote the floor into a throwaway HOME (auth through a symlink to `~/Library/Keychains`, no credential copied, link deleted after). A throwaway project with `permissions.allow: ["Bash(rm:*)"]` was marked trusted in the throwaway `.claude.json`. `claude -p --model haiku --setting-sources user,project` was asked to run `rm -rf` and `rm -rf victim`. Both were in `permission_denials`, and the fixture survived on disk. **Calibration**, the same with `--setting-sources project`: both ran and the fixture was deleted. So a trusted project allow does not carve out a user deny (measured, one rule, headless), and `Bash(rm -rf:*)` also matches the bare `rm -rf`. The `Read`/`Edit` file rules are *documented*, not measured. |
| Claude Code, interactive | same file | not measured. The settings file is shared with headless mode; that it is enforced the same way is a hypothesis |
| **Codex** 0.155.0-alpha.16.3 (the `codex` on `PATH`, from the VS Code extension; the README's 16.4 is the desktop app's bundled CLI, not measured here) | `~/.codex/rules/workstation-deny-floor.rules` | **enforced, measured headless.** `codex execpolicy check` (credential-free) parses the rendered file, forbids `git push --force origin x`, and leaves `git push origin x` alone; this runs in the test suite wherever `codex` is on `PATH`. A live `codex exec -s workspace-write` with `CODEX_HOME` throwaway (only an `auth.json` symlink, deleted after) and the installer-rendered file refused `npm publish` with *"policy forbids commands starting with `npm publish`"*. **Calibration**, the same without the file: the command ran. So Codex loads a non-default file name from the user `rules/` directory (measured). The probe act was a package marked `private`, which npm refuses to publish either way. |
| Codex app / IDE extension | same file | not measured |
| **Kiro IDE** 1.0.437 | **nothing** | The shipped bundle reads `.kiro/settings/permissions.yaml` or `permissions.json` at user and workspace scope, with rules of the shape `{capability: "shell", match: […], effect: "deny"}`, and migrates a legacy `kiroAgent.commandDenylist` setting into it (*read from the bundle's `extension.js`*, not documented and not exercised). Its matching semantics, its precedence between user and workspace, and whether a deny can be overridden are not established. Nothing can be exercised without a subscription (ADR-0003). So nothing is rendered, and the floor does not exist in Kiro. |
| Kiro CLI, Claude desktop / Cowork, ChatGPT desktop | nothing | no user-level command-rule layer is known (ADR-0010, ADR-0013) |
| Windows | ~~`install.ps1`~~ | ~~written, **untested**~~ ~~**tested on a Windows CI runner** under Windows PowerShell 5.1 and PowerShell 7, throwaway profiles only (ADR-0010's 2026-10-01 amendment on Windows, Linux and Kiro CLI): the settings union merge and the Codex rules file are written correctly. **Not enforced-measured**: no Claude Code or Codex ran against the result on Windows~~ *Struck 2026-12-06 (#606, [ADR-0055](0055-windows-through-wsl-or-git-bash.md)): the native installer is removed; see the amendment of that date below.* |

### Precedence, with sources

- **Claude Code.** Permission rules merge across levels, and deny is checked first, so a project cannot
  remove or carve out a user deny (*documented*: <https://code.claude.com/docs/en/permissions>;
  *measured* once above). A project's `disableAllHooks` does not reach permission rules; it turns off
  hooks (*documented*: <https://code.claude.com/docs/en/settings-reference#disableallhooks>). Managed
  settings are the only documented layer a user cannot change (*documented*:
  <https://code.claude.com/docs/en/settings#settings-precedence>), so the owner himself, or an agent
  allowed to edit `~/.claude/settings.json`, can still remove a floor rule. His current settings ask
  before any `Edit` of that file.
  Also measured: in build 2.1.286 a project's `permissions.allow` is ignored in an untrusted workspace,
  with a stderr notice.
- **Codex.** When several rules match, the evaluator returns the most restrictive decision regardless
  of file order (*measured* with `codex execpolicy check --rules allow.rules --rules forbidden.rules`,
  both orders → `forbidden`). Whether a trusted project's `.codex/rules` is evaluated together with the
  user file, so that a project `allow` cannot override a user `forbidden`, is **unmeasured** (hypothesis).
  The evaluator result suggests it but does not show the runtime loads both. Managed
  `requirements.toml` is the documented non-overridable layer (ADR-0014).
- **Kiro.** Unknown (above).

### What a deny cannot do

In Claude Code's own words, a Bash deny rule covers the invocation Claude usually produces and *"isn't a
security boundary around the program"* (<https://code.claude.com/docs/en/permissions>). A prefix rule
matches the command words from the program name on. Measured on the rendered Codex file with `codex
execpolicy check`, these escape it:

| Spelling | Result |
| --- | --- |
| `git push origin x --force` (flag after the refspec) | no match |
| `git -C . push --force` (a global option before the subcommand) | no match |
| `/bin/rm -rf x` (absolute path) | no match; `forbidden` only with `--resolve-host-executables` |
| `rm -rfv x` (one more flag letter) | no match |
| `env rm -rf x` (a wrapper) | no match |
| `claude -p hi --dangerously-skip-permissions` (bypass flag after another option: the headless form an agent would use to launch one) | no match |
| `codex exec --json --dangerously-bypass-approvals-and-sandbox hi` (same) | no match |
| `git clean -q -f`, `git clean -d -x -f` (`-f` not in the first two positions) | no match. `--force -d`, `-d -f` and `-x -f` are forbidden |
| `terraform -chdir=iac apply` (a global option before the subcommand; his repositories use this form for `plan`) | no match. `terraform apply -auto-approve` and `terraform destroy` are forbidden, and `terraform plan` is untouched |

Claude Code's prefix has the same shape: a token-bounded prefix, so a flag later in the command and
`git -C <dir>` are not covered. That is *documented* in the plugin's `devops` skill, measured there on
2.1.261, and not re-measured here. (In this repository's method that text is in the `scm` skill since
#97, which split `devops` by capability.) Neither harness's rule sees inside a script, a `Makefile` or an
`npm run` target, or a command an MCP tool runs. In Claude Code, `Read`/`Edit` rules govern the
built-in file tools, not `cat` in Bash.

**What covers part of this today, outside the floor:** the plugin's whole-string guard, wherever the
plugin is enabled and hooks are not disabled. **What covers the rest:** nothing. The floor is a floor,
not a wall, and it is reported as one.

Measured over-matches, accepted as the price of a prefix:

- `npm publish --dry-run` is forbidden.
- `sudo` is forbidden whole.
- `codex exec -s danger-full-access` is forbidden even when the owner types it into an agent on purpose.
- `aws ssm put-parameter --type String` (a non-secret parameter) and `aws secretsmanager
  get-secret-value` are forbidden. The plugin guard allows both on purpose: it denies `put-parameter`
  only for `SecureString`, and it does not deny `get-secret-value`. Being stricter than the plugin is
  intended here, and it is listed so it is not mistaken for a contradiction.

A deny only constrains what an agent runs. The owner's own terminal is untouched.

Also observed: Codex rejected `rm -rf victim` **natively**, with no rules file (*"rm -f style commands
are not permitted"*), so the `rm` entries duplicate a built-in there. That is harmless, and it is why
the Codex probe uses `npm publish`.

## Consequences

- Good: the first firewall control that a project cannot switch off in Claude Code (documented, and
  measured for one rule). In Codex it holds at user level, measured; its precedence against project
  rules is unmeasured.
- Good: one source, two renderings, and an order-preserving union, so the owner's hand-written rules
  survive and no rule is duplicated.
- Good: adopters get the floor without the plugin.
- Bad: a prefix is narrow. The escapes above are real, and only the plugin's hook, where it runs,
  narrows them.
- Bad: the union only adds. Dropping an entry from the source does not remove it from an installed
  settings file. Removal is a hand edit by the owner, which is deliberate: the installer cannot tell an
  entry it added from one he wrote.
- Bad: the first merge re-serializes `~/.claude/settings.json` (ADR-0013 already has this cost). The
  dry-run says so and shows the semantic diff.
- Bad: on the reference machine the floor narrows four user-level allows (`Edit`, `Write`, `git
  push:*`, `npm:*`). At project level it also narrows `rm:*` and `gh repo *`, as listed in the table
  above. Every other entry turns today's prompt into a denial. Each is the owner's to ratify.
- Bad: Kiro carries no floor~~, and the Windows installer is untested~~. ~~The Windows installer is
  tested in CI since ADR-0010's 2026-10-01 amendment on Windows, Linux and Kiro CLI;~~ *(Struck 2026-12-06,
  #606: the native installer is removed; see [ADR-0055](0055-windows-through-wsl-or-git-bash.md) and the
  amendment of that date below.)* Whether the floor is enforced on Windows is not measured.
- Version cut (ADR-0002): **minor**. It is a new protection, and nothing an adopter had is weakened.

## Amendment 2026-10-01: ratified by the owner and installed on the reference workstation

**The status moves from proposed to accepted.** The source is the owner's ratification as recorded on
Issue #4
(<https://github.com/tedeuxx/mhw/issues/4#issuecomment-5937083996>).
The main session asked:

> *"você ratifica as regras de bloqueio da ADR-0016 e me deixa rodar o instalador no seu ~?"*

The owner answered:

> *"de acordo"*

The one question covered both the rules and running the installer against his real HOME. So it
ratifies the floor as written in "The floor (101 Claude rules from 87 `cmd` and 7 `file` entries)",
including every narrowing listed under "What the floor takes away from something allowed today". He
did not rule on any entry separately.

**Installed on the reference workstation**, as the same comment records, from `main` at v0.7.0
(`093f84f`):

- `global/install.sh` exited 0. `global/install.sh --check` then exited 0, with every target OK and
  *"hook entry and all 101 deny-floor rules present"*.
- The user `permissions.deny` list went from 39 to 120 entries. That is the 81 additions this record
  predicted before the run ("20 of the 101 floor rules are already in his deny list, and the merge
  would add 81"). Every pre-existing deny rule is still present. Every key outside `permissions.deny`
  is byte-identical to the pre-install backup (equal canonical-JSON checksum).
- Codex: the managed `rules/workstation-deny-floor.rules` file was written.

**Evidence level on the reference machine: installed and checked, not enforced-measured.** `--check`
shows the rules are present. It does not show that a harness refuses a command there. Enforcement
evidence is still the headless measurement in throwaway homes ("Per harness: evidence level").

**What this changes in the body above.** The sentence "The installer was **not** run against his real
HOME; that needs his go" no longer holds and is struck in place. The 2026-10-01 counts beside it are
marked as the pre-install state. The rest stands: Kiro still carries no floor, Windows is still not enforced-measured,
and every escape in "What a deny cannot do" still escapes.

## Amendment 2026-10-05: the floor absorbs the plugin's irreversible-action rules and moves to the admin layer

**Status of this amendment: proposed.** The owner approved the slice (Issue #59, part of #52). The new
entries below are the agent's proposal and await his ratification, as the first 101 did.

### Why

[`docs/native-enforcement-matrix.md`](../native-enforcement-matrix.md) measured, on Claude Code
2.1.289, that the session flag `--setting-sources project` drops the user layer: a user-level
`deny: ["Bash"]` removed `Bash` from the session, and with the flag `Bash` was back. Re-measured for
this amendment in a throwaway home, same version, no login and no model call:

| Settings | `Bash` in the session's tools |
| --- | --- |
| no deny (control) | yes |
| user `settings.json` deny | **no** |
| user `settings.json` deny, `--setting-sources project` | **yes**: the floor is gone |
| `--settings` file deny, with or without `--setting-sources project` | no |

Codex has the same weakness by its help text: `codex exec --ignore-rules` skips user and project
`.rules` files (0.160.0, not exercised). Neither flag needs privilege, and an agent can type either.
The admin layer is the only one outside their reach (ADR-0014, ADR-0027). The PRD's placement rule
(ADR-0026, ~~proposed~~ accepted 2026-10-11) puts a protection in one layer, installed before the old copy is removed.

**The owner's constraint on exceptions** (2026-10-05, set while this slice was built):

> *"nao podemos ter nenhuma trava mecanica que individualize pedidos de waiver temporarios que nao
> esteja associado a um nivel de privilegio que permaneça valido ao longo da sessao. o sudo/su pode
> servir para esse proposito alinhado a um comportamento padrao de industria de so."*

In English: no mechanical lock may require per-request, temporary or expiring waivers; any exception
path is tied to an OS privilege level that stays valid across the session, which is the standard OS
behaviour of an administrator changing managed policy with `sudo`/`su`. So the admin floor has **no
waiver, no per-rule exception and no expiring switch**. It is changed only by an administrator,
through `install-managed.sh` and `sudo`, like any OS-managed policy.

**Conflict named, not extended:** the ADR-0024 breaking-glass switches are timed, per-request waivers
(each expires after at most a fixed number of minutes). They cover only the three hook layers
(`paste-filter`, `restart-guard`, `hitl-guard` in `global/hooks/breaking_glass.py`), never the deny
floor, and this amendment does not add the floor to them. They conflict with the constraint above and
are to be removed under Issue #56.

**The owner's decision on squash merges** (2026-10-05, set while this slice was built):

> *"nao podemos trabalhar com squash, lembre-se disso no nivel de managed workstation, padronizando
> configuracoes de repo no github e account se necessario. corrija o pr atual para nao cair em
> squash."*

In English: never squash; it is a workstation-level standard, applied to GitHub repository (and
account) settings where needed, and this pull request must not be merged by squash. Three changes
follow, below: the floor denies the squash spellings a prefix can see; `workspace/delivery.py merge`
uses a real merge commit (`--merge`); and a versioned repository settings standard turns squash off on
the forge.

### Decision

1. **The same floor is rendered into the admin layer.** `global/install-managed.sh` takes the deny list
   `install.sh` renders (global entries, then the overlay's) and writes it into the admin documents it
   already installs (ADR-0025): the Claude Code drop-in
   `managed-settings.d/50-personal-multi-harness-workstation-configuration.json` gains
   `permissions.deny`, and `/etc/codex/requirements.toml` gains `[rules] prefix_rules`, one rule per
   `cmd` entry, `decision = "forbidden"`. Requirements rules can only prompt or forbid, and they merge
   with every `.rules` file with the most restrictive result winning (Codex configuration reference).
   The stage hash, the validation and the one `sudo` line are unchanged in shape; the validation now
   also refuses a stage whose drop-in lacks the deny list or whose prefix rules are not all
   `forbidden` or not one per `cmd` entry. A `file` entry still has no Codex form. Kiro gets nothing.
2. **The user copy stays for now.** The placement rule removes the old copy only after the new one is
   installed. The admin copy is not installed (that is the owner's `sudo` act), so the user copy is the
   only one in force on the reference machine today. Retiring it is a later step, after the owner's
   install and canary; `install.sh` cannot remove it anyway, because its union never removes a rule.
3. **`install.sh` reports which layer carries the floor.** Every run, `--check` included, ends with
   `FLOOR` lines: the user and admin counts for Claude Code, the user file and admin prefix-rule count
   for Codex, ~~Kiro as none,~~ *(struck 2026-10-11: Kiro's line now counts the patterns in its
   permissions.yaml, ADR-0036)* and one `carried by:` verdict (the admin layer; the user layer only; the
   user layer with an incomplete admin copy; or no complete layer). The report never changes the exit
   status: admin drift is `install-managed.sh --check`'s to report.
4. **The plugin's irreversible-action rules are absorbed where a native prefix can carry them.** The
   plugin keeps its copy until this ships; dropping it is Issue #63.

### The plugin's rules, mapped

Source: `tadeumendonca-skills` 2.0.102, `hooks/scripts/permission-guard.sh` (read only). Each numbered
deny the guard issues is one row. ~~**11 already in the floor, 8 added, 13 left as gaps.**~~
**11 already in the floor, 9 added, 12 left as gaps** (squash merge moved from gap to added, on the
owner's decision below).

| Plugin rule | Outcome | Floor entries, or the reason it is a gap |
| --- | --- | --- |
| 1 `--dangerously-skip-permissions` anywhere | already | `claude --dangerously-skip-permissions` and the other bypass flags |
| 2 `terraform apply/destroy` | already | both |
| 3a `git reset --hard` | already | |
| 3b force-push | already, flag-first spellings | `--force`, `--force-with-lease`, `--force-if-includes`, `-f`, `--mirror`. A `+refspec`, a flag after the refspec, `-c remote.<r>.push=+…` and `git -C <dir> push` are gaps |
| 4 recursive force `rm` | already, 10 spellings | `rm -rfv`, `/bin/rm` are gaps |
| 4b `git clean -f` | already, 14 spellings | |
| 5 SSM `put-parameter` SecureString | already, stricter | the floor denies every `aws ssm put-parameter` |
| 5b `gh secret set/delete/remove` | already | |
| 5g `gh repo delete` | already | |
| 5g `gh repo archive/rename` | already | |
| 5g `gh release create/delete` | already | plus `edit` and `upload` |
| 4c `git worktree remove` of a dirty worktree | **added**, stricter | `git worktree remove --force`, `-f`. A clean worktree needs no force; the dirty-state test needs a `git status` read, which no rule makes |
| 5 Secrets Manager writes | **added** the missing one | `aws secretsmanager restore-secret` |
| 5f `gh api` that writes | **added**, partial | `gh api -X` and `gh api --method` with `POST`, `PUT`, `PATCH`, `DELETE` (8). The method after the endpoint, `--method=POST`, `-XPOST` and `-f`/`-F` fields are gaps |
| 5g `gh workflow run` | **added** | `gh workflow run` |
| 7 a push whose refspec is the trunk | **added** to the overlay | `git push origin main`, `master`, `HEAD:main`, `HEAD:master` |
| 7 an empty-source refspec (deletes the trunk) | **added** to the overlay | `git push origin :main`, `:master`, `--delete main`, `--delete master` |
| 7 `--all`/`--mirror` | **added** to the overlay | `git push --all` (`--mirror` was already global) |
| 7 `--tags`/`--follow-tags` | **added** to the overlay | both |
| 6 `aws <service> delete-*`, `terminate-*`, … | gap | needs a wildcard on the service and the verb. Claude Code reads `*`, Codex reads it as a literal, and the grammar keeps the two agent harnesses identical |
| 7 `git push` while the trunk is checked out | gap | the act is in the checked-out branch, not the command |
| 7 a brace expansion in the refspec | gap | needs the shell's expansion |
| 7 a push whose target cannot be resolved | gap | needs argument parsing |
| 7b squash merge | ~~gap~~ **added**, partial, plus the repository setting | `gh pr merge --squash`, `gh pr merge -s`. ~~The prescribed spelling puts the flag after the pull-request number. Also, this repository's own `workspace/delivery.py merge` squashes, so a no-squash rule would contradict it: the owner's call~~ The owner decided: never squash (quote below). A flag after the pull-request number (`gh pr merge 12 --squash`), `--auto --squash` and a script are not caught by the prefix; the GitHub repository setting `allow_squash_merge: false` refuses a squash on the forge whatever the spelling, once applied |
| 7b only the reviewer persona merges | gap | needs the calling agent's identity (`agent_type`) |
| 7c merge only on a verdict at the current head | gap | needs the pull request's state |
| 5c/5d only the owner opens work | gap | needs `agent_type` |
| 5e copy personas post nothing public | gap | needs `agent_type` |
| 8 `$(…)`, backticks | gap | a composition form, not an act; the runtime already asks for approval (measured in the plugin) |
| 8 a `VAR=x` prefix | gap | same |
| 8b a redirect that creates a file | gap | same |
| the `bash -c '<payload>'` unwrap | gap | a prefix sees only `bash` |

**The four rule-7 rows marked "overlay" are owner-specific, so they sit in `overlay/deny-floor.conf`,
not in the generic floor** (11 entries): they encode his rule that a merge to the trunk is the deploy. An adopter who pushes to `main` himself leaves the overlay
out. The rows that need `agent_type` or a pull request's state are the method's, not the floor's
(ADR-0014); when the plugin drops its guard (#63), they survive only as instructions, and the method
slices (#61) have to carry them. **No hook was added** (PRD section 4a, hook budget zero).

**Counts after this amendment.** Generic floor: 101 `cmd` and 7 `file` entries, 115 Claude Code rules
and 101 Codex rules (was 101 and 87). With the repository overlay: ~~126 Claude Code rules, 112 Codex
rules~~ 136 Claude Code rules, 122 Codex rules. Computed by the test suites from the sources, not typed:
`awk '$1 == "cmd" { n++ } $1 == "file" { n += 2 } END { print n }' global/deny-floor.conf overlay/deny-floor.conf`.
*(Corrected 2026-10-05, Issue #65: the overlay counts went stale at 30b39f3, which added the
upstream-setting and refspec trunk-push forms to the overlay. Re-measured from `install.sh --check` in
a throwaway HOME: `FLOOR Claude Code: user layer 136/136 rules` and `Codex: admin requirements 0/122
prefix rules` with the overlay; `115/115` and `0/101` with `--overlay=none`.)*

**New over-matches, accepted as the price of a prefix:** `gh workflow run` is denied for every
repository, including one whose workflow only lints; `git worktree remove --force` is denied on a
clean but locked worktree; `git push --follow-tags` is denied even where no release follows a tag.

### Never squash: the delivery route and the repository settings standard

- **`workspace/delivery.py merge`** now merges with `gh pr merge <n> --merge --match-head-commit <head>`.
  `delivery_test.py` fails if `--squash`, `-s`, `--rebase`, `--auto` or `--admin` returns, or if a second
  merge spelling appears in the file; mutation-checked (restoring `--squash` turns it red). `verify`
  needs no change: it checks that the merge commit is contained in the release tag, which a merge
  commit satisfies, and it matches the version workflow run by the pull request's head SHA, which a
  merge does not change.
- **`global/github-repo-settings.json`** declares the standard: `allow_merge_commit: true`,
  `allow_squash_merge: false`, and `allow_rebase_merge: false` (a rebase merge also rewrites the
  branch's commits and leaves no merge commit). ~~**`global/github-repo-settings.sh --check|--apply
  OWNER/REPO`**~~ *(removed 2026-10-18, see that amendment)* reads or applies it with `gh api`; a setting it cannot read (a token without admin
  rights) counts as a difference, never as a match. Tested against a stub `gh`
  (`global/github-repo-settings.test.sh`, in CI). **Not applied to any repository by this change**:
  applying it is the owner's act, and the floor itself denies `gh api --method PATCH` to agents.
- **Account level.** No account-wide merge-method setting for a personal GitHub account was found in
  the documentation (*assumed* absent). What GitHub does document is a ruleset rule, "Require a pull
  request before merging", that can restrict the allowed merge type for the targeted branches
  (*documented*, "Available rules for rulesets"); for an organization, rulesets can span its
  repositories. Neither is applied or rendered here.

### Evidence

| Claim | Level |
| --- | --- |
| A user-level deny is dropped by `--setting-sources project` (Claude Code 2.1.289) | **measured**, table above |
| The file-based managed source is still read under `--setting-sources project` | **measured**: in a throwaway home with no user and no project settings, the flag set, the owner's installed admin drop-in still fired its `SessionStart` and `UserPromptSubmit` hooks. That shows the source is loaded, not that its deny list is obeyed |
| A managed `permissions.deny` denies a command | **documented** (managed settings override user and project; deny from any layer wins). **Not measured**: a managed file needs root, and a per-command deny needs a model call, which needs a login. The hidden `--managed-settings` flag is not a substitute: a deny passed through it did not remove `Bash` at all |
| The rendered 126-rule deny list loads in Claude Code without a settings error | **structural**: loaded through `--settings` in a throwaway home; no settings error, `Read` and `Bash` listed |
| The admin prefix rules forbid what they name | **measured on the token lists, not on the admin path**: the suite turns them into a `.rules` file and `codex execpolicy check` forbids `gh workflow run deploy` and `git push --force origin x` and leaves `git push origin feature/x` alone. No override exists to load `/etc/codex/requirements.toml` from a throwaway root, so loading from the admin path is **documented** only |
| `install-managed.sh` renders, validates, hashes, installs and checks both admin documents | **tested** in throwaway roots (`global/install-managed.test.sh`); the validator was mutation-checked under Python 3.13 (a `prompt` decision, a dropped rule, an empty or missing deny list and an extra key each fail) |
| `install.sh --check` reports the carrying layer | **tested** (`global/install.test.sh`, section 16), including an incomplete admin copy on each side |
| Installed on the reference machine | **no**. The owner's `sudo` act; [runbook](../runbooks/deny-floor-admin-layer.md) |

### Consequences

- Good: once installed, no session flag an agent can type drops the floor in Claude Code or Codex.
- Good: one source and one stage: the admin copy cannot drift from the user copy, and the stage hash
  binds it.
- Good: the plugin's irreversible-action rules no longer depend on a hook that a project can disable.
- Bad: the 12 gaps above stay gaps. The ones that need an agent's identity or a pull request's state
  leave with the plugin's guard unless the method carries them as instructions.
- Bad: a misfiring admin rule cannot be removed from the user layer. It needs the owner's `sudo`
  (`install-managed.sh --uninstall` prints the line, or he edits the source and re-installs). That is
  the intended exception path under the owner's constraint above: no waiver and no expiring switch
  for the floor. A deny rule denies one command, never a read tool, so it cannot lock a session out.
- Bad: two copies coexist until the user copy is retired, which the placement rule calls a defect.
  Accepted for the install window, and named so it is not forgotten.
- Bad: Kiro still carries no floor. Its documented admin file applies only to the IDE and the opt-in
  CLI V3 engine (ADR-0027); rendering it is a later slice.
- Version cut (ADR-0002): **minor**. New protection; nothing an adopter had is removed or weakened, and
  the admin copy is opt-in by `sudo`.

## Amendment 2026-10-11: Kiro IDE and Kiro CLI V3 carry the floor (proposed)

On [Issue #144](https://github.com/tedeuxx/mhw/issues/144) the owner chose a shared deny floor for Kiro.
`install.sh` now merges the same validated floor into `~/.kiro/settings/permissions.yaml`. Kiro IDE 1.x
and Kiro CLI V3 read that file (*documented*). The rendering, the merge rules, the evidence and the
gaps are in [ADR-0036](0036-kiro-shared-deny-floor-permissions-yaml.md). The `FLOOR   Kiro:` line of
`--check` now counts the patterns present instead of printing "none". The "carried by" verdict still
covers Claude Code and Codex only. Kiro has no admin copy, and the default Kiro CLI engine (2.x) does
not read the file. ~~This amendment is proposed until the owner ratifies ADR-0036.~~ *(Struck
2026-10-11: the owner ratified ADR-0036, so this amendment is accepted with it.)* The *written and
tested* status of the Kiro floor does not make it *installed*.

## Amendment 2026-10-12: the trunk-push spellings, measured on the installed floor (#130)

Uninstalling the plugin (#130) removes its guard, which refused a direct push to the trunk. The owner
chose a floor rule ([#130](https://github.com/tedeuxx/mhw/issues/130#issuecomment-6136477441), *"Regra no
piso"*). **The rule was already there**: the owner overlay (`overlay/deny-floor.conf`) has carried the
trunk-push forms since the 2026-10-05 amendment (with #83's `-u`/`--set-upstream` and `main:main` forms),
and it is installed on the reference machine (v5.4.0). Measured 2026-10-12 against the installed files,
Codex with `codex execpolicy check` and Claude Code by the token-bounded prefix rule over the installed
deny list:

| | spellings |
| --- | --- |
| denied on both | `git push origin main`, `… master`, `… HEAD:main`, `… main:main`, `-u origin main`, `--set-upstream origin master`, `origin main --tags`, `origin :main`, `origin --delete main`, `git push --all` |
| open on both, and a prefix cannot reach them | `git push` and `git push origin` with the trunk checked out, ~~`git -C <dir> push origin main`~~ (*2026-11-09, Issue #466: denied on Claude Code and Kiro for the owner's two checkouts; see that amendment*), `git push upstream main`, `git push -q origin main`, `git -c a=b push origin main` |
| open on both, and a prefix can reach them: **added** | `git push origin +main` (a forced push of the trunk), `… refs/heads/main`, `… HEAD:refs/heads/main`, and the same for `master` |
| open on both, as they must be | `git push origin feat/x`, `-u origin feat/x`, `origin main-fix`, `origin mainline` |

The six added entries render like every other one (Claude Code, Codex, Kiro, and the admin layer). The
installer suite asserts the new forms denied and, calibrated the other way, a feature-branch push and a
branch whose name only starts with `main` matching no rule. On Kiro the word-boundary behaviour is *read
from the bundle*, not measured. Version cut: **patch** (an incremental change to an existing control).

## Amendment 2026-10-18: the merge-standard check uses `gh` natively (Issue #206)

Status unchanged. The owner's decision on Issue #206 (*"Os 4 agora"*) removes
`global/github-repo-settings.sh` and its stub suite. The standard itself,
`global/github-repo-settings.json`, is unchanged, and so is the rule that nothing an agent runs applies it.

- **Check.** `./mhw check` (`global/prerequisites.py`) reads the three settings with one read-only
  `gh repo view OWNER/REPO --json mergeCommitAllowed,squashMergeAllowed,rebaseMergeAllowed` and compares
  them with the standard. The verdict is the same closed set as the script's: every setting equal is ok;
  a different setting is drift; a field absent or not a boolean reads `unknown` and is drift, never a
  match; a read that fails is not checked. Tested against a stub `gh` in `global/prerequisites_test.py`;
  each new branch was mutation-checked on a scratch copy.
- **What changed in what a token can read.** The script's note that a token without admin rights reads
  none of the settings was true of the REST `repos/OWNER/REPO` response it used. The GraphQL fields
  `gh repo view` reads were returned for a public repository the token could only read (measured,
  2026-10-18), so the check now reports a value where the script reported a difference.
- **Apply.** The owner's act is `gh repo edit OWNER/REPO --enable-merge-commit
  --enable-squash-merge=false --enable-rebase-merge=false`, named in the prerequisite's manual step and
  in the `scm` skill. `gh repo edit` is not in the deny floor (only its `--visibility` form is), so
  holding it back from agents is an instruction, not a control. The removed script's `--apply` was
  behind the floor's `gh api --method PATCH` deny; the native command is not. *Accepted cost:* an agent
  that runs it is stopped by nothing mechanical.

## Amendment 2026-10-24: a secret may be created or renewed by the agent in the owner's browser while he watches (Issue #220, proposed)

Proposed, with [ADR-0040](0040-presence-conditioned-secret-renewal-through-the-browser.md). It amends the
reason given for the row "Writing or deleting a secret", *"A secret is set by the human, never by an
agent"*, and nothing else. On ratification that reason reads: *a secret is set by the human, or, while
he watches live, by the agent in his browser; never by an agent through a shell command and never while
he is away.*

- **The entries do not change.** `gh secret set`, `gh secret delete`, `gh secret remove` and the rest
  of the row stay in `global/deny-floor.conf` and in all four installed layers.
- **What changes is an instruction.** With the owner present (ADR-0040, D1), the agent may create or
  renew a secret or a token (D2) through his browser, copying without reading (D3). Presence is
  observed by no layer, so this is written only, not enforced.
- **Deleting a secret is not covered**, and neither is any other floor item.
- ~~**The canary is owed.** Until it passes, no claim is made that the value stays out of the model's
  context, and no real use happens before it does (D3).~~ *(Struck 2026-11-07.)* **The canary passed
  once and is owed again.** Route (b) through `chrome-devtools` passed on the real forge page on
  2026-10-29 (`canary=0`, calibrated), under that day's two-origin launch. ADR-0038's D8 removed the
  origin bound after it, so a rerun under the installed launch is owed before the first real secret,
  and route (a) through Claude in Chrome has passed nowhere (ADR-0040, amendment "2026-11-07: the
  real-page canary result, and what D8 leaves owed"). The entries above are unchanged by either run.

## Amendment 2026-11-09: the trunk push through `git -C <checkout>` (Issue #466)

Status unchanged. The owner's decision of 2026-11-08 (*"Deny no #581 + Issue no mhw"*) asks the floor
to deny `git -C <checkout> push origin main` for his real checkouts, with the paths in the overlay.

- **Where the stale entries came from.** The six `Bash(git -C /Users/<owner>/git-reps/tadeumendonca.io/…
  push origin …)` denies in the owner's `~/.claude/settings.json` were never rendered by this
  repository: no commit on any ref of it carried them before this amendment
  (`git log --all --until=2026-11-08 -S 'push origin HEAD:main:*'` returns nothing; the bound is there
  because this amendment itself now carries the string). They are a hand edit made while both checkouts lived under
  `git-reps/tadeumendonca.io/` (the move of 2026-10-01, recorded in the sibling repositories' commit
  "point absolute paths at the new workspace location"). The oldest settings backup on the machine that
  carries them is dated 2026-10-04; the 2026-08-03 backup does not. The checkouts later moved back to
  `git-reps/<repo>`, and the hand edit was not updated. Install keeps every rule it did not add, so it
  never removed them. The admin layer does not carry them (its drop-in holds no `git -C` rule).
- **The decision.** The overlay floor gains 48 `glob` entries: twelve trunk forms (`origin main*`,
  `origin HEAD:main*`, `origin HEAD:refs/heads/main*`, `origin refs/heads/main*`, `origin +main*`,
  `origin :main*`, `origin --delete main*`, `-u origin main*`, `-u origin HEAD:main*`,
  `--set-upstream origin main*`, `--set-upstream origin HEAD:main*`, `--all*`), for each of the two
  checkouts, written with and without a trailing slash. A `glob` entry renders for Claude Code (user and
  admin layers) and Kiro, and for Codex not at all.
- **Why `glob` and not `cmd`.** A `cmd` entry also renders a Codex `prefix_rule`, which would put an
  absolute home path into the Codex rules. A Codex token is exact, so it could not cover another path
  spelling anyway. *Accepted cost:* **Codex has no `git -C` trunk-push deny** (measured:
  `codex execpolicy check` on the rendered rules returns no decision for
  `git -C <checkout> push origin main`, codex-cli 0.163.0).
- **How Claude Code reads the entries.** *Read from the 2.1.319 bundle*, not measured in a live
  session (a throwaway home has no login): a Bash rule holding `*` and not ending in `:*` is matched as
  a regular expression anchored at both ends, with each `*` read as `.*`. So `main*` matches plain
  `main`, `main:main` and `main --force`, and also, over-blocking, a branch named `main-x`. That
  over-block is the price of reaching `main:main` without a Codex rule; the generic `cmd` entries above
  keep `git push origin main-fix` open as before. The installer suite models that matcher and asserts
  every form above denied for both checkouts and both spellings, and a feature-branch push, `status`
  and `fetch` through `git -C` open; each assertion was mutation-checked against the overlay.
- **Kiro:** the patterns are written as they are, ending in `*`; *written and tested*, not measured.
- **Still not caught:** `~`, `$HOME` or a relative path (`git -C . push origin main`), another path to
  the same checkout (a symbolic link, `/private/…`), a flag before `push` or before the remote, another
  remote name, a bare `git -C <dir> push` with `main` checked out, any other checkout, a wrapper or a
  script. The perimeter for the trunk is still a server-side rule on `main`.
- **What install does not do:** it does not remove the owner's stale hand-written entries, because it
  never removes a rule it did not add. Deleting them is his edit. Version cut: **patch** (an
  incremental change to an existing control).

## Amendment 2026-11-17: accepted ([Issue #24](https://github.com/tedeuxx/mhw/issues/24#issuecomment-6962031588))

The owner ratified this record on 2026-11-17, answering a picker in session with *"Todas de uma vez"*, which ratified the sixteen records listed
in the [agent's reading on Issue #24](https://github.com/tedeuxx/mhw/issues/24#issuecomment-6962024135) as they stood at `rc/next`, every part still
marked proposed; the ruling is recorded on [Issue #24](https://github.com/tedeuxx/mhw/issues/24#issuecomment-6962031588). The status moves from proposed to
accepted. Parts already struck or superseded stay so. Earlier sentences here saying the status stays
proposed, or that a part awaits ratification, are dated readings that this amendment supersedes.
Ratification changes no evidence level stated above: it installs, loads or enforces nothing.

Ratifying [ADR-0040](0040-presence-conditioned-secret-renewal-through-the-browser.md) and the 2026-10-24 amendment does not discharge the real-page canary rerun that ADR-0040 says is owed before the first real secret ([Issue #220](https://github.com/tedeuxx/mhw/issues/220)).

## Amendment 2026-11-21: the settings merge and the floor report are Node (#491)

The merge into `~/.claude/settings.json`, its uninstall half and the `FLOOR` report were jq programs in
`install.sh`. They are now `src/render/settings-merge.js` and `src/render/floor-report.js` (S20 of #470),
read and written the way jq 1.7.1 did (`src/lib/jq-json.js`). In every recorded scenario the file they write
is byte for byte the jq program's: the union, the kept order, the ownership record and the stamp key are
unchanged (`test/golden/S20`). Four behaviours are narrower than before, and none removes a floor rule:

- a file jq reads and strict JSON does not, and nesting past 256 levels, is refused (exit 3) instead of
  rewritten;
- uninstall refuses a `hooks` or `permissions` of another shape instead of emptying the file;
- where the merge refuses (or its step fails in any way), `install.sh` writes no allow list either
  (ADR-0031), so allow rules never land in a file the floor did not reach; likewise no Codex or Kiro allow
  list is written beside a Codex or Kiro floor that was refused;
- the `FLOOR` report reads `settings.json` as the merge does, so it never credits a floor from a file the
  merge refused.

jq is no longer needed for the user layer. `install-managed.sh` still needs it for the admin layer until
#496. Evidence level: *written and tested*; not installed on the reference machine. Version cut: **patch**.


## Amendment 2026-11-24: the `gh api` write entries leave the floor (Issue #593, proposed)

By the owner's decision of 2026-11-23 (*«Abrir o deny»*,
[comment](https://github.com/tedeuxx/mhw/issues/593#issuecomment-7108759116)), the eight entries of
row 5f, `gh api -X|--method POST|PUT|PATCH|DELETE`, leave `global/deny-floor.conf`, and with it every
layer the floor renders to, the admin layer included. A deny beats an allow, and the milestones endpoint
is now allowed. The baseline's own `gh api` rule set (`global/gh-api.conf`), rendered at user level by the allow-list step,
denies the method-first write spellings instead (16 of them, the attached forms added). It is not in the
admin layer. The decision, the rule set and its residuals are
[ADR-0048](0048-the-baseline-renders-the-gh-api-rules.md). Evidence level: *written and tested*; not
installed on the reference machine.

## Links

- Issue #4. ADR-0002 (cut policy), ADR-0003 (Kiro access), ADR-0010 (rendering, managed-file marker),
  ADR-0013 (the settings merge this extends), ADR-0014 (purpose boundary, precedence, managed-layer
  hardening).
- `global/deny-floor.conf`, `global/install.sh`, `global/install.ps1`, `global/install.test.sh`.

## Amendment 2026-12-06: Windows through WSL or Git Bash (#606)

[ADR-0055](0055-windows-through-wsl-or-git-bash.md) removes the native Windows installer (`install.ps1`,
then `mhw install-windows`). Windows runs the same `mhw install-user` as macOS and Linux, under WSL or Git
Bash. Under Git Bash the Claude Code, Codex and Kiro user floors are merged by that installer and checked by `mhw check` in CI (throwaway HOME, no harness running; the windows job's log counts 177/177 rules for Claude Code and for Kiro, and prints no count for Codex); enforcement on Windows is still not measured. The sentences struck above describe the native path until #606.

## Amendment 2026-12-24: one short list, in the admin layer, and `auto` as the starting mode ([#759](https://github.com/tedeuxx/mhw/issues/759))

Status: accepted with the merge of the pull request that adds it, under the owner's [standing authorization](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8038442547) of 2026-12-24, as it carries out decision 62 of revision 6. The rulesets of
[ADR-0045](0045-delivery-route-on-github-rulesets-and-a-skill.md) came first: applied on 2026-12-25, and `rc/next` seen holding and releasing a pull request ([proof](https://github.com/tedeuxx/mhw/issues/607#issuecomment-8072711199)). A refused direct push is not proved, so the trunk patterns stay.

**Context.** The list had grown to 252 rules in two copies, most of them spellings of the same act. Claude Code now has
wildcards inside a rule, a native switch against bypass mode, and auto mode, which judges each act.

**Options.** (a) Keep the prefix list: nothing changes, and each new spelling needs a new rule. (b) Remove it and trust auto
mode: the classifier is a model, approves reads by itself, lets a clear request through, and does not exist in the other modes.
(c) Keep only what is irreversible or reaches a third party, in wider patterns, and name what replaces each rule that leaves.

**Decision: (c).**

- `global/permissions.json` is the only source: 112 deny patterns, 8 more against a direct push to `main`, the connector acts
  ([ADR-0073](0073-connector-acts-are-ruled-by-effect.md)) and the prose for auto mode. `global/deny-floor.conf` and the
  overlay's `deny-floor.conf` are gone. An overlay file that still exists is named by install and not read; the owner's own rules go
  in `permissions.deny` of his settings, where install keeps them.
- The admin layer carries the list. The user settings carry a copy only while the admin layer is missing or incomplete, with two
  more patterns for the bypass flags. An admin layer that lacks only the bypass switch gets those two and no copy.
- The admin layer sets `permissions.disableBypassPermissionsMode` to `disable` and `permissions.defaultMode` to `auto`. The
  second is where a session starts, not a lock.
- The 8 trunk patterns are temporary. They leave when every repository whose `main` deploys has its ruleset, seen refusing a push.
- 18 of the 112 refuse a `gh api` write to a secret, a ruleset or a branch protection, with the method or body flag before or after
  the path. Without them the second layer would not protect the first: the old POST, PUT and PATCH rules left this list. A read with the path first runs.
- Install and uninstall remove only the rules an earlier release recorded as its own. Rules from before v4.0.0 were never
  recorded, so they stay until the owner removes them.

**Consequences.** Good: one file to read; a push with `--force`, `-f`, `-uf`, `--mirror` or a `+` before the branch is matched with the
flag anywhere after `push`, and with git options such as `-C` before it; a hard reset and a forced clean, the same way; a `gh secret` or `gh release` write, with
`-R` or `--repo` before the verb; a `gh api` field that makes a repository public, in either order; `.env`,
`.pem` and `credentials*` are refused outside the working directory too. Bad: a spelling nobody listed still passes, for example `gh -R o/r secret set`,
`git push -qf`, `git worktree remove w -f` and a visibility change in an `--input` file. Bad: 49 old rules have no pattern any more (the Codex flags, `--no-verify`,
tags, `master`, squash, terraform acts that change no infrastructure, though `init -migrate-state` can still write remote state, archive and rename); a ruleset, the native switch, the prose or an
instruction holds each, and the prose and the instructions are best effort; Codex is no longer supported. Bad: outside auto mode the prose does nothing, and in a cloud session's
Accept edits mode Claude Code runs most commands without asking (documented), so there only this list and the rulesets hold. Bad: a wider pattern also matches
quoted text (a commit message that names a forced push, when an option such as `-C` comes before `commit`), and refuses some harmless commands: a dry run of `git clean` on a path with an `f`, a push
through `git -C` of a branch whose name ends in `main`, a `gh api` call whose text holds `delete` after an `X`, and a read of a secret, a ruleset or a
branch protection that puts any flag before the path or passes `-X GET`. Bad: a GraphQL call, a flag joined to `-i` (`-iX`) and a path the shell builds still pass these patterns.

**Evidence.** Written and tested in throwaway homes. *Measured* once on 2.1.358, through `--settings`, with harmless stand-ins: the
pattern shapes (not the `gh api` writes, nor the push, `gh secret` and `gh release` shapes changed later), and a session starting in `auto`. *Documented*: that a managed file can set the mode and outranks the user's. *Read
from the bundles, not run*: 2.1.80 does not know `auto`, 2.1.112 does. Not measured: the managed file itself, and any act of the
prose. Not installed.
