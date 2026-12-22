// changelog-review (#758, ADR-0075; PRD decision 46): keeps mhw in step with Claude Code's changelog.
// Once a week .github/workflows/changelog-review.yml runs this script. It reads the last version reviewed
// from .github/changelog-review.json, fetches the public changelog, selects the entries of newer versions
// that name a configuration element, and opens ONE Issue listing them, or adds the missing ones to the open
// Issue. With no newer relevant entry it writes nothing, says so and exits 0.
//
// How a verdict a person wrote is never lost: this script never edits an Issue or a comment. New entries
// arrive as new comments. A hidden line in each part records the ids of the entries it lists, so the next run
// knows what is already there, and a run that failed half way is completed by the next one.
//
// The changelog is untrusted text. Each entry becomes one line inside a code span whose fence is longer than
// any run of backticks in it, so a mention, an Issue reference, a closing keyword, a link or HTML in it stays
// text; comment openers are broken as well, and markers are read only as whole lines of parts the workflow's
// own bot wrote. Bodies go to gh as JSON on stdin; nothing from the changelog reaches a shell or the log.
//
// What it does not see: an entry that names no element by the patterns below (each version listed says how
// many were left out), and a change upstream makes to a version at or before the recorded one.
//
// Usage: node .github/scripts/changelog-review.js [--dry-run [--reviewed=X.Y.Z]] [--changelog=FILE] [--record=FILE]
//   --dry-run prints the parts a new Issue would have and calls GitHub for nothing.
// Environment: GH_TOKEN and GITHUB_REPOSITORY, unless --dry-run.
// Exit 0 done, 1 nothing written or an incomplete write (the message says which), 2 usage. node: modules and
// src/lib/onpath.js only.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { onPath } from '../../src/lib/onpath.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const RECORD = path.join(ROOT, '.github', 'changelog-review.json');
export const SOURCE = 'https://raw.githubusercontent.com/anthropics/claude-code/main/CHANGELOG.md';
const PAGE = 'https://github.com/anthropics/claude-code/blob/main/CHANGELOG.md';
export const MARKER = '<!-- mhw:changelog-review -->';
export const PART_MARKER = '<!-- mhw:changelog-review:part -->';
export const BOT = 'github-actions[bot]';
// GitHub refuses a body over 65,536 characters. A part stops at 40,000 bytes, so the rest is left for the
// verdicts and reasons people write into it.
export const HARD_LIMIT = 65536;
export const PART_LIMIT = 40000;
const ENTRY_LIMIT = 4000;
// GitHub's Markdown parser stops matching a code span whose fence is over 80 backticks, which would leave the text live.
const RUN_LIMIT = 10;
const MAX_DOWNLOAD = 32 * 1024 * 1024;
const PER_PAGE = 100;

/** @typedef {{ version: string, entries: string[] }} Release */
/** @typedef {{ id: string, text: string, elements: string[] }} Entry */
/** @typedef {{ version: string, total: number, entries: Entry[], partial?: boolean }} Section */
/** @typedef {{ number: number, body: string | null, pull_request?: unknown, user: { login: string, type: string } | null }} Issue */
/** @typedef {{ body: string | null, user: { login: string, type: string } | null }} Comment */
/** @typedef {{ openIssues: () => Issue[], comments: (n: number) => Comment[], createIssue: (title: string, body: string) => number, addComment: (n: number, body: string) => void }} GitHub */

const VERSION = /^(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/;

/** @param {string} a @param {string} b */
export function compareVersions(a, b) {
  const [x, y] = [a, b].map((v) => v.split('.').map(Number));
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i];
  return 0;
}

/** @param {string} text the record file @returns {string} the last version reviewed */
export function readRecord(text) {
  const reviewed = JSON.parse(text)?.reviewed;
  if (typeof reviewed !== 'string' || !VERSION.test(reviewed)) throw new Error('the record has no `reviewed` version of the form X.Y.Z');
  return reviewed;
}

/**
 * Add one line of text to a version's entries. A wrapped or nested line belongs to the entry above it; any
 * other text is an entry of its own.
 * @param {string[]} entries @param {string} line @param {boolean} open whether the line above is text too
 */
