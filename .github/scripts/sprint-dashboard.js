// The sprint's page (#913): the health of the sprint in progress and the figures sprint by sprint, as the Markdown
// of one GitHub Issue. Read-only: it prints the page, and .github/workflows/sprint-dashboard.yml writes it.
//
//   node .github/scripts/sprint-dashboard.js --repo=OWNER/REPO [--slice-branch=BRANCH] [--time-zone=IANA]
//
// The figures by sprint are follow-up-report.js's `iterations`, and the markers are read by effectiveness-report.js.
// This file adds what the page alone needs: the word for "on time", where each open item is, and the layout.
//
// Text and tables only: GitHub's phone app is reported to show a Mermaid diagram as its source code. An Issue's
// title, its opening sentence and the last state in its worklog are free text from this public repository: each is
// cut, and escaped so that it is never read as Markdown, HTML or a mention.
//
// Exit codes, as follow-up-report.js: 0 printed; 1 a listing reached its limit; 2 a usage error, or a read failed.
// Nothing is printed on stdout unless every read succeeded, so the page keeps its last good text.
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { toolRunner } from '../../src/lib/gh.js';
import {
  GATE_ENVELOPE, GATE_LITERALS, byCodeUnit, cli, gateLiteral, pages, referencedIssues, trusted, worklogEvents,
} from '../../method/scripts/effectiveness-report.js';
import { iterations, parseArgs } from '../../method/scripts/follow-up-report.js';

/** @typedef {import('../../src/lib/gh.js').ToolRunner} Runner */
/** @typedef {{ body: any, createdAt: string, authorAssociation: any }} Comment */
/** @typedef {{ title: string, due_on: string | null, created_at: string }} Milestone */

const DAY = 86400000;
const SPRINT = /sprint-(\d+)$/;
const ESTIMATE = /^sp:(\d+)$/;
const BARS = '▁▂▃▄▅▆▇█';
const NOT_RECORDED = 'not recorded';
const NOT_AVERAGED = 'not averaged';
/** The two verdicts the page tells apart, taken from the program that the merge contract names, not written again. */
const [, HELD, , SENT_BACK] = GATE_LITERALS;
/** How many sprints the tables show, so that they fit a phone. */
const SHOWN = 6;
const TEXT_LIMIT = 220;

/** Each rule in plain words. */
const RULES = Object.freeze({
  'issue-first': 'The Issue came before the work',
  'issue-ready': 'The Issue was ready before the work',
  'issue-estimated': 'The Issue had an estimate',
  'issue-in-sprint': 'The Issue was in a sprint',
  'build-recorded': 'The build was recorded',
  'usage-recorded': 'The usage was recorded, even if only as not measured',
  'gate-approved-head': 'The reviewer approved what was merged',
});

/** Where an open item can be. @typedef {'blocked' | 'owner' | 'back' | 'review' | 'merged' | 'idle'} State */

