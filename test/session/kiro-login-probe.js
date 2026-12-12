// The Kiro CLI headless login probe (#623; the runtime requirements document, section 4.2 and section 8, item 2).
// The owner runs it in his own terminal, from the repository root, with Podman; it needs his Kiro account, so no
// test and no agent runs the login. It measures two things the launcher's Kiro CLI container state is set from:
//   1. the login: Kiro CLI's OAuth device flow (`kiro-cli login --use-device-flow`), run interactively in a first
//      container built from this checkout's container definition, with no browser in it; he opens the URL it shows
//      on the host and enters the code;
//   2. the survival: a second, fresh container on the same volume runs `kiro-cli whoami` and a one-line
//      `kiro-cli chat --no-interactive`, with no terminal and no input, so a login that is asked again fails.
// Before the login, a control runs `kiro-cli whoami` on the empty volume and must fail: a survival check that
// cannot fail measures nothing. The volume is mhw-kiro-probe, a throwaway, mounted where the launcher mounts the Kiro
// login volume (LOGIN_TARGETS.kiro), with the launcher's Podman user mapping; the owner's mhw-login-kiro is untouched.
//
//   node test/session/kiro-login-probe.js                      run it (a terminal, Podman, his Kiro account)
//   node test/session/kiro-login-probe.js -- --license free    the same, with extra `kiro-cli login` arguments
//   node test/session/kiro-login-probe.js --stop-before-login  build, version, volume and control only; no login
//   node test/session/kiro-login-probe.js --dry-run            print every command; run none
//   node test/session/kiro-login-probe.js --cleanup            remove the probe volume and the probe image
//
// What it prints: the commit, the Kiro CLI version, each command and PASS or FAIL with its exit code, then a RESULT
// line naming the state to record (supported or refused). The survival commands' output is discarded, never shown:
// `whoami` prints the account. The login's own output is shown live, because the device code and URL must reach the
// owner, through a mask that replaces an e-mail address, an AWS account number, an ARN, an Identity Center
// directory id and the host of an Identity Center start URL; the value given to --identity-provider is masked in
// the printed command. The mask is a pattern list, not a guarantee: read the output before pasting it anywhere.
// Exit codes: 0 both measurements passed (supported) · 1 one failed (refused) · 2 usage, or the probe could not
// measure (no terminal, no Podman, the volume already there, a failed build or control).
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { LOGIN_TARGETS } from '../../src/session/launcher.js';
import { ADAPTERS, onPath } from '../../src/session/runtime.js';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const VOLUME = 'mhw-kiro-probe';
export const PROBE_IMAGE = 'localhost/mhw-kiro-probe:latest';
export const CONTAINERFILE = path.join(ROOT, 'global', 'container', 'Containerfile');
const USER = ADAPTERS.podman.mountUserArgs;
const MOUNT = ['-v', VOLUME + ':' + LOGIN_TARGETS.kiro];
export const CHAT_PROMPT = 'Reply with the single word OK.';

/** @typedef {'capture' | 'quiet' | 'login'} How */
/** @typedef {(bin: string, args: string[], how: How) => Promise<{ code: number, out: string }>} Run */
/** @typedef {{ out: (s: string) => void, err: (s: string) => void }} Io */

/** Every step's runtime arguments. @param {string[]} loginArgs */
export function plan(loginArgs) {
  return {
    build: ['build', '-f', CONTAINERFILE, '-t', PROBE_IMAGE, path.dirname(CONTAINERFILE)],
    version: ['run', '--rm', PROBE_IMAGE, 'kiro-cli', '--version'],
    exists: ['volume', 'exists', VOLUME],
    create: ['volume', 'create', VOLUME],
    control: ['run', '--rm', ...USER, ...MOUNT, PROBE_IMAGE, 'kiro-cli', 'whoami'],
    login: ['run', '--rm', '-i', '-t', ...USER, ...MOUNT, PROBE_IMAGE, 'kiro-cli', 'login', '--use-device-flow', ...loginArgs],
    whoami: ['run', '--rm', ...USER, ...MOUNT, PROBE_IMAGE, 'kiro-cli', 'whoami'],
    chat: ['run', '--rm', '-w', '/tmp', ...USER, ...MOUNT, PROBE_IMAGE, 'kiro-cli', 'chat', '--no-interactive', '--trust-tools=',
      '--trust-workspace', CHAT_PROMPT],
    removeVolume: ['volume', 'rm', VOLUME],
    removeImage: ['image', 'rm', PROBE_IMAGE],
  };
}