function addLine(entries, line, open) {
  const above = entries.length - 1;
  if (/^[-*+]\s/.test(line)) entries.push(line.slice(1).trimStart());
  else if (above >= 0 && (open || /^\s/.test(line))) entries[above] += ' ' + line.trim();
  else entries.push(line);
}

/**
 * The changelog as versions and entries. Any level-2 heading that is not a version, a version listed twice, or
 * a file without versions or entries is refused: a changed format must stop the job, not empty it.
 * @param {string} text @returns {Release[]}
 */
export function parseChangelog(text) {
  /** @type {Map<string, string[]>} */
  const versions = new Map();
  /** @type {string[] | undefined} the entries of the version being read; none before the first heading */
  let entries;
  let open = false;
  for (const [i, line] of text.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/).entries()) {
    if (/^##(?!#)/.test(line)) {
      const version = line.slice(2).trim();
      if (!VERSION.test(version)) throw new Error('line ' + (i + 1) + ' of the changelog is a heading that is not a version');
      if (versions.has(version)) throw new Error('the changelog lists ' + version + ' twice');
      entries = [];
      versions.set(version, entries);
      open = false;
    } else {
      const filled = line.trim() !== '';
      if (entries && filled) addLine(entries, line, open);
      open = filled;
    }
  }
  const out = [...versions].map(([version, listed]) => ({ version, entries: listed }));
  if (!out.length) throw new Error('the changelog has no version heading');
  if (!out.some((r) => r.entries.length)) throw new Error('the changelog has no entries');
  return out;
}

