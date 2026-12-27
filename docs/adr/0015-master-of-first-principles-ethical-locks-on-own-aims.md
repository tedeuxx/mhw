# 0015 — Master of first principles: ethical locks on the owner's own aims

- **Status:** ~~accepted for the framing (the owner's words, 2026-10-01). Two operating rules below are
  marked **proposed (agent-written, awaiting owner ratification)**. **Concrete locks: pending owner
  interview.** None is proposed in this record.~~ **Accepted.** The owner ratified the operating rules
  and the first concrete lock on 2026-10-17 after the interview in Issue #25. ~~The 2026-12-24 amendment is proposed.~~
  The 2026-12-24 amendment is accepted ([the owner's comment](https://github.com/tedeuxx/mhw/issues/700#issuecomment-8047509846)).
- **Date:** 2026-10-01
- **Deciders:** the owner

## Context and problem

Until now this repository protected the owner from **third-party** risk: confidentiality, other
people's intellectual property, personal data (`AGENTS.md`, "Mission"). The owner widened that:

> *"me coloquem travas eticas no que quero alcançar tbm enforçadas nesse repo. ele seria o repo de
> master de first principals do meu individuo interagindo com esse workstation de ia."*

("Put ethical locks on what I want to achieve too, enforced in this repo. It would be the master
repository of first principles for me as an individual interacting with this AI workstation.")

So the question is no longer only "whose property is this?" but also "is this goal, or this way of
reaching it, consistent with his principles?". That second question has no record yet.

## Decision drivers

- One place for his first principles, so no project, plugin or session can carry a different set.
- His ratified foundation is Stoic ethics (ADR-0004). A lock should trace back to it.
- A control that can refuse its own owner needs a way for him to see and answer the refusal, or it is
  either ignored or switched off.
- Report every control at its real evidence level (`AGENTS.md`, hard rules).

## Considered options

1. **This repository is the master of first principles, and the ethical locks on his own aims live
   here, at the same layer as the firewall (chosen).** Trade-off: the firewall becomes two-sided. It
   can refuse the owner, not only protect him.
2. **Keep this repository third-party-only, and put the locks somewhere else** (the plugin, or a
   per-project brief). The firewall stays one-sided and simpler. But the plugin is the way of working
   and may not define the floor (ADR-0014), and per-project locks would differ between projects.
3. **No written locks; rely on the model's default behaviour.** No work. But the locks would be the
   vendor's, not his, and they would change with each model release.

## Decision outcome

**Chosen: option 1.**

- This repository is the **master of first principles** for the owner as an individual interacting
  with his AI workstation. Its scope covers both third-party risk and his own aims.
- ~~**Proposed (agent-written, awaiting owner ratification):**~~ **Accepted (owner, 2026-10-17):**
  agents must not help him pursue a goal by means that violate his ratified principles (ADR-0004).
- The locks live here, at the same layer as the firewall, and follow the same rules: one source,
  rendered to every harness, reported at their real evidence level.
- ~~**Concrete locks: pending owner interview.** The interview has started. This record proposes no
  lock, and no agent may invent one in the meantime.~~ **The first concrete lock was ratified by the
  owner on 2026-10-17.** Its full boundary and evidence contract are in the amendment below.

### Amendment — first concrete lock: autonomy inside, evidence at the deployment perimeter (2026-10-17)

The owner's governing intent is **autonomy with control** through **perimeter defense**. Local and
recoverable work is autonomous by default. An agent may explain a conflict with a ratified principle
and offer a safe alternative, but it must not provide analysis, planning, instructions, execution or
other assistance that would materially advance the violation. When the conflict is uncertain, it may
perform only the safe analysis needed to explain the uncertainty and must ask the owner before material
advancement.

The first concrete lock protects the product, its audience and the owner's reputation at the delivery
boundary:

- **PROD is the ethical harm perimeter.** It is where a change may create irreversible product,
  audience or reputational damage. STG remains recoverable, but is a mandatory preventive checkpoint.
- **Regression gates both STG and PROD.** Before either deployment, every applicable layer of the test
  pyramid that can run locally or in containers must have complete, green evidence from the
  containerized CI/CD pipeline for the exact revision. Local runs provide early feedback but never
  authorize a deployment.
- **STG proves the installed revision before PROD.** Every required test applicable to an installed
  environment must run against that exact revision in STG and pass before promotion. This includes the
  project's required functional, API, end-to-end and security validation.
- **High coverage is hybrid.** Each project sets a quantitative threshold and also names mandatory
  critical user journeys, security controls and existential or reputational risk scenarios. Neither
  dimension substitutes for the other.
- **The minimum security evidence is non-exhaustive, not optional.** It includes quality scans, SAST,
  OWASP vulnerability coverage, authentication, authorization and encryption in transit and at rest.
  Only low-severity findings are tolerable. Medium or higher, unclassified findings and inconclusive
  evidence block. Every tolerated low finding must have a bug Issue before deployment.
- **Each project uses three durable artifacts.** A ratified project MADR defines its quality bar and
  low/high deployment-risk model; ~~versioned machine-readable configuration materializes them in
  CI/CD;~~ bug Issues track tolerated low findings. `mhw` supplies the common floor. *(Struck
  2026-12-19, #692: no per-project configuration file versioned by mhw; see the 2026-12-19
  amendment.)* Missing or invalid
  risk classification blocks deployment before approval.
- **Authorization is risk-based.** A low-risk PROD deployment may promote automatically after every
  gate passes. A high-risk PROD deployment requires the owner's explicit approval for the exact
  revision and deployment.
- **Recovery is prepared before exposure.** A critical production validation failure stops further
  exposure and triggers automatic rollback to the previous known-good version. If reliable automatic
  rollback is unavailable, manual recovery is allowed only when the project's MADR defines its
  recovery-time objective, the runbook has been tested, and an identified operator is available for
  the deployment and observation period.
- **Exception remediation is best effort and non-exhaustive.** That flexibility applies to how an
  exception is remediated; it does not weaken any deployment gate or create a bypass.

These are policy decisions, not evidence that a carrier exists. The agent-refusal rule belongs in the
rendered harness briefs at instruction level. Deployment enforcement belongs in each project's CI/CD
and environment protections, not in a workstation hook. Until those carriers are delivered and
verified per project, this amendment is **written policy only**, not installed, loaded or enforced.

#### Options considered for the concrete lock

1. **Perimeter defense with project-specific, machine-readable gates and risk-based PROD
   authorization (chosen).** It preserves autonomy in recoverable work while making deployment
   evidence and the human residual observable. Trade-off: every deploying project must maintain its
   own ratified quality and risk model within the common floor.
2. **Require the owner's approval for every PROD deployment.** Strong direct control, but rejected by
   the owner in favour of automatic promotion for objectively low-risk changes. It would turn a
   mechanically evidenced low-risk path into a permanent human bottleneck.
3. **Keep the principles advisory and let agents or operators judge each deployment.** Lowest setup
   cost, but rejected because it provides no durable classification, no consistent gate and no proof
   that the lock was applied.

#### Carriers of the concrete lock (Issue #192, 2026-11-07)

Appended; nothing above is changed and the status is unchanged. Issue #192 delivered the lock's
carriers as five slices. Where each lives, and its evidence level per agent harness, operating system
and carrier, is [docs/deployment-lock-coverage.md](../deployment-lock-coverage.md), with one row per
slice in the README's [Current state](../../README.md#current-state).

- The refusal and its uncertainty rule: the global brief (#243).
- ~~The project's machine-readable configuration: [the project-policy contract](../project-policy-contract.md)
  (#244), validated fail closed by `mhw policy check` (#245).~~ *(Struck 2026-12-19, #692: the
  contract and its validator, later the `contract` gate of the delivery gates Action, leave with
  #700; the risk model moves to the `scm` skill, #698. See the 2026-12-19 amendment.)*
- The STG/PROD evidence and risk-based authorisation: [the reference CI/CD](../reference-cicd.md) (#246).
- Recovery prepared before exposure: [the recovery reference](../recovery-reference.md), with a
  runbook template and the conditions for manual recovery (#247).

These are carriers a deploying project adopts, not evidence that one has: **no project runs them, so
the deployment half of this lock is still written policy only**, as the amendment above says. The
refusal is written and tested, not installed on the reference machine.

#### Amendment — mhw's own PROD and its regression evidence (2026-11-08, Issue #452)

- **Status of this amendment:** ~~**proposed (agent-written, awaiting the owner's ratification).**~~
  **Accepted: ratified by the owner on 2026-11-18** ([his ruling](https://github.com/tedeuxx/mhw/issues/24#issuecomment-6978107613)): for mhw, PROD is the release
  on main, and the evidence that clears it is the containerised PROD test in CI. It is
  appended; nothing above is changed, and the record's status is unchanged. It changes no lock and
  unlocks nothing: it records how the lock above reads for this repository itself, which the
  ratification rule in *Consequences* still governs.

The owner, 2026-11-07, on Issue #452: *"eu gostaria que vc tivesse uma regressao geral automatizada no
ci/cd sim, com container voce pode fazer"* ("I would like you to have a general automated regression
in the CI/CD, yes; with a container you can do it") and *"alem dos dods atuais teria esse que é o
teste PROD"* ("besides the current definitions of done there would be this one, the PROD test"). He
chose that it is required on every pull request, each slice and the release candidate.

*(2026-12-26: [ADR-0080](0080-the-gate-decides-releases-and-lens-escalations-in-this-repository.md) changes the status line above for this
repository, once a release carries it to `main`: a release on `main` is not a PROD deployment.)*

*(2026-12-26: [ADR-0082](0082-a-merge-that-publishes-to-production-waits-for-the-owner.md) replaces the refusal of option 2 above, once a release carries it to `main`, for a merge
that is itself the deployment: it waits for the owner, a low-risk one included.)*

- **mhw's PROD is the owner's install.** mhw is a command-line tool with no STG or PROD environment.
  The place where a defect in it reaches him is `mhw install` on his workstation, after a release.
- **Its regression evidence is the `tests` job `prod-canary-installed-not-enforced`.** It installs
  the npm package packed from the exact head the way GitHub serves a tag (`git archive`, then
  `npm pack`), fresh and as an upgrade from the latest published tag, in a clean container whose image
  is pinned by digest (Linux) and in a throwaway HOME (macOS), and runs one canary: the deny floor in
  the Claude Code, Codex and Kiro carriers and the admin layer (in a throwaway root) equals
  `global/deny-floor.conf` plus the overlay's; the installed prompt hook blocks a synthetic credential
  and passes a clean prompt with the paste-wrapper marker unset; `mhw status` exits 0 and `mhw check`
  exits 0 apart from the required agent harness CLIs and `gh`, which a throwaway workstation cannot
  hold; and uninstall restores the owner's files. `delivery-ci` aggregates it, so `delivery.py`
  requires it on every pull request.
- **Its evidence level is *installed*, never *enforced*.** No agent harness session runs in it, so it
  shows nothing about what a harness loads or refuses. The real `/Library` or `/etc` admin layer, the
  Keychain, a real terminal's shell start-up and live sessions are outside it and stay the owner's
  post-install checks.
- **It does not satisfy the full lock above.** mhw has no STG, so nothing proves an installed revision
  before PROD, and the job carries no security evidence (SAST, OWASP coverage, the blocking severity
  rule). It reuses only the reference gate's digest-pinned image convention, not the gate. **So the
  global brief's interim sentence, that no project's CI/CD carries the lock's evidence yet, stays as it
  is.**

Options considered: (1) **a containerised install canary required on every pull request through
`delivery-ci` (chosen, the owner's choice)**: a defect reaches the gate at the slice that made it,
not at the release candidate; trade-off: two more CI jobs on every pull request, and one package
fetched inside the container (`jq`, from the image's own Debian archive). (2) **Required only on the
release candidate**: cheaper, but a defect is found late, after it is merged with others, and it needs
its own entry in `delivery.py`. (3) **Adopt the reference gate for mhw**: rejected; it needs a project
MADR, a `project-policy.json` and installed-STG evidence that mhw has no environment to produce.

#### Amendment — the contract's coverage floor and an add-only baseline override (2026-11-20, Issue #523)

- **Status of this amendment:** ~~proposed~~ accepted (2026-11-20; https://github.com/tedeuxx/mhw/issues/523#issuecomment-7053423698) ~~(agent-written, awaiting the owner's ratification)~~, with
  [ADR-0044](0044-documentation-and-dod-baseline-with-an-add-only-override.md). It is appended; nothing
  above is changed, and the record's status is unchanged. It tightens the carrier of the concrete lock
  and unlocks nothing. The ratification rule in *Consequences* covers any change to a ratified lock,
  a tightening included, so this amendment binds only once the owner ratifies it with ADR-0044.

The owner decided on 2026-11-20 ([Issue #523](https://github.com/tedeuxx/mhw/issues/523)) that the
test/DoD and documentation override is a new optional section of the existing `project-policy.json`,
validated by `mhw policy check`, that may only add or tighten, and that this record is amended by
append. His choice, verbatim: *"Seção no project-policy"* ("a section in project-policy").

- **"High coverage is hybrid" gains a floor.** The lock above leaves each project its quantitative
  threshold. The project-policy contract now refuses a `coverage.threshold_percent` below 85, the
  method's Definition of Done. It accepted 5 before (measured on 2026-11-20). A project still sets its
  own number, at 85 or above.
- **The contract's free text must say something.** A journey or scenario description, a risk rule's
  `when` and the bug-Issue label must carry a letter or digit. A blank `when` on the one required
  high-risk rule made the high-risk approval rule above apply to nothing.
- ~~**`baseline_override`, optional, add-only.** It lists Definition-of-Done criteria and documents a
  project adds on top of mhw's baseline. It has no key that lowers, removes or waives anything in the
  floor above. Its fields are in [the contract](../project-policy-contract.md).~~ *(Struck
  2026-12-19, #692: the section leaves with `project-policy.json`; a project adds rules through its
  harness's own agent and skill hierarchy. See the 2026-12-19 amendment, corrected on 2026-12-23.)*
- **Evidence level: written and tested.** No project declares the contract (the carriers section
  above), so none of this is installed, loaded or enforced in any project.

Options considered: (1) **a section of the existing file (chosen, the owner's choice)**: one file and
one validator; trade-off: the contract's version 1 widens, and the coverage floor makes some earlier
version 1 files invalid, which the contract's *Versioning* section records as a one-time exception.
(2) **A sibling file**: a second contract and validator to keep in step with this one. (3) **No
override for now**: leaves the measured weakening in place.

#### Amendment — the lock's project carrier moves to native, overridable elements (2026-12-19, Issue #692)

- **Status of this amendment:** ~~**proposed (agent-written, awaiting the owner's ratification on
  [#692](https://github.com/tedeuxx/mhw/issues/692)).**~~ **accepted: the owner ratified it on 2026-12-19
  as an in-place amendment ([«Ratifico como emenda»](https://github.com/tedeuxx/mhw/issues/692#issuecomment-7869966919)), over moving it into a new record.** It is appended; the text it reverses is struck
  in place above. It changes a carrier of the lock, not the lock. The rule in *Consequences* says a
  ratified lock changes only through a record the owner explicitly ratifies; ~~so this binds only once he
  ratifies it; if he wants a separate record, this text moves into one unchanged.~~ he ratified this one
  explicitly, in place, so it binds.

The owner decided on 2026-12-19 (requirements document, revision 5, section 0a, decisions 6, 7, 9, 10,
23 and 24): *"I don't want to create specialised per-project configuration structures supported by a
versioned mhw"* and *"I always want to use each harness's standard mechanisms"*.

- **mhw versions no configuration structure of its own per project.** `project-policy.json`, its
  JSON Schema, examples and `docs/project-policy-contract.md`, its validator (the `contract` gate of
  the delivery gates Action, `mhw policy check` until then) and the `baseline_override` section of
  2026-11-20 leave in the final version (#700).
- **What they carried moves to native elements.** The risk model and the high-risk approval rule live
  in a global skill, ~~`scm`~~ `github` (renamed 2026-12-23, #757), with the merge rules (#698). High risk is `semver:major`, or a change to
  the deny floor, the hooks, the global brief, the admin installer or the merge route (decision 7). ~~A
  repository overrides the skill through its harness's own agent and skill hierarchy (decision 10).~~ *(Struck
  2026-12-23, #757: a project skill of the same name is ignored. See the amendment of that date.)*
- **What does not change.** The refusal to materially advance a violation; PROD as the harm perimeter,
  with STG as its checkpoint; risk-based authorization (a low-risk change may promote automatically
  after every gate passes, a high-risk PROD deployment needs the owner's explicit approval for the exact
  revision); the CI regression stack required for every merge, with no bypass (decision 5); recovery
  prepared before exposure. Only the carrier changes. A project override may add or tighten method
  rules and may not loosen any of these (decision 9).

Options considered: (1) **native carriers, a global skill a repository overrides through its harness
hierarchy (chosen, the owner's choice)**: no mhw-specific file to version, validate or migrate per
project; trade-off below. (2) **Keep `project-policy.json` as the one machine-checked carrier**: a
schema and a fail-closed gate refuse a missing or malformed risk model before deployment, whatever an
agent believes; rejected because it is the per-project mhw structure the owner refused, and no project
ever declared it (the carriers section above). (3) **Keep both**: two sources of one risk rule that
drift apart.

Consequences. Good: one source for the risk rule, read by every agent through its own harness; nothing
to adopt per project; an override uses the mechanism the vendor already maintains. Bad: **this trades
a machine check for agent judgement.** A schema refuses a malformed rule; a skill is an instruction an
agent reads and may misapply, and a project-level skill that loosens the rule is refused by nothing
mechanical. That holds unless the skill's rule is also evaluated by a test or a CI step, which #698's
acceptance criteria require for the risk rule; the loosening limit of decision 9 stays an instruction.
Bad: the add-only check of `baseline_override` and the 85 coverage floor it validated lose their
validator; the floor stays in the method's Definition of Done, checked by each project's own CI.

**Evidence level: written.** Nothing is implemented: the removal is #700 and the skill rule with its
test is #698. Until both merge, `project-policy.json` and its gate stay in the tree, and no project
declares them.

#### Amendment — no project overrides the risk rule (2026-12-23, Issue #757)

- **Status of this amendment: ~~proposed (agent-written, awaiting the owner's ratification)~~ accepted 2026-12-23
  ([ratification](https://github.com/tedeuxx/mhw/pull/778#issuecomment-8011237712)).** It corrects a claim of the
  amendment above and narrows what a project may change. The lock does not change.
- **The claim was false for skills.** On Claude Code 2.1.357 a project skill with the name of a user-level skill is
  ignored, with no warning ([measured in a throwaway home](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8007210240)). A
  project agent of the same name does replace the user-level one.
- **The risk rule and the owner's approval of a high-risk deployment are not adjustable by a project**, by any route. A
  project may add to them and may not loosen them. The paths the `github` skill lists are mhw's own, so in any
  other repository every release candidate is high risk.
- **Considered and not chosen.** Let each project declare its own paths: that is the per-project structure the owner
  refused, and no project needs it today. Treat the listed paths as complete everywhere: a project's own protections
  would then read as low risk.
- **Consequences.** Good: the safe answer needs no declaration. Bad: every other project that has a release
  candidate sends each one to the owner, a harmless one included. Bad: it is an instruction, and nothing refuses a
  project agent that loosens the rule.
- *Evidence level:* the precedence is measured on one version; the rule is written, not installed.

#### Amendment — the contract is removed, and the gates that read it go with it (2026-12-24, Issue #700)

- **Status of this amendment: ~~proposed; it waits for the owner's own comment on
  [#700](https://github.com/tedeuxx/mhw/issues/700).~~ accepted 2026-12-24, ratified by the owner in
  [his own comment](https://github.com/tedeuxx/mhw/issues/700#issuecomment-8047509846).** In the session of 2026-12-24 he chose *"Remover tudo agora"*
  ("remove everything now"), and an agent [recorded it](https://github.com/tedeuxx/mhw/issues/700#issuecomment-8042926286).
  An agent's record is not his ratification, and his general
  [authorization](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8038442547) does not cover this, so he ratified it
  by name: the removal of `project-policy.json` and of the gates, with the lock unchanged.
- **Removed, as the 2026-12-19 amendment decided:** `project-policy.json`, its schema and examples,
  `docs/project-policy-contract.md`, its validator (the `contract` gate) and `baseline_override`.
- **Removed with it, which that amendment does not name:** the `container`, `installed-stg`, `classify`,
  `recovery-plan` and `prod-validation` gates of the delivery gates Action. Each one began by validating the contract
  and took from it what it checked: the image, the journeys, the risk scenarios, the thresholds, the risk rules and
  the recovery mode. Without the contract none of them can run. Neither of the owner's other two repositories names
  `project-policy.json` or the delivery gates Action on its default branch (code search, 2026-12-24). A copy
  somewhere else was not looked for.
- **The lock does not change.** What STG and PROD need before a revision reaches them is what the 2026-10-17 amendment
  says. A project holds it with its own workflow, required checks and protected environments. The `environment` gate
  stays: it checks that an environment has a required reviewer.
- **A step that still names a removed gate fails**, with exit 2 and the gate's name. It never passes.

Options considered: (1) **remove them with the contract (chosen)**. (2) Rewrite each to take its values as inputs: a
new interface that no project asked for, to test and to version. (3) Keep the contract for these gates alone: the
per-project structure the owner refused.

Bad: **the lock stays a rule, and no mhw gate checks it; each project's own pipeline must.** mhw no longer checks, in any repository, that evidence is complete and bound to the exact revision.
Neither of the owner's other two repositories names `project-policy.json` or the delivery gates Action on its default
branch (code search, 2026-12-24). A copy somewhere else was not looked for.
A project that adopts the lock writes these checks itself.

**Evidence level.** The refusal of a removed gate is written and tested. The rest is a removal.

## Consequences

- **A lock on his own aims makes the firewall a two-sided control: it can refuse the owner.** To stay
  usable, a refusal must reach him in a form he can answer. ~~That is the human-in-the-loop escalation
  of ADR-0013, which is in PR #2 and not yet merged. Until it lands, a refusal has no defined
  escalation path.~~ **ADR-0013's PR #2 merged on 2026-10-01. Its escalation path is now defined in
  the installed global brief as an instruction; whether a session loaded and followed it still needs
  session evidence, and no hook enforces the path.**
- ~~**Proposed (agent-written, awaiting owner ratification):**~~ **Accepted (owner, 2026-10-17): he can
  change his principles only through the ADR process, never mid-session.** ~~A principle he
  wants to relax is amended or superseded by a record he ratifies. An instruction typed into a session
  does not unlock it.~~ **Changing a ratified lock requires a new ADR explicitly ratified by the owner.
  An in-place amendment, session instruction, Issue comment, pull-request discussion or agent judgment
  cannot change or unlock it.** This keeps a lock from being argued away under pressure, which is the
  point of having one.
- Bad: "enforced" is not yet true. ~~The firewall's only installed control is a user-level instruction
  (ADR-0010), and a project instruction can contradict it in every harness (ADR-0014). A lock written
  into the global brief would be at the same level: **written, then installed**, not enforced.~~ **The
  reference workstation now reports the managed layer and deny floor installed, the user layer
  installed, and admin paste filters installed. Those are installation claims, not proof that this
  lock is loaded or enforced. The concrete lock in this ADR remains written policy only until #192
  delivers its carriers and they are separately installed, loaded and enforcement-measured.**
- Bad: a lock is a judgement about intent. Unlike a secret or a client name, it has no string to match,
  so a mechanical check is unlikely. Most locks will probably stay at instruction level.
- Bad: a false refusal costs the owner time on his own legitimate work. The interview must define each
  lock tightly enough that a false refusal is visible to him and can be overruled through ADR-0013's
  escalation.

## Links

- `AGENTS.md`, "Fundamental purpose". ADR-0004 (Stoic foundation). ADR-0010 (global brief).
  ADR-0013 (HITL escalation, PR #2). ADR-0014 (firewall vs plugin). Issue #25 (owner interview and
  ratification, 2026-10-17). Issue #192 (implementation intake).
- The lock's carriers (2026-11-07): [docs/project-policy-contract.md](../project-policy-contract.md),
  [docs/reference-cicd.md](../reference-cicd.md), [docs/recovery-reference.md](../recovery-reference.md)
  and the coverage report [docs/deployment-lock-coverage.md](../deployment-lock-coverage.md).
- mhw's own PROD test (2026-11-08, ~~proposed~~ accepted 2026-11-18, [ruling](https://github.com/tedeuxx/mhw/issues/24#issuecomment-6978107613)): Issue #452, `.github/workflows/tests.yml`
  (`prod-canary-installed-not-enforced`), ~~`.github/scripts/prod_canary.py` and
  `.github/scripts/prod-canary-container.sh`~~ `.github/scripts/prod-canary.js` (Node since #501, S31
  of #470; it also checks that the installed package carries no `.py`, `.sh` or `.ps1` file but those a
  later slice still retires).
- The coverage floor and the add-only baseline override (2026-11-20, ~~proposed~~ accepted 2026-11-20, [ruling](https://github.com/tedeuxx/mhw/issues/523#issuecomment-7053423698)): Issue #523,
  [ADR-0044](0044-documentation-and-dod-baseline-with-an-add-only-override.md),
  `global/project-policy/project-policy.schema.json`.
- The carrier moves to native elements (2026-12-19, ~~proposed~~ accepted): Issue #692, implementation #700
  (removal) and #698 (the risk rule in the `scm` skill); requirements document revision 5, section 0a.
- mhw's own PROD test on macOS (2026-12-22, ~~proposed~~ accepted 2026-12-24, [authorization](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8038442547)): [#759](https://github.com/tedeuxx/mhw/issues/759), [PRD](../mhw-product-requirements-document-project.md) decision 45. The canary runs on Linux on every pull
  request and on macOS, as `macos-canary`, on the release candidate only. The lock's reference workflows are
  removed ([ADR-0046](0046-delivery-gates-as-a-reusable-github-action.md), 2026-12-22 amendment); the lock
  itself does not change.
- No project overrides the risk rule (2026-12-23, [ratified](https://github.com/tedeuxx/mhw/pull/778#issuecomment-8011237712)): [#757](https://github.com/tedeuxx/mhw/issues/757#issuecomment-8007210240),
  the `github` and `repository-onboarding` skills, requirements document section 0a.
