// The sprint's GitHub Project (#913): one item for each Issue, with its status and its metrics, and one status
// update a day. .github/workflows/sprint-project.yml runs it in two jobs, so that the job that reads the tracker
// holds no secret:
//
//   node .github/scripts/sprint-project.js plan --repo=OWNER/REPO [--slice-branch=BRANCH] [--time-zone=IANA]
//   node .github/scripts/sprint-project.js write [--dry-run] < plan.json
//
// `plan` prints the wanted state as JSON; it only reads, with `gh`. `write` reads the Project with the token of
// SPRINT_PROJECT_TOKEN and sends only what differs. What it never does: write the Status field (the Project closes
// an Issue that is set to Done), remove or archive an item, touch an item of another repository or a draft, edit a
// status update without its marker, or create a field. The one thing it creates besides items and status updates is
// the option of a new sprint. The lines it logs hold counts and field names alone: the Project is private.
//
// Exit codes: 0 done; 1 a listing reached its limit (plan); 2 a usage error, or a read or a write failed.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { toolRunner } from '../../src/lib/gh.js';
import { UsageError, cli } from '../../method/scripts/effectiveness-report.js';
import { clock, iterations, tokensByIssue } from '../../method/scripts/follow-up-report.js';
import {
  DAY, SPRINT, activeSprint, counts, inert, onTime, percent, plain, points, readSprint, remembered, sentence, zonedArgs,
} from './sprint-health.js';

/** @typedef {import('../../src/lib/gh.js').ToolRunner} Runner */

export const SCHEMA = 'phw-sprint-project:v1';
/** The number of the Project, whose owner is the repository's. */
export const PROJECT = 1;
/** The first sprint whose Issues the Project holds. */
const FIRST = 4;
export const MARKER = '<!-- phw:sprint-project -->';
const API = 'https://api.github.com/graphql';
/** How many changes go in one request, and how often a request is tried when GitHub asks for a pause. */
const BATCH = 20;
const TRIES = 4;

const SPRINT_OF_MERGE = 'Contada na sprint';
/** Each field the script writes: its type, and the options it needs. No other field is ever written. */
export const FIELDS = Object.freeze({
  'O que muda': { type: 'TEXT' },
  Pontos: { type: 'NUMBER' },
  'Espera por': { type: 'SINGLE_SELECT', options: ['Tadeu', 'Em construção', 'Bloqueio', 'Correção', 'Revisão', 'Prova', 'Começar', 'Concluída'] },
  Desde: { type: 'DATE' },
  'Por que espera': { type: 'TEXT' },
  'Gasto (M tokens)': { type: 'NUMBER' },
  Processo: { type: 'SINGLE_SELECT', options: ['Completo', 'Faltou algo'] },
  'O que faltou': { type: 'TEXT' },
  [SPRINT_OF_MERGE]: { type: 'SINGLE_SELECT', options: [] },
  'Sprint atual': { type: 'SINGLE_SELECT', options: ['Sim'] },
});
/** What an Issue loses when it is closed for a reason other than completed. */
const DROPPED = ['Pontos', 'Espera por', 'Sprint atual'];

/** "Espera por", for each answer of `whereItIs`. One not started whose work has begun is "Em construção" instead. */
const WAITS = Object.freeze({ owner: 'Tadeu', blocked: 'Bloqueio', back: 'Correção', review: 'Revisão', merged: 'Prova', idle: 'Começar' });
/** Each rule departed from, as the owner reads it. */
const LACKS = Object.freeze({
  'issue-first': 'a Issue não veio antes do trabalho',
  'issue-ready': 'a Issue não estava pronta antes do trabalho',
  'issue-estimated': 'a Issue não tinha estimativa quando o trabalho começou',
  'issue-in-sprint': 'a Issue não estava em uma sprint quando o trabalho começou',
  'build-recorded': 'a construção não foi registrada',
  'usage-recorded': 'o consumo não foi registrado',
  'gate-approved-head': 'o revisor não aprovou o que foi mesclado',
});
/** The word for "on time" in Portuguese, the rule that gave it, and the value of the status update. */
const VERDICTS = Object.freeze({
  Finished: ['Concluída', 'nenhum item está aberto', 'COMPLETE'],
  'Not known': ['Sem resposta', 'falta a data final da sprint ou a estimativa dos itens', null],
  Overdue: ['Atrasada', 'o dia final chegou e há itens abertos', 'OFF_TRACK'],
  'Too early to say': ['Cedo para dizer', 'passou menos de um dia', null],
  'On track': ['No prazo', 'já foi feita uma parte do trabalho igual ou maior que a parte do tempo que passou', 'ON_TRACK'],
  'At risk': ['Em risco', 'só está no prazo contando o que está pronto e falta conferir', 'AT_RISK'],
  Behind: ['Ritmo abaixo do necessário', 'mesmo contando o que está pronto e falta conferir, a parte do trabalho feita é menor que a parte do tempo que passou', 'OFF_TRACK'],
});

