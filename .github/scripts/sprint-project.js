// The sprint's figures, kept in ten fields of the Issues (#913, ADR-0090): the sprint's GitHub Project reads them there.
//
//   node .github/scripts/sprint-project.js --repo=OWNER/REPO [--slice-branch=BRANCH] [--time-zone=IANA] [--dry-run]
//
// It reads the tracker with `gh`, compares with the values already on the Issues, and sends only what differs:
// .github/workflows/sprint-project.yml runs it with the job's own GITHUB_TOKEN. What it never does: create or change
// a field, write a field that is not one of the ten, or send PUT, which replaces every value of an Issue. The lines
// it logs hold counts and field names; a failed call adds gh's own line. The word for "on time" goes to the summary
// of the run.
//
// Exit codes: 0 done; 1 a listing reached its limit; 2 a usage error, or a read or a write failed.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { resolveTool } from '../../src/lib/gh.js';
import { runAbsolute } from '../../src/lib/run.js';
import { cli } from '../../method/scripts/effectiveness-report.js';
import { clock, iterations, tokensByIssue } from '../../method/scripts/follow-up-report.js';
import {
  DAY, SPRINT, activeSprint, counts, onTime, percent, plain, points, readSprint, remembered, sentence, zonedArgs,
} from './sprint-health.js';

/** gh, with a body for its standard input where the call has one. @typedef {(tool: string, args: string[], input?: string) => import('../../src/lib/gh.js').ToolResult} Runner */

/** The first sprint whose Issues hold the fields. */
const FIRST = 4;

const SPRINT_OF_MERGE = 'Contada na sprint';
/** Each field the script writes, by its name, with its type. No other field is ever written. */
export const FIELDS = Object.freeze({
  'O que muda': 'TEXT',
  Pontos: 'NUMBER',
  'Espera por': 'SINGLE_SELECT',
  Desde: 'DATE',
  'Por que espera': 'TEXT',
  'Gasto (M tokens)': 'NUMBER',
  Processo: 'SINGLE_SELECT',
  'O que faltou': 'TEXT',
  [SPRINT_OF_MERGE]: 'SINGLE_SELECT',
  'Sprint atual': 'SINGLE_SELECT',
});
/** What an Issue loses when it is closed for a reason other than completed. */
const DROPPED = ['Pontos', 'Espera por', 'Desde', 'Sprint atual'];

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
/** The word for "on time" in Portuguese, with the rule that gave it. */
const VERDICTS = Object.freeze({
  Finished: ['Concluída', 'nenhum item está aberto'],
  'Not known': ['Sem resposta', 'falta a data final da sprint ou a estimativa dos itens'],
  Overdue: ['Atrasada', 'o dia final chegou e há itens abertos'],
  'Too early to say': ['Cedo para dizer', 'passou menos de um dia'],
  'On track': ['No prazo', 'já foi feita uma parte do trabalho igual ou maior que a parte do tempo que passou'],
  'At risk': ['Em risco', 'só está no prazo contando o que está pronto e falta conferir'],
  Behind: ['Ritmo abaixo do necessário', 'mesmo contando o que está pronto e falta conferir, a parte do trabalho feita é menor que a parte do tempo que passou'],
});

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

/** The values that an Issue of the listing holds, by field name. A single select is its option's name. @param {any} i */
const heldBy = (i) => new Map((i.issue_field_values ?? []).map((/** @type {any} */ v) => [v.issue_field_name, v.single_select_option?.name ?? v.value]));

