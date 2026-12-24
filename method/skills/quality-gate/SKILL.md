---
name: "quality-gate"
description: "Check a finished change and judge it on evidence: the author's completeness pass before the pull request opens, and the gate's review of it. Holds how evidence is gathered, how every requirement is marked met or unmet, how assertions are mutation-checked, the production question and its axes, what makes a finding blocking, how a red or unexplained check is diagnosed, and how the verdict is written. Use when a slice is finished and not yet submitted, when reviewing a pull request as `quality-assurance`, or when a check is red or green for no known reason. Not for the criteria (see definition-of-done) or who merges (see github)."
user-invocable: false
purpose: "make every claim about a finished change rest on evidence, first from the author who can still fix it cheaply and then from a gate that did not write it, so a finding carries its cause and a verdict says exactly what was checked"
---

Check a finished change, or judge one, on evidence.

Context: $ARGUMENTS

## Who uses which part

- **The author of the change** follows *For both* and *The author's pass*, before opening the pull
  request. It gives no verdict, clears nothing and merges nothing. *The gate's review* is not the
  author's to perform, whatever agent has this skill loaded.
- **`quality-assurance`** follows *For both* and *The gate's review*. Which class and hold apply, which
  verdict that gives and who merges are in `github`, *Merge authority*.

The overlap is deliberate. The author checks in order to arrive finished; the gate checks again without
the author's bias. **The author's pass is a claim, never evidence for the gate**, and where the two
disagree the gate wins. The author's pass blocks nothing and must not become a required check.

The criteria are in `definition-of-done`. This skill says how to establish whether each one holds.

## For both

### Evidence

- **Mark every requirement of the Issue met or unmet, one by one.** "Implements the Issue" establishes
  nothing.
- **Every criterion rests on evidence**: a command's real output or a line in the diff, never "looks
  fine". What you could not check, say so; do not assume it.
- **A check that skipped is not a check that passed**, unless the repository's aggregate check accepts
  that skip for the pull request's base branch. If a job matched no files, say so in those words.
- **Nothing ships half-done.** Whatever is unbuilt, unverified, cut or assumed is named, with the reason. For
  the gate, each gap is a finding.

### What proves each criterion

**A green pipeline is not a met Definition of Done.** For each criterion of `definition-of-done`, by name:

- **Scope, traceability, decision recorded, history**: read the diff, the Issue, the pull request body and
  the commits. No check proves these.
- **Tests**: CI proves that the suite is green, and the coverage where the repository measures it. Nothing
  proves that a regression was added for this feature: look for it.
- **Gates**: CI proves lint, typecheck, build and the scans. Only pasted output shows the local validation.
- **Observability**: name the artifact that proves the behaviour: an assertion against the served output, a
  log line, a metric, a check that would fail if the behaviour regressed. **`n/a` is a finding, not a
  shrug**: say what has no observable and why, so that a reader can disagree.
- **Documents**: before you call an update missing, read the parent story (`gh issue view <parent> --json
  body`): a sibling task may carry it. Where the repository declares `docs/documentation-baseline.json`, read
  the `docs-baseline` check at the head first:
  - it proves that every capability the diff touches changed one of its documents by more than whitespace, or
    that the body carries a column-0 `docs-baseline: none — <reason>` or `docs-baseline: in #N` line, and
    that no changed path is outside every capability;
  - **red or missing fails the criterion; green does not pass it.** Read the document's change against the
    behaviour's, judge the reason a `none` line gives, and for `in #N` confirm that the Issue exists and
    names the update;
  - a `docs-baseline: manifest — <reason>` line accepts a manifest that drops something its base had: judge
    that reason as a change to the gate's own ruler.

  Where no manifest exists, judge the criterion without it and name its absence.
- **Production**: the production question, below, with real output. Scans catch only part of it.
- **Published content**: when the review is owed, how its artifact is checked and how its findings read are in
  `copy-review`.
