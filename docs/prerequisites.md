# Prerequisites: tools and subscriptions, checked, never applied

Issue [#89](https://github.com/tedeuxx/phw/issues/89),
check-only scope (owner decision, 2026-10-05). The declaration is
[`global/prerequisites.json`](../global/prerequisites.json); the checker is
~~`global/prerequisites.py`~~ [`src/lib/prerequisites.js`](../src/lib/prerequisites.js) (Node since
[#494](https://github.com/tedeuxx/phw/issues/494)), run as the last section of `./phw check`.

```sh
./phw check   # installed targets, then prerequisites
```

## What the declaration holds

One entry per tool or subscription: name, category (`paid-subscription`, `free-account`, `local-tool`,
`os-feature`), `required` overall, the requirement per workflow lane (`workstation`, `delivery`, `site`,
`content`, `ci`), how presence is detected, how authentication is detected, the preferred settings that
can be checked, and the manual step or documentation link. It is generic: no account, project key,
repository owner or credential value.

## What a line means

| Tag | Meaning | Fails the check |
|---|---|---|
| `OK` | present; authenticated or preferred settings matched where a probe exists | no |
| `MISSING` | not found, and required overall or in a lane the overlay activates | **yes** |
| `ABSENT` | not found, optional | no |
| `NOAUTH` | present, and its read-only probe says not authenticated | no |
| `DRIFT` | present, but below a minimum/preferred version or off the preferred settings | no |
| `NOCHECK` | an account with no local client and nothing verified, or its service unreachable | no |
| `MANUAL` | nothing on the machine can detect it (a subscription, a domain, a browser account) | no |
| `SKIP` | not applicable on this operating system | no |

Every non-`OK` line ends with `->` and the manual step. Exit codes: `0` no required item missing; `1`
at least one; `2` the declaration is invalid (nothing checked). Authentication and drift are reported,
not failed: repairing them is the owner's act, and this command never prompts for a credential.

## The probes, a closed set

The declaration can only choose among probes implemented in `prerequisites.js`; anything else is
refused as an invalid declaration.

- **Tools:** `command -v`, then the one invocation `COMMANDS` in `prerequisites.js` allows for that
  command: its version query (`--version`, or `version` for Terraform), or for `xcode-select` alone its
  path query `-p`. The command name and its arguments are taken from that constant table, never from
  the declaration's strings. An agent harness such as `claude` is run with
  `--version` only, so no check can send a prompt to a model (`claude -p` is refused as invalid).
- **No side effects from a probe:** every child runs with `TFENV_AUTO_INSTALL=false`,
  `CHECKPOINT_DISABLE=1`, `GH_NO_UPDATE_NOTIFIER=1` and `HOMEBREW_NO_AUTO_UPDATE=1`. A tfenv `terraform`
  shim otherwise downloads and installs a missing version during `terraform version` (measured by the
  harness-engineer lens on tfenv 3.0.0). Other version managers (asdf, mise, volta) are not measured.
- **GitHub:** `gh auth status`, which contacts GitHub. Its output names the account, so it is only
  classified, never printed. "Not logged in" reads `NOAUTH`. Any other failure triggers one tokenless
  GET of `https://api.github.com/zen`: unreachable reads `NOCHECK` (`GitHub unreachable`), reachable
  reads `NOAUTH`. When authenticated, ~~`global/github-repo-settings.sh --check OWNER/REPO`~~ *(the
  script was removed 2026-10-18, Issue #206)* one read-only
  `gh repo view OWNER/REPO --json mergeCommitAllowed,squashMergeAllowed,rebaseMergeAllowed`, compared
  with `global/github-repo-settings.json` (the no-squash standard, ADR-0016) for each repository in the
  overlay, or this checkout's `origin`. A setting that differs is `DRIFT`; one absent or not a boolean
  reads `unknown` and is `DRIFT` too; a read that fails is `not checked`. The fix is the owner's
  `gh repo edit OWNER/REPO --enable-merge-commit --enable-squash-merge=false --enable-rebase-merge=false`.
- **SonarCloud:** with `SONAR_TOKEN` in the environment, a GET of `/api/authentication/validate`; with
  project keys in the overlay, a GET of `/api/components/show` per key (with the token if present).
- **HCP Terraform:** with `TFC_API_TOKEN` in the environment, a GET of `/api/v2/account/details`.
- Every GET runs in a worker thread (`src/lib/http-get.js`) that the check waits for, so the GET starts
  no process and the token is sent only as its `Authorization` header.
- No probe child (`git`, `gh`, `terraform`, any `--version` query) gets a token: every variable a
  declared item names as its `auth.env` is removed from a probe's environment first. The Python
  checker passed them on (#494, a declared narrowing). The installers' `--check`, which the full
  `phw check` runs before this section, still inherits the caller's environment.
- Proxies: like Python's `urllib`, the GET honours `http_proxy`, `https_proxy` and `no_proxy` (either
  case) from the caller's environment: its worker runs with `--use-env-proxy` and those variables only.
  On Node 26, the `engines.node` floor, the result is the same as with `urllib` (golden case
  `prereq-proxy-from-the-environment`, compared in CI on 26.13.1). The residual: the macOS system proxy
  settings, which `urllib` read when no variable was set, are not read. A GET that cannot get through
  reads `NOCHECK`, never `OK`.
- `PATH` entries that are not absolute (a relative directory, an empty entry, `.`) are not searched, so a
  tool found only through one reads `MISSING`. Python's `shutil.which` searched them (#494).
- With no token in the environment the line reads `not checked (credential not available)` and no call
  is made. A token is read from the environment only, never printed, never written, and never sent
  after a redirect. A service URL override is honoured only for a plain-HTTP `127.0.0.1` address with
  a port (tests), read as `urllib.parse.urlsplit` reads it: leading control characters and spaces
  stripped, then every tab, carriage return and newline removed (`test/golden/S23/base-url.json`).

## Owner-specific values: the untracked overlay

*(2026-12-27:)* "The overlay" on this page is the folder of the profile in use. With none, no overlay is read. For this
repository's `overlay/`, name `WORKSTATION_OVERLAY=repository` or install with it.

`overlay/prerequisites.local.json`, gitignored by `*.local.json`:

```json
{"lanes": ["delivery", "site"], "github_repos": ["OWNER/REPO"], "sonar_projects": ["PROJECT_KEY"]}
```

`lanes` makes the items required in those lanes fail the check when missing. Invalid values are
ignored and named in a `PREREQ` line.

## Evidence level

*Written and tested.* ~~The suite `global/prerequisites_test.py`~~ Since #494 the suite
`test/check/prerequisites.test.js` runs the
prerequisites section with fake tool shims on a `PATH` holding nothing else, a throwaway `HOME`, a stub `gh`
that never contacts GitHub, and a loopback HTTP server standing in for SonarCloud and HCP Terraform:
present, missing (required, optional, lane-activated), version drift, unauthenticated, settings drift,
valid and rejected tokens, unreachable service, an offline `gh`, a shim that installs unless the probe
switches are set, and the closed command table. Twenty-two source mutations of `prerequisites.py` and
two of `cmd_check` each turned it red; the restored files stayed green. One read-only run on the reference
machine (2026-10-05): `gh auth status` and the merge-settings `--check` of this repository both passed.
*Amended 2026-10-18 (Issue #206):* the merge-settings read moved into `prerequisites.py`; its suite
adds an unreadable repository and an absent field, and five source mutations of the new read each
turned it red (one only after the stub learned to print a document on a failed read).
The SonarCloud and HCP Terraform calls have not been run against the real services.
*Amended 2026-11-21 (#494, S23 of #470):* the check is Node. `test/golden/S23/` holds the Python
original's transcripts of these cases and more, and the Node check reproduces them (one declared
difference, an `AGENTS.md` that is not UTF-8). Since then `node` is a required item at the `engines.node`
floor (26). ~~`python3` stays required, because `mhw install`, `update` and `uninstall` still run
`global/workstation.py`.~~ *Amended 2026-11-21 (#495, S24 of #470):* `phw install`, `update` and
`uninstall` are Node too, and `global/workstation.py` is gone. ~~`python3` stays required, because
`global/install-managed.sh` still runs `/usr/bin/python3` for the admin layer until S26 (#496).~~
*Amended 2026-11-21 (#496, S26 of #470):* the admin layer is `phw install-admin`, in Node, and runs no
Python and no `jq`: that was the last installer to run `/usr/bin/python3`. ~~`python3` and `jq` stay in
`global/prerequisites.json` until S32 removes them (owner ruling «Adiar para a S32»), so their entries'
own words, which still name `install-managed.sh`, are corrected there.~~
*Amended 2026-11-22 (#502, S32 of #470, [ADR-0050](adr/0050-one-node-runtime.md)):* `python3` and `jq`
are removed from `global/prerequisites.json` (the owner's ruling on #494, «Adiar para a S32»), and
`python3` and the dead `pwsh` probe leave the closed probe set. phw needs Node.js 26 or later and git;
no Python, PowerShell or `jq`. `jq` stays in the probe set, so another declaration may still name it. A
declaration (`WORKSTATION_PREREQUISITES`) that names `python3` or `pwsh` is now refused as naming a
command outside the probe set; the overlay declares no items, so it is not affected.

## Not covered

Whether a subscription is active and paid is not observable from a CLI being on `PATH`; the Claude
line reports the client only, and its sign-in is not probed. AWS, the domain, GA4,
LinkedIn, X and YouTube are `MANUAL`. Applying any setting to a real account is out of this scope.
