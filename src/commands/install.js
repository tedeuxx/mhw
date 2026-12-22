// mhw install (Issue #113), moved from global/workstation.py by #495 (S24 of #470): the one door,
// Homebrew-style. It says what will change, waits for RETURN, asks for the administrator password once
// and only when the admin layer changes, installs the admin layer and then the user layer, and ends with
// the result and numbered next steps. Without a terminal it only says what it would do, unless --yes.
//
//   mhw install [--yes] [--verbose]   the admin layer (when it changes) and the user layer
//   mhw install --no-admin            the user layer only, no password asked
//   mhw install --admin               the admin layer only
//   mhw install --method              also render the working method (method/)
//   mhw install --project=DIR         also render DIR's own agents and skills (DIR/.mhw/method/) into DIR's
//                                     carriers, before any user-level copy is removed (#576); opts in to the method
//
// Run by `npx -y github:tedeuxx/mhw install` (Issue #584), this copy sits in npx's cache, which npm may
// clear at any time, so the workstation is never installed from it: after the one confirmation it puts
// mhw on PATH with `npm install -g` of this very copy (packed, so the bits are the ones confirmed), then
// runs the installed mhw's own install with --yes, which asks for the administrator password once.
//
// Every write of a run is recorded as it happens in a write journal (#550, src/lib/journal.js): paths and
// digests only, never content. A run that stops part-way is named by `mhw status`, and the next install
// offers to roll it back from its backups (#551, src/lib/rollback.js): after one y, in a terminal, before its
// own plan. Without a terminal or with --yes it never rolls back; it says so and goes on, and the install
// that goes on finishes the stopped run instead. No seventh command: the owner's ruling on #551.
//
// The parts it shares with update and uninstall are src/lib/lifecycle.js. node: modules only.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { adminInstalled, adminPresent, retiredAdminPresent } from '../lib/readers/admin.js';
import { homeOf } from '../lib/readers/common.js';
import { isRoot, adminSupported } from '../lib/environment.js';
import { managedRoot } from '../lib/readers/common.js';
import {
  NODE, FRESH, capture, installArgs, managedArgs, issues, isProblem, show, heading, nextSteps, styled, interactive,
  confirm, askYes, askKey, adminAccess, adminApply, passThrough, uxFlags,
} from '../lib/lifecycle.js';
import { readRecord, recordDir, recordPath, recordText, fromEnv, DEFAULT, MODE_ENV, RUNTIME_ENV } from '../session/record.js';
import { wordsOf } from './status.js';
import { ROOT, packageVersion, packageName, npxCopy } from '../lib/package.js';
import { npmBinary } from './update.js';
import { targets as adminTargets, FILES as ADMIN_FILES, LEGACY as ADMIN_LEGACY } from '../lib/admin-paths.js';
import { USER_LEFT } from '../lib/retired.js';
import { JOURNAL_ENV, openRun, closeRun, journaled, incompleteRun } from '../lib/journal.js';
import { planRollback, applyRollback, recordRollback, pidAlive, journalOwnerOk } from '../lib/rollback.js';

/**
 * Set by the npx copy for the installed mhw it runs with --yes, naming the run whose roll-back the owner just
 * declined. Only that run's notice is shortened; the notice is never dropped.
 */
export const DECLINED_ENV = 'MHW_ROLLBACK_DECLINED';

/** @typedef {import('../lib/readers/common.js').Env} Env */
/** @typedef {import('../lib/lifecycle.js').Io} Io */
/** @typedef {import('../lib/lifecycle.js').Runner} Runner */
/** @typedef {{ user: number, admin: 'skipped' | 'absent' | 'current' | 'differs', admin_count: number, retired?: string }} Plan retired: how many Codex and Kiro files are cleaned, in words */

/** installSteps' code for a run whose user layer is in place and whose admin layer was not asked for (no terminal). */
const PARTLY = -1;

// The admin layer exists on macOS and Linux only: src/lib/environment.js since #606, so status and the allow
// list read the same answer.
export { adminSupported };

/** @param {Env} env */
const hooksMode = (env) => (adminInstalled(env) ? 'managed' : 'user');

