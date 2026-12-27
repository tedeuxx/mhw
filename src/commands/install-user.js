// `phw install-user`: the user-layer installer, moved from global/install.sh by #503 (S25 of #470). It
// renders the global brief for Claude Code, installs the user-level deny floor and the fixed-pattern check at
// the prompt (ADR-0010, ADR-0016), renders the inner-loop allow list (allow-list.conf; ADR-0031: wide only
// while the admin deny floor is complete), and sets the session-start default model and effort from
// overlay/model-defaults.json (ADR-0007, ADR-0035). It removes what earlier releases wrote for Codex and Kiro.
// The brief, the managed files, the retirements and the modes run in this process; each renderer of
// src/render runs as its own node process, by absolute path, with the arguments and exit-code reading
// install.sh gave it. The profile compiler and the Chrome toggle run in this process since #596 (ADR-0057;
// `phw profile check` and `phw chrome-debugging` were child processes until then). Its lines go to this process's own
// output, written synchronously, so they interleave with the renderers' in the order they happen.
//
// The command line and the exit codes are install.sh's (USAGE below). A file is managed when its marker line
// is in its first five lines; an unmanaged file is never overwritten. node: modules only.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { MARKER_ID, isManaged as managedText, unstamp, stampOfLine, encodeProfile } from '../lib/marker.js';
import { privateCopy } from '../lib/private-copy.js';
import { onPath } from '../lib/onpath.js';
import { runAbsolute } from '../lib/run.js';
import { deriveStamp } from '../lib/user-layer.js';
import { termLeftovers } from '../lib/term-leftovers.js';
import { remote, WINDOWS_HOOKS_NOTE } from '../lib/environment.js';
import { journaled } from '../lib/journal.js';
import { adminInstalled, adminDropin, carriesBaseline, denyRules, permissionsSource } from '../lib/readers/admin.js';
import { adminFile, bypassOff, claudeComplete } from '../render/allow-list.js';
// In process since #596 (ADR-0057): `phw profile` and `phw chrome-debugging` left the CLI.
import { run as profileRun } from './profile.js';
import { NO_THIRD_PARTY, PROFILE_NOTE, hasThirdPartyRules } from '../lib/third-party.js';
import { main as chromeMain } from '../render/chrome-debugging.js';
import { homes } from '../render/method.js';
import { PROFILE_AUTO_MODE, targets as adminTargets, resolveProfile, profileRefusal, PROFILE_UNKNOWN, REPOSITORY } from '../lib/admin-paths.js';

/** @typedef {Record<string, string | undefined>} Env */
/** @typedef {{ out: (text: string | Buffer) => void, err: (text: string | Buffer) => void }} Io */

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const NAME = 'personal-multi-harness-workstation-configuration';
const CLIP_LABEL = 'local.' + NAME + '.clipboard-guard';
const ALLOW_OWN_KEY = NAME + '-owned-allow';
export const PASTE_START_NOTICE = 'Paste filter (ADR-0033): internal error (HookStartError); this prompt was NOT checked.';
/** The pre-tool hook's start fallback (#588): the outbound act is blocked, as the script itself fails closed. */
export const OUTBOUND_START_NOTICE = 'Outbound check (ADR-0035 decision 7): internal error (HookStartError); this command was NOT run.';
/**
 * The fixed-pattern check's files (#588), as they sit in the source and under <data dir>/pattern-check, so the
 * script's relative import of the core resolves in both. No hook command names phw.
 */
export const PATTERN_FILES = Object.freeze(['src/hooks/pattern-check.js', 'src/lib/clean.js', 'src/lib/clean-unicode.js']);

export const USAGE = `Render the global brief for Claude Code, install the user-level deny floor and the fixed-pattern check at
the prompt (ADR-0010, ADR-0016), render the working method (method/: agents and skills), render the inner-loop allow list (allow-list.conf; ADR-0031: wide only
while the admin deny floor is complete), and set the session-start default model and effort from
overlay/model-defaults.json (ADR-0007, ADR-0035). Codex and Kiro are not supported: nothing is written for
them, and what an earlier release installed for them is removed (a 0600 copy is kept).
The owner runs it through phw install, update and uninstall; this is their internal step.

  phw install-user                  install or update every managed target
  phw install-user --dry-run        print exactly what would be written or merged where; write nothing
  phw install-user --uninstall      remove every file this step placed (only files carrying its marker) and
                                    its hook entries, deny-floor rules and stamp key from ~/.claude/settings.json
  phw install-user --check          exit non-zero if any target is missing, drifted, unmanaged, or carries a
                                    provenance stamp (release and commit) other than the source's
  phw install-user --overlay=DIR    the profile: a folder, repository (<repo>/overlay) or none.
                                    WORKSTATION_OVERLAY=DIR|repository|none in the environment says the same (empty:
                                    none); an --overlay argument wins over it. With neither, the profile the installed
                                    brief names, and none on a machine phw was never installed on
  phw install-user --hooks=managed  the hooks run from the admin layer (phw install-admin, ADR-0025): remove
                                    this project's hook entries from the user settings instead of writing them
  phw install-user --hooks=user     the hooks are registered in the user layer
                                    Default, with no --hooks=: managed when a stamped admin layer of ours is
                                    installed under the admin root (--managed-root, else /), user otherwise,
                                    as phw install, update and check choose it (#714); --check and --dry-run
                                    print the mode in use and where it came from on a HOOKS line
  --managed-root=DIR                read the admin layer under DIR instead of / (tests only); this step never
                                    writes the admin layer, it only reports which layer carries the deny floor
  --shell-rc=FILE                   one more shell start-up file to clean of the retired paste wrapper's block
                                    (#590; an absolute path). Every mode only removes that block, from this file
                                    and from \${ZDOTDIR:-~}/.zshrc, ~/.bashrc, ~/.bash_profile and ~/.bash_login,
                                    keeping a backup; nothing is ever added. --shell-rc=none names no extra file.

Exit codes: 0 ok · 1 drift, stamp or missing (--check) · 2 usage, invalid floor entry or missing dependency ·
3 something UNMANAGED or unreadable is in the way.
`;

/** install.sh's `exit N` from inside a step: unwinds to main, which cleans the work directory. */
class Exit extends Error {
  /** @param {number} code */
  constructor(code) {
    super('exit ' + code);
    this.code = code;
  }
}

/** Every byte of text, written synchronously. @param {number} fd @param {string | Buffer} text */
function write(fd, text) {
  const b = typeof text === 'string' ? Buffer.from(text, 'utf8') : text;
  for (let off = 0; off < b.length;) off += fs.writeSync(fd, b, off, b.length - off);
}

/** This process's output, written synchronously so it interleaves with the renderers' inherited output. */
export const STDIO = /** @type {Io} */ ({
  out: (text) => { write(1, text); },
  err: (text) => { write(2, text); },
});

// ------------------------------------------------------------------------------------------- the file system

/** test -e: exists after links. @param {string} p */
function exists(p) {
  try {
    fs.statSync(p);
    return true;
  } catch {
    return false;
  }
}

/** test -L. @param {string} p */
function isLink(p) {
  try {
    return fs.lstatSync(p).isSymbolicLink();
  } catch {
    return false;
  }
}

/** test -f: a regular file after links. @param {string} p */
function isFile(p) {
  try {
    return fs.statSync(p).isFile();
  } catch {
    return false;
  }
}

/** test -d. @param {string} p */
function isDir(p) {
  try {
    return fs.statSync(p).isDirectory();
  } catch {
    return false;
  }
}

