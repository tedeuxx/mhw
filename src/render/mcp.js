// The MCP servers mhw renders into Claude Code: one, chrome-devtools (ADR-0017, amendment of 2026-12-24, #759). Every
// other server is a connector in the owner's claude.ai account, or one he adds himself. This file is no public
// command: `mhw mcp render` left the CLI. `mhw install`, `check` and `uninstall` run it (src/commands/install-user.js):
//
//   node src/render/mcp.js --policy --mode=install|check|dry-run|uninstall [--stamp=S]
//       the policy servers (ADR-0038), global/mcp/policy-servers.json; then the servers an earlier release rendered
//       from the local definition, which leave with a copy of the file; then the credential launcher, always
//       installed (`mhw mcp launch`, src/commands/mcp-launch.js), which a declaration outside mhw starts
//   node src/render/mcp.js --active --mode=install|check|dry-run|uninstall|connect [--stamp=S] [--source=FILE]
//                          [--timeout=SECONDS, connect only]
//       the MCP active set (Issue #219, ADR-0041), src/commands/mcp-active.js, and its connection check,
//       src/commands/mcp-connect.js, which `mhw mcp check` runs (#595)
//   node src/render/mcp.js --scan [--surfaces=a,b]
//       read-only, owner-run: list the MCP config KEYS that look like credentials, in every surface and backup
//       file. Never prints a value
//
// The local definition (<data dir>/local-overlay/mcp-servers.json, untracked) now only names the active set. A
// credential is never in it: a server that needs one names it under "secrets" with its source.
//
// Python semantics are reproduced where they change bytes or decisions: strict UTF-8 and universal newlines
// on read, CPython's json (src/lib/py.js: key order, ints, floats, NaN, messages), str.splitlines(), sorted()
// by code point, == on dicts. node: modules only.
//
// Exit codes: 0 ok · 1 drift or missing (check) · 2 usage, invalid definition or a missing dependency ·
// 3 something unmanaged, conflicting or unreadable is in the way (left untouched).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { MARKER_ID, NAME as PROJECT, unstamp } from '../lib/marker.js';
import { privateCopy } from '../lib/private-copy.js';
import { loads, dumps, pyRepr, pyStrip, pyLen, cmpStr, PyFloat, JsonDecodeError } from '../lib/py.js';
import { realpathLoose } from '../lib/confine.js';
import { PyOSError, pyOSError } from '../lib/py-os.js';
import { splitLines, utf8ErrorText } from '../lib/py-text.js';
import { RETIRED_NAMES } from '../lib/retired.js';
import { ci, py } from '../lib/clean.js';
import { SPACE as PY_SPACE_RANGES, IGNORE_CASE } from '../lib/clean-unicode.js';
import { journaled } from '../lib/journal.js';

export { PROJECT, MARKER_ID };
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const RENDERER_REL = 'src/render/mcp.js';
// ADR-0058 (Issues #626, #701): chrome-devtools is the one browser tool. Claude in Chrome is withdrawn: an active
// set may not name it, and every install turns it off, declared set or not. computer-use drives the desktop, not
// a browser, so it is not on this list.
export const BROWSER_TOOL = 'chrome-devtools';
export const BROWSER_WITHDRAWN = ['claude-in-chrome'];
export const SURFACES = /** @type {const} */ (['claude-code', 'claude-desktop']);
// The launcher (#483, S12 of #470): src/commands/mcp-launch.js, which replaced global/mcp/mcp-launch.sh.
export const LAUNCHER_SRC = path.join(ROOT, 'src', 'commands', 'mcp-launch.js');
const LAUNCHER_SRC_REL = 'src/commands/mcp-launch.js';
export const LAUNCHER_NAME = 'mcp-launch.mjs'; // .mjs: an ES module wherever it is copied
const LEGACY_LAUNCHER = 'mcp-launch.sh'; // the shell launcher an earlier release installed; retired on install
export const POLICY_SRC = path.join(ROOT, 'global', 'mcp', 'policy-servers.json');
export const POLICY_BACKUP = '.pmhwc-mcp-policy-backup';
export const BACKUP = '.pmhwc-backup';
// The manifest's sections: the local definition's servers, the policy servers (ADR-0038) and what the
// active set turned off (Issue #219). A section empty in all of them leaves no manifest behind.
export const MANIFEST_KEYS = ['surfaces', 'stamps', 'policy', 'policy_stamps', 'active'];
export const SOURCE_KEYS = new Set(['$schema', 'version', 'servers', 'active_set']);
export const ACTIVE_KEYS = new Set(['description', 'connectors']);
export const SERVER_KEYS = new Set(['description', 'command', 'args', 'env', 'secrets', 'surfaces', 'not_secret']);
export const AGENT_ENV = ['CLAUDECODE', 'CLAUDE_CODE_ENTRYPOINT', 'CODEX_SANDBOX', 'CODEX_SANDBOX_NETWORK_DISABLED'];
const UNREADABLE = (/** @type {string} */ p, /** @type {string} */ e) => 'cannot read the MCP definition ' + p + ': ' + e;

