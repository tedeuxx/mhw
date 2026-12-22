// #756: Codex and Kiro are no longer supported. `mhw install` writes nothing for either and removes what earlier
// releases installed for them. The home under test is built by running the previous release itself (v11.4.0, from
// git: test/helpers/previous-release.js), so the cleanup is held to that code's real output. Everything runs in a
// throwaway HOME and a throwaway administrator root; POSIX only, like the installers under test. The home is
// built once, at one path (mhw's records name absolute paths), and copied back before each test.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { which } from '../helpers/home.js';
import { previousRelease, PREVIOUS } from '../helpers/previous-release.js';
import { install } from '../../src/commands/install.js';
import { incompleteRun, journalDir } from '../../src/lib/journal.js';
import { editMember, JsonEditError } from '../../src/lib/json-edit.js';
import { onBytes, planRetire, retireHarnesses } from '../../src/render/retired-harnesses.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const BIN = path.join(ROOT, 'bin', 'mhw.js');
const NAME = 'personal-multi-harness-workstation-configuration';
const MARKER = 'managed-by: ' + NAME;
const POSIX = process.platform !== 'win32';
const base = POSIX ? fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 's756-'))) : '';
after(() => {
  if (base) fs.rmSync(base, { recursive: true, force: true });
});
const old = POSIX && which('git') && which('tar') ? previousRelease(path.join(base, 'previous')) : null;
const skip = (!POSIX && 'POSIX') || (typeof process.getuid === 'function' && process.getuid() === 0 && 'never as root') || (!old && 'this checkout does not hold ' + PREVIOUS);

const station = path.join(base, 'station');
const home = path.join(station, 'home');
const admin = path.join(station, 'admin');
const data = path.join(home, '.local', 'share', NAME);
const adminBase = path.join(admin, process.platform === 'darwin' ? 'Library/Application Support' : 'etc', NAME);
const adminFiles = {
  codex: path.join(admin, 'etc', 'codex', 'requirements.toml'),
  kiro: path.join(admin, process.platform === 'darwin' ? 'Library/Application Support/Kiro' : 'etc/kiro', 'managed-settings.json'),
};
/** @type {Record<string, string>} */
const env = { PATH: path.dirname(process.execPath) + ':/usr/bin:/bin', HOME: home, WORKSTATION_MANAGED_ROOT: admin, TMPDIR: path.join(base, 'tmp'), SHELL: '/bin/sh', LANG: 'C',
  // No prerequisite: which programs this machine carries is not under test.
  WORKSTATION_PREREQUISITES: path.join(base, 'prerequisites.json') };

/** @param {string} entry @param {string[]} args @param {Record<string, string>} [more] */
function run(entry, args, more = {}) {
  const p = spawnSync(process.execPath, [entry, ...args], { env: { ...env, ...more }, encoding: 'utf8', timeout: 300000 });
  return { code: p.status, signal: p.signal, out: p.stdout + p.stderr };
}
const mhw = (/** @type {string[]} */ ...args) => run(BIN, args);

const H = (/** @type {string} */ rel) => path.join(home, rel);
const read = (/** @type {string} */ f) => fs.readFileSync(f, 'utf8');
/** @param {string} f @param {string} text */
function put(f, text) {
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, text);
}

/** Every file and link under the given directories: path, mode and digest, or the link's target. @param {string[]} dirs */
function snapshot(...dirs) {
  /** @type {Record<string, string>} */
  const out = {};
  const walk = (/** @type {string} */ d) => {
    for (const e of fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }) : []) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.isSymbolicLink()) out[p] = '-> ' + fs.readlinkSync(p);
      else out[p] = (fs.statSync(p).mode & 0o777).toString(8) + ' ' + crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
    }
  };
  dirs.forEach(walk);
  return out;
}
const HARNESS_DIRS = () => ['.codex', '.kiro', '.agents'].map(H);
/** The files under either harness's directories, or their admin ones, that still hold mhw's marker. */
const marked = () => [...Object.keys(snapshot(...HARNESS_DIRS())), adminFiles.codex, adminFiles.kiro]
  .filter((f) => !f.includes('.pmhwc-') && fs.existsSync(f) && read(f).includes(MARKER));
