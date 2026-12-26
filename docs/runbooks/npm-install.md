# Runbook: install and update the workstation with npm

The npm route ([ADR-0034](../adr/0034-npm-distribution-from-github-by-tag.md), Issue #68) installs a
tagged release straight from this GitHub repository. Nothing is published to the npm registry, and the
package is `private`, so `npm publish` refuses it. The package and its command are **`phw`** (personal
harness workstation); ~~`workstation` is a deprecated alias until the next major and prints one notice.~~
the deprecated `workstation` alias was removed in v7 ([#206](https://github.com/tedeuxx/phw/issues/206)).
Every installation on the owner's machine is his act, in a fresh session afterwards.

The install line uses the repository's new name, `tedeuxx/phw`. It works once the repository is renamed and v13.0.0 is
released.

## Needs

- Node.js 26 or later with npm (engines.node; ~~18~~ before #472). Measured with npm 11.13.0.
- git on `PATH`: npm uses it to resolve the tag.
- ~~macOS and Linux: Python 3.9 or later, as for a checkout (listed as a prerequisite until S32; since
  #496 neither installer runs it, and none runs `jq`).~~ No Python since #502 (S32 of #470, ADR-0050).
- Windows: nothing beyond Node and git (~~Windows PowerShell 5.1 or PowerShell 7~~, which install.ps1 needed until #497).

## Install: one command

Since v11.0.0, one command installs phw and sets up the workstation (macOS and Linux;
[#584](https://github.com/tedeuxx/phw/issues/584)):

```sh
npx -y github:tedeuxx/phw#vX.Y.Z install   # X.Y.Z: v13.0.0 or later
```

Pin the release. The bare form, `npx -y github:tedeuxx/phw install`, takes the default branch, `main`,
which holds the newest release, a new major included.
The first installable tag is the first release that carries `package.json`.
Older tags fail with `Could not read package.json` (measured on `v4.0.0`).

npx downloads phw into its own cache and runs `phw install` from there. That copy is temporary (npm may
clear its cache at any time), so after your one confirmation phw first puts itself on PATH with
`npm install -g` of that very copy (packed, so it is the release you confirmed), then runs the installed
`phw install --yes`: you press RETURN once, and type your password once, only when the system-wide
protections (the admin layer) change and never with `--no-admin`. The workstation is set up from the
installed copy, never from npx's cache. Measured once from GitHub at the #584 branch head with npm
11.13.0 on Node 25.9.0, below the `engines` floor of 26 (npm only warned), macOS, throwaway prefix, HOME
and admin root, no terminal (`--yes`); a terminal's RETURN and the real `sudo` prompt were not exercised.

**A failure part way can still leave a partial install.** The next `phw install`, in a terminal, offers
to roll it back ([#551](https://github.com/tedeuxx/phw/issues/551)): it names the stopped run, asks once,
and only `y` brings back each file's earlier content from its backup, checked by its digest. Any other key, `--yes` or no
terminal goes on with the install instead, which finishes the run. Since [#550](https://github.com/tedeuxx/phw/issues/550)
the file writes of the installed `phw install`'s steps are recorded in a journal (paths and digests only)
and `phw status` names a run that stopped part-way. The npx copy's own `npm pack` and `npm install -g`
run before the journal opens: when one of them fails, there is no run file and `phw status` names
nothing (the exclusions are in
[ADR-0053, Consequences](../adr/0053-install-records-every-write-in-a-journal.md#consequences)). ~~Until the
rollback,~~ When the run ends with
`Installation incomplete:`, `phw` may already be on PATH and some files written: fix what it names and
run the same command (or `phw install`) again. Every command a next step names is pinned to the release
you confirmed, whatever spec you gave npx: its archive stamp's exact release tag, else its commit, else
`v` and its `package.json` version, and only when none of those can be read, the unpinned
`github:tedeuxx/phw`. When `npm install -g` itself fails,
the run names npm's global prefix: if you cannot write there (a root-owned prefix such as a distribution's
`/usr` is one possible cause, not checked), set a prefix you own (`npm config set prefix ~/.npm-global`, with
its `bin` on PATH) or use the two-step route below.

**On Windows** the npx route is refused with exit 2 and the two commands to run instead
(`npm install -g github:tedeuxx/phw#vX.Y.Z`, then `phw install`), because it would install from npx's
cache.

The two-step route stays valid on every OS, and is the only route for v10.1.1 and earlier:

```sh
npm install -g github:tedeuxx/phw#vX.Y.Z
phw install
```

For a release up to v12 the command is `mhw`: run `mhw install` as the second line.

Since [#113](https://github.com/tedeuxx/phw/issues/113) npm installs `phw` like any global package and
installs nothing else. ~~Its `postinstall` (`bin/postinstall.js`) prints one line, on the terminal when
there is one: `mhw X.Y.Z is ready. Run `mhw install` to set up or update this workstation.`~~
*Since #584 phw has no `postinstall` and no `phw postinstall`: npm runs no script of phw and prints
nothing for it.*

`phw install` is the one door, in the style of Homebrew's installer (the npx route runs the same
conversation, with the confirmation moved before the npm step):

1. it lists what will change: your settings in Claude Code, what an earlier release left for Codex, Kiro
   and local container sessions, of which it removes what it can tell is its own, with a copy of each, and names what it leaves
   ([#756](https://github.com/tedeuxx/phw/issues/756), [#79](https://github.com/tedeuxx/phw/issues/79)), and the system-wide protections no session can
   switch off (the admin layer);
2. it waits for RETURN (any other key aborts and changes nothing);
3. when the system-wide protections change, it says why it needs administrator access and lets `sudo`
   ask for your password, once. You never type a `sudo` line yourself;
4. it installs the system-wide protections, then your settings, and checks both;
5. it ends with `Installation successful!` (or `Installation incomplete:` and what to fix) and numbered
   next steps: open new sessions, and `phw status`.

`--verbose` shows every line the installers print. `--no-admin` installs your settings only, with no
password. Without a terminal (CI, a pipe, an agent's shell) `phw install` only says what it would do;
`--yes` skips the question, but the system-wide protections need **your password, typed for that run**
(`phw` makes `sudo` ignore any cached credential). With no terminal they stay a next step and the result
reads `Partly installed:` (exit 1), not `Installation successful!`. **Already root** (a Claude Code cloud
VM's setup script, #580), there is no `sudo` and no password: with `--yes` the system-wide protections are
installed directly. In a cloud VM (`CLAUDE_CODE_REMOTE=true`) no shell start-up file is read or changed.
Since v12.0.0 every install brings the working method, its agents and skills, and keeps it current; a v11 release
brings it only with the option `--method`.

## Update

```sh
phw update            # the newest release in the installed major (major means breaking)
phw update vX.Y.Z     # a release you name
```

From v11 or v12, whose command is `mhw`, see [Upgrade from a release named mhw](#upgrade-from-a-release-named-mhw).

`phw update` runs the npm update itself (`npm install -g github:tedeuxx/phw#semver:^X.Y.Z`, with the npm
that sits beside the `node` running `phw`), then `phw install` from the new package: the same
conversation as above. When it finds no npm beside `node`, it prints the npm line to run, then
`phw install`.

~~**When the postinstall says nothing.**~~ *(Struck 2026-12-05, #584: there is no postinstall.)* After
the two-step route's npm line alone, `phw status` says
`installed by npm; the workstation is not set up from it yet … run phw install`.

**npm's git preparation.** With any lifecycle script, npm 11.13.0 prepares a git dependency by running
`npm install --force` inside a temporary clone with the outer `--global` inherited. That inner run links
the clone into the global prefix, and the outer install then unpacks through the link into a directory
npm deletes: a dangling install (measured). ~~The postinstall recognises that inner run (`_PACOTE_NO_PREPARE_`
in its environment) and puts an empty directory back where the link was, touching only
a link that resolves to its own clone.~~ *Since #584 phw has no lifecycle script, so npm does not prepare
it and links nothing: there is nothing to undo.* This rests on npm internals: re-measure on a new npm major,
and do not add a lifecycle script without restoring that repair.

## Ignore-scripts

~~With `--ignore-scripts` (or `ignore-scripts=true` in an npmrc) nothing runs:~~

- ~~**From GitHub the install fails** (`git dep preparation failed`, `ENOTDIR`) and leaves a dangling `mhw`
  link, because only the postinstall undoes the git preparation's link (measured, npm 11.13.0). Install
  again without it; that replaces the link.~~
- ~~**From a packed tarball** the install succeeds; only the one postinstall line is missing. Run
  `mhw install` as usual.~~

*Struck 2026-12-05 (#584):* phw has no lifecycle script, so `--ignore-scripts` (or `ignore-scripts=true`
in an npmrc) changes nothing for it: npm does not prepare the git dependency, and the install is the same
with or without the flag. Measured 2026-12-05 from GitHub at the #584 branch head (npm 11.13.0, Node 25.9.0, below the
`engines` floor of 26, which npm only warned about; macOS,
throwaway prefix and HOME): with and without `--ignore-scripts`, a real `phw` directory and no link.

## Upgrade from a release named mhw

Up to v12 the npm package and the command were `mhw` ([ADR-0078](../adr/0078-mhw-is-renamed-phw-with-one-major-of-alias.md)). Install phw over it with one command:

```sh
npx -y github:tedeuxx/phw#vX.Y.Z install   # X.Y.Z: v13.0.0 or later
```

After your one confirmation it removes the npm package `mhw`, installs `phw`, and updates your settings and the system-wide
protections, which stay in place throughout. `mhw update` cannot cross the rename: npm refuses with `EEXIST`, because the old package
owns the `mhw` command, and changes nothing.

What to change by hand, when you can:

- **`mhw` in your scripts:** the command stays as an alias until the next major, with one line of notice on stderr.
- **`MHW_BLOCK_TERMS`, if you set it:** rename it to `PHW_BLOCK_TERMS`. Both are read.
- **`## Adjustments to mhw skills` in a project's `AGENTS.md`:** write `phw`. Both are read.

To go back, run `phw uninstall` first: v12.1.0 does not know every file this release writes. Then `npm uninstall -g phw`,
`npm install -g github:tedeuxx/phw#v12.1.0` and `mhw install`. If you renamed `MHW_BLOCK_TERMS`, restore the old name: v12.1.0
reads only that one, and with the new name your listed terms stop blocking with no message.

## Upgrade from v4.1.0

v4.1.0's package was named `personal-multi-harness-workstation-configuration` with the bin `workstation`,
~~and `mhw` keeps `workstation` as its alias, so npm refuses `mhw` while the old package owns that name.~~
*Since v7 (#206)* `phw` has no `workstation` bin, so npm installs it beside the old package without
`EEXIST` (measured from a packed tarball, npm 11.13.0); both then stay installed until you remove one.
**remove the v4.1.0 package first: `npm uninstall -g personal-multi-harness-workstation-configuration`**, then install `phw`:

```sh
npm uninstall -g personal-multi-harness-workstation-configuration
npm install -g github:tedeuxx/phw#vX.Y.Z
phw install
```

The user layer stays in place throughout and `phw install` then updates it.
~~Do not use `--force`. v4.1.0's own `workstation update` prints an install line without this step; it fails
the same way.~~ *(Struck 2026-10-18, #206: nothing collides any more, so neither `--force` nor a failure
applies; the old package is still removed first.)*

~~From GitHub the same npm line upgrades: the git preparation's `install --force` hands the `workstation`
link to `mhw`, and the old package stays installed beside it (measured).~~ *(Struck 2026-10-06: measured
true only for a pinned commit. From a tag or branch ref, `npm install -g` fails with `EEXIST` on
`bin/workstation` before any script runs, and changes nothing; reproduced on `#rc/next`.)*

If both packages end up installed anyway, `phw status` and `phw check` say so with the same instruction:

```
  npm              the v4.1.0 package (the first name of phw) is still installed beside phw; remove the v4.1.0 package first: …
```

## Windows

*Since [#606](https://github.com/tedeuxx/phw/issues/606) (ADR-0055) Windows means WSL or Git Bash:* `phw`
runs there through the same commands as on macOS and Linux, and `phw install-windows` exits 2 with a line
naming WSL and Git Bash. Under WSL everything above applies (it is Linux; the Ubuntu CI runners stand in
for it, no WSL distribution is started in CI). Under Git Bash the node is the Windows node: `phw install`
writes the user layer and registers no fixed-pattern hook (one `NOTE` line says so), there is no admin
layer, and `uninstall` is available. CI has no Windows runner: nothing under Git Bash is tested there, the npx route
included. What follows is the route until #606.

~~`mhw` runs `global\install.ps1`. `install`, `install --method` and `--overlay=DIR|none` map onto
`install.ps1`, `-Method` and `-Overlay`. `check` and `status` both run `install.ps1 -Check`.~~ *Since
[#497](https://github.com/tedeuxx/phw/issues/497) (S27 of #470) `install.ps1` is deleted and no PowerShell
runs:* ~~`install`, `install --method` and `--overlay=DIR|none` run `mhw install-windows`, in Node, on the
node that runs `mhw`; `check` and `status` run `mhw install-windows --check` (`status` after its NODE and
PASTE lines). `update`
prints the npm command, then `mhw install`. `install --admin` and `uninstall` do not exist on Windows and
are refused with exit 2. As on macOS and Linux, npm installs nothing else (no postinstall since #584);
the npx route is refused there (exit 2, naming the two commands);
there is no admin layer, no install conversation and no runtime summary on Windows yet. Exercised in CI
only.~~ *(Struck by #606: the route above.)*

## Check what was installed

The installed package has no `.git`. Its provenance comes from `.workstation-archive`, which GitHub's
archive fills in with the commit and its `git describe`:

```sh
cat "$(npm root -g)/phw/.workstation-archive"
```

If that file still shows `$Format:` placeholders, the package came from a clone rather than GitHub's
archive (a `git+file:` or mirror URL). The installers then stamp `release: unknown, not a git checkout`,
and `status` shows it.

## Local edits are not detected

An npm install cannot detect edits to the installed package. A git checkout can: its stamp reads
`-dirty`. Here the stamp keeps reading the clean release and `check` passes, because it compares the
installed files with the package itself (measured, ADR-0034). npm keeps no integrity record for a git
dependency. If you suspect the package was changed, reinstall the tag with `npm install -g …#vX.Y.Z`, then `phw install`.

## Do not

- ~~Do not add a lifecycle script other than `postinstall`, and do not remove the postinstall's handling of
  npm's git preparation: without it a global git install is a dangling link (measured; ADR-0034). Do not
  make it install anything again: `mhw install` is the one door (#113).~~ Do not add a lifecycle script
  (#584): any one makes npm prepare the git dependency, which leaves a dangling global install unless a
  script undoes its link (measured; ADR-0034). `phw install` is the one door (#113), and
  `npx -y github:tedeuxx/phw install` reaches it (#584).
- Do not run `npm publish` or `npm login`. The registry is not a distribution route here.
- Do not run `npm install -g` as root, or `sudo npm`. `phw install` asks for administrator access
  itself, only for the admin layer. The one exception is a Claude Code cloud VM, whose setup script
  already runs as root: there the npx route's `npm install -g` runs as root
  ([cloud environment runbook](cloud-environment.md), #581).

## Remove

npm runs no uninstall script on `npm uninstall -g` (measured with npm 11.13.0: `preuninstall`,
`uninstall` and `postuninstall` all stayed silent). So remove the resources first. `phw uninstall` runs a
script inside the package, so run it before `npm uninstall -g` deletes the package:

```sh
phw uninstall                 # 1. the same conversation as install: RETURN, the password once, both layers
npm uninstall -g phw          # 2. only then remove the package (its last next step says so)
```

**Not detected:** after `npm uninstall -g phw` alone, every user-level resource stays installed and keeps
working (nothing installed runs from the package; measured, only two Claude Code `Edit(...)` deny
rules name paths inside it, and they go inert), and no `phw` command is left to report it. A
checkout's `./phw status` still shows the installed stamps. To remove them, reinstall the same tag, run
`phw uninstall`, then remove the package.
