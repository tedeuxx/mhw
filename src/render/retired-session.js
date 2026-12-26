// Takes out what an earlier release installed for local container sessions, which phw no longer has: the session
// launcher's six files in <data dir>/session and the session-mode record, <data dir>/local-overlay/session.local.json.
// retired-harnesses.js runs it after its own cleanup, in the same modes and into the same directory of copies.
//
// - A launcher file goes when it carries phw's marker and, where the write journal says what phw wrote there, holds
//   exactly that. One the owner edited and one without the marker are left and named.
// - The record has no marker. It goes when it holds the two keys phw writes and nothing else; any other content stays.
// - A stage under <data dir>/session/firewall is a killed container session's copy of the system-wide protections, or
//   that of a session still running, which phw cannot tell apart. Install leaves it, and pre-push.js, which such a
//   session has mounted, and names both; uninstall removes them.
//
// Every file is copied first, 0600 (src/lib/retire-files.js). A symbolic link is never followed. The image and the login
// volumes are the container runtime's, not files here: a run that removes a file prints the commands. node: modules only.
import fs from 'node:fs';
import path from 'node:path';
import { isManaged } from '../lib/marker.js';
import { digest, writtenDigests } from '../lib/journal.js';
import { Changed, lstat, readStrict, linked, applyChange, copyName } from '../lib/retire-files.js';
import { SESSION_LEFT } from '../lib/retired.js';

/** @typedef {Record<string, string | undefined>} Env */
/** @typedef {{ file: string, text: null, base: string | null, unsure?: boolean }} Gone */
/** @typedef {{ file: string, why: string }} Left */

/** The files earlier releases put in <data dir>/session. */
export const SESSION_FILES = Object.freeze(['package.json', 'launcher.js', 'record.js', 'runtime.js', 'pre-push.js', 'Containerfile']);
/** The whole record, as phw wrote it. */
const RECORD = /^\{"session_mode":"(host|container)","container_runtime":"[a-z][a-z0-9-]{0,31}"\}\n$/;
const CLOSED = 'cannot be read, so phw does not know what it holds; it may be a container session\'s copy of the protections';
const LINK = 'reached through a symbolic link, so it is not touched';
const IN_RUNTIME = 'If you ever started a container session, the container runtime still holds its image and its login volumes, '
  + 'and those keep a signed-in session. phw does not remove them. With podman (or docker): podman image rm localhost/mhw-session, '
  + 'podman volume rm mhw-login-claude mhw-login-gh mhw-login-codex mhw-login-kiro';

/** @param {string} d */
const names = (d) => {
  try {
    return lstat(d)?.isDirectory() ? fs.readdirSync(d).sort() : [];
  } catch {
    return [];
  }
};

/** Every entry below a directory that is not a directory itself. @param {string} d @returns {string[]} */
const below = (d) => names(d).flatMap((n) => (lstat(d + '/' + n)?.isDirectory() ? below(d + '/' + n) : [d + '/' + n]));

/** Whether a directory, or one below it, cannot be listed, so what it holds is not known. @param {string} d @returns {boolean} */
const unlisted = (d) => {
  if (!lstat(d)?.isDirectory()) return false;
  try {
    return fs.readdirSync(d).some((n) => unlisted(d + '/' + n));
  } catch {
    return true;
  }
};

/** @param {string} dataDir */
const stagesIn = (dataDir) => names(dataDir + '/session/firewall').filter((n) => n.startsWith('mhw-session-')).map((n) => dataDir + '/session/firewall/' + n);

/** @typedef {{ own: Gone[], left: Left[] }} Judged what goes and what stays */
/** @typedef {{ d: string, link: boolean, files: string[], closed: boolean }} Stage one session's copy of the protections */

/**
 * One file phw may have written in the session directory.
 * @param {string} file @param {Map<string, Set<string>>} written what the journal says phw wrote @param {boolean} inUse
 * @param {Judged} out
 */
function judgeFile(file, written, inUse, { own, left }) {
  const st = lstat(file);
  if (!st) return;
  if (st.isSymbolicLink()) {
    left.push({ file, why: LINK });
    return;
  }
  const read = st.isFile() ? readStrict(file) : null;
  if (!read || !isManaged(read.text)) left.push({ file, why: 'without phw\'s mark, or not readable' });
  else if (inUse && file.endsWith('/pre-push.js')) left.push({ file, why: 'a container session that is still running may use it; install removes it once the copy under session/firewall is gone' });
  else {
    const known = written.get(path.resolve(file));
    if (known && !known.has(read.sha)) left.push({ file, why: 'changed since phw wrote it; delete it when you no longer need it' });
    else own.push({ file, text: null, base: read.sha, unsure: !known });
  }
}

/** @param {string} mode @param {Stage} stage @param {Judged} out */
function judgeStage(mode, { d: file, link, files, closed }, { own, left }) {
  if (link) {
    left.push({ file, why: LINK });
    return;
  }
  if (closed) left.push({ file, why: CLOSED });
  if (mode !== 'uninstall') {
    if (files.length && !closed) left.push({ file, why: 'phw\'s copy of its protections for a container session; delete it once no container session is running' });
  } else {
    for (const f of files) {
      if (lstat(f)?.isFile()) own.push({ file: f, text: null, base: digest(f) });
      else left.push({ file: f, why: LINK });
    }
  }
}

