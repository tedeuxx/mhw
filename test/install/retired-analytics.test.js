// #700: the site-analytics read server left phw. `phw install` takes it out of each MCP configuration an earlier
// release or its owner put it in, with a copy first. The entries are the shapes src/render/mcp-config.js writes (through
// phw's launcher) and a direct one. Every value is SYNTHETIC; each case has its own throwaway HOME and runs the
// program install-user runs, src/render/retired-harnesses.js.
import '../helpers/isolate.js';
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const NAME = 'personal-multi-harness-workstation-configuration';
const skip = process.platform === 'win32' && 'POSIX';
const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 's700-')));
after(() => fs.rmSync(base, { recursive: true, force: true }));

const SECRET = 'synthetic-value-never-printed';
const server = { command: '/usr/bin/node', args: ['/opt/mhw/bin/mhw.js', 'mcp', 'launch', 'google-analytics', '--', '/usr/bin/node', '/opt/mhw/src/mcp/analytics-read.js'], env: { GA_PROPERTY: SECRET } };
const direct = { command: 'node', args: ['/old/path/src/mcp/analytics-read.js'] };
const other = { command: 'npx', args: ['chrome-devtools-mcp'], env: { K: SECRET } };

/** @param {string} f @param {unknown} doc */
function put(f, doc) {
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, typeof doc === 'string' ? doc : JSON.stringify(doc, null, 2) + '\n');
}
const json = (/** @type {string} */ f) => JSON.parse(fs.readFileSync(f, 'utf8'));

let n = 0;
/** A machine whose three configurations start the server. */
function machine() {
  const home = path.join(base, 'home' + n++);
  const data = path.join(home, '.local', 'share', NAME);
  const at = { claude: path.join(home, '.claude.json'), desktop: path.join(home, 'Library', 'Application Support', 'Claude', 'claude_desktop_config.json'),
    definition: path.join(data, 'local-overlay', 'mcp-servers.json'), record: path.join(data, 'mcp-managed.json') };
  put(at.claude, { theme: 'dark', mcpServers: { 'chrome-devtools': other, 'google-analytics': server }, projects: { '/x': { mcpServers: { own: other } } } });
  put(at.desktop, { mcpServers: { 'my-ga': direct } });
  put(at.definition, { version: 1, servers: { 'chrome-devtools': other, 'google-analytics': server } });
  put(at.record, { version: 1, surfaces: { 'claude-code': ['chrome-devtools', 'google-analytics'], 'claude-desktop': ['my-ga'] } });
  const run = (/** @type {string} */ mode) => {
    const p = spawnSync(process.execPath, [path.join(ROOT, 'src', 'render', 'retired-harnesses.js'), '--mode=' + mode],
      { env: { PATH: '/usr/bin:/bin', HOME: home, LANG: 'C' }, cwd: home, encoding: 'utf8' });
    assert.ok(!(p.stdout + p.stderr).includes(SECRET), 'a value was printed');
    return { code: p.status, out: p.stdout + p.stderr };
  };
  const copy = (/** @type {string} */ f, d = '1') => path.join(data, 'retired-harnesses', d, path.relative(home, f));
  return { home, at, run, copy, all: () => Object.values(at).map((f) => fs.readFileSync(f, 'utf8')) };
}

test('install takes the server out of each file, with a 0600 copy, and leaves every other byte; a second run does nothing', { skip }, () => {
  const m = machine();
  const was = Object.fromEntries(Object.values(m.at).map((f) => [f, fs.readFileSync(f, 'utf8')]));
  const r = m.run('install');
  assert.equal(r.code, 0, r.out);
  assert.deepEqual(json(m.at.claude), { theme: 'dark', mcpServers: { 'chrome-devtools': other }, projects: { '/x': { mcpServers: { own: other } } } });
  assert.deepEqual(json(m.at.desktop), { mcpServers: {} }, 'by what it starts, not by its name');
  assert.deepEqual(json(m.at.definition), { version: 1, servers: { 'chrome-devtools': other } });
  assert.deepEqual(json(m.at.record), { version: 1, surfaces: { 'claude-code': ['chrome-devtools'], 'claude-desktop': [] } });
  for (const [f, text] of Object.entries(was)) {
    assert.equal(fs.readFileSync(m.copy(f), 'utf8'), text, 'the copy of ' + f);
    assert.equal(fs.statSync(m.copy(f)).mode & 0o777, 0o600);
  }
  for (const f of [m.at.claude, m.at.desktop, m.at.definition]) assert.ok(r.out.includes('RETIRED ' + f + ': the MCP server '), r.out);
  assert.match(r.out, /still in the login Keychain as mcp\.google-analytics\.GA_SERVICE_ACCOUNT_KEY; phw does not remove it/);
  const after1 = m.all();
  const again = m.run('install');
  assert.deepEqual([again.code, again.out], [0, '']);
  assert.deepEqual(m.all(), after1);
  assert.equal(m.run('check').code, 0);
});