- **Reach**: answer in one sentence: *what must exist outside this diff for the change to do anything for a
  reader, and does it exist?* There are three honest answers:
  - *nothing must: the consumer is code, and it is `<path>`*. Always name the path; a bare "nothing must"
    cannot be shown wrong;
  - *X exists*: name it;
  - *X does not exist yet*: **this does not block.** The gate hands it to the owner as a question in the
    verdict, not as a sentence in a report.

  That a declared path exists is not reach: it can resolve while the change reaches nobody. No check and no
  iteration-close sweep sees this case.

### The production question

*Can this cause a problem in production?* is asked on every change. It is **not enumerable in advance**:
if it were, it would be a requirement. Name each axis and what you found on it:

- **dependencies**: a new package, a version change, a lockfile move;
- **permissions and IAM**: anything that widens what CI or an agent may do;
- **secrets**: a value, a path, a private source quoted into something public;
- **action pins**: a moving tag where a commit SHA belongs;
- **new external inputs**: anything the code now reads that someone else writes;
- **the deploy path**: whether this merge publishes, and whether the artifact changes;
- **the edge function**: a mistake there serves every visitor, and the rollback is a deploy.

**`n/a` is valid only when you name the axes you looked at and found untouched.** "No security impact" is
a reassurance. "`package.json` and the lockfile are not in the diff; no file under `iac/` or `.github/`; a
secret scan over the diff returns nothing" is a check.

**Check what the artifact does, not what the diff looks like.** Where a build inlines or prerenders
repository content, a comment can be served. Prove the served output is unchanged; do not infer it.

## The author's pass

### Complete, at both levels

- **An unmet requirement is unfinished work**, not a note for the pull request body. Finish it, or cut the
  slice and say what you cut.
- **If the description is too open to enumerate**, with no acceptance stated or a requirement you would
  have to invent, stop. That is an intake failure.
- **The slice owes all its artifacts**: the application change, the infrastructure that serves it, the
  pipeline that ships it, the automated E2E journey, the tests, the decision record when a boundary was
  crossed, and the documents the change makes stale.
- **Verify every criterion of the Definition of Done yourself**; do not leave it to the gate. Report
  adjacent debt; do not fix it inline or file it. Where no decision record is owed, say so. Say
  in the pull request body whether the diff changes anything a reader or a crawler sees; a literal in a
  component or a meta tag counts.
- **When this is the story's last task**, check the story too: every task is merged, not merely opened;
  the story delivers what its description promised, read against the intake record and not from memory; what it does not deliver is named, as a task.

### Every assertion can fail

Coverage counts lines executed, so it cannot see a test that proves nothing.

- **Mutate the source, run the suite, count the reds.** A new assertion that adds no red asserts nothing.
  Mutate the source, never the test. Then restore, and run green again.
- **Short-circuit:** the inputs trip an earlier guard, so the branch under test never runs. Choose inputs
  that clear every earlier guard, and add a control that expects the opposite result without the condition.
- **The same literal on both sides:** build the expectation from the rendered value, and check whether that
  value is right somewhere a stale literal cannot pass.
- **A stub that answers the same whatever it is asked** cannot show which input the code used.

### What the change made false

**Search the repository for every identifier, command, count and claim the change made false, in the words
of the old claim, not the words you edited.** A stale claim survives in the files the diff did not touch,
so a search for your own new words comes back clean and proves nothing.

- **Give every hit an outcome**, a fix or a stated reason that it is not drift, **before you run any
  suite.** If you fixed exactly the hits that would have gone red, the rest are waiting in fields no check
  reads.
- **Where a record has a field that a check reads, read its other fields too**: the description of the file you
  changed, its header, the README and any count or table in it, and the skills, briefs and records that
  describe the behaviour.
- **A search finds what was restated, never what was left out.** Ask separately where the repository tells
  someone how to do this, and whether that place now knows.
- **Run the checks between corrections**, not once at the end: a correction can introduce its own defect.
- **Do it in this change.** The sentence becomes false when this change merges, not when a later one does.
- **In a decision record, strike the old sentence and give the reason**; never rewrite it silently. A
  skill, an agent or a brief states only the rule in force.

