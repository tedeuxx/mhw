# phw-basic

A guided lesson for someone who works with e-mail, spreadsheets and documents and is new to Claude. The person types
`/welcome` and, in the same conversation, does a small invented office job in twelve steps. On the way they learn how to ask, folders,
permissions, Office files, projects, memory, skills, connectors, plugins and scheduled tasks. The last step is a task of their own.

**It is not published yet.** The marketplace of this repository does not list it. No person has taken the lesson, and it was
not tried in the Claude app.

## What it holds

| Part | What it is |
| --- | --- |
| `skills/welcome/SKILL.md` | how Claude teaches, how the person comes back, and the limits of the lesson |
| `skills/welcome/steps.md` | the twelve steps |
| `skills/welcome/example/` | the invented job: an e-mail, a table of costs, a report template and six drawings |

It has no hook, no agent, no connector and no program. Its limits, such as "send nothing during the lesson", are instructions
that Claude follows, not locks.

## What it needs

- **On an account that also has phw, type `/phw-basic:welcome`.** Plain `/welcome` may open phw's own setup.
- The lesson is written for the Claude app, in Cowork and in the newer layout where chat and Cowork are one. Cowork needs a paid plan.
- The step with a folder of the computer needs the desktop app. Without it, the lesson uses files in the conversation.
- It speaks the person's language: the files are in English, and Claude translates the example.

It is under the [Apache License 2.0](LICENSE). Its files are written by hand here. The developer plugin, [phw](../phw/README.md), is another package, generated from this
repository's sources.
