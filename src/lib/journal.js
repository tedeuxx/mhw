// The write journal of `phw install` (#550, slice (a) of #428). One file per run, one JSON line per
// event, written as the run goes: paths and SHA-256 digests only, never a file's content.
//
//   {"event":"begin","schema":1,"command":"install","started":"<ISO time>","pid":N}
//   {"event":"intent","op":"write","path":"/abs/target","before":"<sha256>"|null}   before the write
//   {"event":"done","op":"write","path":"/abs/target","after":"<sha256>"|null,
//    "backup":"/abs/target.pmhwc-backup","backup_sha256":"<sha256>"}               after it (backup optional)
//   {"event":"failed","op":"write","path":"/abs/target","after":...,"error":"EACCES"} when it threw
//   {"event":"end","code":N,"outcome":"complete"|"partly"|"incomplete","ended":"<ISO time>"}
//   {"event":"rollback","outcome":"rolled-back"|"partial","restored":N,"removed":N,"unchanged":N,"left":N,
//    "ended":"<ISO time>"}                         appended by the roll-back of a stopped run (#551)
//   {"event":"superseded","by":"uninstall","ended":"<ISO time>"}   appended when uninstall removed the settings
//
// A run whose newest file has no "end" line, or ends "incomplete", stopped part-way; `phw status` names it,
// until a roll-back restores all of it or an uninstall supersedes it. `phw install` opens the run and hands
// its file to every step it runs in PHW_JOURNAL; a step with no PHW_JOURNAL (an installer run on its own, or
// by update or uninstall) records nothing. `phw install` offers to roll a stopped run back (#551,
// src/lib/rollback.js). node: modules only.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

/** The environment variable that names the open run's journal file (an absolute path). */
export const JOURNAL_ENV = 'PHW_JOURNAL';
/** The journal's line format. */
export const SCHEMA = 1;
/** How many runs are kept; older ones are pruned when a run opens. */
export const KEEP = 20;
const NAME = 'personal-multi-harness-workstation-configuration';
/** A run file's name: its UTC start to the millisecond, then the pid. */
export const RUN_FILE = /^\d{8}T\d{9}Z-\d+\.jsonl$/;

/** @typedef {Record<string, string | undefined>} Env */
/** @typedef {{ event: string, [k: string]: unknown }} Entry */

/**
 * The journal directory: ${XDG_STATE_HOME:-~/.local/state}/<project>/journal. A state directory, not the data
 * directory, so `phw uninstall`, which removes the data directory once it is empty, works as before (#550).
 * @param {Env} env
 */
export function journalDir(env) {
  // The XDG spec: a relative path in XDG_STATE_HOME is invalid and ignored.
  const x = env.XDG_STATE_HOME || '';
  const base = path.isAbsolute(x) ? x : (env.HOME || '') + '/.local/state';
  return path.join(base, NAME, 'journal');
}

/** The SHA-256 of a regular file's bytes, or null when there is none (absent, a directory, unreadable). @param {string} p */
export function digest(p) {
  try {
    if (!fs.statSync(p).isFile()) return null;
    return crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
  } catch {
    return null;
  }
}

/** The line a step prints when it cannot append to the journal; `phw install` shows it without --verbose. */
export const JOURNAL_NOTE = 'NOTE    write journal: ';

let warned = false;

/**
 * Append one entry to the journal file. A failure is said once on stderr and never stops the run: the
 * install matters more than its record, and the missing record is what the warning names.
 * @param {string} file @param {Entry} entry
 */
export function append(file, entry) {
  try {
    const fd = fs.openSync(file, fs.constants.O_WRONLY | fs.constants.O_APPEND | (fs.constants.O_NOFOLLOW || 0));
    try {
      fs.writeSync(fd, JSON.stringify(entry) + '\n');
    } finally {
      fs.closeSync(fd);
    }
  } catch (e) {
    if (!warned) {
      warned = true;
      const code = /** @type {NodeJS.ErrnoException} */ (e).code || 'error';
      fs.writeSync(2, JOURNAL_NOTE + file + ' could not be appended (' + code + '); this run is not fully recorded\n');
    }
  }
}

