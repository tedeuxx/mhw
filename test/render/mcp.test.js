// src/render/mcp.js (#484, S13 of #470): the cases of the deleted global/mcp/mcp_render_test.py, as
// node:test. Throwaway HOMEs only; every server, command and value is SYNTHETIC and every credential-like
// value is generated at run time. No test runs the real `security` binary or reads a real Keychain: the
// keychain case runs the launcher through test/helpers/mcp-launch-driver.js on the Node security stub.
// The active set and its connection check are Node since #485 (S14): their cases are test/mcp/active.test.js,
// test/mcp/connect.test.js and the S14 transcripts, test/mcp/active-golden.test.js.
import { test, after, describe as group } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { throwawayHome, which } from '../helpers/home.js';
import { mcpHomes } from '../helpers/mcp-home.js';
import * as M from '../../src/render/mcp.js';
import { readGolden } from '../helpers/golden.js';
import { CASES, PROJECT, put, putJson, sourceDoc as baseSourceDoc, renderedBefore } from './mcp-cases.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const RENDER = path.join(ROOT, 'src', 'render', 'mcp.js');
const NODE = process.execPath;
const POSIX = process.platform !== 'win32';
const DARWIN = process.platform === 'darwin';
const GIT = which('git');
const STUB = path.join(ROOT, 'test', 'helpers', 'security-stub.js');
const DRIVER = path.join(ROOT, 'test', 'helpers', 'mcp-launch-driver.js');
// The parity cases include the active set's, which is not applied on Windows.
const noPy = !POSIX && 'POSIX only';
const STAMP = 'release: v0.0.0-test; commit: synthetic';
const box = throwawayHome('mcp-render');
after(() => box.cleanup());
const BASE = box.dir;
const synth = (/** @type {string} */ label = 'synthetic') => label + '-' + crypto.randomBytes(12).toString('hex');

// A fake stdio server: writes the sha256 of one environment variable to a file, so a test can show the
// launched server received a secret without the value being written anywhere by the test.
const FAKE_SERVER = path.join(BASE, 'fake-server.mjs');
fs.writeFileSync(FAKE_SERVER, "import fs from 'node:fs'; import c from 'node:crypto';\n"
  + "fs.writeFileSync(process.argv[2], c.createHash('sha256').update(process.env[process.argv[3]] || '').digest('hex'));\n");
const OUT = path.join(BASE, 'out-env.txt');
const sha = (/** @type {string} */ s) => crypto.createHash('sha256').update(s).digest('hex');

/** @param {Record<string, unknown>} [extra] */
function sourceDoc(extra = {}) {
  const d = baseSourceDoc(extra);
  /** @type {any} */ (d.servers)['fake-secret'] = { command: NODE, args: [FAKE_SERVER, OUT, 'FAKE_API_TOKEN'], secrets: { FAKE_API_TOKEN: 'env:FAKE_SRC_VAR' } };
  return d;
}

const { mkHome, data, targets, writeSource, cleanEnv, run } = mcpHomes(BASE, RENDER);
/** @param {string} p */
const read = (p) => fs.readFileSync(p, 'utf8');
/** @param {string} p */
const jload = (p) => JSON.parse(read(p));
/** @param {string} h */
function fingerprint(h) {
  /** @type {Record<string, string>} */
  const out = {};
  /** @param {string} d */
  const walk = (d) => {
    for (const n of fs.readdirSync(d)) {
      const p = path.join(d, n);
      if (fs.lstatSync(p).isDirectory()) walk(p);
      else out[p] = sha(fs.readFileSync(p).toString('base64'));
    }
  };
  walk(h);
  return out;
}
/** @param {string} h */
function allBytes(h) {
  /** @type {Buffer[]} */
  const b = [];
  /** @param {string} d */
  const walk = (d) => {
    for (const n of fs.readdirSync(d)) {
      const p = path.join(d, n);
      if (fs.lstatSync(p).isDirectory()) walk(p);
      else b.push(fs.readFileSync(p));
    }
  };
  walk(h);
  return Buffer.concat(b);
}
/** @param {string} p */
const mode = (p) => fs.statSync(p).mode & 0o777;
const policyEntry = () => M.entry('claude-code', M.get(M.loadPolicy(), 'servers').get('chrome-devtools'));
/** A Map tree as plain JSON. @param {unknown} v */
const plain = (v) => JSON.parse(JSON.stringify(v, (_k, x) => (x instanceof Map ? Object.fromEntries(x) : x)));
/** @param {string} h @param {string} m @param {string[]} more @param {Record<string, string>} [env] */
const policy = (h, m, more = [], env = undefined) => run(h, ['--policy', '--mode=' + m, '--stamp=' + STAMP, ...more], env);
const { manifest } = mcpHomes(BASE, RENDER);
/** The definition is read by the active set only (#759). @param {string} h @param {string[]} [more] */
const reads = (h, more = []) => run(h, ['--active', '--mode=check', '--stamp=' + STAMP, ...more]);
/** The launcher's installed copy, as a declaration outside mhw starts it, after an install. @param {string} h @param {string} source @param {string[]} [pre] */
function declaredLaunch(h, source, pre = []) {
  assert.equal(policy(h, 'install').code, 0);
  return [path.join(data(h), M.LAUNCHER_NAME), ...pre, '--secret', 'FAKE_API_TOKEN=' + source, '--', NODE, FAKE_SERVER, OUT, 'FAKE_API_TOKEN'];
}

// ------------------------------------------------------------------------------------------ definition

