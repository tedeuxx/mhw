# ADR-0078: mhw is renamed phw, with `mhw` kept as an alias for one major

- **Status:** accepted (the owner's [approval on PR 801](https://github.com/tedeuxx/phw/pull/801#issuecomment-8101943787), 2026-12-26)
- **Deciders:** the owner, in his project thread of 2026-12-26 ("it materialises the governance (harness workstation in
  the name), within the right scope (personal)", translated); written by Claude
- **Date:** 2026-12-26
- **Amends:** [ADR-0034](0034-npm-distribution-from-github-by-tag.md) (the npm package's name and the repository it comes from)

## Context and problem

The name mhw stood for a multi-harness managed workstation. The product supports Claude alone since revision 6, and
since revision 7 it is a governance reference that one person adopts for their own machine (PRD, section 0c). The name
says neither. The owner chose phw, personal harness workstation.

The name is a public interface: a command people type, an npm package, a repository URL in install lines and in cloud
setup scripts, and an environment variable the owner filled by hand.

## Decision drivers

- No protection may stop in silence because a name changed.
- An install line, a script or a habit that says `mhw` keeps working for a while, and says what to change.
- What an earlier release wrote on a machine is still recognised, so update and uninstall still find it.

## Considered options

1. **Rename the command, the package and the repository together, with `mhw` as an alias for one major.** One migration.
   npm refuses the new package while the old one owns the `mhw` command, so one step removes the old package.
2. **Rename the command now and the package when the alias goes.** `mhw update` would cross the rename alone. Rejected:
   the old name stays in every npm path and command until then, and there are two migrations to explain.
3. **Rename everything, the folders and marks on disk included.** Rejected: see below.

## Decision outcome

Option 1, in a major release.

- **The command and the npm package are `phw`.** The package also has `mhw`, which prints one line on stderr and runs the
  same program. It is removed in the next major.
- **`npx -y github:tedeuxx/phw install` crosses the rename alone:** after the confirmation it removes the former package,
  then installs this one. `mhw update` to this release stops at npm's `EEXIST` and changes nothing.
- **The names on disk stay.** The directories and the `managed-by` mark never said mhw: they carry
  `personal-multi-harness-workstation-configuration`, from before it. The backup suffix `.pmhwc-` stays too. They are how
  update, check and uninstall know their own files, nobody types them, and two of the directories belong to root.
- **`PHW_BLOCK_TERMS` replaces `MHW_BLOCK_TERMS`, and both are read**, their terms added together. The other variables are
  internal or for tests, and have only the new name.
- **A project's section `## Adjustments to mhw skills` still counts**, under either name.
- **Records keep the old name:** the decision records, the reviews, the retrospectives and the recorded test files. The
  test helper `renamed` translates a recorded file as it is read.

## Consequences

- Good: one name for the command, the package, the repository and the documents.
- Bad: an install that is updated with `npm install -g` or `mhw update` needs `npm uninstall -g mhw` first.
- Bad: the directory names on disk still do not match the command.
- The order matters: the owner renames the repository first, then v13.0.0 is released. The links that say
  `tedeuxx/phw` need the first; the install lines need both.
- Bad: GitHub redirects the old repository URL only while no other repository takes the old name.
- Bad: GitHub [does not redirect an Action](https://docs.github.com/en/repositories/creating-and-managing-repositories/renaming-a-repository)
  of a renamed repository. A project that names `tedeuxx/mhw/actions/delivery-gates` must change to `tedeuxx/phw`. A search of the owner's
  repositories on 2026-12-26 found none.