/** The values that the script sends with a status update. */
const VALUES_SENT = new Set(Object.values(VERDICTS).map((v) => v[2]).filter(Boolean));

/** A failure whose text is safe for the public log: it is written here, and carries nothing from the Project. */
class Problem extends Error {}

/** The day of an instant in a zone, as YYYY-MM-DD. @param {string} timeZone @param {string | number} at */
const dayOf = (timeZone, at) => clock(timeZone).local(new Date(at).getTime()).date;

/** The line that says who asked for an Issue, which some open with. */
const ATTRIBUTION = /^[_*]*Requested by /;

/**
 * What an Issue changes: its first sentence, or its title where it has none or opens by saying who asked for it (the
 * paragraph after that one states the problem, not the change).
 * @param {any} i
 */
function changes(i) {
  const first = sentence(i.body);
  return first && !ATTRIBUTION.test(first) ? first : i.title;
}

/** "Espera por": `at` is where an open item is, and null for a closed one. @param {{ state: keyof typeof WAITS, begun?: string } | null} at */
function waitsFor(at) {
  if (!at) return 'Concluída';
  return at.begun ? 'Em construção' : WAITS[at.state];
}

/**
 * The wanted state of the Project. Every call is a read.
 * @param {ReturnType<typeof zonedArgs>} o @param {Runner} direct @param {Date} now
 */