// The patterns, as Python's re.match(...$) reads them: a trailing newline is allowed before the end. The
// Python pattern text is what an error message prints.
const NAME_PATTERN = '^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$';
const NAME_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}\n?$/;
const ENV_RE = /^[A-Za-z_]\w*\n?$/;
const SERVICE_PATTERN = '^[A-Za-z0-9][A-Za-z0-9._@:+-]{0,127}$';
const SERVICE_RE = /^[A-Za-z0-9][A-Za-z0-9._@:+-]{0,127}\n?$/;
// One declaration for every target (#749): the variable first, the Keychain second.
const CHAIN_RE = /^env:[A-Za-z_]\w*,keychain:[A-Za-z0-9][A-Za-z0-9._@:+-]{0,127}$/;
// Python's re semantics, built with the cleaning core's tables (src/lib/clean.js, S15): \s is Python's
// whitespace set (it holds \x1c-\x1f and \x85, and not U+FEFF, unlike JavaScript's), \b is Python's word
// boundary, and every letter under re.I is the set of code points CPython's (?i) accepts for it (i also
// matches U+0130 and U+0131, k U+212A, s U+017F). The S13 credential oracle (test/golden/S13) holds each
// pattern to CPython 3.14.6's answers.
/** @param {number} cp */
const hexCp = (cp) => String.raw`\u{` + cp.toString(16) + '}';
const PY_SPACE_BODY = (() => {
  let b = '';
  for (let i = 0; i < PY_SPACE_RANGES.length; i += 2) b += hexCp(PY_SPACE_RANGES[i]) + '-' + hexCp(PY_SPACE_RANGES[i + 1]);
  return b;
})();
const PS = '[' + PY_SPACE_BODY + ']';
const PNS = '[^' + PY_SPACE_BODY + ']';
const PY_SPACE_CHAR = new RegExp('^' + PS + '$', 'u');
const PB = py(String.raw`\b`);
/** [A-Za-z0-9<extra>] under re.I: every ASCII letter's (?i) set, the digits, and extra as written. @param {string} extra */
function ciAsciiClass(extra) {
  const cps = new Set();
  for (const c of 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz') for (const cp of IGNORE_CASE[/** @type {keyof typeof IGNORE_CASE} */ (c)]) cps.add(cp);
  return '[0-9' + extra + [...cps].sort((a, b) => a - b).map(hexCp).join('') + ']';
}
// A key NAME that suggests a credential (re.I). Used to refuse a plain env value in the definition, and by
// --scan to list keys in the surfaces. A false positive is visible and has an escape (not_secret).
const CRED_RE = new RegExp(ci(String.raw`TOKEN|SECRET|PASSW(?:OR)?D|PASSPHRASE|PWD|API[_-]?KEY|ACCESS[_-]?KEY|PRIVATE[_-]?KEY|CLIENT[_-]?KEY|CREDENTIAL|AUTH|BEARER|COOKIE|SESSION|DSN|SIGNATURE|(?:^|[_.-])(?:PAT|KEY|KEYS|APIKEY|CERT)(?:[_.-]|\n?$)`), 'u');
/** CRED_RE.search(name): the key name looks like a credential's. @param {string} name */
export const credentialName = (name) => CRED_RE.test(name);
const ARG_FLAG_RE = /^(--?[\w.-]+)(=[\s\S]*)?\n?$/;
const URL_WORD = new RegExp(ci('token|key|secret|passw|auth'), 'u');
const URL_PARAM_CHAR = new RegExp('^' + ciAsciiClass('_.\\-') + '$', 'u');

/**
 * The original's URL pattern, (://[^/@\s]+:[^/@\s]+@)|([?&][A-Za-z0-9_.-]*(token|key|secret|passw|auth)
 * [A-Za-z0-9_.-]*=) under re.I, answered by one linear pass instead of a backtracking search: userinfo is
 * the run after :// of characters that are not /, @ or Python whitespace, ended by @ and holding a : with
 * a character on each side; a credential parameter is the run of the class's characters (under re.I) after
 * ? or &, ended by = and holding one of the words. A run is maximal, so on the characters CPython's tables
 * cover the scan answers what the regex answers; test/render/mcp.test.js holds it to CPython 3.14.6's
 * recorded answers, non-ASCII input included.
 * @param {string} s
 */
export function urlCredential(s) {
  const cps = Array.from(s);
  for (let i = 0; i + 2 < cps.length; i++) {
    if (cps[i] !== ':' || cps[i + 1] !== '/' || cps[i + 2] !== '/') continue;
    let j = i + 3;
    while (j < cps.length && cps[j] !== '/' && cps[j] !== '@' && !PY_SPACE_CHAR.test(cps[j])) j++;
    if (cps[j] === '@' && cps.slice(i + 4, j - 1).includes(':')) return true;
  }
  for (let i = 0; i < cps.length; i++) {
    if (cps[i] !== '?' && cps[i] !== '&') continue;
    let j = i + 1;
    while (j < cps.length && URL_PARAM_CHAR.test(cps[j])) j++;
    if (cps[j] === '=' && URL_WORD.test(cps.slice(i + 1, j).join(''))) return true;
  }
  return false;
}
// A credential-looking VALUE, whatever its key is called: userinfo or a credential query parameter in a
// URL, an Authorization-style header, a bearer/basic scheme, a private key block, or a well-known token
// prefix. A hit is refused and reported by location only; the value is never echoed. The header pattern
// is the original's with its redundant prefixes dropped: a search finds `token:` wherever it found
// `x-token:`, and `authorization:` wherever `proxy-authorization:`, so the answer is the same.
const VALUE_CRED_RES = [
  { test: urlCredential },
  new RegExp(ci('(?:authorization|api[-_]?key|token|secret|password|cookie)') + PS + '*:' + PS + '*' + PNS, 'u'),
  new RegExp(PB + ci('(?:bearer|basic|token)') + PS + '+' + ciAsciiClass('._~+/=\\-') + '{8,}', 'u'),
  new RegExp(PB + '(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|glpat-[A-Za-z0-9_-]{16,}|sk-[A-Za-z0-9_-]{16,}|'
    + '(?:sk|rk|pk)_(?:live|test)_[A-Za-z0-9]{10,}|xox[abposr]-[A-Za-z0-9-]{10,}|AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{30,}|'
    + 'npm_[A-Za-z0-9]{30,})', 'u'),
];

/** -----BEGIN [A-Z ]*PRIVATE KEY----- searched without backtracking. @param {string} s */
function hasPrivateKeyBlock(s) {
  const head = '-----BEGIN ';
  for (let i = s.indexOf(head); i !== -1; i = s.indexOf(head, i + 1)) {
    let j = i + head.length;
    while (j < s.length && ((s[j] >= 'A' && s[j] <= 'Z') || s[j] === ' ')) j++;
    // The run of [A-Z ] must end in PRIVATE KEY, followed by the five dashes.
    if (s.slice(i + head.length, j).endsWith('PRIVATE KEY') && s.startsWith('-----', j)) return true;
  }
  return false;
}

/** @param {string} s */
export function looksLikeCredentialValue(s) {
  return VALUE_CRED_RES.some((rx) => rx.test(s)) || hasPrivateKeyBlock(s);
}

export class Refuse extends Error {
  /** @param {number} code @param {string} msg */
  constructor(code, msg) {
    super(msg);
    this.code = code;
  }
}

// ------------------------------------------------------------------------------- Python's dict and ==

/**
 * @typedef {Map<string, any> | Record<string, any>} Dict
 * @typedef {{ env: Record<string, string | undefined>, platform: string, cwd: string,
 *   out: (s: string) => void, err: (s: string) => void }} Ctx
 */

/** isinstance(v, dict): a Map (an ordered JSON read) or a plain object (a TOML read). @param {unknown} v @returns {v is Dict} */
export function isD(v) {
  return v instanceof Map || (v !== null && typeof v === 'object' && !Array.isArray(v) && !(v instanceof PyFloat)
    && !(v instanceof Date) && [Object.prototype, null].includes(Object.getPrototypeOf(v)));
}
/** @param {Dict} d @returns {[string, any][]} */
const entries = (d) => (d instanceof Map ? [...d.entries()] : Object.entries(d));
/** @param {Dict} d @returns {string[]} */
const keysOf = (d) => (d instanceof Map ? [...d.keys()] : Object.keys(d));
/** @param {Dict} d @param {string} k */
const has = (d, k) => (d instanceof Map ? d.has(k) : Object.hasOwn(d, k));
/** dict.get(k, dflt). @param {unknown} d @param {string} k @param {any} [dflt] */
export function get(d, k, dflt = undefined) {
  if (!isD(d) || !has(d, k)) return dflt;
  return d instanceof Map ? d.get(k) : d[k];
}
/** A new ordered dict from [k, v] pairs. @param {Iterable<[string, any]>} [pairs] @returns {Map<string, any>} */
const dict = (pairs = []) => new Map(pairs);
/** len(). @param {unknown} v */
function pyLength(v) {
  if (typeof v === 'string') return pyLen(v);
  if (Array.isArray(v)) return v.length;
  if (isD(v)) return keysOf(v).length;
  return 0;
}
/** Truthiness of a JSON/TOML value. @param {unknown} v */
function truthy(v) {
  if (v === null || v === undefined || v === false || v === '' || v === 0 || v === 0n) return false;
  if (v instanceof PyFloat) return v.v !== 0;
  if (Array.isArray(v)) return v.length > 0;
  if (isD(v)) return keysOf(v).length > 0;
  return true;
}
/** x in container: a dict's keys, a list's items, a str's substrings. @param {string} x @param {unknown} c */
function pyIn(x, c) {
  if (isD(c)) return has(c, x);
  if (Array.isArray(c)) return c.some((v) => pyEq(v, x));
  if (typeof c === 'string') return c.includes(x);
  return false;
}
/** A number as Python compares it (bool is an int). @param {unknown} v @returns {number | bigint | null} */
function numeric(v) {
  if (v === true) return 1;
  if (v === false) return 0;
  if (typeof v === 'number' || typeof v === 'bigint') return v;
  if (v instanceof PyFloat) return v.v;
  return null;
}
/** Python == on JSON and TOML values: dict order ignored, 1 == 1.0 == True, nan != nan. @param {unknown} a @param {unknown} b @returns {boolean} */
export function pyEq(a, b) {
  if (typeof a === 'string' || typeof b === 'string') return a === b;
  const na = numeric(a);
  const nb = numeric(b);
  if (na !== null || nb !== null) {
    if (na === null || nb === null) return false;
    if (typeof na === typeof nb) return na === nb;
    // an int beyond 2^53 (a BigInt) against a JavaScript number
    const n = typeof na === 'number' ? na : /** @type {number} */ (nb);
    const big = typeof na === 'bigint' ? na : /** @type {bigint} */ (nb);
    return Number.isInteger(n) && BigInt(n) === big;
  }
  const none = (/** @type {unknown} */ v) => v === null || v === undefined;
  if (none(a) || none(b)) return none(a) && none(b);
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => pyEq(x, b[i]));
  }
  if (isD(a) || isD(b)) {
    if (!isD(a) || !isD(b)) return false;
    const ka = keysOf(a);
    return ka.length === keysOf(b).length && ka.every((k) => has(b, k) && pyEq(get(a, k), get(b, k)));
  }
  return isDeepStrictEqual(a, b);
}
/** A deep copy of a dict tree, Maps kept as Maps. @param {any} v @returns {any} */
function deepCopy(v) {
  if (Array.isArray(v)) return v.map(deepCopy);
  if (v instanceof Map) return new Map([...v].map(([k, x]) => [k, deepCopy(x)]));
  if (isD(v)) {
    /** @type {Record<string, any>} */
    const out = {};
    for (const [k, x] of Object.entries(v)) Object.defineProperty(out, k, { value: deepCopy(x), writable: true, enumerable: true, configurable: true });
    return out;
  }
  return v;
}
/** sorted() of strings, by code point. @param {Iterable<string>} xs */
const sorted = (xs) => [...xs].sort(cmpStr);
/** "%r" % s. @param {unknown} v */
const r = (v) => pyRepr(v);
// The Python-semantics helpers src/commands/mcp-active.js and mcp-connect.js share with the render (#485).
export { entries, keysOf, has, dict, deepCopy as deepCopyTree, truthy };

// ------------------------------------------------------------------------------- Python's files

/** open(p, encoding="utf-8").read(): strict UTF-8, BOM kept, universal newlines. @param {string} file */
export function readText(file) {
  let raw;
  try {
    raw = fs.readFileSync(file);
  } catch (e) {
    throw pyOSError(e, file);
  }
  let text;
  try {
    text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(raw);
  } catch {
    throw new PyOSError('UnicodeDecodeError', utf8ErrorText(raw) || '');
  }
  return text.replaceAll('\r\n', '\n').replaceAll('\r', '\n');
}
/** open(p, encoding="utf-8", errors="replace").read(). @param {string} file */
function readLoose(file) {
  let raw;
  try {
    raw = fs.readFileSync(file);
  } catch (e) {
    throw pyOSError(e, file);
  }
  return new TextDecoder('utf-8', { ignoreBOM: true }).decode(raw).replaceAll('\r\n', '\n').replaceAll('\r', '\n');
}
/** json.load(open(p)). @param {string} file */
export function readJson(file) {
  return loads(readText(file), { ordered: true });
}
/** os.path.exists: False on any error. @param {string} p */
export function exists(p) {
  try {
    fs.statSync(p);
    return true;
  } catch {
    return false;
  }
}
/** os.path.isdir. @param {string} p */
export function isDir(p) {
  try {
    return fs.statSync(p).isDirectory();
  } catch {
    return false;
  }
}
/** The separators str.splitlines() splits on. */
const BREAKS = new Set(['\n', '\r', '\v', '\f', '\x1c', '\x1d', '\x1e', '\x85', ' ', ' ']);
/** str.splitlines(keepends=True). @param {string} text @returns {string[]} */
export function splitKeep(text) {
  /** @type {string[]} */
  const out = [];
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    if (!BREAKS.has(text[i])) continue;
    if (text[i] === '\r' && text[i + 1] === '\n') i++;
    out.push(text.slice(start, i + 1));
    start = i + 1;
  }
  if (start < text.length) out.push(text.slice(start));
  return out;
}
/** str.rstrip(chars). @param {string} s @param {string} chars */
function rstripChars(s, chars) {
  let e = s.length;
  while (e > 0 && chars.includes(s[e - 1])) e--;
  return s.slice(0, e);
}
/** The message str(e) gives for an error a read or a parse raised. @param {unknown} e */
export const msgOf = (e) => (e instanceof Error ? e.message : String(e));
/** type(e).__name__ for the errors a read or a parse raises. @param {unknown} e */
export function clsOf(e) {
  if (e instanceof PyOSError) return /** @type {string} */ (e.cls);
  if (e instanceof JsonDecodeError) return 'JSONDecodeError';
  if (e instanceof AttrError) return 'AttributeError';
  return 'Exception';
}
class AttrError extends Error {}

