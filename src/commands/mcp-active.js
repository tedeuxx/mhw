// The MCP active set (Issue #219, ADR-0041): the Node form of the deleted global/mcp/mcp_active.py (#485,
// S14 of #470). The servers of the local MCP definition are the set, and every other MCP server Claude Code
// would start is turned off through its own switch.
//
//   node src/render/mcp.js --active --mode=install|check|dry-run|uninstall [--stamp=S] [--source=FILE]
//
// src/render/mcp.js checks the arguments and calls run() here; phw install-user runs it on every phw
// install, check and uninstall:
//
//   Claude Code  a deniedMcpServers entry in ~/.claude/settings.json, always by serverName: a server in
//                ~/.claude.json, a claude.ai connector declared "off", and a server a plugin provides, as
//                plugin:<plugin>:<server>, read from the plugins' own files. Never by URL or command: such an
//                entry blocks every server at that address, a connector included (#946)
//   Claude app   report only: its configuration has no switch for one server
//
// claude-in-chrome is denied in Claude Code by every install on macOS and Linux, whether or not a file names it,
// with a declared set or none, and with a definition that is refused:
// chrome-devtools is the one browser tool (ADR-0058, #701). Nothing else happens until the definition declares
// "active_set": with no definition, or one without that key, no other server is turned off, and what an earlier
// install turned off is turned back on. Exempt, never touched and never reported: the server an agent app writes
// for its own REPL (decision 2), and computer-use, which drives the desktop and stays on (EXEMPT). Only names
// and counts are printed, never a command, a URL or any other value.
// Each change keeps the previous file as <config>.pmhwc-mcp-active-backup (0600); what was changed is
// recorded in the manifest (mcp-managed.json, "active"), so uninstall restores exactly that.
//
// Same lines, exit codes and files as the original; test/golden/S14 holds the transcripts recorded from it,
// and test/golden/S14/expected-differences.json names every intended difference. Python semantics are kept
// where they change bytes or decisions: str.splitlines(), sorted() by code point, == on dicts, the
// os.path.expandvars, fnmatch and urlsplit rules a deny entry is matched with. node: modules and the
// renderer's own helpers only.
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { dumps, cmpStr } from '../lib/py.js';
import { PyOSError } from '../lib/py-os.js';
import { RETIRED_NAMES } from '../lib/retired.js';
import { readSettings, refusedShape } from '../render/settings-merge.js';
import {
  Refuse, SURFACES, MANIFEST_KEYS, ACTIVE_BACKUP, BROWSER_TOOL, isD, get, pyEq, home, surfaceTarget,
  defaultSource, manifestPath, loadManifestDoc, writeManifest, provenance, atomicWrite,
  committable, loadSource, activeFacts, withdrawnLine, readJson, entries, keysOf, has, dict,
  exists, isDir, clsOf, msgOf, truthy,
} from '../render/mcp.js';

/** @typedef {import('../render/mcp.js').Ctx} Ctx @typedef {import('../render/mcp.js').Dict} Dict */

export const TAG = '(MCP active set)';
// Decision 2 of Issue #219: an agent app's own server, node_repl (named in the Issue). Matched by name, so a server of the
// owner's under that name is exempt too. computer-use joined it with #701: no switch-off applies to it.
export const EXEMPT = ['node_repl', 'computer-use'];
// Claude Code's built-in Chrome server: in no file, so every install denies it by name (documented: the
// settings reference says a deniedMcpServers entry for claude-in-chrome blocks
// the server). Not probed in a signed-in session.
export const CLAUDE_BUILTIN_BROWSER = 'claude-in-chrome';
const CONNECTOR = 'claude.ai '; // the documented serverName of a claude.ai connector is "claude.ai <Name>"
export const BACKUP = ACTIVE_BACKUP;
/** sorted() of strings, by code point. @param {Iterable<string>} xs */
const sorted = (xs) => [...xs].sort(cmpStr);
/** x in list, by Python ==. @param {unknown} x @param {unknown[]} list */
const pyIn = (x, list) => list.some((v) => pyEq(v, x));

/** The declared set, or none: an undeclared set turns off only the withdrawn browser tool. */
export class ActiveSet {
  unread = false; // a definition that was refused: what an earlier run turned off stays off

  /** @param {Map<string, any>} facts what the renderer computed (activeFacts) @param {boolean} [none] an uninstall: nothing is turned off */
  constructor(facts, none = false) {
    this.none = none;
    this.declared = /** @type {boolean} */ (facts.get('declared'));
    this.servers = new Set(/** @type {string[]} */ (facts.get('servers')));
    /** @type {string[]} */
    this.on = facts.get('on');
    /** @type {string[]} */
    this.off = facts.get('off');
    /** @type {Map<string, Set<string>>} */
    this.policy = new Map(entries(facts.get('policy')).map(([s, names]) => [s, new Set(names)]));
    // name -> the surfaces a set member belongs on: its own, and a policy server's.
    /** @type {Map<string, Set<string>>} */
    this.where = new Map(entries(facts.get('where')).map(([n, v]) => [n, new Set(v)]));
    // name -> the Claude Code entries a kept server runs as. A deny that matches one would block it too.
    /** @type {Map<string, Dict[]>} */
    this.kept = facts.get('kept');
  }

