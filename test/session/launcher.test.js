// The session launcher and its runtime compatibility layer (#620, ADR-0067). A stub runtime only: every
// runtime command goes through an injected exec that records it and answers as a runtime would, and the
// runtime "binary" on PATH is an empty executable file in a throwaway directory. Nothing here starts Podman or
// Docker; the measured build and smoke test are recorded in the pull request, not run by this suite.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { main, parseArgs, cloneUrl, IMAGE, MAX_AGE_MS, COPY_COST, START, EGRESS, LOGIN_VOLUMES, LOGIN_TARGETS, OUTBOUND_IN, CLEARED, CLAUDE_JSON,
  PROJECT_KEYS, KIRO_CONTAINER, KIRO_CONTAINER_STATES, containerRefusal, HARNESSES } from '../../src/session/launcher.js';
import { adapterFor, parseCreated, UnsupportedRuntime, SHARED, ADAPTERS } from '../../src/session/runtime.js';
import { validRecord, readRecord, recordDir, fromEnv, SESSION_FILE } from '../../src/session/record.js';

const POSIX = process.platform !== 'win32';
const cleanups = /** @type {Array<() => void>} */ ([]);
after(() => cleanups.forEach((c) => c()));
const NOW = Date.UTC(2026, 11, 11, 12, 0, 0);
const DAY = 24 * 60 * 60 * 1000;

/** A throwaway directory with a bin/ of empty executables, and its own data directory. @param {string[]} bins */
function box(bins) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'mhw-session-')));
  cleanups.push(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.mkdirSync(path.join(dir, 'bin'));
  fs.mkdirSync(recordDir({ XDG_DATA_HOME: path.join(dir, 'data') }), { recursive: true });
  for (const b of bins) fs.writeFileSync(path.join(dir, 'bin', b), '', { mode: 0o755 });
  // An empty home and an empty managed root: no firewall layer is on this "host" unless a test writes one.
  fs.mkdirSync(path.join(dir, 'home'));
  fs.mkdirSync(path.join(dir, 'root'));
  return { dir, env: { PATH: path.join(dir, 'bin'), XDG_DATA_HOME: path.join(dir, 'data'), HOME: path.join(dir, 'home'),
    WORKSTATION_MANAGED_ROOT: path.join(dir, 'root') } };
}

/** @param {string} dir @param {object} doc */
const record = (dir, doc) => fs.writeFileSync(path.join(recordDir({ XDG_DATA_HOME: path.join(dir, 'data') }), SESSION_FILE), JSON.stringify(doc));

/**
 * A stub runtime: the image's age (null: not built), the ps answer, the machine state, per-command codes.
 * @param {{ created?: string | null, ps?: string, vm?: string, fail?: string }} [o]
 */
function stub(o = {}) {
  /** @type {Array<{ bin: string, args: string[] }>} */
  const calls = [];
  /** @type {import('../../src/session/launcher.js').Exec} */
  const exec = (bin, args) => {
    calls.push({ bin, args });
    const verb = args[0] === 'image' ? 'inspect' : args[0];
    if (o.fail && args.includes(o.fail)) return { code: 3, out: '' };
    if (verb === 'inspect') return o.created === null || o.created === undefined ? { code: 1, out: '' } : { code: 0, out: o.created + '\n' };
    if (verb === 'ps') return { code: 0, out: o.ps || '' };
    if (verb === 'machine') return { code: 0, out: (o.vm ?? 'running') + '\n' };
    if (verb === 'info') return { code: o.vm === 'stopped' ? 1 : 0, out: '27.0.0\n' };
    if (verb === 'run' && args.includes('--version')) return { code: 0, out: args[args.length - 2] + ' 1.0.0\n' };
    return { code: 0, out: '' };
  };
  return { calls, exec };
}

function sink() {
  const s = { out: '', err: '', io: { out: (/** @type {string} */ t) => { s.out += t; }, err: (/** @type {string} */ t) => { s.err += t; } } };
  return s;
}