/** The session directory. @param {string} mode @param {Env} env @param {string} dataDir @param {Judged} out */
function judgeSession(mode, env, dataDir, out) {
  const dir = dataDir + '/session';
  if (lstat(dir)?.isSymbolicLink()) {
    out.left.push({ file: dir, why: LINK });
    return;
  }
  const stages = stagesIn(dataDir).map((d) => ({ d, link: lstat(d)?.isSymbolicLink() === true, files: below(d), closed: unlisted(d) }));
  const linkedStages = lstat(dir + '/firewall')?.isSymbolicLink() === true;
  // One that cannot be listed counts as a copy in use; the directory of stages itself too.
  const closedStages = !linkedStages && !stages.length && unlisted(dir + '/firewall');
  const maybeRunning = linkedStages || closedStages || stages.some((s) => s.link || s.closed || s.files.length);
  const written = names(dir).length ? writtenDigests(env) : new Map();
  for (const n of SESSION_FILES) judgeFile(dir + '/' + n, written, mode !== 'uninstall' && maybeRunning, out);
  if (linkedStages) out.left.push({ file: dir + '/firewall', why: LINK });
  if (closedStages) out.left.push({ file: dir + '/firewall', why: CLOSED });
  for (const s of stages) judgeStage(mode, s, out);
}

/** The session-mode record. @param {string} dataDir @param {Judged} out */
function judgeRecord(dataDir, { own, left }) {
  const file = dataDir + '/local-overlay/session.local.json';
  if (!lstat(file)) return;
  if (linked(file, [dataDir])) {
    left.push({ file, why: LINK });
    return;
  }
  const read = readStrict(file);
  if (read && RECORD.test(read.text)) own.push({ file, text: null, base: read.sha });
  else left.push({ file, why: 'not the content phw writes there; nothing reads it now, delete it when you no longer need it' });
}

/**
 * What goes and what stays. @param {string} mode @param {Env} env @param {string} dataDir
 * @returns {Judged}
 */
function plan(mode, env, dataDir) {
  /** @type {Judged} */
  const out = { own: [], left: [] };
  judgeSession(mode, env, dataDir, out);
  judgeRecord(dataDir, out);
  return out;
}

/** A directory and those below it, the deepest first; a link is not one. @param {string} d @returns {string[]} */
const dirs = (d) => (lstat(d)?.isDirectory() ? [...names(d).flatMap((n) => dirs(d + '/' + n)), d] : []);

/** Remove the session directories that are empty now; one that holds anything stays. @param {string} dataDir */
function sweep(dataDir) {
  const dir = dataDir + '/session';
  if (!lstat(dir)?.isDirectory()) return;
  for (const d of [...stagesIn(dataDir).flatMap(dirs), dir + '/firewall', dir]) {
    try {
      fs.rmdirSync(d);
    } catch {
      // not there, or not empty
    }
  }
}

/** The check line; 1 when install would remove something. @param {Judged} plan @param {Env} env @param {(line: string) => void} say */
function sayCheck({ own, left }, env, say) {
  const cmd = (env.PHW_CMD || './phw') + ' install';
  const kept = left.length ? left.length + ' item(s) left for you: ' + left.map((l) => l.file + ' (' + l.why + ')').join(', ') : '';
  if (own.length) say('STALE   ' + SESSION_LEFT + own.length + ' file(s) an earlier release installed; ' + cmd + ' clears them' + (kept ? '; ' + kept : ''));
  else if (kept) say('NOTE    ' + SESSION_LEFT + kept);
  return own.length ? 1 : 0;
}

/** Say what was removed and where its copy is. @param {Gone[]} done @param {string} dir @param {(line: string) => void} say */
function sayDone(done, dir, say) {
  say('RETIRED ' + done.length + ' file(s) phw had installed for local container sessions removed (the session launcher, the session-mode record); '
    + 'sessions run on this machine directly, without a container around them');
  const unsure = done.filter((c) => c.unsure);
  if (unsure.length) {
    say('RETIRED no record says what phw wrote in ' + unsure.length + ' of them, so an edit of yours there cannot be told; look in the copy: '
      + unsure.map((c) => c.file).join(', '));
  }
  say('RETIRED a copy of each, as it was, is kept in ' + dir + ' (0600; delete it when you no longer need it)');
  say('RETIRED ' + IN_RUNTIME);
}

/**
 * @param {string} mode install, uninstall, check or dry-run @param {Env} env @param {(line: string) => void} say
 * @param {{ home: string, dataDir: string, copies: () => string }} at copies gives the run's directory of copies
 * @returns {number} 0 nothing to do or done, 1 install would clean something (check), 3 a file could not be removed
 */
export function retireSession(mode, env, say, { home, dataDir, copies }) {
  const { own, left } = plan(mode, env, dataDir);
  if (mode === 'check') return sayCheck({ own, left }, env, say);
  if (mode === 'dry-run') {
    for (const c of own) say('WOULD REMOVE ' + c.file + ' (local container sessions are removed)');
    for (const l of left) say('LEFT    ' + l.file + ': ' + l.why);
    return 0;
  }
  /** @type {Gone[]} */
  const done = [];
  /** @type {Left[]} */
  const failed = [];
  let dir = '';
  for (const c of own) {
    try {
      dir ||= copies();
      applyChange(c, path.join(dir, copyName(home, c.file)), env, [dataDir]);
      done.push(c);
      say('REMOVED ' + c.file);
    } catch (e) {
      failed.push({ file: c.file, why: e instanceof Changed ? e.message : 'could not be removed (' + (/** @type {NodeJS.ErrnoException} */ (e).code || 'error') + ')' });
    }
  }
  sweep(dataDir);
  if (done.length) sayDone(done, dir, say);
  for (const l of [...left, ...failed]) say('LEFT    ' + l.file + ': ' + l.why);
  return failed.length ? 3 : 0;
}
