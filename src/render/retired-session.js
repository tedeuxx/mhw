// Takes out what an earlier release installed for local container sessions, which mhw no longer has: the session
// launcher's six files in <data dir>/session and the session-mode record, <data dir>/local-overlay/session.local.json.
// retired-harnesses.js runs it after its own cleanup, in the same modes and into the same directory of copies.
//
// - A launcher file goes when it carries mhw's marker and, where the write journal says what mhw wrote there, holds
//   exactly that. One the owner edited and one without the marker are left and named.
// - The record has no marker. It goes when it holds the two keys mhw writes and nothing else; any other content stays.
// - A stage under <data dir>/session/firewall is a killed container session's copy of the system-wide protections, or
//   that of a session still running, which mhw cannot tell apart. Install leaves it, and pre-push.js, which such a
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
/** The whole record, as mhw wrote it. */
const RECORD = /^\{"session_mode":"(host|container)","container_runtime":"[a-z][a-z0-9-]{0,31}"\}\n$/;
const CLOSED = 'cannot be read, so mhw does not know what it holds; it may be a container session\'s copy of the protections';
const LINK = 'reached through a symbolic link, so it is not touched';
const IN_RUNTIME = 'If you ever started a container session, the container runtime still holds its image and its login volumes, '
  + 'and those keep a signed-in session. mhw does not remove them. With podman (or docker): podman image rm localhost/mhw-session, '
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

/**
 * What goes and what stays. @param {string} mode @param {Env} env @param {string} dataDir
 * @returns {{ own: Gone[], left: Left[] }}
 */
function plan(mode, env, dataDir) {
  /** @type {Gone[]} */
  const own = [];
  /** @type {Left[]} */
  const left = [];
  const dir = dataDir + '/session';
  if (lstat(dir)?.isSymbolicLink()) left.push({ file: dir, why: LINK });
  else {
    const stages = stagesIn(dataDir).map((d) => ({ d, link: lstat(d)?.isSymbolicLink() === true, files: below(d), closed: unlisted(d) }));
    const linkedStages = lstat(dir + '/firewall')?.isSymbolicLink() === true;
    // One that cannot be listed counts as a copy in use; the directory of stages itself too.
    const closedStages = !linkedStages && !stages.length && unlisted(dir + '/firewall');
    const maybeRunning = linkedStages || closedStages || stages.some((s) => s.link || s.closed || s.files.length);
    const written = names(dir).length ? writtenDigests(env) : new Map();
    for (const file of SESSION_FILES.map((n) => dir + '/' + n)) {
      const st = lstat(file);
      if (!st) continue;
      const read = st.isFile() ? readStrict(file) : null;
      if (st.isSymbolicLink()) left.push({ file, why: LINK });
      else if (!read || !isManaged(read.text)) left.push({ file, why: 'without mhw\'s mark, or not readable' });
      else if (mode !== 'uninstall' && maybeRunning && file.endsWith('/pre-push.js')) left.push({ file, why: 'a container session that is still running may use it; install removes it once the copy under session/firewall is gone' });
      else {
        const base = read.sha;
        const known = written.get(path.resolve(file));
        if (known && !known.has(base)) left.push({ file, why: 'changed since mhw wrote it; delete it when you no longer need it' });
        else own.push({ file, text: null, base, unsure: !known });
      }
    }
    if (linkedStages) left.push({ file: dir + '/firewall', why: LINK });
    if (closedStages) left.push({ file: dir + '/firewall', why: CLOSED });
    for (const { d: stage, link, files, closed } of stages) {
      if (link) {
        left.push({ file: stage, why: LINK });
        continue;
      }
      if (closed) left.push({ file: stage, why: CLOSED });
      if (mode !== 'uninstall') {
        if (files.length && !closed) left.push({ file: stage, why: 'mhw\'s copy of its protections for a container session; delete it once no container session is running' });
        continue;
      }
      for (const file of files) {
        if (lstat(file)?.isFile()) own.push({ file, text: null, base: digest(file) });
        else left.push({ file, why: LINK });
      }
    }
  }
  const record = dataDir + '/local-overlay/session.local.json';
  if (lstat(record)) {
    if (linked(record, [dataDir])) left.push({ file: record, why: LINK });
    else {
      const read = readStrict(record);
      if (read && RECORD.test(read.text)) own.push({ file: record, text: null, base: read.sha });
      else left.push({ file: record, why: 'not the content mhw writes there; nothing reads it now, delete it when you no longer need it' });
    }
  }
  return { own, left };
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

/**
 * @param {string} mode install, uninstall, check or dry-run @param {Env} env @param {(line: string) => void} say
 * @param {{ home: string, dataDir: string, copies: () => string }} at copies gives the run's directory of copies
 * @returns {number} 0 nothing to do or done, 1 install would clean something (check), 3 a file could not be removed
 */
export function retireSession(mode, env, say, { home, dataDir, copies }) {
  const { own, left } = plan(mode, env, dataDir);
  if (mode === 'check') {
    const cmd = (env.MHW_CMD || './mhw') + ' install';
    const kept = left.length ? left.length + ' item(s) left for you: ' + left.map((l) => l.file + ' (' + l.why + ')').join(', ') : '';
    if (own.length) say('STALE   ' + SESSION_LEFT + own.length + ' file(s) an earlier release installed; ' + cmd + ' clears them' + (kept ? '; ' + kept : ''));
    else if (kept) say('NOTE    ' + SESSION_LEFT + kept);
    return own.length ? 1 : 0;
  }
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
  if (done.length) {
    say('RETIRED ' + done.length + ' file(s) mhw had installed for local container sessions removed (the session launcher, the session-mode record); '
      + 'sessions run on this machine directly, without a container around them');
    const unsure = done.filter((c) => c.unsure);
    if (unsure.length) {
      say('RETIRED no record says what mhw wrote in ' + unsure.length + ' of them, so an edit of yours there cannot be told; look in the copy: '
        + unsure.map((c) => c.file).join(', '));
    }
    say('RETIRED a copy of each, as it was, is kept in ' + dir + ' (0600; delete it when you no longer need it)');
    say('RETIRED ' + IN_RUNTIME);
  }
  for (const l of [...left, ...failed]) say('LEFT    ' + l.file + ': ' + l.why);
  return failed.length ? 3 : 0;
}
