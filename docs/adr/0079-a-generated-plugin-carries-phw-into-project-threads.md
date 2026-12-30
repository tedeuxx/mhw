# ADR-0079: A generated plugin carries phw into claude.ai project threads

- **Status:** accepted; amended 2026-12-29: a second hook exception. The push hook also asks for a ready Issue, in
  [ADR-0088](0088-the-push-hook-asks-for-a-ready-issue.md), [accepted on 2026-12-29](https://github.com/tedeuxx/phw/issues/853#issuecomment-8194239053). The record itself: accepted on the owner's [approval on PR 815](https://github.com/tedeuxx/phw/pull/815#issuecomment-8106708820), 2026-12-26, the first exception below included.
- **Deciders:** the owner, who set this as the priority on 2026-12-26 ("my workflow has to work in projects, threads and the
  cloud environment", translated); written by Claude
- **Date:** 2026-12-26
- **Amends:** the common brief's rule *Hooks only for existential risk*, with one exception (below)

## Context and problem

phw reached the cloud first through the environment's setup script. claude.ai projects with threads then turned out to be a better
form of the cloud work that the owner was after, and brought requirements that the setup script cannot meet.

A claude.ai project thread reads no settings of the machine it uses. phw installs there and `phw check` passes, but only
its skills reach the thread: the brief is not loaded and no deny rule holds ([#798](https://github.com/tedeuxx/phw/issues/798)). A thread does load the plugins of
the owner's account. On 2026-12-26 a test plugin's `PreToolUse` hook refused a command in three project threads, once on the first
tool call, and in one regular cloud session. Its `SessionStart` text arrived too, sometimes only after the first tool calls.

## Decision drivers

- The same rules and the same refusals wherever the owner works, from one source.
- A refusal must not depend on the model having read the rules.
- A plugin cannot carry permission rules, a permission mode or a `CLAUDE.md`.

## Considered options

1. **A plugin generated from phw's own files, its deny list enforced by a hook.** One source, and a refusal that works in a thread.
   It needs a script that reads shell commands, which is code to maintain.
2. **The rules as project instructions only.** Nothing to build, and present from the first message. Nothing is refused, and
   the text is copied by hand into each project.
3. **Hooks that use the vendor's `if` field with each deny rule.** No script. Rejected on measurement (Claude Code 2.1.358): it let
   `/usr/bin/sudo true` and `cat .env` through, and refused an ordinary `for` loop.

## Decision outcome

Option 1.

- **`src/plugin/build.js` writes `plugins/phw/`** from `global/AGENTS.md`, `global/permissions.json`, `method/` and the
  fixed-pattern check. The folder is committed, and a test fails when it differs from its sources.
- **`guard.js` applies the deny list and asks before connector acts.** Its reference is Claude Code: `test/plugin/guard-corpus.json`
  records what 2.1.358 did with 289 calls under the same rules. The guard refuses every call that Claude Code refused, and 21
  that it did not, such as `bash -c 'sudo true'`. An error in it stops the call.
- **The prompt check stops a credential only.** In a thread a prompt can be a relayed message, and nobody sees the notice there.
  The push check keeps every category.
- **The brief goes in two texts**, because Claude Code cuts a hook's text at 10,000 characters. Three sections about an
  installed machine stay out.
- **The exception to *Hooks only for existential risk*:** in this plugin, a hook may enforce the deny list and ask before a connector
  act, because no native rule reaches these sessions. When a thread honours permission rules, the hook goes. This record is
  the exception: `global/AGENTS.md` keeps its text, because `phw install` registers none of these hooks.
- **The skills and agents go in as the method has them**, without `cleanup`, which clears an installed machine. A plugin's agent
  answers only to `phw:<name>`, so each skill that names one opens with a line that says so. Measured on 2.1.358: a typed
  `/need-me` loads its text, and `phw:quality-assurance` starts with its preloaded skill and the rules.
- **One of the two in each place.** Where both are, each skill is listed twice, and in a thread the two can be different
  releases. A workstation keeps the install, whose rules are native, and turns the plugin off (`claude plugin disable phw@synced`). A
  cloud environment keeps the plugin, and its setup script stops installing phw.
- **The owner's profile stays out of the committed plugin**, which anyone can install. Each person builds a copy with their own
  (`--mine`, with `WORKSTATION_OVERLAY` naming their folder; ~~without it the copy takes `overlay/`~~ *(struck 2026-12-27,
  [ADR-0077](0077-the-baseline-brief-in-the-managed-layer-personal-rules-in-the-profile.md): the build
  refuses without it)*) and uploads it to their account.

*(Amended 2026-12-29, [#853](https://github.com/tedeuxx/phw/issues/853),
[ADR-0088](0088-the-push-hook-asks-for-a-ready-issue.md), ~~proposed~~ accepted 2026-12-29.)* A second exception: in this plugin, the push hook may also
refuse a push whose commits name no open `ready` Issue, where the repository declares itself.

## Consequences

- Good: a thread refuses every recorded call that the workstation refuses. The record is a sample, not a proof for every spelling.
- Good: a change to the deny list or the brief reaches the plugin by one command, and a test holds it.
- Bad: every tool call starts a Node.js process (about 80 ms for a shell command, measured in a container). Where the hooks
  find no Node.js that can run them, a rough reading refuses the usual forms of `sudo`, `rm -r`, a forced push and `.env` files; other forms can
  pass, and a line at session start says so.
- Bad: the guard reads command text. A command built at run time, a script file or a path with a wildcard passes, as it does
  with the native rules.
- Bad: the rules can arrive after a session's first action, so a short text in the project's instructions is still useful.
- Bad: where the hooks cannot read the checkout, a push is checked by its command text only, not by the commits it sends.
- Measured in one project thread on 2026-12-26, with this plugin, built with a profile, uploaded to the account: the rules and the profile were there before the first
  tool call, the 35 skills and 6 agents were listed, reading `.env`, `rm -rf` and a forced push were refused, and ordinary
  commands ran. claude.ai refused the first upload, because a description held `<` and `>`: a test now holds that.
- Measured the same day in a second thread, with the plugin of this record's pull request and an environment that installs only Node.js: each
  skill was listed once, `phw:scrum-master` started with the rules, and the refusals held.
- Measured on 2026-12-27, installed in the account from this repository's marketplace: v13.0.0 loaded in a new thread, and a read of `.env` was
  refused. No agent was started, and nothing else of the deny list was tried. It also loaded in a second
  project, where `/phw:need-me` ran; no refusal was tried there.
- Not measured: where a thread runs its hooks (the agent does not run in the machine that holds the checkout), the `ask` answer
  there, a regular cloud session with the plugin and no install, and Cowork.

- *(2026-12-26)* Good: the `plugin-install` job installs the plugin from this repository's marketplace before each merge. An install answers "ok" over
  a plugin whose hooks do not load (measured on 2.1.355), so the job reads the list of installed plugins, not that answer.
- *(2026-12-26)* `plugin.json` has no `version`, on purpose: Claude Code then takes the commit as the version, so a release needs no second number to
  raise. The price is one warning, which is why the job validates without `--strict`.
- *(2026-12-26)* A bad release is undone by a new release with the revert (`workspace/README.md`, *Releasing the candidate*).

## Links

- [ADR-0033](0033-paste-cleaning-wrapper-primary-hook-safety-net.md), [ADR-0072](0072-listed-terms-matched-locally-the-model-judge-retired.md),
  [ADR-0073](0073-connector-acts-are-ruled-by-effect.md)
- [Hooks in plugins, and how a plugin loads](https://code.claude.com/docs/en/plugins/loading)