export function plan(o, direct, now) {
  const run = remembered(direct);
  const figures = /** @type {any} */ (iterations(o, run, now));
  const { issues, milestones, thread, where, last } = readSprint(o, run);
  const sprint = activeSprint(milestones, issues);

  /** @type {Map<number, { sprint: string, row: any }>} */
  const counted = new Map();
  for (const s of figures.sprints ?? []) {
    const n = SPRINT.exec(s.title)?.[1];
    if (n && Number(n) >= FIRST) for (const row of s.issues) counted.set(row.number, { sprint: n, row });
  }
  const current = new Set(issues.filter((i) => sprint && i.milestone?.number === sprint.number && counts(i)).map((i) => i.number));
  const wanted = issues.filter((i) => counted.has(i.number) || current.has(i.number));
  const tokens = tokensByIssue(wanted.map((i) => i.number), thread);

  const items = wanted.map((i) => {
    const at = i.state === 'open' ? where(i) : null;
    const since = at ? at.begun ?? at.since : i.closed_at;
    const held = counted.get(i.number);
    const spent = tokens(i.number);
    const record = last(i.number);
    const judged = held?.row.pulls.length ? held.row : null;
    /** @type {Record<string, string | number | null>} */
    const fields = {
      'O que muda': plain(changes(i)),
      Pontos: points(i) || null,
      'Espera por': waitsFor(at),
      Desde: since ? dayOf(o.timeZone, since) : null,
      'Por que espera': (at && typeof record === 'string' && plain(record)) || null,
      'Gasto (M tokens)': (typeof spent === 'number' && Math.round(spent / 1e4) / 100) || null,
      Processo: judged && (judged.departed.length ? 'Faltou algo' : 'Completo'),
      'O que faltou': judged?.departed.map((/** @type {keyof typeof LACKS} */ id) => LACKS[id] ?? id).join('; ') || null,
      [SPRINT_OF_MERGE]: held?.sprint ?? null,
      'Sprint atual': current.has(i.number) ? 'Sim' : null,
    };
    if (!counts(i)) for (const name of [...DROPPED, 'Desde']) fields[name] = null;
    return { number: i.number, id: i.node_id, fields };
  });

  return {
    schema: SCHEMA,
    repo: o.repo,
    timeZone: o.timeZone,
    items,
    // An item that the Project may still hold from before its Issue was closed for another reason.
    dropped: issues.filter((i) => !counts(i) && !counted.has(i.number)).map((i) => i.number),
    status: sprint ? health() : null,
  };

  /** The sprint's answer, by the rules of the page. */
  function health() {
    const held = issues.filter((i) => current.has(i.number));
    const open = held.filter((i) => i.state === 'open').map((i) => ({ i, state: where(i).state }));
    const sum = (/** @type {any[]} */ list) => list.reduce((a, i) => a + points(i), 0);
    const total = sum(held);
    const closed = sum(held.filter((i) => i.state === 'closed'));
    const due = sprint?.due_on ? Math.floor(Date.parse(sprint.due_on) / DAY) * DAY : null;
    const start = Date.parse(sprint?.created_at);
    const answer = onTime({ open: open.length, total, closed, merged: sum(open.filter((x) => x.state === 'merged').map((x) => x.i)),
      start, due, now: now.getTime() });
    const [word, rule, status] = VERDICTS[/** @type {keyof typeof VERDICTS} */ (answer.word)];
    const figured = total && due !== null
      ? ' (' + percent(closed / total) + ' dos pontos fechados, ' + percent(Math.min(1, (now.getTime() - start) / (due - start))) + ' do tempo passado)' : '';
    const stopped = [['owner', 'esperando você'], ['blocked', 'bloqueado'], ['back', 'devolvido pela revisão']].flatMap(([state, name]) => {
      const list = open.filter((x) => x.state === state).map(({ i }) => '[#' + i.number + '](https://github.com/' + o.repo + '/issues/' + i.number + ') '
        + inert(changes(i), 80));
      return list.length ? [name + ': ' + list.join(', ')] : [];
    });
    return {
      status,
      body: [
        '**' + word + '**: ' + rule + figured + '.',
        stopped.length ? 'Parado. ' + stopped.join('; ') + '.' : 'Nada está marcado como bloqueado, devolvido ou esperando você.',
        '_Atualização automática, escrita por um robô: ela aparece com o nome do dono do token. Gráficos e lista: disponíveis apenas na interface web._',
      ].join('\n\n'),
      startDate: dayOf(o.timeZone, start),
      targetDate: due === null ? null : new Date(due).toISOString().slice(0, 10),
    };
  }
}

const VALUES = '... on ProjectV2ItemFieldTextValue { text field { ...name } } '
  + '... on ProjectV2ItemFieldNumberValue { number field { ...name } } '
  + '... on ProjectV2ItemFieldDateValue { date field { ...name } } '
  + '... on ProjectV2ItemFieldSingleSelectValue { optionId field { ...name } }';
export const READ = 'query($login: String!, $number: Int!, $after: String) { user(login: $login) { projectV2(number: $number) { id '
  + 'fields(first: 100) { nodes { ... on ProjectV2FieldCommon { id name dataType } ... on ProjectV2SingleSelectField { options { id name color description } } } } '
  + 'statusUpdates(first: 20, orderBy: {field: CREATED_AT, direction: DESC}) { nodes { id body status startDate targetDate createdAt } } '
  + 'items(first: 100, after: $after, archivedStates: [ARCHIVED, NOT_ARCHIVED]) { pageInfo { hasNextPage endCursor } nodes { id isArchived '
  + 'content { ... on Issue { number repository { nameWithOwner } } } fieldValues(first: 50) { nodes { ' + VALUES + ' } } } } } } } '
  + 'fragment name on ProjectV2FieldConfiguration { ... on ProjectV2FieldCommon { name } }';

