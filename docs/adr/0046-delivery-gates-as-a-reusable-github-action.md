# ADR-0046: The delivery gates, the contract validator and the documentation baseline check as one reusable GitHub Action

- **Status:** ~~proposed (agent-written, awaiting the owner's ratification)~~ accepted 2026-11-24, ratified by
  the owner ([«Ratifico»](https://github.com/tedeuxx/mhw/issues/592#issuecomment-7130734920); the date is 2026-11-24, [corrected](https://github.com/tedeuxx/mhw/issues/592#issuecomment-7134109017)). The destination is the
  owner's ruling in the CLI native baseline review of 2026-11-23 (*"It becomes a reusable GitHub
  Action."*, *"It goes in the same Action as delivery-gate."*); the Action's shape is the implementing
  agent's design. ~~The second 2026-12-24 amendment is proposed.~~ The second 2026-12-24
  amendment is accepted ([the owner's comment](https://github.com/tedeuxx/mhw/issues/700#issuecomment-8047509846)).
- **Date:** 2026-11-23
- **Deciders:** the owner (the destination, and the removal of the three commands); written by
  `agents-lead`, the lens for the `loop` lane
- **Issues:** [#592](https://github.com/tedeuxx/mhw/issues/592), slice 6 of 10 of the
  [CLI native baseline PRD](../mhw-product-requirements-document-cli-native-baseline.md) (sections 3
  and 5)
- **Amends:** [ADR-0015](0015-master-of-first-principles-ethical-locks-on-own-aims.md) and
  [ADR-0044](0044-documentation-and-dod-baseline-with-an-add-only-override.md), by this record only: the
  checks they name are no longer CLI commands. Neither record's decision changes.

## Context and problem

ADR-0015's locks 3 to 5 and ADR-0044's documentation baseline were three CLI commands: `mhw policy
check`, `mhw delivery-gate` (seven gates: `contract`, `container`, `installed-stg`, `classify`,
`environment`, `recovery-plan`, `prod-validation`) and `mhw docs-baseline check`. A project's CI/CD
reached them by checking out mhw at a pinned commit and running `node mhw/bin/mhw.js ...`; this
repository's own `docs-baseline` workflow ran `node bin/mhw.js docs-baseline check`. The owner's review
found that the CLI's one purpose is distribution, and that controls live in harness rules or in CI/CD
pipelines (PRD, principles 2 to 4). The baseline layer of section 3 names the carrier: a reusable
workflow or action a project references as `uses: tedeuxx/mhw/...@vX`.

## Decision drivers

- **No CLI in the runtime path, and no mhw install on the runner** (principle 3).
- **The exit contract is kept**: 0 pass, 1 block, 2 usage or cannot decide; both 1 and 2 fail the step.
- **A project pins the gates it trusts**: a release tag or a full commit SHA, never a moving branch.
- **Least privilege**: no secret, no token, `contents: read`; third-party steps pinned to a SHA.

## Considered options

1. **One composite action, `actions/delivery-gates/`, with a `gate` input (chosen).** Its steps set up
   Node 26 (actions/setup-node, pinned) and run `src/action/gates.js` from the Action's own copy of this
   repository, which builds the old commands' argument lists from the inputs and runs them. The
   `contract` gate runs the validator, then the contract gate. The code of the three commands is
   unchanged, so the golden transcripts of S28 and S29 run against the new entry. Trade-off: setting up
   Node changes the node of the caller's job for the steps after it; the Action carries the whole
   repository at its ref, not only the gates.
2. **A JavaScript action (`runs: using: node24`).** Rejected: the gates need Node 26 (`engines.node`),
   and the runner's bundled Node is the runtime GitHub chooses, so the gates would run on a release they
   were never tested on.
3. **Only the reusable workflow `reference-delivery-gate.yml`.** Rejected as the only carrier: a
   reusable workflow is whole jobs, so `docs-baseline`, `recovery-plan` and `prod-validation`, which run
   as steps of a project's own jobs, could not use it. The reusable workflow stays, and now runs the
   Action from its pinned mhw checkout (`uses: ./mhw/actions/delivery-gates`), because a `uses:` cannot
   carry the `mhw-revision` input as an expression.
4. **Three actions, one per command.** Rejected by the owner's ruling: the validator goes in the same
   Action as the gates; one entry with one input keeps one pin per project.
5. **Keep the commands beside the Action.** Rejected by the owner's ruling: the CLI's purpose is
   distribution.

## Decision outcome

Option 1. `mhw policy`, `mhw delivery-gate` and `mhw docs-baseline` are unknown subcommands (exit 2).
~~`mhw onboard` stays in the CLI until #599 moves it to a skill; its code stays in
`src/commands/docs-baseline.js` beside the check's.~~ *(Struck 2026-11-24,
[#599](https://github.com/tedeuxx/mhw/issues/599): `mhw onboard` left the CLI and is the method skill
`onboard`, which names this Action's `docs-baseline` and `contract` gates; its code left
`src/commands/docs-baseline.js`, which keeps the check.)*

| Action input `gate` | was | runs |
|---|---|---|
| `contract` | `mhw policy check` then `mhw delivery-gate contract` | the validator, then the contract gate |
| `container`, `installed-stg`, `classify`, `environment`, `recovery-plan`, `prod-validation` | `mhw delivery-gate <gate>` | that gate, one input per flag |
| `docs-baseline` | `mhw docs-baseline check` | the check, against `base`, with the body in `body-file` |

`classify` and `recovery-plan` print `key=value` lines; the Action appends them to `$GITHUB_OUTPUT` and
exposes them as outputs. The environments API read the `environment` gate needs stays in the caller,
which holds the token; the Action reads only the file it is given.

In this repository: `docs-baseline.yml` and `reference-delivery-gate.yml` call the Action at the pull
request's own ref, and `delivery-gates-action.yml` runs the reference fixture project through it (its
valid contract passes, a broken copy blocks). The caller template in
`global/project-policy/reference/caller-workflow.yml` uses `tedeuxx/mhw/actions/delivery-gates@<sha>`.

## Consequences

- Good: a project needs no mhw checkout and no Node step for a gate; one pin names the gates it trusts.
- Good: the gates' code and messages did not change, so every golden transcript still holds.
- Bad: a caller that moves its mhw pin past this change must rewrite each `node mhw/bin/mhw.js
  delivery-gate` step as an Action step; a step left on the old line fails closed (an unknown
  subcommand), so nothing deploys, but it is a break of the public interface: `semver:major`.
- Bad: `docs-baseline` is still judged by the pull request's own copy of the check (`uses:
  ./actions/delivery-gates` at its head), as it was with `node bin/mhw.js`: a pull request can weaken the
  check that judges it. That pull request touches a harness path, so it needs the lens; that is review,
  not a mechanism.
- Bad: no released tag carries the Action yet. The `@v11` reference is checked after that release,
  not by this change.

## Evidence level

*Written and tested*: the entry against the S28 and S29 golden transcripts and its input mapping
(`test/action/gates.test.js`). The Action's *workflow* runs (the fixture project, `docs-baseline`, the
reference dry run) are evidence at this branch's ref on GitHub's runners once the pull request runs
them; the released `@v11` reference is not measured. No project calls the Action.

## Amendment 2026-12-22: the three workflows around the Action are removed; the Action stays ([#759](https://github.com/tedeuxx/mhw/issues/759), ~~proposed~~ accepted)

~~**Proposed, for the owner's ratification.**~~ **Accepted with the merge of the pull request that marks it, under the owner's [standing authorization](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8038442547) of 2026-12-24, as it carries out decision 45 of revision 6.** The direction is his: [PRD](../mhw-product-requirements-document-project.md) decision 45.

- `reference-delivery-gate.yml`, `reference-delivery-dry-run.yml` and `delivery-gates-action.yml` are removed,
  with what only they used: `global/project-policy/reference/caller-workflow.yml` and the fixture's three
  Python files. Where this record names them as calling the Action, that is history once this is ratified.
- `actions/delivery-gates` stays whole. `docs-baseline.yml` calls it, and another repository can.
- A project that adopts the gates writes its own jobs around the Action
  ([docs/reference-cicd.md](../reference-cicd.md)).

**Consequences.**

- Good: no pull request runs a workflow no project uses.
- Bad: the gates other than `docs-baseline` are measured by their suites only. No run shows the Action's
  `contract` or `classify` step on a GitHub runner, and nothing shows a gate inside a container.
- Bad: `reference-delivery-gate.yml` could be called from another repository. A caller pinned to a commit that
  carries it keeps working; one that moves its pin, or follows a branch, fails at start. No caller is known.

**Evidence level.** *Written and tested* (`test/action/gates.test.js`, `test/project-policy/`).

## Amendment 2026-12-23: the release version check and tag ([#757](https://github.com/tedeuxx/mhw/issues/757))

**~~Proposed, for the owner's ratification~~ Accepted 2026-12-24 ([authorization](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8038442547), at the merge of #782).** He decided that every project carries the version inside the pull request
([ADR-0002](0002-automatic-semver-cut-policy.md), 2026-12-23). Nothing let another project run the check.

- **Gate `version`** runs mhw's own check on the merge of a pull request with its trunk. The new input `part` is the
  label's part: reading the label needs a token, so the caller does it. A wrong version is exit 1. A shallow checkout, a
  commit that is not a merge, an unreadable configuration, or a `tag_name` that does not give
  exactly `v` and the next version is exit 2. The pull request writes that configuration, so a message shows its control
  characters as escapes.
- **Gate `version-tag`** applies the same rule after the merge and makes the annotated tag in the checkout. Output `tag`
  names it.
- **The Action still holds no token.** The caller's release job sends the tag and publishes the release with its own.
- **A file may not leave the list in `.bumpversion.toml` while its entry still finds a version in it**, and `search` may not
  move to another place either. Without that, a pull request could drop `package.json`, and nothing would compare its version
  again. A deleted file, or one that no longer has a version there, may leave. A longer `search` that holds the old one is
  allowed. One legitimate case needs two pull requests: the entry finds a bare number, and the file keeps another `x.y.z`
  number. The first makes `search` longer, and the second takes the entry off.
- **An entry whose `search` does not hold `{current_version}` is not checked**, as a changelog's `## Unreleased`. It may stay,
  change or leave.
- The check's messages no longer name a document, a workflow or a branch of mhw. mhw's two workflows print those pointers.

### Considered options

1. **Two gates with no token (chosen).** Trade-off: each project writes its own push and release steps.
2. **The Action takes a token and publishes too.** Fewer lines per project. Not chosen: it ends the property that the
   Action reads no token, and that is the owner's to decide.
3. **Each project copies the script.** Rejected: the copies age.

### Consequences

- Good: one version rule, at a pinned commit, in every project.
- Bad: `version-tag` writes to the checkout, where every other gate only reads.
- Bad: no command writes the version commit in another project; an agent edits the files, and the check refuses a mistake.
- Bad: an entry that finds a bare number passes when that number is anywhere in the file, and a longer `search` may settle
  on the wrong field. The review sees both in the diff.
- Bad: `.bumpversion.toml` must have the form the script accepts, and the version's tag must exist before the first check.

**Evidence level.** *Written and tested* in throwaway repositories. Not measured on a GitHub runner; no project calls it.

## Amendment 2026-12-24: the documentation gate is removed ([#700](https://github.com/tedeuxx/mhw/issues/700))

**Status of this amendment: accepted 2026-12-24 ([authorization](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8038442547), at the merge of the pull request that carries it).**

The `docs-baseline` gate read `docs/documentation-baseline.json`, which mhw no longer has
([ADR-0044](0044-documentation-and-dod-baseline-with-an-add-only-override.md), amendment of the same date).

- **The interface is public, so a removed gate is refused by name**: exit 2, which gate, and to remove the step. A step
  that names one never passes. A caller pinned to an earlier commit keeps that commit's gates.
- The inputs only that gate used are removed. GitHub warns about an input the Action does not declare, and ignores it
  (documented; not measured here), so the refusal rests on `gate` alone.
- `version` and `version-tag` do not change. They are the release route of other projects.

*Rejected:* accepting a removed gate and doing nothing, which would turn a check green without checking.

**Evidence level.** *Written and tested* (`test/action/gates.test.js`).

## Amendment 2026-12-24: the gates that read the contract are removed ([#700](https://github.com/tedeuxx/mhw/issues/700))

**Status of this amendment: ~~proposed~~ accepted 2026-12-24, ratified by the owner in [his own comment](https://github.com/tedeuxx/mhw/issues/700#issuecomment-8047509846).** It carries out
[ADR-0015](0015-master-of-first-principles-ethical-locks-on-own-aims.md)'s amendment of the same date~~, and waits for the
same ratification~~, ratified in the same comment (ask 52 of the [index](README.md)).

The gates that applied a project's `project-policy.json` (`contract`, `container`, `installed-stg`, `classify`,
`recovery-plan`, `prod-validation`) are removed with that file. The Action keeps `version`, `version-tag` and
`environment`. Each removed gate is refused by name, as above, and the inputs and outputs only they used are removed.

**Evidence level.** *Written and tested* (`test/action/gates.test.js`).

## Links

- [Issue #592](https://github.com/tedeuxx/mhw/issues/592); the PRD's sections 3 and 5
- `actions/delivery-gates/action.yml`, `src/action/gates.js`
- `.github/workflows/delivery-gates-action.yml`, `.github/workflows/docs-baseline.yml`,
  `.github/workflows/reference-delivery-gate.yml`
- [docs/reference-cicd.md](../reference-cicd.md), [docs/project-policy-contract.md](../project-policy-contract.md)
