// The merge-authority contract (#195): read it, write its projection, and read a text's live prose.
//
// The contract is a fenced `merge-authority-contract` JSON block in the method's `github` skill
// (method/skills/github/SKILL.md). The tests and .github/scripts/skills-structural-check.js read it here to hold
// that block to its shape, and to find a method file that restates it. No command reads it, and no project
// declares anything against it.
//
// Live prose excludes struck spans, code fences, blockquotes, HTML comments and quoted text. A short list of known
// phrases is searched; it does not understand natural language, so an unrelated paraphrase is a review-level false
// negative. The patterns are the Python ones, read with Python's \w, \d, \s, \b and IGNORECASE sets (src/lib/clean.js
// py() and ci()), so a non-ASCII letter next to a phrase decides a word boundary as CPython 3.14 does.
// node: modules only.
import { py, ci } from './clean.js';
import { loads, isDict, isPyWs, pyStrip, pyRepr, pyStr, PyFloat, codePoints } from './py.js';

export const FENCE_INFO = 'merge-authority-contract';
export const SKILL = 'github';
export const PROJECTION_BEGIN = '<!-- merge-authority:projection';
export const PROJECTION_END = '<!-- merge-authority:end -->';

/** A Python pattern compiled with re.IGNORECASE. @param {string} src @param {string} [flags] */
const pyI = (src, flags = 'gu') => new RegExp(py(ci(src)), flags);

// Known legacy phrases, matched on flattened live prose with emphasis and code marks removed.
const LEGACY = /** @type {Array<[RegExp, string]>} */ ([
  [pyI(String.raw`\bescalat\w*\s+(?:the\s+)?boundary\b`),
    'the gate escalates the boundary class: that is a fifth hold the method does not have'],
  [pyI(String.raw`\bboundary(?:\s+class)?\s+(?:is|are|goes|go)\s+(?:escalated|held|handed up|ratified|to the owner)\b`),
    'the boundary class is held for the owner: that is a fifth hold the method does not have'],
  [pyI(String.raw`\b(?:never|not|n't)\s+merges?\s+(?:the\s+)?boundary\b`),
    'the gate does not merge the boundary class: that changes the method\'s executor'],
]);
const PRECEDENCE = pyI(String.raw`\bthis file wins\b`, 'u');
const MERGE_AUTHORITY = pyI('merge[- ]authority', 'u');
const VERDICT_EDGE = (/** @type {string} */ v) => new RegExp('(?<![A-Z-])' + v.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`) + '(?![A-Z-])', 'u');

/** The only holds that `gate-decides` may leave to the gate: never its own authority, its reviewer or infrastructure. */
const GATE_DECIDABLE = ['lens-escalate', 'release-candidate'];
const FULL_NAME = /^[A-Za-z0-9][A-Za-z0-9-]*\/[A-Za-z0-9._-]+$/;

export class ContractError extends Error {}

/** @typedef {Record<string, any>} Contract */

// ---------------------------------------------------------------------------------------------------
// Python's view of a parsed JSON value.

/** isinstance(v, int): an int, or a bool (Python's bool is an int). @param {unknown} v */
const isIntLike = (v) => typeof v === 'boolean' || (typeof v === 'number' && Number.isInteger(v)) || typeof v === 'bigint';
/** The numeric value of an int-like or float, for Python's == and %d. @param {unknown} v */
const numeric = (v) => (v instanceof PyFloat ? v.v : Number(v));
/** @param {unknown} v */
const isNumberLike = (v) => isIntLike(v) || v instanceof PyFloat;

/**
 * Python's == over parsed JSON values: 1 == 1.0 == True, a dict by its keys and values in any order, a list
 * item by item.
 * @param {unknown} a @param {unknown} b
 * @returns {boolean}
 */
export function pyEqual(a, b) {
  if (isNumberLike(a) && isNumberLike(b)) return numeric(a) === numeric(b);
  if (typeof a === 'string' || typeof b === 'string') return a === b;
  if (a === null || b === null) return a === b;
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => pyEqual(x, b[i]));
  }
  if (isDict(a) && isDict(b)) {
    const ka = Object.keys(/** @type {object} */ (a));
    const kb = Object.keys(/** @type {object} */ (b));
    return ka.length === kb.length && ka.every((k) => Object.hasOwn(/** @type {object} */ (b), k)
      && pyEqual(/** @type {any} */ (a)[k], /** @type {any} */ (b)[k]));
  }
  return a === b;
}

/** Python `x in container` for a list, a dict (its keys) or a str (a substring). @param {unknown} x @param {unknown} container */
function pyIn(x, container) {
  if (Array.isArray(container)) return container.some((y) => pyEqual(x, y));
  if (typeof container === 'string') return typeof x === 'string' && container.includes(x);
  if (isDict(container)) return typeof x === 'string' && Object.hasOwn(/** @type {object} */ (container), x);
  return false;
}

/** list(x): a list's items, a str's characters, a dict's keys. @param {unknown} x @param {string} where */
function pyList(x, where) {
  if (Array.isArray(x)) return x;
  if (typeof x === 'string') return codePoints(x);
  if (isDict(x)) return Object.keys(/** @type {object} */ (x));
  throw new ContractError(where + ': holds must be a list');
}

/** "%d" % v. @param {unknown} v */
const pyD = (v) => String(Math.trunc(numeric(v)));

// ---------------------------------------------------------------------------------------------------
// The contract.

/**
 * The bodies of every fenced contract block: re.findall(r"(?ms)^```merge-authority-contract[ \t]*\n(.*?)^```[ \t]*$").
 * @param {string} text
 */
function fencedBlocks(text) {
  const lines = text.split('\n');
  const open = new RegExp('^```' + FENCE_INFO + '[ \\t]*$');
  const close = /^```[ \t]*$/;
  /** @type {string[]} */
  const blocks = [];
  for (let i = 0; i < lines.length - 1; i++) {
    if (!open.test(lines[i])) continue;
    let j = i + 1;
    while (j < lines.length && !close.test(lines[j])) j++;
    if (j === lines.length) break;
    blocks.push(lines.slice(i + 1, j).map((l) => l + '\n').join(''));
    i = j;
  }
  return blocks;
}

/** The one fenced contract block, decoded, with its top-level shape checked. @param {string} text @param {string} where */
function load(text, where) {
  const blocks = fencedBlocks(text);
  if (blocks.length !== 1) {
    throw new ContractError(where + ': expected one ```' + FENCE_INFO + ' block, found ' + blocks.length);
  }
  /** @type {any} */
  let c;
  try {
    c = loads(blocks[0]);
  } catch (e) {
    throw new ContractError(where + ': the contract is not valid JSON (' + /** @type {Error} */ (e).message + ')');
  }
  if (!isDict(c) || c.contract !== 'merge-authority') throw new ContractError(where + ': not a merge-authority contract');
  if (!isIntLike(c.version)) {
    throw new ContractError(where + ': an integer version is required');
  }
  if (!Array.isArray(c.verdicts) || !isDict(c.holds) || !isDict(c.models) || !Object.keys(c.models).length) {
    throw new ContractError(where + ': verdicts, holds and models are required');
  }
  return /** @type {Contract} */ (c);
}