/**
 * What `mhw install` would change, read-only: the user-layer targets that differ, and the admin layer's
 * state ('current', 'absent', 'differs' or 'skipped').
 * @param {boolean} adminWanted @param {boolean} userWanted @param {Env} env @param {Runner} [run]
 * @returns {Plan}
 */
export function installPlan(adminWanted, userWanted, env, run = capture) {
  /** @type {Plan} */
  const plan = { user: 0, admin: 'skipped', admin_count: 0 };
  if (userWanted) {
    const [code, lines] = run(NODE, installArgs(['--check', '--hooks=' + hooksMode(env)], env), env);
    const retired = lines.find((l) => l.startsWith('STALE   ' + USER_LEFT));
    plan.user = issues(lines.filter((l) => l !== retired)) || (code && !retired ? 1 : 0);
    if (retired) plan.retired = /^\d+ file\(s\)/.exec(retired.slice(('STALE   ' + USER_LEFT).length))?.[0] || 'some files';
  }
  if (adminWanted && adminSupported()) {
    if (!adminPresent(env)) {
      plan.admin = 'absent';
    } else {
      const [acode, alines] = run(NODE, managedArgs(['--check'], env), env);
      plan.admin = acode === 0 ? 'current' : 'differs';
      plan.admin_count = acode ? Math.max(issues(alines), 1) : 0;
    }
  }
  return plan;
}

/**
 * With --no-admin, the step that says the system-wide Codex and Kiro files are still there; [] otherwise.
 * @param {Env} env @param {boolean} noAdmin @param {string} cmd
 */
function retiredStep(env, noAdmin, cmd) {
  if (!noAdmin || !adminSupported() || !retiredAdminPresent(env)) return [];
  return ['System-wide files mhw installed for Codex or Kiro, no longer supported, are still there. Run `' + cmd
    + ' install` without --no-admin to remove them (one that holds content of yours stays, and is named); it asks for your administrator password.'];
}

/** The line the npx route adds to the plan (Issue #584). @param {string} version */
export const commandLine = (version) => 'The mhw command: install mhw ' + version.replace(/^v+/, '') + ' with npm, so `mhw` stays on PATH (no password needed)';

/**
 * @param {Plan} plan
 * @param {boolean} [root] this process runs as root (Issue #580): the admin layer needs no password
 */
export function planLines(plan, root = false) {
  const how = root ? '(as root: no password needed)' : '(needs your administrator password, once)';
  /** @type {string[]} */
  const out = [];
  if (plan.user) out.push('Your settings in Claude Code: ' + plan.user + ' file(s) to write (no password needed)');
  if (plan.retired) {
    out.push('Codex and Kiro, no longer supported: remove what mhw installed for them (' + plan.retired + '; a copy of each is kept; your own '
      + 'content stays where mhw can tell it from its own, and is in the copy where it cannot). If you still use either, mhw no longer protects it');
  }
  if (plan.admin === 'absent') {
    out.push('System-wide protections that no session can switch off: install them ' + how);
  } else if (plan.admin === 'differs') {
    out.push('System-wide protections: ' + plan.admin_count + ' file(s) to update ' + how);
  }
  return out;
}

// ------------------------------------------------------------------------------------- the session mode (#620)
// mhw install records the workstation's default session mode (host or container) and its container runtime
// in <data dir>/local-overlay/session.local.json (src/session/record.js, ADR-0067), outside the package.
// In a terminal it asks both; without
// one, or with --yes, it keeps a record already there and otherwise records host, today's behaviour. A
// scripted install answers through MHW_SESSION_MODE and MHW_CONTAINER_RUNTIME, which the npx copy also uses
// to hand its answers to the installed mhw it runs with --yes.

/** @typedef {import('../session/record.js').SessionRecord} SessionRecord */

/**
 * What the session-mode step has to do: the record file, the record there (null when absent or unreadable),
 * the scripted answers (null for none) and the plan line, '' when nothing would change.
 * @param {Env} env
 * @returns {{ file: string | null, current: SessionRecord | null, unreadable: string, scripted: SessionRecord | null, line: string }}
 */
