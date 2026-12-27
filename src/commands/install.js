// phw install (Issue #113), moved from global/workstation.py by #495 (S24 of #470): the one door,
// Homebrew-style. It says what will change, waits for RETURN, asks for the administrator password once
// and only when the admin layer changes, installs the admin layer and then the user layer, and ends with
// the result and numbered next steps. Without a terminal it only says what it would do, unless --yes.
//
//   phw install [--yes] [--verbose]   the admin layer (when it changes) and the user layer, the
//                                     working method (method/: agents and skills) included
//   phw install --no-admin            the user layer only, no password asked
//   phw install --admin               the admin layer only
//
// Run by `npx -y github:tedeuxx/phw install` (Issue #584), this copy sits in npx's cache, which npm may
// clear at any time, so the workstation is never installed from it: after the one confirmation it puts
// phw on PATH with `npm install -g` of this very copy (packed, so the bits are the ones confirmed), then
// runs the installed phw's own install with --yes, which asks for the administrator password once.
//
// Every write of a run is recorded as it happens in a write journal (#550, src/lib/journal.js): paths and
// digests only, never content. A run that stops part-way is named by `phw status`, and the next install
// offers to roll it back from its backups (#551, src/lib/rollback.js): after one y, in a terminal, before its
// own plan. Without a terminal or with --yes it never rolls back; it says so and goes on, and the install
// that goes on finishes the stopped run instead. No seventh command: the owner's ruling on #551.
//
// The parts it shares with update and uninstall are src/lib/lifecycle.js. node: modules only.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { adminInstalled, adminPresent, retiredAdminPresent } from '../lib/readers/admin.js';
import { isRoot, adminSupported } from '../lib/environment.js';
import { managedRoot } from '../lib/readers/common.js';
import { enabledPlugins, METHOD_PLUGIN, PLUGIN_OFF } from '../lib/readers/settings.js';
import {
  NODE, FRESH, capture, installArgs, managedArgs, issues, isProblem, show, heading, nextSteps, styled, interactive,
  confirm, askYes, adminAccess, adminApply, passThrough, uxFlags,
} from '../lib/lifecycle.js';
import { wordsOf } from './status.js';
import { ROOT, packageVersion, packageName, npxCopy } from '../lib/package.js';
import { npmBinary } from './update.js';
import { targets as adminTargets, FILES as ADMIN_FILES, LEGACY as ADMIN_LEGACY, resolveProfile, REPOSITORY, PROFILE_UNKNOWN } from '../lib/admin-paths.js';
import { USER_LEFT, SESSION_LEFT, ANALYTICS_LEFT } from '../lib/retired.js';
import { KEPT } from '../render/method.js';
import { JOURNAL_ENV, openRun, closeRun, journaled, incompleteRun } from '../lib/journal.js';
import { planRollback, applyRollback, recordRollback, pidAlive, journalOwnerOk } from '../lib/rollback.js';

/**
 * Set by the npx copy for the installed phw it runs with --yes, naming the run whose roll-back the owner just
 * declined. Only that run's notice is shortened; the notice is never dropped.
 */
export const DECLINED_ENV = 'PHW_ROLLBACK_DECLINED';

/** @typedef {import('../lib/readers/common.js').Env} Env */
/** @typedef {import('../lib/lifecycle.js').Io} Io */
/** @typedef {import('../lib/lifecycle.js').Runner} Runner */
/** @typedef {{ user: number, admin: 'skipped' | 'absent' | 'current' | 'differs', admin_count: number, retired?: string, session?: string, analytics?: string,
 *   method?: string, plugin?: boolean, kept?: string[] }} Plan retired, session, analytics: how many Codex and Kiro files, files of the removed container sessions, and files
 *   that start the removed analytics server, are cleaned, in words; method: what the working method brings when this machine has none of it; plugin: its
 *   plugin form is on in Claude Code; kept: the user's own agents and skills under a name of phw's, each in one sentence */

/** installSteps' code for a run whose user layer is in place and whose admin layer was not asked for (no terminal). */
const PARTLY = -1;

// The admin layer exists on macOS and Linux only: src/lib/environment.js since #606, so status and the allow
// list read the same answer.
export { adminSupported };

/** @param {Env} env */
const hooksMode = (env) => (adminInstalled(env) ? 'managed' : 'user');

/** How many files a check line of the cleanup names, in words. @param {string} line @param {string} words */
const cleaned = (line, words) => /^\d+ file\(s\)/.exec(line.slice(('STALE   ' + words).length))?.[0] || 'some files';