/**
 * Optional keys (#133, #134, #737): a copy installed before the evidence, discharge, owner-check or
 * owner-merge rule still parses; a present key must be well formed.
 * @param {Contract} c @param {string} where
 */
function checkOptional(c, where) {
  for (const key of ['owner-evidence', 'hold-discharge', 'owner-check', 'owner-merge']) {
    if (Object.hasOwn(c, key) && (typeof c[key] !== 'string' || !pyStrip(c[key]))) {
      throw new ContractError(where + ': ' + key + ' must be a non-empty string');
    }
  }
  const retired = Object.hasOwn(c, 'retired-verdicts') ? c['retired-verdicts'] : [];
  if (!Array.isArray(retired) || !retired.every((v) => typeof v === 'string' && pyStrip(v))
      || retired.some((v) => pyIn(v, c.verdicts))) {
    throw new ContractError(where + ': retired-verdicts must be a list of literals none of which is a live verdict');
  }
}

/**
 * `gate-decides` (contract v6), optional: a repository's full name, and the holds that the gate decides there.
 * @param {Contract} c @param {string} where
 */
function checkGateDecides(c, where) {
  if (!Object.hasOwn(c, 'gate-decides')) return;
  const named = c['gate-decides'];
  if (!isDict(named)) throw new ContractError(where + ': gate-decides must map a repository to its holds');
  for (const [repo, holds] of Object.entries(named)) {
    if (!FULL_NAME.test(repo)) throw new ContractError(where + ': gate-decides names no single repository: ' + repo);
    if (!Array.isArray(holds) || !holds.length || !holds.every((h) => GATE_DECIDABLE.includes(h) && pyIn(h, c.holds))) {
      throw new ContractError(where + ': gate-decides may leave the gate only ' + GATE_DECIDABLE.join(' and ') + ', in ' + repo);
    }
  }
}