/**
 * A command as printed: the value of --identity-provider, and any URL, masked; a path in this checkout relative to
 * its root, so the owner's home directory is not in the record.
 * @param {string} bin @param {string[]} args
 */
export function shown(bin, args) {
  /** @param {string} a @param {number} i */
  const one = (a, i) => {
    if (args[i - 1] === '--identity-provider' || a.includes('://')) return '<masked>';
    if (a.startsWith('--identity-provider=')) return '--identity-provider=<masked>';
    if (a === ROOT || a.startsWith(ROOT + path.sep)) return '.' + a.slice(ROOT.length);
    return a;
  };
  /** @param {string} a */
  const quoted = (a) => (/[\s']/.test(a) || a === '' ? "'" + a + "'" : a);
  return [path.basename(bin), ...args.map((a, i) => one(a, i))].map(quoted).join(' ');
}

/** An e-mail address: a local part, @, and a domain holding a dot followed by two letters or more. */
const EMAIL = /(?<![\w.%+-])[\w.%+-]+@[A-Za-z\d.-]+/g;
const EMAIL_DOMAIN = /\.[A-Za-z]{2,}$/;

/**
 * One e-mail candidate, masked when its domain qualifies. A trailing `.` or `-` (a sentence end, a dash after the
 * address) is split off before the domain test and kept after the mask; a plain loop, so nothing backtracks.
 * @param {string} m
 */
function maskEmail(m) {
  let end = m.length;
  while (end > 0 && (m[end - 1] === '.' || m[end - 1] === '-')) end -= 1;
  const core = m.slice(0, end);
  return EMAIL_DOMAIN.test(core.slice(core.indexOf('@'))) ? '<masked-email>' + m.slice(end) : m;
}

/**
 * Mask what could identify an account in Kiro CLI's login output. The device-flow URL and code stay readable: the
 * AWS Builder ID host (view.awsapps.com) is kept, any other awsapps.com host is masked.
 * @param {string} text
 */
export function mask(text) {
  return text
    .replace(EMAIL, (m) => maskEmail(m))
    .replace(/arn:aws[a-z-]*:[^\s"'<>]*/g, '<masked-arn>')
    .replace(/(?<!\d)\d{12}(?!\d)/g, '<masked-account>')
    .replace(/\bd-[\da-f]{10}\b/gi, '<masked-directory>')
    .replace(/\b([a-z\d-]+)\.awsapps\.com/gi, (m, host) => (host.toLowerCase() === 'view' ? m : '<masked>.awsapps.com'));
}

/**
 * A streaming mask: what follows the last whitespace in a chunk is held back until more arrives (so a value split
 * across two chunks is masked whole), or flushed after a short pause (so a prompt with no newline still shows).
 * @param {(s: string) => void} write @param {number} [pauseMs]
 */
export function maskStream(write, pauseMs = 150) {
  let held = '';
  /** @type {NodeJS.Timeout | null} */
  let timer = null;
  const flush = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    if (held) write(mask(held));
    held = '';
  };
  return {
    /** @param {string} chunk */
    push(chunk) {
      held += chunk;
      const cut = Math.max(held.lastIndexOf(' '), held.lastIndexOf('\n'), held.lastIndexOf('\r'), held.lastIndexOf('\t'));
      if (cut >= 0) {
        write(mask(held.slice(0, cut + 1)));
        held = held.slice(cut + 1);
      }
      if (timer) clearTimeout(timer);
      timer = held ? setTimeout(flush, pauseMs) : null;
    },
    end: flush,
  };
}

/** @type {Run} */
const realRun = (bin, args, how) => {
  if (how !== 'login') {
    const r = spawnSync(bin, args, { stdio: ['ignore', how === 'capture' ? 'pipe' : 'ignore', how === 'capture' ? 'pipe' : 'ignore'],
      encoding: 'utf8', timeout: args[0] === 'build' ? 3600000 : 300000 });
    return Promise.resolve({ code: r.error ? 127 : r.status ?? 1, out: how === 'capture' ? String(r.stdout || '') : '' });
  }
  return new Promise((resolve) => {
    const child = spawn(bin, args, { stdio: ['inherit', 'pipe', 'pipe'] });
    const out = maskStream((s) => process.stdout.write(s));
    const err = maskStream((s) => process.stderr.write(s));
    child.stdout.setEncoding('utf8').on('data', (c) => out.push(c));
    child.stderr.setEncoding('utf8').on('data', (c) => err.push(c));
    child.on('error', () => resolve({ code: 127, out: '' }));
    child.on('close', (code) => {
      out.end();
      err.end();
      resolve({ code: code ?? 1, out: '' });
    });
  });
};

/** The commit this checkout is at, or 'not read'. */
const realCommit = () => {
  const git = onPath('git', process.env);
  const r = git ? spawnSync(git, ['-C', ROOT, 'rev-parse', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }) : null;
  return r?.status === 0 ? String(r.stdout).trim() : 'not read';
};

/**
 * @param {string[]} argv @param {Record<string, string | undefined>} env
 * @param {{ run?: Run, io?: Io, tty?: boolean, platform?: string, commit?: () => string }} [d] tests only
 * @returns {Promise<number>}
 */
export async function main(argv, env, d = {}) {
  const io = d.io || { out: (s) => process.stdout.write(s), err: (s) => process.stderr.write(s) };
  const sep = argv.indexOf('--');
  const opts = sep < 0 ? argv : argv.slice(0, sep);
  const loginArgs = sep < 0 ? [] : argv.slice(sep + 1);
  const known = new Set(['--dry-run', '--stop-before-login', '--cleanup', '-h', '--help']);
  const bad = opts.find((o) => !known.has(o));
  if (bad) {
    io.err('kiro-login-probe: unknown argument: ' + bad + '\n');
    return 2;
  }
  if (opts.includes('-h') || opts.includes('--help')) {
    io.out('usage: node test/session/kiro-login-probe.js [--dry-run | --stop-before-login | --cleanup] [-- KIRO-LOGIN-ARGS...]\n');
    return 0;
  }
  const p = plan(loginArgs);
  if (opts.includes('--dry-run')) {
    io.out('PROBE   Kiro CLI headless login in a container (#623), from commit ' + (d.commit || realCommit)() + ': dry run, nothing runs\n');
    for (const [label, args] of /** @type {Array<[string, string[]]>} */ ([['BUILD', p.build], ['VERSION', p.version], ['VOLUME', p.exists],
      ['VOLUME', p.create], ['CONTROL', p.control], ['LOGIN', p.login], ['SURVIVE', p.whoami], ['SURVIVE', p.chat],
      ['CLEANUP', p.removeVolume], ['CLEANUP', p.removeImage]])) io.out('WOULD   ' + label.padEnd(8) + shown('podman', args) + '\n');
    return 0;
  }
  const podman = onPath('podman', env);
  if (!podman) {
    io.err('kiro-login-probe: podman is not on PATH\n');
    return 2;
  }
  const run = d.run || realRun;
  /** @param {string} label @param {string[]} args @param {How} how */
  const step = async (label, args, how) => {
    io.out(label.padEnd(8) + shown(podman, args) + '\n');
    return run(podman, args, how);
  };
  if (opts.includes('--cleanup')) {
    const v = await step('CLEANUP', p.removeVolume, 'quiet');
    const i = await step('CLEANUP', p.removeImage, 'quiet');
    io.out((v.code === 0 ? 'OK      ' : 'FAIL    ') + 'volume ' + VOLUME + ' removed (exit ' + v.code + ')\n');
    io.out((i.code === 0 ? 'OK      ' : 'FAIL    ') + 'image ' + PROBE_IMAGE + ' removed (exit ' + i.code + ')\n');
    return v.code === 0 ? 0 : 1;
  }
  const stopEarly = opts.includes('--stop-before-login');
  if (!stopEarly && !(d.tty ?? Boolean(process.stdin.isTTY && process.stdout.isTTY))) {
    io.err('kiro-login-probe: the login is interactive; run it in a terminal (or use --stop-before-login or --dry-run)\n');
    return 2;
  }
  io.out('PROBE   Kiro CLI headless login in a container (#623), from commit ' + (d.commit || realCommit)() + '\n');
  if ((d.platform || process.platform) === 'darwin' && ADAPTERS.podman.vmCheck) {
    const vm = await run(podman, ADAPTERS.podman.vmCheck, 'capture');
    if (!ADAPTERS.podman.vmReady(vm.code, vm.out)) {
      io.err('kiro-login-probe: the Podman machine is not running; ' + ADAPTERS.podman.vmHint + '\n');
      return 2;
    }
  }
  const built = await step('BUILD', p.build, 'quiet');
  if (built.code !== 0) {
    io.out('FAIL    the image build exited ' + built.code + '; nothing was measured\n');
    return 2;
  }
  const v = await step('VERSION', p.version, 'capture');
  const version = /kiro-cli\s+\d\S*/.exec(v.out)?.[0] || '(not read)';
  io.out((v.code === 0 ? 'OK      ' : 'FAIL    ') + 'Kiro CLI version: ' + version + ' (exit ' + v.code + ')\n');
  if (v.code !== 0) return 2;
  const ex = await run(podman, p.exists, 'quiet');
  if (ex.code === 0) {
    io.out('FAIL    the volume ' + VOLUME + ' already exists: a login left by an earlier run would pass the survival check '
      + 'without this run\'s login. Run --cleanup first\n');
    return 2;
  }
  const created = await step('VOLUME', p.create, 'quiet');
  if (created.code !== 0) {
    io.out('FAIL    the volume ' + VOLUME + ' was not created (exit ' + created.code + ')\n');
    return 2;
  }
  // Not logged in, kiro-cli whoami exits 1 (measured, Kiro CLI 3.10.2). 0 means a login is already there; any other
  // code is the runtime failing, not Kiro CLI answering. Either way the survival check would measure nothing.
  const control = await step('CONTROL', p.control, 'quiet');
  if (control.code !== 1) {
    io.out('FAIL    control: kiro-cli whoami on the empty volume exited ' + control.code + ', not 1 (not logged in), so the '
      + 'survival check could not be trusted; nothing measured\n');
    return 2;
  }
  io.out('PASS    control: kiro-cli whoami on the empty volume exited 1 (not logged in, as expected)\n');
  if (stopEarly) {
    io.out('STOP    before the login (--stop-before-login). Clean up: node test/session/kiro-login-probe.js --cleanup\n');
    return 0;
  }
  io.out('LOGIN   open the URL shown below in a browser on this Mac and enter the code; output is masked\n');
  const login = await step('LOGIN', p.login, 'login');
  io.out((login.code === 0 ? 'PASS    ' : 'FAIL    ') + 'login: exit ' + login.code + '\n');
  const whoami = await step('SURVIVE', p.whoami, 'quiet');
  io.out((whoami.code === 0 ? 'PASS    ' : 'FAIL    ') + 'survival, kiro-cli whoami in a fresh container: exit ' + whoami.code + ' (output discarded)\n');
  const chat = await step('SURVIVE', p.chat, 'quiet');
  io.out((chat.code === 0 ? 'PASS    ' : 'FAIL    ') + 'survival, kiro-cli chat --no-interactive in a fresh container: exit ' + chat.code + ' (output discarded)\n');
  const ok = login.code === 0 && whoami.code === 0 && chat.code === 0;
  io.out('RESULT  ' + (ok ? 'supported' : 'refused') + ': Kiro CLI ' + version + '; set KIRO_CONTAINER in src/session/launcher.js to \''
    + (ok ? 'supported' : 'refused') + '\'\n');
  io.out('CLEANUP node test/session/kiro-login-probe.js --cleanup\n');
  return ok ? 0 : 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2), process.env);
}
