// The roll-back of an install run that stopped part-way (#551, slice (b) of #428). `mhw install` offers it,
// after one confirmation, when the newest run in the write journal (src/lib/journal.js) stopped part-way:
// every file the run touched goes back to its digest before the run's first write to it, from the backups
// the run recorded, and each is verified by its digest afterwards.
//
// What it restores, per target (a path the run recorded an intent for, or a backup the run created):
//   - absent before the run: the file is removed;
//   - present before: its bytes come from any file the run recorded with that digest (a backup, in practice),
//     read and checked before anything is written;
//   - already as before: nothing to do.
// What it leaves, and says so: a file whose content is not one the run recorded for it (changed after the
// run stopped: never overwritten); a file whose earlier content has no backup; the system-wide files root
// wrote (op "apply": no backup, and rolling back protections is not this command's to do). Directories and
// modes are not in the journal, so a directory the run made stays. node: modules only.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { readRun, digest, append } from './journal.js';

/** @typedef {import('./journal.js').Entry} Entry */
/**
 * @typedef {{ path: string, before: string | null, action: 'unchanged' | 'remove' | 'restore' | 'left', why?: string,
 *   content?: Buffer, mode?: number }} Target
 * @typedef {{ targets: Target[], admin: string[] }} Plan
 * @typedef {Target & { ok: boolean }} Result
 */

/** True when the process is alive (or exists and is not ours to signal). @param {number} pid */
export function pidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0 || pid === process.pid) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return /** @type {NodeJS.ErrnoException} */ (e).code === 'EPERM';
  }
}

/** @param {string} p */
const lexists = (p) => {
  try {
    fs.lstatSync(p);
    return true;
  } catch {
    return false;
  }
};

/**
 * What a roll-back of the run in file would do, read-only except for reading the backups it will restore from
 * (their bytes are held, and checked against the digest they must restore).
 * @param {string} file the run's journal file
 * @returns {Plan}
 */
export function planRollback(file) {
  const entries = readRun(file);
  /** @type {Map<string, string | null>} the digest before the run's first write, per target */
  const first = new Map();
  /** @type {Map<string, Set<string | null>>} every digest the run recorded for a path */
  const seen = new Map();
  /** @type {Map<string, Set<string>>} digest -> files the run recorded holding it: the candidate sources */
  const holders = new Map();
  /** @type {Set<string>} */
  const admin = new Set();
  /** @type {Map<string, string>} backups the run made that it recorded no intent for (a move aside) */
  const made = new Map();
  /** @param {unknown} p @param {unknown} d */
  const note = (p, d) => {
    const key = String(p);
    if (!seen.has(key)) seen.set(key, new Set());
    seen.get(key)?.add(typeof d === 'string' ? d : null);
    if (typeof d === 'string') {
      if (!holders.has(d)) holders.set(d, new Set());
      holders.get(d)?.add(key);
    }
  };
  for (const e of entries) {
    if (typeof e.path !== 'string') continue;
    if (e.op === 'apply') {
      admin.add(e.path);
      continue;
    }
    if (e.event === 'intent') {
      if (!first.has(e.path)) first.set(e.path, typeof e.before === 'string' ? e.before : null);
      note(e.path, e.before);
    } else if (e.event === 'done' || e.event === 'failed') {
      note(e.path, e.after);
      if (typeof e.backup === 'string' && typeof e.backup_sha256 === 'string') {
        note(e.backup, e.backup_sha256);
        made.set(e.backup, e.backup_sha256);
      }
    }
  }
  // A backup the run made with no intent of its own did not exist before the run (a move aside picks a free
  // name; install-user records the removal of an earlier backup as its own intent).
  for (const [p] of made) if (!first.has(p)) first.set(p, null);
  /** @type {Target[]} */
  const targets = [];
  for (const [p, before] of first) targets.push(planOne(p, before, seen.get(p) || new Set(), holders));
  return { targets, admin: [...admin].filter((p) => digest(p) !== firstAdmin(entries, p)) };
}

/** The digest an admin file had before the run. @param {Entry[]} entries @param {string} p */
function firstAdmin(entries, p) {
  const e = entries.find((x) => x.event === 'intent' && x.path === p);
  return e && typeof e.before === 'string' ? e.before : null;
}

/**
 * @param {string} p @param {string | null} before @param {Set<string | null>} seen
 * @param {Map<string, Set<string>>} holders
 * @returns {Target}
 */
function planOne(p, before, seen, holders) {
  if (!path.isAbsolute(p)) return { path: p, before, action: 'left', why: 'not an absolute path' };
  const now = digest(p);
  if (now === before) return { path: p, before, action: 'unchanged' };
  // Never overwrite what someone changed after the run stopped: only content the run itself recorded.
  if (!seen.has(now)) return { path: p, before, action: 'left', why: 'changed after the run stopped; not touched' };
  if (before === null) return { path: p, before, action: 'remove' };
  for (const src of holders.get(before) || []) {
    try {
      const st = fs.statSync(src);
      if (!st.isFile()) continue;
      const content = fs.readFileSync(src);
      if (crypto.createHash('sha256').update(content).digest('hex') !== before) continue;
      return { path: p, before, action: 'restore', content, mode: st.mode & 0o777 };
    } catch {
      // gone or unreadable: the next holder
    }
  }
  return { path: p, before, action: 'left', why: 'no backup of its earlier content; `install` rewrites it' };
}

/**
 * Apply a plan and verify each target by its digest. A restore writes beside the target and renames over it
 * (through a symbolic link, it writes the file the link names, as the install did).
 * @param {Plan} plan
 * @returns {Result[]}
 */
export function applyRollback(plan) {
  return plan.targets.map((t) => {
    if (t.action === 'left') return { ...t, ok: false };
    try {
      if (t.action === 'remove') fs.unlinkSync(t.path);
      if (t.action === 'restore' && t.content) {
        if (lexists(t.path) && fs.lstatSync(t.path).isSymbolicLink()) {
          fs.writeFileSync(t.path, t.content);
        } else {
          fs.mkdirSync(path.dirname(t.path), { recursive: true });
          const tmp = t.path + '.rollback.' + process.pid;
          fs.writeFileSync(tmp, t.content, { mode: t.mode ?? 0o600 });
          fs.renameSync(tmp, t.path);
        }
      }
    } catch (e) {
      return { ...t, ok: false, why: 'could not be ' + (t.action === 'remove' ? 'removed' : 'restored') + ' (' + (/** @type {NodeJS.ErrnoException} */ (e).code || 'error') + ')' };
    }
    const ok = digest(t.path) === t.before;
    return ok ? { ...t, ok } : { ...t, ok, why: 'its digest after the roll-back is not the one before the run' };
  });
}

/**
 * Record the roll-back in the run's journal: "rolled-back" when every target verified and nothing was left,
 * else "partial". left counts the targets that did not verify plus adminLeft, the system-wide files left.
 * @param {string} file @param {Result[]} results @param {number} [adminLeft] @param {Date} [now]
 */
export function recordRollback(file, results, adminLeft = 0, now = new Date()) {
  const count = (/** @type {string} */ a) => results.filter((r) => r.ok && r.action === a).length;
  const left = results.filter((r) => !r.ok).length + adminLeft;
  const entry = {
    event: 'rollback', outcome: left ? 'partial' : 'rolled-back', restored: count('restore'), removed: count('remove'),
    unchanged: count('unchanged'), left, ended: now.toISOString(),
  };
  append(file, entry);
  return entry;
}