/** The holds that a model adds where the merge publishes, or none. @param {string} name @param {any} m @param {string} where @returns {unknown[]} */
function publishingHolds(name, m, where) {
  const publishes = isDict(m) ? m['where-the-merge-publishes'] : undefined;
  if (publishes === undefined) return [];
  if (!isDict(publishes) || !Array.isArray(publishes.holds) || !publishes.holds.length) {
    throw new ContractError(where + ': model ' + name + ' has a malformed where-the-merge-publishes');
  }
  return publishes.holds;
}

/** One model's keys, verdict mappings and holds, its two variants included. @param {string} name @param {any} m @param {Contract} c @param {string} where */
function checkModel(name, m, c, where) {
  for (const key of ['executor', 'safe', 'boundary', 'holds', 'on-hold', 'hold-executor', 'executor-blocked', 'changes']) {
    if (!pyIn(key, m)) throw new ContractError(where + ': model ' + name + ' lacks ' + key);
  }
  for (const key of ['safe', 'boundary', 'on-hold', 'executor-blocked', 'changes']) {
    if (!pyIn(m[key], c.verdicts)) {
      throw new ContractError(where + ': model ' + name + ' maps ' + key + ' to an unknown verdict ' + pyStr(m[key]));
    }
  }
  const variant = isDict(m) ? m['with-integration-branch'] : undefined;
  /** @type {unknown[]} */
  let extra = [];
  if (variant !== undefined && variant !== null) {
    if (!isDict(variant) || !Array.isArray(variant.holds) || !variant.holds.length || !Object.hasOwn(variant, 'promotion-executor')) {
      throw new ContractError(where + ': model ' + name + ' has a malformed with-integration-branch');
    }
    extra = variant.holds;
  }
  extra = [...extra, ...publishingHolds(name, m, where)];
  for (const h of [...pyList(m.holds, where + ': model ' + name), ...extra]) {
    if (!pyIn(h, c.holds)) throw new ContractError(where + ': model ' + name + ' names an unknown hold ' + pyStr(h));
  }
}

/**
 * The one fenced merge-authority-contract block in a text, as a validated contract.
 * @param {string} text @param {string} [where]
 * @returns {Contract}
 */
export function parseContract(text, where = 'the contract') {
  const c = load(text, where);
  checkOptional(c, where);
  checkGateDecides(c, where);
  for (const [name, m] of Object.entries(c.models)) checkModel(name, m, c, where);
  return c;
}

/**
 * One model's projection line. #133 (contract v2): a hold is discharged by the owner's cited comment, then
 * the named actor merges; a contract without hold-discharge (v1) renders the v1 wording unchanged. #737
 * (contract v5): with owner-merge, the owner's own merge discharges it too while the newest verdict at that
 * head is the on-hold literal; a
 * contract without owner-merge (v2 to v4) renders its wording unchanged.
 * @param {string} name @param {any} m @param {Contract} c
 */