  /** The set members configured on this surface. @param {string} surface */
  members(surface) {
    return sorted([...this.servers].filter((n) => (this.where.get(n) || new Set(SURFACES)).has(surface)));
  }

  /** True when a declared set leaves this server out and it is not exempt. @param {string} surface @param {string} name */
  outside(surface, name) {
    return this.declared && !EXEMPT.includes(name) && !this.servers.has(name) && !(this.policy.get(surface) || new Set()).has(name);
  }
}

/**
 * "a, b (2)". A plugin's name and a server's key come from a third party's file: a control character or a line
 * separator in one is printed as "?", so it cannot start a line of the output.
 * @param {Iterable<string>} items
 */
export function names(items) {
  const list = [...items].map((n) => n.replaceAll(/[\x00-\x1f\x7f-\x9f\u2028\u2029]/g, '?'));
  return list.join(', ') + ' (' + list.length + ')';
}

/** -> [exists, data]. Refuse(3) when the file is not a readable JSON object. @param {string} file @returns {[boolean, Map<string, any>]} */
export function readJsonObject(file) {
  let data;
  try {
    data = readJson(file);
  } catch (e) {
    if (e instanceof PyOSError && e.cls === 'FileNotFoundError') return [false, dict()];
    throw new Refuse(3, 'not readable JSON (' + clsOf(e) + '); left untouched');
  }
  if (!isD(data)) throw new Refuse(3, 'not a JSON object; left untouched');
  return [true, /** @type {Map<string, any>} */ (data)];
}

/** A plugin's own file: the data, or null when it is absent or unreadable (never a refusal). @param {string} file */
function quietJson(file) {
  try {
    return readJsonObject(file)[1];
  } catch (e) {
    if (e instanceof Refuse) return null;
    throw e;
  }
}

// ------------------------------------------------------------------------------------- Claude Code

/** The names a glob `*` lists in a directory: every entry not starting with a dot. @param {string} dir */
function globNames(dir) {
  try {
    return fs.readdirSync(dir).filter((n) => !n.startsWith('.'));
  } catch {
    return [];
  }
}

/**
 * [plugin, directory] for each installed plugin (installed_plugins.json) and each plugin claude.ai synced
 * (plugins/synced/<source>/<plugin>).
 * @param {string} h @param {Ctx} ctx
 */
export function pluginRoots(h, ctx) {
  const base = path.join(h, '.claude', 'plugins');
  /** @type {Array<[string, string]>} */
  const roots = [];
  const installed = quietJson(path.resolve(ctx.cwd, base, 'installed_plugins.json')) || dict();
  const plugins = get(installed, 'plugins', dict());
  for (const [key, installs] of isD(plugins) ? entries(plugins) : []) {
    for (const inst of Array.isArray(installs) ? installs : []) {
      const p = isD(inst) ? get(inst, 'installPath') : null;
      if (typeof p === 'string' && p) roots.push([key.split('@')[0], p]);
    }
  }
  const synced = path.join(base, 'synced');
  /** @type {string[]} */
  const dirs = [];
  for (const a of globNames(path.resolve(ctx.cwd, synced))) {
    for (const b of globNames(path.resolve(ctx.cwd, synced, a))) dirs.push(path.join(synced, a, b));
  }
  for (const d of sorted(dirs)) if (isDir(path.resolve(ctx.cwd, d))) roots.push([path.basename(d), d]);
  return roots;
}

/**
 * [label, server] for each MCP server a plugin provides, from its .mcp.json and from an inline mcpServers
 * object in its .claude-plugin/plugin.json. The label is plugin:<plugin>:<server>, the name Claude Code
 * registers the server by: <plugin> is the manifest's "name", else the folder or install key.
 * @param {string} h @param {Ctx} ctx
 */
export function pluginServers(h, ctx) {
  /** @type {Array<[string, Dict]>} */
  const found = [];
  for (const [fallback, root] of pluginRoots(h, ctx)) {
    const manifest = quietJson(path.resolve(ctx.cwd, root, '.claude-plugin', 'plugin.json'));
    const name = get(manifest, 'name');
    const plugin = typeof name === 'string' && name ? name : fallback;
    for (const [read, inline] of /** @type {Array<[Map<string, any> | null, boolean]>} */ ([[quietJson(path.resolve(ctx.cwd, root, '.mcp.json')), false], [manifest, true]])) {
      const doc = read?.size ? read : dict();
      const servers = inline || doc.has('mcpServers') ? doc.get('mcpServers') : doc;
      for (const [key, s] of isD(servers) ? entries(servers) : []) {
        if (isD(s)) found.push(['plugin:' + plugin + ':' + key, s]);
      }
    }
  }
  return found;
}

/** [command, ...args] when both are strings, else null. @param {Dict} server */
function commandOf(server) {
  const command = get(server, 'command');
  const args = get(server, 'args', []);
  if (typeof command === 'string' && command && Array.isArray(args) && args.every((a) => typeof a === 'string')) return [command, ...args];
  return null;
}