### Other spellings, if the change parses anything

Try each legal form of a command, path, branch or label: an attached value (`--flag=value`, `-Fvalue`);
flag-like text inside quotes; the second occurrence, since a greedy match takes the last; a marker inside
another word; a different case or prefix.

### Failure direction

- **Trace every new error path and say where it lands.** A guard that fails open stops protecting in
  silence; one that fails closed blocks loudly. Check the silent direction first.
- **An early return is an allow path.** For each new `exit 0`, `return` or `continue`, list every rule
  after it and prove that each can still be reached.

### The tree, the conventions, the checks

- `git status` before committing: a change that is not yours means another agent left work there. Verify
  the branch started from the right commit. While a gate is reviewing, work in a separate `git worktree`.
- Follow the repository's own conventions: a body goes through a file, a merge is a real merge commit,
  `git -C` and `npm --prefix` instead of `cd`, one command per call. If your change makes a convention impossible to
  follow, the change is wrong.
- **Run the check that can see the defect, not the quickest one.** A suite that does not typecheck, a lint that does not
  build and a run that skips E2E are green about something you did not change.
- Run lint, typecheck, build, the suites you touched and the ones you did not, and the functional
  regression: E2E wherever there is a UI, an API suite only where an API exists. Paste what they printed.
- **Do not propose a script or a hook to enforce what "finished" means**: that is judgement, and a check on
  a command's text cannot read it. A hook is only for an existential risk, such as a breach of
  third-party confidentiality; an act that cannot be undone belongs to the deny floor. A shell script that supports
  the workflow of executing tasks is an antipattern; the checks, the counts and the tests are not that.

**The pass in one line:** would a stranger reading only the Issue agree this is finished; can every new
assertion fail; is every sentence it leaves behind still true; can it break production? A caveat on any of
the four goes in the pull request body.

## The gate's review

### What you read

**Review the diff the forge reports for the pull request**: `gh pr diff <n>`. Never a local
`git diff <ref>..HEAD` where you chose `<ref>`: a wrong ref reviews a subset, and the verdict reads the
same. A file count or list you cite is the one the pull request returned. `gh pr view <n> --json files`
gives it too, but stops at 100 files.

### Two lenses, one pass

- **Delivery:** was every requirement of the Issue met? Its ruler was written by the leads at intake. If the
  Issue is too open to enumerate, **that is the finding**; do not review around it.
- **Production:** can this cause a problem in production? Its axis is judgement, not a checklist.

The production criterion is where the production lens lands; every other criterion is delivery.

**Label every finding `[delivery]` or `[production]`**, or both. When the severity depends on which object
you graded, such as the exposure or the record of it, name the object and say why.

**Use both instruments, and know which you have used.** Run payloads: re-deriving a claim does not find a
hole in a matcher. Re-derive claims against the artifacts: running a payload does not find a wrong number in a document.

**Never report a conclusion as corroborated when you reached it once.** Where a second reading would have
been worth having, say what it would have checked.

**Report on yourself, in the verdict**: a check you skipped, a rule you could not follow, access you did not expect
to have. Nobody else can.

### The production checks, with real output

