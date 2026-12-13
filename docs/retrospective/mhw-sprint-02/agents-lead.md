# mhw-sprint-02 — retrospective · agents-lead

commit: e2ce143bcc46fdeef73c115a630aa9882c60e037
fed-with: the `harness-lead-verdict` markers and the commits on tedeuxx/mhw PRs #665, #666, #667,
#668, #669 and #671; the Issues they reference (#565, #442, #620, #621, #622, #623); step 2's
column-0 round command on each of those six PRs; `gh run list --commit <sha>` for the head each
first lens round read (added by me, read-only, to time the lens against CI).

Review cost, from step 2's command (gate rounds / lens rounds / ceiling in hours):
#665 2/1/0.64 · #666 1/2/14.0 · #667 2/2/0.66 · #668 1/2/0.65 · #669 1/2/0.71 · #671 1/2/0.66.
Every second lens round closed, and no PR needed a third. Five of the six lens OPEN/CLOSED pairs end
on `the lens is CLOSED`.

## Finding 1 — the lens was dispatched before the head's CI concluded, and one round was spent re-verifying a head CI then failed

**What I saw.** On all five PRs where the lens read a first head, it read that head while the
`tests` run was still running, or after a check was already red. On #667 I closed the lens on a head
whose tests then failed. The repair moved the head, and the second lens round found nothing new. It
only re-verified.

**The artifact.** First-lens timestamp against the `tests` run's completion on the same commit
(`gh run list --repo tedeuxx/mhw --commit <sha> --json name,conclusion,updatedAt`):

| PR | head read | lens marker | `tests` concluded | other |
|---|---|---|---|---|
| #666 | 13097e84 | 23:15:14 | success 23:21:25 | |
| #667 | 9dc88ccc | 14:07:00, CLOSED | **failure** 14:15:55 | |
| #668 | be33b1b5 | 15:16:31 | success 15:21:25 | |
| #669 | 3202f06e | 16:13:23 | success 16:18:23 | `container-image` **failure** 16:08:49, before the lens |
| #671 | e60da763 | 17:30:04 | success 17:37:58 | |

The second #667 marker says it is a review of the "Sonar repair" delta `9dc88cc..62bed2f`, and it
reports nothing blocking. On #669, part of the first round's blocking finding was the red Docker
check, which CI already showed five minutes before the lens ran.

**What it costs.** One full lens round on #667, plus part of one on #669. Because verdicts are
head-scoped, every head move after a CLOSED marker means another dispatch. #522's carry-forward could
not absorb it here, because the repair touched hold-2 paths (the container definition). The lens is
also the wrong instrument for news CI delivers for free. Measured over five PRs, waiting would have
delayed each dispatch by about 5 to 10 minutes.

**The change I propose.** In the `orchestration` skill's `loop` route: dispatch the `agents-lead`
lens only once every check on the head has concluded green, `tests` included. Sonar repairs land
before the lens, not after it. This is an instruction. Nothing reads dispatch order, and I am not
proposing a mechanism. **The price of leaving it:** roughly one re-verification lens round every
five `loop` PRs, at this sprint's rate.

## Finding 2 — a static-analysis repair rewrote a PII mask, the suite stayed green, and only the lens's old-vs-new measurement caught the leak

**What I saw.** On #671, commit e60da763 rewrote the e-mail pattern to clear Sonar's backtracking
finding (S8786). The new mask let an address through unmasked when it ended a sentence or was
followed by `.` or `-`. The `tests` run at that head concluded **success**. I caught the leak only by
running the old and the new mask over the same synthetic inputs and comparing the outputs. The
repair, 147c5daa, fixed it and added a test that a source mutation turns red.

**The artifact.** #671's first lens marker (`commit: e60da763…`, `the lens is OPEN`): "the e60da76
e-mail mask lets an address followed by a period or hyphen through unmasked (measured), a regression
from 47d2deec … No test covers a trailing `.` or `-`." The commit message of e60da763 names the
Sonar rules it answered. `gh run list --commit e60da763…` shows `tests success`.

**What it costs.** This mask is part of the firewall's own subject, personal data in output. A green
suite on a head that leaks an address is a check that cannot fail on the case that matters. The
static-analysis gate pushed toward the rewrite, and nothing pushed back toward keeping the old
behaviour. If the lens had read the diff without the old-vs-new comparison, the leak would have
reached `rc/next` with every check green. I cannot show the gate would have caught it.

**The change I propose.** A commit that rewrites a masking, redaction or detection pattern to satisfy
a static-analysis finding runs the old and new pattern over one shared input set, and the outputs
must not differ. The builder states this in the commit or the PR, and any input that differs becomes
a test case. It is an instruction for `developer` and for me as builder. I would not make it a CI
gate, because a gate would need a curated corpus that nothing yet maintains. **The price of leaving
it:** the next behaviour-changing "neutral" repair of a protective pattern depends on a reviewer
choosing to measure it.

## What I would leave alone

- **The terminal literal.** No lens chain ran past two rounds. Every OPEN carried a falsifiable
  finding with a measurement, and every re-review closed on the first pass after the repair. #393's
  rule is doing its job. Adding a cap would buy nothing.
- **Head-scoped markers with a fresh marker per moved head.** #671's second marker names the moved
  head it replaces. That is the rule working, and it is the evidence behind Finding 1's cost.
- **The lens finding real defects that no check reads**: #666's undeclared route for cloud-built PRs
  (the owner ruled "Isentar a nuvem"), #668's agent-written policy files surviving in login volumes
  (measured on Podman), and #669's overstated outbound coverage. Those three second rounds were the
  lens earning its place, not friction.
- One thing I noticed and did not count as a finding: the `harness-lead-verdict` markers were
  posted by the orchestrator as verbatim relays ("lenses cannot post"). My brief says posting is
  mine. I could not check whether the relays were verbatim, so I state this as a hypothesis for
  whoever reviews the dispatch tool list. It is not a finding.
