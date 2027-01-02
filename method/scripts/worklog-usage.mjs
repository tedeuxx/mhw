// What a session used, split by agent, for the worklog skill (#864). It reads the session's own record and prints
// numbers and fixed identifiers only:
//
//   node worklog-usage.mjs --repo-root=DIR [--main-role=ROLE] [--out=FILE] [--page=FILE ...]
//
//   --repo-root  the checkout of the Issue's repository. Cost, and the split by agent, are given only where its root
//                AGENTS.md carries the line `worklog-cost: public`.
//   --main-role  what the main session did, as it declares: orchestration, build, both or unknown (the default).
//   --page       a claude.ai project thread: one saved page of its own record, as list_events returned it, or the
//                form the skill gives for a page that went to no file. Repeat it for each page.
//                With no --page it reads Claude Code's local logs of the session CLAUDE_CODE_SESSION_ID names.
//   --out        also write what it prints to that file.
//
//   node worklog-usage.mjs --event=FILE [--usage=FILE] --comment=FILE
//
// writes the comment to post: a line for people, and the event, joined with what --out wrote, collapsed under it.
//
// The first form prints one JSON object: `run_id` (from the environment, never from the record, or null), `usage`, as
// worklog-contract/event.schema.json holds it, and `evidence`, the lines the event owes for these figures.
//
// A message comes as several events, or several log lines, with one id: it counts once, by the last one.
// The record's figures stop at its newest `result` event, so only messages up to it are split. What no agent can be
// given (output tokens, and the input of calls that leave no message) stays out of by_agent, which is then partial.
//
// Exit codes: 0 printed, an `unavailable` record included, or the comment written; 1 the record could not be read as expected: an
// `unavailable` record is printed and the reason goes to stderr; 2 a usage error, or a comment that could not be
// written, and nothing is printed.
// No text of the conversation, no key and no value of the record is ever printed in a message.
//
// One file with node: modules only, because the method's install copies it alone into the user's home.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const ROLES = Object.freeze(['orchestration', 'build', 'both', 'unknown']);
export const OPT_IN = 'worklog-cost: public';

/**
 * List price in USD for a million tokens: input, a cache write kept 5 minutes, one kept 1 hour, a cache read, output.
 * Read on 2027-01-02 at https://platform.claude.com/docs/en/about-claude/pricing. A rate is used only where it
 * reproduces the record's own cost of the model within TOLERANCE, so a stale row that moves that cost by more gives no
 * figure. A smaller error passes, and can weigh more on one agent's share than on the model's whole cost.
 * claude-haiku-5-5 costs more for a prompt over 100,000 tokens: with enough of those its row no longer reproduces.
 * @type {Readonly<Record<string, readonly number[]>>}
 */
export const RATES = Object.freeze({
  'claude-fable-5-2': [8, 10, 16, 0.2, 40],
  'claude-opus-5-6': [4, 5, 8, 0.2, 20],
  'claude-opus-5-5': [4, 5, 8, 0.2, 20],
  'claude-sonnet-5-6': [2, 2.5, 4, 0.1, 10],
  'claude-sonnet-5-5': [2, 2.5, 4, 0.1, 10],
  'claude-haiku-5-5': [0.1, 0.125, 0.2, 0.01, 0.5],
  'claude-haiku-4-5': [1, 1.25, 2, 0.1, 5],
});
const TOLERANCE = 0.01;

const AGENT = /^phw:[a-z0-9-]{1,60}$/;
const BUILT_IN = new Set(['main', 'general-purpose', 'Explore', 'Plan', 'claude', 'claude-code-guide', 'statusline-setup', 'fork']);
const IDENTIFIER = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$/;
const SESSION = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/;

/** A record that is not shaped as expected. Its message is fixed text. */
class RecordError extends Error {}
class UsageError extends Error {}

