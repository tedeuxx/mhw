# ADR-0088: The plugin's push hook asks for a ready Issue

- **Status:** proposed (the owner agreed to the cut on 2026-12-28, recorded on
  [#853](https://github.com/tedeuxx/phw/issues/853); the record is not ratified). In force once a release carries it to `main`.
- **Deciders:** the owner; written by Claude
- **Date:** 2026-12-29
- **Amends:** [ADR-0079](0079-a-generated-plugin-carries-phw-into-project-threads.md), with a second exception to *Hooks only for
  existential risk*

## Context and problem

A session can push work for hours before anything says that its Issue is not ready. The pull request's `review/issue` status
([ADR-0086](0086-a-status-for-a-ready-issue-and-a-build-worklog.md)) says it only when a pull request exists. The owner's goal
was «fail fast eh o goal»: the push fails early, the pull request holds the lock that counts, and a commit stays free.

## Decision drivers

- Fail at the first push, not at the merge.
- A false refusal costs more than a miss here, because the pull request's status still holds what the hook lets through.
- Nothing changes for a repository that did not ask for it.
- The credential check at the push must not be weakened.

## Considered options

1. **The plugin's push hook reads the commits and the Issues (chosen).** Trade-off: a second hook that refuses an act, a GitHub
   call at a push, and a reading of command text that cannot see every push.
2. **The pull request's status alone.** Recommended by the intake's review (`harness-engineer`), because the hook might not see
   the checkout or reach GitHub. Not chosen: the owner decided to fail at the push. Where the hook cannot read, it passes.
3. **A git `pre-push` hook.** It would see the commits git sends, whatever the command. Rejected: a project thread installs
   nothing in the checkout, and the plugin cannot set one up without writing into the user's repository.

## Decision outcome

In the plugin only, after the credential check passed, `src/plugin/ready-check.js` judges a `git push` of the Bash tool.

- **Declared repositories only.** `docs/loop-mode.md`, as committed in the revision pushed, names on its first
  `loop-mode-repos:` line at column 0 the owner/name of the push URL, whatever the host. Elsewhere there is no output and no
  GitHub call.
- **What is judged.** Nothing when the push sends no commit but merges, deletes, is a dry run or pushes only tags. Otherwise
  the references of the branch's own commits: those that no remote-tracking ref holds except the destination branch's own, in
  any remote of the same repository. So a later small fix passes when the branch already named its Issue.
- **What qualifies.** One referenced Issue that is open, is not a pull request and carries `ready`. The references are the ones
  `review/issue` reads.
- **Refused (exit 2)** only when every reference was read and none qualifies, or there is none.
- **Passes with one line** when the checkout or GitHub cannot be read, when the call moves what is sent before the push
  (`git checkout`, `rebase`, `config` and the like), for `--all`, `--mirror` and `--prune`, and when a `cd` cannot be followed.
  The line goes in `systemMessage` and `additionalContext`, with no permission decision.
- **Time.** At most 6 s, and never past the 25th second of the hook's 30.
- **The second exception to *Hooks only for existential risk*:** in this plugin, the push hook may refuse a push for the
  Issue's label. `global/AGENTS.md` keeps its text, as for ADR-0079's exception, because `phw install` registers no such hook.

## Consequences

- Good: work with no ready Issue is stopped at its first push, and the message says which Issue and what to do.
- Good: an error of this check never blocks, and the credential check keeps its order and its behaviour.
- Bad: every repository that declares `loop-mode-repos:` for its loop gets this check, with no switch of its own.
- Bad: not judged: a push inside `bash -c`, `eval`, a script, an alias or a here-document, `gh pr create` pushing the branch,
  and a push from a terminal or through an API or a connector.
- Bad: a repository renamed on GitHub and still pushed to under its old name is not recognised.
- Bad: the declaration is read from the branch pushed, so the branch can edit itself out.
- Bad: a branch that names another Issue that happens to be ready passes. Whether it is the right Issue stays with the gate.
- Bad: with no Node.js that can run the checks, nothing is checked.
- Measured on 2026-12-29 ([#853](https://github.com/tedeuxx/phw/issues/853)): Claude Code 2.1.358, run with `-p --plugin-dir`
  over this branch's built plugin at `97a076e9`, on a project thread's machine, with a scripted local stand-in for the model's
  API that only calls Bash, and the real hook, git, `gh` and GitHub. A push that named an Issue without `ready` was refused and
  no branch was created; a push that named #853 passed in silence; a push from a folder that is not a repository put the line
  in the next request to the model.
- Not measured: the plugin installed in an account and loaded by claude.ai in a thread, which needs a release, and what the
  app shows a person for `systemMessage`.

## Links

- [#853](https://github.com/tedeuxx/phw/issues/853), with the acceptance criteria and the evidence of a real push.
- [Hooks](https://code.claude.com/docs/en/hooks): the JSON output of `PreToolUse` (documented; how far it was
  measured is under *Consequences*).
