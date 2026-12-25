// Edits one member of a JSON text in place, every other byte kept: whitespace, member order, number spelling
// and escapes stay as they were written. The text must already parse; a repeated key on the path is refused,
// because a reader and this edit could mean different members. node: modules only.

/** @typedef {{ key: string, start: number, value: number, end: number }} Member */

/** The text cannot be edited safely. */
export class JsonEditError extends Error {}

/** @param {string} s @param {number} i */
function skipWs(s, i) {
  while (i < s.length && ' \t\r\n'.includes(s[i])) i++;
  return i;
}

/** The index after the string that starts at i. @param {string} s @param {number} i */
function stringEnd(s, i) {
  for (let k = i + 1; k < s.length; k++) {
    if (s[k] === '\\') k++;
    else if (s[k] === '"') return k + 1;
  }
  throw new JsonEditError('unterminated string');
}

/** The index after the value that starts at i. @param {string} s @param {number} i */
function valueEnd(s, i) {
  if (s[i] === '"') return stringEnd(s, i);
  if (s[i] !== '{' && s[i] !== '[') {
    let k = i;
    while (k < s.length && !' \t\r\n,]}'.includes(s[k])) k++;
    return k;
  }
  let depth = 0;
  for (let k = i; k < s.length;) {
    if (s[k] === '"') {
      k = stringEnd(s, k);
      continue;
    }
    if (s[k] === '{' || s[k] === '[') depth++;
    else if (s[k] === '}' || s[k] === ']') depth--;
    k++;
    if (!depth) return k;
  }
  throw new JsonEditError('unterminated value');
}

/** The members of the object at i. @param {string} s @param {number} i @returns {Member[]} */
function membersOf(s, i) {
  if (s[i] !== '{') throw new JsonEditError('not an object');
  /** @type {Member[]} */
  const out = [];
  let k = skipWs(s, i + 1);
  while (s[k] === '"') {
    const start = k;
    const after = stringEnd(s, k);
    const value = skipWs(s, skipWs(s, after) + 1); // the colon
    const end = valueEnd(s, value);
    out.push({ key: JSON.parse(s.slice(start, after)), start, value, end });
    k = skipWs(s, end);
    if (s[k] === ',') k = skipWs(s, k + 1);
  }
  return out;
}

/**
 * The text with the member at keys removed, or given another value.
 * @param {string} text @param {string[]} keys the path to the member @param {string} [value] JSON text; omitted removes it
 */
export function editMember(text, keys, value) {
  let at = skipWs(text, 0);
  for (let d = 0; ; d++) {
    const members = membersOf(text, at);
    const hits = members.filter((m) => m.key === keys[d]);
    if (hits.length !== 1) throw new JsonEditError(hits.length ? 'the key ' + keys[d] + ' is repeated' : 'no key ' + keys[d]);
    const m = hits[0];
    if (d < keys.length - 1) {
      at = m.value;
      continue;
    }
    if (value !== undefined) return text.slice(0, m.value) + value + text.slice(m.end);
    const n = members.indexOf(m);
    if (n + 1 < members.length) return text.slice(0, m.start) + text.slice(members[n + 1].start);
    if (n > 0) return text.slice(0, members[n - 1].end) + text.slice(m.end);
    return text.slice(0, at + 1) + text.slice(valueEnd(text, at) - 1);
  }
}