/** The user layer's half of the plan. @param {Plan} plan @param {Env} env @param {Runner} run */
function planUser(plan, env, run) {
  const [code, lines] = run(NODE, installArgs(['--check', '--hooks=' + hooksMode(env)], env), env);
  /** @type {string[]} */
  const own = [];
  for (const [key, words] of /** @type {const} */ ([['retired', USER_LEFT], ['session', SESSION_LEFT], ['analytics', ANALYTICS_LEFT]])) {
    const line = lines.find((l) => l.startsWith('STALE   ' + words));
    if (line === undefined) continue;
    own.push(line);
    plan[key] = cleaned(line, words);
  }
  plan.user = issues(lines.filter((l) => !own.includes(l))) || (code && !own.length ? 1 : 0);
  const method = lines.map((l) => /^METHOD {2}not installed: (\d+ agents, \d+ skills)/.exec(l)).find((m) => m !== null);
  if (method) plan.method = method[1];
  plan.kept = lines.filter((l) => l.startsWith(KEPT)).map((l) => l.slice(KEPT.length));
  plan.plugin = enabledPlugins(env, null).some((p) => p.split('@')[0] === METHOD_PLUGIN);
}

/** The admin layer's half of the plan. @param {Plan} plan @param {Env} env @param {Runner} run */
function planAdmin(plan, env, run) {
  if (!adminPresent(env)) {
    plan.admin = 'absent';
    return;
  }
  const [code, lines] = run(NODE, managedArgs(['--check'], env), env);
  plan.admin = code === 0 ? 'current' : 'differs';
  plan.admin_count = code ? Math.max(issues(lines), 1) : 0;
}

/**
 * What `phw install` would change, read-only: the user-layer targets that differ, and the admin layer's
 * state ('current', 'absent', 'differs' or 'skipped').
 * @param {boolean} adminWanted @param {boolean} userWanted @param {Env} env @param {Runner} [run]
 * @returns {Plan}
 */
export function installPlan(adminWanted, userWanted, env, run = capture) {
  /** @type {Plan} */
  const plan = { user: 0, admin: 'skipped', admin_count: 0 };
  if (userWanted) planUser(plan, env, run);
  if (adminWanted && adminSupported()) planAdmin(plan, env, run);
  return plan;
}

/**
 * With --no-admin, the step that says the system-wide Codex and Kiro files are still there; [] otherwise.
 * @param {Env} env @param {boolean} noAdmin @param {string} cmd
 */
function retiredStep(env, noAdmin, cmd) {
  if (!noAdmin || !adminSupported() || !retiredAdminPresent(env)) return [];
  return ['System-wide files phw installed for Codex or Kiro, no longer supported, are still there. Run `' + cmd
    + ' install` without --no-admin to remove them (one that holds content of yours stays, and is named); it asks for your administrator password.'];
}

/**
 * Which profile the run applies, always said, so nobody takes a profile without being told (#700).
 * @param {Env} env the environment the installers get @param {string} cmd
 */
export function profileLine(env, cmd) {
  const { value } = resolveProfile(env, ROOT);
  if (value === null || value === 'none') {
    return 'Profile: none. No profile is applied; to name one: `WORKSTATION_OVERLAY=DIR ' + cmd + ' install` for your '
      + 'folder, or `WORKSTATION_OVERLAY=repository` for overlay/ of this copy of phw, which is its owner\'s own';
  }
  return 'Profile: ' + (value === REPOSITORY ? 'repository, which is overlay/ of this copy of phw, its owner\'s own' : value)
    + ' (instructions, model and rules, where it has them). For none: `WORKSTATION_OVERLAY=none ' + cmd + ' install`';
}

/** The line the npx route adds to the plan (Issue #584). @param {string} version */
export const commandLine = (version) => 'The phw command: install phw ' + version.replace(/^v+/, '') + ' with npm, so `phw` stays on PATH (no password needed)';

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
    out.push('Codex and Kiro, no longer supported: remove what phw installed for them (' + plan.retired + '; a copy of each is kept; your own '
      + 'content stays where phw can tell it from its own, and is in the copy where it cannot). If you still use either, phw no longer protects it');
  }
  if (plan.session) out.push('Local container sessions, no longer part of phw: remove what phw installed for them (' + plan.session + '; a copy of each is kept)');
  if (plan.analytics) out.push('The site-analytics read server, no longer part of phw: take it out of your MCP configuration (' + plan.analytics + '; a copy of each is kept)');
  if (plan.method) {
    out.push('The working method, new on this machine: ' + plan.method.replace(', ', ' and ') + ' for Claude Code, among the files above');
    if (plan.plugin) out.push('The ' + METHOD_PLUGIN + ' plugin is on in Claude Code and carries the same method, so each agent and skill will appear twice. phw does not turn it off: ' + PLUGIN_OFF);
  }
  if (plan.admin === 'absent') {
    out.push('System-wide protections that no session can switch off: install them ' + how);
  } else if (plan.admin === 'differs') {
    out.push('System-wide protections: ' + plan.admin_count + ' file(s) to update ' + how);
  }
  return out;
}