export function sessionPlan(env) {
  const file = recordPath(recordDir(env));
  if (!file) return { file: null, current: null, unreadable: '', scripted: null, line: '' };
  const read = readRecord(path.dirname(file));
  const current = 'record' in read ? read.record : null;
  const scripted = /** @type {SessionRecord | null} */ (fromEnv(env));
  const differs = scripted && (!current || scripted.session_mode !== current.session_mode || scripted.container_runtime !== current.container_runtime);
  const line = !current || differs ? 'Session mode: record the default (host or container) and the container runtime in ' + file : '';
  return { file, current, unreadable: 'error' in read ? read.error : '', scripted, line };
}

/**
 * The two questions, one key each: the default mode, then the runtime. Any key but the named ones is the
 * first choice (host; none). Container with no runtime keeps host, said.
 * @param {Env} env @param {Io} io @param {typeof askKey} key
 * @returns {SessionRecord}
 */
export function askSession(env, io, key) {
  const k1 = key('Default session mode: ' + styled('1', 'h', env, io) + ' host (as today) or ' + styled('1', 'c', env, io) + ' container (any other key: host):', io);
  let mode = k1 === 0x63 || k1 === 0x43 ? 'container' : 'host';
  io.out(mode + '\n');
  const k2 = key('Container runtime: ' + styled('1', 'p', env, io) + ' Podman, ' + styled('1', 'd', env, io) + ' Docker, '
    + styled('1', 'o', env, io) + ' another (recorded; mhw maps Podman and Docker only), ' + styled('1', 'n', env, io) + ' none (any other key: none):', io);
  /** @type {Record<number, string>} */
  const pick = { 0x70: 'podman', 0x50: 'podman', 0x64: 'docker', 0x44: 'docker', 0x6f: 'other', 0x4f: 'other' };
  const runtime = pick[k2] || 'none';
  io.out(runtime + '\n');
  if (mode === 'container' && runtime === 'none') {
    io.out('No container runtime chosen: the default session mode stays host.\n');
    mode = 'host';
  }
  return { session_mode: mode, container_runtime: runtime };
}

/** Where mhw install-user puts the session launcher (src/commands/install-user.js, sessionFiles). @param {Env} env */
export function launcherPath(env) {
  return (env.XDG_DATA_HOME || homeOf(env) + '/.local/share') + '/personal-multi-harness-workstation-configuration/session/launcher.js';
}

/**
 * Write the record, journaled (#550). Returns the line that reports it, or the reason it was not written.
 * @param {string} file @param {SessionRecord} r @param {Env} env
 * @returns {{ ok: boolean, line: string }}
 */
export function writeSession(file, r, env) {
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
    journaled('write', file, () => {
      const tmp = file + '.new.' + process.pid;
      fs.writeFileSync(tmp, recordText(r), { mode: 0o600 });
      fs.renameSync(tmp, file);
    }, { env });
  } catch (e) {
    return { ok: false, line: 'Session mode: not recorded in ' + file + ' (' + (e instanceof Error ? e.message : String(e)) + ')' };
  }
  return { ok: true, line: 'Session mode: ' + r.session_mode + ', container runtime: ' + r.container_runtime + ' (recorded in ' + file + ')' };
}

/**
 * @param {{ adminOnly?: boolean, method?: boolean, verbose?: boolean, yes?: boolean, noAdmin?: boolean, project?: string }} o
 * @param {Env} env the environment the installers get (MHW_CMD, MHW_NODE and the overlay already set)
 * @param {Io} io
 * @param {{ asking?: boolean, access?: typeof adminAccess, confirm?: typeof confirm, ask?: typeof askYes, run?: Runner, root?: string,
 *   npx?: boolean, pass?: typeof passThrough, key?: typeof askKey }} [t]
 *   tests only: a terminal or not, the admin-access, RETURN and roll-back answers, the runner, the copy's root,
 *   whether it is npx's copy, and what runs the installed mhw
 * @returns {number}
 */