test('check and dry-run name it and write nothing; uninstall takes it out too', { skip }, () => {
  const m = machine();
  const was = m.all();
  const c = m.run('check');
  assert.equal(c.code, 1, c.out);
  assert.match(c.out, /^STALE {3}Site-analytics read server, removed: 3 file\(s\) still start it; .* install takes it out$/m);
  const d = m.run('dry-run');
  assert.equal(d.code, 0, d.out);
  assert.equal(d.out.split('\n').filter((l) => l.startsWith('WOULD CHANGE ')).length, 3, d.out);
  assert.deepEqual(m.all(), was);
  assert.ok(!fs.existsSync(path.dirname(path.dirname(m.copy(m.at.claude)))));
  const u = m.run('uninstall');
  assert.equal(u.code, 0, u.out);
  assert.deepEqual(json(m.at.claude).mcpServers, { 'chrome-devtools': other });
});

test('a linked and an unparsable file stay and are named; the others go; the record keeps what it said of a file left', { skip }, () => {
  const m = machine();
  const real = path.join(m.home, 'dotfiles', 'claude.json');
  put(real, fs.readFileSync(m.at.claude, 'utf8'));
  fs.unlinkSync(m.at.claude);
  fs.symlinkSync(real, m.at.claude);
  put(m.at.desktop, '{ "mcpServers": { "x": { "args": ["/a/src/mcp/analytics-read.js"] }, } // mine\n');
  const text = [real, m.at.desktop].map((f) => fs.readFileSync(f, 'utf8'));
  const r = m.run('install');
  assert.equal(r.code, 0, r.out);
  assert.deepEqual([real, m.at.desktop].map((f) => fs.readFileSync(f, 'utf8')), text);
  assert.ok(r.out.includes('LEFT    ' + m.at.claude + ': reached through a symbolic link, so it is not touched; it names analytics-read.js'), r.out);
  assert.match(r.out, new RegExp('LEFT {4}' + m.at.desktop.replaceAll('.', '\\.') + ': .*by hand'));
  assert.deepEqual(json(m.at.definition).servers, { 'chrome-devtools': other });
  assert.deepEqual(json(m.at.record).surfaces['claude-code'], ['chrome-devtools', 'google-analytics']);
  const c = m.run('check');
  assert.equal(c.code, 0, c.out);
  assert.match(c.out, /^NOTE {4}Site-analytics read server, removed: 2 left for you: /m);
});

test('a server of another file name, or one that only mentions the file, is not phw\'s to take', { skip }, () => {
  const m = machine();
  const doc = { mcpServers: { mine: { command: 'node', args: ['/site/tools/analytics-read.js'] }, note: { command: 'echo', args: ['src/mcp/analytics-read.js is gone'] } } };
  for (const f of [m.at.desktop, m.at.definition]) fs.unlinkSync(f);
  put(m.at.claude, doc);
  const r = m.run('install');
  assert.deepEqual([r.code, r.out], [0, '']);
  assert.deepEqual(json(m.at.claude), doc);
});

test('a path where nothing is any more is phw\'s only when its record names the entry; a file that is there never is', { skip }, () => {
  const m = machine();
  const at = path.join(m.home, 'gone', 'src', 'mcp', 'analytics-read.js');
  const doc = { mcpServers: { recorded: { command: 'node', args: [at] }, unrecorded: { command: 'node', args: [at] } } };
  for (const f of [m.at.desktop, m.at.definition]) fs.unlinkSync(f);
  put(m.at.record, { version: 1, surfaces: { 'claude-code': ['recorded'] } });
  put(m.at.claude, doc);
  put(at, '// somebody\'s\n');
  assert.equal(m.run('install').code, 0);
  assert.deepEqual(json(m.at.claude), doc, 'the file is there');
  fs.unlinkSync(at);
  assert.equal(m.run('install').code, 0);
  assert.deepEqual(Object.keys(json(m.at.claude).mcpServers), ['unrecorded']);
  assert.deepEqual(json(m.at.record).surfaces['claude-code'], []);
});

test('a package that says mhw or phw owns the file it carries; one of another name does not', { skip }, () => {
  const m = machine();
  const at = (/** @type {string} */ name) => {
    const root = path.join(m.home, 'checkout-' + name);
    put(path.join(root, 'package.json'), { name });
    put(path.join(root, 'src', 'mcp', 'analytics-read.js'), '// here\n');
    return { command: 'node', args: [path.join(root, 'src', 'mcp', 'analytics-read.js')] };
  };
  for (const f of [m.at.desktop, m.at.definition, m.at.record]) fs.unlinkSync(f);
  put(m.at.claude, { mcpServers: { before: at('mhw'), after: at('phw'), theirs: at('other') } });
  assert.equal(m.run('install').code, 0);
  assert.deepEqual(Object.keys(json(m.at.claude).mcpServers), ['theirs']);
});