/** shutil.which(name) on POSIX and Windows, relative PATH entries made absolute (QA P8). @param {string} name @param {Ctx} ctx */
export function pyWhich(name, ctx) {
  const win = ctx.platform === 'win32';
  const value = ctx.env.PATH ?? (win ? ctx.env.Path : undefined);
  if (value === undefined) return null;
  const exts = win ? (ctx.env.PATHEXT || '.COM;.EXE;.BAT;.CMD').split(';').filter(Boolean) : [''];
  for (const dir of value.split(win ? ';' : ':')) {
    for (const ext of exts) {
      const p = path.resolve(ctx.cwd, dir, name + ext.toLowerCase());
      try {
        if (!win) fs.accessSync(p, fs.constants.X_OK);
        if (!fs.statSync(p).isDirectory()) return p;
      } catch {
        // not here
      }
    }
  }
  return null;
}

// ------------------------------------------------------------------------------------------- paths

/** os.path.expanduser("~"). @param {Ctx} ctx */
export function home(ctx) {
  const e = ctx.env;
  if (ctx.platform === 'win32') {
    if (e.USERPROFILE !== undefined) return e.USERPROFILE;
    if (e.HOMEPATH !== undefined) return (e.HOMEDRIVE || '') + e.HOMEPATH;
    return os.homedir();
  }
  return e.HOME === undefined ? os.homedir() : e.HOME;
}
/** @param {Ctx} ctx */
export const dataDir = (ctx) => path.join(ctx.env.XDG_DATA_HOME || path.join(home(ctx), '.local', 'share'), PROJECT);
/** @param {Ctx} ctx */
export const defaultSource = (ctx) => path.join(dataDir(ctx), 'local-overlay', 'mcp-servers.json');
/** @param {Ctx} ctx */
export const manifestPath = (ctx) => path.join(dataDir(ctx), 'mcp-managed.json');
/** @param {Ctx} ctx */
export const launcherDest = (ctx) => path.join(dataDir(ctx), LAUNCHER_NAME);
/** @param {Ctx} ctx */
const legacyLauncher = (ctx) => path.join(dataDir(ctx), LEGACY_LAUNCHER);

/**
 * (config file, directory whose existence means the surface is installed), or null.
 * @param {string} surface @param {Ctx} ctx @returns {[string, string] | null}
 */
export function surfaceTarget(surface, ctx) {
  const h = home(ctx);
  if (surface === 'claude-code') return [path.join(h, '.claude.json'), path.join(h, '.claude')];
  if (surface === 'claude-desktop') {
    let d;
    if (ctx.platform === 'darwin') d = path.join(h, 'Library', 'Application Support', 'Claude');
    else if (ctx.platform === 'win32' && ctx.env.APPDATA) d = path.join(ctx.env.APPDATA, 'Claude');
    else return null; // no desktop app is published for this OS
    return [path.join(d, 'claude_desktop_config.json'), d];
  }
  throw new Error('unknown surface ' + surface);
}

/** os.path.realpath. @param {string} p @param {Ctx} ctx */
const real = (p, ctx) => realpathLoose(p, { cwd: ctx.cwd, platform: ctx.platform, env: ctx.env });

/** current_version of .bumpversion.toml. */
function version() {
  const text = readText(path.join(ROOT, '.bumpversion.toml'));
  const m = /^current_version\s*=\s*"(\d[\d.]*)"/m.exec(text);
  if (!m) throw new Refuse(2, 'cannot read current_version from .bumpversion.toml');
  return m[1];
}

const NUMERIC_TAG_RE = /^v\d+\.\d+\.\d+$/;
const STAMP_RE = /; (release: [^;"]*; commit: [^;"]*);/;

/**
 * The provenance stamp (Issue #66, ADR-0029), by the rule global/install.sh applies: release vX.Y.Z on a
 * clean checkout exactly at a numeric tag, otherwise "unreleased, after <nearest tag>" (or "no tag
 * reachable"); the full HEAD SHA, plus "-dirty" when a tracked file is modified.
 * @param {Ctx} ctx
 */
export function provenance(ctx) {
  const git = pyWhich('git', ctx);
  /** @param {string[]} args @returns {string | null} */
  const run = (...args) => {
    if (!git) return null;
    const p = spawnSync(git, ['-C', ROOT, ...args], { encoding: 'utf8', env: /** @type {NodeJS.ProcessEnv} */ (ctx.env) });
    return p.status === 0 && !p.error ? pyStrip(p.stdout) : null;
  };
  const commit = run('rev-parse', '--is-inside-work-tree') ? run('rev-parse', '--verify', 'HEAD') : null;
  if (!commit) return 'release: unknown, not a git checkout (.bumpversion.toml says ' + version() + '); commit: unknown';
  const dirty = run('status', '--porcelain', '--untracked-files=no') ? '-dirty' : '';
  const glob = 'v[0-9]*.[0-9]*.[0-9]*';
  const exact = dirty ? null : run('describe', '--tags', '--exact-match', '--match', glob, 'HEAD');
  const near = run('describe', '--tags', '--abbrev=0', '--match', glob, 'HEAD');
  let release;
  if (exact && NUMERIC_TAG_RE.test(exact)) release = exact;
  else if (near && NUMERIC_TAG_RE.test(near)) release = 'unreleased, after ' + near;
  else release = 'unreleased, no tag reachable';
  return 'release: ' + release + '; commit: ' + commit + dirty;
}

/** The release and commit fields of the first managed-by line in text, or "none". @param {string} text */
export function stampOf(text) {
  for (const line of splitLines(text)) {
    if (line.includes(MARKER_ID)) {
      const m = STAMP_RE.exec(line);
      return m ? m[1] : 'none';
    }
  }
  return 'none';
}

// -------------------------------------------------------------------------------------- definition

/** @param {string} s */
const noControl = (s) => ![...s].some((c) => /** @type {number} */ (c.codePointAt(0)) < 0x20 || c === '\x7f');
/** @param {unknown} v @returns {v is string} */
const isStr = (v) => typeof v === 'string';

/**
 * The human-readable errors of a definition; empty means valid. covered: name -> the surfaces a policy
 * server is rendered on (policySurfaces), which count towards the active set.
 * @param {unknown} doc @param {string} platform @param {Map<string, Set<string>>} [covered]
 * @returns {string[]}
 */
export function validate(doc, platform, covered = new Map()) {
  /** @type {string[]} */
  const errs = [];
  if (!isD(doc)) return ['the definition must be a JSON object'];
  for (const k of keysOf(doc)) if (!SOURCE_KEYS.has(k)) errs.push('unknown top-level key ' + r(k));
  if (!pyEq(get(doc, 'version'), 1)) errs.push('"version" must be 1');
  const servers = get(doc, 'servers');
  if (!isD(servers)) return [...errs, '"servers" must be an object of name -> server'];
  for (const [name, s] of entries(servers)) {
    const where = 'server ' + r(name);
    if (!NAME_RE.test(name)) errs.push(where + ': the name must match ' + NAME_PATTERN);
    if (!isD(s)) {
      errs.push(where + ': must be an object');
      continue;
    }
    for (const k of keysOf(s)) if (!SERVER_KEYS.has(k)) errs.push(where + ': unknown key ' + r(k));
    const cmd = get(s, 'command');
    if (!isStr(cmd) || !pyStrip(cmd)) errs.push(where + ': "command" must be a non-empty string');
    let args = get(s, 'args', []);
    if (!Array.isArray(args) || !args.every(isStr)) {
      errs.push(where + ': "args" must be a list of strings');
      args = [];
    }
    let env = get(s, 'env', dict());
    if (!isD(env) || !entries(env).every(([, v]) => isStr(v))) {
      errs.push(where + ': "env" must map names to strings');
      env = dict();
    }
    let secrets = get(s, 'secrets', dict());
    if (!isD(secrets) || !entries(secrets).every(([, v]) => isStr(v))) {
      errs.push(where + ': "secrets" must map names to "keychain:<service>" or "env:<VAR>"');
      secrets = dict();
    }
    const surfaces = get(s, 'surfaces', [...SURFACES]);
    const known = /** @type {readonly unknown[]} */ ([...SURFACES, ...RETIRED_NAMES]); // a definition written for an earlier release
    if (!Array.isArray(surfaces) || !surfaces.length || surfaces.some((x) => !known.includes(x))) {
      errs.push(where + ': "surfaces" must be a non-empty list of ' + SURFACES.join(', '));
    }
    let reviewed = get(s, 'not_secret', []);
    if (!Array.isArray(reviewed) || !reviewed.every(isStr)) {
      errs.push(where + ': "not_secret" must be a list of strings');
      reviewed = [];
    }
    const envKeys = keysOf(env);
    const envVals = entries(env).map(([, v]) => v);
    const strings = [cmd, ...args, ...envKeys, ...envVals, ...keysOf(secrets), ...entries(secrets).map(([, v]) => v)].filter(isStr);
    if (!strings.every(noControl)) errs.push(where + ': a control character is in a string');
    for (const k of envKeys) {
      if (!ENV_RE.test(k)) errs.push(where + ': env name ' + r(k) + ' is not a valid variable name');
      else if (CRED_RE.test(k) && !reviewed.includes(k)) {
        errs.push(where + ': env ' + r(k) + ' looks like a credential, so its value may not be written in plain text. '
          + 'Move it to "secrets", or list it in "not_secret" if it is not one');
      }
    }
    if (isStr(cmd) && looksLikeCredentialValue(cmd)) errs.push(where + ': "command" carries a credential-looking value (not shown)');
    for (const [k, v] of entries(env)) {
      if (looksLikeCredentialValue(v)) {
        errs.push(where + ': the value of env ' + r(k) + ' looks like a credential (not shown). Put the whole value in '
          + 'the Keychain and reference it under "secrets"');
      }
    }
    args.forEach((/** @type {string} */ a, /** @type {number} */ i) => {
      if (looksLikeCredentialValue(a)) {
        errs.push(where + ': args[' + i + '] looks like a credential (not shown). Pass it through "secrets" (an '
          + 'environment variable) instead of the command line');
      }
    });
    args.forEach((/** @type {string} */ a, /** @type {number} */ i) => {
      const m = ARG_FLAG_RE.exec(a);
      if (m && CRED_RE.test(m[1]) && !reviewed.includes(m[1])) {
        errs.push(where + ': args[' + i + '] flag ' + r(m[1]) + ' looks like it carries a credential on the command line. '
          + 'Pass it through "secrets" (an environment variable), or list the flag in "not_secret" if it is not one');
      }
    });
    for (const [k, src] of entries(secrets)) {
      if (!ENV_RE.test(k)) errs.push(where + ': secret name ' + r(k) + ' is not a valid variable name');
      if (has(env, k)) errs.push(where + ': ' + r(k) + ' is both in env and in secrets');
      if (CHAIN_RE.test(src)) continue;
      if (src.startsWith('keychain:')) {
        if (!SERVICE_RE.test(src.slice('keychain:'.length))) {
          errs.push(where + ': secret ' + r(k) + ': the Keychain service must match ' + SERVICE_PATTERN);
        } else if (platform !== 'darwin') {
          errs.push(where + ': secret ' + r(k) + ': keychain: is macOS only; use env:<VAR> on this OS');
        }
      } else if (src.startsWith('env:')) {
        if (!ENV_RE.test(src.slice('env:'.length))) errs.push(where + ': secret ' + r(k) + ': its env: source is not a valid variable name (not shown)');
      } else {
        errs.push(where + ': secret ' + r(k) + ': the source must be "keychain:<service>", "env:<VAR>" or "env:<VAR>,keychain:<service>"');
      }
    }
    if (truthy(secrets) && platform === 'win32') errs.push(where + ': secrets are not supported on Windows (the launcher is not rendered there)');
    if (has(doc, 'active_set') && Array.isArray(surfaces)
      && !surfaces.includes('claude-code') && !(covered.get(name) || new Set()).has('claude-code')) {
      errs.push(where + ': the active set is on in Claude Code, so "surfaces" must include claude-code, or be left out '
        + '(a policy server\'s own surfaces count)');
    }
  }
  return [...errs, ...validateActive(get(doc, 'active_set', dict()))];
}