/** Podman's {{.Created}} (measured, Podman 5.7.1) for a time. @param {number} ms */
const podmanTime = (ms) => new Date(ms).toISOString().replace('T', ' ').replace(/\.(\d{3})Z$/, '.$1000000 +0000 UTC');

test('the record: two keys, validated; container needs a runtime; scripted answers are validated too', () => {
  assert.deepEqual(validRecord({ session_mode: 'container', container_runtime: 'podman' }), { session_mode: 'container', container_runtime: 'podman' });
  assert.equal(typeof validRecord({ session_mode: 'vm', container_runtime: 'podman' }), 'string');
  assert.equal(typeof validRecord({ session_mode: 'container', container_runtime: 'none' }), 'string');
  assert.equal(typeof validRecord({ session_mode: 'host', container_runtime: 'Pod Man' }), 'string');
  assert.equal(fromEnv({}), null);
  assert.deepEqual(fromEnv({ MHW_SESSION_MODE: 'container', MHW_CONTAINER_RUNTIME: 'docker' }), { session_mode: 'container', container_runtime: 'docker' });
  assert.match(String(fromEnv({ MHW_SESSION_MODE: 'cloud' })), /MHW_SESSION_MODE/);
  assert.deepEqual(readRecord(null), { absent: true });
});

test('the compatibility layer: podman and docker are mapped; any other name is unsupported, named, never guessed', () => {
  assert.deepEqual(Object.keys(ADAPTERS), ['podman', 'docker']);
  assert.deepEqual([...SHARED], ['build', 'run', 'ps', 'stop', 'rm', 'image']);
  for (const name of ['finch', 'nerdctl', 'other', 'constructor']) {
    assert.throws(() => adapterFor(name), (e) => e instanceof UnsupportedRuntime && e.message.includes('"' + name + '"') && /unsupported/.test(e.message));
  }
});

test('an image creation time is read from either runtime\'s format', () => {
  const t = Date.UTC(2026, 11, 9, 17, 24, 47, 708);
  assert.equal(parseCreated('2026-12-09 17:24:47.708097453 +0000 UTC'), t); // Podman 5.7.1, measured
  assert.equal(parseCreated('2026-12-09T17:24:47.708097453Z'), t); // Docker, RFC 3339 (documented)
  assert.equal(parseCreated('2026-12-09T14:24:47.708-03:00'), t);
  assert.equal(parseCreated('yesterday'), null);
});

test('the default mode is the record\'s; --mode overrides it; with no record it is host', { skip: !POSIX && 'POSIX paths' }, () => {
  const b = box(['claude', 'podman']);
  const host = stub();
  // No record: host, the harness on PATH, run with the arguments after --.
  let s = sink();
  assert.equal(main(['--', '--resume'], b.env, { exec: host.exec, io: s.io, platform: 'linux' }), 0, s.err);
  assert.deepEqual(host.calls, [{ bin: path.join(b.dir, 'bin', 'claude'), args: ['--resume'] }]);
  // The record says container: the default goes to the runtime.
  record(b.dir, { session_mode: 'container', container_runtime: 'podman' });
  const c = stub({ created: podmanTime(NOW - DAY) });
  s = sink();
  assert.equal(main(['--issue=620'], b.env, { exec: c.exec, io: s.io, platform: 'linux', now: () => NOW, tty: false, here: b.dir, origin: () => '' }), 0, s.err);
  const run = c.calls.find((x) => x.args[0] === 'run');
  assert.deepEqual(run?.args, ['run', '--rm', '-i', '--name', 'mhw-session-620', '--userns=keep-id:uid=1000,gid=1000', '-e', 'MHW_ISSUE=620',
    '-e', 'CLAUDE_CONFIG_DIR=/home/node/.claude', '-v', 'mhw-login-claude:/home/node/.claude', '-v', 'mhw-login-codex:/home/node/.codex',
    '-v', 'mhw-login-kiro:/home/node/.local/share/kiro-cli', '-v', 'mhw-login-gh:/home/node/.config/gh', IMAGE, 'sh', '-c', START, 'mhw-start', 'claude']);
  assert.equal(run?.bin, path.join(b.dir, 'bin', 'podman'));
  assert.ok(s.err.includes(COPY_COST), 'container mode states what the copy at start costs');
  assert.match(s.err, /^GAP {5}claude managed layer: .* is not on this host/m);
  // --mode=host overrides the recorded container default.
  const h2 = stub();
  s = sink();
  assert.equal(main(['--mode=host'], b.env, { exec: h2.exec, io: s.io, platform: 'linux' }), 0, s.err);
  assert.deepEqual(h2.calls.map((x) => path.basename(x.bin)), ['claude']);
  // ...and --mode=container overrides a host default.
  record(b.dir, { session_mode: 'host', container_runtime: 'podman' });
  const c2 = stub({ created: podmanTime(NOW) });
  // (Kiro CLI starts in a container because #623 recorded it supported; the shipped state, no stub.)
  assert.equal(main(['--mode=container', '--harness=kiro'], b.env, { exec: c2.exec, io: sink().io, platform: 'linux', now: () => NOW, tty: false, origin: () => '' }), 0);
  assert.deepEqual(c2.calls.at(-1)?.args.slice(-6), [IMAGE, 'sh', '-c', START, 'mhw-start', 'kiro-cli']);
});

