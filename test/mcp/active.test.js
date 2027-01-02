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
import { mcpActiveLines } from '../../src/commands/status.js';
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
    assert.ok(p.stdout.includes('DRIFT   claude-code: on outside the set: claude-in-chrome, out-u, plugin:plug2:local, plugin:plug1:web, plugin:plug1:varred, plugin:plug1:leaky, plugin:plug1:envurl, claude.ai Synth Off (8)'));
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
    assert.deepEqual(jload(settings).deniedMcpServers, [{ serverName: 'owners-own' }, { serverName: 'claude-in-chrome' }, { serverName: 'out-u' }, { serverName: 'plugin:plug2:local' }, { serverName: 'plugin:plug1:web' }, { serverName: 'plugin:plug1:varred' }, { serverName: 'plugin:plug1:leaky' }, { serverName: 'plugin:plug1:envurl' }, { serverName: 'claude.ai Synth Off' }]);
    assert.equal(read(t['claude-code']), seed['claude-code'], '~/.claude.json is read, never written');
    assert.equal(mode(settings + '.pmhwc-mcp-active-backup'), 0o600);
    assert.deepEqual(jload(manifest(h)).active['claude-code'].map((/** @type {any} */ x) => x.label), ['claude-in-chrome', 'out-u', 'plugin:plug2:local', 'plugin:plug1:web', 'plugin:plug1:varred', 'plugin:plug1:leaky', 'plugin:plug1:envurl', 'claude.ai Synth Off']);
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

  test('every plugin server outside the set is denied by its own name, and no connector is blocked by its address (#946)', () => {
    const url = 'https://notion.synth.example/mcp';
    /** @type {Array<[string, Record<string, string>, string[]]>} */
    const states = [['undeclared', {}, []], ['on', { Notion: 'on' }, []], ['off', { Notion: 'off' }, ['claude.ai Notion']]];
    for (const [state, connectors, blocked] of states) {
      const h = mkHome('home-active-names-' + state);
      writeSource(h, { version: 1, active_set: { connectors }, servers: { 'set-a': { command: '/bin/cat', args: ['-u'] }, 'set-web': { command: '/bin/echo' } } });
      putJson(targets(h)['claude-code'], { mcpServers: { 'set-a': { command: '/bin/cat', args: ['-u'] }, 'set-web': { type: 'http', url } } });
      const synced = path.join(h, '.claude', 'plugins', 'synced', 'src');
      // Two plugins with one URL, a kept server's URL and command among them, and what had no documented match.
      putJson(path.join(synced, 'design', '.mcp.json'), { mcpServers: { notion: { type: 'http', url }, 'google calendar': { command: '/bin/cat', args: ['-u'] } } });
      putJson(path.join(synced, 'engineering', '.mcp.json'), { mcpServers: { notion: { type: 'http', url }, envurl: { type: 'http', url: 'https://${SYNTH_HOST}/mcp' }, bare: {} } });
      const p = active(h, 'install');
      assert.equal(p.code, 0, p.all);
      assert.ok(!p.stdout.includes('REPORT'), p.stdout);
      const denied = jload(path.join(h, '.claude', 'settings.json')).deniedMcpServers;
      const names = ['plugin:design:notion', 'plugin:design:google calendar', 'plugin:engineering:notion', 'plugin:engineering:envurl', 'plugin:engineering:bare', ...blocked, 'claude-in-chrome'];
      assert.deepEqual(denied, names.map((serverName) => ({ serverName })), state);
      const hit = denied.filter((/** @type {any} */ e) => A.denyMatches(map(Object.entries(e)), 'claude.ai Notion', map([['url', url]]), {}));
      assert.deepEqual(hit, blocked.map((serverName) => ({ serverName })), state);
    }
  });

  // What v13.4.0 left: an entry by URL or command, labelled with the plugin's folder, and recorded in the manifest.
  /** @param {string} h @param {any} original @param {Array<[any, string]>} recorded */
  function v13(h, original, recorded) {
    const created = original.deniedMcpServers ? {} : { created: true };
    putJson(path.join(h, '.claude', 'settings.json'), { ...original, deniedMcpServers: [...(original.deniedMcpServers ?? []), ...recorded.map(([e]) => e), { serverName: 'claude-in-chrome' }] });
    putJson(manifest(h), { version: 1, surfaces: {}, active: { 'claude-code': [...recorded, [{ serverName: 'claude-in-chrome' }, 'claude-in-chrome']]
      .map(([entry, label]) => ({ entry, label, ...created })), stamp: STAMP } });
  }
  const NOTION = 'https://notion.synth.example/mcp';
  /** What phw status shows of a check's output. @param {string} stdout */
  const status = (stdout) => mcpActiveLines(/** @type {any} */ ({ user_lines: stdout.split('\n') })).join('\n');
  /** @param {string} h */
  function plugins(h) {
    writeSource(h, { version: 1, active_set: {}, servers: {} });
    const synced = path.join(h, '.claude', 'plugins', 'synced', 'src');
    putJson(path.join(synced, 'design', '.mcp.json'), { mcpServers: { notion: { type: 'http', url: NOTION }, own: { type: 'http', url: 'https://own.synth.example/mcp' } } });
    putJson(path.join(synced, 'marketing~g2', '.claude-plugin', 'plugin.json'), { name: 'marketing' });
    putJson(path.join(synced, 'marketing~g2', '.mcp.json'), { mcpServers: { notion: { type: 'http', url: NOTION }, tool: { command: '/bin/synth-tool', args: ['-q'] } } });
  }
  /** @type {Array<[any, string]>} */
  const RECORDED = [[{ serverUrl: NOTION }, 'plugin:design:notion'], [{ serverCommand: ['/bin/synth-tool', '-q'] }, 'plugin:marketing~g2:tool']];
  const NAMED = ['plugin:design:notion', 'plugin:design:own', 'plugin:marketing:notion', 'plugin:marketing:tool'];
  const MOVED = 'plugin:design:notion, plugin:marketing:notion, plugin:marketing:tool (3)';

  test('an install over a v13.4.0 record moves from address to name in one run, and uninstall restores the original (#946)', () => {
    // The owner wrote one of the address entries himself, identical to what v13.4.0 would have written: it stays.
    const mine = { serverUrl: 'https://own.synth.example/mcp' };
    for (const [i, original] of [{ model: 'synthetic', deniedMcpServers: [{ serverName: 'owners-own' }, mine] }, { model: 'synthetic' }].entries()) {
      const h = mkHome('home-active-migrate-' + i);
      const settings = path.join(h, '.claude', 'settings.json');
      plugins(h);
      v13(h, original, RECORDED);
      const before = read(settings);

      const c = active(h, 'check');
      assert.equal(c.code, 1, c.all);
      const replaced = '2 entry(ies) phw wrote by URL or command';
      const line = 'DRIFT   claude-code: to migrate from address to name: ' + replaced + ' (a URL entry blocks every server at that address, a claude.ai connector included; '
        + 'a command entry blocks every server with that command); install removes them and keeps off, by name: ' + MOVED + '; on outside the set: plugin:design:own (1); install turns them off (';
      assert.ok(c.stdout.includes(line), c.stdout);
      assert.ok(!c.stdout.includes('back on'), c.stdout);
      assert.match(status(c.stdout), /mcp active set {3}1 finding\(s\); \S+ install turns off what is on outside the set in 1 [^\n]*\n.*claude-code: to migrate from address to name/);
      assert.equal(read(settings), before, 'check writes nothing');
      assert.ok(active(h, 'dry-run').stdout.includes('would change: to migrate from address to name: ' + replaced));

      const p = active(h, 'install');
      assert.equal(p.code, 0, p.all);
      assert.ok(p.stdout.includes('CHANGED claude-code: migrated from address to name: removed ' + replaced + ', so phw no longer blocks that address or that command; '
        + 'still off, now by name: ' + MOVED + '; turned off plugin:design:own (1); previous file kept as '), p.stdout);
      assert.ok(!p.stdout.includes('back on'), p.stdout);
      const kept = original.deniedMcpServers ?? [];
      const denied = jload(settings).deniedMcpServers;
      assert.deepEqual(denied.slice(0, kept.length), kept);
      assert.deepEqual(denied.slice(kept.length).map((/** @type {any} */ e) => e.serverName).sort(), ['claude-in-chrome', ...NAMED].sort());
      assert.equal(denied.length, kept.length + 5);

      const after = [read(settings), read(manifest(h))];
      const again = active(h, 'install');
      assert.equal(again.code, 0, again.all);
      assert.ok(!again.stdout.includes('CHANGED'), again.stdout);
      assert.deepEqual([read(settings), read(manifest(h))], after);
      assert.equal(active(h, 'check').code, 0);

      assert.equal(active(h, 'uninstall').code, 0);
      assert.deepEqual(jload(settings), original);
      assert.ok(!fs.existsSync(manifest(h)));
    }
  });

  test('a migration reports no server back on while a name keeps it off, and an undeclared set turns it back on (#946)', () => {
    // The owner already denies one server by its name; and one address entry's plugin is gone.
    const h = mkHome('home-active-migrate-own-name');
    plugins(h);
    v13(h, { deniedMcpServers: [{ serverName: 'plugin:design:notion' }] }, [[{ serverUrl: NOTION }, 'plugin:design:notion'], [{ serverUrl: 'https://gone.synth.example/mcp' }, 'plugin:gone:x']]);
    const p = active(h, 'install');
    assert.ok(p.stdout.includes('removed 2 entry(ies) phw wrote by URL or command, so phw no longer blocks that address; still off, now by name: plugin:design:notion, plugin:marketing:notion (2); turned off '), p.stdout);
    assert.ok(!p.stdout.includes('back on') && !p.stdout.includes('plugin:gone'), p.stdout);

    const u = mkHome('home-active-migrate-undeclared');
    plugins(u);
    v13(u, {}, RECORDED);
    writeSource(u, { version: 1, servers: {} });
    const q = active(u, 'install');
    assert.ok(q.stdout.includes('CHANGED claude-code: turned back on plugin:design:notion, plugin:marketing~g2:tool (2)'), q.stdout);
    assert.ok(!q.stdout.includes('from address to name'), q.stdout);
  });

  test('each kind of address entry is said for what it blocks, and status calls a pending migration one (#946)', () => {
    /** @type {Array<[number, string, string]>} */
    const kinds = [[0, '(a URL entry blocks every server at that address, a claude.ai connector included)', 'that address'],
      [1, '(a command entry blocks every server with that command)', 'that command']];
    for (const [i, blocks, freed] of kinds) {
      const h = mkHome('home-active-migrate-kind-' + i);
      writeSource(h, { version: 1, active_set: {}, servers: {} });
      const server = i ? { command: '/bin/synth-tool', args: ['-q'] } : { type: 'http', url: NOTION };
      putJson(path.join(h, '.claude', 'plugins', 'synced', 'src', 'design', '.mcp.json'), { mcpServers: { s: server } });
      v13(h, {}, [[RECORDED[i][0], 'plugin:design:s']]);
      const c = active(h, 'check');
      assert.ok(c.stdout.includes('1 entry(ies) phw wrote by URL or command ' + blocks + '; install removes them and keeps off, by name: plugin:design:s (1) ('), c.stdout);
      assert.match(status(c.stdout), /mcp active set {3}1 finding\(s\); \S+ install moves its entries from address to name in 1 agent harness\(es\)\n/);
      assert.ok(active(h, 'install').stdout.includes('so phw no longer blocks ' + freed + '; still off, now by name: plugin:design:s (1)'), freed);
    }
  });

  test('a name that ends or starts with whitespace gets no entry and is reported as left on (#946)', () => {
    const h = mkHome('home-active-space');
    writeSource(h, { version: 1, active_set: {}, servers: {} });
    putJson(targets(h)['claude-code'], { mcpServers: { ' lead': { command: 'x' } } });
    const dir = path.join(h, '.claude', 'plugins', 'synced', 'src', 'plug');
    // Only the whole entry counts: a space after "plugin:plug:" is inside it, and Claude Code accepts it.
    putJson(path.join(dir, '.mcp.json'), { mcpServers: { 'sp ': { type: 'http', url: NOTION }, ' inner': { command: 'y' } } });
    v13(h, {}, [[{ serverUrl: NOTION }, 'plugin:plug:sp ']]);
    const settings = path.join(h, '.claude', 'settings.json');
    const said = 'REPORT  claude-code: outside the set and not denied: Claude Code does not accept a deny entry for a name that starts or ends with a space, '
      + 'so phw writes none, and the server stays on unless you rename it or turn off what provides it: " lead", "plugin:plug:sp " (2)';
    const c = active(h, 'check');
    assert.ok(c.stdout.includes(said + '; today an entry by URL or command turns off "plugin:plug:sp " (1); install removes it, so it comes back on ('), c.stdout);
    assert.ok(!c.stdout.includes('keeps off'), c.stdout);
    const p = active(h, 'install');
    assert.equal(p.code, 0, p.all);
    assert.ok(p.stdout.includes(said + '; an entry by URL or command had turned off "plugin:plug:sp " (1) and is removed, so it is on again ('), p.stdout);
    assert.ok(!p.stdout.includes('still off') && !p.stdout.includes('back on'), p.stdout);
    assert.deepEqual(jload(settings).deniedMcpServers.map((/** @type {any} */ e) => e.serverName), ['claude-in-chrome', 'plugin:plug: inner']);
    const after = active(h, 'check');
    assert.equal(after.code, 0, after.all);
    assert.ok(after.stdout.includes(said + ' ('), after.stdout);
    assert.ok(!after.stdout.includes('nothing on outside the set'), after.stdout);
    assert.ok(after.stdout.includes('OK      claude-code: 2 turned off by phw ('), after.stdout);
    assert.match(status(after.stdout), /mcp active set {3}1 finding\(s\)\n.*outside the set and not denied/);
  });

  test('an entry by a name Claude Code does not accept leaves as one that had no effect, never as back on (#946)', () => {
    const h = mkHome('home-active-space-recorded');
    writeSource(h, { version: 1, active_set: {}, servers: {} });
    putJson(targets(h)['claude-code'], { mcpServers: { 'usr ': { command: 'x' } } });
    v13(h, {}, [[{ serverName: 'usr ' }, 'usr ']]);
    const none = '1 entry(ies) that had no effect, for "usr " (1)';
    const c = active(h, 'check');
    assert.ok(c.stdout.includes('install removes ' + none), c.stdout);
    assert.ok(!c.stdout.includes('no longer outside the set'), c.stdout);
    const p = active(h, 'install');
    assert.ok(p.stdout.includes('removed ' + none), p.stdout);
    assert.ok(!p.stdout.includes('back on'), p.stdout);
    assert.equal(active(h, 'check').code, 0);

    // An address entry did turn such a server off: with no declared set it is back on, and is said to be.
    const u = mkHome('home-active-space-undeclared');
    v13(u, {}, [[{ serverUrl: NOTION }, 'plugin:plug:sp ']]);
    writeSource(u, { version: 1, servers: {} });
    const q = active(u, 'install');
    assert.ok(q.stdout.includes('turned back on plugin:plug:sp ') && !q.stdout.includes('no effect'), q.stdout);
  });

  test('a control character in a plugin name or a server key is not printed, and is kept in the JSON (#946)', () => {
    const h = mkHome('home-active-control');
    writeSource(h, { version: 1, active_set: {}, servers: {} });
    const dir = path.join(h, '.claude', 'plugins', 'synced', 'src', 'plug');
    putJson(path.join(dir, '.claude-plugin', 'plugin.json'), { name: 'a\nDRIFT   x' });
    putJson(path.join(dir, '.mcp.json'), { mcpServers: { 'b\u001b[2J\u2028c': { command: 'x' } } });
    const p = active(h, 'install');
    assert.ok(p.stdout.includes('plugin:a?DRIFT   x:b?[2J?c'), p.stdout);
    assert.ok(!/\u001b|\u2028|\nDRIFT {3}x/.test(p.stdout), p.stdout);
    assert.equal(jload(path.join(h, '.claude', 'settings.json')).deniedMcpServers[0].serverName, 'plugin:a\nDRIFT   x:b\u001b[2J\u2028c');
  });

  test("check names a set member an owner's deny entry blocks; an owner's empty deny list stays on uninstall", () => {
    const h = mkHome('home-active-blocked');
    writeSource(h, { version: 1, active_set: {}, servers: { 'set-a': { command: '/bin/cat', args: ['-u'] } } });
    putJson(targets(h)['claude-code'], { mcpServers: { 'set-a': { command: '/bin/cat', args: ['-u'] } } });
    putJson(path.join(h, '.claude', 'settings.json'), { deniedMcpServers: [{ serverCommand: ['/bin/cat', '-u'] }] });
    assert.ok(active(h, 'check').stdout.includes('ABSENT  claude-code: set member(s) blocked by a deniedMcpServers entry phw did not write: set-a (1)'));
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
    assert.equal(denied(), undefined, 'the key phw added leaves with its last entry');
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
});

