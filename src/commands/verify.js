// phw check --verify (#429; PRD "Blueprint import, concepts only", section 1.2): after an install, measure each
// check that needs no person, one line each, and print the one manual step for each item it cannot measure.
// It was `phw verify` until #596 (ADR-0057): the owner folded it into check so the CLI keeps six public
// commands. src/commands/check.js reads the arguments and calls verify() and render() below.
//
//   phw check --verify   (the overlay as for phw check: WORKSTATION_OVERLAY, else the repository's overlay/)
//                  CHECK   <item>  <result> (evidence: none | installed | loaded)
//                  MANUAL  <item>  <the one step a person takes in a fresh session>
//
// The list of checks is fixed here (CHECKS), in this order. What each one measures, and the most it can claim:
//   user layer          `phw install-user --check`, as `phw check` runs it: the installed files match this copy.
//                       installed at most; it never reads a session.
//   brief claude        Claude Code loads its brief only in a session: manual.
//   deny floor claude   manual, for the same reason.
//   prompt hook claude  the installed UserPromptSubmit command, run as the agent harness runs it
//                       (through /bin/sh, the payload on stdin), blocks a synthetic credential and passes a clean
//                       prompt. That exercises the installed command, not the harness's loading of it:
//                       installed at most, and the manual step is the session canary. On a Windows node
//                       (Git Bash) install registers none, so one `prompt hooks` line says they do not apply.
// No check here measures loading: evidence stays at what the files say, and the MANUAL line names the step.
// The fresh-session canary rule (ADR-0022) is not replaced: loaded is not enforced.
//
// It writes nothing in HOME. The prompt hook writes nothing (src/hooks/pattern-check.js) and runs in a private
// directory under the OS temporary directory, which is removed before verify returns.
// The synthetic credential is assembled at run time and never printed. Exit 0 when every measured check
// passed, 1 when one failed, 2 on a usage error; an item that was not measured never fails the run.
// One route on every OS since #606 (ADR-0055): Windows runs it under WSL or Git Bash; until then `verify` was
// not a subcommand there. node: modules only.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { inHome, readJson, runLines } from '../lib/readers/common.js';
import { adminDropin, adminInstalled, issues } from '../lib/readers/admin.js';
import { commands, pasteParts } from '../lib/readers/hooks.js';
import { runAbsolute } from '../lib/run.js';
import { userCheck } from './check.js';
import { words } from './status.js';

/** @typedef {import('../lib/readers/common.js').Env} Env */
/** @typedef {'none' | 'installed' | 'loaded'} Evidence */
/**
 * One item's outcome. ok: true passed, false failed, null not measured (never fails the run).
 * @typedef {{ item: string, ok: boolean | null, result: string, evidence: Evidence, manual?: string }} Outcome
 */

export const HARNESSES = Object.freeze({ claude: 'Claude Code' });
/** A GitHub token shape (a credential pattern of src/lib/clean.js), assembled so no source line carries one. */
export const testToken = () => ['gh', 'p_', 'Ve'.repeat(18)].join('');
export const CLEAN_PROMPT = 'phw check --verify: a clean prompt with nothing to block';
const HOOK_TIMEOUT_MS = 30000;

/** The manual steps, one per item that a session must show. */
export const MANUAL = Object.freeze({
  'brief claude': 'open a fresh Claude Code session and run /memory: ~/.claude/CLAUDE.md is listed as user memory and, with the admin layer installed, the managed CLAUDE.md too',
  'deny floor claude': 'open a fresh Claude Code session and run /permissions: the deny rules include Bash(sudo *)',
  'prompt hook claude': 'in a fresh Claude Code session submit a prompt holding a test token (ghp_ then 36 letters or digits): it is blocked',
});

/** The fixed list, in the order verify prints it. */
export const CHECKS = Object.freeze(['user layer', 'brief claude', 'deny floor claude', 'prompt hook claude']);

