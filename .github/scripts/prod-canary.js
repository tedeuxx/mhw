#!/usr/bin/env node
// The PROD install canary (Issue #452): install the npm package the way the owner does, then check it.
// The Node form of the deleted .github/scripts/prod_canary.py and prod-canary-container.sh (#501, S31 of
// #470): same commands, same checks, the same PASS and FAIL lines and exit codes, except where
// test/golden/S31/expected-differences.json says otherwise.
//
// phw has no STG or PROD environment. Its PROD is the owner running `phw install` on his workstation, so
// this is that install, repeated where nothing of his exists: a throwaway HOME, a throwaway npm prefix and
// a throwaway admin root, on a clean container (CI, Linux) or a throwaway HOME (CI, macOS; or by hand).
//
//   prod-canary.js pack --ref REF --out DIR [--name N]   git archive REF (of this checkout), then npm pack
//   prod-canary.js run  --source DIR --tgz HEAD.tgz [--from-tgz OLD.tgz] --work DIR [--commit SHA]
//                       [--legacy "PATH ..."]
//   prod-canary.js container IMAGE PKG_DIR COMMIT fresh|upgrade [--legacy "PATH ..."]
//
// `pack` builds the package from a source archive, as GitHub serves a tag: `git archive` fills in
// .workstation-archive, and npm packs that tree. `run` installs HEAD.tgz with `npm install -g`, then
// `phw install --yes`; with --from-tgz it first installs OLD.tgz the same way, so the head is an upgrade
// over it. Then it checks, and every check prints PASS or FAIL:
//
//   0. the installed package carries no .py, .sh or .ps1 file, but those --legacy names (the files a later
//      slice of #470 still has to retire), and every --legacy name is still carried (a stale one is red);
//   1. the deny floor in the admin layer under the throwaway root equals global/permissions.json in --source,
//      the user settings.json carries no copy of it nor any rule an earlier release put there, and the owner's
//      own rule is kept; and Codex and Kiro hold nothing of phw: the owner's own files there are as he left them,
//      no other file is beside them but a backup, and no admin file of theirs exists;
//   2. the installed prompt hook (the fixed-pattern check's prompt half), run as the harness runs it, blocks
//      a synthetic credential-shaped prompt and passes a clean one, with the paste-wrapper marker unset and SET;
//   3. `phw status` and `phw check` exit 0;
//   4. `phw uninstall --yes` restores every file the owner had, removes the admin layer, and leaves no
//      floor rule, brief or data directory of phw behind.
//
// `container` runs `run` inside IMAGE (pinned by digest),
// as the image's unprivileged `node` user, against packages built OUTSIDE it by `pack`: PKG_DIR holds
// phw-HEAD.tgz, src-HEAD/ and, for upgrade, phw-from.tgz, mounted read-only, and the canary that runs is
// src-HEAD's own copy of this file. CONTAINER_RUNTIME picks docker (default) or podman. The one thing
// fetched inside is jq, from the image's own Debian archive, because install.sh needs it.
//
// EVIDENCE LEVEL: installed. Nothing here starts an agent harness, so nothing here shows a rule is loaded
// or enforced. The admin layer goes into a throwaway root, never /Library or /etc. Payloads are synthetic.
// Needs git, node, npm and jq on PATH (absolute entries only; programs run by absolute path). Imports:
// node: modules and three files of src/lib that import nothing else, so `run` works from any copy of the
// source tree (the container runs the one in src-HEAD). POSIX: hooks run through /bin/sh.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { pyRepr, pyStrip, isPyWs, cmpStr, codePoints } from '../../src/lib/py.js';
import { splitLines } from '../../src/lib/py-text.js';
import { onPath } from '../../src/lib/onpath.js';

export const MARKER = 'PMHWC_PASTE_WRAPPER'; // src/commands/paste-wrapper.js, WRAPPER_MARKER (it was hook-prompt.js's until #600)
export const NAME = 'personal-multi-harness-workstation-configuration';
// `pack` reads the checkout this script sits in (.github/scripts/ -> the repository root); `run` needs
// no checkout.
const SCRIPT = fileURLToPath(import.meta.url);
const CHECKOUT = path.resolve(path.dirname(SCRIPT), '..', '..');
const CLAUDE_SETTINGS = '.claude/settings.json';
const FLOOR_FILE = 'global/permissions.json';
const MAX_BUFFER = 256 * 1024 * 1024;
// The file kinds one runtime retires (#470): none may be in the installed package.
const RETIRED_KINDS = ['.py', '.sh', '.ps1'];
/** @type {string[]} */
const failures = [];

class Exit extends Error {
  /** @param {number} code */
  constructor(code) {
    super('exit ' + code);
    this.code = code;
  }
}

/** @param {string} s */
function out(s) {
  process.stdout.write(s + '\n');
}

/**
 * @param {unknown} ok
 * @param {string} what
 * @param {string} [detail]
 */
function check(ok, what, detail = '') {
  out((ok ? 'PASS  ' : 'FAIL  ') + what + (ok || !detail ? '' : '\n      ' + detail));
  if (!ok) failures.push(what);
  return Boolean(ok);
}

/** @param {string} msg @returns {never} */
function die(msg) {
  out('ERROR ' + msg);
  throw new Exit(2);
}

