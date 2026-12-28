# ADR-0084: phw publishes what each run cost at list price, and other projects publish no cost and no split by agent

- **Status:** proposed; the owner decided that the figures are public ([#857](https://github.com/tedeuxx/phw/issues/857)), and the record as a
  whole waits for his ratification
- **Deciders:** the owner, on publishing every figure of this repository's effectiveness; Claude, on the fields, the meaning given to the
  estimate and the default for other projects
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
- **The estimate is published only where the record's `costBasis` is `list` for every model**, the value seen in a real record, because the
  vendor lets an organisation replace list price with its contracted rates (`modelPricing` in managed settings). The vendor documents `costBasis` as
  [describing the model's latest request](https://code.claude.com/docs/en/agent-sdk/typescript), so a price table that changed during the
  session can leave other rates in the sum.
- **`by_agent` holds input tokens only.** The record does not split output or cost by agent.
- **The default for a project is tokens, in total and by model, with no estimate and no `by_agent`.** A line `worklog-cost: public`, alone, in the root `AGENTS.md` turns on the estimate and
  `by_agent`. This repository carries it.
- **Never posted:** conversation, prompts, session titles or another project's work. An agent that is neither phw's nor built in is `custom`. A
  session that also served another project posts `unavailable`.
- **Cost and the agent used never block a merge.**

## Consequences

- Good: a thread's run shows what it consumed, and anyone can read it.
- Good: a later read of the same session record can show that a posted number was too high.
- Bad: a model copies the numbers by hand. The check holds that the sums agree, not that they are true.
- Bad: the record stops at the last finished turn, so every figure from a thread is a lower bound.
- Bad: the record is the vendor's undocumented data and can change.
- Bad: a published figure cannot be taken back.
- Bad: `by_agent` is expensive to read, because the events carry the conversation, so it will often be missing or partial.

## Links

- [#857](https://github.com/tedeuxx/phw/issues/857)
- [The contract](../../method/scripts/worklog-contract/README.md)
