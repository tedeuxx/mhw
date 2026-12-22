// What the Codex and Kiro cleanup (retired-harnesses.js) needs of the renderer that wrote Kiro's permissions.yaml: the
// record of the deny rules it appended, how to find them, the header it wrote, and Kiro's own lock. The file is read by
// src/lib/yaml-subset.js. node: modules only.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Refuse } from '../lib/yaml-subset.js';
import { loads, isDict } from '../lib/py.js';
import { realpathLoose } from '../lib/confine.js';
import { NAME } from '../lib/marker.js';

const CAPS = ['shell', 'fs_read', 'fs_write'];
export const LOCK_WAIT = 3000; // milliseconds; Kiro holds its lock only for one read-modify-write

/**
 * @typedef {import('../lib/yaml-subset.js').Rule} Rule
 * @typedef {{ capability: string, match: string[] }} Entry
 * @typedef {Record<string, string | undefined>} Env
 */

/** The comment lines the renderer wrote above the document, without the one that carries the stamp. */
export const HEADER = new Set([
  '# The workstation deny floor for Kiro IDE and Kiro CLI V3 (ADR-0036). A deny wins over any allow in',
  '# any scope. Your own rules are kept; comments are not (the installer re-serialises this file).',
]);

/** Python == on JSON-shaped values (dict key order ignored). @param {unknown} a @param {unknown} b @returns {boolean} */
export function same(a, b) {
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => same(x, b[i]));
  }
  if (isDict(a) || isDict(b)) {
    if (!isDict(a) || !isDict(b)) return false;
    const o = /** @type {Record<string, unknown>} */ (a);
    const p = /** @type {Record<string, unknown>} */ (b);
    const ka = Object.keys(o);
    return ka.length === Object.keys(p).length && ka.every((k) => Object.hasOwn(p, k) && same(o[k], p[k]));
  }
  return a === b;
}

/** Path.home(): HOME (USERPROFILE on Windows), else the account's. @param {Env} env */
function home(env) {
  if (process.platform === 'win32') {
    if (env.USERPROFILE !== undefined) return env.USERPROFILE;
    if (env.HOMEPATH !== undefined) return (env.HOMEDRIVE || '') + env.HOMEPATH;
    return os.homedir();
  }
  return env.HOME === undefined ? os.homedir() : env.HOME;
}

/** @param {Env} env */
export const permissionsPath = (env) => path.join(home(env), '.kiro', 'settings', 'permissions.yaml');

/** The record of the rules an install appended. @param {Env} env */
export const ownedPath = (env) => path.join(env.XDG_DATA_HOME || path.join(home(env), '.local', 'share'), NAME, 'kiro-permissions-owned.json');

/** What that record holds, or null when it cannot be read. @param {Env} env @returns {{ appended: Entry[], created: boolean } | null} */
export function readOwned(env) {
  /** @type {any} */
  let doc;
  try {
    doc = loads(new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(fs.readFileSync(ownedPath(env))));
  } catch {
    return null;
  }
  if (!isDict(doc) || !Array.isArray(doc.appended)) return null;
  const appended = doc.appended.filter((/** @type {any} */ e) => isDict(e) && CAPS.includes(e.capability) && Array.isArray(e.match) && e.match.length
    && e.match.every((/** @type {unknown} */ p) => typeof p === 'string')).map((/** @type {Entry} */ e) => ({ capability: e.capability, match: [...e.match] }));
  return { appended, created: doc.created === true };
}

/** The deny rule install appended for entry: same capability, deny, no exclude, exactly entry's match list. @param {Rule} rule @param {Entry} entry */
const isOurs = (rule, entry) => rule.capability === entry.capability && rule.effect === 'deny' && !rule.exclude?.length
  && same(rule.match, entry.match);

/**
 * For each recorded entry, the index of its own rule, or null; each rule serves one entry at most. A rule
 * that also holds another pattern (his edit, or a consent pattern Kiro appended) is never taken.
 * @param {Rule[]} rules @param {Entry[]} appended @returns {Array<number | null>}
 */
export function matchEntries(rules, appended) {
  const claimed = new Set();
  return appended.map((entry) => {
    const i = rules.findIndex((r, j) => !claimed.has(j) && isOurs(r, entry));
    if (i < 0) return null;
    claimed.add(i);
    return i;
  });
}

/** @param {number} ms */
const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

/** @param {string} p */
const identity = (p) => {
  const st = fs.statSync(p, { bigint: true });
  return st.dev + ':' + st.ino;
};

/**
 * Run fn holding Kiro's own lock on p (proper-lockfile: a directory <real file>.lock made with mkdir,
 * which is atomic), taken with a short bounded wait. Still held after the wait: Refuse, nothing written.
 * No settings directory: no file, so no Kiro writer to wait for, and fn runs without a lock.
 * @template T
 * @param {string} p @param {Env} env @param {() => T} fn @param {string} [platform] tests pass their own
 * @returns {T}
 */
export function withKiroLock(p, env, fn, platform = process.platform) {
  const real = realpathLoose(p, { cwd: process.cwd(), env });
  if (!fs.existsSync(path.dirname(real))) return fn();
  const lock = real + '.lock';
  const deadline = performance.now() + LOCK_WAIT;
  for (;;) {
    try {
      fs.mkdirSync(lock, { mode: 0o700 });
      break;
    } catch (e) {
      const { code } = /** @type {NodeJS.ErrnoException} */ (e);
      // Windows answers EPERM while the directory of the holder before is still being deleted. A real refusal
      // looks the same, so at the deadline it is thrown as it is.
      const leaving = code === 'EPERM' && platform === 'win32';
      if (code !== 'EEXIST' && !leaving) throw e;
      if (performance.now() >= deadline) {
        if (leaving) throw e;
        throw new Refuse("Kiro's lock " + lock + ' is held (Kiro is writing the file, or a crashed writer left it); '
          + 'nothing written. Re-run when Kiro is idle; if no Kiro is running, remove that directory and re-run');
      }
      sleep(100);
    }
  }
  const mine = identity(lock);
  try {
    return fn();
  } finally {
    try {
      if (identity(lock) === mine) fs.rmdirSync(lock); // Kiro may have reclaimed it as stale: then it is Kiro's
    } catch {
      // gone, or not ours to remove
    }
  }
}