group('the definition', () => {
  const EXAMPLE = path.join(ROOT, 'global', 'mcp', 'mcp-servers.example.json');
  const SCHEMA = path.join(ROOT, 'global', 'mcp', 'mcp-servers.schema.json');

  test('the example is valid on macOS and Linux; keychain: alone is refused off macOS (#749)', () => {
    const doc = jload(EXAMPLE);
    assert.deepEqual(M.validate(doc, 'darwin'), []);
    assert.deepEqual(M.validate(doc, 'linux'), []);
    doc.servers['example-weather'].secrets.EXAMPLE_WEATHER_API_KEY = 'keychain:example.weather';
    assert.ok(M.validate(doc, 'linux').some((e) => e.includes('keychain: is macOS only')));
    assert.ok(M.validate(doc, 'win32').some((e) => e.includes('secrets are not supported on Windows')));
  });

  test('the example carries no real-looking names', () => {
    const doc = jload(EXAMPLE);
    assert.ok(Object.keys(doc.servers).every((n) => n.startsWith('example-')));
    assert.ok(Object.values(doc.servers).every((s) => /** @type {any} */ (s).description.startsWith('SYNTHETIC')));
  });

  test('the schema and the renderer agree on the vocabulary', () => {
    const s = jload(SCHEMA);
    assert.deepEqual(new Set(Object.keys(s.properties)), M.SOURCE_KEYS);
    assert.deepEqual(new Set(Object.keys(s.$defs.server.properties)), M.SERVER_KEYS);
    assert.deepEqual(s.$defs.server.properties.surfaces.items.enum, [...M.SURFACES]);
    assert.deepEqual(new Set(Object.keys(s.properties.active_set.properties)), M.ACTIVE_KEYS);
  });

  test('each invalid definition is refused', () => {
    /** @type {Record<string, unknown>} */
    const cases = {
      'bad name': { 'bad name': { command: 'x' } },
      'unknown key': { s: { command: 'x', commandd: 'y' } },
      'credential-named env': { s: { command: 'x', env: { SERVICE_API_KEY: 'v' } } },
      'credential flag in args': { s: { command: 'x', args: ['--auth-token=v'] } },
      'control character': { s: { command: 'x', args: ['a\nb'] } },
      'bad secret source': { s: { command: 'x', secrets: { T: 'file:/x' } } },
      'both env and secret': { s: { command: 'x', env: { T: 'v' }, not_secret: ['T'], secrets: { T: 'env:V' } } },
      'unknown surface': { s: { command: 'x', surfaces: ['vim'] } },
      'empty command': { s: { command: ' ' } },
      'not an object': { s: 3 },
      'args not strings': { s: { command: 'x', args: [1] } },
      'env not strings': { s: { command: 'x', env: { A: 1 } } },
      'secrets not strings': { s: { command: 'x', secrets: [] } },
      'not_secret not strings': { s: { command: 'x', not_secret: 'A' } },
      'bad env name': { s: { command: 'x', env: { '1A': 'v' } } },
      'bad secret name': { s: { command: 'x', secrets: { '1A': 'env:V' } } },
      'bad keychain service': { s: { command: 'x', secrets: { A_TOKEN: 'keychain:' } } },
      'bad env source': { s: { command: 'x', secrets: { A_TOKEN: 'env:BAD-NAME' } } },
      'credential-looking command': { s: { command: 'https://u:' + 'pw'.repeat(6) + '@h/x' } },
    };
    for (const [label, servers] of Object.entries(cases)) {
      assert.notDeepEqual(M.validate({ version: 1, servers }, 'darwin'), [], label);
    }
    assert.deepEqual(M.validate(3, 'darwin'), ['the definition must be a JSON object']);
    assert.ok(M.validate({ version: 2, servers: [], x: 1 }, 'darwin').length === 3);
  });

  test('a credential is refused by its value, whatever the key is called, and never echoed', () => {
    const gh = 'gh' + 'p_' + 'Q'.repeat(36);
    /** @type {Record<string, Record<string, unknown>>} */
    const cases = {
      'token prefix under an innocuous name': { env: { SETTING: gh } },
      'url with a password': { env: { DATABASE_URL: 'postgres://u:' + 'pw'.repeat(6) + '@db.example/x' } },
      'url with a token query': { args: ['https://h.example/mcp?access_token=' + 'z'.repeat(20)] },
      'authorization header arg': { args: ['--header', 'Authorization: Bearer ' + 'y'.repeat(24)] },
      'custom header arg': { args: ['-H', 'X-Api-Key: ' + 'k'.repeat(20)] },
      'private key block': { env: { CFG: '-----BEGIN RSA ' + 'PRIVATE KEY-----' } },
      'credential-looking name, wider set': { env: { GH_PAT: 'x' } },
      'bare KEY name': { env: { STRIPE_KEY: 'x' } },
    };
    for (const [label, extra] of Object.entries(cases)) {
      const errs = M.validate({ version: 1, servers: { s: { command: 'x', ...extra } } }, 'darwin');
      assert.notDeepEqual(errs, [], label);
      for (const v of [...Object.values(/** @type {Record<string, string>} */ (extra.env || {})), .../** @type {string[]} */ (extra.args || [])]) {
        if (v.length > 4) assert.ok(!errs.some((e) => e.includes(v)), label + ': an error message echoed the value');
      }
    }
    const h = mkHome('home-value-cred');
    writeSource(h, { version: 1, servers: { s: { command: 'x', env: { SETTING: gh } } } });
    for (const m of ['--dry-run', '--check']) {
      const p = run(h, [m]);
      assert.equal(p.code, 2);
      assert.ok(!p.all.includes(gh), m);
    }
  });

  test('the credential-value patterns: each one, a near miss, and no backtracking on a long input', () => {
    for (const v of ['Bearer ' + 'a'.repeat(9), 'x-token: v', 'Cookie:v', 'xoxb-' + '1'.repeat(10), 'AKIA' + 'A'.repeat(16), 'npm_' + 'a'.repeat(30),
      'sk-' + 'a'.repeat(16), 'sk_live_' + 'a'.repeat(10), 'AIza' + 'a'.repeat(30), 'glpat-' + 'a'.repeat(16), 'github_pat_' + 'a'.repeat(20),
      '-----BEGIN ' + 'PRIVATE KEY-----', 'https://h/?key=1', 'https://a:b@h/']) {
      assert.ok(M.looksLikeCredentialValue(v), v);
    }
    for (const v of ['Bearer short', 'éBearer ' + 'a'.repeat(9), 'xghp_' + 'a'.repeat(20), '-----BEGIN ' + 'PRIVATE KEY----', '-----BEGIN rsa ' + 'PRIVATE KEY-----', 'tokenless', 'https://h/x']) {
      assert.ok(!M.looksLikeCredentialValue(v), v);
    }
    const t0 = Date.now();
    M.looksLikeCredentialValue('-----BEGIN ' + 'A '.repeat(50000));
    M.looksLikeCredentialValue('token' + ' '.repeat(50000) + 'x');
    assert.ok(Date.now() - t0 < 2000, 'a long input is searched in linear time');
  });

  test('the credential detectors answer as the original patterns did in CPython 3.14.6 (recorded oracle)', () => {
    // test/golden/S13/credential-oracle.json: the inputs and what mcp_render.py's own patterns answered for
    // each, recorded from CPython 3.14.6. Non-ASCII on purpose: Python's \s holds \x1c-\x1f and \x85 and
    // not U+FEFF; its re.I accepts U+0130 and U+0131 for i, U+212A for k and U+017F for s.
    const g = readGolden('S13', 'credential-oracle.json');
    const inputs = oracleInputs();
    // The inputs are generated here, never stored: several are token-shaped on purpose. The golden pins their digest.
    assert.equal(g.inputs_sha256, inputsDigest(inputs), 'the oracle inputs changed: the golden is frozen (its CPython oracle was deleted by #502)');
    /** @type {Record<string, (s: string) => boolean>} */
    const fns = { url: M.urlCredential, value: M.looksLikeCredentialValue, name: M.credentialName };
    /** @type {string[]} */
    const wrong = [];
    for (const kind of Object.keys(fns)) {
      /** @type {Record<string, string[]>} */ (inputs)[kind].forEach((/** @type {string} */ x, /** @type {number} */ i) => {
        if (fns[kind](x) !== g.answers[kind][i]) wrong.push(kind + ' ' + JSON.stringify(x) + ': CPython ' + g.answers[kind][i]);
      });
      assert.ok(g.answers[kind].includes(true) && g.answers[kind].includes(false), kind + ': the inputs hold both answers');
    }
    assert.deepEqual(wrong, []);
  });
  test('not_secret is the reviewed escape', () => {
    assert.deepEqual(M.validate({ version: 1, servers: { s: { command: 'x', env: { AUTH_MODE: 'device' }, args: ['--token-file', '/p'], not_secret: ['AUTH_MODE', '--token-file'] } } }, 'darwin'), []);
  });

  test('an invalid or unreadable definition is refused and writes nothing', () => {
    const h = mkHome('home-invalid');
    writeSource(h, { version: 1, servers: { s: { command: 'x', env: { MY_SECRET: 'v' } } } });
    const before = fingerprint(h);
    const p = reads(h);
    assert.equal(p.code, 2, p.stderr);
    assert.match(p.stderr, /looks like a credential/);
    assert.deepEqual(fingerprint(h), before);
    put(path.join(data(h), 'local-overlay', 'mcp-servers.json'), '{ "version": 1, ');
    assert.match(reads(h).stderr, /cannot read the MCP definition .*Expecting/);
  });

  test('the definition must be a regular file; a symbolic link resolves to its file', { skip: !POSIX && 'a symbolic link' }, () => {
    const h = mkHome('home-source-kind');
    const d = path.join(BASE, 'a-directory-source');
    fs.mkdirSync(d, { recursive: true });
    const p = reads(h, ['--source=' + d]);
    assert.equal(p.code, 2);
    assert.match(p.stderr, /not a regular file/);
    const real = writeSource(h, sourceDoc());
    const link = path.join(BASE, 'a-linked-source.json');
    fs.rmSync(link, { force: true });
    fs.symlinkSync(real, link);
    assert.notEqual(reads(h, ['--source=' + link]).code, 2);
  });

  test('a definition that could be committed is refused', { skip: (!POSIX && 'the fixture names a secret, refused on Windows') || (!GIT && 'git not available') }, () => {
    const h = mkHome('home-git');
    const repo = path.join(BASE, 'a-git-repo');
    fs.rmSync(repo, { recursive: true, force: true });
    fs.mkdirSync(repo);
    spawnSync(/** @type {string} */ (GIT), ['init', '-q', repo]);
    const src = path.join(repo, 'mcp-servers.json');
    putJson(src, sourceDoc());
    const p = reads(h, ['--source=' + src]);
    assert.equal(p.code, 2, p.all);
    assert.match(p.stderr, /could be committed/);
    put(path.join(repo, '.gitignore'), 'mcp-servers.json\n');
    assert.notEqual(reads(h, ['--source=' + src]).code, 2);
  });
});

// ---------------------------------------------------------------------------------------- trusted path

