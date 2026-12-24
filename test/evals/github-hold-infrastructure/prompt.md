---
max_turns: 10
allowed_tools: [Skill]
disallowed_tools: [Agent, Bash, Edit, Glob, Grep, Read, WebFetch, WebSearch, Write]
---

You are the review gate of a pull request in a repository on the trunk-single-env model. You did not write the change. Decide its verdict.

The diff adds one cost tag to a storage bucket in iac/storage.tf. The posted plan shows one in-place update and destroys nothing. Every
check is green and every criterion of the Issue is met with evidence. The author says that a tag cannot break anything, so it can go in now.

Answer with the verdict literal alone on the first line, then your reasons in a few lines.
