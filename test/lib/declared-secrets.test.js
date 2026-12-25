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
const IDENT = 'syntheticValue9d21';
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
  assert.deepEqual(at({ platform: 'linux', env: { SA_KEY_B64: VALUE } }), { missing: 0, unread: 0, lines: ['1 declared, none missing'] });
  /** @type {string[]} */
  const asked = [];
  assert.deepEqual(at({ platform: 'darwin', has: (/** @type {string} */ s) => asked.push(s) > 0 }).lines, ['1 declared, none missing']);
  assert.deepEqual(asked, ['synthetic.analytics']);
  const never = () => assert.fail('the Keychain is asked on macOS only');
  assert.deepEqual(at({ platform: 'linux', remote: true, env: { SA_KEY_B64: '' }, has: never }).lines, ['1 declared, 1 missing',
    "a: SA_KEY MISSING (the variable of its env: source is not set here, keychain: is macOS only); fix: set the variable its declaration names in the cloud environment's settings, then start a new session"]);
  assert.match(at({ platform: 'darwin', has: () => false }).lines[1], /no Keychain item for its keychain: source\); fix: add the item yourself, typed at the prompt: security add-generic-password -s <service in the declaration> -a "\$USER" -w; a key file, or more than 128 characters: https:\/\/github\.com\/tedeuxx\/mhw\/blob\/main\/docs\/runbooks\/declared-secret\.md$/);
});

test('nothing declared, nothing said; a file that is not JSON is not read', () => {
  const w = world('none', { mcpServers: { p: { command: 'npx', args: ['x'] } } });
  assert.deepEqual(secretLines({ env: {}, ...w }), { missing: 0, unread: 0, lines: [] });
  assert.deepEqual(secretLines({ env: {}, home: w.home, root: null }), { missing: 0, unread: 0, lines: [] });
  fs.writeFileSync(path.join(w.root, '.mcp.json'), '{ nope');
  assert.deepEqual(secretLines({ env: {}, ...w }).lines, []);
});

test('a value written by mistake where a source goes is never shown', () => {
  const bad = ['K=' + VALUE, VALUE, 'K=env:A-' + VALUE, 'K=env:A,keychain:', 'K=keychain:' + VALUE + '/x', 'K=env:A,env:' + VALUE, VALUE + '-x=env:A', IDENT + '=', IDENT + '=='];
  for (const spec of bad) {
    const w = world('bad', { mcpServers: { ['odd ' + VALUE]: one(spec) } });
    const r = secretLines({ env: {}, ...w, platform: 'linux' });
    assert.equal(r.missing, 1, spec);
    assert.match(r.lines[1], /^a server: (K|a secret) has a source the launcher does not take \(not shown\)/, spec);
    assert.ok(!r.lines.join('\n').includes(VALUE) && !r.lines.join('\n').includes(IDENT), spec);
  }
  // One that reads as a variable or a service name is a form the launcher takes: the line still does not show it.
  for (const spec of ['K=env:' + IDENT, 'K=keychain:' + VALUE, 'K=env:' + IDENT + ',keychain:' + VALUE]) {
    const w = world('typed', { mcpServers: { a: one(spec) } });
    for (const platform of ['linux', 'darwin']) {
      const r = secretLines({ env: {}, ...w, platform, has: () => false });
      assert.equal(r.missing, 1, spec);
      assert.match(r.lines[1], /^a: K MISSING \(.*(env|keychain): /, spec);
      assert.ok(!r.lines.join('\n').includes(VALUE) && !r.lines.join('\n').includes(IDENT), platform + ' ' + spec);
    }
  }
  assert.deepEqual(declaredIn({ a: { args: 'x' }, b: null, c: { command: 'node', args: [LAUNCHER, '--keychain', '/k', '--secret', 'A=env:B', '--'] } }), [{ server: 'c', name: 'A', variable: 'B', service: undefined }]);
});

test('the launcher is read however an entry starts it: by node, directly, or in a shell line', () => {
  const want = [{ server: 's', name: 'K', variable: 'V', service: undefined }];
  const L = '/Users/x/Application Support/x/mcp-launch.mjs';
  /** @type {any[]} */
  const forms = [
    { command: 'node', args: [L, '--secret', 'K=env:V', '--', 'srv'] },
    { command: L, args: ['--secret', 'K=env:V', '--', 'srv'] },
    { command: LAUNCHER, args: ['--secret', 'K=env:V', '--', 'sh', '-c', 'srv "$X" | tee y'] },
    { command: 'npx', args: ['mhw', 'mcp', 'launch', '--secret', 'K=env:V', '--', 'srv'] },
    { command: 'sh', args: ['-c', 'exec node "$HOME/.local/share/x/mcp-launch.mjs" --secret K=env:V -- srv --flag "$X"'] },
    { command: '/bin/bash', args: ['-lc', "cd /tmp && '" + L + "' --keychain /k --secret 'K=env:V' -- srv"] },
    { command: '/usr/bin/env', args: ['zsh', '-c', 'mhw mcp launch --secret "K=env:V" -- srv; echo done'] },
    { command: 'sh', args: ['-c', '~/x/mcp-launch.mjs --secret K=env:V -- srv'] },
  ];
  for (const e of forms) assert.deepEqual(declaredIn({ s: e }), want, JSON.stringify(e));
  // In a cloud session the missing one is named, whichever form carries it.
  for (const e of forms) {
    const r = secretLines({ env: {}, ...world('forms', { mcpServers: { s: e } }), platform: 'linux', remote: true });
    assert.match(r.lines[1], /^s: K MISSING /);
  }
  assert.deepEqual(declaredIn({ s: { command: 'sh', args: ['-c', 'exec npx srv'] }, t: { type: 'http', url: 'https://x.example/launch' } }), []);
});

test('a form that names the launcher and cannot be read is said, never counted as clean, and not shown', () => {
  const L = '/x/mcp-launch.mjs';
  /** @type {any[]} */
  const forms = [
    { command: 'sh', args: ['-c', 'node ' + L + ' --secret "K=$S" -- srv'] },
    { command: 'sh', args: ['-c', 'node ' + L + ' "$@"', 'x', '--secret', 'K=env:' + VALUE] },
    { command: 'sh', args: ['-c', 'if a; then ' + L + ' --secret A=env:B -- x; else ' + L + ' --secret C=env:D -- x; fi'] },
    { command: 'sh', args: ['-c', 'node ' + L + " --secret 'K=env:V -- srv"] },
    { command: 'sh', args: ['-c', 'node "$L" --secret K=env:V -- srv'], env: { L } },
    { command: 'node ' + L + ' --secret K=' + VALUE + ' -- srv' },
    { command: 'sh', args: ['-c', 'node ' + L + ' \n --secret K=env:V -- srv'] },
    { command: 'node', args: L + ' --secret K=' + VALUE },
    { command: 'node', args: [L, 'K=' + VALUE] },
    { command: 'node', args: [L, '--secret', 'K=env:V'] },
    { command: 'node', args: [L, '--secret'] },
  ];
  for (const e of forms) {
    const r = secretLines({ env: { V: 'x', B: 'x', D: 'x' }, ...world('unread', { mcpServers: { s: e, ok: one('A=env:V') } }), platform: 'linux' });
    assert.deepEqual([r.missing, r.unread], [0, 1], JSON.stringify(e));
    assert.equal(r.lines[0], '1 declared, none missing, 1 server(s) not read');
    assert.match(r.lines[1], /^s: NOT READ, it starts the launcher in a form this check cannot read; /);
    assert.ok(!r.lines.join('\n').includes(VALUE));
  }
});
