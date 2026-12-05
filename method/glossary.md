# Glossary of loop terms

The terms the working method uses with the owner, in English and in the owner's language (Brazilian
Portuguese) side by side. It is versioned here, in the method's single source, so every reader
quotes one list. The global brief points here ("Talking with the owner"). A first-run tour, `/welcome`, is
planned in #432 (first-run tour) to render this file without authoring it; it is not built yet
([#431 (conversation rules)](https://github.com/tedeuxx/mhw/issues/431)).

**The table is a parsing contract.** One row per term, four cells, none empty, each term once:
the term, its meaning in English, the term in Portuguese and its meaning in Portuguese. A test in
`test/render/method-glossary.test.js` holds that shape and holds the owner words below equal to the
list in the global brief. Another owner language would be a fifth column, added with its own test;
none exists yet.

## Owner words

A word at the start of an owner message, with the fixed effect the global brief gives it. No word is
an approval. This file is not installed: the Portuguese words reach every session through the owner
overlay, which `mhw profile` renders from `conversation.owner_words` (`src/commands/profile.js`,
`OWNER_WORDS`); a test holds the two lists equal.

| Term | Meaning | Termo | Significado |
| --- | --- | --- | --- |
| register | File what follows as an Issue, for later; do not start it. | registrar | Abrir o que vem a seguir como Issue, para depois; não começar. |
| decide | Record the decision that follows on the Issue or pull request it belongs to. Carrying it out is normal work, under the normal gates. | decidir | Registrar a decisão que vem a seguir no Issue ou pull request a que pertence. Executá-la é trabalho normal, pelos gates normais. |
| explain | Explain the current point in more depth; change nothing. | explicar | Explicar o ponto atual com mais profundidade; não mudar nada. |
| status | Say in a few lines where the session's objective stands and what is left; change nothing. | status | Dizer em poucas linhas onde está o objetivo da sessão e o que falta; não mudar nada. |
| pause | Stop at the next safe point and start nothing until the owner says to go on. | pausar | Parar no próximo ponto seguro e não começar nada até o dono mandar seguir. |
| another | Ask the same question again with three options different from those already offered; do not move on to the next pending item. | outro | Refazer a mesma pergunta com três opções diferentes das já oferecidas; não passar para o próximo item pendente. |

## Loop terms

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
| pull request | The proposal to merge a branch, where review and checks happen. | pull request | A proposta de merge de um branch, onde acontecem a revisão e as verificações. |
| rc/next | The integration branch; agents merge slices into it. | rc/next | O branch de integração; os agentes fazem merge das fatias nele. |
| release candidate | The pull request from rc/next to main; it waits for the owner's go. | release candidate | O pull request de rc/next para main; ele espera o aval do dono. |
| gate | The quality-assurance review that approves or returns a pull request at its current head. | gate | A revisão de quality-assurance que aprova ou devolve um pull request no head atual. |
| lens | An independent review of one aspect, posted before the gate. | lente | Uma revisão independente de um aspecto, publicada antes do gate. |
| owner-check | The one live act the owner should do after a merge, or none. | owner-check | O único ato ao vivo que o dono deve fazer depois de um merge, ou nenhum. |
| owner-action | The label for an Issue only the owner can carry out. | owner-action | O label de um Issue que só o dono pode executar. |
| decision | A pending item where the owner supplies judgement; it gets a picker. | decisão | Uma pendência em que o dono fornece julgamento; recebe um seletor de opções. |
| action | A pending item where the decision is taken and only the owner's hand remains; it gets one line. | ação | Uma pendência em que a decisão já foi tomada e só falta a mão do dono; recebe uma linha. |
| scenario line | One or two plain lines before a question, on what is happening and why it matters. | linha de cenário | Uma ou duas linhas simples antes de uma pergunta, sobre o que está acontecendo e por que importa. |
| deny floor | The deny rules mhw renders into each harness's settings: command prefixes and credential files. What each harness enforces is in the README's Current state. | piso de negação | As regras de negação que o mhw grava nas configurações de cada harness: prefixos de comando e arquivos de credenciais. O que cada harness aplica está em Current state, no README. |
| overlay | The owner's personal profile, appended to the global brief. | overlay | O perfil pessoal do dono, anexado ao brief global. |
| brief | The instruction file an agent harness loads at session start. | brief | O arquivo de instruções que o harness carrega no início da sessão. |
| written | Evidence level: in the source and tested in CI. | escrito | Nível de evidência: no código-fonte e testado no CI. |
| installed | Evidence level: the change is on the machine. | instalado | Nível de evidência: a mudança está na máquina. |
| loaded | Evidence level: the agent harness shows it. | carregado | Nível de evidência: o harness mostra a mudança. |
| enforced | Evidence level: it refused or cleaned a real input. | aplicado | Nível de evidência: a mudança recusou ou limpou uma entrada real. |
| canary | A harmless pass-and-block test, run in a fresh session after an install. | canário | Um teste inofensivo de passa-e-bloqueia, feito numa sessão nova depois de uma instalação. |
