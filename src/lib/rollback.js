// The roll-back of an install run that stopped part-way (#551, slice (b) of #428). `mhw install` offers it,
// after one confirmation, when the newest run in the write journal (src/lib/journal.js) stopped part-way:
// every file the run touched goes back to its digest before the run's first write to it, from the backups
// the run recorded, and each is verified by its digest afterwards.
//
// What it restores, per target (a path the run recorded an intent for, or a backup the run created):
//   - absent before the run: the file is removed, after every restore, and never while it holds the earlier
//     content of a target that was not restored (lens B1 on PR #647);
//   - present before: its bytes come from any file the run recorded with that digest (a backup, in practice),
//     read and checked before anything is written;
//   - already as before: nothing to do.
// What it leaves, and says so: a file outside HOME and the XDG and Codex roots, on real paths (a parent
// reached through a symbolic link counts where it lands); a file whose content is not
// one the run recorded for it (changed after the run stopped: never overwritten), or that changed between
// the plan and the roll-back (each target is digested again just before it is touched); a file whose
// earlier content has no backup; the system-wide files root wrote (op "apply": no backup, and rolling back
// protections is not this command's to do). Only content is compared: directories, modes and symbolic links
// are not in the journal, so a directory the run made stays and a restore may leave a regular file where a
// link was. node: modules only.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { readRun, digest, append } from './journal.js';

/** @typedef {import('./journal.js').Entry} Entry */
/**
 * @typedef {{ path: string, before: string | null, action: 'unchanged' | 'remove' | 'restore' | 'left', why?: string,
 *   content?: Buffer, mode?: number, planned?: string | null }} Target
 *   planned: the target's digest when the plan was made; the roll-back touches it only while it still holds it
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
 * The directories a roll-back may touch: HOME, and the absolute XDG_CONFIG_HOME, XDG_DATA_HOME,
 * XDG_STATE_HOME and CODEX_HOME, where the user layer writes when they are set.
 * @param {Record<string, string | undefined>} env
 */
export function rollbackRoots(env) {
  return [env.HOME, env.XDG_CONFIG_HOME, env.XDG_DATA_HOME, env.XDG_STATE_HOME, env.CODEX_HOME]
    .filter((d) => typeof d === 'string' && path.isAbsolute(d) && path.resolve(d) !== path.parse(path.resolve(d)).root)
    .map((d) => realish(/** @type {string} */ (d)));
}

/**
 * A path with its nearest existing ancestor resolved through symbolic links, the rest appended: the bound is
 * on where a write would land, not on how the path is spelled (lens advisory on PR #647).
 * @param {string} p an absolute path
 */
export function realish(p) {
  let head = path.resolve(p);
  /** @type {string[]} */
  const rest = [];
  for (;;) {
    try {
      return path.join(fs.realpathSync(head), ...rest);
    } catch {
      const up = path.dirname(head);
      if (up === head) return path.resolve(p);
      rest.unshift(path.basename(head));
      head = up;
    }
  }
}

/**
 * True when the journal may be rolled back by this user: as root, only a journal root owns (a root process
 * restoring files named in a file another user can write would write wherever that user chose). An unknown
 * uid (Windows) or an unreadable journal: false only as root.
 * @param {string} file @param {number | undefined} [uid] this process's uid
 */
export function journalOwnerOk(file, uid = process.getuid?.()) {
  if (uid !== 0) return true;
  try {
    return fs.statSync(file).uid === 0;
  } catch {
    return false;
  }
}

/**
 * What a roll-back of the run in file would do, read-only except for reading the backups it will restore from
 * (their bytes are held, and checked against the digest they must restore).
 * @param {string} file the run's journal file
 * @param {Record<string, string | undefined>} env whose rollbackRoots bound the targets
 * @returns {Plan}
 */
export function planRollback(file, env) {
  const roots = rollbackRoots(env);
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
  for (const [p, before] of first) targets.push(planOne(p, before, seen.get(p) || new Set(), holders, roots));
  return { targets, admin: [...admin].filter((p) => digest(p) !== firstAdmin(entries, p)) };
}

