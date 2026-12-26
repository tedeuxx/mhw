// The admin layer as status reads it (#493, S22 of #470), moved from global/workstation.py: where our
// Claude Code drop-in, our admin directory and the Codex requirements file live, whether one is present,
// and what the admin installer's --check said about it (`mhw install-admin`; global/install-managed.sh until #496). mhw check, install, update and uninstall use the
// same readers since #494 and #495 (S23, S24), when workstation.py's own copy went. node: modules only.
import fs from 'node:fs';
import path from 'node:path';
import { NAME, MARKER, darwin, managedRoot, pathOf, exists, readJson, readText, baseName, isDict, unreadable } from './common.js';
import { isManaged } from '../marker.js';
import { targets } from '../admin-paths.js';
import { overlayDir } from '../overlay-dir.js';
import { isPyWs, loads } from '../py.js';
import { readTextPy } from '../clean.js';

/** @typedef {import('./common.js').Env} Env */

/** Our Claude Code managed-settings drop-in. @param {Env} env */
export function adminDropin(env) {
  const base = darwin() ? '/Library/Application Support/ClaudeCode' : '/etc/claude-code';
  return pathOf(managedRoot(env) + base + '/managed-settings.d/50-' + NAME + '.json');
}

/** Our admin directory. @param {Env} env */
export function adminBase(env) {
  return pathOf(managedRoot(env) + (darwin() ? '/Library/Application Support/' : '/etc/') + NAME);
}

/** The Codex requirements file. @param {Env} env */
export function codexRequirements(env) {
  return pathOf(managedRoot(env) + '/etc/codex/requirements.toml');
}

/**
 * Python's `NAME in doc` for a parsed document: a key of a dict, an element of a list, a substring of a
 * string. Anything else raised TypeError in the original (a traceback); here it is false.
 * @param {unknown} doc
 */
export function holdsName(doc) {
  if (isDict(doc)) return Object.hasOwn(/** @type {object} */ (doc), NAME);
  if (Array.isArray(doc)) return doc.some((x) => x === NAME);
  if (typeof doc === 'string') return doc.includes(NAME);
  return false;
}

/**
 * installed (our stamped drop-in), legacy (our filename, no stamp key: written before #66), unreadable
 * (present, not JSON), or absent. A present drop-in is never reported as absent.
 * @param {Env} env
 */
export function adminState(env) {
  const p = adminDropin(env);
  if (!exists(p)) return 'absent';
  const [doc, state] = readJson(p);
  // A JSON value that is not an object sets no Claude Code setting, so it is not read as ours (PR #535
  // lens): workstation.py called it legacy, or stopped on it when it was a list naming the project.
  if (state !== 'read' || !isDict(doc)) return 'unreadable';
  return holdsName(doc) ? 'installed' : 'legacy';
}

/**
 * True only for a drop-in carrying the #66 stamp key. Decides the hooks mode.
 * @param {Env} env
 */
export function adminInstalled(env) {
  try {
    const doc = loads(readTextPy(adminDropin(env), 'utf-8'));
    return isDict(doc) && holdsName(doc);
  } catch {
    return false;
  }
}

/** Whether our admin directory holds anything but the copies of the Codex and Kiro files install removed. @param {Env} env */
function adminBaseUsed(env) {
  try {
    return fs.readdirSync(adminBase(env)).some((n) => n !== 'retired-harnesses');
  } catch {
    return exists(adminBase(env));
  }
}

/**
 * True when any admin layer of ours is on disk, stamped or from an earlier release: our drop-in, our
 * admin directory, or a Codex or Kiro admin file carrying our managed-by line (Issue #52).
 * @param {Env} env
 */
export function adminPresent(env) {
  return protectionsPresent(env) || retiredAdminPresent(env);
}

/** Whether mhw's own admin layer is there, a Codex or Kiro file left for the owner aside. @param {Env} env */
export const protectionsPresent = (env) => exists(adminDropin(env)) || adminBaseUsed(env) || managedBriefOurs(env);

/** Whether the managed brief is one mhw wrote: an earlier release's uninstall leaves it behind. @param {Env} env */
function managedBriefOurs(env) {
  const text = readText(targets(managedRoot(env)).brief);
  return text !== null && isManaged(text);
}

/** Kiro's administration file. @param {Env} env */
export function kiroManaged(env) {
  return pathOf(managedRoot(env) + (darwin() ? '/Library/Application Support/Kiro' : '/etc/kiro') + '/managed-settings.json');
}

/** Whether an admin file mhw installed for Codex or Kiro, no longer supported, is still there. @param {Env} env */
export function retiredAdminPresent(env) {
  const req = codexRequirements(env);
  // A requirements file that is there and cannot be read may be ours: it counts as present, so the admin
  // --check runs and names it, rather than the view saying the admin layer is absent (PR #535 lens).
  if (unreadable(req, 'text')) return true;
  return [req, kiroManaged(env)].some((p) => (readText(p) || '').includes(MARKER));
}

/**
 * The release and commit the drop-in's stamp key names, or 'none'.
 * @param {Env} env
 */
