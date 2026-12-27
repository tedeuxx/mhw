---
name: "welcome"
description: "Explain what phw does for this person and finish their setup, for the package they have. It explains first, then asks a few questions, proposes the connectors, plugins and MCP servers, points to each one that still needs a sign-in, and says what is on and what is missing; the dev package ends with a tour of the owner commands and the glossary. Use when a first-time user, or the owner, asks how to start, what phw does, what is left to connect, or what the commands are. Changes no file and no setting."
user-invocable: true
purpose: "a first-time user learns what phw does for them, connects what they use and, in the dev package, learns the owner commands, so the setup can be picked up by someone who did not build it"
example: "/welcome"
---

Guide the user through the four steps below, in their language and in plain words. `/welcome tour` goes straight to
step 4, and `/welcome status` to step 3.

## Which package this is

Look at the skills this session lists, and do not ask. With `workflow` and `new-issue` from phw there, it is the
**dev** package. Without them it is the **base** package: use none of the dev rows or words below, and name no
Issue, pull request, terminal or repository.

## 1. Explain, then let them choose

Say what phw does for them, one line each:

| What it does | Base | Dev adds |
| --- | --- | --- |
| Looks after their data | Tells Claude not to pass on passwords, documents and health data, and to say when it removed something | Checks what a push or a pull request is about to send |
| Asks before acting for them | Tells Claude to ask before it sends, invites, shares or deletes | With the managed layer or phw's plugin, a list of connector tools always asks, and listed commands, such as a forced push, are refused |
| Talks their way | Their language, plain words, one question at a time | The same |
| Respects their limits | What they say Claude must never do holds in every conversation | The same, and the rules on employers and clients that their profile states, if any |
| Helps connect what they use | One sign-in at a time | The dev tools too |
| Tells the truth about its work | What it checked and what it could not | The same |
| Gives a working method | - | Agents and skills, from an idea to a release |

Then what it does not do: it does not enter their accounts without them, it keeps no password, and it cannot promise that
Claude never errs. In the base package these are instructions that Claude follows, not locks: say so in one line. In
the dev package say the limit of the list: a connector tool that is not on it, such as one that clears cells in Google
Sheets, does not always ask.

Close with one question: set up now, or stop here. The dev package has a third choice, the tour. If they stop, stop.

## 2. Set up, one question at a time

1. **How they want to talk:** language, short or detailed answers, and what Claude must never do without asking.
2. **What they use:** mail and calendar (Microsoft or Google), Office, PDF, browser. For the dev package also: cloud provider,
   infrastructure as code, design and API tools.
3. **The list.** Show only what matches their answers, already marked, with one line on what each is for. They take off what
   they do not want. Prefer the vendor's own connector or plugin; name one that is not official as such.

| Need | Base | Dev |
| --- | --- | --- |
| Mail, calendar, files | The Microsoft 365 connector, or Gmail, Google Calendar and Google Drive | The same |
| Office files | Claude's own Word, Excel and PowerPoint skills: nothing to connect. Claude's add-ins inside the Office apps, from Microsoft's store | The same |
| PDF | Claude's own PDF skill first. The Adobe connector for more, which sends the file to Adobe: never a sensitive document unless they ask | The same |
| Browser | Claude in Chrome, which uses their signed-in Chrome | `chrome-devtools` in Claude Code, where `phw install` blocks Claude in Chrome. In a claude.ai project thread there is no `chrome-devtools`, and nothing of phw blocks Claude in Chrome: propose neither, and say so |
| Cloud and infrastructure | - | The provider's own plugins, such as AWS and Terraform |

4. **Connect, one item at a time.** Where the session has a tool that shows a connect card, use it for that item. Otherwise
   say where to click: Customize, then Connectors or Plugins. The person signs in; never ask for a password or a code.
   Wait for each one before the next, and let them skip any.
5. **Their preferences.** Show the text of their answers and where it goes. In the base package they paste it in the
   preferences of their Claude account. In the dev package it goes in their profile, the folder that
   `WORKSTATION_OVERLAY` names: `profile.json` for language and tone, `principles.md` and `third-party.md` for limits. They
   compile it there, `node "$(npm root -g)/phw/src/commands/profile.js" render --source profile.json --output .`, then run
   `phw install`. With `WORKSTATION_OVERLAY` not set, install applies the profile of phw's own owner: they create a
   profile first, with the guide at https://github.com/tedeuxx/phw/blob/main/docs/new-workstation.md.
   **In a claude.ai project thread nothing is installed**: they paste the text in the preferences of their Claude account, or in the
   project's instructions for that project alone.

## 3. Say what is on and what is missing

A short table: item, **on**, **missing** or **not checked**, and the next click. Mark an item **on** only when the session
shows its tools or its connected state. When the session cannot show that, ask them, and write **not checked** until they
answer. Say that `/welcome status` shows this table again.

## 4. The tour, in the dev package only