/** test -f && test -x. @param {string} p */
function executableFile(p) {
  if (!isFile(p)) return false;
  try {
    fs.accessSync(p, fs.constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

/** The bytes of a file, or null when it cannot be read. @param {string} p */
function readBytes(p) {
  try {
    return fs.readFileSync(p);
  } catch {
    return null;
  }
}

/** is_managed: the marker in the first five lines (head -n 5 | grep -F). @param {string} p */
export function isManaged(p) {
  const raw = readBytes(p);
  return raw !== null && managedText(raw.toString('latin1'));
}

/** stamp_of: the release and commit fields of the first managed-by line, or "none". @param {string} p */
export function stampOf(p) {
  const raw = readBytes(p);
  if (raw === null) return 'none';
  const line = raw.toString('latin1').split('\n').find((l) => l.includes(MARKER_ID));
  return line === undefined ? 'none' : stampOfLine(line);
}

/** same: byte-identical, or identical once the stamp fields of the marker lines are removed. @param {Buffer} a @param {string} p */
function same(a, p) {
  const b = readBytes(p);
  if (b === null) return false;
  if (a.equals(b)) return true;
  return unstamp(a.toString('latin1')) === unstamp(b.toString('latin1'));
}

/** rm -f one name (never a directory). @param {string} p */
function rmF(p) {
  try {
    fs.unlinkSync(p);
  } catch {
    // rm -f: an absent name is not an error, and a directory stays
  }
}

/** rmdir; true when it was removed. @param {string} p */
function rmdir(p) {
  try {
    fs.rmdirSync(p);
    return true;
  } catch {
    return false;
  }
}

/** sha256 of bytes. @param {Buffer} b */
const sha256 = (b) => crypto.createHash('sha256').update(b).digest('hex');

// ------------------------------------------------------------------------------------------- node lookups

/**
 * Which node a step runs: PHW_NODE when it is an absolute path, else node on PATH; null when there is
 * none. `refused` is set when an absolute PHW_NODE is not an executable file: it is never replaced by
 * another node (PR #515 lens A1).
 * @param {Env} env
 * @returns {{ node: string | null, refused: boolean }}
 */
export function nodeLookup(env) {
  const given = env.PHW_NODE || '';
  if (given.startsWith('/')) return executableFile(given) ? { node: given, refused: false } : { node: null, refused: true };
  return { node: onPath('node', env), refused: false };
}

/** The node answers as node: a program that exits 0 and prints nothing never reads as one. @param {string} node @param {Env} env */
function answersAsNode(node, env) {
  const r = runAbsolute(node, ['-e', 'process.stdout.write("phw-node-ok")'], { env });
  return r.stdout.replace(/\n+$/, '') === 'phw-node-ok';
}

export { deriveStamp } from '../lib/user-layer.js';

// ------------------------------------------------------------------------------------------- the paste filter

/**
 * The start fallback (#488, PR #536 lens B3): when node or the entry is missing or does not start, the hook
 * still says the prompt was NOT checked: the notice as {"systemMessage": ...} and exit 0. The whole command is an
 * explicit /bin/sh -c '...', so it means the same whether Claude Code runs it through a shell or splits it into
 * words itself.
 * @param {string} cmd the hook command (no single quote in it)
 */
export function pasteWrap(cmd) {
  return "/bin/sh -c '" + cmd + ' || { printf "%s\\n" "{\\"systemMessage\\": \\"' + PASTE_START_NOTICE + '\\"}"; exit 0; }\'';
}

/**
 * The pre-tool hook's start fallback (#588): a hook that does not start blocks the call
 * (exit 2, the notice on stderr), and the script's own exit 2 passes through. @param {string} cmd
 */
export function toolWrap(cmd) {
  return "/bin/sh -c '" + cmd + ' || { [ $? -eq 2 ] && exit 2; printf "%s\\n" "' + OUTBOUND_START_NOTICE + '" >&2; exit 2; }\'';
}

/**
 * The fixed-pattern check's hook command (#588): the installed script by absolute path, run by node with the
 * same environment cleared as the prompt hook; never `phw`.
 * @param {'prompt' | 'pre-tool'} mode @param {string} node @param {string} script @param {string} conf
 */
export function patternCmd(mode, node, script, conf) {
  const cmd = '/usr/bin/env -u NODE_OPTIONS -u NODE_ICU_DATA -u NODE_PATH -u NODE_COMPILE_CACHE "' + node + '" "' + script + '" ' + mode
    + ' --harness claude --config "' + conf + '"';
  // Since #600 the prompt half is the only prompt hook: `phw hook prompt`, which it deferred to with
  // --defer-to-paste-filter while both ran (#588), left the CLI, and the flag with it.
  return mode === 'prompt' ? pasteWrap(cmd) : toolWrap(cmd);
}

/** A rendered command as a JSON string's body: backslashes first, then double quotes. @param {string} s */
export const jsonBody = (s) => s.replaceAll('\\', '\\\\').replaceAll('"', '\\"');

// ------------------------------------------------------------------------------------------- the context

/**
 * @typedef {{
 *   env: Env, io: Io, home: string, mode: string, hooksMode: string, hooksSource: string, overlay: string,
 *   profile: string, managedRoot: string, shellRc: string, scriptDir: string, repoRoot: string, dataDir: string, stamp: string,
 *   work: string, status: number, paths: Record<string, string>, brief: Buffer, briefSha: string, briefFrom: string,
 *   floorClaude: string, floorUser: string, floorWords: string,
 *   clipConf: Buffer, allowNode: string | null, allowWhy: string, settingsWhy: string, mergeRefused: boolean,
 *   pasteOk: boolean, wrapNode: string, wrapRefused: boolean,
 *   processRefused: boolean, cmd: string, uname?: string, patternOff?: boolean, legacyPasteCmd?: string, remote?: boolean
 * }} Ctx
 */

// WINDOWS_HOOKS_NOTE: src/lib/environment.js since the lens on PR #650, so src/lib/lifecycle.js shows it.
export { WINDOWS_HOOKS_NOTE };

/** raise: the status only goes up. @param {Ctx} ctx @param {number} n */
export function raise(ctx, n) {
  if (n > ctx.status) ctx.status = n;
}

/** A line on stdout. @param {Ctx} ctx @param {string} s */
const say = (ctx, s) => ctx.io.out(s + '\n');
/** A line on stderr. @param {Ctx} ctx @param {string} s */
const warn = (ctx, s) => ctx.io.err(s + '\n');

/**
 * Run a node script by absolute path, its output on this process's own (inherited); the exit code.
 * @param {Ctx} ctx @param {string} node @param {string[]} args @param {string} [cwd]
 */
function runNode(ctx, node, args, cwd) {
  const r = runAbsolute(node, args, { env: ctx.env, stdio: 'inherit', cwd });
  if (r.error) warn(ctx, 'phw: ' + node + ' did not start: ' + r.error.message);
  return r.code;
}

/** The file paths every step reads, derived from HOME and XDG_DATA_HOME. @param {string} home @param {Env} env */
export function pathsOf(home, env) {
  const dataDir = (env.XDG_DATA_HOME || home + '/.local/share') + '/' + NAME;
  return {
    dataDir,
    hookDest: dataDir + '/hitl-escalation-guard.sh', // removed (ADR-0013, 2026-10-05); retired below
    hookConfDest: dataDir + '/hitl.conf', // removed (ADR-0013, 2026-10-05); retired below
    restartDest: dataDir + '/restart_guard.py', // removed (ADR-0028); retired below
    glassDest: dataDir + '/breaking_glass.py', // removed (ADR-0028); retired below
    glasscmdDest: home + '/.claude/commands/breaking-glass.md', // removed (ADR-0028); retired below
    settings: home + '/.claude/settings.json',
    clipDest: dataDir + '/clipboard_guard.py', // the Python hook core, removed (#488); retired below
    clipConfDest: dataDir + '/clipboard.conf',
    wrapDest: dataDir + '/paste_wrapper.py', // the Python wrapper, removed (#487); retired below
    snippetDest: dataDir + '/paste-filter.sh', // the paste wrapper's shell snippet, removed (#590); retired below
    clipPlist: home + '/Library/LaunchAgents/' + CLIP_LABEL + '.plist',
    // The fixed-pattern check (#588): its script and core under the data directory.
    patternDir: dataDir + '/pattern-check',
    patternScript: dataDir + '/pattern-check/src/hooks/pattern-check.js',
    claudeBrief: home + '/.claude/CLAUDE.md',
  };
}

/**
 * The command line, as install.sh read it. A usage error is [2, message]; --help is [0, USAGE]. overlay is the
 * profile's folder ('' for none) and profile the value the brief records: 'none', 'repository' or that folder.
 * @param {string[]} argv @param {Env} env @param {string} repoRoot
 * @returns {{ mode: string, hooksMode: string, hooksSource: string, overlay: string, profile: string, managedRoot: string, shellRc: string } | [number, string]}
 */
export function parseArgs(argv, env, repoRoot) {
  let mode = 'install';
  let hooksMode = ''; // '' until a --hooks= names it; hooksModeOf then derives it (#714)
  /** @type {string | undefined} */
  let named;
  let managedRoot = '';
  let shellRc = '';
  for (const arg of argv) {
    if (arg.startsWith('--managed-root=')) managedRoot = arg.slice('--managed-root='.length);
    else if (arg === '--dry-run') mode = 'dry-run';
    else if (arg === '--check') mode = 'check';
    else if (arg === '--uninstall') mode = 'uninstall';
    else if (arg === '--hooks=user') hooksMode = 'user';
    else if (arg === '--hooks=managed') hooksMode = 'managed';
    else if (arg.startsWith('--overlay=')) named = arg.slice('--overlay='.length);
    else if (arg === '--shell-rc=none') shellRc = 'none';
    else if (arg.startsWith('--shell-rc=') && arg.length > '--shell-rc='.length) shellRc = arg.slice('--shell-rc='.length);
    else if (arg === '-h' || arg === '--help') return [0, USAGE];
    else return [2, 'unknown argument: ' + arg];
  }
  if (shellRc !== '' && shellRc !== 'none' && !shellRc.startsWith('/')) return [2, '--shell-rc needs an absolute path, got: ' + shellRc];
  const found = resolveProfile({ ...env, ...(named === undefined ? {} : { WORKSTATION_OVERLAY: named }),
    ...(managedRoot ? { WORKSTATION_MANAGED_ROOT: managedRoot } : {}) }, repoRoot);
  // Uninstall removes what is there whatever the recorded profile says; the others never fall back to another one.
  if (mode !== 'uninstall') {
    if (found.problem) return [2, profileRefusal(found.problem)];
    if (found.from === 'unknown' && mode !== 'check') return [2, PROFILE_UNKNOWN];
  }
  const overlay = found.dir ?? '';
  const profile = found.dir === null ? 'none' : (found.value === REPOSITORY ? REPOSITORY : path.resolve(found.dir));
  const hooks = hooksModeOf(hooksMode, managedRoot, env);
  return { mode, hooksMode: hooks.mode, hooksSource: hooks.source, overlay, profile, managedRoot, shellRc };
}

/**
 * The hooks mode in use and where it came from (#714). An explicit --hooks= wins. Without one the mode follows
 * the admin layer the way every caller already chose it (install, update, check, status): managed when our
 * stamped drop-in is there, user otherwise. Run directly with a user-mode default, --check reported a false
 * DRIFT on a machine with the admin layer, and an install wrote the hook entries next to the admin ones. The
 * root is --managed-root when given, so a test never reads the host's /etc; else what adminInstalled reads.
 * @param {string} flag '' when no --hooks= was given @param {string} root --managed-root, or '' @param {Env} env
 * @returns {{ mode: string, source: string }}
 */
export function hooksModeOf(flag, root, env) {
  if (flag) return { mode: flag, source: '--hooks=' + flag };
  const at = root ? { ...env, WORKSTATION_MANAGED_ROOT: root } : env;
  const dropin = adminDropin(at);
  return adminInstalled(at)
    ? { mode: 'managed', source: 'derived: the admin layer is installed (' + dropin + ')' }
    : { mode: 'user', source: 'derived: no installed admin layer (' + dropin + ')' };
}

/** current_version of .bumpversion.toml (every matching line, as sed -n ...p prints them), or ''. @param {string} root */
export function readVersion(root) {
  const raw = readBytes(path.join(root, '.bumpversion.toml'));
  if (raw === null) return '';
  return raw.toString('utf8').split('\n')
    .map((l) => /^current_version[ \t\n\v\f\r]*=[ \t\n\v\f\r]*"([0-9][0-9.]*)".*/.exec(l)).filter((m) => m)
    .map((m) => /** @type {RegExpExecArray} */ (m)[1]).join('\n');
}

/**
 * Everything before the first target: the sources, the profile, the stamp, the brief, the floor, the
 * allow-list parse and the paste filter's command. Returns the context, or the exit code it stopped with.
 * @param {string[]} argv @param {Env} env @param {Io} io @param {string} [repoRoot]
 * @returns {Ctx | number}
 */
export function prepare(argv, env, io, repoRoot = ROOT) {
  const scriptDir = repoRoot + '/global';
  const a = parseArgs(argv, env, repoRoot);
  if (Array.isArray(a)) {
    if (a[0] === 0) io.out(a[1]);
    else io.err(a[1] + '\n');
    return a[0];
  }
  const home = env.HOME;
  if (home === undefined) {
    io.err('phw install-user: HOME is not set\n');
    return 2;
  }
  const src = scriptDir + '/AGENTS.md';
  const floorSrc = scriptDir + '/permissions.json';
  const clipConfSrc = scriptDir + '/clipboard.conf';
  for (const f of [src, floorSrc, clipConfSrc]) {
    if (!isFile(f)) {
      io.err('source not found: ' + f + '\n');
      return 2;
    }
  }
  const { overlay } = a;
  if (overlay && !isDir(overlay)) {
    io.err('overlay directory not found: ' + overlay + '\n');
    return 2;
  }
  // Structured profiles must be compiled and current before any target is written (ADR-0018): a stale one
  // refuses the run, in every mode, and nothing here writes the overlay. The check runs in this process since
  // #596 (ADR-0057; a child `phw profile check` until then); the owner regenerates with
  // `node src/commands/profile.js render`.
  if (a.mode !== 'uninstall' && overlay && isFile(overlay + '/profile.json')) {
    let said = '';
    const code = profileRun(['check', '--source', 'profile.json', '--output', '.'], { cwd: overlay, env, out: (s) => { said += s; }, err: (s) => io.err(s) });
    // desktop-instructions.md also embeds the baseline, so a release that changes the baseline makes it stale in every
    // profile. Install does not read that file: it must not keep a new release's protections out.
    const pasteOnly = code === 1 && said === 'DRIFT: desktop-instructions.md\n';
    if (pasteOnly) io.out(PROFILE_NOTE + overlay + '/desktop-instructions.md is older than this release; ' + RENDER_PROFILE + ', then paste it again where you use it\n');
    else {
      io.out(said);
      if (code === 1) io.out('REFUSE  the compiled files of ' + overlay + ' are not current; ' + RENDER_PROFILE + ', then install again\n');
      if (code !== 0) return code;
    }
  }
  const paths = pathsOf(home, env);
  const version = readVersion(repoRoot);
  if (!version) {
    io.err('cannot read current_version from .bumpversion.toml\n');
    return 2;
  }
  const stamp = deriveStamp(repoRoot, version, env);
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'phw-install-'));
  /** @type {Ctx} */
  const ctx = /** @type {Ctx} */ (/** @type {unknown} */ ({
    env, io, home, ...a, scriptDir, repoRoot, dataDir: paths.dataDir, stamp, work, status: 0, paths,
    cmd: env.PHW_CMD || './phw', mergeRefused: false,
    processRefused: false,
    remote: remote(env),
  }));
  try {
    const code = prepareTargets(ctx, src, floorSrc, clipConfSrc);
    if (code !== null) {
      cleanup(ctx);
      return code;
    }
  } catch (e) {
    cleanup(ctx);
    throw e;
  }
  return ctx;
}

/**
 * What the user layer denies: no copy of the list while the admin layer carries the whole of it, since a second copy
 * only adds rules to read; else the whole list. The two rules that stand in for the bypass switch are here whenever
 * the admin layer does not carry both the list and that switch.
 * @param {Ctx} ctx @param {string[]} floor @param {string[]} extra
 */
export function userFloor(ctx, floor, extra) {
  const admin = adminFile(ctx.managedRoot || '/', process.platform);
  if (!claudeComplete(admin, floor.join('\n'))) return [...floor, ...extra];
  return bypassOff(admin) ? [] : [...extra];
}

/** The fixed words each Bash rule starts with, which no allow entry may cover or fall under. @param {string[]} floor */
export function floorWords(floor) {
  return [...new Set(floor.filter((r) => r.startsWith('Bash(')).map((r) => r.slice(5, -1).split('*')[0].trim()))].filter(Boolean);
}

/** How a developer compiles their profile. */
const RENDER_PROFILE = 'in that folder, run `node "' + path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'profile.js') + '" render --source profile.json --output .`';

