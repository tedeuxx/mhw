// src/lib/declared-secrets.js (#749): what `mhw status` says about the secrets a declaration outside mhw names.
// Throwaway HOMEs and SYNTHETIC values; the Keychain is a function here, never the real binary.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { throwawayHome } from '../helpers/home.js';
import { declaredIn, secretLines } from '../../src/lib/declared-secrets.js';

const box = throwawayHome('declared-secrets');
after(() => box.cleanup());
const VALUE = 'synthetic-value-9d21';
const LAUNCHER = '${HOME}/.local/share/x/mcp-launch.mjs';
const one = (/** @type {string[]} */ ...secrets) => ({ command: 'node', args: [LAUNCHER, ...secrets.flatMap((s) => ['--secret', s]), '--', 'srv', '--secret', 'NOT=env:MINE'] });
/** @param {string} name @param {any} project @param {any} [user] */
function world(name, project, user) {
  const home = path.join(box.dir, name);
  const root = path.join(home, 'repo');
  fs.mkdirSync(root, { recursive: true });
  if (project) fs.writeFileSync(path.join(root, '.mcp.json'), JSON.stringify(project));
  if (user) fs.writeFileSync(path.join(home, '.claude.json'), JSON.stringify(user));
  return { home, root };
}
const CHAIN = 'SA_KEY=env:SA_KEY_B64,keychain:synthetic.analytics';

test('one declaration is read from the project, the user and this workspace\'s own servers, however the launcher is named', () => {
  const w = world('sources', { mcpServers: { a: one(CHAIN) } }, {});
  fs.writeFileSync(path.join(w.home, '.claude.json'), JSON.stringify({
    mcpServers: { b: { command: 'mhw', args: ['mcp', 'launch', '--secret', 'B=env:B_VAR', '--', 'x'] }, plain: { command: 'x', args: ['--secret', 'C=env:C'] } },
    projects: { [w.root]: { mcpServers: { d: one('D=keychain:synthetic.d') } }, '/other': { mcpServers: { e: one('E=env:E') } } },
  }));
  const r = secretLines({ env: { B_VAR: VALUE }, ...w, platform: 'linux' });
  assert.equal(r.missing, 2);
  assert.equal(r.lines[0], '3 declared, 2 missing');
  assert.deepEqual(r.lines.slice(1).map((l) => l.split(' ')[0]), ['a:', 'd:']);
});

test('present by the variable on any target, by the Keychain on macOS only; missing says both and the fix', () => {
  const w = world('targets', { mcpServers: { a: one(CHAIN) } });
  const at = (/** @type {any} */ o) => secretLines({ env: {}, ...w, ...o });
  assert.deepEqual(at({ platform: 'linux', env: { SA_KEY_B64: VALUE } }), { missing: 0, lines: ['1 declared, none missing'] });
  /** @type {string[]} */
  const asked = [];
  assert.deepEqual(at({ platform: 'darwin', has: (/** @type {string} */ s) => asked.push(s) > 0 }).lines, ['1 declared, none missing']);
  assert.deepEqual(asked, ['synthetic.analytics']);
  const never = () => assert.fail('the Keychain is asked on macOS only');
  assert.deepEqual(at({ platform: 'linux', remote: true, env: { SA_KEY_B64: '' }, has: never }).lines, ['1 declared, 1 missing',
    "a: SA_KEY MISSING (env:SA_KEY_B64 not set here, keychain:synthetic.analytics is macOS only); fix: set SA_KEY_B64 in the cloud environment's settings, then start a new session"]);
  assert.match(at({ platform: 'darwin', has: () => false }).lines[1], /no Keychain item synthetic\.analytics\); fix: add it yourself, typed at the prompt: security add-generic-password -s synthetic\.analytics -a "\$USER" -w$/);
});

test('nothing declared, nothing said; a file that is not JSON is not read', () => {
  const w = world('none', { mcpServers: { p: { command: 'npx', args: ['x'] } } });
  assert.deepEqual(secretLines({ env: {}, ...w }), { missing: 0, lines: [] });
  assert.deepEqual(secretLines({ env: {}, home: w.home, root: null }), { missing: 0, lines: [] });
  fs.writeFileSync(path.join(w.root, '.mcp.json'), '{ nope');
  assert.deepEqual(secretLines({ env: {}, ...w }).lines, []);
});

test('a value written by mistake where a source goes is never shown', () => {
  const bad = ['K=' + VALUE, VALUE, 'K=env:A-' + VALUE, 'K=env:A,keychain:', 'K=keychain:' + VALUE + '/x', 'K=env:A,env:' + VALUE, VALUE + '-x=env:A'];
  for (const spec of bad) {
    const w = world('bad', { mcpServers: { ['odd ' + VALUE]: one(spec) } });
    const r = secretLines({ env: {}, ...w, platform: 'linux' });
    assert.equal(r.missing, 1, spec);
    assert.match(r.lines[1], /^a server: (K|a secret) has a source the launcher does not take \(not shown\)/, spec);
    assert.ok(!r.lines.join('\n').includes(VALUE), spec);
  }
  assert.deepEqual(declaredIn({ a: { args: 'x' }, b: null, c: { args: [LAUNCHER, '--keychain', '/k', '--secret', 'A=env:B', '--'] } }), [{ server: 'c', name: 'A', variable: 'B', service: undefined }]);
});
