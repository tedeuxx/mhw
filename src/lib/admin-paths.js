// The admin layer's paths and file lists, moved out of src/commands/install-admin.js (#550) so `mhw install`
// can name them in its write journal without importing the admin installer (which reaches a vendored
// package, off the hook path: test/deps-graph.test.js). install-admin.js re-exports every name here.
// node: modules only.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { NAME } from './marker.js';

export const DROPIN = '50-' + NAME + '.json';
// The fixed-pattern check (#588) in Node: a root-owned copy of the hook's own JavaScript, so no process
// running as the owner can change THOSE files. It does NOT make the admin layer's hook root-owned end to end:
// it runs the node `mhw install-user` found (see install-admin.js's header). The script imports the core copy
// (hook/src/lib). Until #600 the copy also held `mhw hook prompt`'s entry and module (hook/src/commands/);
// both are LEGACY now.
export const HOOK_FILES = ['hook/package.json', 'hook/src/lib/clean.js', 'hook/src/lib/clean-unicode.js', 'hook/src/hooks/pattern-check.js'];
export const FILES = ['clipboard.conf', ...HOOK_FILES];
// Removed by ADR-0028 (restart guard, switches) and by ADR-0013's 2026-10-05 amendment (HITL picker guard),
// the Python hook core (#488), and `mhw hook prompt`'s entry and module (#600); an earlier --apply installed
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

/**
 * The overlay directory, or null for none: WORKSTATION_OVERLAY, else this copy's own overlay/.
 * @param {Record<string, string | undefined>} env @param {string} root the package or checkout root
 */
export function overlayDir(env, root) {
  const value = env.WORKSTATION_OVERLAY;
  if (value === 'none' || value === '') return null;
  return value ?? path.join(root, 'overlay');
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