test("a plugin's label is its manifest name, else its folder or install key (#946)", () => {
  const h = mkHome('home-unit-plugin-names');
  const base = path.join(h, '.claude', 'plugins');
  /** @type {Array<[string, unknown]>} */
  const synced = [['marketing~g2', { name: 'marketing' }], ['no-manifest', null], ['no-name', {}], ['number', { name: 3 }], ['empty', { name: '' }], ['broken', '{']];
  for (const [dir, manifest_] of synced) {
    putJson(path.join(base, 'synced', 's', dir, '.mcp.json'), { mcpServers: { notion: { command: 'x' } } });
    if (manifest_ !== null) put(path.join(base, 'synced', 's', dir, '.claude-plugin', 'plugin.json'), typeof manifest_ === 'string' ? manifest_ : JSON.stringify(manifest_));
  }
  const inst = path.join(BASE, 'plugin-named');
  putJson(path.join(inst, '.claude-plugin', 'plugin.json'), { name: 'real', mcpServers: { inline: { command: 'x' } } });
  const plain_ = path.join(BASE, 'plugin-unnamed');
  putJson(path.join(plain_, '.mcp.json'), { mcpServers: { y: { command: 'x' } } });
  putJson(path.join(base, 'installed_plugins.json'), { plugins: { 'key@m': [{ installPath: inst }], 'other@m': [{ installPath: plain_ }] } });
  assert.deepEqual(A.pluginServers(h, ctxOf(h).ctx).map(([l]) => l), ['plugin:real:inline', 'plugin:other:y', 'plugin:broken:notion', 'plugin:empty:notion',
    'plugin:marketing:notion', 'plugin:no-manifest:notion', 'plugin:no-name:notion', 'plugin:number:notion']);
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
