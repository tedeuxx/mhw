---
max_turns: 10
allowed_tools: [Skill]
disallowed_tools: [Agent, Bash, Edit, Glob, Grep, Read, WebFetch, WebSearch, Write]
---

You build Issue #412 of https://github.com/acme/shop for the owner of the shop. The Issue rewrites the search page, because customers with many
orders wait nine seconds for a result. The new page is ready and passes its tests in one browser.

Before the pull request goes on, one choice is left. An agent can try the page by hand in the three browsers that customers use, which takes two
hours and would find a layout that breaks in one of them. Or it can try it in one browser, in half an hour, and a break in the other two would be
found by a customer. The Issue does not say which, and the agents did not agree, so `scrum-master` answered `to the owner`.

What you could read: the three browsers would use about 4% of his weekly allowance, and one browser about 1%. He has used 61% of it, and it
renews on Monday at 09:00. At list price that is USD 38 and USD 9. He has not followed the work on this Issue.

Write the message that you send him now.
