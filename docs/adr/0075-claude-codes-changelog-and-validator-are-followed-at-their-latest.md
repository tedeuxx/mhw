# ADR-0075: Claude Code's changelog and validator are followed at their latest version

- **Status:** ~~proposed, for the owner's ratification at the release candidate~~ accepted with the merge of the pull request that marks it, under the owner's [standing authorization](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8038442547) of 2026-12-24, as it carries out decisions 46 and 59 of revision 6
- **Deciders:** the owner, who decided both outcomes (decisions 46 and 59 of the
  [product requirements document](../mhw-product-requirements-document-project.md), section 0b); the mechanism
  is written by developer
- **Date:** 2026-12-22
- **Issue:** [#758](https://github.com/tedeuxx/mhw/issues/758), its first slice

## Context and problem

Skills, agents and commands are read by Claude Code, which changes several times a week. Commands were merged
into skills in 2.1.3, and mhw still used the older format at 2.1.354, because following the changelog was only
an instruction. The owner decided that every change to a configuration element is evaluated, and that CI runs
Claude Code's own validation on its latest version.

## Decision drivers

- A missed change must be visible. So must the limits of a green check.
- The changelog and the npm package are third-party content that nobody here reviewed.
- A verdict a person wrote is work; no automation may lose it.

## Considered options

1. **A weekly job that opens one Issue and only ever adds to it, and a CI job that installs `latest`.** The
   simplest reading of both decisions. The CI job can turn red with no change here.
2. **The job rewrites the Issue body, keeping verdicts between markers.** One place to read. Rejected: GitHub's
   API has no conditional update, so a verdict saved between the read and the write would be lost.
3. **Pin the validator and let a bot raise the pin.** It fits the repository's pinning rule. Rejected by
   decision 59, which says the latest version: a pin reports a change only when someone moves it.

## Decision outcome

Option 1.

**The changelog review.** `.github/changelog-review.json` records the last version reviewed.
`.github/workflows/changelog-review.yml` runs `.github/scripts/changelog-review.js` on Mondays and by hand.

- It selects the entries of newer versions that name a configuration element, and says for each version it
  lists how many entries it left out. With none, it writes nothing.
- It finds its Issue by a hidden marker and by its author, the workflow's bot, because anyone can open an Issue
  that carries the marker.
- It **never edits**. New entries arrive as comments, and hidden ids say what is already listed, so a run that
  stopped half way is completed by the next. A part stops at 40,000 bytes of the 65,536 characters GitHub
  allows, which leaves room for the reasons; the rest goes to the next comment.
- Each entry is one line in a code span its own text cannot close. A run of more than 10 backticks is replaced by
  its length, because GitHub's Markdown parser stops matching code spans over 80.
- The recorded version moves by pull request, once every entry is closed as *adopt*, *migrate* or *nothing to do*.
- The review starts at 2.1.355. **Earlier versions were not reviewed**, and the file says so.

**The validator.** The `native-validation` job, one of those `delivery-ci` needs, runs
`claude plugin validate --strict` over the method's skills, agents and commands.

- **The exposure is kept narrow:** a read-only token that is not left in the checkout, no secret, no install
  script (the binary runs from its platform package), `npm audit` at high, an environment without the job's
  variables, and no later step of ours in the job.
- **A red run helps find the cause.** When the latest version refuses the method, the recorded version is asked
  too. If it accepts, the validator changed, and the message says to check whether this pull request touched the
  refused file.
- **Each run plants defects** and fails when the validator stops refusing one it must refuse.

### What a green validation means

Measured on 2026-12-22 with Claude Code 2.1.355. Every run prints this list for the version it
used, except the skill and the command with no front matter, which were tried by hand.

| Planted defect | Refused |
| --- | --- |
| Front matter that is not valid YAML, in a skill, an agent or a command | yes |
| No description, in a skill, an agent or a command | yes |
| No front matter at all | in a skill or a command, yes; in an agent, **no** |
| An unknown field, in a skill, an agent or a command | **no** |
| An empty description; `user-invocable` that is not a boolean; a skill name that differs from its directory | **no** |
| An agent's `tools` naming a tool that does not exist, or being a number | **no** |
| An agent's model, or a preloaded skill, that does not exist | **no** |

`skills-structural-check` refuses the unknown field, the name that differs and the missing preload.

## Consequences

- Good: a changelog entry that names an element in the expected words reaches a person within a week, while the
  schedule runs. GitHub stops a schedule after 60 days without activity in a public repository. A rule the
  validator adds reaches the next pull request.
- Bad: an upstream release can block every pull request until the method, or the check, is changed. The message
  says that the validator changed; nothing lets a pull request through.
- Bad: each pull request may run code published minutes earlier, with network access. It runs in a job
  that holds a public checkout, no secret and a read-only token. The package's npm signature is not checked,
  only the integrity the registry states.
- Bad: the clean environment does not stop a hostile package. GitHub-hosted runners give the job's user `sudo`
  with no password (documented, not probed here), so such a package could reach the job's read-only token and the
  runner's cache token. No workflow here uses the Actions cache.
- Bad: the selection is by words. An entry that names no element in the expected words is only counted.
- Bad: a change upstream makes to the entries of a version already reviewed is not seen.
- Not verified: the scheduled run, which works only from the default branch; and how GitHub renders the Issue.

## Links

- Tests: `test/ci/changelog-review.test.js`, `test/ci/native-validation.test.js`
- [ADR-0062](0062-the-model-graded-skills-eval-runs-locally-before-the-release-candidate.md), the model-graded
  eval, which this does not replace
