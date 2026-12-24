// The deterministic checks over the text of the harness (#758, PRD decision 59, layer 1), as pure functions: each
// takes the texts and returns findings, so test/method/harness-text.test.js runs them on the tree and on planted faults.
// They read strings. A rule that is still written, and contradicted by another sentence, passes all of them.

/** @typedef {Record<string, string>} Texts file path -> text */
/** @typedef {{ id: string, url: string }} Release */
/**
 * @typedef {object} Record_
 * @property {{ agent: number, skill: number }} ceilings
 * @property {Record<string, number>} over
 * @property {Record<string, string>} external
 * @property {{ source: string, names: string[] }} native
 * @property {Release[]} released
 * @property {Record<string, Record<string, string>>} protections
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
const kindOf = (file) => (/^method\/agents\//.test(file) ? 'agent' : /^method\/skills\//.test(file) ? 'skill' : '');

/** Over the ceiling and not named; named and grown; named and shrunk, so the entry must follow. @param {Texts} texts @param {Record_} r */
export function sizes(texts, r) {
  const found = Object.keys(r.over).filter((f) => !(f in texts)).map((f) => f + ': named in over, and it does not exist');
  for (const [file, t] of Object.entries(texts)) {
    const kind = kindOf(file);
    if (!kind) continue;
    const size = t.length;
    const ceiling = r.ceilings[/** @type {'agent' | 'skill'} */ (kind)];
    const named = r.over[file];
    if (named === undefined ? size > ceiling : size > named) found.push(file + ': ' + size + ' characters, over ' + (named ?? ceiling));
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
export const hides = (texts, r) => Object.keys(texts).filter(kindOf).flatMap((f) => {
  const name = kindOf(f) === 'skill' ? f.split('/')[2] : f.split('/')[2].replace(/\.md$/, '');
  return r.native.names.includes(name) ? [f + ': hides the native ' + name] : [];
});

/** Every protection of the record, as one list. @param {Record_} r */
export const listed = (r) => Object.entries(r.protections).flatMap(([file, texts]) => Object.entries(texts).map(([id, text]) => ({ id, file, text })));

/** A protection that is not in its file, once, outside a comment. @param {Texts} texts @param {Record_} r */
export const missing = (texts, r) => listed(r).flatMap(({ id, file, text }) => {
  const n = flat((texts[file] ?? '').replace(/<!--[\s\S]*?-->/g, '')).split(text).length - 1;
  return n === 1 ? [] : [id];
});

const COMMENT = /^https:\/\/github\.com\/tedeuxx\/mhw\/(?:issues|pull)\/\d+#issuecomment-\d+$/;

/**
 * What this change loosens in the record itself, against the record it starts from, with no new release for it.
 * @param {Record_} base @param {Record_} head
 */
export function loosened(base, head) {
  const old = new Set(base.released.map((r) => r.id + ' ' + r.url));
  const fresh = head.released.filter((r) => !old.has(r.id + ' ' + r.url));
  const found = fresh.filter((r) => !COMMENT.test(r.url)).map((r) => r.id + ': its release names no comment');
  const free = new Set(fresh.filter((r) => COMMENT.test(r.url)).map((r) => r.id));
  const now = new Map(listed(head).map((p) => [p.id, p]));
  for (const p of listed(base)) {
    const same = now.get(p.id);
    if (!free.has(p.id) && !(same && same.file === p.file && same.text === p.text)) found.push(p.id + ': ' + (same ? 'reworded or moved' : 'removed'));
  }
  for (const kind of /** @type {const} */ (['agent', 'skill'])) {
    if (head.ceilings[kind] > base.ceilings[kind] && !free.has(kind)) found.push(kind + ': ceiling raised');
  }
  for (const [file, size] of Object.entries(head.over)) {
    if (size > (base.over[file] ?? 0) && !free.has(file)) found.push(file + ': ' + (file in base.over ? 'its size raised' : 'a new exception'));
  }
  return found;
}
