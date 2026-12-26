---
# managed-by: personal-multi-harness-workstation-configuration; source: method/skills/versioning/SKILL.md; plugin phw; do not edit, re-run the installer
name: "versioning"
description: "Set a project's version and release it: which `semver:` label a pull request takes, the version commit, `.bumpversion.toml`, release notes, and a failed or repeated release run. Use before labelling a pull request, setting a version or re-running a release. Not for the release workflow's wiring (see github-actions)."
user-invocable: false
metadata:
  purpose: "give every project one release standard, so that a version is chosen once, travels in the pull request, and is never pushed to the trunk or bumped twice"
---

One release standard for every project.

**Scheme:** `MAJOR.MINOR.PATCH` only, with **no `-dev` or other pre-release suffix**.
`VERSION` starts at `0.1.0`. Tags are `vX.Y.Z`. Same scheme in every repo, never a per-repo variant.

## The standard

**Every project releases the same way: the version travels in the pull request, and nothing is pushed to the trunk.**

1. **Every pull request into the trunk carries exactly one `semver:major|minor|patch` label**, set by the agent that
   opens it. It bumps that part and resets the lower ones.
2. **The version changes in that pull request**, in one commit: the trunk's version plus the label. Where the project has
   an integration branch, only the release candidate carries it, and the commit is made on the integration branch.
3. **A required check refuses a version that is not the trunk's plus the label**, a missing label and a second one. The
   branch must be up to date with the trunk to merge, or two open pull requests carry the same number: the later one
   takes in the trunk and sets its version again.
4. **After the merge, a job tags the merge commit and publishes the release, with its own token.** It never pushes to a
   branch, and running it again changes nothing.
5. **A project that deploys does it in the same run, after the tag, from the merge commit, and only while that commit is
   still the trunk's tip.** An older merge, re-run late, is tagged and published but never deployed: it would put old code
   and old infrastructure over newer ones. The run says so and names the tip, whose own run deploys.
6. **Whoever merged checks that the tip's run finished its deploy**, and re-runs it when it was cancelled or failed.
   Nothing else deploys the tip. If the tip has no such run, stop and tell the owner.

**A project whose release workflow still pushes a version commit to its trunk has not moved to this standard.** Keep its
release workflow, its labels, its credential and its protection bypass exactly as they are, and add no version commit to
its pull requests. Before any re-run, look at what the first run did: the version commit, the tag or the release may
already exist, and a second run can bump twice. Change any of this only in the one pull request that moves the whole
release.

**An automatic dependency update cannot set the version.** An agent adds the label and the version commit to that pull
request before the review. This is not tested yet: try it on one such pull request before a project depends on it.

**The part.** **major** for a breaking change (something a consumer must change), **minor** for an incremental feature,
**patch** for a bug fix or a change with no behaviour change (docs, tests, CI). Where a repository records its own cut
policy, that policy decides the label. A pull request that bundles several changes, such as a release candidate, carries
the largest part among them.

## The version files and the script

`.bumpversion.toml`, at the repository's root, holds the version and the list of files that carry it. **The delivery gates
Action applies the rule in every project**: gate `version` is the required check, and gate `version-tag` makes the tag
after the merge. `/github-actions` has the wiring. phw itself runs the same script, `src/commands/release-bump.js`,
from its own checkout.
```toml
[tool.bumpversion]
current_version = "0.1.0"
parse           = "(?P<major>\\d+)\\.(?P<minor>\\d+)\\.(?P<patch>\\d+)"
serialize       = ["{major}.{minor}.{patch}"]     # numeric only, no pre-release part
tag             = true
tag_name        = "v{new_version}"
commit          = true
message         = "bump: {current_version} → {new_version}"
tag_message     = "bump: {current_version} → {new_version}"
allow_dirty     = false

[[tool.bumpversion.files]]
filename = "VERSION"
search   = "{current_version}"
replace  = "{new_version}"
```
Add a `[[tool.bumpversion.files]]` entry per file that **also** carries the version (`package.json`, an OpenAPI document,
a plugin manifest), so they change in the same commit. A published API contract's version equals the version of the
repository that ships it, generated from it at build time, never typed twice. An entry leaves the list only when its
file is deleted or no longer has a version there.

**The version commit in another project is made by hand**: change the version in `.bumpversion.toml` and in every file it
lists, in one commit. A refusal of the check names the version to write. Do not copy phw's script into a project: the copy
ages.

## Release notes

The merge to the trunk creates a GitHub Release for the tag. GitHub writes its notes from the merged pull requests
(`--generate-notes`), so **a pull request's title is its line in the notes**: write `type: subject`, as in a commit.

**CI cuts the release; an agent does not.** `gh release create`, `edit`, `delete` and `upload` are in the deny floor. Pushing a
tag is not: auto mode's own rules and this instruction hold it, so never push a tag by hand.

## The release's merge commit returns to the integration branch

It exists only on the trunk. Where the project has an integration branch, the pull request that sets the next version
also merges the trunk into it.
