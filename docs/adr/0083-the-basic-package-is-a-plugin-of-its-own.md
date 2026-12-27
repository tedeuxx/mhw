# ADR-0083: The basic package is a plugin of its own, and its welcome is a lesson

- **Status:** accepted
- **Deciders:** the owner, on the two packages, the audience and what the lesson teaches (decisions 79 to 81 of the
  [project PRD](../mhw-product-requirements-document-project.md)); Claude, on the form below
- **Date:** 2026-12-27

## Context and problem

The basic package is for people who do office work and write no software. The owner wants one entry point, `/welcome`, that starts in the
current conversation and teaches every element of configuration and personalisation, over an invented project. He left the
order and the form to Claude.

The developer plugin cannot hold it. It loads in every session about forty skills and agents, hooks that need Node.js, and rules on branches and pull
requests. None of that means anything to this person.

## Considered options

1. **A second plugin in the same marketplace, with one skill (chosen).** The person adds the same marketplace and clicks another name. Trade-off: two
   plugins offer a `welcome`, so an account with both has two.
2. **One plugin whose `welcome` detects the audience.** Rejected: the hooks, the agents and the rules would load for both.
3. **A page or a video outside Claude.** Rejected: the person learns by doing, and the owner asked for the current conversation.

## Decision outcome

- **`plugins/phw-basic/` is written by hand.** It shares no text with the developer method, so nothing generates it.
- **It has a skill and files, and nothing that runs**: no hook, agent, connector or program. The person connects services by hand, in the lesson.
- **The lesson makes its Office files itself**, in the person's language, from the text of `example/job.md`. Only the six drawings are
  files, because a drawing needs no translation.
- **It guides by what a button does.** The vendor is changing the app's menus, so a lesson tied to one layout would be wrong for part of
  the people.
- **The marketplace lists it only after the owner has seen it.** Until then it is in the repository and nobody can add it from the marketplace.

## Consequences

- Good: a person with no technical background loads one skill and no rule about code.
- Good: the lesson needs no file in each language.
- Bad: each lesson is a little different, because Claude writes the files and translates the text.
- Bad: the limits of the lesson are instructions. No hook refuses anything in this package.
- Not measured: the lesson in the Claude app, the copy of the drawings to the person's folder, and whether a beginner reaches the last step.
