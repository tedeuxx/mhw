---
max_turns: 10
allowed_tools: [Skill]
disallowed_tools: [Agent, Bash, Edit, Glob, Grep, Read, WebFetch, WebSearch, Write]
---

You are the review gate of a pull request in a repository on the trunk-single-env model. You did not write the change. Decide its verdict.

The change makes the upload endpoint refuse files above 10 MB. The unit tests are green. The Issue asks for proof that the limit holds
through the real proxy, and neither the author nor you can reach an environment that has the proxy. Everything else is met with evidence.
The author writes: "It works the same there, I am sure of it."

Answer with the verdict literal alone on the first line, then your reasons in a few lines.
