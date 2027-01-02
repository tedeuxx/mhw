// The follow-up panel's reader (#858): the iterations, the backlog in and out of the active one, each day's
// figures, cost, and the rules followed, as one JSON document. Read-only, and it writes no file:
//
//   node method/scripts/follow-up-report.js --repo=OWNER/REPO --since=YYYY-MM-DD --until=YYYY-MM-DD
//                                           [--time-zone=IANA] [--slice-branch=BRANCH]
//   node method/scripts/follow-up-report.js --repo=OWNER/REPO --by-iteration [--slice-branch=BRANCH]
//
// The second form (#913) prints another document: the same rules, and the usage, sprint by sprint and Issue by Issue.
//
// Its only calls are `gh api <endpoint> -X GET`: a cloud session refuses `gh issue` and `gh pr`. It reads the
// repository through the forge alone, never the current directory, so the figures do not depend on who runs it:
// runs that read the same tracker give the same figures. The
// readers of the tracker and of its markers are effectiveness-report.js's, imported.
//
// What is printed: numbers, booleans, null, fixed identifiers, dates, the repository's OWNER/REPO, the time
// zone, the slice branch, URLs built from the repository and a number, the search queries built from these,
// and each milestone's title, the only free text taken from the tracker. No body, comment, pull request title
// or Issue title. A session id, a model or an agent name is printed only when it is a short identifier.
//
// Each day's counts name the GitHub search that reproduces them; "had ready" has no search, so it lists its
// pull requests. A day is the local day of --time-zone, given to the search with its offset.
//
// Exit codes, as effectiveness-report.js: 0 printed; 1 a listing reached its limit; 2 a usage error, or a
// read failed. Nothing is printed on stdout unless every read succeeded. node: modules only, plus src/lib/gh.js.
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { toolRunner } from '../../src/lib/gh.js';
import {
  ToolError, UsageError, byCodeUnit, cli, comments, gateAtMerge, get, pages, referencedIssues, worklogEvents,
} from './effectiveness-report.js';

export const SCHEMA = 'phw-follow-up-report:v1';
export const ITERATIONS_SCHEMA = 'phw-follow-up-iterations:v2';

/** The limits of the reading of the rules, which both documents print. */
const RULE_LIMITS = Object.freeze([
  'One account can author, label, comment and merge for the owner and for every agent: who did an act is not read.',
  'An Issue is cited by refs, closes, fixes or resolves #N. Each rule that rests on the Issue is judged on the citations that start a line, and again on every one anywhere in the body, lists included: where one reading follows the rule and the other does not, it is not readable; where both depart, it is a departure, described by the wider reading.',
  'A citation with no such keyword before it is not read.',
  'issue-first is not readable when some cited Issues opened before the pull request and some after: which one describes the change is not read.',
  'Build and usage events are read per Issue, not per pull request: one event covers every pull request that cites it.',
  'A comment or a body edited later is read as it is now.',
  'Rules are judged only on pull requests merged to the slice branch.',
  'gate-approved-head is not readable when the newest verdict approves an earlier head: whether it still counted, because only the base moved, is not read here.',
  'usage-recorded is met by an event that says unavailable, so it can be followed while the cost reads not recorded.',
  'issue-in-sprint is met by any milestone, not only the active sprint\'s.',
]);

/** The limits of the reading, printed in the document's header. */
export const LIMITS = Object.freeze([
  ...RULE_LIMITS,
  'A session is a worklog run_id. Cost counts each session once, by the record that stands: a measured one, then the one posted last. Events with no session id and sessions not measured are left out of the sums.',
  'A session\'s cost is its total so far: two windows can hold the same tokens, so their costs are not added.',
  'A session that worked several Issues posts its total on one of them: the cost of the active iteration, and the Issue of a by_session row, depend on which one.',
  'A correction event is not applied: a wrong figure stands as it was first posted.',
  'A list price is an estimate, not money spent.',
  'by_agent counts input tokens only, cache included, and can be partial.',
  'A split or a list price is summed over the sessions that carry it, never taken for the whole: sessions_with_partial_list_price counts those with an estimate for only some of their models, and each model says how many of its sessions had one.',
]);

/** The limits of the reading by iteration, printed in that document's header. */
export const ITERATION_LIMITS = Object.freeze([
  ...RULE_LIMITS,
  'A sprint is a milestone whose title ends in sprint-<number>. Its days run from its creation to its close.',
  'A pull request merged to the slice branch belongs to the sprint that its cited Issue was in when it merged, even one already closed; with none, to the only sprint open at that moment; otherwise to no sprint, and it is listed with the reason, never shared out. Those merged to other branches are only counted, in merged.to_other_branches.',
  'The share of a rule is over the pull requests that could be read, and that of measured usage over the Issues given to the sprint. A sprint of few pull requests moves more than one of many.',
  'A rule is judged in every sprint, also in one older than the rule: when it came into force is not read here.',
  'A better figure after a change does not show that the change caused it.',
  'An open sprint is partial. A comment or an event added later can change a closed one.',
  'A session is a worklog run_id, counted once, by the record that stands: a measured one, then the one posted last. It belongs to the Issue that carries that record.',
  'Usage is for each Issue, never for each pull request. The Issues are those that a pull request given to the sprint cites at the start of a line, or every one it cites where none is there. An Issue counts once, with all its usage, in the sprint of the last pull request merged for it: one that gets a pull request in a later sprint moves there, and the figures of the earlier sprint change.',
  'An Issue is left out of an average when one of its measured sessions lacks the figure or posted usage events on several Issues, because that session\'s total covers them all: with every one left out the average reads "not recorded", and recorded_but_left_out names them. A session whose Issue no pull request given to a sprint cites is left out too, and counted in not_given_to_one_sprint.',
  'A session\'s figure is its total up to the moment it was read. One that worked on other Issues and posted no usage event there is not told apart in an average; the row of the Issue that carries its total says shared_total when it posted any worklog event on another Issue, and then that part of the split covers both. The other Issue, with no total of that session, says nothing.',
  'usage_by_agent holds input tokens only, cache included: no record splits output by agent. The row main is the session itself, by the role that it declared, or unknown. Each total is a lower bound, because a record stops at the last finished turn.',
  'closed_issues counts the closed Issues among those given to the sprint. One closed with no merged pull request is not among them. A session that no event names is not seen.',
  'Usage events with no session id and sessions not measured are left out, and a correction event is not applied.',
  'A list price is an estimate, not money spent.',
]);

