# mhw-sprint-01 — retrospective · product-lead

commit: 09b376c8147c54e0243a6a28bdbb69f517648f7f
fed-with: my own copy verdicts (comments opening `<!-- copy-verdict: product-lead -->`) on the 34 pull
requests merged into `rc/next` from 2026-11-20 to 2026-12-11 (#549, #601, #610, #629, #630, #632, #633,
#635, #636, #638 to #663 except #637 and #656), read with the dispatch's `gh pr list … --json
number,title,comments` query, first 1,500 characters of each verdict; the files and lines those verdicts
cite. No sweep report exists for this iteration (mhw has no live product and no route generator), and
none was read. No `.brand/` file was read.

Counts, from that query: 106 verdicts on 34 pull requests; 35 `ADJUST`, every one carrying a BLOCKING
finding; 71 `APPROVE`. 24 of the 34 pull requests got at least one `ADJUST`, 19 of them on the first
verdict. #610 took five `ADJUST` rounds before its `APPROVE`; #653 took seven verdicts, and its fourth
was a new false claim that a repair round had added.

## Finding 1 — The same three kinds of false claim reach review on most pull requests, and the author could have caught each of them with one command

**What I saw.** The 35 blocking findings are almost all one of three kinds. Each kind can be checked
against the repository by someone who did not write the text:

- **An unqualified absolute about the repository's own machinery** (*only*, *never*, *every*, *no*).
  #662 (ADR-0032: "no uninstall touches a project's carriers", which `src/render/method.js:1162-1167`
  contradicts); #659 ("never forces a removal", while line 79 of the same file runs `npm cache clean
  --force`); #654 ("only" four line kinds, while `status.js` also prints `SKIP`); #653 ("every command
  takes `--overlay`", which `mcp` refuses with exit 2); #652 (Claude in Chrome described as switched off
  with no condition); #641 ("this step is the only close", but a `Closes #439` commit sits on
  `rc/next`); #644 ("every write" journalled, but the npx route returns before the journal opens).
- **A pull request describing its own diff wrongly.** #647 (its body lists strikes that the diff does not
  contain); #650 (ADR-0055 says sentences are "struck in place", but they are not, and this took three
  rounds); #661 (says an Issue is in the PR, and it is not); #643 (calls #635 open and conflicting when it
  was already merged and an ancestor of the head); #648 ("blocks through `delivery-ci`", while
  `gh ruleset check` reports zero rules on `rc/next`).
- **An evidence level stated higher than its evidence.** #653 ("held by `test/cli-surface.test.js`",
  but the test runs two of the three subcommands); #645 (says a test runs a fixture that was never
  committed); #646 ("git itself refuses …", true only under the default status configuration); #640, #638
  and #661 (a measurement or a section placed on the wrong object or status).

**What it costs.** 35 review rounds on 34 pull requests. Each round needs a fresh lens dispatch plus the
gate pass that follows a new head. The cost grows with every round, and #610's five rounds and #653's
regression show it. None of these findings needed my judgement. Every one was settled by a command or a
file and line that I quoted in the verdict, so the author could have run the same check before asking
for review.

**The change I propose.** Before the copy lens is dispatched, the author runs a falsifier pass over
reader-facing text: the PR body, the ADRs, the README and the method prose. For every absolute, every
sentence about what this PR changes, and every claim that something is measured or tested, it either
names the command or the file and line that would prove the sentence false, or it narrows the sentence.
The PR body is in scope because the body is where the second kind of claim lives. This adds no gate and
no hook. It is a written step in the builder's pre-review checklist (`/code-review` is the natural home),
so it is an instruction and nothing enforces it. **Price of leaving it:** at this iteration's rate,
roughly one blocking round per pull request, with this lens catching author errors when it should be
catching the errors only a second reader would find.

## Finding 2 — Thirteen of my verdicts did nothing except confirm that a commit had not touched reader-facing text, and each one was a dispatch

**What I saw.** 31 of the 71 `APPROVE` verdicts approve a new head after I had already approved an
earlier one. Thirteen of those 31 are `carried-from:` verdicts, and their whole content is a
`git diff --quiet`/`--stat` result showing the new head changed only tests, a golden file, one workflow
line or a clean merge of `rc/next`. Examples: #662 (one golden JSON), #660 twice (a merge, then one test
file), #653 twice (a merge, then one `tests.yml` line), #655, #649, #636, #633, #630, #601. #661 also has
two verdicts on the same head, `5aa425e`, which is a duplicate with no delta at all.

**What it costs.** Each of these is a full lens dispatch whose result could be computed: an ancestor
check plus a path-scoped diff that comes back empty. It also stretches the time between the last fix
and the merge, which delays every PR behind it in the serial gate.

**The change I propose.** Copy the conditions that already let an `agents-lead` marker carry forward
under hold 2 (`workspace/README.md`): the earlier head is an ancestor and the delta touches no
reader-facing path (`README.md`, `AGENTS.md`, `docs/`, `method/`, `global/`, the PR body). When those
conditions hold, the orchestrator records the carry-forward with the commands it ran and does not
dispatch me. When it cannot tell, it dispatches me. Before dispatching on a head, it also checks whether
a verdict for that exact head already exists. **Price of leaving it:** about 14 lens dispatches per
iteration that add no information. The same rule is already written for another lens, so this is
copying a pattern, not designing a new one.

## What I would leave alone

- **The truth veto on this repository's prose.** It found a real false sentence in 24 of 34 merged pull
  requests. The fix belongs before review (Finding 1), so the lens should stay as it is.
- **Fresh re-reads where the delta did touch prose.** The other 18 approve-after-approve verdicts read
  real text changes, and #653's regression shows that a repair round can bring in a new false claim.
- **The two-class report format and the closing literal.** Every `ADJUST` stated whether it held the
  merge, so no gate pass had to guess.
