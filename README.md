# phw: a governance reference for working with AI agents

**phw is a governance reference for working with AI agents.** It proves, on one developer's daily work, a model that a
company could adopt: one versioned baseline that sets how agents work, what they may do alone and what stops them.

**The baseline carries the mechanisms; each developer's profile carries the rules that are theirs**, including what
they owe to employers, clients and other third parties.

**Another developer can install it without inheriting anyone's personal rules.** Every claim is stated at its evidence
level, and so is what does not work.

Today it covers Claude Code, for one developer at a time. Company-wide rollout is not covered.

| You want to | Read |
| --- | --- |
| Understand the design, and why each piece is where it is | [How phw is built, and why](docs/architecture.md) |
| Choose a package and start from the Claude app, on a computer or a phone | [Install from the Claude app](#install-from-the-claude-app-with-a-prompt) |
| Install it on your machine with your own rules | [Install phw with your own profile](docs/new-workstation.md) |
| Know what works in each app, and set the cloud, the model and the effort | [What works in each app](docs/apps.md) |

## The problem

You work with Claude Code, and every machine and project configures it on its own: its own instructions,
its own permissions, its own idea of what an agent may run. The agents work with your credentials and
read whatever you paste, so one misconfigured session can push a client's code to a public repository,
send a colleague's personal data to a model, or run a command you cannot undo. And every new project
starts that configuration again.

phw installs **one baseline** into Claude Code, from one versioned source, using its own native
configuration, in two layers: the **managed layer** holds what is the same for everyone, plus the rules that
your profile adds to auto mode, and the **user layer** holds the rest of your profile.

- **One set of rules and protections**: a deny floor for irreversible commands, a prompt check for
  credentials and personal data, and one set of instructions. Windows means WSL, which is Linux, or Git
  Bash, which gets the user layer with its allow list but no admin floor and no fixed-pattern prompt check
  ([#606](https://github.com/tedeuxx/phw/issues/606)).
  [Current state](#current-state) gives each case.
- **Controls live only where something enforces them**: in the agent harness's own rules or in a
  CI/CD pipeline, and what is only an instruction is called one. Since v11.0.0
  nothing of phw runs between you and the tool: the paste wrapper of earlier releases is gone.
- **Projects extend the baseline.** A repository adds what it needs in its own settings and
  `AGENTS.md`. With the admin layer installed (macOS and Linux), the floor sits in managed settings a
  project cannot override (vendor documentation, not measured). With `--no-admin`, and always on
  Windows outside WSL, only the user layer is there, and
  Claude Code's `--setting-sources project` drops it (measured). Either way it matches command text, so
  it is not a wall.
- **The same working method everywhere**: agents, skills and delivery rules, installed once.

**Codex and Kiro are no longer supported** ([#756](https://github.com/tedeuxx/phw/issues/756),
[ADR-0074](docs/adr/0074-codex-and-kiro-are-retired-and-their-files-cleaned.md), ~~proposed~~ accepted): since v12.0.0
`phw install` writes nothing for either, and removes what an earlier release wrote. Releases up to v11.4.0 still
write to both.
[What happens to those files](#codex-and-kiro-what-the-next-install-removes) has the detail. **If you still
run Codex or Kiro after that install, they have none of phw's protections.**

From [What works today](#what-works-today-and-what-v13-brought) on, each claim is stated at its
evidence level: *written* (in the source and tested in CI), *installed*, *loaded* (the agent harness
shows it) or *enforced* (it refused or cleaned a real input).

## Who it is for

- **Today: a developer who works with agentic command-line tools**: Claude Code, on macOS or Linux, and on Windows with fewer controls (the user-level brief, deny floor, model pins, allow list and
  method only). Windows means WSL, which is Linux, or Git Bash, with the user layer and no
  fixed-pattern prompt check ([#606](https://github.com/tedeuxx/phw/issues/606)). Most of this page is written for you.
- **Next, required and not published: the basic package, for Claude Cowork**, on your machine and remote, for people who do not write software. Its
  [first lesson](plugins/phw-basic/README.md) is written, and the marketplace does not list it yet. Until then,
  [the basic prompt](#basic-the-prompt) sets up Claude itself. [What works in each app](docs/apps.md)
  says what is known today.

## Install from the Claude app, with a prompt

Choose a package below. Two of the three need no terminal: copy the prompt and paste it in a new chat in the Claude app. Claude then
guides you, one step at a time and in your language. It cannot click for you: a plugin is added to your account only by your own hand.

### Which package is for you

| | **Dev, in your account** | **Dev, on your machine** | **Basic** |
| --- | --- | --- | --- |
| **Choose it if** | you write software with Claude in the cloud, in project threads or from your phone | you write software with Claude Code on your own computer | you work with e-mail, calendar, documents and spreadsheets, and do not write software |
| **What you get** | the working method (agents and skills), and hooks that refuse listed commands, such as a forced push. They are written to ask before a listed connector tool sends, shares or deletes: that part is not measured in a thread | the same method, with stronger protections: Claude Code's own rules, in a layer that an agent cannot change on macOS and Linux | today, Claude set up for your work: your mail and files connected, and your preferences written |
| **What it costs you** | a few clicks, then a text to paste in your settings | a terminal, Node.js 26, git and your administrator password. `--no-admin` needs no password and protects less | a few clicks, then a text to paste in your settings |
| **What it does not do** | a chat ignores hooks and agents, except in the new unified Claude, which the vendor is releasing in stages ([vendor](https://claude.com/docs/plugins/platform-support); phw has not tested it). The rules can arrive after Claude's first action | it does not reach project threads in the cloud | **nothing of phw is installed**: the basic package is written and not published yet. What you paste is instructions that Claude follows, not locks |
| **How** | [the dev prompt](#dev-the-prompt) | [Install](#install), below | [the basic prompt](#basic-the-prompt) |

**Still in doubt?** If you do not know what a pull request is, choose basic. If you use Claude Code both on your computer and in
the cloud, use both dev columns, and on the computer
[turn the account's copy off](docs/architecture.md#where-phw-cannot-be-installed-the-plugin), or every skill is listed twice.

**Desktop or phone.** Both prompts are for either app. The vendor documents adding a plugin on claude.ai and in the
desktop app, not in the phone app ([vendor](https://claude.com/docs/plugins/overview)), so on a phone the prompt sends you to
claude.ai in the browser. The plugin belongs to your account: add it once, and your project threads have it in either app.

**Before you add it:** a plugin runs code in your sessions, and Anthropic does not review one that you add from a repository. Read
[what it holds](plugins/phw/README.md) first. phw is under the [Apache License 2.0](LICENSE).

### Dev: the prompt

```text
Help me add the phw plugin to my Claude account. Its source is https://github.com/tedeuxx/phw

How to work with me:
- First ask which language I want, and whether I am on a computer or on a phone. Then use that language.
- Give me one step at a time, with the exact names on the screen, and wait until I say it is done.
- You cannot install it for me and you cannot see my screen. Never say that a step worked: ask me what I see.
- If my screen does not match a step, ask me what it shows. Do not guess a menu.
- Never ask me for a password, a key or a code.

The steps:
1. Open Plugins in the side menu of the desktop app or of claude.ai (in an older layout, Customize > Plugins), or go to
   https://claude.ai/customize/plugins. On a phone, open that address in the browser. If the page does not let me add a marketplace there, tell me to do this step on a computer. If a computer does not let
   me either and my plan is Team or Enterprise, an Owner of my organization may have to allow it: tell me to ask them.
2. If phw is already in my list because I uploaded a file before, I remove that copy first.
3. Choose Add > Add marketplace, and type: tedeuxx/phw
   This only lists phw. It does not install it yet.
4. Open phw in the list and click Add. This is the step that installs it. Then turn on "Sync automatically".
5. My profile. The plugin has nobody's preferences. Ask me, one question at a time: the language and tone I want; what
   Claude must never do without asking me; and what I owe to employers, clients or others, in general words, with no client's
   name. Then write one short text with my answers. Put the last answer under the heading "## Third-party rules", or leave
   that heading out if I have none. I paste it in Settings > Your Claude > Instructions (in an older layout,
   Settings > Account), below what is already there.
6. The check. I open a new thread in a project, or a NEW cloud session in the Code tab, not a plain chat, and ask:
   "Is the phw plugin loaded here, and are its protections full or reduced?" I tell you the answer.
   Full: it works. Reduced: no working Node.js was found there, so only the usual forms of the refused commands are
   stopped, prompts and pushes are not checked, and connectors do not ask first. I can use it knowing that. Node.js 26 in
   the cloud environment may help.
   If it does not know phw: go back to step 4.
7. If it works, tell me to type /phw:welcome in that session, to learn the commands.

Start now with your first question.
```

### Basic: the prompt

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

**How far this is proven.** The dev steps are the ones that put v13.0.0 in an account on 2026-12-27: it loaded in a new project
thread and refused a read of `.env`. Not tested: adding the plugin from a phone, the plugin in a regular cloud session of the Code tab,
and either prompt followed by a new person from start to finish.

## Install

This is the install on your own machine, for a developer. You need Node.js 26 or later and git (`engines` in `package.json`, since v11.0.0), on
Windows a WSL or Git Bash shell to run them in ([#606](https://github.com/tedeuxx/phw/issues/606)), and
nothing else: no Python, PowerShell or `jq` since [#502](https://github.com/tedeuxx/phw/issues/502)
([ADR-0050](docs/adr/0050-one-node-runtime.md), accepted).
Nothing is published to the npm registry; the package is installed from GitHub by release tag:

```sh
npm install -g github:tedeuxx/phw#vX.Y.Z   # puts the phw command on PATH; installs nothing else
phw install                                # lists what will change, asks for your password once if needed, installs
```

If this machine has `mhw`, phw's former name, use the one-command form below: npm refuses the first line (`EEXIST`). Under Git Bash,
run `npm uninstall -g mhw` and then the two lines above.

~~**Without a profile of your own, `phw install` applies the one of this repository's owner.** Write yours first
([Install phw with your own profile](docs/new-workstation.md)), or run `WORKSTATION_OVERLAY=none phw install` for the baseline alone.~~
*(2026-12-27:)* **From v13.2.0, with no profile named, a new machine gets the baseline alone**, and so no third-party rules.
v13.0.0 and v13.1.0 apply the owner's profile: there, always name yours or `none`. Name yours with
`WORKSTATION_OVERLAY=DIR phw install` ([Install phw with your own profile](docs/new-workstation.md)). phw records it in the
installed brief, so later commands keep it. `repository` in place of the folder names the owner's profile, in `overlay/`.

**For claude.ai project threads, add phw's plugin to your account instead** (from v13.0.0). An install on
your machine does not reach threads in the cloud, and of one made by the cloud environment only the skills do, not the rules or the protections.
[The dev prompt](#dev-the-prompt) guides you, and the steps are in [Where phw cannot be installed](docs/architecture.md#where-phw-cannot-be-installed-the-plugin).

Replace `vX.Y.Z` with a [release](https://github.com/tedeuxx/phw/releases). Add `--no-admin` to install your user settings only, with no password. On macOS and
Linux, and on Windows under WSL or Git Bash, remove with `phw uninstall` **before** `npm uninstall -g phw`.

One command does both steps on macOS and Linux, `npx -y github:tedeuxx/phw#vX.Y.Z install` (X.Y.Z from
v13.2.0; the bare form takes the newest release, a new major included)
([#584](https://github.com/tedeuxx/phw/issues/584)); it is not atomic: a failure part way can leave a partial install, and the next `phw install`, in a terminal, offers to roll it back ([#551](https://github.com/tedeuxx/phw/issues/551)). Since
[#550](https://github.com/tedeuxx/phw/issues/550) the install steps' file writes are recorded in a journal
and `phw status` names a run that stopped part-way; the npx route's own `npm pack` and `npm install -g`
are not recorded ([ADR-0053, Consequences](docs/adr/0053-install-records-every-write-in-a-journal.md#consequences) lists the exclusions). On a new machine, start with
[Install phw with your own profile](docs/new-workstation.md); every option, the git-clone route and
Windows are in [Install in detail](#install-in-detail).

## Check that it works

1. `phw status` names the installed release per layer and the protections it found; `phw check` exits
   non-zero if anything is missing or differs from the release.
   ~~`mhw verify` (macOS and Linux)~~ `phw check --verify` (`phw verify` until
   [#596](https://github.com/tedeuxx/phw/issues/596), the owner's ruling: the CLI keeps six public commands;
   [ADR-0057](docs/adr/0057-the-cli-only-distributes-six-public-commands.md)) then measures what needs no person, one line per check: the installed
   prompt hook run on a test credential. For each item it cannot measure it prints the one manual step. It
   writes nothing in HOME. It does not replace steps 2 and 3.
2. Open a **fresh** session (a configuration change is not read by a session that is already running).
3. Ask the agent to run `sudo -n true`. With the deny floor loaded, Claude Code refuses it.
   The command changes nothing either way.
   Windows is not measured.

`phw status` reports what is installed; only step 3 shows a rule is enforced in your session.

## What it puts on your machine

This list describes v13. v12 put the common brief and your profile in one file, `~/.claude/CLAUDE.md`. v11.4.0 carried 16 skills and 12 commands instead of the 36 skills below, and
installed them only with `--method`. Releases up to v11.4.0 also write to Codex and Kiro;
[installing a later release removes those files](#codex-and-kiro-what-the-next-install-removes).

- **The common brief**, the same instructions for every session and every developer: `CLAUDE.md` in the managed folder
  (`/Library/Application Support/ClaudeCode/` on macOS, `/etc/claude-code/` on Linux). Without the managed layer it goes
  into your own brief.
- **Your profile**: your language, tone, principles and third-party rules, in `~/.claude/CLAUDE.md` (macOS, Linux and
  Windows).
- **The deny floor**, native deny rules by command pattern (force-push, recursive delete, secret writes,
  releases, `sudo` and more): with your password on macOS and Linux, in the managed
  (system-wide) settings, which an agent cannot change; without that layer, and on Windows, in
  your user settings.
- **A prompt check** (macOS and Linux; none on Windows) in Claude Code's managed settings,
  or your user settings without an admin layer. It blocks a prompt carrying a credential or personal
  data and shows a redacted copy.
- **Session defaults**, on all three systems: Claude Code's model, by the alias `opus[1m]`, with its
  effort, and a small allow list of pre-authorised commands.
- **The working method**: 6 agents and 36 skills, 11 of them the owner's commands, typed as `/<name>` (a project's own agents and skills, a content lane included, are files it keeps in its `.claude/`; phw writes nothing there), in Claude Code's
  native folders (macOS, Linux and Windows).
- **A browser MCP server definition** and, where you declare one, an active set that turns other
  servers off (macOS and Linux).

Each installed file carries a provenance stamp. `phw uninstall` removes only what
phw wrote and restores the values it replaced.

## What works today and what v13 brought

**Today**, in the source this page comes with:

- *Written and tested in CI* on Linux, and on macOS on the release candidate only. CI runs nothing on Windows.
  An earlier release is described by the README at its own tag.
- *Enforced, probed* in throwaway homes: the deny floor (the longer list of earlier releases; for this one, see
  the table) and the prompt check, each in Claude Code; not on Windows.
- *Installed and enforced on the owner's reference machine*: v12.1.0, whose canary passed [8 of 8](https://github.com/tedeuxx/phw/issues/691#issuecomment-8094416250) on
  2026-12-26. The table below says what each test covered.
- *Instructions, never enforced*: the global brief, the interaction rules and the working method's
  rules. Whether a model follows them is not measured. Each method agent's tool list is native
  configuration: *loaded, probed* in Claude Code 2.1.289.

**Since v13.4.0.** All of it is *written and tested*, and most of it is instructions for the agents. At its release, no session had
loaded it from an account's plugin, and no sprint had closed with the new rites:

- **The sprint review and the retrospective file Issues by agreement, and write no files.** Until now each finding waited in a file
  for the next planning. Now the agents answer each other's findings, and one that they agree on becomes an Issue with no
  `ready` and no milestone, or a comment on the open Issue that covers it, without asking you first. You still decide which ones
  become work. The sprint's milestone keeps the result, and names each finding that they declined. A finding about published
  content, confidentiality or safety is not filed and not named there: it comes to you.
- **When a merge waits for you, the agents ask for the act that GitHub accepts**: your comment where the branch requires the
  `review/quality-assurance` status, your merge where it does not. If the harness refused a merge that the gate had cleared, your
  comment gives the gate one more attempt. If that is refused too, you merge.
- **A request for an act of yours names the act and the link**, never a button or a merge method.
- **In `tedeuxx/phw` itself**, each rule by which a model grades a behaviour eval asks one thing. The log says what each case cost
  and, where the two versions were compared, which check failed. An eval on a pull request uses the rules of `main`, so these act
  only after this release.

**Since v13.3.0.** All of it is *written and tested*, and most of it is instructions for the agents. At its release, no session had
loaded it from an account's plugin:

- **A push can ask for a ready Issue.** Where a repository names itself on `loop-mode-repos:` in its `docs/loop-mode.md`, the
  plugin's hook refuses a `git push` from a session when its commits name no open Issue labelled `ready`. Put `Refs #N` at the
  start of a line in a commit. When the hook cannot read the checkout or GitHub, it lets the push through and says so. Other
  repositories see no refusal.
- **A slice now needs a build worklog.** Once its pull request is open, whoever builds it records a `build` event on the Issue,
  with the pull request's link. The Definition of Done asks for it in every repository that uses the method.
- **A session proposes the cloud before your machine**, and files work that belongs to another repository as an Issue there,
  instead of starting it, unless you ask for that change or the agreed objective covers it.
- **A `scrum` sprint has a due date**, seven days after planning unless you name another. It ends sooner when nothing in it can be
  worked. A pull request that waits for your ok stops the drain until you answer or the date comes. An item that is blocked, not
  ready or has no estimate is skipped and named. An Issue that becomes ready midweek waits for the next sprint unless you place it
  by naming it, and what does not finish returns to the pool.
- **A project thread can record on its Issue what it consumed.** Tokens are published in every repository. The estimate at list
  price and the split by agent are published only where the root `AGENTS.md` has the line `worklog-cost: public`.
- **A review can stay valid when only the base branch moved** and the pull request's own diff is the same. The tests still
  run again. Two changes that are each right can still be wrong together, and then only the tests look at the combination.
  A release candidate, a merge that publishes and a diff in `iac/` always need a new review.
- **In `tedeuxx/phw` itself**, a new status, `review/issue`, says whether a pull request has a ready Issue and a build worklog. Since
  2026-12-31 the repository's ruleset for `rc/next` requires it, a setting on GitHub and not part of a release. A read-only
  command, `node method/scripts/follow-up-report.js`, prints the figures of the follow-up panel.

**Since v13.2.0.** All of it but the lesson is *written and tested* in throwaway homes. At its release, nobody had installed it on a machine:

- **phw has a licence**, the [Apache License 2.0](LICENSE): you may use, change and share it on its terms. Earlier releases have none.
- **A new machine or cloud environment with no profile named gets no profile**, and so none of its third-party rules. Up to and
  including v13.1.0, it got the one of this repository's owner. Name yours with `WORKSTATION_OVERLAY=DIR`, or the owner's with
  `WORKSTATION_OVERLAY=repository`.
- **A machine that already has phw keeps its profile, which phw now records, with one exception.** If your profile is a
  folder, keep `WORKSTATION_OVERLAY` set for the first install of v13.2.0: earlier releases did not record the folder, and
  without the variable that install applies the owner's profile.
- **A lesson for office work, `phw-basic`**, is in the source and not published: the marketplace does not list it, and no person
  has taken it.

**Since v13.1.0.** All of it is *written and tested*, except the README's prompts. At its release, no session had loaded it from
an account's plugin:

- **The working method follows a claude.ai project**: its chat, its threads and its decision cards. In the cloud,
  `/handoff` prints the prompt alone.
- **In a project thread, `phw status` and `phw check` say** that an install does not protect the session, and that
  phw's plugin does, when your account has it.
- **The method now asks for your go before a merge that publishes to production**, in every repository. A revert of that
  merge while a check fails goes under the same go. In `tedeuxx/phw` itself, which is not production, the review gate
  decides releases from the first one after v13.1.0, except a change that gives the gate more authority.
- **The README helps you choose a package**, with a prompt for the Claude app. No new person has followed either prompt
  from start to finish.
- **The behaviour evals run only when a skill or an agent changes**, and are set to run each case six times. At this
  release, no evaluation had run that way.

**Since v13.0.0**, a major release. All of it is *written and tested*; what was measured in a real session is said
where it applies:

- **mhw is now phw**: the command, the npm package and the `PHW_*` variables. `mhw` stays as an alias until the next
  major.
- **Two layers**: the common brief in the managed layer, your own rules in your profile.
- **A plugin for claude.ai project threads**,
  [installed from this repository](docs/architecture.md#where-phw-cannot-be-installed-the-plugin).
- **12 Microsoft 365 tools ask first too**: 67 tools of 13 connectors in all.

**Since v12.0.0**, a major release. All of it is *written and tested*; at its release it is installed on no
machine:

- **Claude Code only.** Install removes what earlier releases left for Codex, Kiro and local container sessions, with a
  copy of each file ([#756](https://github.com/tedeuxx/phw/issues/756), [#79](https://github.com/tedeuxx/phw/issues/79)).
- **An agent asks before it acts on other people**: 55 tools of 12 connectors that send, share, publish or delete ask
  first ([#755](https://github.com/tedeuxx/phw/issues/755)).
- **One way to install**: `phw install` brings the method, its 36 skills included, on every machine and sets up one MCP server,
  `chrome-devtools`. `--project`, `--overlay` and `check --prerequisites` are refused by name, and phw reads no
  configuration file of its own in a project ([#751](https://github.com/tedeuxx/phw/issues/751), [#759](https://github.com/tedeuxx/phw/issues/759), [#700](https://github.com/tedeuxx/phw/issues/700)).
- **The working method** is shorter and says each rule once: 6 agents and 36 skills (the content lane moved to project level, [#577](https://github.com/tedeuxx/phw/issues/577)). Every skill declares `user-invocable`: `true` on the owner's 11 commands, `false` on the other 25, the sprint rites included, which he asks for in words. A render refuses a skill that omits `user-invocable`, and install removes the command files an earlier release wrote, and the five skill directories whose names changed ([#757](https://github.com/tedeuxx/phw/issues/757)); when phw has no record of writing a copy, its text is kept in the old directory as `SKILL.md.pmhwc-backup`. Each agent names its model by alias and its effort, and may load a skill it does not preload.

From v11, ~~run `mhw update v12.0.0` or a later tag~~ go straight to v13 with the npx line in [Install in detail](#install-in-detail). In an npm install, plain `phw update` stays in the installed major.

**Since v11.0.0.** A major release planned in the
[CLI native baseline requirements](docs/mhw-product-requirements-document-cli-native-baseline.md).
All of it is *written and tested*:

- **The CLI only distributes**: `install`, `update`, `uninstall`, `status`, `check` and `mcp`
  ([#596](https://github.com/tedeuxx/phw/issues/596)). **One install command**, `npx -y github:tedeuxx/phw install`, and no
  `phw postinstall` ([#584](https://github.com/tedeuxx/phw/issues/584)); not atomic, but the next
  `phw install` offers to roll a stopped run back ([#551](https://github.com/tedeuxx/phw/issues/551)) from
  the write journal of [#550](https://github.com/tedeuxx/phw/issues/550). `phw mcp check` already replaced
  `status --mcp-connect` ([#595](https://github.com/tedeuxx/phw/issues/595)).
- **Runtime checks move into native carriers**: fixed-pattern checks run from an installed script by
  Claude Code's own hooks on macOS and Linux ([#588](https://github.com/tedeuxx/phw/issues/588)), third-party terms
  judged by the model instead of term lists, through the brief and, ~~on Claude Code on macOS and Linux, a
  prompt hook~~ ([#589](https://github.com/tedeuxx/phw/issues/589); since [#733](https://github.com/tedeuxx/phw/issues/733)
  the model hook is retired and, on Claude Code on macOS and Linux, the fixed-pattern check blocks the terms
  the owner lists by hand in `PHW_BLOCK_TERMS`), and the
  paste wrapper, `phw hook prompt` and `phw scan` removed ([#590](https://github.com/tedeuxx/phw/issues/590),
  [#600](https://github.com/tedeuxx/phw/issues/600)).
- **Commands of the working method**: `/welcome`, what phw does, the guided setup of connectors and plugins, and the first-run tour, [#432](https://github.com/tedeuxx/phw/issues/432); `/cleanup`, merged worktrees and branches, [#435](https://github.com/tedeuxx/phw/issues/435), and since [#436](https://github.com/tedeuxx/phw/issues/436) regenerable tool caches, unused container images and old backups, the backups held rather than deleted.
- **Delivery moves to the forge**: the merge route on GitHub rulesets and a skill
  ([#591](https://github.com/tedeuxx/phw/issues/591)), and the delivery gates as a reusable GitHub
  Action a project references ([#592](https://github.com/tedeuxx/phw/issues/592)).
- **Windows means WSL or Git Bash**: the native Windows installer, `phw install-windows`, is removed and
  Windows runs the same commands as macOS and Linux; under Git Bash no fixed-pattern hook is registered
  ([#606](https://github.com/tedeuxx/phw/issues/606), [ADR-0055](docs/adr/0055-windows-through-wsl-or-git-bash.md)).
- **A major only for a break of the public interface** (the CLI and the overlay schema): the
  [ADR-0002](docs/adr/0002-automatic-semver-cut-policy.md) amendment the owner ratified on 2026-11-23.
- **Claude Code cloud sessions**, set up by phw itself
  ([cloud requirements](docs/mhw-product-requirements-document-cloud-environments.md),
  [#580](https://github.com/tedeuxx/phw/issues/580) to [#582](https://github.com/tedeuxx/phw/issues/582)).
  ~~The environment's setup script is the one install line, documented in the
  [cloud environment runbook](docs/runbooks/cloud-environment.md) with its canary
  ([#581](https://github.com/tedeuxx/mhw/issues/581)); written, not yet run in a cloud VM.~~ *(Amended
  2026-12-21, [#711](https://github.com/tedeuxx/phw/issues/711):)* The environment's setup script, in the
  [cloud environment runbook](docs/runbooks/cloud-environment.md) with its canary (#581), installs
  Node.js 26 and links `node` and `phw` onto the session PATH, then runs the one install line. The install
  line ran in the `Code` environment on v11.1.0, v11.2.0 and v11.4.0 (installed, recorded from fresh
  sessions on [#680](https://github.com/tedeuxx/phw/issues/680) and #711). ~~The block as written here is
  not in the environment yet; it ran once in a throwaway Ubuntu container and once in a cloud VM, with
  throwaway directories.~~ *(Amended 2026-12-26:)* The `Default` environment held the runbook's block of
  that date, which asks for v12.1.0 or later, for part of 2026-12-26, and it installed v12.1.0 in a fresh project thread there
  ([record](https://github.com/tedeuxx/phw/issues/581#issuecomment-8094924195)). Since that day it holds the runbook's block that
  installs only Node.js, and phw comes from the account's plugin. What an install protects depends on the
  kind of session ([#798](https://github.com/tedeuxx/phw/issues/798)).

The per-control record, per agent harness, operating system and evidence level, is
[Current state](#current-state) below.

## How it is layered

[How phw is built, and why](docs/architecture.md) explains what each piece is for, why it stands in its layer, and how
the same design maps to a company. The managed layer is what phw's commands call the admin layer.

```mermaid
block-beta
  columns 1
  L5["Local: one clone's adjustments, untracked · machine user"]
  L4["Project: settings, AGENTS.md, CI workflows · project contributors"]
  L3["User layer: your profile, the working method, session defaults · machine user"]
  L2["Managed layer: common brief, deny floor, prompt check · administrator only"]
  L1["Built-in defaults: Claude Code · vendor"]
  classDef admin fill:#F9D8C4,stroke:#D55E00,stroke-width:2px,color:#1d2228
  classDef project fill:#CDEDE2,stroke:#009E73,stroke-width:2px,color:#1d2228
  classDef user fill:#CFE3F2,stroke:#0072B2,stroke-width:2px,color:#1d2228
  classDef vendor fill:#E3E5E8,stroke:#6b7178,stroke-width:2px,color:#1d2228,stroke-dasharray:5 4
  class L5 user
  class L4 project
  class L3 user
  class L2 admin
  class L1 vendor
```

*Read bottom-up. Grey dashed: vendor. Orange: administrator only. Blue: the machine user
(a phw release brings the method). Green: project contributors. The admin layer exists on
macOS and Linux only. The deny floor is at user level only where there is no complete admin layer. The prompt check (macOS and Linux;
none on Windows outside WSL) is in the admin layer when there is one and at user level
otherwise, and so is the common brief. With `--no-admin`, and on Windows outside WSL, no
control has an administrator-only copy.*

With the admin layer (macOS and Linux), the floor sits in Claude Code's managed layer: changing it needs `sudo`, and `sudo` is denied
to agents. Hard locks are kept for irreversible or third-party harm only; everything else is taught
through instructions and native settings. The reasons are in the
[CLI native baseline requirements](docs/mhw-product-requirements-document-cli-native-baseline.md),
sections 1 to 3; the mission in force is in [the project's requirements](docs/mhw-product-requirements-document-project.md#0c-revision-7-a-governance-reference-another-developer-can-adopt-2026-12-26), and the rules for agents working here in [`AGENTS.md`](AGENTS.md).

**When a project needs to work differently from a phw skill,** write the difference in the project's `AGENTS.md`, in a
section `## Adjustments to phw skills`. To replace a whole skill, write a project skill under another name and one line in
that file. A project skill with the same name as a phw skill is ignored. What works, and what no project adjusts, is in
[`repository-onboarding`](method/skills/repository-onboarding/SKILL.md), *How a project adjusts a phw skill or agent*.

## Workflow

```mermaid
flowchart LR
  W1["Idea"] --> W2["Requirements document"] --> W3["Issues"] --> W4["Build, gate, merge into rc/next"] --> W5{"Release candidate"}
  W5 -- "low or high" --> W7["quality-assurance merges into main"]
  W5 -- "more authority for the gate, no go on its slice" --> W8["The owner's go: a cited comment"] --> W7
  W7 --> W6["Install and canary"]
  classDef owner fill:#CFE3F2,stroke:#0072B2,stroke-width:2px,color:#1d2228
  classDef agents fill:#CDEDE2,stroke:#009E73,stroke-width:2px,color:#1d2228
  class W1,W2,W3,W8,W6 owner
  class W4,W5,W7 agents
```

*Read left to right. Blue: the owner decides or acts. Green: the agents build, gate and merge each slice into `rc/next`, and `quality-assurance` merges the release candidate `rc/next` → `main` too (#699, PRD revision 5, decisions 2, 3 and 6). Since v13.1.0, `main` carries [the owner's decision of 2026-12-26](docs/adr/0080-the-gate-decides-releases-and-lens-escalations-in-this-repository.md), so the gate decides a high-risk candidate too (`semver:major`, or a change to the deny floor, the hooks, the global brief, the admin installer or the merge route, computed by `node .github/scripts/release-risk.js`). A change that gives the gate more authority still waits for his go: his own comment, cited by URL, or, since #737, his own merge while the gate's newest verdict at its head is `APPROVE-PENDING-HUMAN`, with no comment and no re-verdict; with no bypass on `main`, the rules refuse that merge in this repository (not yet seen), so here the go is the comment. The install and canary after a release are his.*

## CI

There are two kinds. [Harness CI](#harness-ci-this-repository) is what runs in this repository. [Project CI](#project-ci-a-repository-that-uses-phw)
is how CI works in a project that uses phw.

### Harness CI: this repository

A change reaches `main` in two pull requests. A **slice**, one small change, goes into the integration branch `rc/next`. The
**release candidate** then takes `rc/next` into `main`, and that merge publishes a release. GitHub's rulesets require
[checks](#what-each-branch-requires) before both merges, and an agent, `quality-assurance`, reviews and merges both.

```mermaid
flowchart LR
  C1["Slice"] --> C2["Checks and review"] --> C3["rc/next"] --> C4["Release candidate"] --> C5["Checks and review, macOS and version too"] --> C6["main"] --> C7["Tag and GitHub Release"]
```

*Read left to right.*

**Where the owner comes in:** he decides what gets built, and installs and tests a release on his machine. A change that gives
the review gate more authority waits for his go, a comment on the pull request, when it enters `rc/next`; the release waits too
if he gave none then. A confidentiality or safety finding, and an act only he may perform, also go to him.
[Workflow](#workflow) has the release rule.

| Workflow, in `.github/workflows/` | Starts on | What it does | Stops a merge |
| --- | --- | --- | --- |
| [`tests.yml`](.github/workflows/tests.yml) | a pull request into `rc/next` or `main` | ten Linux jobs, and three macOS jobs only into `main`; the `delivery-ci` job collects them | yes: `delivery-ci` |
| [`outbound-scan.yml`](.github/workflows/outbound-scan.yml) | any pull request | looks for credentials and personal data; prints the place, category and length of each finding, never the matched text | only when the scan cannot run: `scan`. A finding never fails it |
| [`semver-label.yml`](.github/workflows/semver-label.yml) | a pull request into `rc/next` or `main`, and a label change | asks for exactly one `semver:` label; into `main`, also the matching version | yes: `semver-label` |
| [`review-status.yml`](.github/workflows/review-status.yml) | the end of `tests` or `pr-edited`, a comment, an Issue labelled, closed or reopened | turns review verdicts, branches and Issues into `review/` statuses | yes: the `review/` statuses |
| [`pr-edited.yml`](.github/workflows/pr-edited.yml) | an edit of a pull request | starts `review-status` again | no |
| [`skills-eval.yml`](.github/workflows/skills-eval.yml) | the end of `tests` | once the tests pass, has a model compare a changed skill, agent or shared instructions file with the version before the change, and posts `evals/method` | not in the rulesets. The merging agent is told to stop on a failed or pending one |
| [`agent-review.yml`](.github/workflows/agent-review.yml) | a `tests` run that passed | shows a review of a release as jobs that can be watched | no |
| [`version-main.yml`](.github/workflows/version-main.yml) | a merge into `main` | creates the tag and the GitHub Release | no: it runs after the merge |
| [`changelog-review.yml`](.github/workflows/changelog-review.yml) | Mondays, or by hand | lists, in an Issue, new Claude Code changelog entries about configuration | no |
| [`sprint-dashboard.yml`](.github/workflows/sprint-dashboard.yml) | a merge into `rc/next`, every three hours, or by hand | rewrites [one Issue](https://github.com/tedeuxx/phw/issues/928) with the health of the sprint and the trend of each metric | no |

**SonarCloud** has no workflow file here. Its GitHub app analyses the code of a pull request, and its check,
`SonarCloud Code Analysis`, stops a merge.

**A change here does not always act at once.** `review-status`, `skills-eval`, `agent-review` and the scheduled runs of
`changelog-review` and `sprint-dashboard` use the copy on `main`, so a change to them acts only after a release. `agent-review` also needs an
environment that the owner creates. The rows *Visible reviews* and *Behaviour evals* in [Current state](#current-state) say
what runs, with the evidence.

#### What each branch requires

Read from the GitHub API (`repos/tedeuxx/phw/rules/branches/<branch>`) on 2027-01-01.

- **Both `rc/next` and `main`:** a pull request, merged with a merge commit, up to date with its base; no force push and no
  deletion; and six checks: `delivery-ci`, `scan`, `semver-label`, `SonarCloud Code Analysis`, `review/route` (the branch may
  merge there) and `review/quality-assurance` (the review gate approved this commit, or an earlier one when only the base branch
  moved since).
- **`rc/next` only:** `review/harness-engineer` (a second review, when any file changed outside `docs/`, `powers/`, `README.md`,
  `VERSION`, `.bumpversion.toml` and `LICENSE`) and `review/issue` (the pull request names a ready Issue, and a comment on that
  Issue records the build).

### Project CI: a repository that uses phw

**phw installs no workflow and no ruleset in a project.** What phw brings there is mostly instructions to the agents. GitHub
refuses only what the project itself has set up.

| What phw brings | What the project owns |
| --- | --- |
| skills that say how to [wire a pipeline](method/skills/github-actions/SKILL.md), set up a [repository's merge route](method/skills/repository-settings/SKILL.md) and [provision infrastructure](method/skills/terraform/SKILL.md) | its workflows, branch protection or rulesets, secrets, environments and cloud roles |
| a [Definition of Done](method/skills/definition-of-done/SKILL.md) with its CI gates; a project may only add to it | its thresholds and extra criteria, never lower than that |
| the `quality-assurance` agent, which reviews and merges by the [merge rules](method/skills/github/SKILL.md) | in its `AGENTS.md`: the branch that changes go into, what is sensitive, and whether a merge publishes to production |
| an optional [GitHub Action](docs/reference-cicd.md#what-the-action-still-checks) for the version and for an environment's required reviewer | its own description of its CI, in its README |

**What stops a change:**

- **GitHub**, where the project has set it up: a protected branch, required checks and an environment that waits for a
  reviewer.
- **phw's own hook**, where phw is installed or its plugin is loaded: it stops a `git push` or a pull request that would send a
  credential or personal data in a fixed format, such as an e-mail address. It needs a working Node.js, the install does not add
  it under Git Bash, and it does not see a push from your own terminal.
- **The agents' instructions:** no merge until every gate of the Definition of Done is green and the review approves. Lint,
  type checks, tests with at least 85% coverage, static analysis and security scans are among the gates. Nothing on GitHub
  makes an agent follow this.
- **A deployment:** the pipeline deploys, never an agent. The [evidence to check before it](docs/reference-cicd.md) is for the
  project's pipeline to enforce, because no phw gate checks it.

phw's `review/` statuses come from this repository's own workflow. A project has none unless it builds one.

**Where the owner comes in:** he sets up the secrets and the branch protections. The agents ask for his go before a merge that
publishes to production, a release candidate, a change under `iac/` (infrastructure), a change that gives the review gate more
authority, or when a specialist reviewer escalates. A project with staging and production also asks for sensitive changes, such
as a new architecture. The [merge rules](method/skills/github/SKILL.md#merge-authority--the-canonical-contract) have the full list.

## Current state

The single record of what each control reaches, per agent harness surface and operating system, at
its real evidence level. It replaces the amendment log that `AGENTS.md` used to carry (Issue
[#65](https://github.com/tedeuxx/phw/issues/65)); that log
stays in the git history.

**Two claims per row, never mixed.** The agent harness columns describe **the source this
page comes with**: at a release tag, that release; on `rc/next`, what is merged there. The last column describes **the owner's reference
machine** (macOS), from the last recorded install, and is not re-measured unless it says so.
On 2026-12-26 that machine runs v12.1.0 with both layers, and its canary passed [8 of 8](https://github.com/tedeuxx/phw/issues/691#issuecomment-8094416250).
A row that names an older date was not measured again.

| Word | Meaning |
| --- | --- |
| *written* | in the source and covered by the CI suites, which run on Linux on every pull request and on macOS only on the release candidate, the pull request into `main`: a defect only macOS shows is found there, not on the slice that brought it. CI runs nothing on Windows; WSL is Linux, and the Ubuntu runners stand in for it |
| *probed* | installed into a throwaway home on the named version and observed there: *loaded* (the agent harness lists or shows it) or *enforced* (it refused or cleaned on a synthetic input). Never on the owner's machine |
| *documented* | vendor documentation only; not exercised |
| *none* | the agent harness has no carrier for it; the gap is stated, not filled by a hook |
| *installed*, *loaded*, *enforced* | in the last column only: measured on the reference machine |

| Control | Claude Code (CLI) | Claude and ChatGPT desktop | OS | Reference machine (last recorded) |
| --- | --- | --- | --- | --- |
| Common brief, with the runtime summary and session goal anchor ([ADR-0010](docs/adr/0010-global-brief-rendered-to-each-harness.md)). In the managed layer, apart from the profile, since [ADR-0077](docs/adr/0077-the-baseline-brief-in-the-managed-layer-personal-rules-in-the-profile.md) | written; loaded, probed (2.1.286) | pasted by hand; instruction only | macOS, Linux, Windows | the single brief of v12.1.0 is *installed*, by the canary of 2026-12-26 ([8 of 8](https://github.com/tedeuxx/phw/issues/691#issuecomment-8094416250)). The managed file of ADR-0077 is not installed there. An instruction, never *enforced* |
| Ten commandments, at the top of the global brief ([#77](https://github.com/tedeuxx/phw/issues/77)) | written and tested; instruction only | pasted by hand | macOS, Linux, Windows | v12.1.0's brief carries them, and it is *installed* there (canary of 2026-12-26). An instruction, never *enforced* |
| Post-install verification, ~~`mhw verify`~~ `phw check --verify` since [#596](https://github.com/tedeuxx/phw/issues/596) ([#429](https://github.com/tedeuxx/phw/issues/429), PRD [section 1.2](docs/mhw-product-requirements-document-blueprint-import-concepts.md#12-post-install-verification)) | the installed prompt hook command run on a test credential and a clean prompt (*installed*; its loading in a session is a MANUAL step); brief and deny floor are MANUAL steps | not reached | macOS, Linux; Windows under Git Bash, not tested by CI (the prompt-hook items do not apply there) | written and tested: CI runs it in a throwaway HOME and asserts HOME unchanged and that nothing rises to *loaded*. Not installed |
| ADR-0015 lock 1: the material-advancement refusal and its uncertainty rule, quoted from the ADR into ~~the global brief~~ the owner's profile, `overlay/principles.md` (2026-12-26, [ADR-0077](docs/adr/0077-the-baseline-brief-in-the-managed-layer-personal-rules-in-the-profile.md)) ([ADR-0015](docs/adr/0015-master-of-first-principles-ethical-locks-on-own-aims.md), [#243](https://github.com/tedeuxx/phw/issues/243)) | written and tested; instruction only | pasted by hand | macOS, Linux; Windows under Git Bash, not tested by CI | ~~not installed: installing is the owner's act, in a fresh session.~~ *installed* with v12.1.0's brief, which carries it (2026-12-26). An instruction, never *enforced*; the deployment evidence is each project's own CI/CD (next row) |
| The delivery gates Action: `uses: tedeuxx/phw/actions/delivery-gates@<ref>`, one composite GitHub Action with three gates: the release version check and tag, and the check that an owner-approval environment requires a reviewer ([ADR-0046](docs/adr/0046-delivery-gates-as-a-reusable-github-action.md)). Since [#700](https://github.com/tedeuxx/phw/issues/700) phw has no project contract and no documentation baseline, so the gates that read them are gone; a step that still names one fails and says what to do. The deployment evidence of [ADR-0015](docs/adr/0015-master-of-first-principles-ethical-locks-on-own-aims.md) is each project's own CI/CD | none: a CI step, not an agent harness carrier. No hook | same | GitHub Actions, any runner with bash (the engine's suite runs in CI) | written and tested: its engine and its input mapping. No workflow of this repository calls it: `semver-label` and `version` run the same version rule from the checkout. It is meant for a project's release; which projects call it is not checked from here |
| Delivery route: rulesets for `rc/next` and `main` in `global/github-repo-settings.json`, the review verdicts as commit statuses (`review-status` workflow) and the `github` skill; `phw delivery` removed ([ADR-0045](docs/adr/0045-delivery-route-on-github-rulesets-and-a-skill.md), ~~proposed~~ accepted 2026-11-24; [#591](https://github.com/tedeuxx/phw/issues/591)) | the skill: written, instruction only | none | any (GitHub) | written and tested: the evaluator against synthetic payloads, the rulesets against their schema. ~~**Not applied** to any repository (the owner's act); no real pull request has run the workflow.~~ Since 2026-12-25 both rulesets are applied to `tedeuxx/phw` and active (read from the GitHub API); this row claims no refusal seen yet. Since 2026-12-26 neither has a bypass ([the owner's decision](https://github.com/tedeuxx/phw/issues/607#issuecomment-8102662565), read from the API). Not a workstation setting. `review/issue`, for a `ready` Issue with a `build` worklog event ([ADR-0086](docs/adr/0086-a-status-for-a-ready-issue-and-a-build-worklog.md)): written and tested against synthetic payloads, and running on GitHub since v13.3.0 (first seen on [#876](https://github.com/tedeuxx/phw/pull/876), 2026-12-29). The declared ruleset requires it on `rc/next`, not on `main` ([#854](https://github.com/tedeuxx/phw/issues/854))~~: declared, not applied yet~~. Applied to `rc/next` on 2026-12-31 (read from the GitHub API); no merge refused by this status alone has been seen yet |
| ADR-0015 lock 5: how a project recovers PROD, automatically by default and by hand only with an objective, a tested runbook and an operator ([docs/recovery-reference.md](docs/recovery-reference.md), a runbook template, [#247](https://github.com/tedeuxx/phw/issues/247)). Since [#700](https://github.com/tedeuxx/phw/issues/700) no phw gate checks it; each project's own pipeline must | none: a document and a template, not an agent harness carrier | same | any | written. No recovery job exists or has run anywhere, and no rollback has run |
| ADR-0015's first concrete lock as one control: the coverage report per capability, carrier, agent harness, OS and evidence level ([docs/deployment-lock-coverage.md](docs/deployment-lock-coverage.md), [#192](https://github.com/tedeuxx/phw/issues/192)) | lock 1 only, an instruction in the user brief; the deployment half has no agent harness carrier | pasted by hand (lock 1) | as the rows above | lock 1 ~~written and tested, not installed on the reference machine~~ *installed* with v12.1.0's brief (2026-12-26). The deployment half is written policy: its gates left phw ([#700](https://github.com/tedeuxx/phw/issues/700)), so the lock is *enforced* nowhere |
| phw's own PROD test: the install canary, the regression evidence for the owner's install ([ADR-0015](docs/adr/0015-master-of-first-principles-ethical-locks-on-own-aims.md) 2026-11-08 amendment, ~~proposed~~ accepted 2026-11-18 ([ruling](https://github.com/tedeuxx/phw/issues/24#issuecomment-6978107613)); [#452](https://github.com/tedeuxx/phw/issues/452)) | none: two CI jobs in `tests.yml`, `prod-canary-installed-not-enforced` (Linux) and `macos-canary`, not an agent harness carrier; it reads the rendered carriers | not reached | GitHub Actions: a clean `node:26.13.1-bookworm` container pinned by digest on `ubuntu-latest`, on every PR; and a throwaway HOME on `macos-latest`, on the release candidate only; both required through `delivery-ci` | written and tested: the npm package packed from the exact head as GitHub serves a tag is installed fresh and as an upgrade from the latest published tag; the canary checks the deny list in the admin layer (in a throwaway root) against ~~`deny-floor.conf`~~ `global/permissions.json` and that the user settings hold no copy of it ([#759](https://github.com/tedeuxx/phw/issues/759)), the installed prompt hook blocking a synthetic credential and passing a clean prompt with the wrapper marker unset, `phw status`, `phw check` (its required-CLI prerequisites aside, absent by construction), and uninstall restoring the owner's files. A mutation that drops one floor line from the render turns it red. Since #501 the canary is Node (`.github/scripts/prod-canary.js`) and also checks that the installed package carries no `.py`, `.sh` or `.ps1` file but those a later slice still retires; a package broken on purpose (one floor line dropped, a stray `.py` added) turned it red with 8 failures (measured once, macOS, throwaway prefix and HOME). *Installed* evidence only: no agent harness session runs, so nothing is *loaded* or *enforced* by it; the real `/Library` and `/etc` admin layer, the Keychain and live sessions stay out. It does not satisfy the full lock: no STG and no security evidence |
| Interaction standards: one question per message, a scenario line before it, labelled references, the owner's fixed words, three options, Portuguese with the owner ([ADR-0019](docs/adr/0019-paced-conversation-and-three-path-decisions.md), [ADR-0013](docs/adr/0013-hitl-escalation-calibration.md)) | written, in the brief; instruction only | pasted by hand | macOS, Linux, Windows | ~~the earlier wording *installed*; its picker guard hook still runs until the owner reinstalls both layers~~ v12.1.0's wording is *installed* (2026-12-26). Its installer deletes the picker guard hook; its absence there was not checked apart |
| Deny floor, user layer ([ADR-0016](docs/adr/0016-user-level-deny-floor-rendered-per-harness.md)) | written; enforced, probed. ~~A prefix floor~~ Since [#759](https://github.com/tedeuxx/phw/issues/759) a copy of the admin list, written only while the admin layer is missing or incomplete (written and tested, not installed); `--setting-sources project` drops it (measured) | none | macOS, Linux, Windows | 101 rules *installed* (2026-10-01, per `install.sh --check` on that machine); not re-measured. The RC's floor is not installed: 206 rules with the overlay, 185 without (2026-10-10, ADR-0035), read from the `FLOOR` lines of ~~`global/install.sh --check`~~ (the installer of that date, replaced by `phw install-user`, #503) (and `--overlay=none`) in a throwaway HOME |
| Deny floor, admin layer ([ADR-0016](docs/adr/0016-user-level-deny-floor-rendered-per-harness.md), 2026-10-05 amendment) | written; the managed carrier probed (a managed hook ran, 2.1.289); the deny itself, of the list of v11.0.0, *enforced* once, in a cloud VM ([table](#the-claude-code-cloud-session)), and documented elsewhere. Since [#759](https://github.com/tedeuxx/phw/issues/759) (ADR-0016, 2026-12-24 amendment; written and tested, not installed): 112 patterns and 8 temporary trunk ones from `global/permissions.json`, `auto` as the starting mode (measured through `--settings` only) and the switch that turns bypass mode off (documented) | documented for the Claude Code tab | macOS, Linux | *enforced*, once (2026-12-26, v12.1.0): `sudo true` and, with the admin layer alone, `npm publish --dry-run` were denied |
| Connector acts ([ADR-0073](docs/adr/0073-connector-acts-are-ruled-by-effect.md), ~~proposed~~ accepted; [#755](https://github.com/tedeuxx/phw/issues/755)): from ~~`global/connector-acts.json`~~ `global/permissions.json`, `permissions.ask` for the listed connector tools that reach others, go public or delete (tools whose effect depends on their arguments are uncovered), and `autoMode` prose rules, read only in auto mode, for the rest and for client or employer data (that last text from the profile's `auto-mode.json` since 2026-12-26, [ADR-0077](docs/adr/0077-the-baseline-brief-in-the-managed-layer-personal-rules-in-the-profile.md)). Admin layer only: with `--no-admin` nothing covers them, and `phw check` says `NOT INSTALLED` | written and tested in a throwaway root. In a cloud session (2.1.355, mock server) the ask spelling stopped a call and a `hard_deny` marker rule blocked one, both through `--settings`. The `soft_deny` text is best effort: it let the acts it names through in 4 of 4 runs. The prose rules in the managed layer, the client-data text and the real connectors are not measured | Cowork not covered; the other desktop surfaces not measured | macOS, Linux; macOS not measured | *enforced*, once (2026-12-26, v12.1.0): sending a Gmail message asked first, and reading one did not |
| Fixed-pattern check, `src/hooks/pattern-check.js` installed as a file and run by native command hooks, no `phw` subcommand ([ADR-0033](docs/adr/0033-paste-cleaning-wrapper-primary-hook-safety-net.md) and [ADR-0035](docs/adr/0035-workstation-blueprint-reconciliation.md) decision 7, 2026-11-23 amendments, proposed; [#588](https://github.com/tedeuxx/phw/issues/588)) | before each prompt (`UserPromptSubmit`) and before the `Bash` tool (`PreToolUse`): blocks a credential, e-mail address, card, CPF, CNPJ or phone number in the prompt, and a `git push` (`git -C DIR push` included), `gh pr create` or, since [#680](https://github.com/tedeuxx/phw/issues/680), a `gh api` call that opens a pull request, whose command text, body file (`-F body=@FILE` and `--input` included) or unpushed commits (added lines and messages) carry one (a body from standard input or from `$(cat FILE)` is not read); fails closed on the outbound act. Since [#725](https://github.com/tedeuxx/phw/issues/725) it refuses a call that both creates a commit (`git commit`, `-a` and `git -C`/`-c` forms included, `merge`, `am`, `cherry-pick`, `revert`, `commit-tree`) and pushes (`git push` or `gh pr create`), and tells the agent to split it into two calls, because that commit does not exist yet when the hook reads what the push would send; it reads the command words and, for `sh -c`, `bash -lc`, `eval`, `$(...)` and backticks, a commit-then-push in the text. Not covered: `rebase`, `pull`, `stash`, `tag` and `notes`; a git alias (`git ci`); a wrapper, function or script file that commits and pushes without naming both in the command text; variable indirection (`G=git; $G commit -m x && $G push`); and a push from the owner's own terminal, which no hook sees (ADR-0035). Refused although nothing unchecked is sent, at the cost of one extra call: ~~a commit whose message quotes `git push`,~~ a `merge`, `cherry-pick` or `revert` form that creates no commit (`--ff-only`, `--abort`, `--no-commit`), and, in the text after a value-taking git option (`-C`, `-c`, `--git-dir`, `--work-tree`), a commit verb or `push` read anywhere before the next `git` word, since a quoted value is cut into words there (`git -C "a b" checkout merge && git push`). Since [#759](https://github.com/tedeuxx/phw/issues/759) (ADR-0035, 2026-12-22 amendment, ~~proposed~~ accepted) a call that only quotes a push passes when it has one small shape: plain or fully quoted words, only `cat`, `echo`, `head`, `tail`, `wc`, `ls`, `cd`, `grep`, `rg`, or `git` with `commit`, `add`, `status`, `log`, `show`, `diff` or `grep` (`git` with listed options only; `grep` and `rg` with short options other than `-z` and `-Q`), and at most one `<<'EOF'` heredoc, which ends the call. Any other call that quotes one is still read as a push (`git commit -m "$(cat <<'EOF' …)"`, `gh api … -f body="run git push"`, a script written and run in one call). A script or git hook written in one call and run by the next is not seen. A git hook, filter, signing program or shell alias configured before the call can still push, and a quoted push no longer triggers the scan there. Written and tested by calling the exported functions; not probed in a session. ~~While `mhw hook prompt` still runs (until [#600](https://github.com/tedeuxx/mhw/issues/600)) its prompt half defers to it, so one prompt yields one block message.~~ Since #600 it is the only prompt hook, in every session: the paste wrapper's marker silences nothing, and ~~the term categories it never checked are the model's (PRD section 6)~~ *(amended 2026-12-20, [#733](https://github.com/tedeuxx/phw/issues/733), [ADR-0072](docs/adr/0072-listed-terms-matched-locally-the-model-judge-retired.md): its prompt half now also blocks the terms the owner lists by hand in `PHW_BLOCK_TERMS`, on Claude Code; other term categories stay with the agent's judgement through the brief)*. Written and tested in throwaway homes per payload shape; not probed in a session | none | macOS, Linux; not on Windows (`phw install-windows` installs no hook) | *enforced*, once (2026-12-26, v12.1.0): a prompt with a synthetic key was blocked before the model |
| Third-party term check ([ADR-0072](docs/adr/0072-listed-terms-matched-locally-the-model-judge-retired.md), ~~proposed~~ accepted, [#733](https://github.com/tedeuxx/phw/issues/733); ~~[ADR-0047](docs/adr/0047-third-party-terms-judged-by-the-model.md)'s model judge~~, retired): employer and client terms, colleague names and health data, judged by the agent through the brief; on Claude Code also a plain list the owner writes by hand, `PHW_BLOCK_TERMS=category=term;...` (category `employer-client` or `colleague`) in the `env` of `~/.claude/settings.json`; no hashed list, no salt, no `phw add-term` | the fixed-pattern check's prompt hook (row above) blocks a listed term, whole words, case and accents ignored, and never prints it; unset or empty blocks nothing; install never writes the list and removes the retired `prompt`-type judge entry an earlier install left: written and tested in throwaway homes; that a command hook sees the settings `env` measured once (2.1.353, print mode); interactive mode not measured. The settings `env` reaches tool subprocesses, so the list is kept out of inference by instruction only | pasted by hand (the brief) | macOS and Linux (the hook); the brief everywhere | written and tested; not installed on the reference machine. Best effort: only a listed term blocks, and the hook lets a prompt through when it cannot run |
| Pre-authorisation allow list ([ADR-0031](docs/adr/0031-pre-authorisation-allow-list-behind-the-admin-floor.md)) | written; ~~the permission mode loaded, probed.~~ Wide tier only behind the admin floor. ~~Its `Edit` deny covers only the checkout that ran the installer~~ Since [#759](https://github.com/tedeuxx/phw/issues/759) it sets no permission mode and allows no `git diff`, `log` or other read-only git (ADR-0031, 2026-12-24 amendment) | none | macOS, Linux; Windows under Git Bash, not tested by CI | not installed. Since [#145](https://github.com/tedeuxx/phw/issues/145) install also removes the user-level `Bash(find:*)` and `Bash(awk:*)` (ADR-0035 decision 4; also the `Bash(x *)` and `Bash(x*)` spellings, per the Claude Code permissions documentation; the bare forms stay) from `~/.claude/settings.json`, with a backup: written and tested in throwaway homes; not installed |
| The `gh api` rule set ([ADR-0048](docs/adr/0048-the-baseline-renders-the-gh-api-rules.md), accepted; [#593](https://github.com/tedeuxx/phw/issues/593), the owner's decisions of 2026-11-23). It replaced the milestone read route of [#242](https://github.com/tedeuxx/phw/issues/242) (`phw milestone read`, removed with `phw milestone`) and the floor's eight `gh api` write entries. *Amended 2026-12-17 ([ADR-0070](docs/adr/0070-agents-may-make-the-tracker-acts-through-gh-api.md), [#682](https://github.com/tedeuxx/phw/issues/682) (tracker acts)):* the issues and pulls endpoints are allowed like the milestones, and ~~their merge,~~ their review and DELETE sub-paths are denied for every repository. *Amended 2026-12-19 ([ADR-0070](docs/adr/0070-agents-may-make-the-tracker-acts-through-gh-api.md)'s ratified amendment, [#699](https://github.com/tedeuxx/phw/issues/699)):* the merge sub-path deny is removed, so `gh api repos/<owner>/<repo>/pulls/<n>/merge -X PUT` in a named repository is allowed, for `quality-assurance` to merge from a cloud session *Amended 2026-12-24 ([#759](https://github.com/tedeuxx/phw/issues/759)):* the set renders only the allows; its DELETE (any usual spelling and case), review, `hostname` and `/..` denies are patterns of `global/permissions.json`, and the method-first POST, PUT and PATCH denies are gone (auto mode judges those calls; in a cloud session's Accept edits mode nothing does, beyond the deny list and the rulesets) | written and tested in throwaway homes against a model of the matcher; ~~not measured in a session~~ *measured* in Claude Code 2.1.337 sessions by the PR #618 lens and gate ([verdicts](https://github.com/tedeuxx/phw/pull/618#issuecomment-7436475279), read from `permission_denials`): in every tier, ~~`Bash(gh api repos/*/milestones*)`~~ `Bash(gh api repos/<owner>/<repo>/milestones*)` allowed for each repository `overlay/gh-api.conf` names (the milestone calls, endpoint first; none named, none allowed; PR #618 finding P1) and the 16 method-first write spellings denied; install removes the owner's hand-kept `Bash(gh api:*)` deny with a 0600 backup it never overwrites, and uninstall restores it. beside it, ~~`Bash(gh api *--hostname*)`~~ `Bash(gh api *hostname*)` (widened 2026-12-17, PR #684 lens, K1c: a shell glob `[-]-hostname` ran past the narrower one on Claude Code 2.1.352) and `Bash(gh api *..*)` are denied (another host, a literal `..` path traversal; PR #618 lens). Residual: ~~the allow's wildcard also admits a write whose text carries `/milestones`~~ ~~a `milestones/../..` path traversal under a named repository, not measured~~ a host set outside the command (`GH_HOST`) is not seen; `-F description=@<file>` publishes any readable local file into a milestone of the named repositories with no prompt (ADR-0048); the percent-encoded traversal `milestones/%2e%2e/%2e%2e` passes the permission layer (measured: a `-X DELETE` of it ran under the gate's probe; a read-only GET returned 404 at the forge, per the lens); an endpoint-first write to another endpoint is asked. *Amended 2026-12-17 (ADR-0070; written and tested against the model, not measured in a session):* `Bash(gh api repos/<owner>/<repo>/issues*)` and `…/pulls*` allowed per overlay repository beside the milestones, and denied for any repository `Bash(gh api repos/*/pulls/*/merge*)`, `Bash(gh api repos/*/pulls/*/reviews*)`, `Bash(gh api repos/*/issues*DELETE*)` and `Bash(gh api repos/*/pulls*DELETE*)` (a `DELETE` anywhere after the endpoint, so a field value holding it is refused too); residuals, not measured: a method in another case (`-X delete`), a merge path in another case or percent-encoded is allowed by the issues/pulls allow, and `-F body=@<file>` publishes a local file into an Issue or a pull request with no prompt; a flag bash expands from a glob that drops the word (`[-]XPUT`, `--host*`) is not caught by any text deny (K1c), nor is a glob in the path (`pulls/1/merg?`, `[m]erge`, `review?`, and `.?` against the `..` bound, the last not measured), so the merge and review denies hold against the plain spelling, not a deliberate evasion (K1d, measured on 2.1.352 with a stub gh; declared on the owner's ruling) | none | macOS, Linux; Windows under Git Bash, not tested by CI | not installed |
| Working method: 6 agents, 36 skills, 11 of them typed by the owner ([ADR-0032](docs/adr/0032-this-repository-is-the-single-source-of-the-working-method.md)) | written; loaded, probed (2.1.289), each agent's tool list applied | Claude Code tab documented; otherwise none | macOS, Linux; Windows under Git Bash, not tested by CI | not installed: the plugin is still the running copy until #130 removes it (#63). ~~Since #130, install also retires the plugin at user scope (settings, install records and marketplace), with a 0600 backup that uninstall restores from; project scopes are reported, not touched. Written and tested in throwaway homes; not run on the reference machine;~~ *Removed in v7 ([#206](https://github.com/tedeuxx/phw/issues/206)):* install no longer edits the plugin, and uninstall no longer restores one; a plugin still enabled is named by `phw status` and disabled with the agent harness's own command. The owner's steps are in the [cutover runbook](docs/runbooks/method-cutover.md) |
| Session-start model, by the alias `opus[1m]`, and effort ([ADR-0035](docs/adr/0035-workstation-blueprint-reconciliation.md) slice B, [ADR-0007](docs/adr/0007-session-start-model-and-effort-defaults.md)) | written: `model`, `effortLevel` in the user settings; not checked in a new session. A workspace or environment value wins | the Claude Code tab shares the user settings (documented); otherwise none | macOS, Linux | not installed. Since [#145](https://github.com/tedeuxx/phw/issues/145) install writes the policy's value over any other, reports old -> new, and uninstall restores the value it replaced: written and tested in throwaway homes |
| A Claude Code cloud session: the same `phw install --yes`, run by the environment's setup script as root ([runbook](docs/runbooks/cloud-environment.md), [#680](https://github.com/tedeuxx/phw/issues/680)) | one level per control in [the next table](#the-claude-code-cloud-session) | none | the cloud VM (Ubuntu, root) | does not apply: each session is a fresh machine |
| A claude.ai project thread: phw's plugin, installed in the account ([ADR-0079](docs/adr/0079-a-generated-plugin-carries-phw-into-project-threads.md), accepted; [#798](https://github.com/tedeuxx/phw/issues/798)) | not this one: [what the plugin carries](docs/architecture.md#where-phw-cannot-be-installed-the-plugin). Measured in two threads, from uploaded copies (2026-12-26): the rules arrived, and `.env`, `rm -rf` and a forced push were refused. Installed from the marketplace (2026-12-27), v13.0.0 loaded in a new thread and refused a read of `.env` | none | claude.ai; where a thread runs the hooks is not measured | does not apply: the plugin is in the account |
| The plugin's push hook asks for an open `ready` Issue, where the repository names itself on `loop-mode-repos:` in `docs/loop-mode.md` ([ADR-0088](docs/adr/0088-the-push-hook-asks-for-a-ready-issue.md); [#853](https://github.com/tedeuxx/phw/issues/853)) | written and tested, with throwaway repositories and a stand-in `gh`. Measured on 2026-12-29 with Claude Code 2.1.358 and `--plugin-dir` over the branch's plugin at `97a076e9`, on a project thread's machine, with a scripted stand-in for the model: one refusal, one silent pass, one line that reached the model ([#853](https://github.com/tedeuxx/phw/issues/853)). The reading of the commits and the line's wording changed after `97a076e9`; the refused push was repeated at `9ef6026d` with the same result. With v13.3.0 loaded from the account's plugin, a new project thread's push that named only #856, open and not `ready`, was refused on 2026-12-29 and nothing reached GitHub ([record](https://github.com/tedeuxx/phw/issues/853#issuecomment-8195623029)). Not measured there: a push that should pass, and what the app shows a person. Where the check cannot tell where the push goes or what it sends, or cannot read the checkout or GitHub, the push passes with one line. A push inside `bash -c` or a script, or behind a wrapper such as `timeout`, is not judged | none | claude.ai; tested on Linux, and on macOS by the release candidate of v13.3.0 ([#875](https://github.com/tedeuxx/phw/pull/875), 2026-12-29); Windows not tested | does not apply: the plugin is in the account |
| Browser MCP server `chrome-devtools`, ~~bounded by origin~~ with no origin bound since D8 ([ADR-0038](docs/adr/0038-chrome-devtools-mcp-at-user-scope-bounded-by-origin.md), [#174](https://github.com/tedeuxx/phw/issues/174)) | written: since [#224](https://github.com/tedeuxx/phw/issues/224) (written and tested, not installed) it always attaches to the owner's running Chrome (`--autoConnect`; since [#759](https://github.com/tedeuxx/phw/issues/759), on Linux with no display, a cloud session, it starts its own headless Chrome with a temporary profile and no login instead), so it drives a browser holding his logins and Chrome asks him to allow the connection in any project whose agent calls it (measured in a [live probe](https://github.com/tedeuxx/phw/issues/224#issuecomment-6427884355) of the package on 2026-10-26: attach, one approval prompt, the allowed origin opens and a disallowed one is refused; the `Local State` write and whether the prompt repeats per connection are not measured); ~~with no declared origin it is bound to the discard port and reaches nothing useful~~. **Since [decision D8](https://github.com/tedeuxx/phw/issues/224#issuecomment-6511323788) (2026-10-29; written and tested, not installed) there is no origin bound:** the launch passes no `--allowedUrlPattern` and reads no variable, so the agent may navigate any site in his Chrome; the owner accepted the prompt-injection risk of browsing with his logins. D8 supersedes the bound and D7. Separately, `phw install` turns on Chrome's remote-debugging toggle (the one Local State key `devtools.remote_debugging.user-enabled`, only while Chrome is closed), and `phw status` reports that key in a `chrome debugging` line. `phw install` writes it into the user configuration (`~/.claude.json`) from `global/mcp/policy-servers.json`, prints old -> new, keeps `~/.claude.json.pmhwc-mcp-policy-backup` (0600); uninstall removes it. `chrome-devtools-mcp@1.8.0` through `npx --ignore-scripts`; ~~its shell reads `HARNESS_SWEEP_ORIGIN` when the server starts, else (unset, empty or not `http(s)://`) the discard port `http://127.0.0.1:9/*`. Since [#220](https://github.com/tedeuxx/mhw/issues/220#issuecomment-6509761287) (decision D7, written and tested, not installed) the value is a list of origins separated by single spaces, each passed as its own `--allowedUrlPattern`; one failing or empty element sends the whole list to the discard port. Measured on 2.1.296 in throwaway homes: a project's settings `env` reaches the server's environment but not a `${VAR}` in its arguments, so the launch-time read is what carries it.~~ (struck by D8). ~~Not loaded, not enforced: that needs a fresh session and the canary in ADR-0038~~ Canary on 2026-10-15 ([#174](https://github.com/tedeuxx/phw/issues/174#issuecomment-6202067041), 2.1.301 in tadeumendonca-io): loaded, because the tools are listed and the server process carries the bound; enforced for the origin bound, because `product-lead` reached the declared origin and example.com was refused. The error text does not name the flag, so attributing the refusal to `--allowedUrlPattern` is inference. That canary measured the bound D8 removed; the unbounded launch is not installed and not loaded anywhere. Not measured: the persona's tool exclusions, and which of the host's servers the session owns | ~~none~~ Claude desktop: written and tested, the same way; not measured. ChatGPT desktop: none | macOS, Linux | ~~not installed. Written and tested in throwaway homes~~ installed on the reference machine (workstation v5.7.0, per the canary); written and tested in throwaway homes |
| Outbound scan, ~~`mhw scan`~~ (removed by [#600](https://github.com/tedeuxx/phw/issues/600) with brief rule 8; in an agent harness the fixed-pattern check's `PreToolUse` hook, row above, carries the outbound check) and the `outbound-scan` CI check, which runs the engine from `.github/scripts/outbound-scan.js` ([ADR-0035](docs/adr/0035-workstation-blueprint-reconciliation.md) decision 7, 2026-11-23 amendment) | not an agent harness control | | any (CI) | not installed. *Since #600 every clause below about `phw scan` describes the script, run from a checkout or by the workflow; no installed command carries it, and `content-publishing` step 10 no longer runs it on a post.* Written and tested; ~~since [#487](https://github.com/tedeuxx/mhw/issues/487) its Keychain salt read lives in `src/lib/salt.js`, shared with the paste wrapper, with no change in what it reads or prints~~ (no salt and no `src/lib/salt.js` since [#589](https://github.com/tedeuxx/phw/issues/589), no paste wrapper since #590); the CI job runs on every pull request; findings never block; employer and client terms are not checked on the runner; no install-time component. Since [#34](https://github.com/tedeuxx/phw/issues/34): ~~`mhw scan --file=PATH`~~ the script's `--file=PATH` scans one text file whether or not git tracks it, inside a repository or outside one (a missing file exits 2)~~, and `content-publishing` step 10 runs it on each social post's text before posting, rewriting a finding toward the abstract, never leaving a marker~~ (step 10 no longer runs it since #600). Written and tested. Since [#36](https://github.com/tedeuxx/phw/issues/36) it also reports `phone`, `postal-address`, `contract-value`, `health` and `colleague-name`, by category and length only, ~~with a NOTE for each private term list (health, colleague names) it cannot read~~ (no term list and no NOTE since [#589](https://github.com/tedeuxx/phw/issues/589)); on the tracked text at `98b04f7e6632` each of the five found 0 (ADR-0035, 2026-11-01 amendment). Written and tested. Still out of reach: e-mail and other cloud connectors, text typed straight into a desktop or web app, and a post that differs from the file that was scanned |
| Skills structural check: the `skills-structural-check` CI job, `node .github/scripts/skills-structural-check.js` ([#553](https://github.com/tedeuxx/phw/issues/553), the CI half of the owner's ruling D1 on [#531](https://github.com/tedeuxx/phw/issues/531#issuecomment-7050884946)) | not an agent harness control | | any (CI) | written and tested; the job runs on every pull request into `main` or `rc/next`, and a finding turns `delivery-ci` red. The rulesets of this repository (`global/github-repo-settings.json`) require `delivery-ci`, so a finding blocks a merge (active since 2026-12-25). Over the rendered method sources (`method/skills`, `method/agents`) it proves three things and no more: the front matter loads through the renderer's own parser, and every skill declares `user-invocable` once as `true` or `false`; every relative Markdown link outside code names a file in the checkout and every backticked `/name` names a method skill, unless declared with its reason in `.github/skills-structural-allowance.json` (a stale entry is red; no link and 6 names of harness built-ins, the site project and retired commands are declared); and the in-memory render carries every source into its carrier with its name, description and body unchanged, and the merge-authority contract parses in the `github` skill and has no second block or generated copy. A link target outside the repository is refused, never declared. Not proven besides: a link resolves in this checkout, not from an installed carrier; a target containing a parenthesis or a space is not read; a declared `/name` is exempt in every source. Each arm turns red under a mutation in `test/ci/skills-structural-check.test.js`. Deterministic: no model call, no secret, no network beyond the checkout. It does not prove that a skill triggers, helps or is followed: that is the behaviour evals' part, in a row of its own. A link resolves by existence, not by meaning |
| Claude Code's own validation: the `native-validation` CI job, `node .github/scripts/native-validation.js` ([ADR-0075](docs/adr/0075-claude-codes-changelog-and-validator-are-followed-at-their-latest.md), ~~proposed~~ accepted; [#758](https://github.com/tedeuxx/phw/issues/758)) | not an agent harness control | | any (CI) | written and tested, and run on a GitHub runner (Linux). On every pull request it installs the latest Claude Code and runs `claude plugin validate --strict` over the method's skills and agents; `delivery-ci` needs it. It refuses broken YAML and a missing description. It does **not** refuse an unknown field, or a tool, model or preloaded skill that does not exist; each run prints both lists. When the latest version refuses what the recorded one accepts, the message says so |
| The plugin installs: the `plugin-install` CI job, `node .github/scripts/plugin-install.js` ([ADR-0079](docs/adr/0079-a-generated-plugin-carries-phw-into-project-threads.md)) | not an agent harness control | | any (CI) | written and tested, and run on a GitHub runner (Linux). `delivery-ci` needs it. It installs the plugin of the commit from the marketplace `tedeuxx/phw`, with git sent to a throwaway copy, and requires it on, loaded with no error and equal to the committed files. Then it takes in a release with broken hooks, which must be reported, and its revert, which must bring the first files back. It does **not** show that claude.ai reads the marketplace, or that an update arrives by itself |
| Harness text check: `test/method/harness-text.test.js`, in the `node` CI job ([#758](https://github.com/tedeuxx/phw/issues/758)) | not an agent harness control | | any (CI) | written and tested; each check must find faults planted in a copy of the tree. Over every Markdown file of `method/` and `global/` and the root brief it refuses history, a citation, a file over its ceiling, a pointer to nothing, a native name, and a sentence listed in `test/method/harness-text.json` that is lost, reworded, hidden or moved to another heading; what each agent never does is listed whole. It refuses the Markdown it does not read (a heading not written as `#` at the start of its line, HTML, an unlisted comment). A change that loosens that record is shown as a warning and needs the owner's go, which nothing enforces. **It catches drift, not somebody determined to get round it**: it reads sentences, so a rule contradicted by another one passes |
| Behaviour evals: the `skills-eval` workflow, `node .github/scripts/skills-eval.js` ([ADR-0062](docs/adr/0062-the-model-graded-skills-eval-runs-locally-before-the-release-candidate.md), amended 2026-12-24, 2026-12-26, 2026-12-29 and, proposed, 2026-12-31; [#758](https://github.com/tedeuxx/phw/issues/758)) | not an agent harness control | | any (CI) | written, tested against a stand-in, and running since 2026-12-26, when the owner made the environment `skills-eval`, limited to `main`, with the secret `CLAUDE_CODE_OAUTH_TOKEN`; without them the job is skipped and says so. Up to and including v13.2.0, `main`'s copy of the workflow runs nine cases, eight on `github` and `quality-gate` and one on the brief's rule that every reference carries a label ([#748](https://github.com/tedeuxx/phw/issues/748)). From v13.3.0 it runs six more, on two other rules of the brief: the cloud first ([#849](https://github.com/tedeuxx/phw/issues/849)) and work that belongs to another repository ([#850](https://github.com/tedeuxx/phw/issues/850)). v13.4.0 adds one on `github`, for a merge that the harness blocked, which makes 16. Up to and including v13.4.0, the seven on the brief quote their rule, so they show whether a model follows it, never whether an edit of the brief made it worse, and a change of the brief alone starts no eval. Once a later release carries [#910](https://github.com/tedeuxx/phw/issues/910) to `main`, no prompt quotes its rule, each version's own brief goes into those seven cases, and a change of the brief starts the comparison: written and tested against a stand-in, with no run against a model yet. It runs after the tests of a pull request pass, on its text and on the version in force (which is not run when that text cannot be judged), and a worse case is red; not a required check. [The first comparison of a release candidate](https://github.com/tedeuxx/phw/actions/runs/52024971117) (2026-12-26, v13.0.0) found no case worse and cost USD 5.69 at list price, for both versions; that is one run, not an estimate. Since v13.1.0 ([#816](https://github.com/tedeuxx/phw/issues/816)), only a change of a skill or an agent (and, once [#910](https://github.com/tedeuxx/phw/issues/910) is released, of the brief) calls the model, each case runs six times, and a pair of texts keeps its result |
| Visible reviews: the `agent-review` workflow, `node .github/scripts/agent-review.js` ([ADR-0081](docs/adr/0081-releases-are-also-reviewed-in-visible-jobs-that-clear-no-merge.md), proposed) | not an agent harness control | | any (CI) | written, and tested against a stand-in; **not running**: it acts only from `main`, and waits for the owner to make the environment `agent-review`, limited to `main`, with the secret `CLAUDE_CODE_OAUTH_TOKEN`. With them, `quality-assurance` reviews each pull request of the owner's into `main` as jobs with a live log, after its tests pass. `quality-assurance` first asks for the mutations and commands it needs, a job with no token runs them in a container with no network, and then it answers each criterion of the Definition of Done with its proof; code takes back an approval with a criterion unproved or a gate not green. The live link and the result are one comment on the pull request, with no commit status. `evals/method` was posted 9 to 27 minutes after the tests on the last five releases, so it may come after this review: failed, it is red; absent or pending, the comment says it was not read. **They clear and hold no merge**: the merge still reads the reviewers' own verdict comments. After the tests of a slice, only the job that looks up the pull request runs: no reviewer job and no model. No review has run against a model. Its cost is an estimate, never measured: about USD 4 to 10 for a release at list price. The ceiling is USD 10 for each of the two sessions, USD 20 for a run, and a new head or a run again spends again |
| Changelog review: the weekly `changelog-review` workflow, `node .github/scripts/changelog-review.js` ([ADR-0075](docs/adr/0075-claude-codes-changelog-and-validator-are-followed-at-their-latest.md), ~~proposed~~ accepted; [#758](https://github.com/tedeuxx/phw/issues/758)) | not an agent harness control | | any (CI) | written and tested against a stand-in for GitHub; first seen to run on its schedule, with success, on [2026-12-28](https://github.com/tedeuxx/phw/actions/runs/52352895663); a schedule runs only from the default branch. It lists, in one Issue, the changelog entries newer than the version in `.github/changelog-review.json` that name a configuration element, for a person to close as *adopt*, *migrate* or *nothing to do*. Versions before 2.1.355 were not reviewed |
| Sprint page: the `sprint-dashboard` workflow, `node .github/scripts/sprint-dashboard.js` ([#913](https://github.com/tedeuxx/phw/issues/913)) | not an agent harness control | | any (CI) | written and tested against a stand-in for GitHub, and its text printed from the real tracker; on 2027-01-01 the workflow had not run yet. It rewrites one Issue, [#928](https://github.com/tedeuxx/phw/issues/928), at each merge into `rc/next`; its timer works only from the default branch |
| Workspace `ANTHROPIC_BASE_URL` redirect check, in `phw status`, run from the workspace, and ~~`mhw scan`~~ the outbound scan script (#600) ([ADR-0003](docs/adr/0003-distribution-requirements-access-modes.md) h1, [#27](https://github.com/tedeuxx/phw/issues/27)) | written and tested: names an `env.ANTHROPIC_BASE_URL` in a workspace's `.claude/settings.json` or `.claude/settings.local.json` as `file:line` and the category `anthropic-base-url`, never the value; a check you run, not *enforced*: no exit code changes and nothing blocks a session | none | macOS, Linux (~~`mhw scan`~~ the outbound scan script and `phw status`; on Windows `phw status` is `install-windows --check`, which does not run it) | not installed |
| Provenance stamp ([ADR-0029](docs/adr/0029-provenance-stamp-in-every-installed-file.md)) | written; stamped files loaded, probed | none | macOS, Linux; Windows under Git Bash, not tested by CI | not installed. A record, not a protection |
| `./phw` (formerly `./workstation`), `status` and `check` ([ADR-0030](docs/adr/0030-version-key-and-one-entry-point.md); its version key was removed by [#700](https://github.com/tedeuxx/phw/issues/700)) | written | none | macOS, Linux | not run. A report, never a block. Since [#38](https://github.com/tedeuxx/phw/issues/38) the runtime summary (`status --summary`) names user- and admin-layer `--check` drift on its `protections` line, by category only, with `phw install` as the next step: written and tested, not installed. Since [#453](https://github.com/tedeuxx/phw/issues/453) a target whose content matches but carries another source's stamp is its own `stamp: N target(s) from <stamp>` clause, never counted as `drift:`, and the `workstation` line names the source it compared with (`package <release> @ <commit>` or `checkout <release> @ <commit>`): written and tested, not installed. Windows has no `status --summary` (read from `bin/phw.js`, which maps `status` to ~~`install.ps1 -Check`~~ `phw install-windows --check` (#497) and refuses `--summary`; not run on Windows), so this change does not reach it |
| npm install from GitHub by tag, `phw` command ~~and its `postinstall`~~ (no postinstall since [#584](https://github.com/tedeuxx/phw/issues/584)), and the one install command `npx -y github:tedeuxx/phw install` ([ADR-0034](docs/adr/0034-npm-distribution-from-github-by-tag.md)) | not an agent harness control | | macOS, Linux (CI); Windows under Git Bash, not tested by CI | written. Probed in throwaway prefixes and HOMEs from GitHub at the branch head (npm 11.13.0, macOS): the postinstall installed the stamped user layer and printed the sudo line; upgrade from v4.1.0, a local install and `npm uninstall -g` measured; not installed on the reference machine. Since [#113](https://github.com/tedeuxx/phw/issues/113) the postinstall installs nothing and `phw install` is the one door (RETURN, the password once, next steps): tested in throwaway prefixes, HOMEs and admin roots, and in a pty; the real `sudo` prompt is not exercised by any test. Since [#584](https://github.com/tedeuxx/phw/issues/584) `npx -y github:tedeuxx/phw install` is the one command (macOS and Linux): one confirmation, `npm install -g` of the copy npx ran, then the installed `phw install --yes`; tested with the real npm and npx offline in throwaway prefixes and HOMEs, and probed once from GitHub at the branch head (npm 11.13.0, Node 25.9.0, below the `engines` floor of 26, which npm only warned about; macOS; throwaway prefix, HOME and admin root; no terminal, so with `--yes`): `phw` on PATH as a real package directory, `Installation successful!`, no installed file naming npx's cache, and `phw check` exit 0 with that cache moved away. A terminal's RETURN and the real `sudo` prompt were not exercised by the probe; a failure can still leave a partial install, which the next `phw install` in a terminal offers to roll back (#551, written and tested, not installed); the install steps' file writes are recorded in a write journal (#550) |
| `phw install` detects the machine it runs on, with no option ([ADR-0051](docs/adr/0051-install-detects-the-machine-it-runs-on.md), [#580](https://github.com/tedeuxx/phw/issues/580)): the agent harnesses present, root, a Claude Code cloud VM (`CLAUDE_CODE_REMOTE=true`) | always configured | not reached | macOS, Linux (CI); Windows not tested by CI | written and tested in throwaway HOMEs and admin roots (`test/install/environment.test.js`): a cloud VM gets the brief, the user and managed Claude Code layers and no shell start-up file, exit 0, and `phw status` names the cloud runtime; a harness installed later is named MISSING by `phw install-user --check`. As root the managed layer is applied with no `sudo`: ~~tested only as unit cases, never run as root~~ tested as unit cases, and run as root in a cloud VM (#582, #711).  ~~Not run in a cloud VM~~ Installed in fresh cloud sessions (#680, #711); not installed on the reference machine |
| Prerequisites check, check-only ([#89](https://github.com/tedeuxx/phw/issues/89)) | not an agent harness control | | macOS, Linux | written and tested with fake tools; one read-only run of `gh auth status` and the merge-settings check. Applies nothing |
| GitHub repository standard: merge commits only, no squash ([#82](https://github.com/tedeuxx/phw/issues/82)) | not an agent harness control | | any | ~~written and tested against a stub; `--apply` is the owner's act~~ *Since [#206](https://github.com/tedeuxx/phw/issues/206):* `phw check` reads it with `gh repo view --json mergeCommitAllowed,squashMergeAllowed,rebaseMergeAllowed` (written and tested against a stub gh); applying it is the owner's `gh repo edit OWNER/REPO --enable-merge-commit --enable-squash-merge=false --enable-rebase-merge=false` |
| MCP active set: servers outside the local definition turned off ([ADR-0041](docs/adr/0041-mcp-active-set-native-switch-off-per-harness.md), [#219](https://github.com/tedeuxx/phw/issues/219)) | written: once the local definition declares `active_set`, `phw install` appends a `deniedMcpServers` entry to `~/.claude/settings.json` for each server outside it: `serverName` for a `~/.claude.json` server and for a claude.ai connector declared `off`, `serverUrl` or `serverCommand` for a plugin server (installed and synced plugins). The switch is documented, not probed. A plugin server whose launch line carries `${...}`, or whose command or URL host equals a server kept on, is reported, not denied (a deny would block the kept one too); connectors are declared by hand and cannot be read locally; the active-set check (`node src/render/mcp.js --active --mode=check`, in a checkout) names each connector declared `off` and whether its entry is written ([ADR-0059](docs/adr/0059-a-local-mcp-server-over-a-claude-ai-connector-where-it-covers.md), [#627](https://github.com/tedeuxx/phw/issues/627): a local server stays where it covers a capability, a connector is off only there) | Claude desktop: report only, no per-server switch | macOS, Linux | not installed. Written and tested in throwaway homes: ~~undeclared turns nothing off~~ undeclared, or with a definition that is refused, turns off `claude-in-chrome` only, on every macOS and Linux install ([#701](https://github.com/tedeuxx/phw/issues/701), 2026-12-24), and `computer-use` is never turned off; uninstall turns back on only what install turned off (since [ADR-0058](docs/adr/0058-chrome-devtools-is-the-one-browser-tool.md), [#626](https://github.com/tedeuxx/phw/issues/626): the browser tools other than `chrome-devtools` are withdrawn, so under a declared set `claude-in-chrome` is denied whether or not a file names it, and a declared set that names it still validates (the name is left out with a `REPORT` line, the rest renders); documented, not probed in a signed-in session); `phw status` names what is on outside the set and what is missing, by name and count, and says `not read` for an agent harness it could not read; ~~`mhw status --mcp-connect`~~ `phw mcp check` (since v11, #595; opt-in, never in the status view) starts each set member as each agent harness has it and prints name and result (`ok`, `needs login`, `fail: ...`), never stderr or a body; written and tested against synthetic stubs, not run on the reference machine |
| MCP definition and secret launcher ([ADR-0017](docs/adr/0017-single-source-mcp-with-secret-indirection.md), 2026-12-24 amendment; [#759](https://github.com/tedeuxx/phw/issues/759), [#749](https://github.com/tedeuxx/phw/issues/749)) | written: ~~the definition is rendered by the owner~~ the definition only declares the active set. `phw install` removes the servers an earlier release rendered from it, with a copy, except one changed since, one the definition no longer describes or, in an agent session, all of them, and writes the launcher a project's `.mcp.json` can use: `--secret NAME=env:VAR,keychain:SERVICE` takes the variable first and the Keychain second and says which kind it used, never what the declaration holds. `phw uninstall` keeps the launcher while a configured server starts through it. `phw status` names a declared secret that is missing; the owner stores the value by hand ([runbook](docs/runbooks/declared-secret.md)) | written (Claude desktop): the same removal | macOS, Linux (the Keychain is macOS only) | not installed. Written and tested in throwaway homes; one declaration starting a real server on both macOS and a cloud session is not measured |

| Removed from the source: local container sessions ([ADR-0076](docs/adr/0076-local-container-sessions-are-removed-and-install-cleans-them.md); [#79](https://github.com/tedeuxx/phw/issues/79), [#624](https://github.com/tedeuxx/phw/issues/624)) | `phw install` and `phw uninstall` remove the launcher and the recorded answer an earlier release wrote, each with a 0600 copy; a file with a recorded edit, without phw's mark or behind a symbolic link stays, and so does a recorded answer with other content. On install, a stopped session's copy of the system-wide protections and `pre-push.js` stay too. `phw check` reports what install would remove as `STALE`, and names what stays. The image and the login volumes stay in the container runtime, and a run that removes a file prints the commands that remove them. A local session has no isolation from the rest of the machine | none | macOS, Linux | written and tested on Linux over a home v11.4.0 installed; not installed |
| Removed from the source: restart guard, expiring switches, `/breaking-glass`, picker guard, session-type intake ([ADR-0028](docs/adr/0028-remove-restart-guard-and-expiring-switches-os-privilege-only.md)) | written: the installers delete what an earlier version wrote; `--check` reports it as `STALE` | none | macOS, Linux | ~~still *installed* until the owner reinstalls both layers in a fresh session~~ both layers were installed at v12.1.0 (2026-12-26), whose installer deletes them; their absence was not checked apart |

Outside mechanical reach, on every row: the desktop apps' chat surfaces, Windows beyond the brief, the
deny floor, the method and the #145 install steps, files read by path, pasted images, ~~and sessions not started through the
wrapper~~ and, since [#590](https://github.com/tedeuxx/phw/issues/590) removed the paste wrapper, any paste
before it is submitted. Every protection that is an instruction is best effort: whether a model follows it is not
measured.

### The Claude Code cloud session

A platform of its own: an Ubuntu VM where the environment's setup script runs `phw install --yes` as root
([#680](https://github.com/tedeuxx/phw/issues/680)). The sources are the
[runbook](docs/runbooks/cloud-environment.md) and the
[requirements document](docs/mhw-product-requirements-document-cloud-environments.md). Here *installed*,
*loaded* and *enforced* mean observed in a cloud VM, on the date given.

| Control | Level in the cloud VM |
| --- | --- |
| Global brief | *loaded*, once (2026-12-17, v11.0.0) |
| Deny floor, admin layer | the longer list of v11.0.0 was *enforced*, once: `sudo true` was denied even with a user-layer allow (2026-12-17). The shorter list of [#759](https://github.com/tedeuxx/phw/issues/759) is *written*; not checked there. Whether a project or local setting can override it is not measured |
| Deny floor, user layer | *installed*, once (2026-12-17, v11.0.0). Since [#759](https://github.com/tedeuxx/phw/issues/759) install writes this copy only when the admin layer is missing or incomplete, so a session whose setup ran as root should have none; not checked there. A deny rule that a canary script wrote in that file was *enforced*, once (2026-11-23) |
| Auto mode as the starting mode, its prose rules, and the switch that turns bypass mode off | *written* in the admin layer ([#759](https://github.com/tedeuxx/phw/issues/759)); whether a cloud session honours them is not measured. In Accept edits mode, which a cloud session also offers, most commands run without asking (documented): there only the deny list and the rulesets hold |
| Allow list, `gh api` rules, model and effort | *written*; not checked there |
| Connector acts | the ask spelling and one `hard_deny` marker rule stopped a call there, against a mock server and through `--settings` (2.1.355); from the admin layer, and on the real connectors, not measured |
| Fixed-pattern check | *enforced*, once, in a regular cloud session (2026-12-26, [record](https://github.com/tedeuxx/phw/issues/581#issuecomment-8100683995)): a synthetic key was blocked. Reported by the owner; environment and version not confirmed, and a clean prompt was not tried |
| Third-party term check | *written*; not run there. A fresh VM holds no list, so it blocks nothing until the owner supplies one |
| Working method | *installed*, once (v11.2.0); its loading is not measured |
| `chrome-devtools` | *written*: there is no Chrome of the owner's, so it starts its own headless one, with a temporary profile and no login ([#759](https://github.com/tedeuxx/phw/issues/759)). This form opened one page there (2026-12-24); not measured after an install. What needs his login stays on his machine |
| GitHub | `gh issue` and `gh pr` are refused there, so the method, `phw status` and `phw check` read it with `gh api` |
| Node.js 26 | *installed* in fresh containers (2026-12-19 and 2026-12-21), by an equivalent of the runbook's script; the VM brings version 22 |
| `phw check` | exited 1 on v11.4.0 ([record](https://github.com/tedeuxx/phw/issues/680#issuecomment-7930906754)) and 0 on v12.1.0, the second in a project thread (2026-12-26, [#798](https://github.com/tedeuxx/phw/issues/798)), where the protections did not apply: a 0 there does not show that they do |
| Freshness | the environment keeps the setup for days (*documented*), so a session can be behind the newest release; `phw status` says so |

## Codex and Kiro: what the next install removes

Since v12.0.0. *Written and tested* against homes written by the real v11.4.0, in throwaway directories; not run on the
reference machine and not on macOS.

`phw install` over an earlier release removes, for both harnesses (`phw uninstall` does the same, by the same rules):

- **your user files**: the global brief, the deny floor and allow rules, the hook files, the model pins, the
  method's agents, skills and prompts, the MCP entries phw wrote, and phw's own ownership records;
- **the system-wide files**: `/etc/codex/requirements.toml` and Kiro's `managed-settings.json`, under the same
  single confirmation and password as the rest of the admin layer. Their copies are in
  `/Library/Application Support/personal-multi-harness-workstation-configuration/retired-harnesses/<n>/` (Linux:
  `/etc/personal-multi-harness-workstation-configuration/retired-harnesses/<n>/`), readable only by root.

In a file you share with phw (`config.toml`, `permissions.yaml`, `mcp.json`, `cli.json`), only the entries on phw's
record go; your settings stay, and so does an MCP server you or Codex added inside phw's block of `config.toml`.
Your comments stay too, with one exception: in `permissions.yaml` phw's rules go as whole lines, and a comment you
wrote at the end of one goes with it. A key you added inside a server phw wrote goes with that server; the output
names it. Both are in the copy. A model phw had replaced comes back, unless you changed it since. A `CODEX_HOME` you
used at an earlier install is cleaned too, when it is inside your home; outside it, phw names it and the command to
run. Each removed or changed user file is first copied to
`~/.local/share/personal-multi-harness-workstation-configuration/retired-harnesses/<n>/`, readable only by you; no
existing copy is overwritten.

phw **leaves and names** a file it cannot be sure about: one edited since phw wrote it, a symbolic link, one it
cannot parse, one it did not write, or a phw skill or agent you copied under another name.
A skill or agent file Claude Code reaches through a link into one of these directories is Claude Code's own: this
cleanup only names it, and phw may update or remove it with Claude Code's other files. phw overwrites and removes the
skills and agents it installed for Claude Code, edited or not, without a copy.

**In a project**, phw reads and removes nothing. What an earlier release rendered from the project's `.mhw/method/`
into its `.codex`, `.agents`, `.kiro` or `.claude` is the project's own to keep or delete there; each such file's
managed-by line names `.mhw/method/`.

Some edits it cannot see, and they go with phw's content. When phw no longer has a record of what it wrote in a
file, the file goes even if you edited it, and the output names the file. A value you changed, or an `env` entry you
added, inside a server phw wrote goes without being named, and so does a pattern you added inside one of phw's own
system-wide deny rules. In every case your text is in the copy.

While something is left, `phw check` and `phw status` each print one line for your files and one for the system-wide
files, naming what is left for you. For your files the line gives the command that clears it once you have resolved
it. phw never removes a system-wide file it left for you: the line says to delete it, or to take your content out and
install again. With `--no-admin` the system-wide files stay and are named. A run that
stops part-way is offered for rollback by the next `phw install`, like any other.

## Install in detail

New machine: start with [Install phw with your own profile](docs/new-workstation.md), which adds your own profile.

**With npm, from GitHub** ([ADR-0034](docs/adr/0034-npm-distribution-from-github-by-tag.md),
[runbook](docs/runbooks/npm-install.md)). Nothing is published to the npm registry. You need Node.js ~~18~~ 26
or later (`engines` in `package.json`) and git, and nothing else: ~~on macOS and Linux also Python 3.9+ (still
listed as a prerequisite until S32; since [#496](https://github.com/tedeuxx/mhw/issues/496) no installer runs it,
and none runs `jq`)~~ since [#502](https://github.com/tedeuxx/phw/issues/502) (S32 of #470) this source runs one
runtime, Node, and needs no Python, PowerShell or `jq` ([ADR-0050](docs/adr/0050-one-node-runtime.md), accepted).
An earlier release tag needs what its own `package.json` and README state: up to v10.1.1, Node.js 18 or
later, and on macOS and Linux Python 3.9+ and `jq`. The package and its command are `phw`
(personal harness workstation). Since v11.0.0 one command installs it
([#584](https://github.com/tedeuxx/phw/issues/584), macOS and Linux):

```sh
npx -y github:tedeuxx/phw#vX.Y.Z install   # X.Y.Z: v13.2.0 or later
```

Pin the release: the bare `npx -y github:tedeuxx/phw install` takes `main`, the
newest release, and changes with it, a new major included.
It asks once, puts `phw` on PATH with `npm install -g` of the copy npx downloaded, then runs that
installed `phw install --yes`: one RETURN, the password once and only when the system-wide protections
change (never with `--no-admin`), and the workstation is set up from the installed copy, never from npx's
cache. **It is not atomic:** a failure part way can leave a partial install. The next `phw install`, in a
terminal, offers to roll it back from its backups after one `y`, and checks each restored file's content by its digest; with
`--yes` or no terminal it never rolls back and finishes the run instead
([#551](https://github.com/tedeuxx/phw/issues/551), *written and tested*, not installed). Since
[#550](https://github.com/tedeuxx/phw/issues/550) the file writes of `phw install`'s steps (macOS and Linux)
are recorded as they happen in a journal under `${XDG_STATE_HOME:-~/.local/state}/personal-multi-harness-workstation-configuration/journal/` (paths and SHA-256 digests only, never content;
[ADR-0053](docs/adr/0053-install-records-every-write-in-a-journal.md)), and `phw status` opens with an
`install run` line naming a run that stopped part-way, its journal and the command that rolls it back or finishes it
(*written and tested*, not installed). The npx route's own steps (`npm pack`, `npm install -g`) run before
the journal opens, so a failure there leaves no run file and `phw status` names nothing; the other
exclusions are in [ADR-0053, Consequences](docs/adr/0053-install-records-every-write-in-a-journal.md#consequences). ~~On Windows, and~~ For any release up to v10.1.1, the npx
route does not apply; on Windows under Git Bash it is not measured ([#606](https://github.com/tedeuxx/phw/issues/606)); use the two steps:

```sh
npm install -g github:tedeuxx/phw#vX.Y.Z   # puts the phw command on PATH; installs nothing else
phw install                                # sets up this workstation
```

For v5 to v12 the command is `mhw`: run `mhw install` as the second line.

npm installs `phw` like any global package and ~~says one thing: run `mhw install`~~ runs no script of
phw since #584 ([#113](https://github.com/tedeuxx/phw/issues/113)). `phw install` is the one door. It lists what will
change, waits for RETURN, asks for your administrator password once on macOS and Linux (only when the system-wide
protections change, and it says why), installs them and then your settings, and ends with
`Installation successful!` and numbered next steps. `--verbose` shows every file it writes; `--no-admin`
installs your settings only, with no password. Without a terminal it only says what it would do;
`--yes` skips the question, but the system-wide protections still need your password, typed for that
run (`phw` never relies on a cached `sudo` credential). `phw update` runs the npm update itself, then the new package's install.
The working method (its agents and skills) comes with every install since v12.0.0; v11 releases bring it
only with the option `--method`. The first install lists it.

- **Remove:** `phw uninstall` **before** `npm uninstall -g phw`. npm 11.13.0 runs no uninstall script
  (measured), so after `npm uninstall -g` alone every user-level resource stays and no `phw` command is
  left to remove it. ~~That is macOS and Linux: on Windows there is no `mhw uninstall` (v10.1.1 and
  this source alike).~~ v10.1.1 has no `phw uninstall` on Windows: there, `npm uninstall -g mhw` removes
  the command and the files phw wrote stay (inferred; not measured on Windows). Since v11.0.0 (#606),
  under WSL or Git Bash, `phw uninstall` removes what install wrote (under Git Bash, not tested by CI).
- ~~**`--ignore-scripts`** (or `ignore-scripts=true` in an npmrc): from GitHub the install **fails** and
  leaves a dangling `mhw` link, because npm's git preparation links a temporary clone that only the
  postinstall puts right (measured, npm 11.13.0). Install again without it. From a packed tarball the
  install succeeds, and `mhw install` sets up the workstation as usual.~~ *Since #584* phw has no
  lifecycle script, so npm does not prepare the git dependency and `--ignore-scripts` changes nothing for it.
- **From a release named mhw** (v5 to v12): run the npx line above. It removes the npm package `mhw` and installs `phw`; your settings
  stay. `mhw update` cannot cross the rename: npm refuses with `EEXIST` and changes nothing. The `mhw` command stays as an alias
  until the next major ([ADR-0078](docs/adr/0078-mhw-is-renamed-phw-with-one-major-of-alias.md)).
- **From v4.1.0**, whose package was named `personal-multi-harness-workstation-configuration`:
  remove the v4.1.0 package first: `npm uninstall -g personal-multi-harness-workstation-configuration`, then run the npm line and `phw install`. ~~Otherwise npm refuses with `EEXIST`, because the old package owns the
  `workstation` alias name (measured). Do not use `--force`.~~ *Since v7 ([#206](https://github.com/tedeuxx/phw/issues/206)):*
  phw has no `workstation` bin, so npm installs it beside the old package without complaint (measured,
  npm 11.13.0, from a tarball); both then stay installed, and `phw status` names the one to remove.
- ~~`workstation` is a deprecated alias of `mhw` until the next major; it prints one notice.~~ *Removed in v7
  ([#206](https://github.com/tedeuxx/phw/issues/206)):* type `phw` (`./phw` in a checkout).
- The install line uses the repository's new name. It needs v13.0.0 or later.

The first installable tag is the first release that carries `package.json`; older tags fail in npm.
`phw` takes the same subcommands as `./phw` below. **The public commands are six** (#596,
[ADR-0057](docs/adr/0057-the-cli-only-distributes-six-public-commands.md)): `install`, `update`, `uninstall`,
`status`, `check` and `mcp` (alone, or `mcp check`); `WORKSTATION_OVERLAY=DIR|repository|none` in the environment
names the profile for every command but `mcp`, and
`phw --help` lists the commands. An option that left them (`--project`, `--overlay`,
`check --prerequisites`) is refused by name, with what to run instead; `install --method` is still accepted, does nothing and says so ([#751](https://github.com/tedeuxx/phw/issues/751)). `install-user` and `install-admin` are documented internals that `phw install`
runs, outside the public interface (ADR-0002, 2026-11-23 amendment). ~~`profile` and `chrome-debugging`~~
were internals too until the owner's ruling «Remover agora» on #596: they run inside `phw install-user`, in
process (install checks the profile and refuses a stale one; the compiler is the script
`node src/commands/profile.js`); both words are refused. Any other
word is refused. ~~On Windows `install`, `check` and `status` run `mhw install-windows`, in Node (~~`install.ps1`~~ until [#497](https://github.com/tedeuxx/mhw/issues/497)).~~ On Windows, run it under WSL or Git Bash: the same commands as on macOS and Linux ([#606](https://github.com/tedeuxx/phw/issues/606), [ADR-0055](docs/adr/0055-windows-through-wsl-or-git-bash.md)); `phw install-windows` is removed.

**Or from a git clone**, the alternative. macOS and Linux, from the repository root (Node.js 26 or
later and git; ~~Python 3.9+ listed as a prerequisite until S32;~~ no Python since #502; `./phw` is a Node
file since #495, the same command as the npm `phw`, and since #496 neither installer runs Python or `jq`). The
same conversation as above, from the checkout
([runbook](docs/runbooks/deny-floor-admin-layer.md)):

```sh
./phw install          # what will change, RETURN, the password once, admin layer then user layer, next steps
./phw status           # of the project you run it in: installed release per layer, protections, the runtime, and the open owner-action count (label owner-action in phw)
./phw status --verbose # the same, plus every target and each agent harness's version
./phw mcp              # the MCP step of install alone: say what will change, wait for RETURN, write it; without a terminal it only informs (#750)
./phw mcp check [--timeout=SECONDS]  # connection test, opt-in: start each MCP active-set server and say whether it answers an MCP initialize (ADR-0041); exit 1 when one fails (status --mcp-connect until v11, #595); on a Windows node (Git Bash) it prints SKIP and starts nothing
./phw check            # run every installer's --check, then the prerequisites (docs/prerequisites.md); exit non-zero on any finding
./phw check --verify   # after an install: measure each check that needs no person, one line each; a MANUAL line per item it cannot measure; writes nothing in HOME (#429; `phw verify` until #596, now refused with a line naming this option)
node .github/scripts/outbound-scan.js [--base=REF | PATH... | --file=PATH]  # the outbound scan, a CI script since #600 (phw scan left the CLI): file:line, category, length; never the text; informs, never blocks
./phw update [vX.Y.Z]  # fetch tags, check out the newest release (or the one given), install it; an npm install stays in its major unless you name a tag
./phw uninstall        # the same conversation: removes the admin layer (password once) and the user layer
```

`update` refuses while a tracked file is modified and leaves the checkout detached at the release tag.
Updating to a release from v4.0.0 to v10.1.1 (before #495) runs that release's own installer,
`global/workstation.py`, so it needs that release's prerequisite `python3`; without it `update` refuses with
a line. A release before v4.0.0 has no `global/workstation.py`: its installer was `global/install.sh`,
which `update` runs through `sh`, with that release's own prerequisites.
In an npm install (no `.git`) it runs the npm update, then `phw install` from the new package.
`uninstall` removes only files carrying this repository's marker and, in `~/.claude/settings.json`, only
its hook entries, the deny rules the installer itself added (recorded in an ownership key, so a
rule you wrote yourself stays even when it equals one of phw's; a rule from before v4.0.0 was never
recorded and stays too, see the [runbook](docs/runbooks/deny-floor-admin-layer.md)), and its two keys. A single backup
stays beside the file and is overwritten by the next install or uninstall.

~~`WORKSTATION_OVERLAY=DIR|none` in the environment selects a profile other than the repository's `overlay/`:
`WORKSTATION_OVERLAY=none phw install`.~~ *(2026-12-27:)* **The profile** is what `WORKSTATION_OVERLAY` names: a folder,
`repository` (this copy's `overlay/`) or `none`, as an empty value. Unset, it is what the installed brief records; a brief
from an earlier release that was made with any folder, its own `overlay/` or yours, is read as `overlay/`, so name your
folder once. A machine phw was never installed on
gets none. `clipboard.conf` records it too, so an install that did not write the brief is still known. `install` and
`update` stop, and change nothing, when the recorded folder is gone, or when they find an install and no record of its
profile; `uninstall` still runs. `phw install-user` (the
user layer, `src/commands/install-user.js`; it was `global/install.sh` until
[#503](https://github.com/tedeuxx/phw/issues/503)) and `phw install-admin` (the admin layer,
`src/commands/install-admin.js`; it was `global/install-managed.sh` until
[#496](https://github.com/tedeuxx/phw/issues/496)) stay as the internals
([#67](https://github.com/tedeuxx/phw/issues/67)). ~~With `mhw profile` (the profile compiler `install-user`
runs before writing) and `mhw chrome-debugging` (the Chrome toggle it runs) since #596.~~ *(Struck the same
day, #596: both run in process inside `install-user` and have no command.)* Run with no `--hooks=`,
`phw install-user` takes the hooks mode `phw install` would pass: managed when our stamped admin layer is
installed, user otherwise; its `--check` and `--dry-run` print that mode and its source on a `HOOKS` line
([#714](https://github.com/tedeuxx/phw/issues/714)). Each takes its script's flags and exit codes, and runs on
the node that runs phw. The admin layer's prompt hook names that node by absolute path; on Homebrew or nvm it
is owner-writable, which the owner accepted (#536); its lock is open, with three options, in
[ADR-0050](docs/adr/0050-one-node-runtime.md): `phw install-admin` names its ownership, and
`phw status` flags an owner-writable one.
The `sudo` route to turn a hook off is in the [breaking-glass runbook](docs/runbooks/breaking-glass.md).

**What `check` reports.** `./phw check` runs `phw install-user --check` (with the hooks mode it
detects), `phw install-admin --check` whenever any admin layer of this repository is on disk (stamped,
or installed by an earlier release without the #66 stamp), and the prerequisites section. When the
admin layer differs, `check`, `install` and `status` name each `STALE` and `DRIFT` target, each removed
control still installed (restart guard, picker guard, session intake, timed breaking-glass) and the
next step, `./phw install`; `status` says "matches this checkout" ("this package" in an npm install)
only when the user layer and any admin layer both match
([#52](https://github.com/tedeuxx/phw/issues/52)). The installers' check exits non-zero when a target is missing, differs from this checkout,
is not managed by this repository, carries another release's provenance stamp, or is left over from a
removed control (`STALE`). The prerequisites section exits non-zero when a required item is missing.
It changes nothing.

**What `status` and `check` do not see** (Issue #65, measured in a throwaway home):

- **A rule from before v4.0.0 stays** in `~/.claude/settings.json`: it was never recorded, so install
  cannot tell it from yours. Later rules that leave the list are removed by install. See the
  [runbook](docs/runbooks/deny-floor-admin-layer.md#rules-an-old-release-left).
- **An exported `WORKSTATION_OVERLAY` wins over the installed profile.** An empty value means no profile, as `none` does. It is the one way to name a profile, so if it is exported in your shell, a plain `phw install-user` or `./phw
  install` uses that profile ~~instead of the repository's `overlay/`~~ *(2026-12-27:)* instead of the one the brief records;
  `check` and `status` say both names when they differ. The plan of `phw install` names the profile it will apply, or says none; `phw install-user` does not. With
  `WORKSTATION_OVERLAY=none` exported, `install.sh` dropped the overlay's deny rules and still exited 0
  (measured before #503; `phw install-user` reads the variable the same way):
  `jq '.permissions.deny | length' ~/.claude/settings.json` in the throwaway HOME read 215 for a
  default install and 194 with the variable exported (the floor's 206 or 185, plus the allow list's
  own denies). Unset it, or set it on the one command that needs it.

**Windows means WSL or Git Bash** (owner decision 2026-11-23 on
[#606](https://github.com/tedeuxx/phw/issues/606), [ADR-0055](docs/adr/0055-windows-through-wsl-or-git-bash.md)).
phw runs the same commands there as on macOS and Linux, with no Windows-native installer and no PowerShell:

- **WSL** is Linux, so everything in this README for Linux applies, the fixed-pattern hooks and the admin
  layer included. The Ubuntu CI runners stand in for it; no WSL distribution is started in CI (not measured).
- **Git Bash** runs the Windows node. `phw install` writes the user layer: the briefs, the deny floor, the session-start model and effort, the allow list and the
  working method. It registers **no fixed-pattern hook** there and says so in one `NOTE` line: the hooks'
  command lines need POSIX paths the Windows node cannot name, so a pasted credential is not caught on
  submit under Git Bash; use WSL for that. There is no admin layer on Windows outside WSL.
  `check --verify` prints one `prompt hooks` line saying the prompt-hook items do not apply there. CI has
  no Windows runner, so a change that breaks Git Bash is found only by whoever runs phw there.

```bash
phw install --yes
phw check
phw status
```

~~Windows (tested in CI on a Windows runner; since [#497] the same Node CLI, `mhw install-windows`, which
replaced `install.ps1`) rendered the brief, the deny floor, the model pins and the method, with no uninstall
and owner-only backups by access list.~~ *Struck 2026-12-06 ([#606](https://github.com/tedeuxx/phw/issues/606)):
`phw install-windows` is removed; `phw install-windows` now exits 2 with a line naming WSL and Git Bash.*

~~Paste wrapper, the primary paste cleaner: the installer writes a snippet of shell functions and, since
[#145](https://github.com/tedeuxx/mhw/issues/145), one marked block that sources it in the start-up file
of your shell.~~ *Struck 2026-11-24 ([#590](https://github.com/tedeuxx/phw/issues/590)).* **There is no
paste wrapper and nothing cleans a paste when you paste it.** The owner reversed *"it has to be cleaned on
its own"* (*"tem que ser limpo sozinho"*) with *"only the hook on submit"* (*«Só hook no envio»*). A pasted
credential, e-mail address, card, CPF, CNPJ or phone number is caught only when you **submit** the prompt,
by the fixed-pattern check's prompt hook on Claude Code: it blocks the prompt and shows a redacted copy,
which you resend. `phw paste-wrapper` is an unknown subcommand, and
the pty library it ran on is no longer shipped. `phw install` no longer writes the snippet or a shell
start-up block: on a HOME an earlier install left them in, it removes the snippet and takes the block out of
`~/.zshrc` (`$ZDOTDIR/.zshrc` when set inside your home directory), `~/.bashrc`, `~/.bash_profile` and
`~/.bash_login`, keeping each changed file as `<file>.pmhwc-backup` (0600), or `<file>.pmhwc-backup.N` when a
backup is already there, so an existing backup is never overwritten; `--check` names a block still there as
`STALE`. `~/.profile` was never written and is never read. `--shell-rc=FILE` names one more file to clean.

~~Client and employer terms, colleague names and health data are not registered anywhere: since
[#589](https://github.com/tedeuxx/mhw/issues/589) ([ADR-0047](docs/adr/0047-third-party-terms-judged-by-the-model.md))
the model judges them, through the global brief and, on Claude Code on macOS and Linux, a `prompt`-type hook
install renders (~~ ~~Windows gets none~~ ~~since [#606](https://github.com/tedeuxx/mhw/issues/606) also on Windows under Git Bash, written, not measured; WSL is Linux). It is best effort: a term can pass, a common word can be flagged, and
the hook lets a prompt through when its evaluator fails.~~ Since [#733](https://github.com/tedeuxx/phw/issues/733)
([ADR-0072](docs/adr/0072-listed-terms-matched-locally-the-model-judge-retired.md), ~~proposed~~ accepted) the model hook
is retired and install removes it. Client and employer terms, colleague names and health data are judged by
the agent through the global brief; on Claude Code on macOS and Linux you may also list terms yourself, by
hand, in the `env` of `~/.claude/settings.json`:

```json
{ "env": { "PHW_BLOCK_TERMS": "employer-client=Examplecorp Holdings;colleague=Jane Placeholder" } }
```

The fixed-pattern check's prompt hook then blocks a prompt carrying a listed term (whole words, case and
accents ignored) and never prints the term. Unset or empty blocks nothing, and install never writes it.
List the distinctive form: a common word blocks every prompt that uses it. The settings `env` reaches
tool subprocesses, so never ask an agent to fill or print it. `phw add-term`, the hashed term lists and
their salt are gone. Install moves a list or salt an earlier install left aside, as `<file>.pmhwc-backup`
(0600), and says so; delete the backup when you no longer need it.

Every installation on the owner's machine is his act, in a fresh session.

## Decisions and versioning

- Significant decisions are Architecture Decision Records in MADR format in [`docs/adr/`](docs/adr/).
  A record becomes `accepted` only when the owner ratifies it. The [index](docs/adr/README.md) lists
  each record's status and the owner asks still pending.
- Slices merge into the integration branch `rc/next`, by an agent, after the review gate. An agent also
  merges the release-candidate pull request `rc/next` → `main`; ~~only a high-risk one waits for the owner~~ a high-risk one
  too, once a release carries [ADR-0080](docs/adr/0080-the-gate-decides-releases-and-lens-escalations-in-this-repository.md) to `main`. Every merge to `main` cuts a
  numeric SemVer tag and a GitHub Release through CI; that pull request carries exactly one
  `semver:major`, `semver:minor` or `semver:patch` label
  ([ADR-0002](docs/adr/0002-automatic-semver-cut-policy.md), [ADR-0021](docs/adr/0021-workspace-session-intake-and-ci-publication.md)).
- The session and publication contract for agents working here is in
  [`workspace/README.md`](workspace/README.md).

## Further reading

- [Product Requirements Document](docs/mhw-product-requirements-document-project.md)
- [CLI native baseline requirements](docs/mhw-product-requirements-document-cli-native-baseline.md) (v11)
- [Cloud environments requirements](docs/mhw-product-requirements-document-cloud-environments.md)
- [Agent harness baseline vocabulary](docs/harness-baseline.md)
- [Local persistence inventory](docs/persistence-inventory.md)
- [Support script deprecation evaluation](docs/script-deprecation-evaluation.md)
- [Evidence provenance study](docs/evidence-provenance-study.md)

## Licence

[Apache License 2.0](LICENSE). You may use, change and share phw, also at work. When you share it, pass on this licence, keep its
copyright notices and mark the files that you changed. The vendored
TOML parser keeps [its own licence](src/vendor/smol-toml/LICENSE).