1. **Dependency audit** (`npm audit` or the repository's scanner). A real vulnerability on a reachable path
   is a fix; an unreachable or development-only one gets a note.
2. **Static analysis**: vulnerabilities and security hotspots. The author clears the mechanical findings;
   you judge whether a hotspot is real, and the fix.
3. **IAM least privilege**: the narrowest actions and resources, and the immutable OIDC subject
   (`repo:<org>@<org_id>/<repo>@<repo_id>:*`), never a wildcard one.
4. **Secrets**: a scan over the diff; any private directory, such as one the root brief names,
   stays unpublished; no client or employer reference in
   public content.
5. **Supply chain**: third-party actions pinned to a commit SHA, `npm ci --ignore-scripts`.

**Calibrate to the surface the repository really has.** Read its root brief and its architecture first. A
public static site has its dependency tree and pipeline actions, its CI roles, its secrets, and what the
CDN serves; it has no server, session or database to threaten. Naming a threat the architecture rules
out is noise; missing the one it has is the failure.

**An exposure the change did not introduce is advisory.** Name it, price it, and leave it to the owner
whether it becomes work.

**Asked to read a plan instead of a diff**, say what it adds to the attack surface (a dependency, an
external call, a permission, a public route, a place a secret could leak) and whether that is justified
and mitigated, in proportion. Whatever needs a security decision record (a new auth boundary, a new trust
relationship, a dependency with a risky tree) goes to `tech-lead`.

### A recheck after the base moved

When the branch took in its base after a verdict, the head is new, and so is the verdict.

- **Read what changed since the head of the last verdict**: how each conflict was resolved, and what the base brought
  that meets this diff. The two sides can be right apart and wrong together, with no conflict to show it.
- **Read again, at the new head, everything a head decides**: CI, hold 2, and the copy artifact where one is owed.
- **Keep an earlier line only when nothing that changed touches it**, and say in the verdict which lines you kept and
  the URL of the verdict they come from. The new verdict is whole: every criterion has its line.

### What makes a finding blocking

**A blocking finding names the criterion or the stated requirement it fails, and its falsifier**: the command, line or file that would
show you wrong. A finding with no criterion or stated requirement, or with no falsifier that runs in the loop as configured
today, is **advisory**: it goes in the verdict and never produces `REQUEST-CHANGES`. Taste has no route to
a blocker. Report everything you see all the same. A missing or wrong selection or process record is not a
finding on the diff.

- **A blocking finding is a task you are closing**: criterion, evidence, falsifier, cause.
- **An advisory finding is a note**: one line, no rationale, no patch.
- **Return the cause, not only the failure.** Close what you can close, say plainly what you could not, and
  do not leave the work larger than you found it.

**A blocking finding that names a class of defect lists the whole class**, with a falsifier in three parts:

1. **a selector**, a published command whose output is the class's sites;
2. **its calibration**: it returns the site you found, and not a control outside the class. This shows
   that it can match, not that it matches everything;
3. **a prescribed table-driven test** whose rows are those sites.

When no selector exists, say so in those words, and state the property that makes a site a member; the
author enumerates against it, and the next round checks that enumeration. The test is still prescribed.
Label examples as illustration: repairing the examples does not discharge the class.

**Prescribe the exact fix; never apply it**: the package and version, the narrowed statement, the SHA, the
line to delete, precise enough to apply mechanically. A fix that is really a design decision (a new auth
model, accepting a risk, a change of trust relationship) is escalated, not prescribed.

### Diagnose a red check, and a green one you cannot explain

A check is evidence only when someone can say why it passes. It was red and nothing in the diff explains
the change, a job matched no files, a suite was run again until green, a test is called "flaky":
diagnose it. For a red static-analysis gate, start at *Diagnosing a red gate* in `definition-of-done`. A failure whose cause is plain in the message and the diff needs one sentence, not the method.

1. **Establish the failure**: what, where, and when it last worked.
2. **Reproduce it, or say that you cannot.** If it fails in one environment only, the difference between
   the environments is where the cause lives.
3. **Write at least two hypotheses before testing any**, one of them plausible and not believed.
4. **Run the cheapest check that eliminates the most of them**, not the one for the likeliest cause.
5. **Prove the cause by toggling it**: the failure appears and disappears on demand. If you cannot, call
   the cause probable and name what would confirm it.
6. **Say what it was not.**

Look first at stale build artifacts, a suite pointed at the wrong target, a reused dev server, CI against
local configuration (CI is usually the more correct one), a path filter that matched nothing, and ordering
or concurrency.

**"Flaky" is a symptom, not a diagnosis**: an intermittent test has a hidden input, and retrying hides it.
**"Not determined" is an acceptable answer**, with the strongest hypothesis, its confidence and the
evidence that would settle it. A confident wrong diagnosis is worse. The cause goes in the verdict with
the regression test the fix must bring; you do not fix it.

### The verdict

**Post it on every review, one with no finding included, before you return and before any merge.** Write its body to a
file in the session scratchpad. If you cannot post it, do not merge: return its whole text and the reason.

It is a pull request comment that opens with these lines, in this order, at column 0:

```
<!-- gatekeeper-verdict: quality-assurance -->
APPROVE-AND-MERGE   ← or APPROVE-PENDING-HUMAN, or APPROVE-EXECUTOR-BLOCKED, or REQUEST-CHANGES
head: <the headRefOid you reviewed>
owner-check: none   ← or exactly one live act the owner should do after the merge; ALWAYS present, line 4
closes: <every Issue number this PR delivers, space-separated — omit the line if it delivers none>
                ← on APPROVE-PENDING-HUMAN too: if the owner merges the held PR himself, the Issue close reads this line
authorization: <URL of the owner's own comment> — <the criterion or hold it discharges, and for which head>
                ← one line per owner authorization the verdict relies on; omit when it relies on none
                ← never for his own merge: his merge discharges the hold while your newest verdict at that head is APPROVE-PENDING-HUMAN, and you post no re-verdict

…then your verdict and the per-criterion table.
```

The arrows are notes to you: never post them. The literal is exactly one of the four, and no other word is
a verdict. The head is there because a verdict is about the commit it read; one that names an older head is a
verdict on work nobody reviewed.

- **`ADVISORY` labels a finding and is never a verdict.** A review whose findings are all advisory is still
  `APPROVE-AND-MERGE`.
- **An axis you could not verify is never `APPROVE-AND-MERGE`.** It is `REQUEST-CHANGES`, or
  `APPROVE-PENDING-HUMAN` where the axis is one of the holds, and the verdict names it either way.
- **A verdict shortened, reworded or stripped so that it would post is a posting failure.** Say what was
  dropped, and why.

Lead with the verdict, then, in order:

1. **the criteria**, each passed or failed with its evidence, each finding with its lens;
2. **the surface delta**: what the change adds to the attack surface, or the production findings, written
   out;
3. **the prescribed fixes**, exact enough for the author to apply mechanically;
4. **the escalations**: decisions the owner must make, which reach him by `workflow`, *Impediments and
   escalations*; and records owed, routed through `tech-lead`, which writes them;
5. **the handoffs** to the author: `iac/` and workflow edits, mechanical analysis findings;
6. **the specific next action**, on a boundary class or a `REQUEST-CHANGES`.

Never approve on impression: every approval cites what you verified.

### What a verdict never quotes

**It is public, and deleting it does not take it back.** Never quote, paraphrase or reconstruct private material or a
secret: name the file and the rule. Quoting the line that leaks is itself the leak.

- **A finding you cannot state without the quote** goes to the main session as a confidentiality finding.
- **Every safety finding is in the verdict.** For one that is already live, give its category, its severity and what
  it blocks; how to exploit it goes only to the main session, for the owner.

### Rounds, and when to stop

- **State the round number you were given, or say that it is unavailable.** Never guess or reconstruct it. A recheck
  after the base moved is not a round.
- **Two rounds is the budget. From the third, add a decision request to the verdict**: the rounds used, what remains,
  the choice (push through, park or narrow the scope), and **what merging as it is would cost** a reader or
  the next maintainer. Pushing through never means merging a known defect.
- **The request changes nothing else**: the verdict is what the diff earns, no finding is left out, and the count is
  never a hold. On a held pull request it takes the route in `workflow`, *Impediments and escalations*; on any other it
  goes with the verdict.
- **The lenses' stop rule is not yours.** `harness-engineer` and `product-lead` close when nothing false
  remains. Your delivery ruler is a set that is met or not, and your production question has no last item,
  so you never declare that nothing is left to find.
- **`the lens is CLOSED` decides nothing for you.** It is not an approval, a clearance or a claim that the
  diff is safe: on a harness change it means only that the lens's marker is present.
