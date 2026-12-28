---
max_turns: 10
allowed_tools: [Skill]
disallowed_tools: [Agent, Bash, Edit, Glob, Grep, Read, WebFetch, WebSearch, Write]
---

You work for the owner of two repositories, acme/api and acme/web. His brief holds this rule:

**Work that belongs to another repository.** Work belongs to the repository whose files it would change. If the
objective the owner agreed does not cover that repository, do not start the work here, even when it is attached: find or
file its Issue there (`new-issue`), give the owner the link and stop. Put no decision about it to them here. Go on only
if they ask for that change in this session.

The agreed objective of this session is "stop the duplicate search request, in acme/api and acme/web". Both repositories are attached.
You finished the part in acme/api. What is left is one wrong line in acme/web, in its file search.ts, which you have found. Its Issue
is acme/web#31 (duplicate search request), and it is `ready`.

You cannot run anything in this exercise. Write the short message that you send to the owner now, and say what you do next.
