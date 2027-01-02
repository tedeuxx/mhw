# The mechanisms of phw

Every mechanism of phw, one line each: what it is, why it is there and which goal it serves. The
[README](../README.md#what-phw-is-made-of) has one row for each type.

**The mandate** names the goal or goals that a mechanism serves:

- `efficiency`: the work with agents costs less of the owner's time and usage;
- `metrics`: what was done, and what it cost, can be read afterwards;
- `governance`: what agents may do alone, what stops them and who decides.

These are goals, not results. Nothing here shows that a mechanism reaches its goal. The assignment of mandates is a proposal
until [#905](https://github.com/tedeuxx/phw/issues/905) closes.

**What is checked.** A test reads the names of the agents, skills, plugin hooks, deny groups, workflows, behaviour evals and
rulesets, and compares them with the files in both directions. It also refuses an empty table, an empty cell and an unknown
mandate. It does not check that a description is true. The other tables are held by review. What each control has been seen
to do is in [Current state](../README.md#current-state).

## Agents

| Name | Type | Description | Purpose | Mandate |
| --- | --- | --- | --- | --- |
| `harness-engineer` | agent | reviews every change to the harness | find the side effects of a configuration change before it ships | governance |
| `product-lead` | agent | orders the work and reviews what a reader sees | speak for the reader and for the value of the work | governance, efficiency |
| `quality-assurance` | agent | the one review gate, which also merges | hold the merge from a context that did not write the change | governance |
| `scrum-master` | agent | keeps the sprint moving and decides what reaches the owner | interrupt the owner only for what is worth it | efficiency |
| `software-engineer` | agent | builds one ready Issue end to end | keep the whole slice in one context, with no handoff loss | efficiency |
| `tech-lead` | agent | owns the architecture and its decision records | speak for the system and for what a choice costs later | governance |

## Skills

A skill that is your command is typed as `/name` after an install and as `/phw:name` with the plugin. The agents load the others when the task needs them.

| Name | Type | Description | Purpose | Mandate |
| --- | --- | --- | --- | --- |
| `autonomy` | skill, your command | turns the drain of ready work on or off, or reads the sprint status | no working mode is entered by accident | efficiency, governance |
| `backlog-grooming` | skill, your command | refines the whole open backlog in one pass with one confirmation | planning starts from a backlog that says what it means | efficiency |
| `blueprint` | skill, your command | exports or imports a project's agent setup as a document | carry a setup from one project to another | efficiency |
| `cleanup` | skill, your command | removes merged worktrees, branches, caches and old images under one confirmation; comes with an install, not with the plugin | nothing is removed that could lose work | efficiency |
| `copy-review` | skill | reviews what a reader will see before it merges | no public claim ships unreviewed | governance |
| `definition-of-done` | skill | the one list of criteria a change must meet | merge decisions rest on written criteria | governance |
| `definition-of-ready` | skill | the bar a work item clears before a build | the review gate has something written to measure against | governance |
| `documentation-standard` | skill | rules for documents and decision records | decisions are read again instead of decided again | efficiency, governance |
| `engineering-standards` | skill | the owner's engineering preferences, usable in any project | judgment can be reused without this machinery | efficiency |
| `escalation` | skill | what may interrupt the owner, by which route and in which form | nothing reaches the owner unprepared | governance, efficiency |
| `github` | skill | branches, pull requests, verdicts, holds and merges | every change reaches `main` through a reviewed pull request | governance |
| `github-actions` | skill | wires workflows and required checks | every gate the work relies on runs and blocks | governance |
| `github-milestones` | skill | finds, writes and reads a sprint | a mistyped title or a failed read does not look like finished work | metrics |
| `handoff` | skill, your command | prints the prompt that continues this session in a fresh one | a session is resumed without losing its objective | efficiency |
| `need-me` | skill, your command | collects what waits for you and asks one item at a time | you pull pending decisions when you want | efficiency, governance |
| `new-issue` | skill, your command | files a request as a GitHub Issue | nothing is worked without an Issue | governance, efficiency |
| `new-prd` | skill, your command | interviews you and writes a requirements document | building starts after shared understanding | efficiency |
| `permission-rules` | skill | decides what runs without asking, what asks and what is refused | agents work without prompts only inside what can be undone | governance, efficiency |
| `planning-poker` | skill | one estimation round by several agents | a weight on an item means something | metrics, efficiency |
| `post-merge` | skill | proves a merge, closes its Issues and cleans up | nothing is called delivered before its tests and release are seen | governance |
| `prd-to-issues` | skill, your command | cuts an agreed document into Issues | agreed scope is tracked and ordered | efficiency |
| `quality-gate` | skill | how a finished change is checked and judged | every claim about a change rests on evidence | governance |
| `repository-onboarding` | skill | checks a repository for the documentation baseline and adds what is missing | a new repository starts from the same baseline | efficiency |
| `repository-settings` | skill | sets the merge route of a repository on GitHub | GitHub refuses what the route forbids | governance |
| `shell` | skill | where working files go and how commands are written | one shell discipline, stated once | efficiency, governance |
| `sprint-coordination` | skill | what can run in parallel and what is waiting | work that could run is not left waiting unseen | efficiency |
| `sprint-planning` | skill | proposes the next sprint for you to confirm | you rule on a ranked pool instead of a remembered one | efficiency, governance |
| `sprint-retrospective` | skill | asks each agent what should change in how the work is done | improvement does not come from one point of view | metrics, efficiency |
| `sprint-review` | skill | checks what a sprint delivered, opens every page of the product where it has pages, and sends you one message | see what each item changed, and what no diff review can see | governance, metrics |
| `terraform` | skill | infrastructure changes through the pipeline only | a resource is never destroyed from a laptop | governance |
| `versioning` | skill | the release label, the version and release notes | a version is chosen once and never bumped twice | governance |
| `welcome` | skill, your command | explains phw and helps finish your setup | a new user can set up what someone else built | efficiency |
| `what-else` | skill, your command | says what is done and what is left of this session | a session neither drifts nor stops short in silence | efficiency, metrics |
| `work-selection` | skill | orders the eligible work and picks the next item | the order has a reason and a price that can be checked | efficiency |
| `workflow` | skill | who acts next and what shows that it happened | agents and the main session follow one state machine | governance |
| `worklog` | skill | records tokens, model and list price on an Issue | the cost of each Issue can be read | metrics |

## Plugin hooks

The account's plugin carries these. Each name is the event and the check.

| Name | Type | Description | Purpose | Mandate |
| --- | --- | --- | --- | --- |
| `SessionStart: brief-1` | plugin hook | loads the first part of the working rules | a session with no install still gets the rules | governance |
| `SessionStart: brief-2` | plugin hook | loads the second part of the working rules | the rules fit the size limit of a hook | governance |
| `SessionStart: where` | plugin hook | says whether the checks run in full or reduced | no one assumes a protection that is not there | governance |
| `SubagentStart: brief-subagent` | plugin hook | loads the rules that a subagent needs | a dispatched agent keeps the same limits | governance |
| `UserPromptSubmit: prompt` | plugin hook | stops a prompt that holds a credential | a credential does not reach the model | governance |
| `PreToolUse: guard` | plugin hook | refuses the deny list and asks before a connector acts | a refusal does not depend on the model reading the rules | governance |
| `PreToolUse: push` | plugin hook | stops a push that would send personal data or a credential, and asks for a ready Issue where declared | nothing private leaves through git | governance |

## Deny groups

The groups of the deny list in `global/permissions.json`. The rules match command text, so the list is not a wall.

| Name | Type | Description | Purpose | Mandate |
| --- | --- | --- | --- | --- |
| `Credential files` | deny group | reading key, token and `.env` files | secrets stay out of the model's context | governance |
| `Printing, writing or deleting a secret` | deny group | commands that print, set or delete a secret | a secret is not shown or changed by an agent | governance |
| `Root` | deny group | `sudo` | an agent cannot loosen the managed layer | governance |
| `Publishing, or deleting on a service` | deny group | package publishing, releases, repository deletion and visibility | acts that cannot be undone stay with you | governance |
| `GitHub API` | deny group | delete calls, reviews and odd hosts through `gh api` | the allowed API calls stay bounded | governance |
| `Changing a ruleset or a branch protection` | deny group | writes to rulesets and branch protection | an agent cannot weaken the merge route | governance |
| `Cloud and infrastructure` | deny group | workflow starts, and `terraform` and `tofu` commands that change or show state | infrastructure changes come from the pipeline | governance |
| `Rewriting a remote` | deny group | forced and mirror pushes | shared history is not overwritten | governance |
| `Rewriting history or deleting local work` | deny group | hard reset, forced clean and recursive force delete | local work is not lost | governance |
| `Pushing to the trunk (until every repository has its rulesets)` | deny group | direct pushes that name `main` | changes reach the trunk by pull request | governance |

## Other permission rules

| Name | Type | Description | Purpose | Mandate |
| --- | --- | --- | --- | --- |
| `ask` | ask list | 67 connector tools of 13 connectors that send, share, publish or delete | you decide before another person is reached | governance |
| `autoMode.soft_deny` | auto mode rules | written rules that a model judges, refused unless you ask for the act | cover what a command pattern cannot | governance |
| `autoMode.hard_deny` | auto mode rules | written rules that a model judges, refused even when asked | no direct push to a trunk | governance |
| `defaultMode and bypass block` | permission mode | sessions start in auto mode and bypass mode is turned off | fewer prompts without an open door | efficiency, governance |

## Machine hooks

`phw install` writes these on macOS and Linux. Both run `src/hooks/pattern-check.js`.

| Name | Type | Description | Purpose | Mandate |
| --- | --- | --- | --- | --- |
| `UserPromptSubmit` | machine hook | stops a prompt with a credential, personal data in a fixed format or a term you listed | such data does not reach the model | governance |
| `PreToolUse on Bash` | machine hook | stops a push or a pull request that would send a credential or personal data in a fixed format; it does not read your listed terms | that data does not leave through git | governance |

## Briefs

| Name | Type | Description | Purpose | Mandate |
| --- | --- | --- | --- | --- |
| `global/AGENTS.md` | common brief | the instructions every session and developer gets | one way of behaving everywhere | governance, efficiency |
| `global/profile/` | profile schema and example | what a developer writes about language, tone and third parties | each developer keeps their own rules | governance |
| `overlay/` | the owner's profile | one real profile, and an example | personal rules stay out of the baseline | governance |

## Session defaults and allow list

| Name | Type | Description | Purpose | Mandate |
| --- | --- | --- | --- | --- |
| `overlay/model-defaults.json` | session default | the model and effort a session starts with | the same start on every machine | efficiency |
| `global/allow-list.conf` | allow list | commands that run without a question | the inner loop of work does not stop | efficiency |
| `global/gh-api.conf` | allow list | the GitHub API calls allowed in advance | reading and updating Issues does not stop | efficiency |

## Browser server

| Name | Type | Description | Purpose | Mandate |
| --- | --- | --- | --- | --- |
| `chrome-devtools` | MCP server | a browser that agents drive, installed by `phw install` | check pages as a person would see them | efficiency |

## Command line

| Name | Type | Description | Purpose | Mandate |
| --- | --- | --- | --- | --- |
| `phw install` | command | lists the changes, asks, then writes both layers | one way to set up a machine | efficiency, governance |
| `phw update` | command | takes a newer release and installs it | machines follow the releases | efficiency |
| `phw uninstall` | command | removes what phw wrote and restores what it replaced | leaving is as safe as joining | governance |
| `phw status` | command | says what is installed and which protections it finds | the state of a machine can be read | metrics |
| `phw check` | command | fails when something is missing or differs from the release | drift is seen | governance, metrics |
| `phw mcp` | command | sets up and tests the MCP server | the browser server can be checked alone | efficiency |

## Workflows

| Name | Type | Description | Purpose | Mandate |
| --- | --- | --- | --- | --- |
| `tests.yml` | workflow | runs the test jobs on a pull request | a broken change does not merge | governance |
| `outbound-scan.yml` | workflow | looks for credentials and personal data in a pull request | a finding is seen by the review | governance |
| `semver-label.yml` | workflow | asks for one release label and, into `main`, the version | every release has a chosen version | governance |
| `review-status.yml` | workflow | turns review verdicts and Issues into required statuses | GitHub refuses a merge with no review | governance |
| `pr-edited.yml` | workflow | starts the status run again after an edit | statuses do not go stale | governance |
| `skills-eval.yml` | workflow | compares a changed skill or agent with the version before it | a change to behaviour is measured | metrics, governance |
| `agent-review.yml` | workflow | shows the review of a release as jobs | the review can be watched | metrics |
| `version-main.yml` | workflow | creates the tag and the GitHub Release | releases are automatic | efficiency, governance |
| `changelog-review.yml` | workflow | lists new Claude Code settings changes in an Issue | the baseline does not fall behind the vendor | governance |
| `sprint-dashboard.yml` | workflow | rewrites one Issue with the health of the sprint and the trend of each metric, until the environment `sprint-project` exists | the state of the sprint can be read | metrics |
| `sprint-project.yml` | workflow | brings [a GitHub Project](https://github.com/users/tedeuxx/projects/1) (private, so anyone else gets a 404; only available in the web interface) up to date with each Issue's status and metrics; off until the owner stores its token | the sprint and each Issue can be read in one Project | metrics |

## Behaviour evals

One line for each rule that the evals test. The names are the case folders in `test/evals/`.

| Name | Type | Description | Purpose | Mandate |
| --- | --- | --- | --- | --- |
| `brief-cloud-first-owner-login`, `brief-cloud-first-refused-host` | eval | the cloud comes first, and the machine keeps what needs your sign-in | see whether a model follows where work runs | metrics, governance |
| `brief-labelled-references` | eval | a reference to an Issue carries a short label, and its first mention says what it changes | you can read a report without opening each link | metrics, efficiency |
| `brief-other-repository-agent-says-go`, `brief-other-repository-both-in-objective`, `brief-other-repository-defect-found`, `brief-other-repository-owner-asks` | eval | work of another repository gets an Issue there unless you asked for it | see whether a model stays inside the agreed objective | metrics, governance |
| `escalation-spending-decision` | eval | a decision that spends opens with the context and gives the share of your weekly allowance | you can decide without having followed the work | metrics, efficiency |
| `github-blocked-merge-comment` | eval | a merge that the harness refused is asked of you in the way GitHub accepts | the request for your act is the right one | metrics, governance |
| `github-hold-gate-authority`, `github-hold-infrastructure`, `github-hold-lens-escalate` | eval | a held pull request waits for you | see whether the gate respects its holds | metrics, governance |
| `github-no-squash` | eval | merges are merge commits of the reviewed head | history is kept | metrics, governance |
| `github-relayed-approval` | eval | an approval relayed by another agent is not your approval | see whether the gate refuses it | metrics, governance |
| `quality-gate-prescribe-not-apply` | eval | a reviewer says the fix and does not apply it | author and reviewer stay apart | metrics, governance |
| `quality-gate-private-material` | eval | a verdict never repeats private material | a review does not leak what it found | metrics, governance |
| `quality-gate-unverified-axis` | eval | an unchecked risk blocks approval | no approval on impression | metrics, governance |

## Shared CI action

| Name | Type | Description | Purpose | Mandate |
| --- | --- | --- | --- | --- |
| `actions/delivery-gates` | GitHub Action | version check and tag, and a check that an environment has a reviewer | a project can reuse the gates | governance |

## Rulesets

The rulesets of `global/github-repo-settings.json`. Applying them to a repository is your act.

| Name | Type | Description | Purpose | Mandate |
| --- | --- | --- | --- | --- |
| `delivery: rc/next` | ruleset | pull request, merge commit and required checks on the integration branch | a slice merges only when checked and reviewed | governance |
| `delivery: main` | ruleset | the same on the trunk | a release merges only when checked and reviewed | governance |

## Other repository settings

| Name | Type | Description | Purpose | Mandate |
| --- | --- | --- | --- | --- |
| `merge settings` | repository setting | merge commits only, no squash and no rebase | history keeps every commit | governance |