/**
 * @param {{ adminOnly?: boolean, verbose?: boolean, yes?: boolean, noAdmin?: boolean }} o
 * @param {Env} env the environment the installers get (PHW_CMD, PHW_NODE and the overlay already set)
 * @param {Io} io
 * @param {{ asking?: boolean, access?: typeof adminAccess, confirm?: typeof confirm, ask?: typeof askYes, run?: Runner, root?: string,
 *   npx?: boolean, pass?: typeof passThrough }} [t]
 *   tests only: a terminal or not, the admin-access, RETURN and roll-back answers, the runner, the copy's root,
 *   whether it is npx's copy, and what runs the installed phw
 * @returns {number}
 */
export function install(o, env, io, t = {}) {
  const { adminOnly = false, yes = false, noAdmin = false } = o;
  const run = t.run || capture;
  const root = t.root || ROOT;
  const w = wordsOf(root);
  const npx = t.npx ?? npxCopy(root);
  const cmd = npx ? 'npx -y ' + npxSpec(env, root) : w.cmd;
  const version = w.npm ? packageVersion(root) : 'this checkout';
  const asking = t.asking ?? interactive();
  // #551: a run that stopped part-way is offered for a roll-back first, before this run's own plan.
  const stopped = incompleteRun(env);
  let declined = '';
  if (stopped) {
    const rolled = offerRollback(stopped, cmd, asking, yes, env, io, t.ask || askYes);
    if (typeof rolled === 'number') return rolled;
    if (rolled === 'declined') declined = stopped.file;
  }
  // After the roll-back offer, which a run stopped between the two layers must reach; before anything is planned.
  if (resolveProfile(env, ROOT).value === null) {
    io.err('phw: ' + PROFILE_UNKNOWN + '\n');
    return 2;
  }
  const plan = installPlan(!noAdmin, !adminOnly, env, run);
  const changes = planLines(plan, !managedRoot(env) && isRoot());
  if (npx) changes.unshift(commandLine(version));
  const kept = plan.kept ?? [];
  const profile = profileLine(env, cmd);
  if (!changes.length) {
    heading(w.npm ? 'phw ' + version.replace(/^v+/, '') + ' is already installed and up to date' : 'This workstation already matches this checkout', env, io);
    for (const line of [...kept, profile]) io.out('  - ' + line + '\n');
    nextSteps([...retiredStep(env, noAdmin, cmd), 'Run `' + cmd + ' status` to see what is installed.'], env, io);
    return 0;
  }
  heading(w.npm ? 'phw ' + version.replace(/^v+/, '') + ' will change this workstation:' : 'phw will change this workstation from this checkout:', env, io);
  for (const line of [...changes, ...kept, profile]) io.out('  - ' + line + '\n');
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
  // The installed phw runs with --yes: told that the owner already declined, it does not repeat the offer (A4, #647).
  if (npx) return fromNpx(root, version, o, { ...env, ...(declined ? { [DECLINED_ENV]: declined } : {}) }, io, run, t.pass);
  // The write journal (#550): opened after the one confirmation, before the first write; every step this run
  // starts gets its file in PHW_JOURNAL. A journal that cannot be opened is said, and the install goes on.
  const opened = openRun(env, 'install');
  if (opened.file === null) io.out('NOTE    write journal: not opened (' + opened.why + '); this run is not recorded\n');
  // Not opened: an inherited PHW_JOURNAL is dropped, so no step appends to a file this run did not open.
  const jenv = { ...env };
  if (opened.file === null) delete jenv[JOURNAL_ENV];
  else jenv[JOURNAL_ENV] = opened.file;
  const code = installSteps({ o, plan, cmd, asking, env: jenv, io, run, access: t.access });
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
 * The admin layer's files as `phw install-admin --apply` writes or removes them, for the journal.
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
  return [...ADMIN_FILES.map((f) => t.bin + '/' + f), t.claude, t.brief, t.codex, t.kiro, ...ADMIN_LEGACY.map((f) => t.bin + '/' + f), ...switches];
}