export function adminStamp(env) {
  const [doc, state] = readJson(adminDropin(env));
  if (state !== 'read' || !isDict(doc) || !Object.hasOwn(/** @type {object} */ (doc), NAME)) return 'none';
  const value = /** @type {Record<string, unknown>} */ (doc)[NAME];
  if (typeof value !== 'string') return 'none';
  const m = /; (release: [^;]*; commit: [^;]*);/.exec(value);
  return m ? m[1] : 'none';
}

/**
 * global/permissions.json of this copy: the one source of the deny list, of what the admin layer sets beside it,
 * and of the short addition a machine without the admin layer needs.
 * @param {string} root the package or checkout root
 * @returns {{ defaultMode: string, disableBypassPermissionsMode: string, deny: Record<string, string[]>,
 *   denyWithoutAdminLayer: string[], ask: string[], autoMode: Record<string, string[]> }}
 */
export function permissionsSource(root) {
  return JSON.parse(fs.readFileSync(path.join(root, 'global', 'permissions.json'), 'utf8'));
}

/** The profile's own auto mode rules, written by hand beside its profile.json. */
export const PROFILE_AUTO_MODE = 'auto-mode.json';

/**
 * The auto mode prose the admin layer carries: the baseline's, then the profile's own (what its developer owes to
 * others is theirs to state). A profile only adds: it cannot take a rule of the baseline out. Throws on a file that is
 * there and cannot be used, so a rule its developer counts on is never dropped in silence.
 * @param {Record<string, string[]>} baseline autoMode of global/permissions.json @param {string} profile its directory, or ''
 * @returns {Record<string, string[]>}
 */
export function autoModeWith(baseline, profile) {
  const file = profile && path.join(profile, PROFILE_AUTO_MODE);
  if (!file || !exists(file)) return baseline;
  const bad = (/** @type {string} */ why) => new Error(PROFILE_AUTO_MODE + ' of the profile ' + why);
  let own;
  try {
    own = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    throw bad('is not readable JSON');
  }
  if (!isDict(own)) throw bad('is not a JSON object');
  const rules = Object.entries(/** @type {Record<string, unknown>} */ (own));
  for (const [list, texts] of rules) {
    if (!Object.hasOwn(baseline, list)) throw bad('has a key that is not one of ' + Object.keys(baseline).join(', '));
    if (!Array.isArray(texts) || !texts.every((t) => typeof t === 'string' && t.trim() && t !== '$defaults')) {
      throw bad('needs a list of texts, without "$defaults", in ' + list);
    }
  }
  const added = Object.fromEntries(rules);
  return Object.fromEntries(Object.entries(baseline).map(([list, texts]) => [list, [...texts, .../** @type {string[]} */ (added[list] ?? [])]]));
}

/** A brief mhw wrote, without its marker line and the blank line after it. @param {string} text */
const briefBody = (text) => text.split('\n').slice(2).join('\n');

/**
 * Whether the admin layer already carries exactly this baseline: mhw's file, whatever its stamp. Only then may the
 * user brief leave the baseline out; a file of someone else, or another release's text, keeps it in both.
 * @param {string} file the managed CLAUDE.md (targets(root).brief) @param {string} baseline global/AGENTS.md
 */
export function carriesBaseline(file, baseline) {
  const text = readText(file);
  return text !== null && isManaged(text) && briefBody(text) === baseline;
}

// "Read(path)" or "Bash(command)": the two tools the list names. A rule of another shape is one Claude Code
// would skip with a warning, so it stops the run instead.
const DENY_RULE = /^(?:Read|Bash)\([^()\s](?:[^()\n]*[^()\s])?\)$/;

/**
 * The deny list in file order, checked before anything is written: every rule well formed, and none twice.
 * @param {ReturnType<typeof permissionsSource>} src
 */
export function denyRules(src) {
  const rules = Object.values(src.deny ?? {}).flat();
  const all = [...rules, ...(src.denyWithoutAdminLayer ?? [])];
  const bad = all.find((r, i) => typeof r !== 'string' || !DENY_RULE.test(r) || all.indexOf(r) !== i);
  if (bad !== undefined) throw new Error('invalid deny rule: ' + String(bad));
  if (!rules.length) throw new Error('the deny list has no rule');
  return rules;
}

/**
 * The CONNECTOR ACTS line of mhw check: how many of the source's rules the installed Claude Code drop-in
 * carries. A report, never a status change: the admin --check fails on a drop-in that drifted, and no user-layer
 * copy exists, so without the admin layer nothing covers them.
 * @param {string} root the package or checkout root @param {Env} env @param {string} next the way to install it
 */