/**
 * os.path.expandvars on POSIX: $name and ${name} replaced by the environment's value; an unknown name,
 * ${} and a lone $ are left as written.
 * @param {string} s @param {Record<string, string | undefined>} env
 */
export function expandvars(s, env) {
  if (!s.includes('$')) return s;
  return s.replaceAll(/\$(\w+|\{[^}]*\})/g, (m, /** @type {string} */ name) => {
    const key = name.startsWith('{') && name.endsWith('}') ? name.slice(1, -1) : name;
    return Object.hasOwn(env, key) && env[key] !== undefined ? /** @type {string} */ (env[key]) : m;
  });
}

/**
 * fnmatch.fnmatchcase(name, pat): * any run, ? one character, [seq] [!seq] and ranges as Python's
 * fnmatch.translate reads them; a [ with no closing ] is literal. A linear scan, no regular expression.
 * @param {string} name @param {string} pat
 */
export function fnmatchcase(name, pat) {
  const s = Array.from(name);
  const p = Array.from(pat);
  /** One pattern item at pi: [matcher, next index]. @param {number} pi @returns {[(c: string) => boolean, number]} */
  const item = (pi) => {
    if (p[pi] === '?') return [() => true, pi + 1];
    if (p[pi] !== '[') return [(c) => c === p[pi], pi + 1];
    let j = pi + 1;
    if (p[j] === '!') j++;
    if (p[j] === ']') j++;
    while (j < p.length && p[j] !== ']') j++;
    if (j >= p.length) return [(c) => c === '[', pi + 1];
    let body = p.slice(pi + 1, j);
    const negate = body[0] === '!';
    if (negate) body = body.slice(1);
    if (!body.length) return [negate ? () => true : () => false, j + 1];
    /** @type {Array<[string, string]>} */
    const ranges = [];
    for (let k = 0; k < body.length; k++) {
      if (k + 2 < body.length && body[k + 1] === '-') {
        ranges.push([body[k], body[k + 2]]);
        k += 2;
      } else ranges.push([body[k], body[k]]);
    }
    const inClass = (/** @type {string} */ c) => ranges.some(([lo, hi]) => cmpStr(lo, c) <= 0 && cmpStr(c, hi) <= 0);
    return [(c) => inClass(c) !== negate, j + 1];
  };
  let si = 0;
  let pi = 0;
  let starP = -1;
  let starS = 0;
  while (si < s.length) {
    if (pi < p.length && p[pi] === '*') {
      while (pi < p.length && p[pi] === '*') pi++;
      starP = pi;
      starS = si;
      continue;
    }
    if (pi < p.length) {
      const [ok, nextP] = item(pi);
      if (ok(s[si])) {
        si++;
        pi = nextP;
        continue;
      }
    }
    if (starP < 0) return false;
    starS++;
    si = starS;
    pi = starP;
  }
  while (pi < p.length && p[pi] === '*') pi++;
  return pi === p.length;
}

const SCHEME = /^[A-Za-z][A-Za-z0-9+.-]*$/;
const WHATWG_C0_OR_SPACE = /^[\x00-\x20]+/;

/**
 * urllib.parse.urlsplit(url).hostname with the ValueErrors it raises: the lower-cased host, or null when
 * the URL has none; throws on an unbalanced or invalid bracketed host, and on a netloc whose NFKC form
 * gains a URL delimiter.
 * @param {string} input
 */
export function urlHostname(input) {
  let url = input.replace(WHATWG_C0_OR_SPACE, '').replaceAll(/[\t\r\n]/g, '');
  const colon = url.indexOf(':');
  if (colon > 0 && SCHEME.test(url.slice(0, colon))) url = url.slice(colon + 1);
  if (!url.startsWith('//')) return null;
  let end = url.length;
  for (const d of '/?#') {
    const k = url.indexOf(d, 2);
    if (k >= 0 && k < end) end = k;
  }
  const netloc = url.slice(2, end);
  if (netloc.includes('[') !== netloc.includes(']')) throw new Error('Invalid IPv6 URL');
  const hostinfo = netloc.slice(netloc.lastIndexOf('@') + 1);
  if (netloc.includes('[')) {
    const open = hostinfo.indexOf('[');
    if (open >= 0) {
      if (open > 0) throw new Error('Invalid IPv6 URL');
      const close = hostinfo.indexOf(']', open);
      const inner = close < 0 ? hostinfo.slice(open + 1) : hostinfo.slice(open + 1, close);
      const port = close < 0 ? '' : hostinfo.slice(close + 1);
      if (port && !port.startsWith(':')) throw new Error('Invalid IPv6 URL');
      bracketed(inner);
    }
  }
  checkNetloc(netloc);
  let host;
  const open = hostinfo.indexOf('[');
  if (open >= 0) {
    const rest = hostinfo.slice(open + 1);
    const close = rest.indexOf(']');
    host = close < 0 ? rest : rest.slice(0, close);
  } else {
    const c = hostinfo.indexOf(':');
    host = c < 0 ? hostinfo : hostinfo.slice(0, c);
  }
  if (!host) return null;
  const pct = host.indexOf('%');
  return pct < 0 ? host.toLowerCase() : host.slice(0, pct).toLowerCase() + host.slice(pct);
}

