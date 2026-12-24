// mhw check (#494, S23 of #470), moved from global/workstation.py: exit non-zero when an installed target
// differs from this copy (the admin layer included, stamped or from an earlier release) or a required
// prerequisite is missing.
//
//   mhw check                    the installers' --check, then the prerequisites (global/prerequisites.json)
//   mhw check --prerequisites    the prerequisites section only (Issue #89); never applies anything
//   mhw check --project=DIR      also check DIR's root AGENTS.md merge-authority declaration against the
//                                installed method contract (Issue #195): exit 1 on a finding, 2 when the
//                                installed method cannot validate it (fail closed)
//   mhw check --verify           after an install, measure each check that needs no person
//                                (src/commands/verify.js, #429): only that section runs, and it takes
//                                --overlay alone. It was `mhw verify` until #596 (ADR-0057, the owner's ruling
//                                on #596: the CLI keeps six public commands).
//   Options: --overlay=DIR|none (default: the repository's overlay/).
//
// Read-only. It runs `mhw install-user --check` on this node (global/install.sh until #503; its lines go
// straight to this process's stdout and stderr) and, when an admin layer of ours is on disk,
// `mhw install-admin --check` on this node (global/install-managed.sh until #496), and names
// what differs there. The CONNECTOR ACTS line then says how many of the ask and prose rules in
// global/permissions.json the admin layer carries (ADR-0073). The validated --overlay reaches the installers and the prerequisites through
// WORKSTATION_OVERLAY, never their argv. The exit code is the largest of the sections'. One route on
// every OS since #606 (ADR-0055): Windows runs it under WSL or Git Bash (`mhw install-windows --check` until
// then). node: modules only.
import fs from 'node:fs';
import path from 'node:path';
import { managedRoot, homeOf, resolvePath, runLines } from '../lib/readers/common.js';
import { adminInstalled, adminPresent, adminReport, connectorActsLine, issues } from '../lib/readers/admin.js';
import { runAbsolute } from '../lib/run.js';
import { ROOT, words, npmNotes, stampIn, briefPaths, validOverlay, OVERLAY_ENV } from './status.js';
import { isLeftover } from '../lib/retired.js';
import * as prerequisites from '../lib/prerequisites.js';
import { checkProject } from '../lib/merge-authority.js';
// A cycle with verify.js, which imports userCheck from here: neither module uses the other at load time.
import { verify, render as renderVerify, exitCode as verifyExit } from './verify.js';

/** @typedef {import('../lib/readers/common.js').Env} Env */
/** @typedef {(line: string) => void} Out */

/**
 * The user-layer installer's --check, run on this process's node: [exe, argv] (#503; global/install.sh until then).
 * @param {string[]} extra @param {Env} env @returns {[string, string[]]}
 */
export function userCheck(extra, env) {
  const args = [path.join(ROOT, 'bin', 'mhw.js'), 'install-user', ...extra];
  if (managedRoot(env)) args.push('--managed-root=' + managedRoot(env));
  return [process.execPath, args];
}

/**
 * `mhw install-admin`'s argv on this node (#496; global/install-managed.sh until then): [node, args].
 * @param {string[]} extra @param {Env} env
 * @returns {[string, string[]]}
 */
export function adminCheck(extra, env) {
  const args = [path.join(ROOT, 'bin', 'mhw.js'), 'install-admin', ...extra];
  if (managedRoot(env)) args.push('--root=' + managedRoot(env));
  return [process.execPath, args];
}

/**
 * This copy's provenance stamp, as `mhw install-user --check` computes it (its SOURCE line).
 * @param {Env} env
 */
function sourceStamp(env) {
  const mode = adminInstalled(env) ? 'managed' : 'user';
  const [, lines] = runLines(...userCheck(['--check', '--hooks=' + mode], env), env);
  for (const l of lines) if (l.startsWith('SOURCE  ')) return l.slice('SOURCE  '.length);
  return 'none';
}

/**
 * The --project section: exit 0, 1 (findings) or 2 (cannot validate, fail closed).
 * @param {string} project @param {Env} env @param {string} cwd @param {Out} out
 */
export function checkProjectBrief(project, env, cwd, out) {
  let p = project;
  if (p === '~' || p.startsWith('~/')) p = homeOf(env) + p.slice(1);
  const root = resolvePath(path.resolve(cwd, p));
  let dir = false;
  try {
    dir = fs.statSync(root).isDirectory();
  } catch {
    dir = false;
  }
  if (!dir) {
    out('PROJECT ' + project + ' is not a directory');
    return 2;
  }
  const [code, lines] = checkProject(root, homeOf(env));
  for (const l of lines) out(l);
  return code;
}

/**
 * Every section of mhw check, in order, and the largest exit code.
 * @param {{ prerequisitesOnly: boolean, project: string | null }} o
 * @param {Env} env the environment the children get (MHW_CMD and the overlay already set)
 * @param {string} cwd @param {Out} out
 */
export function check(o, env, cwd, out) {
  let code = 0;
  if (!o.prerequisitesOnly) {
    const mode = adminInstalled(env) ? 'managed' : 'user';
    const r = runAbsolute(...userCheck(['--check', '--hooks=' + mode], env), { env, stdio: 'inherit' });
    code = r.error ? 2 : r.code;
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
  }
  // Issue #89: present or missing, authenticated or not, drift from the preferred settings. Read-only.
  const [pcode, lines] = prerequisites.report(env);
  for (const l of lines) out(l);
  code = Math.max(code, pcode);
  if (o.project !== null) {
    // Issue #195: the project brief against the installed merge-authority contract. Read-only.
    code = Math.max(code, checkProjectBrief(o.project, env, cwd, out));
  }
  return code;
}

/**
 * The arguments after `check`, read: what to run and the environment the children get, or a usage error.
 * The validated --overlay goes into that environment (WORKSTATION_OVERLAY), never into an argv.
 * @param {string[]} argv @param {Env} env @param {string} cwd
 * @returns {{ err: string } | { err?: undefined, prerequisitesOnly: boolean, project: string | null, verify: boolean, child: Env }}
 */
export function parse(argv, env, cwd) {
  /** @type {string | null} */
  let overlay = null;
  /** @type {string | null} */
  let project = null;
  let prerequisitesOnly = false;
  let verifyOnly = false;
  for (const arg of argv) {
    if (arg.startsWith('--overlay=')) overlay = arg.slice('--overlay='.length);
    else if (arg.startsWith('--project=')) project = arg.slice('--project='.length);
    else if (arg === '--prerequisites') prerequisitesOnly = true;
    else if (arg === '--verify') verifyOnly = true;
    else return { err: 'mhw: unknown argument for check: ' + arg };
  }
  // #596: --verify is its own measurement, not a section of the drift check, so it combines with nothing else.
  if (verifyOnly && (prerequisitesOnly || project !== null)) return { err: 'mhw: check --verify takes --overlay only' };
  // The installers' messages name the same command this process was reached by (Issue #68).
  /** @type {Env} */
  const child = { ...env, MHW_CMD: words().cmd, MHW_NODE: process.execPath };
  if (overlay !== null) {
    const valid = validOverlay(overlay, env, cwd);
    if (valid === null) return { err: "mhw: --overlay takes 'none' or an existing directory" };
    child[OVERLAY_ENV] = valid;
  }
  return { prerequisitesOnly, project, verify: verifyOnly, child };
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
    return verifyExit(outcomes);
  }
  return check({ prerequisitesOnly: p.prerequisitesOnly, project: p.project }, p.child, cwd, out);
}
