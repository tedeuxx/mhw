// The settings status reads from each agent harness's own files (#493, S22 of #470; moved from
// global/workstation.py): the session defaults each layer sets, the Claude Code plugins enabled, the
// working method and where the plugin duplicates it, and the pre-authorisation (permission mode and
// allow-list size). Read-only. node: modules only.
import { pathlibJoin, inHome, readJson, get, truthy, isDict, unreadable } from './common.js';
import { adminDropin } from './admin.js';
import { dumps, cmpStr } from '../py.js';

/** @typedef {import('./common.js').Env} Env */
/** @typedef {[string, string, string, string]} Setting [agent harness, layer, key, value] */

/** str.strip('"'). @param {string} s */
function stripQuotes(s) {
  let a = 0;
  let b = s.length;
  while (a < b && s[a] === '"') a++;
  while (b > a && s[b - 1] === '"') b--;
  return s.slice(a, b);
}

/** json.dumps(value).strip('"') of a scalar setting. @param {unknown} value */
function settingText(value) {
  return stripQuotes(dumps(value, { ensureAscii: true, sortKeys: false }));
}

/**
 * Session-default settings each layer sets, as [agent harness, layer, key, value]. Claude Code: user and
 * workspace settings.json (+ settings.local.json). The admin layer is reported as a layer.
 * @param {Env} env
 * @param {string | null} wsRoot
 * @returns {Setting[]}
 */
export function readSettings(env, wsRoot) {
  /** @type {Setting[]} */
  const out = [];
  const claude = [['user', inHome(env, '.claude', 'settings.json')]];
  if (wsRoot) {
    claude.push(['workspace', pathlibJoin(wsRoot, ['.claude', 'settings.json'])],
      ['workspace', pathlibJoin(wsRoot, ['.claude', 'settings.local.json'])]);
  }
  for (const [layer, p] of claude) {
    const [doc] = readJson(p);
    if (!isDict(doc)) continue;
    const permsRaw = get(doc, 'permissions');
    const perms = isDict(permsRaw) ? permsRaw : {};
    for (const [key, value] of /** @type {Array<[string, unknown]>} */ ([['model', get(doc, 'model')],
      ['effortLevel', get(doc, 'effortLevel')], ['permissions.defaultMode', get(perms, 'defaultMode')],
      ['disableAllHooks', get(doc, 'disableAllHooks')]])) {
      if (value !== null && value !== undefined && !isDict(value) && !Array.isArray(value)) {
        out.push(['Claude Code', layer, key, settingText(value)]);
      }
    }
  }
  return out;
}

/** @typedef {{ harness: string, layer: string, reason: string }} Unread */

/**
 * The session-default sources readSettings reads that are there and cannot be read, per agent harness
 * and layer. A view that finds no value for a harness says `not read (<reason>)` for these, never
 * `default` (PR #535 lens).
 * @param {Env} env
 * @param {string | null} wsRoot
 * @returns {Unread[]}
 */
export function unreadSources(env, wsRoot) {
  /** @type {Array<[string, string, string, 'json' | 'text']>} */
  const sources = [['Claude Code', 'user', inHome(env, '.claude', 'settings.json'), 'json']];
  if (wsRoot) {
    sources.push(['Claude Code', 'workspace', pathlibJoin(wsRoot, ['.claude', 'settings.json']), 'json'],
      ['Claude Code', 'workspace', pathlibJoin(wsRoot, ['.claude', 'settings.local.json']), 'json']);
  }
  /** @type {Unread[]} */
  const out = [];
  for (const [harness, layer, p, kind] of sources) {
    const reason = unreadable(p, kind);
    if (reason) out.push({ harness, layer, reason });
  }
  return out;
}

/**
 * Claude Code plugins enabled in the user settings, minus those a project settings file disables.
 * @param {Env} env
 * @param {string | null} wsRoot
 */