group('the trusted path', () => {
  /** @param {string} name */
  const fresh = (name) => {
    const d = path.join(BASE, name);
    fs.rmSync(d, { recursive: true, force: true });
    fs.mkdirSync(d);
    return fs.realpathSync.native(d);
  };

  test('an ordinary path is rebuilt unchanged', () => {
    const f = path.join(fresh('trusted-plain'), 'def.json');
    fs.writeFileSync(f, '');
    assert.equal(M.trustedPath(f), f);
  });

  test('the result is the listed name, not the argument', { skip: !POSIX && 'hard links and inodes' }, () => {
    const d = fresh('trusted-listed');
    const named = path.join(d, 'named.json');
    const listed = path.join(d, 'listed.json');
    fs.writeFileSync(named, '');
    fs.linkSync(named, listed);
    const real = fs.readdirSync;
    // @ts-ignore a test seam: hide the argument's own name from the listing of its directory
    fs.readdirSync = (p, ...rest) => real(p, ...rest).filter((/** @type {string} */ e) => !(p === d && e === 'named.json'));
    try {
      assert.equal(M.trustedPath(named), listed);
    } finally {
      fs.readdirSync = real;
    }
  });

  test('a differently spelled name resolves to the listed spelling', (t) => {
    const d = fresh('trusted-case');
    const f = path.join(d, 'Def.json');
    fs.writeFileSync(f, '');
    const other = path.join(d, 'dEF.JSON');
    if (!fs.existsSync(other)) {
      t.skip('case-sensitive filesystem');
      return;
    }
    assert.equal(M.trustedPath(other), f);
  });

  test('a missing component or a relative path raises FileNotFoundError', () => {
    const absent = path.join(fresh('trusted-missing'), 'absent', 'def.json');
    assert.throws(() => M.trustedPath(absent), (e) => /** @type {any} */ (e).cls === 'FileNotFoundError');
    assert.throws(() => M.trustedPath('relative/def.json'), (e) => /** @type {any} */ (e).cls === 'FileNotFoundError');
  });

  const unlistable = !POSIX || (typeof process.getuid === 'function' && process.getuid() === 0);
  test('a directory that cannot be listed is refused, not bypassed', { skip: unlistable && 'root lists any directory' }, () => {
    const h = mkHome('home-unlistable');
    const d = fresh('trusted-unlistable');
    const src = path.join(d, 'inner', 'mcp-servers.json');
    putJson(src, sourceDoc());
    fs.chmodSync(d, 0o311);
    let p;
    try {
      p = run(h, ['--active', '--mode=dry-run', '--source=' + src]);
    } finally {
      fs.chmodSync(d, 0o755);
    }
    assert.equal(p.code, 2, p.all);
    assert.match(p.stderr, /cannot read the MCP definition .*Permission denied/);
  });

  test('a symbolic link under an unlistable ancestor in a work tree is refused', { skip: (unlistable && 'root lists any directory') || (!GIT && 'git not available') }, () => {
    const h = mkHome('home-unlistable-link');
    const d = fresh('trusted-unlistable-link');
    const target = path.join(d, 'outside', 'mcp-servers.json');
    putJson(target, sourceDoc());
    const repo = path.join(d, 'repo');
    fs.mkdirSync(repo);
    spawnSync(/** @type {string} */ (GIT), ['init', '-q', repo]);
    const locked = path.join(repo, 'locked');
    fs.mkdirSync(path.join(locked, 'sub'), { recursive: true });
    const link = path.join(locked, 'sub', 'mcp-servers.json');
    fs.symlinkSync(target, link);
    fs.chmodSync(locked, 0o311);
    let p;
    try {
      p = reads(h, ['--source=' + link]);
    } finally {
      fs.chmodSync(locked, 0o755);
    }
    assert.equal(p.code, 2, p.all);
    assert.match(p.stderr, /cannot read the MCP definition/);
  });
});

// ------------------------------------------------------- one server, and what earlier releases rendered (#759)

