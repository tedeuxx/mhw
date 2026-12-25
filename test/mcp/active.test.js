// src/commands/mcp-active.js (#485, S14 of #470): the cases the deleted mcp_render_test.py and S13's
// test/render/mcp.test.js held for global/mcp/mcp_active.py, now on the Node form, on
// throwaway HOMEs: switch on, switch off, check. Every server, command and value is SYNTHETIC. No test runs
// the real `security` binary, reads a real Keychain or a real HOME. The parity transcripts are
// test/mcp/active-golden.test.js; this file holds the behaviour rows and the unit rows behind them.
import { test, after, describe as group } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { throwawayHome, which } from '../helpers/home.js';
import { mcpHomes } from '../helpers/mcp-home.js';
import * as M from '../../src/render/mcp.js';
import * as A from '../../src/commands/mcp-active.js';
import { put, putJson, activeHome, policyCopy } from '../render/mcp-cases.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const RENDER = path.join(ROOT, 'src', 'render', 'mcp.js');
const POSIX = process.platform !== 'win32';
const DARWIN = process.platform === 'darwin';
const GIT = which('git');
const STAMP = 'release: v0.0.0-test; commit: synthetic';
const box = throwawayHome('mcp-active');
after(() => box.cleanup());
const BASE = box.dir;
const POSIX_ONLY = !POSIX && 'the active set is not applied on Windows';

const { mkHome, data, targets, writeSource, cleanEnv, run, manifest } = mcpHomes(BASE, RENDER);
/** @param {string} h @param {string} m @param {string[]} [more] @param {Record<string, string>} [env] */
const active = (h, m, more = [], env = undefined) => run(h, ['--active', '--mode=' + m, '--stamp=' + STAMP, ...more], env);
/** @param {string} h @param {string} m */
const policy = (h, m) => run(h, ['--policy', '--mode=' + m, '--stamp=' + STAMP]);
/** @param {string} p */
const read = (p) => fs.readFileSync(p, 'utf8');
/** @param {string} p */
const jload = (p) => JSON.parse(read(p));
/** @param {string} p */
const mode = (p) => fs.statSync(p).mode & 0o777;
/** An ordered dict, as the renderer reads JSON. @param {Array<[string, any]>} pairs @returns {Map<string, any>} */
const map = (pairs) => new Map(pairs);
/** A Map tree as plain JSON. @param {unknown} v */
const plain = (v) => JSON.parse(JSON.stringify(v, (_k, x) => (x instanceof Map ? Object.fromEntries(x) : x)));
const policyEntry = () => M.entry('claude-code', M.get(M.loadPolicy(), 'servers').get('chrome-devtools'));
/** A Ctx on a throwaway HOME whose output is collected. @param {string} h @param {Partial<M.Ctx>} [over] */
function ctxOf(h, over = {}) {
  const out = { stdout: '', stderr: '' };
  /** @type {M.Ctx} */
  const ctx = { env: cleanEnv(h), platform: process.platform, cwd: BASE, out: (s) => { out.stdout += s; }, err: (s) => { out.stderr += s; }, ...over };
  return { ctx, out };
}

// ------------------------------------------------------------------------------- through the CLI

