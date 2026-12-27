---
# managed-by: personal-multi-harness-workstation-configuration; source: method/skills/repository-onboarding/SKILL.md; plugin phw; do not edit, re-run the installer
name: "repository-onboarding"
description: "Onboard a repository onto the documentation baseline: check its baseline items read-only and report each gap, or, when asked to scaffold, write the missing default files, never over one that exists. Use when a repository is new to the method, when the owner asks what documentation it is missing, or when a project needs to work differently from one of phw's skills or agents, or to add a skill of its own. Not for its GitHub settings (see repository-settings)."
user-invocable: false
metadata:
  purpose: "a repository can be brought onto the documentation baseline from inside any agent harness, with no CLI in the path"
---

The phw plugin loaded this skill: dispatch an agent that it names as `phw:<name>`.

# Onboard: the documentation baseline, validated or put in place

**What this does.** It reads one repository (the project) against the documentation baseline the
`documentation-standard` skill declares (*The documentation baseline*), and reports each gap as one
line. Asked to scaffold, it first writes the missing files of the default proposal. You run the procedure yourself. It also says how a project adjusts phw or adds a skill of its own (*How a project
adjusts a phw skill or agent*, below). The merge route's settings are in `repository-settings`.

**Default: read-only.** Scaffold only when the owner, or the task you were given, asks for it.

## 1 · The project

The project is the repository the owner named, else the current working tree's top
(`git -C <dir> rev-parse --show-toplevel`). Resolve it to its real path. If it is not an existing
directory, say so in one line and stop.

## 2 · Scaffold, only when asked

**Never write a file that exists. Never write through a directory that resolves outside the project.
Never write an ADR record.** Decide all three for every file **before you create anything**: a check
made after creating a directory through a link has already written outside.

1. **The files**, for each baseline item the owner did not name as absent, with `<name>` the project directory's name in
   lowercase, every run of other characters a single hyphen, and `project` when nothing is left:
   - the README, the requirements document, the ADR library's `README.md` and `template.md`, the
     architecture and the sequences documents, with the contents in *The scaffold's contents* below.
2. **The checks, for every file, before anything is written:**
   - it does not exist yet, and is not a symbolic link (a dangling one included);
   - the nearest ancestor of its directory that exists resolves (`realpath`) to the project or a
     directory under it;
   - it is not at or under the ADR library, compared case-folded on the resolved path, unless it is the
     library's `README.md` or `template.md`. A record earns its place by explaining the current code, so
     the scaffold never writes one, not even a placeholder.

   If any file fails the second or third check, write nothing and report it. A file that exists is
   skipped, not an error.
3. **Write the rest**, each with `WROTE <path>`; when none was missing, `NOTE  nothing to write: every
   baseline file exists`.

### The scaffold's contents

With `<prd>` as `docs/<name>-product-requirements-document-project.md`, `<adr>` as `docs/adr`, and
`<prd-to-adr>` the ADR library relative to the requirements document's directory:

- **README**: `# <name>`, then *What this project is and what it does today, mirroring its
  requirements document, `[<prd>](<prd>)`. Keep the two in step: a change that alters what the
  project does updates both.*, then `## Decisions` and *The decision records are in `[<adr>](<adr>/README.md)`.*
- **Requirements document**: `# <name> Product Requirements Document: project`, the empty headings
  `## Problem`, `## Users`, `## Requirements`, `## Out of scope`, then `## Decisions` and *Significant
  decisions are recorded in `[the ADR library](<prd-to-adr>/README.md)`.*
- **ADR index** (`<adr>/README.md`): `# Decision records`, *The Architecture Decision Records of this
  repository, in MADR format. Copy `[template.md](template.md)` for a new one. A record is written only
  when a significant decision explains the current code; there is no record yet.*, then `## Index` and
  the empty table header `| Record | Decision | Status |`.
- **ADR template** (`<adr>/template.md`): `# NNNN — Title of the decision`, the lines `- Status:
  proposed`, `- Deciders:`, `- Date:`, then the MADR headings `## Context and problem`, `## Decision
  drivers`, `## Considered options`, `## Decision outcome`, `## Consequences` (with `Good:` and `Bad:`)
  and `## Links`.
- **Architecture**: `# Architecture`, *Read bottom-up. Replace each layer with this project's own.*, a
  ` ```mermaid ` `block-beta` diagram of one column with three layers (`Application · project
  contributors`, `Runtime · project contributors`, `Platform · vendor`) in the `documentation-standard`
  palette, and its legend line.
- **Sequences**: `# Sequences`, *One flow per diagram, left to right. Replace the steps with this
  project's own.*, and a ` ```mermaid ` `flowchart LR` of four steps (`Request`, `Validate`, `Store`,
  `Respond`).

## 3 · Validate, read-only

