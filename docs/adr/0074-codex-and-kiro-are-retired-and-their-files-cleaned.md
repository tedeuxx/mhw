# ADR-0074: Codex and Kiro are retired, and install cleans what earlier releases wrote

- **Status:** ~~proposed, for the owner's ratification at the release candidate~~ accepted with the merge of the pull request that marks it, under the owner's [standing authorization](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8038442547) of 2026-12-24, as it carries out decision 33 of revision 6
- **Deciders:** the owner, who decided that Claude is the one supported harness (decision 33 of the
  [product requirements document](../mhw-product-requirements-document-project.md), section 0b, 2026-12-22);
  the cleanup's rules were written by developer
- **Date:** 2026-12-22
- **Amends:** the Codex and Kiro parts of [ADR-0006](0006-coverage-scope-all-agent-surfaces.md),
  [ADR-0007](0007-session-start-model-and-effort-defaults.md),
  [ADR-0010](0010-global-brief-rendered-to-each-harness.md),
  [ADR-0016](0016-user-level-deny-floor-rendered-per-harness.md),
  [ADR-0025](0025-hook-layers-in-the-native-admin-layer.md),
  [ADR-0031](0031-pre-authorisation-allow-list-behind-the-admin-floor.md),
  [ADR-0033](0033-paste-cleaning-wrapper-primary-hook-safety-net.md),
  [ADR-0036](0036-kiro-shared-deny-floor-permissions-yaml.md),
  [ADR-0041](0041-mcp-active-set-native-switch-off-per-harness.md),
  [ADR-0051](0051-install-detects-the-machine-it-runs-on.md) and
  [ADR-0058](0058-chrome-devtools-is-the-one-browser-tool.md). Their text is struck in place after ratification,
  with the pull request that removes the code.
- **Issue:** [#756](https://github.com/tedeuxx/mhw/issues/756)

## Context and problem

The owner uses Claude only. mhw still renders its baseline for Codex and Kiro, and every machine an earlier release
installed holds those files: briefs, deny and allow rules, hooks, model pins, method files, MCP entries and two
system-wide documents. If mhw only stopped writing them, they would stay behind with rules nobody updates, and
`mhw uninstall` of a later release would no longer know them.

Several of those files are shared. Codex's `config.toml` and Kiro's `mcp.json`, `cli.json` and `permissions.yaml`
hold the owner's settings beside mhw's.

## Decision drivers

- Nothing of the owner's may be lost, and he must be able to undo the cleanup.
- Removing these files removes protections, so the output must say so.
- The code that knows how to take these entries out already exists, in uninstall.

## Considered options

1. **`mhw install` cleans both layers itself, before it writes, with uninstall's own logic.** One command and one
   confirmation. It keeps some code for two harnesses that are otherwise gone.
2. **Tell the owner to run the old release's `mhw uninstall` first.** No new code. Rejected: it also takes Claude
   Code's protections out in between, and a machine that updates directly keeps the files for ever.
3. **A separate command, such as `mhw retire`.** Rejected: a seventh public command for one use
   ([ADR-0057](0057-the-cli-only-distributes-six-public-commands.md)), and an owner who does not know of it keeps
   the files.

## Decision outcome

Option 1. A fresh install writes nothing for either harness. Over an earlier release, install removes what mhw
wrote for them, under the confirmation and the one password step it already has.

The rule for every doubt: what may be the owner's stays, and is named. `mhw uninstall` runs the same cleanup with the
same judgement and the same copies.

- **Whole files** go when they carry mhw's mark and no record shows an edit. When no record says what mhw wrote (the
  write journal keeps only the last runs), the file still goes, and the output names it and points at its copy.
