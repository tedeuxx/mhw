// The local pass (#442, ADR-0068): one command that runs the suite the way CI's `node` job does, before a
// push, and writes a local-pass marker to post on the pull request. Optional since #699: ADR-0068 is
// superseded (the owner's ruling of 2026-12-19), the CI regression stack is the evidence, and the review
// gate no longer requires the marker; this run stays available for a station build that wants it.
//
//   node test/portable/run.js [--marker=FILE] [--runtime=podman|docker]
//
// 1. The portable leg: the whole suite (`npm ci`, `npm run typecheck`, `npm test`) in the container that
//    test/portable/Containerfile defines, the CI's Ubuntu and Node at the station's own CPU architecture.
//    The image is built once per Containerfile content. The leg refuses an emulated run: the container's
//    `uname -m` must be the host's architecture.
// 2. The macOS leg: the files test/portable/boundary.json lists, on this Mac, with the Node version CI pins
//    (downloaded from nodejs.org and verified by SHA-256, kept under the temporary directory), with CI=true,
//    a throwaway HOME and TMPDIR and an environment that carries PATH, LANG and nothing else.
//
// Both legs test the commit HEAD names, never the working tree: a git bundle of HEAD (with the
// origin/* refs and the tags the suite's base-revision arms read) is cloned into a temporary directory
// on the host, and streamed on stdin into the container, which clones it again. Uncommitted changes are
// not tested, and the run says so.
//
// --marker=FILE writes the marker body when both legs pass, and removes FILE first, so a failed run never
// leaves a stale one behind. Post it with `gh pr comment N --body-file FILE`. Lines 1 and 2 are the
// contract the gate reads; the rest is the evidence.
//
// Exit 0 both legs passed; 1 a leg failed or ran emulated; 2 a usage or environment error. macOS only: the
// second leg is the Mac's. Podman and Docker are driven through the subcommands they share (image inspect,
// build, run, --version); no per-runtime adapter is needed for those. Podman 5.7.1 was measured on the
// station; Docker was not. Since #699 no pull request needs the marker, wherever it was built. node: modules only.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { onPath } from '../../src/lib/onpath.js';

export const DIR = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(DIR, '..', '..');
export const CONTAINERFILE = path.join(DIR, 'Containerfile');
export const BOUNDARY = path.join(DIR, 'boundary.json');
export const ENVELOPE = '<!-- local-pass: portable-suite -->';
export const RUNTIMES = Object.freeze(['podman', 'docker']);
/** The host leg's Node: the version tests.yml pins, from nodejs.org's SHASUMS256.txt for it. */
export const HOST_NODE = Object.freeze({
  version: '26.13.1',
  sha256: Object.freeze({
    arm64: 'af6202f5370a3a5209e85dc543758dfd9f44c8726626a236730cd603a67a8559',
    x64: '2693310b2820f9350d29524f21344e1c623875bab773457d55b2aceb9670716f',
  }),
});
const UNAME = Object.freeze({ arm64: 'aarch64', x64: 'x86_64' });
/** Byte (UTF-16 code unit) order, not locale order: the list is compared across machines, so it must not depend on one. @param {string} a @param {string} b */
export const byteOrder = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
/** The host leg's tar: macOS's own, by absolute path, so no directory on PATH can stand in for it. */
const TAR = '/usr/bin/tar';

// The container leg. $1 is the commit; the bundle arrives on stdin.
const CONTAINER_SH = [
  'cat > "$HOME/suite.bundle"',
  'git clone --quiet --no-checkout "$HOME/suite.bundle" "$HOME/w"',
  'git -C "$HOME/w" fetch --quiet "$HOME/suite.bundle" "+refs/remotes/origin/*:refs/remotes/origin/*"',
  'git -C "$HOME/w" checkout --quiet --detach "$1"',
  'cd "$HOME/w"',
  'echo "portable-suite: $(uname -m) $(node --version) $(git rev-parse HEAD)"',
  'npm ci --no-fund --no-audit --ignore-scripts',
  'npm run typecheck',
  'npm test',
].join('\n');

/**
 * The pins a Containerfile declares.
 * @param {string} text
 */