/** The last n code points of s, as Python's s[-n:]. @param {string} s @param {number} n */
const tail = (s, n) => codePoints(s).slice(-n).join('');
/** The first n code points of s, as Python's s[:n]. @param {string} s @param {number} n */
const head = (s, n) => codePoints(s).slice(0, n).join('');
/** Python's sorted() of strings. @param {Iterable<string>} xs */
const sorted = (xs) => [...xs].sort(cmpStr);
/** Python's str.split() with no argument. @param {string} s */
function pySplit(s) {
  const words = [];
  let cur = '';
  for (const ch of s) {
    if (isPyWs(ch)) {
      if (cur) words.push(cur);
      cur = '';
    } else cur += ch;
  }
  if (cur) words.push(cur);
  return words;
}
/** @param {Set<string>} a @param {Set<string>} b */
const minus = (a, b) => new Set([...a].filter((x) => !b.has(x)));
/** @param {Set<string>} a @param {Set<string>} b */
const sameSet = (a, b) => a.size === b.size && [...a].every((x) => b.has(x));
/** @param {unknown} v @returns {v is Record<string, unknown>} */
const isDict = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
/** dict.get(key, fallback) of a parsed JSON value. @param {unknown} d @param {string} key @param {unknown} fallback */
function get(d, key, fallback) {
  if (!isDict(d)) throw new TypeError('not a JSON object');
  return Object.hasOwn(d, key) ? d[key] : fallback;
}
/** A list of strings read from a document, as Python's set() over it. @param {unknown} v */
function strings(v) {
  if (typeof v === 'string') return [...v];
  if (!Array.isArray(v)) throw new TypeError('not a list');
  return v.map((x) => (typeof x === 'string' ? x : JSON.stringify(x)));
}

/**
 * Python's Path.resolve() (not strict): the longest existing prefix with its links resolved, then the rest.
 * @param {string} p
 */
function resolveLoose(p) {
  const abs = path.resolve(p);
  const rest = [];
  let cur = abs;
  for (;;) {
    try {
      return path.join(fs.realpathSync.native(cur), ...rest);
    } catch {
      const parent = path.dirname(cur);
      if (parent === cur) return abs;
      rest.unshift(path.basename(cur));
      cur = parent;
    }
  }
}

/**
 * A program on PATH (absolute entries only), run by absolute path.
 * @param {string} name
 * @param {Record<string, string | undefined>} env
 */
function program(name, env) {
  const p = onPath(name, env);
  if (!p) throw new Error(name + ' is not on PATH (absolute entries only)');
  return p;
}

/**
 * @typedef {{ returncode: number, stdout: string, stderr: string }} Ran
 * @param {string} exe
 * @param {string[]} args
 * @param {{ env?: Record<string, string | undefined>, cwd?: string, input?: string, timeout?: number }} [opts]
 * @returns {Ran}
 */
export function runText(exe, args, opts = {}) {
  const p = spawnSync(exe, args, {
    env: opts.env, cwd: opts.cwd, input: opts.input, timeout: opts.timeout, encoding: 'utf8', maxBuffer: MAX_BUFFER,
  });
  if (p.error && !p.signal) throw p.error;
  // Python reports a process killed by a signal as -signal.
  const sig = p.signal ? os.constants.signals[p.signal] : 0;
  return { returncode: p.status ?? -(sig || 1), stdout: p.stdout ?? '', stderr: p.stderr ?? '' };
}

// --- a tar reader (git archive and npm pack write ustar with pax headers) ----------------------------------

/**
 * @typedef {{ name: string, type: string, mode: number, linkname: string, data: Buffer }} TarMember
 *   type: file, dir, symlink, hardlink, or the raw typeflag of anything else
 */

/** @param {Buffer} b @param {number} at @param {number} len */
function field(b, at, len) {
  const s = b.subarray(at, at + len);
  const nul = s.indexOf(0);
  return (nul < 0 ? s : s.subarray(0, nul)).toString('utf8');
}

/** An octal (or base-256) number field. @param {Buffer} b @param {number} at @param {number} len */
function octal(b, at, len) {
  if (b[at] & 0x80) {
    let n = 0;
    for (let i = at + 1; i < at + len; i++) n = n * 256 + b[i];
    return n;
  }
  const s = field(b, at, len).trim();
  return s ? Number.parseInt(s, 8) : 0;
}

/** pax extended header records ("LEN key=value\n"). @param {Buffer} data */
function paxRecords(data) {
  /** @type {Record<string, string>} */
  const rec = {};
  let i = 0;
  while (i < data.length) {
    const sp = data.indexOf(0x20, i);
    if (sp < 0) break;
    const len = Number.parseInt(data.subarray(i, sp).toString('utf8'), 10);
    if (!Number.isFinite(len) || len <= 0) break;
    const line = data.subarray(sp + 1, i + len - 1).toString('utf8');
    const eq = line.indexOf('=');
    if (eq > 0) rec[line.slice(0, eq)] = line.slice(eq + 1);
    i += len;
  }
  return rec;
}

/**
 * The members of an uncompressed tar archive.
 * @param {Buffer} buf
 * @returns {TarMember[]}
 */
export function readTar(buf) {
  /** @type {TarMember[]} */
  const members = [];
  /** @type {Record<string, string>} */
  let pax = {};
  let at = 0;
  while (at + 512 <= buf.length) {
    const h = buf.subarray(at, at + 512);
    if (h.every((x) => x === 0)) break;
    const flag = String.fromCodePoint(h[156] || 0x30);
    let size = octal(h, 124, 12);
    if (pax.size) size = Number(pax.size);
    const data = buf.subarray(at + 512, at + 512 + size);
    at += 512 + Math.ceil(size / 512) * 512;
    if (flag === 'x') {
      pax = { ...pax, ...paxRecords(data) };
      continue;
    }
    if (flag === 'g') continue; // git's global header: the commit id, as a comment
    const prefix = field(h, 345, 155);
    const base = field(h, 0, 100);
    const name = pax.path ?? (prefix ? prefix + '/' + base : base);
    const linkname = pax.linkpath ?? field(h, 157, 100);
    /** @type {Record<string, string>} */
    const kinds = { '0': 'file', '\u0000': 'file', '7': 'file', '5': 'dir', '2': 'symlink', '1': 'hardlink' };
    members.push({ name, type: kinds[flag] ?? flag, mode: octal(h, 100, 8), linkname, data: Buffer.from(data) });
    pax = {};
  }
  return members;
}

/**
 * Extract a git archive as Python's tarfile does with the "data" filter: no absolute path, nothing out of
 * the tree, no link out of it, no special file; a file's mode without group and other write, set-id or
 * sticky bits, and owner read and write always.
 * @param {TarMember[]} members
 * @param {string} dest an existing, empty, resolved directory
 */
