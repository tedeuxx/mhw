// The deterministic checks over the text of the harness (#758, PRD decision 59, layer 1), as pure functions: each
// takes the texts and returns findings, so test/method/harness-text.test.js runs them on the tree and on planted faults.
// They read strings. A rule that is still written, and contradicted by another sentence, passes all of them.

/** @typedef {Record<string, string>} Texts file path -> text */
/**
 * @typedef {object} Record_
 * @property {{ agent: number, skill: number, document: number }} ceilings
 * @property {Record<string, number>} over
 * @property {Record<string, string[]>} comments file -> each whole line that opens or closes an HTML comment
 * @property {Record<string, string>} external
 * @property {{ source: string, names: string[] }} native
 * @property {Record<string, Record<string, Record<string, string>>>} protections file -> place -> id -> text
 */

/** One line, without the marks of a block quote. @param {string} s */
export const flat = (s) => s.replace(/^> ?/gm, '').split(/\s+/).filter(Boolean).join(' ');
/** The prose: fenced blocks and code spans out, because an example carries numbers and colours. @param {string} s */
export const prose = (s) => s.replace(/^( *)(`{3,})[^\n]*\n[\s\S]*?^\1\2`*$/gm, '').replace(/`[^`\n]*`/g, '');

const HISTORY = [/~~/, /\b20\d\d-\d\d-\d\d\b/, /\bformer(?:ly)?\b/i, /\bmeasured (?:on|20)/i, /Claude Code \d/];
const CITATION = [/(?<!PR |session, )#\d/, /\bADR-\d/, /\/(?:issues|pull)\/\d/];

/** Struck or dated text, and a record or an Issue cited. @param {Texts} texts */
export const history = (texts) => Object.entries(texts).flatMap(([file, t]) => [
  ...HISTORY.filter((re) => re.test(prose(t))).map((re) => file + ': history ' + re),
  ...CITATION.filter((re) => re.test(prose(t))).map((re) => file + ': citation ' + re),
]);

/** @param {string} file */
const kindOf = (file) => (/^method\/agents\//.test(file) ? 'agent' : /^method\/skills\//.test(file) ? 'skill' : /^(?:method|global)\//.test(file) ? 'document' : '');

const RAISE = 'Shorten it; or raise its number in test/method/harness-text.json in this pull request, which is the owner\'s decision and is shown';

/** Over the ceiling and not named; named and grown; named and shrunk, so the entry must follow. @param {Texts} texts @param {Record_} r */
export function sizes(texts, r) {
  const found = Object.keys(r.over).filter((f) => !(f in texts)).map((f) => f + ': named in over, and it does not exist');
  for (const [file, t] of Object.entries(texts)) {
    const kind = kindOf(file);
    if (!kind) continue;
    const size = t.length;
    const ceiling = r.ceilings[/** @type {'agent' | 'skill' | 'document'} */ (kind)];
    const named = r.over[file];
    if (named === undefined ? size > ceiling : size > named) found.push(file + ': ' + size + ' characters, over ' + (named ?? ceiling) + '. ' + RAISE);
    else if (named !== undefined && size <= ceiling) found.push(file + ': within the ceiling now, take it out of over');
    else if (named !== undefined && size < named) found.push(file + ': shrank, lower its entry in over to ' + size);
  }
  return found;
}

/** @param {string} s */
const bare = (s) => s.replaceAll('`', '').trim();
/** @param {string} t */
const headings = (t) => [...t.matchAll(/^#{1,6} +(.+?)\s*$/gm)].map((m) => bare(m[1]));

/** `name` skill, `name` agent, `name`, *Heading*: each must exist. @param {Texts} texts @param {Record_} r */
export function pointers(texts, r) {
  /** @type {Map<string, string>} */
  const files = new Map();
  for (const f of Object.keys(texts)) {
    const m = /^method\/(?:skills\/([^/]+)\/SKILL|agents\/([^/]+))\.md$/.exec(f);
    if (m) files.set(m[1] ?? m[2], f);
  }
  const found = [];
  let read = 0;
  for (const [file, t] of Object.entries(texts)) {
    const line = flat(t);
    for (const m of line.matchAll(/`([a-z][a-z0-9-]+)` (skill|agent)\b/g)) {
      read++;
      const at = files.get(m[1]);
      if (m[1] in r.external) continue;
      if (!at || kindOf(at) !== m[2]) found.push(file + ': no ' + m[2] + ' ' + m[1]);
    }
    for (const m of line.matchAll(/`([a-z][a-z0-9-]+)`(?:'s)?(?: skill's| skill| brief's| brief| agent)?,? \(?\*([A-Z][^*]{2,90})\*(?!\*)/g)) {
      const at = files.get(m[1]);
      if (!at) continue;
      read++;
      const title = bare(m[2]).replace(/[.,;:]+$/, '');
      if (!headings(texts[at]).some((h) => h.startsWith(title))) found.push(file + ': no heading "' + title + '" in ' + at);
    }
    const front = /^---\n([\s\S]*?)\n---\n/.exec(t);
    const list = kindOf(file) === 'agent' && front ? /^skills:\n((?: +- .*\n?)+)/m.exec(front[1]) : null;
    for (const m of list ? list[1].matchAll(/- +"?([a-z0-9-]+)/g) : []) {
      read++;
      if (kindOf(files.get(m[1]) ?? '') !== 'skill') found.push(file + ': preloads no skill ' + m[1]);
    }
  }
  return { found, read };
}

/** A skill or an agent that takes the name of a native one. @param {Texts} texts @param {Record_} r */
export const hides = (texts, r) => Object.keys(texts).flatMap((f) => {
  const name = /^method\/(?:skills\/([^/]+)\/SKILL|agents\/([^/]+))\.md$/.exec(f)?.slice(1).find(Boolean) ?? '';
  return r.native.names.includes(name) ? [f + ': hides the native ' + name] : [];
});

/** Every protection of the record, as one list. @param {Record_} r */
export const listed = (r) => Object.entries(r.protections).flatMap(([file, places]) => Object.entries(places)
  .flatMap(([place, texts]) => Object.entries(texts).map(([id, text]) => ({ id, file, place, text }))));

const FENCE = /^[ >]*(`{3,}|~{3,})\s*(\S*)/;
/** @param {string} line @param {string} fence */
const closes = (line, fence) => new RegExp('^[ >]*' + fence[0] + '{' + fence.length + ',}\\s*$').test(line);

/** The HTML elements that could give a sentence another heading or hide it. A placeholder such as <project> is none of them, and one in a code span may take such a name. */
const ELEMENT = /<\/?(?:a|abbr|b|big|blockquote|body|br|button|caption|center|cite|code|dd|del|details|dfn|dialog|div|dl|dt|em|fieldset|figure|figcaption|font|footer|form|frame|head|header|hgroup|hr|html|i|iframe|img|input|ins|kbd|legend|li|link|main|mark|menu|meta|nav|noscript|object|ol|option|p|param|picture|pre|q|s|samp|script|section|select|small|source|span|strike|strong|style|sub|summary|sup|svg|table|tbody|td|template|textarea|tfoot|th|thead|title|tr|tt|u|ul|var|video|wbr)(?:[\s/>]|$)/i;
/** What may stand before a heading or a fence and still leave it one: spaces, quotes, list markers. */
const LEAD = '(?=[ \\t>*+\\-\\d])[ \\t>]*(?:(?:[-*+]|\\d+[.)])[ \\t]+)*[ \\t>]*';
/** @type {[string, RegExp][]} */
const FORMS = [
  ['a heading that does not start its line', new RegExp('^' + LEAD + '#{1,6}(?:[ \\t]|$)')],
  ['an HTML heading', /<\/?h[1-6](?:[\s/>]|$)/i],
  ['a processing instruction, a declaration or CDATA', /<(?:\?|![A-Za-z[])/],
  ['a code fence in a list marker\'s line', /^[ \t>]*(?:[-*+]|\d+[.)])[ \t]+(?:`{3}|~{3})/],
  ['a code fence with a backtick after it', /^[ \t>]*`{3,}[^`]*[^`\s][^`]*`/],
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
    for (const [what, form] of FORMS) if (form.test(line)) say(what);
    if (ELEMENT.test(line.replace(/`[^`]*`/g, ''))) say('an HTML element');
    if (/^[ \t>]*(?:=+|-+)[ \t]*$/.test(line) && i > 0 && /[^ \t>]/.test(lines[i - 1]) && lines[i - 1] !== '---') say('a heading made by underlining');
    if (/<!--|-->/.test(line) && !r.comments[file]?.includes(line.trim())) say('a comment that is not in the record');
    fence = FENCE.exec(line)?.[1] ?? '';
  });
  return found;
});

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
  let fence = '';
  let how = '';
  let comment = false;
  let prose = false;
  t.split('\n').forEach((raw, i) => {
    let line = raw;
    if (i === 0 && line === '---') { how = '[front matter]'; return; }
    if (how === '[front matter]') {
      if (line === '---') { how = ''; return; }
    } else if (fence) {
      if (closes(line, fence)) { fence = ''; how = ''; return; }
    } else {
      if (comment) {
        const end = line.indexOf('-->');
        if (end < 0) return;
        line = line.slice(end + 3);
        comment = false;
      }
      line = line.replace(/<!--.*?-->/g, '');
      const open = line.indexOf('<!--');
      if (open >= 0 && !/`[^`]*<!--[^`]*`/.test(line)) { comment = true; line = line.slice(0, open); }
      const f = FENCE.exec(line);
      if (f) { prose = false; fence = f[1]; how = '[' + (f[2] || 'code') + ']'; return; }
      const h = /^(#{1,6}) +(.+?)\s*$/.exec(line);
      if (h) { prose = false; heads.length = h[1].length - 1; heads[h[1].length - 1] = bare(h[2]); return; }
      // Four spaces are code unless they carry a paragraph on, and so are five after a list marker.
      const code = /^(?: {4}| {0,3}\t)/.test(line) ? !prose : /^ *(?:[-*+]|\d+[.)])(?: {5}|\t)/.test(line);
      how = /^ *>/.test(line) ? '[quote]' : code && line.trim() ? '[indented]' : '';
      prose = line.trim() !== '' && !code;
    }
    const place = [heads.filter(Boolean).join(' > '), how].filter(Boolean).join(' ');
    const last = out.at(-1);
    if (last && last.place === place) last.lines.push(line);
    else out.push({ place, lines: [line] });
  });
  return out.map((b) => ({ place: b.place, text: flat(b.lines.join('\n').replace(/~~[\s\S]*?~~|<(del|s)>[\s\S]*?<\/\1>/g, ' ')) }));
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
export const nevers = (texts) => Object.keys(texts).filter((f) => kindOf(f) === 'agent').map((file) => ({
  file, text: /^\| You do \| You never do \|\n\|[-| ]+\|\n\| .+ \| (.+) \|$/m.exec(texts[file])?.[1] ?? '',
}));