function modelLine(name, m, c) {
  const holdList = pyList(m.holds, name);
  const holds = holdList.map((h, i) => '(' + (i + 1) + ') ' + pyStr(c.holds[/** @type {string} */ (h)])).join('; ');
  const discharge = c['hold-discharge'];
  const ownerMerge = discharge && c['owner-merge']
    ? '; or the owner merges it himself while the newest verdict at that head is `' + pyStr(m['on-hold']) + '`'
    : '';
  const held = discharge
    ? '`' + pyStr(m['on-hold']) + '` until ' + pyStr(discharge) + ', then `' + pyStr(m['hold-executor']) + '` merges' + ownerMerge
    : '`' + pyStr(m['on-hold']) + '`, the ' + pyStr(m['hold-executor']) + ' merges';
  let line = '- `' + name + '`: `' + pyStr(m.executor) + '` merges what it clears; safe class -> `' + pyStr(m.safe)
    + '`; boundary class -> `' + pyStr(m.boundary) + '`; ' + holdList.length + ' holds -> ' + held + ': ' + holds
    + '. Cleared but not executable -> `' + pyStr(m['executor-blocked']) + '`; unmet Definition of Done -> `'
    + pyStr(m.changes) + '`.';
  if (Object.hasOwn(m, 'promotion-executor')) {
    line += discharge
      ? ' The promotion is held the same way, then `' + pyStr(m['promotion-executor']) + '` merges it'
        + (ownerMerge ? ', or the owner merges it himself.' : '.')
      : ' The promotion is the ' + pyStr(m['promotion-executor']) + "'s.";
  }
  const variant = m['with-integration-branch'];
  if (isDict(variant) && Object.keys(variant).length) {
    const vheld = discharge
      ? '`' + pyStr(m['on-hold']) + '`, discharged the same way, then `' + pyStr(variant['promotion-executor']) + '` merges'
        + (ownerMerge ? ', or the owner merges it himself' : '')
      : '`' + pyStr(m['on-hold']) + '`, the ' + pyStr(variant['promotion-executor']) + ' merges';
    line += ' With a declared integration branch, slices merge into it under this rule, and '
      + (variant.holds.length > 1 ? 'these holds are added' : 'this hold is added') + ': '
      + variant.holds.map((/** @type {string} */ h) => pyStr(c.holds[h])).join('; ') + ' -> ' + vheld + '.';
  }
  const publishes = m['where-the-merge-publishes'];
  if (isDict(publishes)) {
    line += ' Whatever the class, this hold is added where it applies: '
      + publishes.holds.map((/** @type {string} */ h) => pyStr(c.holds[h])).join('; ') + ' -> `' + pyStr(m['on-hold']) + '`, discharged the same way.';
  }
  return line;
}

/**
 * The copy method files used to carry, generated from the contract (exact text); none may carry it now, and only
 * the tests call this. `skill` names
 * the skill that carries the contract: SKILL since #698; the S23 parity golden passes the pre-#698 name.
 * @param {Contract} c @param {string} [skill]
 */
export function projection(c, skill = SKILL) {
  const out = [PROJECTION_BEGIN + ' v' + pyD(c.version) + ': generated from the ' + skill + ' skill; do not edit by hand -->'];
  for (const name of Object.keys(c.models)) out.push(modelLine(name, c.models[name], c));
  for (const [repo, holds] of Object.entries(c['gate-decides'] || {})) {
    out.push('- In `' + repo + '` alone, the gate decides these holds itself: ' + holds.join(', ') + '.');
  }
  if (c['owner-evidence']) out.push('- Owner-dependent criteria: ' + pyStr(c['owner-evidence']) + '.');
  if (c['owner-check']) out.push('- Owner check: ' + pyStr(c['owner-check']) + '.');
  if (c['owner-merge']) out.push('- Owner merge: ' + pyStr(c['owner-merge']) + '.');
  const retired = c['retired-verdicts'];
  if (Array.isArray(retired) && retired.length) {
    out.push('- Retired verdicts, refused by every reader: ' + retired.map((v) => '`' + v + '`').join(', ') + '.');
  }
  out.push('- Canonical source: the `' + skill + '` skill. A project brief declares only its loop model, '
    + 'its integration branch if it has one, and its boundary triggers.');
  out.push(PROJECTION_END);
  return out.join('\n');
}

/** The projection block in a consumer's text, or null. @param {string} text */
export function projectionBlock(text) {
  const start = text.indexOf(PROJECTION_BEGIN);
  if (start === -1) return null;
  const end = text.indexOf(PROJECTION_END, start);
  return end === -1 ? null : text.slice(start, end + PROJECTION_END.length);
}

/**
 * Drift of such a copy from the contract; only the tests call it. Its projection block must equal the projection,
 * each verdict in `verdicts` must still be named outside the block, its live prose must name no retired
 * verdict (#134; struck, fenced or quoted history may) and carry no known legacy phrase. A check over
 * strings; a paraphrase elsewhere is not caught.
 * @param {string} text @param {Contract} contract @param {string[]} verdicts @param {string} [skill] as projection()
 */
export function methodCopyFindings(text, contract, verdicts, skill = SKILL) {
  /** @type {string[]} */
  const found = [];
  const block = projectionBlock(text);
  if (block === null) found.push('no projection block');
  else if (block !== projection(contract, skill)) found.push('the projection block differs from the contract');
  const rest = block ? text.replaceAll(block, '') : text;
  for (const v of verdicts) if (!VERDICT_EDGE(v).test(rest)) found.push('no longer names ' + v);
  const live = liveProse(rest);
  for (const v of contract['retired-verdicts'] || []) {
    if (VERDICT_EDGE(v).test(live)) found.push('its live prose names the retired verdict ' + v);
  }
  found.push(...legacyFindings(text));
  return found;
}

