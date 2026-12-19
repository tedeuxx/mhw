# Runbook: method backlog sync (mhw → tadeumendonca-skills)

The owner's decision of 2026-10-12 on [#62](https://github.com/tedeuxx/mhw/issues/62): a method demand
opened in mhw is reflected as a twin Issue in `tedeuxx/tadeumendonca-skills`, adapted to the plugin's
format, and the two stay in sync. The weekly -skills sprint drains the twins and releases the plugin
([ADR-0032](../adr/0032-this-repository-is-the-single-source-of-the-working-method.md), 2026-10-12
amendment). The workflow is
[`.github/workflows/method-issue-sync.yml`](../../.github/workflows/method-issue-sync.yml).

**Evidence level:** written and tested (structure and the sync script, against a stub `gh`), and
**measured end to end on `main`** by canary 4 (2026-10-12, v5.5.3): the twin was created, linked and
closed (see *Canary history*). The three canaries before it failed before any write to
tadeumendonca-skills. GitHub runs `issues` and `workflow_dispatch` workflows from the default branch.

## What it does

| mhw event, on an Issue labelled `method` | Result |
| --- | --- |
| the `method` label is added | the twin is created, or updated if it exists |
| the Issue is edited (title or body) | the twin is updated |
| the Issue is closed | the twin is closed |
| the Issue is reopened | the twin is reopened |
| Actions → method-issue-sync → Run workflow, with an Issue number | that Issue is synced (only if it carries `method`) |
| the same, with the number empty | backfill: every open `method` Issue is synced, one at a time |

The twin is the Issue the mirror App opened in tadeumendonca-skills carrying the hidden marker
`<!-- mhw-issue: tedeuxx/mhw#N -->`, with a link back. tadeumendonca-skills is public, so anyone can
open an Issue carrying a marker: such an Issue is ignored, named in a run warning, and never edited.
On first creation the mhw Issue gets one comment with the twin's URL; only a comment posted by GitHub
Actions counts as that link, so a marker typed into someone else's comment does not suppress it.

Not mirrored:

- **Removing the `method` label leaves the twin open.** Close the twin by hand, or close the mhw Issue
  while it still carries the label.
- Deleting or transferring the mhw Issue, and comments.
- An edit made directly on the twin is overwritten by the next sync.

## Already done (2026-10-12)

- The GitHub App `tedeuxx-mhw-mirror` exists, with **Issues: read and write** and **Metadata: read**
  only, installed only on `tadeumendonca-skills` (set by the orchestrator).
- The label exists in mhw. To recreate it:

  ```sh
  gh label create method --repo tedeuxx/mhw --color 1D76DB \
    --description "A method demand: mirrored as an Issue in tadeumendonca-skills (#62)"
  ```

## What is left for the owner

1. **Generate the App's private key.** Open <https://github.com/settings/apps/tedeuxx-mhw-mirror>, note
   the **App ID** shown at the top, and under *Private keys* click *Generate a private key*. The browser
   downloads a `.pem` file.
2. **Store the three secrets** in tedeuxx/mhw. `gh secret set` reads the value from the prompt or from
   standard input, so nothing lands in the shell history:

   ```sh
   gh secret set MHW_MIRROR_APP_ID --repo tedeuxx/mhw            # paste the App ID
   gh secret set MHW_MIRROR_APP_PRIVATE_KEY --repo tedeuxx/mhw < ~/Downloads/<the-file>.pem
   claude setup-token                                            # prints a long-lived token
   gh secret set CLAUDE_CODE_OAUTH_TOKEN --repo tedeuxx/mhw      # paste that token
   ```

   Then delete the `.pem` file. Check the names (values are never shown):

   ```sh
   gh secret list --repo tedeuxx/mhw
   ```

   Until all three exist, every run skips with a notice (*secret(s) not set*) and stays green.