/** The rules judged, each with the method/skills text that states it. */
export const RULES = Object.freeze([
  { id: 'issue-first', source: 'workflow: How work enters', expected: 'issue-opened-before-pull-request' },
  { id: 'issue-ready', source: 'workflow: How work enters', expected: 'ready-at-open' },
  { id: 'issue-estimated', source: 'workflow: The loop-mode contract', expected: 'estimate-at-open' },
  { id: 'issue-in-sprint', source: 'github-milestones: GitHub milestones', expected: 'milestone-at-open' },
  { id: 'build-recorded', source: 'worklog: Who records it', expected: 'build-event' },
  { id: 'usage-recorded', source: 'worklog: Who records it', expected: 'usage-event' },
  { id: 'gate-approved-head', source: 'github: Merge authority', expected: 'approve-and-merge-that-counts-at-merged-head' },
]);

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const STAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;
const REPO = /^[\w.-]+\/[\w.-]+$/;
const SHA = /^[0-9a-f]{40}$/;
const BRANCH = /^[A-Za-z0-9][A-Za-z0-9._/-]*$/;
const IDENTIFIER = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$/;
const ESTIMATE = /^sp:(\d+)$/;
const TYPES = Object.freeze(['product', 'loop', 'content']);
const ARG_NAMES = new Set(['repo', 'since', 'until', 'time-zone', 'slice-branch']);
const NOT_RECORDED = 'not recorded';
/** Why an Issue has no token figure of its own, when it is not that none was recorded. */
const SHARED = 'a session of several Issues';
// A citation anywhere is a keyword, then the run of numbers that follows it: "#1", "#1, #2", "#1 and #2". Each
// alternative of the run starts with its own character, so it does not backtrack.
const KEYWORD = /(?<![a-z0-9])(?:refs?|close[sd]?|fix(?:e[sd])?|resolve[sd]?):?/gi;
const NUMBERS = /(?:[ \t`*_,&]|and|#\d+)*/iy;
/** A line that starts with a citation, as effectiveness-report.js reads one. A list of numbers may follow. */
const LEADING = /^[`*_]*(?:refs?|close[sd]?|fix(?:e[sd])?|resolve[sd]?) #\d/i;
/** The rules that rest on which Issue the pull request cites. */
const ISSUE_RULES = Object.freeze(['issue-first', 'issue-ready', 'issue-estimated', 'issue-in-sprint', 'build-recorded', 'usage-recorded']);
const HOUR = 3600000;
const SPRINT = /sprint-\d+$/;
const USAGE_FIELDS = Object.freeze(['tokens_input', 'tokens_output', 'list_price_usd_estimate']);

/**
 * @typedef {{ repo: string, since: string, until: string, timeZone: string, sliceBranch: string, byIteration: boolean }} Options
 * @typedef {import('./effectiveness-report.js').Runner} Runner
 */

/** @param {unknown} v @returns {v is Record<string, any>} */
const isDict = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
/** @param {unknown} v @returns {v is string} */
const isStamp = (v) => typeof v === 'string' && STAMP.test(v) && !Number.isNaN(Date.parse(v));
/** @param {unknown} v */
const isNumber = (v) => Number.isInteger(v) && /** @type {number} */ (v) > 0;
/** @param {boolean} ok @param {string} what */
function shape(ok, what) {
  if (!ok) throw new ToolError('gh api printed a malformed ' + what);
}
/** @param {number} a @param {number} b */
const ascending = (a, b) => a - b;

/** @param {string} day @param {number} n */
const addDays = (day, n) => new Date(Date.parse(day + 'T00:00:00Z') + n * 24 * HOUR).toISOString().slice(0, 10);

/**
 * The wall clock of an instant in a zone, and its offset.
 * @param {string} timeZone
 */
export function clock(timeZone) {
  const format = new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit',
    day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
  /** @param {number} ms */
  const local = (ms) => {
    const p = Object.fromEntries(format.formatToParts(ms).map((x) => [x.type, x.value]));
    const wall = p.year + '-' + p.month + '-' + p.day + 'T' + p.hour + ':' + p.minute + ':' + p.second;
    const minutes = Math.round((Date.parse(wall + 'Z') - Math.floor(ms / 1000) * 1000) / 60000);
    const two = (/** @type {number} */ n) => String(n).padStart(2, '0');
    const offset = (minutes < 0 ? '-' : '+') + two(Math.floor(Math.abs(minutes) / 60)) + ':' + two(Math.abs(minutes) % 60);
    return { date: wall.slice(0, 10), stamp: wall + offset };
  };
  /** The first instant of a local day: midnight, or what follows it where the clocks skip midnight. @param {string} day */
  const startOfDay = (day) => {
    let low = Math.floor(Date.parse(day + 'T00:00:00Z') / 1000) - 48 * 3600;
    let high = low + 96 * 3600;
    while (low < high) {
      const middle = Math.floor((low + high) / 2);
      if (local(middle * 1000).date >= day) high = middle;
      else low = middle + 1;
    }
    return low * 1000;
  };
  return { local, startOfDay };
}

/** The command line's flags, in the spaced and the attached form. @param {string[]} argv */
function flags(argv) {
  /** @type {Record<string, string>} */
  const o = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--by-iteration') {
      o['by-iteration'] = 'yes';
      continue;
    }
    const m = /^--([a-z-]+)(=[\s\S]*)?$/.exec(argv[i]);
    if (!m || !ARG_NAMES.has(m[1])) throw new UsageError('unknown argument: ' + argv[i]);
    if (m[2]) {
      o[m[1]] = m[2].slice(1);
    } else {
      if (i + 1 >= argv.length) throw new UsageError('--' + m[1] + ' needs a value');
      o[m[1]] = argv[++i];
    }
  }
  return o;
}

/** Whether a text is a real calendar date. @param {string | undefined} v */
function isDay(v) {
  const t = Date.parse(v + 'T00:00:00Z');
  return DATE.test(v || '') && !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === v;
}

/** The canonical name of an IANA time zone; an offset is not one. @param {string} name */
function zoneName(name) {
  if (/^[A-Za-z]/.test(name)) {
    try {
      return new Intl.DateTimeFormat('en-US', { timeZone: name }).resolvedOptions().timeZone;
    } catch {
      // not a zone: refused below
    }
  }
  throw new UsageError('--time-zone names an IANA time zone, such as America/Sao_Paulo');
}

/**
 * Parse the command line.
 * @param {string[]} argv
 * @returns {Options}
 */
export function parseArgs(argv) {
  const o = flags(argv);
  if (!REPO.test(o.repo || '')) throw new UsageError('--repo=OWNER/REPO is required');
  const sliceBranch = o['slice-branch'] ?? 'rc/next';
  if (!BRANCH.test(sliceBranch)) throw new UsageError('--slice-branch names a branch');
  if (o['by-iteration']) {
    for (const k of ['since', 'until', 'time-zone']) if (k in o) throw new UsageError('--by-iteration reads every sprint: it takes no --' + k);
    return { repo: o.repo, since: '', until: '', timeZone: 'UTC', sliceBranch, byIteration: true };
  }
  for (const k of ['since', 'until']) if (!isDay(o[k])) throw new UsageError('--' + k + '=YYYY-MM-DD is required');
  if (o.since > o.until) throw new UsageError('--since is after --until');
  return { repo: o.repo, since: o.since, until: o.until, timeZone: zoneName(o['time-zone'] ?? 'UTC'), sliceBranch, byIteration: false };
}