/** The backup directories, oldest first. */
const backups = () => (fs.existsSync(path.join(data, 'retired-harnesses')) ? fs.readdirSync(path.join(data, 'retired-harnesses')).sort() : []);
const lines = (/** @type {string} */ out, /** @type {RegExp} */ re) => out.split('\n').filter((l) => re.test(l));

// The owner's own files, there before mhw ever ran.
const OWN = {
  '.codex/config.toml': '# mine\nmodel = "my-model"\n\n[mcp_servers.own]\ncommand = "x"\n',
  '.codex/prompts/mine.md': 'my prompt\n',
  '.kiro/settings/mcp.json': '{\n  "mcpServers": {\n    "own": {\n      "command": "x"\n    }\n  }\n}\n',
  '.kiro/settings/cli.json': '{\n    "chat.other": true\n}\n',
  '.kiro/settings/permissions.yaml': 'rules:\n  - capability: "shell"\n    effect: "deny"\n    match:\n      - "foo *"\n',
  '.agents/skills/mine/SKILL.md': '---\nname: mine\n---\nmy skill\n',
};

before(() => {
  if (skip) return;
  fs.mkdirSync(env.TMPDIR, { recursive: true });
  fs.writeFileSync(env.WORKSTATION_PREREQUISITES, '{"items": []}\n');
  fs.mkdirSync(admin, { recursive: true });
  for (const [f, text] of Object.entries(OWN)) put(H(f), text);
  const r = run(/** @type {string} */ (old), ['install', '--yes', '--method']);
  assert.equal(r.code, 0, r.out);
  // The home is what the test says it is: mhw's files for both harnesses, in every place it wrote them.
  for (const f of ['.codex/AGENTS.md', '.codex/rules/workstation-deny-floor.rules', '.codex/rules/workstation-allow-list.rules',
    '.codex/workstation.config.toml', '.codex/agents/developer.toml', '.agents/skills/scm/SKILL.md', '.kiro/steering/workstation-global-brief.md',
    '.kiro/agents/workstation.json', '.kiro/agents/developer.json', '.kiro/skills/scm/SKILL.md', '.kiro/hooks/' + NAME + '-pattern-check.json',
    '.codex/config.toml', '.kiro/settings/permissions.yaml']) assert.ok(read(H(f)).includes(MARKER), f);
  assert.match(read(H('.codex/config.toml')), /^model = "(?!my-model)/m, 'the model is pinned');
  assert.ok(JSON.parse(read(H('.kiro/settings/mcp.json'))).mcpServers['chrome-devtools']);
  for (const f of Object.values(adminFiles)) assert.ok(read(f).includes(MARKER), f);
  fs.cpSync(station, path.join(base, 'pristine'), { recursive: true, verbatimSymlinks: true, preserveTimestamps: true });
});

/** The home as the previous release left it. */
function fresh() {
  fs.rmSync(station, { recursive: true, force: true });
  fs.cpSync(path.join(base, 'pristine'), station, { recursive: true, verbatimSymlinks: true, preserveTimestamps: true });
}

test('check and status name what is left in one line per layer, with the command that clears it, and nothing else about either harness', { skip }, () => {
  fresh();
  const c = mhw('check');
  assert.equal(c.code, 1, c.out);
  const said = lines(c.out, /codex|kiro/i);
  assert.equal(said.length, 2, said.join('\n'));
  assert.match(said[0], /^STALE {3}Codex and Kiro, no longer supported: \d+ file\(s\) still hold what an earlier release installed; .*mhw install clears them$/);
  assert.match(said[1], /^STALE {3}Codex and Kiro admin files: no longer supported, .*mhw install removes .*requirements\.toml and .*managed-settings\.json$/);
  const s = lines(mhw('status').out, /codex|kiro/i);
  assert.equal(s.length, 1, s.join('\n'));
  assert.match(s[0], /^ {2}leftovers {8}.*mhw install clears them/);
});

test('install removes everything mhw wrote for Codex and Kiro in both layers, says so, keeps a private copy of each, and a second run does nothing', { skip }, () => {
  fresh();
  const was = snapshot(...HARNESS_DIRS());
  const wasAdmin = Object.fromEntries(Object.values(adminFiles).map((f) => [f, read(f)]));
  const r = mhw('install', '--yes');
  assert.equal(r.code, 0, r.out);
  assert.deepEqual(marked(), []);
  for (const f of Object.values(adminFiles)) assert.ok(!fs.existsSync(f), f);
  assert.ok(!fs.existsSync(path.dirname(adminFiles.codex)), 'the emptied admin directory goes too');
  // The owner's files, and mhw's own earlier backups of them, are all that is left.
  assert.deepEqual(Object.keys(snapshot(...HARNESS_DIRS())).filter((f) => !f.includes('.pmhwc-')).map((f) => path.relative(home, f)).sort(), Object.keys(OWN).sort());
  assert.equal(read(H('.codex/config.toml')).trimEnd(), OWN['.codex/config.toml'].trimEnd(), 'the replaced model is back, the pinned effort and the servers are gone');
  for (const f of /** @type {const} */ (['.codex/prompts/mine.md', '.kiro/settings/permissions.yaml', '.agents/skills/mine/SKILL.md'])) assert.equal(read(H(f)), OWN[f], f);
  for (const f of /** @type {const} */ (['.kiro/settings/mcp.json', '.kiro/settings/cli.json'])) assert.deepEqual(JSON.parse(read(H(f))), JSON.parse(OWN[f]), f);
  // What it says.
  assert.match(r.out, /^ *RETIRED .*\.codex\/config\.toml: .*model back to "my-model"; model_reasoning_effort removed/m);
  assert.match(r.out, /^ *RETIRED \d+ file\(s\) mhw had installed for Codex and Kiro removed/m);
  assert.match(r.out, /^ *RETIRED 2 system-wide file\(s\) mhw had installed for Codex and Kiro/m);
  assert.match(r.out, /if either is still installed, mhw's protections no longer cover it \(no deny floor, no hooks, no brief\)/);
  // The copies: private, and byte for byte what was there.
  assert.deepEqual(backups(), ['1']);
  const dir = path.join(data, 'retired-harnesses', '1');
  assert.equal((fs.statSync(dir).mode & 0o777).toString(8), '700');
  const now = snapshot(...HARNESS_DIRS());
  const copies = snapshot(dir);
  for (const [f, state] of Object.entries(was)) {
    if (now[f] === state) continue;
    assert.equal(copies[path.join(dir, path.relative(home, f))], '600 ' + state.split(' ')[1], 'the copy of ' + f);
  }
  for (const [f, text] of Object.entries(wasAdmin)) {
    const copy = path.join(adminBase, 'retired-harnesses', '1', path.basename(f));
    assert.equal(read(copy), text);
    assert.equal((fs.statSync(copy).mode & 0o777).toString(8), '600');
  }
  // mhw's own records name neither harness any more.
  for (const f of Object.keys(snapshot(data)).filter((x) => x.endsWith('.json') && !x.includes('retired-harnesses') && !x.includes('/session/') && !x.includes('/method/'))) {
    assert.doesNotMatch(read(f), /codex|kiro/i, f);
  }
  // Settled: nothing more to say or do.
  const c = mhw('check');
  assert.equal(c.code, 0, c.out);
  assert.deepEqual(lines(c.out, /codex|kiro/i), []);
  assert.deepEqual(lines(mhw('status').out, /codex|kiro/i), []);
  const settled = snapshot(...HARNESS_DIRS(), admin, path.join(data, 'retired-harnesses'));
  const again = mhw('install', '--yes');
  assert.equal(again.code, 0, again.out);
  assert.doesNotMatch(again.out, /RETIRED|LEFT|codex|kiro/i);
  assert.deepEqual(snapshot(...HARNESS_DIRS(), admin, path.join(data, 'retired-harnesses')), settled);
});

test('in a shared file only mhw\'s bytes go: the owner\'s formatting, comments, line endings and later edits stay', { skip }, () => {
  fresh();
  const toml = read(H('.codex/config.toml'));
  const block = /\n# >>> managed-by[\s\S]*?# <<< managed-by[^\n]*\n/.exec(toml)?.[0] || '';
  assert.ok(block);
  put(H('.codex/config.toml'), toml.replaceAll('\n', '\r\n') + '\r\n[mcp_servers.later]\r\ncommand   = "y" # mine, no newline after it');
  const kiro = JSON.parse(read(H('.kiro/settings/mcp.json'))).mcpServers['chrome-devtools'];
  put(H('.kiro/settings/mcp.json'), '{"mcpServers": {"own": {"command":"x",  "args":[]},\n\t"chrome-devtools": ' + JSON.stringify(kiro) + '},\n "z": 1.50, "e": "\\u00e9"}');
  const cli = read(H('.kiro/settings/cli.json'));
  put(H('.kiro/settings/cli.json'), cli.replace('{', '{\n\t"mine" : 1.0,'));
  const yaml = read(H('.kiro/settings/permissions.yaml'));
  put(H('.kiro/settings/permissions.yaml'), '# my rules\n' + yaml + '  # added later\n  - capability: "shell"\n    effect: "allow"\n    match: ["ls *"]\n');
  const r = mhw('install', '--yes');
  assert.equal(r.code, 0, r.out);
  assert.equal(read(H('.codex/config.toml')), '# mine\r\nmodel = "my-model"\r\n\r\n[mcp_servers.own]\r\ncommand = "x"\r\n\r\n[mcp_servers.later]\r\ncommand   = "y" # mine, no newline after it');
  assert.equal(read(H('.kiro/settings/mcp.json')), '{"mcpServers": {"own": {"command":"x",  "args":[]}},\n "z": 1.50, "e": "\\u00e9"}');
  assert.equal(read(H('.kiro/settings/cli.json')), cli.replace('{', '{\n\t"mine" : 1.0,').replace(/,\s*"chat\.defaultModel": "[^"]*"/, ''));
  assert.equal(read(H('.kiro/settings/permissions.yaml')), '# my rules\n' + OWN['.kiro/settings/permissions.yaml'] + '  # added later\n  - capability: "shell"\n    effect: "allow"\n    match: ["ls *"]\n');
});

test('a pin the owner changed since is his: it stays, and is named', { skip }, () => {
  fresh();
  put(H('.codex/config.toml'), read(H('.codex/config.toml')).replace(/^model = .*$/m, 'model = "his-later-choice"'));
  const r = mhw('install', '--yes');
  assert.equal(r.code, 0, r.out);
  const now = read(H('.codex/config.toml'));
  assert.match(now, /^model = "his-later-choice"$/m);
  assert.doesNotMatch(now, /model_reasoning_effort/);
  assert.match(r.out, /LEFT {4}.*config\.toml: model holds a value of yours, not mhw's; kept/);
  assert.equal(mhw('check').code, 0);
});

test('left and reported, never guessed at: a hand-edited file, a symbolic link, a file mhw cannot parse, and one mhw did not write', { skip }, () => {
  fresh();
  const brief = read(H('.codex/AGENTS.md')) + '\nmy own line\n';
  put(H('.codex/AGENTS.md'), brief);
  const agent = read(H('.codex/agents/developer.toml')) + '# mine\n';
  put(H('.codex/agents/developer.toml'), agent);
  const target = path.join(station, 'elsewhere.md');
  fs.renameSync(H('.kiro/steering/workstation-global-brief.md'), target);
  fs.symlinkSync(target, H('.kiro/steering/workstation-global-brief.md'));
  const linkedTo = read(target);
  const broken = read(H('.codex/config.toml')) + '\nnot toml [[\n';
  put(H('.codex/config.toml'), broken);
  put(H('.codex/workstation.config.toml'), 'approval_policy = "never" # his own profile\n');
  const r = mhw('install', '--yes');
  assert.equal(r.code, 0, r.out);
  assert.equal(read(H('.codex/AGENTS.md')), brief);
  assert.equal(read(H('.codex/agents/developer.toml')), agent);
  assert.ok(fs.lstatSync(H('.kiro/steering/workstation-global-brief.md')).isSymbolicLink());
  assert.equal(read(target), linkedTo);
  assert.equal(read(H('.codex/config.toml')), broken);
  assert.equal(read(H('.codex/workstation.config.toml')), 'approval_policy = "never" # his own profile\n');
  for (const [f, why] of [['.codex/AGENTS.md', 'changed since mhw wrote it'], ['.codex/agents/developer.toml', 'changed since mhw wrote it'],
    ['.kiro/steering/workstation-global-brief.md', 'a symbolic link'], ['.codex/config.toml', 'mhw cannot parse it'], ['.codex/workstation.config.toml', 'not written by mhw']]) {
    assert.ok(lines(r.out, /^ *LEFT /).some((l) => l.includes('/' + f + ': ' + why)), f + '\n' + r.out);
  }
  // The rest went, and check keeps naming the four that need the owner, as a note: he does not have a failure to fix.
  assert.ok(!fs.existsSync(H('.codex/rules/workstation-deny-floor.rules')));
  const c = mhw('check');
  assert.equal(c.code, 0, c.out);
  const said = lines(c.out, /codex|kiro/i);
  assert.equal(said.length, 1, said.join('\n'));
  assert.match(said[0], /^NOTE {4}Codex and Kiro, no longer supported: 4 file\(s\) left for you: /);
  // Repaired, the next install finishes it: the records that say what was mhw's were kept, and only those.
  const servers = read(path.join(data, 'mcp-managed.json'));
  assert.ok(servers.includes('"codex"') && !servers.includes('"kiro"'), servers);
  put(H('.codex/config.toml'), broken.replace('\nnot toml [[\n', ''));
  assert.equal(mhw('check').code, 1);
  const next = mhw('install', '--yes');
  assert.equal(next.code, 0, next.out);
  assert.equal(read(H('.codex/config.toml')).trimEnd(), OWN['.codex/config.toml'].trimEnd());
  assert.deepEqual(backups(), ['1', '2'], 'an earlier copy is never replaced');
});

test('admin layer: a file of someone else and one that holds more than mhw wrote stay, and are named', { skip }, () => {
  fresh();
  const mine = read(adminFiles.codex) + '\n[mcp_servers.org]\ncommand = "x"\n';
  put(adminFiles.codex, mine);
  const r = mhw('install', '--yes');
  assert.equal(r.code, 0, r.out);
  assert.equal(read(adminFiles.codex), mine);
  assert.ok(!fs.existsSync(adminFiles.kiro));
  assert.ok(lines(r.out, /^ *LEFT /).some((l) => l.includes(adminFiles.codex + ': it holds more than mhw wrote')), r.out);
  fresh();
  put(adminFiles.kiro, '{"rules": []}\n');
  const f = mhw('install', '--yes');
  assert.equal(read(adminFiles.kiro), '{"rules": []}\n');
  assert.ok(!fs.existsSync(adminFiles.codex));
  assert.ok(lines(f.out, /^ *LEFT /).some((l) => l.includes(adminFiles.kiro + ': not written by mhw')), f.out);
});

test('--no-admin cleans the user layer, leaves the admin files and says so with the command that removes them', { skip }, () => {
  fresh();
  const r = mhw('install', '--yes', '--no-admin');
  assert.equal(r.code, 0, r.out);
  assert.deepEqual(marked().sort(), Object.values(adminFiles).sort());
  assert.match(r.out, /System-wide files mhw installed for Codex or Kiro, no longer supported, are still there\. Run `[^`]*mhw install` without --no-admin to remove them/);
  const said = lines(mhw('check').out, /codex|kiro/i);
  assert.equal(said.length, 1, said.join('\n'));
  assert.match(said[0], /^STALE {3}Codex and Kiro admin files: /);
});

test('a fresh install writes nothing for either harness, whether or not it is on the machine', { skip }, () => {
  for (const there of [false, true]) {
    fs.rmSync(station, { recursive: true, force: true });
    fs.mkdirSync(admin, { recursive: true });
    fs.mkdirSync(home, { recursive: true });
    if (there) for (const d of ['.codex', '.kiro']) fs.mkdirSync(H(d));
    const r = mhw('install', '--yes', '--method');
    assert.equal(r.code, 0, r.out);
    assert.ok(read(H('.claude/CLAUDE.md')).includes(MARKER), 'control: Claude Code is installed');
    for (const d of HARNESS_DIRS()) assert.equal(fs.existsSync(d) && fs.readdirSync(d).length === 0, there && !d.endsWith('.agents'), d);
    for (const f of Object.values(adminFiles)) assert.ok(!fs.existsSync(path.dirname(f)), f);
    assert.ok(!fs.existsSync(path.join(data, 'retired-harnesses')));
    assert.doesNotMatch(r.out, /RETIRED|LEFT|codex|kiro/i);
    assert.equal(mhw('check').code, 0);
    const before = snapshot(home, admin);
    const u = mhw('uninstall', '--yes');
    assert.equal(u.code, 0, u.out);
    assert.ok(Object.keys(before).some((f) => !fs.existsSync(f)), 'control: uninstall removed files');
    assert.ok(!fs.existsSync(H('.claude/CLAUDE.md')));
  }
});

test('uninstall over a home the previous release set up removes both harnesses\' files in both layers and keeps the owner\'s', { skip }, () => {
  fresh();
  const r = mhw('uninstall', '--yes');
  assert.equal(r.code, 0, r.out);
  assert.deepEqual(marked(), []);
  for (const f of Object.values(adminFiles)) assert.ok(!fs.existsSync(f), f);
  assert.match(read(H('.codex/config.toml')), /^model = "my-model"$/m);
  assert.ok(!('chrome-devtools' in JSON.parse(read(H('.kiro/settings/mcp.json'))).mcpServers));
  for (const f of /** @type {const} */ (['.codex/prompts/mine.md', '.agents/skills/mine/SKILL.md'])) assert.equal(read(H(f)), OWN[f], f);
  assert.ok(!fs.existsSync(H('.claude/CLAUDE.md')));
});

test('killed part-way through the cleanup, the run is rolled back byte for byte after one y; declined, the next install finishes it', { skip }, () => {
  const preload = path.join(base, 'interrupt.mjs');
  // Kills the whole run once the third removal under .codex is on the journal (rollback.test.js holds the pattern).
  fs.writeFileSync(preload, "import fs from 'node:fs';\nconst w = fs.writeSync;\nlet n = 0;\nfs.writeSync = function (...a) {\n  const r = w.apply(this, a);\n"
    + "  if (typeof a[1] === 'string' && a[1].includes('\"event\":\"done\"') && a[1].includes('\"op\":\"remove\"') && a[1].includes('/.codex/') && ++n === 3) process.kill(0, 'SIGKILL');\n"
    + '  return r;\n};\n');
  const cut = () => {
    fresh();
    const p = spawnSync(process.execPath, [BIN, 'install', '--yes', '--no-admin'],
      /** @type {import('node:child_process').SpawnSyncOptionsWithStringEncoding} */ ({ env: { ...env, NODE_OPTIONS: '--import=' + preload }, detached: true, encoding: 'utf8', timeout: 120000 }));
    assert.equal(p.signal, 'SIGKILL', p.stdout + p.stderr);
    assert.ok(incompleteRun(env), 'the stopped run is named');
  };
  cut();
  const was = snapshot(path.join(base, 'pristine', 'home'));
  const half = snapshot(home);
  assert.ok(Object.keys(was).some((f) => !(path.join(home, path.relative(path.join(base, 'pristine', 'home'), f)) in half)), 'control: something was removed');
  let text = '';
  const io = { out: (/** @type {string} */ s) => { text += s; }, err: (/** @type {string} */ s) => { text += s; } };
  const code = install({ noAdmin: true }, env, /** @type {any} */ (io), { asking: true, key: () => 0x6e, ask: () => true, run: () => { throw new Error('the install went on after the roll-back'); } });
  assert.equal(code, 0, text);
  assert.match(text, /Rolled back: /);
  const back = snapshot(...HARNESS_DIRS());
  for (const d of ['.codex', '.kiro', '.agents']) {
    const p = path.join(base, 'pristine', 'home', d);
    // Content only: a roll-back restores a removed file 0600 (src/lib/rollback.js).
    for (const [f, state] of Object.entries(snapshot(p))) assert.equal(back[path.join(home, d, path.relative(p, f))]?.split(' ')[1], state.split(' ')[1], f);
  }
  cut();
  const r = mhw('install', '--yes', '--no-admin');
  assert.equal(r.code, 0, r.out);
  assert.deepEqual(marked().filter((f) => f.startsWith(home)), []);
  assert.equal(read(H('.codex/config.toml')).trimEnd(), OWN['.codex/config.toml'].trimEnd());
});

test('a CODEX_HOME elsewhere is cleaned too, and stays as a directory', { skip }, () => {
  fs.rmSync(station, { recursive: true, force: true });
  const elsewhere = path.join(station, 'codex-home');
  for (const d of [admin, home, elsewhere, H('.kiro')]) fs.mkdirSync(d, { recursive: true });
  const more = { CODEX_HOME: elsewhere };
  assert.equal(run(/** @type {string} */ (old), ['install', '--yes', '--no-admin'], more).code, 0);
  // With no admin layer the user layer carries the hooks too.
  for (const f of ['AGENTS.md', 'hooks.json']) assert.ok(read(path.join(elsewhere, f)).includes(MARKER), f);
  const r = run(BIN, ['install', '--yes', '--no-admin'], more);
  assert.equal(r.code, 0, r.out);
  assert.deepEqual(Object.keys(snapshot(elsewhere)).filter((f) => !f.includes('.pmhwc-')), []);
  assert.ok(fs.existsSync(elsewhere));
  // The owner had nothing for Kiro: the shared files mhw had made whole are gone, and the directory with them.
  assert.ok(!fs.existsSync(H('.kiro')), Object.keys(snapshot(H('.kiro'))).join(' '));
});

test('mhw mcp render refuses either harness as a surface, and writes nothing', { skip }, () => {
  fresh();
  const before = snapshot(home);
  for (const s of ['codex', 'kiro', 'claude-code,codex']) {
    const r = mhw('mcp', 'render', '--mode=install', '--surfaces=' + s);
    assert.equal(r.code, 2, r.out);
    assert.match(r.out, /mcp render: Codex and Kiro are no longer supported; the surfaces are claude-code and claude-desktop/);
  }
  assert.deepEqual(snapshot(home), before);
});

test('a harness directory that held only mhw\'s files goes with them', { skip }, () => {
  fresh();
  for (const f of Object.keys(OWN)) fs.rmSync(H(f), { force: true });
  for (const f of Object.keys(snapshot(...HARNESS_DIRS()))) if (f.includes('.pmhwc-')) fs.rmSync(f);
  fs.rmdirSync(H('.codex/prompts'));
  for (const d of ['.agents/skills/mine', '.kiro/settings']) fs.rmdirSync(H(d));
  assert.equal(retireHarnesses('install', env, () => {}), 0);
  for (const d of HARNESS_DIRS()) assert.ok(!fs.existsSync(d), d);
  assert.ok(read(H('.claude/CLAUDE.md')).includes(MARKER));
});

test('a plan reads and never writes', { skip }, () => {
  fresh();
  const before = snapshot(home);
  const plan = planRetire(env);
  assert.ok(plan.own.length > 50 && plan.shared.length === 4, plan.own.length + ' ' + plan.shared.length);
  assert.deepEqual(snapshot(home), before);
});

test('with no journal of what was written, an edited brief is still told by its own digest, and another edited file counts as mhw\'s', { skip }, () => {
  fresh();
  assert.ok(fs.existsSync(journalDir(env)), 'control: the previous release kept a journal');
  fs.rmSync(journalDir(env), { recursive: true });
  for (const f of ['.codex/AGENTS.md', '.kiro/steering/workstation-global-brief.md', '.codex/agents/developer.toml']) fs.appendFileSync(H(f), 'mine\n');
  const plan = planRetire(env);
  assert.deepEqual(plan.left.map((l) => l.file).sort(), [H('.codex/AGENTS.md'), H('.kiro/steering/workstation-global-brief.md')]);
  assert.ok(plan.own.some((c) => c.file === H('.codex/agents/developer.toml')), 'its content is kept in the copy only');
});

// The in-place JSON edit, on every OS.
test('editMember changes one member and no other byte', () => {
  const rows = /** @type {Array<[string, string[], string | undefined, string]>} */ ([
    ['{"a": 1,  "b": 2}', ['a'], undefined, '{"b": 2}'],
    ['{"a": 1,  "b": 2}', ['b'], undefined, '{"a": 1}'],
    ['{ "a": 1 }', ['a'], undefined, '{}'],
    ['{"a": {"x": "}\\"", "y": [1, {"z": 2}]}, "c": 1.50}', ['a', 'y'], undefined, '{"a": {"x": "}\\""}, "c": 1.50}'],
    ['{"a":\t1.0,"b":2}', ['a'], '"v"', '{"a":\t"v","b":2}'],
  ]);
  for (const [text, at, value, want] of rows) {
    const got = editMember(text, at, value);
    assert.deepEqual(JSON.parse(got), JSON.parse(want), text);
    assert.equal(got.replace(/\{\s+\}/g, '{}'), want, text);
  }
  assert.throws(() => editMember('{"a": 1, "a": 2}', ['a']), JsonEditError, 'a repeated key could mean either');
});

test('onBytes keeps each surviving line\'s own ending, and a last line that had none', () => {
  assert.equal(onBytes('a\r\nb\nc', 'a\nc\n'), 'a\r\nc');
  assert.equal(onBytes('a\r\nb\r\n', 'a\nx\nb\n'), 'a\r\nx\r\nb\r\n');
});