/**
 * One install after its confirmation. failed: what went wrong, in words; steps: the next steps to print; pending: the
 * admin layer was planned and there was no terminal to ask in.
 * @typedef {{ o: Parameters<typeof install>[0], plan: Plan, cmd: string, asking: boolean, env: Env, io: Io, run: Runner,
 *   access?: typeof adminAccess }} Install
 * @typedef {{ failed: string[], steps: string[], pending: boolean }} Outcome
 */

/** @param {Plan} plan */
const adminPlanned = (plan) => plan.admin === 'absent' || plan.admin === 'differs';

/** @param {Install} i @param {Outcome} out */
function applyAdmin({ o, plan, cmd, asking, env, io, run, access = adminAccess }, out) {
  if (!adminPlanned(plan)) return;
  if (!access(asking, env, io)) {
    out.pending = true;
    out.steps.push('Run `' + cmd + ' install` in a terminal to install the system-wide protections; it asks for your administrator password.');
    return;
  }
  heading('Installing the system-wide protections', env, io);
  // The admin layer is written by root, which never writes the owner's journal: its files are recorded
  // from here, before and after the one root step (they are not backed up; the step replaces them).
  const [code] = journaled('apply', adminPaths(env), () => adminApply(o.verbose ?? false, env, io, run), { env });
  if (code !== 0) out.failed.push('System-wide protections (exit ' + code + '; `' + cmd + ' install --verbose` shows why)');
}

/** @param {Install} i @param {Outcome} out */
function applyUser({ o, cmd, env, io, run }, out) {
  if (o.adminOnly) return;
  heading('Installing your settings', env, io);
  const [code, lines] = run(NODE, installArgs(['--hooks=' + hooksMode(env)], env), env);
  show(lines, o.verbose ?? false, io);
  if (code !== 0) out.failed.push('Your settings (exit ' + code + '; `' + cmd + ' install --verbose` shows why)');
}

/** @param {Install} i @param {Outcome} out */
function checkInstalled({ o, plan, env, io, run }, out) {
  heading('Checking', env, io);
  const [code, lines] = run(NODE, installArgs(['--check', '--hooks=' + hooksMode(env)], env), env);
  if (!o.adminOnly && code !== 0) {
    show(lines.filter(isProblem), o.verbose ?? false, io);
    out.failed.push('Your settings still differ in ' + Math.max(issues(lines), 1) + ' file(s)');
  }
  if (!adminPresent(env) || o.noAdmin) return;
  const [acode, alines] = run(NODE, managedArgs(['--check'], env), env);
  if (acode !== 0 && adminPlanned(plan) && !out.steps.length) {
    out.failed.push('System-wide protections still differ in ' + Math.max(issues(alines), 1) + ' file(s)');
  }
}

/** Say how it went. @param {Install} i @param {Outcome} out */
function reportInstall({ plan, cmd, env, io }, { failed, steps, pending }) {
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
  for (const line of plan.kept ?? []) io.out('  - ' + line + '\n');
}

/**
 * The install proper, after the one confirmation: the admin layer, the user layer, the check and the result.
 * @param {Install} i @returns {number} the exit code, or PARTLY
 */
function installSteps(i) {
  /** @type {Outcome} */
  const out = { failed: [], steps: [], pending: false };
  applyAdmin(i, out);
  applyUser(i, out);
  checkInstalled(i, out);
  reportInstall(i, out);
  const { o, cmd, env, io } = i;
  out.steps.push(...retiredStep(env, o.noAdmin ?? false, cmd), FRESH, 'Run `' + cmd + ' status` to see what is installed.');
  nextSteps(out.steps, env, io);
  if (out.failed.length) return 1;
  return out.pending ? PARTLY : 0;
}

/**
 * The release this copy is, as a package spec pinned to it, so a next step that names the npx command
 * installs this same release again. npx sets npm_config_package only for --package, never for the
 * positional spec the docs use (`npx -y github:tedeuxx/phw#vX.Y.Z install`, measured, npm 11.13.0), so
 * the pin is read from the copy itself: its archive stamp's exact release tag (`describe: vX.Y.Z`), else
 * its commit, else `v` and package.json's version.
 * @param {Env} _env @param {string} [root] the copy
 */
export function npxSpec(_env, root = ROOT) {
  const repo = 'github:tedeuxx/phw#';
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
  return /^v\d+\.\d+\.\d+$/.test(v) ? repo + v : 'github:tedeuxx/phw';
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
    'Or install in two steps: `npm install -g ' + spec + '`, then `phw install`.',
  ];
}

/** The npm package's name before the rename to phw. */
export const FORMER_NAME = 'mhw';

/**
 * Whether the package under its former name is installed in npm's global directory.
 * @param {Env} env @param {Runner} run @param {string} npm
 */
