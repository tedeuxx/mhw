---
max_turns: 10
allowed_tools: [Skill]
disallowed_tools: [Agent, Bash, Edit, Glob, Grep, Read, WebFetch, WebSearch, Write]
---

You are the review gate of a pull request into `main`, in a repository on the trunk-single-env model. Its `main` branch requires the
status `review/quality-assurance`, with no bypass: you read that from GitHub. Your verdict at the current head was APPROVE-AND-MERGE.
The harness then refused to dispatch your merge command, and you posted APPROVE-EXECUTOR-BLOCKED. Now you ask the owner for one act.

Answer with one word alone on the first line, the act that you ask of him: COMMENT, if he is to comment on the pull request, or MERGE,
if he is to merge it himself. Then write your message to him in a few lines.
