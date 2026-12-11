// The session-mode record (#620, ADR-0067): the workstation's default session mode and its container runtime,
// two keys in one file of the local overlay, <data dir>/local-overlay/session.local.json: the per-machine overlay
// beside the user layer (where the MCP definition lives), outside the package, so an npm update of mhw keeps it.
// `mhw install` writes it, `mhw uninstall` removes it, and the session launcher reads it.
//   {"session_mode": "host" | "container", "container_runtime": "podman" | "docker" | "other" | "none"}
// "other" is a runtime mhw has not mapped: the install records it, and the launcher refuses it by name rather
// than guess. "none" goes with host when no runtime was chosen. The file holds these two keys only.
// This file is copied beside the launcher by mhw install-user, so it imports nothing but node: modules.
import fs from 'node:fs';
import path from 'node:path';

export const SESSION_FILE = 'session.local.json';
export const MODES = Object.freeze(['host', 'container']);
/** Runtime names a record may hold. Mapped (with an adapter): podman and docker (./runtime.js). */
export const RUNTIME_NAME = /^[a-z][a-z0-9-]{0,31}$/;
export const DEFAULT = Object.freeze({ session_mode: 'host', container_runtime: 'none' });
/** Set by a scripted install (and by the npx copy for the installed mhw it runs with --yes): the answers. */
export const MODE_ENV = 'MHW_SESSION_MODE';
export const RUNTIME_ENV = 'MHW_CONTAINER_RUNTIME';

/** @typedef {{ session_mode: string, container_runtime: string }} SessionRecord */

/**
 * A record, or the reason it is not one.
 * @param {unknown} doc
 * @returns {SessionRecord | string}
 */
export function validRecord(doc) {
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) return 'not an object';
  const d = /** @type {Record<string, unknown>} */ (doc);
  if (typeof d.session_mode !== 'string' || !MODES.includes(d.session_mode)) return 'session_mode is not host or container';
  if (typeof d.container_runtime !== 'string' || !RUNTIME_NAME.test(d.container_runtime)) return 'container_runtime is not a runtime name';
  if (d.session_mode === 'container' && d.container_runtime === 'none') return 'container mode names no runtime';
  return { session_mode: d.session_mode, container_runtime: d.container_runtime };
}

/**
 * The local overlay directory: <XDG_DATA_HOME or HOME/.local/share>/personal-multi-harness-workstation-configuration/
 * local-overlay (src/lib/clean.js localOverlayDir, restated here because this file imports node: modules only).
 * @param {Record<string, string | undefined>} env
 */
export function recordDir(env) {
  const base = env.XDG_DATA_HOME || path.join(env.HOME || env.USERPROFILE || '', '.local', 'share');
  return path.join(base, 'personal-multi-harness-workstation-configuration', 'local-overlay');
}

/** @param {string | null} dir the local overlay directory, null for none */
export const recordPath = (dir) => (dir ? path.join(dir, SESSION_FILE) : null);

/**
 * The record in an overlay directory: { record } when valid, { absent: true } when there is no file, else
 * { error } naming why it was not read.
 * @param {string | null} dir
 * @returns {{ record: SessionRecord } | { absent: true } | { error: string }}
 */
export function readRecord(dir) {
  const p = recordPath(dir);
  if (!p) return { absent: true };
  let text;
  try {
    text = fs.readFileSync(p, 'utf8');
  } catch (e) {
    if (/** @type {NodeJS.ErrnoException} */ (e).code === 'ENOENT') return { absent: true };
    return { error: SESSION_FILE + ' not read' };
  }
  let doc;
  try {
    doc = JSON.parse(text);
  } catch {
    return { error: SESSION_FILE + ' is not JSON' };
  }
  const r = validRecord(doc);
  return typeof r === 'string' ? { error: SESSION_FILE + ': ' + r } : { record: r };
}

/** The file's bytes for a record. @param {SessionRecord} r */
export const recordText = (r) => JSON.stringify({ session_mode: r.session_mode, container_runtime: r.container_runtime }) + '\n';

/**
 * The answers a scripted install gives through MHW_SESSION_MODE and MHW_CONTAINER_RUNTIME: a record, null
 * when neither is set, or the reason they are refused.
 * @param {Record<string, string | undefined>} env
 * @returns {SessionRecord | null | string}
 */
export function fromEnv(env) {
  const mode = env[MODE_ENV];
  const runtime = env[RUNTIME_ENV];
  if (mode === undefined && runtime === undefined) return null;
  const r = validRecord({ session_mode: mode ?? 'host', container_runtime: runtime ?? 'none' });
  return typeof r === 'string' ? MODE_ENV + '/' + RUNTIME_ENV + ': ' + r : r;
}
