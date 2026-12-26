// Which of our hooks each layer actually registers, read from the installed files (#493, S22 of #470;
// moved from global/workstation.py). A hook counts only when its entry is registered AND the script it
// runs is present; a removed hook's entry is named whenever it is still registered, script or not.
// node: modules only.
import fs from 'node:fs';
import path from 'node:path';
import { NAME, pathlibJoin, inHome, isFile, readJson, get, truthy, isDict } from './common.js';
import { adminDropin } from './admin.js';
import { termLeftovers } from '../term-leftovers.js';

/** @typedef {import('./common.js').Env} Env */

// The HITL picker guard was removed (ADR-0013, 2026-10-05 amendment, Issue #60); its name is kept so
// status can name an entry an earlier install left registered.
export const GUARD = 'hitl-escalation-guard.sh';
export const LEFTOVER = 'removed picker guard still registered (Claude Code)';
// The prompt hook (ADR-0033) is the fixed-pattern check's prompt half since #600 (src/hooks/pattern-check.js,
// installed as a file by #588); it was `phw hook prompt` (Node since #488) until then. Its command, as both
// installers render it: /usr/bin/env -u NODE_OPTIONS -u NODE_ICU_DATA -u NODE_PATH -u NODE_COMPILE_CACHE
// "<node>" "<.../pattern-check.js>" prompt --harness H --config "<conf>". It counts only when its entry is
// registered AND the node and the script it runs are files. ~~Status still names it the paste filter: its
// notices are the paste filter's, and the wrapper beside it is too (until #590).~~ Since #606 status names it
// the fixed-pattern check on its hooks line, the wrapper being gone (#590). An entry of `phw hook prompt`,
// or of the Python core before it, that an earlier install left registered is named as a leftover.
export const PASTE = '--harness ';
export const OLD_PASTE = 'clipboard_guard.py';
/** @param {string} harness */
export const oldPasteLeftover = (harness) => 'removed Python paste filter still registered (' + harness + ')';
const PASTE_NODE = /^(?:\/bin\/sh -c ')?\/usr\/bin\/env -u NODE_OPTIONS -u NODE_ICU_DATA -u NODE_PATH -u NODE_COMPILE_CACHE "([^"]+)" "([^"]+)" prompt --harness /;
/** `phw hook prompt`'s command (user layer: bin/mhw.js, phw's name then; admin layer: its hook-entry.js copy), removed by #600. */
const HOOK_PROMPT = /"[^"]*[\\/](?:bin[\\/]mhw|hook-entry)\.js" (?:hook prompt )?--harness /;
/** @param {string} harness */
export const hookPromptLeftover = (harness) => 'removed phw hook prompt still registered (' + harness + ')';

/** [node, script] of our prompt hook command, or null. @param {string} cmd */
export function pasteParts(cmd) {
  const m = PASTE_NODE.exec(cmd);
  return m && /[\\/]pattern-check\.js$/.test(m[2]) ? [m[1], m[2]] : null; // either separator: the readers also run on Windows
}

/** True when one of cmds is `phw hook prompt`'s entry, which #600 removed. @param {string[]} cmds */
export const hookPromptRegistered = (cmds) => cmds.some((c) => HOOK_PROMPT.test(c));

/**
 * The FAIL item for a registered prompt hook whose node or entry is gone (an npm uninstall, an nvm switch, a
 * moved checkout), or null: the hook cannot start, so the filter must not just vanish from the list (#488,
 * PR #536 lens B3). The rendered command's start fallback says NOT checked on each prompt; this says it here.
 * @param {string[]} cmds
 * @param {string} harness
 * @returns {string | null}
 */
export function pasteFail(cmds, harness) {
  if (pasteOk(cmds)) return null;
  for (const c of cmds) {
    const p = pasteParts(c);
    if (!p) continue;
    const gone = p.filter((x) => !isFile(x));
    if (gone.length) return 'fixed-pattern check (' + harness + ') FAIL: ' + gone.join(' and ') + ' not found, the prompt hook cannot start';
  }
  return null;
}

/** True when one of cmds is our prompt hook whose node and entry are both files. @param {string[]} cmds */
export function pasteOk(cmds) {
  return cmds.some((c) => {
    const p = pasteParts(c);
    return p !== null && isFile(p[0]) && isFile(p[1]);
  });
}
// The restart guard was removed (ADR-0028); a v2 admin layer still registers it (Issue #52).
export const RESTART = 'restart_guard.py';
/** @param {string} harness */
export const restartLeftover = (harness) => 'removed restart guard still registered (' + harness + ')';

/** The paste filter's data directory: $XDG_DATA_HOME or ~/.local/share, then the project. @param {Env} env */
export function dataDir(env) {
  return env.XDG_DATA_HOME ? pathlibJoin(env.XDG_DATA_HOME, [NAME]) : inHome(env, '.local', 'share', NAME);
}

/**
 * Every hook command string registered for one event in a Claude Code JSON hooks document.
 * @param {unknown} doc
 * @param {string} event
 */
export function commands(doc, event) {
  /** @type {string[]} */
  const out = [];
  if (!isDict(doc)) return out;
  const hooks = get(doc, 'hooks');
  const groups = truthy(hooks) ? get(hooks, event) : undefined;
  for (const group of Array.isArray(groups) ? groups : []) {
    const inner = isDict(group) ? get(group, 'hooks') : undefined;
    for (const hook of Array.isArray(inner) ? inner : []) {
      const cmd = get(hook, 'command');
      if (typeof cmd === 'string') out.push(cmd);
    }
  }
  return out;
}