/**
 * The active set's own keys (Issue #219). Only the claude.ai connectors, which are account-level and
 * cannot be read from a local file, are declared here.
 * @param {unknown} active
 */
export function validateActive(active) {
  if (!isD(active)) return ['"active_set" must be an object'];
  const errs = keysOf(active).filter((k) => !ACTIVE_KEYS.has(k)).map((k) => 'active_set: unknown key ' + r(k));
  if (!isStr(get(active, 'description', ''))) errs.push('active_set: "description" must be a string');
  const connectors = get(active, 'connectors', dict());
  if (!isD(connectors)) return [...errs, 'active_set: "connectors" must map a claude.ai connector name to "on" or "off"'];
  for (const [name, state] of entries(connectors)) {
    if (!name || name !== pyStrip(name) || pyLen(name) > 128 || !noControl(name)) {
      errs.push('active_set: connector ' + r(name) + ': the name must be the display name claude.ai shows, without '
        + 'leading or trailing blanks or control characters');
    }
    if (state !== 'on' && state !== 'off') errs.push('active_set: connector ' + r(name) + ': the state must be "on" or "off"');
  }
  return errs;
}

/** The entry of the listing of directory that is the object want names: the same name first, else the same device and inode. @param {string} directory @param {string} name @param {fs.Stats} want */
function listedEntry(directory, name, want) {
  let names;
  try {
    names = fs.readdirSync(directory);
  } catch (e) {
    throw pyOSError(e, directory);
  }
  /** @param {fs.Stats} a */
  const same = (a) => a.dev === want.dev && a.ino === want.ino;
  for (const entry of names) {
    if (entry !== name) continue;
    let st;
    try {
      st = fs.lstatSync(path.join(directory, entry));
    } catch (e) {
      throw pyOSError(e, path.join(directory, entry));
    }
    if (same(st)) return entry;
  }
  for (const entry of names) {
    try {
      if (same(fs.lstatSync(path.join(directory, entry)))) return entry;
    } catch {
      // gone, or not readable: not this one
    }
  }
  throw new PyOSError('FileNotFoundError', '[Errno 2] not listed in its directory: ' + r(path.join(directory, name)));
}

/**
 * The absolute, symlink-free path real, rebuilt from a fixed root and the names the filesystem itself lists,
 * one directory at a time (SonarCloud S8707, S8705). The argument only selects among listed entries,
 * compared by name and inode; no character of it reaches the returned string. Throws a PyOSError
 * (FileNotFoundError when a component is missing).
 * @param {string} realPath @param {string} [platform]
 */
