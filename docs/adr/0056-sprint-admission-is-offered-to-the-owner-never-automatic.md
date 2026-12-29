# ADR-0056: Sprint admission is offered to the owner, never automatic

- **Status:** ~~proposed~~ accepted; amended 2026-12-28: ADR-0087 retires the offer and keeps never automatic. (ratified by the owner on 2026-12-19, [«sim, ratifico a ADR-0056»](https://github.com/tedeuxx/mhw/issues/692#issuecomment-7870209802), with #532's criterion 5 accepted as met through the milestone's `sprint-planning` line)
- **Deciders:** the owner, through his ask on [#532](https://github.com/tedeuxx/mhw/issues/532)
  (2026-11-20) and his `ready` on it at the 2026-11-22 grooming; designed by the `agents-lead` intake on
  that Issue; written by the developer lane for #532
- **Date:** 2026-12-06
- **Amends:** the plugin-era rule of mhw#325 (transferred from tadeumendonca-skills#365) (2026-08-30), carried in `method/commands/new-issue.md` step 6
  and in `agents-configuration`. It does not reverse it.

## Context and problem

The owner, verbatim:

> «verifiquei que itens abertos no issue tracker por fora da sessao nao sao refletidos automaticamente
> em um sprint atual que esteja em vigor em outra sessao. gostaria de pensar solucoes para assim que
> abrir um issue caso tenha um sprint em andamento na abertura voce possa confirmar se ele deve
> integrar-se ao sprint atual. algo como enter para seguir com esse comportamento por default.»

The method's rule since mhw#325 (transferred from tadeumendonca-skills#365) is quoted in `new-issue` step 6:

> «review e retrospective geram issues somente ao final do sprint e submetidos a priorizacao do backlog
> do proximo. itens nao podem ser criados dentro do sprint automaticamente sem verificacao HITL.»

The rule forbids admission that is **automatic** and **without HITL verification**. Step 6 said more:
*"this command sets no milestone, for any type"*. So an Issue filed while a sprint runs reached that
sprint only at the next planning, or by a hand edit nothing recorded. #531 is a live case: it was filed
after `mhw-sprint-01` was composed.

## Decision drivers

- Keep the protection of mhw#325 (transferred from tadeumendonca-skills#365): nothing enters a running sprint without the owner's answer at that moment.
- Give the owner the default he asked for, without letting a default fire when nobody is there.
- Record every answer where any later session can read it, because the sprint runs across sessions.
- Add no hook and no CLI verb. The method is instructions plus reviewed queries (ADR-0035; the CLI is
  distribution-only since the CLI native baseline, `docs/mhw-product-requirements-document-cli-native-baseline.md`).

## Considered options

1. **A picker the owner answers, with the admission recommended (chosen).** After filing, and at
   session start and the `/autonomy on` preflight for an Issue nobody answered, the main session asks
   one question with three options: *Admit to \<milestone\> (Recommended)*, *Keep for the next planning*,
   *Decide when it is ready*. Each answer is a column-0 comment on the Issue. Trade-off: a recommended
   default becomes a habit, so this is HITL at reduced strength. Accepted because
   `gh issue edit --remove-milestone` reverses it and the owner priced milestone acts as non-critical at
   mhw#338 (transferred from tadeumendonca-skills#383).
2. **Automatic admission of every Issue filed while a sprint runs.** Rejected: it is the exact act mhw#325 (transferred from tadeumendonca-skills#365)
   forbids, and it would change a running sprint's completion bar with nobody choosing it.
3. **A hook that asks or admits on `gh issue create`.** Rejected: the workstation adds hooks only for
   existential risk (ADR-0035), a hook sees one command string and one `cwd`, and an Issue filed in the
   browser never passes through it.
4. **A `mhw sprint admit` CLI verb.** Rejected: the CLI carries distribution only since the CLI native
   baseline, and the act is two `gh` calls the method can publish.

## Decision outcome

~~Option 1. The operative wording is in `method/commands/new-issue.md`, *Sprint admission*; the query is
the `# sprint-admission: candidates` block of `agents-configuration`'s session-start check 10, which
`autonomy.md`'s preflight runs as a pendency class.~~

- ~~**The picker runs only when all hold:** `loop-mode: scrum` read from the record, the repository in
  `loop-mode-repos`, an active milestone carrying its planning line, the owner present, and the Issue not rite output.~~
- ~~**No answer admits nothing.** *Default* means only the option the picker recommends, which the owner
  still chooses. No answer, no picker, a subagent context, a headless run or an AFK drain admits
  nothing, and the Issue keeps no milestone. The question waits for the next session-start check or
  preflight.~~
- ~~**The marker:** `sprint-admission: admitted|declined|deferred <milestone title> <YYYY-MM-DD>`, posted
  by the owner's account. The newest one for that milestone wins.~~
- ~~**An admission** re-reads the candidate and its markers just before writing, assigns the milestone,
  inserts~~ ~~`Admitted <date> (sprint admission, #532): #<n>`~~ ~~`Admitted <date> (sprint admission): #<n>` (2026-12-24, #757) at the tail of the ranked body, just before
  `## Rites ran` (composed with jq from the milestone `gh issue view` returns, so the line never lands
  inside the rite record), and re-reads both to confirm. The milestone PATCH is not a compare-and-swap, and it is the only `gh api`
  call; where a layer refuses it, the assignment and the marker stand and the missing line is reported
  to the owner as his action.~~
- ~~**A candidate** is open, has no milestone, was opened by the repository's owner (on a public
  repository anyone can open an Issue, and only his are his to admit; the rule assumes a personal-account
  repository, since under an organisation no author matches the owner and nothing is offered), was filed on or after the UTC day of the active
  milestone's `- sprint-planning <date> <link>` line under `## Rites ran`, is not rite output, and has no answer for that milestone or a `deferred` one while it now carries
  `ready` and an `sp:N`.~~
- ~~**Rite output** is marked by a column-0 `rite-output: /<rite> <iteration>` line in the Issue body,
  written by the rite that files it, and is never offered.~~
- ~~**`kanban`:** no picker, and the check asks the tracker nothing. The mode is read from the record,
  never inferred from a query.~~
- ~~**Never mid-drain.** An admission is an arrival; a running drain's entry snapshot is fixed, so an
  admitted item is worked from the next `/autonomy on`, and its preflight refuses until it carries
  `ready` and `sp:N`.~~

~~**#532's criterion 5 dissolved before this slice, and its anchor is replaced.** It asked `mhw
milestone read` to print `created_at`. That verb was removed with `mhw milestone` at #593. The milestones
endpoint returns `created_at`, but only through `gh api`, and the owner's own user settings on the
reference workstation may deny `Bash(gh api:*)`; an agent refused there must not route around it. So the
check makes no `gh api` call. Its anchor is the date `/sprint-planning` writes into the milestone
description at its step 5a (mhw#598), read from the `milestone` object that `gh issue list` returns.
Its suite asserts the comparison against a stub `gh`.~~

~~**What that anchor costs, named as limits:** it is a UTC day, not an instant, so an Issue filed on the
planning day before the rite ran is offered too (an extra question, never a silent admission); a sprint
with no planning line (composed before mhw#598, as `mhw-sprint-01` was) is *not read*: the check exits
4 and says so, and nothing is offered until a planning line exists; where a settings layer denies
`gh api`, `/sprint-planning` step 5a cannot write the line (its write is a `gh api` PATCH), so on such a
workstation the check always reads *not read*: inert, but loud; a re-run of planning moves the start
later. **Not read is a finding, never a pendency:** it is reported once and does not block a session or
`/autonomy on`'s entry, because no answer from the owner can clear it and it admits nothing. A failed
read exits with another non-zero code and is reported as a failure.~~

### The strike sweep

Struck or amended in the same change: `new-issue` step 6 (*"this command sets no milestone, for any
type"*), `agents-configuration` (*NOTHING is admitted… an Issue is filed with NO milestone*),
`autonomy.md` (the unassigned-count paragraph, the pool-growth sentence, the preflight table and the
arrival paragraph), `sprint-planning` (placement, and the `rite-output:` line on what it files),
`sprint-retrospective` (the ratified-finding filing) and `scrum-master` (*Do not place work*).

## Consequences

- ~~Good: an Issue filed while a sprint runs reaches the owner's decision in the first session he opens,
  and the answer survives that session.~~
- ~~Good: no new mechanism; one reviewed query, one write sequence and one comment format, and only the
  ranked-body PATCH needs `gh api`.~~
- ~~Bad: nothing enforces any of it. A session that skips the picker looks like one that found no sprint
  running, and a `--milestone` added without an answer still executes silently.~~
- ~~Bad: `gh issue edit` is not on the workstation allow list, so a native permission prompt may follow
  the picker. Widening the allow list is the owner's call and is not made here.~~
- ~~Bad: what Enter does in each harness's picker is a hypothesis. #532's criterion 9 owes a probe in a
  fresh session with the owner present; until it runs, nothing claims Enter admits.~~

## Amendment 2026-12-28 (#859): the offer is retired

Accepted on 2026-12-29 with [ADR-0087](0087-a-scrum-sprint-runs-week-by-week.md), which retires the offer: no picker,
candidate block, `sprint-admission:` marker, `rite-output:` line or preflight row. An Issue that arrives while a sprint
runs waits for the next planning, unless the owner places it by naming it. **Nothing enters a running sprint by itself**,
the rule this record kept, stays. The decision outcome and the consequences above are struck: they are the offer as it
was decided.

## Links

- [#532](https://github.com/tedeuxx/mhw/issues/532), [#531](https://github.com/tedeuxx/mhw/issues/531)
- `method/commands/new-issue.md`, `method/commands/autonomy.md`,
  `method/skills/agents-configuration/SKILL.md`
- [ADR-0048](0048-the-baseline-renders-the-gh-api-rules.md) (the milestone calls),
  [ADR-0035](0035-workstation-blueprint-reconciliation.md) (hooks only for existential risk)