// ---------------------------------------------------------------------------------------------------
// Live prose.

/**
 * A fence opener or closer at the start of a line after any whitespace (re.match(r"^\s*(`{3,}|~{3,})")):
 * the run of backticks or tildes, or null.
 * @param {string} line
 */
function fenceOf(line) {
  const cps = codePoints(line);
  let i = 0;
  while (i < cps.length && isPyWs(cps[i])) i++;
  const ch = cps[i];
  if (ch !== '`' && ch !== '~') return null;
  let j = i;
  while (j < cps.length && cps[j] === ch) j++;
  return j - i >= 3 ? ch.repeat(j - i) : null;
}

/** re.match(r"^\s*>", line). @param {string} line */
function quoted(line) {
  const cps = codePoints(line);
  let i = 0;
  while (i < cps.length && isPyWs(cps[i])) i++;
  return cps[i] === '>';
}

/** re.sub(open + ".*?" + close, " ", text, flags=re.S), close searched after open. @param {string} text @param {string} open @param {string} close */
function dropSpans(text, open, close) {
  let out = '';
  let at = 0;
  for (;;) {
    const a = text.indexOf(open, at);
    if (a === -1) break;
    const b = text.indexOf(close, a + open.length);
    if (b === -1) break;
    out += text.slice(at, a) + ' ';
    at = b + close.length;
  }
  return out + text.slice(at);
}

/** re.sub(re.escape(a) + r"[^\n]*?" + re.escape(b), " ", text): a quote closed on its own line. @param {string} text @param {string} a @param {string} b */
function dropQuotes(text, a, b) {
  let out = '';
  let at = 0;
  let from = 0;
  for (;;) {
    const s = text.indexOf(a, from);
    if (s === -1) break;
    const e = text.indexOf(b, s + a.length);
    const nl = text.indexOf('\n', s + a.length);
    if (e === -1 || (nl !== -1 && nl < e)) {
      from = s + 1;
      continue;
    }
    out += text.slice(at, s) + ' ';
    at = e + b.length;
    from = at;
  }
  return out + text.slice(at);
}

/**
 * Text a reader takes as a live instruction: no fences, struck spans, blockquotes, comments or quotes. A
 * fence is recognised at any indentation (#134, PR #423 round 2): a fence inside a list item left
 * unrecognised keeps its `~~~` and inverts every strike pairing after it.
 * @param {string} text
 */
export function liveProse(text) {
  /** @type {string[]} */
  const kept = [];
  /** @type {string | null} */
  let fence = null;
  for (const line of text.split('\n')) {
    const m = fenceOf(line);
    if (fence) {
      if (m && m[0] === fence[0] && m.length >= fence.length) fence = null;
      continue;
    }
    if (m) {
      fence = m;
      continue;
    }
    if (quoted(line)) continue;
    kept.push(line);
  }
  let t = kept.join('\n');
  t = dropSpans(t, '<!--', '-->');
  t = dropSpans(t, '~~', '~~');
  for (const [a, b] of [['“', '”'], ['«', '»'], ['"', '"']]) t = dropQuotes(t, a, b);
  return t;
}

/** Python '" ".join(re.sub(r"[*_BACKTICK]", "", text).split())': emphasis and code marks dropped, whitespace runs one space.
 * @param {string} text */
export function flatten(text) {
  /** @type {string[]} */
  const words = [];
  let word = '';
  for (const ch of text) {
    if (ch === '*' || ch === '_' || ch === '`') continue;
    if (isPyWs(ch)) {
      if (word) words.push(word);
      word = '';
    } else word += ch;
  }
  if (word) words.push(word);
  return words.join(' ');
}

/** Known conflicting phrases in the live prose of a text. @param {string} text */
export function legacyFindings(text) {
  const flat = flatten(liveProse(text));
  /** @type {string[]} */
  const found = [];
  for (const [pattern, why] of LEGACY) {
    for (const m of flat.matchAll(pattern)) found.push(why + ' (' + pyRepr(m[0]) + ')');
  }
  for (const sentence of flat.split(/(?<=[.;!?]) +/)) {
    const m = PRECEDENCE.exec(sentence);
    if (m && !MERGE_AUTHORITY.test(sentence)) {
      found.push('the brief claims it wins over the method, which reaches merge authority (' + pyRepr(m[0]) + ')');
    }
  }
  return found;
}