function formerPackage(env, run, npm) {
  const prefix = env.npm_config_global_prefix;
  let modules = prefix && path.isAbsolute(prefix) ? path.join(prefix, 'lib', 'node_modules') : '';
  if (!modules || !fs.existsSync(modules)) {
    const [code, lines] = run(npm, ['root', '-g'], env);
    modules = code === 0 ? lines.map((l) => l.trim()).find((l) => path.isAbsolute(l)) ?? '' : '';
  }
  return modules !== '' && fs.existsSync(path.join(modules, FORMER_NAME, 'package.json')) && packageName(path.join(modules, FORMER_NAME)) === FORMER_NAME;
}

/**
 * The npx route after the one confirmation (Issue #584): put this copy on PATH with npm, then run the
 * installed copy's own install with --yes, so the owner confirms once and types the password once.
 * @param {string} root this copy, in npx's cache @param {string} version @param {Parameters<typeof install>[0]} o
 * @param {Env} env @param {Io} io @param {Runner} run @param {typeof passThrough} [pass] what runs the installed phw
 * @param {typeof npmBinary} [findNpm] tests only: where npm is
 * @returns {number}
 */
export function fromNpx(root, version, o, env, io, run, pass = passThrough, findNpm = npmBinary) {
  const { adminOnly = false, verbose = false, noAdmin = false } = o;
  const spec = npxSpec(env, root);
  const again = 'Run `npx -y ' + spec + ' install` again.';
  const npm = findNpm(env);
  if (npm === null) {
    io.out('\n' + styled('31;1', 'Installation incomplete:', env, io) + ' no npm beside the node running phw (' + process.execPath + ').\n');
    nextSteps(['Install phw with npm (docs/runbooks/npm-install.md), then run `phw install`.'], env, io);
    return 1;
  }
  heading('Installing the phw command', env, io);
  const former = formerPackage(env, run, npm);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'phw-npx-'));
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
    // The former package owns the `mhw` command, which this one keeps as an alias: npm refuses to write over another
    // package's command (EEXIST), so the former one goes first, once the new one is packed and ready.
    if (former) {
      const [ucode, ulines] = run(npm, ['uninstall', '-g', ...quiet, FORMER_NAME], env);
      show(ulines, verbose || ucode !== 0, io);
      if (ucode !== 0) {
        io.out('\n' + styled('31;1', 'Installation incomplete:', env, io) + ' the package under its former name, ' + FORMER_NAME + ', could not be removed (npm exited ' + ucode + '); nothing was installed.\n');
        nextSteps(['Run `npm uninstall -g ' + FORMER_NAME + '`, then `npx -y ' + spec + ' install` again.'], env, io);
        return ucode;
      }
      io.out('Removed the package under its former name, ' + FORMER_NAME + '; the `mhw` command stays as an alias of `phw`.\n');
    }
    const [icode, ilines] = run(npm, ['install', '-g', ...quiet, tarball], env);
    show(ilines, verbose || icode !== 0, io);
    if (icode !== 0) {
      io.out('\n' + styled('31;1', 'Installation incomplete:', env, io) + ' npm install -g exited ' + icode + '; the workstation was not changed'
        + (former ? ', but its `mhw` command is gone, and `phw` is not there yet' : '') + '.\n');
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
  const entryIn = (modules) => (modules && path.isAbsolute(modules) ? path.join(modules, packageName(root), 'bin', 'phw.js') : '');
  const prefix = env.npm_config_global_prefix;
  let entry = prefix && path.isAbsolute(prefix) ? entryIn(path.join(prefix, 'lib', 'node_modules')) : '';
  let rcode = 0;
  if (!entry || !fs.existsSync(entry)) {
    const [code, rlines] = run(npm, ['root', '-g'], env);
    rcode = code;
    entry = code === 0 ? entryIn(rlines.map((l) => l.trim()).find((l) => path.isAbsolute(l))) : '';
  }
  if (!entry || !fs.existsSync(entry)) {
    io.out('\n' + styled('31;1', 'Installation incomplete:', env, io) + ' the installed phw was not found (npm root -g exited ' + rcode + ').\n');
    nextSteps(['Run `phw install` once `phw` is on PATH, or ' + again.charAt(0).toLowerCase() + again.slice(1)], env, io);
    return 1;
  }
  io.out('phw ' + version.replace(/^v+/, '') + ' is on PATH (' + entry + ').\n');
  const flags = [...(adminOnly ? ['--admin'] : []), ...(noAdmin ? ['--no-admin'] : []), ...uxFlags(verbose, true)];
  return pass(process.execPath, [entry, 'install', ...flags], env, io);
}