test('an unmapped runtime exits non-zero, names it and calls it unsupported; nothing runs', { skip: !POSIX && 'POSIX paths' }, () => {
  const b = box(['finch']);
  record(b.dir, { session_mode: 'container', container_runtime: 'finch' });
  const st = stub();
  const s = sink();
  assert.equal(main([], b.env, { exec: st.exec, io: s.io, platform: 'linux' }), 2);
  assert.match(s.err, /container runtime "finch" is unsupported/);
  assert.deepEqual(st.calls, []);
  // The same for a name given on the command line.
  const s2 = sink();
  assert.equal(main(['--mode=container', '--runtime=nerdctl'], b.env, { exec: st.exec, io: s2.io, platform: 'linux' }), 2);
  assert.match(s2.err, /"nerdctl" is unsupported/);
});

test('weekly rebuild: a backdated image is rebuilt with --no-cache; a fresh one is not rebuilt; a missing one is built', { skip: !POSIX && 'POSIX paths' }, () => {
  const b = box(['podman', 'docker']);
  record(b.dir, { session_mode: 'container', container_runtime: 'podman' });
  const opts = (/** @type {ReturnType<typeof stub>} */ st) => ({ exec: st.exec, io: sink().io, platform: 'linux', now: () => NOW, tty: false });
  const builds = (/** @type {ReturnType<typeof stub>} */ st) => st.calls.filter((x) => x.args[0] === 'build').map((x) => x.args);
  const old = stub({ created: podmanTime(NOW - MAX_AGE_MS - 1000) });
  assert.equal(main([], b.env, opts(old)), 0);
  assert.equal(builds(old).length, 1);
  assert.equal(builds(old)[0][1], '--no-cache');
  assert.ok(builds(old)[0].includes('-f') && builds(old)[0].some((a) => a.endsWith('Containerfile')));
  const fresh = stub({ created: podmanTime(NOW - 6 * DAY) });
  assert.equal(main([], b.env, opts(fresh)), 0);
  assert.deepEqual(builds(fresh), []);
  const none = stub({ created: null });
  assert.equal(main([], b.env, opts(none)), 0);
  assert.equal(builds(none).length, 1);
  assert.ok(!builds(none)[0].includes('--no-cache'));
  // Docker's RFC 3339 time reads the same way.
  const dock = stub({ created: new Date(NOW - 8 * DAY).toISOString() });
  assert.equal(main(['--runtime=docker'], b.env, opts(dock)), 0);
  assert.equal(builds(dock)[0][1], '--no-cache');
  assert.ok(dock.calls.every((x) => path.basename(x.bin) === 'docker'));
  // A failed build stops before the session.
  const broken = stub({ created: null, fail: 'build' });
  assert.equal(main([], b.env, opts(broken)), 1);
  assert.ok(!broken.calls.some((x) => x.args[0] === 'run'));
});

