// The session launcher (#620, ADR-0067): starts one agent harness session, on the host or in a local container.
// It is a file mhw install places, not an mhw subcommand (the CLI native baseline document, principles 3 and
// 4: the CLI only distributes). mhw install-user copies it, with ./record.js, ./runtime.js and the container
// definition, under <data dir>/session/; run it with node:
//
//   node ~/.local/share/personal-multi-harness-workstation-configuration/session/launcher.js [options] [-- ARGS...]
//
//   --mode=host|container   this session's mode; default: the workstation's, recorded by mhw install in the
//                           local overlay, <data dir>/local-overlay/session.local.json (host when there is none)
//   --runtime=NAME          the container runtime; default: the recorded one. podman and docker are mapped;
//                           any other name is refused as unsupported
//   --harness=claude|codex|kiro   the agent harness to start (default claude); ARGS after -- go to it
//   --issue=N               the issue this session works on: the container is named mhw-session-N, and a second
//                           session on the same issue is refused while the first runs; MHW_ISSUE=N inside
//   --stop --issue=N        stop the container of that issue's session (container mode)
//   --smoke                 build the image when it is missing or stale, then run each agent harness's --version
//                           in it; exit 1 when one fails
//   --dry-run               print the runtime commands it would run; run nothing
//
// Host mode runs the agent harness found on PATH, in this directory, as a session started by hand does today.
// Container mode builds the image from the container definition when it is missing, rebuilds it with --no-cache
// when it is more than seven days old (the base digest and the agent harness versions are pinned in the definition
// and move only through a reviewed pull request; the rebuild re-runs apt-get against them), then runs the session in a
// fresh container that is removed when it ends.
// NOT YET IN CONTAINER MODE (later slices of #79): the firewall layers inside the container (section 4.4 of the
// runtime requirements document), the login volumes and the fresh clone (4.3). A container session today runs
// with no deny floor, no brief and no managed settings, and asks each agent harness to log in again; the
// launcher says so before it starts one.
// Exit codes: the session's own, else 0 ok · 1 a runtime step failed · 2 usage, record or runtime refused.
// node: modules only; it imports only the two files installed beside it.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readRecord, recordDir, DEFAULT, MODES } from './record.js';
import { adapterFor, UnsupportedRuntime, parseCreated, onPath, SHARED } from './runtime.js';

export const HERE = path.dirname(fileURLToPath(import.meta.url));
export const IMAGE = 'localhost/mhw-session:latest';
export const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
/** @type {Readonly<Record<string, string>>} */
export const HARNESSES = Object.freeze({ claude: 'claude', codex: 'codex', kiro: 'kiro-cli' });
export const NO_FIREWALL = 'WARN    container mode does not carry the firewall layers yet (#79, Runtime 2/5): no deny floor, '
  + 'no global brief and no managed settings run inside the container, and each agent harness logs in again. '
  + 'Use host mode for real work until then.';

/** @typedef {Record<string, string | undefined>} Env */
/** @typedef {{ out: (s: string) => void, err: (s: string) => void }} Io */
/** @typedef {(bin: string, args: string[], o: { capture: boolean }) => { code: number, out: string }} Exec */
/**
 * @typedef {{ mode?: string, runtime?: string, harness: string, issue?: string, stop: boolean, smoke: boolean,
 *   dryRun: boolean, help: boolean, rest: string[] }} Args
 */

/**
 * @param {string[]} argv
 * @returns {Args | { err: string }}
 */
