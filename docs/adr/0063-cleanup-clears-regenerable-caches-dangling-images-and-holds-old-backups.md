# ADR-0063: `/cleanup` clears regenerable caches and dangling images, and holds old backups instead of deleting them

- **Status:** ~~proposed~~ accepted (ratified by the owner on 2026-12-19, [«sim, ratifico a ADR-0063»](https://github.com/tedeuxx/mhw/issues/692#issuecomment-7870234870))
- **Deciders:** the owner, through the requirement he answered (*all classes, one confirmation, proof per
  item*, PRD section 2.2) and the acceptance criteria of [#436](https://github.com/tedeuxx/mhw/issues/436);
  the definitions below are the agents', for his ratification; written by the developer lane for #436
- **Date:** 2026-12-09
- **Requirements:** [`docs/mhw-product-requirements-document-blueprint-import-concepts.md`](../mhw-product-requirements-document-blueprint-import-concepts.md),
  section 2.2

## Context and problem

[ADR-0054](0054-the-method-removes-local-git-paths-proven-merged.md) decided how the method removes local
git paths, and left the other three classes of PRD section 2.2 to the next Issue: tool caches, unused
container images and old harness-config backups. #436 asks that each appears in the same scan, is removed
under the same single confirmation, that only regenerable or unused items are removed, that backups are
moved to a restorable hold rather than deleted, and that a test asserts no file content is read. Its seam
keeps the container images of the portable suite ([#442](https://github.com/tedeuxx/mhw/issues/442)).

The estimate's review named the open terms: "regenerable cache" is undefined, what counts as an unused
image depends on the engine, and the hold must be restorable. Each is a new act on local paths and on a
container engine, so it passes the significance gate (a new tool class).

## Decision drivers

- Nothing that is not regenerable or unused is removed, and nothing a later restore may need is lost.
- No step reads a file's content: a backup can hold the owner's own settings, a cache can hold anything a
  tool downloaded.
- The same proof and confirmation shape as the git classes, so `/cleanup` stays one command.
- No dependency on a name #442 has not chosen yet.

## Considered options

1. **Closed definitions, each tool's own unforced removal, backups renamed into a hold (chosen).**
   - *Caches:* a closed list (npm, pip, the Go build cache). Regenerable means the tool rebuilds the cache
     on demand and its own clean command removes that cache and nothing else. Homebrew is left out: its
     clean command also removes old installed versions. npm's `--force` is the one forced command it runs
     (git and container removals are never forced); npm requires it as an acknowledgement and it overrides
     no refusal about other data. The scan measures what each clean removes: npm's `CACHE/_cacache` (its
     clean leaves `_logs` and `_npx`), and at most the whole cache for pip and Go; the report gives the
     before-and-after difference.
   - *Images:* `podman` when present, otherwise `docker`. An image is removed only when it is dangling (no
     name or tag) and no container, running or stopped, uses it; removal is an unforced `image rm`, never
     a `prune`. A tagged image is never a candidate, so #442's images are kept **provided #442 tags them**:
     that is a constraint this record places on #442, stated here and not on that Issue. Whether an image
     pulled by digest only is dangling differs by engine and was not measured on a real engine.
   - *Backups:* the `.pmhwc-…backup` files `mhw install` keeps, in HOME (depth 1) and the three harness
     directories (depth 4, a root that is a symbolic link followed with `find -H`), **except the MCP
     configuration backups** (`~/.claude.json`, the Codex `config.toml`, the Kiro `settings/mcp.json`, with
     the `.pmhwc-backup` and `.pmhwc-mcp-policy-backup` suffixes): `mhw mcp render --scan` reads those to
     report a plain-text credential, and one moved to the hold would hide it from that scan (PR #659's
     lens measured exactly that). Old means its status changed before the journal directory's modification time,
     when the newest install run opened its file, so the backups that run's roll-back reads are kept; with
     no journal, a backup changed in the last day is kept. An old backup is renamed with `mv -n` into
     `<STATE>/<project>/cleanup-hold/<UTC time>/<its absolute path>` (STATE is `$XDG_STATE_HOME` when
     absolute, otherwise `~/.local/state`, the install journal's own rule), only on the
     same filesystem, and restored with the reverse `mv -n`.
   *Trade-off:* frees less than the broad commands would (other caches, tagged but unused images), and the
   backup class frees nothing on disk until the owner empties the hold.
2. **The engines' and tools' broad cleaners (`image prune -a`, `system prune`, `brew cleanup`).**
   *Rejected:* `image prune -a` removes every image without a container, which would include the
   portable suite's image whenever no container of it exists (a container run with `--rm` leaves none);
   `brew cleanup` removes installed versions, which are not a cache.
3. **Delete old backups by age.** *Rejected:* the Issue asks for a restorable hold, and the newest install
   run's roll-back reads its own backups whatever their age.
4. **Find the in-use images by reading the repository's pinned image references.** *Rejected:* it reads
   file content, and #442 has not named its image yet; the dangling rule needs neither.

## Decision outcome

Option 1, carried by `method/commands/cleanup.md` (section *The other classes: proof per item*, and the
scan, removal and report steps). `test/method/cleanup-other-classes.test.js` runs the command's own lines
in a throwaway HOME, with every item file unreadable (mode 000) and a container engine stub: a step that
read a file's content would fail or print it.

## Consequences

- Good: each removal is the tool's or engine's own command for one item, and the engine itself refuses an
  image a container uses; the hold's `mv -n` never overwrites.
- Good: the test's "no content read" check has two halves. Behavioural: the scan, removal and move steps
  the test replays succeed on unreadable (mode 000) items and print no item's marker. Static: every code
  span in the new classes' scan, removal and report text is one of the stated command lines or a name,
  flag or path token, so a content-reading command written there as a code span goes red; measured with
  `sed -n 1p HELD`, `npm cache verify`, `wc -c HELD` and `shasum -a 256 HELD` appended to the hold step,
  all red. What it does not prove: a content read described in prose without a code span, or a session
  running a command the text does not name.
- Bad: every rule is an instruction. Nothing stops a session running a container engine's `prune`, a
  forced `image rm` or another tool's cache command; the deny floor lists none of them (it does list
  other forced and pruning git and `rm` prefixes, which this command never runs).
- Bad: clearing a cache while an install by the same tool runs may make that install fail.
- Bad: the hold grows until the owner empties it; this command never deletes from it.
- Bad: the "old" test reads the journal directory's modification time; anything else that changes that
  directory moves the line. Today only an install run's opening (and its pruning of older runs) does.

## Links

- [#436](https://github.com/tedeuxx/mhw/issues/436): `/cleanup`, other classes.
- [ADR-0054](0054-the-method-removes-local-git-paths-proven-merged.md): the git classes.
- [ADR-0053](0053-install-records-every-write-in-a-journal.md): the install journal and its roll-back.
- [#442](https://github.com/tedeuxx/mhw/issues/442): the portable suite's container.