/** Each mutation: its input type, and what it answers with. */
const MUTATIONS = Object.freeze({
  updateProjectV2Field: ['UpdateProjectV2FieldInput', 'projectV2Field { ... on ProjectV2SingleSelectField { options { id name } } }'],
  addProjectV2ItemById: ['AddProjectV2ItemByIdInput', 'item { id }'],
  updateProjectV2ItemFieldValue: ['UpdateProjectV2ItemFieldValueInput', 'clientMutationId'],
  clearProjectV2ItemFieldValue: ['ClearProjectV2ItemFieldValueInput', 'clientMutationId'],
  createProjectV2StatusUpdate: ['CreateProjectV2StatusUpdateInput', 'clientMutationId'],
  updateProjectV2StatusUpdate: ['UpdateProjectV2StatusUpdateInput', 'clientMutationId'],
});

/** @typedef {{ name: keyof typeof MUTATIONS, input: Record<string, unknown> }} Change */

/** One request for several changes, each value in a variable. @param {Change[]} changes */
export function mutation(changes) {
  const query = 'mutation(' + changes.map((c, n) => '$v' + n + ': ' + MUTATIONS[c.name][0] + '!').join(', ') + ') { '
    + changes.map((c, n) => 'm' + n + ': ' + c.name + '(input: $v' + n + ') { ' + MUTATIONS[c.name][1] + ' }').join(' ') + ' }';
  return { query, variables: Object.fromEntries(changes.map((c, n) => ['v' + n, c.input])) };
}

/** How long GitHub asks to wait before the request is tried again, in milliseconds, or null. @param {Response} res @param {any[]} errors */
function pause(res, errors) {
  const after = Number(res.headers.get('retry-after'));
  const limited = (res.status === 403 || res.status === 429) && (after > 0 || res.headers.get('x-ratelimit-remaining') === '0');
  if (!limited && !errors.some((e) => e.type === 'RATE_LIMITED')) return null;
  return 1000 * Math.min(after > 0 ? after : 60, 120);
}

/** Why an answer is a failure, or null. GitHub's message is never part of it. @param {Response} res @param {any[]} errors */
function refusal(res, errors) {
  if (res.status === 401) return 'GitHub refused the token (HTTP 401): it expired or was revoked. Make a new one and store it in the environment sprint-project';
  if (!res.ok) return 'GitHub answered HTTP ' + res.status;
  if (errors.some((e) => e.type === 'INSUFFICIENT_SCOPES')) return 'the token lacks the scope "project"';
  if (!errors.length) return null;
  const kinds = errors.map((e) => String(e.type ?? e.extensions?.code ?? 'no type') + (e.path ? ' at ' + e.path.join('.') : ''));
  return 'GitHub refused the request: ' + [...new Set(kinds)].slice(0, 5).join(', ');
}

/**
 * The calls to GitHub with the owner's token. A failure is named by its status and type, never by GitHub's message,
 * which can quote a value.
 * @param {string} token @param {typeof fetch} fetcher @param {(ms: number) => Promise<unknown>} sleep
 */
function client(token, fetcher, sleep) {
  return async (/** @type {string} */ query, /** @type {Record<string, unknown>} */ variables) => {
    for (let attempt = 1; ; attempt++) {
      const res = await fetcher(API, { method: 'POST', body: JSON.stringify({ query, variables }),
        headers: { authorization: 'bearer ' + token, 'content-type': 'application/json', 'user-agent': 'phw-sprint-project' } });
      const body = /** @type {any} */ (res.ok ? await res.json() : {});
      const errors = /** @type {any[]} */ (body.errors ?? []);
      const wait = pause(res, errors);
      if (wait !== null && attempt < TRIES) {
        await sleep(wait);
        continue;
      }
      const why = refusal(res, errors);
      if (why) throw new Problem(why);
      return body.data;
    }
  };
}

/** The Project, with every item. @param {ReturnType<typeof client>} send @param {string} login */
async function readProject(send, login) {
  const items = [];
  let after = null;
  let project;
  do {
    let data;
    try {
      data = await send(READ, { login, number: PROJECT, after });
    } catch (e) {
      if (!String(/** @type {Error} */ (e).message).includes('NOT_FOUND')) throw e;
    }
    project = data?.user?.projectV2;
    if (!project) throw new Problem('Project number ' + PROJECT + ' of ' + login + ' was not found: it was deleted, or the token cannot see it');
    items.push(...project.items.nodes);
    after = project.items.pageInfo.hasNextPage ? project.items.pageInfo.endCursor : null;
  } while (after);
  return { id: project.id, fields: project.fields.nodes, statuses: project.statusUpdates.nodes, items };
}