- **Shared files** lose only what mhw's records list. The rest of the content stays. In `config.toml`, `mcp.json`
  and `cli.json` no other byte moves, except the blank line mhw put above its block and the blank lines inside its
  own tables; in `permissions.yaml` the lines of mhw's rules and of its header go and every other line stays,
  comments included, but a comment at the end of a removed line goes with it. In `config.toml` a comment on a line
  that goes stays on a line of its own, and a table inside mhw's block that mhw's record does not list stays and is
  named: `codex mcp add` writes there. A key the owner added inside a server on mhw's record goes with that server,
  and the output names it, never its value; a value he changed there, or an `env` entry he added, is not told apart.
  The result must parse to the old content with only mhw's entries gone, or the file is left. A model value mhw had
  replaced comes back, unless the owner changed it since.
- **Left and named:** a file changed since mhw wrote it, when a digest on record shows it (without one it goes, with
  a copy, and is named), a symbolic link, a file that does not parse, a file mhw
  did not write, and a mhw skill or agent under a name mhw did not give it. An admin file stays when it holds a key, a
  rule or a comment mhw does not write.
- **Reached by Claude Code through a link:** a skill or agent file under one of these directories, in the user's home
  or in a project, that Claude Code reaches through any link is Claude Code's own. The cleanup only names it, and mhw
  may update or remove it with Claude Code's other files, edited or not, without a copy.
- **Every Codex directory on record** is cleaned, not only the one `CODEX_HOME` names now. One outside the home stays,
  with the command that cleans it, and so do the records that say what in it is mhw's.
- **Copies:** each user file is first copied, readable only by the owner, into a new directory under
  `<data dir>/retired-harnesses/`; each admin file under the admin directory. No earlier copy is replaced.
- The user-layer writes are in the write journal ([ADR-0053](0053-install-records-every-write-in-a-journal.md)), so
  a stopped run can be rolled back or finished.
- `mhw check` and `mhw status` say nothing about either harness except one line per layer while something is left,
  with the command that clears it. For a system-wide file left for the owner, the line names the file and says to
  delete it, or to take his own content out and install again: mhw never removes it for him. While mhw's own files are still there the line is `STALE` and `check` exits 1, as for
  every other leftover; once only files left for the owner remain it is a `NOTE`, and not a failure.
- With `--no-admin` the admin files stay and are named.
- **Project files:** `mhw install --project=DIR` clears what an earlier release rendered from `DIR/.mhw/method/` into
  DIR's own `.codex`, `.agents` and `.kiro`, by the rules of the user's files: each is copied first, to the same user
  directory and never into the project, and named in its own line; a changed, linked, unparsable or foreign one stays
  and is named. Claude Code's files there are not part of it. The
  journal says what mhw wrote on this machine only: a file rendered elsewhere, such as one that came with a clone,
  goes with a copy, and its line says that an edit there cannot be told. Nothing else clears a project: mhw keeps no
  list of projects, so an install without `--project`, `mhw uninstall`, `check` and `status` neither touch nor name
  one's files.
- `mhw mcp render --surfaces=` refuses `codex` and `kiro`.

Claude Code's own rules against reading or editing credential files of the two harnesses stay: the files may still
be on the machine.

### Evidence

| Claim | Level |
| --- | --- |
| Cleanup of a home and an admin root written by the real v11.4.0 | written and tested, on Linux, in throwaway directories |
| Edited, linked, unparsable and foreign files are kept, by install and by uninstall | written and tested |
| A table `codex mcp add` writes inside mhw's block is kept | written and tested on that layout; Codex itself was not run by the test |
| A killed run is rolled back, or finished by the next one | written and tested |
| macOS | not measured |
| The owner's machine | not run |

## Consequences

- Good: one command leaves the machine with one supported harness and nothing stale.
- Good: the renderers can be deleted afterwards without stranding files.
- Bad: **Codex and Kiro, if still used, have no protection from mhw.** Install says so when it removes them.
- Bad: a file with no recorded digest that was edited by hand is removed. The output names it; its content is only in
  the copy. In an admin file an added pattern inside one of mhw's own deny rules cannot be told either.
- Bad: a file left and named keeps its line in `mhw check` until the owner deals with it.
- Bad: the parts of uninstall that read the old records must stay for as long as machines may update from v11.4.0 or
  earlier.

## Links

- Tests: `test/install/retired-harnesses.test.js`