/** A private directory under the OS temporary directory, removed after fn. @template T @param {(dir: string) => T} fn @returns {T} */
function inScratch(fn) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'phw-verify-')));
  try {
    return fn(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

/** @param {string} item @param {Evidence} base */
const manualOnly = (item, base) => ({ item, ok: null, result: 'not measured here: it loads only in a session', evidence: base,
  manual: MANUAL[/** @type {keyof typeof MANUAL} */ (item)] });

/** @param {Env} env @returns {Outcome} */
export function userLayer(env) {
  const mode = adminInstalled(env) ? 'managed' : 'user';
  const [code, lines] = runLines(...userCheck(['--check', '--hooks=' + mode], env), env);
  const n = issues(lines);
  if (code === 0 && n === 0) return { item: 'user layer', ok: true, result: 'matches ' + words().source, evidence: 'installed' };
  const what = n ? n + ' target(s) differ' : 'the installer\'s --check exited ' + code;
  return { item: 'user layer', ok: false, result: what + '; run ' + words().fix, evidence: 'none' };
}

/**
 * Our installed prompt hook commands for one harness, user layer first, then the admin layer.
 * @param {Env} env @param {keyof typeof HARNESSES} h @returns {string[]}
 */
export function hookCommands(env, h) {
  const cmds = [inHome(env, '.claude', 'settings.json'), adminDropin(env)].flatMap((p) => commands(readJson(p)[0], 'UserPromptSubmit'));
  return cmds.filter((c) => pasteParts(c) !== null && c.includes('--harness ' + h));
}

/**
 * Run one hook command as the harness does: /bin/sh -c, the payload on stdin, in a scratch directory.
 * @param {string} cmd @param {string} prompt @param {Env} env
 */
export function runHook(cmd, prompt, env) {
  /** @type {Env} */
  const child = { ...env };
  delete child.PMHWC_PASTE_WRAPPER;
  return inScratch((dir) => runAbsolute('/bin/sh', ['-c', cmd], { env: child, cwd: dir, input: JSON.stringify({ prompt }), timeout: HOOK_TIMEOUT_MS }));
}

/** Blocked, in Claude Code's protocol: decision block and exit 0. @param {{ code: number, stdout: string }} r */
export function blocked(r) {
  if (r.code !== 0) return false;
  try {
    return JSON.parse(r.stdout).decision === 'block';
  } catch {
    return false;
  }
}

/** Passed: exit 0 and no decision printed. @param {{ code: number, stdout: string }} r */
export const passed = (r) => r.code === 0 && !/"decision"/.test(r.stdout);

/** @param {Env} env @param {keyof typeof HARNESSES} h @returns {Outcome} */
export function promptHook(env, h) {
  const item = 'prompt hook ' + h;
  const manual = MANUAL[/** @type {keyof typeof MANUAL} */ (item)];
  const cmds = hookCommands(env, h);
  if (!cmds.length) return { item, ok: false, result: 'no installed prompt hook found for ' + HARNESSES[h], evidence: 'none', manual };
  const cmd = cmds[0];
  const block = runHook(cmd, 'verify ' + testToken(), env);
  const pass = runHook(cmd, CLEAN_PROMPT, env);
  const b = blocked(block);
  const p = passed(pass);
  if (b && p) return { item, ok: true, result: 'the installed command blocks a test credential and passes a clean prompt', evidence: 'installed', manual };
  const what = [b ? '' : 'did not block a test credential', p ? '' : 'did not pass a clean prompt'].filter(Boolean).join(' and ');
  return { item, ok: false, result: 'the installed command ' + what, evidence: 'none', manual };
}

/**
 * Every check, in CHECKS order.
 * @param {Env} env @returns {Outcome[]}
 */
export function verify(env) {
  const user = userLayer(env);
  /** @type {Evidence} */
  const base = user.ok ? 'installed' : 'none';
  return [
    user,
    manualOnly('brief claude', base),
    manualOnly('deny floor claude', base),
    ...promptHooks(env),
  ];
}

/** The item verify prints instead of the prompt-hook item on a Windows node. */
export const NO_HOOKS_HERE = Object.freeze({
  item: 'prompt hooks', ok: null, evidence: /** @type {Evidence} */ ('none'),
  result: 'do not apply: install registers no fixed-pattern hook on Windows outside WSL (#606, ADR-0055); run phw under WSL for them',
});

/**
 * The prompt-hook item. On a Windows node (Git Bash) install registers no fixed-pattern hook, so there is
 * nothing to measure and no session step to take: one line says so, with no MANUAL line (lens on PR #650).
 * @param {Env} env @param {string} [platform] @returns {Outcome[]}
 */
export function promptHooks(env, platform = process.platform) {
  if (platform === 'win32') return [{ ...NO_HOOKS_HERE }];
  return [promptHook(env, 'claude')];
}

/** The printed lines: one CHECK line per item, then its MANUAL line when it has one. @param {Outcome[]} outcomes */
export function render(outcomes) {
  const width = Math.max(...outcomes.map((o) => o.item.length));
  /** @type {string[]} */
  const lines = [];
  for (const o of outcomes) {
    const mark = o.ok === null ? '' : (o.ok ? 'ok: ' : 'FAIL: ');
    lines.push('CHECK   ' + o.item.padEnd(width) + '  ' + mark + o.result + ' (evidence: ' + o.evidence + ')');
    if (o.manual && o.evidence !== 'loaded') lines.push('MANUAL  ' + o.item.padEnd(width) + '  ' + o.manual);
  }
  return lines;
}

/** 1 when a measured check failed, else 0. @param {Outcome[]} outcomes */
export const exitCode = (outcomes) => (outcomes.some((o) => o.ok === false) ? 1 : 0);
