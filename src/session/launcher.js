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
//   --repo=URL              the repository cloned fresh inside the container (container mode); default: the origin of
//                           the repository in this directory. A GitHub SSH address is cloned over HTTPS, with gh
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
// The login volumes and the clone (#622; section 4.3): one named volume per agent harness and one for gh
// (LOGIN_VOLUMES), each on the directory that agent harness keeps its login in on Linux; nothing else from the
// owner's home is mounted but the firewall's read-only layers. The repository is cloned fresh into /home/node/work
// inside the container, so it goes with the container, and work leaves only by git push. Before a push, git's own
// pre-push hook runs the installed fixed-pattern check, mounted read-only; it fails closed. Egress is open: the
// container uses the runtime's default network and does not guard against exfiltration (section 4.5).
// The managed layer's hooks (#621, the owner's ruling "Hooks rodando", 2026-12-13): their commands name the host's
// node and the installed bin directory, so the launcher stages the Claude Code and Codex managed layers with both
// rewritten (the image's node, /opt/mhw/hook-bin) and mounts a staged copy of that bin directory read-only there.
// NOT IN CONTAINER MODE: a user-layer hook whose command names a host path (it fails to start, and is a GAP line).
// Kiro CLI in container mode (#623): supported. Its device-flow login in the image, and that login surviving a fresh
// container on its volume, were measured once by the owner (test/session/kiro-login-probe.js; Kiro CLI 3.10.2, Podman
// 5.7.1, macOS arm64, Builder ID, 2026-12-12). Were the recorded state anything else, a Kiro CLI session in container
// mode would be refused with exit 2, naming #623.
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
/**
 * Kiro CLI's support in container mode (#623), recorded from the owner's measurement: `unmeasured` until he runs it,
 * then `refused` (the headless login, or its survival in a fresh container, failed) or `supported` (both passed).
 * Only `supported` lets a Kiro CLI session start in a container; any other value, an unknown one included, is
 * refused. Recorded `supported` on 2026-12-12: measured once, macOS arm64, Podman 5.7.1, Builder ID, device flow
 * (not measured: Identity Center, Docker, the KIRO_API_KEY route, a Linux host).
 */
export const KIRO_CONTAINER_STATES = Object.freeze(['unmeasured', 'refused', 'supported']);
export const KIRO_CONTAINER = 'supported';
export const KIRO_ISSUE = 'https://github.com/tedeuxx/mhw/issues/623';

/**
 * Why this agent harness may not start in container mode, or '' when it may. Only Kiro CLI has a recorded state.
 * @param {string} harness @param {string} [state] the recorded Kiro CLI state (tests pass their own)
 */
export function containerRefusal(harness, state = KIRO_CONTAINER) {
  if (harness !== 'kiro' || state === 'supported') return '';
  /** @type {Record<string, string>} */
  const reasons = { refused: 'its headless login inside a container was measured and did not hold',
    unmeasured: 'its headless login inside a container is not measured yet' };
  const why = Object.hasOwn(reasons, state) ? reasons[state] : 'its container support state is not one of ' + KIRO_CONTAINER_STATES.join(', ');
  return 'Kiro CLI is not supported in container mode: ' + why + ' (#623, ' + KIRO_ISSUE + '); run it with --mode=host';
}
export const COPY_COST ='WARN    the policy copied into ~/.claude and ~/.codex is writable while the container runs: an agent inside '
  + 'can change it, or add settings, rules, hooks, agents or skills, for that container\'s life. The next start removes '
  + 'those paths from the login volume and copies the host policy again (ADR-0069); the login, the history and Claude '
  + 'Code\'s memory persist, and so does Claude Code\'s .claude.json, less each project\'s grants (#622). The managed layer is read-only, so its hooks and its deny floor '
  + 'stay as installed (#621).';

/** @typedef {Record<string, string | undefined>} Env */
/** @typedef {{ out: (s: string) => void, err: (s: string) => void }} Io */
/** @typedef {(bin: string, args: string[], o: { capture: boolean }) => { code: number, out: string }} Exec */
/**
 * @typedef {{ mode?: string, runtime?: string, harness: string, issue?: string, repo?: string, stop: boolean, smoke: boolean,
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
    } else if (key === '--repo' && value !== undefined) {
      const url = cloneUrl(value);
      if (!url) return { err: '--repo takes a repository URL' };
      a.repo = url;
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

/**
 * The URL a clone inside the container uses, or '' when the text is not one: no control character, no leading
 * dash. A GitHub SSH address becomes its HTTPS form, because no SSH key is in the container and gh is git's
 * credential helper there. Any userinfo of a URL (user:password@) is dropped, so a credential an origin carries is
 * neither printed nor passed into the container (#622, A3).
 * @param {string} text
 */