export function parseArgs(argv) {
  /** @type {Args} */
  const a = { harness: 'claude', stop: false, smoke: false, dryRun: false, help: false, rest: [] };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--') {
      a.rest = argv.slice(i + 1);
      break;
    }
    const [key, value] = arg.startsWith('--') && arg.includes('=') ? [arg.slice(0, arg.indexOf('=')), arg.slice(arg.indexOf('=') + 1)] : [arg, undefined];
    if (key === '--mode' && value !== undefined) {
      if (!MODES.includes(value)) return { err: '--mode takes host or container' };
      a.mode = value;
    } else if (key === '--runtime' && value) a.runtime = value;
    else if (key === '--harness' && value !== undefined) {
      if (!Object.hasOwn(HARNESSES, value)) return { err: '--harness takes claude, codex or kiro' };
      a.harness = value;
    } else if (key === '--issue' && value !== undefined) {
      if (!/^[1-9][0-9]{0,8}$/.test(value)) return { err: '--issue takes an issue number' };
      a.issue = value;
    } else if (arg === '--stop') a.stop = true;
    else if (arg === '--smoke') a.smoke = true;
    else if (arg === '--dry-run') a.dryRun = true;
    else if (arg === '-h' || arg === '--help') a.help = true;
    else return { err: 'unknown argument: ' + arg };
  }
  if (a.stop && !a.issue) return { err: '--stop needs --issue=N' };
  return a;
}

/** The container definition: beside this file when installed, else the checkout's. @param {string} here */
export function containerfileOf(here) {
  const beside = path.join(here, 'Containerfile');
  return fs.existsSync(beside) ? beside : path.resolve(here, '..', '..', 'global', 'container', 'Containerfile');
}

/** @type {Exec} */
const realExec = (bin, args, o) => {
  const r = spawnSync(bin, args, { stdio: o.capture ? ['ignore', 'pipe', 'pipe'] : 'inherit', encoding: 'utf8' });
  if (r.error) return { code: 127, out: '' };
  return { code: r.status ?? 1, out: o.capture ? String(r.stdout || '') : '' };
};

/**
 * @param {string[]} argv @param {Env} env
 * @param {{ exec?: Exec, now?: () => number, platform?: string, io?: Io, here?: string, tty?: boolean }} [d] tests only
 * @returns {number}
 */
export function main(argv, env, d = {}) {
  const io = d.io || { out: (s) => process.stdout.write(s), err: (s) => process.stderr.write(s) };
  const here = d.here || HERE;
  const a = parseArgs(argv);
  if ('err' in a) {
    io.err('mhw session: ' + a.err + '\n');
    return 2;
  }
  if (a.help) {
    const text = fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n');
    const from = text.findIndex((l) => l.startsWith('// The session launcher'));
    io.out(text.slice(from, text.findIndex((l) => l.startsWith('// Exit codes')) + 1).map((l) => l.replace(/^\/\/ ?/, '')).join('\n') + '\n');
    return 0;
  }
  const read = readRecord(recordDir(env));
  if ('error' in read) {
    io.err('mhw session: ' + read.error + '; run `mhw install` to record the session mode again\n');
    return 2;
  }
  const record = 'record' in read ? read.record : DEFAULT;
  const mode = a.smoke || a.stop ? 'container' : (a.mode || record.session_mode);
  const exec = d.exec || realExec;
  const command = HARNESSES[a.harness];
  if (mode === 'host') {
    const bin = onPath(command, env);
    if (!bin) {
      io.err('mhw session: ' + command + ' is not on PATH\n');
      return 2;
    }
    if (a.dryRun) {
      io.out('WOULD RUN ' + [bin, ...a.rest].join(' ') + '\n');
      return 0;
    }
    return exec(bin, a.rest, { capture: false }).code;
  }
  const name = a.runtime || record.container_runtime;
  if (name === 'none') {
    io.err('mhw session: no container runtime is recorded; run `mhw install` to choose one, or pass --runtime=NAME\n');
    return 2;
  }
  let adapter;
  try {
    adapter = adapterFor(name);
  } catch (e) {
    if (!(e instanceof UnsupportedRuntime)) throw e;
    io.err('mhw session: ' + e.message + '\n');
    return 2;
  }
  const bin = onPath(adapter.name, env);
  if (!bin) {
    io.err('mhw session: ' + adapter.name + ' is not on PATH\n');
    return 2;
  }
  /** One runtime command from the shared subset. @param {string[]} args @param {boolean} capture */
  const rt = (args, capture) => {
    if (!SHARED.includes(args[0]) && args !== adapter.vmCheck) throw new Error('not in the shared subset: ' + args[0]);
    if (a.dryRun && !capture) {
      io.out('WOULD RUN ' + [bin, ...args].join(' ') + '\n');
      return { code: 0, out: '' };
    }
    return exec(bin, args, { capture });
  };
  if ((d.platform || process.platform) === 'darwin' && adapter.vmCheck) {
    const vm = rt(adapter.vmCheck, true);
    if (!adapter.vmReady(vm.code, vm.out)) {
      io.err('mhw session: the ' + adapter.name + ' virtual machine is not running; ' + adapter.vmHint + '\n');
      return 1;
    }
  }
  const container = 'mhw-session-' + (a.issue || 'adhoc-' + process.pid);
  if (a.stop) {
    const r = rt(['stop', container], false);
    return r.code ? 1 : 0;
  }
  const built = ensureImage(rt, here, (d.now || Date.now)(), io);
  if (built !== 0) return built;
  if (a.smoke) return smoke(rt, io);
  if (a.issue) {
    const ps = rt(['ps', '--filter', 'name=^' + container + '$', '--format', '{{.Names}}'], true);
    if (ps.code !== 0) {
      io.err('mhw session: ' + adapter.name + ' ps exited ' + ps.code + '\n');
      return 1;
    }
    if (ps.out.split('\n').some((l) => l.trim() === container)) {
      io.err('mhw session: a session on issue ' + a.issue + ' is already running (' + container + ')\n');
      return 1;
    }
  }
  io.err(NO_FIREWALL + '\n');
  const tty = d.tty ?? Boolean(process.stdin.isTTY && process.stdout.isTTY);
  const args = ['run', '--rm', '-i', ...(tty ? ['-t'] : []), '--name', container, ...(a.issue ? ['-e', 'MHW_ISSUE=' + a.issue] : []),
    IMAGE, command, ...a.rest];
  return rt(args, false).code;
}