/** The fields by name, once every one that is written is there. @param {any[]} list */
function checkFields(list) {
  const fields = new Map(list.map((f) => [f.name, f]));
  const missing = Object.entries(FIELDS).flatMap(([name, spec]) => {
    const f = fields.get(name);
    if (!f) return ['the field "' + name + '"'];
    if (f.dataType !== spec.type) return ['the field "' + name + '" of type ' + spec.type];
    return ('options' in spec ? spec.options : []).filter((o) => !f.options.some((/** @type {any} */ x) => x.name === o))
      .map((o) => 'the option "' + o + '" of "' + name + '"');
  });
  if (missing.length) throw new Problem('the Project lacks ' + missing.join(', ') + '. Nothing was written');
  return fields;
}

/**
 * The status update to create or edit, or null where the one of today already says it. Today's is edited only when it
 * is of the same sprint and no value of the script's has to be removed, which an edit that leaves it out does not do.
 * @param {any} project @param {any} wanted @param {string} timeZone @param {Date} now @returns {Change | null}
 */
function statusChange(project, wanted, timeZone, now) {
  if (!wanted) return null;
  const mine = project.statuses.find((/** @type {any} */ s) => s.body?.includes(MARKER));
  const stale = !wanted.status && VALUES_SENT.has(mine?.status);
  const today = mine && !stale && mine.startDate === wanted.startDate && dayOf(timeZone, mine.createdAt) === dayOf(timeZone, now.getTime()) ? mine : null;
  const text = MARKER + '\n' + wanted.body;
  const value = { startDate: wanted.startDate, ...(wanted.targetDate ? { targetDate: wanted.targetDate } : {}), ...(wanted.status ? { status: wanted.status } : {}) };
  // The last paragraph is the time of the writing: alone, it is not a difference.
  if (today?.body.replaceAll('\r\n', '\n').split('\n\n').slice(0, -1).join('\n\n') === text
    && Object.entries(value).every(([k, v]) => today[k] === v)) return null;
  const stamp = new Intl.DateTimeFormat('pt-BR', { timeZone, day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(now);
  const body = text + '\n\nÚltima mudança em ' + stamp + ' (' + timeZone + ').';
  return today
    ? { name: 'updateProjectV2StatusUpdate', input: { statusUpdateId: today.id, body, ...value } }
    : { name: 'createProjectV2StatusUpdate', input: { projectId: project.id, body, ...value } };
}

/** Sends changes in groups and gives each one's answer; in a dry run it sends nothing and gives none. @param {ReturnType<typeof client>} send @param {boolean} dryRun */
function sender(send, dryRun) {
  const sent = { requests: 0, all: async (/** @type {Change[]} */ list) => {
    const answers = /** @type {any[]} */ ([]);
    if (dryRun) return answers;
    for (let i = 0; i < list.length; i += BATCH) {
      const { query, variables } = mutation(list.slice(i, i + BATCH));
      const data = await send(query, variables);
      sent.requests++;
      answers.push(...Object.keys(variables).map((_, n) => data['m' + n]));
    }
    return answers;
  } };
  return sent;
}

/**
 * A new sprint's option. Every existing one goes back with its id: without it GitHub clears that value on the items.
 * @param {any} field @param {ReturnType<typeof plan>['items']} items @param {ReturnType<typeof sender>} out
 * @returns {Promise<number>} how many were added
 */
async function addSprintOptions(field, items, out) {
  const used = new Set(items.map((i) => /** @type {string | null} */ (i.fields[SPRINT_OF_MERGE])));
  const fresh = [...used].filter((v) => v !== null && !field.options.some((/** @type {any} */ o) => o.name === v))
    .map(String).sort((a, b) => a.localeCompare(b));
  if (!fresh.length) return 0;
  const options = [...field.options.map((/** @type {any} */ { id, name, color, description }) => ({ id, name, color, description })),
    ...fresh.map((name) => ({ name, color: 'GRAY', description: '' }))];
  const [answer] = await out.all([{ name: 'updateProjectV2Field', input: { fieldId: field.id, singleSelectOptions: options } }]);
  field.options = answer ? answer.projectV2Field.options : [...field.options, ...fresh.map((name) => ({ id: 'new:' + name, name }))];
  return fresh.length;
}

/**
 * The items of this repository that the Project holds, by Issue, once those of the plan are added. Another
 * repository's item, a draft and a pull request are not read.
 * @param {Awaited<ReturnType<typeof readProject>>} project @param {ReturnType<typeof plan>} wanted @param {ReturnType<typeof sender>} out
 */
async function addItems(project, wanted, out) {
  const mine = new Map(project.items.filter((i) => i.content?.repository?.nameWithOwner.toLowerCase() === wanted.repo.toLowerCase())
    .map((i) => [i.content.number, i]));
  const missing = wanted.items.filter((i) => !mine.has(i.number));
  const added = await out.all(missing.map((i) => ({ name: 'addProjectV2ItemById', input: { projectId: project.id, contentId: i.id } })));
  missing.forEach((i, n) => mine.set(i.number, { id: added[n]?.item.id ?? 'new:' + i.number, fieldValues: { nodes: [] } }));
  return { mine, added: missing.length };
}

/**
 * The change that gives one field of an item its value, or null where the item already has it.
 * @param {{ projectId: string, itemId: string }} item @param {keyof typeof FIELDS} name
 * @param {any} field @param {string | number | null} value @param {unknown} held
 * @returns {Change | null}
 */
function fieldChange(item, name, field, value, held) {
  const { type } = FIELDS[name];
  const want = type === 'SINGLE_SELECT' && value !== null ? field.options.find((/** @type {any} */ o) => o.name === value).id : value;
  if (want === held) return null;
  const target = { ...item, fieldId: field.id };
  if (want === null) return { name: 'clearProjectV2ItemFieldValue', input: target };
  const kind = { TEXT: 'text', NUMBER: 'number', DATE: 'date', SINGLE_SELECT: 'singleSelectOptionId' }[/** @type {'TEXT'} */ (type)];
  return { name: 'updateProjectV2ItemFieldValue', input: { ...target, value: { [kind]: want } } };
}

/**
 * Every value that differs, with how many each field gets and loses. An item that the plan does not hold loses
 * "Sprint atual", and three values where its Issue was closed for another reason.
 * @param {string} projectId @param {Map<number, any>} mine @param {Map<string, any>} fields @param {ReturnType<typeof plan>} wanted
 */
function differences(projectId, mine, fields, wanted) {
  const list = /** @type {Change[]} */ ([]);
  const tally = new Map(Object.keys(FIELDS).map((name) => [name, { set: 0, cleared: 0 }]));
  const planned = new Map(wanted.items.map((i) => [i.number, i.fields]));
  const dropped = new Set(wanted.dropped);
  for (const [number, item] of [...mine].filter(([, i]) => !i.isArchived)) {
    const held = new Map(item.fieldValues.nodes.filter((/** @type {any} */ v) => v.field)
      .map((/** @type {any} */ v) => [v.field.name, v.text ?? v.number ?? v.date ?? v.optionId ?? null]));
    const values = planned.get(number) ?? Object.fromEntries((dropped.has(number) ? DROPPED : ['Sprint atual']).map((name) => [name, null]));
    for (const [name, value] of Object.entries(values)) {
      const change = fieldChange({ projectId, itemId: item.id }, /** @type {keyof typeof FIELDS} */ (name), fields.get(name), value, held.get(name) ?? null);
      if (!change) continue;
      list.push(change);
      /** @type {{ set: number, cleared: number }} */ (tally.get(name))[change.name === 'clearProjectV2ItemFieldValue' ? 'cleared' : 'set']++;
    }
  }
  return { list, tally, archived: [...mine.values()].filter((i) => i.isArchived).length };
}

/** @param {any} wanted @param {Change | null} status */
function statusSaid(wanted, status) {
  if (!wanted) return 'none, no sprint is open';
  if (!status) return 'unchanged';
  return status.name === 'createProjectV2StatusUpdate' ? 'to create' : 'to edit';
}

/**
 * Bring the Project to the plan. Only what differs is sent; a run that stops halfway is finished by the next.
 * @param {ReturnType<typeof plan>} wanted
 * @param {{ send: ReturnType<typeof client>, now: Date, dryRun: boolean, log: (s: string) => void }} io
 */
export async function apply(wanted, { send, now, dryRun, log }) {
  const project = await readProject(send, wanted.repo.split('/')[0]);
  const fields = checkFields(project.fields);
  const out = sender(send, dryRun);
  const options = await addSprintOptions(fields.get(SPRINT_OF_MERGE), wanted.items, out);
  const { mine, added } = await addItems(project, wanted, out);
  const { list, tally, archived } = differences(project.id, mine, fields, wanted);
  await out.all(list);
  const status = statusChange(project, wanted.status, wanted.timeZone, now);
  if (status) await out.all([status]);

  log('items: ' + project.items.length + ' in the Project, ' + wanted.items.length + ' planned, ' + added + ' to add, ' + archived + ' archived and left alone');
  if (options) log('new options of "' + SPRINT_OF_MERGE + '": ' + options);
  for (const [name, n] of tally) if (n.set || n.cleared) log('field "' + name + '": ' + n.set + ' to set, ' + n.cleared + ' to clear');
  log('status update: ' + statusSaid(wanted.status, status));
  log(dryRun ? 'dry run: nothing was sent' : 'sent in ' + out.requests + ' requests');
}

export const USAGE = [
  'usage: node .github/scripts/sprint-project.js plan --repo=OWNER/REPO [--slice-branch=BRANCH] [--time-zone=IANA]',
  '       node .github/scripts/sprint-project.js write [--dry-run] < plan.json',
  '',
  'plan prints the wanted state of the Project as JSON, and only reads. write reads the plan from standard input',
  'and the token from SPRINT_PROJECT_TOKEN, and sends the differences; with --dry-run it sends nothing.',
  'Exit codes: 0 done; 1 a listing reached its limit; 2 a usage error, or a read or a write failed.',
].join('\n');

/**
 * @param {string[]} argv @param {Record<string, string | undefined>} env
 * @param {{ run?: Runner, fetch?: typeof fetch, sleep?: (ms: number) => Promise<unknown>, now?: Date, stdin?: () => string,
 *   write?: (s: string) => void, error?: (s: string) => void }} [io]
 * @returns {Promise<number>}
 */
export async function main(argv, env, io = {}) {
  const [command, ...rest] = argv;
  if (command !== 'write') {
    return cli(command === 'plan' ? rest : argv, 'sprint-project', USAGE, io, () => {
      if (command !== 'plan') throw new UsageError('the first argument is plan or write');
      const state = plan(zonedArgs(rest), io.run || toolRunner(process.cwd(), env, process.platform), io.now || new Date());
      return JSON.stringify(state) + '\n';
    });
  }
  const write = io.write || ((s) => process.stdout.write(s));
  const error = io.error || ((s) => process.stderr.write(s));
  try {
    if (rest.some((a) => a !== '--dry-run')) throw new Problem('write takes only --dry-run');
    if (!env.SPRINT_PROJECT_TOKEN) throw new Problem('SPRINT_PROJECT_TOKEN is not set: store it in the environment sprint-project');
    const wanted = JSON.parse((io.stdin || (() => fs.readFileSync(0, 'utf8')))());
    if (wanted?.schema !== SCHEMA) throw new Problem('standard input is not a plan of this script');
    const send = client(env.SPRINT_PROJECT_TOKEN, io.fetch || fetch, io.sleep || ((ms) => new Promise((done) => setTimeout(done, ms))));
    await apply(wanted, { send, now: io.now || new Date(), dryRun: rest.includes('--dry-run'), log: (s) => write(s + '\n') });
    return 0;
  } catch (e) {
    // Only a text written here reaches the log: another error could quote the plan or an answer.
    error('sprint-project: ' + (e instanceof Problem ? e.message : 'stopped by a ' + /** @type {Error} */ (e).name) + '\n');
    return 2;
  }
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  process.exitCode = await main(process.argv.slice(2), process.env);
}