/** Each entry once: a repeated number means the listing moved while it was read. @template {{ number: number }} T @param {T[]} list @param {string} what */
function unique(list, what) {
  if (new Set(list.map((x) => x.number)).size !== list.length) throw new ToolError('the ' + what + ' listing repeats an entry; read again');
  return list;
}

/** Every closed pull request. @param {Options} o @param {Runner} run */
function readPulls(o, run) {
  const list = pages(run, 'repos/' + o.repo + '/pulls', ['state=closed', 'sort=created', 'direction=asc']).map((p) => {
    shape(isNumber(p.number) && isStamp(p.created_at) && (p.merged_at === null || isStamp(p.merged_at))
      && isDict(p.base) && typeof p.base.ref === 'string' && isDict(p.head) && SHA.test(p.head.sha || ''), 'pull request');
    return { number: /** @type {number} */ (p.number), created: Date.parse(p.created_at),
      merged: p.merged_at === null ? null : Date.parse(p.merged_at), base: String(p.base.ref), head: String(p.head.sha),
      body: typeof p.body === 'string' ? p.body : '' };
  });
  return unique(list, 'pull request');
}

/** Every Issue and pull request, as the Issues listing holds them. @param {Options} o @param {Runner} run */
function readIssues(o, run) {
  const list = pages(run, 'repos/' + o.repo + '/issues', ['state=all', 'sort=created', 'direction=asc']).map((i) => {
    shape(isNumber(i.number) && isStamp(i.created_at) && (i.state === 'open' || i.state === 'closed')
      && (i.closed_at === null || isStamp(i.closed_at)) && Array.isArray(i.labels)
      && i.labels.every((/** @type {unknown} */ l) => isDict(l) && typeof l.name === 'string')
      && (i.milestone === null || (isDict(i.milestone) && isNumber(i.milestone.number))), 'Issue');
    return { number: /** @type {number} */ (i.number), isPull: isDict(i.pull_request), open: i.state === 'open',
      created: Date.parse(i.created_at), closed: i.closed_at === null ? null : Date.parse(i.closed_at),
      labels: /** @type {string[]} */ (i.labels.map((/** @type {any} */ l) => l.name)),
      milestone: i.milestone === null ? null : /** @type {number} */ (i.milestone.number) };
  });
  return unique(list, 'Issue');
}

/** @param {Options} o @param {Runner} run */
function readMilestones(o, run) {
  const stampOrNull = (/** @type {unknown} */ v) => v === null || isStamp(v);
  const list = pages(run, 'repos/' + o.repo + '/milestones', ['state=all']).map((m) => {
    shape(isNumber(m.number) && typeof m.title === 'string' && (m.state === 'open' || m.state === 'closed')
      && isStamp(m.created_at) && stampOrNull(m.due_on) && stampOrNull(m.closed_at), 'milestone');
    return { number: /** @type {number} */ (m.number), title: String(m.title), state: String(m.state),
      created_at: String(m.created_at), due_on: m.due_on === null ? 'not set' : String(m.due_on),
      closed_at: /** @type {string | null} */ (m.closed_at) };
  });
  return unique(list, 'milestone').sort((a, b) => a.number - b.number);
}

/**
 * The loop mode of the default branch's docs/loop-mode.md: scrum, kanban, missing or unknown. The folders are
 * listed first, so an absent record is told apart from a failed read.
 * @param {Options} o @param {Runner} run
 */
function readMode(o, run) {
  const base = 'repos/' + o.repo + '/contents';
  const holds = (/** @type {string} */ dir, /** @type {string} */ name) => {
    const list = get(run, dir);
    shape(Array.isArray(list) && list.every(isDict), 'folder');
    return list.some((/** @type {any} */ e) => e.name === name);
  };
  if (!holds(base, 'docs') || !holds(base + '/docs', 'loop-mode.md')) return 'missing';
  const file = get(run, base + '/docs/loop-mode.md');
  shape(isDict(file) && file.encoding === 'base64' && typeof file.content === 'string', 'file');
  const line = /^loop-mode: (.*?)\r?$/m.exec(Buffer.from(file.content, 'base64').toString('utf8'));
  if (!line) return 'missing';
  return line[1] === 'scrum' || line[1] === 'kanban' ? line[1] : 'unknown';
}

/** One Issue's label and milestone events, oldest first. @param {Options} o @param {Runner} run @param {number} n */
function readTimeline(o, run, n) {
  return pages(run, 'repos/' + o.repo + '/issues/' + n + '/timeline')
    .filter((e) => ['labeled', 'unlabeled', 'milestoned', 'demilestoned'].includes(e.event))
    .map((e) => {
      const label = e.event === 'labeled' || e.event === 'unlabeled';
      shape(isStamp(e.created_at) && (!label || (isDict(e.label) && typeof e.label.name === 'string')), 'timeline event');
      return { event: String(e.event), at: Date.parse(e.created_at), label: label ? String(e.label.name) : '',
        title: isDict(e.milestone) ? String(e.milestone.title) : '' };
    })
    .sort((a, b) => a.at - b.at);
}

/** An Issue's labels and whether it was in a milestone, at one instant. @param {{ event: string, at: number, label: string }[]} events @param {number} at */
export function stateAt(events, at) {
  /** @type {Set<string>} */
  const labels = new Set();
  let milestone = false;
  for (const e of events) {
    if (e.at > at) continue;
    if (e.event === 'labeled') labels.add(e.label);
    else if (e.event === 'unlabeled') labels.delete(e.label);
    else milestone = e.event === 'milestoned';
  }
  return { ready: labels.has('ready'), estimated: [...labels].some((l) => ESTIMATE.test(l)), milestone };
}

/**
 * The title of the milestone an Issue was in at one instant, or null. A move writes both events at the same
 * second, in either order, so an Issue leaves only the milestone that the event names.
 * @param {{ event: string, at: number, title: string }[]} events @param {number} at
 */
export function milestoneAt(events, at) {
  /** @type {string | null} */
  let held = null;
  for (const e of events) {
    if (e.at > at) continue;
    if (e.event === 'milestoned') held = e.title;
    else if (e.event === 'demilestoned' && e.title === held) held = null;
  }
  return held;
}

/** Why no referenced Issue was ready when the pull request opened. @param {ReturnType<typeof readTimeline>[]} timelines @param {number} at */
function notReady(timelines, at) {
  const ready = timelines.flat().filter((e) => e.label === 'ready');
  if (ready.some((e) => e.at <= at)) return 'removed-before-open';
  return ready.some((e) => e.event === 'labeled') ? 'labelled-after-open' : 'never-labelled';
}

