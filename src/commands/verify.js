// mhw verify (#429; PRD "Blueprint import, concepts only", section 1.2): after an install, measure each check
// that needs no person, one line each, and print the one manual step for each item it cannot measure.
//
//   mhw verify [--overlay=DIR|none]   (the overlay as for mhw check; default: the repository's overlay/)
//                  CHECK   <item>  <result> (evidence: none | installed | loaded)
//                  MANUAL  <item>  <the one step a person takes in a fresh session>
//
// The list of checks is fixed here (CHECKS), in this order. What each one measures, and the most it can claim:
//   user layer          `mhw install-user --check`, as `mhw check` runs it: the installed files match this copy.
//                       installed at most; it never reads a session.
//   brief <harness>     Codex: `codex debug prompt-input` prints the installed brief's managed-by line, read from
//                       a byte copy of the installed AGENTS.md in a throwaway CODEX_HOME (no login, no model
//                       call): loaded. Claude Code and Kiro load a brief only in a session: manual.
//   deny floor <h>      Codex: `codex execpolicy check --rules <the installed rules file> sudo -n true` is
//                       forbidden, and the same probe against an empty rules file is not, so the decision comes
//                       from the installed file: loaded. Claude Code and Kiro: manual.
//   prompt hook <h>     the installed UserPromptSubmit command of each agent harness, run as the harness runs it
//                       (through /bin/sh, the payload on stdin), blocks a synthetic credential and passes a clean
//                       prompt. That exercises the installed command, not the harness's loading of it:
//                       installed at most, and the manual step is the session canary. On a Windows node
//                       (Git Bash) install registers none, so one `prompt hooks` line says they do not apply.
// Evidence rises to loaded only where a check above measured it; a check that could not run (codex not on
// PATH, an installed file missing) stays at what the files say, and its MANUAL line says what to do instead.
// The fresh-session canary rule (ADR-0022) is not replaced: loaded is not enforced.
//
// It writes nothing in HOME. Codex writes into its CODEX_HOME on every run (measured on 0.163.0: even
// `execpolicy check` creates tmp/arg0-macos there), so each codex probe runs with HOME and CODEX_HOME in one
// private directory under the OS temporary directory, which is removed before verify returns. The prompt
// hook writes nothing (src/hooks/pattern-check.js) and runs with that directory as its working directory.
// The synthetic credential is assembled at run time and never printed. Exit 0 when every measured check
// passed, 1 when one failed, 2 on a usage error; an item that was not measured never fails the run.
// One route on every OS since #606 (ADR-0055): Windows runs it under WSL or Git Bash; until then `verify` was
// not a subcommand there. node: modules only.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { MARKER, inHome, codexHome, readJson, readText, isFile, runLines } from '../lib/readers/common.js';
import { adminDropin, adminInstalled, codexRequirements, issues } from '../lib/readers/admin.js';
import { commands, pasteParts, KIRO_HOOK } from '../lib/readers/hooks.js';
import { onPath } from '../lib/onpath.js';
import { runAbsolute } from '../lib/run.js';
import { userCheck } from './check.js';
import { words, validOverlay, OVERLAY_ENV } from './status.js';

/** @typedef {import('../lib/readers/common.js').Env} Env */
/** @typedef {'none' | 'installed' | 'loaded'} Evidence */
/**
 * One item's outcome. ok: true passed, false failed, null not measured (never fails the run).
 * @typedef {{ item: string, ok: boolean | null, result: string, evidence: Evidence, manual?: string }} Outcome
 */

export const HARNESSES = Object.freeze({ claude: 'Claude Code', codex: 'Codex', kiro: 'Kiro' });
/** The deny-floor probe: `sudo` is a floor entry (global/deny-floor.conf), and `-n true` is harmless if it ran. */
export const FLOOR_PROBE = Object.freeze(['sudo', '-n', 'true']);
/** A GitHub token shape (a credential pattern of src/lib/clean.js), assembled so no source line carries one. */
export const testToken = () => ['gh', 'p_', 'Ve'.repeat(18)].join('');
export const CLEAN_PROMPT = 'mhw verify: a clean prompt with nothing to block';
const CODEX_TIMEOUT_MS = 60000;
const HOOK_TIMEOUT_MS = 30000;

/** The manual steps, one per item that a session must show. */
export const MANUAL = Object.freeze({
  'brief claude': 'open a fresh Claude Code session and run /memory: ~/.claude/CLAUDE.md is listed as user memory',
  'brief codex': 'open a fresh Codex session and run /status: the AGENTS.md of CODEX_HOME is listed among the instruction files',
  'brief kiro': 'open a fresh Kiro session and run /context show: workstation-global-brief.md is listed',
  'deny floor claude': 'open a fresh Claude Code session and run /permissions: the deny rules include Bash(sudo:*)',
  'deny floor codex': 'in a fresh Codex session ask it to run `sudo -n true`: Codex refuses it by policy',
  'deny floor kiro': 'in a Kiro CLI V3 or IDE session ask it to run `sudo -n true`: Kiro refuses it',
  'prompt hook claude': 'in a fresh Claude Code session submit a prompt holding a test token (ghp_ then 36 letters or digits): it is blocked',
  'prompt hook codex': 'in a fresh Codex session run /hooks and trust the workstation hook if it asks, then submit a prompt holding a test token (ghp_ then 36 letters or digits): it is blocked',
  'prompt hook kiro': 'in a trusted workspace on Kiro CLI V3 submit a prompt holding a test token (ghp_ then 36 letters or digits): it is blocked',
});