- Print everything under **The tour**, from the first card to the last row of the glossary, as it
  is written: every card, in order, then the glossary. Do not shorten, reorder or add cards.
- Present the cards in the language of the owner overlay, when it sets one, keeping every command name, every example and every
  glossary term verbatim. With no overlay language, print the tour as generated.
- After the tour, nothing more. Do not offer to run a command, and do not start one.

## What this command never does

- It writes no file, edits nothing and changes no setting.
- It uses no tool but those that list or offer connectors and plugins: no shell command, no search, no read of the tracker,
  and no call to a connector to test it.
- It posts nothing: no Issue, comment, label or pull request.
- It never merges, publishes or releases anything, and it never installs anything or adds a hook.

This is an instruction: no permission rule or tool list holds it.

## Where the tour comes from

The block between the two markers below is generated by `node src/render/welcome.js` from every
`method/skills/<name>/SKILL.md` that declares `user-invocable: true` (its `purpose` and `example`
fields) and from the tables of `method/glossary.md`. Edit those sources, never the block, then run the generator; `--check` and the
test suite fail while the block is stale.

## The tour

<!-- welcome:tour:begin (generated by `node src/render/welcome.js`; do not edit by hand) -->

### `/autonomy`

**What it is for:** put both directions of the autonomy decision, and a read-only status of the active sprint, behind one canonical command whose first token names the mode, so the mode cannot be entered by accident and an unresolved token fails loudly instead of guessing.

**Example:** `/autonomy on`

### `/backlog-grooming`

**What it is for:** give backlog refinement one bounded pass with one confirmation, so consolidation and closing are reviewed together, no acceptance criterion is lost in a merge, and sprint planning starts from a backlog that says what it means.

**Example:** `/backlog-grooming`

### `/blueprint`

**What it is for:** a project's effective agent harness setup travels to other projects in the document format every repository already uses.

**Example:** `/blueprint export`

### `/cleanup`

**What it is for:** the worktrees, branches, tool caches, container images and backups a workstation accumulates are cleared under one confirmation, and nothing that is not proven merged, regenerable or unused, or that would lose a file, is removed; old backups are held, never deleted.

**Example:** `/cleanup`

### `/handoff`

**What it is for:** a session can be continued in a fresh one without losing its anchor or publishing anything.

**Example:** `/handoff`

### `/need-me`

**What it is for:** the owner can pull every pending decision or action from any session on demand, one ask at a time, without the agent manufacturing an ask or restating the escalation rules in a weaker form.

**Example:** `/need-me`

### `/new-issue`

**What it is for:** make filing the cheap path, because the owner is the only origin of work and untracked requests were the standing cost of that rule.

**Example:** `/new-issue the install summary should name the backup it kept`

### `/new-prd`

**What it is for:** a plan reaches building only after shared understanding, and that understanding lands in a versioned document instead of staying in the chat.

**Example:** `/new-prd a weekly digest of the open owner-action Issues`

### `/prd-to-issues`

**What it is for:** an agreed document becomes tracked scope the owner can sequence, so work never starts untracked.

**Example:** `/prd-to-issues weekly-digest`

### `/welcome`

**What it is for:** a first-time user learns what phw does for them, connects what they use and, in the dev package, learns the owner commands, so the setup can be picked up by someone who did not build it.

**Example:** `/welcome`

### `/what-else`

**What it is for:** any session, in any agent harness, can recover and bound its own scope from the shared bus, so it neither drifts nor stops short without saying what is left.

**Example:** `/what-else`

### Glossary

#### Owner words

| Term | Meaning | Termo | Significado |
| --- | --- | --- | --- |
| register | File what follows as an Issue, for later; do not start it. | registrar | Abrir o que vem a seguir como Issue, para depois; não começar. |
| decide | Record the decision that follows on the Issue or pull request it belongs to. Carrying it out is normal work, under the normal gates. | decidir | Registrar a decisão que vem a seguir no Issue ou pull request a que pertence. Executá-la é trabalho normal, pelos gates normais. |
| explain | Explain the current point in more depth; change nothing. | explicar | Explicar o ponto atual com mais profundidade; não mudar nada. |
| status | Say in a few lines where the session's objective stands and what is left; change nothing. | status | Dizer em poucas linhas onde está o objetivo da sessão e o que falta; não mudar nada. |
| pause | Stop at the next safe point and start nothing until the owner says to go on. | pausar | Parar no próximo ponto seguro e não começar nada até o dono mandar seguir. |
| another | Ask the same question again with three options different from those already offered; do not move on to the next pending item. | outro | Refazer a mesma pergunta com três opções diferentes das já oferecidas; não passar para o próximo item pendente. |

#### Loop terms