export function install(o, env, io, t = {}) {
  const { adminOnly = false, method = false, yes = false, noAdmin = false, project = '' } = o;
  const run = t.run || capture;
  const root = t.root || ROOT;
  const w = wordsOf(root);
  const npx = t.npx ?? npxCopy(root);
  const cmd = npx ? 'npx -y ' + npxSpec(env, root) : w.cmd;
  const version = w.npm ? packageVersion(root) : 'this checkout';
  const asking = t.asking ?? interactive();
  // #620: scripted session-mode answers are refused before anything runs.
  const scripted = fromEnv(env);
  if (typeof scripted === 'string') {
    io.err('mhw: ' + scripted + '\n');
    return 2;
  }
  // #551: a run that stopped part-way is offered for a roll-back first, before this run's own plan.
  const stopped = incompleteRun(env);
  let declined = '';
  if (stopped) {
    const rolled = offerRollback(stopped, cmd, asking, yes, env, io, t.ask || askYes);
    if (typeof rolled === 'number') return rolled;
    if (rolled === 'declined') declined = stopped.file;
  }
  const plan = installPlan(!noAdmin, !adminOnly, env, run);
  const changes = planLines(plan, !managedRoot(env) && isRoot());
  if (npx) changes.unshift(commandLine(version));
  if (project) {
    changes.push('Project ' + project + ': render its own agents and skills (.mhw/method/) into its carriers, '
      + 'and install the working method at user level, as --method does. A Codex or Kiro file an earlier release rendered there, no longer '
      + 'supported, is removed: a copy is kept outside the project. One you changed stays and is named, but only when this machine still '
      + 'has mhw\'s record of writing it; without that record it goes too, and your text is in the copy');
  }
  // #620: the session-mode record, when absent or when scripted answers differ from it. The npx copy names no
  // file: the installed mhw it runs writes the record in its own overlay.
  const sp = adminOnly ? null : sessionPlan(env);
  if (sp && sp.line) changes.push(npx ? 'Session mode: record the default (host or container) and the container runtime' : sp.line);
  if (!changes.length && !method) {
    heading(w.npm ? 'mhw ' + version.replace(/^v+/, '') + ' is already installed and up to date' : 'This workstation already matches this checkout', env, io);
    nextSteps([...retiredStep(env, noAdmin, cmd), 'Run `' + cmd + ' status` to see what is installed.'], env, io);
    return 0;
  }
  heading(w.npm ? 'mhw ' + version.replace(/^v+/, '') + ' will change this workstation:' : 'mhw will change this workstation from this checkout:', env, io);
  for (const line of changes.length ? changes : ['Your settings: render the working method']) io.out('  - ' + line + '\n');
  if (!asking && !yes) {
    io.out('\nNothing was changed: no terminal to confirm in.\n');
    nextSteps(['Run `' + cmd + ' install` in a terminal (or `' + cmd + ' install --yes` to skip the question).'], env, io);
    return 0;
  }
  if (asking && !yes) {
    io.out('\n');
    if (!(t.confirm || confirm)(env, io)) {
      io.out('Aborted; nothing was changed.\n');
      return 1;
    }
  }
  // #620: the session mode, asked once after the one confirmation; without a terminal or with --yes, host.
  /** @type {SessionRecord | null} */
  let session = null;
  if (sp && sp.line) {
    session = sp.scripted || (asking && !yes ? askSession(env, io, t.key || askKey) : { ...DEFAULT });
    if (sp.unreadable && !sp.scripted) io.out('NOTE    ' + sp.unreadable + '; it is recorded again\n');
  }
  // The installed mhw runs with --yes: told that the owner already declined, it does not repeat the offer (A4, #647).
  // It gets the session-mode answers the same way (#620), as a scripted install does.
  if (npx) {
    /** @type {Env} */
    const handed = { ...env, ...(declined ? { [DECLINED_ENV]: declined } : {}) };
    if (session) Object.assign(handed, { [MODE_ENV]: session.session_mode, [RUNTIME_ENV]: session.container_runtime });
    return fromNpx(root, version, o, handed, io, run, t.pass);
  }
  // The write journal (#550): opened after the one confirmation, before the first write; every step this run
  // starts gets its file in MHW_JOURNAL. A journal that cannot be opened is said, and the install goes on.
  const opened = openRun(env, 'install');
  if (opened.file === null) io.out('NOTE    write journal: not opened (' + opened.why + '); this run is not recorded\n');
  // Not opened: an inherited MHW_JOURNAL is dropped, so no step appends to a file this run did not open.
  const jenv = { ...env };
  if (opened.file === null) delete jenv[JOURNAL_ENV];
  else jenv[JOURNAL_ENV] = opened.file;
  const code = installSteps(o, plan, cmd, asking, jenv, io, run, t.access, session && sp?.file ? { file: sp.file, record: session } : null);
  if (opened.file !== null) closeRun(opened.file, code, code === 0 ? 'complete' : (code === PARTLY ? 'partly' : 'incomplete'));
  return code === PARTLY ? 1 : code;
}