/** @param {unknown} v @returns {v is Record<string, any>} */
const isDict = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
/** @param {unknown} v @returns {number} */
function count(v) {
  if (!Number.isInteger(v) || /** @type {number} */ (v) < 0) throw new RecordError('a count is missing');
  return /** @type {number} */ (v);
}
/** @param {number[]} list */
const sum = (list) => list.reduce((a, b) => a + b, 0);
const usd = (/** @type {number} */ v) => Math.round(v * 1e6) / 1e6;
/** A model's name without its bracket suffix. @param {unknown} v */
function modelName(v) {
  const name = typeof v === 'string' ? v.replace(/\[[^\][]*\]$/, '') : '';
  if (!IDENTIFIER.test(name)) throw new RecordError('a model name is not an identifier');
  return name;
}
/** An agent of phw or a built-in one keeps its name; any other is `custom`, because its name is somebody's own. @param {unknown} v */
const agentName = (v) => (typeof v === 'string' && (AGENT.test(v) || BUILT_IN.has(v)) ? v : 'custom');

/**
 * The four input counts of one record: uncached, written for 5 minutes, written for 1 hour, and read from the cache.
 * `split` is false where the record does not say how long its writes last.
 * @param {number} input @param {number} written @param {number} read @param {unknown} m5 @param {unknown} h1
 */
function inputs(input, written, read, m5, h1) {
  const told = Number.isInteger(m5) && Number.isInteger(h1) && Number(m5) + Number(h1) === written;
  return { total: input + written + read, split: told || written === 0, parts: [input, told ? Number(m5) : 0, told ? Number(h1) : 0, read] };
}

/**
 * @typedef {ReturnType<typeof inputs>} Inputs
 * @typedef {{ name: string, input: Inputs, output: number, cost: number | null, list: boolean }} Model
 * @typedef {{ id: string, at: number | null, agent: string | null, model: string, input: Inputs, output: number | null }} Message
 * @typedef {{ models: Model[], messages: Message[] }} Session
 */

/** The record's own totals. @param {unknown} modelUsage @returns {Model[]} */
function models(modelUsage) {
  if (!isDict(modelUsage)) throw new RecordError('the totals hold no usage by model');
  return Object.entries(modelUsage).map(([name, v]) => {
    if (!isDict(v)) throw new RecordError('a count is missing');
    return { name: modelName(name), output: count(v.outputTokens), list: v.costBasis === 'list',
      cost: typeof v.costUSD === 'number' && v.costUSD >= 0 ? v.costUSD : null,
      input: inputs(count(v.inputTokens), count(v.cacheCreationInputTokens), count(v.cacheReadInputTokens),
        v.cacheCreationEphemeral5mInputTokens, v.cacheCreationEphemeral1hInputTokens) };
  });
}

/** One message. @param {Record<string, any>} m @param {unknown} u @param {string | null} agent @param {number | null} at @returns {Message} */
function message(m, u, agent, at) {
  if (typeof m.id !== 'string' || !m.id) throw new RecordError('a message id is missing');
  if (!isDict(u)) throw new RecordError('a count is missing');
  const kept = isDict(u.cache_creation) ? u.cache_creation : {};
  return { id: m.id, at, agent, model: modelName(m.model), output: Number.isInteger(u.output_tokens) ? u.output_tokens : null,
    input: inputs(count(u.input_tokens), count(u.cache_creation_input_tokens ?? 0), count(u.cache_read_input_tokens ?? 0),
      kept.ephemeral_5m_input_tokens, kept.ephemeral_1h_input_tokens) };
}

/** A message that the harness wrote itself: it used nothing. @param {unknown} model */
const synthetic = (model) => model === '<synthetic>';

/** The message of one assistant event, or null. @param {Record<string, any>} body @param {number} at */
function eventMessage(body, at) {
  if (!isDict(body.message)) throw new RecordError('an assistant event holds no message');
  if (synthetic(body.message.model)) return null;
  if (!('parent_tool_use_id' in body)) throw new RecordError('an assistant event does not say who it belongs to');
  return message(body.message, body.message.usage, body.parent_tool_use_id === null ? 'main' : agentName(body.subagent_type), at);
}

/** When an event happened, in a saved page or a typed one. @param {unknown} event */
function dated(event) {
  const at = isDict(event) ? Date.parse(event.created_at) : Number.NaN;
  if (Number.isNaN(at)) throw new RecordError('an event has no date');
  return at;
}