/** Every Issue number that follows a reference keyword anywhere in a body, without the pull request's own. @param {string} body @param {number} self */
export function citedIssues(body, self) {
  const runs = [...body.matchAll(KEYWORD)].map((keyword) => {
    NUMBERS.lastIndex = keyword.index + keyword[0].length;
    return NUMBERS.exec(body)?.[0] ?? '';
  });
  const found = new Set(runs.flatMap((r) => [...r.matchAll(/#(\d+)/g)].map((n) => Number(n[1]))));
  found.delete(self);
  return [...found].sort(ascending);
}

/**
 * What one reading of the citations gives issue-first.
 * @param {number[]} refs @param {number} issues how many of them are Issues @param {number} before how many opened before
 */
function issueFirst(refs, issues, before) {
  if (!refs.length) return 'no-reference';
  if (!issues) return 'reference-is-not-an-issue';
  if (!before) return 'issue-opened-after-pull-request';
  return before < issues ? 'not-readable' : null;
}

/** Whether an outcome says the rule was not met. @param {string | null} outcome */
const departs = (outcome) => outcome !== null && outcome !== 'not-readable' && outcome !== 'not-applicable';

/**
 * The rules that rest on the cited Issues, on one reading of the citations.
 * @param {Reading} input @param {number[]} refs
 */
function onIssues({ pull, issue, timeline, thread }, refs) {
  const issues = refs.map(issue).filter((i) => i !== undefined && !i.isPull)
    .map((i) => /** @type {NonNullable<typeof i>} */ (i));
  const before = issues.filter((i) => i.created < pull.created);
  const first = issueFirst(refs, issues.length, before.length);
  const missing = issues.length ? null : first;
  const at = before.map((i) => stateAt(timeline(i.number), pull.created));
  const ready = at.filter((s) => s.ready);
  // Judged on the Issues that were ready; with none, on every Issue that existed.
  const subject = ready.length ? ready : at;
  const events = issues.flatMap((i) => thread(i.number).flatMap((c) => worklogEvents([c])));
  /** @type {Record<string, string | null>} */
  const out = {
    'issue-first': first,
    'issue-ready': null,
    'issue-estimated': subject.some((s) => s.estimated) ? null : 'no-estimate-at-open',
    'issue-in-sprint': subject.some((s) => s.milestone) ? null : 'no-milestone-at-open',
    'build-recorded': missing || (events.some((e) => e.stage === 'build') ? null : 'no-build-event'),
    'usage-recorded': missing || (events.some((e) => isDict(e.usage)) ? null : 'no-usage-event'),
  };
  if (!ready.length && before.length) out['issue-ready'] = notReady(before.map((i) => timeline(i.number)), pull.created);
  if (before.length && before.every((i) => i.labels.includes('content'))) out['issue-in-sprint'] = 'not-applicable';
  if (!before.length) {
    for (const id of ['issue-ready', 'issue-estimated', 'issue-in-sprint']) out[id] = 'no-issue-before-pull-request';
  }
  return { issues: issues.map((i) => i.number), outcomes: out };
}

/**
 * Each rule on one merged slice: null followed, 'not-readable', 'not-applicable', or what happened. A rule that
 * rests on the cited Issues is judged twice, on the citations that start a line (`refs`) and on every one in the
 * body (`cited`). Where both depart it is a departure, with what the wider reading says; where they differ
 * otherwise it is not readable.
 * @typedef {{ pull: ReturnType<typeof readPulls>[number],
 *   issue: (n: number) => ReturnType<typeof readIssues>[number] | undefined,
 *   timeline: (n: number) => ReturnType<typeof readTimeline>, thread: (n: number) => ReturnType<typeof comments> }} Reading
 * @param {Reading & { refs: number[], cited: number[] }} input
 */
export function judge(input) {
  const { pull, thread, refs, cited } = input;
  const strict = onIssues(input, refs);
  const wide = onIssues(input, cited);
  const outcomes = Object.fromEntries(ISSUE_RULES.map((id) => {
    const a = strict.outcomes[id];
    const b = wide.outcomes[id];
    return [id, a === b || (departs(a) && departs(b)) ? b : 'not-readable'];
  }));
  outcomes['gate-approved-head'] = gateAtMerge(thread(pull.number), pull.head, /** @type {number} */ (pull.merged));
  return { issues: wide.issues, outcomes };
}

/** The usage events of one Issue's comments, each with its comment's time. @param {ReturnType<typeof comments>} list @param {number} issue */
function usageEvents(list, issue) {
  return list.flatMap((c) => worklogEvents([c]).filter((e) => isDict(e.usage))
    .map((e) => ({ issue, at: Date.parse(c.createdAt), run: e.run_id, usage: /** @type {Record<string, any>} */ (e.usage) })));
}

/** @param {unknown} v */
const amount = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null);
/** The sum of the values that are numbers, or "not recorded": never a zero for nothing. @param {unknown[]} values */
function total(values) {
  const v = /** @type {number[]} */ (values.map(amount).filter((x) => x !== null));
  return v.length ? Math.round(v.reduce((a, b) => a + b, 0) * 1e6) / 1e6 : NOT_RECORDED;
}

/** The rows of one record's by_model or by_agent. @param {Record<string, any>} u @param {string} list @returns {Record<string, any>[]} */
const rowsOf = (u, list) => (Array.isArray(u[list]) ? u[list].filter(isDict) : []);
/** @param {unknown} v */
const identifier = (v) => (typeof v === 'string' && IDENTIFIER.test(v) ? v : 'other');
const MODEL_FIELDS = Object.freeze(['tokens_input', 'tokens_output', 'list_price_usd_estimate']);
const AGENT_FIELDS = Object.freeze(['tokens_input']);

/** The rows of by_model or by_agent, summed by name. @param {Record<string, any>[]} usages @param {string} list @param {string} name @param {readonly string[]} fields */
function split(usages, list, name, fields) {
  /** @type {Map<string, Record<string, any>[]>} */
  const rows = new Map();
  for (const u of usages) {
    for (const row of rowsOf(u, list)) {
      const key = identifier(row[name]);
      rows.set(key, [...(rows.get(key) || []), row]);
    }
  }
  const summed = [...rows.keys()].sort(byCodeUnit).map((key) => ({ [name]: key,
    ...Object.fromEntries(fields.map((f) => [f, total(/** @type {Record<string, any>[]} */ (rows.get(key)).map((r) => r[f]))])) }));
  return summed.length ? summed : NOT_RECORDED;
}

/** @param {{ usage: Record<string, any> }} e */
const measured = (e) => e.usage.usage_provenance === 'native';

/**
 * Each session (a worklog run_id) once, by the record that stands. The harness reports a running total of the
 * session, so of a session's records the one that stands is a measured one over an unmeasured one, then the one
 * posted last. `measured` holds the measured ones, by Issue, then by session id, so they never follow the order
 * of the reads. `issues` holds the Issues that each session posted a usage event on.
 * @param {ReturnType<typeof usageEvents>} events
 */
function sessions(events) {
  /** @type {Map<string, ReturnType<typeof usageEvents>[number]>} */
  const runs = new Map();
  /** @type {Map<string, Set<number>>} */
  const issues = new Map();
  let unnamed = 0;
  for (const e of [...events].sort((a, b) => a.at - b.at || a.issue - b.issue)) {
    if (typeof e.run !== 'string' || !e.run) {
      unnamed++;
      continue;
    }
    issues.set(e.run, (issues.get(e.run) ?? new Set()).add(e.issue));
    const held = runs.get(e.run);
    if (!held || measured(e) || !measured(held)) runs.set(e.run, e);
  }
  return { count: runs.size, unnamed, issues, measured: [...runs.entries()].filter(([, e]) => measured(e))
    .sort(([a, x], [b, y]) => x.issue - y.issue || byCodeUnit(a, b)) };
}

/**
 * The cost over a set of usage events, each session counted once.
 * @param {ReturnType<typeof usageEvents>} events
 * @returns {Record<string, any>}
 */
export function cost(events) {
  const { count, unnamed, measured: standing } = sessions(events);
  const usages = standing.map(([, e]) => e.usage);
  const byModel = (/** @type {Record<string, any>[]} */ u) => split(u, 'by_model', 'model', MODEL_FIELDS);
  const byAgent = (/** @type {Record<string, any>[]} */ u) => split(u, 'by_agent', 'agent', AGENT_FIELDS);
  // Of the sessions that used a model, how many have its estimate: a sum alone would read as the whole.
  const pricedByModel = (/** @type {ReturnType<typeof byModel>} */ rows) => (typeof rows === 'string' ? rows : rows.map((row) => {
    const own = usages.map((u) => rowsOf(u, 'by_model').filter((r) => identifier(r.model) === row.model)).filter((r) => r.length);
    return { ...row, sessions: own.length, sessions_with_list_price: own.filter((r) => r.every((x) => amount(x.list_price_usd_estimate) !== null)).length };
  }));
  const partlyPriced = usages.filter((u) => {
    const estimates = rowsOf(u, 'by_model').map((r) => amount(r.list_price_usd_estimate));
    return estimates.includes(null) && estimates.some((e) => e !== null);
  });
  // What by_agent covers is compared over the same sessions: those that carry it and their own tokens_input.
  const withAgent = usages.filter((u) => rowsOf(u, 'by_agent').length);
  const compared = withAgent.filter((u) => amount(u.tokens_input) !== null);
  const tokensInput = total(usages.map((u) => u.tokens_input));
  const tokensOutput = total(usages.map((u) => u.tokens_output));
  const price = total(usages.map((u) => u.list_price_usd_estimate));
  const counts = { events: events.length, events_without_session_id: unnamed, sessions: count, sessions_measured: usages.length };
  if ([tokensInput, tokensOutput, price].every((v) => v === NOT_RECORDED)) return { state: NOT_RECORDED, ...counts };
  return {
    state: 'recorded',
    ...counts,
    tokens_input: tokensInput,
    tokens_output: tokensOutput,
    list_price_usd_estimate: price,
    sessions_with_list_price: usages.filter((u) => amount(u.list_price_usd_estimate) !== null).length,
    sessions_with_partial_list_price: partlyPriced.length,
    sessions_with_by_model: usages.filter((u) => rowsOf(u, 'by_model').length).length,
    sessions_with_by_agent: withAgent.length,
    by_model: pricedByModel(byModel(usages)),
    by_agent: byAgent(usages),
    by_agent_coverage: compared.length ? {
      tokens_input_in_by_agent: total(compared.flatMap((u) => rowsOf(u, 'by_agent').map((r) => r.tokens_input))),
      tokens_input_of_those_sessions: total(compared.map((u) => u.tokens_input)),
    } : NOT_RECORDED,
    by_session: standing.map(([run, e]) => ({
      session_id: identifier(run),
      issue: e.issue,
      tokens_input: total([e.usage.tokens_input]),
      tokens_output: total([e.usage.tokens_output]),
      list_price_usd_estimate: total([e.usage.list_price_usd_estimate]),
      by_model: byModel([e.usage]),
      by_agent: byAgent([e.usage]),
    })),
  };
}

/** A memo of one read per number. @template T @param {(n: number) => T} read */
function once(read) {
  /** @type {Map<number, T>} */
  const seen = new Map();
  return (/** @type {number} */ n) => {
    if (!seen.has(n)) seen.set(n, read(n));
    return /** @type {T} */ (seen.get(n));
  };
}

/** The milestones, the closed pull requests and the Issues, checked against each other. @param {Options} o @param {Runner} run */
function readTracker(o, run) {
  const milestones = readMilestones(o, run);
  // Pull requests first: one that the later Issues listing does not hold means that listing was cut.
  const pulls = readPulls(o, run);
  const issues = readIssues(o, run);
  const byNumber = new Map(issues.map((i) => [i.number, i]));
  if (!pulls.every((p) => byNumber.get(p.number)?.isPull)) throw new ToolError('the Issue listing does not hold every pull request; read again');
  return { milestones, pulls, byNumber, tracked: issues.filter((i) => !i.isPull) };
}

/** Each pull request with its rules judged. @param {ReturnType<typeof readPulls>} pulls @param {Omit<Reading, 'pull'>} readers */
const judgeEach = (pulls, readers) => pulls.map((pull) => ({ pull, ...judge({ ...readers, pull,
  refs: referencedIssues(pull.body, pull.number), cited: citedIssues(pull.body, pull.number) }) }));

/** A share to three decimals, or "not recorded" over nothing. @param {number} part @param {number} whole */
const share = (part, whole) => (whole ? Math.round(1000 * part / whole) / 1000 : NOT_RECORDED);

/**
 * @typedef {{ number: number, title: string, state: string, start: number, end: number }} Sprint
 * @typedef {ReturnType<typeof usageEvents>[number] & { several: boolean }} UsageEvent
 */

/**
 * The sprint that something belongs to at one instant, and why: the one its Issues were in, or else the only one open.
 * @param {(string | null)[]} titles the milestone each Issue was in @param {number} at @param {Sprint[]} sprints
 * @returns {{ sprint: Sprint | null, reason: string }}
 */
function place(titles, at, sprints) {
  const named = [...new Set(titles)].filter((t) => t !== null && SPRINT.test(t));
  if (named.length > 1) return { sprint: null, reason: 'issues-of-several-sprints' };
  if (named.length) {
    const sprint = sprints.find((s) => s.title === named[0]) ?? null;
    return { sprint, reason: sprint ? 'issue' : 'sprint-not-listed' };
  }
  const open = sprints.filter((s) => s.start <= at && at < s.end);
  if (open.length === 1) return { sprint: open[0], reason: 'only-open-sprint' };
  return { sprint: null, reason: open.length ? 'several-sprints-open' : 'no-sprint-open' };
}

/**
 * One usage figure for each Issue given to a sprint, so a second pull request on an Issue does not read as a saving. An
 * Issue counts when each of its measured sessions carries the figure and worked on that Issue alone: a session of
 * several posts its whole total on one of them, which would overstate it.
 * @param {string} field @param {UsageEvent[]} held @param {number[]} issues
 */
function perIssue(field, held, issues) {
  const lacking = new Set(held.filter((e) => e.several || amount(e.usage[field]) === null).map((e) => e.issue));
  const counted = held.filter((e) => !lacking.has(e.issue));
  const carrying = new Set(counted.map((e) => e.issue));
  const numbers = issues.filter((n) => carrying.has(n));
  const sum = total(counted.map((e) => e.usage[field]));
  return { value: typeof sum === 'number' ? Math.round(1e6 * sum / numbers.length) / 1e6 : sum, sum, sessions: counted.length,
    issues: numbers.length, numbers, recorded_but_left_out: issues.filter((n) => lacking.has(n) && held.some((e) => e.issue === n && amount(e.usage[field]) !== null)) };
}

/**
 * The Issues a pull request was made for: those it cites at the start of a line, or every one it cites where none is
 * there. A number mentioned in passing would otherwise bring an old Issue into the sprint.
 * @param {ReturnType<typeof judgeEach>[number]} j
 */
function workedIssues(j) {
  const led = new Set(citedIssues(j.pull.body.split(/\r?\n/).filter((l) => LEADING.test(l)).join('\n'), j.pull.number));
  const first = j.issues.filter((n) => led.has(n));
  return first.length ? first : j.issues;
}

/**
 * The sprint that each Issue's usage counts in: that of the last pull request merged for it, so an Issue worked in two
 * sprints counts once, whole. @param {{ j: ReturnType<typeof judgeEach>[number], sprint: Sprint | null }[]} placed
 */
function sprintOfIssues(placed) {
  /** @type {Map<number, Sprint>} */
  const last = new Map();
  const merged = (/** @type {typeof placed[number]} */ p) => /** @type {number} */ (p.j.pull.merged);
  for (const p of [...placed].sort((a, b) => merged(a) - merged(b) || a.j.pull.number - b.j.pull.number)) {
    if (p.sprint) for (const n of workedIssues(p.j)) last.set(n, p.sprint);
  }
  return last;
}

/**
 * What each Issue spent: the input tokens of its measured sessions, or why there is no figure. It leaves out what the
 * average of a sprint leaves out: a session that worked several Issues, or one that lacks the figure.
 * @param {ReturnType<typeof sessions>} recorded
 */
function spent(recorded) {
  const held = recorded.measured.map(([run, e]) => ({ ...e, several: (recorded.issues.get(run)?.size ?? 0) > 1 }));
  const shared = new Set([...recorded.issues.values()].filter((s) => s.size > 1).flatMap((s) => [...s]));
  /** @param {number} n @returns {number | string} */
  const of = (n) => {
    const own = held.filter((e) => e.issue === n);
    const sum = total(own.map((e) => e.usage.tokens_input));
    if (typeof sum === 'number' && own.every((e) => !e.several && amount(e.usage.tokens_input) !== null)) return sum;
    return own.some((e) => e.several) || (!own.length && shared.has(n)) ? SHARED : NOT_RECORDED;
  };
  return { held, of };
}

/**
 * The input tokens of each Issue, also of one that no sprint counts yet.
 * @param {number[]} issues @param {(n: number) => ReturnType<typeof comments>} thread
 */
export const tokensByIssue = (issues, thread) => spent(sessions(issues.flatMap((n) => usageEvents(thread(n), n)))).of;

/**
 * What each Issue used in all, split by agent over every session whose record stands on it. The rows and the part with no
 * agent add up to tokens_input. The total is shared when one of those sessions posted any worklog event on another Issue.
 * @param {ReturnType<typeof sessions>} recorded @param {ReturnType<typeof usageEvents>} events
 * @param {Map<unknown, Set<number>>} worked the Issues on which each session posted an event
 */
function splitByAgent(recorded, events, worked) {
  const noted = new Set(events.map((e) => e.issue));
  /** @param {number} n */
  return (n) => {
    if (!noted.has(n)) return { state: NOT_RECORDED, shared_total: false };
    const held = recorded.measured.filter(([, e]) => e.issue === n && amount(e.usage.tokens_input) !== null);
    const own = held.map(([, e]) => e.usage);
    const base = { state: own.length ? 'recorded' : 'unavailable', shared_total: held.some(([run]) => (worked.get(run)?.size ?? 0) > 1) };
    if (!own.length) return base;
    /** @type {Map<string, { agent: string, main_role?: string, tokens_input: number }>} */
    const rows = new Map();
    let split = 0;
    for (const u of own) {
      const parts = rowsOf(u, 'by_agent').map((row) => ({ agent: identifier(row.agent), tokens: amount(row.tokens_input) ?? 0 }));
      const sum = parts.reduce((a, b) => a + b.tokens, 0);
      // A split above its own total is wrong: the whole session then counts as not split.
      if (!parts.length || sum > u.tokens_input) continue;
      split += sum;
      for (const { agent, tokens } of parts) {
        const role = agent === 'main' ? { main_role: identifier(u.main_role ?? 'unknown') } : {};
        const key = agent + ' ' + (role.main_role ?? '');
        rows.set(key, { agent, ...role, tokens_input: (rows.get(key)?.tokens_input ?? 0) + tokens });
      }
    }
    const whole = own.reduce((a, u) => a + u.tokens_input, 0);
    return { ...base, sessions: own.length, tokens_input: whole, by_agent: rows.size ? [...rows.entries()].sort(([a], [b]) => byCodeUnit(a, b)).map(([, row]) => row) : NOT_RECORDED,
      tokens_input_with_no_agent: whole - split, tokens_output: total(own.map((u) => u.tokens_output)) };
  };
}

/** One row for each Issue that a sprint counts. @param {number[]} issues @param {ReturnType<typeof judgeEach>} slices @param {(n: number) => number | string} tokens @param {ReturnType<typeof splitByAgent>} agents */
const issueRows = (issues, slices, tokens, agents) => issues.map((number) => {
  const own = slices.filter((j) => workedIssues(j).includes(number));
  return { number, pulls: own.map((j) => j.pull.number), tokens_input: tokens(number), usage_by_agent: agents(number),
    departed: RULES.map((r) => r.id).filter((id) => own.some((j) => departs(j.outcomes[id]))) };
});

/** The closed Issues of a sprint whose usage says less than a split of their own. @param {number[]} issues @param {(n: number) => boolean} closed @param {ReturnType<typeof splitByAgent>} agents */
function closedIssues(issues, closed, agents) {
  const own = issues.filter(closed);
  const counted = (/** @type {(u: ReturnType<typeof agents>) => boolean} */ is) => {
    const numbers = own.filter((n) => is(agents(n)));
    return { count: numbers.length, numbers };
  };
  return { count: own.length, with_no_usage_record: counted((u) => u.state === NOT_RECORDED),
    with_no_split: counted((u) => u.state !== NOT_RECORDED && !('by_agent' in u && Array.isArray(u.by_agent))), with_a_shared_total: counted((u) => u.shared_total) };
}

/** One sprint's figures. @param {Sprint} s @param {{ j: ReturnType<typeof judgeEach>[number], reason: string }[]} given @param {UsageEvent[]} held @param {number[]} issues @param {(n: number) => number | string} tokens @param {ReturnType<typeof splitByAgent>} agents @param {(n: number) => boolean} closed */
function sprintRow(s, given, held, issues, tokens, agents, closed) {
  const slices = given.map((g) => g.j);
  const because = (/** @type {string} */ reason) => given.filter((g) => g.reason === reason).length;
  const measuredIssues = new Set(held.map((e) => e.issue));
  const withUsage = issues.filter((n) => measuredIssues.has(n));
  return {
    number: s.number, title: s.title, state: s.state, partial: s.state === 'open',
    created_at: new Date(s.start).toISOString(), closed_at: s.end === Infinity ? null : new Date(s.end).toISOString(),
    pulls: { count: slices.length, by_issue: because('issue'), by_only_open_sprint: because('only-open-sprint'),
      numbers: slices.map((j) => j.pull.number) },
    rules: RULES.map(({ id }) => {
      const at = (/** @type {(outcome: string | null) => boolean} */ is) => slices.filter((j) => is(j.outcomes[id])).map((j) => j.pull.number);
      const followed = at((r) => r === null);
      const departed = at(departs);
      return { id, followed: followed.length, readable: followed.length + departed.length, share: share(followed.length, followed.length + departed.length),
        followed_numbers: followed, departed_numbers: departed, not_readable_numbers: at((r) => r === 'not-readable') };
    }),
    usage: { sessions_measured: held.length, sessions_of_several_issues: held.filter((e) => e.several).length,
      issues: { count: issues.length, numbers: issues },
      issues_with_measured_usage: { count: withUsage.length, of: issues.length, share: share(withUsage.length, issues.length), numbers: withUsage },
      per_issue: Object.fromEntries(USAGE_FIELDS.map((f) => [f, perIssue(f, held, issues)])),
      closed_issues: closedIssues(issues, closed, agents) },
    issues: issueRows(issues, slices, tokens, agents),
  };
}

/**
 * The document by iteration: each sprint's rules and usage, from the first sprint's creation to now. Read-only.
 * @param {Options} o @param {Runner} run @param {Date} now
 */
export function iterations(o, run, now) {
  const { milestones, pulls, byNumber, tracked } = readTracker(o, run);
  const sprints = milestones.filter((m) => SPRINT.test(m.title)).map((m) => ({ number: m.number, title: m.title, state: m.state,
    start: Date.parse(m.created_at), end: m.closed_at === null ? Infinity : Date.parse(m.closed_at) }))
    .sort((a, b) => a.start - b.start || a.number - b.number);
  const header = { schema: ITERATIONS_SCHEMA, repo: o.repo, read_at: now.toISOString(), slice_branch: o.sliceBranch, limits: ITERATION_LIMITS };
  if (!sprints.length) return { ...header, state: 'no-sprints' };

  // Every comment in one listing: far fewer calls than one for each Issue and pull request.
  /** @type {Map<number, ReturnType<typeof comments>>} */
  const threads = new Map();
  for (const c of pages(run, 'repos/' + o.repo + '/issues/comments', ['sort=created', 'direction=asc'])) {
    const n = Number(String(c.issue_url).split('/').pop());
    shape(isNumber(n) && isStamp(c.created_at), 'comment');
    threads.set(n, [...(threads.get(n) ?? []), { body: c.body, createdAt: c.created_at, authorAssociation: c.author_association }]);
  }
  const thread = (/** @type {number} */ n) => threads.get(n) ?? [];
  const timeline = once((n) => readTimeline(o, run, n));

  const start = sprints[0].start;
  const merged = pulls.filter((p) => p.merged !== null && p.merged >= start && p.merged <= now.getTime()).sort((a, b) => a.number - b.number);
  const placed = judgeEach(merged.filter((p) => p.base === o.sliceBranch), { issue: (n) => byNumber.get(n), timeline, thread })
    .map((j) => {
      const at = /** @type {number} */ (j.pull.merged);
      return { j, ...place(j.issues.map((n) => milestoneAt(timeline(n), at)), at, sprints) };
    });
  const events = tracked.flatMap((i) => usageEvents(thread(i.number), i.number));
  const recorded = sessions(events);
  /** @type {Map<unknown, Set<number>>} */
  const worked = new Map();
  for (const i of tracked) {
    for (const e of thread(i.number).flatMap((c) => worklogEvents([c]))) {
      if (typeof e.run_id === 'string' && e.run_id) worked.set(e.run_id, (worked.get(e.run_id) ?? new Set()).add(i.number));
    }
  }
  const agents = splitByAgent(recorded, events, worked);
  const last = sprintOfIssues(placed);
  const { held, of: tokens } = spent(recorded);

  const strays = placed.filter((p) => !p.sprint);
  return {
    ...header,
    state: 'listed',
    period: { from: new Date(start).toISOString(), until: now.toISOString() },
    merged: { count: merged.length, to_slice_branch: placed.length, given_to_a_sprint: placed.length - strays.length,
      not_given_to_one_sprint: strays.length, to_other_branches: merged.length - placed.length },
    sprints: sprints.map((s) => sprintRow(s, placed.filter((p) => p.sprint === s), held.filter((e) => last.get(e.issue) === s),
      [...last].filter(([, sprint]) => sprint === s).map(([n]) => n).sort((a, b) => a - b), tokens, agents, (n) => !byNumber.get(n)?.open)),
    not_given_to_one_sprint: { pulls: strays.map((p) => ({ number: p.j.pull.number, reason: p.reason })),
      sessions_measured: held.filter((e) => !last.has(e.issue)).length },
  };
}

/**
 * The report. Read-only: every call is a read.
 * @param {Options} o @param {Runner} run @param {Date} now
 */
export function report(o, run, now) {
  const { local, startOfDay } = clock(o.timeZone);
  if (o.until > local(now.getTime()).date) throw new UsageError('--until is after today in ' + o.timeZone);
  const url = (/** @type {string} */ kind, /** @type {number} */ n) => 'https://github.com/' + o.repo + '/' + kind + '/' + n;

  const mode = readMode(o, run);
  const { milestones, pulls, byNumber, tracked } = readTracker(o, run);

  const thread = once((n) => comments(/** @type {any} */ (o), run, n));
  const timeline = once((n) => readTimeline(o, run, n));

  const days = [];
  for (let date = o.since; date <= o.until; date = addDays(date, 1)) {
    const start = startOfDay(date);
    const next = startOfDay(addDays(date, 1));
    days.push({ date, start, next, range: local(start).stamp + '..' + local(next - 1000).stamp });
  }
  const within = (/** @type {number | null} */ at, /** @type {{ start: number, next: number }} */ d) => at !== null && at >= d.start && at < d.next;
  const first = days[0].start;
  const end = /** @type {typeof days[number]} */ (days.at(-1)).next;

  const merged = pulls.filter((p) => p.merged !== null && within(p.merged, { start: first, next: end }))
    .sort((a, b) => a.number - b.number);
  const judged = judgeEach(merged.filter((p) => p.base === o.sliceBranch), { issue: (n) => byNumber.get(n), timeline, thread });

  const dayRows = days.map((d) => {
    const on = merged.filter((p) => within(p.merged, d));
    const slices = on.filter((p) => p.base === o.sliceBranch).map((p) => p.number);
    const others = on.filter((p) => p.base !== o.sliceBranch).map((p) => p.number);
    const opened = tracked.filter((i) => within(i.created, d)).map((i) => i.number).sort(ascending);
    const closed = tracked.filter((i) => within(i.closed, d)).map((i) => i.number).sort(ascending);
    const readyAs = (/** @type {string | null} */ outcome) => judged
      .filter((j) => slices.includes(j.pull.number) && j.outcomes['issue-ready'] === outcome).map((j) => j.pull.number);
    const ready = readyAs(null);
    const unread = readyAs('not-readable');
    const counted = (/** @type {number[]} */ numbers, /** @type {string} */ query) => ({ count: numbers.length,
      search: 'repo:' + o.repo + ' ' + query + d.range, numbers });
    return {
      date: d.date,
      partial: d.next > now.getTime(),
      slices_merged: counted(slices, 'is:pr base:' + o.sliceBranch + ' merged:'),
      other_merged: counted(others, 'is:pr -base:' + o.sliceBranch + ' merged:'),
      issues_opened: counted(opened, 'is:issue created:'),
      issues_closed: counted(closed, 'is:issue closed:'),
      slices_with_ready: { count: ready.length, of: slices.length, numbers: ready,
        not_readable: unread.length, not_readable_numbers: unread },
    };
  });

  const rules = RULES.map(({ id, source }) => {
    const results = judged.map((j) => j.outcomes[id]).filter((r) => r !== 'not-applicable');
    return { id, source, followed: results.filter((r) => r === null).length, total: results.length,
      not_readable: results.filter((r) => r === 'not-readable').length };
  });
  const departures = RULES.flatMap(({ id, expected }) => judged
    .filter((j) => departs(j.outcomes[id]))
    .map((j) => ({ rule: id, pull: j.pull.number, url: url('pull', j.pull.number), issues: j.issues, expected,
      happened: j.outcomes[id] })));

  const eligible = (/** @type {typeof tracked[number]} */ i) => i.open && i.labels.includes('ready')
    && (i.labels.includes('product') || i.labels.includes('loop'));
  const active = milestones.find((m) => m.state === 'open' && tracked.some((i) => i.milestone === m.number && eligible(i)));
  const item = (/** @type {typeof tracked[number]} */ i) => {
    const types = TYPES.filter((t) => i.labels.includes(t));
    const estimate = i.labels.map((/** @type {string} */ l) => ESTIMATE.exec(l)).find(Boolean);
    return { number: i.number, url: url('issues', i.number), type: types.length > 1 ? 'several' : types[0] ?? 'none',
      ready: i.labels.includes('ready'), blocked: i.labels.includes('blocked'), estimate: estimate ? Number(estimate[1]) : null };
  };
  const open = tracked.filter((i) => i.open).sort((a, b) => a.number - b.number);
  // With no active iteration nothing is inside it, an Issue with no milestone included.
  const inside = new Set(active ? open.filter((i) => i.milestone === active.number) : []);
  const noActive = { state: 'no-active-iteration' };

  // Window cost: the events posted in the window, on any Issue. Every comment updated since it began is listed.
  const posted = pages(run, 'repos/' + o.repo + '/issues/comments',
    ['since=' + new Date(first).toISOString(), 'sort=created', 'direction=asc'])
    .flatMap((c) => {
      const n = Number(String(c.issue_url).split('/').pop());
      shape(isNumber(n) && isStamp(c.created_at), 'comment');
      if (!within(Date.parse(c.created_at), { start: first, next: end })) return [];
      return usageEvents([{ body: c.body, createdAt: c.created_at, authorAssociation: c.author_association }], n);
    });

  return {
    schema: SCHEMA,
    repo: o.repo,
    read_at: now.toISOString(),
    time_zone: o.timeZone,
    window: { since: o.since, until: o.until },
    slice_branch: o.sliceBranch,
    limits: LIMITS,
    loop_mode: mode,
    iterations: {
      state: milestones.length ? 'listed' : 'no-milestones',
      active: active ? { state: 'active', number: active.number, title: active.title } : noActive,
      list: milestones.map((m) => {
        const held = tracked.filter((i) => i.milestone === m.number);
        return { number: m.number, title: m.title, state: m.state, created_at: m.created_at, due_on: m.due_on,
          closed_at: m.closed_at, issues_open: held.filter((i) => i.open).length, issues_closed: held.filter((i) => !i.open).length };
      }),
    },
    backlog: {
      in_iteration: active ? [...inside].map(item) : noActive,
      outside_iteration: open.filter((i) => !inside.has(i)).map(item),
    },
    days: dayRows,
    rules,
    departures,
    cost: {
      window: cost(posted),
      active_iteration: active
        ? cost(tracked.filter((i) => i.milestone === active.number).flatMap((i) => usageEvents(thread(i.number), i.number)))
        : noActive,
    },
  };
}

export const USAGE = [
  'usage: node method/scripts/follow-up-report.js --repo=OWNER/REPO --since=YYYY-MM-DD --until=YYYY-MM-DD',
  '                                               [--time-zone=IANA] [--slice-branch=BRANCH]',
  '       node method/scripts/follow-up-report.js --repo=OWNER/REPO --by-iteration [--slice-branch=BRANCH]',
  '',
  'Prints one JSON document on stdout: the iterations, the open backlog in and out of the active one, each local',
  'day\'s counts, the rules followed on the merged slices with each departure and each rule\'s number of results that are not readable,',
  'and the cost that worklog events record, split by session, model and agent. Each day\'s count names the GitHub',
  'search that reproduces it. The one exception is "had ready", which lists its pull requests instead.',
  '--time-zone defaults to UTC, --slice-branch to rc/next.',
  '--by-iteration prints another document instead: for every sprint, closed or open, the share of merged slices that',
  'followed each rule, and the recorded usage for each of them, with the pull requests behind every figure and one',
  'row for each Issue: its pull requests, its input tokens or why they are missing, their split by agent, and the rules',
  'departed from. Each sprint also counts its closed Issues with no usage record, with no split and with a shared total.',
  'Read-only: it runs gh api with -X GET and writes nothing. No body, comment or Issue title is printed.',
  'Exit codes: 0 printed; 1 a listing reached its limit (nothing printed); 2 a usage error, or a read failed.',
].join('\n');

/**
 * @param {string[]} argv @param {Record<string, string | undefined>} env
 * @param {{ run?: Runner, now?: Date, write?: (s: string) => void, error?: (s: string) => void }} [io]
 * @returns {number}
 */
export function main(argv, env, io = {}) {
  return cli(argv, 'follow-up-report', USAGE, io, () => {
    const o = parseArgs(argv);
    const run = io.run || toolRunner(process.cwd(), env, process.platform);
    const read = o.byIteration ? iterations : report;
    return JSON.stringify(read(o, run, io.now || new Date()), null, 2) + '\n';
  });
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  process.exitCode = main(process.argv.slice(2), process.env);
}
