// The admin layer's paths and file lists, moved out of src/commands/install-admin.js (#550) so `phw install`
// can name them in its write journal without importing the admin installer (which reaches a vendored
// package, off the hook path: test/deps-graph.test.js). install-admin.js re-exports every name here.
// node: modules only.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { NAME, isManaged, markerLine, profileField, decodeProfile } from './marker.js';

export const DROPIN = '50-' + NAME + '.json';
// The fixed-pattern check (#588) in Node: a root-owned copy of the hook's own JavaScript, so no process
// running as the owner can change THOSE files. It does NOT make the admin layer's hook root-owned end to end:
// it runs the node `phw install-user` found (see install-admin.js's header). The script imports the core copy
// (hook/src/lib). Until #600 the copy also held `phw hook prompt`'s entry and module (hook/src/commands/);
// both are LEGACY now.
export const HOOK_FILES = ['hook/package.json', 'hook/src/lib/clean.js', 'hook/src/lib/clean-unicode.js', 'hook/src/hooks/pattern-check.js'];
export const FILES = ['clipboard.conf', ...HOOK_FILES];
// Removed by ADR-0028 (restart guard, switches) and by ADR-0013's 2026-10-05 amendment (HITL picker guard),
// the Python hook core (#488), and `phw hook prompt`'s entry and module (#600); an earlier --apply installed
// them. Deleted by --apply and --remove, reported by --check.
export const LEGACY = ['restart_guard.py', 'breaking_glass.py', 'hitl-escalation-guard.sh', 'hitl.conf', 'clipboard_guard.py',
  'hook/src/commands/hook-entry.js', 'hook/src/commands/hook-prompt.js'];

/**
 * The paths of the admin layer under root (empty on a real run).
 * @param {string} root
 */
export function targets(root) {
  const darwin = os.type() === 'Darwin';
  const base = root + (darwin ? '/Library/Application Support/' : '/etc/') + NAME;
  const claudeDir = root + (darwin ? '/Library/Application Support/ClaudeCode' : '/etc/claude-code') + '/managed-settings.d';
  return {
    base,
    bin: base + '/bin',
    switches: base + '/breaking-glass',
    claudeDir,
    claude: claudeDir + '/' + DROPIN,
    // The baseline every developer gets, as Claude Code's managed CLAUDE.md: a session loads it before any other brief.
    brief: path.posix.dirname(claudeDir) + '/CLAUDE.md',
    codex: root + '/etc/codex/requirements.toml',
    kiro: root + (darwin ? '/Library/Application Support/Kiro/managed-settings.json' : '/etc/kiro/managed-settings.json'),
  };
}

// What the profile adds to the admin layer is here, beside the paths, so the release risk rule covers it.

/** The word for the profile in this copy's own overlay/: a copy's path is never recorded for it. */
export const REPOSITORY = 'repository';

/**
 * value: 'none', 'repository' or a folder, as WORKSTATION_OVERLAY and the brief's field say it; null when it is not
 * known. dir: the profile's folder, or null for none. from: what said it. problem: why a recorded profile cannot be
 * used, in words.
 * @typedef {{ value: string | null, dir: string | null, from: 'variable' | 'brief' | 'new' | 'unknown', problem?: string }} Profile
 */

/** @param {string} value @param {string} root @param {Profile['from']} from @returns {Profile} */
function profileOf(value, root, from) {
  if (value === 'none' || value === '') return { value: 'none', dir: null, from };
  return { value, dir: value === REPOSITORY ? path.join(root, 'overlay') : value, from };
}

/** @param {string} p */
function textOf(p) {
  try {
    return fs.readFileSync(p, 'utf8');
  } catch {
    return null;
  }
}

