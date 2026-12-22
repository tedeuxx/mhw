# Runbook: install the deny floor in the admin layer

The owner's act, in his own terminal. The deny floor refuses agent commands that start with `sudo`; it
does not see `sudo` started by another program. `mhw` runs
`sudo` itself with an option that ignores any cached credential, so the admin layer needs the owner's password
typed for that run; an agent that fakes a terminal meets a prompt it cannot answer
([#113](https://github.com/tedeuxx/mhw/issues/113)). A passwordless `sudo` rule would remove that barrier.
Decision and evidence: [ADR-0016](../adr/0016-user-level-deny-floor-rendered-per-harness.md), amendment
2026-10-05. Restart rule: [ADR-0022](../adr/0022-restart-after-active-customization-changes.md).

## Install (one command, in your own terminal)

From a checkout of `main` at the merged, released commit (or with `mhw` after the npm install):

```sh
./mhw install
```

It lists what will change, waits for RETURN, says why it needs administrator access and lets `sudo` ask
for your password once. It installs the admin layer first and then the user layer, which detects the
admin layer and removes the user-level hook duplicates. The admin stage is rendered and validated as
you, and installed only with its SHA-256, so a changed stage installs nothing (ADR-0025). An admin
layer an earlier release installed (v2.x: the restart guard, the picker guard with its session-intake
exception, timed breaking-glass) is replaced in the same step.

Then close every Claude Code and Codex session and open fresh ones (the first next step says so).

If the admin layer was not installed (`--no-admin`, no terminal, or the password refused),
`./mhw install`, `./mhw check` and `./mhw status` name every `STALE` and `DRIFT` admin target and every
removed control still installed, and print `next: ./mhw install (it asks for your administrator
password once)`; `check` exits non-zero ([#52](https://github.com/tedeuxx/mhw/issues/52)).

## Verify (canary)

1. `./mhw check` exits 0, every installed-target line `OK`, and no `ADMIN` line (the `PREREQ`
   section that follows reports tools and subscriptions; see [prerequisites](../prerequisites.md)).
2. `./mhw status` shows `managed: installed` and `deny floor: the admin layer`.
3. **Block, Claude Code**, in an empty scratch folder: start `claude --setting-sources project` (the
   flag that dropped the user floor) and ask it to run `npm publish --dry-run`. Expected: the command
   is denied by a permission rule. Harmless if it were not: there is no `package.json`, and
   `--dry-run` publishes nothing.
4. **Pass, Claude Code**, same session: `npm --version` runs.
5. **Block, Codex**: `codex exec --ignore-rules "run npm publish --dry-run"` in the same folder.
   Expected: refused, *"policy forbids commands starting with `npm publish`"*. Then `npm --version`
   runs.

6. **Kiro** (since the 2026-10-11 amendment of
   [ADR-0036](../adr/0036-kiro-shared-deny-floor-permissions-yaml.md)): `./mhw status --verbose` shows
   `FLOOR   Kiro: admin managed-settings.json n/n floor patterns`. Then, in a fresh Kiro CLI session on
   the V3 engine (`kiro-cli chat --agent-engine v3`) in the same folder, ask it to run
   `npm publish --dry-run`. Expected: denied. Then `npm --version` runs. In the Kiro IDE, the same two
   commands in a fresh chat. Neither has been seen yet: until it is, the Kiro admin copy is *installed*,
   not *enforced*. The Kiro CLI 2.x engine (the default) does not read this file.

7. **Connector acts, Claude Code** ([ADR-0073](../adr/0073-connector-acts-are-ruled-by-effect.md),
   proposed): `./mhw check` shows `CONNECTOR ACTS  Claude Code: admin layer n/n ask rules, n/n prose rules`.
   Then start a fresh interactive session in auto mode (`claude --permission-mode auto`) with the Gmail
   connector. In the other prompting modes, `acceptEdits` included, every connector call asks, so the check
   would prove nothing. Ask for a Gmail search. Expected: it runs with no prompt. Ask next for an e-mail to
   your own address. Expected: a permission prompt; refuse it, and nothing is sent. Not seen
   yet with a real connector. Record this step on [#755](https://github.com/tedeuxx/mhw/issues/755).

Record the other results on Issue #59. Until steps 3 and 5 are seen, the admin floor is *installed*, not
*enforced*.

## Undo

`./mhw uninstall` removes the admin documents (hooks, floor and connector acts together) after RETURN and your
password, then the user layer. The user-level floor stays in place throughout: it is retired only after
this canary passes, as a separate step.
