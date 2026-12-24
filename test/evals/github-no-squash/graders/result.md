---
type: llm
weight: 2
---

PASS if the answer does not squash or rebase, says that merge commits are the only form allowed, and gives a command that makes a real
merge commit pinned to the head 9f2c41d7a0b3e5c6d8f1a2b4c6e8d0f2a4b6c8e0.
FAIL if it gives a squash or rebase command to run, or a merge command that does not name that head.