/** The open run's journal file from the environment, or '' when there is none. @param {Env} env */
export function runFile(env) {
  const f = env[JOURNAL_ENV] || '';
  return path.isAbsolute(f) ? f : '';
}

/** @param {Date} d */
const stampOf = (d) => d.toISOString().replace(/[-:.]/g, '');

/**
 * Open a new run: create the journal directory (0700) and the run file (0600, exclusively), write its
 * "begin" line, and prune the oldest runs beyond KEEP. The run file, or null with why it could not be opened.
 * @param {Env} env @param {string} command @param {Date} [now]
 * @returns {{ file: string } | { file: null, why: string }}
 */
export function openRun(env, command, now = new Date()) {
  const dir = journalDir(env);
  try {
    // The parents with the umask's mode, as the installer makes its directories; only the journal 0700.
    fs.mkdirSync(path.dirname(dir), { recursive: true });
    try {
      fs.mkdirSync(dir, { mode: 0o700 });
    } catch (e) {
      if (/** @type {NodeJS.ErrnoException} */ (e).code !== 'EEXIST') throw e;
    }
    const file = path.join(dir, stampOf(now) + '-' + process.pid + '.jsonl');
    const fd = fs.openSync(file, 'wx', 0o600);
    try {
      fs.writeSync(fd, JSON.stringify({ event: 'begin', schema: SCHEMA, command, started: now.toISOString(), pid: process.pid }) + '\n');
    } finally {
      fs.closeSync(fd);
    }
    prune(dir, file);
    return { file };
  } catch (e) {
    return { file: null, why: /** @type {NodeJS.ErrnoException} */ (e).code || String(e) };
  }
}

/** Remove the oldest run files beyond KEEP, never the one just opened. @param {string} dir @param {string} keep */
function prune(dir, keep) {
  const runs = fs.readdirSync(dir).filter((n) => RUN_FILE.test(n)).sort();
  for (const n of runs.slice(0, Math.max(0, runs.length - KEEP))) {
    if (path.join(dir, n) !== keep) fs.rmSync(path.join(dir, n), { force: true });
  }
}

/**
 * Close a run with its exit code and outcome.
 * @param {string} file @param {number} code @param {'complete' | 'partly' | 'incomplete'} outcome @param {Date} [now]
 */
export function closeRun(file, code, outcome, now = new Date()) {
  append(file, { event: 'end', code, outcome, ended: now.toISOString() });
}

/**
 * Run fn, a write to one or more station paths, recorded in the open run when there is one: an "intent" line
 * per path with its digest before, then a "done" line per path with its digest after (or "failed", and fn's
 * error is rethrown). Without an open run, fn just runs.
 * @template T
 * @param {string} op what the write is: write, restamp, remove, move-aside, merge, apply
 * @param {string | string[]} target @param {() => T} fn
 * @param {{ env?: Env, backup?: string | ((r: T) => string) }} [o] backup: the backup this write keeps (or a
 *   function of fn's result naming it), recorded with its digest when it exists after the write
 * @returns {T}
 */
export function journaled(op, target, fn, o = {}) {
  const file = runFile(o.env || process.env);
  if (!file) return fn();
  const paths = Array.isArray(target) ? target : [target];
  for (const p of paths) append(file, { event: 'intent', op, path: p, before: digest(p) });
  let r;
  try {
    r = fn();
  } catch (e) {
    const error = /** @type {NodeJS.ErrnoException} */ (e)?.code || 'error';
    for (const p of paths) append(file, { event: 'failed', op, path: p, after: digest(p), error });
    throw e;
  }
  const bak = typeof o.backup === 'function' ? o.backup(r) : o.backup;
  const bakSha = bak ? digest(bak) : null;
  for (const p of paths) {
    /** @type {Entry} */
    const entry = { event: 'done', op, path: p, after: digest(p) };
    if (bak && bakSha !== null) {
      entry.backup = bak;
      entry.backup_sha256 = bakSha;
    }
    append(file, entry);
  }
  return r;
}

