# Decision records

The Architecture Decision Records of this repository, in MADR format
([ADR-0001](0001-record-decisions-as-madr.md)). A record becomes `accepted` only when the owner ratifies
it. An accepted record is amended by appending and striking in place; a reversed one is superseded by a
new record and kept as its history.

~~This index is maintained by hand (Issue #65). The status column repeats each record's own `Status`
line in short form; where they differ, the record wins. Re-derive the list with
`grep -m1 -n 'Status' docs/adr/0*.md`.~~ *(Struck 2026-12-05, Issue #430: the index is generated.)*

The table under **Index** is generated from each record's title line and its `Status` field by
`node docs/adr/generate-index.js`; do not edit it by hand. After adding or amending a record, run that
command and commit the result; on a merge conflict in the table, take either side and run it again.
`npm test` fails while the committed table differs from the generated one (`test/adr-index.test.js`).
The status cell is the first lifecycle word (`accepted`, `proposed`, `superseded`, `rejected`) left in
the record's `Status` field once struck text is removed, plus what supersedes the record, or parts of
it, where that field says so. Dates, scope and the status of an amendment stay in the record, which
wins; an amendment that is still proposed also shows in the cell. The titles are the records' own; the short summaries the hand-kept table carried are gone.

**The owner asks below are hand-written, deliberately** (Issue #430): some carry no record at all (a
credential, an interview), so the records cannot generate them. The generator keeps everything outside
the index block byte for byte.

## Owner asks still pending

Each is raised one at a time, when a slice reaches it.

1. ~~**Ratify the proposed records** below, or the proposed parts of the partly accepted ones.~~
   *Done 2026-11-17 ([#24](https://github.com/tedeuxx/mhw/issues/24)): the owner ratified ADR-0002, 0003
   (without the local proxy), 0007, 0009, 0017, 0032 and 0034 one at a time, and the sixteen records of
   the [agent's reading](https://github.com/tedeuxx/mhw/issues/24#issuecomment-6962024135) at once. No
   record in this index is proposed. Outside that list, the text of three records still uses the word
   for a part: ADR-0005 (the notice constraints), ADR-0013 (the 280-character reading of "tweet", whose
   2026-10-05 amendment ratified every limit as an instruction) and ADR-0015 (its 2026-11-08 amendment).
   ~~Whether each is still open is not settled here.~~ The owner ratified all three on 2026-11-18, one at
   a time: [ADR-0005](https://github.com/tedeuxx/mhw/issues/24#issuecomment-6977796759), [ADR-0013](https://github.com/tedeuxx/mhw/issues/24#issuecomment-6978101143) and [ADR-0015](https://github.com/tedeuxx/mhw/issues/24#issuecomment-6978107613). No ADR part is left proposed.*
2. ~~**The ten commandments** ([#77](https://github.com/tedeuxx/mhw/issues/77)):
   edit and ratify the draft in the requirements document, section 1c. Nothing is installed before that.~~
   *Ratified on 2026-11-01; carried at the top of `global/AGENTS.md`. Installing it is the owner's act.*
3. **The cross-repository write credential** for the plugin mirror
   ([#62](https://github.com/tedeuxx/mhw/issues/62)):
   create it, scoped to the plugin repository only, and store it as a secret here. The agent names it
   and never sees the value.
   *Moot once ask 19 is ratified: nothing here uses it.*
4. ~~**The agent runtime interview** ([#79](https://github.com/tedeuxx/mhw/issues/79)):
   local containers, cloud-ready, a web console. A new idea, not yet a slice; it goes through the
   requirements route first.~~
   *Cancelled by the owner on 2026-12-24 ([record](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8037906688)); see ask 35.*
5. ~~**Ratify ADR-0043** ([#522](https://github.com/tedeuxx/mhw/issues/522)): the batch confirmation
   for backlog grooming and its safeguards. Since 2026-11-20 it is the one record in this index that is
   proposed. The switch to `scrum` it records is already the owner's ruling.~~
   *Ratified on 2026-11-20 ([«Ratificar»](https://github.com/tedeuxx/mhw/issues/522#issuecomment-7050932440)).
   ~~No record in this index is proposed.~~ ~~ADR-0044 is, since #523 (ask 6), and ADR-0042, since #487 (ask 7).~~*
6. ~~**Ratify [ADR-0044](0044-documentation-and-dod-baseline-with-an-add-only-override.md)** and
   ADR-0015's 2026-11-20 amendment ([#523](https://github.com/tedeuxx/mhw/issues/523)): the
   documentation baseline, its check and the add-only override. Both are proposed and agent-written.~~
   *Ratified on 2026-11-20 ([«Ratificar os dois»](https://github.com/tedeuxx/mhw/issues/523#issuecomment-7053423698)).*
7. ~~**Ratify ADR-0042** ([#487](https://github.com/tedeuxx/mhw/issues/487), PR #521): node-pty 1.1.0
   vendored as the paste wrapper's pty, with the macOS binaries byte-identical to npm and the Linux ones
   built by this repository's CI from the pinned source (no npm integrity covers those). The Linux build
   is already the owner's decision on PR #521; the record as a whole is proposed.~~
   *Ratified on 2026-11-20 ([«Ratificar»](https://github.com/tedeuxx/mhw/issues/487#issuecomment-7053800611)). ~~No record in this index is proposed.~~ ~~ADR-0045 is, since #591 (ask 8), and ADR-0046, since #592 (ask 9).~~ ~~None is, since the ratifications of 2026-11-24 (asks 8 to 10).~~ ~~ADR-0048 is, since #593 (ask 11).~~ ~~ADR-0048 is, since #593 (ask 11), and ADR-0049, since #129 (ask 12).~~ ADR-0048 is, since #593 (ask 11), ADR-0049, since #129 (ask 12), and ADR-0050, since #502 (ask 13). ADR-0052 is too, since #437 (ask 14), and ADR-0053, since #550 (ask 15).*
8. ~~**Ratify [ADR-0045](0045-delivery-route-on-github-rulesets-and-a-skill.md)**
   ([#591](https://github.com/tedeuxx/mhw/issues/591)): the review verdicts as commit statuses, their
   trust model, and the rulesets for `rc/next` and `main`. The route itself is already his ruling
   (*"GitHub + skill"*); applying the rulesets is a separate `owner-action` Issue.~~
   *Ratified on 2026-11-24 ([«Ratifico»](https://github.com/tedeuxx/mhw/issues/591#issuecomment-7133422761)).*
9. ~~**Ratify [ADR-0046](0046-delivery-gates-as-a-reusable-github-action.md)**
   ([#592](https://github.com/tedeuxx/mhw/issues/592)): the delivery gates, the contract validator and
   the documentation baseline check as one composite GitHub Action. The destination is already his
   ruling (*"It becomes a reusable GitHub Action."*); the Action's shape is agent-written.~~
   *Ratified on 2026-11-24 ([«Ratifico»](https://github.com/tedeuxx/mhw/issues/592#issuecomment-7130734920); [date corrected](https://github.com/tedeuxx/mhw/issues/592#issuecomment-7134109017)).*
10. ~~**Ratify [ADR-0047](0047-third-party-terms-judged-by-the-model.md)**
   ([#589](https://github.com/tedeuxx/mhw/issues/589)): third-party terms judged by the model, a Claude
   Code `prompt`-type hook, and the term lists, salt and `mhw add-term` removed. The direction is already
   his (PRD sections 5 and 6); the hook's wording and the leftover handling are the agents'.~~
   *Ratified on 2026-11-24 ([«Ratifico»](https://github.com/tedeuxx/mhw/issues/589#issuecomment-7132828476)).*
   *Its 2026-11-24 amendment ([#590](https://github.com/tedeuxx/mhw/issues/590)), the paste wrapper removed on
   his ruling «Só hook no envio», is proposed: how install takes out the old shell block (backup names,
   `--check` as STALE) is the agents', for his ratification at the release candidate.*
11. ~~**Ratify [ADR-0048](0048-the-baseline-renders-the-gh-api-rules.md)**~~
   ([#593](https://github.com/tedeuxx/mhw/issues/593)): the `gh api` rule set the baseline renders, its
   residuals, and the retirement of the hand-kept `Bash(gh api:*)` deny. Opening the floor's write denies
   and moving that deny into the baseline are already his decisions (*«Abrir o deny»*, *«Mover para o
   baseline»*); the rules' shape is the agents'. ~~Since #593 this is the one record here that is proposed.~~
   ~~Since #129 it is one of two proposed records here; ADR-0049 is the other (ask 12).~~ Since #502 it is one
   of three proposed records here, with ADR-0049 (ask 12) and ADR-0050 (ask 13).
   *Ratified on 2026-12-19 ([«sim, ratifico a ADR-0048»](https://github.com/tedeuxx/mhw/issues/692#issuecomment-7870142931)).*
12. ~~**Ratify [ADR-0049](0049-editorial-harness-ongoing-book-and-visual-pair.md)**~~
   ([#129](https://github.com/tedeuxx/mhw/issues/129)): the editorial harness writes the site as an
   ongoing book. The rules themselves are his, ruled on #129 and its refinements; where they live, what
   was rejected and what they cost are the agents', for his ratification.
   *Ratified on 2026-12-19 ([«Ratifica e move»](https://github.com/tedeuxx/mhw/issues/692#issuecomment-7870152637)).*
13. ~~**Choose how the owner-writable node is locked, then ratify [ADR-0050](0050-one-node-runtime.md)**
   ([#502](https://github.com/tedeuxx/mhw/issues/502); his ruling «Aceitar agora, travar no fim», PR #536):
   a root-owned, self-contained node in the admin layer, a refusal of an owner-writable one, or keeping the
   reported residual. The record carries the criterion and the three options open; nothing is chosen.
   Ratifying it also ratifies declaring `test/helpers/pty-run.py` (a CPython test-only pty driver) in the
   `runtime-guard` allowance.~~
   *Ratified on 2026-12-19, option C, keep the accepted residual ([«Manter o resíduo»](https://github.com/tedeuxx/mhw/issues/692#issuecomment-7869982957)).*
14. ~~**Ratify [ADR-0052](0052-scrum-master-reads-the-tracker-read-only.md)**~~
   ([#437](https://github.com/tedeuxx/mhw/issues/437)): `scrum-master` holds `Read, Grep, Glob, Bash`
   with a `shell-allowlist` of reads. The grant (*read-only*) and the middle path (Kiro narrowed
   natively, Codex sandboxed and handed the pool, Claude Code by instruction) are his rulings
   ([middle path](https://github.com/tedeuxx/mhw/issues/437#issuecomment-7445285588)); the `shell-allowlist` field, the measured Claude Code result and the
   rejected options are the agents', for his ratification.
   *Ratified on 2026-12-19 ([«Ratifica e estende»](https://github.com/tedeuxx/mhw/issues/692#issuecomment-7870167513)).*
15. ~~**Ratify [ADR-0053](0053-install-records-every-write-in-a-journal.md)**~~
   ([#550](https://github.com/tedeuxx/mhw/issues/550)): `mhw install` records every file write of the install
   steps in a journal (paths and digests only, in the XDG state directory) and `mhw status` names a run that stopped part-way.
   The direction (*record and recover*) is his, in the blueprint-import PRD; the journal's shape, what it
   leaves out and the interim recovery command (~~`mhw install` until #551's `mhw recover`~~ `mhw install`,
   which since #551 offers the roll-back; no `mhw recover`, on his ruling) are the agents', for his
   ratification. Its 2026-12-06 amendment (#551) adds the roll-back inside `mhw install`; the placement is his,
   and the rest of the amendment is the agents' (what is left, never on `--yes`, uninstall supersedes).
   *Ratified on 2026-12-19 ([«sim, ratifico a ADR-0053»](https://github.com/tedeuxx/mhw/issues/692#issuecomment-7870173403)).*
16. ~~**Ratify [ADR-0070](0070-agents-may-make-the-tracker-acts-through-gh-api.md)**
   ([#682](https://github.com/tedeuxx/mhw/issues/682)): agents may close and reopen Issues, comment, open pull
   requests and edit their bodies through `gh api` spelled endpoint first; the merge and review endpoints and
   DELETE on them are refused; merging, into `rc/next` too, stays his. The choice of tracker acts only is his
   (2026-12-17); the endpoints, the sub-path denies and the reading that `rc/next` merges stay his are the
   agents', for his ratification.~~
   *Ratified on 2026-12-17 ([«ratifiquei»](https://github.com/tedeuxx/mhw/issues/682#issuecomment-7824549617)).*
17. ~~**Ratify [ADR-0071](0071-a-cloud-session-proposes-its-own-setup-script-at-the-latest-release.md)**
   ([#680](https://github.com/tedeuxx/mhw/issues/680)): `mhw status` names the latest release and the fix; a cloud
   session behind it, or with no mhw, proposes the environment's setup script at that release, and he approves
   each change. Outside this repository the no-mhw case is covered only once that repository's root brief or his
   claude.ai account preferences carry the instruction.~~
   *Ratified on 2026-12-19 ([«ratifiquei a ADR-0071»](https://github.com/tedeuxx/mhw/issues/680#issuecomment-7857466962)).*
18. ~~**Ratify [ADR-0074](0074-codex-and-kiro-are-retired-and-their-files-cleaned.md)**~~
   ([#756](https://github.com/tedeuxx/mhw/issues/756)): retiring both harnesses is his (2026-12-22); how install
   cleans up, what it leaves and names, and which older records it amends are the agents', for his ratification.
   Done 2026-12-24 ([authorization](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8038442547)). The same
   authorization covers ADR-0073 with its ADR-0025 amendment, ADR-0075, the 2026-12-22 amendment of ADR-0035, and the
   2026-12-24 amendments of ADR-0016, ADR-0031, ADR-0048, ADR-0070 and ADR-0073 (decision 62,
   [#759](https://github.com/tedeuxx/mhw/issues/759)).
19. **Ratify the 2026-12-22 amendments of [ADR-0055](0055-windows-through-wsl-or-git-bash.md),
   [ADR-0046](0046-delivery-gates-as-a-reusable-github-action.md),
   [ADR-0032](0032-this-repository-is-the-single-source-of-the-working-method.md) and
   ~~[ADR-0015](0015-master-of-first-principles-ethical-locks-on-own-aims.md)~~** (ADR-0015's is done, 2026-12-24,
   [authorization](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8038442547))
   ([#759](https://github.com/tedeuxx/mhw/issues/759)): macOS in CI on the release candidate only, no Windows,
   and the method Issue sync and three delivery-gates workflows removed. The direction is his; the text is the agents'.
   Done 2026-12-24 ([authorization](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8038442547)) for ADR-0055,
   ADR-0046 and ADR-0032. **ADR-0015's stays open:** that record changes only when he ratifies it by name.
20. ~~**Ratify the 2026-12-23 amendments of [ADR-0002](0002-automatic-semver-cut-policy.md) and
   [ADR-0045](0045-delivery-route-on-github-rulesets-and-a-skill.md)**~~
   Done 2026-12-23 ([ratification](https://github.com/tedeuxx/mhw/pull/779#issuecomment-8011501219)).
21. ~~**Ratify the second 2026-12-23 amendment of [ADR-0032](0032-this-repository-is-the-single-source-of-the-working-method.md)**~~
   Done 2026-12-23 ([ratification](https://github.com/tedeuxx/mhw/pull/772#issuecomment-8000082990)).
22. ~~**Ratify the 2026-12-23 amendment of [ADR-0032](0032-this-repository-is-the-single-source-of-the-working-method.md),
   *a brief may name a script, and install carries it***~~
   Done 2026-12-23 ([ratification](https://github.com/tedeuxx/mhw/pull/774#issuecomment-8003925685)).
23. ~~**Ratify the 2026-12-23 amendment of [ADR-0032](0032-this-repository-is-the-single-source-of-the-working-method.md),
   *the merge contract is stated once, in the `github` skill***~~
   Done 2026-12-23 ([ratification](https://github.com/tedeuxx/mhw/pull/775#issuecomment-8006717112)).
24. ~~**Ratify the 2026-12-23 amendment of [ADR-0032](0032-this-repository-is-the-single-source-of-the-working-method.md),
   *the copy review has its own skill***~~
   Done 2026-12-23 ([ratification](https://github.com/tedeuxx/mhw/pull/776#issuecomment-8009230122)).
25. ~~**Ratify the 2026-12-23 amendments of [ADR-0032](0032-this-repository-is-the-single-source-of-the-working-method.md),
   *`scrum-master` keeps the sprint moving, and every escalation passes through it* and *the copy lens posts its own
   verdict*, and of [ADR-0052](0052-scrum-master-reads-the-tracker-read-only.md)**~~
   Done 2026-12-23 ([ratification](https://github.com/tedeuxx/mhw/pull/777#issuecomment-8010052782)).
26. ~~**Ratify the 2026-12-23 amendments of [ADR-0032](0032-this-repository-is-the-single-source-of-the-working-method.md),
   *how a project adjusts an mhw skill* and *clarifications to escalations, copy verdicts and tracker text*, and of
   [ADR-0015](0015-master-of-first-principles-ethical-locks-on-own-aims.md), *no project overrides the risk rule***~~
   Done 2026-12-23 ([ratification](https://github.com/tedeuxx/mhw/pull/778#issuecomment-8011237712)).
27. ~~**Ratify the second 2026-12-23 amendment of [ADR-0002](0002-automatic-semver-cut-policy.md), *one release standard for
   every project***~~
   Done 2026-12-23 ([ratification](https://github.com/tedeuxx/mhw/pull/779#issuecomment-8011501219)).
28. ~~**Ratify the 2026-12-23 amendment of [ADR-0032](0032-this-repository-is-the-single-source-of-the-working-method.md), *the
   gate's brief holds its mandate only, and reviews run in parallel***~~
   Done 2026-12-24 ([ratification](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8037483309)).
29. ~~**Ratify the mechanism in the 2026-12-23 amendment of [ADR-0031](0031-pre-authorisation-allow-list-behind-the-admin-floor.md),
   *the installed `hold-2.mjs`***~~
   Done 2026-12-24 ([ratification](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8037483309)).
30. ~~**Ratify the 2026-12-23 amendment of [ADR-0046](0046-delivery-gates-as-a-reusable-github-action.md), *the release version
   check and tag***~~
   Done 2026-12-24 ([authorization](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8038442547)).
31. ~~**Ratify the 2026-12-23 amendment of [ADR-0032](0032-this-repository-is-the-single-source-of-the-working-method.md), *a
   project adjusts an mhw skill in a section of its `AGENTS.md`***~~
   Done 2026-12-24 ([authorization](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8038442547)).
32. ~~**Ratify the 2026-12-24 amendment of [ADR-0032](0032-this-repository-is-the-single-source-of-the-working-method.md), *the
   parts of `github` that are one activity are skills of their own***~~
   Done 2026-12-24 ([authorization](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8038442547)).
33. ~~**Ratify the 2026-12-24 amendment of [ADR-0032](0032-this-repository-is-the-single-source-of-the-working-method.md),
   *`github` states each rule once, with no history***~~
   Done 2026-12-24 ([authorization](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8038442547)).
34. ~~**Ratify the 2026-12-24 amendment of [ADR-0045](0045-delivery-route-on-github-rulesets-and-a-skill.md),
   *`docs-baseline` is no longer required, and a run re-reads before it posts***~~
   Done 2026-12-24 ([authorization](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8038442547)).
40. ~~**Ratify the 2026-12-24 amendment of [ADR-0017](0017-single-source-mcp-with-secret-indirection.md), *mhw renders
   `chrome-devtools` only, and one secret declaration serves every target*, with its pointers in ADR-0041, ADR-0057 and
   ADR-0058**~~
   Done 2026-12-24 ([authorization](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8038442547)).
35. ~~**Ratify [ADR-0076](0076-local-container-sessions-are-removed-and-install-cleans-them.md)**, which supersedes
   [ADR-0067](0067-container-session-mode-install-time-default-and-runtime-adapters.md) and
   [ADR-0069](0069-firewall-layers-in-the-container-read-only-mount-and-a-copy-at-each-start.md).~~
   Done 2026-12-24 ([authorization](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8038442547)).
36. ~~**Ratify the 2026-12-24 amendment of [ADR-0032](0032-this-repository-is-the-single-source-of-the-working-method.md),
   *`workflow` says who acts next, and three parts of it are skills of their own***~~
   Done 2026-12-24 ([authorization](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8038442547)).
37. ~~**Ratify the 2026-12-24 amendment of [ADR-0032](0032-this-repository-is-the-single-source-of-the-working-method.md),
   *every agent holds its mandate only, and the builder is `software-engineer`***~~
   Done 2026-12-24 ([authorization](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8038442547)).
38. ~~**Ratify the 2026-12-24 amendment of [ADR-0032](0032-this-repository-is-the-single-source-of-the-working-method.md),
   *the other skills and both briefs state only the rule in force***~~
   Done 2026-12-24 ([authorization](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8038442547)).
45. ~~**Ratify the 2026-12-24 amendment of [ADR-0046](0046-delivery-gates-as-a-reusable-github-action.md),
   *the documentation gate is removed***~~
   Done 2026-12-24 ([authorization](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8038442547)).
46. ~~**Ratify the 2026-12-24 amendment of [ADR-0044](0044-documentation-and-dod-baseline-with-an-add-only-override.md),
   *the declared baseline and its gate are removed***~~
   Done 2026-12-24 ([authorization](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8038442547)).
47. ~~**Ratify the 2026-12-24 amendment of [ADR-0030](0030-version-key-and-one-entry-point.md),
   *the version key is removed; `status` reads the project it runs in***~~
   Done 2026-12-24 ([authorization](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8038442547)).
48. ~~**Ratify the 2026-12-24 amendment of [ADR-0057](0057-the-cli-only-distributes-six-public-commands.md),
   *each option left after the wizard is removed***~~
   Done 2026-12-24 ([authorization](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8038442547)).
49. ~~**Ratify the 2026-12-24 amendment of [ADR-0064](0064-site-analytics-read-through-a-keychain-launched-read-only-server.md),
   *the server left mhw, and install takes it out***~~
   Done 2026-12-24 ([authorization](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8038442547)).
50. ~~**Ratify the 2026-12-24 amendment of [ADR-0062](0062-the-model-graded-skills-eval-runs-locally-before-the-release-candidate.md),
   *CI runs it on every pull request, and a worse skill blocks***, `--trust-plugin` for this repository's own suite included~~
   Done 2026-12-24 ([authorization](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8038442547)). ~~**Still his:** make the environment
   `skills-eval`, limited to the branch `main`, and store the secret `CLAUDE_CODE_OAUTH_TOKEN` in it, never as a repository secret; the evals do not run before it.~~
   Done 2026-12-26 ([the first comparison of a release candidate](https://github.com/tedeuxx/phw/actions/runs/52024971117)).
51. ~~**Ratify the 2026-12-24 amendment of [ADR-0032](0032-this-repository-is-the-single-source-of-the-working-method.md),
   *every install brings the method, and the project target is removed***~~
   Done 2026-12-24 ([authorization](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8038442547)).
52. ~~**Ratify the 2026-12-24 amendments of [ADR-0015](0015-master-of-first-principles-ethical-locks-on-own-aims.md),
   *the contract is removed, and the gates that read it go with it*, and of
   [ADR-0046](0046-delivery-gates-as-a-reusable-github-action.md), *the gates that read the contract are removed***~~.
   He chose the removal in the session of 2026-12-24 ([an agent's record](https://github.com/tedeuxx/mhw/issues/700#issuecomment-8042926286));
   ~~what is missing is his own comment on [#700](https://github.com/tedeuxx/mhw/issues/700).~~
   Done 2026-12-24 ([the owner's comment](https://github.com/tedeuxx/mhw/issues/700#issuecomment-8047509846)).
53. ~~**Ratify the 2026-12-24 amendment of [ADR-0066](0066-the-content-lane-is-project-level-in-its-one-consumer.md),
   *mhw installs nothing into a project, and the held copies go***~~
   Done 2026-12-24 ([authorization](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8038442547)).
54. ~~**Ratify the 2026-12-24 amendments of [ADR-0007](0007-session-start-model-and-effort-defaults.md) and
   [ADR-0035](0035-workstation-blueprint-reconciliation.md)**, *the main session's model is an alias* and *decision 8 is
   reversed*.~~ Done 2026-12-24 ([authorization](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8038442547)).
55. ~~**Ratify the 2026-12-30 amendment of [ADR-0032](0032-this-repository-is-the-single-source-of-the-working-method.md),
    *the act asked of the owner depends on what the base branch requires*** ([#811](https://github.com/tedeuxx/phw/issues/811)).~~
    Done 2026-12-30 ([the owner's comment](https://github.com/tedeuxx/phw/pull/902#issuecomment-8231604166)).
56. **Accept the 2026-12-31 amendment of [ADR-0062](0062-the-model-graded-skills-eval-runs-locally-before-the-release-candidate.md),
    *the cases of the brief test each version's own brief*** ([#910](https://github.com/tedeuxx/phw/issues/910)).
57. **Ratify [ADR-0090](0090-a-workflow-writes-the-owners-github-project-with-a-token-of-his.md)**
    ([#913](https://github.com/tedeuxx/phw/issues/913)): a workflow writes the sprint's GitHub Project with a token that only `main`
    can use. **Also his:** choose whose token, create it, and store it in the environment `sprint-project`:
    after the release that carries the workflow, and both in one sitting, because the page in #928 stops once the environment exists.
58. ~~**Accept the 2027-01-02 amendment of [ADR-0044](0044-documentation-and-dod-baseline-with-an-add-only-override.md),
    *a test in the project's own suite compares a document's lists*** ([#929](https://github.com/tedeuxx/phw/issues/929)).~~
    Done 2027-01-02 ([the record of his choice](https://github.com/tedeuxx/phw/issues/929#issuecomment-8307962975)).
59. ~~**Accept the 2027-01-02 amendment of [ADR-0013](0013-hitl-escalation-calibration.md), *context and consequence first***
    ([#898](https://github.com/tedeuxx/phw/issues/898)): every message opens with them, and cost is a share of the weekly allowance.~~
    Done 2027-01-02 ([the record of his choice](https://github.com/tedeuxx/phw/issues/898#issuecomment-8309827964)).
60. ~~**Accept the 2027-01-02 amendment of [ADR-0084](0084-phw-publishes-what-a-run-cost-at-list-price.md), *each model keeps its own estimate,
    and the cost of input is split by agent*** ([#888](https://github.com/tedeuxx/phw/issues/888), [#864](https://github.com/tedeuxx/phw/issues/864)).~~
    Done 2027-01-02 ([the record of his choice](https://github.com/tedeuxx/phw/issues/864#issuecomment-8309886017)).
61. ~~**Accept the 2027-01-02 amendment of [ADR-0089](0089-the-closing-rites-file-issues-by-agreement.md), *the review also
    says what was delivered*** ([#912](https://github.com/tedeuxx/phw/issues/912)).~~
    Done 2027-01-02 ([the record of his choice](https://github.com/tedeuxx/phw/issues/912#issuecomment-8309920160)).
62. ~~**Accept the 2027-01-02 amendment of [ADR-0041](0041-mcp-active-set-native-switch-off-per-harness.md), *a plugin server is
    denied by its name*** ([#946](https://github.com/tedeuxx/phw/issues/946)).~~
    Done 2027-01-02 ([the record of his choice](https://github.com/tedeuxx/phw/issues/946#issuecomment-8309880006)).

## Index

<!-- adr-index:begin (generated by `node docs/adr/generate-index.js`; do not edit by hand) -->
| Record | Title | Status |
| --- | --- | --- |
| [0001](0001-record-decisions-as-madr.md) | Record significant decisions as MADR-format ADRs | accepted |
| [0002](0002-automatic-semver-cut-policy.md) | Automatic numeric SemVer on merge, with a cut policy for a policy-set artifact | accepted |
| [0003](0003-distribution-requirements-access-modes.md) | Distribution requirements: supported access modes | accepted |
| [0004](0004-stoic-ethical-foundation.md) | The firewall's ethical foundation: Stoic ethics | accepted |
| [0005](0005-detection-response-hitl-without-log.md) | On detection: human-in-the-loop only, no auditable record on the workstation | accepted |
| [0006](0006-coverage-scope-all-agent-surfaces.md) | Coverage scope: every agent surface of both vendor families, not only the CLIs | accepted |
| [0007](0007-session-start-model-and-effort-defaults.md) | Standardise the session-start default model and reasoning effort per surface | accepted |
| [0008](0008-personal-workstation-no-confidential-persistence.md) | The reference workstation is personal: no persistence of employer or client confidential data | accepted |
| [0009](0009-what-is-mine-individual-knowledge-vs-third-party-property.md) | What is mine: individual knowledge vs third-party property | accepted |
| [0010](0010-global-brief-rendered-to-each-harness.md) | One global brief, rendered from a single source to each harness's user-level location | accepted |
| [0011](0011-clipboard-prompt-anonymisation.md) | Clipboard-borne prompts are anonymised and cleaned of employer and client references, automatically | superseded by 0033 |
| [0012](0012-operational-judgement-delegated-to-the-harness.md) | Operational judgement is delegated to the agent harness, to minimise human error | accepted |
| [0013](0013-hitl-escalation-calibration.md) | HITL escalation calibration: one generic policy, an owner overlay, and a user-level guard where a harness can carry one | accepted |
| [0014](0014-purpose-boundary-firewall-vs-plugin.md) | Purpose boundary: this repository is the firewall, the plugin is the way of working | accepted |
| [0015](0015-master-of-first-principles-ethical-locks-on-own-aims.md) | Master of first principles: ethical locks on the owner's own aims | accepted |
| [0016](0016-user-level-deny-floor-rendered-per-harness.md) | A generic user-level deny floor, rendered per harness | accepted |
| [0017](0017-single-source-mcp-with-secret-indirection.md) | One MCP definition, rendered per surface, with credentials read from the OS secret store at launch | accepted |
| [0018](0018-portable-personal-profile-and-unified-harness-management.md) | Portable personal profile and unified harness management | accepted |
| [0019](0019-paced-conversation-and-three-path-decisions.md) | Paced conversation and three-path decisions at user level | accepted |
| [0020](0020-desktop-preference-convergence.md) | Converge Claude and Codex desktop user preferences | accepted |
| [0021](0021-workspace-session-intake-and-ci-publication.md) | Workspace session intake and CI publication at improvement-session completion | accepted |
| [0022](0022-restart-after-active-customization-changes.md) | Restart after active customization changes | accepted |
| [0023](0023-breaking-glass-all-layers-native-switch.md) | Total breaking glass: every hook layer off through each harness's native switch | accepted |
| [0024](0024-breaking-glass-per-layer-expiring-switches.md) | Breaking glass: one expiring, root-owned switch per hook protection layer | superseded by 0028 |
| [0025](0025-hook-layers-in-the-native-admin-layer.md) | Hook layers in each harness's native admin layer (workstation v2) | accepted; parts superseded by 0028 |
| [0026](0026-four-distribution-layers-rubric.md) | Four distribution layers and the rubric that places each artifact | accepted |
| [0027](0027-native-carrier-per-component-from-the-enforcement-matrix.md) | Each component class uses the native carrier the enforcement matrix names | accepted |
| [0028](0028-remove-restart-guard-and-expiring-switches-os-privilege-only.md) | Remove the restart guard and the expiring switches; OS privilege is the only way to turn a hook off | accepted |
| [0029](0029-provenance-stamp-in-every-installed-file.md) | A provenance stamp (release and commit) in every installed file, checked by `--check` | accepted |
| [0030](0030-version-key-and-one-entry-point.md) | A per-project version key, checked by instruction and by `./workstation status`, behind one entry point | accepted |
| [0031](0031-pre-authorisation-allow-list-behind-the-admin-floor.md) | Pre-authorise the inner loop at user level, widened only behind the admin deny floor | accepted |
| [0032](0032-this-repository-is-the-single-source-of-the-working-method.md) | This repository is the single source of the working method, rendered into each agent harness's native user-level carriers | accepted |
| [0033](0033-paste-cleaning-wrapper-primary-hook-safety-net.md) | Paste cleaning: the wrapper cleans first, the prompt hook is the safety net | accepted; superseded by 0047 |
| [0034](0034-npm-distribution-from-github-by-tag.md) | Distribute the workstation through npm, installed from GitHub by tag | accepted |
| [0035](0035-workstation-blueprint-reconciliation.md) | Reconcile the workstation harness blueprint item by item | accepted |
| [0036](0036-kiro-shared-deny-floor-permissions-yaml.md) | Kiro IDE and Kiro CLI share one deny floor in the user-level permissions.yaml | accepted |
| [0037](0037-agents-md-is-the-only-root-brief.md) | AGENTS.md is the only root brief in every repository the owner authors | accepted |
| [0038](0038-chrome-devtools-mcp-at-user-scope-bounded-by-origin.md) | A `chrome-devtools` MCP server at Claude Code user scope, ~~bounded by origin~~ | accepted |
| [0039](0039-codex-managed-daemon-version-and-headroom.md) | Review Codex daemon descriptor configuration without managing it | accepted |
| [0040](0040-presence-conditioned-secret-renewal-through-the-browser.md) | With the owner present, the agent may create or renew a secret through his browser | accepted |
| [0041](0041-mcp-active-set-native-switch-off-per-harness.md) | The MCP active set, turned off natively in each agent harness outside it | accepted |
| [0042](0042-node-pty-vendored-for-the-paste-wrapper.md) | node-pty 1.1.0, vendored with its macOS prebuilds, is the paste wrapper's pty | accepted; superseded by 0047 |
| [0043](0043-backlog-grooming-batch-confirmation-and-scrum-for-mhw.md) | Backlog grooming closes and rewrites the owner's Issues on one batch confirmation, and mhw runs scrum | accepted; amended 2026-12-28: the scrum sprint gets a due date (ADR-0087) |
| [0044](0044-documentation-and-dod-baseline-with-an-add-only-override.md) | A declared documentation baseline kept current by every merge request, and an add-only test/DoD override | accepted; amended 2027-01-02: a test may compare a list of a document with the files that define it |
| [0045](0045-delivery-route-on-github-rulesets-and-a-skill.md) | The delivery route on GitHub rulesets and a skill; the review verdicts as commit statuses | accepted |
| [0046](0046-delivery-gates-as-a-reusable-github-action.md) | The delivery gates, the contract validator and the documentation baseline check as one reusable GitHub Action | accepted |
| [0047](0047-third-party-terms-judged-by-the-model.md) | Third-party terms are judged by the model; no term list, no salt, no `mhw add-term` | accepted; parts superseded by 0072 |
| [0048](0048-the-baseline-renders-the-gh-api-rules.md) | The baseline renders the `gh api` rules; the floor's write-method denies and `mhw milestone` leave | accepted |
| [0049](0049-editorial-harness-ongoing-book-and-visual-pair.md) | The editorial harness writes the site as an ongoing book, signed `THIS IS WHAT I THOUGHT`, with a cover and a reflective footer on every article | accepted |
| [0050](0050-one-node-runtime.md) | One runtime, Node, held by a CI check | accepted |
| [0051](0051-install-detects-the-machine-it-runs-on.md) | `mhw install` detects the machine it runs on: the harnesses present, root, and a Claude Code cloud VM | accepted |
| [0052](0052-scrum-master-reads-the-tracker-read-only.md) | `scrum-master` reads the tracker itself, read-only, narrowed where the harness can | accepted |
| [0053](0053-install-records-every-write-in-a-journal.md) | `mhw install` records every write in a journal, and `mhw status` names a run that stopped part-way | accepted |
| [0054](0054-the-method-removes-local-git-paths-proven-merged.md) | The method removes local git paths proven merged, never forced, under the owner's confirmation | accepted |
| [0055](0055-windows-through-wsl-or-git-bash.md) | Windows means WSL or Git Bash; the native Windows installer is removed | accepted |
| [0056](0056-sprint-admission-is-offered-to-the-owner-never-automatic.md) | Sprint admission is offered to the owner, never automatic | accepted; amended 2026-12-28: ADR-0087 retires the offer and keeps never automatic |
| [0057](0057-the-cli-only-distributes-six-public-commands.md) | The mhw CLI only distributes: six public commands and two documented internals | accepted |
| [0058](0058-chrome-devtools-is-the-one-browser-tool.md) | `chrome-devtools` is the one browser tool, in Claude Code, Codex and Kiro | accepted |
| [0059](0059-a-local-mcp-server-over-a-claude-ai-connector-where-it-covers.md) | A local MCP server over a claude.ai connector, where the server covers the capability | accepted |
| [0060](0060-one-tool-per-capability-github-through-gh-only.md) | One tool per capability; GitHub only through `gh` | accepted |
| [0061](0061-the-plugin-is-a-mirror-of-the-method.md) | The method's agent briefs name tadeumendonca-skills as its plugin-form mirror, and the evidence their old notice carried lives here | accepted |
| [0062](0062-the-model-graded-skills-eval-runs-locally-before-the-release-candidate.md) | The model-graded skills eval runs locally before the release candidate, and only informs | accepted; amended 2026-12-31: the cases of the brief test each version's own brief, and a change of the brief starts the comparison; 2026-12-31 amendment proposed |
| [0063](0063-cleanup-clears-regenerable-caches-dangling-images-and-holds-old-backups.md) | `/cleanup` clears regenerable caches and dangling images, and holds old backups instead of deleting them | accepted |
| [0064](0064-site-analytics-read-through-a-keychain-launched-read-only-server.md) | Site analytics are read through a read-only MCP server the Keychain launcher starts | accepted |
| [0065](0065-product-lead-keeps-the-method-core-and-a-consumer-carries-its-market-side.md) | `product-lead` keeps the method-wide core, and a consuming project carries its market side as a rule in its own brief | accepted |
| [0066](0066-the-content-lane-is-project-level-in-its-one-consumer.md) | The content lane is project-level in its one consumer, and a moved name's user copy stays until its project copy is in place | accepted |
| [0067](0067-container-session-mode-install-time-default-and-runtime-adapters.md) | Container session mode, an install-time default, one runtime-neutral definition and per-runtime adapters | accepted; superseded by 0076 |
| [0068](0068-a-local-pass-marker-at-the-head-is-a-review-precondition.md) | A local-pass marker at the head is a review precondition, from a native-architecture container and the host | superseded |
| [0069](0069-firewall-layers-in-the-container-read-only-mount-and-a-copy-at-each-start.md) | The firewall layers in the container, a read-only host mount and a copy at each start | accepted; superseded by 0076 |
| [0070](0070-agents-may-make-the-tracker-acts-through-gh-api.md) | Agents may make the tracker acts through `gh api`; merges stay the owner's | accepted |
| [0071](0071-a-cloud-session-proposes-its-own-setup-script-at-the-latest-release.md) | A cloud session proposes its own setup script at the latest release | accepted |
| [0072](0072-listed-terms-matched-locally-the-model-judge-retired.md) | Listed third-party terms are matched locally on Claude Code; the model judge is retired | accepted |
| [0073](0073-connector-acts-are-ruled-by-effect.md) | Connector acts are ruled by effect | accepted |
| [0074](0074-codex-and-kiro-are-retired-and-their-files-cleaned.md) | Codex and Kiro are retired, and install cleans what earlier releases wrote | accepted |
| [0075](0075-claude-codes-changelog-and-validator-are-followed-at-their-latest.md) | Claude Code's changelog and validator are followed at their latest version | accepted |
| [0076](0076-local-container-sessions-are-removed-and-install-cleans-them.md) | Local container sessions are removed, and install cleans what earlier releases wrote | accepted |
| [0077](0077-the-baseline-brief-in-the-managed-layer-personal-rules-in-the-profile.md) | The baseline brief goes to the managed layer, and personal rules go to the profile | accepted; amended 2026-12-27: with no profile named a new machine gets none, and an installed one keeps the profile its brief records |
| [0078](0078-mhw-is-renamed-phw-with-one-major-of-alias.md) | mhw is renamed phw, with `mhw` kept as an alias for one major | accepted |
| [0079](0079-a-generated-plugin-carries-phw-into-project-threads.md) | A generated plugin carries phw into claude.ai project threads | accepted; amended 2026-12-29: a second hook exception |
| [0080](0080-the-gate-decides-releases-and-lens-escalations-in-this-repository.md) | The gate decides releases and lens escalations in this repository | accepted |
| [0081](0081-releases-are-also-reviewed-in-visible-jobs-that-clear-no-merge.md) | Releases are also reviewed in visible jobs on GitHub Actions, which clear no merge | proposed |
| [0082](0082-a-merge-that-publishes-to-production-waits-for-the-owner.md) | A merge that publishes to production waits for the owner | accepted |
| [0083](0083-the-basic-package-is-a-plugin-of-its-own.md) | The basic package is a plugin of its own, and its welcome is a lesson | proposed |
| [0084](0084-phw-publishes-what-a-run-cost-at-list-price.md) | phw publishes what each run cost at list price, and other projects publish no cost and no split by agent | accepted |
| [0085](0085-a-review-stays-valid-when-only-the-base-moved.md) | A review stays valid when only the base moved | accepted |
| [0086](0086-a-status-for-a-ready-issue-and-a-build-worklog.md) | A commit status says whether a slice has a ready Issue and a build worklog | accepted; amended 2026-12-30: rc/next requires the status, applied by the owner and so accepted on 2026-12-31 |
| [0087](0087-a-scrum-sprint-runs-week-by-week.md) | A scrum sprint runs week by week, and stops only for a verdict that waits for the owner | accepted |
| [0088](0088-the-push-hook-asks-for-a-ready-issue.md) | The plugin's push hook asks for a ready Issue | accepted |
| [0089](0089-the-closing-rites-file-issues-by-agreement.md) | The sprint review and the retrospective file Issues by agreement, and write no files | accepted |
| [0090](0090-a-workflow-writes-the-owners-github-project-with-a-token-of-his.md) | A workflow writes the owner's GitHub Project, with a token that only `main` can use | proposed |
<!-- adr-index:end -->