/**
 * Offer to roll back the newest run that stopped part-way (#551). It asks once, in a terminal and without
 * --yes, and only y rolls back; anything else, or no terminal, or --yes, goes on with this install, said in
 * the notice, so a roll-back is never silent and never holds an install up. Every file it would restore or
 * remove is listed before the question. Not offered: a run whose process is still alive, and, as root, a
 * journal root does not own. Just before it writes, it checks the run is still the newest stopped one.
 * @param {NonNullable<ReturnType<typeof incompleteRun>>} stopped @param {string} cmd @param {boolean} asking
 * @param {boolean} yes @param {Env} env @param {Io} io @param {typeof askYes} ask
 * @param {number | undefined} [uid] tests only: this process's uid
 * @returns {number | null | 'declined'} the roll-back's exit code when it ran (0 when every target verified),
 *   'declined' when the owner answered no, else null
 */
export function offerRollback(stopped, cmd, asking, yes, env, io, ask, uid = process.getuid?.()) {
  heading('An earlier install stopped part-way', env, io);
  io.out('  It started ' + stopped.started + ' and recorded ' + stopped.writes + ' write(s) (journal: ' + stopped.file + ').\n');
  if (pidAlive(stopped.pid)) {
    io.out('  Its process ' + stopped.pid + ' is still running, so it is not offered for a roll-back.\n');
    return null;
  }
  if (!journalOwnerOk(stopped.file, uid)) {
    io.out('  Not offered for a roll-back: this runs as root and the journal belongs to another user; run `' + cmd + ' install` as that user.\n');
    return null;
  }
  if (env[DECLINED_ENV] === stopped.file) {
    io.out('  Not rolled back: you declined above; this install finishes it.\n');
    return null;
  }
  if (!asking || yes) {
    io.out('  Not rolled back: a roll-back asks first, and ' + (yes ? '--yes answers no question' : 'there is no terminal to ask in')
      + '. `' + cmd + ' install` in a terminal offers it; an install that runs to the end finishes it instead.\n');
    return null;
  }
  const plan = planRollback(stopped.file, env);
  const n = (/** @type {string} */ a) => plan.targets.filter((x) => x.action === a).length;
  const left = plan.targets.filter((x) => x.action === 'left');
  if (!n('restore') && !n('remove') && !left.length && !plan.admin.length) {
    // Every file it touched has its content as before: recorded as rolled back, with no write and so no question.
    recordRollback(stopped.file, plan.targets.map((x) => ({ ...x, ok: true })));
    io.out('  Every file it touched already has its content as before it; recorded as rolled back.\n\n');
    return null;
  }
  const adminLine = '    LEFT     ' + plan.admin.length + ' system-wide file(s), counted, not listed: written by root with no backup; `' + cmd + ' install` brings them up to date\n';
  if (!n('restore') && !n('remove')) {
    io.out('  Nothing of it can be rolled back' + (left.length ? ' (' + left.length + ' file(s) cannot be, named below)' : '') + '; this install goes on and finishes it.\n');
    for (const x of left) io.out('    LEFT     ' + x.path + ': ' + x.why + '\n');
    if (plan.admin.length) io.out(adminLine);
    return null;
  }
  io.out('  A roll-back brings back the content each file had before it, from the backups, and checks each by its digest:\n');
  for (const x of plan.targets) {
    if (x.action === 'restore') io.out('    RESTORE  ' + x.path + '\n');
    else if (x.action === 'remove') io.out('    REMOVE   ' + x.path + '\n');
  }
  for (const x of left) io.out('    LEFT     ' + x.path + ': ' + x.why + '\n');
  if (plan.admin.length) io.out(adminLine);
  io.out('\n');
  if (!ask('Press ' + styled('1', 'y', env, io) + ' to roll it back, or any other key to go on with this install:', io)) {
    io.out('Not rolled back.\n\n');
    return 'declined';
  }
  // A newer run may have started or finished while the question was open: then this plan is stale.
  if (incompleteRun(env)?.file !== stopped.file) {
    io.out(styled('33;1', 'Not rolled back:', env, io) + ' another install ran while the question was open; nothing was changed.\n');
    nextSteps(['Run `' + cmd + ' status` to see what is installed.'], env, io);
    return 1;
  }
  heading('Rolling back the install of ' + stopped.started, env, io);
  const results = applyRollback(plan);
  for (const r of results) {
    if (r.action === 'restore' && r.ok) io.out('  RESTORED ' + r.path + '\n');
    else if (r.action === 'remove' && r.ok) io.out('  REMOVED  ' + r.path + '\n');
    else if (!r.ok) io.out('  LEFT     ' + r.path + ': ' + r.why + '\n');
  }
  const rec = recordRollback(stopped.file, results, plan.admin.length);
  io.out('\n');
  const done = rec.restored + rec.removed;
  if (!rec.left) {
    io.out(styled('32;1', 'Rolled back:', env, io) + ' ' + done + ' file(s) have their content as before ' + stopped.started + ', each verified by its digest.\n');
    nextSteps(['Run `' + cmd + ' install` to install again.'], env, io);
    return 0;
  }
  io.out(styled('33;1', 'Rolled back in part:', env, io) + ' ' + done + ' file(s) have their content as before ' + stopped.started
    + ', each verified by its digest; ' + rec.left + ' file(s) do not (named or counted above).\n');
  nextSteps(['Run `' + cmd + ' install` to bring every file up to date instead.'], env, io);
  return 1;
}