/** Free text as one short inert piece of a line. @param {string} raw @param {number} [limit] */
export function inert(raw, limit = TEXT_LIMIT) {
  let text = raw.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\s]+/gu, ' ').trim();
  if (text.length > limit) text = text.slice(0, Math.max(text.lastIndexOf(' ', limit), 1)) + '…';
  // A mention, a reference and a bare address work without any markup: a word joiner, which has no width, stops each.
  return text.replace(/[@#]/g, '$&\u2060').replaceAll('://', ':\u2060//').replace(/\b(www|gh)(?=[.-])/gi, '$1\u2060')
    .replace(/[\\`*_{}[\]<>()|~!&]/g, (c) => '&#' + c.codePointAt(0) + ';');
}

/** What an Issue changes: the first sentence of its text, which the intake writes in plain words. @param {string | null} body */
export function opening(body) {
  const line = (body ?? '').replace(/<!--[\s\S]*?-->/g, '').split(/\r?\n/).map((l) => l.trim()).find((l) => l && !l.startsWith('#'));
  return line ? inert(line.replaceAll('`', '').replace(/^(.{40,}?\.)\s.*$/, '$1')) : '';
}

/** A share as a whole percentage. @param {number | string} v */
const percent = (v) => (typeof v === 'number' ? Math.round(100 * v) + '%' : '–');

/** Tokens in millions. @param {number | string} v */
const millions = (v) => (typeof v === 'number' ? (v / 1e6).toFixed(1) + 'M' : v === NOT_AVERAGED ? v : '–');

/** A sprint's tokens, or that they were recorded and cannot be averaged, which is not "nothing recorded". @param {any} tokens */
const averaged = (tokens) => (typeof tokens.value !== 'number' && tokens.recorded_but_left_out.length ? NOT_AVERAGED : tokens.value);

/** One bar for each value, '·' where there is no figure. @param {(number | string)[]} values @param {number} top */
export const bars = (values, top) => values.map((v) => (typeof v === 'number'
  ? BARS[Math.min(7, Math.max(0, Math.round(7 * v / (top || 1))))] : '·')).join('');

/**
 * The word for "on time". Merged is not finished: an Issue stays open for its proof, so what is merged only tells
 * "at risk" from "behind".
 * @param {{ open: number, total: number, closed: number, merged: number, start: number, due: number | null, now: number }} s
 */
export function onTime({ open, total, closed, merged, start, due, now }) {
  const word = (/** @type {string} */ name, /** @type {string} */ why) => ({ word: name, why });
  if (!open) return word('Finished', 'no item is open');
  if (due === null) return word('Not known', 'the sprint has no due date');
  if (!total) return word('Not known', 'no item has an estimate');
  if (now >= due) return word('Overdue', 'the due day has come, and items are open');
  if (now - start < DAY) return word('Too early to say', 'less than one day has passed');
  const passed = (now - start) / (due - start);
  const gone = percent(passed) + ' of the time has passed';
  const done = percent(closed / total) + ' of the points are closed';
  if (closed / total >= passed) return word('On track', done + ', and ' + gone);
  if ((closed + merged) / total >= passed) {
    return word('At risk', 'only ' + done + ', and ' + gone + '. It is on time only if the merged items pass their proof');
  }
  return word('Behind', done + ', ' + percent((closed + merged) / total) + ' with the merged ones, and ' + gone);
}

/** Why a merged item is still open: what its record says after the merge. @param {string} text */
const afterMerge = (text) => text.split(';').at(-1)?.trim() ?? '';

/** A table whose first column is text and whose others are figures. @param {string[]} head @param {(string | number)[][]} rows */
const table = (head, rows) => [head, ['---', ...head.slice(1).map(() => '---:')], ...rows].map((r) => '| ' + r.join(' | ') + ' |');

/** A count with its noun. @param {number} n @param {string} noun */
const some = (n, noun) => n + ' ' + noun + (n === 1 ? '' : 's');

/**
 * The worklog events of an Issue, in the order they were posted. The time written inside one is typed by hand, and
 * can be wrong.
 * @param {Comment[]} thread
 */
const eventsOf = (thread) => thread.flatMap((c) => worklogEvents([c]).map((event) => ({ event, at: c.createdAt })));

/** The newest trusted gate verdict of a pull request. @param {Comment[]} thread */
function verdict(thread) {
  const newest = thread.findLast((c) => trusted(c) && String(c.body).startsWith(GATE_ENVELOPE));
  return newest ? { at: newest.createdAt, literal: gateLiteral(newest.body.split('\n').slice(0, 3).map((/** @type {string} */ l) => l.replace(/\r$/, ''))) } : null;
}

/**
 * Where one open item is, and since when.
 * @param {{ labels: string[], pulls: Record<string, any>[], thread: (n: number) => Comment[], number: number, blockedSince: () => string | null }} item
 * @returns {{ state: State, since: string | null }}
 */
export function whereItIs({ labels, pulls, thread, number, blockedSince }) {
  if (labels.includes('blocked')) return { state: 'blocked', since: blockedSince() };
  const open = pulls.filter((p) => p.state === 'open' && !p.draft);
  const verdicts = open.map((p) => verdict(thread(p.number))).filter((v) => v !== null);
  const held = verdicts.find((v) => v.literal === HELD);
  const events = eventsOf(thread(number));
  const last = events.at(-1);
  if (held) return { state: 'owner', since: held.at };
  // The worklog's own field for who acts next.
  if (last?.event.handoff?.to === 'owner') return { state: 'owner', since: last.at };
  const back = verdicts.find((v) => v.literal === SENT_BACK);
  if (back) return { state: 'back', since: back.at };
  if (open.length) return { state: 'review', since: open.map((p) => p.created_at).sort(byCodeUnit)[0] };
  const merged = pulls.map((p) => p.merged_at).filter(Boolean).sort(byCodeUnit).at(-1);
  // A description closed again after the last merge means a part that has not begun.
  const reopened = merged && events.some((e) => e.event.stage === 'intake' && Date.parse(e.at) > Date.parse(merged));
  return merged && !reopened ? { state: 'merged', since: merged } : { state: 'idle', since: null };
}

/** One answer for each call, so that a listing which two readers need is read once. @param {Runner} run @returns {Runner} */
function remembered(run) {
  /** @type {Map<string, ReturnType<Runner>>} */
  const seen = new Map();
  return (tool, args) => {
    const key = JSON.stringify([tool, args]);
    const held = seen.get(key) ?? run(tool, args);
    seen.set(key, held);
    return held;
  };
}

/**
 * The page. Every call is a read.
 * @param {ReturnType<typeof parseArgs>} o @param {Runner} direct @param {Date} now
 */
export function page(o, direct, now) {
  const run = remembered(direct);
  const figures = /** @type {any} */ (iterations(o, run, now));
  const base = 'repos/' + o.repo;
  const site = 'https://github.com/' + o.repo;
  // The same fields as the reader's, so these four listings cost no call.
  const issues = pages(run, base + '/issues', ['state=all', 'sort=created', 'direction=asc']).filter((i) => !i.pull_request);
  const closedPulls = pages(run, base + '/pulls', ['state=closed', 'sort=created', 'direction=asc']);
  const milestones = pages(run, base + '/milestones', ['state=all']);
  const pulls = [...closedPulls, ...pages(run, base + '/pulls', ['state=open', 'sort=created', 'direction=asc'])]
    .filter((p) => p.base.ref === o.sliceBranch)
    .map((p) => ({ ...p, refs: referencedIssues(p.body, p.number) }));

  /** @type {Map<number, Comment[]>} */
  const threads = new Map();
  for (const c of pages(run, base + '/issues/comments', ['sort=created', 'direction=asc'])) {
    const n = Number(String(c.issue_url).split('/').pop());
    threads.set(n, [...(threads.get(n) ?? []), { body: c.body, createdAt: c.created_at, authorAssociation: c.author_association }]);
  }
  const thread = (/** @type {number} */ n) => threads.get(n) ?? [];

  const names = (/** @type {any} */ i) => /** @type {string[]} */ (i.labels.map((/** @type {any} */ l) => l.name));
  const open = milestones.filter((m) => m.state === 'open').sort((a, b) => a.number - b.number);
  const eligible = (/** @type {any} */ i) => i.state === 'open' && names(i).includes('ready') && names(i).some((l) => l === 'loop' || l === 'product');
  const sprint = open.find((m) => issues.some((i) => i.milestone?.number === m.number && eligible(i))) ?? open.find((m) => SPRINT.test(m.title));

  const link = (/** @type {number[]} */ numbers) => numbers.map((n) => '[' + n + '](' + site + '/pull/' + n + ')').join(', ');
  const clock = (/** @type {number | string | Date} */ at, /** @type {Intl.DateTimeFormatOptions} */ shape) =>
    new Intl.DateTimeFormat('en-GB', { timeZone: o.timeZone, ...shape }).format(new Date(at));
  const day = (/** @type {number | string} */ at) => clock(at, { day: 'numeric', month: 'short' });

  const out = [
    '> This page is written by a workflow at each merge: do not type, label or close this Issue, and do not write in its text. '
      + 'Updated ' + clock(now, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) + ' (' + o.timeZone + '). '
      + 'If a merge is newer than that, [the runs](' + site + '/actions/workflows/sprint-dashboard.yml) say why.',
    '',
  ];
  if (sprint) out.push(...health());
  else out.push('## No sprint is open', '', 'The last ones are below.', '');
  out.push(...trend());
  return out.join('\n') + '\n';

  function health() {
    const held = issues.filter((i) => i.milestone?.number === sprint?.number
      && (i.state === 'open' || (i.state_reason ?? 'completed') === 'completed'));
    const points = (/** @type {any} */ i) => Number(names(i).map((l) => ESTIMATE.exec(l)).find(Boolean)?.[1] ?? 0);
    const sum = (/** @type {any[]} */ list) => list.reduce((a, i) => a + points(i), 0);
    const items = held.filter((i) => i.state === 'open').map((i) => {
      const blockedSince = () => pages(run, base + '/issues/' + i.number + '/timeline')
        .findLast((e) => e.event === 'labeled' && e.label?.name === 'blocked')?.created_at ?? null;
      const where = whereItIs({ labels: names(i), pulls: pulls.filter((p) => p.refs.includes(i.number)), thread, number: i.number, blockedSince });
      return { i, ...where, last: eventsOf(thread(i.number)).at(-1)?.event.handoff?.state };
    });
    const closed = held.filter((i) => i.state === 'closed');
    const merged = items.filter((x) => x.state === 'merged').map((x) => x.i);
    const total = sum(held);
    const due = sprint?.due_on ? Math.floor(Date.parse(sprint.due_on) / DAY) * DAY : null;
    const answer = onTime({ open: items.length, total, closed: sum(closed), merged: sum(merged),
      start: Date.parse(sprint?.created_at), due, now: now.getTime() });
    const unsized = items.filter((x) => !points(x.i)).map((x) => '#' + x.i.number);

    const at = (/** @type {State[]} */ states) => items.filter((x) => states.includes(x.state));
    const row = (/** @type {string} */ name, /** @type {any[]} */ list) => '| ' + name + ' | ' + list.length + ' | ' + sum(list) + ' |';
    const moving = at(['review', 'back']);
    const yours = at(['owner']);
    const stopped = at(['blocked']);

    const record = (/** @type {typeof items[number]} */ x) => {
      if (typeof x.last !== 'string') return x.state === 'blocked' ? 'No reason recorded.' : '';
      return 'Last record: ' + inert(x.state === 'merged' ? afterMerge(x.last) : x.last);
    };
    const line = (/** @type {typeof items[number]} */ x) => '- ' + (opening(x.i.body) || inert(x.i.title))
      + ' ([#' + x.i.number + '](' + site + '/issues/' + x.i.number + '))'
      + (x.since || record(x) ? '<br>' + [x.since ? 'Since ' + day(x.since) + '.' : '', record(x)].filter(Boolean).join(' ') : '');
    const group = (/** @type {string} */ title, /** @type {typeof items} */ list) =>
      (list.length ? ['### ' + title + ' (' + list.length + ')', '', ...list.map(line), ''] : []);
    const waits = stopped.length + yours.length + at(['back']).length;

    // The end of the time, in the page's time zone: the due day starts in UTC, which can be the evening before.
    const end = due === null ? '' : clock(due, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    let left = '';
    if (due !== null) left = now.getTime() >= due ? ' The time ended on ' + end + '.' : ' ' + some(Math.ceil((due - now.getTime()) / DAY), 'day') + ' left, until ' + end + '.';
    return [
      '# ' + inert(sprint?.title),
      '',
      '## Will it finish on time?',
      '',
      '**' + answer.word + '**: ' + answer.why + '.' + left,
      '',
      '| Items | How many | Points |', '|---|---:|---:|',
      row('Closed', closed), row('Merged, waiting for its proof', merged), row('In review, or sent back', moving.map((x) => x.i)),
      row('Waiting for the owner', yours.map((x) => x.i)), row('Blocked', stopped.map((x) => x.i)), row('Not started', at(['idle']).map((x) => x.i)),
      '',
      'The word compares the points closed with the time that has passed, as if work moved at an even pace.'
        + (unsized.length ? ' Left out of the points, with no estimate: ' + unsized.join(', ') + '.' : ''),
      '',
      '## What is stopped, and why?',
      '',
      waits ? some(waits, 'item') + ' stopped, listed first.' : 'No item is marked as blocked, as sent back or as waiting for the owner.',
      'A record further down may still name an act of the owner: the page shows it, and cannot count it.',
      '',
      ...group('Waiting for the owner', yours),
      ...group('Blocked', stopped),
      ...group('Sent back by the reviewer', at(['back'])),
      '## Where are the other items?',
      '',
      ...group('In review', at(['review'])),
      ...group('Merged, waiting for its proof', at(['merged'])),
      ...group('Not started', at(['idle'])),
      ...process(),
    ];
  }

  function process() {
    const s = (figures.sprints ?? []).find((/** @type {any} */ x) => x.number === sprint?.number);
    const head = ['## Is the process followed?', ''];
    if (!s?.pulls.count) return [...head, 'No pull request was merged in this sprint yet.', ''];
    const used = s.usage.issues_with_measured_usage;
    const tokens = s.usage.per_issue.tokens_input;
    return [
      ...head,
      'Over ' + some(s.pulls.count, 'pull request') + ' merged in this sprint:',
      '',
      '| Rule | Followed | Not followed in |', '|---|---:|---|',
      ...s.rules.map((/** @type {any} */ r) => '| ' + (RULES[/** @type {keyof typeof RULES} */ (r.id)] ?? r.id) + ' | ' + r.followed + ' of ' + r.readable + ' | '
        + (link(r.departed_numbers) || '–') + ' |'),
      '',
      '**Usage:** ' + used.count + ' of ' + some(used.of, 'Issue') + ' with a pull request merged in this sprint have figures. '
        + (typeof tokens.value === 'number' ? 'On average, ' + millions(tokens.value) + ' tokens read for each of the ' + tokens.issues + ' that can be averaged, with all that the Issue used, also before this sprint' : 'Tokens ' + (averaged(tokens) === NOT_AVERAGED ? 'recorded, but they cannot be averaged' : NOT_RECORDED))
        + '. The share of the weekly allowance is ' + NOT_RECORDED + ' on GitHub.',
      '',
    ];
  }

  function trend() {
    const shown = (figures.sprints ?? []).slice(-SHOWN);
    if (!shown.length) return [];
    const rule = (/** @type {string} */ id) => shown.map((/** @type {any} */ s) => s.rules.find((/** @type {any} */ r) => r.id === id).share);
    const tokens = shown.map((/** @type {any} */ s) => averaged(s.usage.per_issue.tokens_input));
    const metrics = [
      ...Object.entries(RULES).map(([id, name]) => ({ name, values: rule(id), top: 1, show: percent })),
      { name: 'The Issue has usage figures', values: shown.map((/** @type {any} */ s) => s.usage.issues_with_measured_usage.share), top: 1, show: percent },
      { name: 'Tokens read for each Issue', values: tokens, top: Math.max(0, ...tokens.filter((/** @type {unknown} */ v) => typeof v === 'number')), show: millions },
    ];
    const number = (/** @type {any} */ s) => (SPRINT.exec(s.title)?.[1] ?? s.number) + (s.partial ? '*' : '');
    return [
      '## From sprint to sprint',
      '',
      'One bar for each sprint, the oldest first; `·` is a sprint with no figure to show, and – is ' + NOT_RECORDED + '. A sprint with * is in progress.',
      '',
      // The last two beside the bars fit a phone; the table with every sprint is read by scrolling it sideways.
      ...table(['', 'Trend', ...shown.slice(-2).map(number)], metrics.map((m) => [m.name, bars(m.values, m.top), ...m.values.slice(-2).map(m.show)])),
      '',
      '### Every number',
      '',
      ...table(['', ...shown.map(number)], [['Pull requests merged', ...shown.map((/** @type {any} */ s) => s.pulls.count)],
        ...metrics.map((m) => [m.name, ...m.values.map(m.show)])]),
      '',
      '**The usage count changed on 1 January 2027.** It was for each pull request, so a second one on the same Issue looked like a saving. It is now for each Issue, '
        + 'and every earlier sprint was counted again the same way. An Issue worked in two sprints counts once, in the sprint of its last merge, so the figure of a closed sprint changes when one of its Issues gets a new merge. '
        + '"' + NOT_AVERAGED + '": usage was recorded, and cannot be given to one Issue, because the same session worked on several.',
      '',
      'A rule is judged in every sprint, also in one older than the rule. A better figure after a change does not show that the change caused it. '
        + 'How each figure is read, and what it leaves out: [the follow-up figures](' + site + '/blob/' + o.sliceBranch + '/docs/effectiveness/README.md).',
    ];
  }
}

export const USAGE = [
  'usage: node .github/scripts/sprint-dashboard.js --repo=OWNER/REPO [--slice-branch=BRANCH] [--time-zone=IANA]',
  '',
  'Prints the sprint\'s page as Markdown. Read-only: it runs gh api with -X GET and writes nothing.',
  'Exit codes: 0 printed; 1 a listing reached its limit (nothing printed); 2 a usage error, or a read failed.',
].join('\n');

/**
 * @param {string[]} argv @param {Record<string, string | undefined>} env
 * @param {{ run?: Runner, now?: Date, write?: (s: string) => void, error?: (s: string) => void }} [io]
 * @returns {number}
 */
export function main(argv, env, io = {}) {
  return cli(argv, 'sprint-dashboard', USAGE, io, () => {
    const zone = argv.find((a) => a.startsWith('--time-zone='));
    // The reader's form by iteration takes no time zone; one day's form checks it, and nothing is read by day here.
    const checked = parseArgs(['--since=2000-01-01', '--until=2000-01-01', ...argv]);
    const o = { ...parseArgs(['--by-iteration', ...argv.filter((a) => a !== zone)]), timeZone: checked.timeZone };
    return page(o, io.run || toolRunner(process.cwd(), env, process.platform), io.now || new Date());
  });
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  process.exitCode = main(process.argv.slice(2), process.env);
}
