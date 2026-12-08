// What `mhw install` detects about the machine it runs on (Issue #580; the owner's decision of 2026-12-05,
// "Detectar sozinho"): which agent harnesses are present, whether it runs as root, and whether it runs in a
// Claude Code cloud VM (CLAUDE_CODE_REMOTE=true). There is no option: the same command installs on a laptop
// and in a cloud VM, and configures only what is there.
//
//   Claude Code  always configured: its brief and settings are the floor every install carries.
//   Codex        present when `codex` is on PATH or its home (CODEX_HOME, else ~/.codex) is a directory.
//   Kiro         present when `kiro-cli` or `kiro` is on PATH or ~/.kiro is a directory.
//
// A harness found by neither is skipped: none of its files is written, and --check does not ask for them.
// A harness installed later is present on the next run, so `mhw check` names its files MISSING until
// `mhw install` runs again: the gap is reported, never silent. Read-only. node: modules only.
import fs from 'node:fs';
import path from 'node:path';
import { onPath } from './onpath.js';

/** @typedef {Record<string, string | undefined>} Env */

/** The harnesses install may skip, with the programs and the directory that say one is present. */
export const OPTIONAL = /** @type {const} */ (['codex', 'kiro']);

/** @param {string} p */
function isDir(p) {
  try {
    return fs.statSync(p).isDirectory();
  } catch {
    return false;
  }
}

/** @param {Env} env @param {string} home */
function evidence(env, home) {
  return {
    codex: { programs: ['codex'], dir: env.CODEX_HOME || path.join(home, '.codex') },
    kiro: { programs: ['kiro-cli', 'kiro'], dir: path.join(home, '.kiro') },
  };
}

/**
 * The optional harnesses found on this machine, and for each one absent why it reads as absent.
 * @param {Env} env @param {string} home
 * @returns {{ present: string[], absent: Array<{ harness: string, why: string }> }}
 */
export function harnesses(env, home) {
  const ev = evidence(env, home);
  /** @type {string[]} */
  const present = [];
  /** @type {Array<{ harness: string, why: string }>} */
  const absent = [];
  for (const h of OPTIONAL) {
    const { programs, dir } = ev[h];
    if (programs.some((p) => onPath(p, env)) || isDir(dir)) present.push(h);
    else absent.push({ harness: h, why: 'no ' + programs.join(' or ') + ' on PATH and no ' + dir });
  }
  return { present, absent };
}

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