/** The messages and the result events of one list_events page. @param {unknown[]} data */
function readPage(data) {
  /** @type {Message[]} */
  const messages = [];
  /** @type {{ at: number, body: Record<string, any> }[]} */
  const results = [];
  for (const event of data) {
    const kind = isDict(event) ? ['assistant', 'result'].find((k) => isDict(event[k])) : undefined;
    if (!isDict(event) || !kind) continue;
    const at = dated(event);
    const inner = event[kind].internal_anthropic_catchall;
    const body = { ...event[kind], ...(isDict(inner) ? inner : {}) };
    if (kind === 'result') results.push({ at, body });
    else messages.push(...[eventMessage(body, at)].filter((m) => m !== null));
  }
  return { messages, results };
}

/** A page's JSON. @param {string} text @returns {Record<string, any>} */
function parsePage(text) {
  /** @type {unknown} */
  let page = null;
  try {
    page = JSON.parse(text);
  } catch {
    // the parser's own message quotes the page
  }
  if (!isDict(page)) throw new RecordError('a page is not the JSON that list_events returns for the session\'s own record');
  return page;
}

/**
 * The newest totals, each model with its basis. The record can repeat the last totals without `costBasis`, seen
 * at the start of a turn: a model whose counts and cost are all the same as in an older result keeps the basis that one gave.
 * @param {ReturnType<typeof readPage>['results']} results from the oldest to the newest
 */
function newestTotals(results) {
  const held = results.at(-1)?.body.modelUsage;
  if (!isDict(held)) return held;
  return Object.fromEntries(Object.entries(held).map(([name, v]) => {
    if (!isDict(v) || v.costBasis !== undefined) return [name, v];
    const fields = Object.keys(v);
    const same = results.map((r) => (isDict(r.body.modelUsage) ? r.body.modelUsage[name] : null))
      .findLast((o) => isDict(o) && o.costBasis !== undefined && fields.every((k) => o[k] === v[k]));
    return [name, same ? { ...v, costBasis: same.costBasis } : v];
  }));
}

/** A page typed by hand, in the form that the skill gives. @param {Record<string, any>} page @returns {ReturnType<typeof readPage>} */
function readTyped(page) {
  if (!('modelUsage' in page) && !Array.isArray(page.messages)) throw new RecordError('a page holds no events');
  return { results: 'modelUsage' in page ? [{ at: dated(page), body: page }] : [],
    messages: (page.messages ?? []).map((/** @type {any} */ m) => message(isDict(m) ? m : {}, m, agentName(m?.agent), dated(m))) };
}

/** The thread's record, from its pages. @param {string[]} texts @returns {Session | null} */
export function fromPages(texts) {
  const read = texts.map(parsePage).map((page) => {
    const data = isDict(page.ccr) ? page.ccr.data : page.data;
    return Array.isArray(data) ? readPage(data) : readTyped(page);
  });
  const messages = read.flatMap((p) => p.messages);
  const results = read.flatMap((p) => p.results).toSorted((a, b) => a.at - b.at);
  const newest = results.at(-1);
  if (!newest) return null;
  // The totals stop at that event, so a newer message, a typed one too, is not in them.
  return { models: models(newestTotals(results)), messages: messages.filter((m) => m.at !== null && m.at <= newest.at) };
}

/** Every file under a folder; a missing folder has none. @param {string} dir @returns {string[]} */
function walk(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const at = path.join(dir, e.name);
    if (e.isDirectory()) return walk(at);
    return e.isFile() ? [at] : [];
  });
}

/** The agent of a subagent's log, from the .meta.json beside it, or null where none is named. @param {string} log */
function agentOfLog(log) {
  try {
    const named = JSON.parse(fs.readFileSync(log.replace(/\.jsonl$/, '.meta.json'), 'utf8')).agentType;
    return typeof named === 'string' ? agentName(named) : null;
  } catch {
    return null;
  }
}

/** The assistant messages of one log. @param {string} log @param {string | null} agent */
function logMessages(log, agent) {
  return fs.readFileSync(log, 'utf8').split('\n').flatMap((line) => {
    /** @type {any} */
    let entry = null;
    try {
      entry = JSON.parse(line);
    } catch {
      return []; // an empty line, or one still being written
    }
    if (!isDict(entry) || entry.type !== 'assistant' || !isDict(entry.message) || !isDict(entry.message.usage) || synthetic(entry.message.model)) return [];
    const m = message(entry.message, entry.message.usage, agent, null);
    if (m.output === null) throw new RecordError('a count is missing');
    return [m];
  });
}

