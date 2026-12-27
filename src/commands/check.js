// phw check (#494, S23 of #470), moved from global/workstation.py: exit non-zero when an installed target
// differs from this copy (the admin layer included, stamped or from an earlier release) or a required
// prerequisite is missing.
//
//   phw check                    the installers' --check, then the prerequisites (global/prerequisites.json)
//   phw check --verify           after an install, measure each check that needs no person
//                                (src/commands/verify.js, #429): only that section runs. It was `phw verify` until #596 (ADR-0057, the owner's ruling
//                                on #596: the CLI keeps six public commands).
//
// Read-only. It runs `phw install-user --check` on this node (global/install.sh until #503; its lines go
// straight to this process's stdout and stderr) and, when an admin layer of ours is on disk,
// `phw install-admin --check` on this node (global/install-managed.sh until #496), and names
// what differs there. The CONNECTOR ACTS line then says how many of the ask and prose rules in
// global/permissions.json the admin layer carries (ADR-0073). The profile is resolved once, at the entry
// (src/lib/admin-paths.js): a WORKSTATION_OVERLAY in the environment is validated and wins, else the installed one.
// The installers and the prerequisites read it from that variable. The exit code is the largest of the sections'. One route on
// every OS since #606 (ADR-0055): Windows runs it under WSL or Git Bash (`phw install-windows --check` until
// then). node: modules only.
import fs from 'node:fs';
import path from 'node:path';
import { managedRoot, runLines } from '../lib/readers/common.js';
import { adminInstalled, adminPresent, adminReport, connectorActsLine, issues } from '../lib/readers/admin.js';
import { runAbsolute } from '../lib/run.js';
import { projectThread, THREAD_NOTE } from '../lib/environment.js';
import { ROOT, words, npmNotes, stampIn, briefPaths, overlayOf, profileNote } from './status.js';
import { profileRefusal } from '../lib/admin-paths.js';
import { isLeftover } from '../lib/retired.js';
import * as prerequisites from '../lib/prerequisites.js';
import { removedOption } from '../lib/removed-options.js';
// A cycle with verify.js, which imports userCheck from here: neither module uses the other at load time.
import { verify, render as renderVerify, exitCode as verifyExit } from './verify.js';

/** @typedef {import('../lib/readers/common.js').Env} Env */
/** @typedef {(line: string) => void} Out */

/**
 * The user-layer installer's --check, run on this process's node: [exe, argv] (#503; global/install.sh until then).
 * @param {string[]} extra @param {Env} env @returns {[string, string[]]}
 */
export function userCheck(extra, env) {
  const args = [path.join(ROOT, 'bin', 'phw.js'), 'install-user', ...extra];
  if (managedRoot(env)) args.push('--managed-root=' + managedRoot(env));
  return [process.execPath, args];
}

/**
 * `phw install-admin`'s argv on this node (#496; global/install-managed.sh until then): [node, args].
 * @param {string[]} extra @param {Env} env
 * @returns {[string, string[]]}
 */
export function adminCheck(extra, env) {
  const args = [path.join(ROOT, 'bin', 'phw.js'), 'install-admin', ...extra];
  if (managedRoot(env)) args.push('--root=' + managedRoot(env));
  return [process.execPath, args];
}

/**
 * This copy's provenance stamp, as `phw install-user --check` computes it (its SOURCE line).
 * @param {Env} env
 */
function sourceStamp(env) {
  const mode = adminInstalled(env) ? 'managed' : 'user';
  const [, lines] = runLines(...userCheck(['--check', '--hooks=' + mode], env), env);
  for (const l of lines) if (l.startsWith('SOURCE  ')) return l.slice('SOURCE  '.length);
  return 'none';
}

/**
 * Every section of phw check, in order, and the largest exit code.
 * @param {Env} env the environment the children get (PHW_CMD and the overlay already set)
 * @param {Out} out @param {string} [note] what is worth saying about the profile
 */
export function check(env, out, note = '') {
  const mode = adminInstalled(env) ? 'managed' : 'user';
  const r = runAbsolute(...userCheck(['--check', '--hooks=' + mode], env), { env, stdio: 'inherit' });
  let code = r.error ? 2 : r.code;
  if (adminPresent(env)) {
    // Every admin layer of ours, stamped or from an earlier release (Issue #52), read-only.
    const [acode, alines] = runLines(...adminCheck(['--check'], env), env);
    const W = words();
    // Its own STALE line already names the Codex and Kiro leftovers and the command that clears them.
    const rest = alines.filter((l) => !isLeftover(l));
    for (const l of [...alines, ...adminReport(rest, rest.length === alines.length || issues(rest) ? acode : 0, 'ADMIN   ', { source: W.source, next: W.adminNext })]) out(l);
    code = Math.max(code, acode);
  }
  out(connectorActsLine(ROOT, env, words().adminNext));
  if (words().npm) {
    /** @type {Record<string, string>} */
    const stamps = {};
    for (const [h, p] of Object.entries(briefPaths(env))) {
      const s = stampIn(p);
      if (s !== 'none') stamps[h] = s;
    }
    for (const note of npmNotes(sourceStamp(env), stamps)) out('NPM     ' + note);
  }
  // Issue #89: present or missing, authenticated or not, drift from the preferred settings. Read-only.
  const [pcode, lines] = prerequisites.report(env);
  for (const l of lines) out(l);
  code = Math.max(code, pcode);
  if (note) out('PROFILE  ' + note);
  // #798: last, where it is read; the exit code stays that of what is installed.
  if (projectThread(env)) out('THREAD  ' + THREAD_NOTE);
  return code;
}

/**
 * The arguments after `check`, read: what to run and the environment the children get, or a usage error.
 * A WORKSTATION_OVERLAY in the environment is validated here, and the profile resolved.
 * @param {string[]} argv @param {Env} env @param {string} cwd
 * @returns {{ err: string } | { err?: undefined, verify: boolean, child: Env, note: string }}
 */
export function parse(argv, env, cwd) {
  let verifyOnly = false;
  for (const arg of argv) {
    if (arg === '--verify') verifyOnly = true;
    else return { err: removedOption('check', arg) ?? 'phw: unknown argument for check: ' + arg };
  }
  // The installers' messages name the same command this process was reached by (Issue #68).
  /** @type {Env} */
  const child = { ...env, PHW_CMD: words().cmd, PHW_NODE: process.execPath };
  const overlay = overlayOf(env, cwd);
  if ('err' in overlay) return { err: overlay.err };
  if (overlay.profile.problem) return { err: 'phw: ' + profileRefusal(overlay.profile.problem) };
  return { verify: verifyOnly, child: { ...child, ...overlay.env }, note: profileNote(overlay) };
}

/**
 * @param {string[]} argv the arguments after `check`
 * @param {Env} env
 * @param {{ cwd?: string, out?: Out, err?: Out }} [o]
 * @returns {number}
 */
export function main(argv, env, o = {}) {
  const out = o.out || ((/** @type {string} */ l) => fs.writeSync(1, l + '\n'));
  const err = o.err || ((/** @type {string} */ l) => fs.writeSync(2, l + '\n'));
  const cwd = o.cwd || process.cwd();
  const p = parse(argv, env, cwd);
  if (p.err !== undefined) {
    err(p.err);
    return 2;
  }
  if (p.verify) {
    // #429, #596: one line per check, a MANUAL line per item it cannot measure; exit 1 when a check failed.
    const outcomes = verify(p.child);
    for (const l of renderVerify(outcomes)) out(l);
    if (p.note) out('PROFILE  ' + p.note);
    return verifyExit(outcomes);
  }
  return check(p.child, out, p.note);
}