/**
 * Build the image when it is missing, rebuild it with --no-cache when it is more than seven days old (or its
 * age cannot be read), else keep it. 0, or 1 when a build failed.
 * @param {(args: string[], capture: boolean) => { code: number, out: string }} rt @param {string} here
 * @param {number} now @param {Io} io
 */
export function ensureImage(rt, here, now, io) {
  const inspect = rt(['image', 'inspect', '--format', '{{.Created}}', IMAGE], true);
  /** @type {string[]} */
  let extra = [];
  if (inspect.code !== 0) io.out('BUILD   ' + IMAGE + ': not built yet\n');
  else {
    const created = parseCreated(inspect.out);
    if (created !== null && now - created <= MAX_AGE_MS) {
      io.out('OK      ' + IMAGE + ': built ' + new Date(created).toISOString() + ', less than seven days ago\n');
      return 0;
    }
    io.out('REBUILD ' + IMAGE + ': ' + (created === null ? 'its creation time was not read' : 'more than seven days old (built '
      + new Date(created).toISOString() + ')') + '; --no-cache re-runs every step against the pinned base and harness versions\n');
    extra = ['--no-cache'];
  }
  const file = containerfileOf(here);
  const r = rt(['build', ...extra, '-f', file, '-t', IMAGE, path.dirname(file)], false);
  if (r.code !== 0) {
    io.err('mhw session: the image build exited ' + r.code + '\n');
    return 1;
  }
  return 0;
}

/**
 * The smoke test: each agent harness's --version in the image, headless. 0 when all three exit 0, else 1.
 * @param {(args: string[], capture: boolean) => { code: number, out: string }} rt @param {Io} io
 */
export function smoke(rt, io) {
  let failed = 0;
  for (const command of Object.values(HARNESSES)) {
    const r = rt(['run', '--rm', IMAGE, command, '--version'], true);
    io.out((r.code === 0 ? 'OK      ' : 'FAIL    ') + command + ' --version: ' + (r.out.trim() || '(no output)') + ' (exit ' + r.code + ')\n');
    if (r.code !== 0) failed++;
  }
  return failed ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2), process.env);
}