export function trustedPath(realPath, platform = process.platform) {
  const P = platform === 'win32' ? path.win32 : path.posix;
  const root = P.parse(realPath).root;
  const anchors = platform === 'win32' ? [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map((c) => c + ':\\') : ['/'];
  const anchor = anchors.find((a) => a.toLowerCase() === root.toLowerCase());
  if (!anchor || !root || !P.isAbsolute(realPath)) {
    throw new PyOSError('FileNotFoundError', '[Errno 2] not an absolute local path: ' + r(realPath));
  }
  let out = anchor;
  let prefix = root;
  for (const name of realPath.slice(root.length).split(P.sep).filter(Boolean)) {
    prefix = P.join(prefix, name);
    let st;
    try {
      st = fs.lstatSync(prefix);
    } catch (e) {
      throw pyOSError(e, prefix);
    }
    out = P.join(out, listedEntry(out, name, st));
  }
  return out;
}

/** The definition's path, rebuilt by trustedPath, once it is a regular file owned by the caller. @param {string} p @param {Ctx} ctx */
function resolveSource(p, ctx) {
  let trusted;
  let st;
  try {
    trusted = trustedPath(real(p, ctx), ctx.platform);
    st = fs.statSync(trusted);
  } catch (e) {
    const err = e instanceof PyOSError ? e : pyOSError(e, p);
    if (err.cls === 'FileNotFoundError') {
      throw new Refuse(2, 'no MCP definition at ' + p + '. Copy global/mcp/mcp-servers.example.json there and edit it '
        + '(the directory is outside every repository)');
    }
    throw new Refuse(2, UNREADABLE(p, err.message));
  }
  if (!st.isFile()) throw new Refuse(2, 'the MCP definition ' + p + ' is not a regular file');
  if (typeof process.getuid === 'function' && ctx.platform !== 'win32' && st.uid !== process.getuid()) {
    throw new Refuse(2, 'the MCP definition ' + p + ' is not owned by the user running the renderer');
  }
  return trusted;
}

/** The validated definition. @param {string} p @param {Ctx} ctx */
export function loadSource(p, ctx) {
  const trusted = resolveSource(p, ctx);
  let doc;
  try {
    doc = readJson(trusted);
  } catch (e) {
    throw new Refuse(2, UNREADABLE(p, msgOf(e)));
  }
  const errs = validate(doc, ctx.platform, policySurfaces(loadPolicy()));
  if (errs.length) throw new Refuse(2, 'invalid MCP definition ' + p + ':\n  - ' + errs.join('\n  - '));
  return /** @type {Map<string, any>} */ (doc);
}

/** True when the file sits in a git work tree and is not ignored there: it could be committed. @param {string} p @param {Ctx} ctx */
export function committable(p, ctx) {
  const git = pyWhich('git', ctx);
  if (!git) return false;
  let d;
  try {
    d = trustedPath(real(path.dirname(path.resolve(ctx.cwd, p)), ctx), ctx.platform);
  } catch (e) {
    const err = e instanceof PyOSError ? e : pyOSError(e, p);
    if (err.cls === 'FileNotFoundError') return false;
    throw new Refuse(2, UNREADABLE(p, err.message));
  }
  const env = /** @type {NodeJS.ProcessEnv} */ (ctx.env);
  const w = spawnSync(git, ['-C', d, 'rev-parse', '--is-inside-work-tree'], { encoding: 'utf8', env });
  if (w.status !== 0 || pyStrip(w.stdout || '') !== 'true') return false;
  // The file is named on stdin, NUL-terminated, never in argv: it is data to git, never an option.
  const c = spawnSync(git, ['-C', d, 'check-ignore', '--stdin', '-z', '-q'], { input: path.resolve(ctx.cwd, p) + '\0', env });
  return c.status !== 0;
}

// --------------------------------------------------------------------------------------- rendering

/** One surface's entry for one server. @param {string} surface @param {Dict} server */
export function entry(surface, server) {
  const e = dict();
  if (surface === 'claude-code') e.set('type', 'stdio');
  e.set('command', get(server, 'command'));
  e.set('args', [...get(server, 'args', [])]);
  const env = get(server, 'env', dict());
  if (truthy(env)) e.set('env', dict(entries(env)));
  return e;
}

/** @param {Dict} s */
const serverSurfaces = (s) => get(s, 'surfaces', [...SURFACES]).filter((/** @type {string} */ x) => !RETIRED_NAMES.includes(x));

/**
 * ADR-0058: under a declared active set, the browser tools other than chrome-devtools are left out of the
 * local definition, so they are not kept on. Without an active set the
 * definition is returned as it is. -> [the definition to use, the names left out].
 * @param {Map<string, any>} doc @returns {[Map<string, any>, string[]]}
 */
export function withoutWithdrawn(doc) {
  if (!has(doc, 'active_set')) return [doc, []];
  const servers = get(doc, 'servers');
  const left = BROWSER_WITHDRAWN.filter((n) => has(servers, n));
  if (!left.length) return [doc, []];
  const next = dict(entries(doc));
  next.set('servers', dict(entries(servers).filter(([n]) => !left.includes(n))));
  return [next, left];
}

/** The REPORT line for the names withoutWithdrawn left out. @param {string[]} left @param {string} tail */
export const withdrawnLine = (left, tail) => 'REPORT  ' + left.join(', ') + ': browser tool(s) ADR-0058 withdrew (' + BROWSER_TOOL
  + ' is the one browser tool), named in a definition that declares an active set: left out of the set, and turned off '
  + 'where configured' + tail + '\n';

/** name -> entry for the servers this surface carries. @param {Dict} doc @param {string} surface */
export function desired(doc, surface) {
  return dict(entries(get(doc, 'servers')).filter(([, s]) => pyIn(surface, serverSurfaces(s))).map(([n, s]) => [n, entry(surface, s)]));
}

/** name -> the surfaces a policy server (ADR-0038) is rendered on. @param {Dict} policyDoc @returns {Map<string, Set<string>>} */
export function policySurfaces(policyDoc) {
  return new Map(entries(get(policyDoc, 'servers')).map(([n, s]) => [n, new Set(get(s, 'surfaces'))]));
}

/**
 * The document with want in its mcpServers and what mhw wrote before and wants no more taken out.
 * @param {Map<string, any>} data @param {Map<string, any>} want @param {string[]} managedBefore
 */
export function jsonPlan(data, want, managedBefore) {
  const servers = dict(entries(get(data, 'mcpServers', dict())));
  for (const n of managedBefore) if (!want.has(n)) servers.delete(n);
  for (const [n, e] of want) servers.set(n, e);
  const next = dict(entries(data));
  if (servers.size || has(data, 'mcpServers')) next.set('mcpServers', servers);
  return next;
}

// ------------------------------------------------------------------------------------------ writing

/**
 * Write text whole, replacing the file in one rename; the previous file is kept beside it, owner-only
 * (privateCopy), when backup is set. The file keeps its mode; a new one is 0600.
 * @param {string} file @param {string} text @param {boolean} backup @param {string} [suffix] @param {Ctx} [ctx]
 */
export function atomicWrite(file, text, backup, suffix = BACKUP, ctx = undefined) {
  const platform = ctx ? ctx.platform : process.platform;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  let mode = 0o600;
  if (exists(file)) {
    mode = fs.statSync(file).mode & 0o7777;
    if (backup) journaled('backup', file + suffix, () => privateCopy(file, file + suffix, ctx ? { platform, env: ctx.env } : {}));
  }
  const tmp = file + '.new.' + process.pid;
  try {
    journaled('write', file, () => {
      const fd = fs.openSync(tmp, fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_TRUNC, mode);
      try {
        fs.writeSync(fd, platform === 'win32' ? text.replaceAll('\n', '\r\n') : text);
      } finally {
        fs.closeSync(fd);
      }
      fs.chmodSync(tmp, mode);
      fs.renameSync(tmp, file);
    });
  } catch (e) {
    if (exists(tmp)) fs.unlinkSync(tmp);
    throw e;
  }
}

/** @param {string} p @param {string} root @param {Ctx} ctx */
function inside(p, root, ctx) {
  const a = real(p, ctx);
  const b = real(root, ctx);
  return a === b || a.startsWith(rstripChars(b, path.sep) + path.sep);
}

/**
 * An agent session may render only into a throwaway HOME: never the owner's real one, never an ancestor of
 * it, and never a write target outside that HOME (XDG_DATA_HOME and APPDATA move targets).
 * A speed bump keyed on environment markers, not a control.
 * @param {string} homeDir @param {string[]} targets @param {Record<string, string | undefined>} env
 * @param {string | null} realHome @param {Ctx} ctx
 */
export function ownerActRefusal(homeDir, targets, env, realHome, ctx) {
  if (!AGENT_ENV.some((v) => env[v])) return null;
  const why = "writing harness configs outside a throwaway HOME is the owner's act (ADR-0017), and this process "
    + 'runs inside an agent session. Run it from your own terminal';
  if (realHome && inside(realHome, homeDir, ctx)) return why + ' (HOME is the real home, or contains it)';
  const outside = targets.filter((t) => !inside(t, homeDir, ctx));
  if (outside.length) return why + ' (' + outside[0] + ' is outside HOME)';
  return null;
}

/** pwd.getpwuid(os.getuid()).pw_dir, or null where there is no pwd module. @param {Ctx} ctx */
function realHomeDir(ctx) {
  if (ctx.platform === 'win32') return null;
  try {
    return os.userInfo().homedir;
  } catch {
    return null;
  }
}

/** "%-7s %s%s". @param {string} word @param {string} p @param {string} [extra] */
const line = (word, p, extra = '') => word.padEnd(7) + ' ' + p + (extra ? ' (' + extra + ')' : '');

/**
 * The servers left in a harness config that start through the launcher's installed copy, "name in file": what an
 * uninstall may not break. Any text of an entry naming the copy counts, whatever way it is started, and a config
 * that names it but cannot be read counts whole. @param {Ctx} ctx @returns {string[]}
 */
function launcherUsers(ctx) {
  /** @type {string[]} */
  const users = [];
  for (const surface of SURFACES) {
    const cfg = surfaceTarget(surface, ctx)?.[0];
    if (!cfg || !exists(cfg)) continue;
    let text = '';
    try {
      text = readLoose(cfg);
      const doc = readJson(cfg);
      const projects = get(doc, 'projects', dict());
      for (const holder of [doc, ...(isD(projects) ? entries(projects).map(([, v]) => v) : [])]) {
        const servers = isD(holder) ? get(holder, 'mcpServers', dict()) : dict();
        if (isD(servers)) for (const [n, e] of entries(servers)) if (isD(e) && dumps(e).includes(LAUNCHER_NAME)) users.push(n + ' in ' + cfg);
      }
    } catch {
      if (!text || text.includes(LAUNCHER_NAME)) users.push(cfg + ', which cannot be read');
    }
  }
  return users;
}

/**
 * The credential launcher's installed copy (#749: always installed, so a declaration outside mhw, a project's
 * .mcp.json, can name one path on every target), and the retired shell launcher (#483) once no config names it.
 * @param {string} mode @param {string} stamp @param {Ctx} ctx @returns {number}
 */
export function launcherStep(mode, stamp, ctx) {
  const dest = launcherDest(ctx);
  const say = (/** @type {string} */ word, /** @type {string} */ p, /** @type {string} */ extra = '') => ctx.out(line(word, p, extra) + '\n');
  /** Does the file carry this project's marker near its top? null when there is none. @param {string} p */
  const managed = (p) => (exists(p) ? splitKeep(readLoose(p)).slice(0, 5).join('').includes(MARKER_ID) : null);
  const src = readText(LAUNCHER_SRC);
  const nl = src.indexOf('\n');
  const text = src.slice(0, nl) + '\n// ' + MARKER_ID + '; source: ' + LAUNCHER_SRC_REL + '; ' + stamp
    + '; do not edit, re-run the renderer\n' + src.slice(nl + 1);
  let status = 0;
  const here = managed(dest);
  if (here === false) {
    ctx.err('REFUSE  ' + dest + ': exists and is NOT managed by this project; move it aside\n');
    status = 3;
  } else if (mode === 'uninstall') {
    const users = here ? launcherUsers(ctx) : [];
    if (users.length) {
      say('KEPT', dest, 'the credential launcher; still started by ' + users.join(', ') + '. Remove those servers, then uninstall again');
    } else if (here) {
      journaled('remove', dest, () => fs.unlinkSync(dest));
      say('REMOVED', dest, 'the credential launcher; a server declared through it no longer starts');
    }
  } else {
    const current = here ? readLoose(dest) : '';
    const ownerOnly = here && (fs.statSync(dest).mode & 0o7777) === 0o700;
    if (current === text && ownerOnly) say('OK', dest, stamp);
    else if (mode === 'check') {
      if (ownerOnly && unstamp(current) === unstamp(text)) {
        ctx.out('STAMP   ' + dest + ': content matches, but it carries (' + stampOf(current) + ') and the source is (' + stamp + ')\n');
      } else say(here ? 'DRIFT' : 'MISSING', dest, 'the mcp credential launcher');
      status = 1;
    } else if (mode === 'dry-run') ctx.out('WOULD WRITE ' + dest + ' (the credential launcher)\n');
    else {
      atomicWrite(dest, text, false, BACKUP, ctx);
      fs.chmodSync(dest, 0o700); // owner-only: only the owner's own harness processes run it
      say('WROTE', dest);
    }
  }
  return Math.max(status, retireLegacy(mode, ctx, say));
}

/**
 * The shell launcher an earlier release installed (#483): only a file carrying this project's marker, and
 * only when no surface config still names its path.
 * @param {string} mode @param {Ctx} ctx @param {(word: string, p: string, extra?: string) => void} say @returns {number}
 */
function retireLegacy(mode, ctx, say) {
  const old = legacyLauncher(ctx);
  if (!exists(old) || !splitKeep(readLoose(old)).slice(0, 5).join('').includes(MARKER_ID)) return 0;
  const named = SURFACES.map((x) => surfaceTarget(x, ctx)?.[0]).filter((p) => p && exists(p) && readLoose(p).includes(old));
  if (named.length) {
    say('KEPT', old, 'the retired shell launcher; still named by ' + named.join(', '));
    return 0;
  }
  if (mode === 'check') {
    say('STALE', old, 'the retired shell launcher; install removes it');
    return 1;
  }
  if (mode === 'dry-run') ctx.out('WOULD REMOVE ' + old + ' (the retired shell launcher)\n');
  else {
    journaled('remove', old, () => fs.unlinkSync(old));
    say('REMOVED', old, 'the retired shell launcher');
  }
  return 0;
}

/**
 * Is this configured entry still what the render of an earlier release wrote for the definition's server? One with
 * secrets ran through the Node launcher, on any node, or through the shell launcher before it.
 * @param {string} surface @param {Dict} server @param {unknown} current @param {Ctx} ctx
 */
export function asRendered(surface, server, current, ctx) {
  const plainEntry = entry(surface, server);
  const secrets = get(server, 'secrets', dict());
  if (!truthy(secrets)) return pyEq(current, plainEntry);
  const flags = sorted(keysOf(secrets)).flatMap((n) => ['--secret', n + '=' + get(secrets, n)]);
  const tail = [...flags, '--', plainEntry.get('command'), ...plainEntry.get('args')];
  return [[get(current, 'command'), [launcherDest(ctx), ...tail]], [legacyLauncher(ctx), tail]]
    .some(([command, args]) => pyEq(current, dict([...plainEntry, ['command', command], ['args', args]])));
}

/**
 * The servers of the local definition, for the comparison above, or an empty dict when it cannot be read: then
 * nothing says what mhw wrote, and what is configured stays. @param {Ctx} ctx @returns {Dict}
 */
function definedServers(ctx) {
  try {
    const doc = readJson(defaultSource(ctx));
    return validate(doc, 'darwin').length ? dict() : get(doc, 'servers');
  } catch {
    return dict();
  }
}

/**
 * #759: chrome-devtools is the one server mhw renders. The servers an earlier release rendered from the local
 * definition, by the manifest's record, leave each config, with a copy of the file. A server the manifest does not
 * record is the user's and is not touched; nor is a recorded one that is not what the definition renders, or one no
 * definition is left to compare with: it stays, is named, and is the user's from then on.
 * Rewriting a real config stays the owner's act (ownerActRefusal): in an agent session it is skipped, and said.
 * @param {string} mode @param {Ctx} ctx @returns {number}
 */
export function retireLocal(mode, ctx) {
  const mdoc = loadManifestDoc(ctx);
  const surfaces = dict(entries(get(mdoc, 'surfaces', dict())));
  const stamps = dict(entries(get(mdoc, 'stamps', dict())));
  const covered = policySurfaces(loadPolicy());
  const writes = mode === 'install' || mode === 'uninstall';
  let status = 0;
  for (const surface of SURFACES) {
    const target = surfaceTarget(surface, ctx);
    if (!surfaces.has(surface) || target === null) continue;
    const cfg = target[0];
    // A name the policy renders on this surface is the policy's here, even one an earlier render recorded.
    const recorded = surfaces.get(surface).filter((/** @type {string} */ n) => !(covered.get(n) || new Set()).has(surface));
    let data = dict();
    if (recorded.length && exists(cfg)) {
      try {
        data = /** @type {Map<string, any>} */ (readJson(cfg));
      } catch (e) {
        ctx.err('REFUSE  ' + cfg + ': not readable JSON (' + clsOf(e) + '); left untouched\n');
        status = 3;
        continue;
      }
    }
    const current = get(data, 'mcpServers', dict());
    const defined = definedServers(ctx);
    const present = recorded.filter((/** @type {string} */ n) => isD(current) && has(current, n));
    const unknown = present.filter((/** @type {string} */ n) => !has(defined, n));
    const gone = present.filter((/** @type {string} */ n) => has(defined, n) && asRendered(surface, get(defined, n), get(current, n), ctx));
    const changed = present.filter((/** @type {string} */ n) => !unknown.includes(n) && !gone.includes(n));
    if (changed.length) ctx.out('KEPT    ' + cfg + ': ' + changed.join(', ') + ' changed since an earlier release rendered it, so it is yours\n');
    if (unknown.length) {
      ctx.out('KEPT    ' + cfg + ': ' + unknown.join(', ') + ' rendered by an earlier release, but the local definition does not say what it was, '
        + 'so mhw cannot tell whether you changed it and it is yours; to remove it: claude mcp remove <name> (Claude Code)\n');
    }
    if (gone.length) {
      const what = gone.join(', ') + ', rendered by an earlier release (mhw renders ' + BROWSER_TOOL + ' only)';
      if (mode === 'check') {
        ctx.out('DRIFT   ' + cfg + ': install would remove ' + what + '\n');
        status = Math.max(status, 1);
      } else if (mode === 'dry-run') ctx.out('WOULD CHANGE ' + cfg + ': remove ' + what + '; backup ' + path.basename(cfg) + BACKUP + '\n');
      else {
        const why = ownerActRefusal(home(ctx), [cfg, manifestPath(ctx)], ctx.env, realHomeDir(ctx), ctx);
        if (why) {
          ctx.out('SKIP    ' + cfg + ': ' + what + ' stay: ' + why + '\n');
          continue;
        }
        atomicWrite(cfg, dumps(jsonPlan(data, dict(), gone), { indent: 2, sortKeys: false }) + '\n', true, BACKUP, ctx);
        ctx.out('CHANGED ' + cfg + ': removed ' + what + '; previous file kept as ' + cfg + BACKUP + '\n');
      }
    }
    surfaces.delete(surface);
    stamps.delete(surface);
  }
  if (writes && !pyEq(surfaces, get(mdoc, 'surfaces', dict()))) {
    mdoc.set('surfaces', surfaces);
    mdoc.set('stamps', stamps);
    saveManifest(mdoc, ctx, 'the servers an earlier release rendered');
  }
  return status;
}

/** @param {Ctx} ctx */
const shape = (ctx) => new Refuse(3, 'the managed-server manifest ' + manifestPath(ctx) + ' has an unexpected shape');

/**
 * The whole manifest, validated: the local definition's names and stamps, the policy servers' own
 * (ADR-0038) and what the active set turned off, kept apart so no mode removes another's servers.
 * @param {Ctx} ctx @returns {Map<string, any>}
 */
export function loadManifestDoc(ctx) {
  let m;
  try {
    m = readJson(manifestPath(ctx));
  } catch (e) {
    if (e instanceof PyOSError && e.cls === 'FileNotFoundError') return dict();
    throw new Refuse(3, 'the managed-server manifest ' + manifestPath(ctx) + ' is unreadable (' + msgOf(e) + ')');
  }
  const surfaces = isD(m) ? get(m, 'surfaces', dict()) : null;
  if (!isD(surfaces) || !entries(surfaces).every(([, v]) => Array.isArray(v))) throw shape(ctx);
  for (const [key, kind] of /** @type {[string, string][]} */ ([['stamps', 'str'], ['policy_stamps', 'str'], ['policy', 'list']])) {
    const v = get(m, key, dict());
    if (!isD(v) || !entries(v).every(([, x]) => (kind === 'str' ? isStr(x) : Array.isArray(x)))) throw shape(ctx);
  }
  if (!isD(get(m, 'active', dict()))) throw shape(ctx);
  return /** @type {Map<string, any>} */ (m);
}

/** The manifest's text. @param {Map<string, any>} doc */
export function manifestText(doc) {
  const out = dict([['version', 1]]);
  for (const key of MANIFEST_KEYS) {
    if (truthy(get(doc, key)) || key === 'surfaces' || key === 'stamps') out.set(key, get(doc, key, dict()));
  }
  return dumps(out, { indent: 2, sortKeys: false, ensureAscii: true }) + '\n';
}

/** @param {Map<string, any>} doc @param {Ctx} ctx */
export function writeManifest(doc, ctx) {
  atomicWrite(manifestPath(ctx), manifestText(doc), false, BACKUP, ctx);
}

/** A dict of str -> list[str] as a plain record. @param {unknown} d @returns {Record<string, string[]>} */
function lists(d) {
  /** @type {Record<string, string[]>} */
  const out = Object.create(null);
  if (isD(d)) for (const [k, v] of entries(d)) out[k] = v;
  return out;
}

/** Write the manifest, or remove it once it records nothing. @param {Map<string, any>} mdoc @param {Ctx} ctx @param {string} what */
function saveManifest(mdoc, ctx, what) {
  if (MANIFEST_KEYS.some((k) => truthy(get(mdoc, k)))) writeManifest(mdoc, ctx);
  else if (exists(manifestPath(ctx))) {
    journaled('remove', manifestPath(ctx), () => fs.unlinkSync(manifestPath(ctx)));
    ctx.out('REMOVED ' + manifestPath(ctx) + ' (it recorded only ' + what + ')\n');
  }
}

// ---------------------------------------------------------------------------------- policy servers

/**
 * The tracked policy servers (ADR-0038). Refuse(2) when the file is invalid, or a server names a secret,
 * an owner value or a surface this mode does not render.
 * @param {string} [file]
 */
export function loadPolicy(file = POLICY_SRC) {
  let doc;
  try {
    doc = readJson(file);
  } catch (e) {
    throw new Refuse(2, 'cannot read the policy MCP servers ' + file + ': ' + msgOf(e));
  }
  const errs = validate(doc, 'linux'); // a policy server carries no secret, so keychain rules never apply
  const servers = isD(doc) ? get(doc, 'servers') : null;
  for (const [name, s] of truthy(servers) && isD(servers) ? entries(servers) : []) {
    if (!isD(s)) continue;
    if (truthy(get(s, 'secrets')) || truthy(get(s, 'not_secret'))) errs.push('policy server ' + r(name) + ': a tracked server may not name a secret');
    if (!has(s, 'surfaces')) errs.push('policy server ' + r(name) + ': "surfaces" must be stated');
  }
  if (errs.length) throw new Refuse(2, 'invalid policy MCP servers ' + file + ':\n  - ' + errs.join('\n  - '));
  return /** @type {Map<string, any>} */ (doc);
}

/** shlex.quote. @param {string} s */
function shQuote(s) {
  if (!s) return "''";
  if (!/[^\w@%+=:,./-]/.test(s)) return s;
  return "'" + s.replaceAll("'", "'\"'\"'") + "'";
}

/**
 * One server entry as a command line, for an old -> new line. An entry that looks like it carries a
 * credential (which only a hand edit can put there) is named, never shown; env values are never shown.
 * @param {unknown} e
 */
export function describe(e) {
  if (e === null || e === undefined) return 'absent';
  if (!isD(e)) return 'present (not an object)';
  const a = get(e, 'args', []);
  /** @type {unknown[]} */
  let list = [];
  if (Array.isArray(a)) list = a;
  else if (typeof a === 'string') list = [...a];
  else if (isD(a)) list = keysOf(a);
  const parts = [get(e, 'command', ''), ...list].filter(isStr);
  const flags = parts.map((p) => ARG_FLAG_RE.exec(p)).filter((m) => m !== null).map((m) => /** @type {RegExpExecArray} */ (m)[1]);
  if (parts.some(looksLikeCredentialValue) || flags.some((f) => CRED_RE.test(f))) {
    return 'present (not shown: it looks like it carries a credential)';
  }
  let text = parts.map(shQuote).join(' ');
  if (truthy(get(e, 'env'))) text += ' (env: ' + pyLength(get(e, 'env')) + ' value(s), not shown)';
  return text;
}

/**
 * Render, check, preview or remove the policy servers in each surface they name -> exit code.
 * @param {string} mode @param {string | null} stamp @param {Ctx} ctx @param {string} [file]
 */
export function renderPolicy(mode, stamp, ctx, file = POLICY_SRC) {
  if (ctx.platform === 'win32') {
    ctx.out('SKIP    policy MCP servers (ADR-0038): not rendered on Windows\n');
    return 0;
  }
  const doc = loadPolicy(file);
  const st = stamp || provenance(ctx);
  const mdoc = loadManifestDoc(ctx);
  const pol = dict(entries(get(mdoc, 'policy', dict())));
  const pstamps = dict(entries(get(mdoc, 'policy_stamps', dict())));
  let status = 0;
  for (const surface of SURFACES) {
    const want = mode === 'uninstall' ? dict() : desired(doc, surface);
    const before = pol.get(surface) || [];
    if (!want.size && !before.length) continue;
    const target = surfaceTarget(surface, ctx);
    if (target === null) {
      ctx.out('SKIP    ' + surface + ': no published app for this OS\n');
      continue;
    }
    const [cfg, installedDir] = target;
    if (!isDir(installedDir) && !exists(cfg)) {
      ctx.out('SKIP    ' + surface + ': not installed (' + installedDir + ' absent)\n');
      continue;
    }
    let data;
    try {
      data = readJson(cfg);
    } catch (e) {
      if (e instanceof PyOSError && e.cls === 'FileNotFoundError') data = dict();
      else {
        ctx.err('REFUSE  ' + cfg + ': not readable JSON (' + clsOf(e) + '); left untouched\n');
        status = Math.max(status, 3);
        continue;
      }
    }
    const current = isD(data) ? get(data, 'mcpServers', dict()) : null;
    if (!isD(current)) {
      ctx.err('REFUSE  ' + cfg + ': not a JSON object with an mcpServers object; left untouched\n');
      status = Math.max(status, 3);
      continue;
    }
    // A copy the local definition's render wrote here earlier is mhw's own, and the policy's now: it is replaced,
    // never refused as a hand entry.
    const localBefore = lists(get(mdoc, 'surfaces', dict()))[surface] || [];
    const hand = [...want.keys()].filter((n) => has(current, n) && !before.includes(n) && !localBefore.includes(n) && !pyEq(get(current, n), want.get(n)));
    if (hand.length) {
      ctx.err('REFUSE  ' + cfg + ': server(s) ' + hand.join(', ') + ' already exist and were not written by mhw (by hand, or by '
        + '`claude mcp add`). Remove them, then re-run; nothing was written\n');
      status = Math.max(status, 3);
      continue;
    }
    const names = sorted(new Set([...want.keys(), ...before]));
    /** @type {Array<[string, unknown, unknown]>} */
    const changes = names.filter((n) => !pyEq(get(current, n, null), want.has(n) ? want.get(n) : null))
      .map((n) => [n, get(current, n, null), want.has(n) ? want.get(n) : null]);
    const jsonData = /** @type {Map<string, any>} */ (data);
    const render = () => dumps(jsonPlan(jsonData, want, before), { indent: 2, sortKeys: false }) + '\n'; // hand-configured names were refused above
    const what = changes.map(([n, o, w]) => n + ' ' + describe(o) + ' -> ' + describe(w)).join('; ');
    if (!changes.length) {
      if (want.size && pstamps.get(surface) !== st) {
        if (mode === 'check') {
          ctx.out('STAMP   ' + cfg + ': policy MCP server(s) match, but recorded under (' + (pstamps.has(surface) ? pstamps.get(surface) : 'none')
            + ') and the source is (' + st + ')\n');
          status = Math.max(status, 1);
          continue;
        }
        if (mode === 'dry-run') {
          ctx.out('WOULD RECORD ' + cfg + "'s policy stamp (" + st + ') in ' + manifestPath(ctx) + '\n');
          continue;
        }
      }
      ctx.out('OK      ' + cfg + ': ' + want.size + ' policy MCP server(s) (ADR-0038)\n');
    } else if (mode === 'check') {
      ctx.out('DRIFT   ' + cfg + ': install would change ' + what + ' (policy MCP servers, ADR-0038)\n');
      status = Math.max(status, 1);
      continue;
    } else if (mode === 'dry-run') {
      ctx.out('WOULD CHANGE ' + cfg + ': ' + what + ' (policy MCP servers; backup ' + path.basename(cfg) + POLICY_BACKUP + ')\n');
      continue;
    } else {
      const existed = exists(cfg);
      atomicWrite(cfg, render(), true, POLICY_BACKUP, ctx);
      ctx.out('CHANGED ' + cfg + ': ' + what + ' (policy MCP servers, ADR-0038' + (existed ? '; previous file kept as ' + cfg + POLICY_BACKUP : '') + ')\n');
    }
    if (mode === 'install' || mode === 'uninstall') {
      if (want.size) {
        pol.set(surface, sorted(want.keys()));
        pstamps.set(surface, st);
      } else {
        pol.delete(surface);
        pstamps.delete(surface);
      }
    }
  }
  if ((mode === 'install' || mode === 'uninstall')
    && (!pyEq(pol, get(mdoc, 'policy', dict())) || !pyEq(pstamps, get(mdoc, 'policy_stamps', dict())))) {
    mdoc.set('policy', pol);
    mdoc.set('policy_stamps', pstamps);
    saveManifest(mdoc, ctx, 'the policy MCP servers');
  }
  return status;
}

// --------------------------------------------------------------------------------------------- scan

/**
 * The locations (never values) inside one server entry that look like a credential.
 * @param {unknown} server @returns {string[]}
 */
export function scanServer(server) {
  if (!isD(server)) return [];
  /** @type {string[]} */
  const out = [];
  /** @param {unknown} obj @param {string} where */
  const walk = (obj, where) => {
    if (!isD(obj)) return;
    for (const [k, v] of entries(obj)) {
      const p = where ? where + '.' + k : String(k);
      if (k === 'env' || k === 'args' || k === 'url') continue;
      if (isStr(v) && v && CRED_RE.test(String(k))) out.push(p);
      else walk(v, p);
    }
  };
  const env = get(server, 'env');
  if (isD(env)) {
    for (const [k, v] of entries(env)) {
      if (isStr(v) && v && (CRED_RE.test(String(k)) || looksLikeCredentialValue(v))) out.push('env.' + k);
    }
  }
  const args = get(server, 'args');
  if (Array.isArray(args)) {
    args.forEach((a, i) => {
      const m = isStr(a) ? ARG_FLAG_RE.exec(a) : null;
      if (isStr(a) && looksLikeCredentialValue(a)) out.push('args[' + i + '] <credential-looking value>');
      else if (m && CRED_RE.test(m[1])) {
        if (m[2] && pyLen(m[2]) > 1) out.push('args[' + i + '] ' + m[1] + '=<value>');
        else if (i + 1 < args.length && isStr(args[i + 1]) && !args[i + 1].startsWith('-')) out.push('args[' + i + '] ' + m[1] + ' <value>');
      }
    });
  }
  const url = get(server, 'url');
  if (isStr(url) && urlCredential(url)) out.push('url (userinfo or a credential-like query parameter)');
  walk(server, '');
  return out;
}

/** @param {string[]} surfaces @param {Ctx} ctx */
export function scan(surfaces, ctx) {
  let found = 0;
  for (const surface of surfaces) {
    const target = surfaceTarget(surface, ctx);
    if (target === null) continue;
    const folder = path.dirname(target[0]);
    const base = path.basename(target[0]);
    if (isDir(folder)) {
      for (const f of sorted(fs.readdirSync(folder))) {
        if (f.startsWith(base + '.new.') && /^\d+$/.test(f.slice(base.length + 5))) {
          found++;
          ctx.out(surface + '\ttemp\t' + path.join(folder, f) + '\t-\ta leftover temporary copy of the config (delete it)\n');
        }
      }
    }
    for (const [p, kind] of [[target[0], 'config'], [target[0] + BACKUP, 'backup'], [target[0] + POLICY_BACKUP, 'backup']]) {
      if (!exists(p)) continue;
      let servers;
      try {
        const doc = readJson(p);
        if (!isD(doc)) throw new AttrError("'list' object has no attribute 'get'");
        servers = get(doc, 'mcpServers', dict());
      } catch (e) {
        // report the failure class only; a parser message can quote content
        ctx.out('SKIP    ' + p + ': unreadable (' + clsOf(e) + ')\n');
        continue;
      }
      if (!isD(servers)) continue;
      for (const [name, server] of entries(servers)) {
        for (const loc of scanServer(server)) {
          found++;
          ctx.out(surface + '\t' + kind + '\t' + p + '\t' + name + '\t' + loc + '\n');
        }
      }
    }
  }
  ctx.out(found + ' credential-looking key(s) found. Key names only: no value was printed. Move each value to the '
    + 'Keychain (security add-generic-password -s <service> -a "$USER" -w, typed at the prompt), '
    + 'reference it under "secrets", remove the plain-text entry, delete the .pmhwc-backup files, '
    + 'and rotate the credential: it has been on disk in plain text.\n');
  return 0;
}

// ----------------------------------------------------------------------------------- the active set

/**
 * The facts the active set (src/commands/mcp-active.js) reads, from the definition and the policy servers.
 * rawDoc null: no definition, or uninstall. Under an active set, the withdrawn browser tools are left out (ADR-0058).
 * @param {Map<string, any> | null} rawDoc
 */
export function activeFacts(rawDoc) {
  const [doc, withdrawn] = rawDoc === null ? [null, []] : withoutWithdrawn(/** @type {Map<string, any>} */ (rawDoc));
  const declared = doc !== null && has(doc, 'active_set');
  const policyDoc = loadPolicy();
  const policy = get(policyDoc, 'servers');
  const covered = policySurfaces(policyDoc);
  const connectors = declared ? get(get(doc, 'active_set'), 'connectors', dict()) : dict();
  /** @type {Map<string, any>} */
  const facts = dict();
  facts.set('defined', doc !== null);
  facts.set('declared', declared);
  facts.set('withdrawn', withdrawn);
  facts.set('servers', declared ? keysOf(get(doc, 'servers')) : []);
  facts.set('on', sorted(entries(connectors).filter(([, v]) => v === 'on').map(([n]) => n)));
  facts.set('off', sorted(entries(connectors).filter(([, v]) => v === 'off').map(([n]) => n)));
  facts.set('policy', dict(SURFACES.map((s) => [s, entries(policy).filter(([, v]) => pyIn(s, get(v, 'surfaces'))).map(([n]) => n)])));
  const where = dict();
  const kept = dict();
  if (declared) {
    for (const [n, s] of entries(get(doc, 'servers'))) {
      where.set(n, sorted(new Set([...serverSurfaces(s), ...(covered.get(n) || [])])));
    }
    for (const [n, e] of desired(/** @type {Map<string, any>} */ (doc), 'claude-code')) if (!has(policy, n)) kept.set(n, [e]);
  }
  for (const [n, e] of desired(policyDoc, 'claude-code')) {
    if (!kept.has(n)) kept.set(n, []);
    kept.get(n).push(e);
  }
  facts.set('where', where);
  facts.set('kept', kept);
  return facts;
}

/** The backup suffix of every file the MCP active set writes. */
export const ACTIVE_BACKUP = '.pmhwc-mcp-active-backup';

/**
 * --active: the MCP active set and its connection check (src/commands/mcp-active.js and mcp-connect.js,
 * Node since #485). The arguments are checked here; the last --mode, --stamp, --source and --timeout win.
 * @param {string[]} argv @param {Ctx} ctx @returns {Promise<number>}
 */
async function activeMain(argv, ctx) {
  let mode = 'install';
  /** @type {string | null} */
  let stamp = null;
  /** @type {string | null} */
  let source = null;
  /** @type {number | null} */
  let timeout = null;
  for (const a of argv) {
    if (a === '--active') continue;
    if (['--mode=install', '--mode=check', '--mode=dry-run', '--mode=uninstall', '--mode=connect'].includes(a)) mode = a.slice(7);
    else if (/^--timeout=[1-9]\d{0,3}$/.test(a)) timeout = Number(a.slice(10));
    else if (a.startsWith('--stamp=') && a.length > 8) stamp = a.slice(8);
    else if (a.startsWith('--source=') && a.length > 9) source = a.slice(9);
    else {
      ctx.err('usage: node src/render/mcp.js --active --mode=install|check|dry-run|uninstall|connect [--stamp=S] '
        + '[--source=FILE] [--timeout=SECONDS, connect only]\n');
      return 2;
    }
  }
  if (timeout !== null && mode !== 'connect') {
    ctx.err('--timeout applies to --mode=connect only\n');
    return 2;
  }
  // Loaded here, not at the top: both import this renderer, which stays the entry point.
  const active = await import('../commands/mcp-active.js');
  try {
    if (mode === 'connect') {
      const { connect, DEFAULT_TIMEOUT } = await import('../commands/mcp-connect.js');
      return await connect(active.loadSet(mode, source, ctx), timeout || DEFAULT_TIMEOUT, ctx);
    }
    return active.activeRun(mode, stamp, source, ctx);
  } catch (e) {
    if (!(e instanceof Refuse)) throw e;
    ctx.err(e.message + '\n');
    return e.code;
  }
}

/** @param {string[]} argv @param {Ctx} ctx */
function policyMain(argv, ctx) {
  let mode = 'install';
  let stamp = null;
  for (const a of argv) {
    if (a === '--policy') continue;
    if (['--mode=install', '--mode=check', '--mode=dry-run', '--mode=uninstall'].includes(a)) mode = a.slice(7);
    else if (a.startsWith('--stamp=') && a.length > 8) stamp = a.slice(8);
    else {
      ctx.err('usage: node src/render/mcp.js --policy --mode=install|check|dry-run|uninstall [--stamp=S]\n');
      return 2;
    }
  }
  try {
    const st = stamp || provenance(ctx);
    // The policy first: it takes over a copy of its own server the local render recorded, then that record goes.
    return Math.max(...[() => renderPolicy(mode, st, ctx), () => (ctx.platform === 'win32' ? 0 : retireLocal(mode, ctx)),
      () => (ctx.platform === 'win32' ? 0 : launcherStep(mode, st, ctx))].map((step) => step()));
  } catch (e) {
    if (!(e instanceof Refuse)) throw e;
    ctx.err(e.message + '\n');
    return e.code;
  }
}

export const USAGE = [
  'usage: node src/render/mcp.js --policy --mode=install|check|dry-run|uninstall [--stamp=S]',
  '       node src/render/mcp.js --active --mode=install|check|dry-run|uninstall|connect [--stamp=S] [--source=FILE]',
  '                              [--timeout=SECONDS, connect only]',
  '       node src/render/mcp.js --scan [--surfaces=a,b]',
  'The steps mhw install, check and uninstall run (ADR-0017); mhw renders chrome-devtools only.',
  'Exit codes: 0 ok, 1 drift or missing, 2 usage or invalid definition, 3 something in the way.',
].join('\n');

/**
 * @param {string[]} argv
 * @param {{ env?: Record<string, string | undefined>, platform?: string, cwd?: string, out?: (s: string) => void,
 *   err?: (s: string) => void }} [io]
 * @returns {number | Promise<number>} a promise for --active, whose connection check waits on servers
 */
export function main(argv, io = {}) {
  /** @type {Ctx} */
  const ctx = {
    env: io.env || process.env,
    platform: io.platform || process.platform,
    cwd: io.cwd || process.cwd(),
    out: io.out || ((s) => fs.writeSync(1, s)),
    err: io.err || ((s) => fs.writeSync(2, s)),
  };
  if (argv.includes('--policy') && argv.includes('--active')) {
    ctx.err('--policy and --active are separate runs\n');
    return 2;
  }
  if (argv.includes('--policy')) return policyMain(argv, ctx);
  if (argv.includes('--active')) return activeMain(argv, ctx);
  let scanning = false;
  /** @type {string[]} */
  let surfaces = [...SURFACES];
  for (const a of argv) {
    if (a === '--scan') scanning = true;
    else if (a.startsWith('--surfaces=')) {
      surfaces = a.slice(11).split(',').filter(Boolean);
      const bad = surfaces.filter((x) => !/** @type {readonly string[]} */ (SURFACES).includes(x));
      if (bad.length || !surfaces.length) {
        ctx.err('unknown surface(s): ' + (bad.join(', ') || 'none given') + ' (known: ' + SURFACES.join(', ') + ')\n');
        return 2;
      }
    } else if (a === '-h' || a === '--help') {
      ctx.out(USAGE + '\n');
      return 0;
    } else {
      ctx.err('unknown argument: ' + a + '\n');
      return 2;
    }
  }
  if (!scanning) {
    ctx.err(USAGE + '\n');
    return 2;
  }
  try {
    if (AGENT_ENV.some((v) => ctx.env[v])) {
      throw new Refuse(2, '--scan is owner-run only (ADR-0017): it reads the real configs that may hold '
        + 'credentials, and this process runs inside an agent session');
    }
    return scan(surfaces, ctx);
  } catch (e) {
    if (!(e instanceof Refuse)) throw e;
    ctx.err(e.message + '\n');
    return e.code;
  }
}

/** @param {string} p */
const realArg = (p) => {
  try {
    return fs.realpathSync(p);
  } catch {
    return path.resolve(p);
  }
};
if (process.argv[1] && realArg(process.argv[1]) === realArg(fileURLToPath(import.meta.url))) {
  // Not a top-level await: src/commands/mcp-active.js imports this module back, and a top-level await here
  // would leave this module unevaluated while main() waits on that import (a deadlock, exit 13).
  Promise.resolve(main(process.argv.slice(2))).then((code) => {
    process.exitCode = code;
  }, (e) => {
    fs.writeSync(2, (e instanceof Error && e.stack ? e.stack : String(e)) + '\n');
    process.exitCode = 1;
  });
}
export { RENDERER_REL };
