# ADR-0084: phw publishes what each run cost at list price, and other projects publish no cost and no split by agent

- **Status:** accepted (the owner's [choice on #857](https://github.com/tedeuxx/phw/issues/857#issuecomment-8157976439), 2026-12-28).
  ~~The 2027-01-02 amendment is proposed.~~
  The owner accepted the 2027-01-02 amendment on 2027-01-02 ([the record of his choice](https://github.com/tedeuxx/phw/issues/864#issuecomment-8309886017)).
- **Deciders:** the owner, on publishing every figure of this repository's effectiveness and on the default for other projects; Claude, on the
  fields and the meaning given to the estimate
- **Date:** 2026-12-28

## Context and problem

A claude.ai project thread recorded no usage: its shell cannot read its own session log, so `worklog` posted `unavailable`. The thread can read
its own session record, which holds tokens per model and an estimated cost. The tracker is public, and the `worklog` skill ships to everyone who
installs phw.

## Decision drivers

- phw is a proof of a thesis. The owner: «eu entendo o phw como uma prova de tese então faz mais sentido deixarmos tudo público das nossas
  métricas de avaliação de eficácia da configuração de harness».
- A number is published only as what it is.
- Another developer installs phw without publishing a cost or the split of tokens by agent, unless they choose to.

## Considered options

1. **Publish tokens in total and by model everywhere, and add the estimate at list price and the split by agent only where the project says so,
   as phw does (chosen).** Trade-off: a project that wants those two adds a line, and model names are posted by default.
2. **Publish tokens only, everywhere.** Rejected: the owner wants the cost and the split by agent seen, and tokens alone do not show what a run cost.
3. **Publish all of it in every project.** Rejected: the skill would post a cost on other people's trackers by default.
4. **Collect with OpenTelemetry.** Rejected: it gives cost by agent, but it needs a collector that nobody runs.

## Decision outcome

- **The `usage` object gains three optional fields**: `list_price_usd_estimate`, `by_model` and `by_agent`. `schema_version` stays 1, because an
  event posted before them stays valid.
- **The estimate is list price, not money spent.** It is what the harness computes from the tokens. The record's own `total_cost_usd_note`
  field says: "An estimate, not a bill. What the person pays depends on their plan." The owner pays a subscription. It is never written as
  `credits`.
- **The estimate is published only where the record's `costBasis` is `list`** ~~for every model~~, the value seen in a real record, because the
  vendor lets an organisation replace list price with its contracted rates (`modelPricing` in managed settings). The vendor documents `costBasis` as
  [describing the model's latest request](https://code.claude.com/docs/en/agent-sdk/typescript), so a price table that changed during the
  session can leave other rates in the sum.
- **`by_agent` holds input tokens**, ~~only~~ and their list price under the conditions of the 2027-01-02 amendment. The record does not split output ~~or cost~~ by agent.
- **The default for a project is tokens, in total and by model, with no estimate and no `by_agent`.** A line `worklog-cost: public`, alone, in the root `AGENTS.md` turns on the estimate and
  `by_agent`. This repository carries it.
- **Never posted:** conversation, prompts, session titles or another project's work. An agent that is neither phw's nor built in is `custom`. A
  session that also served another project posts `unavailable`.
- **Cost and the agent used never block a merge.**

## Consequences

- Good: a thread's run shows what it consumed, and anyone can read it.
- Good: a later read of the same session record can show that a posted number was too high.
- Bad: ~~a model copies the numbers by hand.~~ The check holds that the sums agree, not that they are true.
- Bad: the record stops at the last finished turn, so every figure from a thread is a lower bound.
- Bad: the record is the vendor's undocumented data and can change.
- Bad: a published figure cannot be taken back.
- ~~Bad: `by_agent` is expensive to read, because the events carry the conversation, so it will often be missing or partial.~~

## Amendment 2027-01-02: each model keeps its own estimate, and the cost of input is split by agent (#888, #864)

**Status of this amendment:** ~~proposed until the owner accepts it.~~ accepted 2027-01-02, on a decision card
([the record of his choice](https://github.com/tedeuxx/phw/issues/864#issuecomment-8309886017)).

**Problem.** A session that used a second model lost its whole estimate, because the record gave a `costBasis` for one model only. The split by agent
held tokens without a cost, and it did not say what the main session had done, so an orchestration that spent more than the build could not be told
from a session that built.

- **The estimate is published for each model whose `costBasis` is `list`.** Any other model has null, and so has the total. An absent basis is not
  proof of a list price, except where the record repeats, to the token, totals that had one. One thread's record did so at the start of two
  turns, read on 2027-01-02. No partial total is published, because it would be read as the whole. This
  strikes "for every model" above.
- **A row of `by_agent` may hold the list price of its input**, where the project publishes cost and where a small table of published rates gives back the
  record's own cost of each model within 1%. Otherwise the row holds tokens alone. The table carries its date and its source, and a stale rate
  that moves the model's cost by more than 1% fails that check. A smaller error passes, and can make one agent's figure wrong by more than 1%. This
  strikes "only" and "or cost" above.
- **`main_role`** is what the main session declares it did: `orchestration`, `build`, `both` or `unknown`. The record cannot show it.
- **A script takes the numbers**, `method/scripts/worklog-usage.mjs`: the model copies none by hand, except from a page too short to be saved to a file. This
  strikes the two bad consequences above on copying by hand and on `by_agent` being expensive to read: a saved page is not read into the context.
- `schema_version` stays 1: every older event stays valid.
- Bad: output by agent is still unknown, and a role declared wrongly is not noticed.
- Evidence level: *written and tested*. Not installed~~, and no worklog event holds a split made by the script yet~~. One project thread's record holds a split
  made by the script, run from the repository ([#864](https://github.com/tedeuxx/phw/issues/864#issuecomment-8301606818)). That split covers 97% of the input tokens, and it says that it is partial.

## Links

- [#857](https://github.com/tedeuxx/phw/issues/857)
- [The contract](../../method/scripts/worklog-contract/README.md)