export function extractData(members, dest) {
  /** @param {string} p */
  const inside = (p) => p === dest || p.startsWith(dest + path.sep);
  for (const m of members) {
    const target = path.resolve(dest, m.name.replace(/^\/+/, ''));
    if (!inside(target)) die('git archive: ' + pyRepr(m.name) + ' would be extracted outside the destination');
    if (m.type === 'dir') fs.mkdirSync(target, { recursive: true });
    else if (m.type === 'symlink') {
      if (path.isAbsolute(m.linkname) || !inside(path.resolve(path.dirname(target), m.linkname))) {
        die('git archive: ' + pyRepr(m.name) + ' is a link out of the destination');
      }
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.symlinkSync(m.linkname, target);
    } else if (m.type === 'file') {
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, m.data);
      fs.chmodSync(target, dataMode(m.mode));
    } else die('git archive: ' + pyRepr(m.name) + ' is not a regular file, a directory or a symbolic link');
  }
}

/** The data filter's mode for a regular file. @param {number} raw */
function dataMode(raw) {
  let mode = raw & 0o755;
  if (!(mode & 0o100)) mode &= ~0o111;
  return mode | 0o600;
}

// --- pack ------------------------------------------------------------------------------------------------

/**
 * The ref as git itself spells it: HEAD, a tag that exists, or a full commit SHA. Nothing taken from the
 * command line reaches git's argument list as typed.
 * @param {string} arg
 */
function knownRef(arg) {
  if (arg === 'HEAD') return 'HEAD';
  if (/^[0-9a-f]{40}$/.test(arg)) return BigInt('0x' + arg).toString(16).padStart(40, '0');
  const git = program('git', process.env);
  const tags = pySplit(runText(git, ['-C', CHECKOUT, 'tag', '--list']).stdout);
  const found = tags.filter((t) => t === arg);
  if (!found.length) die('refusing ref ' + pyRepr(arg) + ': HEAD, an existing tag or a full commit SHA only');
  return found[0];
}

/** @param {Record<string, string | undefined>} a */
function cmdPack(a) {
  const ref = knownRef(/** @type {string} */ (a.ref));
  fs.mkdirSync(path.resolve(/** @type {string} */ (a.out)), { recursive: true });
  const outDir = fs.realpathSync.native(path.resolve(/** @type {string} */ (a.out)));
  const name = a.name || ref.replace(/[^A-Za-z0-9._-]/g, '_');
  const src = path.join(outDir, 'src-' + name);
  if (fs.existsSync(src)) die(src + ' exists; pack into a fresh directory');
  fs.mkdirSync(src);
  const git = program('git', process.env);
  const raw = spawnSync(git, ['-C', CHECKOUT, 'archive', '--format=tar', '--end-of-options', ref], { maxBuffer: MAX_BUFFER });
  if (raw.status !== 0) die('git archive ' + ref + ': ' + pyStrip(Buffer.from(raw.stderr ?? '').toString('utf8')));
  extractData(readTar(raw.stdout), src);
  const npm = program('npm', process.env);
  const p = runText(npm, ['pack', '--pack-destination', outDir, '--cache', path.join(outDir, 'npm-cache')], { cwd: src });
  if (p.returncode) die('npm pack: ' + p.stdout + p.stderr);
  const lines = splitLines(pyStrip(p.stdout));
  const tgz = path.join(outDir, String(lines.at(-1)));
  const named = path.join(outDir, 'phw-' + name + '.tgz');
  fs.renameSync(tgz, named);
  out(named);
}

// --- what the floor must render to (read from the source, independently of the installer) ---------------

/**
 * What the admin layer must deny: every rule of global/permissions.json in --source.
 * @typedef {{ claude: Set<string> }} Expected
 * @param {string} source
 * @returns {Expected}
 */
function expected(source) {
  const root = fs.realpathSync.native(path.resolve(source));
  const p = resolveLoose(path.join(root, FLOOR_FILE));
  if (!p.startsWith(root + path.sep)) die(FLOOR_FILE + ' resolves outside the source tree');
  const groups = isFile(p) ? get(readJson(p), 'deny', {}) : {};
  const rules = /** @type {string[]} */ (isDict(groups) ? Object.values(groups).flat() : []);
  if (rules.some((r) => typeof r !== 'string')) die('a deny rule in ' + FLOOR_FILE + ' under ' + source + ' is not text');
  if (!rules.length) die('no deny rule in ' + FLOOR_FILE + ' under ' + source);
  return { claude: new Set(rules) };
}

// --- readers for the installed carriers ------------------------------------------------------------------

/** @param {string} p @returns {unknown} */
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
/** @param {string} p */
const isFile = (p) => {
  try {
    return fs.statSync(p).isFile();
  } catch {
    return false;
  }
};

/** Python's ordering of Path objects: by their parts. @param {string} a @param {string} b */
function cmpPath(a, b) {
  const x = a.split('/');
  const y = b.split('/');
  for (let i = 0; i < Math.min(x.length, y.length); i++) {
    const d = cmpStr(x[i], y[i]);
    if (d) return d;
  }
  return x.length - y.length;
}

/**
 * Python's Path.rglob(pattern) for a literal pattern ("*" matches every name): every path under base, at
 * any depth, whose last components are the pattern's. Links to directories are not followed.
 * @param {string} base
 * @param {string} pattern
 * @returns {string[]}
 */
function rglob(base, pattern) {
  const want = pattern.split('/');
  /** @type {string[]} */
  const found = [];
  /** @param {string} dir */
  const walk = (dir) => {
    /** @type {fs.Dirent[]} */
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      const p = path.join(dir, e.name);
      const parts = path.relative(base, p).split(path.sep);
      if (pattern === '*' || (parts.length >= want.length && want.every((w, i) => parts[parts.length - want.length + i] === w))) found.push(p);
      if (e.isDirectory()) walk(p);
    }
  };
  walk(base);
  return found;
}

