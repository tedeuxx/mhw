// Reads a TOML text line by line without changing it, so an edit can drop or replace whole lines and keep every
// other byte: which lines open a statement and which continue a value, the table each belongs to, and where a
// comment starts. The text must already parse; the caller parses the result again. node: modules only.

/**
 * One line, its line ending included.
 * @typedef {{ raw: string, open: boolean, kind: 'table' | 'comment' | 'blank' | 'key' | 'rest', table: string[], comment: number }} Line
 *   open: it starts a statement (not inside a multi-line string or array); kind 'rest' is any other line
 *   table: the path of the table it belongs to, its own for a header, [] above the first header
 *   comment: the index of its comment's #, or -1
 */

/** The dotted path a header line names. @param {string} text the line up to its comment */
function headerPath(text) {
  const inner = text.trim().replace(/^\[\[?/, '').replace(/\]\]?$/, '');
  return (inner.match(/"(?:[^"\\]|\\.)*"|'[^']*'|[^\s."']+/g) || []).map((k) => {
    if (k.startsWith("'")) return k.slice(1, -1);
    if (!k.startsWith('"')) return k;
    try {
      return JSON.parse(k);
    } catch {
      return k.slice(1, -1);
    }
  });
}

/** What a line that starts a statement is. @param {boolean} header @param {string} body the line without its comment @param {number} comment @returns {Line['kind']} */
function kindOf(header, body, comment) {
  if (header) return 'table';
  if (body) return 'key';
  return comment < 0 ? 'blank' : 'comment';
}

/** @param {string} text @returns {Line[]} */
export function tomlLines(text) {
  /** @type {Line[]} */
  const out = [];
  /** @type {string[]} */
  let table = [];
  let quote = ''; // the delimiter of the multi-line string a line starts in
  let depth = 0;
  for (const raw of text.split(/(?<=\n)/)) {
    if (!raw) continue;
    const open = !quote && !depth;
    const header = open && raw.trimStart().startsWith('[');
    let comment = -1;
    for (let i = 0; i < raw.length;) {
      if (quote) {
        if (raw[i] === '\\' && quote === '"""') i += 2;
        else if (raw.startsWith(quote, i)) {
          i += 3;
          while (raw[i] === quote[0]) i++; // up to two more quotes belong to the string
          quote = '';
        } else i++;
      } else if (raw[i] === '#') {
        comment = i;
        break;
      } else if (raw.startsWith('"""', i) || raw.startsWith("'''", i)) {
        quote = raw.slice(i, i + 3);
        i += 3;
      } else if (raw[i] === '"' || raw[i] === "'") {
        const q = raw[i++];
        while (i < raw.length && raw[i] !== q) i += q === '"' && raw[i] === '\\' ? 2 : 1;
        i++;
      } else {
        if (!header && '[{'.includes(raw[i])) depth++;
        else if (!header && ']}'.includes(raw[i])) depth--;
        i++;
      }
    }
    const body = (comment < 0 ? raw : raw.slice(0, comment)).trim();
    if (header) table = headerPath(body);
    out.push({ raw, open, kind: open ? kindOf(header, body, comment) : 'rest', table, comment });
  }
  return out;
}

/** The line's own ending. @param {string} raw */
export const eolOf = (raw) => /\r?\n$/.exec(raw)?.[0] || '';

/** What stays of a line whose statement goes: its comment, on a line of its own, or nothing. @param {Line} l */
export const commentOnly = (l) => (l.comment < 0 ? '' : l.raw.slice(l.comment));