/**
 * The admin layer's files as `mhw install-admin --apply` writes or removes them, for the journal.
 * @param {Env} env
 */
export function adminPaths(env) {
  const t = adminTargets(managedRoot(env) || '');
  /** @type {string[]} */
  let switches = [];
  try {
    switches = fs.readdirSync(t.switches).filter((n) => n.endsWith('.json') && !n.startsWith('.')).map((n) => t.switches + '/' + n);
  } catch {
    // none
  }
  return [...ADMIN_FILES.map((f) => t.bin + '/' + f), t.claude, t.codex, t.kiro, ...ADMIN_LEGACY.map((f) => t.bin + '/' + f), ...switches];
}

/**
 * The install proper, after the one confirmation: the admin layer, the user layer, the check and the result.
 * @param {Parameters<typeof install>[0]} o @param {Plan} plan @param {string} cmd @param {boolean} asking
 * @param {Env} env @param {Io} io @param {Runner} run @param {typeof adminAccess} [access]
 * @param {{ file: string, record: SessionRecord } | null} [session] the session-mode record to write (#620)
 * @returns {number} the exit code, or PARTLY
 */
function installSteps(o, plan, cmd, asking, env, io, run, access, session = null) {
  const { adminOnly = false, method = false, verbose = false, noAdmin = false, project = '' } = o;
  // The project target (#576) rides on the user layer's method step, in the install and in its check.
  const projectArgs = project ? ['--project=' + project] : [];
  /** @type {string[]} */
  const failed = [];
  /** @type {string[]} */
  const steps = [];
  let pending = false;
  if (plan.admin === 'absent' || plan.admin === 'differs') {
    if ((access || adminAccess)(asking, env, io)) {
      heading('Installing the system-wide protections', env, io);
      // The admin layer is written by root, which never writes the owner's journal: its files are recorded
      // from here, before and after the one root step (they are not backed up; the step replaces them).
      const [code] = journaled('apply', adminPaths(env), () => adminApply(verbose, env, io, run), { env });
      if (code !== 0) failed.push('System-wide protections (exit ' + code + '; `' + cmd + ' install --verbose` shows why)');
    } else {
      pending = true;
      steps.push('Run `' + cmd + ' install` in a terminal to install the system-wide protections; it asks for your administrator password.');
    }
  }
  if (!adminOnly) {
    heading('Installing your settings', env, io);
    const [code, lines] = run(NODE, installArgs(['--hooks=' + hooksMode(env), ...(method ? ['--method'] : []), ...projectArgs], env), env);
    show(lines, verbose, io);
    if (code !== 0) failed.push('Your settings (exit ' + code + '; `' + cmd + ' install --verbose` shows why)');
    if (session) {
      const w = writeSession(session.file, session.record, env);
      io.out(w.line + '\n');
      if (!w.ok) failed.push('The session mode record (' + session.file + ')');
    }
  }
  heading('Checking', env, io);
  const [ccode, clines] = run(NODE, installArgs(['--check', '--hooks=' + hooksMode(env), ...projectArgs], env), env);
  if (!adminOnly && ccode !== 0) {
    show(clines.filter(isProblem), verbose, io);
    failed.push('Your settings still differ in ' + Math.max(issues(clines), 1) + ' file(s)');
  }
  if (adminPresent(env) && !noAdmin) {
    const [acode, alines] = run(NODE, managedArgs(['--check'], env), env);
    if (acode !== 0 && (plan.admin === 'absent' || plan.admin === 'differs') && !steps.length) {
      failed.push('System-wide protections still differ in ' + Math.max(issues(alines), 1) + ' file(s)');
    }
  }
  io.out('\n');
  if (failed.length) {
    io.out(styled('31;1', 'Installation incomplete:', env, io) + '\n');
    for (const f of failed) io.out('  - ' + f + '\n');
    steps.unshift('Fix what is named above, then run `' + cmd + ' install` again.');
  } else if (pending) {
    // The plan listed the system-wide protections and they were not installed: not a success.
    io.out(styled('33;1', 'Partly installed:', env, io) + ' your settings are in place; the system-wide protections are not.\n');
  } else {
    io.out(styled('32;1', 'Installation successful!', env, io) + '\n');
  }
  steps.push(...retiredStep(env, noAdmin, cmd), FRESH, 'Run `' + cmd + ' status` to see what is installed.');
  if (!o.adminOnly) steps.push('Start a session on the host or in a container with `node ' + launcherPath(env) + '` (--help).');
  nextSteps(steps, env, io);
  if (failed.length) return 1;
  return pending ? PARTLY : 0;
}

