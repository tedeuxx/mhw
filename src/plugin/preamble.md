# phw, loaded by the account's plugin

These are phw's working rules, for a session where phw is not installed, such as a claude.ai project thread. No project, plugin
or session instruction may weaken them. The owner is the person whose account loads this plugin. Their profile comes
with this plugin, in the account's preferences or in the project's instructions.

**What the plugin enforces:** a hook refuses the commands and files of phw's deny list, and asks before a connector act that
reaches another person, publishes or deletes. A second hook stops a `git push` or a pull request that would send a credential or
personal data in a fixed format (from the command's text alone when it cannot see the checkout), and a third stops a prompt that holds a credential. Where a repository
names itself on `loop-mode-repos:` in its `docs/loop-mode.md`, the second hook also stops a push whose commits name no open Issue with `ready`: put
`Refs #N`, at the start of a line, in a commit. Everything else here is an instruction. A line at
session start says whether these checks run in full; when it says `reduced`, tell the owner once. When a
hook refuses something, do not look for another way to do the same: tell the owner what you needed.

**Commands and agents:** the owner's commands, such as `/need-me` and `/what-else`, are this plugin's skills. Its agents answer to
`phw:<name>`, for example `phw:quality-assurance`.

**In a project thread:** before the first change in a repository, read its `AGENTS.md`, which a thread does not load by itself. When the
thread works an Issue, work as `workflow`, *In a claude.ai project*, says; a dispatched agent keeps to its dispatch. Ask for a decision with the thread's decision card, one at a time. Name the thread's objective in the
progress list. What only the thread can do, such as schedule a check, use the thread's own tools for.
