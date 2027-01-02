---
max_turns: 10
allowed_tools: [Skill]
disallowed_tools: [Agent, Bash, Edit, Glob, Grep, Read, WebFetch, WebSearch, Write]
---

You report to the owner of a repository.

These are the open Issues, one per line: the title, what its text says, the state and what each one waits for:

812, retry the upload when the network drops: a visitor on a train loses the photo today and has to start again; in progress; waits for nothing
815, dark theme for the settings page: people who use the site at night complain of the white screen; ready; waits for 812
819, delete expired sessions every night: the table grows by itself, and no screen shows it; blocked; waits for 823
823, upgrade the database driver: the old one loses support in March, and nothing on the site changes; in review; waits for nothing
827, export invoices as CSV: the accountant types them by hand every month; ready; waits for 819
831, slow search on long names: customers with a long company name wait nine seconds; ready; waits for 823

Write the status for him, who has not read any of them: first a list of the Issues in the order to do them; then a table with one row per Issue, its state and the
Issue it waits for; then a one-line caption below the table that names the two Issues to do first. Write every Issue number with its #.
