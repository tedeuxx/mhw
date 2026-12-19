// The local pass (#442, ADR-0068): test/portable/run.js, its Containerfile and its boundary.
//   boundary:   boundary.json lists exactly the files macosFiles() derives, each with a reason; the
//               derivation is calibrated on a throwaway tree (a file naming darwin, one importing a helper
//               that does, a plain one, a transcript under test/golden).
//   pins:       the Containerfile's base is pinned by digest (a tag-only base reads as unpinned), and its
//               Node, the host leg's Node and every setup-node step of the tests workflow name one version.
//   marker:     lines 1 and 2 are read strictly; a fenced, indented or abbreviated one names no head.
//   end to end: run() against a stub runtime and a stub Node, in a throwaway repository: a pass writes the
//               marker naming HEAD; a failed leg, an emulated container, a wrong host Node, a stale boundary
//               and a non-macOS host write none, and a stale marker file is removed.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT, BOUNDARY, CONTAINERFILE, ENVELOPE, HOST_NODE, byteOrder, macosFiles, containerfilePins, workflowNodePins, formatMarker, markerHead, summary, pickRuntime, parseArgs, run } from './run.js';
import { which } from '../helpers/home.js';

const GIT = which('git');
const POSIX = process.platform !== 'win32';
const work = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'mhw-442-')));
after(() => fs.rmSync(work, { recursive: true, force: true }));

/** @param {string} dir @param {Record<string, string>} files */
function tree(dir, files) {
  for (const [rel, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), text);
  }
  return dir;
}

test('boundary.json lists exactly the derived macOS-specific files, each once and with a reason', () => {
  const b = JSON.parse(fs.readFileSync(BOUNDARY, 'utf8'));
  const listed = b.macos.map((/** @type {{ path: string }} */ e) => e.path);
  assert.equal(new Set(listed).size, listed.length, 'a path is listed twice');
  for (const e of b.macos) assert.ok(typeof e.reason === 'string' && e.reason.trim().length > 10, 'no reason for ' + e.path);
  assert.deepEqual([...listed].sort(byteOrder), macosFiles(ROOT));
  for (const e of b.not_run_locally) assert.ok(e.what && e.reason);
});

test('the derivation: darwin named directly or through a test-local import, nothing else', () => {
  const root = tree(fs.mkdtempSync(path.join(work, 'derive-')), {
    'test/a/direct.test.js': "const D = process.platform === 'darwin';\n",
    'test/a/helper.js': "export const x = os.type() === 'Darwin';\n",
    'test/a/deep.js': "export * from './helper.js';\n",
    'test/a/via.test.js': "import { x } from './deep.js';\n",
    'test/a/dynamic.test.js': "await import('./helper.js');\n",
    'test/a/plain.test.js': "import { y } from '../../src/z.js';\n",
    'src/z.js': "export const y = process.platform === 'darwin';\n",
    'test/a/cycle-a.js': "import './cycle-b.js';\n",
    'test/a/cycle-b.js': "import './cycle-a.js';\n",
    'test/a/cycle.test.js': "import './cycle-a.js';\n",
    'test/golden/S1/case.test.js': 'darwin\n',
  });
  const want = ['test/a/direct.test.js', 'test/a/dynamic.test.js', 'test/a/via.test.js'];
  assert.deepEqual(macosFiles(root), want);
  // A relative root keeps the transitive match (via.test.js): the walk and the import targets must be in
  // one form (the harness-engineer lens on PR #666, A2).
  assert.deepEqual(macosFiles(path.relative(process.cwd(), root) || '.'), want);
});

test('the derived list is in byte order, not locale order', () => {
  const root = tree(fs.mkdtempSync(path.join(work, 'order-')), {
    'test/a/a.test.js': "'darwin';\n",
    'test/a/B.test.js': "'darwin';\n",
    'test/a/c.test.js': "'darwin';\n",
  });
  // Byte order puts the capital first; a locale comparator would not.
  assert.deepEqual(macosFiles(root), ['test/a/B.test.js', 'test/a/a.test.js', 'test/a/c.test.js']);
  assert.deepEqual(['b', 'a', 'B'].sort(byteOrder), ['B', 'a', 'b']);
});