/** @param {string[]} paths @param {string} what */
function one(paths, what) {
  const s = [...paths].sort(cmpPath);
  if (s.length !== 1) {
    check(false, what, 'expected exactly one file, found ' + s.length + ': ' + pyRepr(s));
    return null;
  }
  return s[0];
}

// --- the throwaway workstation ---------------------------------------------------------------------------

const OWNER_DENY = 'Bash(owner-canary-tool --only-mine:*)';
const OWNER_KIRO = 'owner-canary-tool --only-mine *';

/** What the owner already has before phw arrives: uninstall must give it back byte for byte. @param {string} home */
function seed(home) {
  /** @type {Record<string, string>} */
  const files = {
    [CLAUDE_SETTINGS]: JSON.stringify({ theme: 'dark', permissions: { deny: [OWNER_DENY] }, model: 'owner-chosen-model' }, null, 2) + '\n',
    '.codex/config.toml': 'model = "owner-chosen-model"\n\n[tui]\nnotifications = false\n',
    '.kiro/settings/permissions.yaml': 'rules:\n  - capability: "shell"\n    effect: "deny"\n'
      + '    match:\n      - "' + OWNER_KIRO + '"\n',
    '.zshrc': "# the owner's own zsh line\nexport OWNER_CANARY=1\n",
    '.bashrc': "# the owner's own bash line\nexport OWNER_CANARY=1\n",
  };
  for (const [rel, text] of Object.entries(files)) {
    const p = path.join(home, rel);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, text, 'utf8');
  }
  return files;
}