/** Whether something other than the brief says phw was installed here: its clipboard.conf or its admin layer. */
function otherTrace(/** @type {Record<string, string | undefined>} */ env) {
  const data = (env.XDG_DATA_HOME || env.HOME + '/.local/share') + '/' + NAME;
  const conf = env.HOME === undefined ? null : textOf(data + '/clipboard.conf');
  if (conf !== null && isManaged(conf)) return true;
  const t = targets(env.WORKSTATION_MANAGED_ROOT || '');
  const brief = textOf(t.brief);
  if (brief !== null && isManaged(brief)) return true;
  if (fs.existsSync(t.claude)) return true;
  try {
    // The copies of the Codex and Kiro files an install removed are kept there, and are no install.
    return fs.readdirSync(t.base).some((n) => n !== 'retired-harnesses');
  } catch {
    return false;
  }
}

/**
 * The profile this machine is installed with, the variable aside: the `profile:` field of the installed brief. A
 * brief of an earlier release has no field, and took this copy's overlay/ when its source says so. With no brief of
 * phw's, another trace of an install makes it not known; with no trace at all it is none.
 * @param {Record<string, string | undefined>} env @param {string} root the package or checkout root @returns {Profile}
 */
export function installedProfile(env, root) {
  const text = env.HOME === undefined ? null : textOf(env.HOME + '/.claude/CLAUDE.md');
  if (text === null || !isManaged(text)) {
    return otherTrace(env) ? { value: null, dir: null, from: 'unknown' } : profileOf('none', root, 'new');
  }
  const line = /** @type {string} */ (markerLine(text));
  const field = profileField(line);
  if (field === null) return profileOf(/; source: [^;]*\+ overlay;/.test(line) ? REPOSITORY : 'none', root, 'brief');
  const value = decodeProfile(field);
  if (value === null) return { value: null, dir: null, from: 'brief', problem: 'the profile field of ~/.claude/CLAUDE.md cannot be read: ' + JSON.stringify(field) };
  const found = profileOf(value, root, 'brief');
  if (found.dir !== null && !fs.statSync(found.dir, { throwIfNoEntry: false })?.isDirectory()) {
    return { ...found, dir: null, problem: 'the profile this machine was installed with is not a folder here: ' + found.dir };
  }
  return found;
}

/**
 * The profile to use: WORKSTATION_OVERLAY when it is set, else the installed one. Every command calls it once, at its
 * entry, and gives its children the value in the variable: a child in a throwaway home sees no installed brief.
 * @param {Record<string, string | undefined>} env @param {string} root @returns {Profile}
 */
export function resolveProfile(env, root) {
  const value = env.WORKSTATION_OVERLAY;
  return value === undefined ? installedProfile(env, root) : profileOf(value, root, 'variable');
}

/** What to do about a recorded profile that cannot be used. @param {string} problem */
export const profileRefusal = (problem) => problem + '. Put it back, name another with WORKSTATION_OVERLAY=DIR or =repository, '
  + 'or set WORKSTATION_OVERLAY=none for no profile. Nothing was changed';

/** What install and update say when the profile is not known. */
export const PROFILE_UNKNOWN = 'phw was installed here and its brief is gone, so the profile it was installed with is not known. '
  + 'Name one: WORKSTATION_OVERLAY=DIR, =repository (overlay/ of this copy of phw, its owner\'s own) or =none. Nothing was changed';

/**
 * The overlay directory, or null for none: the folder of the resolved profile.
 * @param {Record<string, string | undefined>} env @param {string} root the package or checkout root
 */
export function overlayDir(env, root) {
  return resolveProfile(env, root).dir;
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
  // lstat, not exists: a broken link is a file that cannot be read, never a profile without one.
  if (!file || !fs.lstatSync(file, { throwIfNoEntry: false })) return baseline;
  const bad = (/** @type {string} */ why) => new Error(PROFILE_AUTO_MODE + ' of the profile ' + why);
  let own;
  try {
    own = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    throw bad('is not readable JSON');
  }
  if (own === null || typeof own !== 'object' || Array.isArray(own)) throw bad('is not a JSON object');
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
