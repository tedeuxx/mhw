# ADR-0088: The plugin's push hook asks for a ready Issue

- **Status:** ~~proposed~~ accepted (2026-12-29; the owner's answer on a decision card, «Aceitar como está», recorded on
  [#853](https://github.com/tedeuxx/phw/issues/853#issuecomment-8194239053)). In force since v13.3.0.
- **Deciders:** the owner; written by Claude
- **Date:** 2026-12-29
- **Amends:** [ADR-0079](0079-a-generated-plugin-carries-phw-into-project-threads.md), with a second exception to *Hooks only for
  existential risk*

## Context and problem

A session can push work for hours before anything says that its Issue is not ready. The pull request's `review/issue` status
([ADR-0086](0086-a-status-for-a-ready-issue-and-a-build-worklog.md)) says it only when a pull request exists. The owner's goal
was «fail fast eh o goal»: the push is to fail early, the pull request is to hold the lock that counts, and a commit stays free.

## Decision drivers

- Fail at the first push, not at the merge.
- A false refusal costs more than a miss here: a miss leaves things as they were before this check. `review/issue` is not yet
  such a lock: no ruleset requires it (requiring it is [#854](https://github.com/tedeuxx/phw/issues/854) and the owner's act),
  and when this was decided it did not run yet: a release had to carry it to `main`. *(2026-12-31: the owner applied the
  ruleset, which now requires it on `rc/next`, [ADR-0086](0086-a-status-for-a-ready-issue-and-a-build-worklog.md).)*
- Nothing changes for a repository that did not ask for it, except that it can get the line where the hook cannot tell
  which checkout is pushed, or cannot read it.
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
  `loop-mode-repos:` line at column 0 the owner/name of the push URL, whatever the host: its last two path segments. A
  local path or a `file://` URL has no owner/name. Where the pushed revision declares the destination, the check runs, and
  says the line where it cannot finish.
- **With no declaration there is no GitHub call**, and the push is silent or gets the line. In a checkout that the hook reads,
  the line appears only where the push cannot be judged and the record at `HEAD` names the destination or, for a destination
  with no owner/name, the checkout's own repository: the owner/name of any URL of its remotes. It also appears where
  the hook does not read the checkout: a `cd` that it cannot follow, a `GIT_` variable before the push that may point
  elsewhere (`GIT_DIR`, and any but those for prompts, SSH, tracing and the like), a directory that is no checkout, a missing,
  failing or late git, or an error of the check.
- **What is judged.** Nothing when the push sends no commit but merges, deletes, is a dry run or pushes only tags. Otherwise
  the references of two sets together: the outgoing commits, and the branch's own, which are those that no remote-tracking
  ref holds except the destination branch's own, in any remote of the same repository. So a later small fix passes when the
  branch already named its Issue.
- **What qualifies.** One referenced Issue that is open, is not a pull request and carries `ready`. A reference is spelled as
  `review/issue` reads it, but the hook reads commit messages and the status reads the pull request's body, so one can pass
  where the other fails.
- **Refused (exit 2)** only when every reference was read and none qualifies, or there is none.
- **A push cannot be judged**, among others, when its destination has no owner/name, when the call changes what is sent
  before the push (`git checkout`, `reset`, `rebase`, `pull`, and the writing forms of `config`, `remote`, `branch`,
  `symbolic-ref` and `worktree`), for `--all`, `--branches`, `--mirror` and `--prune`, and when a `cd` cannot be followed.
  Where GitHub cannot be read, a declared push passes with the same line.
  The line goes in `systemMessage` and `additionalContext`, with no permission decision.
- **Time.** At most 6 s, and never past the 25th second of the hook's 30.
- **The second exception to *Hooks only for existential risk*:** in this plugin, the push hook may refuse a push for the
  Issue's label. `global/AGENTS.md` keeps its text, as for ADR-0079's exception, because `phw install` registers no such hook.

## Consequences

- Good: work with no ready Issue is stopped at its first push, and the message says which Issue and what to do.
- Good: an error of this check never blocks, and the credential check keeps its order and its behaviour.
- Bad: every repository that declares `loop-mode-repos:` for its loop gets this check, with no switch of its own.
- Bad: not judged: a push inside `bash -c`, `eval`, a script, an alias or a here-document, a push behind a wrapper such as
  `timeout 60`, `gh pr create` pushing the branch, and a push from a terminal or through an API or a connector.
- Bad: refused, though a person might expect a pass, until a commit has a `Refs #N` line: a branch stacked on another pushed
  branch, with no reference of its own; a small fix while a fetched pull request ref, such as `refs/remotes/origin/pr/1`,
  holds the branch, which is an exception to the later small fix above; and a revert or another commit that writes the
  reference as `Refs: #4` or `Refs o/r#4`.
- Bad: the release step of this repository (`workspace/README.md`, *Releasing the candidate*) commits a `bump:` whose message
  `src/commands/release-bump.js` writes from `.bumpversion.toml`, with no reference. A push of a release branch that holds
  no other commit with a `Refs #N` line to a `ready` Issue is refused, so that step now says to add the line by hand.
- Bad: a clone with no tracking ref for the base counts old commits as the branch's own. An old reference to a `ready` Issue
  then lets the push pass, and more than ten old references give the line.
- Bad: a variable set by `export` earlier in the same call is not seen, so `export GIT_DIR=/x/.git; git push` is judged on the
  session's checkout, and can be refused though it goes elsewhere.
- Bad: a repository renamed on GitHub and still pushed to under its old name is not recognised.
- Bad: a destination is read as it is before the call runs, and only its first push URL. Where that URL has an owner/name
  that is not declared, the push is silent, even if the same call changes the remote first (`git remote set-url`) or a later
  push URL of the remote is a declared repository.
- Bad: the declaration is read from the branch pushed, so the branch can edit itself out.
- Bad: a branch that names another Issue that happens to be ready passes. Whether it is the right Issue stays with the gate.
- Bad: with no Node.js that can run the checks, nothing is checked.
- Measured on 2026-12-29 ([#853](https://github.com/tedeuxx/phw/issues/853)): Claude Code 2.1.358, run with `-p --plugin-dir`
  over this branch's built plugin at `97a076e9`, on a project thread's machine, with a scripted local stand-in for the model's
  API that only calls Bash, and the real hook, git, `gh` and GitHub. A push that named an Issue without `ready` was refused and
  no branch was created; a push that named #853 passed in silence; a push from a folder that is not a repository put the line
  in the next request to the model.
- The reading of the commits and the line's wording have changed since `97a076e9`. The refused push was repeated at `9ef6026d`
  with the same result.
- With v13.3.0 loaded from the account's plugin, a new project thread's push that named only #856, open and not `ready`, was
  refused on 2026-12-29 and nothing reached GitHub ([record](https://github.com/tedeuxx/phw/issues/853#issuecomment-8195623029)).
- Not measured: a push that should pass in such a thread, and what the app shows a person for `systemMessage`.

## Links

- [#853](https://github.com/tedeuxx/phw/issues/853), with the acceptance criteria and the evidence of a real push.
- [Hooks](https://code.claude.com/docs/en/hooks): the JSON output of `PreToolUse` (documented; how far it was
  measured is under *Consequences*).
