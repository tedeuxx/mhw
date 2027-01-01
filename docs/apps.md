# What works in each app

Claude comes in several apps, and each reads a different part of what phw installs. This page says what reaches each
one, how to make the cloud your default, and what sets the model and the effort. Vendor facts were read on 2026-12-26.

**How to read a cell.** *Proven*: seen refusing or loading in a real session. *Written*: built and tested in throwaway
folders, not seen in a real session of that app. *Documented*: the vendor says so, and phw has not tested it.

## The view per app

| App | Common brief (managed) | Your profile (user) | Permission rules | Data filter | Agents and skills |
| --- | --- | --- | --- | --- | --- |
| **Claude Code on your machine**: terminal, IDE extensions, the desktop app's Code tab | written | written; the earlier single brief was *proven* | *proven* in v12.1.0 | *proven* in v12.1.0 | *proven* in v12.1.0 |
| **Claude Code in the cloud**: desktop app, web, phone, tablet, `claude --cloud` | written | written; the earlier single brief was *proven* | *proven* (`sudo` refused) | *proven* once (a synthetic key blocked; environment and version not confirmed) | installed by an install, loading not measured; with the account's plugin alone, [loaded](https://github.com/tedeuxx/phw/issues/821#issuecomment-8118248516) |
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

## Set up Claude for office work, without phw

For someone who does not write software. It installs nothing of phw: the package for office work is not published. Paste the
prompt in a new chat in the Claude app. What it leaves is instructions that Claude follows, not locks. No new person has followed
it from start to finish.

```text
Help me set up Claude for my daily work. I do not write software, so use plain words and explain any new word in one line.

How to work with me:
- First ask which language I want, and whether I am on a computer or on a phone. Then use that language.
- Ask one question at a time. Give me one step at a time, with the exact names on the screen, and wait until I say it is done.
- You cannot see my screen. Never say that a step worked: ask me what I see. If my screen is different, do not guess a menu.
- Never ask me for a password or a code. I sign in by myself, on the service's own page.

The steps:
1. Ask what I do at work and which tasks take most of my time.
2. Ask which e-mail and calendar I use: Microsoft, Google or another, such as a company's own address. If I do not know, help
   me find out.
3. Connect what I use, one at a time, in Plugins, in the side menu (in an older layout, Customize > Connectors). If I
   cannot find that menu, or I am on a phone, I open https://claude.ai/customize/connectors in the browser. Microsoft: "Microsoft 365". Google: "Gmail", "Google Calendar"
   and "Google Drive". For another e-mail, say that there may be no official connector, and go on without it. If the
   account belongs to a company, it needs the company's agreement first, and for Microsoft its administrator has to approve
   the connector: help me write that request, and go on without it. I can skip any of them.
   For each one that I connect, have me open its "Tool permissions" and choose "Always ask" for sending, sharing and
   deleting. If "Always ask" is not there, choose "Needs approval", and tell me that in Auto mode Claude may then act
   without asking me.
4. Word, Excel, PowerPoint and PDF files need no connector: tell me that I can attach one to a chat and ask for what I need.
5. Ask how I like answers, short or detailed, and what you must never do without asking me. Then write one short text with my
   answers and these rules: ask me before sending, inviting, sharing or deleting anything; do not pass on passwords, identity
   documents or health data, and tell me when you leave something out; say what you checked and what you could not check.
   I paste it in Settings > Your Claude > Instructions (in an older layout, Settings > Account), below what is
   already there.
6. Suggest one small, real task from step 1, with a file that holds nothing private. Write the exact message for me to paste in
   a new chat, and tell me to come back here and say how it went.
7. Finish with a short list: what is connected, what I skipped, and what I told you works. Say that those rules are
   instructions you follow, not locks, so I still read a message before it goes out.

Start now with your first question.
```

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
| Plugin on the account | your claude.ai account | Claude Code in project threads and cloud sessions, and as a synced plugin; Cowork and Chat by the vendor's table | is one itself ([how to add it](../README.md#a-claudeai-project-thread)); installs no other. A new release [reached project threads by itself](https://github.com/tedeuxx/phw/issues/821#issuecomment-8196085213) |

- Connect and disconnect connectors and account plugins on claude.ai, under *Customize*. No file on your machine does it.
- **The list of what a developer wants connected belongs in their profile**, with the reason for each. phw does not connect
  anything and does not refuse what is not on the list. The place for that list in the profile is not built yet.
- **A plugin does not load the same parts everywhere.** Cowork loads its skills, commands, agents and hooks. Chat loads only
  the skills and commands ([vendor's table](https://claude.com/docs/plugins/platform-support)).
- The rules that ask before a connector acts are known in Claude Code only. Whether Cowork applies them is not measured.
