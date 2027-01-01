# Install phw with your own profile

This guide is for a developer who installs phw on a new machine, or who takes over a machine that carries another
person's profile. At the end you have the common baseline and **your** profile, and nobody else's.

phw writes in two layers. The **managed layer** holds the baseline, the same for everyone, and the rules that your profile
adds to auto mode, if any. The **user layer** holds the rest of your profile. [How phw is built, and why](architecture.md#two-layers-what-is-common-and-what-is-yours) shows the difference
with an example.

> **Read this first.** From v13.2.0, if you do not name a profile, a new machine gets none: the baseline alone, with no
> third-party rules of yours. **v13.0.0 and v13.1.0 apply the profile of this repository's owner instead**, so with those never
> install before step 3. Step 3 names yours. phw records it in the installed brief, so later installs and updates keep it.

The install steps and the checks for each place are in [Try it](../README.md#try-it). This page is about the profile.

## Before you start

- macOS or Linux. On Windows, use WSL, or Git Bash with [fewer controls](../README.md#current-state).
- Node.js 26 or later, git, and Claude Code signed in with your own account.
- Your administrator password, for the managed layer.

## 1. Get phw

Pick a [release](https://github.com/tedeuxx/phw/releases), v13.2.0 or later: earlier ones apply the owner's profile
to a machine that names none.

If this machine has `mhw`, phw's former name, run `npm uninstall -g mhw` first: npm refuses the line below while that
package is there (`EEXIST`). Your settings and protections stay in place.

```sh
npm install -g github:tedeuxx/phw#vX.Y.Z
```

This puts the `phw` command on your PATH. It changes nothing in Claude Code. [Your Mac](../README.md#your-mac) does it
in one command; here there are two, so that you write your profile between them.

## 2. Write your profile

Create a folder that you control. A private git repository is a good place for it.

```sh
mkdir -p ~/my-phw-profile && cd ~/my-phw-profile
PHW="$(npm root -g)/phw"
cp "$PHW/global/profile/profile.example.json" profile.json
```

The folder holds up to five files that you write:

| File | What it says | Needed? |
| --- | --- | --- |
| `profile.json` | Your language, tone, how you want to be asked | yes |
| `principles.md` | Your own principles. The first line must be `## Principles` | no |
| `third-party.md` | What you owe to employers, clients and others. The first line must be `## Third-party rules` | no, but see below |
| `auto-mode.json` | Your own rules for auto mode, the mode a session starts in with the managed layer | no |
| `model-defaults.json` | The model and effort a session starts with | no: without it, Claude Code's own default applies |

**`profile.json`** takes only these values:

| Field | Values |
| --- | --- |
| `conversation.language`, `conversation.publication_language` | `en`, `pt-BR` |
| `conversation.decision_tone` | `concise`, `executive-concise`, `conversational`, `didactic` |
| `interaction.max_question_chars` | a number; `0` means no limit |
| `interaction.command_preference` | `slash`, `natural-language` |
| `session_start.priority` | `unselected`, `balanced`, `quality`, `speed` |

The optional fields are in the [profile reference](../global/profile/README.md).

**`third-party.md`** is yours to decide. phw does not know your contracts, so the baseline has no rule about employers
or clients. With no such file, install says that your brief has no third-party rules. A starting point:

```markdown
## Third-party rules

- Never put my employer's or a client's code, documents, data or names into a prompt, a commit or a publication.
- When you are not sure whose something is, treat it as not mine and ask.
```

That text is an instruction to the agent. Auto mode has a separate check on each action, and **`auto-mode.json`** adds your
rules to it. They go in the managed layer, after the baseline's, and cannot take one of those out:

```json
{ "hard_deny": ["Employer data: never commit, push, upload or send code, documents or data that belong to my employer."] }
```

The keys are `environment` (facts about your setup), `soft_deny` (refused unless you ask for that act) and `hard_deny`
(refused even then). A model judges these texts, so they lower a risk and are not a lock. With `--no-admin` they are not
installed, and install says so. Mind the wording: the example also stops a push to your employer's own repository.

**`model-defaults.json`**, if you want one:

```json
{ "version": 1, "claude-code": { "model": "opus[1m]", "effort": "medium" } }
```

The effort in this file has no effect on recent models. [Model and effort](apps.md#model-and-effort) says why and what
to use.

Now check the profile and compile it. The second command writes the files that install reads:

```sh
node "$PHW/src/commands/profile.js" validate --source profile.json
node "$PHW/src/commands/profile.js" render --source profile.json --output .
```

## 3. Tell phw to use it

Name the folder in your shell's start-up file, so that every later install and update uses it too:

```sh
echo 'export WORKSTATION_OVERLAY="$HOME/my-phw-profile"' >> ~/.zshrc    # bash: ~/.bashrc
```

Open a new terminal and confirm it:

```sh
echo "$WORKSTATION_OVERLAY"
```

An empty line means that the variable is not set. Do not install until it shows your folder.

## 4. Install

```sh
phw install
```

It lists what will change and names the profile. **Check that the `Profile:` line shows your folder** before you press
RETURN. It then asks for your administrator password once, for the managed layer. `--no-admin` leaves that layer out:
the baseline then goes to the user layer, where it is weaker.

Install refuses to replace a file that it did not write. If you already have a `~/.claude/CLAUDE.md`, move what you want
to keep into your profile first.

## 5. Check

```sh
phw status
phw check
```

The `profile` line of `phw status` shows your folder.

Then open a **new** Claude Code session, because a running one keeps its old configuration, and try three things:

1. Run `/context` and look at the memory files. You should see the managed `CLAUDE.md` and your `~/.claude/CLAUDE.md`.
2. Ask it to run `sudo -n true`. A permission rule refuses it.
3. Ask which principles and third-party rules it follows. They are yours, or it says that there are none.

`phw check` proves that the files are right. Only a new session shows that Claude Code reads them.

## Change a preference later

Edit your files, never the installed ones: `phw check` reports an edit there as drift, and the next install
replaces it.

```sh
cd ~/my-phw-profile
node "$(npm root -g)/phw/src/commands/profile.js" render --source profile.json --output .
phw install
```

Without `render`, install changes nothing, says that the compiled files of your folder are not current, and prints the
command to run. `auto-mode.json` and `model-defaults.json` need no `render`. Open a new session afterwards.

## Take over a machine with another person's profile

Do steps 2 to 5. Install replaces the whole `~/.claude/CLAUDE.md`, so nothing of the earlier profile stays in it. Two
things are not part of a profile and stay until you remove them: rules that person added by hand to
`~/.claude/settings.json`, and Claude Code's own memory under `~/.claude/projects/`.

## Cloud sessions

A cloud session does not read your machine. The [setup script](runbooks/cloud-environment.md#the-setup-script) of the
environment installs phw there, and ~~as written it applies this repository's own profile~~ *(2026-12-27:)* as written
it applies no profile. To use yours, the script has to put your folder in the VM and export `WORKSTATION_OVERLAY` before
its last line. That variant is not written or tested yet. ~~Until it is, `WORKSTATION_OVERLAY=none` in front of the last
line's `npx` installs the baseline with nobody's profile.~~

## Update and remove

- `phw update` installs a newer release of the same major, with the same ~~`WORKSTATION_OVERLAY`~~ *(2026-12-27:)*
  profile. To a release that does not record the profile, it says to keep the variable exported. If it says that the
  compiled files of your folder are not current, the release changed how a profile is compiled: run `render` as above,
  then `phw install`.
- `phw uninstall`, then `npm uninstall -g phw`, in that order. It removes what phw wrote and restores the values it
  replaced. Your profile folder is not touched.

## What has been proven

| Claim | Level |
| --- | --- |
| Steps 2 and 4, with a new profile: both layers written, and no rule of the owner's in the installed briefs | run once in a throwaway home on Linux, 2026-12-26, with the managed layer in a throwaway folder |
| The same steps by another person on their own machine | **not done** |
| A session that reads the managed baseline | **not measured** |