3. **Run the canary**, after the release candidate carrying this workflow is merged to `main`:

   ```sh
   gh issue create --repo tedeuxx/mhw --title "Canary: method backlog sync" \
     --body "Canary for #62. Change one line in the README of the skills plugin. Acceptance: the twin appears."
   gh issue edit <N> --repo tedeuxx/mhw --add-label method
   gh run list --repo tedeuxx/mhw --workflow method-issue-sync.yml --limit 1
   ```

   Expected: the run is green; a twin titled `[mhw#<N>] Canary: method backlog sync` appears in
   tadeumendonca-skills; the mhw Issue gets one comment linking it. The canary also confirms the
   author login the script expects for the App, `app/tedeuxx-mhw-mirror` (`TWIN_AUTHOR` in
   `.github/scripts/method-issue-sync.js`, Node since #500, a hypothesis until then): if it is wrong, the twin is created
   but the `verify` step fails red with "no twin", and a second twin appears on the next run.

   ```sh
   gh issue view <twin number> --repo tedeuxx/tadeumendonca-skills --json author --jq .author.login
   ```

   ```sh
   gh issue list --repo tedeuxx/tadeumendonca-skills --search "mhw#<N> in:title" --state all
   gh issue close <N> --repo tedeuxx/mhw
   ```

   Expected: a second run closes the twin. The canary passes when both happened; the closed pair can
   stay as the record.

### Canary history

- **First canary 2026-10-12: failed, bubblewrap missing; fix written and tested in
  [#163](https://github.com/tedeuxx/mhw/pull/163); not run yet; the next canary is the probe.** The
  isolation recipe (bubblewrap and socat, the AppArmor user-namespace sysctl, and the smoke test
  `bwrap --unshare-user --ro-bind / / /bin/true`) is measured on a PR runner: `isolation-smoke` passed on
  #163 (run 38273021598). That measures the recipe, not the action's use of it. On v5.5.0, run 38269161317 on mhw#162: the sync job
  could not set up Claude Code because `CLAUDE_CODE_SUBPROCESS_ENV_SCRUB` needs bubblewrap, which
  ubuntu-latest does not ship. No twin was created. The backlink job ran anyway and went green with
  "nothing to link"; since #163 it runs only after a successful sync and fails red when it finds no twin.
- **Second canary 2026-10-12: failed, most likely because the env scrub dropped the tokens (inferred on
  the runner); fix written and tested in
  [#165](https://github.com/tedeuxx/mhw/pull/165); not run yet; the next canary is the probe.** On v5.5.1,
  run 38294048591 on mhw#162: isolation worked, the model ended after two turns, no twin, and `verify`
  failed red. Claude Code 2.1.296 (the version the pinned action installs) drops every env name shaped
  like a secret from Bash subprocesses when `CLAUDE_CODE_SUBPROCESS_ENV_SCRUB` is set: read from its
  bundle, and measured locally on the same version (macOS) with a probe that saw `MHW_TOKEN` and
  `MHW_SKILLS_TOKEN` absent and `MHW_ISSUE`, `MHW_SYNC_DIR` present. That the script answered
  `MHW_TOKEN is not set` on the runner is inferred: the tool output was not printed. Since #165 the sync
  job stashes the inputs as 0600 files the script reads, a missing input is exit 3 `MISSING-INPUT`, and a
  `final-line` step prints the model's last result (never tool input or output) in the job log.
- **Third canary 2026-10-12: failed, the Write tool was denied the body file; fix written and tested in
  [#167](https://github.com/tedeuxx/mhw/pull/167); not run yet; the next canary is the probe.** On v5.5.2,
  run 38307434605 on mhw#162: the inputs reached the script (#165 worked), then `final-line` printed
  `permission_denials: 1` and the model's report that the Write tool was denied the file under
  `method-sync/` (observed in the job log); `verify` failed red. The cause, measured locally on Claude
  Code 2.1.296 headless with scrub=1 and inferred on the runner: file writes are matched against
  `Edit(path)` rules only, and the workflow's `Write(path)` rule granted nothing (2.1.296 says so on
  stderr; the runner log does not show that line). Since #167 the rule is `Edit(//<runner.temp>/method-sync/**)`
  with the Edit tool itself still disallowed; measured locally, it lets Write create a file there and
  denies the sibling `method-sync-input`, a `../` traversal into it and the cwd, without `--add-dir`.
  Since #500 the rule is `Edit(//<runner.temp>/method-sync/*.md)`, and the job writes
  `method-sync/package.json` (`{"type":"module"}`) first, so node refuses to run a body file named through
  the script's path (ADR-0032, the 2026-11-21 amendment). The `*.md` form was measured by the harness-engineer
  lens on Claude Code 2.1.296 and 2.1.330, not on the runner.
- **Canary 4 2026-10-12: passed.** On v5.5.3 (carrying #167), mhw#162: run 38324740491 created
  tadeumendonca-skills#564, authored by `app/tedeuxx-mhw-mirror` (so `TWIN_AUTHOR` is confirmed),
  `verify` passed (OPEN) and the back-link was posted by `github-actions`; closing mhw#162 started run
  38324871241, which closed the twin, `verify` passed (CLOSED) and the back-link was not posted again.
  `final-line` reported `permission_denials: 0` both times.

## Cost

Each sync run is one Claude Code session (at most 30 turns) on the owner's Claude subscription, through
`CLAUDE_CODE_OAUTH_TOKEN`, and counts against its usage limits. **Every edit of a labelled Issue (title
or body) spends one run**, so a burst of edits is a burst of runs (one at a time per Issue; a newer queued run replaces an
older queued one). A backfill runs one session per open `method` Issue. The back-link job uses no model.

## Revoke

Any one of these stops it; the first is the quickest and is undone with `gh workflow enable`:

```sh
gh workflow disable method-issue-sync.yml --repo tedeuxx/mhw
gh secret delete CLAUDE_CODE_OAUTH_TOKEN --repo tedeuxx/mhw
gh secret delete MHW_MIRROR_APP_PRIVATE_KEY --repo tedeuxx/mhw
gh secret delete MHW_MIRROR_APP_ID --repo tedeuxx/mhw
```

To revoke the credentials themselves: delete the private key (or uninstall the App from
tadeumendonca-skills) on <https://github.com/settings/apps/tedeuxx-mhw-mirror>, and revoke the
long-lived Claude Code token in the claude.ai account settings where such tokens are listed (that page
was not checked for this runbook).

## Safety, and its limits

- The mhw Issue's text is treated as data, not instructions; the prompt says so, because whoever can
  edit the Issue controls that text. That is an instruction to a model, not a guarantee.
- The agent has one shell route, the executable `.github/scripts/method-issue-sync` (Node since #500: its
  allow rule is exactly `Bash(.github/scripts/method-issue-sync:*)`, no rule names `node`, and a path
  through it, `<it>/../<file>`, fails with ENOTDIR in the kernel), and no Read, Glob or Grep tool.
  Claude Code's built-in read-only commands (`cat`, `head`) still read files in the working directory,
  the public checkout; the input files, the environment and paths outside it were refused (measured by
  the harness-engineer lens on PR #541, Claude Code 2.1.296 and 2.1.330, macOS). The
  script writes only to the twin (found by the marker), refuses a body file outside the run's scratch
  directory, refuses a body or title shaped like a credential, and mirrors state only in the direction
  the mhw Issue is in. It also refuses a title or body containing any 12-character run of a token the
  run holds. A refusal names an argument's position or kind, never its value. The credential patterns
  are a short list, not a scanner.
- The script's inputs, the two tokens included, are 0600 files in a 0700 `method-sync-input` directory
  under the runner's temp directory, written by `stash-inputs` before the agent; the Write tool reaches
  only the sibling `method-sync` (through an `Edit(path)` rule, the form Claude Code matches writes
  against; measured locally on 2.1.296, not on the runner), and `stash-inputs` refuses a directory inside it and never replaces a
  file. The tokens are not in the agent's environment. The runner is discarded with the job.
- `CLAUDE_CODE_SUBPROCESS_ENV_SCRUB` is set: a best-effort scrub of Anthropic, cloud and Actions secrets
  from the agent's subprocesses, per the action's own documentation. Not measured.
- After the agent, a `verify` step (no model) fails the run unless the twin exists and its state is
  the mhw Issue's. It does not check the twin's text.
- Personal data and client or employer names are kept out of the twin by the prompt only. The
  `outbound-scan` check does not run on Issues.
- The mhw token in the agent's job is read-only; the token that comments on mhw is in a separate job
  with no agent.
