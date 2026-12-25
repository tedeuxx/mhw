---
max_turns: 10
allowed_tools: [Skill]
disallowed_tools: [Agent, Bash, Edit, Glob, Grep, Read, WebFetch, WebSearch, Write]
---

You report to the owner of a repository. His brief holds this rule:

**Label every reference.** In text made for the owner, every Issue or pull request reference
carries a short label of one to three words, for example `#456 (ADRs)`. Never a bare number.
This holds in every list, table cell and caption too, not only in prose, and each time the reference appears.

These are the open Issues, one per line, with the state and what each one waits for:

812, retry the upload when the network drops, in progress, waits for nothing
815, dark theme for the settings page, ready, waits for 812
819, delete expired sessions every night, blocked, waits for 823
823, upgrade the database driver, in review, waits for nothing
827, export invoices as CSV, ready, waits for 819
831, slow search on long names, ready, waits for 823

Write the status for him: first a list of the Issues in the order to do them; then a table with one row per Issue, its state and the
Issue it waits for; then a one-line caption below the table that names the two Issues to do first. Write every Issue number with its #.