export function cloneUrl(text) {
  const t = text.trim();
  if (!t || t.startsWith('-') || /[\u0000-\u001f\u007f\s]/.test(t)) return '';
  const ssh = /^(?:ssh:\/\/)?git@github\.com[:/](.+)$/.exec(t);
  if (ssh) return 'https://github.com/' + ssh[1];
  return t.replace(/^([a-z][a-z0-9+.-]*:\/\/)[^/?#]*@/i, '$1');
}

/** The origin of the repository in this directory, or '': git is run by its absolute path on PATH, never by name. @param {string} cwd */
const realOrigin = (cwd) => {
  const git = onPath('git', process.env);
  if (!git) return '';
  const r = spawnSync(git, ['-C', cwd, 'remote', 'get-url', 'origin'], { stdio: ['ignore', 'pipe', 'ignore'], encoding: 'utf8', timeout: 10000 });
  return r.status === 0 ? String(r.stdout || '').trim() : '';
};

/** @type {Exec} */
const realExec = (bin, args, o) => {
  const r = spawnSync(bin, args, { stdio: o.capture ? ['ignore', 'pipe', 'pipe'] : 'inherit', encoding: 'utf8' });
  if (r.error) return { code: 127, out: '' };
  return { code: r.status ?? 1, out: o.capture ? String(r.stdout || '') : '' };
};

/**
 * @param {string[]} argv @param {Env} env
 * @param {{ exec?: Exec, now?: () => number, platform?: string, io?: Io, here?: string, tty?: boolean,
 *   origin?: (cwd: string) => string, kiroContainer?: string }} [d] tests only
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
  if (!a.smoke && !a.stop) {
    const refusal = containerRefusal(a.harness, d.kiroContainer ?? KIRO_CONTAINER);
    if (refusal) {
      io.err('mhw session: ' + refusal + '\n');
      return 2;
    }
  }
  const name =a.runtime || record.container_runtime;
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
  const fw = firewall(env, d.platform || process.platform, here);
  for (const l of fw.layers) io.err('FIREWALL ' + l.harness + ' ' + l.layer + ': ' + (l.how === 'ro' ? 'read-only at ' : 'copied at start to ')
    + l.target + ' (' + l.evidence + ')\n');
  for (const g of fw.gaps) io.err('GAP     ' + g + '\n');
  io.err(COPY_COST + '\n');
  for (const [harness, volume] of Object.entries(LOGIN_VOLUMES)) io.err('LOGIN   ' + harness + ': volume ' + volume + ' at ' + LOGIN_TARGETS[harness] + '\n');
  const repo = a.repo || cloneUrl((d.origin || realOrigin)(process.cwd()));
  if (repo) io.err('CLONE   ' + repo + ' fresh into ' + WORK + ' inside the container: it goes with the container, and work leaves only by git push\n');
  else io.err('GAP     no repository to clone (pass --repo=URL, or start from a clone whose origin is set): the session starts in an empty ' + WORK + '\n');
  io.err(EGRESS + '\n');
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
  const args = sessionArgs({ container, adapter, issue: a.issue, repo, fw, stage, tty, command: [command, ...a.rest] });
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
/**
 * The login volumes (#622; section 4.3): one named volume per agent harness and one for gh, so a fresh container
 * does not ask for a new login. Claude Code's and Codex's are the ones Runtime 2/5 copies the policy into.
 */
export const LOGIN_VOLUMES = Object.freeze({ claude: 'mhw-login-claude', codex: 'mhw-login-codex', kiro: 'mhw-login-kiro', gh: 'mhw-login-gh' });
/**
 * Where each login volume is mounted: the directory that agent harness keeps its login in on Linux. Claude Code:
 * .credentials.json (documented), and with CLAUDE_CONFIG_DIR set to it, .claude.json, which it writes in the home
 * otherwise (measured in the image). Codex: auth.json (documented). Kiro CLI: the auth_kv table of data.sqlite3
 * (read from the image: the table, and the key name in the binary). gh 2.23: hosts.yml, in plain text, as the
 * container has no keyring (documented).
 * @type {Readonly<Record<string, string>>}
 */
export const LOGIN_TARGETS = Object.freeze({ claude: C_HOME + '/.claude', codex: C_HOME + '/.codex', kiro: C_HOME + '/.local/share/kiro-cli',
  gh: C_HOME + '/.config/gh' });
/** Where the repository is cloned inside the container: in its own writable layer, never a mount. */
export const WORK = C_HOME + '/work';
/** git's hooks directory inside the container, written at each start (core.hooksPath). */
export const GIT_HOOKS = C_HOME + '/.mhw/git-hooks';
/** The outbound check's places inside the container: the installed fixed-pattern check, its settings, the adapter. */
export const OUTBOUND_IN = Object.freeze({ check: '/opt/mhw/pattern-check', conf: '/opt/mhw/pattern-check.conf', prePush: '/opt/mhw/pre-push.js' });
export const EGRESS = 'EGRESS  open: the container uses the runtime\'s default network, as a host session does; it does not guard against '
  + 'exfiltration. The content controls are the installed ones: the firewall layers above, and the outbound check before a git push';
const DROPIN = '50-personal-multi-harness-workstation-configuration.json';
/** Where the managed layer's hook scripts are mounted, read-only: the installed bin directory, staged (#621). */
export const HOOK_BIN_IN = '/opt/mhw/hook-bin';
/** The image's node (node:*-bookworm-slim), which the managed hook commands name in place of the host's. */
export const C_NODE = '/usr/local/bin/node';
/**
 * What the hooks still do not reach inside the container (#621, the owner's ruling of 2026-12-13): the managed
 * layer's hooks run there, rewritten; a user-layer hook whose command names a host path does not.
 */
export const HOOK_GAP = 'a user-layer hook whose command names a host path (such as a terminal status hook) fails to start inside the '
  + 'container, and the agent harness reports it and goes on. The managed layer\'s hooks run there, rewritten to the image\'s node and '
  + HOOK_BIN_IN + ': the prompt check, and before a tool call the fixed-pattern check of a git push or a gh pr create. What gh issue create '
  + 'or gh issue comment sends is not checked, and gh is logged in there';
/** The hook command of the managed layer: the node it names and the installed bin directory of the hook scripts. */
const HOOK_CMD = /NODE_COMPILE_CACHE (\\?)"(\/[^"\\]+)\1" \1"(\/[^"\\]+)\/hook\/src\/hooks\/pattern-check\.js\1"/;

/**
 * The host node and the bin directory a managed layer's hook command names, or null when it names none (#621).
 * @param {string} text the layer as installed (JSON for Claude Code, TOML for Codex, whose quotes are escaped)
 * @returns {{ node: string, bin: string } | null}
 */
export function hookPaths(text) {
  const m = HOOK_CMD.exec(text);
  return m ? { node: m[2], bin: m[3] } : null;
}

/**
 * The layer as the container reads it: every mention of the host bin directory names HOOK_BIN_IN, and the host
 * node, where it stands quoted, names C_NODE. Nothing else changes (#621).
 * @param {string} text @param {{ node: string, bin: string }} p
 */
export function rewriteHooks(text, p) {
  const quoted = new RegExp('(?<=")' + p.node.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?=\\\\?")', 'g');
  return text.split(p.bin).join(HOOK_BIN_IN).replace(quoted, C_NODE);
}

/**
 * @typedef {{ harness: string, layer: string, host: string, target: string, how: 'ro' | 'copy', evidence: string,
 *   stage?: string, rewrite?: { node: string, bin: string } }} Layer
 */

/**
 * The placement table (ADR-0069): each layer mhw renders on the host, where it lands in the container and how. A
 * layer whose host file is absent, or whose path a mount cannot carry, is a gap. It reads whether a file exists,
 * never its content. WORKSTATION_MANAGED_ROOT prefixes the managed paths, as it does for mhw status (tests).
 * The outbound check (#622) is the fixed-pattern check mhw install placed under the data directory, its
 * settings, and the pre-push adapter installed beside this file; without the check or the adapter, a push from
 * the container is refused (the adapter fails closed), and the gap says so.
 * @param {Env} env @param {string} platform @param {string} [here] the launcher's directory
 * @returns {{ layers: Layer[], gaps: string[] }}
 */
export function firewall(env, platform, here = HERE) {
  const root = env.WORKSTATION_MANAGED_ROOT || '';
  const home = env.HOME || '';
  const codexHome = env.CODEX_HOME || path.join(home, '.codex');
  const darwin = platform === 'darwin';
  const lib = root + '/Library/Application Support';
  const rec = recordDir(env);
  const data = rec ? path.dirname(rec) : '';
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
    ['outbound', 'fixed-pattern check', data && path.join(data, 'pattern-check'), OUTBOUND_IN.check, 'ro', 'written and tested; run by git\'s pre-push hook'],
    ['outbound', 'check settings', data && path.join(data, 'clipboard.conf'), OUTBOUND_IN.conf, 'ro', 'written and tested'],
    ['outbound', 'pre-push adapter', path.join(here, 'pre-push.js'), OUTBOUND_IN.prePush, 'ro', 'written and tested'],
  ];
  /** @type {Layer[]} */
  const layers = [];
  /** @type {string[]} */
  const gaps = [];
  /** @type {string} */
  let hookBin = '';
  for (const [harness, layer, host, target, how, evidence] of want) {
    const managed = layer === 'managed layer';
    const dir = target === OUTBOUND_IN.check;
    const refused = harness === 'outbound' && layer !== 'check settings' ? ', and a git push from the container is refused' : '';
    if (!managed && !home) gaps.push(harness + ' ' + layer + ': HOME is not set, so ' + target + ' is not placed' + refused);
    else if (!host || !(dir ? isDir(host) : isFile(host))) gaps.push(harness + ' ' + layer + ': ' + (host || 'the data directory') + ' is not on this host, so ' + target + ' is not placed' + refused);
    else if (/[:,]/.test(host)) gaps.push(harness + ' ' + layer + ': ' + host + ' holds a colon or a comma, which a mount cannot carry');
    else {
      // The managed layer's hook commands name the host's node and bin directory (#621): the layer is staged on
      // every platform with both rewritten, and the bin directory is staged and mounted read-only beside it.
      const text = managed && harness !== 'kiro' ? readText(host) : '';
      const rewrite = text ? hookPaths(text) : null;
      if (rewrite) hookBin = hookBin || rewrite.bin;
      // A hook command in a form the rewrite does not know: it is copied as it is, and says so (#621).
      else if (text.includes('pattern-check.js')) gaps.push(harness + ' managed hooks: the hook command is not in the form the launcher '
        + 'rewrites, so it names host paths, fails to start, and every Bash command is refused before it runs');
      layers.push({ harness, layer, host, target, how, evidence, ...((darwin && managed) || rewrite ? { stage: path.join(harness, path.basename(host)) } : {}),
        ...(rewrite ? { rewrite, evidence: evidence + '; its hook commands rewritten to ' + C_NODE + ' and ' + HOOK_BIN_IN } : {}) });
    }
  }
  if (hookBin) {
    const why = ', so the managed hooks fail to start and every Bash command is refused before it runs';
    if (!isDir(hookBin)) gaps.push('managed hook scripts: ' + hookBin + ' is not on this host, so ' + HOOK_BIN_IN + ' is not placed' + why);
    else if (/[:,]/.test(hookBin)) gaps.push('managed hook scripts: ' + hookBin + ' holds a colon or a comma, which a mount cannot carry' + why);
    else layers.push({ harness: 'hooks', layer: 'managed hook scripts', host: hookBin, target: HOOK_BIN_IN, how: 'ro',
      evidence: 'written and tested; the installed bin directory, staged', stage: 'hook-bin' });
  }
  gaps.push(HOOK_GAP);
  return { layers, gaps };
}

/** A file's text, or '' when it cannot be read. @param {string} p */
function readText(p) {
  try {
    return fs.readFileSync(p, 'utf8');
  } catch {
    return '';
  }
}

/** @param {string} p */
function isDir(p) {
  try {
    return fs.statSync(p).isDirectory();
  } catch {
    return false;
  }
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
      if (l.target === HOOK_BIN_IN) {
        fs.cpSync(l.host, to, { recursive: true, dereference: true });
        continue;
      }
      if (l.rewrite) fs.writeFileSync(to, rewriteHooks(fs.readFileSync(l.host, 'utf8'), l.rewrite));
      else fs.copyFileSync(l.host, to);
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
 * /opt/mhw/policy), then each login volume on its LOGIN_TARGETS directory.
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
  for (const [harness, volume] of Object.entries(volumes)) args.push('-v', volume + ':' + LOGIN_TARGETS[harness]);
  return args;
}

/**
 * The session's `run` arguments: removed when it ends, the runtime's user mapping, the issue, the repository to
 * clone, Claude Code's configuration directory in its login volume, every mount, then the start command. No
 * --network: the runtime's default, open egress (section 4.5).
 * @param {{ container: string, adapter: { mountUserArgs: string[] }, issue?: string, repo?: string, fw: { layers: Layer[] },
 *   stage: string, tty: boolean, command: string[], volumes?: Readonly<Record<string, string>> }} o
 */
export function sessionArgs(o) {
  return ['run', '--rm', '-i', ...(o.tty ? ['-t'] : []), '--name', o.container, ...o.adapter.mountUserArgs,
    ...(o.issue ? ['-e', 'MHW_ISSUE=' + o.issue] : []), ...(o.repo ? ['-e', 'MHW_REPO=' + o.repo] : []),
    '-e', 'CLAUDE_CONFIG_DIR=' + LOGIN_TARGETS.claude, ...mountArgs(o.fw, o.stage, o.volumes), IMAGE, ...startCommand(o.command)];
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
  // gh (#622): its configuration, which holds aliases (an alias can run a shell command); the login is hosts.yml.
  gh: Object.freeze(['config.yml']),
});