/**
 * The release this copy is, as a package spec pinned to it, so a next step that names the npx command
 * installs this same release again. npx sets npm_config_package only for --package, never for the
 * positional spec the docs use (`npx -y github:tedeuxx/mhw#vX.Y.Z install`, measured, npm 11.13.0), so
 * the pin is read from the copy itself: its archive stamp's exact release tag (`describe: vX.Y.Z`), else
 * its commit, else `v` and package.json's version.
 * @param {Env} _env @param {string} [root] the copy
 */
export function npxSpec(_env, root = ROOT) {
  const repo = 'github:tedeuxx/mhw#';
  let text = '';
  try {
    text = fs.readFileSync(path.join(root, '.workstation-archive'), 'utf8');
  } catch {
    // no stamp: package.json's version below
  }
  const describe = /^describe: (v\d+\.\d+\.\d+)$/m.exec(text);
  if (describe) return repo + describe[1];
  const commit = /^commit: ([0-9a-f]{40})$/m.exec(text);
  if (commit) return repo + commit[1];
  const v = packageVersion(root);
  return /^v\d+\.\d+\.\d+$/.test(v) ? repo + v : 'github:tedeuxx/mhw';
}

/**
 * What to do when npm install -g failed: npm's global prefix, a prefix the owner owns, or the two-step
 * route. Why it failed is npm's own output, shown above; a prefix the user cannot write to (a root-owned
 * /usr of a distribution's node, for one) is a likely cause, not one this checks.
 * @param {Env} env @param {string} spec
 * @returns {string[]}
 */
export function installFailedSteps(env, spec) {
  const prefix = env.npm_config_global_prefix && path.isAbsolute(env.npm_config_global_prefix) ? env.npm_config_global_prefix : '(see `npm prefix -g`)';
  return [
    'npm installs global packages under ' + prefix + '. If you cannot write there (a root-owned prefix, such as the /usr of a'
      + ' distribution\'s node, is one possible cause, not checked here), set a prefix you own: `npm config set prefix ~/.npm-global`,'
      + ' with ~/.npm-global/bin on PATH, then run `npx -y ' + spec + ' install` again.',
    'Or install in two steps: `npm install -g ' + spec + '`, then `mhw install`.',
  ];
}

