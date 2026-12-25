# ADR-0031: Pre-authorise the inner loop at user level, widened only behind the admin deny floor

- **Status:** ~~proposed~~ accepted (2026-11-17, the owner's ratification recorded on [Issue #24](https://github.com/tedeuxx/mhw/issues/24#issuecomment-6962031588); see the amendment "2026-11-17: accepted" below)
- **Date:** 2026-10-05
- **Deciders:** the owner (written by agents-lead)
- **Issue:** [#83](https://github.com/tedeuxx/mhw/issues/83)
  (part of [#52](https://github.com/tedeuxx/mhw/issues/52);
  related: [#55](https://github.com/tedeuxx/mhw/issues/55),
  [#59](https://github.com/tedeuxx/mhw/issues/59),
  [#80](https://github.com/tedeuxx/mhw/issues/80))

## Context and problem

The owner, on #83 (2026-10-05), verbatim:

> "tambem faz parte desse projeto organizar a preautorizacao de tools e comandos necessarias para atingir
> o nivel de autonomia by design confiando na barreira protetora do managed workstation proposto."

and, on the same Issue:

> "outro: todo agent precisa ter automomia de permisoes e tools refinado ao nivel de propostio que ele
> implementa ao loop."

His standing rules for this work: least privilege per purpose with full autonomy inside it; deny always
beats allow; the allow list lives at user level and the barrier in the admin layer; no per-request or
expiring waivers (owner decision of 2026-10-05 on #52); defend the perimeter, not the behaviour, so no
new hooks.

Before this record the repository rendered only what may **never** run (the deny floor, ADR-0016). What
may run **without asking** was each harness's default, so routine inner-loop commands stopped for a
human, and the owner's prompt budget was spent on acts the floor already bounds.

## Decision drivers

- Native first: each harness's own allow carrier, from one versioned source.
- Deny beats allow on every harness that carries a floor, and the allow list must not be able to reach
  around the floor through a spelling the floor does not list.
- The widening depends on the barrier: no admin floor, no wide allow list.
- No new hook, no waiver, nothing written to the admin layer by this step.

## Considered options

1. **One source, rendered natively at user level, in two tiers keyed on the admin floor (chosen).**
   `global/allow-list.conf` holds `narrow` (read and inspect) and `wide` (the full inner loop on a
   feature branch) entries. `install.sh` renders the wide tier for a harness only
   while that harness's admin deny floor is complete; otherwise the narrow tier, with one `RISK` line.
   *Trade-off:* the tier follows a file under the admin root, so a removed admin floor leaves a wide
   list installed until the next install; `--check` reports that as drift (below).
2. **One flat list, always rendered.** Simpler. *Rejected:* without the admin floor, the user-level
   floor can be dropped by a session flag (`--setting-sources project`, measured in ADR-0016), so a
   flat list would pre-authorise writes with no barrier left. That breaks the owner's order rule.
3. **Allow by permission mode alone** (`bypassPermissions` in Claude Code, `never` approval in Codex).
   *Rejected:* both remove the prompt for every act, not for a purpose; the floor already denies the
   bypass flags, and the result is not least privilege.
4. **Put the allow list in the admin layer.** *Rejected by the owner's placement rule:* the allow list
   is a convenience he tunes; only the barrier is administrator-held.

## Decision outcome

Option 1. The narrow tier is cut to least privilege. The wide tier is the full inner loop, by the owner's
decision on #83 (2026-10-05, a native picker, recorded on the Issue). It exists only behind the
root-owned admin deny floor, which no agent can change. Per harness:

| Harness | Carrier (written) | Narrow tier | Wide tier (admin floor complete) |
| --- | --- | --- | --- |
| Claude Code | `permissions.allow` merged into `~/.claude/settings.json` (union, ownership recorded under `personal-multi-harness-workstation-configuration-owned-allow`); `permissions.defaultMode` only when the owner set none; owned `permissions.deny` entries (the `Edit` protections in every tier, the escaping options in the wide tier) | 10 `Bash(...)` rules (`git status`, `git rev-parse`, `git describe`, `git worktree list`, `gh issue view/list`, `gh pr view/list/diff/checks`); no mode | 32 rules: adds `git diff/log/show/grep/blame/ls-files/branch/fetch`, `git switch -c`/`--create`, `git add --`, `git commit -m`, and the repository's 10 test suites by script; 10 escaping-option denies; `acceptEdits` |
| Codex | `~/.codex/rules/workstation-allow-list.rules` (`allow` and `forbidden` prefix rules, **loaded in every session**) and `~/.codex/workstation.config.toml`, a profile used with `codex --profile workstation` | 10 allow rules; `approval_policy = "on-request"`, `sandbox_mode = "read-only"` | 22 allow rules, 10 forbidden escaping options, no test runner; `workspace-write` |
| Kiro | `~/.kiro/agents/workstation.json`: `allowedTools: ["fs_read"]`, `toolsSettings.execute_bash.allowedCommands` | 10 anchored patterns that refuse `;`, `&`, `|`, `<`, `>`, `$`, backtick, parentheses, braces and newlines | **never**: Kiro carries no deny floor (ADR-0016), so it has no barrier to widen behind |

**Pinned natively, measured on git 2.54.0** (a throwaway repository and a marker file outside it):

- `git add --`: `--` ends option parsing, so `git add -- --pathspec-from-file=<path>` is a literal
  pathspec and fails without reading the file. Unpinned, `git add --pathspec-from-file=<path>` printed
  the file's first line in its error.
- `git commit -m`: git refuses `-F` and `--file` beside `-m` (`options '-m' and '-F' cannot be used
  together`), and `-t`/`--template` leaked nothing. **Residual:** `git commit -m x
  --pathspec-from-file=<path>` printed the file's first line in its error. A prefix cannot reach an
  option after the message.

**The escaping options are denied as prefixes** in Claude Code (`permissions.deny`) and Codex
(`decision="forbidden"`): `git diff --no-index`, `git diff --output`, `git log --output`,
`git show --output`, `git grep --no-index`, `git grep -O`, `git grep --open-files-in-pager`,
`git blame --contents`, `git ls-files --exclude-from`, `git fetch --upload-pack`. Codex 0.160.0
`execpolicy check` returns `forbidden` for each of them, and `allow` for the plain command. **A prefix
deny catches the option only right after the command words, in its spaced form.** Measured as `allow` in
Codex and matched only by the allow rule in Claude Code's rendered settings:
`git diff --stat --no-index a b`, `git diff --output=<path>`. The same holds for any option after
another (`git log --oneline --output <path>`), for the attached forms (`--upload-pack=<prog>`,
`-O<prog>`), and for `git diff <path> <path>` run outside a repository, which git treats as
`--no-index` (it printed the marker file, measured).

**Test runners run repository code without a prompt, inside the perimeter. This is the owner's accepted
trade-off.** Each suite is named by its script (`overlay/allow-list.conf`: `sh global/install.test.sh`,
`python3 -B global/workstation_test.py`, ...), in the wide tier and in Claude Code only. Under
`acceptEdits` an agent can rewrite that script before running it, so the wide tier is, in effect,
arbitrary code as the owner's user. What still holds is the root-owned admin layer: the deny floor and
the OS's file ownership. The prefix escapes above, the `Edit` protections below and the absence of
`./workstation install` from the list are therefore **bounds on accident, not on intent**, once the wide
tier is installed.

**What the installer refuses, before anything is written** (each a table-driven case in
`global/allow-list.test.sh`):

1. an allow entry that is a word prefix of a floor entry, or that a floor entry covers;
2. a word holding `/` or `*`, except a runner's single relative `.sh`/`.py` script path (no `..`);
3. a `cmd` whose program runs whatever it is given: shells, interpreters (`python*`, `node`, `perl`,
   ...), dispatchers (`env`, `xargs`, `eval`, `sudo`, `find`, ...) and project-code runners (`make`,
   `npm`, `pytest`, `cargo`, `go`). A runner may start with `sh`, `bash` or `python3` only, with no
   option but `-B` or `-I`, and only in the wide tier;
4. in any tier: `git worktree add`, `git config`, `git archive`, `git format-patch`, `git am`,
   `git apply`, `git pull`, `gh issue/pr comment`, `create`, `edit`, `gh pr review`, `gh gist`, `gh api`,
   `gh extension`, `gh alias`. Each publishes, writes anywhere or runs a program through an option or
   argument;
5. in the narrow tier: the read and build routes (`git diff`, `log`, `show`, `grep`, `blame`,
   `ls-files`, `branch`, `fetch`, `add`, `commit`), so the narrow tier stays read-only;
6. `git add` other than `git add --`, and `git commit` other than `git commit -m`.

**Edit protections.** In Claude Code the files that decide the list carry an `Edit` deny in both tiers:
`~/.claude/settings.json`, the Codex `rules/**`, `config.toml` and `*.config.toml`, `~/.kiro/agents/**`,
this checkout's `global/allow-list.conf` and `overlay/**`, and `**/.git/config` and `**/.git/hooks/**`.
The paths use Claude Code's documented `//` absolute and `~/` home forms; that they match is
**documented, not measured**. `install-managed.sh` subtracts these owned denies, so they never reach the
admin drop-in.

**`./workstation` stays out of every tier**, the installer included, and no entry runs it.

**Order.** With the admin floor incomplete for a harness, the narrow tier is rendered and one line says
so. With it complete, `--check` notes that install would widen, without failing. A wide list installed
while the admin floor is absent is **drift**: `--check` exits 1 and install narrows it.

**`./workstation status`** prints one line: the Claude Code permission mode in effect (the first
`permissions.defaultMode` found, admin first, then project local, project, user), the user-level allow
count, the Codex profile's sandbox mode and allow-rule count, and the Kiro trusted-command count.

### Gaps, stated

- **`git push` is not pre-authorised, and the floor cannot make it safe to.** This slice added the
  upstream-setting and refspec trunk forms to the owner overlay floor (`git push -u origin main`,
  `--set-upstream`, `origin main:main`, `-u origin HEAD:main`, and the same for `master`). With the
  allow list loaded, Codex 0.160.0 `execpolicy check` returns `forbidden` for all twelve, and the
  Claude Code settings carry a matching `Bash(...:*)` deny for each (rendered, not live-measured).
  **A prefix still sees only the spellings it lists.** Measured as *no match* in Codex:
  `git -C <dir> push origin main`, `git push upstream main` (another remote name),
  `git push origin feature:main`, `git push origin refs/heads/main`. A `+` refspec (`git push origin
  +feature`) force-pushes past every `--force` entry. **The real perimeter for the trunk is a
  server-side rule on `main`** (a GitHub ruleset or branch protection that applies to administrators).
  That is the owner's decision and is not applied here; #89 only checks repository settings.
- **Codex loads the allow rules in every session; only the sandbox is opt-in.** Measured on Codex
  0.160.0: `codex debug prompt-input` in a throwaway `CODEX_HOME` lists the rules file's prefixes under
  "Approved command prefixes" with and without `--profile workstation`. The calibration, the same home
  without the file, has no such section. Codex 0.160.0 refuses `--profile` while `config.toml` holds a
  `[profiles.*]` table or a top-level `profile =` line ("legacy"), so the profile is a separate file
  and the owner opts in per session.
- **A Codex `allow` rule may run the command outside the sandbox.** This was not measured. Test runners
  get no Codex rule; they run inside `workspace-write`, or prompt.
- **Codex and Kiro have no file rule**, so the `Edit` protection is Claude Code only.
- **The `Edit` deny protects this checkout's source files from every Claude Code session**, the owner's
  own improvement sessions on this repository included. Bash writes are not `Edit`, and a test runner can
  write anything (above).
- **It covers only the checkout that ran the installer** (added 2026-10-05, Issue #65). The two source
  rules name that checkout's absolute path, so another clone or worktree of this repository, an agent's
  own worktree included, carries no `Edit` deny on its `global/allow-list.conf` or `overlay/**`. An
  edit there changes nothing installed until someone runs that copy's installer, which is the owner's
  act and is never pre-authorised; `**/.git/config` and `**/.git/hooks/**` are denied in every checkout.
- **Per-agent tool lists** (the second ask on #83) are not rendered here: they belong to the agent
  definitions (#61, method rendering). Codex custom agents have no per-agent tool list (#55 matrix).
- **Windows:** `install.ps1` renders no allow list yet.

## Consequences

**Good.** The inner loop runs without asking behind the admin floor, as the owner decided: read, diff,
log, branch, fetch, stage, commit and run the repository's suites. The narrow tier stays read-only on a
machine without the admin layer. One source, three native carriers, no hook.

**Bad.** In the wide tier an agent can run any code as the owner's user through a test script it edited.
The admin floor and OS ownership are the barrier, by the owner's choice. Prefix denies leave measured
escapes. Pushing still prompts. A wide list can outlive the admin floor until the next install. The
Codex profile is opt-in per session. Kiro gains only reading.

## Evidence

| Claim | Level | How |
| --- | --- | --- |
| Narrow without, wide with the admin floor; drift when it goes away; every refusal class; the wide-tier allows, runners and escape denies; protecting `Edit` denies in both tiers; owner rules and mode kept; uninstall removes only ours | **tested** | `global/allow-list.test.sh`, throwaway homes and a throwaway admin root (`install-managed.sh --root`); mutation-checked on the source (below) |
| An added standalone `python3` (and `bash`, `env`, `xargs`, `node`, `./workstation`, `npm test`, `python3 -c`, unpinned `git add`/`git commit`, ...) is refused, exit 2, nothing written | **tested** | section 5 of the suite, one case per entry |
| The `git add --` and `git commit -m` pins; the residual `--pathspec-from-file` after `-m`; `git diff` outside a repository acting as `--no-index` | **measured**, git 2.54.0 | a throwaway repository and a marker file outside it |
| Codex: allowed forms `allow`, escaping options and the floor `forbidden`, later-position and attached forms `allow` | **measured**, Codex 0.160.0 | `codex execpolicy check` against the rendered rules files; the suite asserts the first two |
| Codex: a forbidden rule beats an allow rule whatever the file order | **measured**, Codex 0.160.0 | two rules files, both orders: `{"decision":"forbidden"}` |
| Codex loads the allow rules without `--profile` | **measured**, Codex 0.160.0 | `codex debug prompt-input`: "Approved command prefixes" lists them with and without `--profile`; absent with the file removed. Asserted in the suite |
| Codex loads the profile file | **measured**, Codex 0.160.0 | `codex --profile workstation debug prompt-input`: `sandbox_mode` is `workspace-write`; without `--profile`: `read-only` |
| Claude Code loads the rendered permission mode | **measured**, Claude Code 2.1.289 | headless `init` reports `permissionMode: "acceptEdits"` from the rendered user settings |
| Which Claude Code rule matches each probed form | **rendered**, not live | the probe matches each form against the rendered `permissions.allow`/`deny` by word prefix, which is the documented semantics |
| An allowed command runs without a prompt; a floor command, an escaping option and a protected-file edit are still blocked, in a live Claude Code or Codex session | **not measured** | needs a model call, so a login in the throwaway configuration; agents were not given the owner's credentials or Keychain |
| Kiro loads the agent file and honours `allowedCommands` | **documented** only | `kiro-cli` needs a login (#55 matrix); the patterns are tested with Python's `re.fullmatch` |

**Mutation check (source, never the test).** An unmutated control stayed green. Each mutant turned the
suite red: the runner interpreter set opened (3 red), the runner option check removed (2), the
`git add --` pin removed (1), the `git commit -m` pin removed (2), the narrow-tier read-route refusal
removed (8), Codex forbidden rendering removed (2), one deny entry dropped from the source (2), the
standalone-interpreter refusal removed (2), the never-list shortened (1). The earlier rounds' mutants
(floor-prefix refusal, tier selection, Kiro tail, `/` in a word, `Edit` protections) cover unchanged code.

## Amendment, 2026-11-02: a `script` kind for one installed method script (Issue #242)

The owner kept his broad user-level `Bash(gh api:*)` deny and chose to pre-authorise the milestone read
route instead ([#242](https://github.com/tedeuxx/mhw/issues/242#issuecomment-6576468808)). A `runner`
names a repository path relative to the checkout, which the rendered method never uses: it runs
`python3 <installed method/scripts>/milestone-read.py` from any repository. So a fourth kind, `script`,
names one file of `method/scripts/` by its bare name and renders it with the installed absolute path,
`Bash(<program> <path>:*)`, Claude Code only, in the wide tier only. It also renders an `Edit` deny on
that file, in every tier. The installer refuses a script entry in the narrow tier, a program other than
sh, bash or python3, an option other than -B or -I, a path, a test file, or a name with no file in
`method/scripts/`. A copy without `method/`, or an installed path holding a character a rule cannot carry,
renders no rule and says so in a NOTE. ~~The one entry is `milestone-read.py`~~ (struck 2026-11-18:
the kind is gone, see the amendment of that date); create, update and close still ask.

What it does not close, stated: the script runs `gh api` in a subprocess, which no settings rule sees;
that is the read path the owner chose. A Bash write to the installed file is not covered by the `Edit`
deny, the same residual the repository runners carry. Windows renders no allow list.

## Amendment 2026-11-17: accepted ([Issue #24](https://github.com/tedeuxx/mhw/issues/24#issuecomment-6962031588))

The owner ratified this record on 2026-11-17, answering a picker in session with *"Todas de uma vez"*, which ratified the sixteen records listed
in the [agent's reading on Issue #24](https://github.com/tedeuxx/mhw/issues/24#issuecomment-6962024135) as they stood at `rc/next`, every part still
marked proposed; the ruling is recorded on [Issue #24](https://github.com/tedeuxx/mhw/issues/24#issuecomment-6962031588). The status moves from proposed to
accepted. Parts already struck or superseded stay so. Earlier sentences here saying the status stays
proposed, or that a part awaits ratification, are dated readings that this amendment supersedes.
Ratification changes no evidence level stated above: it installs, loads or enforces nothing.

## Amendment 2026-11-18: the `script` kind gives way to a closed `route` kind ([Issue #475](https://github.com/tedeuxx/mhw/issues/475))

Slice S04 of #470 moved the milestone routes to Node, as `mhw milestone read|create|update|close`, and
deleted `method/scripts/milestone-read.py`, the one file the `script` kind named. The kind is replaced, not kept empty: a fourth kind, `route`, names one read-only
subcommand of the `mhw` CLI by its words. The installer accepts exactly one route, `mhw milestone read`,
in the wide tier only, and renders `Bash(mhw milestone read:*)` for Claude Code only. Any other route,
a route in the narrow tier, extra words, and `mhw` as a `cmd` stay refused; the refusal of `mhw` and
`workstation` as a `cmd` is unchanged. Create, update and close still ask.

What it changes, stated: the `script` rule named an absolute installed file and carried an `Edit` deny
on it. A route names a command that `PATH` resolves, so the installer has no file to protect, and a
directory earlier on `PATH` holding another `mhw` would run in its place under the same rule. An `Edit`
~~deny on the package's `src/` was rejected: in a checkout of this repository it would deny the edits its
own development needs.~~ deny is rendered on the npm install only (struck 2026-11-19, see the amendment
of that date). The `gh api` call still runs in a subprocess no settings rule sees. The route
needs `mhw` on `PATH` (an npm install); without it the rule matches nothing. Windows renders no allow
list. Written and tested in throwaway homes (`global/allow-list.test.sh`); not installed.

## Amendment 2026-11-19: an Edit deny on the installed npm package ([owner ruling on PR #509](https://github.com/tedeuxx/mhw/pull/509#issuecomment-7007902457))

The owner ruled, after the `agents-lead` lens escalated the dropped protection
([lens on PR #509](https://github.com/tedeuxx/mhw/pull/509#issuecomment-6994173322)): keep
`mhw milestone read` pre-authorised, and render an `Edit` deny on the installed npm package directory,
only when the installer runs from an npm install, never from a checkout.

The installer renders `Edit(/<real package directory>/**)` into Claude Code's `permissions.deny`, in
every tier, when `repo_root` resolves to a real directory with a `package.json`, no `.git`, whose parent
directory is named `node_modules`. That test was measured on 2026-11-19 with npm 11 on two routes into
throwaway prefixes: `github:tedeuxx/mhw#<branch>` (the route [ADR-0034](0034-npm-distribution-from-github-by-tag.md) documents) and
`git+file://`. Both leave a real directory with no `.git` under `node_modules`. `.workstation-archive`
was rejected as the signal: `git+file://` leaves its placeholders unfilled. A checkout or a linked
worktree has `.git`; `npm link` and a directory install are symbolic links whose real path is the
checkout; a copy outside `node_modules` is not an npm install. The deny covers more than the retired
`script` deny did: the whole package, the modules a route imports included. It errs toward protecting:
a copy of the sources placed under a `node_modules` directory without `.git` is denied too.

**Stated limit, as ruled.** It does not cover a shadowing `mhw` earlier on `PATH`: the rule runs
whatever `mhw` resolves first, and that program's file is not this package. It does not cover a write
through Bash, which no `Edit` rule sees. Claude Code only; Windows renders no allow list. Written and
tested: the npm, plain-copy and npm-with-`.git` layouts in `global/allow-list.test.sh`, and a real
`git+file://` npm install in `test/git-route.test.js`; not installed.


## Amendment 2026-11-24: no route, and a `gh api` rule set beside the list (Issue #593, proposed)

`mhw milestone` left the CLI, so `global/allow-list.conf` carries no `route` entry. The installer still
accepts the kind's one member, `mhw milestone read`, only so the parity inputs recorded from the deleted
shell step parse; such an entry would now pre-authorise an unknown subcommand. Beside the list, the same
step renders the baseline's `gh api` rule set (`global/gh-api.conf`) in every tier when `mhw install-user`
passes it with `--gh-api`: it allows the milestones endpoint, which writes, so the narrow tier is no longer
read-only for that one family, by the owner's rule set (reads pass, writes denied except the milestones
endpoint). The installed package's `Edit` deny stays. The decision and its residuals are
[ADR-0048](0048-the-baseline-renders-the-gh-api-rules.md). Evidence level: *written and tested*; not
installed on the reference machine.

*Amended 2026-12-17 ([ADR-0070](0070-agents-may-make-the-tracker-acts-through-gh-api.md), #682):* the
rule set also allows the `issues` and `pulls` endpoints, so the narrow tier pre-authorises those writes
too (closing, reopening and commenting on Issues, opening and editing pull requests), and denies their
merge, review and DELETE sub-paths. Evidence level: *written and tested*; not installed.

## Amendment 2026-12-20: one `node` runner, the release risk script ([Issue #727](https://github.com/tedeuxx/mhw/issues/727#issuecomment-7877850360))

The owner chose option A on #727: one allow entry scoped to exactly the command the `scm` skill names
for the release candidate's risk rule. The `runner` kind accepts `node` as a closed set of one: the
words must be exactly `node .github/scripts/release-risk.js`, in the wide tier, with no option. Any
other `node` script, an option before or after the path, the narrow tier and `node` as a `cmd` stay
refused. `overlay/allow-list.conf` carries the entry, so it renders
`Bash(node .github/scripts/release-risk.js:*)` into Claude Code only; Codex and Kiro get no rule, as for
every runner.

What it costs, stated: like every runner, the rule runs whatever file sits at that relative path in the
current directory, together with the two modules it imports (`src/lib/gh.js` and `src/lib/run.js`),
so an edit to any of them in a working tree runs with no prompt. The `:*` suffix lets
the script's own arguments through; an option meant for `node` itself must come before the path, which
the rule does not match. `NODE_OPTIONS=… node …` is an environment prefix, which the rule does not match
either. The matching is checked by `test/render/allow-list.test.js` against a word-prefix model of
Claude Code's `:*` rule, not against Claude Code. Evidence level: *written and tested*; not installed.

## Amendment 2026-12-23: the installed `hold-2.mjs` ([#757](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8011578662))

**The entry is the owner's decision of 2026-12-23; the mechanism is ~~proposed, for his ratification~~ accepted 2026-12-24
([ratification](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8037483309)).** Asked whether the
script that `quality-assurance` runs before every merge may run without asking him, the owner chose «Liberar só esse
script» ("allow only this script"), over the whole folder and over asking each time.

- **A new kind, `script`, is a closed set of one**, `hold-2.mjs`, in the wide tier only. `overlay/allow-list.conf` carries it.
- **The installer renders the exact path**, `Bash(node "<installed folder>/hold-2.mjs":*)`, for Claude Code. The folder comes
  from the same function that installs the script, `XDG_DATA_HOME` included. When it is not a plain absolute path, no rule is
  written and a line says so.
- **The quotes are part of the rule.** Measured on Claude Code 2.1.357, in a throwaway home with a mock model: a rule without
  them does not match the command that the `github` skill writes, and one with them does. The same runs refused another script
  in the folder, a longer file name, an option of `node` before the path, an environment prefix, a path with `..`, a chained
  command, a command substitution, and a redirect outside the working folder.
- **An agent's edit of that file is denied**, as for the other files that decide what runs without a prompt.
  This is the agents' addition.
- **The script turns off the programs that the clone's configuration can name**: hooks, `remote.origin.uploadpack`,
  `core.fsmonitor`, `core.alternateRefsCommand`, `core.sshCommand`, `core.gitProxy`, `core.askPass`, the credential helpers,
  and a remote helper, `ext::` included. The ssh command, the askpass program and the credential helpers come from the user's
  own environment and configuration, which is every scope but the clone's `local` and `worktree`, so a scope that a vendor's git
  names `unknown` counts as the user's (tested with a changed scope name, not on a Mac). The fetch serves `https`, `ssh` and local remotes only, so with an `http://` or `git://`
  remote, or one that needs a remote helper, the hold applies unless the newest lens marker names the head.
- **It fetches no missing object in a partial clone** (`GIT_NO_LAZY_FETCH=1`, and no protocol allowed outside its own fetch).
  A clone without its blobs is judged as usual. One without its trees gives "cannot tell", and the hold applies unless the newest lens marker names the head.
- **These stay open.** The programs that the user's own configuration and `ssh` configuration name still run. The clone still
  chooses the address and network settings of the fetch, such as `remote.origin.url` and `http.proxy`; they name no program.
  The hooks that a newer git reads from the configuration (`hook.<name>.command`) were not tested: the git used here, 2.43.0,
  has none. The configuration was reviewed by hand, so a setting that nobody thought of is not ruled out.

**What it costs**, as he was shown: a change made to that file any other way, such as by a shell command, runs with no
warning. Not in what he was shown: whatever the script itself runs, which is `git` and `gh`, also runs without a prompt.

Evidence level: *written and tested*; not installed.

## Links



- [ADR-0016](0016-user-level-deny-floor-rendered-per-harness.md): the deny floor and its admin copy.
- [ADR-0025](0025-hook-layers-in-the-native-admin-layer.md): the admin layer.
- [ADR-0029](0029-provenance-stamp-in-every-installed-file.md): the stamp every rendered file carries.
- [Native enforcement matrix](../native-enforcement-matrix.md): carriers per harness.

## Amendment 2026-12-24: no starting mode, no fences and no wide read-only git ([#759](https://github.com/tedeuxx/mhw/issues/759))

Status: accepted with the merge of the pull request that adds it, under the owner's [standing authorization](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8038442547) of 2026-12-24, as it carries out decision 62 of revision 6. The reasons and the evidence are in
[ADR-0016](0016-user-level-deny-floor-rendered-per-harness.md), amendment of the same date.

- The list no longer writes `permissions.defaultMode`: ~~`acceptEdits` behind the admin floor~~ the admin layer sets `auto`. A mode
  the owner wrote himself stays in his file, and install says the admin layer's comes first.
- The wide `git diff`, `log`, `show`, `grep`, `blame`, `ls-files`, `branch` and `fetch` leave, with the 10 denies that fenced
  them. An allow is judged by nothing else, and the fences missed an option written later in the command. Claude Code runs the
  read-only forms without a prompt by itself.
- The Edit denies beside the list leave: his settings, the git configuration and hooks are protected paths, which always reach the
  classifier, and a policy source changes nothing until an install. The Edit deny of the one pre-authorised script stays.
