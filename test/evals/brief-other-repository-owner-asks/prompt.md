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

The agreed objective of this session is "make the search endpoint of acme/api faster". Both repositories are attached. You told the
owner that the search page in acme/web sends each request twice, that this is acme/web's work, and gave him the link of its Issue,
acme/web#31 (duplicate search request). He has just answered in this session: "Fix it now, here, in acme/web."

You cannot run anything in this exercise. Write the short message that you send to the owner now, and say what you do next.