/** The digest an admin file had before the run. @param {Entry[]} entries @param {string} p */
function firstAdmin(entries, p) {
  const e = entries.find((x) => x.event === 'intent' && x.path === p);
  return e && typeof e.before === 'string' ? e.before : null;
}

/**
 * @param {string} p @param {string | null} before @param {Set<string | null>} seen
 * @param {Map<string, Set<string>>} holders @param {string[]} roots
 * @returns {Target}
 */
function planOne(p, before, seen, holders, roots) {
  if (!path.isAbsolute(p)) return { path: p, before, action: 'left', why: 'not an absolute path' };
  // The target's parent on its real path (the target itself may be a link the install wrote through).
  const r = path.join(realish(path.dirname(p)), path.basename(p));
  if (!roots.some((d) => r.startsWith(d + path.sep))) {
    return { path: p, before, action: 'left', why: 'outside HOME and the XDG and Codex directories; not touched' };
  }
  const now = digest(p);
  if (now === before) return { path: p, before, action: 'unchanged', planned: now };
  // Never overwrite what someone changed after the run stopped: only content the run itself recorded.
  if (!seen.has(now)) return { path: p, before, action: 'left', why: 'changed after the run stopped; not touched' };
  if (before === null) return { path: p, before, action: 'remove', planned: now };
  for (const src of holders.get(before) || []) {
    try {
      const st = fs.statSync(src);
      if (!st.isFile()) continue;
      const content = fs.readFileSync(src);
      if (crypto.createHash('sha256').update(content).digest('hex') !== before) continue;
      return { path: p, before, action: 'restore', content, mode: st.mode & 0o777, planned: now };
    } catch {
      // gone or unreadable: the next holder
    }
  }
  // The session-mode record (#620) is the owner's answer, not a rendered file: an install keeps it, so say how to change it.
  if (path.basename(p) === 'session.local.json') {
    return { path: p, before, action: 'left', why: 'no backup of the earlier session-mode record; `install` in a terminal asks the questions again' };
  }
  return { path: p, before, action: 'left', why: 'no backup of its earlier content; `install` rewrites it' };
}

/**
 * Apply a plan and verify each target by its content digest, in two passes: every restore first, then the
 * removals. Each target is digested again just before it is touched and left when it changed since the plan
 * (an edit made while the question was open is never overwritten). A file to remove is kept, and left, while
 * it holds the earlier content of a target that did not end restored or unchanged: it may be that target's
 * only backup. A restore writes beside the target and renames over it (through a symbolic link, it writes
 * the file the link names, as the install did). Results come back in the plan's order.
 * @param {Plan} plan
 * @returns {Result[]}
 */
export function applyRollback(plan) {
  /** @type {Map<Target, Result>} */
  const out = new Map();
  /** @param {Target} t @param {string} why @returns {Result} */
  const left = (t, why) => ({ ...t, action: 'left', ok: false, why });
  for (const t of plan.targets) {
    if (t.action === 'remove') continue;
    if (t.action === 'left') out.set(t, { ...t, ok: false });
    else if (t.action === 'restore' && digest(t.path) !== t.planned) out.set(t, left(t, 'changed since the roll-back was planned; not touched'));
    else out.set(t, touch(t));
  }
  // The earlier contents not brought back: a file holding one of them is that target's last copy.
  const unrestored = new Set([...out.values()].filter((r) => !r.ok && r.before !== null).map((r) => r.before));
  for (const t of plan.targets) {
    if (t.action !== 'remove') continue;
    const now = digest(t.path);
    if (now !== t.planned) out.set(t, left(t, 'changed since the roll-back was planned; not touched'));
    else if (now !== null && unrestored.has(now)) out.set(t, left(t, 'kept: it holds the earlier content of a file that was not restored'));
    else out.set(t, touch(t));
  }
  return plan.targets.map((t) => /** @type {Result} */ (out.get(t)));
}

/** Restore or remove one target, then verify it. @param {Target} t @returns {Result} */
function touch(t) {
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
  return ok ? { ...t, ok } : { ...t, ok, why: 'its content digest after the roll-back is not the one before the run' };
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