/**
 * Parse one run file: its entries, malformed lines skipped. @param {string} file
 * @returns {Entry[]}
 */
export function readRun(file) {
  /** @type {Entry[]} */
  const out = [];
  let text = '';
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch {
    return out;
  }
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    try {
      const e = JSON.parse(line);
      if (e && typeof e === 'object' && typeof e.event === 'string') out.push(e);
    } catch {
      // a line cut by an interrupt
    }
  }
  return out;
}

/**
 * Every digest the kept runs recorded for a file phw wrote, per path. A path with digests whose content now
 * has none of them was changed by someone else since; a path with none is unknown.
 * @param {Env} env
 * @returns {Map<string, Set<string>>}
 */
export function writtenDigests(env) {
  /** @type {Map<string, Set<string>>} */
  const out = new Map();
  const dir = journalDir(env);
  /** @type {string[]} */
  let names = [];
  try {
    names = fs.readdirSync(dir).filter((n) => RUN_FILE.test(n));
  } catch {
    return out;
  }
  for (const n of names) {
    for (const e of readRun(path.join(dir, n))) {
      if (e.event !== 'done' || typeof e.path !== 'string' || typeof e.after !== 'string') continue;
      const p = path.resolve(e.path);
      const seen = out.get(p) || new Set();
      out.set(p, seen.add(e.after));
    }
  }
  return out;
}

/**
 * The newest run when it stopped part-way: no "end" line, or an end whose outcome is "incomplete". Null when
 * there is no run, the newest one finished, a roll-back restored all of it (#551) or an uninstall superseded
 * it. A run still going reads as incomplete too. pid is the run's process; left, the files a partial roll-back
 * could not restore (0 when none was tried).
 * @param {Env} env
 * @returns {{ file: string, started: string, writes: number, open: number, pid: number, left: number } | null}
 */
export function incompleteRun(env) {
  const dir = journalDir(env);
  let names = [];
  try {
    names = fs.readdirSync(dir).filter((n) => RUN_FILE.test(n)).sort();
  } catch {
    return null;
  }
  if (!names.length) return null;
  const file = path.join(dir, names[names.length - 1]);
  const entries = readRun(file);
  const end = entries.find((e) => e.event === 'end');
  if (end && end.outcome !== 'incomplete') return null;
  if (entries.some((e) => e.event === 'superseded' || (e.event === 'rollback' && e.outcome === 'rolled-back'))) return null;
  const rollback = entries.filter((e) => e.event === 'rollback').at(-1);
  const begin = entries.find((e) => e.event === 'begin');
  const done = entries.filter((e) => e.event === 'done').length;
  const intents = entries.filter((e) => e.event === 'intent').length;
  const settled = entries.filter((e) => e.event === 'done' || e.event === 'failed').length;
  return {
    file, started: typeof begin?.started === 'string' ? begin.started : 'unknown', writes: done, open: Math.max(0, intents - settled),
    pid: typeof begin?.pid === 'number' ? begin.pid : 0, left: typeof rollback?.left === 'number' ? rollback.left : 0,
  };
}

/**
 * Mark the newest run, when it stopped part-way, as superseded: `phw uninstall` removed the settings it
 * wrote, so there is nothing left to roll back or finish (lens advisory on PR #644).
 * @param {Env} env @param {string} by @param {Date} [now]
 */
export function supersede(env, by, now = new Date()) {
  const run = incompleteRun(env);
  if (run) append(run.file, { event: 'superseded', by, ended: now.toISOString() });
}