/** @param {unknown} doc */
const restartRegistered = (doc) => ['SessionStart', 'PreToolUse'].some((e) => commands(doc, e).some((c) => c.includes(RESTART)));

/**
 * {layer: [found] | 'not read'} for the user and admin layers.
 * @param {Env} env
 * @returns {Record<string, string[] | string>}
 */
export function readHooks(env) {
  /** @type {Record<string, string[] | string>} */
  const result = {};

  /** @type {string[]} */
  let found = [];
  let unread = false;
  let [doc, state] = readJson(inHome(env, '.claude', 'settings.json'));
  unread ||= state === 'not read';
  if (commands(doc, 'PreToolUse').some((c) => c.includes(GUARD))) found.push(LEFTOVER);
  if (restartRegistered(doc)) found.push(restartLeftover('Claude Code'));
  if (pasteOk(commands(doc, 'UserPromptSubmit'))) found.push('fixed-pattern check (Claude Code)');
  const failC = pasteFail(commands(doc, 'UserPromptSubmit'), 'Claude Code');
  if (failC) found.push(failC);
  if (commands(doc, 'UserPromptSubmit').some((c) => c.includes(OLD_PASTE))) found.push(oldPasteLeftover('Claude Code'));
  if (hookPromptRegistered(commands(doc, 'UserPromptSubmit'))) found.push(hookPromptLeftover('Claude Code'));
  result.user = unread && !found.length ? 'not read' : [...found, ...(unread ? ['a file not read'] : [])];

  found = [];
  unread = false;
  [doc, state] = readJson(adminDropin(env));
  unread ||= state === 'not read';
  if (commands(doc, 'PreToolUse').some((c) => c.includes(GUARD))) found.push(LEFTOVER);
  if (restartRegistered(doc)) found.push(restartLeftover('Claude Code'));
  if (pasteOk(commands(doc, 'UserPromptSubmit'))) found.push('fixed-pattern check (Claude Code)');
  const failAC = pasteFail(commands(doc, 'UserPromptSubmit'), 'Claude Code');
  if (failAC) found.push(failAC);
  if (commands(doc, 'UserPromptSubmit').some((c) => c.includes(OLD_PASTE))) found.push(oldPasteLeftover('Claude Code'));
  if (hookPromptRegistered(commands(doc, 'UserPromptSubmit'))) found.push(hookPromptLeftover('Claude Code'));
  result.admin = unread && !found.length ? 'not read' : [...found, ...(unread ? ['a file not read'] : [])];
  return result;
}

/**
 * 'admin: … · user: …'; a layer with nothing registered reads 'none'.
 * @param {Record<string, string[] | string>} found
 */
export function hooksText(found) {
  return ['admin', 'user'].map((layer) => {
    const value = found[layer] ?? 'not read';
    if (typeof value === 'string') return layer + ': ' + value;
    return layer + ': ' + (value.length ? value.join(', ') : 'none');
  }).join(' · ');
}

/**
 * The node the prompt hook runs, read from the installed hook commands (admin first), whether a process
 * running as the owner can replace it (or the libraries it loads), and FAIL when it is missing (D6 of #470,
 * #488; the owner accepted an owner-writable node, PR #536; the lock is open in ADR-0050, #502).
 * @param {Env} env
 */
export function hookNodeText(env) {
  /** @type {string[]} */
  const cmds = [];
  for (const p of [adminDropin(env), inHome(env, '.claude', 'settings.json')]) {
    cmds.push(...commands(readJson(p)[0], 'UserPromptSubmit'));
  }
  /** @type {string[]} */
  const nodes = [];
  for (const c of cmds) {
    const p = pasteParts(c);
    if (p && !nodes.includes(p[0])) nodes.push(p[0]);
  }
  if (!nodes.length) return 'no prompt hook registered';
  return nodes.map((n) => (isFile(n) ? nodeOwnership(n) : 'FAIL ' + n + ' not found: the prompt hook cannot run')).join('; ');
}

/**
 * A node path and whether a process running as this user can replace it, or a directory above it, or the
 * libraries it loads: '<node> (owner-writable: …)' or '<node> (not writable by you)'. phw install-admin
 * prints it on its NODE line (#496), and hookNodeText above reads it for status.
 * @param {string} n an absolute path
 */
export function nodeOwnership(n) {
  const uid = typeof process.getuid === 'function' ? process.getuid() : -1;
  let writable = false;
  try {
    let q = fs.realpathSync(n);
    for (;;) {
      const st = fs.statSync(q);
      if (st.uid === uid) writable = true;
      try {
        fs.accessSync(q, fs.constants.W_OK);
        writable = true;
      } catch {
        // not writable by this process
      }
      const up = path.dirname(q);
      if (up === q) break;
      q = up;
    }
  } catch {
    writable = false;
  }
  return uid !== 0 && writable ? n + ' (owner-writable: a process running as you can replace it, or the libraries it loads)'
    : n + ' (not writable by you)';
}

/**
 * [ok, text] for what an earlier install left of the term lists (#589): the salt and the hashed lists that
 * `phw add-term` wrote. Nothing reads them since #589 (no hashed list; since #733 the owner's own terms are the plain PHW_BLOCK_TERMS), so a leftover is not a
 * gap in a check: it is a file install removes. ok is false while one is there, so the summary names it.
 * @param {Env} env
 * @returns {[boolean, string]}
 */
export function termListsState(env) {
  const left = termLeftovers(pathlibJoin(dataDir(env), ['local-overlay']));
  if (!left.length) return [true, 'none (no hashed term list since #589)'];
  return [false, left.join(', ') + ': left by an earlier install, no longer read (#589); phw install moves them aside'];
}