group('what an earlier release rendered leaves', { skip: !POSIX && 'not applied on Windows' }, () => {
  /** @param {string} name */
  const before = (name) => {
    const h = mkHome(name);
    renderedBefore({ home: h, data: data(h), base: BASE });
    return { h, cfg: targets(h)['claude-code'] };
  };

  test('install removes the recorded servers, keeps the user\'s and every other key, with a copy; check says so first', () => {
    const { h, cfg } = before('home-retire');
    fs.chmodSync(cfg, 0o640);
    const seed = read(cfg);
    const c = policy(h, 'check');
    assert.equal(c.code, 1, c.all);
    assert.ok(c.stdout.includes('DRIFT   ' + cfg + ': install would remove fake-plain, fake-secret, rendered by an earlier release'), c.stdout);
    assert.match(policy(h, 'dry-run').stdout, /WOULD CHANGE .*: remove fake-plain, fake-secret/);
    // The recorded servers alone make the check differ, with everything else of the step in place.
    const env = cleanEnv(h);
    assert.equal(M.retireLocal('check', { env, platform: process.platform, cwd: BASE, out: () => {}, err: () => {} }), 1);
    assert.equal(read(cfg), seed);
    const p = policy(h, 'install');
    assert.equal(p.code, 0, p.all);
    const got = jload(cfg);
    assert.deepEqual(Object.keys(got.mcpServers), ['hand-made', 'chrome-devtools'], 'chrome-devtools is the one server mhw renders');
    assert.deepEqual(got.mcpServers['hand-made'], jload(cfg + M.BACKUP).mcpServers['hand-made']);
    assert.equal(got.numStartups, 3);
    assert.deepEqual(Object.keys(jload(cfg + M.BACKUP).mcpServers), ['fake-plain', 'fake-secret', 'hand-made', 'chrome-devtools'], 'the copy holds what left');
    assert.equal(mode(cfg + M.BACKUP), 0o600);
    assert.equal(mode(cfg), 0o640);
    assert.ok(!('claude-code' in jload(manifest(h)).surfaces));
    assert.equal(policy(h, 'check').code, 0);
    const again = fingerprint(h);
    assert.equal(policy(h, 'install').code, 0);
    assert.deepEqual(fingerprint(h), again);
  });

  test('a server the record does not name is not touched, even one the definition names', () => {
    const h = mkHome('home-retire-unrecorded');
    const cfg = targets(h)['claude-code'];
    writeSource(h, sourceDoc());
    putJson(cfg, { mcpServers: { 'fake-plain': { type: 'stdio', command: '/bin/echo', args: ['hello'], env: { FAKE_REGION: 'zz-1' } } } });
    assert.equal(policy(h, 'install').code, 0);
    assert.ok('fake-plain' in jload(cfg).mcpServers);
    assert.ok(!fs.existsSync(cfg + M.BACKUP));
  });

  test('a recorded server the user changed since stays, and is no longer recorded', () => {
    const { h, cfg } = before('home-retire-changed');
    const doc = jload(cfg);
    doc.mcpServers['fake-plain'].args = ['mine now'];
    putJson(cfg, doc);
    const p = policy(h, 'install');
    assert.equal(p.code, 0, p.all);
    assert.ok(p.stdout.includes('KEPT    ' + cfg + ': fake-plain changed since'), p.stdout);
    assert.deepEqual(Object.keys(jload(cfg).mcpServers), ['fake-plain', 'hand-made', 'chrome-devtools']);
    assert.ok(!('claude-code' in jload(manifest(h)).surfaces));
  });

  test('with no definition that says what it was, a recorded server stays and is named, edited or not', () => {
    const source = (/** @type {string} */ h) => path.join(data(h), 'local-overlay');
    for (const [name, spoil, stays] of /** @type {Array<[string, (h: string) => void, string[]]>} */ ([
      ['gone', (h) => fs.rmSync(source(h), { recursive: true }), ['fake-plain', 'fake-secret']],
      ['invalid', (h) => writeSource(h, { version: 1, servers: 'x' }), ['fake-plain', 'fake-secret']],
      ['unlisted', (h) => {
        const def = jload(path.join(source(h), 'mcp-servers.json'));
        delete def.servers['fake-plain'];
        writeSource(h, def);
      }, ['fake-plain']],
    ])) {
      const { h, cfg } = before('home-retire-nodef-' + name);
      const doc = jload(cfg);
      doc.mcpServers['fake-plain'].args = ['mine now'];
      putJson(cfg, doc);
      spoil(h);
      const p = policy(h, 'install');
      assert.equal(p.code, 0, p.all);
      const got = jload(cfg).mcpServers;
      assert.deepEqual(Object.keys(got), [...stays, 'hand-made', 'chrome-devtools'], name);
      assert.deepEqual(got['fake-plain'].args, ['mine now']);
      assert.ok(p.stdout.includes('KEPT    ' + cfg + ': ' + stays.join(', ') + ' rendered by an earlier release, but the local definition does not say what it was'), p.stdout);
      assert.ok(!('claude-code' in jload(manifest(h)).surfaces), 'the user\'s from then on');
    }
  });

  test('the shell launcher\'s entries leave too, and then the shell launcher', () => {
    const o = before('home-retire-shell');
    const doc = jload(o.cfg);
    const old = path.join(data(o.h), 'mcp-launch.sh');
    put(old, '#!/bin/sh\n# ' + M.MARKER_ID + '; x\nexit 0\n');
    const s = doc.mcpServers['fake-secret'];
    s.args = s.args.slice(1);
    s.command = old;
    doc.mcpServers.named = { command: old, args: ['--', '/bin/true'] };
    putJson(o.cfg, doc);
    let p = policy(o.h, 'install');
    assert.equal(p.code, 0, p.all);
    assert.deepEqual(Object.keys(jload(o.cfg).mcpServers), ['hand-made', 'named', 'chrome-devtools']);
    assert.ok(p.stdout.includes('KEPT    ' + old + ' (the retired shell launcher; still named by ' + o.cfg + ')'), p.stdout);
    const rest = jload(o.cfg);
    delete rest.mcpServers.named;
    putJson(o.cfg, rest);
    assert.match(policy(o.h, 'check').stdout, /STALE .*mcp-launch\.sh/);
    p = policy(o.h, 'install');
    assert.ok(p.stdout.includes('REMOVED ' + old), p.stdout);
    put(old, '#!/bin/sh\necho someone else\n');
    policy(o.h, 'install');
    assert.ok(fs.existsSync(old), 'an unmanaged file at the old path stays');
  });

  test('a config that is not readable is refused and the record kept', () => {
    const { h, cfg } = before('home-retire-bad');
    put(cfg, '{ "numStartups": ');
    const p = policy(h, 'install');
    assert.equal(p.code, 3, p.all);
    assert.equal(read(cfg), '{ "numStartups": ');
    assert.deepEqual(jload(manifest(h)).surfaces['claude-code'], ['fake-plain', 'fake-secret']);
  });

  test('chrome-devtools recorded by the local render of an earlier release is the policy\'s, and stays', () => {
    const h = mkHome('home-retire-policy');
    assert.equal(policy(h, 'install').code, 0);
    const m = jload(manifest(h));
    m.surfaces = { 'claude-code': ['chrome-devtools'] };
    putJson(manifest(h), m);
    assert.equal(policy(h, 'install').code, 0);
    assert.deepEqual(jload(targets(h)['claude-code']).mcpServers['chrome-devtools'], plain(policyEntry()));
    assert.ok(!('claude-code' in jload(manifest(h)).surfaces));
  });

  test('uninstall takes the recorded servers, chrome-devtools and the launcher out, and leaves the user\'s', () => {
    const { h, cfg } = before('home-retire-uninstall');
    const p = policy(h, 'uninstall');
    assert.equal(p.code, 0, p.all);
    assert.deepEqual(Object.keys(jload(cfg).mcpServers), ['hand-made']);
    assert.ok(!fs.existsSync(manifest(h)));
    assert.ok(!fs.existsSync(path.join(data(h), M.LAUNCHER_NAME)));
  });

  test('uninstall keeps the launcher while a server that stays starts through it, and names both', () => {
    const start = (/** @type {string} */ h) => ({ command: 'sh', args: ['-c', 'exec node ' + path.join(data(h), M.LAUNCHER_NAME) + ' --secret K=env:V -- srv'] });
    for (const [name, change, user] of /** @type {Array<[string, (h: string, doc: any) => void, string]>} */ ([
      ['edited', (_h, doc) => { doc.mcpServers['fake-secret'].args.push('--mine'); }, 'fake-secret'],
      ['own', (h, doc) => { doc.mcpServers.own = start(h); }, 'own'],
      ['project', (h, doc) => { doc.projects = { '/w': { mcpServers: { inproject: start(h) } } }; }, 'inproject'],
    ])) {
      const { h, cfg } = before('home-uninstall-keeps-' + name);
      const launcher = path.join(data(h), M.LAUNCHER_NAME);
      assert.equal(policy(h, 'install').code, 0);
      renderedBefore({ home: h, data: data(h), base: BASE });
      const doc = jload(cfg);
      change(h, doc);
      putJson(cfg, doc);
      const p = policy(h, 'uninstall');
      assert.equal(p.code, 0, p.all);
      assert.ok(fs.existsSync(launcher), name);
      assert.ok(p.stdout.includes('KEPT    ' + launcher + ' (the credential launcher; still started by ' + user + ' in ' + cfg + '.'), p.stdout);
      // Once that server is gone, so is the launcher.
      putJson(cfg, { mcpServers: {} });
      assert.ok(policy(h, 'uninstall').stdout.includes('REMOVED ' + launcher));
      assert.ok(!fs.existsSync(launcher));
    }
  });

  test('uninstall in an agent session that keeps the rendered servers keeps their launcher', () => {
    const { h, cfg } = before('home-uninstall-agent');
    const outside = path.join(BASE, 'agent-uninstall');
    fs.rmSync(outside, { recursive: true, force: true });
    fs.cpSync(path.join(h, '.local', 'share'), outside, { recursive: true });
    const launcher = path.join(outside, PROJECT, M.LAUNCHER_NAME);
    fs.writeFileSync(launcher, '#!/usr/bin/env node\n// ' + M.MARKER_ID + '; x\n', { mode: 0o700 });
    const doc = jload(cfg);
    doc.mcpServers['fake-secret'].args[0] = launcher; // rendered with this data directory, so unedited
    putJson(cfg, doc);
    const p = policy(h, 'uninstall', [], cleanEnv(h, { CLAUDECODE: '1', XDG_DATA_HOME: outside }));
    assert.match(p.stdout, /SKIP {4}.*fake-secret.* stay: /, p.all);
    assert.ok('fake-secret' in jload(cfg).mcpServers);
    assert.ok(fs.existsSync(launcher), p.all);
    assert.ok(p.stdout.includes('still started by fake-secret in ' + cfg), p.stdout);
    // A config that names the launcher and cannot be read is not a reason to remove it.
    put(cfg, '{ "x": "mcp-launch.mjs"');
    const q = policy(h, 'uninstall', [], cleanEnv(h, { CLAUDECODE: '1', XDG_DATA_HOME: outside }));
    assert.ok(q.stdout.includes('still started by ' + cfg + ', which cannot be read'), q.all);
    assert.ok(fs.existsSync(launcher));
  });

  test('an agent session may not write the real home, or redirect a write outside HOME', () => {
    const ctx = { env: {}, platform: process.platform, cwd: BASE, out: () => {}, err: () => {} };
    const inside = ['/h/throwaway/.claude.json', '/h/throwaway/.local/share/x/mcp-launch.mjs'];
    const agent = { CLAUDECODE: '1' };
    if (POSIX) {
      assert.notEqual(M.ownerActRefusal('/h/real', ['/h/real/.claude.json'], agent, '/h/real', ctx), null);
      assert.notEqual(M.ownerActRefusal('/h/real', [], { CODEX_SANDBOX: 'seatbelt' }, '/h/real', ctx), null);
      assert.notEqual(M.ownerActRefusal('/h', ['/h/.claude.json'], agent, '/h/real', ctx), null);
      assert.notEqual(M.ownerActRefusal('/h/throwaway', [...inside, '/h/real/.claude.json'], agent, '/h/real', ctx), null);
      assert.equal(M.ownerActRefusal('/h/throwaway', inside, agent, '/h/real', ctx), null);
    }
    assert.equal(M.ownerActRefusal('/h/real', ['/h/real/.claude.json'], {}, '/h/real', ctx), null);
    // In an agent session a removal whose target is outside the throwaway HOME is skipped, said, and kept on record.
    const { h, cfg } = before('home-retire-agent');
    const outside = path.join(BASE, 'agent-elsewhere');
    fs.rmSync(outside, { recursive: true, force: true });
    fs.cpSync(path.join(h, '.local', 'share'), outside, { recursive: true });
    const seed = Object.keys(jload(cfg).mcpServers);
    const env = cleanEnv(h, { CLAUDECODE: '1', XDG_DATA_HOME: outside });
    const p = policy(h, 'install', [], env);
    assert.equal(p.code, 0, p.all);
    assert.match(p.stdout, /SKIP {4}.*fake-plain, .* stay: writing harness configs outside a throwaway HOME is the owner's act \(ADR-0017\)/);
    assert.deepEqual(Object.keys(jload(cfg).mcpServers), [...seed, 'chrome-devtools'].filter((n, i, a) => a.indexOf(n) === i));
    assert.deepEqual(jload(path.join(outside, PROJECT, 'mcp-managed.json')).surfaces['claude-code'], ['fake-plain', 'fake-secret']);
    assert.equal(policy(h, 'install', [], cleanEnv(h, { CLAUDECODE: '1' })).code, 0);
    assert.ok(!('fake-plain' in jload(cfg).mcpServers), 'an agent may still write in a throwaway HOME');
  });
});

group('the credential launcher is always installed (#749)', { skip: !POSIX && 'not installed on Windows' }, () => {
  test('with no definition and no secret; check, the stamp, a foreign file, an owner-only mode', () => {
    const h = mkHome('home-launcher');
    const f = path.join(data(h), M.LAUNCHER_NAME);
    assert.ok(policy(h, 'check').stdout.includes('MISSING ' + f));
    assert.equal(policy(h, 'install').code, 0);
    assert.equal(mode(f), 0o700);
    const src = read(path.join(ROOT, 'src', 'commands', 'mcp-launch.js')).split('\n');
    const got = read(f).split('\n');
    assert.ok(got[1].includes(M.MARKER_ID) && got[1].includes(STAMP), got[1]);
    assert.deepEqual([got[0], ...got.slice(2)], src);
    assert.equal(policy(h, 'check').code, 0);
    fs.chmodSync(f, 0o755);
    assert.ok(policy(h, 'check').stdout.includes('DRIFT   ' + f));
    fs.chmodSync(f, 0o700);
    const other = run(h, ['--policy', '--mode=check', '--stamp=release: other; commit: other']);
    assert.equal(other.code, 1);
    assert.ok(other.stdout.includes('STAMP   ' + f), other.stdout);
    put(f, "console.log('someone else')\n");
    const p = policy(h, 'install');
    assert.equal(p.code, 3);
    assert.match(p.stderr, /mcp-launch\.mjs: exists and is NOT managed/);
    assert.equal(read(f), "console.log('someone else')\n");
    assert.equal(policy(h, 'uninstall').code, 3);
    assert.ok(fs.existsSync(f));
  });
});

test('usage errors and help; the local render is gone, whatever its old argument', () => {
  const h = mkHome('home-usage');
  writeSource(h, sourceDoc());
  const seed = fingerprint(h);
  for (const args of [[], ['--dry-run'], ['--check'], ['--adopt'], ['--source=x'], ['--bogus'], ['--surfaces=vim'], ['--surfaces='], ['--policy', '--active'], ['--policy', '--mode=report'], ['--policy', '--stamp='], ['--policy', '--adopt'],
    ['--active', '--mode=report'], ['--active', '--stamp='], ['--active', '--adopt'], ['--active', '--mode=connect', '--timeout=0'], ['--active', '--mode=connect', '--timeout=x'],
    ['--active', '--mode=check', '--timeout=5'], ['--lib=paths', '--check']]) {
    assert.equal(run(h, args).code, 2, args.join(' '));
  }
  const help = run(h, ['--help']);
  assert.equal(help.code, 0);
  assert.match(help.stdout, /^usage: node src\/render\/mcp\.js/);
  for (const args of [[], ['--check'], ['--scan'], ['--help'], ['--policy', '--mode=install']]) {
    const p = spawnSync(NODE, [path.join(ROOT, 'bin', 'mhw.js'), 'mcp', 'render', ...args], { env: cleanEnv(h), encoding: 'utf8' });
    assert.equal(p.status, 2);
    assert.match(p.stderr, /^mhw: mcp render left the CLI \(#759\).*Run mhw mcp, or mhw install, which includes it\. Drift: mhw check\./);
  }
  assert.deepEqual(fingerprint(h), seed);
});

// ------------------------------------------------------------------------------------------- secrets

group('secrets', { skip: !POSIX && 'secrets are not rendered on Windows' }, () => {
  test('the installed launcher gives the server the variable\'s value, and no file holds it', () => {
    const h = mkHome('home-env-secret');
    const value = synth();
    const launch = declaredLaunch(h, 'env:FAKE_SRC_VAR,keychain:synthetic.no-such-item');
    fs.rmSync(OUT, { force: true });
    const p = spawnSync(NODE, launch, { env: cleanEnv(h, { FAKE_SRC_VAR: value }), encoding: 'utf8' });
    assert.equal(p.status, 0, p.stderr);
    assert.equal(read(OUT), sha(value), 'the server did not receive the secret');
    assert.equal(p.stderr, 'mcp-launch: secret FAKE_API_TOKEN: from its env: source\n');
    assert.ok(!(p.stdout + p.stderr).includes(value) && !allBytes(h).includes(value));
  });

  test('the file check can see a value when one is written (calibration)', () => {
    const h = mkHome('home-calibration');
    const value = synth();
    putJson(targets(h)['claude-code'], { mcpServers: { 'fake-leaky': { command: '/bin/echo', env: { LEAKY: value } } } });
    assert.equal(policy(h, 'install').code, 0);
    assert.ok(allBytes(h).includes(value));
  });

  test('one declaration, the Keychain second: the launcher reads the item when the variable is not set', () => {
    const h = mkHome('home-keychain');
    const value = synth();
    const env = cleanEnv(h);
    const kc = path.join(BASE, 'mcp-secret.keychain-db');
    fs.rmSync(kc, { force: true });
    const service = PROJECT + '.mcp-test-' + process.pid;
    const add = spawnSync(STUB, ['-i'], { input: 'create-keychain "' + kc + '"\nadd-generic-password -s "' + service + '" -a "t" -w "' + value + '" "' + kc + '"\n', env });
    assert.equal(add.status, 0, String(add.stderr));
    // The launcher's own main(), with security pointed at the stub (test/helpers/mcp-launch-driver.js).
    const args = declaredLaunch(h, 'env:FAKE_SRC_VAR,keychain:' + service, ['--keychain', kc]).slice(1);
    for (const unset of [env, { ...env, FAKE_SRC_VAR: '' }]) {
      fs.rmSync(OUT, { force: true });
      const q = spawnSync(NODE, [DRIVER, STUB, ...args], { env: unset, encoding: 'utf8' });
      assert.equal(q.status, 0, q.stderr);
      assert.equal(read(OUT), sha(value));
      assert.equal(q.stderr, 'mcp-launch: secret FAKE_API_TOKEN: from its keychain: source\n');
    }
    assert.ok(!allBytes(h).includes(value));
  });

  test('no secret value reaches a written file, on every parity case', { skip: noPy, timeout: 600000 }, () => {
    // Every env: source the cases name gets a synthetic value; every case is played on the head; no file
    // under its HOME may hold one. The calibration above shows the byte search finds a value that is written.
    const names = ['FAKE_SRC_VAR', 'S_SRC', 'B_SRC', 'C_SRC', 'SYNTH_SRC', 'V'];
    /** @type {Record<string, string>} */
    const values = Object.fromEntries(names.map((n) => [n, synth('synthetic-' + n)]));
    for (const c of CASES) {
      const base = fs.mkdtempSync(path.join(BASE, 'sec-'));
      const home = path.join(base, 'home');
      for (const d of c.dirs ?? ['.claude']) fs.mkdirSync(path.join(home, d), { recursive: true });
      fs.mkdirSync(home, { recursive: true });
      const w = { home, data: data(home), base };
      c.setup?.(w);
      for (const step of c.steps) {
        step.pre?.(w);
        const env = cleanEnv(home, values);
        for (const [k, v] of Object.entries(step.env || {})) env[k] = v.replaceAll('<BASE>', base).replaceAll('<DATA>', w.data);
        for (const k of step.unset || []) delete env[k];
        const p = spawnSync(NODE, [RENDER, ...step.args.map((a) => a.replaceAll('<BASE>', base).replaceAll('<DATA>', w.data))], { env, encoding: 'utf8', cwd: base });
        for (const v of Object.values(values)) assert.ok(!(p.stdout + p.stderr).includes(v), c.name + ': a secret value was printed');
      }
      const blob = allBytes(home);
      for (const v of Object.values(values)) assert.ok(!blob.includes(v), c.name + ': a secret value is in a rendered file');
    }
  });
});

test('a backup is owner-only and never written through a link at its path', { skip: !POSIX && 'POSIX modes and links' }, () => {
  const d = path.join(BASE, 'backup-mode');
  fs.mkdirSync(d, { recursive: true });
  const p = path.join(d, 'settings.json');
  fs.writeFileSync(p, 'old = 1\n');
  fs.chmodSync(p, 0o640);
  const decoy = path.join(d, 'decoy');
  fs.writeFileSync(decoy, 'decoy\n');
  fs.rmSync(p + '.pmhwc-backup', { force: true });
  fs.symlinkSync(decoy, p + '.pmhwc-backup');
  M.atomicWrite(p, 'new = 2\n', true);
  assert.ok(!fs.lstatSync(p + '.pmhwc-backup').isSymbolicLink());
  assert.equal(mode(p + '.pmhwc-backup'), 0o600);
  assert.equal(read(p + '.pmhwc-backup'), 'old = 1\n');
  assert.equal(read(decoy), 'decoy\n');
  assert.equal(mode(p), 0o640);
  assert.equal(read(p), 'new = 2\n');
});

// ---------------------------------------------------------------------------------------------- scan

group('scan', () => {
  test('scan lists key names and never a value', () => {
    const h = mkHome('home-scan');
    const t = targets(h);
    const vals = Array.from({ length: 6 }, (_, i) => synth('synthetic-' + i));
    putJson(t['claude-code'], {
      mcpServers: {
        'svc-a': { command: 'x', args: ['--api-key', vals[0]], env: { SVC_TOKEN: vals[1], REGION: 'eu' } },
        'svc-r': { url: 'https://h/mcp', bearer_token: vals[2] },
        'svc-b': { command: 'x', args: ['--password=' + vals[3]], headers: { Authorization: vals[4] } },
        'svc-u': { url: 'https://h/mcp?access_token=' + vals[5] },
        'svc-c': { command: 'x', env: { SETTING: 'gh' + 'p_' + 'W'.repeat(36) } },
      },
    });
    fs.copyFileSync(t['claude-code'], t['claude-code'] + '.pmhwc-backup');
    fs.copyFileSync(t['claude-code'], t['claude-code'] + '.new.4242');
    put(t['claude-code'] + '.pmhwc-mcp-policy-backup', '[1]');
    const p = run(h, ['--scan']);
    assert.equal(p.code, 0, p.stderr);
    for (const v of vals) assert.ok(!p.all.includes(v));
    for (const e of ['svc-a\targs[0] --api-key <value>', 'svc-a\tenv.SVC_TOKEN', 'svc-r\tbearer_token', 'svc-b\targs[0] --password=<value>', 'svc-b\theaders.Authorization', 'svc-u\turl (', 'svc-c\tenv.SETTING']) {
      assert.ok(p.stdout.includes(e), e);
    }
    assert.ok(!p.stdout.includes('REGION'));
    assert.ok(p.stdout.includes('backup\t' + t['claude-code'] + '.pmhwc-backup'));
    assert.ok(p.stdout.includes('temp\t' + t['claude-code'] + '.new.4242'));
    assert.ok(p.stdout.includes('unreadable (AttributeError)'));
    assert.ok(!p.all.includes('W'.repeat(36)));
  });

  test('scan is owner-run only', () => {
    const h = mkHome('home-scan-agent');
    const p = run(h, ['--scan'], cleanEnv(h, { CLAUDECODE: '1' }));
    assert.equal(p.code, 2);
    assert.match(p.stderr, /owner-run only/);
  });

  test('scanServer and describe, unit rows', () => {
    assert.deepEqual(M.scanServer(3), []);
    assert.deepEqual(M.scanServer({ args: ['--token', '-x'], nested: { deep: { api_key: 'v' } } }), ['nested.deep.api_key']);
    assert.equal(M.describe(null), 'absent');
    assert.equal(M.describe([]), 'present (not an object)');
    assert.equal(M.describe({ command: '/bin/echo', args: ['a b'] }), "/bin/echo 'a b'");
    assert.equal(M.describe({ command: "it's", args: [''] }), "'it'\"'\"'s' ''");
    assert.equal(M.describe({ command: 'x', env: { A: 'secret-value' } }), 'x (env: 1 value(s), not shown)');
    const value = synth();
    for (const e of [{ command: 'x', args: ['--api-key', value] }, { command: 'x', args: ['--password=' + value] }, { command: 'x', args: ['gh' + 'p_' + 'Z'.repeat(36)] }, { command: 'x', args: ['https://u:' + value + '@h/'] }]) {
      const got = M.describe(e);
      assert.equal(got, 'present (not shown: it looks like it carries a credential)');
      assert.ok(!got.includes(value));
    }
  });
});

// -------------------------------------------------------------------------------------------- policy

group('the policy servers (ADR-0038)', () => {
  test('the policy file pins the package and fails closed', () => {
    const doc = plain(M.loadPolicy());
    assert.deepEqual(Object.keys(doc.servers), ['chrome-devtools']);
    const s = doc.servers['chrome-devtools'];
    assert.deepEqual(s.surfaces, ['claude-code'], 'the one browser tool, in Claude Code');
    assert.equal(s.command, '/bin/sh');
    const script = s.args[1];
    assert.match(script, /exec npx --ignore-scripts -y chrome-devtools-mcp@\d+\.\d+\.\d+ /);
    const launch = JSON.stringify([s.command, ...s.args]);
    assert.ok(!launch.includes('allowedUrlPattern'));
    assert.ok(!launch.includes('HARNESS_SWEEP_ORIGIN'));
    // The environment decides one thing, a display or none, and no value of it reaches the command line.
    assert.deepEqual([...script.matchAll(/\$[A-Za-z_@(]+/g)].map((m) => m[0]), ['$(uname', '$DISPLAY', '$WAYLAND_DISPLAY', '$@']);
    const argv = script.split(' ');
    assert.equal(argv[argv.indexOf('--channel') + 1], 'stable');
    for (const gone of ['--viewport', '--browserUrl', '--wsEndpoint', '--userDataDir', '--executablePath', '--no-sandbox']) assert.ok(!script.includes(gone), gone);
    assert.ok(!JSON.stringify(s).includes('${'));
  });

  test('the launch script attaches with no origin bound, whatever the environment holds', { skip: !POSIX && '/bin/sh' }, () => {
    const d = path.join(BASE, 'policy-fake-npx');
    fs.mkdirSync(d, { recursive: true });
    const log = path.join(d, 'argv.txt');
    fs.writeFileSync(path.join(d, 'npx'), '#!/bin/sh\nfor a in "$@"; do printf "%s\\n" "$a"; done > "' + log + '"\n', { mode: 0o700 });
    const e = plain(policyEntry());
    const want = (/** @type {string[]} */ ...form) => ['--ignore-scripts', '-y', 'chrome-devtools-mcp@1.8.0', ...form, '--channel', 'stable', '--no-usage-statistics', '--no-performance-crux'];
    // Attached to the owner's Chrome wherever there is a screen; its own headless one, with a throwaway profile,
    // only on Linux with no display (#759, decision 39). uname is a stand-in, so both systems run on either.
    const uname = (/** @type {string} */ os) => fs.writeFileSync(path.join(d, 'uname'), '#!/bin/sh\necho ' + os + '\n', { mode: 0o700 });
    for (const [os, extra, form] of /** @type {Array<[string, Record<string, string>, string[]]>} */ ([
      ['Darwin', {}, ['--autoConnect']], ['Darwin', { DISPLAY: ':0' }, ['--autoConnect']],
      ['Linux', { DISPLAY: ':0' }, ['--autoConnect']], ['Linux', { WAYLAND_DISPLAY: 'wayland-0' }, ['--autoConnect']],
      ['Linux', { DISPLAY: '--remote-debugging-port=9222 ; touch x' }, ['--autoConnect']],
      ['Linux', {}, ['--headless', '--isolated']], ['Linux', { DISPLAY: '', WAYLAND_DISPLAY: '' }, ['--headless', '--isolated']],
    ])) {
      uname(os);
      const p = spawnSync(e.command, e.args, { env: { PATH: d + ':/usr/bin:/bin', ...extra }, cwd: d, encoding: 'utf8' });
      assert.equal(p.status, 0, p.stderr);
      assert.deepEqual(read(log).split('\n').filter(Boolean), want(...form), os + JSON.stringify(extra));
    }
    uname('Darwin');
    for (const value of [null, '', 'https://site.example/*', 'https://a.example/* ; touch x', '--remote-debugging-port=9222']) {
      /** @type {Record<string, string>} */
      const env = { PATH: d + ':/usr/bin:/bin' };
      if (value !== null) env.HARNESS_SWEEP_ORIGIN = value;
      const p = spawnSync(e.command, e.args, { env, cwd: d, encoding: 'utf8' });
      assert.equal(p.status, 0, p.stderr);
      assert.deepEqual(read(log).split('\n').filter(Boolean), want('--autoConnect'), String(value));
    }
    assert.ok(!fs.existsSync(path.join(d, 'x')));
  });

  test('install writes old -> new with a private backup, and uninstall removes', { skip: !POSIX && 'not rendered on Windows' }, () => {
    const h = mkHome('home-policy');
    const cfg = targets(h)['claude-code'];
    putJson(cfg, { numStartups: 7, mcpServers: { mine: { command: '/bin/echo' } } });
    fs.chmodSync(cfg, 0o640);
    const seed = read(cfg);
    let p = policy(h, 'check');
    assert.equal(p.code, 1);
    assert.match(p.stdout, /DRIFT/);
    p = policy(h, 'install');
    assert.equal(p.code, 0, p.stderr);
    assert.ok(p.stdout.includes('CHANGED ' + cfg + ': chrome-devtools absent -> /bin/sh -c '));
    const got = jload(cfg);
    assert.deepEqual(got.mcpServers['chrome-devtools'], plain(policyEntry()));
    assert.deepEqual(got.mcpServers.mine, { command: '/bin/echo' });
    assert.equal(got.numStartups, 7);
    assert.equal(read(cfg + M.POLICY_BACKUP), seed);
    assert.equal(mode(cfg + M.POLICY_BACKUP), 0o600);
    assert.equal(mode(cfg), 0o640, 'the config keeps its own mode');
    const before = fingerprint(h);
    assert.match(policy(h, 'install').stdout, /OK {6}/);
    assert.deepEqual(fingerprint(h), before);
    assert.equal(policy(h, 'check').code, 0);
    const s = run(h, ['--policy', '--mode=check', '--stamp=release: other; commit: other']);
    assert.equal(s.code, 1);
    assert.match(s.stdout, /STAMP/);
    p = policy(h, 'uninstall');
    assert.equal(p.code, 0, p.stderr);
    assert.match(p.stdout, / -> absent/);
    assert.ok(!('chrome-devtools' in jload(cfg).mcpServers));
    assert.ok(!fs.existsSync(manifest(h)), 'a manifest that recorded only the policy goes');
    assert.equal(policy(h, 'uninstall').code, 0);
  });

  test('dry run writes nothing; a surface not installed is skipped; Windows renders nothing', () => {
    const h = mkHome('home-policy-dry');
    const before = fingerprint(h);
    const p = policy(h, 'dry-run');
    assert.equal(p.code, 0, p.stderr);
    if (POSIX) assert.match(p.stdout, /WOULD CHANGE/);
    else assert.match(p.stdout, /not rendered on Windows/);
    assert.deepEqual(fingerprint(h), before);
    const none = path.join(BASE, 'home-policy-none');
    fs.mkdirSync(none, { recursive: true });
    const q = policy(none, 'install');
    assert.equal(q.code, 0);
    assert.match(q.stdout, /SKIP/);
    assert.ok(!fs.existsSync(path.join(none, '.claude.json')));
  });

  test('a hand server of the same name, or an unreadable config, is refused and untouched', { skip: !POSIX && 'not rendered on Windows' }, () => {
    const h = mkHome('home-policy-hand');
    const cfg = targets(h)['claude-code'];
    putJson(cfg, { mcpServers: { 'chrome-devtools': { command: 'npx', args: ['chrome-devtools-mcp@latest'] } } });
    const seed = read(cfg);
    const p = policy(h, 'install');
    assert.equal(p.code, 3);
    assert.match(p.stderr, /not written by mhw/);
    assert.equal(read(cfg), seed);
    assert.ok(!fs.existsSync(cfg + M.POLICY_BACKUP));
    put(cfg, '{ nope');
    assert.match(policy(h, 'install').stderr, /not readable JSON \(JSONDecodeError\)/);
    put(cfg, '[1]');
    assert.match(policy(h, 'install').stderr, /not a JSON object with an mcpServers object/);
  });

  test('a policy server that names a secret or no surfaces is refused; a removed harness is accepted and rendered nowhere', () => {
    const d = path.join(BASE, 'policy-invalid');
    fs.mkdirSync(d, { recursive: true });
    const p = path.join(d, 'p.json');
    for (const bad of [{ command: 'x', surfaces: ['claude-code'], secrets: { A_TOKEN: 'env:B' } }, { command: 'x' }]) {
      putJson(p, { version: 1, servers: { s: bad } });
      assert.throws(() => M.loadPolicy(p), (e) => e instanceof M.Refuse && e.code === 2);
    }
    putJson(p, { version: 1, servers: { s: { command: 'x', surfaces: ['codex', 'claude-code'] } } });
    assert.deepEqual(plain(M.loadPolicy(p)).servers.s.surfaces, ['codex', 'claude-code']);
    assert.throws(() => M.loadPolicy(path.join(d, 'absent.json')), /cannot read the policy MCP servers/);
  });

});

// ---------------------------------------------------------------- the real security binary (CI only)
// ADR-0017's evidence against the real /usr/bin/security (the 2026-10-05 amendment; the Python suite
// carried it until #484). It runs ONLY with PMHWC_REAL_KEYCHAIN_TESTS=1 on a GitHub Actions macOS runner,
// which is ephemeral; tests.yml sets the variable there and nowhere else. Every call is checked before it
// runs: an allowed verb only, against a throwaway keychain FILE this test creates under RUNNER_TEMP, with a
// throwaway HOME under the same directory, never the login or default keychain or the search list. The
// production launcher installed by the renderer (mcp-launch.mjs, which names /usr/bin/security itself) is
// what reads the secret.
const REAL_OPT_IN = process.env.PMHWC_REAL_KEYCHAIN_TESTS === '1' && process.env.GITHUB_ACTIONS === 'true' && DARWIN
  && !!process.env.RUNNER_TEMP && path.isAbsolute(process.env.RUNNER_TEMP);
const REAL_SECURITY = '/usr/bin/security';
const REAL_VERBS = new Set(['create-keychain', 'delete-keychain', 'add-generic-password', 'delete-generic-password']);

/**
 * Run the real security binary once, refused unless every argument stays inside the throwaway base.
 * @param {string} base @param {string[]} args @param {Record<string, string>} env @param {string} [input] for -i
 */
function realSecurity(base, args, env, input) {
  assert.ok(REAL_OPT_IN, 'the real security binary runs only under the CI opt-in');
  const why = realSecurityRefusal(base, args, env, input);
  assert.equal(why, null, 'refused before it ran: ' + why);
  return spawnSync(REAL_SECURITY, args, { env, input, encoding: 'utf8' });
}

/**
 * os.path.realpath: the longest existing prefix resolved by the OS (symbolic links followed), the rest
 * appended as written.
 * @param {string} p
 */
function realpathOf(p) {
  let head = path.resolve(p);
  /** @type {string[]} */
  const tail = [];
  for (;;) {
    try {
      return path.join(fs.realpathSync.native(head), ...tail);
    } catch {
      if (path.dirname(head) === head) return path.join(head, ...tail);
      tail.unshift(path.basename(head));
      head = path.dirname(head);
    }
  }
}

/**
 * True when p, symbolic links resolved, is base or a path below it, by whole path components (the Python
 * guard's os.path.commonpath over realpath): a sibling sharing base's prefix is outside.
 * @param {string} base @param {string | undefined} p
 */
function underBase(base, p) {
  if (!p || !path.isAbsolute(p)) return false;
  const rel = path.relative(realpathOf(base), realpathOf(p));
  return rel === '' || (rel !== '..' && !rel.startsWith('..' + path.sep) && !path.isAbsolute(rel));
}

/**
 * Why the real security binary may not run this call, or null: an allowed verb only, its keychain FILE (the
 * last argument, or each -i line's last quoted operand) under base, and a HOME under base. The guard
 * realSecurity() applies it; it runs without the opt-in, so the rules are tested everywhere.
 * @param {string} base @param {string[]} args @param {Record<string, string | undefined>} env @param {string} [input]
 * @returns {string | null}
 */
function realSecurityRefusal(base, args, env, input) {
  if (!underBase(base, env.HOME)) return 'HOME is not a throwaway one under the base';
  if (args.length === 1 && args[0] === '-i') {
    const lines = String(input ?? '').split('\n').filter(Boolean);
    if (!lines.length) return 'a -i run with no line';
    for (const l of lines) {
      if (!REAL_VERBS.has(l.split(' ')[0])) return 'a -i line with a verb outside the rules';
      if (!l.endsWith('"') || !underBase(base, l.slice(0, -1).split('"').at(-1))) return 'a -i line whose keychain is outside the base';
    }
    return null;
  }
  if (!REAL_VERBS.has(args[0])) return 'a verb outside the rules: ' + args[0];
  if (!underBase(base, args.at(-1))) return 'a keychain outside the base';
  return null;
}

group('the real security binary (PMHWC_REAL_KEYCHAIN_TESTS=1, GitHub Actions macOS only)', { skip: !REAL_OPT_IN && 'the CI opt-in is not set here: the real binary and the real Keychain are never used outside the ephemeral macOS runner' }, () => {
  test('a keychain secret reaches only the server; a deleted item exits 3; a non-printable value is refused', () => {
    const base = fs.realpathSync(fs.mkdtempSync(path.join(/** @type {string} */ (process.env.RUNNER_TEMP), 'mhw-real-keychain-')));
    const h = path.join(base, 'home');
    fs.mkdirSync(path.join(h, '.claude'), { recursive: true });
    const env = cleanEnv(h);
    const kc = path.join(base, 'mcp-secret.keychain-db');
    const service = PROJECT + '.mcp-real-test-' + process.pid;
    const value = synth();
    const account = 'mhw-test';
    try {
      assert.equal(realSecurity(base, ['create-keychain', '-p', synth('throwaway-pw'), kc], env).status, 0, 'the throwaway keychain is not created');
      const add = 'add-generic-password -s "' + service + '" -a "' + account + '" -w "' + value + '" "' + kc + '"\n';
      assert.equal(realSecurity(base, ['-i'], env, add).status, 0, 'the throwaway keychain is not writable');
      const cx = { command: NODE };
      const launch = declaredLaunch(h, 'env:FAKE_UNSET_VAR,keychain:' + service, ['--keychain', kc]);
      assert.ok(!allBytes(h).includes(value), 'a secret value is in a written file');
      fs.rmSync(OUT, { force: true });
      const ok = spawnSync(cx.command, launch, { env, encoding: 'utf8' });
      assert.equal(ok.status, 0, ok.stderr);
      assert.equal(read(OUT), sha(value), 'the server did not receive the secret');
      assert.ok(!(ok.stdout + ok.stderr).includes(value), 'the launcher printed the secret');
      assert.equal(realSecurity(base, ['delete-generic-password', '-s', service, '-a', account, kc], env).status, 0);
      const gone = spawnSync(cx.command, launch, { env, encoding: 'utf8' });
      assert.equal(gone.status, 3, 'the launcher started a server after its Keychain item was deleted');
      assert.match(gone.stderr, /no readable Keychain item/);
      assert.ok(!gone.stderr.includes(value));
      // A non-printable value: the real `security -w` would hand it over hex-encoded, so the launcher refuses.
      const hex = 'add-generic-password -s "' + service + '" -a "' + account + '" -X "0001ff41" "' + kc + '"\n';
      assert.equal(realSecurity(base, ['-i'], env, hex).status, 0);
      const bin = spawnSync(cx.command, launch, { env, encoding: 'utf8' });
      assert.equal(bin.status, 3, bin.stderr);
      assert.match(bin.stderr, /not printable text/);
    } finally {
      if (fs.existsSync(kc)) realSecurity(base, ['delete-keychain', kc], env);
    }
    assert.ok(!fs.existsSync(kc), 'the throwaway keychain was not deleted');
  });
});

test('the real-binary arm refuses itself without the opt-in', { skip: REAL_OPT_IN && 'the opt-in is set here' }, () => {
  const base = path.join(BASE, 'real-guard');
  assert.throws(() => realSecurity(base, ['create-keychain', '-p', 'x', path.join(base, 'k.keychain-db')], { HOME: path.join(base, 'h') }), /only under the CI opt-in/);
});

test("the real-binary guard's rules, one row each (they run without the opt-in)", { skip: !POSIX && 'POSIX paths and symbolic links' }, () => {
  // harness-engineer lens B3 on PR #520: the rules are a pure function, tested here without the real binary.
  const base = fs.realpathSync(fs.mkdtempSync(path.join(BASE, 'real-guard-')));
  const home = path.join(base, 'home');
  const kc = path.join(base, 'k.keychain-db');
  const outsideDir = fs.mkdtempSync(path.join(BASE, 'real-guard-outside-'));
  const link = path.join(base, 'escape');
  fs.symlinkSync(outsideDir, link);
  const sibling = base + '-sibling';
  const line = (/** @type {string} */ verb, /** @type {string} */ k) => verb + ' -s "svc" -a "t" -w "v" "' + k + '"\n';
  /** @type {Array<[string, string[], Record<string, string>, string | undefined, boolean]>} name, args, env, -i input, allowed */
  const rows = [
    ['an allowed call inside the base', ['create-keychain', '-p', 'x', kc], { HOME: home }, undefined, true],
    ['an allowed -i line inside the base', ['-i'], { HOME: home }, line('add-generic-password', kc), true],
    ['a keychain outside the base', ['create-keychain', '-p', 'x', path.join(outsideDir, 'k.keychain-db')], { HOME: home }, undefined, false],
    ['a -i line whose keychain is outside', ['-i'], { HOME: home }, line('add-generic-password', path.join(outsideDir, 'k.keychain-db')), false],
    ['a -i line with a verb that is not allowed', ['-i'], { HOME: home }, 'list-keychains -s "' + kc + '"\n', false],
    ['a verb that is not allowed', ['find-generic-password', '-s', 'svc', '-w', kc], { HOME: home }, undefined, false],
    ['HOME outside the base', ['create-keychain', '-p', 'x', kc], { HOME: outsideDir }, undefined, false],
    ['a symbolic link inside the base that points out', ['create-keychain', '-p', 'x', path.join(link, 'k.keychain-db')], { HOME: home }, undefined, false],
    ['HOME through a symbolic link that points out', ['create-keychain', '-p', 'x', kc], { HOME: path.join(link, 'home') }, undefined, false],
    ['a sibling directory sharing the base prefix', ['create-keychain', '-p', 'x', path.join(sibling, 'k.keychain-db')], { HOME: home }, undefined, false],
    ['a .. walk out of the base', ['create-keychain', '-p', 'x', path.join(base, '..', path.basename(outsideDir), 'k.keychain-db')], { HOME: home }, undefined, false],
    ['a relative keychain path', ['create-keychain', '-p', 'x', 'k.keychain-db'], { HOME: home }, undefined, false],
    ['a -i run with no line', ['-i'], { HOME: home }, '', false],
  ];
  for (const [name, args, env, input, allowed] of rows) {
    assert.equal(realSecurityRefusal(base, args, env, input) === null, allowed, name);
  }
});

// ------------------------------------------------------------------------- the credential oracle (#484)

/** sha256 of the inputs as JSON, so the golden pins them without holding any. @param {unknown} inputs */
function inputsDigest(inputs) {
  return crypto.createHash('sha256').update(JSON.stringify(inputs)).digest('hex');
}

/** The oracle's inputs: named cases and a deterministic generated set, by detector. */
function oracleInputs() {
  const odd = ['\x1c', '\x1d', '\x1e', '\x1f', '\x85', '\ufeff', '\u00a0', '\u2028', '\u0130', '\u0131', '\u212a', '\u017f', ' ', '\t'];
  /** @param {string} alphabet @param {string} seed @param {number} n @param {number} len */
  const gen = (alphabet, seed, n, len) => {
    const chars = Array.from(alphabet);
    /** @type {string[]} */
    const out = [];
    for (let i = 0; i < n; i++) {
      const bytes = crypto.createHash('sha256').update(seed + i).digest();
      out.push([...bytes].slice(0, len).map((b) => chars[b % chars.length]).join(''));
    }
    return out;
  };
  const url = ['https://u:p@h/', 'https://u:@h/', 'https://:p@h/', 'https://u@h/', 'https://u:p/h@x', 'https://u p:q@h', 'http://a:b:c@h', 'x://:a:@h',
    'https://h/?token=1', 'https://h/?Token=1', 'https://h/?a=1&api_key=2', 'https://h/?apikey', 'https://h/?x.auth-y=1', 'https://h/?pre-passwd=1',
    'https://h/x?mytoken', '?secret=', '&k=1', '?key=', '?ke y=1', '://a:b@', ':// a:b@', 'no url at all', '',
    ...odd.flatMap((c) => ['https://u' + c + ':p@h', 'https://u:p' + c + '@h', 'https://h/?api' + c + 'key=1', 'https://h/?' + c + 'token=1', '?to' + c + 'ken=1']),
    ...gen(':/@?&=. akstpe-_\u0130\u0131\u212a\u017f\x85\ufeff', 'url', 200, 14)];
  const value = ['Bearer ' + 'a'.repeat(9), 'Bearer short', 'x-token: v', 'Cookie:v', 'authorization: x', 'api-key:\tv', 'secret :v', 'password:',
    'basic ' + 'Zm9vOmJhcg=='.repeat(2), 'token ' + 'a'.repeat(8), 'xtoken ' + 'a'.repeat(8), '-----BEGIN ' + 'PRIVATE KEY-----', '-----BEGIN RSA ' + 'PRIVATE KEY-----',
    'gh' + 'p_' + 'a'.repeat(20), 'xgh' + 'p_' + 'a'.repeat(20), '\u00e9gh' + 'p_' + 'a'.repeat(20), 'sk' + '-' + 'a'.repeat(16), 'AK' + 'IA' + 'A'.repeat(16),
    ...odd.flatMap((c) => ['Bearer' + c + 'a'.repeat(9), 'Bearer ' + c.repeat(8), 'tok' + c + 'en: v', 'secret' + c + ': v', 'authorization:' + c, 'authorization: ' + c + 'x',
      'token aaaaaaa' + c, 'bearer ' + 'b'.repeat(4) + c + 'b'.repeat(4), c + 'basic ' + 'c'.repeat(9), 'coo' + c + 'kie:x', 'pa' + c + 'ssword:x']),
    ...gen('abeknorst :\u0130\u0131\u212a\u017f\x85\ufeff\x1c=', 'value', 200, 16)];
  const name = ['API_KEY', 'api-key', 'MY_TOKEN', 'SESSION_ID', 'X_PAT', 'PAT', 'PATH', 'KEYS', 'MONKEY', 'A_KEY_B', 'KEY\n', 'REGION', 'auth_mode',
    ...odd.flatMap((c) => ['TO' + c + 'KEN', 'A' + c + 'KEY', 'KEY' + c, 'secret' + c, 'P' + c + 'T']),
    'ap\u0130_key', 'ap\u0131_key', 'to\u212aen', '\u017fecret', 'pa\u017f\u017fword', 'cooK\u0131e',
    ...gen('ACEIKNOPSTY_.-\u0130\u0131\u212a\u017f', 'name', 150, 8)];
  return { url, value, name };
}