/** Every regular file under base (links excluded) -> its sha256, in Python's sorted order. @param {string} base */
function snapshot(base) {
  /** @type {Map<string, string>} */
  const res = new Map();
  for (const p of rglob(base, '*').sort(cmpPath)) {
    const st = fs.lstatSync(p);
    if (st.isFile()) res.set(path.relative(base, p).split(path.sep).join('/'), crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex'));
  }
  return res;
}

/** A PATH holding only what install needs, so no agent harness CLI or gh of the host is found. @param {string} work */
function toolsDir(work) {
  const d = path.join(work, 'tools');
  fs.mkdirSync(d);
  for (const name of ['node', 'npm', 'npx', 'jq', 'git']) {
    const found = onPath(name, process.env);
    if (!found) die(name + ' is not on PATH');
    fs.symlinkSync(found, path.join(d, name));
  }
  return d;
}

/** The npm package's name, and its command, before v13. */
const FORMER = 'mhw';

/** The name in a packed package's package.json: phw, or the former one; phw when it cannot be read, so npm says why. @param {string} tgz */
function packedName(tgz) {
  try {
    const file = readTar(zlib.gunzipSync(fs.readFileSync(tgz))).find((e) => e.name === 'package/package.json');
    return JSON.parse(String(file?.data)).name === FORMER ? FORMER : 'phw';
  } catch {
    return 'phw';
  }
}

class Box {
  /** @param {string} work @param {string} label */
  constructor(work, label) {
    this.d = path.join(work, label);
    for (const sub of ['home', 'root', 'tmp', 'proj', 'prefix', 'cache']) fs.mkdirSync(path.join(this.d, sub), { recursive: true });
    this.home = path.join(this.d, 'home');
    this.root = path.join(this.d, 'root');
    /** @type {Record<string, string>} */
    this.env = {
      PATH: [path.join(this.d, 'prefix', 'bin'), path.join(work, 'tools'), '/usr/bin', '/bin'].join(path.delimiter),
      HOME: this.home, TMPDIR: path.join(this.d, 'tmp'), LANG: 'C.UTF-8',
      WORKSTATION_MANAGED_ROOT: this.root, PHW_POSTINSTALL_TTY: '0',
      npm_config_cache: path.join(this.d, 'cache'), npm_config_prefix: path.join(this.d, 'prefix'),
      npm_config_userconfig: path.join(this.d, 'npmrc'), npm_config_update_notifier: 'false',
      npm_config_audit: 'false', npm_config_fund: 'false',
    };
    if (process.env.USER) this.env.USER = process.env.USER;
  }

  /** @param {string} name @param {...string} args */
  run(name, ...args) {
    return runText(program(name, this.env), args, { env: this.env, cwd: path.join(this.d, 'proj') });
  }

  /** @param {string} tgz @param {string} what */
  install(tgz, what) {
    const name = packedName(tgz);
    let p;
    // The package was named mhw before v13, and npm refuses phw while that one owns the `mhw` command: the upgrade
    // takes the documented step (docs/runbooks/npm-install.md). The way back is not this canary's.
    if (name !== FORMER && fs.existsSync(path.join(this.d, 'prefix', 'lib', 'node_modules', FORMER))) {
      p = this.run('npm', 'uninstall', '-g', FORMER);
      if (!check(p.returncode === 0, 'npm uninstall -g ' + FORMER + ' (the former name) exits 0', tail(p.stdout + p.stderr, 1000))) return false;
    }
    p = this.run('npm', 'install', '-g', '--offline', '--foreground-scripts', tgz);
    if (!check(p.returncode === 0, 'npm install -g ' + what, tail(p.stdout + p.stderr, 2000))) return false;
    p = this.run(name, 'install', '--yes');
    return check(p.returncode === 0 && p.stdout.includes('Installation successful!'),
      name + ' install --yes (' + what + ')', 'exit ' + p.returncode + '\n' + tail(p.stdout + p.stderr, 3000));
  }

  /** The installed package directory, its links resolved. */
  pkg() {
    return path.join(this.d, 'prefix', 'lib', 'node_modules', 'phw');
  }
}

// --- the checks ------------------------------------------------------------------------------------------

/**
 * 0: no file of a retired kind in the installed package, but the --legacy ones, which must all be there.
 * @param {Box} box
 * @param {string[]} legacy
 */
function checkPackage(box, legacy) {
  const pkg = fs.realpathSync.native(box.pkg());
  const carried = sorted(rglob(pkg, '*')
    .filter((p) => fs.lstatSync(p).isFile() && RETIRED_KINDS.some((k) => p.toLowerCase().endsWith(k)))
    .map((p) => path.relative(pkg, p).split(path.sep).join('/')));
  const allowed = new Set(legacy);
  const extra = carried.filter((r) => !allowed.has(r));
  const kinds = RETIRED_KINDS.join(', ').replace(/, (?=[^,]*$)/, ' or ');
  check(!extra.length, 'the installed package carries no ' + kinds + ' file'
    + (legacy.length ? ' but the ' + legacy.length + ' --legacy one(s) still to be retired' : ''), 'carried: ' + pyRepr(extra));
  if (legacy.length) {
    const gone = sorted(legacy.filter((r) => !carried.includes(r)));
    check(!gone.length, 'every --legacy file is still in the installed package (remove a retired one from --legacy)',
      'no longer carried: ' + pyRepr(gone));
  }
}

/** "missing [...]; extra [...]" between two sets, ten of each at most. @param {Set<string>} want @param {Set<string>} got */
const missingExtra = (want, got) => 'missing ' + pyRepr(sorted(minus(want, got)).slice(0, 10)) + '; extra ' + pyRepr(sorted(minus(got, want)).slice(0, 10));

/** @param {unknown} doc a settings document @returns {Set<string>} its permissions.deny */
const denyOf = (doc) => new Set(strings(get(get(doc, 'permissions', {}), 'deny', [])));

/**
 * 1, user level: the admin layer carries the floor, so the user settings hold the owner's own rule and the few phw
 * records beside its allow list, and nothing else: over an earlier release, a rule that one wrote is an extra here.
 * @param {Box} box
 */
function checkUserCarriers(box) {
  const s = readJson(path.join(box.home, CLAUDE_SETTINGS));
  const deny = denyOf(s);
  const owned = strings(get(s, NAME + '-owned-deny', []));
  const beside = strings(get(get(s, NAME + '-owned-allow', {}), 'deny', []));
  check(!owned.length, 'Claude Code: the user settings record no floor rule of phw', 'recorded: ' + pyRepr(owned.slice(0, 10)));
  const extra = sorted(minus(deny, new Set([OWNER_DENY, ...beside])));
  check(!extra.length, 'Claude Code: the user settings deny only what the owner wrote and what phw records beside its allow list',
    'extra: ' + pyRepr(extra.slice(0, 10)));
  check(deny.has(OWNER_DENY), "Claude Code: the owner's own deny rule is kept");
}

/** Where Codex and Kiro keep their user configuration, relative to HOME. */
const UNSUPPORTED = ['.codex/', '.kiro/', '.agents/'];

/**
 * 1, Codex and Kiro: install writes nothing for them, and over an earlier release takes out what that one wrote.
 * @param {Box} box @param {Map<string, string>} before
 */
function checkUnsupported(box, before) {
  const theirs = (/** @type {Iterable<string>} */ files) => [...files].filter((r) => UNSUPPORTED.some((d) => r.startsWith(d)));
  const now = snapshot(box.home);
  const changed = theirs(before.keys()).filter((r) => now.get(r) !== before.get(r));
  const extra = theirs(now.keys()).filter((r) => !before.has(r) && !r.includes('.pmhwc-'));
  check(!changed.length && !extra.length, "Codex and Kiro: the owner's own files are as he left them and no file of phw is there",
    'changed: ' + pyRepr(changed) + '; phw: ' + pyRepr(extra.slice(0, 10)));
  const admin = [...rglob(box.root, 'codex/requirements.toml'), ...rglob(box.root, 'managed-settings.json')
    .filter((p) => path.basename(path.dirname(p)).toLowerCase() === 'kiro')];
  check(!admin.length, 'Codex and Kiro: no admin file of phw in the throwaway root', 'found: ' + pyRepr(admin));
}

/**
 * 1, admin level: the Claude Code document under the throwaway root (never /Library or /etc here), and the
 * prompt hook commands it names.
 * @param {Box} box @param {Expected} exp
 * @returns {Record<string, string[]>}
 */
function checkAdmin(box, exp) {
  const { claude } = exp;
  /** @type {Record<string, string[]>} */
  const hooks = {};
  const drop = one(rglob(box.root, 'managed-settings.d/50-' + NAME + '.json'), 'Claude Code admin drop-in');
  if (drop) {
    const md = denyOf(readJson(drop));
    check(sameSet(md, claude), 'Claude Code admin drop-in (throwaway root) equals the floor', missingExtra(claude, md));
  }
  if (drop) hooks.claude = claudeHooks(readJson(drop)).filter(pasteFilterOnly);
  return hooks;
}

/**
 * The prompt hook among the admin hooks: since #600 the fixed-pattern check's prompt half (#588, the installed
 * src/hooks/pattern-check.js), where it was `phw hook prompt`'s entry. Its pre-tool half is in other groups,
 * and test/hooks/ and test/install/admin.test.js hold it.
 * @param {string} cmd
 */
const pasteFilterOnly = (cmd) => cmd.includes('/pattern-check.js" prompt --harness ');

/** The command hooks of a Claude Code settings document's UserPromptSubmit. @param {unknown} doc */
function claudeHooks(doc) {
  /** @type {string[]} */
  const out = [];
  for (const e of /** @type {unknown[]} */ (get(get(doc, 'hooks', {}), 'UserPromptSubmit', []))) {
    for (const h of /** @type {unknown[]} */ (get(e, 'hooks', []))) {
      if (get(h, 'type', null) === 'command') out.push(String(/** @type {Record<string, unknown>} */ (h).command));
    }
  }
  return out;
}

/**
 * @param {Box} box
 * @param {Expected} exp
 * @param {Map<string, string>} before HOME before phw arrived
 * @returns {Record<string, string[]>}
 */
function checkFloor(box, exp, before) {
  checkUserCarriers(box);
  checkUnsupported(box, before);
  return checkAdmin(box, exp);
}

/**
 * @typedef {{ fire: (cmd: string, prompt: string, environ: Record<string, string>) => Ran, env: Record<string, string>,
 *   dirty: string, clean: string, fakeKey: string }} HookRig
 */

/** The decision of a hook answer, or null. @param {string} stdout */
function decisionOf(stdout) {
  /** @type {unknown} */
  let parsed = {};
  try {
    parsed = pyStrip(stdout) ? JSON.parse(stdout) : {};
  } catch {
    parsed = {};
  }
  return isDict(parsed) ? parsed.decision ?? null : null;
}

/** 2: block the dirty prompt, pass the clean one, and block it under the marker too. @param {string} harness @param {string[]} cmds @param {HookRig} rig */
function checkJsonHook(harness, cmds, rig) {
  if (!check(cmds.length === 1, harness + ': exactly one installed prompt hook', 'found ' + cmds.length)) return;
  check(!(MARKER in rig.env), harness + ': the paste-wrapper marker is unset for the hook');
  let p = rig.fire(cmds[0], rig.dirty, rig.env);
  const decision = decisionOf(p.stdout);
  check(p.returncode === 0 && decision === 'block' && !p.stdout.includes(rig.fakeKey),
    harness + ': the installed hook blocks a synthetic credential-shaped prompt',
    'exit ' + p.returncode + ', decision ' + pyRepr(decision) + ', stderr ' + tail(p.stderr, 500));
  p = rig.fire(cmds[0], rig.clean, rig.env);
  check(p.returncode === 0 && p.stdout === '', harness + ': the installed hook passes a clean prompt',
    'exit ' + p.returncode + ', stdout ' + pyRepr(head(p.stdout, 300)));
  // Since #600 the hook defers to nothing: in a session the paste wrapper started it still blocks what is
  // typed. (Until then `phw hook prompt` let such a session's prompts through, and this was a calibration.)
  p = rig.fire(cmds[0], rig.dirty, { ...rig.env, [MARKER]: '1' });
  check(p.returncode === 0 && decisionOf(p.stdout) === 'block' && !p.stdout.includes(rig.fakeKey), harness + ': with the wrapper marker set the hook still blocks');
}

/**
 * @param {Box} box
 * @param {Record<string, string[]>} hooks
 */
function checkHook(box, hooks) {
  // Built at run time from pieces, so no credential-shaped literal sits in this file: the AWS access
  // key id shape (AKIA + 16 of [0-9A-Z]), synthetic, belonging to no account.
  const fakeKey = 'AK' + 'IA' + 'QZ7X'.repeat(4);
  const cwd = path.join(box.d, 'proj');
  /** @type {HookRig} */
  const rig = {
    fakeKey, dirty: 'deploy it with key ' + fakeKey + ' please', clean: 'summarise the README in two lines',
    env: Object.fromEntries(Object.entries(box.env).filter(([k]) => k !== MARKER)),
    fire: (cmd, prompt, environ) => runText('/bin/sh', ['-c', cmd], {
      input: JSON.stringify({ hook_event_name: 'UserPromptSubmit', prompt }), env: environ, cwd, timeout: 60_000,
    }),
  };
  checkJsonHook('claude', hooks.claude || [], rig);
}

const PROBLEM = /^(REFUSE|STALE|DRIFT|MISSING|FAIL)\s/;
// The required prerequisites a throwaway workstation cannot have: the agent harness CLI (a live,
// signed-in harness is outside this canary) and gh. global/prerequisites.json marks them required.
const NOT_HERE = new Set(['claude', 'github']);

/** @param {Box} box */
function checkCli(box) {
  let p = box.run('phw', 'status');
  check(p.returncode === 0, 'phw status exits 0', 'exit ' + p.returncode + '\n' + tail(p.stdout + p.stderr, 3000));
  out('      ' + splitLines(p.stdout).map(pyStrip).filter((l) => l.startsWith('source ') || l.startsWith('evidence ')).join('\n      '));
  p = box.run('phw', 'check');
  const lines = splitLines(p.stdout);
  let cut = lines.findIndex((l) => l.startsWith('PREREQ '));
  if (cut < 0) cut = lines.length;
  const installed = lines.slice(0, cut);
  const prereq = lines.slice(cut);
  const bad = installed.filter((l) => PROBLEM.test(l));
  check(!bad.length && cut < lines.length, 'phw check: the installed-state and admin sections report no problem',
    bad.slice(0, 20).join('\n') || 'no PREREQ section found');
  const missing = new Set(prereq.map((l) => /^MISSING (\S+) \[required/.exec(l)).filter((m) => m !== null).map((m) => m[1]));
  if (p.returncode === 0) check(true, 'phw check exits 0');
  else {
    // Exit 1 is accepted only when it comes from the prerequisites section alone, and only for the
    // CLIs this throwaway workstation cannot hold. The owner's PROD has them; there, the exit is 0.
    check(p.returncode === 1 && !bad.length && missing.size > 0 && [...missing].every((m) => NOT_HERE.has(m)),
      missing.size ? 'phw check exits 0 but for the required CLIs absent by construction here (' + sorted(missing).join(', ') + ')' : 'phw check exits 0',
      'exit ' + p.returncode + '; required missing: ' + pyRepr(sorted(missing)) + '\n' + tail(p.stderr, 1000));
  }
}

/** @param {string} p */
function emptyDoc(p) {
  const text = pyStrip(fs.readFileSync(p).toString('utf8'));
  if (text === '') return true;
  let doc;
  try {
    doc = JSON.parse(text);
  } catch {
    return false;
  }
  if (!isDict(doc)) return false;
  const keys = Object.keys(doc);
  return keys.length === 0 || (keys.length === 1 && keys[0] === 'mcpServers' && isDict(doc.mcpServers) && Object.keys(doc.mcpServers).length === 0);
}

/** Python's == over parsed JSON: a dict's key order does not matter. @param {unknown} a @param {unknown} b @returns {boolean} */
function jsonEqual(a, b) {
  if (Array.isArray(a) || Array.isArray(b)) return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => jsonEqual(x, b[i]));
  if (isDict(a) || isDict(b)) {
    if (!isDict(a) || !isDict(b)) return false;
    const ka = Object.keys(a);
    return ka.length === Object.keys(b).length && ka.every((k) => Object.hasOwn(b, k) && jsonEqual(a[k], b[k]));
  }
  return a === b;
}

/** A run file of the install's write journal, relative to HOME (#550): ~/.local/state/<project>/journal/<start>-<pid>.jsonl. */
export const JOURNAL_RUN = /^\.local\/state\/personal-multi-harness-workstation-configuration\/journal\/[0-9]{8}T[0-9]{9}Z-[0-9]+\.jsonl$/;

/** A copy kept from before phw left Codex and Kiro, relative to HOME or to the admin root. */
export const KEPT_COPY = /(^|\/)personal-multi-harness-workstation-configuration\/retired-harnesses\/\d+\//;

/**
 * A file uninstall may leave in HOME, relative to it: a backup, a run file of the write journal, or an empty
 * document. @param {string} rel @param {string} home
 */
export function setAside(rel, home) {
  return rel.includes('.pmhwc-') || KEPT_COPY.test(rel) || JOURNAL_RUN.test(rel) || emptyDoc(path.join(home, rel));
}

/**
 * @param {Box} box
 * @param {Map<string, string>} before
 * @param {Record<string, string>} seeded
 * @param {Expected} exp
 */
function checkUninstall(box, before, seeded, exp) {
  let p = box.run('phw', 'uninstall', '--yes');
  check(p.returncode === 0, 'phw uninstall --yes exits 0', tail(p.stdout + p.stderr, 2000));
  const after = snapshot(box.home);
  /** @param {string} rel */
  const same = (rel) => {
    const f = path.join(box.home, rel);
    if (!isFile(f)) return false;
    // phw re-serialises a JSON settings file (its indentation): the document is what must return.
    if (rel.endsWith('.json')) return jsonEqual(readJson(f), JSON.parse(seeded[rel]));
    return after.get(rel) === before.get(rel);
  };
  const changed = Object.keys(seeded).filter((r) => !same(r));
  check(!changed.length, 'uninstall restores every file the owner had (' + Object.keys(seeded).length + '; JSON as a document, the rest byte '
    + 'for byte)', 'changed or missing: ' + pyRepr(changed));
  // The install's write journal (#550, ADR-0053) is a record phw leaves on purpose, like a backup: uninstall
  // stays as it is, and the roll-back of #551 reads it. Only run files under the journal directory are set aside.
  const leftover = [...after.keys()].filter((r) => !before.has(r) && !setAside(r, box.home));
  check(!leftover.length, "uninstall leaves no file of phw in HOME (backups, the install's write journal and empty documents aside)",
    'left: ' + pyRepr(leftover));
  const rootLeft = [...snapshot(box.root).keys()].filter((r) => !KEPT_COPY.test(r));
  check(!rootLeft.length, 'uninstall removes the admin layer from the throwaway root', 'left: ' + pyRepr(rootLeft.slice(0, 10)));
  const s = readJson(path.join(box.home, CLAUDE_SETTINGS));
  const deny = new Set(strings(get(get(s, 'permissions', {}), 'deny', [])));
  check(![...exp.claude].some((x) => deny.has(x)), 'no floor rule is left in Claude Code settings');
  p = box.run('npm', 'uninstall', '-g', 'phw');
  check(p.returncode === 0, 'npm uninstall -g phw exits 0', tail(p.stdout + p.stderr, 1000));
}

/** @param {string | undefined} v */
function legacyList(v) {
  const list = pySplit(v ?? '');
  for (const l of list) if (!/^[A-Za-z0-9._/-]+$/.test(l) || l.split('/').includes('..')) die('refusing --legacy entry ' + pyRepr(l));
  return list;
}

/** @param {Record<string, string | undefined>} a */
function cmdRun(a) {
  const work = resolveLoose(/** @type {string} */ (a.work));
  if (fs.existsSync(work) && fs.readdirSync(work).length) die(work + ' is not empty; give a fresh work directory');
  fs.mkdirSync(work, { recursive: true });
  toolsDir(work);
  const exp = expected(/** @type {string} */ (a.source));
  const legacy = legacyList(a.legacy);
  const label = a.from_tgz ? 'upgrade' : 'fresh';
  out('==> PROD install canary, ' + label + ' install (evidence level: installed, never enforced)');
  const box = new Box(work, label);
  const seeded = seed(box.home);
  const before = snapshot(box.home);
  if (a.from_tgz && !box.install(resolveLoose(a.from_tgz), 'the latest published tag')) return 1;
  if (!box.install(resolveLoose(/** @type {string} */ (a.tgz)), 'the head')) return 1;
  const stamp = path.join(box.pkg(), '.workstation-archive');
  if (a.commit) {
    const text = isFile(stamp) ? fs.readFileSync(stamp, 'utf8') : '';
    check(text.includes('commit: ' + a.commit), 'the installed package is the head ' + head(a.commit, 12), pyStrip(text));
  }
  checkPackage(box, legacy);
  checkHook(box, checkFloor(box, exp, before));
  checkCli(box);
  checkUninstall(box, before, seeded, exp);
  out('==> ' + label + ': ' + failures.length + ' failure(s)' + (failures.length ? ': ' + failures.join('; ') : ''));
  return failures.length ? 1 : 0;
}

// --- container -------------------------------------------------------------------------------------------

/**
 * The script the container's own sh runs: jq from the image's archive, the versions, then `run` as the
 * unprivileged node user. Its positional parameters are the commit, the mode, the --from-tgz words and
 * the --legacy list, each validated before they get here.
 */
const CONTAINER_SH = String.raw`
    export DEBIAN_FRONTEND=noninteractive
    apt-get update -qq >/dev/null
    apt-get install -y -qq --no-install-recommends jq >/dev/null
    echo "image: $(. /etc/os-release && echo "$PRETTY_NAME"); node $(node --version); npm $(npm --version); $(git --version); jq $(jq --version)"
    exec su node -s /bin/sh -c "node /pkg/src-HEAD/.github/scripts/prod-canary.js run --source /pkg/src-HEAD \
      --tgz /pkg/phw-HEAD.tgz $3 --work /tmp/prod-canary-$2 --commit $1 --legacy '$4'"
  `;

/** @param {string[]} argv IMAGE PKG_DIR COMMIT MODE [--legacy LIST] */
function cmdContainer(argv) {
  const args = [...argv];
  let legacy = '';
  const li = args.findIndex((x) => x === '--legacy' || x.startsWith('--legacy='));
  if (li >= 0) {
    legacy = args[li].startsWith('--legacy=') ? args[li].slice('--legacy='.length) : args[li + 1] ?? '';
    args.splice(li, args[li].startsWith('--legacy=') ? 1 : 2);
  }
  if (args.length !== 4) {
    process.stderr.write('usage: prod-canary.js container IMAGE PKG_DIR COMMIT fresh|upgrade [--legacy LIST]\n');
    return 2;
  }
  const [image, pkgArg, commit, mode] = args;
  // The first character is a letter or digit, so the image can never be read as a runtime option.
  if (!/^[a-z0-9][^@\s]*@sha256:[0-9a-f]{64}$/.test(image)) {
    process.stderr.write('BLOCK  the image is not pinned by digest: ' + image + '\n');
    return 2;
  }
  if (!/^[0-9a-f]{40}$/.test(commit)) {
    process.stderr.write('the commit must be a full lower-case SHA: ' + pyRepr(commit) + '\n');
    return 2;
  }
  /** @type {Record<string, string>} */
  const froms = { fresh: '', upgrade: '--from-tgz /pkg/phw-from.tgz' };
  if (!Object.hasOwn(froms, mode)) {
    process.stderr.write('mode must be fresh or upgrade\n');
    return 2;
  }
  const list = legacyList(legacy).join(' ');
  const pkg = fs.realpathSync.native(pkgArg);
  // `-v SRC:DST:ro` splits on ':', so a ':' in the package directory would change the mount.
  if (pkg.includes(':')) {
    process.stderr.write('the package directory must not contain a colon: ' + pyRepr(pkg) + '\n');
    return 2;
  }
  const runtime = program(process.env.CONTAINER_RUNTIME || 'docker', process.env);
  const p = spawnSync(runtime, ['run', '--rm', '--network=bridge', '-v', pkg + ':/pkg:ro', image, 'sh', '-euc', CONTAINER_SH,
    'canary', commit, mode, froms[mode], list], { stdio: 'inherit' });
  if (p.error) throw p.error;
  return p.status ?? 1;
}

// --- the command line ------------------------------------------------------------------------------------

const PROG = 'prod-canary.js';
/** @type {Record<string, { options: string[], required: string[], usage: string }>} */
const SPECS = {
  pack: { options: ['ref', 'out', 'name'], required: ['ref', 'out'], usage: 'usage: ' + PROG + ' pack [-h] --ref REF --out OUT [--name NAME]' },
  run: {
    options: ['source', 'tgz', 'from-tgz', 'work', 'commit', 'legacy'], required: ['source', 'tgz', 'work'],
    usage: 'usage: ' + PROG + ' run [-h] --source SOURCE --tgz TGZ [--from-tgz FROM_TGZ]\n'
      + '                          --work WORK [--commit COMMIT] [--legacy LEGACY]',
  },
};
const TOP = 'usage: ' + PROG + ' [-h] {pack,run,container} ...';

/** argparse's usage error: the usage, then "PROG: error: MESSAGE", exit 2. @param {string} usage @param {string} prog @param {string} message */
function usageError(usage, prog, message) {
  process.stderr.write(usage + '\n' + prog + ': error: ' + message + '\n');
  return 2;
}

/**
 * `--opt value` and `--opt=value`, each option once at most; the required ones named in order.
 * @param {string} cmd
 * @param {string[]} argv
 * @returns {Record<string, string | undefined> | string}
 */
function parseOptions(cmd, argv) {
  const spec = SPECS[cmd];
  /** @type {Record<string, string | undefined>} */
  const values = {};
  const unknown = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const eq = a.indexOf('=');
    const end = eq > 0 ? eq : a.length;
    const key = a.startsWith('--') ? a.slice(2, end) : null;
    if (key === null || !spec.options.includes(key)) {
      unknown.push(a);
      continue;
    }
    let v;
    if (eq > 0) v = a.slice(eq + 1);
    else if (i + 1 < argv.length && !argv[i + 1].startsWith('--')) v = argv[++i];
    else return 'argument --' + key + ': expected one argument';
    values[key.replaceAll('-', '_')] = v;
  }
  const missing = spec.required.filter((r) => values[r] === undefined).map((r) => '--' + r);
  if (missing.length) return 'the following arguments are required: ' + missing.join(', ');
  if (unknown.length) return 'unrecognized arguments: ' + unknown.join(' ');
  return values;
}

/** @param {string[]} argv @returns {number} */
export function main(argv) {
  failures.length = 0;
  try {
    const [cmd, ...rest] = argv;
    if (cmd === 'container') return cmdContainer(rest);
    if (!argv.length) return usageError(TOP, PROG, 'the following arguments are required: cmd');
    if (!Object.hasOwn(SPECS, cmd)) {
      return usageError(TOP, PROG, 'argument cmd: invalid choice: ' + pyRepr(cmd) + " (choose from 'pack', 'run', 'container')");
    }
    const parsed = parseOptions(cmd, rest);
    if (typeof parsed === 'string') return usageError(SPECS[cmd].usage, PROG + ' ' + cmd, parsed);
    if (cmd === 'pack') {
      cmdPack(parsed);
      return 0;
    }
    return cmdRun(parsed);
  } catch (e) {
    if (e instanceof Exit) return e.code;
    // An input nothing here expects (an unreadable carrier, a file that is not JSON): one line, exit 1.
    process.stderr.write('prod-canary: ' + (e instanceof Error ? e.message : String(e)) + '\n');
    return 1;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === SCRIPT) {
  process.exitCode = main(process.argv.slice(2));
}
