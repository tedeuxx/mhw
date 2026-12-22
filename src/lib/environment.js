// What `mhw install` detects about the machine it runs on: whether it runs as root, whether an admin layer
// exists there, and whether it runs in a Claude Code cloud VM (CLAUDE_CODE_REMOTE=true). There is no option: the
// same command installs on a laptop and in a cloud VM. Read-only. node: modules only.

/** @typedef {Record<string, string | undefined>} Env */

/**
 * True where the admin layer exists: macOS and Linux (WSL included). A Windows node, the one Git Bash runs
 * (#606, ADR-0055), has none. @param {string} [platform] tests only
 */
export function adminSupported(platform = process.platform) {
  return platform === 'darwin' || platform === 'linux';
}

/** What install and status say where there is no admin layer to install (#606). */
export const NO_ADMIN_HERE = 'no admin layer on Windows outside WSL (run mhw under WSL for it; ADR-0055)';

/**
 * The line install prints on Windows outside WSL, where the fixed-pattern check's hooks are not registered
 * (#606, ADR-0055). src/lib/lifecycle.js shows it without --verbose.
 */
export const WINDOWS_HOOKS_NOTE = 'NOTE    the fixed-pattern check\'s hooks are not registered on Windows outside WSL (#606, ADR-0055): '
  + 'run mhw under WSL for them; under Git Bash install writes the briefs, the deny floor, the allow list and the model defaults your overlay sets, '
  + 'and the working method with --method';

/** True in a Claude Code cloud VM: the vendor sets CLAUDE_CODE_REMOTE=true there. @param {Env} env */
export function remote(env) {
  return env.CLAUDE_CODE_REMOTE === 'true';
}

/**
 * True when this process runs as root (POSIX uid 0). Windows has no uid: never root here.
 * @param {() => number} [uid] tests only
 */
export function isRoot(uid) {
  const get = uid || (typeof process.getuid === 'function' ? process.getuid : null);
  return get !== null && get() === 0;
}