/** urllib.parse._check_bracketed_host: IPvFuture, or an IPv6 address (an IPv4 one is refused). @param {string} h */
function bracketed(h) {
  if (h.startsWith('v')) {
    if (!/^v[a-fA-F0-9]+\.[\s\S]+$/.test(h)) throw new Error('IPvFuture address is invalid');
    return;
  }
  const at = h.indexOf('%');
  const addr = at < 0 ? h : h.slice(0, at);
  if (at === 0 || (at >= 0 && at === h.length - 1)) throw new Error('not a valid IP address');
  if (!net.isIPv6(addr)) throw new Error('not a valid IPv6 address');
}

/** urllib.parse._checknetloc: a non-ASCII netloc may not gain a URL delimiter under NFKC. @param {string} netloc */
function checkNetloc(netloc) {
  if (/^[\x00-\x7f]*$/.test(netloc)) return;
  const n = netloc.replaceAll('@', '').replaceAll(':', '').replaceAll('#', '').replaceAll('?', '');
  const nfkc = n.normalize('NFKC');
  if (n === nfkc) return;
  for (const c of '/?#@:') if (nfkc.includes(c)) throw new Error("netloc contains invalid characters under NFKC normalization");
}

/** The lower-cased host of a URL, its trailing dots removed, or null when it has none. @param {string} url */
export function hostOf(url) {
  let h;
  try {
    h = urlHostname(url);
  } catch {
    return null;
  }
  if (!h) return null;
  let e = h.length;
  while (e > 0 && h[e - 1] === '.') e--;
  return h.slice(0, e).toLowerCase();
}

/**
 * Whether a deniedMcpServers entry would block this server, read conservatively: a URL entry blocks every
 * server on its host (the documented match also folds case, the default port and, for a pattern with no
 * path, every path), and a command entry is compared with and without ${VAR} expanded.
 * @param {unknown} entry @param {string} name @param {unknown} server @param {Record<string, string | undefined>} env
 */
export function denyMatches(entry, name, server, env) {
  if (!isD(entry) || !isD(server)) return false;
  if (has(entry, 'serverName')) return pyEq(get(entry, 'serverName'), name);
  if (has(entry, 'serverCommand')) {
    const cmd = commandOf(server);
    return cmd !== null && (pyEq(get(entry, 'serverCommand'), cmd) || pyEq(get(entry, 'serverCommand'), cmd.map((p) => expandvars(p, env))));
  }
  const url = get(server, 'url');
  const pattern = get(entry, 'serverUrl');
  if (typeof url !== 'string' || typeof pattern !== 'string') return false;
  if (pattern.includes('*')) return fnmatchcase(url.toLowerCase(), pattern.toLowerCase());
  return hostOf(pattern) !== null && hostOf(pattern) === hostOf(url);
}

/**
 * [name, server] for every server Claude Code keeps on: a set member or policy server as rendered and as
 * configured, and an exempt one as configured.
 * @param {ActiveSet} aset @param {Dict} userServers
 */
function keptServers(aset, userServers) {
  /** @type {Array<[string, Dict]>} */
  const kept = [];
  for (const n of sorted(aset.kept.keys())) for (const e of /** @type {Dict[]} */ (aset.kept.get(n))) kept.push([n, e]);
  for (const n of sorted(keysOf(userServers))) if (!aset.outside('claude-code', n)) kept.push([n, get(userServers, n)]);
  return kept;
}

/** Whether Claude Code accepts this name in a deny entry. @param {string} name */
const deniable = (name) => name === name.trim();

/**
 * -> want, [[entry, label]]: every entry the set asks for, each by serverName; and left, the names no entry can
 * carry: Claude Code accepts a denied serverName only without leading or trailing whitespace, and drops the entry.
 * @param {ActiveSet} aset @param {Dict} userServers @param {Array<[string, Dict]>} plugins
 * @param {Dict[]} [prior] what phw turned off before
 */
export function wantedDenies(aset, userServers, plugins, prior = []) {
  /** @type {Array<[Map<string, any>, string]>} */
  const want = [];
  const seen = new Set();
  /** @type {Set<string>} */
  const left = new Set();
  /** @param {Map<string, any>} entry @param {string} label */
  const add = (entry, label) => {
    const key = dumps(entry, { sortKeys: true, separators: [', ', ': '] });
    if (!seen.has(key)) {
      seen.add(key);
      want.push([entry, label]);
    }
  };
  /** @param {string} name */
  const deny = (name) => {
    if (deniable(name)) add(dict([['serverName', name]]), name);
    else left.add(name);
  };
  if (aset.none) return { want, left: [...left] };
  if (aset.unread) for (const p of prior) add(get(p, 'entry'), get(p, 'label'));
  for (const n of sorted(keysOf(userServers))) if (aset.outside('claude-code', n)) deny(n);
  for (const [label] of aset.declared ? plugins : []) deny(label);
  for (const c of aset.off) deny(CONNECTOR + c);
  deny(CLAUDE_BUILTIN_BROWSER); // ADR-0058: withdrawn, on every install
  return { want, left: [...left] };
}