test('the smoke test runs each agent harness --version in the image and fails on any non-zero exit', { skip: !POSIX && 'POSIX paths' }, () => {
  const b = box(['podman']);
  const ok = stub({ created: podmanTime(NOW) });
  const s = sink();
  assert.equal(main(['--smoke', '--runtime=podman'], b.env, { exec: ok.exec, io: s.io, platform: 'linux', now: () => NOW }), 0, s.out + s.err);
  assert.deepEqual(ok.calls.filter((x) => x.args[0] === 'run').map((x) => x.args), ['claude', 'codex', 'kiro-cli'].map((c) => ['run', '--rm', IMAGE, c, '--version']));
  const bad = stub({ created: podmanTime(NOW), fail: 'kiro-cli' });
  const s2 = sink();
  assert.equal(main(['--smoke', '--runtime=podman'], b.env, { exec: bad.exec, io: s2.io, platform: 'linux', now: () => NOW }), 1);
  assert.match(s2.out, /^FAIL {4}kiro-cli --version/m);
});

test('macOS: a stopped virtual machine is named with the runtime\'s own hint; a second session on one issue is refused', { skip: !POSIX && 'POSIX paths' }, () => {
  const b = box(['podman', 'docker']);
  record(b.dir, { session_mode: 'container', container_runtime: 'podman' });
  for (const [name, hint] of [['podman', /podman machine start/], ['docker', /Docker Desktop/]]) {
    const st = stub({ vm: 'stopped' });
    const s = sink();
    assert.equal(main(['--runtime=' + name], b.env, { exec: st.exec, io: s.io, platform: 'darwin' }), 1);
    assert.match(s.err, /** @type {RegExp} */ (hint));
    assert.ok(!st.calls.some((x) => ['build', 'run'].includes(x.args[0])));
  }
  const busy = stub({ created: podmanTime(NOW), ps: 'mhw-session-7\n' });
  const s = sink();
  assert.equal(main(['--issue=7'], b.env, { exec: busy.exec, io: s.io, platform: 'linux', now: () => NOW }), 1);
  assert.match(s.err, /already running \(mhw-session-7\)/);
  assert.ok(!busy.calls.some((x) => x.args[0] === 'run'));
});

test('usage: bad values are refused; an unreadable record is refused, never read as host', { skip: !POSIX && 'POSIX paths' }, () => {
  for (const bad of [['--mode=vm'], ['--harness=gemini'], ['--issue=abc'], ['--stop'], ['--wat']]) assert.ok('err' in parseArgs(bad), bad.join(' '));
  const b = box(['claude']);
  fs.writeFileSync(path.join(recordDir(b.env), SESSION_FILE), '{"session_mode": "container"}');
  const s = sink();
  assert.equal(main([], b.env, { exec: stub().exec, io: s.io, platform: 'linux' }), 2);
  assert.match(s.err, /container_runtime is not a runtime name/);
  // The record is in the local overlay of the data directory, whichever overlay a command was given.
  assert.equal(recordDir({ HOME: '/h' }), '/h/.local/share/personal-multi-harness-workstation-configuration/local-overlay');
  assert.equal(recordDir({ HOME: '/h', XDG_DATA_HOME: '/x' }), '/x/personal-multi-harness-workstation-configuration/local-overlay');
});

test('--stop --issue=N stops that issue\'s container and builds nothing', { skip: !POSIX && 'POSIX paths' }, () => {
  const b = box(['podman']);
  const st = stub({ created: null });
  assert.equal(main(['--stop', '--issue=7', '--runtime=podman'], b.env, { exec: st.exec, io: sink().io, platform: 'linux' }), 0);
  assert.deepEqual(st.calls.map((x) => x.args), [['stop', 'mhw-session-7']]);
});

