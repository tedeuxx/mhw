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
// The firewall in container mode (#621, ADR-0069; section 4.4 of the runtime requirements document): each layer
// mhw renders on the host reaches the container read-only. The managed layer is mounted where each agent harness
// reads it on Linux (/etc/claude-code, /etc/codex, /etc/kiro); on macOS its /Library sources are not visible to
// the runtime's virtual machine (measured, Podman 5.7.1), so the launcher copies the installed files to a stage
// under the owner's home, mounts that, and removes it when the session ends. Where the policy shares a directory
// with the agent harness's login (Claude Code's ~/.claude, Codex's ~/.codex), the host policy is mounted
// read-only at /opt/mhw/policy and copied into the login volume at each start; that copy is writable while the
// container runs. Kiro's user layer is mounted read-only file by file. A layer that is not placed is printed as
// a GAP line; the launcher prints the placement before it starts a session.
// NOT YET IN CONTAINER MODE (later slices of #79): the hooks (their commands name host paths), Kiro's login
// volume and the fresh clone (4.3).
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
export const COPY_COST = 'WARN    the policy copied into ~/.claude and ~/.codex is writable while the container runs: an agent inside '
  + 'can change it, or add settings, rules, hooks, agents or skills, for that container\'s life. The next start removes '
  + 'those paths from the login volume and copies the host policy again (ADR-0069); the login, the history and Claude '
  + 'Code\'s memory persist. The hooks do not run inside the container, and Kiro CLI logs in again at each start.';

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
  const fw = firewall(env, d.platform || process.platform);
  for (const l of fw.layers) io.err('FIREWALL ' + l.harness + ' ' + l.layer + ': ' + (l.how === 'ro' ? 'read-only at ' : 'copied at start to ')
    + l.target + ' (' + l.evidence + ')\n');
  for (const g of fw.gaps) io.err('GAP     ' + g + '\n');
  io.err(COPY_COST + '\n');
  const stage = stageDir(env, container);
  if (!a.dryRun) {
    const staged = stageManaged(fw, stage);
    if (staged) {
      unstage(stage);
      io.err('mhw session: the managed layer was not staged: ' + staged + '\n');
      return 1;
    }
  }
  const tty = d.tty ?? Boolean(process.stdin.isTTY && process.stdout.isTTY);
  const args = ['run', '--rm', '-i', ...(tty ? ['-t'] : []), '--name', container, ...adapter.mountUserArgs,
    ...(a.issue ? ['-e', 'MHW_ISSUE=' + a.issue] : []), ...mountArgs(fw, stage), IMAGE, ...startCommand([command, ...a.rest])];
  try {
    return rt(args, false).code;
  } finally {
    if (!a.dryRun) unstage(stage);
  }
}

// ------------------------------------------------------------------------------- the firewall (#621)

/** Where the agent harnesses run inside the image: the home of its user, node. */
export const C_HOME = '/home/node';
/** The read-only mount of the policy that is copied at start, one directory per agent harness. */
export const POLICY_IN = '/opt/mhw/policy';
/** The login volume of each agent harness whose policy and login share a directory (Runtime 3/5 builds on it). */
export const LOGIN_VOLUMES = Object.freeze({ claude: 'mhw-login-claude', codex: 'mhw-login-codex' });
const DROPIN = '50-personal-multi-harness-workstation-configuration.json';
/** The hooks are not placed: their commands name host paths and a host interpreter. */
export const HOOK_GAP = 'the hooks (the prompt hook and the fixed-pattern check): their commands name host paths, so they do not run '
  + 'inside the container';

/**
 * @typedef {{ harness: string, layer: string, host: string, target: string, how: 'ro' | 'copy', evidence: string,
 *   stage?: string }} Layer
 */

/**
 * The placement table (ADR-0069): each layer mhw renders on the host, where it lands in the container and how. A
 * layer whose host file is absent, or whose path a mount cannot carry, is a gap. It reads whether a file exists,
 * never its content. WORKSTATION_MANAGED_ROOT prefixes the managed paths, as it does for mhw status (tests).
 * @param {Env} env @param {string} platform
 * @returns {{ layers: Layer[], gaps: string[] }}
 */