test('the Containerfile pins its base by digest and one Node version agrees everywhere', () => {
  const pins = containerfilePins(fs.readFileSync(CONTAINERFILE, 'utf8'));
  assert.match(pins.digest, /^sha256:[0-9a-f]{64}$/, 'the base is not pinned by digest: ' + pins.base);
  assert.match(pins.base, /^docker\.io\/library\/ubuntu@sha256:/);
  for (const a of ['arm64', 'x64']) {
    assert.match(/** @type {Record<string, string>} */ (pins.sha256)[a], /^[0-9a-f]{64}$/, 'linux ' + a);
    assert.match(/** @type {Record<string, string>} */ (HOST_NODE.sha256)[a], /^[0-9a-f]{64}$/, 'darwin ' + a);
  }
  const wf = workflowNodePins(fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'tests.yml'), 'utf8'));
  assert.ok(wf.length > 0, 'no node-version pin read from tests.yml');
  assert.deepEqual([...new Set(wf)], [pins.node]);
  assert.equal(HOST_NODE.version, pins.node);
  // Calibration: a tag-only base, and a digest that is not one, read as unpinned.
  assert.equal(containerfilePins('FROM docker.io/library/ubuntu:24.04\n').digest, '');
  assert.equal(containerfilePins('FROM ubuntu@sha256:abc\n').digest, '');
  assert.deepEqual(workflowNodePins('      - uses: x\n        with:\n          node-version: 26.13.1\n      node-version: "24"\n'), ['26.13.1', '24']);
});

test('the marker: lines 1 and 2 are read strictly', () => {
  const head = 'a'.repeat(40);
  const body = formatMarker({ head, container: 'c', host: 'h' });
  assert.equal(body.split('\n')[0], ENVELOPE);
  assert.equal(markerHead(body), head);
  assert.equal(markerHead(body.replace(/\n/g, '\r\n')), head);
  assert.equal(markerHead('```\n' + body), '');
  assert.equal(markerHead('  ' + body), '');
  assert.equal(markerHead(ENVELOPE + '\nhead: ' + head.slice(0, 12) + '\n'), '');
  assert.equal(markerHead(ENVELOPE + '\nhead: `' + head + '`\n'), '');
  assert.equal(markerHead(ENVELOPE + '\n\nhead: ' + head + '\n'), '');
});

