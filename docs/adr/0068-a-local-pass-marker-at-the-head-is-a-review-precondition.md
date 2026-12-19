# ADR-0068: A local-pass marker at the head is a review precondition, from a native-architecture container and the host

- **Status:** ~~proposed~~ superseded by the owner's ruling of 2026-12-19 ([«Superar pelo CI»](https://github.com/tedeuxx/mhw/issues/692#issuecomment-7870284985)): under the PRD's revision 5, decision 5, the CI regression stack is the mandatory evidence; the local pass becomes optional and leaves the `quality-assurance` gate ([#699](https://github.com/tedeuxx/mhw/issues/699))
- **Deciders:** the owner, through Issue [#442](https://github.com/tedeuxx/mhw/issues/442) (its acceptance
  criteria ask for this record) and his intake ruling of 2026-12-05 on it (*"Reusar o #620"*, reuse #620,
  which this record does not do yet: see option 4), and his ruling of 2026-12-11 on PR #666 (*"Isentar a
  nuvem"*, see the amendment); written by the builder of #442
- **Date:** 2026-12-11

## Context and problem

CI is the only place the suite runs with the versions the rulesets trust: the `node` job of
`.github/workflows/tests.yml` runs `npm run typecheck` and `npm test` with Node 26.13.1 on `ubuntu-latest`,
`macos-latest` and `windows-latest`. A slice reaches CI only after a push, so a failure that only Linux
shows costs a push, a CI round and often a review round. The station is an Apple-silicon Mac with a
different Node (v25.9.0 on 2026-12-11), so a local `npm test` is neither CI's OS nor CI's Node.

The review gate had no evidence of a local run either. #442 asks for three things: a container at the
station's native CPU architecture that pins CI's OS and tool versions, one command that runs the portable
suite in it and the macOS-specific suite on the host, and a marker on the pull request, naming the head
SHA, that `quality-assurance` requires. It passes the significance gate: it changes what the review gate
requires before it merges, and it adds a tool class (a container image) to the development route.

## Decision drivers

- The local run tests exactly the commit the marker names, never a working tree.
- No emulation: an emulated container is slow, and it would test a different machine code path from both
  the station and CI's arm64 runners.
- ~~Podman and Docker both work~~ Podman and Docker are driven through the subcommands they share, with no
  per-runtime branch. *(Amended 2026-12-11: Podman 5.7.1 is measured on the station; Docker is written
  and not measured.)*
- The gate's requirement cannot be lifted by the diff it is reviewing.
- Nothing in the local run reaches the owner's real home, keychain or agent harness configuration.

## Considered options

1. **A digest-pinned Ubuntu image with CI's Node, run at the host architecture; the macOS-specific files
   on the host with CI's Node; a marker naming the head; the gate requires it where the base's delivery
   policy declares it (chosen).** `test/portable/Containerfile` pins `ubuntu:24.04` (the release
   `ubuntu-latest` names today) by its multi-architecture index digest and installs Node 26.13.1 from
   nodejs.org against its published SHA-256. `test/portable/run.js` bundles HEAD (with its `origin/*`
   refs and tags, which the suite's base-revision arms read), streams the bundle into the container on
   stdin, which clones it and runs `npm ci`, `npm run typecheck` and `npm test` as a non-root user with
   `CI=true`; it refuses the run when the container's `uname -m` is not the host's. It then clones the
   same bundle on the host and runs the files `test/portable/boundary.json` lists with Node 26.13.1
   downloaded and verified the same way, under a throwaway HOME and TMPDIR and an environment of PATH,
   LANG and `CI=true` only. Only when both pass does it write the marker. Trade-off: two legs, a few
   minutes per run, a stale marker on every moved head, and Ubuntu's archive tools are not version-pinned.
2. **Everything on the host, with CI's Node only.** Rejected: it does not reproduce Linux at all, and
   Linux-only failures (GNU tools, `/bin/sh` as dash, case-sensitive paths) are the class a local run
   most needs to catch.
3. **An `amd64` container, matching the GitHub-hosted `ubuntu-latest` architecture.** Rejected: on
   Apple silicon it runs under emulation, several times slower, and the issue rules emulation out.
   CI's `ubuntu-latest` leg stays the x86-64 evidence.
4. **Reuse #620's runtime adapter and image now, as the owner ruled at intake.** Not done in this slice:
   #620 is being built at the same time and is not on `rc/next`, so there is nothing to reuse yet. The
   divergences #620's adapter covers (socket path, rootless user mapping, bind mounts) do not arise here,
   because the source travels on stdin and nothing is mounted; and #620's image carries the agent
   harnesses, not the test toolchain. Whether to fold this runner onto #620's adapter once it lands is
   left open to the owner rather than decided here.
5. **The gate runs the suite itself instead of reading a marker.** Rejected: it adds minutes to every
   gate round, and the gate may run where no container runtime or Mac is available. The gate may still
   run the command when it moved the head itself.
6. **A marker that carries forward across a moved head, as the lens marker does under conditions.**
   Rejected: the lens marker attests a review of harness paths, which a later diff may not touch; this
   marker attests a test run, which any change to the tree can invalidate.

## Decision outcome

Option 1. The repository declares the requirement in `workspace/session-policy.json` (`local_pass`: the
command and the envelope). The gate brief (`method/agents/quality-assurance.md`, section *Where the
repository declares a local pass, its marker must name the head*) reads the declaration from the pull
request's base, selects the newest comment whose line 1 is the envelope and requires its line 2 to be
`head: ` and the forty-character head it reviews; missing or stale is `REQUEST-CHANGES` naming the
command. *(Amended 2026-12-11, below: only comments by the declared account count, and a PR built in a
cloud session is exempt.)* The marker body is:

```
<!-- local-pass: portable-suite -->
head: <the full 40-character HEAD the run tested>
container: <architecture, base, node, runtime>: <node:test counts>
host: <architecture, node, file count>: <node:test counts>
command: node test/portable/run.js
```

**The boundary, file by file.** The portable leg runs the whole suite, as CI's Ubuntu leg does. The macOS
leg runs the files whose own text, or a test-local module they import, names `darwin`: the files whose
expectations branch on macOS, plus four that inject the macOS branch and would pass anywhere.
`macosFiles()` derives the list and the test fails when `boundary.json` disagrees with it in either
direction, so a new macOS-branching file cannot be left out silently. Not run locally, and listed as such:
the real-keychain arm of `test/render/mcp.test.js` (ADR-0017 keeps the real `/usr/bin/security` on the
ephemeral CI runner), and every job of the workflow other than `node`.

**This is a change to what the gate requires before it merges.** The orchestrator's dispatch classified
it under hold 1 (an expansion of the gate's own authority), so its merge waits on the owner. Read
literally, the change narrows the gate (it can refuse more and merge nothing it could not merge before);
the conservative reading of an unclear hold is that it applies.

## Consequences

- Good: a Linux-only failure shows before the push, at CI's Node and OS release, on the station's own
  architecture.
- Good: the marker names the commit the run tested, and the run tests a clone of that commit, so an
  uncommitted change cannot pass for the head.
- Good: the derivation makes the macOS boundary a checked list instead of a judgement.
- Bad: ~~the marker is the author's attestation~~ the marker is the declared account's attestation (the
  2026-12-11 amendment; before it, any commenter's on a public repository); nothing verifies that the run
  happened. It is evidence for review, not a control, and the rulesets' CI checks stay the authority.
- ~~Bad: a pull request built where there is no Mac or no container runtime, a cloud session for one,
  cannot produce the marker; it waits for a run on the station. That conflicts with the owner's direction
  of 2026-12-05 that the cloud environment is the priority, and is left to him.~~ *(Struck 2026-12-11: the
  owner ruled; see the amendment below.)*
- Bad: a moved head needs a new run of several minutes, also when the gate merges the base into the
  branch.
- Bad: what the boundary rule does not see is a file whose behaviour differs on macOS only through the BSD
  tools a subprocess runs and that never names `darwin`. That class is caught by CI's macOS leg only.
- Bad: Ubuntu's archive tools (git 2.43 among them) are not the runner image's versions, which are newer
  and more numerous; `ubuntu-latest` is a moving label, and the digest is moved by a reviewed pull request.

## 2026-12-11 amendment: the cloud is exempt, and only the declared account's marker counts

Raised by the `agents-lead` lens on PR #666 at `13097e8`
([verdict](https://github.com/tedeuxx/mhw/pull/666#issuecomment-7638359949), B1 and B2).

**The cloud exemption, the owner's ruling.** In his words, translated: *"Isentar a nuvem"* (exempt the
cloud) ([ruling](https://github.com/tedeuxx/mhw/pull/666#issuecomment-7638375788)). A PR built on the
station requires the marker at its head; a PR built in a cloud session (no Mac) is exempt and relies on
CI. He was shown three options: exempt the cloud (chosen); require it always, so cloud PRs wait for a
station run; make it optional, so the gate requires nothing. The route:

- `local_pass.cloud_exemption` in `workspace/session-policy.json` is one exact line. A PR built in a cloud
  session carries it in its body, at column 0. The gate honours it only on a PR opened by
  `local_pass.author`, and says in its verdict that the criterion was met by exemption.
- **The line is the author's claim, and nothing verifies it.** No layer can tell where a session ran, so a
  station-built PR that carries the line skips the local pass unseen. CI's required checks are the
  evidence for an exempt PR, as they were for every PR before this record.
- Any session on the station may run the command at a PR's head and post the marker; the author need not.

**Only the declared account's marker counts (B2).** The repository is public, so any account can post a
comment that opens with the envelope, both to satisfy the criterion and, because the newest wins, to
withdraw a valid marker. The gate now selects only comments whose author login is `local_pass.author`,
the one account every persona posts through. That makes the marker that account's attestation. It still
does not say which session ran the command, and nothing verifies that the run happened.

**Evidence level of the rule.** It is *written*. The gate reads its installed brief, so the requirement
and the exemption apply only after a release and an install. The runner was measured with Podman 5.7.1 on
the station; Docker is driven through the same subcommands and is not measured.

**Left as stated above, deliberately:** a moved base still needs a new run for every queued PR (the lens's
A1; no carry-forward is designed here), and the #620 reuse is still the owner's to decide (option 4).

## Links

- Issue [#442](https://github.com/tedeuxx/mhw/issues/442); its seam with #78, #79 and #620.
- [ADR-0017](0017-single-source-mcp-with-secret-indirection.md): the real keychain stays on the CI runner.
- `test/portable/` (the Containerfile, the runner, the boundary and its test) and `workspace/README.md`,
  *Publishing a slice*.