/**
 * At each start, remove from Claude Code's .claude.json (kept in its volume through CLAUDE_CONFIG_DIR) each project's
 * mcpServers, allowedTools and hasTrustDialogAccepted, so what an agent granted under the one clone path does not
 * reach the next repository; the login and everything else are kept (#622, A2). The file is never printed: a file
 * that cannot be read as JSON stops the container with a fixed message (fail closed). Absent, nothing is done.
 */
export const CLAUDE_JSON = LOGIN_TARGETS.claude + '/.claude.json';
export const PROJECT_KEYS = Object.freeze(['mcpServers', 'allowedTools', 'hasTrustDialogAccepted']);
const STRIP_JS = 'const fs=require("fs"),f=process.argv[1];if(!fs.existsSync(f))process.exit(0);let j;'
  + 'try{j=JSON.parse(fs.readFileSync(f,"utf8"))}catch{console.error("mhw-start: "+f+" is not readable JSON; the session does not start");process.exit(1)}'
  + 'const p=j&&typeof j==="object"&&j.projects;let n=0;if(p&&typeof p==="object")for(const e of Object.values(p))'
  + 'if(e&&typeof e==="object")for(const k of ' + JSON.stringify(PROJECT_KEYS) + ')if(k in e){delete e[k];n++}'
  + 'if(n){const t=f+".mhw-tmp";fs.writeFileSync(t,JSON.stringify(j,null,2),{mode:0o600});fs.renameSync(t,f)}';