Report one line per finding, in this order. `OK` is a pass, `GAP` a gap, `NOTE` information that is
neither.

1. **The items.** Each path item must be a regular file: `OK    <label>: <path>` or `GAP   <label>:
   <path> is missing`, for the README, the requirements document, the ADR library index
   (`<adr>/README.md`) and the ADR template (`<adr>/template.md`). The architecture and sequences
   documents must also carry a line that is exactly ` ```mermaid ` (trailing blanks aside), else `GAP
   <key> diagram: <path> carries no ```mermaid block`. An item the README declares absent is
   `NOTE  <key>: absent, <reason>`.
2. **The total**: `GAP   <n> gap(s) in the documentation baseline`, or `OK    the documentation baseline
   is complete`.

## What holds this, at its real level

**An instruction.** Nothing runs these steps for you, and nothing checks that you ran them all: the
gaps you report are your reading of the tree. The write checks in step 2 are yours to make before writing; no layer refuses a
write through a link, so the order you make them in is the whole of that protection.

## How a project adjusts a phw skill or agent

**Every project works the same way unless it has a real case.** Adjust a skill or an agent only when the standard is
wrong for this project in a concrete situation, and write that situation in the adjustment. When a second project has
the same case, propose a change to phw instead.

The text reaches the agent. Nothing checks that the agent follows it.

**A skill that phw does not have is the normal case and needs none of this.** Put it in the project's
`.claude/skills/<name>/SKILL.md`, under a name that no phw skill uses.

| What the project needs | What to do | What to know |
|---|---|---|
| A small difference in one skill | Write only the difference in the project's `AGENTS.md`, in the section `## Adjustments to phw skills` (below) | The agent has phw's whole skill and the difference. The user-level brief says that the difference wins. Claude Code does not read the section where the project has one of the three files named in the next row |
| One skill replaced in full | Write a project skill **under another name**, and add one line to the project's `AGENTS.md`: `For <subject>, follow <project skill>; here it replaces phw's <skill>.` | An agent that preloads phw's skill still carries it, so it has both texts in front of it. Only the line in `AGENTS.md` tells it which one to follow, and Claude Code does not read `AGENTS.md` where the project has a `CLAUDE.md`, a `.claude/CLAUDE.md` or a `CLAUDE.local.md` |
| One agent to work differently | Write `.claude/agents/<name>.md` in the project, with the same `name:`. Start from a copy of `~/.claude/agents/<name>.md`, without its `managed-by` line. Never `quality-assurance` or `harness-engineer` (below) | It replaces the whole phw agent in that project. phw's later changes to that agent do not arrive, so the project keeps it up to date |

**In a claude.ai project thread**, phw comes from the plugin and three things change:

- A thread does not load `AGENTS.md` by itself. phw's plugin tells it to read the file; nothing checks that it did.
- phw's agents and skills answer to `phw:<name>`, so a project's own agent of the same name does not replace phw's: both are there. Dispatch
  the project's by its short name, never for `quality-assurance` or `harness-engineer`. Which skill a short name opens, when both have
  it, is not measured: use the full name.
- There is no `~/.claude/agents/`. Copy an agent from `https://github.com/tedeuxx/phw/blob/main/method/agents/<name>.md`.

**The section for small differences** has this fixed heading and one entry for each skill, with the skill's exact name. Write
the difference and the case that needs it, never a copy of the skill:

```
## Adjustments to phw skills

### documentation-standard

Diagrams are in PlantUML, not Mermaid, because this project's site renders only PlantUML.
```

**What does not work: a project skill with the same name as a phw skill.** Claude Code loads phw's copy and ignores
the project's, with no warning. The same happens when phw later takes a name that a project already uses: rename the
project's skill.

**What is not built:** a phw skill that reads a file of adjustments kept in the project. It was tried and it can work,
but no phw skill does it, so do not write such a file. Take a case that needs it to the owner.

**What no project adjusts, by any of these ways:** the merge rules, the Definition of Done, the holds, the verdicts and
the safety rules of the common brief and of the owner's profile. A project may add to them, a criterion to the Definition of Done for example,
and through the section only to the Definition of Done, and never loosens one. Nothing mechanical refuses one that does, so
whoever reviews a project's own skill or agent, or its section `## Adjustments to phw skills`, checks, above all a project's own `product-lead`, which can block a merge, or `scrum-master`, which carries requests to the owner.

**No project replaces `quality-assurance` or `harness-engineer`.** Before dispatching either, the main session checks
that the checkout's `.claude/agents/` defines neither; if it does, stop and tell the owner. The `name:` field decides, not
the file name. The commands are in `workflow`, *Before every dispatch of the gate or the harness lens*.

## What this skill never does

- It opens no Issue and posts nothing. A gap goes to the owner in your reply.
- It never overwrites a file, and never writes an ADR record.