/** @type {Array<[string, RegExp[]]>} an entry names the element when any of its patterns matches */
const ELEMENTS = [
  ['skill', [/\bskills?\b/i]],
  ['slash command', [/\bslash[- ]commands?\b/i, /\bcustom commands?\b/i, /\.claude\/commands/i]],
  ['agent', [/\b(?:sub-?)?agents?\b(?!\.md)/i]],
  ['hook', [/\bhooks?\b/i, /\b(?:Pre|Post)ToolUse/i, /\bUserPromptSubmit\b/i, /\bSession(?:Start|End)\b/i]],
  ['settings', [/\bsettings?\b/i, /`(?:sandbox|env)\.\w/i]],
  ['permission', [/\bpermissions?\b/i, /\b(?:allow|deny|ask) rules?\b/i, /\bpermissionMode\b/i]],
  ['plugin', [/\bplugins?\b/i, /\bmarketplaces?\b/i]],
  ['MCP', [/\bMCP\b/i, /\bmcp__/i, /\bmcpServers\b/i]],
  ['CLAUDE.md', [/\bCLAUDE(?:\.local)?\.md\b/i, /\bAGENTS\.md\b/i, /\.claude\/rules/i]],
  ['memory', [/\bmemory\b/i, /\bmemories\b/i]],
  ['auto mode', [/\bauto[- ]?mode\b/i]],
  ['model alias', [/\balias(?:es)?\b/i, /`(?:opus|sonnet|haiku|opusplan)(?:\[1m\])?`/i, /\bdefault (?:opus|sonnet|haiku)\b/i,
    /\bdefault\b[^.]{0,40}\bmodel\b/i, /\bANTHROPIC_DEFAULT_[A-Z]+_MODEL\b/i]],
];
// The computer's memory, not the configuration element.
const RAM = [
  /\b(?:out[- ]of|low|in|shared|system|resident)[- ]memory\b/gi,
  /\bmemory (?:leak\w*|usage|use|growth|grow\w*|grew|pressure|spikes?|footprint)\b/gi,
  /\bmemory (?:allocations?|consumption|blowup|retention|limits?|cgroup)\b/gi,
];

/** The configuration elements an entry names. @param {string} text @returns {string[]} */
export function elementsIn(text) {
  const withoutRam = RAM.reduce((t, re) => t.replace(re, ' '), text);
  return ELEMENTS.filter(([name, patterns]) => patterns.some((re) => re.test(name === 'memory' ? withoutRam : text))).map(([name]) => name);
}

/** @param {string} version @param {string} text @param {number} nth */
const entryId = (version, text, nth) => crypto.createHash('sha256').update([version, text, nth].join('\0')).digest('hex').slice(0, 12);

/**
 * The relevant entries of every version newer than the recorded one, oldest version first.
 * @param {Release[]} releases @param {string} reviewed @returns {Section[]}
 */
export function select(releases, reviewed) {
  if (!releases.some((r) => r.version === reviewed)) {
    throw new Error('the changelog does not list the recorded version ' + reviewed + ', so what is newer cannot be told');
  }
  return releases.filter((r) => compareVersions(r.version, reviewed) > 0)
    .sort((a, b) => compareVersions(a.version, b.version))
    .map((r) => {
      /** @type {Map<string, number>} */
      const times = new Map();
      const entries = r.entries.map((text) => {
        const nth = times.get(text) ?? 0;
        times.set(text, nth + 1);
        return { id: entryId(r.version, text, nth), text, elements: elementsIn(text) };
      }).filter((e) => e.elements.length);
      return { version: r.version, total: r.entries.length, entries };
    })
    .filter((s) => s.entries.length);
}

/** Untrusted text as one inert line of Markdown. @param {string} raw */
export function inert(raw) {
  let text = raw
    .replace(/[\u0000-\u001F\u007F-\u009F\u2028\u2029]+/g, ' ')
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g, '')
    .replaceAll('<!--', '<! --')
    .replace(/`+/g, (run) => (run.length > RUN_LIMIT ? '`[a run of ' + run.length + ' backticks]`' : run))
    .replace(/\s+/g, ' ')
    .trim();
  if (text.length > ENTRY_LIMIT) {
    text = text.slice(0, ENTRY_LIMIT) + ' [cut here: ' + (text.length - ENTRY_LIMIT) + ' more characters in the changelog]';
  }
  const longest = Math.max(0, ...(text.match(/`+/g) ?? []).map((run) => run.length));
  const fence = '`'.repeat(longest + 1);
  return fence + ' ' + text + ' ' + fence;
}

/** @param {Entry} e */
const entryLines = (e) => '- [ ] ' + inert(e.text) + '\n  - names: ' + e.elements.join(', ') + '. **Verdict and reason:** \n';
/** @param {string} version @param {string[]} ids */
const idLine = (version, ids) => '<!-- entries ' + version + ': ' + ids.join(' ') + ' -->\n';
const ID_LINE = /^<!-- entries \d+\.\d+\.\d+: ([0-9a-f ]+) -->$/;
/** @param {string} s */
const bytes = (s) => Buffer.byteLength(s, 'utf8');
/** @param {string | null} body */
const linesOf = (body) => (body ?? '').split(/\r?\n/);

/** @param {string} reviewed */
const introduction = (reviewed) => MARKER + '\n'
  + 'The changelog entries below are from Claude Code versions after **' + reviewed + '** and mention a configuration element. '
  + 'They are picked by words, so some may not concern one. The source is the [public changelog](' + PAGE + ').\n\n'
  + 'Close each entry: write one verdict and its reason after it, then tick the box.\n\n'
  + '- *adopt*: mhw should use it. Name the Issue that will do it.\n'
  + '- *migrate*: something mhw already has must change. Name the Issue.\n'
  + '- *nothing to do*: say why.\n\n'
  + 'Newer entries arrive as comments on this Issue. The job never edits what is already here. '
  + 'Once every entry is closed, here and in the comments, move `reviewed` in `.github/changelog-review.json` to the newest '
  + 'version listed, by pull request, and close this Issue after that merges. Closing it earlier makes the next run open a new one.\n';

/**
 * How many entries, from the first, fit in `room` bytes with their opening and id line.
 * @param {string} version @param {Entry[]} entries @param {string} opening @param {number} room
 */
function fitting(version, entries, opening, room) {
  let used = bytes(opening);
  let n = 0;
  for (const e of entries) {
    used += bytes(entryLines(e));
    if (used + bytes(idLine(version, entries.slice(0, n + 1).map((x) => x.id))) > room) break;
    n++;
  }
  return n;
}

/**
 * The sections split into bodies of at most `limit` bytes. No entry is left out: what does not fit starts the
 * next part, with its own id line.
 * @param {Section[]} sections @param {string} first the opening of part 1 @param {number} [limit]
 */
export function paginate(sections, first, limit = PART_LIMIT) {
  /** @type {string[]} */
  const parts = [];
  let body = first;
  let filled = false;
  for (const s of sections) {
    const heading = '\n### ' + s.version;
    let opening = heading + '\n\n' + (s.partial ? 'Entries not listed here before: ' + s.entries.length + '.'
      : s.entries.length + ' of its ' + s.total + ' entries name a configuration element; the others are not listed.') + '\n\n';
    let rest = s.entries;
    while (rest.length) {
      // An empty part takes at least one entry, whatever its size.
      const n = fitting(s.version, rest, opening, limit - bytes(body)) || (filled ? 0 : 1);
      if (n) {
        body += opening + rest.slice(0, n).map(entryLines).join('') + idLine(s.version, rest.slice(0, n).map((e) => e.id));
        opening = heading + ' (continued)\n\n';
        rest = rest.slice(n);
        filled = true;
      }
      if (rest.length) {
        parts.push(body);
        body = PART_MARKER + '\n';
        filled = false;
      }
    }
  }
  if (filled) parts.push(body);
  for (const p of parts) if (p.length >= HARD_LIMIT) throw new Error('a part is over GitHub\'s body limit');
  return parts;
}

/** @param {{ user: { login: string, type: string } | null }} item */
const byBot = (item) => item.user?.login === BOT && item.user.type === 'Bot';

/**
 * The one open review Issue, found by its marker line and its author: anyone can open an Issue that carries
 * the marker, and only the workflow writes as the bot.
 * @param {Issue[]} issues @returns {Issue | null}
 */
export function findIssue(issues) {
  const found = issues.filter((i) => !i.pull_request && byBot(i) && linesOf(i.body).includes(MARKER));
  if (found.length > 1) throw new Error('more than one open review Issue: ' + found.map((i) => '#' + i.number).join(', ') + '; close all but one');
  return found[0] ?? null;
}

/** The ids already listed, from what the bot wrote. @param {Array<Issue | Comment>} items */
export function listedIds(items) {
  /** @type {Set<string>} */
  const ids = new Set();
  for (const item of items) {
    if (!byBot(item)) continue;
    for (const line of linesOf(item.body)) for (const id of ID_LINE.exec(line)?.[1].split(' ') ?? []) if (id) ids.add(id);
  }
  return ids;
}

/** The sections without the entries already listed. @param {Section[]} sections @param {Set<string>} listed */
export function missing(sections, listed) {
  return sections.map((s) => {
    const entries = s.entries.filter((e) => !listed.has(e.id));
    return { ...s, entries, partial: entries.length < s.entries.length };
  }).filter((s) => s.entries.length);
}

/** @param {Section[]} sections */
const countOf = (sections) => sections.reduce((n, s) => n + s.entries.length, 0);

/**
 * Read everything, then write. Nothing is written when the changelog or the Issue cannot be read.
 * @param {{ record: string, changelog: string, github: GitHub }} input @returns {string} what was done
 */
export function review({ record, changelog, github }) {
  const reviewed = readRecord(record);
  const sections = select(parseChangelog(changelog), reviewed);
  if (!sections.length) return 'no entry newer than ' + reviewed + ' names a configuration element; no Issue written';
  const issue = findIssue(github.openIssues());
  if (!issue) {
    const [body, ...rest] = paginate(sections, introduction(reviewed));
    const number = github.createIssue('Review the Claude Code changelog after ' + reviewed, body);
    for (const part of rest) github.addComment(number, part);
    return 'opened #' + number + ' with ' + countOf(sections) + ' entries in ' + (rest.length + 1) + ' part(s)';
  }
  const fresh = missing(sections, listedIds([issue, ...github.comments(issue.number)]));
  if (!fresh.length) return '#' + issue.number + ' already lists every newer entry; nothing written';
  const parts = paginate(fresh, PART_MARKER + '\n');
  for (const part of parts) github.addComment(issue.number, part);
  return 'added ' + countOf(fresh) + ' entries to #' + issue.number + ' in ' + parts.length + ' comment(s)';
}

/** @param {typeof fetch} [get] @returns {Promise<string>} */
export async function download(get = fetch) {
  const r = await get(SOURCE, { redirect: 'error', signal: AbortSignal.timeout(60000) });
  if (r.status !== 200) throw new Error('the changelog answered HTTP ' + r.status);
  const raw = await r.arrayBuffer();
  if (raw.byteLength > MAX_DOWNLOAD) throw new Error('the changelog is over ' + MAX_DOWNLOAD + ' bytes');
  return new TextDecoder('utf-8', { fatal: true }).decode(raw);
}

/**
 * GitHub's REST API through gh, one token, bodies as JSON on stdin, no shell.
 * @param {string} repo @param {(args: string[], input?: string) => string} call @returns {GitHub}
 */
export function githubApi(repo, call) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) throw new Error('GITHUB_REPOSITORY is not OWNER/REPO');
  const issues = 'repos/' + repo + '/issues';
  /** @param {string} route @returns {any[]} */
  const all = (route) => {
    const out = [];
    for (let page = 1; ; page++) {
      const items = JSON.parse(call(['api', route + (route.includes('?') ? '&' : '?') + 'per_page=' + PER_PAGE + '&page=' + page]));
      if (!Array.isArray(items)) throw new Error('GitHub did not answer with a list');
      out.push(...items);
      if (items.length < PER_PAGE) return out;
    }
  };
  /** @param {string} route @param {object} body */
  const post = (route, body) => JSON.parse(call(['api', route, '--method', 'POST', '--input', '-'], JSON.stringify(body)));
  return {
    openIssues: () => all(issues + '?state=open'),
    comments: (n) => all(issues + '/' + n + '/comments'),
    createIssue: (title, body) => {
      const n = post(issues, { title, body }).number;
      if (!Number.isInteger(n)) throw new Error('GitHub did not return the new Issue\'s number');
      return n;
    },
    addComment: (n, body) => void post(issues + '/' + n + '/comments', { body }),
  };
}

/** @param {string[]} args @param {string} [input] */
export function gh(args, input) {
  const exe = onPath('gh', process.env);
  if (!exe) throw new Error('gh is not on PATH');
  const p = spawnSync(exe, args, { encoding: 'utf8', input: input ?? '', shell: false, maxBuffer: 64 * 1024 * 1024, timeout: 60000 });
  if (p.status !== 0) throw new Error('gh ' + args.slice(0, 2).join(' ') + ' failed: ' + (p.stderr || p.error?.message || 'no message').trim().split('\n')[0]);
  return p.stdout;
}

/** @param {string[]} argv */
export async function main(argv) {
  /** @type {Record<string, string>} */
  const opt = {};
  for (const a of argv) {
    const m = /^--(dry-run|changelog|record|reviewed)(?:=(.+))?$/s.exec(a);
    if (!m || (m[1] === 'dry-run') !== (m[2] === undefined)) {
      process.stderr.write('usage: changelog-review.js [--dry-run [--reviewed=X.Y.Z]] [--changelog=FILE] [--record=FILE]\n');
      return 2;
    }
    opt[m[1]] = m[2] ?? 'yes';
  }
  if (opt.reviewed && !opt['dry-run']) {
    process.stderr.write('changelog-review: --reviewed is for --dry-run only; the recorded version moves by pull request\n');
    return 2;
  }
  try {
    const record = opt.reviewed ? JSON.stringify({ reviewed: opt.reviewed }) : fs.readFileSync(opt.record ?? RECORD, 'utf8');
    const changelog = opt.changelog ? fs.readFileSync(opt.changelog, 'utf8') : await download();
    /** @type {string[]} */
    const printed = [];
    /** @type {GitHub} */
    const dry = {
      openIssues: () => [],
      comments: () => [],
      createIssue: (title, body) => { printed.push('Title: ' + title + '\n\n' + body); return 0; },
      addComment: (_, body) => { printed.push('\n===== next comment =====\n\n' + body); },
    };
    const github = opt['dry-run'] ? dry : githubApi(process.env.GITHUB_REPOSITORY ?? '', gh);
    const done = review({ record, changelog, github });
    process.stdout.write(printed.join('') + 'changelog-review: ' + (opt['dry-run'] ? 'dry run: ' : '') + done + '\n');
    return 0;
  } catch (e) {
    process.stderr.write('::error::changelog-review: ' + /** @type {Error} */ (e).message.replace(/\s+/g, ' ') + '\n');
    return 1;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