/**
 * Claude Code's local logs of one session: the main log, and one log for each subagent. A subagent that no file names
 * keeps its tokens in the totals and out of the split. The log holds no cost.
 * @param {string} projects @param {string} session @returns {Session | null}
 */
export function fromLogs(projects, session) {
  if (!SESSION.test(session)) return null;
  const main = session + '.jsonl';
  const inside = path.sep + path.join(session, 'subagents') + path.sep;
  const logs = walk(projects).filter((f) => path.basename(f) === main || (f.includes(inside) && /^agent-.*\.jsonl$/.test(path.basename(f))));
  const read = logs.flatMap((f) => logMessages(f, path.basename(f) === main ? 'main' : agentOfLog(f)));
  const messages = [...new Map(read.map((m) => [m.id, m])).values()];
  if (!messages.length) return null;
  return { messages, models: messages.map((m) => ({ name: m.model, cost: null, list: false, output: m.output ?? 0, input: m.input })) };
}

/** @template T @param {T[]} list @param {(x: T) => string} key @returns {[string, T[]][]} */
function groups(list, key) {
  /** @type {Map<string, T[]>} */
  const out = new Map();
  for (const x of list) {
    const held = out.get(key(x));
    if (held) held.push(x);
    else out.set(key(x), [x]);
  }
  return [...out].sort(([a], [b]) => (a < b ? -1 : 1));
}

/** The cost of input counts at one model's rates. @param {number[]} parts @param {readonly number[]} rate */
const priced = (parts, rate) => sum(parts.map((n, i) => n * rate[i])) / 1e6;

/** The rates that give back the record's own cost of their model. @param {[string, Model[]][]} byModel */
function provedRates(byModel) {
  /** @type {Map<string, readonly number[]>} */
  const out = new Map();
  for (const [name, rows] of byModel) {
    if (!Object.hasOwn(RATES, name) || !rows.every((r) => r.list && r.cost !== null && r.input.split)) continue;
    const rate = RATES[name];
    const cost = sum(rows.map((r) => Number(r.cost)));
    const ours = sum(rows.map((r) => priced(r.input.parts, rate) + r.output * rate[4] / 1e6));
    if (cost > 0 && Math.abs(ours - cost) <= TOLERANCE * cost) out.set(name, rate);
  }
  return out;
}

/** The split by agent, with the cost of an agent's input where every one of its messages has a proved rate. @param {Message[]} messages @param {Map<string, readonly number[]>} rates */
const byAgent = (messages, rates) => groups(messages, (m) => String(m.agent)).map(([agent, own]) => {
  const row = { agent, tokens_input: sum(own.map((m) => m.input.total)) };
  if (!own.every((m) => rates.has(m.model) && m.input.split)) return row;
  return { ...row, input_list_price_usd_estimate: usd(sum(own.map((m) => priced(m.input.parts, rates.get(m.model) ?? [])))) };
});

/**
 * The `usage` object and the lines its event owes. `open` says whether the project publishes cost.
 * @param {Session | null} session @param {{ role: string, effort: string | null, open: boolean }} o
 * @returns {{ usage: Record<string, any>, evidence: string[] }}
 */
