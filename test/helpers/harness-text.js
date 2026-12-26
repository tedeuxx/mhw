// The deterministic checks over the text of the harness (#758, PRD decision 59, layer 1), as pure functions: each
// takes the texts and returns findings, so test/method/harness-text.test.js runs them on the tree and on planted faults.
// They read strings. A rule that is still written, and contradicted by another sentence, passes all of them.
// They read what a pull request brings, so the work grows with the length of the text and never with its square.

/** @typedef {Record<string, string>} Texts file path -> text */
/**
 * @typedef {object} Record_
 * @property {{ agent: number, skill: number, document: number }} ceilings
 * @property {Record<string, number>} over
 * @property {{ most: number, adds: number, over: Record<string, number> }} starts what an agent may start with
 * @property {Record<string, string[]>} comments file -> each whole line that opens or closes an HTML comment
 * @property {Record<string, string>} external
 * @property {{ source: string, names: string[] }} native
 * @property {Record<string, Record<string, Record<string, string>>>} protections file -> place -> id -> text
 */

/** One line, without the marks of a block quote. @param {string} s */
export const flat = (s) => s.replace(/^> ?/gm, '').split(/\s+/).filter(Boolean).join(' ');
/** The prose: fenced blocks and code spans out, because an example carries numbers and colours. A fence that never closes is prose. @param {string} s */
export function prose(s) {
  /** @type {string[]} */
  const out = [];
  /** @type {string[]} */
  let held = [];
  let mark = '';
  for (const line of s.split('\n')) {
    if (mark) {
      held.push(line);
      if (line.startsWith(mark) && /^`*$/.test(line.slice(mark.length))) { mark = ''; held = []; }
      continue;
    }
    mark = /^ *`{3,}/.exec(line)?.[0] ?? '';
    if (mark) held = [line];
    else out.push(line);
  }
  return [...out, ...held].join('\n').replace(/`[^`\n]*`/g, '');
}

/** The text without each part from one mark to the next other one, which `by` replaces. @param {string} s @param {string} open @param {string} close @param {string} by */
function without(s, open, close, by) {
  let out = '';
  let from = 0;
  for (;;) {
    const at = s.indexOf(open, from);
    const end = at < 0 ? -1 : s.indexOf(close, at + open.length);
    if (end < 0) return out + s.slice(from);
    out += s.slice(from, at) + by;
    from = end + close.length;
  }
}

const HISTORY = [/~~/, /\b20\d\d-\d\d-\d\d\b/, /\bformer(?:ly)?\b/i, /\bmeasured (?:on|20)/i, /Claude Code \d/];
const CITATION = [/(?<!PR |session, )#\d/, /\bADR-\d/, /\/(?:issues|pull)\/\d/];

/** Struck or dated text, and a record or an Issue cited. @param {Texts} texts */
export const history = (texts) => Object.entries(texts).flatMap(([file, t]) => [
  ...HISTORY.filter((re) => re.test(prose(t))).map((re) => file + ': history ' + re),
  ...CITATION.filter((re) => re.test(prose(t))).map((re) => file + ': citation ' + re),
]);

/** @type {[string, string][]} */
const KINDS = [['method/agents/', 'agent'], ['method/skills/', 'skill'], ['method/', 'document'], ['global/', 'document']];
/** @param {string} file */
const kindOf = (file) => KINDS.find(([start]) => file.startsWith(start))?.[1] ?? '';

const RAISE = 'Shorten it; or raise its number in test/method/harness-text.json in this pull request, which is the owner\'s decision and is shown';

/** Over the ceiling and not named; named and grown; named and shrunk, so the entry must follow. @param {Texts} texts @param {Record_} r */
export function sizes(texts, r) {
  const found = Object.keys(r.over).filter((f) => !(f in texts)).map((f) => f + ': named in over, and it does not exist');
  for (const [file, t] of Object.entries(texts)) {
    const kind = kindOf(file);
    if (!kind) continue;
    const size = t.length;
    const ceiling = r.ceilings[/** @type {'agent' | 'skill' | 'document'} */ (kind)];
    const named = file in r.over;
    const most = named ? r.over[file] : ceiling;
    if (size > most) found.push(file + ': ' + size + ' characters, over ' + most + '. ' + RAISE);
    else if (!named) continue;
    else if (size <= ceiling) found.push(file + ': within the ceiling now, take it out of over');
    else if (size < most) found.push(file + ': shrank, lower its entry in over to ' + size);
  }
  return found;
}

/** @param {string} s */
const bare = (s) => s.replaceAll('`', '').trim();
/** The level and the title of a line that is a heading, or null. @param {string} line */
function heading(line) {
  const m = /^(#{1,6}) /.exec(line);
  return m && { level: m[1].length, title: bare(line.slice(m[0].length)) };
}
/** @param {string} t */
const headings = (t) => t.split('\n').flatMap((l) => heading(l)?.title ?? []);

/** A title as a pointer writes it, without the punctuation of its sentence. @param {string} s */
function titleIn(s) {
  let t = bare(s);
  while (t && '.,;:'.includes(t[t.length - 1])) t = t.slice(0, -1);
  return t;
}

/** The skill or the agent that a file is, by its name, or ''. @param {string} file */
const nameOf = (file) => /^method\/(?:skills\/([^/]+)\/SKILL|agents\/([^/]+))\.md$/.exec(file)?.slice(1).find(Boolean) ?? '';

/** The skills that an agent's front matter preloads. @param {string} t */
function preloads(t) {
  const lines = t.split('\n');
  const end = lines[0] === '---' ? lines.indexOf('---', 1) : -1;
  const from = lines.indexOf('skills:') + 1;
  if (!from || from > end) return [];
  const names = [];
  for (const line of lines.slice(from, end)) {
    const item = line.trimStart();
    if (item === line || !item.startsWith('- ')) break;
    names.push(/^-\s+"?([a-z0-9-]+)/.exec(item)?.[1] ?? item);
  }
  return names;
}

/** What Claude Code lists of a skill: its name and its description. @param {string} file @param {string} t */
const listing = (file, t) => nameOf(file).length + 4 + (/^description: "(.*)"$/m.exec(t)?.[1] ?? '').length;
/** A brief without its front matter. @param {string} t */
const body = (t) => t.slice(t.startsWith('---\n') ? t.indexOf('\n---\n') + 5 : 0);

/** What each agent starts with, in characters, by its file. @param {Texts} texts @param {Record_} r */
export function starting(texts, r) {
  const files = Object.keys(texts);
  const all = files.filter((f) => kindOf(f) === 'skill' && nameOf(f)).reduce((n, f) => n + listing(f, texts[f]), 0)
    + ['global/AGENTS.md', 'overlay/principles.md', 'overlay/third-party.md'].reduce((n, f) => n + (texts[f] ?? '').length, 0) + texts['AGENTS.md'].length + r.starts.adds;
  return Object.fromEntries(files.filter((f) => kindOf(f) === 'agent').map((f) => [f,
    preloads(texts[f]).reduce((n, name) => n + body(texts['method/skills/' + name + '/SKILL.md'] ?? '').length, all + body(texts[f]).length)]));
}

/** An agent that starts with more than its ceiling, and a ceiling of an agent that is not there. @param {Texts} texts @param {Record_} r */
export const starts = (texts, r) => [
  ...Object.keys(r.starts.over).filter((f) => !(f in texts)).map((f) => f + ': named in starts, and it does not exist'),
  ...Object.entries(starting(texts, r)).filter(([f, n]) => n > (r.starts.over[f] ?? r.starts.most))
    .map(([f, n]) => f + ': starts with ' + n + ' characters, over ' + (r.starts.over[f] ?? r.starts.most) + '. ' + RAISE),
];

/** `name` skill, `name` agent, `name`, *Heading*: each must exist. @param {Texts} texts @param {Record_} r */
export function pointers(texts, r) {
  const files = new Map(Object.keys(texts).filter(nameOf).map((f) => [nameOf(f), f]));
  /** @type {string[]} */
  const found = [];
  let read = 0;
  /** @param {boolean} good @param {string} what */
  const check = (good, what) => { read++; if (!good) found.push(what); };
  for (const [file, t] of Object.entries(texts)) {
    const line = flat(t);
    for (const [, name, kind] of line.matchAll(/`([a-z][a-z0-9-]+)` (skill|agent)\b/g)) {
      check(name in r.external || kindOf(files.get(name) ?? '') === kind, file + ': no ' + kind + ' ' + name);
    }
    for (const [, name, words] of line.matchAll(/`([a-z][a-z0-9-]+)`(?:'s)?(?: skill's| skill| brief's| brief| agent)?,? \(?\*([A-Z][^*]{2,90})\*(?!\*)/g)) {
      const at = files.get(name);
      if (!at) continue;
      const title = titleIn(words);
      check(headings(texts[at]).some((h) => h.startsWith(title)), file + ': no heading "' + title + '" in ' + at);
    }
    for (const name of kindOf(file) === 'agent' ? preloads(t) : []) check(kindOf(files.get(name) ?? '') === 'skill', file + ': preloads no skill ' + name);
  }
  return { found, read };
}

/** A skill or an agent that takes the name of a native one. @param {Texts} texts @param {Record_} r */
export const hides = (texts, r) => Object.keys(texts).flatMap((f) => {
  const name = nameOf(f);
  return r.native.names.includes(name) ? [f + ': hides the native ' + name] : [];
});

/** Every protection of the record, as one list. @param {Record_} r */
export const listed = (r) => Object.entries(r.protections).flatMap(([file, places]) => Object.entries(places)
  .flatMap(([place, texts]) => Object.entries(texts).map(([id, text]) => ({ id, file, place, text }))));

const FENCE = /^[ >]*(`{3,}|~{3,})\s*(\S*)/;
/** @param {string} line @param {string} fence */
const closes = (line, fence) => {
  const marks = line.replace(/^[ >]+/, '').trimEnd();
  return marks.length >= fence.length && marks === fence[0].repeat(marks.length);
};

/** The HTML elements that could give a sentence another heading or hide it. A placeholder such as <project> is none of them, and one in a code span may take such a name. */
const ELEMENTS = new Set(('a abbr b big blockquote body br button caption center cite code dd del details dfn dialog div dl dt em fieldset figure figcaption font footer form '
  + 'frame head header hgroup hr html i iframe img input ins kbd legend li link main mark menu meta nav noscript object ol option p param picture pre q s samp script section '
  + 'select small source span strike strong style sub summary sup svg table tbody td template textarea tfoot th thead title tr tt u ul var video wbr').split(' '));
/** @param {string} line */
const element = (line) => [...line.matchAll(/<\/?([a-z]+)(?=[\s/>]|$)/gi)].some((m) => ELEMENTS.has(m[1].toLowerCase()));

/** What follows the spaces, quotes and list markers that may stand before a heading or a fence and still leave it one. @param {string} line */
function afterLead(line) {
  const lead = /[ \t>]+|(?:[-*+]|\d+[.)])[ \t]/y;
  let at = 0;
  while (lead.test(line)) at = lead.lastIndex;
  return line.slice(at);
}
/** @type {[string, (line: string) => boolean][]} */
const FORMS = [
  ['a heading that does not start its line', (line) => { const rest = afterLead(line); return rest !== line && /^#{1,6}(?:[ \t]|$)/.test(rest); }],
  ['an HTML heading', (line) => /<\/?h[1-6](?:[\s/>]|$)/i.test(line)],
  ['a processing instruction, a declaration or CDATA', (line) => /<\?|<!\[|<![a-z]/i.test(line)],
  ['a code fence in a list marker\'s line', (line) => /^(?:`{3}|~{3})/.test(afterLead(line)) && !/^[ \t>]*[`~]/.test(line)],
  ['a code fence with a backtick after it', (line) => (/^[ \t>]*`{3,}([^`]*)`/.exec(line)?.[1] ?? '').trim() !== ''],
];

/**
 * The Markdown that `blocks` does not read, so a method file may not carry it, outside a code fence: a heading in any form but `#` at the
 * start of its line, an HTML element, an unusual fence, and a comment that the record does not list by its whole line.
 * @param {Texts} texts @param {Record_} r
 */
export const unread = (texts, r) => Object.entries(texts).flatMap(([file, t]) => {
  /** @type {string[]} */
  const found = [];
  let fence = '';
  let front = t.startsWith('---\n');
  const lines = t.split('\n');
  lines.forEach((line, i) => {
    if (front) { front = i === 0 || line !== '---'; return; }
    if (fence) { if (closes(line, fence)) fence = ''; return; }
    const say = (/** @type {string} */ what) => found.push(file + ':' + (i + 1) + ': ' + what + ', which this check does not read');
    for (const [what, form] of FORMS) if (form(line)) say(what);
    if (element(line.replace(/`[^`]*`/g, ''))) say('an HTML element');
    if (/^[ \t>]*(?:=+|-+)[ \t]*$/.test(line) && i > 0 && /[^ \t>]/.test(lines[i - 1]) && lines[i - 1] !== '---') say('a heading made by underlining');
    if (/<!--|-->/.test(line) && !r.comments[file]?.includes(line.trim())) say('a comment that is not in the record');
    fence = FENCE.exec(line)?.[1] ?? '';
  });
  return found;
});

/** One line with its comments out, and whether one is still open at its end. @param {string} raw @param {boolean} inside was one open before it? */
function uncommented(raw, inside) {
  const end = inside ? raw.indexOf('-->') : 0;
  if (end < 0) return { line: null, open: true };
  const line = without(inside ? raw.slice(end + 3) : raw, '<!--', '-->', '');
  const at = line.indexOf('<!--');
  const shown = at < 0 || (line.match(/`[^`]*`/g) ?? []).some((span) => span.includes('<!--'));
  return { line: shown ? line : line.slice(0, at), open: !shown };
}

/** How a line stands that is no heading and no fence. @param {string} line @param {boolean} after does a paragraph stand right above it? */
function standing(line, after) {
  // Four spaces are code unless they carry a paragraph on, and so are five after a list marker.
  const code = /^(?: {4}| {0,3}\t)/.test(line) ? !after : /^ *(?:[-*+]|\d+[.)])(?: {5}|\t)/.test(line);
  const text = line.trim() !== '';
  if (/^ *>/.test(line)) return { how: '[quote]', prose: text && !code };
  return { how: code && text ? '[indented]' : '', prose: text && !code };
}

/** @param {string} s */
const unstruck = (s) => [['~~', '~~'], ['<del>', '</del>'], ['<s>', '</s>']].reduce((t, [open, close]) => without(t, open, close, ' '), s);

/**
 * What a reader takes as the rule, by the place where it stands: every heading above it, then [json] for a code fence of
 * that kind, [quote], [indented] or [front matter]. Comments and struck text are out. A run of lines in one place is one text.
 * @param {string} t @returns {{ place: string, text: string }[]}
 */
export function blocks(t) {
  /** @type {{ place: string, lines: string[] }[]} */
  const out = [];
  /** @type {string[]} */
  const heads = [];
  /** @param {string} line @param {string} how */
  const put = (line, how) => {
    const place = [heads.filter(Boolean).join(' > '), how].filter(Boolean).join(' ');
    const last = out.at(-1);
    if (last?.place === place) last.lines.push(line);
    else out.push({ place, lines: [line] });
  };
  const lines = t.split('\n');
  const front = lines[0] === '---' ? lines.findIndex((l, i) => i > 0 && l === '---') : 0;
  const body = front < 0 ? lines.length : front && front + 1;
  if (front) lines.slice(1, front < 0 ? undefined : front).forEach((l) => put(l, '[front matter]'));
  let fence = '';
  let kind = '';
  let open = false;
  let prose = false;
  for (const raw of lines.slice(body)) {
    if (fence) {
      if (closes(raw, fence)) fence = '';
      else put(raw, kind);
      continue;
    }
    const read = uncommented(raw, open);
    open = read.open;
    if (read.line === null) continue;
    const f = FENCE.exec(read.line);
    const h = heading(read.line);
    if (f) {
      fence = f[1];
      kind = '[' + (f[2] || 'code') + ']';
      prose = false;
    } else if (h) {
      heads.length = h.level - 1;
      heads[h.level - 1] = h.title;
      prose = false;
    } else {
      const now = standing(read.line, prose);
      prose = now.prose;
      put(read.line, now.how);
    }
  }
  return out.map((b) => ({ place: b.place, text: flat(unstruck(b.lines.join('\n'))) }));
}

/** A protection that is not live text, once in its file and in its own place, with where it is instead. @param {Texts} texts @param {Record_} r */
export function missing(texts, r) {
  /** @type {Map<string, ReturnType<typeof blocks>>} */
  const read = new Map();
  return listed(r).flatMap(({ id, file, place, text }) => {
    if (!read.has(file)) read.set(file, blocks(texts[file] ?? ''));
    const at = /** @type {ReturnType<typeof blocks>} */ (read.get(file)).flatMap((b) => b.text.split(text).slice(1).map((after, i) => {
      const before = b.text.split(text)[i];
      return before.endsWith('`') && after.startsWith('`') ? b.place + ' [code span]' : b.place;
    }));
    return at.length === 1 && at[0] === place ? [] : [id + ': ' + (at.length ? 'stands under "' + at.join('" and "') + '", not under "' + place + '"' : 'not in ' + file)];
  });
}

/** What an agent never does, from the table of its brief, and the agents that have no such table. @param {Texts} texts */
export const nevers = (texts) => Object.keys(texts).filter((f) => kindOf(f) === 'agent').map((file) => {
  const lines = texts[file].split('\n');
  const at = lines.indexOf('| You do | You never do |');
  const row = lines[at + 2] ?? '';
  const table = at >= 0 && /^\|[-| ]+$/.test(lines[at + 1]) && row.startsWith('| ') && row.endsWith(' |');
  const cells = table ? row.slice(2, -2).split(' | ') : [];
  return { file, text: cells.length > 1 ? cells[cells.length - 1] : '' };
});

/** The agents whose list of what they never do is not one protection, whole. @param {Texts} texts @param {Record_} r */
export const unlisted = (texts, r) => nevers(texts).filter(({ file, text }) => !text
  || !Object.values(r.protections[file] ?? {}).some((p) => Object.values(p).includes(flat(text)))).map(({ file }) => file);

/** @param {Record_} base @param {Record_} head */
function loosenedProtections(base, head) {
  const now = new Map(listed(head).map((p) => [p.file + ' ' + p.id, p]));
  return listed(base).flatMap((p) => {
    const same = now.get(p.file + ' ' + p.id);
    if (!same) return [p.id + ': no longer a protection of ' + p.file];
    if (same.text !== p.text) return [p.id + ': reworded from "' + p.text + '" to "' + same.text + '"'];
    return same.place === p.place ? [] : [p.id + ': moved from "' + p.place + '" to "' + same.place + '"'];
  });
}

/** @param {Record_} base @param {Record_} head */
function loosenedSizes(base, head) {
  const kinds = /** @type {const} */ (['agent', 'skill', 'document']);
  return [
    ...kinds.filter((k) => head.ceilings[k] > base.ceilings[k]).map((k) => k + ': ceiling raised from ' + base.ceilings[k] + ' to ' + head.ceilings[k]),
    ...Object.entries(head.over).filter(([file, size]) => size > (base.over[file] ?? 0))
      .map(([file, size]) => file + (file in base.over ? ': raised from ' + base.over[file] + ' to ' : ': a new exception, ') + size),
  ];
}

/** What the ceilings of the start loosen. A base with none yet has nothing to compare. @param {Record_} base @param {Record_} head */
function loosenedStarts({ starts: base }, { starts: head }) {
  if (!base) return [];
  return [
    ...head.most > base.most ? ['starts: ceiling raised from ' + base.most + ' to ' + head.most] : [],
    ...head.adds < base.adds ? ['starts: what Claude Code adds lowered from ' + base.adds + ' to ' + head.adds] : [],
    ...Object.entries(head.over).filter(([file, n]) => n > (base.over[file] ?? base.most))
      .map(([file, n]) => file + ': its start raised from ' + (base.over[file] ?? base.most) + ' to ' + n),
  ];
}

/** What this change loosens in the record itself, against the record it starts from, to be shown. @param {Record_} base @param {Record_} head */
export const loosened = (base, head) => [
  ...loosenedProtections(base, head),
  ...loosenedSizes(base, head),
  ...loosenedStarts(base, head),
  ...Object.keys(head.external).filter((name) => !(name in base.external)).map((name) => name + ': a new name that no file here has to back'),
  ...base.native.names.filter((name) => !head.native.names.includes(name)).map((name) => name + ': no longer refused as a native name'),
  ...Object.entries(head.comments).flatMap(([file, lines]) => lines.filter((line) => !base.comments?.[file]?.includes(line)).map((line) => file + ': a new comment allowed, ' + line)),
];