export function firewall(env, platform) {
  const root = env.WORKSTATION_MANAGED_ROOT || '';
  const home = env.HOME || '';
  const codexHome = env.CODEX_HOME || path.join(home, '.codex');
  const darwin = platform === 'darwin';
  const lib = root + '/Library/Application Support';
  /** @type {Array<[string, string, string, string, 'ro' | 'copy', string]>} harness, layer, host, target, how, evidence */
  const want = [
    ['claude', 'managed layer', darwin ? lib + '/ClaudeCode/managed-settings.d/' + DROPIN : root + '/etc/claude-code/managed-settings.d/' + DROPIN,
      '/etc/claude-code/managed-settings.d/' + DROPIN, 'ro', 'documented; read in the image, measured 2026-12-12'],
    ['codex', 'managed layer', root + '/etc/codex/requirements.toml', '/etc/codex/requirements.toml', 'ro',
      'documented; read in the image, measured 2026-12-12; on macOS, 2026-10-04'],
    ['kiro', 'managed layer', darwin ? lib + '/Kiro/managed-settings.json' : root + '/etc/kiro/managed-settings.json',
      '/etc/kiro/managed-settings.json', 'ro', 'documented'],
    ['claude', 'user layer', path.join(home, '.claude', 'settings.json'), C_HOME + '/.claude/settings.json', 'copy', 'documented'],
    ['claude', 'global brief', path.join(home, '.claude', 'CLAUDE.md'), C_HOME + '/.claude/CLAUDE.md', 'copy', 'documented'],
    ['codex', 'deny floor', path.join(codexHome, 'rules', 'workstation-deny-floor.rules'),
      C_HOME + '/.codex/rules/workstation-deny-floor.rules', 'copy', 'documented'],
    ['codex', 'allow list', path.join(codexHome, 'rules', 'workstation-allow-list.rules'),
      C_HOME + '/.codex/rules/workstation-allow-list.rules', 'copy', 'documented'],
    ['codex', 'allow profile', path.join(codexHome, 'workstation.config.toml'), C_HOME + '/.codex/workstation.config.toml', 'copy', 'documented'],
    ['codex', 'global brief', path.join(codexHome, 'AGENTS.md'), C_HOME + '/.codex/AGENTS.md', 'copy', 'documented'],
    ['kiro', 'deny floor', path.join(home, '.kiro', 'settings', 'permissions.yaml'), C_HOME + '/.kiro/settings/permissions.yaml', 'ro', 'documented'],
    ['kiro', 'allow agent', path.join(home, '.kiro', 'agents', 'workstation.json'), C_HOME + '/.kiro/agents/workstation.json', 'ro', 'documented'],
    ['kiro', 'global brief', path.join(home, '.kiro', 'steering', 'workstation-global-brief.md'),
      C_HOME + '/.kiro/steering/workstation-global-brief.md', 'ro', 'documented'],
  ];
  /** @type {Layer[]} */
  const layers = [];
  /** @type {string[]} */
  const gaps = [];
  for (const [harness, layer, host, target, how, evidence] of want) {
    const managed = layer === 'managed layer';
    if (!managed && !home) gaps.push(harness + ' ' + layer + ': HOME is not set, so ' + target + ' is not placed');
    else if (!isFile(host)) gaps.push(harness + ' ' + layer + ': ' + host + ' is not on this host, so ' + target + ' is not placed');
    else if (/[:,]/.test(host)) gaps.push(harness + ' ' + layer + ': ' + host + ' holds a colon or a comma, which a mount cannot carry');
    else layers.push({ harness, layer, host, target, how, evidence, ...(darwin && managed ? { stage: path.join(harness, path.basename(host)) } : {}) });
  }
  gaps.push(HOOK_GAP);
  return { layers, gaps };
}

/** @param {string} p */
function isFile(p) {
  try {
    return fs.statSync(p).isFile();
  } catch {
    return false;
  }
}

/** One container's stage for the managed layer, under the owner's home. @param {Env} env @param {string} container */
export function stageDir(env, container) {
  return path.join(path.dirname(recordDir(env)), 'session', 'firewall', container);
}