export function usageOf(session, o) {
  const held = session ?? { models: [], messages: [] };
  const tokensInput = sum(held.models.map((m) => m.input.total));
  const tokensOutput = sum(held.models.map((m) => m.output));
  if (tokensInput + tokensOutput === 0) {
    return { evidence: ['usage not measured: the harness showed no number'],
      usage: { usage_provenance: 'unavailable', model: null, effort: o.effort, tokens_input: null, tokens_output: null, credits: null, main_role: o.role } };
  }
  const byModel = groups(held.models, (m) => m.name);
  const rows = byModel.map(([model, own]) => ({ model, tokens_input: sum(own.map((m) => m.input.total)), tokens_output: sum(own.map((m) => m.output)),
    // Each model on its own: one with no list price leaves the others theirs.
    list_price_usd_estimate: o.open && own.every((m) => m.list && m.cost !== null) ? usd(sum(own.map((m) => Number(m.cost)))) : null }));
  /** @type {Record<string, any>} */
  const usage = { usage_provenance: 'native', model: rows.length === 1 ? rows[0].model : null, effort: o.effort,
    tokens_input: tokensInput, tokens_output: tokensOutput, credits: null, main_role: o.role, by_model: rows };
  const evidence = ['usage is a lower bound: the record stops before this event'];
  if (!o.open) return { usage, evidence };

  // No partial total: it would be read as the whole.
  const costs = rows.map((r) => r.list_price_usd_estimate);
  usage.list_price_usd_estimate = costs.every((c) => c !== null) ? usd(sum(costs.map(Number))) : null;

  const named = [...new Map(held.messages.map((m) => [m.id, m])).values()].filter((m) => m.agent !== null);
  const split = sum(named.map((m) => m.input.total));
  if (split > tokensInput) return { usage, evidence: [...evidence, 'no split by agent: the messages add to more than the total'] };
  if (split === 0) return { usage, evidence };
  usage.by_agent = byAgent(named, provedRates(byModel));
  return { usage, evidence: split < tokensInput ? [...evidence, 'by_agent partial: the rest of the input has no agent in what was read'] : evidence };
}

/** @param {string[]} argv */
export function parseArgs(argv) {
  /** @type {Record<string, string>} */
  const o = { 'repo-root': '', 'main-role': 'unknown', out: '', event: '', usage: '', comment: '' };
  /** @type {string[]} */
  const files = [];
  for (const a of argv) {
    const m = /^--(repo-root|main-role|out|page|event|usage|comment)=([\s\S]+)$/.exec(a);
    if (!m) throw new UsageError('an argument is unknown or has no value');
    if (m[1] === 'page') files.push(m[2]);
    else o[m[1]] = m[2];
  }
  const comment = { event: o.event, usage: o.usage, file: o.comment };
  if (o.comment && [o.event, o.usage].some((f) => f && path.resolve(f) === path.resolve(o.comment))) throw new UsageError('--comment names a file that is read');
  if (o.event && o.comment) return { root: '', role: '', out: '', files, comment };
  if (o.event || o.usage || o.comment) throw new UsageError('a comment needs --event=FILE and --comment=FILE');
  if (!o['repo-root']) throw new UsageError('--repo-root=DIR is required');
  if (!ROLES.includes(o['main-role'])) throw new UsageError('--main-role is one of ' + ROLES.join(', '));
  return { root: o['repo-root'], role: o['main-role'], out: o.out, files, comment: null };
}

/** @param {string} file */
function readPageFile(file) {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch {
    throw new RecordError('a page could not be read');
  }
}

/** Whether the project publishes cost. An AGENTS.md that is not there, or cannot be read, does not say so. @param {string} root */
function publishesCost(root) {
  try {
    return fs.readFileSync(path.join(root, 'AGENTS.md'), 'utf8').split(/\r?\n/).includes(OPT_IN);
  } catch {
    return false;
  }
}

/** A number with a comma at each thousand. @param {number} n */
const commas = (n) => String(n).replaceAll(/\B(?=(?:\d{3})+$)/g, ',');
/** Text on one line, which opens no HTML and notifies nobody. @param {unknown} v */
const plain = (v) => String(v).replaceAll(/\s+/g, ' ').replaceAll('<', '&lt;').replaceAll('@', '@\u200b');

/** What a session used, for the line for people. @param {Record<string, any> | undefined} u */
function usageSentence(u) {
  if (!u) return '';
  if (u.usage_provenance !== 'native') return ' Usage not measured, or recorded on another Issue: see the record.';
  const cost = u.list_price_usd_estimate;
  const price = cost > 0 && cost < 0.01 ? 'under USD 0.01' : 'USD ' + Math.round(cost * 100) / 100;
  return ' Usage so far: ' + [typeof u.tokens_input === 'number' ? commas(u.tokens_input) + ' input tokens' : '',
    typeof u.tokens_output === 'number' ? commas(u.tokens_output) + ' output tokens' : '',
    typeof cost === 'number' ? price + ' at list price' : ''].filter(Boolean).join(', ') + '.';
}

/**
 * The comment of one event, joined with what the script printed for its usage. It checks nothing: the skill's check does.
 * @param {Record<string, any>} event @param {Record<string, any>} printed
 */