/**
 * What each Issue's fields should hold, beside what they hold, and the sprint's answer. Every call is a read. An
 * Issue of no sprint of these is only rid of what would keep it in the sprint's charts.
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
  const wanted = new Set(issues.filter((i) => counted.has(i.number) || current.has(i.number)).map((i) => i.number));
  const tokens = tokensByIssue([...wanted], thread);

  /** @param {any} i @returns {Record<string, string | number | null>} */
  const fieldsOf = (i) => {
    const at = i.state === 'open' ? where(i) : null;
    const since = at ? at.begun ?? at.since : i.closed_at;
    const held = counted.get(i.number);
    const spent = tokens(i.number);
    const record = last(i.number);
    const judged = held?.row.pulls.length ? held.row : null;
    return {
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
  };
  const nothing = (/** @type {string[]} */ list) => Object.fromEntries(list.map((name) => [name, null]));
  const items = issues.map((i) => {
    const fields = wanted.has(i.number) ? fieldsOf(i) : nothing(['Sprint atual']);
    return { number: i.number, fields: counts(i) ? fields : { ...fields, ...nothing(DROPPED) }, held: heldBy(i) };
  });

  return { items, count: wanted.size, summary: sprint ? health() : 'Nenhuma sprint está aberta.' };

  /** The sprint's answer, with its numbers. */
  function health() {
    const held = issues.filter((i) => current.has(i.number));
    const open = held.filter((i) => i.state === 'open');
    const sum = (/** @type {any[]} */ list) => list.reduce((a, i) => a + points(i), 0);
    const total = sum(held);
    const closed = sum(held.filter((i) => i.state === 'closed'));
    const merged = sum(open.filter((i) => where(i).state === 'merged'));
    const due = sprint?.due_on ? Math.floor(Date.parse(sprint.due_on) / DAY) * DAY : null;
    const start = Date.parse(sprint?.created_at);
    const answer = onTime({ open: open.length, total, closed, merged, start, due, now: now.getTime() });
    const [word, rule] = VERDICTS[/** @type {keyof typeof VERDICTS} */ (answer.word)];
    const passed = due === null ? '' : ', ' + percent(Math.min(1, (now.getTime() - start) / (due - start))) + ' do tempo passado';
    return '**' + word + '**: ' + rule + '.\n\n' + sprint?.title + ': ' + closed + ' de ' + total + ' pontos fechados, '
      + merged + ' mesclados esperando prova, itens abertos: ' + open.length + passed + '.';
  }
}

/**
 * What to send for each Issue: the values to set, and the fields to empty.
 * @param {ReturnType<typeof plan>['items']} items
 */
function differences(items) {
  return items.flatMap(({ number, fields, held }) => {
    const differs = Object.entries(fields).filter(([name, want]) => want !== (held.get(name) ?? null));
    const set = differs.filter(([, want]) => want !== null);
    const clear = differs.filter(([, want]) => want === null).map(([name]) => name);
    return differs.length ? [{ number, set, clear }] : [];
  });
}

/** The account's Issue fields, with the id that REST takes. */
export const QUERY = 'query($owner: String!, $name: String!) { repository(owner: $owner, name: $name) { issueFields(first: 25) { nodes { '
  + '... on IssueFieldCommon { name dataType fullDatabaseId } ... on IssueFieldSingleSelect { options { name } } } } } }';

/** What gh printed. @param {Runner} run @param {string} what @param {string[]} args @param {string} [input] */
function gh(run, what, args, input) {
  const r = run('gh', args, input);
  if (r.code === 0) return r.stdout;
  throw new Error(what + ' failed: ' + (r.stderr.split('\n').find(Boolean) ?? r.error?.message ?? 'exit ' + r.code));
}

/**
 * The fields by name, once each of the ten is there with its type, and each option that is about to be set.
 * @param {any[]} list @param {ReturnType<typeof differences>} todo
 */
function checkFields(list, todo) {
  const fields = new Map(list.map((f) => [f.name, f]));
  const missing = new Set(Object.entries(FIELDS).flatMap(([name, type]) => {
    const f = fields.get(name);
    if (!f) return ['the field "' + name + '"'];
    return String(f.dataType).toUpperCase().replace(' ', '_') === type ? [] : ['the field "' + name + '" of type ' + type];
  }));
  for (const [name, value] of todo.flatMap((c) => c.set)) {
    const options = fields.get(name)?.options;
    if (options && !options.some((/** @type {any} */ o) => o.name === value)) missing.add('the option "' + value + '" of "' + name + '"');
  }
  if (missing.size) throw new Error('the account\'s Issue fields lack ' + [...missing].join(', ') + '. Nothing was written');
  return fields;
}

