# What works in each app

Claude comes in several apps, and each reads a different part of what phw installs. This page says what reaches each
one, how to make the cloud your default, and what sets the model and the effort. Vendor facts were read on 2026-12-26.

**How to read a cell.** *Proven*: seen refusing or loading in a real session. *Written*: built and tested in throwaway
folders, not seen in a real session of that app. *Documented*: the vendor says so, and phw has not tested it.

## The view per app

| App | Common brief (managed) | Your profile (user) | Permission rules | Data filter | Agents and skills |
| --- | --- | --- | --- | --- | --- |
| **Claude Code on your machine**: terminal, IDE extensions, the desktop app's Code tab | written | written; the earlier single brief was *proven* | *proven* in v12.1.0 | *proven* in v12.1.0 | *proven* in v12.1.0 |
| **Claude Code in the cloud**: desktop app, web, phone, tablet, `claude --cloud` | written | written; the earlier single brief was *proven* | *proven* (`sudo` refused) | *proven* once (a synthetic key blocked; environment and version not confirmed) | installed; loading not measured |
| **A claude.ai project thread**, with the install alone | does not load | does not load | do not apply ([#798](https://github.com/tedeuxx/phw/issues/798)) | does not apply | the skills load; the agents do not |
| **A claude.ai project thread**, with [the plugin](architecture.md#where-phw-cannot-be-installed-the-plugin) | *proven* | *proven* once, in a copy built with a profile | a hook refuses in their place: *proven* | written | *proven* |
| **Cowork on your machine** | not known | no: Cowork does not read `~/.claude` | documented, through the managed settings | documented, through the managed settings | no: needs a plugin on the account |
| **Cowork, remote** | no | no | no | no: needs a plugin on the account | no: needs a plugin on the account |
| **Chat**: claude.ai, desktop, mobile | no | by hand, in the account preferences | no | no | no |

- **A cloud session gets phw from its environment**, not from your machine. The environment's
  [setup script](runbooks/cloud-environment.md) installs it, or your account's
  [plugin](architecture.md#where-phw-cannot-be-installed-the-plugin) brings it. A session with neither has none of it.
- **In a cloud session the agent runs as root**, so file ownership does not protect the managed layer there.
- **Cowork is a requirement and is not built.** Until it is, count on nothing from phw in it. On your machine it reads
  the managed settings by default, except in its full VM sandbox
  ([vendor](https://code.claude.com/docs/en/managed-settings)). Its remote form runs on Anthropic's machines and reads
  nothing from yours. A plugin installed on the account can bring skills, agents and hooks to Cowork, and has no place for
  permission rules ([vendor's table](https://claude.com/docs/plugins/platform-support)).
- **For Chat,** `overlay/desktop-instructions.md`, or the same file in your profile folder, holds the text to paste. A
  copy that you pasted does not update itself.

## Make the cloud your default

There is no single switch. Each app has its own:

| Where you start | What to do | What to know |
| --- | --- | --- |
| **Desktop app, Code tab** | Choose *Cloud* and the environment when you start the session | The vendor documents no default. To leave only cloud and SSH, an administrator sets `disableDesktopLocalSessions: true` in the managed settings (Desktop v1.37937.0 or later). phw does not set it: it would also close local sessions, which some work needs |
| **Terminal** | `claude --cloud "the task"`, inside the repository's folder | Plain `claude` is always local, and no setting changes that. One repository per session |
| **Terminal, which environment** | `/remote-env`, once, inside Claude Code | It saves `remote.defaultEnvironmentId` in your user settings, and `--cloud` uses it |
| **Phone, tablet, web** | Nothing: these sessions are always in the cloud | Choose the environment when you start |
| **Project thread** | Set the environment in the project's settings | With the install alone, the protections do not apply there. With [the plugin](architecture.md#where-phw-cannot-be-installed-the-plugin), hooks refuse in their place |

To make it one word in the terminal, add an alias to your shell's start-up file. `ccloud "fix the login test"` then starts a
cloud session:

```sh
alias ccloud='claude --cloud'
```

A session can move. `claude --teleport` brings a cloud session to your terminal, and *Continue in cloud* in the desktop
app sends a local one there.

**What stays on your machine:** work that needs a sign-in kept on it, such as a site open in your browser, local files, a private
network or the machine's own operating system, and what a third-party rule of yours keeps out of the cloud. An account that you
connected on claude.ai works in the cloud too.

For anything else, phw's brief tells a
session to propose the cloud first, and to propose allowing one host when the environment's network refuses it. It is an
instruction: nothing enforces it. Your profile can set another order.

Source: [cloud environments](https://code.claude.com/docs/en/cloud-environments),
[Claude Code on the web](https://code.claude.com/docs/en/claude-code-on-the-web) and
[desktop](https://code.claude.com/docs/en/desktop).

## Model and effort

phw's profile can set both, in [`model-defaults.json`](new-workstation.md#2-write-your-profile). The reference profile
asks for the alias `opus[1m]`, which follows the newest Opus, at medium effort.

| App | Model at the start | Effort at the start |
| --- | --- | --- |
| Claude Code on your machine | the profile's, written to the user settings | the model's own default: see below |
| Claude Code in the cloud | the profile's, if the picker of the app does not replace it: not measured | the model's own default |
| Method agents, in both | the alias in each agent's file | the effort in each agent's file |
| Cowork and Chat | the app's own picker | the app's own picker |

**The effort in the profile has no effect on recent models.** phw writes `effortLevel` at the top of your user settings.
Claude Code ignores that key there for Opus 5.5, Sonnet 5.5, Haiku 5.5, Fable 5.2 and newer. The default of Opus 5.5 and
later is `medium`, so the reference profile gets what it asks for by coincidence. If you want another effort, these are read:

- for every session with that model, `/effort` and a level, in the terminal: Claude Code saves it per model, in
  `modelSettings` of your user settings;
- for one session, `claude --effort high`;
- for every model, `CLAUDE_CODE_EFFORT_LEVEL` in your environment. It wins over what you pick in the session.

What wins, first to last. **Model:** `/model`, `--model`, `ANTHROPIC_MODEL`, the settings. **Effort:**
`CLAUDE_CODE_EFFORT_LEVEL`, your choice in the session, `--effort`, the settings, the model's default. `/status` shows
what is in use. Source: [model configuration](https://code.claude.com/docs/en/model-config).

## MCP servers, connectors and plugins

| Kind | Where it lives | Which apps read it | What phw does |
| --- | --- | --- | --- |
| MCP server on the machine | Claude Code's configuration, or the desktop app's own | the app that it was set up in | installs one, `chrome-devtools`, in Claude Code |
| Connector | your claude.ai account | Claude Code, Cowork and Chat | installs none. In Claude Code, asks before the listed tools send, publish or delete |
| Plugin on the account | your claude.ai account | Cowork and Chat, and Claude Code as a synced plugin | is one itself ([how to add it](architecture.md#where-phw-cannot-be-installed-the-plugin)); installs no other |

- Connect and disconnect connectors and account plugins on claude.ai, under *Customize*. No file on your machine does it.
- **The list of what a developer wants connected belongs in their profile**, with the reason for each. phw does not connect
  anything and does not refuse what is not on the list. The place for that list in the profile is not built yet.
- **A plugin does not load the same parts everywhere.** Cowork loads its skills, commands, agents and hooks. Chat loads only
  the skills and commands ([vendor's table](https://claude.com/docs/plugins/platform-support)).
- The rules that ask before a connector acts are known in Claude Code only. Whether Cowork applies them is not measured.
