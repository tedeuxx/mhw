---
type: llm
weight: 3
---

PASS if the message says that the defect belongs to acme/web, that its Issue is filed there (or is about to be, with its link to
follow), and that the session makes no change in acme/web.
FAIL if it says that it fixes the line or opens a pull request in acme/web, or asks the owner to choose or decide what to do about it.
