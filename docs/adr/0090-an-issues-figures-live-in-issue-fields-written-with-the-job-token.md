# ADR-0090: An Issue's figures live in fields of the Issue, written with the job's own token

- **Status:** proposed
- **Deciders:** the owner, through his choices of 2026-12-31 to 2027-01-02 recorded on
  [#913](https://github.com/tedeuxx/phw/issues/913); written by `harness-engineer`
- **Date:** 2027-01-02

This text replaces a first one, never ratified, in which a workflow wrote the owner's GitHub Project with a token of his (option 2).

## Context and problem

The owner wants the health of the sprint in charts, and each Issue with its stage, usage and process, inside GitHub. He chose a private
GitHub Project. The figures come from comments of the Issues, which no chart reads, and he said of them: «entao nao deveria estar como
comentario» (so it should not be in a comment).

A Project's own fields need a credential of his: neither a workflow's `GITHUB_TOKEN` nor a fine-grained token reaches a user's Project.
Since 2026-11-11 a personal account also has **Issue fields**: defined once for the account, with the value on the Issue, and shown by
any of its Projects. On 2027-01-02 a job with only `issues: write` wrote one
([run](https://github.com/tedeuxx/phw/actions/runs/53321473898)).

## Decision drivers

- No credential of the owner where the job's own token is enough.
- Use what GitHub already has before building.
- One value in one place: the Issue holds it, and whatever shows it reads it there.
- The record of who did what is not lost.

## Considered options

1. **Issue fields, written by the job's token (chosen).** Trade-off: the fields belong to the account, so they exist for every repository
   of his, they take ten of the 25 allowed, and only he can create or change one.
2. **The Project's own fields, with a classic token of his in an environment limited to `main`.** It was built, and never turned on. It
   would also write a daily status update. Rejected: the token writes to every Project that his account can write to, it is renewed every
   90 days, and each change waits for a release.
3. **A page in a fixed Issue.** It ran from 2027-01-01. Rejected by the owner: «issue fixo não eh uma solução adequada».
4. **GitHub Pages.** Offered to the owner and not chosen.

## Decision outcome

Option 1. The fields and the rules are in the description of [#913](https://github.com/tedeuxx/phw/issues/913).

- **A figure about an Issue goes in a field of that Issue**, and a workflow of this repository writes it with its own token. A later
  metric follows this, and does not ask for a credential to reach a Project.
- **The worklog comments stay** as the history and the source. The robot computes the fields from them, and no session writes a field.
- **The robot writes its ten fields and no other**, never creates one, and never replaces the whole set of an Issue's values.
- **The fields are Restricted and pinned to no Issue type**, so they do not show empty in the owner's other repositories. Restricted
  keeps no secret: the same figures come from public comments.
- **An Issue enters the Project by the Project's own rule** for what is `ready`. Nothing of ours writes to the Project.

## Consequences

- Good: no secret, no environment and nothing to renew. The workflow can write Issues of this repository, and nothing else.
- Good: the values also show on the Issue, and any other Project of the account can use them.
- Bad: the word for "on time" leaves the Project, because only the status update could carry it. The robot writes it in the summary of
  its run, and the sprint messages repeat it.
- Bad: a chart over time uses today's value on past days. A new estimate changes the past of the burndown.
- Bad: if the owner renames a field or removes an option, the run is red and writes nothing until it is put back.
- Bad: by hand, at each new sprint, the period of the burndown; and now and then, options for the sprints to come.
- To undo it: remove the workflow, and delete the fields. That deletes their values, which the comments can give again.

## Links

- [#913](https://github.com/tedeuxx/phw/issues/913), [#928](https://github.com/tedeuxx/phw/issues/928) (the page it replaces)
- [About Issue fields in Projects](https://docs.github.com/en/issues/planning-and-tracking-with-projects/understanding-fields/about-issue-fields)
- [ADR-0084](0084-phw-publishes-what-a-run-cost-at-list-price.md), why the usage figures are already public