/**
 * Whether an entry phw wrote by URL or command, before #946, was the one that turned this plugin server off.
 * @param {unknown} entry @param {Dict} server
 */
const byAddress = (entry, server) => (has(/** @type {Dict} */ (entry), 'serverUrl')
  ? pyEq(get(entry, 'serverUrl'), get(server, 'url')) : pyEq(get(entry, 'serverCommand'), commandOf(server)));

/** Set members and policy servers one of these deny entries blocks (the owner's own included). @param {ActiveSet} aset @param {Dict} userServers @param {unknown[]} denied @param {Ctx} ctx */
function blockedMembers(aset, userServers, denied, ctx) {
  const members = new Set([...aset.servers, ...(aset.policy.get('claude-code') || [])]);
  return sorted(new Set(keptServers(aset, userServers).filter(([n, s]) => members.has(n) && denied.some((e) => denyMatches(e, n, s, ctx.env))).map(([n]) => n)));
}

/** The indentation a settings file already has, else 2. @param {string} file */
const indentOf = (file) => (exists(file) ? /^\{\n( {1,8})"/.exec(fs.readFileSync(file, 'utf8'))?.[1].length : 0) || 2;

/**
 * -> the new settings, the entries to add, the records to remove, the new record.
 * @param {Map<string, any>} data @param {Array<[Map<string, any>, string]>} want @param {Dict[]} prior
 */
export function planClaude(data, want, prior) {
  const denied = get(data, 'deniedMcpServers', []);
  if (!Array.isArray(denied)) throw new Refuse(3, 'its deniedMcpServers is not a list; left untouched');
  // The settings step refuses such a file and says it is left untouched: this step does not write it either.
  const perms = get(data, 'permissions') ?? dict();
  if (!isD(perms) || ['allow', 'ask', 'deny'].some((k) => !Array.isArray(get(perms, k) ?? []))) throw new Refuse(3, 'its permissions section has an unexpected shape; left untouched');
  if (!isD(get(data, 'hooks') ?? dict())) throw new Refuse(3, 'its hooks section has an unexpected shape; left untouched');
  const ours = prior.map((p) => get(p, 'entry'));
  const wanted = want.map(([e]) => e);
  const keep = denied.filter((e) => pyIn(e, wanted) || !pyIn(e, ours));
  const add = want.filter(([e]) => !pyIn(e, denied));
  const gone = prior.filter((p) => !pyIn(get(p, 'entry'), wanted) && pyIn(get(p, 'entry'), denied));
  // The key itself is phw's when it was absent before the first entry: then it leaves with the last one.
  const created = has(data, 'deniedMcpServers') ? prior.some((p) => truthy(get(p, 'created'))) : true;
  const record = want.filter(([e]) => pyIn(e, ours) || !pyIn(e, denied))
    .map(([e, label]) => dict([['entry', e], ['label', label], ...(created ? /** @type {Array<[string, any]>} */ ([['created', true]]) : [])]));
  const next = dict(entries(data));
  const list = [...keep, ...add.map(([e]) => e)];
  // An owner's own [] is kept as written.
  if (list.length || (has(data, 'deniedMcpServers') && !created)) next.set('deniedMcpServers', list);
  else next.delete('deniedMcpServers');
  return { next, add, gone, record };
}

// ------------------------------------------------------------------------------------------- the run

/** One write the original made through the renderer: an I/O error refuses the run (exit 3). @param {() => void} act @param {string} what */
function writing(act, what) {
  try {
    act();
  } catch (e) {
    if (e instanceof Refuse) throw e;
    throw new Refuse(3, 'cannot write ' + what + ' (' + msgOf(e) + ')');
  }
}

/** "%-7s %s: %s (%s) %s". @param {string} word */
const pad = (word) => word.padEnd(7);

class Run {
  /** @param {string} mode @param {ActiveSet} aset @param {string} stamp @param {Ctx} ctx */
  constructor(mode, aset, stamp, ctx) {
    this.mode = mode;
    this.aset = aset;
    this.stamp = stamp;
    this.ctx = ctx;
    this.status = 0;
    this.writing = mode === 'install' || mode === 'uninstall';
  }

  /** @param {string} word @param {string} surface @param {string} text @param {string} cfg */
  say(word, surface, text, cfg) {
    this.ctx.out(pad(word) + ' ' + surface + ': ' + text + ' (' + cfg + ') ' + TAG + '\n');
  }

  /** @param {string} surface @param {string} cfg @param {string} msg @param {number} [code] */
  refuse(surface, cfg, msg, code = 3) {
    this.ctx.err('REFUSE  ' + surface + ': ' + msg + ' (' + cfg + ') ' + TAG + '\n');
    this.status = Math.max(this.status, code);
  }

  /**
   * Report or apply one surface's change. old holds the entries by URL or command that leave as names
   * replace them, and moved names the plugin servers they had turned off, which stay off (#946).
   * dead names the servers whose entry leaves and never had an effect, since Claude Code drops such a name.
   * @param {string} surface @param {string} cfg @param {string} newText @param {string[]} off @param {string[]} back
   * @param {unknown[]} old @param {string[]} moved @param {string[]} dead
   */
  change(surface, cfg, newText, off, back, old, moved, dead) {
    const noEffect = dead.length + ' entry(ies) that had no effect, for ' + names(dead.map((n) => '"' + n + '"'));
    const replaced = old.length + ' entry(ies) phw wrote by URL or command';
    const byUrl = old.some((e) => has(/** @type {Dict} */ (e), 'serverUrl'));
    const byCommand = old.some((e) => has(/** @type {Dict} */ (e), 'serverCommand'));
    let parts;
    if (this.writing) {
      parts = [...(old.length ? ['migrated from address to name: removed ' + replaced + ', so phw no longer blocks '
        + [...(byUrl ? ['that address'] : []), ...(byCommand ? ['that command'] : [])].join(' or ')
        + (moved.length ? '; still off, now by name: ' + names(moved) : '')] : []),
        ...(off.length ? ['turned off ' + names(off)] : []), ...(back.length ? ['turned back on ' + names(back)] : []),
        ...(dead.length ? ['removed ' + noEffect] : [])];
    } else {
      const blocks = [...(byUrl ? ['a URL entry blocks every server at that address, a claude.ai connector included'] : []),
        ...(byCommand ? ['a command entry blocks every server with that command'] : [])].join('; ');
      parts = [...(old.length ? ['to migrate from address to name: ' + replaced + ' (' + blocks + '); install removes them'
        + (moved.length ? ' and keeps off, by name: ' + names(moved) : '')] : []),
        ...(off.length ? [(this.aset.declared ? 'on outside the set: ' : 'on: ') + names(off) + '; install turns them off'] : []),
        ...(back.length ? ['turned off by phw and no longer outside the set: ' + names(back) + '; install turns them back on'] : []),
        ...(dead.length ? ['install removes ' + noEffect] : [])];
    }
    const text = parts.join('; ');
    if (this.mode === 'check') {
      this.say('DRIFT', surface, text, cfg);
      this.status = Math.max(this.status, 1);
    } else if (this.mode === 'dry-run') {
      this.say('WOULD', surface, 'would change: ' + text + '; backup ' + path.basename(cfg) + BACKUP, cfg);
    } else {
      const file = path.resolve(this.ctx.cwd, cfg);
      const existed = exists(file);
      writing(() => atomicWrite(file, newText, true, BACKUP, this.ctx), cfg);
      this.say('CHANGED', surface, text + (existed ? '; previous file kept as ' + cfg + BACKUP : ''), cfg);
    }
  }

  /** @param {string} surface @param {string} cfg @param {string[]} missing @param {string[]} [blocked] */
  absent(surface, cfg, missing, blocked = []) {
    if (this.mode === 'uninstall' || !this.aset.declared) return;
    const parts = [...(missing.length ? ['set member(s) not configured: ' + names(missing) + '; add them yourself, with claude mcp add or as connectors in your claude.ai account'] : []),
      ...(blocked.length ? ['set member(s) blocked by a deniedMcpServers entry phw did not write: ' + names(blocked)] : [])];
    if (parts.length) this.say('ABSENT', surface, parts.join('; '), cfg);
  }

  /**
   * ADR-0058: where each withdrawn browser tool stands on this surface, at its evidence level.
   * @param {string} surface @param {string} cfg @param {Array<[string, string]>} states @param {string} evidence
   */
  browser(surface, cfg, states, evidence) {
    if (this.mode === 'uninstall' || !this.aset.declared || !states.length) return;
    this.say('NOTE', surface, 'browser tool(s) ADR-0058 withdrew, ' + BROWSER_TOOL + ' being the one browser tool: '
      + states.map(([n, st]) => n + ' ' + st).join('; ') + ' (' + evidence + ')', cfg);
  }

  /** The surface's config file, or null when the agent harness is not installed here. @param {string} surface */
  installed(surface) {
    const target = surfaceTarget(surface, this.ctx);
    if (target === null) return null;
    const [cfg, directory] = target;
    if (!isDir(path.resolve(this.ctx.cwd, directory)) && !exists(path.resolve(this.ctx.cwd, cfg))) {
      if (this.aset.declared) this.ctx.out('SKIP    ' + surface + ': not installed (' + directory + ' absent) ' + TAG + '\n');
      return null;
    }
    return cfg;
  }

  /** @param {string} surface @param {string} cfg @param {number} count @param {number} left servers no entry can turn off */
  ok(surface, cfg, count, left) {
    if (this.aset.declared && !left) this.say('OK', surface, 'nothing on outside the set (' + count + ' turned off by phw)', cfg);
    else if (count) this.say('OK', surface, count + ' turned off by phw', cfg);
  }

  /** @param {Dict[]} prior */
  claude(prior) {
    const h = home(this.ctx);
    const userCfg = this.installed('claude-code');
    if (userCfg === null) return prior;
    const cfg = path.join(h, '.claude', 'settings.json');
    let user;
    let data;
    try {
      user = readJsonObject(path.resolve(this.ctx.cwd, userCfg))[1];
    } catch (e) {
      if (!(e instanceof Refuse)) throw e;
      this.refuse('claude-code', userCfg, e.message, e.code);
      return prior;
    }
    try {
      const file = path.resolve(this.ctx.cwd, cfg);
      data = readJsonObject(file)[1];
      // What the settings step cannot merge (nesting past 256 levels), it refuses and leaves: so does this one.
      // The same for a shape it refuses, one event's list in "hooks" that is no list for example.
      if (exists(file)) {
        const read = readSettings(file);
        if (read.kind !== 'object') throw new Refuse(3, 'not readable by the settings merge; left untouched');
        if (refusedShape(read.value)) throw new Refuse(3, 'its hooks or permissions section has an unexpected shape; left untouched');
      }
    } catch (e) {
      if (!(e instanceof Refuse)) throw e;
      this.refuse('claude-code', cfg, e.message, e.code);
      return prior;
    }
    let userServers = get(user, 'mcpServers', dict());
    userServers = isD(userServers) ? userServers : dict();
    const plugins = pluginServers(h, this.ctx);
    const { want, left } = wantedDenies(this.aset, userServers, plugins, prior);
    let plan;
    try {
      plan = planClaude(data, want, prior);
    } catch (e) {
      if (!(e instanceof Refuse)) throw e;
      this.refuse('claude-code', cfg, e.message, e.code);
      return prior;
    }
    const { next, add, gone, record } = plan;
    // Under a declared set, an entry by URL or command that leaves is replaced by names: a server it turned off
    // stays off, so it is never reported as turned off, nor as back on. One that no name can carry comes back on.
    const old = this.aset.declared ? gone.filter((p) => !has(get(p, 'entry'), 'serverName')) : [];
    const covered = [...new Set(plugins.filter(([, s]) => old.some((p) => byAddress(get(p, 'entry'), s))).map(([label]) => label))];
    if (left.length && this.mode !== 'uninstall') {
      const quoted = (/** @type {string[]} */ list) => names(list.map((n) => '"' + n + '"'));
      const lost = covered.filter((label) => left.includes(label));
      this.say('REPORT', 'claude-code', 'outside the set and not denied: Claude Code does not accept a deny entry for a name that starts '
        + 'or ends with a space, so phw writes none, and the server stays on unless you rename it or turn off what provides it: ' + quoted(left)
        + (lost.length ? (this.writing ? '; an entry by URL or command had turned off ' + quoted(lost) + ' and is removed, so it is on again'
          : '; today an entry by URL or command turns off ' + quoted(lost) + '; install removes it, so it comes back on') : ''), cfg);
    }
    const builtin = dict([['serverName', CLAUDE_BUILTIN_BROWSER]]);
    const denied = get(data, 'deniedMcpServers', []);
    this.browser('claude-code', cfg, [[CLAUDE_BUILTIN_BROWSER,
      (Array.isArray(denied) && pyIn(builtin, denied)) || this.writing ? 'off, by a deniedMcpServers entry' : 'on, install denies it']],
    'documented in the settings reference, not probed in a signed-in session');
    if (this.aset.off.length && this.mode !== 'uninstall') { // ADR-0059: name each connector declared off, and where it stands
      const states = this.aset.off.map((c) => CONNECTOR + c + ' ' + ((Array.isArray(denied) && pyIn(dict([['serverName', CONNECTOR + c]]), denied))
        || this.writing ? 'off, by a deniedMcpServers entry' : 'on, install denies it'));
      this.say('NOTE', 'claude-code', 'claude.ai connector(s) declared off: ' + states.join('; ')
        + ' (documented in the settings reference and the managed MCP page, not probed in a signed-in session)', cfg);
    }
    const blocked = blockedMembers(this.aset, userServers, next.get('deniedMcpServers') ?? [], this.ctx);
    this.absent('claude-code', userCfg, this.aset.members('claude-code').filter((n) => !has(userServers, n)), blocked);
    if (this.aset.on.length && this.mode !== 'uninstall') {
      this.ctx.out('NOTE    claude-code: ' + this.aset.on.length + ' claude.ai connector(s) declared on; connectors are account-level, so '
        + 'whether they are connected cannot be read here (' + cfg + ') ' + TAG + '\n');
    }
    if (!(add.length || gone.length)) {
      this.ok('claude-code', cfg, record.length, left.length);
      return record;
    }
    const dead = gone.filter((p) => !deniable(get(get(p, 'entry'), 'serverName') ?? ''));
    const moved = covered.filter((label) => !left.includes(label));
    this.change('claude-code', cfg, dumps(next, { indent: indentOf(cfg), sortKeys: false }) + '\n',
      add.map(([, label]) => label).filter((label) => !moved.includes(label)),
      gone.filter((p) => !old.includes(p) && !dead.includes(p)).map((p) => get(p, 'label')), old.map((p) => get(p, 'entry')), moved,
      dead.map((p) => get(p, 'label')));
    return this.writing ? record : prior;
  }

  desktop() {
    if (this.mode === 'uninstall' || !this.aset.declared) return;
    const cfg = this.installed('claude-desktop');
    if (cfg === null) return;
    let data;
    try {
      data = readJsonObject(path.resolve(this.ctx.cwd, cfg))[1];
    } catch (e) {
      if (!(e instanceof Refuse)) throw e;
      this.refuse('claude-desktop', cfg, e.message, e.code);
      return;
    }
    const raw = get(data, 'mcpServers', dict());
    const servers = isD(raw) ? raw : dict();
    const outside = sorted(keysOf(servers).filter((n) => this.aset.outside('claude-desktop', n)));
    if (outside.length) this.say('REPORT', 'claude-desktop', 'on outside the set, no native switch for one server (remove it by hand): ' + names(outside), cfg);
    this.absent('claude-desktop', cfg, this.aset.members('claude-desktop').filter((n) => !has(servers, n)));
  }
}

/**
 * The renderer's facts about the declared set, for the definition at source, or with none (source null):
 * a committable or invalid definition is refused (exit 2).
 * @param {string | null} source @param {Ctx} ctx
 */
function facts(source, ctx) {
  let doc = null;
  if (source !== null) {
    if (committable(source, ctx)) {
      throw new Refuse(2, source + ' is inside a git work tree and not ignored, so it could be committed. The definition '
        + 'lives only in the untracked local overlay');
    }
    doc = loadSource(source, ctx);
  }
  return activeFacts(doc);
}

/** os.path.lexists. @param {string} p */
function lexists(p) {
  try {
    fs.lstatSync(p);
    return true;
  } catch {
    return false;
  }
}

/** The set the run works on: none on uninstall or with no definition. @param {string} mode @param {string | null} source @param {Ctx} ctx */
export function loadSet(mode, source, ctx) {
  if (mode === 'uninstall') return new ActiveSet(facts(null, ctx), true);
  const p = source || defaultSource(ctx);
  if (!lexists(path.resolve(ctx.cwd, p))) {
    ctx.out('SKIP    MCP active set: no local MCP definition at ' + p + ', so no server but ' + CLAUDE_BUILTIN_BROWSER + ' is turned off ' + TAG + '\n');
    return new ActiveSet(facts(null, ctx));
  }
  const f = facts(p, ctx);
  const left = /** @type {string[]} */ (f.get('withdrawn'));
  if (left.length && mode !== 'connect') ctx.out(withdrawnLine(left, ' ' + TAG));
  if (!f.get('declared')) ctx.out('SKIP    MCP active set: not declared in ' + p + ' (no "active_set"), so no server but ' + CLAUDE_BUILTIN_BROWSER + ' is turned off ' + TAG + '\n');
  return new ActiveSet(f);
}

/** The manifest's "active" record has the shape this file writes. @param {unknown} prior */
export function validRecord(prior) {
  if (!isD(prior)) return false;
  const claude = get(prior, 'claude-code', []);
  return Array.isArray(claude) && claude.every((p) => isD(p) && isD(get(p, 'entry')) && typeof get(p, 'label') === 'string');
}

/**
 * One run of the active set, as global/install.sh reads its exit code.
 * @param {string} mode @param {string | null} stamp @param {string | null} source @param {Ctx} ctx
 * @returns {number}
 */
export function activeRun(mode, stamp, source, ctx) {
  if (ctx.platform === 'win32') {
    ctx.out('SKIP    MCP active set: not applied on Windows ' + TAG + '\n');
    return 0;
  }
  const mdoc = loadManifestDoc(ctx);
  const prior = get(mdoc, 'active', dict());
  if (!validRecord(prior)) throw new Refuse(3, 'the managed-server manifest ' + manifestPath(ctx) + ' has an unexpected shape');
  let aset;
  let refused = 0;
  try {
    aset = loadSet(mode, source, ctx);
  } catch (e) {
    if (!(e instanceof Refuse)) throw e;
    // The browser denial does not depend on the definition (ADR-0058): it is refused, said, and the denial still goes on.
    ctx.err(e.message + '\n');
    refused = e.code;
    aset = new ActiveSet(facts(null, ctx));
    aset.unread = true;
  }
  const run = new Run(mode, aset, stamp || provenance(ctx), ctx);
  /** @type {Map<string, any>} */
  let record = dict([
    // What an earlier release turned off in another harness stays on record until retired-harnesses.js undoes it.
    ...RETIRED_NAMES.map((s) => /** @type {[string, any]} */ ([s, get(prior, s, dict())])),
    ['claude-code', run.claude(get(prior, 'claude-code', []))],
  ]);
  run.desktop();
  if (run.writing) {
    record = dict(entries(record).filter(([, v]) => truthy(v)));
    if (record.size) record.set('stamp', run.stamp);
    if (!pyEq(record, prior)) {
      if (record.size) mdoc.set('active', record);
      else mdoc.delete('active');
      const file = path.resolve(ctx.cwd, manifestPath(ctx));
      if (MANIFEST_KEYS.some((k) => truthy(get(mdoc, k)))) writing(() => writeManifest(mdoc, ctx), manifestPath(ctx));
      else if (exists(file)) {
        writing(() => fs.unlinkSync(file), manifestPath(ctx));
        ctx.out('REMOVED ' + manifestPath(ctx) + ' (it recorded only what the MCP active set turned off)\n');
      }
    }
  }
  return Math.max(run.status, refused);
}