export function commentOf(event, printed) {
  const joined = { ...event, ...(printed.usage ? { usage: printed.usage } : {}), ...(printed.run_id ? { run_id: printed.run_id } : {}),
    evidence: [...event.evidence, ...(printed.evidence ?? [])] };
  return '**' + plain(event.event_type.replaceAll('_', ' ') + ', ' + event.stage) + '**, by `' + plain(event.attribution.persona) + '`: '
    + plain(event.handoff.state).replace(/\.$/, '') + '.' + usageSentence(joined.usage)
    + '\n\n<details><summary>Record</summary>\n\n<!-- worklog-event:v1 -->\n```json\n' + JSON.stringify(joined, null, 2) + '\n```\n\n</details>\n';
}

/** Whether the event has the fields that the comment is made from. @param {any} e */
const complete = (e) => Array.isArray(e.evidence)
  && [e.event_type, e.stage, e.attribution?.persona, e.handoff?.state].every((v) => typeof v === 'string' && v.trim() !== '');

/** @param {{ event: string, usage: string, file: string }} o @param {(s: string) => void} error */
function writeComment(o, error) {
  const read = (/** @type {string} */ file) => JSON.parse(fs.readFileSync(file, 'utf8'));
  try {
    // First, because an earlier comment left here would pass the skill's check, and be posted on the wrong Issue.
    fs.rmSync(o.file, { force: true });
    const event = read(o.event);
    const printed = o.usage ? read(o.usage) : {};
    if (!complete(event)) throw new Error('incomplete');
    fs.writeFileSync(o.file, commentOf(event, printed));
    return 0;
  } catch {
    error('the comment was not written: a file could not be read or written, or the event lacks a field');
    return 2;
  }
}

const USAGE = 'usage: node worklog-usage.mjs --repo-root=DIR [--main-role=' + ROLES.join('|') + '] [--out=FILE] [--page=FILE ...]\n       node worklog-usage.mjs --event=FILE [--usage=FILE] --comment=FILE';

/**
 * @param {string[]} argv @param {Record<string, string | undefined>} env
 * @param {{ write?: (s: string) => void, error?: (s: string) => void }} [io]
 * @returns {number}
 */
export function main(argv, env, io = {}) {
  const write = io.write ?? ((s) => process.stdout.write(s));
  const error = (/** @type {string} */ s) => (io.error ?? ((t) => process.stderr.write(t)))('worklog-usage: ' + s + '\n');
  /** @type {ReturnType<typeof parseArgs>} */
  let o;
  try {
    o = parseArgs(argv);
  } catch (e) {
    error((e instanceof UsageError ? e.message : 'the arguments could not be read') + '\n' + USAGE);
    return 2;
  }
  if (o.comment) return writeComment(o.comment, error);
  const ask = { role: o.role, effort: IDENTIFIER.test(env.CLAUDE_EFFORT || '') ? String(env.CLAUDE_EFFORT) : null, open: publishesCost(o.root) };
  const home = env.HOME || env.USERPROFILE || os.homedir();
  let code = 0;
  /** @type {ReturnType<typeof usageOf>} */
  let made;
  try {
    made = usageOf(o.files.length ? fromPages(o.files.map(readPageFile))
      : fromLogs(path.join(home, '.claude', 'projects'), env.CLAUDE_CODE_SESSION_ID || ''), ask);
  } catch (e) {
    // Any other error may quote the record, so only the fixed texts are shown.
    error(e instanceof RecordError ? e.message : 'the record could not be read');
    made = { ...usageOf(null, ask), evidence: ['usage not measured: the session\'s record could not be read'] };
    code = 1;
  }
  const run = env.CLAUDE_CODE_REMOTE_SESSION_ID || env.CLAUDE_CODE_SESSION_ID || '';
  const text = JSON.stringify({ run_id: SESSION.test(run) ? run : null, ...made }, null, 2) + '\n';
  if (o.out) {
    try {
      fs.writeFileSync(o.out, text);
    } catch {
      error('--out could not be written');
      return 2;
    }
  }
  write(text);
  return code;
}

if (process.argv[1] && pathToFileURL(fs.realpathSync(process.argv[1])).href === import.meta.url) {
  process.exitCode = main(process.argv.slice(2), process.env);
}