group('the active set, through the CLI', { skip: POSIX_ONLY }, () => {
  /** @param {string} name */
  const home = (name) => {
    const h = mkHome(name);
    activeHome({ home: h, data: data(h), base: BASE });
    if (DARWIN) putJson(targets(h)['claude-desktop'], { mcpServers: { 'set-a': { command: '/bin/echo' }, 'desk-out': { command: '/bin/echo' } } });
    return { h, settings: path.join(h, '.claude', 'settings.json') };
  };

  test('validation: the surface the set is on, and connectors', () => {
    const base = { version: 1, servers: { a: { command: 'x' } } };
    assert.deepEqual(M.validate({ ...base, active_set: {} }, 'darwin'), []);
    assert.deepEqual(M.validate({ ...base, active_set: { connectors: { Synth: 'on', Other: 'off' } } }, 'darwin'), []);
    const narrow = { version: 1, servers: { a: { command: 'x', surfaces: ['claude-desktop'] } } };
    assert.deepEqual(M.validate(narrow, 'darwin'), []);
    assert.ok(M.validate({ ...narrow, active_set: {} }, 'darwin').some((e) => e.includes('the active set is on in Claude Code')));
    for (const bad of [[], { connectors: [] }, { connectors: { Synth: 'maybe' } }, { connectors: { ' Synth': 'on' } }, { connectors: { '': 'on' } }, { unknown: 1 }, { description: 3 }]) {
      assert.notDeepEqual(M.validate({ ...base, active_set: bad }, 'darwin'), [], JSON.stringify(bad));
    }
    const doc = { version: 1, active_set: {}, servers: { 'chrome-devtools': policyCopy({ surfaces: ['claude-desktop'] }) } };
    assert.ok(M.validate(doc, 'darwin').some((e) => e.includes('the active set is on in Claude Code')));
    assert.deepEqual(M.validate(doc, 'darwin', M.policySurfaces(M.loadPolicy())), []);
  });

  test('undeclared, or with no definition, only claude-in-chrome is turned off, and uninstall turns it back on (#701)', () => {
    const { h } = home('home-active-undeclared');
    writeSource(h, { version: 1, servers: { 'set-a': { command: '/bin/echo' } } });
    const file = path.join(h, '.claude', 'settings.json');
    const seed = jload(file);
    const c = active(h, 'check');
    assert.equal(c.code, 1, c.all);
    assert.match(c.stdout, /SKIP {4}MCP active set: not declared .* so no server but claude-in-chrome is turned off/);
    assert.ok(c.stdout.includes('DRIFT   claude-code: on: claude-in-chrome (1); install turns them off'), c.stdout);
    assert.deepEqual(jload(file), seed);
    assert.equal(active(h, 'install').code, 0);
    const denied = [...seed.deniedMcpServers, { serverName: 'claude-in-chrome' }];
    assert.deepEqual(jload(file).deniedMcpServers, denied);
    assert.equal(active(h, 'check').code, 0);
    fs.rmSync(path.join(data(h), 'local-overlay', 'mcp-servers.json'));
    const p = active(h, 'install');
    assert.equal(p.code, 0);
    assert.match(p.stdout, /no local MCP definition/);
    assert.deepEqual(jload(file).deniedMcpServers, denied);
    assert.equal(active(h, 'uninstall').code, 0);
    assert.deepEqual(jload(file), seed);
  });

  test('switch off, check, switch on: install turns off, check is clean, uninstall restores byte for byte', () => {
    const { h, settings } = home('home-active');
    const t = targets(h);
    const seed = Object.fromEntries(Object.entries(t).map(([k, v]) => [k, read(v)]));
    const seedSettings = read(settings);
    let p = active(h, 'check');
    assert.equal(p.code, 1, p.all);
    assert.ok(p.stdout.includes('DRIFT   claude-code: on outside the set: claude-in-chrome, out-u, plugin:plug2:local, plugin:plug1:web, claude.ai Synth Off (5)'));
    assert.ok(p.stdout.includes('NOTE    claude-code: browser tool(s) ADR-0058 withdrew, chrome-devtools being the one browser tool: claude-in-chrome on, install denies it'));
    assert.ok(p.stdout.includes('NOTE    claude-code: claude.ai connector(s) declared off: claude.ai Synth Off on, install denies it (documented'), 'ADR-0059: the connector is named before install');
    assert.ok(!p.stdout.includes('claude.ai Synth On'), 'a connector declared on is not named as off');
    if (DARWIN) assert.ok(p.stdout.includes('desk-out (1)'));
    for (const kept of ['owners-own']) assert.ok(!p.stdout.includes(kept), kept);
    assert.ok(!p.stdout.replaceAll('chrome-devtools being the one browser tool', '').includes('chrome-devtools'), 'the policy server is kept');
    p = active(h, 'dry-run');
    assert.ok(p.stdout.includes('claude.ai connector(s) declared off: claude.ai Synth Off on, install denies it ('), 'ADR-0059: a dry run reads the file and writes nothing, so it never says off');
    assert.ok(!p.stdout.includes('claude.ai Synth Off off'), 'ADR-0059: a dry run does not say off');
    p = active(h, 'install');
    assert.equal(p.code, 0, p.all);
    assert.ok(p.stdout.includes('claude.ai connector(s) declared off: claude.ai Synth Off off, by a deniedMcpServers entry ('), 'ADR-0059: install names the entry it writes');
    assert.ok(!p.all.includes('synth.example'));
    assert.deepEqual(jload(settings).deniedMcpServers, [{ serverName: 'owners-own' }, { serverName: 'claude-in-chrome' }, { serverName: 'out-u' }, { serverCommand: ['/bin/cat', '-u'] }, { serverUrl: 'https://synth.example/mcp' }, { serverName: 'claude.ai Synth Off' }]);
    assert.equal(read(t['claude-code']), seed['claude-code'], '~/.claude.json is read, never written');
    assert.equal(mode(settings + '.pmhwc-mcp-active-backup'), 0o600);
    assert.deepEqual(jload(manifest(h)).active['claude-code'].map((/** @type {any} */ x) => x.label), ['claude-in-chrome', 'out-u', 'plugin:plug2:local', 'plugin:plug1:web', 'claude.ai Synth Off']);
    p = active(h, 'check');
    assert.ok(!p.stdout.includes('DRIFT'));
    assert.ok(p.stdout.includes('claude-in-chrome off, by a deniedMcpServers entry (documented in the settings reference, not probed'));
    assert.ok(p.stdout.includes('claude.ai connector(s) declared off: claude.ai Synth Off off, by a deniedMcpServers entry (documented'), 'ADR-0059: the check names the connector off');
    assert.ok(!active(h, 'install').stdout.includes('CHANGED'));
    p = active(h, 'uninstall');
    assert.ok(!p.stdout.includes('NOTE'), 'uninstall reports no browser state');
    assert.equal(p.code, 0, p.all);
    assert.deepEqual(jload(settings), JSON.parse(seedSettings));
    assert.ok(!fs.existsSync(manifest(h)));
  });

  test('a server that joins the set, or an undeclared set, is turned back on', () => {
    const { h, settings } = home('home-active-join');
    assert.equal(active(h, 'install').code, 0);
    writeSource(h, { version: 1, active_set: {}, servers: { 'set-a': { command: '/bin/echo' }, 'out-u': { command: '/bin/echo' } } });
    assert.match(active(h, 'install').stdout, /CHANGED claude-code: turned back on out-u/);
    writeSource(h, { version: 1, servers: { 'set-a': { command: '/bin/echo' } } });
    assert.equal(active(h, 'install').code, 0);
    assert.deepEqual(jload(settings).deniedMcpServers, [{ serverName: 'owners-own' }, { serverName: 'claude-in-chrome' }]);
  });

  test('policy uninstall keeps the active record', () => {
    const { h, settings } = home('home-active-policy');
    assert.equal(active(h, 'install').code, 0);
    assert.equal(policy(h, 'uninstall').code, 0);
    assert.ok('active' in jload(manifest(h)));
    assert.equal(active(h, 'uninstall').code, 0);
    assert.deepEqual(jload(settings).deniedMcpServers, [{ serverName: 'owners-own' }]);
  });

  test('a plugin deny that would block a kept server is reported, not written', () => {
    const pc = plain(policyEntry());
    const cases = [[{ command: '/bin/cat', args: ['-u'] }, false], [{ command: '/usr/bin/synth-rendered', args: ['--x'] }, false], [{ type: 'http', url: 'https://SET.example:443/other' }, false],
      [{ command: pc.command, args: pc.args }, false], [{ command: '/bin/synth-chrome' }, true], [{ command: '/bin/cat', args: ['-n'] }, true], [{ type: 'http', url: 'https://other.example/mcp' }, true]];
    cases.forEach(([server, denied], i) => {
      const h = mkHome('home-active-collide-' + i);
      putJson(targets(h)['claude-code'], { mcpServers: { 'set-a': { type: 'stdio', command: '/bin/cat', args: ['-u'] }, 'set-web': { type: 'http', url: 'https://set.example/mcp' }, 'claude-in-chrome': { command: '/bin/synth-chrome' } } });
      writeSource(h, { version: 1, active_set: {}, servers: { 'set-a': { command: '/bin/cat', args: ['-u'] }, 'set-r': { command: '/usr/bin/synth-rendered', args: ['--x'] }, 'set-web': { command: '/bin/echo' } } });
      putJson(path.join(h, '.claude', 'plugins', 'synced', 'src', 'plug', '.mcp.json'), { mcpServers: { p: server } });
      const p = active(h, 'install');
      assert.equal(p.code, 0, p.all);
      const s = path.join(h, '.claude', 'settings.json');
      // ADR-0058: claude-in-chrome is denied under every declared set, so it is left out of this count.
      const written = (fs.existsSync(s) ? jload(s).deniedMcpServers || [] : []).filter((/** @type {any} */ e) => e.serverName !== 'claude-in-chrome');
      assert.equal(written.length > 0, denied, 'case ' + i);
      assert.equal(p.stdout.includes('as a server kept on'), !denied, 'case ' + i);
    });
  });

  test("check names a set member an owner's deny entry blocks; an owner's empty deny list stays on uninstall", () => {
    const h = mkHome('home-active-blocked');
    writeSource(h, { version: 1, active_set: {}, servers: { 'set-a': { command: '/bin/cat', args: ['-u'] } } });
    putJson(targets(h)['claude-code'], { mcpServers: { 'set-a': { command: '/bin/cat', args: ['-u'] } } });
    putJson(path.join(h, '.claude', 'settings.json'), { deniedMcpServers: [{ serverCommand: ['/bin/cat', '-u'] }] });
    assert.ok(active(h, 'check').stdout.includes('ABSENT  claude-code: set member(s) blocked by a deniedMcpServers entry mhw did not write: set-a (1)'));
    const { h: h2, settings } = home('home-active-empty-deny');
    putJson(settings, { deniedMcpServers: [] });
    assert.equal(active(h2, 'install').code, 0);
    assert.ok(jload(settings).deniedMcpServers.length);
    assert.equal(active(h2, 'uninstall').code, 0);
    assert.deepEqual(jload(settings), { deniedMcpServers: [] });
  });

  test('a committable definition is refused, through the renderer', { skip: !GIT && 'git not available' }, () => {
    const h = mkHome('home-active-git');
    const repo = path.join(BASE, 'an-active-git-repo');
    fs.rmSync(repo, { recursive: true, force: true });
    fs.mkdirSync(repo);
    spawnSync(/** @type {string} */ (GIT), ['init', '-q', repo]);
    const src = path.join(repo, 'mcp-servers.json');
    putJson(src, { version: 1, servers: {}, active_set: {} });
    const p = active(h, 'check', ['--source=' + src]);
    assert.equal(p.code, 2, p.all);
    assert.match(p.stderr, /could be committed/);
  });

  test('ADR-0058: claude-in-chrome is denied whatever is wrong with the definition, which is still refused', () => {
    const file = (/** @type {string} */ h) => path.join(h, '.claude', 'settings.json');
    for (const [name, text] of [['json', '{ nope'], ['shape', '{"version":1,"servers":"x","active_set":{}}'], ['key', '{"version":1,"servers":{},"active_set":{"wrong":1}}']]) {
      const h = mkHome('home-active-bad-' + name);
      const src = writeSource(h, { version: 1, active_set: {}, servers: {} });
      // What a valid definition turned off stays off: nothing says it is wanted back.
      putJson(targets(h)['claude-code'], { mcpServers: { other: { command: '/bin/echo' } } });
      assert.equal(active(h, 'install').code, 0);
      const s = jload(file(h));
      assert.deepEqual(s.deniedMcpServers, [{ serverName: 'other' }, { serverName: 'claude-in-chrome' }]);
      putJson(file(h), { ...s, deniedMcpServers: [{ serverName: 'other' }] });
      fs.writeFileSync(src, text);
      const c = active(h, 'check');
      assert.equal(c.code, 2, c.all);
      assert.ok(c.stdout.includes('DRIFT   claude-code: on: claude-in-chrome (1)'), c.all);
      const p = active(h, 'install');
      assert.equal(p.code, 2, p.all);
      assert.notEqual(p.stderr, '');
      assert.deepEqual(jload(file(h)).deniedMcpServers, s.deniedMcpServers);
      assert.equal(active(h, 'check').code, 2, 'the definition is still wrong');
      assert.doesNotMatch(active(h, 'check').stdout, /DRIFT/);
      assert.equal(active(h, 'uninstall').code, 0);
      assert.equal(jload(file(h)).deniedMcpServers, undefined);
    }
  });

  test('python3 is not needed: with no python3 and no node on PATH the active set runs', () => {
    const h = mkHome('home-active-nopython');
    writeSource(h, { version: 1, active_set: {}, servers: {} });
    const empty = path.join(BASE, 'empty-path');
    fs.mkdirSync(empty, { recursive: true });
    const p = run(h, ['--active', '--mode=check'], cleanEnv(h, { PATH: empty }));
    assert.equal(p.code, 1, p.all); // ADR-0058: the claude-in-chrome deny is drift until install
    assert.ok(p.stdout.includes('DRIFT   claude-code: on outside the set: claude-in-chrome (1)'), p.all);
    assert.ok(!p.all.includes('python3'), p.all);
  });

  test('the --lib bridge is gone: it is an unknown argument', () => {
    const p = run(BASE, ['--lib=paths']);
    assert.equal(p.code, 2);
    assert.match(p.stderr, /unknown argument: --lib=paths/);
  });

  test('ADR-0058: claude-in-chrome is denied with no file naming it', () => {
    const h = mkHome('home-active-browser');
    writeSource(h, { version: 1, active_set: {}, servers: { 'set-a': { command: '/bin/echo' } } });
    putJson(targets(h)['claude-code'], { mcpServers: { 'set-a': { type: 'stdio', command: '/bin/echo' } } });
    const denied = () => jload(path.join(h, '.claude', 'settings.json')).deniedMcpServers;
    let p = active(h, 'check');
    assert.equal(p.code, 1, p.all);
    assert.ok(p.stdout.includes('DRIFT   claude-code: on outside the set: claude-in-chrome (1)'), p.stdout);
    p = active(h, 'install');
    assert.equal(p.code, 0, p.all);
    assert.deepEqual(denied(), [{ serverName: 'claude-in-chrome' }]);
    p = active(h, 'check');
    assert.equal(p.code, 0, p.all);
    assert.equal(active(h, 'uninstall').code, 0);
    assert.equal(denied(), undefined, 'the key mhw added leaves with its last entry');
  });

  test('ADR-0058: a fresh home with no definition denies claude-in-chrome; a declared set may not keep it', () => {
    const f = mkHome('home-active-browser-fresh');
    assert.equal(active(f, 'install').code, 0);
    assert.deepEqual(jload(path.join(f, '.claude', 'settings.json')), { deniedMcpServers: [{ serverName: 'claude-in-chrome' }] });
    const h = mkHome('home-active-browser-named');
    writeSource(h, { version: 1, active_set: {}, servers: { 'set-a': { command: '/bin/echo' }, 'claude-in-chrome': { command: '/bin/echo' } } });
    putJson(targets(h)['claude-code'], { mcpServers: { 'set-a': { command: '/bin/echo' }, 'claude-in-chrome': { command: '/bin/echo' } } });
    const p = active(h, 'install');
    assert.equal(p.code, 0, p.all);
    assert.ok(p.stdout.includes('REPORT  claude-in-chrome: browser tool(s) ADR-0058 withdrew (chrome-devtools is the one browser tool), named in a definition that declares an active set: left out of the set'), p.stdout);
    assert.deepEqual(jload(path.join(h, '.claude', 'settings.json')).deniedMcpServers, [{ serverName: 'claude-in-chrome' }]);
    assert.equal(active(h, 'check').code, 0);
  });

  test('a settings file keeps its indentation; one the settings step refuses for its shape is not written', () => {
    const h = mkHome('home-active-shape');
    const file = path.join(h, '.claude', 'settings.json');
    fs.writeFileSync(file, '{\n    "model": "synthetic"\n}\n');
    assert.equal(active(h, 'install').code, 0);
    assert.match(fs.readFileSync(file, 'utf8'), /^\{\n {4}"model": "synthetic",\n {4}"deniedMcpServers": \[/);
    for (const bad of ['{ "permissions": { "deny": "x" } }\n', '{ "permissions": [] }\n', '{ "hooks": 3 }\n', '{"hooks": {"UserPromptSubmit": "x"}}\n', '{"a":'.repeat(300) + '{}' + '}'.repeat(300)]) {
      fs.writeFileSync(file, bad);
      const p = active(h, 'install');
      assert.equal(p.code, 3, p.all);
      assert.match(p.stderr, /REFUSE {2}claude-code: (its (permissions|hooks|hooks or permissions) section has an unexpected shape|not readable by the settings merge); left untouched/);
      assert.equal(fs.readFileSync(file, 'utf8'), bad);
    }
  });

  test('computer-use stays on, declared set or not, and a deny an earlier install wrote for it is taken back (#701)', () => {
    for (const [name, doc] of /** @type {Array<[string, any]>} */ ([['none', null], ['undeclared', { version: 1, servers: {} }], ['declared', { version: 1, active_set: {}, servers: { 'set-a': { command: '/bin/echo' } } }]])) {
      const h = mkHome('home-active-computer-' + name);
      if (doc) writeSource(h, doc);
      putJson(targets(h)['claude-code'], { mcpServers: { 'set-a': { command: '/bin/echo' }, 'computer-use': { command: '/bin/echo' } } });
      const file = path.join(h, '.claude', 'settings.json');
      const entry = { serverName: 'computer-use' };
      putJson(file, { deniedMcpServers: [entry] });
      putJson(manifest(h), { version: 1, surfaces: {}, stamps: {}, active: { 'claude-code': [{ entry, label: 'computer-use' }], stamp: STAMP } });
      const p = active(h, 'install');
      assert.equal(p.code, 0, p.all);
      assert.ok(p.stdout.includes('turned back on computer-use (1)'), p.stdout);
      assert.deepEqual(jload(file).deniedMcpServers, [{ serverName: 'claude-in-chrome' }], name);
      assert.equal(active(h, 'check').code, 0, name);
    }
  });

  test('a write that fails refuses the run with exit 3 and names the file', { skip: (process.getuid?.() === 0) && 'root writes anywhere' }, () => {
    const { h } = home('home-active-readonly');
    const dir = path.join(h, '.claude');
    fs.chmodSync(dir, 0o500);
    try {
      const p = active(h, 'install');
      assert.equal(p.code, 3, p.all);
      assert.match(p.stderr, /cannot write .*settings\.json/);
    } finally {
      fs.chmodSync(dir, 0o700);
    }
  });
});

// ------------------------------------------------------------------------------------- the unit rows

test('Windows: the active set is not applied, and says so', () => {
  const { ctx, out } = ctxOf(BASE, { platform: 'win32' });
  assert.equal(A.activeRun('install', STAMP, null, ctx), 0);
  assert.equal(out.stdout, 'SKIP    MCP active set: not applied on Windows (MCP active set)\n');
});

test('an unexpected manifest record is refused before anything is read', () => {
  const h = mkHome('home-unit-manifest');
  putJson(manifest(h), { version: 1, surfaces: {}, active: { 'claude-code': 'x' } });
  const { ctx } = ctxOf(h, { platform: 'linux' }); // on Windows the run says SKIP before it reads the manifest
  assert.throws(() => A.activeRun('check', STAMP, null, ctx), (e) => e instanceof M.Refuse && e.code === 3 && /unexpected shape/.test(e.message));
  for (const [rec, ok] of /** @type {Array<[unknown, boolean]>} */ ([[new Map(), true], [[], false], [map([['codex', map([['a', 'x']])]]), true], [map([['kiro', map([['a', []]])]]), true], [map([['claude-code', [map([['entry', new Map()], ['label', 'l']])]]]), true], [map([['claude-code', [3]]]), false]])) {
    assert.equal(A.validRecord(rec), ok, JSON.stringify(plain(rec)));
  }
});

test('names and the exempt list', () => {
  assert.equal(A.names(['a', 'b']), 'a, b (2)');
  assert.equal(A.names([]), ' (0)');
  assert.deepEqual(A.EXEMPT, ['node_repl', 'computer-use']);
  assert.equal(A.CLAUDE_BUILTIN_BROWSER, 'claude-in-chrome');
  assert.deepEqual(M.BROWSER_WITHDRAWN, ['claude-in-chrome']);
  assert.equal(M.BROWSER_TOOL, 'chrome-devtools');
  assert.equal(A.BACKUP, '.pmhwc-mcp-active-backup');
});

test('planClaude on its own', () => {
  assert.throws(() => A.planClaude(map([['deniedMcpServers', 'x']]), [], []), (e) => e instanceof M.Refuse && /not a list/.test(e.message));
  const e1 = map([['serverName', 'a']]);
  const c = A.planClaude(map([['deniedMcpServers', [map([['serverName', 'mine']]), map([['serverName', 'old']])]]]), [[e1, 'a']], [map([['entry', map([['serverName', 'old']])], ['label', 'old']])]);
  assert.deepEqual(plain(c.next).deniedMcpServers, [{ serverName: 'mine' }, { serverName: 'a' }]);
  assert.deepEqual(c.gone.map((p) => M.get(p, 'label')), ['old']);
  assert.deepEqual(plain(A.planClaude(new Map(), [], []).next), {}, 'no key is added for nothing');
});

test('deny matching: names, commands with and without ${VAR}, wildcards and hosts', () => {
  const kept = map([['command', '${SYNTH_MCP_DIR}/bin/x'], ['args', ['-q']]]);
  const env = { SYNTH_MCP_DIR: '/synth' };
  /** @param {Record<string, unknown>} o */
  const m = (o) => new Map(Object.entries(o));
  assert.equal(A.denyMatches(m({ serverCommand: ['/synth/bin/x', '-q'] }), 'k', kept, env), true);
  assert.equal(A.denyMatches(m({ serverCommand: ['/other/bin/x', '-q'] }), 'k', kept, env), false);
  assert.equal(A.denyMatches(m({ serverCommand: ['${SYNTH_MCP_DIR}/bin/x', '-q'] }), 'k', kept, {}), true);
  const w = m({ serverUrl: 'https://*.synth.example/*' });
  assert.equal(A.denyMatches(w, 'k', m({ url: 'https://A.Synth.Example/mcp' }), env), true);
  assert.equal(A.denyMatches(w, 'k', m({ url: 'https://other.example/mcp' }), env), false);
  assert.equal(A.denyMatches(w, 'k', m({ command: '/bin/echo' }), env), false);
  assert.equal(A.denyMatches(m({ serverName: 'k' }), 'k', m({}), env), true);
  assert.equal(A.denyMatches(m({ serverUrl: 'https://H.example./a' }), 'k', m({ url: 'https://h.example:8443/b' }), env), true);
  assert.equal(A.denyMatches(m({ serverUrl: 'no host' }), 'k', m({ url: 'no host' }), env), false);
  assert.equal(A.denyMatches('x', 'k', m({}), env), false);
  assert.equal(A.denyMatches(m({ serverCommand: ['/bin/x'] }), 'k', m({ command: '/bin/x', args: [1] }), env), false);
});

test('expandvars as os.path.expandvars reads it on POSIX', () => {
  const env = { A: 'x', B_1: 'y', E: '' };
  /** @type {Array<[string, string]>} */
  const rows = [['$A/${B_1}', 'x/y'], ['$Z ${Z} ${} $ $$A', '$Z ${Z} ${} $ $x'], ['${A', '${A'], ['plain', 'plain'], ['$E-', '-'], ['${A}${A}', 'xx'], ['$A_', '$A_']];
  for (const [i, o] of rows) assert.equal(A.expandvars(i, env), o, i);
});

test('fnmatchcase as Python reads a pattern', () => {
  /** @type {Array<[string, string, boolean]>} */
  const rows = [['abc', 'a*', true], ['abc', '*c', true], ['abc', 'a?c', true], ['abc', 'a?', false], ['', '*', true], ['', '', true], ['a', '', false],
    ['abc', '**c', true], ['a[b', 'a[b', true], ['ab', 'a[!c]', true], ['ac', 'a[!c]', false], ['a-', 'a[-]', true], ['ab', 'a[a-c]', true], ['ad', 'a[a-c]', false],
    ['a]', 'a[]]', true], ['ax', 'a[!]', false], ['a!', 'a[!]', false], ['a[!]', 'a[!]', true], ['a-', 'a[a-]', true], ['az', 'a[z-a]', false],
    ['a\\', 'a[\\]', true], ['ab', 'a[^b]', true], ['a^', 'a[^b]', true], ['aXbXc', 'a*b*c', true], ['abcabd', '*abd', true], ['https://a.b/x', 'https://*.b/*', true]];
  for (const [n, p, want] of rows) assert.equal(A.fnmatchcase(n, p), want, n + ' ~ ' + p);
});

test('the URL host as urlsplit().hostname reads it, and its ValueErrors', () => {
  /** @type {Array<[string, string | null]>} */
  const rows = [['https://U:P@Host.Example:443/x', 'host.example'], ['https://[::1]:8/x', '::1'], ['https://[fe80::1%25eth0]/', 'fe80::1%25eth0'], ['//h/p', 'h'], ['h/p', null],
    ['https:///p', null], ['  https://h', 'h'], ['ht\ttps://h', 'h'], ['1http://h', null], ['https://[v1.x]/', 'v1.x'], ['https://h:x?q', 'h']];
  for (const [u, want] of rows) assert.equal(A.urlHostname(u), want, u);
  for (const bad of ['https://[::1/x', 'https://::1]/', 'https://x[::1]/', 'https://[::1]x/', 'https://[1.2.3.4]/', 'https://[vz.x]/', 'https://[zz]/', 'https://a＃b/']) {
    assert.throws(() => A.urlHostname(bad), Error, bad);
    assert.equal(A.hostOf(bad), null, bad);
  }
  assert.equal(A.hostOf('https://h.example../x'), 'h.example');
});

test('plugin servers: installed and synced roots, hidden names skipped, .mcp.json flat or nested, plugin.json inline', () => {
  const h = mkHome('home-unit-plugins');
  const base = path.join(h, '.claude', 'plugins');
  putJson(path.join(base, 'synced', 's', 'p1', '.mcp.json'), { a: { command: 'x' } });
  putJson(path.join(base, 'synced', 's', 'p2', '.mcp.json'), { mcpServers: { b: { command: 'x' }, n: 1 } });
  putJson(path.join(base, 'synced', 's', '.h', '.mcp.json'), { c: { command: 'x' } });
  putJson(path.join(base, 'synced', '.hid', 'p3', '.mcp.json'), { d: { command: 'x' } });
  put(path.join(base, 'synced', 's', 'file'), 'x');
  const inst = path.join(BASE, 'plugin-inst');
  putJson(path.join(inst, '.claude-plugin', 'plugin.json'), { mcpServers: { e: { command: 'x' } } });
  putJson(path.join(base, 'installed_plugins.json'), { plugins: { 'pi@m': [{ installPath: inst }] } });
  const { ctx } = ctxOf(h);
  assert.deepEqual(A.pluginServers(h, ctx).map(([l]) => l), ['plugin:pi:e', 'plugin:p1:a', 'plugin:p2:b']);
  /** @param {Record<string, unknown>} o */
  const m = (o) => new Map(Object.entries(o));
  assert.equal(A.pluginEntry(m({ url: '' })), null);
  assert.equal(A.pluginEntry(m({ url: 'https://h/*' })), null);
  assert.deepEqual(plain(A.pluginEntry(m({ url: 'https://h/x' }))), { serverUrl: 'https://h/x' });
  assert.equal(A.pluginEntry(m({ command: '' })), null);
  assert.equal(A.pluginEntry(m({ command: 'x', args: 'no' })), null);
  assert.deepEqual(plain(A.pluginEntry(m({ command: 'x' }))), { serverCommand: ['x'] });
});

test('readJsonObject: absent, unreadable, not an object', () => {
  const d = path.join(BASE, 'unit-json');
  fs.mkdirSync(d, { recursive: true });
  assert.deepEqual(A.readJsonObject(path.join(d, 'absent.json'))[0], false);
  put(path.join(d, 'bad.json'), '{');
  assert.throws(() => A.readJsonObject(path.join(d, 'bad.json')), /not readable JSON \(JSONDecodeError\)/);
  put(path.join(d, 'list.json'), '[]');
  assert.throws(() => A.readJsonObject(path.join(d, 'list.json')), /not a JSON object/);
  if (POSIX) assert.throws(() => A.readJsonObject(d), /not readable JSON \(IsADirectoryError\)/);
});
