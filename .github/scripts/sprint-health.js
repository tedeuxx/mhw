// What the sprint's page (sprint-dashboard.js) and its GitHub Project (sprint-project.js) decide alike (#913): the
// sprint in progress, the word for "on time", where an item is, and what of the tracker is read for it. Read-only.
import {
  GATE_ENVELOPE, GATE_LITERALS, byCodeUnit, gateLiteral, pages, referencedIssues, trusted, worklogEvents,
} from '../../method/scripts/effectiveness-report.js';
import { parseArgs } from '../../method/scripts/follow-up-report.js';

/** @typedef {import('../../src/lib/gh.js').ToolRunner} Runner */
/** @typedef {{ body: any, createdAt: string, authorAssociation: any }} Comment */

export const DAY = 86400000;
export const SPRINT = /sprint-(\d+)$/;
const ESTIMATE = /^sp:(\d+)$/;
/** The two verdicts told apart, taken from the program that the merge contract names, not written again. */
const [, HELD, , SENT_BACK] = GATE_LITERALS;
const TEXT_LIMIT = 220;

/** Where an open item can be. @typedef {'blocked' | 'owner' | 'back' | 'review' | 'merged' | 'idle'} State */

/** Free text as one short piece of a line. @param {string} raw @param {number} [limit] */
export function plain(raw, limit = TEXT_LIMIT) {
  const text = raw.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\s]+/gu, ' ').trim();
  return text.length > limit ? text.slice(0, Math.max(text.lastIndexOf(' ', limit), 1)) + '…' : text;
}

/** Free text as one short inert piece of Markdown. @param {string} raw @param {number} [limit] */
export function inert(raw, limit = TEXT_LIMIT) {
  // A mention, a reference and a bare address work without any markup: a word joiner, which has no width, stops each.
  return plain(raw, limit).replace(/[@#]/g, '$&\u2060').replaceAll('://', ':\u2060//').replace(/\b(www|gh)(?=[.-])/gi, '$1\u2060')
    .replace(/[\\`*_{}[\]<>()|~!&]/g, (c) => '&#' + c.codePointAt(0) + ';');
}

/** What an Issue changes: the first sentence of its text, which the intake writes in plain words. @param {string | null} body */
export function sentence(body) {
  const line = (body ?? '').replace(/<!--[\s\S]*?-->/g, '').split(/\r?\n/).map((l) => l.trim()).find((l) => l && !l.startsWith('#'));
  return line ? line.replaceAll('`', '').replace(/^(.{40,}?\.)\s.*$/, '$1') : '';
}

/** The same sentence, as Markdown that is never read as such. @param {string | null} body */
export const opening = (body) => inert(sentence(body));

/** A share as a whole percentage. @param {number | string} v */
export const percent = (v) => (typeof v === 'number' ? Math.round(100 * v) + '%' : '–');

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

/**
 * The worklog events of an Issue, in the order they were posted. The time written inside one is typed by hand, and
 * can be wrong.
 * @param {Comment[]} thread
 */
export const eventsOf = (thread) => thread.flatMap((c) => worklogEvents([c]).map((event) => ({ event, at: c.createdAt })));

/** The newest trusted gate verdict of a pull request. @param {Comment[]} thread */
function verdict(thread) {
  const newest = thread.findLast((c) => trusted(c) && String(c.body).startsWith(GATE_ENVELOPE));
  return newest ? { at: newest.createdAt, literal: gateLiteral(newest.body.split('\n').slice(0, 3).map((/** @type {string} */ l) => l.replace(/\r$/, ''))) } : null;
}

/**
 * Where one open item is, and since when. An item that is not started may have work that has begun and waits for
 * nobody: `begun` then says since when. A draft pull request shows it, or a worklog event of the build that is later
 * than the newest description closed again, and so than the last merge.
 * @param {{ labels: string[], pulls: Record<string, any>[], thread: (n: number) => Comment[], number: number, blockedSince: () => string | null }} item
 * @returns {{ state: State, since: string | null, begun?: string }}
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
  const closings = events.filter((e) => e.event.stage === 'intake').map((e) => Date.parse(e.at));
  const reopened = merged && closings.some((at) => at > Date.parse(merged));
  if (merged && !reopened) return { state: 'merged', since: merged };
  const floor = Math.max(0, merged ? Date.parse(merged) : 0, ...closings);
  const [begun] = [...pulls.filter((p) => p.state === 'open' && p.draft).map((p) => p.created_at),
    ...events.filter((e) => (e.event.event_type === 'implementation_start' || e.event.stage === 'build') && Date.parse(e.at) > floor).map((e) => e.at)].sort(byCodeUnit);
  return { state: 'idle', since: null, ...(begun ? { begun } : {}) };
}

/** One answer for each call, so that a listing which two readers need is read once. @param {Runner} run @returns {Runner} */
export function remembered(run) {
  /** @type {Map<string, ReturnType<Runner>>} */
  const seen = new Map();
  return (tool, args) => {
    const key = JSON.stringify([tool, args]);
    const held = seen.get(key) ?? run(tool, args);
    seen.set(key, held);
    return held;
  };
}

/** The labels of an Issue of the listing. @param {any} i */
export const names = (i) => /** @type {string[]} */ (i.labels.map((/** @type {any} */ l) => l.name));
/** Its estimate, 0 with none. @param {any} i */
export const points = (i) => Number(names(i).map((l) => ESTIMATE.exec(l)).find(Boolean)?.[1] ?? 0);
/** Whether an Issue is open or closed as completed: any other close takes it out of the sprint. @param {any} i */
export const counts = (i) => i.state === 'open' || (i.state_reason ?? 'completed') === 'completed';

/**
 * The sprint in progress: the one of `github-milestones`.
 * @param {any[]} milestones @param {any[]} issues
 */
export function activeSprint(milestones, issues) {
  const open = milestones.filter((m) => m.state === 'open').sort((a, b) => a.number - b.number);
  const eligible = (/** @type {any} */ i) => i.state === 'open' && names(i).includes('ready') && names(i).some((l) => l === 'loop' || l === 'product');
  return open.find((m) => issues.some((i) => i.milestone?.number === m.number && eligible(i))) ?? open.find((m) => SPRINT.test(m.title));
}

/**
 * The listings of one repository. The fields are the reader's, so that through `remembered` they cost no second call.
 * @param {{ repo: string, sliceBranch: string }} o @param {Runner} run
 */
export function readSprint(o, run) {
  const base = 'repos/' + o.repo;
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

  /** Where one open Issue is. @param {any} i */
  const where = (i) => {
    const blockedSince = () => pages(run, base + '/issues/' + i.number + '/timeline')
      .findLast((e) => e.event === 'labeled' && e.label?.name === 'blocked')?.created_at ?? null;
    return whereItIs({ labels: names(i), pulls: pulls.filter((p) => p.refs.includes(i.number)), thread, number: i.number, blockedSince });
  };
  /** The last state in its worklog. @param {number} n */
  const last = (n) => eventsOf(thread(n)).at(-1)?.event.handoff?.state;
  return { issues, milestones, thread, where, last };
}

/** The command line of the page and of the Project: the reader's form by iteration, and a time zone. @param {string[]} argv */
export function zonedArgs(argv) {
  const zone = argv.find((a) => a.startsWith('--time-zone='));
  // The reader's form by iteration takes no time zone; one day's form checks it, and nothing is read by day here.
  const checked = parseArgs(['--since=2000-01-01', '--until=2000-01-01', ...argv]);
  return { ...parseArgs(['--by-iteration', ...argv.filter((a) => a !== zone)]), timeZone: checked.timeZone };
}