/**
 * Copy the managed layer's installed files to the stage (macOS: the runtime's virtual machine does not see
 * /Library). The stage is made afresh, so a layer removed on the host does not linger. Each copy is 0600: only the
 * owner reads it, and the Podman user mapping makes the image's user that owner. '' when done, else why not.
 * @param {{ layers: Layer[] }} fw @param {string} stage
 */
export function stageManaged(fw, stage) {
  const staged = fw.layers.filter((l) => l.stage);
  if (!staged.length) return '';
  try {
    fs.rmSync(stage, { recursive: true, force: true });
    for (const l of staged) {
      const to = path.join(stage, /** @type {string} */ (l.stage));
      fs.mkdirSync(path.dirname(to), { recursive: true, mode: 0o755 });
      fs.copyFileSync(l.host, to);
      fs.chmodSync(to, 0o600);
    }
    return '';
  } catch (e) {
    return /** @type {Error} */ (e).message;
  }
}

/** Remove one container's stage, then the firewall directory once no other stage is in it. @param {string} stage */
export function unstage(stage) {
  fs.rmSync(stage, { recursive: true, force: true });
  try {
    fs.rmdirSync(path.dirname(stage));
  } catch {
    // another session's stage is still there, or there never was one
  }
}

/**
 * The runtime's -v arguments: every layer read-only (a staged one from its stage, a copied one under
 * /opt/mhw/policy), then the login volume of each agent harness whose policy is copied.
 * @param {{ layers: Layer[] }} fw @param {string} stage
 * @param {Readonly<Record<string, string>>} [volumes] the login volumes (a test passes its own, never the real ones)
 */
export function mountArgs(fw, stage, volumes = LOGIN_VOLUMES) {
  /** @type {string[]} */
  const args = [];
  for (const l of fw.layers) {
    const source = l.stage ? path.join(stage, l.stage) : l.host;
    const target = l.how === 'copy' ? POLICY_IN + '/' + l.harness + l.target.slice((C_HOME + '/.' + l.harness).length) : l.target;
    args.push('-v', source + ':' + target + ':ro');
  }
  for (const [harness, volume] of Object.entries(volumes)) args.push('-v', volume + ':' + C_HOME + '/.' + harness);
  return args;
}

/**
 * The paths each agent harness reads policy or instructions from in its user directory, which sits in the login
 * volume and so outlives the container (ADR-0069). The start removes every one of them before it copies the host
 * policy, so a path an agent added or changed in one session does not reach the next, and a layer removed on the
 * host does not linger. Nothing else in the volume is touched: the login (Claude Code's .credentials.json, Codex's
 * auth.json), the session history and transcripts, and Claude Code's memory under projects/ persist. Codex keeps
 * its login in auth.json, not in config.toml, so config.toml is cleared whole; what an agent recorded there, such as
 * a project's trust, is asked again at the next start.
 */
export const CLEARED = Object.freeze({
  claude: Object.freeze(['settings.json', 'settings.local.json', 'CLAUDE.md', 'CLAUDE.local.md', 'agents', 'skills', 'commands',
    'hooks', 'plugins', 'output-styles', 'rules']),
  codex: Object.freeze(['config.toml', 'managed_config.toml', 'workstation.config.toml', 'AGENTS.md', 'AGENTS.override.md',
    'hooks.json', 'rules', 'prompts', 'skills']),
});

/**
 * The container's command: in each agent harness's login volume, remove the paths CLEARED names, copy its policy
 * from its read-only mount, then run the session. A failed removal or copy stops the container before the agent
 * harness starts; cp -f replaces a copy an agent left read-only.
 */
export const START = 'set -eu; for h in claude codex; do d=' + C_HOME + '/.$h; mkdir -p "$d"; case $h in '
  + 'claude) l=\'' + CLEARED.claude.join(' ') + '\';; codex) l=\'' + CLEARED.codex.join(' ') + '\';; esac; '
  + 'for p in $l; do rm -rf "$d/$p"; done; if [ -d ' + POLICY_IN + '/$h ]; then cp -Rf ' + POLICY_IN + '/$h/. "$d"/; fi; '
  + 'done; exec "$@"';

/** The session's command behind the copy at start. @param {string[]} command */
export const startCommand = (command) => ['sh', '-c', START, 'mhw-start', ...command];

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