export function enabledPlugins(env, wsRoot) {
  /** @type {Map<string, boolean>} */
  const enabled = new Map();
  const sources = [inHome(env, '.claude', 'settings.json')];
  if (wsRoot) sources.push(pathlibJoin(wsRoot, ['.claude', 'settings.json']), pathlibJoin(wsRoot, ['.claude', 'settings.local.json']));
  for (const src of sources) {
    const [doc, state] = readJson(src);
    if (state !== 'read') continue;
    const plugins = get(doc, 'enabledPlugins');
    if (isDict(plugins)) {
      for (const [name, on] of Object.entries(/** @type {Record<string, unknown>} */ (plugins))) enabled.set(name, truthy(on));
    }
  }
  return [...enabled].filter(([, on]) => on).map(([n]) => n).sort(cmpStr);
}

export const METHOD_PLUGIN = 'tadeumendonca-skills';
/** What the owner does about it: no mhw command edits a plugin. */
export const PLUGIN_OFF = 'disable it with /plugin in Claude Code';

/**
 * The working method's state from install.sh --check, and where the plugin duplicates it (#61).
 * @param {string[]} userLines
 * @param {string[]} claudePlugins
 * @returns {{ installed: boolean | null, duplicate: string[] }}
 */
export function methodState(userLines, claudePlugins) {
  /** @type {boolean | null} */
  let installed = null;
  for (const line of userLines) {
    if (line.startsWith('METHOD  installed: ')) installed = true;
    else if (line.startsWith('METHOD  not installed')) installed = false;
  }
  /** @type {string[]} */
  const dup = [];
  if (claudePlugins.some((p) => p.split('@')[0] === METHOD_PLUGIN)) dup.push('Claude Code');
  return { installed, duplicate: installed ? dup : [] };
}

/**
 * [mode, layer]: the first permissions.defaultMode found in precedence order, managed first; [null,
 * reason] when a layer that is there cannot be read before any mode is found, since that layer may set
 * the mode in effect.
 * @param {Env} env
 * @param {string | null} wsRoot
 * @returns {[string | null, string]}
 */
export function claudeMode(env, wsRoot) {
  const layers = [['admin', adminDropin(env)]];
  if (wsRoot) {
    layers.push(['project local', pathlibJoin(wsRoot, ['.claude', 'settings.local.json'])],
      ['project', pathlibJoin(wsRoot, ['.claude', 'settings.json'])]);
  }
  layers.push(['user', inHome(env, '.claude', 'settings.json')]);
  for (const [name, p] of layers) {
    const [doc, state] = readJson(p);
    if (state === 'not read') return [null, /** @type {string} */ (unreadable(p, 'json'))];
    const mode = get(get(doc, 'permissions'), 'defaultMode');
    if (typeof mode === 'string') return [mode, name];
  }
  return ['default', 'none set'];
}

/**
 * What the admin layer says about the mode a session starts in, in the summary's words; null when it says nothing.
 * It beats every other layer, so what this returns is the mode in effect.
 * @param {Env} env
 * @returns {string | null}
 */
export function adminModeText(env) {
  const p = adminDropin(env);
  const [doc, state] = readJson(p);
  if (state === 'not read') return 'not read (' + unreadable(p, 'json') + ')';
  const mode = get(get(doc, 'permissions'), 'defaultMode');
  return typeof mode === 'string' ? 'permissions.defaultMode ' + mode + ' (admin)' : null;
}

/**
 * The pre-authorisation (Issue #83, ADR-0031): the permission mode in effect and the allow-list size,
 * read from the installed files. A command-line flag or a session-level change can still differ.
 * @param {Env} env
 * @param {string | null} wsRoot
 */
export function permissionsText(env, wsRoot) {
  const [mode, layer] = claudeMode(env, wsRoot);
  const settings = inHome(env, '.claude', 'settings.json');
  const [doc] = readJson(settings);
  const allow = get(get(doc, 'permissions'), 'allow');
  const claudeRules = unreadable(settings, 'json');
  const nClaude = claudeRules ? 'allow rules not read (' + claudeRules + ')' : (Array.isArray(allow) ? allow.length : 0) + ' allow rules';
  const claude = mode === null ? 'mode not read (' + layer + ')' : mode + ' (' + layer + ')';
  return 'Claude Code: ' + claude + ', ' + nClaude;
}