/**
 * The npx route after the one confirmation (Issue #584): put this copy on PATH with npm, then run the
 * installed copy's own install with --yes, so the owner confirms once and types the password once.
 * @param {string} root this copy, in npx's cache @param {string} version @param {Parameters<typeof install>[0]} o
 * @param {Env} env @param {Io} io @param {Runner} run @param {typeof passThrough} [pass] what runs the installed mhw
 * @param {typeof npmBinary} [findNpm] tests only: where npm is
 * @returns {number}
 */
export function fromNpx(root, version, o, env, io, run, pass = passThrough, findNpm = npmBinary) {
  const { adminOnly = false, method = false, verbose = false, noAdmin = false, project = '' } = o;
  const spec = npxSpec(env, root);
  const again = 'Run `npx -y ' + spec + ' install` again.';
  const npm = findNpm(env);
  if (npm === null) {
    io.out('\n' + styled('31;1', 'Installation incomplete:', env, io) + ' no npm beside the node running mhw (' + process.execPath + ').\n');
    nextSteps(['Install mhw with npm (docs/runbooks/npm-install.md), then run `mhw install`.'], env, io);
    return 1;
  }
  heading('Installing the mhw command', env, io);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mhw-npx-'));
  try {
    const quiet = ['--no-fund', '--no-audit', '--loglevel=error'];
    const [pcode, plines] = run(npm, ['pack', root, '--pack-destination', tmp, ...quiet], env);
    const tarball = plines.filter((l) => l.endsWith('.tgz')).map((l) => path.join(tmp, path.basename(l.trim()))).find((f) => fs.existsSync(f));
    if (pcode !== 0 || !tarball) {
      show(plines, true, io);
      io.out('\n' + styled('31;1', 'Installation incomplete:', env, io) + ' npm pack exited ' + pcode + '; nothing was installed.\n');
      nextSteps([again], env, io);
      return pcode || 1;
    }
    const [icode, ilines] = run(npm, ['install', '-g', ...quiet, tarball], env);
    show(ilines, verbose || icode !== 0, io);
    if (icode !== 0) {
      io.out('\n' + styled('31;1', 'Installation incomplete:', env, io) + ' npm install -g exited ' + icode + '; the workstation was not changed.\n');
      nextSteps(installFailedSteps(env, spec), env, io);
      return icode;
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  // Where npm install -g put it: npx hands npm's global prefix to the command it runs. npm's own output is
  // read only without it, because npm masks a path segment that looks like a secret (measured, npm 11.13.0:
  // a UUID-like directory name came back as ***).
  /** @param {string | null | undefined} modules */
  const entryIn = (modules) => (modules && path.isAbsolute(modules) ? path.join(modules, packageName(root), 'bin', 'mhw.js') : '');
  const prefix = env.npm_config_global_prefix;
  let entry = prefix && path.isAbsolute(prefix) ? entryIn(path.join(prefix, 'lib', 'node_modules')) : '';
  let rcode = 0;
  if (!entry || !fs.existsSync(entry)) {
    const [code, rlines] = run(npm, ['root', '-g'], env);
    rcode = code;
    entry = code === 0 ? entryIn(rlines.map((l) => l.trim()).find((l) => path.isAbsolute(l))) : '';
  }
  if (!entry || !fs.existsSync(entry)) {
    io.out('\n' + styled('31;1', 'Installation incomplete:', env, io) + ' the installed mhw was not found (npm root -g exited ' + rcode + ').\n');
    nextSteps(['Run `mhw install` once `mhw` is on PATH, or ' + again.charAt(0).toLowerCase() + again.slice(1)], env, io);
    return 1;
  }
  io.out('mhw ' + version.replace(/^v+/, '') + ' is on PATH (' + entry + ').\n');
  const flags = [...(adminOnly ? ['--admin'] : []), ...(noAdmin ? ['--no-admin'] : []), ...(method ? ['--method'] : []),
    ...(project ? ['--project=' + project] : []), ...uxFlags(verbose, true)];
  return pass(process.execPath, [entry, 'install', ...flags], env, io);
}