/** The agents whose list of what they never do is not one protection, whole. @param {Texts} texts @param {Record_} r */
export const unlisted = (texts, r) => nevers(texts).filter(({ file, text }) => !text
  || !Object.values(r.protections[file] ?? {}).some((p) => Object.values(p).includes(flat(text)))).map(({ file }) => file);

/** What this change loosens in the record itself, against the record it starts from, to be shown. @param {Record_} base @param {Record_} head */
export function loosened(base, head) {
  const found = [];
  const now = new Map(listed(head).map((p) => [p.file + ' ' + p.id, p]));
  for (const p of listed(base)) {
    const same = now.get(p.file + ' ' + p.id);
    if (!same) found.push(p.id + ': no longer a protection of ' + p.file);
    else if (same.text !== p.text) found.push(p.id + ': reworded from "' + p.text + '" to "' + same.text + '"');
    else if (same.place !== p.place) found.push(p.id + ': moved from "' + p.place + '" to "' + same.place + '"');
  }
  for (const kind of /** @type {const} */ (['agent', 'skill', 'document'])) {
    if (head.ceilings[kind] > base.ceilings[kind]) found.push(kind + ': ceiling raised from ' + base.ceilings[kind] + ' to ' + head.ceilings[kind]);
  }
  for (const [file, size] of Object.entries(head.over)) {
    if (size > (base.over[file] ?? 0)) found.push(file + (file in base.over ? ': raised from ' + base.over[file] + ' to ' : ': a new exception, ') + size);
  }
  for (const name of Object.keys(head.external)) if (!(name in base.external)) found.push(name + ': a new name that no file here has to back');
  for (const name of base.native.names) if (!head.native.names.includes(name)) found.push(name + ': no longer refused as a native name');
  for (const [file, lines] of Object.entries(head.comments)) {
    for (const line of lines) if (!(base.comments ?? {})[file]?.includes(line)) found.push(file + ': a new comment allowed, ' + line);
  }
  return found;
}
