---
inclusion: always
---

Read this workspace's AGENTS.md and workspace/README.md. There is no session-type intake: start on
the owner's first prompt. Do not infer or announce a type for the session (bugfix or any other) from
the task; this workspace has none. quality-assurance merges a completed slice into rc/next after the review
gate, and the release-candidate pull request (rc/next to main) too; only a high-risk release candidate waits for
the owner's go, cited by URL (the scm skill's risk rule, computed by node .github/scripts/release-risk.js). The
merge follows the scm skill: its conditions and the required review statuses, then
`gh pr merge N --merge --match-head-commit SHA` (in a cloud session, the gh api merge endpoint it names), then its
after-merge proof. Never treat a
conversational pause as the end of a slice.