export function containerfilePins(text) {
  const from = /^FROM\s+(\S+)/m.exec(text);
  /** @param {string} name */
  const arg = (name) => (new RegExp('^ARG\\s+' + name + '=(\\S+)\\s*$', 'm').exec(text) || [])[1] || '';
  return {
    base: from ? from[1] : '',
    digest: from && /@sha256:[0-9a-f]{64}$/.test(from[1]) ? from[1].split('@')[1] : '',
    node: arg('NODE_VERSION'),
    sha256: { arm64: arg('NODE_SHA256_ARM64'), x64: arg('NODE_SHA256_X64') },
  };
}

/**
 * Every node-version a workflow's actions/setup-node steps pin.
 * @param {string} text
 */
export function workflowNodePins(text) {
  return [...text.matchAll(/^\s*node-version:\s*['"]?([^'"\s#]+)/gm)].map((m) => m[1]);
}

/** @param {string} dir @returns {string[]} */
function walk(dir) {
  /** @type {string[]} */
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p));
    else if (e.isFile() && p.endsWith('.js')) out.push(p);
  }
  return out;
}

/**
 * The macOS-specific test files, derived: a *.test.js whose text, or the text of a test-local module it
 * imports (transitively, inside test/), names darwin. Those are the files whose expectations branch on
 * macOS. test/golden holds transcripts, not modules, and is not read.
 * @param {string} root
 * @returns {string[]} repository-relative paths, forward slashes, sorted
 */