test('the login volumes: one per agent harness and one for gh, each on its Linux login directory, and nothing else of the home', { skip: !POSIX && 'POSIX paths' }, () => {
  assert.deepEqual(LOGIN_VOLUMES, { claude: 'mhw-login-claude', codex: 'mhw-login-codex', kiro: 'mhw-login-kiro', gh: 'mhw-login-gh' });
  assert.deepEqual(Object.keys(LOGIN_TARGETS), Object.keys(LOGIN_VOLUMES));
  const b = box(['podman']);
  record(b.dir, { session_mode: 'container', container_runtime: 'podman' });
  const st = stub({ created: podmanTime(NOW) });
  const s = sink();
  assert.equal(main(['--issue=622'], b.env, { exec: st.exec, io: s.io, platform: 'linux', now: () => NOW, tty: false, here: b.dir, origin: () => '' }), 0, s.err);
  const args = st.calls.find((x) => x.args[0] === 'run')?.args || [];
  const mounts = args.flatMap((a, i) => (args[i - 1] === '-v' ? [a] : []));
  // An empty host: no firewall layer, so the mounts are the four login volumes, each a name, never a host path.
  assert.deepEqual(mounts, Object.entries(LOGIN_VOLUMES).map(([h, v]) => v + ':' + LOGIN_TARGETS[h]));
  assert.ok(!args.some((a) => /^--network|^--net=/.test(a)), 'no network argument: the runtime default, open egress');
  for (const [h, v] of Object.entries(LOGIN_VOLUMES)) assert.ok(s.err.includes('LOGIN   ' + h + ': volume ' + v + ' at ' + LOGIN_TARGETS[h]), h);
  assert.ok(s.err.includes(EGRESS) && /does not guard against exfiltration/.test(EGRESS), 'open egress is stated before the session starts');
  assert.match(s.err, /^GAP {5}no repository to clone/m);
  assert.match(s.err, /^GAP {5}outbound fixed-pattern check: .* a git push from the container is refused$/m);
});

test('the clone: --repo, else the origin here, goes in as MHW_REPO; a GitHub SSH address is cloned over HTTPS', { skip: !POSIX && 'POSIX paths' }, () => {
  assert.equal(cloneUrl('git@github.com:tedeuxx/mhw.git'), 'https://github.com/tedeuxx/mhw.git');
  assert.equal(cloneUrl('ssh://git@github.com/tedeuxx/mhw.git'), 'https://github.com/tedeuxx/mhw.git');
  assert.equal(cloneUrl('https://github.com/tedeuxx/mhw.git'), 'https://github.com/tedeuxx/mhw.git');
  for (const bad of ['', '--upload-pack=x', 'a b', 'x\ny']) assert.equal(cloneUrl(bad), '', JSON.stringify(bad));
  assert.ok('err' in parseArgs(['--repo=--upload-pack=touch']));
  // A3: the userinfo of a URL (a synthetic user and password) is dropped before it is printed or passed in.
  const secret = 'pw' + 'Q'.repeat(12);
  assert.equal(cloneUrl('https://someone:' + secret + '@example.invalid/o/r.git'), 'https://example.invalid/o/r.git');
  assert.equal(cloneUrl('https://' + secret + '@github.com/o/r.git'), 'https://github.com/o/r.git');
  const atInPath = 'https://example.invalid/o/r' + String.fromCharCode(64) + 'v1.git'; // built at run time: no address-shaped literal
  assert.equal(cloneUrl(atInPath), atInPath, 'an @ in the path is kept');
  const b = box(['podman']);
  record(b.dir, { session_mode: 'container', container_runtime: 'podman' });
  const run = (/** @type {string[]} */ argv, /** @type {string} */ origin) => {
    const st = stub({ created: podmanTime(NOW) });
    const s = sink();
    assert.equal(main(argv, b.env, { exec: st.exec, io: s.io, platform: 'linux', now: () => NOW, tty: false, here: b.dir, origin: () => origin }), 0, s.err);
    return { args: st.calls.find((x) => x.args[0] === 'run')?.args || [], err: s.err };
  };
  const given = run(['--repo=https://example.invalid/r.git'], 'git@github.com:o/other.git');
  assert.ok(given.args.includes('MHW_REPO=https://example.invalid/r.git'));
  assert.match(given.err, /^CLONE {3}https:\/\/example\.invalid\/r\.git fresh into \/home\/node\/work inside the container/m);
  const origin = run([], 'git@github.com:o/r.git');
  assert.ok(origin.args.includes('MHW_REPO=https://github.com/o/r.git'));
  const withUser = run([], 'https://someone:' + secret + '@example.invalid/o/r.git');
  assert.ok(withUser.args.includes('MHW_REPO=https://example.invalid/o/r.git'));
  assert.ok(!(withUser.args.join(' ') + withUser.err).includes(secret), 'the password is neither printed nor passed in');
  // The clone is in the container's own layer: no mount lands on the work directory or above it.
  assert.ok(!origin.args.some((a, i) => origin.args[i - 1] === '-v' && /:\/home\/node(?:\/work)?(?::|$)/.test(a)));
});