/**
 * Bring the fields to the plan. A run that stops halfway is finished by the next.
 * @param {ReturnType<typeof zonedArgs>} o
 * @param {{ run: Runner, now: Date, dryRun: boolean, log: (s: string) => void, summary: (s: string) => void }} io
 */
function fill(o, { run, now, dryRun, log, summary }) {
  const { items, count, summary: answer } = plan(o, run, now);
  const todo = differences(items);
  summary(answer);
  log('Issues: ' + count + ' to hold fields, ' + todo.length + ' to change');
  for (const name of Object.keys(FIELDS)) {
    const set = todo.filter((c) => c.set.some(([n]) => n === name)).length;
    const clear = todo.filter((c) => c.clear.includes(name)).length;
    if (set || clear) log('field "' + name + '": ' + set + ' to set, ' + clear + ' to clear');
  }

  const [owner, name] = o.repo.split('/');
  const answered = JSON.parse(gh(run, 'reading the Issue fields', ['api', 'graphql', '-f', 'query=' + QUERY, '-f', 'owner=' + owner, '-f', 'name=' + name]));
  const fields = checkFields(answered.data.repository.issueFields.nodes, todo);
  if (dryRun) return log('dry run: nothing was written');

  let calls = 0;
  const id = (/** @type {string} */ field) => Number(fields.get(field).fullDatabaseId);
  for (const c of todo) {
    const values = 'repos/' + o.repo + '/issues/' + c.number + '/issue-field-values';
    const what = 'writing the fields of #' + c.number;
    // Never PUT, which replaces every value of the Issue. An empty list would empty them all as well.
    if (c.set.length) {
      gh(run, what, ['api', values, '-X', 'POST', '--input', '-', '--silent'],
        JSON.stringify({ issue_field_values: c.set.map(([field, value]) => ({ field_id: id(field), value })) }));
      calls++;
    }
    for (const field of c.clear) {
      gh(run, what, ['api', values + '/' + id(field), '-X', 'DELETE', '--silent']);
      calls++;
    }
  }
  log('written in ' + calls + ' calls');
}

/** gh as it is found on PATH. @param {Record<string, string | undefined>} env @returns {Runner} */
function ghRunner(env) {
  const exe = resolveTool('gh', env, process.platform);
  return (tool, args, input) => (exe ? runAbsolute(exe, args, { env, input, timeout: 60000 })
    : { code: 2, stdout: '', stderr: tool + ' was not found on PATH' });
}

export const USAGE = [
  'usage: node .github/scripts/sprint-project.js --repo=OWNER/REPO [--slice-branch=BRANCH] [--time-zone=IANA] [--dry-run]',
  '',
  'Writes the sprint\'s figures into ten Issue fields, with gh and its GH_TOKEN; with --dry-run it writes nothing.',
  'Exit codes: 0 done; 1 a listing reached its limit; 2 a usage error, or a read or a write failed.',
].join('\n');

/**
 * @param {string[]} argv @param {Record<string, string | undefined>} env
 * @param {{ run?: Runner, now?: Date, write?: (s: string) => void, error?: (s: string) => void }} [io]
 * @returns {number}
 */
export function main(argv, env, io = {}) {
  const write = io.write || ((s) => process.stdout.write(s));
  const log = (/** @type {string} */ s) => write(s + '\n');
  return cli(argv, 'sprint-project', USAGE, { ...io, write }, () => {
    fill(zonedArgs(argv.filter((a) => a !== '--dry-run')), {
      run: io.run || ghRunner(env), now: io.now || new Date(), dryRun: argv.includes('--dry-run'), log,
      summary: env.GITHUB_STEP_SUMMARY ? (s) => fs.appendFileSync(/** @type {string} */ (env.GITHUB_STEP_SUMMARY), s + '\n') : log,
    });
    return '';
  });
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  process.exitCode = main(process.argv.slice(2), process.env);
}