export function macosFiles(root) {
  // Resolved once: the walk and each import's target must be in one form, or a transitive match of a
  // relative root is silently dropped (the harness-engineer lens on PR #666, A2).
  root = path.resolve(root);
  const testDir = path.join(root, 'test');
  const files = walk(testDir).filter((f) => !f.startsWith(path.join(testDir, 'golden') + path.sep));
  const known = new Set(files);
  /** @type {Map<string, boolean>} */
  const memo = new Map();
  /** @param {string} file @returns {boolean} */
  const names = (file) => {
    if (memo.has(file)) return /** @type {boolean} */ (memo.get(file));
    memo.set(file, false); // a cycle adds nothing
    const text = fs.readFileSync(file, 'utf8');
    let hit = /\bdarwin\b/i.test(text);
    for (const m of text.matchAll(/(?:\bfrom\s+|\bimport\s*\(\s*)['"](\.{1,2}\/[^'"]+)['"]/g)) {
      if (hit) break;
      const dep = path.resolve(path.dirname(file), m[1]);
      if (known.has(dep)) hit = names(dep);
    }
    memo.set(file, hit);
    return hit;
  };
  return files.filter((f) => f.endsWith('.test.js') && names(f)).map((f) => path.relative(root, f).split(path.sep).join('/')).sort(byteOrder);
}

/**
 * The marker body. Lines 1 and 2 are the contract; the rest is evidence.
 * @param {{ head: string, container: string, host: string }} m
 */
export function formatMarker(m) {
  return [ENVELOPE, 'head: ' + m.head, 'container: ' + m.container, 'host: ' + m.host, 'command: node test/portable/run.js', ''].join('\n');
}

/**
 * The head a marker names, read strictly: line 1 is the envelope, line 2 is `head: ` and forty hex
 * characters. Anything else is ''.
 * @param {string} text
 */
export function markerHead(text) {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  if (lines[0] !== ENVELOPE) return '';
  const m = /^head: ([0-9a-f]{40})$/.exec(lines[1] || '');
  return m ? m[1] : '';
}

/**
 * The node:test summary counts in an output, the last of each.
 * @param {string} text
 */
export function summary(text) {
  /** @type {Record<string, number>} */
  const n = {};
  for (const m of text.matchAll(/^\S+ (tests|pass|fail|cancelled|skipped|todo) (\d+)\s*$/gm)) n[m[1]] = Number(m[2]);
  return n;
}

/** @param {Record<string, number>} n */
const counts = (n) => ['tests', 'pass', 'fail', 'skipped'].map((k) => k + ' ' + (k in n ? n[k] : '?')).join(', ');

/**
 * Run a program, its output streamed to ours and kept.
 * @param {string} exe @param {string[]} args
 * @param {{ cwd?: string, env?: NodeJS.ProcessEnv, input?: string, log: (s: string) => void }} o
 * @returns {Promise<{ code: number, text: string }>}
 */
function tee(exe, args, o) {
  return new Promise((resolve) => {
    const p = spawn(exe, args, { cwd: o.cwd, env: o.env, stdio: [o.input ? 'pipe' : 'ignore', 'pipe', 'pipe'] });
    let text = '';
    /** @param {Buffer} b */
    const take = (b) => {
      const s = b.toString('utf8');
      text += s;
      o.log(s);
    };
    p.stdout?.on('data', take);
    p.stderr?.on('data', take);
    p.on('error', (e) => resolve({ code: 127, text: text + String(e) }));
    p.on('close', (code) => resolve({ code: code === null ? 1 : code, text }));
    if (o.input && p.stdin) {
      p.stdin.on('error', () => {});
      fs.createReadStream(o.input).pipe(p.stdin);
    }
  });
}

/**
 * A program's trimmed first output line, or ''.
 * @param {string} exe @param {string[]} args @param {NodeJS.ProcessEnv} [env]
 */
function first(exe, args, env) {
  const p = spawnSync(exe, args, { encoding: 'utf8', env });
  return p.status === 0 ? (p.stdout.split('\n')[0] || '').trim() : '';
}

/**
 * The host leg's Node directory: the pinned version for this architecture, verified, cached under the
 * temporary directory.
 * @param {string} arch @param {(s: string) => void} log
 */
async function pinnedNode(arch, log) {
  const sum = /** @type {Record<string, string>} */ (HOST_NODE.sha256)[arch];
  if (!sum) throw new Error('no pinned Node for darwin/' + arch);
  const name = 'node-v' + HOST_NODE.version + '-darwin-' + arch;
  const cache = path.join(os.tmpdir(), 'phw-portable-suite-node');
  const dir = path.join(cache, name);
  const stamp = path.join(dir, '.sha256');
  if (fs.existsSync(stamp) && fs.readFileSync(stamp, 'utf8') === sum) return dir;
  fs.mkdirSync(cache, { recursive: true });
  const url = 'https://nodejs.org/dist/v' + HOST_NODE.version + '/' + name + '.tar.xz';
  log('portable-suite: downloading ' + url + '\n');
  const res = await fetch(url);
  if (!res.ok) throw new Error(url + ': HTTP ' + res.status);
  const buf = Buffer.from(await res.arrayBuffer());
  const got = crypto.createHash('sha256').update(buf).digest('hex');
  if (got !== sum) throw new Error(url + ': SHA-256 ' + got + ', expected ' + sum);
  const tarball = dir + '.tar.xz';
  fs.writeFileSync(tarball, buf);
  fs.rmSync(dir, { recursive: true, force: true });
  const x = spawnSync(TAR, ['-xJf', tarball, '-C', cache], { encoding: 'utf8' });
  fs.rmSync(tarball, { force: true });
  if (x.status !== 0) throw new Error('tar: ' + x.stderr);
  fs.writeFileSync(stamp, sum);
  return dir;
}

/**
 * The runtime to drive: a name or path given, else CONTAINER_RUNTIME, else podman, else docker. Only
 * podman and docker are known; any other name is refused, never guessed at.
 * @param {string | undefined} given @param {NodeJS.ProcessEnv} env
 * @returns {{ exe: string, name: string } | { error: string }}
 */
export function pickRuntime(given, env) {
  const wanted = given || env.CONTAINER_RUNTIME || '';
  const names = wanted ? [wanted] : RUNTIMES;
  for (const w of names) {
    const name = path.basename(w).replace(/\.exe$/i, '');
    if (!RUNTIMES.includes(name)) return { error: 'unsupported container runtime: ' + w + ' (known: ' + RUNTIMES.join(', ') + ')' };
    const exe = path.isAbsolute(w) ? w : onPath(w, /** @type {Record<string, string | undefined>} */ (env));
    if (exe) return { exe, name };
    if (wanted) return { error: 'container runtime not found on PATH: ' + w };
  }
  return { error: 'no container runtime on PATH (looked for ' + RUNTIMES.join(', ') + ')' };
}

/**
 * @typedef {{
 *   root?: string, marker?: string, runtime?: string, env?: NodeJS.ProcessEnv,
 *   platform?: string, arch?: string, hostNode?: string, log?: (s: string) => void
 * }} RunOptions
 */

/**
 * The local pass. hostNode replaces the downloaded Node with a directory holding bin/node and
 * lib/node_modules/npm/bin/npm-cli.js (tests only); platform and arch replace the host's.
 * @param {RunOptions} o
 * @returns {Promise<number>}
 */
export async function run(o) {
  const root = o.root || ROOT;
  const env = o.env || process.env;
  const platform = o.platform || process.platform;
  const arch = o.arch || process.arch;
  const log = o.log || ((/** @type {string} */ s) => process.stdout.write(s));
  /** @param {string} s */
  const fail = (s) => {
    log('portable-suite: ' + s + '\n');
    return 2;
  };
  if (o.marker) fs.rmSync(o.marker, { force: true });
  if (platform !== 'darwin') return fail('the second leg runs on macOS, and this host is ' + platform + '; CI covers the other systems, and CI is the evidence the review gate reads (this run is optional since #699)');
  if (!(arch in UNAME)) return fail('unsupported architecture: ' + arch);
  const rt = pickRuntime(o.runtime, env);
  if ('error' in rt) return fail(rt.error);
  const git = onPath('git', /** @type {Record<string, string | undefined>} */ (env));
  if (!git) return fail('git is not on PATH');

  const head = first(git, ['-C', root, 'rev-parse', '--verify', 'HEAD^{commit}']);
  if (!/^[0-9a-f]{40}$/.test(head)) return fail('HEAD names no commit in ' + root);
  const dirty = spawnSync(git, ['-C', root, 'status', '--porcelain'], { encoding: 'utf8' }).stdout.trim();
  log('portable-suite: testing ' + head + (dirty ? ' (uncommitted changes are NOT tested)' : '') + '\n');

  const boundary = /** @type {{ macos: { path: string }[] }} */ (JSON.parse(fs.readFileSync(path.join(root, 'test', 'portable', 'boundary.json'), 'utf8')));
  const hostFiles = boundary.macos.map((e) => e.path);
  const derived = macosFiles(root);
  if (JSON.stringify([...hostFiles].sort(byteOrder)) !== JSON.stringify(derived)) {
    return fail('test/portable/boundary.json does not list the derived macOS-specific files; run node --test test/portable/run.test.js');
  }

  const work = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'phw-portable-suite-')));
  try {
    const bundle = path.join(work, 'suite.bundle');
    const b = spawnSync(git, ['-C', root, 'bundle', 'create', '--quiet', bundle, 'HEAD', '--remotes=origin', '--tags'], { encoding: 'utf8' });
    if (b.status !== 0) return fail('git bundle: ' + b.stderr.trim());

    // The portable leg.
    const containerfile = fs.readFileSync(path.join(root, 'test', 'portable', 'Containerfile'), 'utf8');
    const pins = containerfilePins(containerfile);
    const tag = 'localhost/phw-portable-suite:' + crypto.createHash('sha256').update(containerfile).digest('hex').slice(0, 12);
    const rtVersion = first(rt.exe, ['--version'], env) || rt.name;
    if (spawnSync(rt.exe, ['image', 'inspect', tag], { stdio: 'ignore', env }).status !== 0) {
      log('portable-suite: building ' + tag + '\n');
      const built = await tee(rt.exe, ['build', '-t', tag, '-f', path.join(root, 'test', 'portable', 'Containerfile'), path.join(root, 'test', 'portable')], { env, log });
      if (built.code !== 0) return fail(rt.name + ' build exited ' + built.code);
    }
    const c = await tee(rt.exe, ['run', '--rm', '-i', tag, 'sh', '-euc', CONTAINER_SH, 'sh', head], { env, input: bundle, log });
    const seen = /^portable-suite: (\S+) (v\S+) ([0-9a-f]{40})$/m.exec(c.text);
    const cn = summary(c.text);
    if (seen && seen[1] !== UNAME[/** @type {'arm64' | 'x64'} */ (arch)]) {
      log('portable-suite: the container ran on ' + seen[1] + ' and the host is ' + arch + ': an emulated run is refused\n');
      return 1;
    }
    if (c.code !== 0 || !seen || seen[3] !== head) {
      log('portable-suite: the portable leg failed (exit ' + c.code + ')\n');
      return 1;
    }
    const container = 'linux/' + arch + ', ' + pins.base.replace(/^docker\.io\/library\//, '') + ', node ' + seen[2] + ', ' + rtVersion + ': ' + counts(cn);

    // The macOS leg.
    let nodeDir;
    try {
      nodeDir = o.hostNode || (await pinnedNode(arch, log));
    } catch (e) {
      return fail(String(e instanceof Error ? e.message : e));
    }
    const node = path.join(nodeDir, 'bin', 'node');
    const npm = path.join(nodeDir, 'lib', 'node_modules', 'npm', 'bin', 'npm-cli.js');
    const src = path.join(work, 'src');
    const home = path.join(work, 'home');
    const tmp = path.join(work, 'tmp');
    fs.mkdirSync(home);
    fs.mkdirSync(tmp);
    /** @type {NodeJS.ProcessEnv} */
    const hostEnv = { PATH: path.join(nodeDir, 'bin') + path.delimiter + (env.PATH || '/usr/bin:/bin'), HOME: home, TMPDIR: tmp, CI: 'true', npm_config_cache: path.join(os.tmpdir(), 'phw-portable-suite-npm-cache') };
    if (env.LANG) hostEnv.LANG = env.LANG;
    for (const args of [
      ['clone', '--quiet', '--no-checkout', bundle, src],
      ['-C', src, 'fetch', '--quiet', bundle, '+refs/remotes/origin/*:refs/remotes/origin/*'],
      ['-C', src, 'checkout', '--quiet', '--detach', head],
    ]) {
      const g = spawnSync(git, args, { encoding: 'utf8', env: hostEnv });
      if (g.status !== 0) return fail('git ' + args.join(' ') + ': ' + g.stderr.trim());
    }
    const hostVersion = first(node, ['--version'], hostEnv);
    if (hostVersion !== 'v' + HOST_NODE.version) {
      log('portable-suite: the host Node is ' + (hostVersion || 'unreadable') + ', and CI pins v' + HOST_NODE.version + '\n');
      return 1;
    }
    const ci = await tee(node, [npm, 'ci', '--no-fund', '--no-audit', '--ignore-scripts'], { cwd: src, env: hostEnv, log });
    if (ci.code !== 0) {
      log('portable-suite: npm ci on the host exited ' + ci.code + '\n');
      return 1;
    }
    const h = await tee(node, ['--test', ...hostFiles], { cwd: src, env: hostEnv, log });
    if (h.code !== 0) {
      log('portable-suite: the macOS leg failed (exit ' + h.code + ')\n');
      return 1;
    }
    const host = 'darwin/' + arch + ', node ' + hostVersion + ', ' + hostFiles.length + ' macOS-specific files: ' + counts(summary(h.text));

    log('portable-suite: both legs passed at ' + head + '\n');
    if (o.marker) {
      fs.writeFileSync(o.marker, formatMarker({ head, container, host }));
      log('portable-suite: marker written to ' + o.marker + '; post it with gh pr comment N --body-file ' + o.marker + '\n');
    }
    return 0;
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

/** @param {string[]} argv */
export function parseArgs(argv) {
  /** @type {{ marker?: string, runtime?: string, error?: string }} */
  const o = {};
  for (const a of argv) {
    const m = /^--(marker|runtime)=(.+)$/.exec(a);
    if (m) o[/** @type {'marker' | 'runtime'} */ (m[1])] = m[1] === 'marker' ? path.resolve(m[2]) : m[2];
    else o.error = 'unknown argument: ' + a + ' (usage: node test/portable/run.js [--marker=FILE] [--runtime=podman|docker])';
  }
  return o;
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const a = parseArgs(process.argv.slice(2));
  if (a.error) {
    process.stderr.write(a.error + '\n');
    process.exitCode = 2;
  } else {
    process.exitCode = await run({ marker: a.marker, runtime: a.runtime });
  }
}