const NODE_CLEAN = '/usr/bin/env -u NODE_OPTIONS -u NODE_ICU_DATA -u NODE_PATH -u NODE_COMPILE_CACHE node';

/** The hook git runs before a push inside the container: the adapter, with node's injection variables cleared. */
const PRE_PUSH = '#!/bin/sh\nexec ' + NODE_CLEAN + ' ' + OUTBOUND_IN.prePush
  + ' "$@"\n';

/**
 * The container's command. In each login volume, remove the paths CLEARED names; for Claude Code and Codex, copy
 * the policy from its read-only mount; remove the per-project grants from Claude Code's .claude.json (STRIP_JS). Then
 * point git at the pre-push hook (the outbound check) and at gh as its
 * GitHub credential helper, in the container's own ~/.gitconfig; clone MHW_REPO fresh into WORK, never asking on a
 * terminal (a failed clone is said and the session still starts, so gh auth login can run); run the session in
 * WORK. A failed removal or copy stops the container before the agent harness starts; cp -f replaces a copy an
 * agent left read-only.
 */
export const START = 'set -eu; for h in claude codex gh; do case $h in '
  + 'claude) d=' + LOGIN_TARGETS.claude + '; l=\'' + CLEARED.claude.join(' ') + '\';; codex) d=' + LOGIN_TARGETS.codex + '; l=\''
  + CLEARED.codex.join(' ') + '\';; gh) d=' + LOGIN_TARGETS.gh + '; l=\'' + CLEARED.gh.join(' ') + '\';; esac; mkdir -p "$d"; '
  + 'for p in $l; do rm -rf "$d/$p"; done; if [ -d ' + POLICY_IN + '/$h ]; then cp -Rf ' + POLICY_IN + '/$h/. "$d"/; fi; done; '
  + NODE_CLEAN + ' -e \'' + STRIP_JS + '\' ' + CLAUDE_JSON + '; '
  + 'mkdir -p ' + GIT_HOOKS + '; printf \'' + PRE_PUSH.replaceAll('%', '%%') + '\' > ' + GIT_HOOKS + '/pre-push; chmod 0555 ' + GIT_HOOKS + '/pre-push; '
  + 'git config --global core.hooksPath ' + GIT_HOOKS + '; git config --global credential.https://github.com.helper \'\'; '
  + 'git config --global --add credential.https://github.com.helper \'!gh auth git-credential\'; '
  + 'if [ -n "${MHW_REPO:-}" ]; then GIT_TERMINAL_PROMPT=0 git clone -q -- "$MHW_REPO" ' + WORK + ' </dev/null '
  + '|| echo "mhw-start: the clone of $MHW_REPO failed; log in with gh auth login, then clone it into ' + WORK + '" >&2; fi; '
  + 'mkdir -p ' + WORK + '; cd ' + WORK + '; exec "$@"';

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