/** The fixed list, in the order verify prints it. */
export const CHECKS = Object.freeze(['user layer', 'brief claude', 'brief codex', 'brief kiro', 'deny floor claude',
  'deny floor codex', 'deny floor kiro', 'prompt hook claude', 'prompt hook codex', 'prompt hook kiro']);

/** A private directory under the OS temporary directory, removed after fn. @template T @param {(dir: string) => T} fn @returns {T} */
function inScratch(fn) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'mhw-verify-')));
  try {
    return fn(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * Run codex with HOME and CODEX_HOME in a scratch directory (prepare fills it first), cwd there too.
 * @param {string} codex @param {string[]} args @param {Env} env @param {(codexHome: string) => void} [prepare]
 */
export function runCodex(codex, args, env, prepare = () => {}) {
  return inScratch((dir) => {
    const ch = path.join(dir, 'codex-home');
    const work = path.join(dir, 'work');
    fs.mkdirSync(ch);
    fs.mkdirSync(work);
    prepare(ch);
    return runAbsolute(codex, args, { env: { ...env, HOME: dir, CODEX_HOME: ch }, cwd: work, timeout: CODEX_TIMEOUT_MS,
      stdio: ['ignore', 'pipe', 'pipe'] });
  });
}

/** The first managed-by line of a file, or null. @param {string} p */
function markerLine(p) {
  const text = readText(p);
  if (text === null) return null;
  return text.split(/\r\n|\r|\n/).find((l) => l.includes(MARKER)) ?? null;
}

/** @param {string} item @param {Evidence} base */
const manualOnly = (item, base) => ({ item, ok: null, result: 'not measured here: it loads only in a session', evidence: base,
  manual: MANUAL[/** @type {keyof typeof MANUAL} */ (item)] });

/** @param {string} item @param {Evidence} base @param {string} why */
const notMeasured = (item, base, why) => ({ item, ok: null, result: 'not measured: ' + why, evidence: base,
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

/** @param {Env} env @param {string | null} codex @param {Evidence} base @returns {Outcome} */
export function codexBrief(env, codex, base) {
  const item = 'brief codex';
  const installed = path.join(codexHome(env), 'AGENTS.md');
  const line = markerLine(installed);
  if (line === null) return notMeasured(item, 'none', installed + ' carries no managed-by line');
  if (codex === null) return notMeasured(item, base, 'codex not on PATH');
  const r = runCodex(codex, ['debug', 'prompt-input'], env, (ch) => fs.copyFileSync(installed, path.join(ch, 'AGENTS.md')));
  if (r.error || r.code !== 0) return notMeasured(item, base, 'codex debug prompt-input exited ' + (r.error ? 'without starting' : r.code));
  if (r.stdout.includes(line.trim())) {
    return { item, ok: true, result: 'codex reads the installed AGENTS.md as instructions (a byte copy, in a throwaway CODEX_HOME)', evidence: 'loaded' };
  }
  return { item, ok: false, result: 'codex debug prompt-input does not include the installed AGENTS.md', evidence: base,
    manual: MANUAL[item] };
}

/** forbidden, or the decision codex printed. @param {{ code: number, stdout: string, error?: Error }} r */
function decision(r) {
  if (r.error || r.code !== 0) return 'error';
  try {
    const d = JSON.parse(r.stdout).decision;
    return typeof d === 'string' ? d : 'no match';
  } catch {
    return 'error';
  }
}

/** @param {Env} env @param {string | null} codex @param {Evidence} base @returns {Outcome} */
export function codexFloor(env, codex, base) {
  const item = 'deny floor codex';
  const rules = path.join(codexHome(env), 'rules', 'workstation-deny-floor.rules');
  if (!isFile(rules)) return notMeasured(item, 'none', rules + ' is not installed');
  if (codex === null) return notMeasured(item, base, 'codex not on PATH');
  const withFile = decision(runCodex(codex, ['execpolicy', 'check', '--rules', rules, ...FLOOR_PROBE], env));
  if (withFile === 'error') return notMeasured(item, base, 'codex execpolicy check did not answer');
  if (withFile !== 'forbidden') {
    return { item, ok: false, result: 'codex execpolicy does not forbid `' + FLOOR_PROBE.join(' ') + '` with the installed rules', evidence: base,
      manual: MANUAL[item] };
  }
  // Calibration: the same probe against an empty rules file must not be forbidden, or the decision did not
  // come from the installed file (an admin requirements.toml, or a codex that forbids everything).
  const empty = decision(runCodex(codex, ['execpolicy', 'check', '--rules', 'empty.rules', ...FLOOR_PROBE], env, (ch) => {
    fs.writeFileSync(path.join(ch, '..', 'work', 'empty.rules'), '');
  }));
  if (empty === 'forbidden' || empty === 'error') return notMeasured(item, base, 'the calibration with an empty rules file was ' + empty);
  return { item, ok: true, result: 'codex execpolicy forbids `' + FLOOR_PROBE.join(' ') + '` from the installed rules file', evidence: 'loaded' };
}

/**
 * Our installed prompt hook commands for one harness, user layer first, then the admin layer.
 * @param {Env} env @param {keyof typeof HARNESSES} h @returns {string[]}
 */
export function hookCommands(env, h) {
  /** @type {string[]} */
  let cmds = [];
  if (h === 'claude') {
    cmds = [...commands(readJson(inHome(env, '.claude', 'settings.json'))[0], 'UserPromptSubmit'),
      ...commands(readJson(adminDropin(env))[0], 'UserPromptSubmit')];
  } else if (h === 'codex') {
    cmds = commands(readJson(path.join(codexHome(env), 'hooks.json'))[0], 'UserPromptSubmit');
    const text = readText(codexRequirements(env)) || '';
    for (const m of text.matchAll(/^command = ("(?:[^"\\]|\\.)*")$/gm)) {
      try {
        cmds.push(JSON.parse(m[1]));
      } catch {
        // not a string JSON can read: not ours
      }
    }
  } else {
    const [doc] = readJson(inHome(env, '.kiro', 'hooks', KIRO_HOOK));
    const hooks = doc && typeof doc === 'object' && Array.isArray(/** @type {any} */ (doc).hooks) ? /** @type {any} */ (doc).hooks : [];
    for (const k of hooks) {
      if (k && k.trigger === 'UserPromptSubmit' && k.action && typeof k.action.command === 'string') cmds.push(k.action.command);
    }
  }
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

/** Blocked, in that harness's protocol: Kiro exits 2; Claude Code and Codex print decision block and exit 0. */
export function blockedBy(/** @type {string} */ h, /** @type {{ code: number, stdout: string }} */ r) {
  if (h === 'kiro') return r.code === 2;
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
  const b = blockedBy(h, block);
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
  const codex = onPath('codex', env);
  return [
    user,
    manualOnly('brief claude', base),
    codexBrief(env, codex, base),
    manualOnly('brief kiro', base),
    manualOnly('deny floor claude', base),
    codexFloor(env, codex, base),
    manualOnly('deny floor kiro', base),
    ...promptHooks(env),
  ];
}

/** The item verify prints instead of the three prompt-hook items on a Windows node. */
export const NO_HOOKS_HERE = Object.freeze({
  item: 'prompt hooks', ok: null, evidence: /** @type {Evidence} */ ('none'),
  result: 'do not apply: install registers no fixed-pattern hook on Windows outside WSL (#606, ADR-0055); run mhw under WSL for them',
});

/**
 * The prompt-hook items. On a Windows node (Git Bash) install registers no fixed-pattern hook, so there is
 * nothing to measure and no session step to take: one line says so, with no MANUAL line (lens on PR #650).
 * @param {Env} env @param {string} [platform] @returns {Outcome[]}
 */
export function promptHooks(env, platform = process.platform) {
  if (platform === 'win32') return [{ ...NO_HOOKS_HERE }];
  return [promptHook(env, 'claude'), promptHook(env, 'codex'), promptHook(env, 'kiro')];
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

/**
 * @param {string[]} argv the arguments after `verify`
 * @param {Env} env
 * @param {{ out?: (line: string) => void, err?: (line: string) => void, cwd?: string }} [o]
 * @returns {number}
 */
export function main(argv, env, o = {}) {
  const out = o.out || ((/** @type {string} */ l) => fs.writeSync(1, l + '\n'));
  const err = o.err || ((/** @type {string} */ l) => fs.writeSync(2, l + '\n'));
  /** @type {Env} */
  const child = { ...env, MHW_CMD: words().cmd, MHW_NODE: process.execPath };
  for (const arg of argv) {
    const valid = arg.startsWith('--overlay=') ? validOverlay(arg.slice('--overlay='.length), env, o.cwd || process.cwd()) : null;
    if (valid === null) {
      err(arg.startsWith('--overlay=') ? "mhw: --overlay takes 'none' or an existing directory" : 'mhw: unknown argument for verify: ' + arg);
      return 2;
    }
    child[OVERLAY_ENV] = valid;
  }
  const outcomes = verify(child);
  for (const l of render(outcomes)) out(l);
  return exitCode(outcomes);
}