export function connectorActsLine(root, env, next) {
  const head = 'CONNECTOR ACTS  Claude Code: ';
  const state = adminState(env);
  if (state === 'absent') return head + 'admin layer NOT INSTALLED, and no user layer carries them; ' + next;
  if (state === 'unreadable') return head + 'admin layer not read; ' + next;
  const src = permissionsSource(root);
  const doc = /** @type {any} */ (readJson(adminDropin(env))[0]);
  /** @param {unknown} have @param {string[]} want */
  const carried = (have, want) => want.filter((r) => Array.isArray(have) && have.includes(r)).length;
  const n = [carried(doc.permissions?.ask, src.ask), 0];
  const want = [src.ask.length, 0];
  let autoMode;
  try {
    autoMode = autoModeWith(src.autoMode, overlayDir(env, root) ?? '');
  } catch (e) {
    return head + 'not compared: ' + (e instanceof Error ? e.message : String(e));
  }
  for (const [list, rules] of Object.entries(autoMode)) {
    const prose = rules.filter((r) => r !== '$defaults');
    n[1] += carried(doc.autoMode?.[list], prose);
    want[1] += prose.length;
  }
  return head + 'admin layer ' + n[0] + '/' + want[0] + ' ask rules, ' + n[1] + '/' + want[1] + ' prose rules'
    + (n[0] === want[0] && n[1] === want[1] ? '' : '; ' + next);
}

// Files an earlier release's admin layer installed for controls this release removed, by the name of the
// control (ADR-0028; ADR-0013, 2026-10-05). mhw install-admin --check reports them as STALE.
export const REMOVED_CONTROLS = /** @type {const} */ ([
  ['restart_guard.py', 'restart guard'],
  ['hitl-escalation-guard.sh', 'picker guard'],
  ['hitl.conf', "session intake (the picker guard's intake exception)"],
  ['breaking_glass.py', 'timed breaking-glass'],
  ['breaking-glass', 'timed breaking-glass'],
]);

const TARGET = ['OK', 'STAMP', 'DRIFT', 'MISSING', 'STALE', 'REFUSE', 'SKIP'];
const ENTRY = ['STALE', 'DRIFT', 'MISSING', 'STAMP', 'REFUSE'];

/**
 * re.match(r"(K1|K2|...)\s", line): the keyword when the line starts with one followed by whitespace.
 * @param {string} line
 * @param {readonly string[]} words
 */
export function leadingWord(line, words) {
  for (const w of words) {
    if (line.startsWith(w) && isPyWs(Array.from(line.slice(w.length))[0])) return w;
  }
  return null;
}

/** The target lines install fixes: neither OK nor SKIP. @param {string[]} lines */
export function issues(lines) {
  return lines.filter((l) => leadingWord(l, TARGET) && !l.startsWith('OK') && !l.startsWith('SKIP')).length;
}

/**
 * re.match(r"(STALE|DRIFT|MISSING|STAMP|REFUSE)\s+(.*?)(?::\s.*| \([^()]*\))?$", line) -> [kind, entry].
 * @param {string} line
 * @returns {[string, string] | null}
 */
export function entryOf(line) {
  const kind = leadingWord(line, ENTRY);
  if (!kind) return null;
  const cps = Array.from(line.slice(kind.length));
  let i = 0;
  while (i < cps.length && isPyWs(cps[i])) i++;
  const rest = cps.slice(i);
  for (let k = 0; k <= rest.length; k++) {
    const tail = rest.slice(k);
    const t = tail.join('');
    if (!tail.length || (tail[0] === ':' && isPyWs(tail[1])) || /^ \([^()]*\)$/.test(t)) return [kind, rest.slice(0, k).join('')];
  }
  return null;
}

/**
 * -> [{kind: [file name]}, [removed control]] from mhw install-admin --check output.
 * @param {string[]} lines
 * @returns {[Record<string, string[]>, string[]]}
 */
export function adminFindings(lines) {
  /** @type {Record<string, string[]>} */
  const entries = {};
  /** @type {string[]} */
  const removed = [];
  for (const line of lines) {
    const m = entryOf(line);
    if (!m) continue;
    const name = baseName(m[1].replace(/\/+$/, '')) || m[1];
    (entries[m[0]] ||= []).push(name);
    if (m[0] === 'STALE') {
      for (const [file, control] of REMOVED_CONTROLS) {
        if (name === file && !removed.includes(control)) removed.push(control);
      }
    }
  }
  /** @type {string[]} */
  const order = REMOVED_CONTROLS.map(([, c]) => c);
  removed.sort((a, b) => order.indexOf(a) - order.indexOf(b));
  return [entries, removed];
}

/**
 * The lines that name what differs in the admin layer, each entry and removed control by name, and the
 * exact next step. Empty when the admin --check exits 0 with nothing to fix.
 * @param {string[]} lines
 * @param {number} code
 * @param {string} prefix
 * @param {{ source: string, next: string }} words SOURCE_NAME and ADMIN_NEXT
 */
export function adminReport(lines, code, prefix, words) {
  if (code === 0 && issues(lines) === 0) return [];
  const [entries, removed] = adminFindings(lines);
  const count = Math.max(issues(lines), 1);
  const out = [prefix + 'the admin layer differs from ' + words.source + ': ' + count + ' target(s)'];
  for (const kind of ENTRY) {
    if (entries[kind]?.length) out.push(prefix + kind + ' ' + entries[kind].join(', '));
  }
  if (removed.length) out.push(prefix + 'removed controls still installed: ' + removed.join(', '));
  out.push(prefix + words.next);
  return out;
}
