// The managed-by marker (ADR-0029): the line that says phw wrote a file and carries its provenance
// stamp. The same rules as global/install.sh's is_managed() and unstamp(); node: modules only.
import path from 'node:path';

export const NAME = 'personal-multi-harness-workstation-configuration';
export const MARKER_ID = 'managed-by: ' + NAME;
/** How many leading lines is_managed() reads (install.sh: `head -n 5`). */
export const MARKER_LINES = 5;

/**
 * True when one of the first five lines carries the marker, as install.sh's is_managed() decides.
 * @param {string} text
 */
export function isManaged(text) {
  return text.split('\n').slice(0, MARKER_LINES).some((line) => line.includes(MARKER_ID));
}

/**
 * The text with the stamp fields (version, release, commit) removed from every marker line, so two
 * renderings that differ only in their stamp compare equal (install.sh's unstamp()).
 * @param {string} text
 */
export function unstamp(text) {
  return text
    .split('\n')
    .map((line) => (line.includes(MARKER_ID) ? line.replace(/; (version|release|commit): [^;"]*/g, '') : line))
    .join('\n');
}

/**
 * The first line carrying the marker, or null.
 * @param {string} text
 */
export function markerLine(text) {
  return text.split('\n').find((line) => line.includes(MARKER_ID)) ?? null;
}

/**
 * The profile a brief was made with, as its marker line carries it: 'none', 'repository' (this copy's own overlay/,
 * whose path differs from copy to copy), or a folder's absolute path, each part percent-encoded, so no character of
 * a path can end the field or the HTML comment around it.
 * @param {string} value
 */
export function encodeProfile(value) {
  return value === 'none' || value === 'repository' ? value : value.split('/').map(encodeURIComponent).join('/');
}

/**
 * What the `profile:` field of a marker line holds, still encoded, or null when the line has none.
 * @param {string} line
 */
export function profileField(line) {
  const m = /; profile: ([^;]*?)(?=;| -->|$)/.exec(line);
  return m ? m[1] : null;
}

/**
 * The profile a `profile:` field names, or null when it names none of the three.
 * @param {string} field
 */
export function decodeProfile(field) {
  if (field === 'none' || field === 'repository') return field;
  let value;
  try {
    value = decodeURIComponent(field);
  } catch {
    return null;
  }
  return path.isAbsolute(value) ? value : null;
}

/**
 * install.sh's stamp_of over one line: its release and commit fields (sed's greedy `.*; key: \\([^;"]*\\);.*`,
 * the last occurrence followed by a ';'), or 'none' when either is missing.
 * @param {string} line
 */
export function stampOfLine(line) {
  const rel = lastField(line, '; release: ');
  const com = lastField(line, '; commit: ');
  return rel && com ? 'release: ' + rel + '; commit: ' + com : 'none';
}

/** @param {string} line @param {string} key */
function lastField(line, key) {
  for (let at = line.lastIndexOf(key); at >= 0; at = at === 0 ? -1 : line.lastIndexOf(key, at - 1)) {
    let k = at + key.length;
    while (k < line.length && line[k] !== ';' && line[k] !== '"') k++;
    if (line[k] === ';') return line.slice(at + key.length, k);
  }
  return '';
}