test('the outbound check: placed read-only when mhw install placed it, and the start points git at it before any push', { skip: !POSIX && 'POSIX paths' }, () => {
  const b = box(['podman']);
  record(b.dir, { session_mode: 'container', container_runtime: 'podman' });
  const data = path.join(b.dir, 'data', 'personal-multi-harness-workstation-configuration');
  fs.mkdirSync(path.join(data, 'pattern-check'), { recursive: true });
  fs.writeFileSync(path.join(data, 'clipboard.conf'), '');
  fs.writeFileSync(path.join(b.dir, 'pre-push.js'), '');
  const st = stub({ created: podmanTime(NOW) });
  const s = sink();
  assert.equal(main(['--repo=https://example.invalid/r.git'], b.env, { exec: st.exec, io: s.io, platform: 'linux', now: () => NOW, tty: false, here: b.dir }), 0, s.err);
  const args = st.calls.find((x) => x.args[0] === 'run')?.args || [];
  for (const [host, target] of [[path.join(data, 'pattern-check'), OUTBOUND_IN.check], [path.join(data, 'clipboard.conf'), OUTBOUND_IN.conf],
    [path.join(b.dir, 'pre-push.js'), OUTBOUND_IN.prePush]]) assert.ok(args.includes(host + ':' + target + ':ro'), target);
  assert.doesNotMatch(s.err, /^GAP {5}outbound/m);
  // The start: git's hooks path is the pre-push hook running the adapter, written before the clone and the session.
  const hook = START.indexOf('core.hooksPath /home/node/.mhw/git-hooks');
  assert.ok(hook > 0 && START.includes('node ' + OUTBOUND_IN.prePush + ' "$@"'), 'the pre-push hook runs the adapter');
  assert.ok(hook < START.indexOf('git clone') && START.indexOf('git clone') < START.indexOf('exec "$@"'));
  assert.ok(START.includes("credential.https://github.com.helper '!gh auth git-credential'"));
});

test('the start visits every login volume CLEARED names, and strips the per-project grants from Claude Code\'s .claude.json', () => {
  // A1: the loop over the volumes names every harness CLEARED lists, gh included.
  const loop = /for h in ([a-z ]+); do case/.exec(START);
  assert.ok(loop, 'the start loops over the login volumes');
  assert.deepEqual(loop[1].trim().split(/\s+/).sort(), Object.keys(CLEARED).sort());
  // A2: the strip runs on the volume's .claude.json, after the copy and before the clone and the session.
  const strip = START.indexOf(CLAUDE_JSON + ';');
  assert.ok(strip > START.indexOf('cp -Rf') && strip < START.indexOf('git clone'), 'the strip sits between the copy and the clone');
  for (const k of PROJECT_KEYS) assert.ok(START.includes('"' + k + '"'), k);
  assert.deepEqual([...PROJECT_KEYS], ['mcpServers', 'allowedTools', 'hasTrustDialogAccepted']);
});

