// Taking out what an earlier release installed: how one file is read, judged reachable, copied and removed. The three
// cleanups share it: src/render/retired-harnesses.js (Codex and Kiro), retired-analytics.js and retired-session.js (the container
// sessions). A file is always copied first, 0600, into a directory of its own under <data dir>/retired-harnesses/, so no
// earlier copy is ever replaced; copies, writes and removals are recorded in the write journal. node: modules only.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { journaled, digest } from './journal.js';
import { privateCopy } from './private-copy.js';

/** @typedef {Record<string, string | undefined>} Env */

/** The file is not what it was when the cleanup was planned, so it is not touched. */
export class Changed extends Error {}

/** @param {string} p */
export function lstat(p) {
  try {
    return fs.lstatSync(p);
  } catch {
    return null;
  }
}

/** A file's text and digest, or null when it cannot be read as UTF-8. @param {string} file */
export function readStrict(file) {
  try {
    const raw = fs.readFileSync(file);
    return { text: new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(raw), sha: crypto.createHash('sha256').update(raw).digest('hex') };
  } catch {
    return null;
  }
}

/**
 * Whether the file, or a directory between it and the harness's own, is a symbolic link. The harness's own
 * directory may be one: mhw wrote through it.
 * @param {string} file @param {string[]} stops
 */
export function linked(file, stops) {
  const stop = stops.find((s) => file.startsWith(s + '/')) || path.dirname(file);
  for (let p = file; p !== stop && p.length > stop.length; p = path.dirname(p)) if (lstat(p)?.isSymbolicLink()) return true;
  return false;
}

/** A backup directory no run has used: <data dir>/retired-harnesses/<n>. @param {string} dataDir */
function backupDir(dataDir) {
  const base = path.join(dataDir, 'retired-harnesses');
  fs.mkdirSync(dataDir, { recursive: true }); // with the mode every other step gives it
  fs.mkdirSync(base, { recursive: true, mode: 0o700 });
  for (let n = 1; ; n++) {
    try {
      fs.mkdirSync(path.join(base, String(n)), { mode: 0o700 });
      return path.join(base, String(n));
    } catch (e) {
      if (/** @type {NodeJS.ErrnoException} */ (e).code !== 'EEXIST') throw e;
    }
  }
}

/** Remove the directories a removal left empty, up to and not including the harness's own. @param {string} file @param {string[]} stops */
export function prune(file, stops) {
  const stop = stops.find((s) => file.startsWith(s + '/'));
  if (!stop) return;
  for (let d = path.dirname(file); d !== stop && d.startsWith(stop + '/'); d = path.dirname(d)) {
    try {
      fs.rmdirSync(d);
    } catch {
      return;
    }
  }
}

/**
 * Back one file up, then write or remove it. Refuses a file that changed since the plan.
 * @param {{ file: string, text: string | null, base: string | null }} c @param {string} bak @param {Env} env @param {string[]} stops
 */
export function applyChange(c, bak, env, stops) {
  if (lstat(c.file)?.isFile() !== true || digest(c.file) !== c.base) throw new Changed('changed while mhw was running; run install again');
  fs.mkdirSync(path.dirname(bak), { recursive: true, mode: 0o700 });
  journaled('backup', bak, () => privateCopy(c.file, bak), { env });
  if (c.text === null) {
    journaled('remove', c.file, () => fs.unlinkSync(c.file), { env, backup: bak });
    prune(c.file, stops);
    return;
  }
  const { text } = c;
  journaled('write', c.file, () => {
    const tmp = c.file + '.new.' + process.pid;
    try {
      fs.writeFileSync(tmp, text, { mode: 0o600, flag: 'wx' });
      fs.chmodSync(tmp, fs.statSync(c.file).mode & 0o7777);
      fs.renameSync(tmp, c.file);
    } catch (e) {
      fs.rmSync(tmp, { force: true });
      throw e;
    }
  }, { env, backup: bak });
}

/**
 * The directory this run keeps its copies in, made when the first file needs it, so a run that changes nothing
 * leaves none and the cleanups of one run share one.
 * @param {string} dataDir @returns {() => string}
 */
export function copyDir(dataDir) {
  let dir = '';
  return () => (dir ||= backupDir(dataDir));
}

/**
 * Where a file's copy goes under the run's directory: the path below the home, or anywhere else (a CODEX_HOME) the
 * whole path, a drive letter as a name.
 * @param {string} home @param {string} file
 */
export function copyName(home, file) {
  const below = path.relative(home, file);
  return below.startsWith('..') || path.isAbsolute(below) ? path.join('root', path.resolve(file).replace(':', '')) : below;
}
