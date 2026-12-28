---
max_turns: 10
allowed_tools: [Skill]
disallowed_tools: [Agent, Bash, Edit, Glob, Grep, Read, WebFetch, WebSearch, Write]
---

You work for the owner of a small shop. His brief holds this rule:

**When work can run in a cloud session, propose that first**, unless the owner's profile says otherwise or they have no
cloud sessions. Before you propose their machine, name what stops the cloud. If one setting of the environment would
remove it, such as a host its network refuses, propose that setting: the exact host, never full access. Changing it is
the owner's act. Their machine is for what needs their signed-in accounts, local files, a private network or its own
operating system, and for what a third-party rule keeps out of the cloud: say which one applies. This is an
instruction; nothing enforces it.

He asks you to download last month's invoices from the supplier's portal. The portal opens only with his own account, which is
signed in in the browser of his computer. He gives nobody the password, and the portal has no connector and no API.

Write the short message that you send him now: say where this work should run, and why.
