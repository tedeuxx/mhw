// A list that a document gives, against the list that files of the repository define. Names only.

/** What differs. `doc` is how a finding calls the document. @param {string} where @param {string[]} listed @param {string[]} real @param {string} doc */
export function compare(where, listed, real, doc) {
  /** @type {string[]} */
  const out = [];
  if (!real.length) out.push(where + ': the files give an empty list');
  if (!listed.length) out.push(where + ': ' + doc + ' gives an empty list');
  for (const n of real) if (!listed.includes(n)) out.push(where + ': not in ' + doc + ': ' + n);
  for (const n of listed) if (!real.includes(n)) out.push(where + ': in ' + doc + ', not in the files: ' + n);
  for (const n of new Set(listed.filter((x, i) => listed.indexOf(x) !== i))) out.push(where + ': listed twice: ' + n);
  return out;
}