// Kiro CLI in container mode (#623): the recorded state decides, with a stub runtime for each branch.
test('Kiro CLI in container mode ships supported (the owner\'s measurement, 2026-12-12), and only supported lets it start', () => {
  assert.deepEqual(KIRO_CONTAINER_STATES, ['unmeasured', 'refused', 'supported']);
  assert.equal(KIRO_CONTAINER, 'supported', 'the owner measured the login and its survival once (#623)');
  for (const h of Object.keys(HARNESSES).filter((x) => x !== 'kiro')) assert.equal(containerRefusal(h, 'refused'), '', h);
  assert.equal(containerRefusal('kiro', 'supported'), '');
  for (const s of ['unmeasured', 'refused', 'Supported', '']) assert.match(containerRefusal('kiro', s), /#623/, JSON.stringify(s));
});

/** One container-mode start with a stub runtime and a given Kiro CLI state. @param {string[]} argv @param {string} [state] */
function kiroStart(argv, state) {
  const b = box(['podman', 'kiro-cli']);
  record(b.dir, { session_mode: 'container', container_runtime: 'podman' });
  const st = stub({ created: podmanTime(NOW) });
  const s = sink();
  const code = main(argv, b.env, { exec: st.exec, io: s.io, platform: 'linux', now: () => NOW, tty: false, here: b.dir, origin: () => '',
    ...(state === undefined ? {} : { kiroContainer: state }) });
  return { code, calls: st.calls, err: s.err };
}

for (const state of ['unmeasured', 'refused']) {
  test('Kiro CLI, ' + state + ': --mode=container is refused naming #623, and nothing runs', { skip: !POSIX && 'POSIX paths' }, () => {
    for (const argv of [['--harness=kiro'], ['--harness=kiro', '--mode=container', '--issue=623'], ['--harness=kiro', '--dry-run']]) {
      const r = kiroStart(argv, state);
      assert.equal(r.code, 2, argv.join(' '));
      assert.match(r.err, /^mhw session: Kiro CLI is not supported in container mode: .*#623, https:\/\/github\.com\/tedeuxx\/mhw\/issues\/623.*--mode=host\n$/);
      assert.deepEqual(r.calls, [], 'no runtime command, no image build, no container');
    }
    const host = kiroStart(['--harness=kiro', '--mode=host', '--dry-run'], state);
    assert.equal(host.code, 0, 'host mode is untouched');
    const smoke = kiroStart(['--smoke', '--harness=kiro', '--runtime=podman'], state);
    assert.equal(smoke.code, 0, '--smoke still runs kiro-cli --version');
    assert.ok(smoke.calls.some((c) => c.args.join(' ') === ['run', '--rm', IMAGE, 'kiro-cli', '--version'].join(' ')));
    assert.equal(kiroStart(['--harness=claude'], state).code, 0, 'another agent harness is untouched');
  });
}

for (const state of [undefined, 'supported']) {
  test('Kiro CLI, ' + (state || 'the shipped state') + ': --mode=container starts kiro-cli in the container', { skip: !POSIX && 'POSIX paths' }, () => {
    const r = kiroStart(['--harness=kiro', '--issue=623'], state);
    assert.equal(r.code, 0, r.err);
    assert.doesNotMatch(r.err, /not supported in container mode/);
    const run = r.calls.find((c) => c.args[0] === 'run')?.args || [];
    assert.equal(run[run.length - 1], 'kiro-cli', 'the session command is kiro-cli');
    assert.ok(run.includes('mhw-login-kiro:' + LOGIN_TARGETS.kiro), 'on its login volume');
  });
}
