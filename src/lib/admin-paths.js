// The admin layer's paths and file lists, moved out of src/commands/install-admin.js (#550) so `mhw install`
// can name them in its write journal without importing the admin installer (which reaches a vendored
// package, off the hook path: test/deps-graph.test.js). install-admin.js re-exports every name here.
// node: modules only.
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
