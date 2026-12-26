// `phw mcp` alone (#750): install's MCP step on its own. It informs, waits for RETURN, then writes what
// `phw install` would. Throwaway HOMEs; no server is started.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { throwawayHome } from '../helpers/home.js';
import { mcpHomes } from '../helpers/mcp-home.js';
import { putJson } from '../render/mcp-cases.js';
import { deriveStamp } from '../../src/lib/user-layer.js';
import { mcpInstall } from '../../src/commands/mcp.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const POSIX_ONLY = { skip: process.platform === 'win32' && 'the MCP servers are not rendered on Windows' };
const VERSION = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;
const box = throwawayHome('mcp-bare');
after(() => box.cleanup());
const { mkHome, cleanEnv, targets, manifest, data, writeSource } = mcpHomes(box.dir, path.join(ROOT, 'src', 'render', 'mcp.js'));

/** Every file under a HOME, with its bytes. @param {string} h */
const tree = (h) => Object.fromEntries(fs.readdirSync(h, { recursive: true }).map(String).sort((a, b) => a.localeCompare(b))
  .filter((f) => fs.statSync(path.join(h, f)).isFile()).map((f) => [f, fs.readFileSync(path.join(h, f), 'latin1')]));

/** @param {Record<string, string>} env @param {{ asking?: boolean, answer?: boolean }} [o] */
function go(env, o = {}) {
  let out = '';
  let asked = 0;
  const io = { out: (/** @type {string} */ s) => { out += s; }, err: (/** @type {string} */ s) => { out += s; } };
  const code = mcpInstall(env, io, { asking: o.asking ?? true, confirm: () => { asked++; return o.answer ?? true; } });
  return { code, out, asked };
}

test('it says what will change and writes only after RETURN; a second run has nothing to do', POSIX_ONLY, () => {
  const h = mkHome('bare');
  const env = cleanEnv(h);
  const cfg = targets(h)['claude-code'];
  putJson(cfg, { mcpServers: { mine: { command: '/bin/echo' } } });
  const before = tree(h);
  const none = go(env, { asking: false });
  assert.equal(none.code, 0);
  assert.equal(none.asked, 0);
  assert.match(none.out, /WOULD CHANGE .*chrome-devtools absent -> /);
  assert.match(none.out, /Nothing was changed: no terminal to confirm in\. .*`phw install --yes`/);
  assert.deepEqual(tree(h), before);
  const no = go(env, { answer: false });
  assert.equal(no.code, 1);
  assert.equal(no.asked, 1);
  assert.match(no.out, /Aborted; nothing was changed\./);
  assert.deepEqual(tree(h), before);

  const yes = go(env);
  assert.equal(yes.code, 0, yes.out);
  assert.match(yes.out, /RESTART REQUIRED/);
  assert.deepEqual(Object.keys(JSON.parse(fs.readFileSync(cfg, 'utf8')).mcpServers), ['mine', 'chrome-devtools'], 'the user\'s own server stays');
  assert.match(fs.readFileSync(path.join(h, '.claude', 'settings.json'), 'utf8'), /"serverName": "claude-in-chrome"/, 'the active set ran too');
  assert.ok(fs.existsSync(path.join(data(h), 'mcp-launch.mjs')), 'the launcher is installed');
  assert.ok(fs.readFileSync(manifest(h), 'utf8').includes(deriveStamp(ROOT, VERSION, env)), 'install\'s own stamp, so phw check finds no drift');

  const installed = tree(h);
  const again = go(env);
  assert.equal(again.code, 0);
  assert.equal(again.asked, 0, 'nothing to change, nothing asked');
  assert.match(again.out, /already match this release/);
  assert.deepEqual(tree(h), installed);
});

test('what the renderer refuses stays refused, with its exit code', POSIX_ONLY, () => {
  const h = mkHome('refuse');
  putJson(targets(h)['claude-code'], { mcpServers: { 'chrome-devtools': { command: 'npx', args: ['mine'] } } });
  const seed = fs.readFileSync(targets(h)['claude-code'], 'utf8');
  const r = go(cleanEnv(h));
  assert.equal(r.code, 3);
  assert.match(r.out, /REFUSE .*already exist and were not written by phw/);
  assert.equal(fs.readFileSync(targets(h)['claude-code'], 'utf8'), seed);
  assert.doesNotMatch(r.out, /RESTART REQUIRED/);
});

test('a refused definition is said; the browser denial is still written, then nothing is asked again', POSIX_ONLY, () => {
  const h = mkHome('bad-definition');
  writeSource(h, { version: 1, servers: 'x' });
  const r = go(cleanEnv(h));
  assert.equal(r.code, 2, r.out);
  assert.equal(r.asked, 1);
  assert.match(r.out, /invalid MCP definition/);
  assert.match(fs.readFileSync(path.join(h, '.claude', 'settings.json'), 'utf8'), /"serverName": "claude-in-chrome"/);
  const again = go(cleanEnv(h));
  assert.equal(again.code, 2);
  assert.equal(again.asked, 0);
  assert.match(again.out, /invalid MCP definition/);
});

test('the command takes no flag, and with no terminal it only informs', POSIX_ONLY, () => {
  const h = mkHome('cli');
  const before = tree(h);
  /** @param {string[]} args */
  const phw = (...args) => spawnSync(process.execPath, [path.join(ROOT, 'bin', 'phw.js'), 'mcp', ...args], { env: cleanEnv(h), encoding: 'utf8', input: '\r' });
  const p = phw();
  assert.equal(p.status, 0, p.stderr);
  assert.match(p.stdout, /phw will change the MCP servers:/);
  assert.match(p.stdout, /no terminal to confirm in/);
  for (const f of ['--yes', '-y', '--mode=install']) assert.equal(phw(f).status, 2, f);
  assert.deepEqual(tree(h), before);
});