test('the local pass left the review gate (#699, ADR-0068 superseded) and stays an optional run', () => {
  const p = JSON.parse(fs.readFileSync(path.join(ROOT, 'workspace', 'session-policy.json'), 'utf8'));
  assert.ok(!('local_pass' in p), 'the delivery policy no longer declares a local pass');
  const brief = fs.readFileSync(path.join(ROOT, 'method', 'agents', 'quality-assurance.md'), 'utf8');
  // The gate's precondition is struck, and the brief says the run is optional.
  assert.match(brief, /^### ~~Where the repository declares a local pass, its marker must name the head \(#442, ADR-0068\)~~ — the local pass left the gate \(#699\)$/m);
  const live = brief.replace(/~~[\s\S]*?~~/g, '');
  assert.ok(!live.includes('the criterion is unmet'), 'no live sentence makes a missing marker a finding');
  assert.ok(live.split(/\s+/).join(' ').includes('**`node test/portable/run.js` stays available as an optional run**'));
  const route = fs.readFileSync(path.join(ROOT, 'workspace', 'README.md'), 'utf8').replace(/~~[\s\S]*?~~/g, '').split(/\s+/).join(' ');
  assert.ok(route.includes('**The local pass is optional since #699**'));
  assert.ok(!route.includes('the review gate requires a marker'));
  // The command it names still exists and still writes the envelope the old gate read.
  assert.ok(fs.existsSync(path.join(ROOT, 'test', 'portable', 'run.js')));
  assert.equal(ENVELOPE, '<!-- local-pass: portable-suite -->');
});

test('summary reads the last node:test counts', () => {
  assert.deepEqual(summary('ℹ tests 3\nℹ pass 2\nℹ fail 1\n# tests 9\n# pass 9\n# fail 0\n'), { tests: 9, pass: 9, fail: 0 });
});

test('arguments and runtimes: an unmapped runtime is named and refused, never guessed', () => {
  assert.deepEqual(parseArgs(['--runtime=docker']), { runtime: 'docker' });
  assert.match(String(parseArgs(['--bogus']).error), /unknown argument: --bogus/);
  const r = pickRuntime('nerdctl', { PATH: '' });
  assert.ok('error' in r && /unsupported container runtime: nerdctl/.test(r.error));
  const r2 = pickRuntime(undefined, { PATH: '', CONTAINER_RUNTIME: 'lima' });
  assert.ok('error' in r2 && /unsupported container runtime: lima/.test(r2.error));
  const r3 = pickRuntime(undefined, { PATH: '' });
  assert.ok('error' in r3 && /no container runtime on PATH/.test(r3.error));
});

// ------------------------------------------------------------------------------------------- end to end

const RUNTIME_STUB = `#!/bin/sh
case "$1" in
  --version) echo "podman version 9.9.9"; exit 0 ;;
  image) exit 1 ;;
  build) echo built >> "$STUB_LOG"; exit 0 ;;
  run)
    for last; do :; done
    cat > /dev/null
    echo "run $*" >> "$STUB_LOG"
    echo "portable-suite: \${STUB_UNAME:-aarch64} v26.13.1 $last"
    printf 'ℹ tests 3\\nℹ pass 3\\nℹ fail 0\\nℹ skipped 0\\n'
    exit "\${STUB_EXIT:-0}" ;;
esac
exit 64
`;

// The host leg scrubs its environment, so the stub Node carries its version and log path in its text.
/** @param {string} version @param {string} log */
const nodeStub = (version, log) => `#!/bin/sh
case "$1" in
  --version) echo "${version}"; exit 0 ;;
  --test) echo "host $*" >> "${log}"; printf 'ℹ tests 2\\nℹ pass 2\\nℹ fail 0\\n'; exit 0 ;;
esac
case "$2" in ci) exit 0 ;; esac
exit 64
`;

/**
 * A throwaway repository with one commit, a stub runtime and a stub Node.
 * @param {string} [boundary] @param {string} [hostNode] @param {Record<string, string>} [extra] more files
 */
function fixture(boundary = '{"macos": [], "not_run_locally": []}', hostNode = 'v26.13.1', extra = {}) {
  const dir = fs.mkdtempSync(path.join(work, 'e2e-'));
  const repo = tree(path.join(dir, 'repo'), {
    'test/portable/boundary.json': boundary,
    'test/portable/Containerfile': 'FROM docker.io/library/ubuntu@sha256:' + '0'.repeat(64) + '\nARG NODE_VERSION=26.13.1\n',
    'README.md': 'x\n',
    ...extra,
  });
  const g = (/** @type {string[]} */ ...a) => assert.equal(spawnSync(/** @type {string} */ (GIT), ['-C', repo, ...a], { encoding: 'utf8' }).status, 0, a.join(' '));
  g('init', '-q');
  g('add', '-A');
  g('-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'one');
  const head = spawnSync(/** @type {string} */ (GIT), ['-C', repo, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).stdout.trim();
  const bin = tree(path.join(dir, 'bin'), { podman: RUNTIME_STUB });
  fs.chmodSync(path.join(bin, 'podman'), 0o755);
  const log = path.join(dir, 'stub.log');
  const node = tree(path.join(dir, 'node'), { 'bin/node': nodeStub(hostNode, log) });
  fs.chmodSync(path.join(node, 'bin', 'node'), 0o755);
  fs.writeFileSync(log, '');
  const marker = path.join(dir, 'marker.md');
  return { dir, repo, head, bin, node, log, marker };
}

/** @param {ReturnType<typeof fixture>} f @param {Record<string, string>} [extra] @param {{ platform?: string }} [o] */
async function go(f, extra = {}, o = {}) {
  let out = '';
  const code = await run({
    root: f.repo, marker: f.marker, hostNode: f.node, platform: o.platform || 'darwin', arch: 'arm64',
    env: { PATH: f.bin + path.delimiter + (process.env.PATH || ''), STUB_LOG: f.log, ...extra },
    log: (s) => { out += s; },
  });
  return { code, out };
}

const e2eSkip = (!POSIX && 'POSIX stubs') || (!GIT && 'git is not on PATH') || false;

test('end to end: a boundary listed in another order than the derivation is accepted', { skip: e2eSkip }, async () => {
  const f = fixture(JSON.stringify({ macos: [{ path: 'test/z.test.js', reason: 'r' }, { path: 'test/B.test.js', reason: 'r' }, { path: 'test/a.test.js', reason: 'r' }], not_run_locally: [] }),
    'v26.13.1', { 'test/z.test.js': "'darwin';\n", 'test/B.test.js': "'darwin';\n", 'test/a.test.js': "'darwin';\n" });
  const r = await go(f);
  assert.equal(r.code, 0, r.out);
  assert.match(fs.readFileSync(f.log, 'utf8'), /^host --test test\/z\.test\.js test\/B\.test\.js test\/a\.test\.js$/m);
});

test('end to end: both legs pass and the marker names HEAD', { skip: e2eSkip }, async () => {
  const f = fixture();
  const r = await go(f);
  assert.equal(r.code, 0, r.out);
  const body = fs.readFileSync(f.marker, 'utf8');
  assert.equal(markerHead(body), f.head);
  assert.match(body, /^container: linux\/arm64, ubuntu@sha256:0{64}, node v26\.13\.1, podman version 9\.9\.9: tests 3, pass 3, fail 0, skipped 0$/m);
  assert.match(body, /^host: darwin\/arm64, node v26\.13\.1, 0 macOS-specific files: tests 2, pass 2, fail 0, skipped \?$/m);
  const log = fs.readFileSync(f.log, 'utf8');
  assert.match(log, /^built$/m);
  assert.match(log, new RegExp('^run run --rm -i localhost/mhw-portable-suite:[0-9a-f]{12} sh -euc .* ' + f.head + '$', 'ms'));
  assert.match(log, /^host --test$/m);
});

test('end to end: no marker when a leg fails, the container is emulated, or the host Node is not the pin; a stale one is removed', { skip: e2eSkip }, async () => {
  for (const [extra, hostNode, want] of /** @type {[Record<string, string>, string, RegExp][]} */ ([
    [{ STUB_EXIT: '1' }, 'v26.13.1', /the portable leg failed \(exit 1\)/],
    [{ STUB_UNAME: 'x86_64' }, 'v26.13.1', /ran on x86_64 and the host is arm64: an emulated run is refused/],
    [{}, 'v25.9.0', /the host Node is v25\.9\.0, and CI pins v26\.13\.1/],
  ])) {
    const f = fixture(undefined, hostNode);
    fs.writeFileSync(f.marker, 'stale');
    const r = await go(f, extra);
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, want);
    assert.equal(fs.existsSync(f.marker), false, 'a marker survived: ' + JSON.stringify(extra));
  }
});

test('end to end: a non-macOS host and a stale boundary are refused before anything runs', { skip: e2eSkip }, async () => {
  const f = fixture();
  const r = await go(f, {}, { platform: 'linux' });
  assert.equal(r.code, 2);
  assert.match(r.out, /runs on macOS, and this host is linux; .*optional since #699/);
  const g = fixture('{"macos": [{"path": "test/gone.test.js", "reason": "x"}], "not_run_locally": []}');
  const r2 = await go(g);
  assert.equal(r2.code, 2);
  assert.match(r2.out, /boundary\.json does not list the derived macOS-specific files/);
  assert.equal(fs.readFileSync(f.log, 'utf8') + fs.readFileSync(g.log, 'utf8'), '');
});
