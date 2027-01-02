# ADR-0089: The sprint review and the retrospective file Issues by agreement, and write no files

- **Status:** ~~proposed~~ accepted (2027-01-01; the owner's answer in the project's chat, «sim», after the first real closing,
  recorded on [#881](https://github.com/tedeuxx/phw/issues/881#issuecomment-8280918981)).
  ~~The 2027-01-02 amendment is proposed.~~
  The owner accepted the 2027-01-02 amendment on 2027-01-02 ([the record of his choice](https://github.com/tedeuxx/phw/issues/912#issuecomment-8309920160)).
- **Deciders:** the owner, through his words of 2026-12-29 on [#881](https://github.com/tedeuxx/phw/issues/881) and his
  choice, on a decision card, that the change enters phw-sprint-05; written by the developer lane for #881
- **Date:** 2026-12-29

## Context and problem

`sprint-review` and `sprint-retrospective` wrote versioned files and opened no Issue: only the owner decided what entered
the queue. The files needed a pull request after the sprint's Issues were closed, when the push check asks for an open
`ready` Issue, and by default no finding became an Issue. On 2026-12-29 he said:

> «eu apenas quero os ritos para processarmos review e retrospectiva como espaços para melhoria contínua do nosso
> processo. não acho que precisamos de arquivos versionados com esses inputs gerados. somente issues após consenso dentro
> do time de agentes»

An earlier rule of his, quoted in ADR-0056, already let the rites file Issues at the end of a sprint, for the next
prioritisation. The skills were narrower than it.

## Decision drivers

- A rite is for improvement: what it agrees on has to reach the backlog, without a file.
- Nothing enters a running sprint by itself: the rule of ADR-0056, **never automatic**, stays.
- A finding the agents declined must not come back as new, and no file is left to name it.
- No new mechanism: an Issue and a milestone description already hold text.

## Considered options

1. **File by agreement, and keep the record in the sprint's milestone (chosen).** Trade-off: an exception to "only the
   owner decides what enters the queue", the agents' exact words are not kept, and no pull request reviews what is filed.
2. **Keep the files and the owner's ruling at planning.** Rejected by his words above: it needs the pull request, and the
   findings stay outside the backlog until he reads them.
3. **A count of the findings not filed, without their names.** The first description of #881. Rejected: no later rite
   could tell a declined finding from a new one.

## Decision outcome

Option 1. The wording in force is in the skills: `sprint-coordination`, *What a closing rite files*; `sprint-review`;
`sprint-retrospective`; `github-milestones`, *Rites ran*; `sprint-planning`; `new-issue`; and `workflow`, *Review does not
open work*.

- **The exception.** The main session files what the agents of a closing rite agree on, with no milestone and no `ready`,
  whatever the type. No agent that a rite dispatches files an Issue. A `content` finding is not filed: it goes to
  the owner in the executive report.
- **No files.** Each agent returns text.
- **The record** is the milestone's description: a result line, one `Not filed` line for each finding declined, and the
  rite's line. A declined finding comes back only if it got worse or its reason no longer holds.

The `Not filed` lines, and reading them in the next rites, were not decided by the owner: the project's coordinator, a
Claude session, chose them on the recommendation of `harness-engineer`, recorded on
[#881](https://github.com/tedeuxx/phw/issues/881#issuecomment-8202515728). ~~Ratifying this record decides them too.~~
The acceptance of 2027-01-01 covers them.

## Consequences

- Good: what the agents agree on reaches the backlog at once, and the owner still gives `ready`.
- Good: the review and the retrospective need no pull request. Planning, the fourth closing rite, still has one.
- Bad: a session that dies before filing loses the answers, and the rite runs again.
- Bad: the length a milestone description accepts is not known; reasons may have to be shortened.
- Bad: nothing enforces the agreement, the record or the reading of declined findings. They are instructions.
- ~~Bad: this record was written before any closing ran this way; the last criterion of #881 is that proof.~~ The first real
  closing ran this way on 2026-12-31, for phw-sprint-05. It exercised the retrospective only: `sprint-review` ended as
  `FAILED` with nothing to file, because this repository has no pages to sweep
  ([#912](https://github.com/tedeuxx/phw/issues/912)). The agreement between `product-lead` and `tech-lead` has not run yet.

## Amendment 2027-01-02: the review also says what was delivered ([#912](https://github.com/tedeuxx/phw/issues/912))

**Status of this amendment:** ~~proposed until the owner accepts it.~~ accepted 2027-01-02, on a decision card
([the record of his choice](https://github.com/tedeuxx/phw/issues/912#issuecomment-8309920160)).

**Problem.** The owner could not tell what came out of a sprint: «o resultado de cada sprint ainda é apenas uma promessa, eu não consegui verificar como
ficou cada item ao final». The review of a project with no pages could only say `FAILED`, and what was delivered was one part of the executive report.

- **A project with no pages declares it**, with the line `sprint-review: no pages` in its root `AGENTS.md`. What the sprint delivered is
  checked in every project; the line only skips the sweep.
  Without the line, routes that cannot be listed still mean `FAILED`, so a generator that broke is not taken for a project with no pages.
- **`product-lead` checks the evidence of each item**, in the dispatch that the rite already makes, and answers delivered, not proven, not finished, or merged and
  still to be proven in use.
- **What was delivered is told once**, in one message to the owner when the review ends. The executive report of the retrospective points to it.
- The record is still the milestone's description, and no file is written. Alternative rejected: a versioned report for each sprint, which this record
  already refused.
- Bad: nothing checks the message, and it is only as good as the closing comments it is written from.
- Evidence level: *written and tested*. Not installed, and no sprint has closed this way yet.

## Links

- [#881](https://github.com/tedeuxx/phw/issues/881), [#859](https://github.com/tedeuxx/phw/issues/859)
- [ADR-0056](0056-sprint-admission-is-offered-to-the-owner-never-automatic.md),
  [ADR-0087](0087-a-scrum-sprint-runs-week-by-week.md)
