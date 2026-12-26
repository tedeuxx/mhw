// phw mcp check (#595): the MCP connection test, `phw status --mcp-connect[=SECONDS]` until v11, moved
// to its own command with the same lines and exit contract: 0 when every set member answers, 1 when one
// fails, 2 on a usage error. The check itself (src/commands/mcp-connect.js) is held by connect.test.js; this
// file holds the command around it. Throwaway HOMEs; every server is the synthetic stub
// test/helpers/mcp-connect-stub.js; no value printed.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { throwawayHome } from '../helpers/home.js';
import { mcpHomes } from '../helpers/mcp-home.js';
import { configureByHand } from '../render/mcp-cases.js';
import * as K from '../../src/commands/mcp-check.js';
import { MCP_INDENT } from '../../src/commands/status.js';
import { USAGE } from '../../src/commands/usage.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const RENDER = path.join(ROOT, 'src', 'render', 'mcp.js');
const PHW = path.join(ROOT, 'bin', 'phw.js');
const STUB = path.join(ROOT, 'test', 'helpers', 'mcp-connect-stub.js');
const NODE = process.execPath;
const POSIX_ONLY = process.platform === 'win32' && 'the connection check is not available on Windows';
const box = throwawayHome('mcp-check');
after(() => box.cleanup());
const { mkHome, writeSource, cleanEnv, targets, data } = mcpHomes(box.dir, RENDER);
/** @param {string} h */
const configure = (h) => configureByHand(path.join(data(h), 'local-overlay', 'mcp-servers.json'), Object.values(targets(h)));
/** @param {string[]} args @param {Record<string, string>} env */
const phw = (args, env) => spawnSync(NODE, [PHW, ...args], { env, cwd: box.dir, encoding: 'utf8', timeout: 120000 });
// Claude Code, and the Claude desktop app where it is published (macOS here).
const SURFACES = process.platform === 'darwin' ? 2 : 1;

test('the connection lines show a name and a result only, under one heading', () => {
  const t = ' (MCP connect)';
  assert.deepEqual(K.mcpConnectLines(['OK      claude-code: s-a: ok' + t, 'FAIL    claude-desktop: s-b: fail: timeout' + t, 'an untagged line'], 1),
    ['  mcp connect      claude-code: s-a: ok', MCP_INDENT + 'claude-desktop: s-b: fail: timeout']);
  assert.deepEqual(K.mcpConnectLines(['invalid MCP definition x:', '  - why', ''], 2), ['  mcp connect      no result (exit 2)', MCP_INDENT + 'invalid MCP definition x:', MCP_INDENT + '  - why']);
});

test('a bad argument is a usage error (exit 2) that starts nothing', () => {
  for (const bad of ['--timeout=0', '--timeout=x', '--timeout=99999', '--timeout=', '--mcp-connect=2', '--bogus', 'check']) {
    /** @type {string[]} */
    const err = [];
    /** @type {string[]} */
    const out = [];
    assert.equal(K.main([bad], {}, { err: (l) => err.push(l), out: (l) => out.push(l) }), 2, bad);
    assert.deepEqual(err, ['phw: unknown argument for mcp check: ' + bad, K.USAGE], bad);
    assert.deepEqual(out, [], bad);
  }
});

test('phw mcp check: all set members ok exits 0; a failing member exits 1; --timeout bounds a hung one', { skip: POSIX_ONLY }, () => {
  const h = mkHome('home-check');
  const ok = { command: NODE, args: [STUB, 'ok', path.join(h, 'pid-ok')] };
  writeSource(h, { version: 1, active_set: {}, servers: { 's-ok': ok } });
  configure(h);
  let p = phw(['mcp', 'check'], cleanEnv(h));
  assert.equal(p.status, 0, p.stdout + p.stderr);
  const lines = p.stdout.trimEnd().split('\n');
  assert.equal(lines.length, SURFACES, p.stdout);
  assert.match(lines[0], /^ {2}mcp connect {6}[a-z-]+: s-ok: ok$/);
  for (const l of lines.slice(1)) assert.match(l, new RegExp('^' + MCP_INDENT + '[a-z-]+: s-ok: ok$'));
  assert.equal(p.stderr, '');

  writeSource(h, { version: 1, active_set: {}, servers: { 's-ok': ok, 's-exit': { command: NODE, args: [STUB, 'exit', path.join(h, 'pid-exit')] } } });
  configure(h);
  p = phw(['mcp', 'check', '--timeout=5'], cleanEnv(h));
  assert.equal(p.status, 1, p.stdout + p.stderr);
  assert.ok(p.stdout.includes('s-exit: fail: exited 3'), p.stdout);
  assert.ok(p.stdout.includes('s-ok: ok'), p.stdout);

  writeSource(h, { version: 1, active_set: {}, servers: { 's-hang': { command: NODE, args: [STUB, 'hang', path.join(h, 'pid-hang')] } } });
  configure(h);
  const t0 = Date.now();
  p = phw(['mcp', 'check', '--timeout=1'], cleanEnv(h));
  assert.equal(p.status, 1, p.stdout + p.stderr);
  assert.ok(p.stdout.includes('s-hang: fail: timeout'), p.stdout);
  assert.ok(Date.now() - t0 < 30000, 'the 1-second timeout held');
});

test('phw mcp check with no active set declared checks nothing and exits 0', { skip: POSIX_ONLY }, () => {
  const h = mkHome('home-check-none');
  writeSource(h, { version: 1, servers: { 's-ok': { command: '/bin/echo' } } });
  const p = phw(['mcp', 'check'], cleanEnv(h));
  assert.equal(p.status, 0, p.stdout + p.stderr);
  assert.equal(p.stdout, '  mcp connect      MCP connect: no active set is declared, so there is nothing to check\n');
});

test('the help shows mcp check and no mcp render', () => {
  const h = mkHome('home-check-help');
  const p = phw(['mcp', '--help'], cleanEnv(h));
  assert.equal(p.status, 0);
  assert.match(p.stdout, /^usage: phw mcp {2,}say what will change/);
  assert.match(p.stdout, /phw mcp check \[--timeout=SECONDS\] +connection test/);
  assert.doesNotMatch(p.stdout + USAGE, /mcp (render|launch)/, 'launch is internal (#750)');
  assert.match(USAGE, /\.\/phw mcp {2,}the MCP step of phw install alone/);
  assert.match(USAGE, /\.\/phw mcp check \[--timeout=SECONDS\] connection test/);
  assert.doesNotMatch(USAGE, /mcp render/);
  assert.ok(!USAGE.includes('--mcp-connect['), 'the help no longer offers status --mcp-connect');
  const help = phw(['--help'], cleanEnv(h));
  assert.equal(help.status, 0);
  // One usage on every OS since #606 (the Windows usage left src/cli.js with its router).
  assert.ok(help.stdout.includes('./phw mcp check [--timeout=SECONDS] connection test'), help.stdout);
});
