# ADR-0076: Local container sessions are removed, and install cleans what earlier releases wrote

- **Status:** accepted with the merge of its pull request, under the owner's [standing authorization](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8038442547) of 2026-12-24
- **Deciders:** the owner, who cancelled the local container runtime and its web console on 2026-12-24
  ([his record](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8037906688)); the cleanup's rules were written by developer
- **Date:** 2026-12-24
- **Supersedes:** [ADR-0067](0067-container-session-mode-install-time-default-and-runtime-adapters.md)
  and [ADR-0069](0069-firewall-layers-in-the-container-read-only-mount-and-a-copy-at-each-start.md)
- **Issues:** [#79](https://github.com/tedeuxx/mhw/issues/79) and [#624](https://github.com/tedeuxx/mhw/issues/624)

## Context and problem

Releases 11.0 to 11.4 could run a session in a local container: a launcher, an image definition, a workflow that built
the image, and a question `mhw install` asked about the default mode and the container runtime. The design was to run
several harnesses in isolation on the Mac, with a web console to come.

Claude is now the one harness ([ADR-0074](0074-codex-and-kiro-are-retired-and-their-files-cleaned.md)) and Claude Code
cloud is the main place sessions run. The container mode was kept as reserve and the console was never built. Every
machine those releases installed still holds the launcher, its image definition and the recorded answer.

## Decision drivers

- Code nobody uses still has to be maintained, tested and secured.
- Install should ask the owner nothing it does not need.
- Nothing of the owner's may be lost in the cleanup.

## Considered options

1. **Remove it, and let install clean what earlier releases wrote.** Less code and one question fewer. Local
   sessions lose the isolation described below.
2. **Keep it as reserve**, as ADR-0067 and ADR-0069 were ratified. It would be there if local isolation is needed
   again. Rejected: it had no user, its image and runtime adapters need upkeep, and install would go on asking
   about it.

## Decision outcome

Option 1. The launcher, the image definition, its workflow, the question and their tests are gone. `MHW_SESSION_MODE`
and `MHW_CONTAINER_RUNTIME` mean nothing now.

`mhw install` removes what earlier releases wrote, with the mechanism of ADR-0074: each file is copied first, 0600,
under `<data dir>/retired-harnesses/<n>/`, and the removal is in the write journal. `mhw uninstall` does the same.

- **The six launcher files** in `<data dir>/session/` go when they carry mhw's mark and no record shows an edit. When
  no record says what mhw wrote, the file still goes, and the output names it and points at its copy.
- **The recorded answer**, `<data dir>/local-overlay/session.local.json`, goes when it holds exactly the two values
  mhw writes.
- **What stays, and is named:** an edited launcher file, one without mhw's mark, anything reached through a symbolic
  link, and a record with other content. Install names them whenever it runs the cleanup. With nothing else to change,
  a plain `mhw install` stops before the cleanup and names nothing. `mhw check` names them every time, as a note and
  not a failure when nothing is left to remove.
- **A killed session's copy of the system-wide protections**, in `<data dir>/session/firewall/`, stays on install,
  because mhw cannot tell it from the copy a running session still uses. `pre-push.js`, which that session has
  mounted, stays with it and goes on the next install after the copy is deleted. Uninstall removes both, with a copy.
- **The image and the login volumes** belong to the container runtime. mhw does not touch them. A run that removes a
  file prints the commands that remove them, because the volumes keep a signed-in session.

## Consequences

- Good: one question fewer at install, and no image, runtime adapter or workflow to maintain.
- Bad: **local sessions on the Mac lose host isolation.** In a container, a session saw a fresh clone and its own
  login volumes, not the rest of the home directory. A local session now runs on the machine itself, with the deny
  rules and hooks as its limits. A session that needs isolation runs in Claude Code cloud.
- Bad: a container session running during the upgrade keeps going, but cannot be started again with the launcher.
- Bad: the cleanup code stays until no machine is left on 11.0 to 11.4.

## Links

- [The requirements document it closes](../mhw-product-requirements-document-agent-runtime.md)