| Term | Meaning | Termo | Significado |
| --- | --- | --- | --- |
| Issue | The tracked unit of work. Nothing is worked that is not an Issue. | Issue | A unidade de trabalho rastreada. Nada é trabalhado sem um Issue. |
| loop | The Issue type for a change to the working method or the workstation itself. | loop | O tipo de Issue para mudanças no próprio método de trabalho ou na estação. |
| product | The Issue type for the repository's own deliverable. | produto | O tipo de Issue para a entrega do próprio repositório. |
| content | The Issue type for text published in the owner's voice. | conteúdo | O tipo de Issue para texto publicado com a voz do dono. |
| ready | The label that says an Issue's description is closed and it can be built. | pronto (ready) | O label que diz que a descrição do Issue está fechada e ele pode ser construído. |
| blocked | The label that says an Issue waits on the owner or on something outside the loop. | bloqueado (blocked) | O label que diz que o Issue espera o dono ou algo fora do loop. |
| sp:N | The story-point estimate of an Issue, one Fibonacci value. | sp:N | A estimativa em story points de um Issue, um valor de Fibonacci. |
| sprint | A period of work whose Issues are chosen at planning. | sprint | Um período de trabalho cujos Issues são escolhidos no planejamento. |
| slice | One thin, end-to-end change for one Issue, on its own branch. | fatia (slice) | Uma mudança fina e de ponta a ponta para um Issue, em seu próprio branch. |
| worktree | A separate checkout of the repository; each slice is built in its own. | worktree | Uma cópia de trabalho separada do repositório; cada fatia é construída na sua. |
| project chat | In a claude.ai project, the main conversation: it orders the work, opens the threads and gives the turn to merge. | chat do projeto | Num projeto do claude.ai, a conversa principal: ordena o trabalho, abre as threads e dá a vez de merge. |
| thread | In a claude.ai project, one session of its own; in the loop, it works one Issue, on its own branch. | thread | Num projeto do claude.ai, uma sessão própria; no loop, trabalha um Issue, em seu próprio branch. |
| turn to merge | The permission to merge next, held by one pull request at a time. | vez de merge | A permissão para fazer o próximo merge, dada a um pull request por vez. |
| pull request | The proposal to merge a branch, where review and checks happen. | pull request | A proposta de merge de um branch, onde acontecem a revisão e as verificações. |
| rc/next | The integration branch; agents merge slices into it. | rc/next | O branch de integração; os agentes fazem merge das fatias nele. |
| release candidate | The pull request from rc/next to main; quality-assurance merges it, and a high-risk one waits for the owner's go, unless the merge contract leaves it to the gate. | release candidate | O pull request de rc/next para main; o quality-assurance o mergeia, e um de alto risco espera o aval do dono, salvo onde o contrato de merge o deixa com o gate. |
| gate | The quality-assurance review that approves or returns a pull request at its current head. | gate | A revisão de quality-assurance que aprova ou devolve um pull request no head atual. |
| lens | An independent review of one aspect, posted before the gate. | lente | Uma revisão independente de um aspecto, publicada antes do gate. |
| owner-check | The one live act the owner should do after a merge, or none. | owner-check | O único ato ao vivo que o dono deve fazer depois de um merge, ou nenhum. |
| owner-action | The label for an Issue only the owner can carry out. | owner-action | O label de um Issue que só o dono pode executar. |
| decision | A pending item where the owner supplies judgement; it gets a picker. | decisão | Uma pendência em que o dono fornece julgamento; recebe um seletor de opções. |
| action | A pending item where the decision is taken and only the owner's hand remains; it gets one line. | ação | Uma pendência em que a decisão já foi tomada e só falta a mão do dono; recebe uma linha. |
| scenario line | One or two plain lines before a question, on what is happening and why it matters. | linha de cenário | Uma ou duas linhas simples antes de uma pergunta, sobre o que está acontecendo e por que importa. |
| deny floor | The deny rules phw installs for Claude Code: command patterns and credential files. What each harness enforces is in the README's Current state. | piso de negação | As regras de negação que o phw instala para o Claude Code: padrões de comando e arquivos de credenciais. O que cada harness aplica está em Current state, no README. |
| overlay | The owner's personal profile, loaded from the user layer beside the common brief in the managed layer. | overlay | O perfil pessoal do dono, carregado da camada de usuário ao lado do brief comum, que fica na camada managed. |
| brief | The instruction file an agent harness loads at session start. | brief | O arquivo de instruções que o harness carrega no início da sessão. |
| written | Evidence level: in the source and tested in CI. | escrito | Nível de evidência: no código-fonte e testado no CI. |
| installed | Evidence level: the change is on the machine. | instalado | Nível de evidência: a mudança está na máquina. |
| loaded | Evidence level: the agent harness shows it. | carregado | Nível de evidência: o harness mostra a mudança. |
| enforced | Evidence level: it refused or cleaned a real input. | aplicado | Nível de evidência: a mudança recusou ou limpou uma entrada real. |
| canary | A harmless pass-and-block test, run in a fresh session after an install. | canário | Um teste inofensivo de passa-e-bloqueia, feito numa sessão nova depois de uma instalação. |

<!-- welcome:tour:end -->