/** What the user brief says in place of the baseline. @param {string} managed */
const profileOnly = (managed) => '# phw profile brief\n\nThe baseline is in the managed layer, `' + managed
  + '`.\nEvery session loads it first. This file carries only what is the owner\'s own.\n\n';

/**
 * The brief, the floor, the allow-list parse, the clipboard settings and the paste filter's command.
 * @param {Ctx} ctx @param {string} src @param {string} floorSrc @param {string} clipConfSrc
 * @returns {number | null} the exit code it stopped with, or null
 */
function prepareTargets(ctx, src, floorSrc, clipConfSrc) {
  const { env, overlay } = ctx;
  const hasOverlayFile = (/** @type {string} */ f) => Boolean(overlay) && isFile(overlay + '/' + f);
  // The brief: the baseline, then the overlay's fragment when there is one. The baseline stays out while the admin
  // layer carries this same text, where no process running as the owner can change it and every session loads it.
  const baseline = fs.readFileSync(src);
  const managed = adminTargets(ctx.managedRoot).brief;
  const inAdmin = process.platform !== 'win32' && carriesBaseline(managed, baseline.toString('utf8'));
  ctx.brief = Buffer.concat([inAdmin ? Buffer.from(profileOnly(managed)) : baseline,
    ...(hasOverlayFile('AGENTS.md') ? [fs.readFileSync(overlay + '/AGENTS.md')] : [])]);
  ctx.briefSha = sha256(ctx.brief);
  if (ctx.mode !== 'uninstall' && !hasThirdPartyRules(ctx.brief.toString('utf8'))) say(ctx, NO_THIRD_PARTY);
  // Those rules have no user-layer copy: a machine without the admin layer does not get them.
  if (ctx.mode !== 'uninstall' && ctx.hooksMode !== 'managed' && hasOverlayFile(PROFILE_AUTO_MODE)) {
    say(ctx, PROFILE_NOTE + PROFILE_AUTO_MODE + ' is not installed here: only the system-wide protections carry it');
  }
  ctx.briefFrom = [inAdmin ? 'the baseline in the admin layer' : 'global/AGENTS.md', ...(hasOverlayFile('AGENTS.md') ? ['overlay'] : [])].join(' + ');
  // The deny list: the whole of it for whoever compares or validates against it, and what this layer carries.
  let source;
  let floor;
  try {
    source = permissionsSource(ctx.repoRoot);
    floor = denyRules(source);
  } catch (e) {
    ctx.io.err(floorSrc + ': ' + (e instanceof Error ? e.message : String(e)) + '\n');
    return 2;
  }
  ctx.floorClaude = path.join(ctx.work, 'floor.claude');
  ctx.floorUser = path.join(ctx.work, 'floor.user');
  ctx.floorWords = path.join(ctx.work, 'floor.words');
  const lines = (/** @type {string[]} */ l) => l.map((x) => x + '\n').join('');
  fs.writeFileSync(ctx.floorClaude, lines(floor));
  fs.writeFileSync(ctx.floorUser, lines(userFloor(ctx, floor, source.denyWithoutAdminLayer)));
  fs.writeFileSync(ctx.floorWords, lines(floorWords(floor)));
  if (hasOverlayFile('deny-floor.conf') && ctx.mode !== 'uninstall') {
    say(ctx, 'NOTE    ' + overlay + '/deny-floor.conf is no longer read; put your own rules in permissions.deny of ' + ctx.paths.settings + ', where install keeps them');
  }

  // The allow list (Issue #83, ADR-0031): parsed and checked against the floor before anything is written,
  // by src/render/allow-list.js (#490). An absolute PHW_NODE that is not an executable file is refused, never
  // replaced by another node; the node must answer as node (PR #519 lens A1). Without one the list is neither
  // checked nor rendered, and the settings merge, the floor report and the start-up block are not run either.
  const allow = nodeLookup(env);
  ctx.allowNode = allow.node;
  ctx.allowWhy = '';
  if (allow.refused) ctx.allowWhy = 'REFUSE  the allow list: PHW_NODE (' + env.PHW_NODE + ') is not an executable file; nothing written';
  else if (!allow.node) ctx.allowWhy = 'SKIP    the allow list: node (26 or later) is required';
  else if (!answersAsNode(allow.node, env)) ctx.allowWhy = 'REFUSE  the allow list: ' + allow.node + ' did not run as node; nothing written';
  if (!ctx.allowWhy) ctx.settingsWhy = '';
  else if (allow.refused) ctx.settingsWhy = 'PHW_NODE (' + env.PHW_NODE + ') is not an executable file';
  else if (ctx.allowWhy.includes('did not run as node')) ctx.settingsWhy = allow.node + ' did not run as node';
  else ctx.settingsWhy = 'node (26 or later) is required';
  if (!ctx.allowWhy) {
    const code = runNode(ctx, /** @type {string} */ (ctx.allowNode), [ctx.scriptDir + '/../src/render/allow-list.js', '--phase=parse',
      '--source=' + ctx.scriptDir + '/allow-list.conf', '--overlay=' + overlay, '--floor-words=' + ctx.floorWords]);
    if (code !== 0) return 2;
  }

  // The clipboard guard's settings: generic defaults, then the overlay's (last value of a key wins).
  ctx.clipConf = Buffer.concat([fs.readFileSync(clipConfSrc), ...(hasOverlayFile('clipboard.conf') ? [fs.readFileSync(overlay + '/clipboard.conf')] : [])]);

  // The prompt hook's node (#487, #488): PHW_NODE (an absolute path), else the first
  // node on PATH. PHW_NODE is process.execPath, the resolved, versioned path, so node on PATH is rendered when
  // it is the same file (ADR-0017, PR #516 lens A1). An absolute PHW_NODE that is not an executable file is
  // refused, never replaced by another node.
  const given = env.PHW_NODE || '';
  const pathNode = onPath('node', env) || '';
  ctx.wrapRefused = false;
  if (given.startsWith('/')) {
    if (!executableFile(given)) {
      ctx.wrapRefused = true;
      ctx.wrapNode = '';
    } else {
      ctx.wrapNode = given;
      if (pathNode.startsWith('/')) {
        // The same file: node itself compares the two resolved paths.
        const r = runAbsolute(given, ['-e', 'const f = require("node:fs"); process.exit(f.realpathSync(process.argv[1]) === f.realpathSync(process.argv[2]) ? 0 : 1)',
          pathNode, given], { env });
        if (r.code === 0 && !r.error) ctx.wrapNode = pathNode;
      }
    }
  } else ctx.wrapNode = pathNode;
  const p = ctx.paths;
  ctx.pasteOk = true;
  // Windows outside WSL (#606, ADR-0055): under Git Bash this runs on a Windows node, whose paths the hooks'
  // /bin/sh command lines cannot name, so the fixed-pattern check's hooks are not registered there; a
  // declared gap, as on the native Windows path before it, and no failure (WINDOWS_HOOKS_NOTE).
  if (process.platform === 'win32') {
    ctx.pasteOk = false;
    // The NOTE is about what install writes; uninstall writes nothing, so it is not said there (lens on PR #650).
    if (ctx.mode !== 'uninstall') say(ctx, WINDOWS_HOOKS_NOTE);
    return null;
  }
  // A single quote too: the hook command is a /bin/sh -c '...' (#488).
  if (/["\\$`']/.test(p.clipDest + p.clipConfDest + p.patternDir + ctx.wrapNode)) {
    ctx.pasteOk = false;
    warn(ctx, 'REFUSE  paste filter: the data directory, node or package path holds a quote (single or double), backslash, dollar sign or backtick');
  } else if (!ctx.wrapNode.startsWith('/')) {
    ctx.pasteOk = false;
    if (ctx.wrapRefused) warn(ctx, 'REFUSE  paste filter: PHW_NODE (' + given + ') is not an executable file; the hook is not registered');
    else warn(ctx, 'REFUSE  paste filter: node (26 or later) not found; the hook is not registered');
  }
  if (ctx.pasteOk && !executableFile('/usr/bin/env')) {
    ctx.pasteOk = false;
    warn(ctx, 'REFUSE  paste filter: /usr/bin/env not found; the hook is not registered');
  }
  return null;
}

/** @param {Ctx} ctx */
function cleanup(ctx) {
  fs.rmSync(ctx.work, { recursive: true, force: true });
}

// ------------------------------------------------------------------------------------------- the managed files

/**
 * One managed file's bytes.
 * @param {Ctx} ctx @param {string} kind plain|clipconf|patpkg|patfile:F
 * @returns {Buffer}
 */
export function render(ctx, kind) {
  const { stamp } = ctx;
  if (kind === 'plain') {
    const head = '<!-- ' + MARKER_ID + '; source: ' + ctx.briefFrom + '; profile: ' + encodeProfile(ctx.profile) + '; ' + stamp + '; sha256: ' + ctx.briefSha + '; do not edit, re-run the installer -->\n\n';
    return Buffer.concat([Buffer.from(head, 'utf8'), ctx.brief]);
  }
  if (kind === 'clipconf') {
    return Buffer.concat([Buffer.from('# ' + MARKER_ID + '; source: global/clipboard.conf + overlay; profile: ' + encodeProfile(ctx.profile) + '; ' + stamp + '; do not edit, re-run the installer\n', 'utf8'), ctx.clipConf]);
  }
  if (kind === 'patpkg') {
    // The module type for the script's import; the marker in a key of ours (JSON has no comment).
    return Buffer.from('{"type": "module", "' + NAME + '": "' + MARKER_ID + '; source: src/hooks/pattern-check.js (#588); ' + stamp
      + '; do not edit, re-run the installer"}\n', 'utf8');
  }
  if (kind.startsWith('patfile:')) {
    const rel = kind.slice('patfile:'.length);
    return Buffer.concat([Buffer.from('// ' + MARKER_ID + '; source: ' + rel + '; ' + stamp + '; do not edit, re-run the installer\n', 'utf8'),
      fs.readFileSync(ctx.repoRoot + '/' + rel)]);
  }
  throw new Error('unknown kind ' + kind);
}

/**
 * The backup of a file install replaces, owner-only from its first byte (src/lib/private-copy.js).
 * @param {Ctx} ctx @param {string} src @param {string} dst
 */
function backup(ctx, src, dst) {
  // An earlier backup is replaced: its removal is a write of its own in the journal (#550).
  if (exists(dst) || isLink(dst)) journaled('remove', dst, () => rmF(dst), { env: ctx.env });
  else rmF(dst);
  if (exists(dst) || isLink(dst)) {
    warn(ctx, 'REFUSE  ' + dst + ': something is still there after the unlink; no backup written');
    return false;
  }
  try {
    privateCopy(src, dst);
  } catch {
    warn(ctx, 'REFUSE  ' + dst + ': the backup could not be created exclusively; no backup written');
    return false;
  }
  if (!isFile(dst) || isLink(dst)) {
    warn(ctx, 'REFUSE  ' + dst + ': not a regular file after the copy');
    return false;
  }
  return true;
}

/**
 * One managed target in the run's mode: OK, STAMP, DRIFT, MISSING, WOULD WRITE, WROTE or RESTAMPED; an
 * unmanaged file in the way is refused (exit 3) and sets processRefused.
 * @param {Ctx} ctx @param {string} kind @param {string} dest @param {boolean} [keepBackup] install keeps the
 *   file it replaces as <dest>.pmhwc-backup, 0600
 */
export function processTarget(ctx, kind, dest, keepBackup = false) {
  ctx.processRefused = false;
  const data = render(ctx, kind);
  if (exists(dest) && !isManaged(dest)) {
    warn(ctx, 'REFUSE  ' + dest + ': exists and is NOT managed by this project; move it aside or merge it by hand');
    ctx.processRefused = true;
    raise(ctx, 3);
    return;
  }
  let restamp = false;
  if (exists(dest) && same(data, dest)) {
    if (stampOf(dest) === ctx.stamp) {
      say(ctx, 'OK      ' + dest + ' (' + ctx.stamp + ')');
      return;
    }
    restamp = true;
  }
  if (ctx.mode === 'check') {
    if (restamp) say(ctx, 'STAMP   ' + dest + ': content matches, but it carries (' + stampOf(dest) + ') and the source is (' + ctx.stamp + ')');
    else if (exists(dest)) say(ctx, 'DRIFT   ' + dest + ' (' + stampOf(dest) + ')');
    else say(ctx, 'MISSING ' + dest);
    raise(ctx, 1);
  } else if (ctx.mode === 'dry-run') {
    say(ctx, 'WOULD WRITE ' + dest + ' (' + data.length + ' bytes):');
    say(ctx, '----- begin ' + dest);
    ctx.io.out(data);
    say(ctx, '----- end ' + dest);
  } else if (ctx.mode === 'install') {
    try {
      fs.mkdirSync(path.dirname(dest), { recursive: true });
    } catch (e) {
      warn(ctx, 'mkdir: ' + path.dirname(dest) + ': ' + (e instanceof Error ? e.message : String(e)));
      throw new Exit(1);
    }
    let kept = '';
    const bak = keepBackup && !restamp && isFile(dest) ? dest + '.pmhwc-backup' : ''; // a restamp changes no content
    // The backup and the write are one journaled write (#550): its intent before the backup, its digests after.
    const written = journaled(restamp ? 'restamp' : 'write', dest, () => {
      if (bak) {
        if (!backup(ctx, dest, bak)) return false;
        kept = ' (previous version kept as ' + bak + ')';
      }
      const tmp = dest + '.new.' + process.pid;
      try {
        fs.writeFileSync(tmp, data);
        fs.renameSync(tmp, dest);
      } catch (e) {
        rmF(tmp);
        warn(ctx, 'REFUSE  ' + dest + ': could not be written (' + (e instanceof Error ? e.message : String(e)) + ')');
        throw new Exit(1);
      }
      return true;
    }, { env: ctx.env, backup: bak });
    if (!written) {
      raise(ctx, 3);
      return;
    }
    say(ctx, (restamp ? 'RESTAMPED ' : 'WROTE   ') + dest + ' (' + ctx.stamp + ')' + kept);
  }
}

/**
 * A managed file this mode no longer wants: STALE (check), WOULD REMOVE (dry run), REMOVED (install);
 * one that is not ours is left alone, with a NOTE.
 * @param {Ctx} ctx @param {string} file @param {string} what
 */
export function retire(ctx, file, what) {
  if (isFile(file) && isManaged(file)) {
    if (ctx.mode === 'check') {
      say(ctx, 'STALE   ' + file + ': ' + what + '; install removes it');
      raise(ctx, 1);
    } else if (ctx.mode === 'dry-run') say(ctx, 'WOULD REMOVE ' + file + ' (' + what + ')');
    else if (ctx.mode === 'install') {
      journaled('remove', file, () => rmF(file), { env: ctx.env });
      say(ctx, 'REMOVED ' + file + ' (' + what + ')');
    }
  } else if (exists(file) || isLink(file)) say(ctx, 'NOTE    ' + file + ' exists and is NOT managed by this project; left alone');
}

/** rm -f dir/*.json: every regular name ending in .json, not starting with a dot. @param {string} dir */
function removeJson(dir) {
  let names = [];
  try {
    names = fs.readdirSync(dir);
  } catch {
    return;
  }
  for (const n of names) if (n.endsWith('.json') && !n.startsWith('.')) rmF(path.join(dir, n));
}

// ------------------------------------------------------------------------------------------- the steps

/**
 * What earlier releases installed for Codex and Kiro, for local container sessions and for the site-analytics server
 * (src/render/retired-harnesses.js, which runs retired-session.js and retired-analytics.js): install and uninstall clear it, --check
 * says in one line whether something is left. It runs first, so the owner's values are back before any other step.
 * @param {Ctx} ctx
 */
export function retiredStep(ctx) {
  const node = stepNode(ctx, 'the Codex, Kiro and container session cleanup', 'the Codex, Kiro and container session cleanup: node (26 or later) is required');
  if (node) raise(ctx, runNode(ctx, node, [ctx.scriptDir + '/../src/render/retired-harnesses.js', '--mode=' + ctx.mode]));
}

/**
 * $SHELL as install.sh saw it. Unset, /bin/sh on macOS (bash) set it to the user's login shell, and on
 * Linux (dash) left it unset; both are kept, so a run without SHELL picks the same start-up file as before.
 * @param {Env} env
 */
export function shellOf(env) {
  if (env.SHELL !== undefined) return env.SHELL;
  if (process.platform !== 'darwin') return '';
  try {
    return os.userInfo().shell || '';
  } catch {
    return '';
  }
}

/**
 * The retired paste wrapper's shell start-up block (#590; written by install from Issue #145 to #590):
 * src/render/shell-rc.js removes it in every mode, with a backup, and never adds it. Run by the node the
 * settings merge runs. Its exit code: 1 is a block still there under --check only (elsewhere node's own exit
 * for an uncaught exception, so a refusal), 3 a refused file, 4 a write that failed, which stops the run.
 * @param {Ctx} ctx
 */
export function startupStep(ctx) {
  if (ctx.remote && ctx.mode !== 'uninstall') {
    // A Claude Code cloud VM (Issue #580): no shell start-up file is read or edited there.
    say(ctx, 'SKIP    the shell start-up files: a Claude Code cloud VM (CLAUDE_CODE_REMOTE=true); none is read or changed');
    return;
  }
  if (ctx.settingsWhy) {
    say(ctx, 'REFUSE  the shell start-up block: ' + ctx.settingsWhy + '; no start-up file changed');
    raise(ctx, 2);
    return;
  }
  const rc = runNode(ctx, /** @type {string} */ (ctx.allowNode), [ctx.scriptDir + '/../src/render/shell-rc.js', '--mode=' + ctx.mode,
    '--shell-rc=' + ctx.shellRc, '--shell=' + shellOf(ctx.env), '--data-dir=' + ctx.dataDir, '--uname=' + (ctx.uname || os.type())]);
  if (rc === 0) return;
  if (ctx.mode === 'check' && rc === 1) raise(ctx, 1);
  else if (rc === 4) throw new Exit(1);
  else if (rc === 1) raise(ctx, 3);
  else raise(ctx, rc);
}

/**
 * Merge the paste filter's UserPromptSubmit entry and the deny floor into ~/.claude/settings.json:
 * src/render/settings-merge.js (#491). Without the paste filter, or under --hooks=managed (ADR-0025), its
 * entry is removed instead. Any refusal (and any exit but 0 outside --check, where 1 is drift) sets
 * mergeRefused, so the allow step writes no allow list; a backup or write that fails stops the run.
 * @param {Ctx} ctx
 */
export function mergeSettings(ctx) {
  const settings = ctx.paths.settings;
  if (ctx.settingsWhy) {
    warn(ctx, 'REFUSE  ' + settings + ': ' + ctx.settingsWhy + ' to merge the hook entry and the deny floor; left untouched');
    ctx.mergeRefused = true;
    raise(ctx, 2);
    return;
  }
  const args = [ctx.scriptDir + '/../src/render/settings-merge.js', '--phase=merge', '--mode=' + ctx.mode, '--settings=' + settings,
    '--floor-claude=' + ctx.floorUser, '--stamp=' + ctx.stamp];
  if (ctx.pasteOk && ctx.hooksMode !== 'managed') {
    // No --paste-cmd since #600: without it the merge removes a `phw hook prompt` entry an earlier install
    // left, as it removes every entry of ours it is not given. legacyPasteCmd is a step driver's switch
    // (test/helpers/install-step-driver.js), never set by prepare(): the S20 goldens of this step were
    // recorded with that entry, and the merge still places one when given --paste-cmd.
    if (ctx.legacyPasteCmd) args.push('--paste-cmd=' + ctx.legacyPasteCmd);
    // patternOff is a step driver's switch (test/helpers/install-step-driver.js), never set by prepare(): the S20
    // goldens of this step predate #588, which test/hooks/ and settings-merge.test.js hold instead.
    if (!ctx.patternOff) {
      args.push('--pattern-prompt-cmd=' + patternCmd('prompt', ctx.wrapNode, ctx.paths.patternScript, ctx.paths.clipConfDest));
      args.push('--pattern-tool-cmd=' + patternCmd('pre-tool', ctx.wrapNode, ctx.paths.patternScript, ctx.paths.clipConfDest));
    }
  }
  // ~~#589: the third-party term check, a `prompt`-type hook Claude Code runs itself~~ (struck #733, ADR-0072:
  // the model judge is retired; the merge always removes an earlier install's entry, and listed terms are
  // matched by the fixed-pattern check's prompt mode from PHW_BLOCK_TERMS, which install never writes).
  const rc = runNode(ctx, /** @type {string} */ (ctx.allowNode), args);
  if (rc === 0) return;
  if (ctx.mode === 'check' && rc === 1) raise(ctx, 1);
  else if (rc === 4) throw new Exit(1);
  else {
    ctx.mergeRefused = true;
    raise(ctx, rc);
  }
}

/**
 * Uninstall (Issue #67): every file of ours goes, wherever a hooks mode put it; a file without the marker is
 * never touched. In the settings file only our hook entries, the deny-floor rules recorded as ours and the
 * stamp key are removed (src/render/settings-merge.js --phase=uninstall).
 * @param {Ctx} ctx
 */
export function uninstallUser(ctx) {
  const p = ctx.paths;
  for (const dest of [p.claudeBrief, p.hookDest, p.hookConfDest, p.clipDest, p.clipConfDest, ...patternDests(p), p.wrapDest, p.snippetDest, p.restartDest, p.glassDest, p.glasscmdDest,
    p.clipPlist]) {
    if (isFile(dest) && isManaged(dest)) {
      rmF(dest);
      say(ctx, 'REMOVED ' + dest);
    } else if (exists(dest) || isLink(dest)) say(ctx, 'NOTE    ' + dest + ' exists and is NOT managed by this project; left alone');
  }
  const state = ctx.dataDir + '/restart-state';
  if (isDir(state) && !isLink(state)) {
    removeJson(state);
    if (rmdir(state)) say(ctx, 'REMOVED ' + state);
  }
  for (const d of ['/src/hooks', '/src/lib', '/src', '']) {
    if (rmdir(p.patternDir + d) && d === '') say(ctx, 'REMOVED ' + p.patternDir + ' (empty)');
  }
  if (isDir(ctx.dataDir + '/retired-harnesses')) {
    say(ctx, 'NOTE    ' + ctx.dataDir + '/retired-harnesses kept: 0600 copies of the files phw removed (Codex, Kiro, container sessions); delete it when you no longer need it');
  }
  for (const d of ['/method/scripts', '/method']) rmdir(ctx.dataDir + d);
  if (rmdir(ctx.dataDir)) say(ctx, 'REMOVED ' + ctx.dataDir + ' (empty)');
  if (!exists(p.settings)) {
    say(ctx, 'ABSENT  ' + p.settings);
    return;
  }
  if (ctx.settingsWhy) {
    warn(ctx, 'REFUSE  ' + p.settings + ': ' + ctx.settingsWhy + ' to remove our entries; left untouched');
    raise(ctx, 2);
    return;
  }
  const rc = runNode(ctx, /** @type {string} */ (ctx.allowNode), [ctx.scriptDir + '/../src/render/settings-merge.js', '--phase=uninstall',
    '--settings=' + p.settings, '--floor-claude=' + ctx.floorUser]);
  if (rc === 4) throw new Exit(1);
  raise(ctx, rc);
}

/**
 * A step run by the node lookup of models_step: an absolute PHW_NODE that is not an executable file is
 * refused (REFUSE, exit 2), no node is a SKIP (exit 2), else the node.
 * @param {Ctx} ctx @param {string} what @param {string} skip
 * @returns {string | null}
 */
function stepNode(ctx, what, skip) {
  const l = nodeLookup(ctx.env);
  if (l.refused) {
    say(ctx, 'REFUSE  ' + what + ': PHW_NODE (' + ctx.env.PHW_NODE + ') is not an executable file; nothing written');
    raise(ctx, 2);
    return null;
  }
  if (!l.node) {
    say(ctx, 'SKIP    ' + skip);
    raise(ctx, 2);
    return null;
  }
  return l.node;
}

/**
 * The working method (Issue #61, ADR-0032): src/render/method.js (#489), with this run's mode and stamp.
 * @param {Ctx} ctx
 */
export function methodStep(ctx) {
  const node = stepNode(ctx, 'the working method (method/)', 'the working method (method/): node (26 or later) is required to render it');
  if (!node) return;
  raise(ctx, runNode(ctx, node, [ctx.scriptDir + '/../src/render/method.js', '--mode=' + ctx.mode, '--stamp=' + ctx.stamp]));
}

/**
 * The session-start default model and reasoning effort (ADR-0007, ADR-0035), from the
 * overlay's model-defaults.json: src/render/model-defaults.js (#481).
 * @param {Ctx} ctx
 */
export function modelsStep(ctx) {
  const node = stepNode(ctx, 'the session-start model defaults', 'the session-start model defaults: node (26 or later) is required');
  if (!node) return;
  const policy = ctx.overlay && isFile(ctx.overlay + '/model-defaults.json') ? ctx.overlay + '/model-defaults.json' : 'none';
  raise(ctx, runNode(ctx, node, [ctx.scriptDir + '/../src/render/model-defaults.js', '--mode=' + ctx.mode, '--stamp=' + ctx.stamp, '--policy=' + policy]));
}

/**
 * The one MCP server phw renders (ADR-0038, #759), with the credential launcher and the removal of what earlier
 * releases rendered, then the MCP active set (Issue #219, ADR-0041): src/render/mcp.js --policy, then --active.
 * @param {Ctx} ctx
 */
export function mcpStep(ctx) {
  const node = stepNode(ctx, 'the MCP servers', 'the policy MCP servers and the MCP active set: node (26 or later) is required');
  if (!node) return;
  for (const which of ['--policy', '--active']) {
    raise(ctx, runNode(ctx, node, [ctx.scriptDir + '/../src/render/mcp.js', which, '--mode=' + ctx.mode, '--stamp=' + ctx.stamp]));
  }
}

/**
 * Chrome's remote-debugging toggle (Issue #224, ADR-0038 amendment; src/render/chrome-debugging.js, #480), in
 * this process since #596 (ADR-0057): `phw chrome-debugging` left the CLI, so it needs no node of its own
 * (until #596 it ran as a child of PHW_NODE or node on PATH, and printed a SKIP when neither was found).
 * @param {Ctx} ctx
 */
export function chromeStep(ctx) {
  raise(ctx, chromeMain(['--mode=' + ctx.mode], ctx.env, { out: (l) => say(ctx, l), err: (l) => warn(ctx, l) }));
}

/**
 * The allow-list step (ADR-0031): Claude Code permissions.allow (src/render/allow-list.js). An allow list never lands without the deny floor beside it.
 * With the gh api allows in every tier, and the hand-kept "Bash(gh api:*)" deny retired with a backup (#593, ADR-0048).
 * @param {Ctx} ctx
 */
export function allowStep(ctx) {
  if (ctx.allowWhy) {
    say(ctx, ctx.allowWhy);
    raise(ctx, 2);
    return;
  }
  if (ctx.mergeRefused && ctx.mode !== 'check') {
    warn(ctx, 'REFUSE  the allow list: the deny floor was not merged into ' + ctx.paths.settings
      + ' (see above), and an allow list never lands without it; nothing written');
    raise(ctx, 2);
    return;
  }
  raise(ctx, runNode(ctx, /** @type {string} */ (ctx.allowNode), [ctx.scriptDir + '/../src/render/allow-list.js', '--phase=step',
    '--mode=' + ctx.mode, '--stamp=' + ctx.stamp, '--source=' + ctx.scriptDir + '/allow-list.conf', '--overlay=' + ctx.overlay,
    '--retired=' + ctx.scriptDir + '/allow-retired.conf', '--floor-words=' + ctx.floorWords, '--floor-claude=' + ctx.floorClaude,
    '--managed-root=' + (ctx.managedRoot || '/'), '--settings=' + ctx.paths.settings, '--home=' + ctx.home,
    '--codex-home=' + (ctx.env.CODEX_HOME || ''), '--repo-root=' + ctx.repoRoot, '--cmd=' + ctx.cmd,
    // Where methodStep puts the method's scripts, computed by the same function.
    '--scripts-dir=' + homes({ cwd: process.cwd(), env: ctx.env, platform: process.platform, home: '' }).scripts,
    // #593 (ADR-0048): the gh api allows, and the retirement of the hand-kept "Bash(gh api:*)",
    // whenever its source is beside the others (a tree assembled from older frozen sources has none).
    ...(fs.existsSync(ctx.scriptDir + '/gh-api.conf') ? ['--gh-api=' + ctx.scriptDir + '/gh-api.conf'] : [])]));
}

/**
 * Uninstall: only the allow rules and permission mode this installer added leave settings.json. Without a node
 * while something of ours is left, nothing is uninstalled at all: the deny floor must not leave from beside
 * our allow rules (PR #519 lens B1); a failed step stops the uninstall the same way (PR #519 lens A3).
 * @param {Ctx} ctx
 */
export function allowUninstall(ctx) {
  const p = ctx.paths;
  if (ctx.allowWhy) {
    const ownKey = (() => {
      const raw = isFile(p.settings) ? readBytes(p.settings) : null;
      return raw !== null && raw.toString('latin1').includes('"' + ALLOW_OWN_KEY + '"');
    })();
    if (ownKey) {
      warn(ctx, ctx.allowWhy);
      warn(ctx, 'REFUSE  uninstall: the allow list this installer wrote cannot be removed without node, and the deny floor must not leave '
        + 'from beside it; nothing uninstalled. Re-run with node 26 or later on PATH (or PHW_NODE)');
      throw new Exit(2);
    }
    say(ctx, ctx.allowWhy);
    raise(ctx, 2);
    return;
  }
  const rc = runNode(ctx, /** @type {string} */ (ctx.allowNode), [ctx.scriptDir + '/../src/render/allow-list.js', '--phase=uninstall',
    '--settings=' + p.settings, '--home=' + ctx.home]);
  if (rc !== 0) {
    warn(ctx, 'REFUSE  uninstall: the allow-list step failed (exit ' + rc + '), and the deny floor must not leave from beside its allow rules; '
      + 'nothing else uninstalled. Fix ' + p.settings + ' (or move it aside) and re-run');
    throw new Exit(rc);
  }
}

/**
 * Which layer carries the deny floor (ADR-0016, 2026-10-05 amendment): src/render/floor-report.js (#491).
 * A report, never a status change beyond its own exit.
 * @param {Ctx} ctx
 */
export function reportFloor(ctx) {
  if (ctx.settingsWhy) {
    say(ctx, 'FLOOR   not reported: ' + ctx.settingsWhy);
    raise(ctx, 2);
    return;
  }
  raise(ctx, runNode(ctx, /** @type {string} */ (ctx.allowNode), [ctx.scriptDir + '/../src/render/floor-report.js', '--settings=' + ctx.paths.settings,
    '--floor-claude=' + ctx.floorClaude, '--managed-root=' + ctx.managedRoot, '--cmd=' + ctx.cmd]));
}

/**
 * The removed restart guard's per-session baselines (ADR-0028): opaque aggregate hashes, one JSON file each.
 * @param {Ctx} ctx
 */
function restartState(ctx) {
  const state = ctx.dataDir + '/restart-state';
  if (isLink(state)) say(ctx, 'NOTE    ' + state + ' is a symbolic link; left alone');
  else if (isDir(state)) {
    if (ctx.mode === 'check') {
      say(ctx, 'STALE   ' + state + ": the removed restart guard's baselines; install removes them");
      raise(ctx, 1);
    } else if (ctx.mode === 'dry-run') say(ctx, 'WOULD REMOVE ' + state + " (the removed restart guard's baselines)");
    else {
      removeJson(state);
      if (rmdir(state)) say(ctx, 'REMOVED ' + state + " (the removed restart guard's baselines, ADR-0028)");
      else say(ctx, 'NOTE    ' + state + ' still holds files this project did not write; left alone');
    }
  }
}

/**
 * Move f aside to a backup that never replaces an existing one (#589, QA A2): <f>.pmhwc-backup, else the
 * first free <f>.pmhwc-backup.N. The new name is made by a hard link, which fails on an existing name
 * instead of overwriting it, then f is unlinked; the backup is then set to 0600. stage names what failed:
 * 'move' (f is left where it was) or 'chmod' (f is already moved, to bak). ops is a seam for the tests.
 * @param {string} f
 * @param {{ linkSync: typeof fs.linkSync, unlinkSync: typeof fs.unlinkSync, chmodSync: typeof fs.chmodSync }} [ops]
 * @returns {{ stage: 'done' | 'move' | 'chmod', bak: string, error?: unknown }}
 */
export function moveAside(f, ops = fs) {
  let bak = f + '.pmhwc-backup';
  for (let n = 1; ; n++) {
    try {
      ops.linkSync(f, bak);
      break;
    } catch (e) {
      if (!(e instanceof Error && /** @type {NodeJS.ErrnoException} */ (e).code === 'EEXIST') || n > 999) return { stage: 'move', bak, error: e };
      bak = f + '.pmhwc-backup.' + n;
    }
  }
  try {
    ops.unlinkSync(f);
  } catch (e) {
    try {
      ops.unlinkSync(bak);
    } catch {
      // the link stays; the original is still in place too
    }
    return { stage: 'move', bak, error: e };
  }
  try {
    ops.chmodSync(bak, 0o600);
  } catch (e) {
    return { stage: 'chmod', bak, error: e };
  }
  return { stage: 'done', bak };
}

/**
 * The line for one moveAside result: [ok, text]. A move failure says the file is left where it was; a chmod
 * failure says the file was already moved, names the backup and what to do with it.
 * @param {string} f @param {{ stage: string, bak: string, error?: unknown }} r @param {string} what
 * @returns {[boolean, string]}
 */
export function asideNotice(f, r, what) {
  const why = r.error instanceof Error ? r.error.message : String(r.error);
  if (r.stage === 'move') return [false, 'REFUSE  ' + f + ': could not be moved aside (' + why + '); left as it is, nothing was backed up'];
  if (r.stage === 'chmod') {
    return [false, 'REFUSE  ' + f + ': moved aside to ' + r.bak + ', but setting its mode to 0600 failed (' + why
      + '); the backup may be readable by others: run chmod 600 on it, or delete it'];
  }
  return [true, 'REMOVED ' + f + ' (' + what + '; backup kept as ' + r.bak + ', 0600: delete it when you no longer need it)'];
}

/**
 * The term lists and their salt (#589): `phw add-term` and every reader of them are removed, and third-party
 * terms are judged by the agent (the brief) and, on Claude Code since #733, matched against the owner's own
 * PHW_BLOCK_TERMS in settings `env`, a plain list nothing hashes (ADR-0072). What an earlier install left
 * in <data dir>/local-overlay is moved aside, on install and on uninstall alike: each file becomes a 0600
 * <file>.pmhwc-backup beside it, named in the notice, and the directory goes when nothing else is in it.
 * --check names each as STALE (drift); --dry-run says what install would do. The files' content is never
 * read or printed.
 * @param {Ctx} ctx
 */
export function termListsStep(ctx) {
  const lo = ctx.dataDir + '/local-overlay';
  const what = 'a hashed term list or its salt from an earlier install, no longer read (#589; since #733 a listed term lives in PHW_BLOCK_TERMS)';
  for (const f of termLeftovers(lo)) {
    if (ctx.mode === 'check') {
      say(ctx, 'STALE   ' + f + ': ' + what + '; install moves it aside');
      raise(ctx, 1);
    } else if (ctx.mode === 'dry-run') say(ctx, 'WOULD REMOVE ' + f + ' (' + what + '; a 0600 copy would be kept as ' + f + '.pmhwc-backup)');
    else if (ctx.mode === 'install' || ctx.mode === 'uninstall') {
      const [ok, line] = asideNotice(f, journaled('move-aside', f, () => moveAside(f), { env: ctx.env, backup: (r) => r.bak }), what);
      if (ok) say(ctx, line);
      else {
        warn(ctx, line);
        raise(ctx, 4);
      }
    }
  }
  if ((ctx.mode === 'install' || ctx.mode === 'uninstall') && isDir(lo) && !isLink(lo)) rmdir(lo);
}

/** The fixed-pattern check's installed files (#588), package.json first. @param {Record<string, string>} p */
export function patternDests(p) {
  return [p.patternDir + '/package.json', ...PATTERN_FILES.map((f) => p.patternDir + '/' + f)];
}

/**
 * The fixed-pattern check (#588): its script and the core it imports, copied under the data directory (each
 * stamped). Its hook entries go into settings.json (mergeSettings); under --hooks=managed they come from the
 * admin layer, which carries its own copy.
 * @param {Ctx} ctx
 */
function patternFiles(ctx) {
  const p = ctx.paths;
  processTarget(ctx, 'patpkg', p.patternDir + '/package.json');
  for (const f of PATTERN_FILES) processTarget(ctx, 'patfile:' + f, p.patternDir + '/' + f);
}

/**
 * The fixed-pattern check's files, then the retired
 * paste wrapper's: its Python copy (#487) and its shell snippet (#590), which goes whatever the node. The
 * start-up block that sourced the snippet is startupStep's, run from run().
 * @param {Ctx} ctx
 */
function pasteFiles(ctx) {
  const p = ctx.paths;
  const snippet = "the paste wrapper's shell snippet, removed (#590: a pasted credential is caught by the hook on submit)";
  if (!ctx.pasteOk) {
    if (process.platform !== 'win32') raise(ctx, 2);
    say(ctx, 'SKIP    ' + p.patternDir + ': the fixed-pattern check cannot run here (see the ' + (process.platform === 'win32' ? 'NOTE' : 'REFUSE') + ' line above)');
    retire(ctx, p.snippetDest, snippet);
    return;
  }
  patternFiles(ctx);
  retire(ctx, p.wrapDest, 'the Python paste wrapper, replaced by phw paste-wrapper (Node, #487)');
  retire(ctx, p.snippetDest, snippet);
}

/**
 * The always-on clipboard watcher is withdrawn (ADR-0011): a LaunchAgent plist this project wrote earlier is
 * removed; launchctl is the owner's act, so its unload is printed.
 * @param {Ctx} ctx
 */
function plist(ctx) {
  const f = ctx.paths.clipPlist;
  if (!exists(f) && !isLink(f)) return;
  if (!(isFile(f) && isManaged(f))) {
    say(ctx, 'NOTE    ' + f + ' exists and is NOT managed by this project; left alone');
    return;
  }
  if (ctx.mode === 'check') {
    say(ctx, 'STALE   ' + f + ": the withdrawn clipboard watcher's LaunchAgent; install removes it");
    raise(ctx, 1);
  } else if (ctx.mode === 'dry-run') say(ctx, 'WOULD REMOVE ' + f + " (the withdrawn clipboard watcher's LaunchAgent)");
  else {
    journaled('remove', f, () => rmF(f), { env: ctx.env });
    say(ctx, 'REMOVED ' + f + " (the withdrawn clipboard watcher's LaunchAgent, ADR-0011)");
    say(ctx, 'NOTE    if the watcher is still loaded, unload it yourself (this installer never runs launchctl):');
    say(ctx, '        launchctl bootout gui/$(id -u)/' + CLIP_LABEL);
  }
}

/**
 * The run, in install.sh's order, after prepare(). Returns the exit code.
 * @param {Ctx} ctx
 */
export function run(ctx) {
  const p = ctx.paths;
  if (ctx.mode === 'uninstall') {
    allowUninstall(ctx);
    retiredStep(ctx); // the same cleanup as an install, with its judgement and its copies: the steps below touch neither harness
    modelsStep(ctx);
    mcpStep(ctx);
    chromeStep(ctx);
    startupStep(ctx); // before uninstallUser, which removes the data directory once it is empty
    termListsStep(ctx); // before uninstallUser, for the same reason (#589)
    methodStep(ctx); // before uninstallUser, for the same reason
    uninstallUser(ctx);
    say(ctx, 'NOTE    the admin layer is not touched here; ' + ctx.cmd + ' uninstall prints its sudo line');
    return ctx.status;
  }
  say(ctx, 'SOURCE  ' + ctx.stamp);
  // The mode decides what the settings must hold, so a check or dry run says which it used.
  if (ctx.mode !== 'install') say(ctx, 'HOOKS   ' + ctx.hooksMode + ' (' + ctx.hooksSource + ')');
  retiredStep(ctx);
  processTarget(ctx, 'plain', p.claudeBrief);
  retire(ctx, p.hookDest, 'the removed HITL picker guard (ADR-0013, 2026-10-05 amendment)');
  retire(ctx, p.hookConfDest, "the removed HITL picker guard's limits (ADR-0013, 2026-10-05 amendment)");
  retire(ctx, p.glassDest, 'the removed breaking-glass switch module (ADR-0028)');
  retire(ctx, p.glasscmdDest, 'the removed /breaking-glass command (ADR-0028)');
  retire(ctx, p.restartDest, 'the removed restart guard (ADR-0028)');
  restartState(ctx);
  retire(ctx, p.clipDest, 'the Python prompt hook core, replaced by phw hook prompt (Node, #488; removed by #600)');
  processTarget(ctx, 'clipconf', p.clipConfDest);
  termListsStep(ctx);
  pasteFiles(ctx);
  startupStep(ctx); // the retired paste wrapper's start-up block leaves every start-up file (#590)
  plist(ctx);
  mergeSettings(ctx);
  mcpStep(ctx);
  chromeStep(ctx);
  modelsStep(ctx);
  allowStep(ctx);
  methodStep(ctx);
  reportFloor(ctx);
  if (ctx.mode === 'install') {
    say(ctx, 'RESTART REQUIRED: open fresh Claude Code sessions before further work.');
  }
  return ctx.status;
}

/**
 * Run a prepared context's steps (or the whole run), cleaning the work directory whatever happens.
 * @param {Ctx} ctx @param {(ctx: Ctx) => number} [body]
 */
export function finish(ctx, body = run) {
  try {
    return body(ctx);
  } catch (e) {
    if (e instanceof Exit) return e.code;
    throw e;
  } finally {
    cleanup(ctx);
  }
}

/**
 * `phw install-user [flags]`: the exit code.
 * @param {string[]} argv @param {Env} env @param {Io} [io]
 */
export function main(argv, env, io = STDIO) {
  const ctx = prepare(argv, env, io);
  if (typeof ctx === 'number') return ctx;
  return finish(ctx);
}
