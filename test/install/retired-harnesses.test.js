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
import { codexConfig, planRetire, retireHarnesses } from '../../src/render/retired-harnesses.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const BIN = path.join(ROOT, 'bin', 'mhw.js');
const NAME = 'personal-multi-harness-workstation-configuration';
const MARKER = 'managed-by: ' + NAME;
const POSIX = process.platform !== 'win32';
const base = POSIX ? fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 's756-'))) : '';
/**
 * Remove a tree a program that mhw started may still be writing in (seen once in CI, ENOTEMPTY after a
 * `mhw status`; the writer was not identified). The retry is bounded; what outlasts it still fails the test.
 * @param {string} dir
 */
const remove = (dir) => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
after(() => {
  if (base) remove(base);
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
  // `mhw status` runs the real gh where there is one; a newer gh may leave a telemetry process writing in HOME.
  GH_TELEMETRY: 'false',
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
  remove(station);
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
  assert.equal(s.length, 2, s.join('\n'));
  assert.match(s[0], /^ {2}leftovers {8}.*mhw install clears them/);
  assert.match(s[1], /^ {2}leftovers {8}Codex and Kiro admin files: .*mhw install removes /);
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
  assert.equal(read(H('.codex/config.toml')), OWN['.codex/config.toml'], 'the replaced model is back, the pinned effort and the servers are gone');
  for (const f of /** @type {const} */ (['.codex/prompts/mine.md', '.kiro/settings/permissions.yaml', '.agents/skills/mine/SKILL.md'])) assert.equal(read(H(f)), OWN[f], f);
  for (const f of /** @type {const} */ (['.kiro/settings/mcp.json', '.kiro/settings/cli.json'])) assert.deepEqual(JSON.parse(read(H(f))), JSON.parse(OWN[f]), f);
  // What it says.
  assert.match(r.out, /^ *RETIRED .*\.codex\/config\.toml: .*model back to "my-model"; model_reasoning_effort removed/m);
  assert.match(r.out, /^ *RETIRED \d+ file\(s\) mhw had installed for Codex and Kiro removed/m);
  assert.match(r.out, /^ *RETIRED 2 system-wide file\(s\) mhw had installed for Codex and Kiro/m);
  assert.match(r.out, /do not rely on mhw to protect either one\. The deny rules, hooks and brief removed here no longer apply;/);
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
  for (const f of Object.keys(snapshot(data)).filter((x) => x.endsWith('.json') && !x.includes('retired-harnesses') && !x.includes('/method/'))) {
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
    remove(station);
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
  const code = install({ noAdmin: true }, env, /** @type {any} */ (io), { asking: true, ask: () => true, run: () => { throw new Error('the install went on after the roll-back'); } });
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
  remove(station);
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

test('the MCP steps take neither harness as a surface, and mhw mcp render writes nothing', { skip }, () => {
  fresh();
  const before = snapshot(home);
  for (const s of ['codex', 'kiro', 'claude-code,codex']) {
    const r = mhw('mcp', 'render', '--mode=install', '--surfaces=' + s);
    assert.equal(r.code, 2, r.out);
    assert.match(r.out, /mcp render left the CLI/);
    const scan = spawnSync(process.execPath, [path.join(ROOT, 'src', 'render', 'mcp.js'), '--scan', '--surfaces=' + s], { encoding: 'utf8', env: { PATH: '/usr/bin:/bin', HOME: home } });
    assert.equal(scan.status, 2);
    assert.match(scan.stderr, /^unknown surface\(s\): .*\(known: claude-code, claude-desktop\)/);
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
  for (const f of ['.codex/AGENTS.md', '.kiro/steering/workstation-global-brief.md', '.codex/agents/developer.toml']) fs.appendFileSync(H(f), '# mine\n');
  const plan = planRetire(env);
  assert.deepEqual(plan.left.map((l) => l.file).sort(), [H('.codex/AGENTS.md'), H('.kiro/steering/workstation-global-brief.md')]);
  assert.ok(plan.own.some((c) => c.file === H('.codex/agents/developer.toml')), 'its content is kept in the copy only');
  // An edit that leaves it unparsable is told without a record: mhw's own always parses.
  fs.appendFileSync(H('.codex/agents/developer.toml'), 'mine\n');
  assert.ok(planRetire(env).left.some((l) => l.file === H('.codex/agents/developer.toml') && l.why === 'mhw cannot parse it'));
});

test('a table Codex wrote inside mhw\'s block, above the end marker, is the owner\'s: it stays with its env, and is named', { skip }, () => {
  fresh();
  // What `codex mcp add tracker --env K=V -- npx tracker` leaves (Codex 0.179.0), and a table of Codex's own there.
  const tables = '\n[mcp_servers.tracker]\ncommand = "npx"\nargs = ["tracker"]\n\n[mcp_servers.tracker.env]\nTRACKER_KEY = "synthetic"\n\n[projects."/work"]\ntrust_level = "trusted"\n';
  const end = '# <<< ' + MARKER + ' (policy mcp servers)\n';
  const toml = read(H('.codex/config.toml'));
  assert.ok(toml.endsWith(end), 'control: the block ends the file');
  put(H('.codex/config.toml'), toml.slice(0, -end.length) + tables + end);
  const r = mhw('install', '--yes');
  assert.equal(r.code, 0, r.out);
  assert.equal(read(H('.codex/config.toml')), OWN['.codex/config.toml'] + tables);
  assert.match(r.out, /LEFT {4}.*config\.toml: mcp_servers\.tracker, projects\./);
  assert.match(r.out, /MCP server\(s\) removed: chrome-devtools;/);
  assert.doesNotMatch(r.out, /TRACKER_KEY|synthetic/, 'no value of his is printed');
  assert.equal(mhw('check').code, 0);
});

/** The files the owner edited in place, one of each kind mhw wrote, and the text each holds now. */
function edited() {
  /** @type {Record<string, string>} */
  const his = {};
  for (const f of [adminFiles.codex, H('.codex/AGENTS.md'), H('.codex/rules/workstation-deny-floor.rules'), H('.codex/rules/workstation-allow-list.rules'), H('.agents/skills/scm/SKILL.md')]) {
    his[f] = read(f) + '# my own line\n';
  }
  const doc = JSON.parse(read(adminFiles.kiro));
  his[adminFiles.kiro] = JSON.stringify({ ...doc, mine: true }) + '\n';
  his[H('.kiro/agents/workstation.json')] = JSON.stringify({ ...JSON.parse(read(H('.kiro/agents/workstation.json'))), model: 'mine' }) + '\n';
  for (const [f, text] of Object.entries(his)) put(f, text);
  return his;
}

for (const first of [true, false]) {
  test('uninstall judges as install does: a file the owner edited stays and is named, ' + (first ? 'after an install left it' : 'with no install before it'), { skip }, () => {
    fresh();
    const his = edited();
    if (first) {
      const i = mhw('install', '--yes');
      assert.equal(i.code, 0, i.out);
      for (const f of Object.keys(his)) assert.ok(lines(i.out, /^ *LEFT /).some((l) => l.includes(f)), 'install names ' + f + '\n' + i.out);
    }
    const r = mhw('uninstall', '--yes');
    assert.equal(r.code, 0, r.out);
    for (const [f, text] of Object.entries(his)) {
      assert.ok(fs.existsSync(f), 'kept: ' + f);
      assert.equal(read(f), text, f);
      assert.ok(lines(r.out, /^ *LEFT /).some((l) => l.includes(f)), 'uninstall names ' + f + '\n' + r.out);
    }
    assert.deepEqual(marked().sort(), Object.keys(his).sort(), 'every other file of mhw\'s went');
    assert.match(r.out, /Uninstall complete\./);
    assert.ok(!fs.existsSync(H('.claude/CLAUDE.md')));
    // What went has a copy, whichever command removed it.
    assert.ok(fs.existsSync(path.join(data, 'retired-harnesses', '1', '.kiro', 'steering', 'workstation-global-brief.md')));
  });
}

test('a config.toml the cleanup refuses is left whole by every step of uninstall, and named', { skip }, () => {
  fresh();
  // A server marked as turned off by mhw, with no record of what the line said.
  const toml = read(H('.codex/config.toml')) + '\n[mcp_servers.other]\ncommand = "x"\nenabled = false  # ' + MARKER + ' (mcp active set)\n';
  put(H('.codex/config.toml'), toml);
  const r = mhw('uninstall', '--yes');
  assert.ok(lines(r.out, /^ *LEFT /).some((l) => l.includes('config.toml: mhw has no record of what it replaced')), r.out);
  assert.equal(read(H('.codex/config.toml')), toml);
});

test('the MCP steps, uninstalling, leave both harnesses\' files to install and uninstall', { skip }, () => {
  fresh();
  const files = [H('.codex/config.toml'), H('.kiro/settings/mcp.json')];
  const was = files.map(read);
  for (const kind of ['--policy', '--active']) assert.equal(spawnSync(process.execPath, [path.join(ROOT, 'src', 'render', 'mcp.js'), kind, '--mode=uninstall'], { env: { PATH: '/usr/bin:/bin', HOME: home } }).status, 0);
  assert.deepEqual(files.map(read), was);
});

test('check and status name an admin file left for the owner in one line, and what he can do; the cleanup claims no more than it did', { skip }, () => {
  fresh();
  put(adminFiles.codex, read(adminFiles.codex) + '\n[mine]\nx = 1\n');
  const i = mhw('install', '--yes');
  assert.equal(i.code, 0, i.out);
  assert.match(i.out, /RETIRED Codex and Kiro are no longer supported: do not rely on mhw to protect either one\. .*a file mhw left, or a system-wide file still there, may still apply but is no longer updated/);
  const text = 'Codex and Kiro admin files: no longer supported, 1 file(s) left for you: ' + adminFiles.codex
    + ' (it holds more than mhw wrote); mhw does not remove what may be yours: delete the file, or take your own content out and ';
  for (const [verb, start] of [['check', 'NOTE    '], ['status', '  leftovers        ']]) {
    const said = lines(mhw(verb).out, /codex|kiro/i);
    assert.equal(said.length, 1, verb + '\n' + said.join('\n'));
    assert.ok(said[0].startsWith(start + text) && said[0].endsWith('mhw install removes the rest'), said[0]);
  }
  assert.equal(mhw('check').code, 0);
  // The second way out it offers works: without his content the file is mhw's again, and goes.
  put(adminFiles.codex, read(adminFiles.codex).replace('\n[mine]\nx = 1\n', ''));
  assert.equal(mhw('install', '--yes').code, 0);
  assert.ok(!fs.existsSync(adminFiles.codex));
  assert.equal(lines(mhw('status').out, /codex|kiro/i).length, 0);
});

test('uninstall keeps a copy of each admin file it removes', { skip }, () => {
  fresh();
  const was = read(adminFiles.codex);
  const r = mhw('uninstall', '--yes');
  assert.equal(r.code, 0, r.out);
  assert.ok(!fs.existsSync(adminFiles.codex));
  assert.equal(read(path.join(adminBase, 'retired-harnesses', '1', 'requirements.toml')), was);
});

test('admin layer: a comment, or a second rule for one capability, is not mhw\'s', { skip }, () => {
  fresh();
  const toml = read(adminFiles.codex).replace('[rules]', '# why I keep this\n[rules]');
  put(adminFiles.codex, toml);
  const doc = JSON.parse(read(adminFiles.kiro));
  doc.rules.push({ capability: 'shell', effect: 'deny', match: ['mine *'] });
  const json = JSON.stringify(doc);
  put(adminFiles.kiro, json);
  const r = mhw('install', '--yes');
  assert.equal(r.code, 0, r.out);
  assert.equal(read(adminFiles.codex), toml);
  assert.equal(read(adminFiles.kiro), json);
});

for (const [name, from, to] of [['a value', 'timeout = 30\n', 'timeout = 30 # my note\n'], ['a header', '[rules]\n', '[rules] # ask legal\n']]) {
  test('admin layer: a comment of the owner\'s after ' + name + ' keeps requirements.toml, in install and uninstall', { skip }, () => {
    fresh();
    const toml = read(adminFiles.codex).replace(from, to);
    assert.ok(toml.includes(to), 'control: the comment is in the file');
    put(adminFiles.codex, toml);
    for (const verb of ['install', 'uninstall']) {
      const r = mhw(verb, '--yes');
      assert.equal(r.code, 0, r.out);
      assert.ok(fs.existsSync(adminFiles.codex), verb);
      assert.equal(read(adminFiles.codex), toml, verb);
      assert.ok(lines(r.out, /^ *LEFT /).some((l) => l.includes(adminFiles.codex)), verb + ' names it\n' + r.out);
    }
  });
}

test('a key the owner added inside a server mhw wrote goes with it, and is named without its value', { skip }, () => {
  fresh();
  const toml = read(H('.codex/config.toml'));
  put(H('.codex/config.toml'), toml.replace('[mcp_servers.chrome-devtools]\n', '[mcp_servers.chrome-devtools]\nstartup_note = "synthetic"\n'));
  const mcp = JSON.parse(read(H('.kiro/settings/mcp.json')));
  mcp.mcpServers['chrome-devtools'].timeout = 98765;
  put(H('.kiro/settings/mcp.json'), JSON.stringify(mcp));
  const r = mhw('install', '--yes');
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /with chrome-devtools\.startup_note, which mhw did not write/);
  assert.match(r.out, /with chrome-devtools\.timeout, which mhw did not write/);
  assert.doesNotMatch(r.out, /synthetic|98765/);
});

/** A home the previous release installed with CODEX_HOME at dir, one of the owner's servers switched off there. @param {string} dir */
function withCodexHome(dir) {
  remove(station);
  for (const d of [admin, home, dir]) fs.mkdirSync(d, { recursive: true });
  assert.equal(run(/** @type {string} */ (old), ['install', '--yes', '--no-admin', '--method'], { CODEX_HOME: dir }).code, 0);
  const off = '\n[mcp_servers.own]\ncommand = "x"\nenabled = false  # ' + MARKER + ' (mcp active set)\n';
  fs.appendFileSync(path.join(dir, 'config.toml'), off);
  const file = path.join(data, 'mcp-managed.json');
  const doc = JSON.parse(read(file));
  doc.active = { ...doc.active, codex: { own: 'enabled = true # mine' } };
  put(file, JSON.stringify(doc));
}

test('a CODEX_HOME set at the old install and not now is found through the record, cleaned whole, and its switched-off server comes back', { skip }, () => {
  const dir = path.join(home, 'codex-home');
  withCodexHome(dir);
  assert.equal(mhw('check').code, 1);
  const r = mhw('install', '--yes', '--no-admin');
  assert.equal(r.code, 0, r.out);
  assert.deepEqual(Object.keys(snapshot(dir)).filter((f) => !f.includes('.pmhwc-')), [path.join(dir, 'config.toml')]);
  assert.equal(read(path.join(dir, 'config.toml')).trim(), '[mcp_servers.own]\ncommand = "x"\nenabled = true # mine');
  assert.equal(mhw('check').code, 0);
});

test('a recorded CODEX_HOME outside the home is named with what to run, and the records that say what is mhw\'s are kept', { skip }, () => {
  const dir = path.join(station, 'codex-home');
  withCodexHome(dir);
  const was = snapshot(dir);
  const r = mhw('install', '--yes', '--no-admin');
  assert.equal(r.code, 0, r.out);
  assert.deepEqual(snapshot(dir), was);
  assert.ok(lines(r.out, /^ *LEFT /).some((l) => l.includes('run install with CODEX_HOME=' + dir)), r.out);
  const kept = JSON.parse(read(path.join(data, 'mcp-managed.json')));
  assert.deepEqual([kept.policy.codex, kept.active.codex], [['chrome-devtools'], { own: 'enabled = true # mine' }]);
  assert.match(mhw('check').out, /^NOTE {4}Codex and Kiro, no longer supported: .*CODEX_HOME=/m);
  assert.equal(lines(r.out, /^ *LEFT /).length, 1, 'named once\n' + r.out);
  const u = mhw('uninstall', '--yes');
  assert.ok(lines(u.out, /^ *LEFT /).some((l) => l.includes('CODEX_HOME=' + dir)), u.out);
  assert.deepEqual(snapshot(dir), was);
  assert.deepEqual(JSON.parse(read(path.join(data, 'mcp-managed.json'))).active.codex, { own: 'enabled = true # mine' });
  const again = run(BIN, ['install', '--yes', '--no-admin'], { CODEX_HOME: dir });
  assert.equal(again.code, 0, again.out);
  assert.equal(read(path.join(dir, 'config.toml')).trim(), '[mcp_servers.own]\ncommand = "x"\nenabled = true # mine');
  assert.deepEqual(Object.keys(snapshot(dir)).filter((f) => !f.includes('.pmhwc-')), [path.join(dir, 'config.toml')]);
});

test('a record of Codex servers with no config.toml to go with it is kept, and named', { skip }, () => {
  const dir = path.join(station, 'codex-home');
  withCodexHome(dir);
  fs.rmSync(path.join(data, 'model-defaults.json'));
  const r = mhw('install', '--yes', '--no-admin');
  assert.equal(r.code, 0, r.out);
  assert.ok(lines(r.out, /^ *LEFT /).some((l) => l.includes('mcp-managed.json: it records MCP servers for a Codex directory mhw cannot find')), r.out);
  assert.ok(JSON.parse(read(path.join(data, 'mcp-managed.json'))).active.codex.own);
});

test('with no digest on record an edited rules file goes, is named, and its content is in the copy', { skip }, () => {
  fresh();
  const rules = H('.codex/rules/workstation-deny-floor.rules');
  const text = read(rules) + '# my own rule\n';
  put(rules, text);
  // Pruned: the journal is there, and no kept run names the file.
  for (const n of fs.readdirSync(journalDir(env))) {
    const f = path.join(journalDir(env), n);
    if (fs.statSync(f).isFile()) put(f, read(f).split('\n').filter((l) => !l.includes('workstation-deny-floor.rules')).join('\n'));
  }
  const r = mhw('install', '--yes');
  assert.equal(r.code, 0, r.out);
  assert.ok(!fs.existsSync(rules));
  const said = lines(r.out, /^ *RETIRED no record says what mhw wrote in 1 of them/);
  assert.ok(said.length === 1 && said[0].includes(rules), r.out);
  assert.equal(read(path.join(data, 'retired-harnesses', '1', '.codex', 'rules', 'workstation-deny-floor.rules')), text);
});

test('a mhw skill or agent copied under the owner\'s own name stays, and is named', { skip }, () => {
  fresh();
  const pairs = [['.agents/skills/scm/SKILL.md', '.agents/skills/my-scm/SKILL.md'], ['.kiro/skills/scm/SKILL.md', '.kiro/skills/my-scm/SKILL.md'],
    ['.codex/agents/developer.toml', '.codex/agents/my-developer.toml'], ['.kiro/agents/developer.json', '.kiro/agents/my-developer.json']];
  for (const [from, to] of pairs) put(H(to), read(H(from)));
  const r = mhw('install', '--yes');
  assert.equal(r.code, 0, r.out);
  for (const [from, to] of pairs) {
    assert.ok(!fs.existsSync(H(from)), from);
    assert.ok(fs.existsSync(H(to)), to);
    assert.ok(lines(r.out, /^ *LEFT /).some((l) => l.includes(H(to) + ': a copy of a mhw file under a name')), r.out);
  }
  assert.equal(mhw('uninstall', '--yes').code, 0);
  for (const [, to] of pairs) assert.ok(fs.existsSync(H(to)), 'after uninstall: ' + to);
});

// The in-place config.toml edit, on every OS.
const BLOCK = (/** @type {string} */ body) => '# >>> ' + MARKER + ' (policy mcp servers); generated\n' + body + '# <<< ' + MARKER + ' (policy mcp servers)\n';
const REC = { active: new Map(), managed: ['m'], pins: { keys: { model: 'pin' }, replaced: { model: 'his' } } };
test('codexConfig keeps the owner\'s comments, on a pinned line and inside the block', () => {
  const text = 'model   =  "pin" # why\r\n\n' + BLOCK('# above\n[mcp_servers.m] # on the header\ncommand = "c"\n# within\nargs = [ # list\n  "#not a comment",\n]\n');
  assert.equal(codexConfig(text, REC).text, 'model   =  "his" # why\r\n# above\n# on the header\n# within\n# list\n');
  assert.equal(codexConfig('model = "pin" # why\nx = 1', { ...REC, pins: { keys: { model: 'pin' } } }).text, '# why\nx = 1');
});
test('codexConfig edits the real pin, never a line of a multi-line string that looks like it', () => {
  for (const q of ['"""', "'''"]) {
    const note = 'note = ' + q + '\nmodel = "pin"\n[mcp_servers.m]\n' + q + '\n';
    assert.equal(codexConfig(note + 'model = "pin"\n', REC).text, note + 'model = "his"\n');
    assert.equal(codexConfig(note + 'model = "other"\n', REC).text, note + 'model = "other"\n');
  }
});
test('codexConfig refuses what it cannot take out exactly', () => {
  const split = 'mcp_servers.m.command = "c"\n';
  assert.throws(() => codexConfig('model = """\npin"""\n', REC), /would change another value/);
  assert.throws(() => codexConfig(BLOCK('[mcp_servers.m]\ncommand = "c"\n') + 'stray = 1\n', REC), /would change another value/);
  assert.throws(() => codexConfig(BLOCK('').replace(/# <<<.*\n/, ''), REC), /markers are damaged/);
  assert.throws(() => codexConfig('[mcp_servers.o]\nenabled = false  # ' + MARKER + ' (mcp active set)\n', REC), /no record of what it replaced/);
  assert.equal(codexConfig(split, REC).text, split, 'outside the block nothing is mhw\'s');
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

// ------------------------------------------------------------------------------------------------ a project's own files
// The previous release rendered a project's agents and skills into its .codex, .agents and .kiro too.
const project = path.join(home, 'work', 'proj');
const P = (/** @type {string} */ rel) => path.join(project, rel);
/** Each kind of file, by the agent or skill it renders: `same` stays as mhw wrote it, `edited` gets a line of the owner's. */
const KINDS = {
  'Codex agent': (/** @type {string} */ n) => '.codex/agents/' + n + '-a.toml',
  'shared skill': (/** @type {string} */ n) => '.agents/skills/' + n + '-s/SKILL.md',
  'Kiro agent': (/** @type {string} */ n) => '.kiro/agents/' + n + '-a.json',
  'Kiro skill': (/** @type {string} */ n) => '.kiro/skills/' + n + '-s/SKILL.md',
};
const edit = (/** @type {string} */ f) => put(f, f.endsWith('.json') ? read(f).replace(/^\{/, '{\n  "mine": true,') : read(f) + '\n# mine\n');
const files = (/** @type {string} */ n) => Object.values(KINDS).map((k) => P(k(n)));
const inProject = (/** @type {string[]} */ ...more) => mhw('install', '--yes', '--no-admin', '--project=' + project, ...more);
/** The copies of the newest backup directory, by the path below the home. */
const copyOf = (/** @type {string} */ f) => path.join(data, 'retired-harnesses', /** @type {string} */ (backups().at(-1)), path.relative(home, f));

/** Whether one NOTE names exactly these files as Claude Code's through a link, and nothing says one was kept or copied. @param {string} out @param {string[]} want */
function namedAsLinked(out, want) {
  const said = lines(out, /^ *NOTE {4}A link puts these files in Claude Code's directories/);
  const about = lines(out, /^ *(LEFT|RETIRED) /).filter((l) => want.some((f) => l.includes(f)));
  return said.length === 1 && about.length === 0 && [...said[0].split('without a copy: ')[1].split(', ')].sort().join() === [...want].sort().join();
}

/** The home and a project, both as the previous release left them. */
function freshProject() {
  fresh();
  for (const n of ['same', 'edited']) {
    put(P('.mhw/method/agents/' + n + '-a.md'), '---\nname: ' + n + '-a\ndescription: A project agent for the test.\ntools: Read\nskills:\n  - ' + n + '-s\n---\nAgent body.\n');
    put(P('.mhw/method/skills/' + n + '-s/SKILL.md'), '---\nname: ' + n + '-s\ndescription: A project skill for the test. Use when the test asks.\n---\nSkill body.\n');
  }
  put(P('.kiro/agents/own.json'), '{"name":"own"}\n');
  put(P('.codex/config.toml'), 'model = "his"\n');
  const r = run(/** @type {string} */ (old), ['install', '--yes', '--method', '--project=' + project]);
  assert.equal(r.code, 0, r.out);
  for (const f of [...files('same'), ...files('edited')]) assert.ok(read(f).includes(MARKER), f);
  // This release refuses a skill that does not declare user-invocable, and the previous one refuses a skill that
  // does, so a project adds the line in the same change as the upgrade.
  const refused = mhw('install-user', '--check', '--managed-root=' + admin, '--project=' + project);
  assert.notEqual(refused.code, 0, refused.out);
  assert.match(refused.out, /REFUSE {2}the working method: \.mhw\/method\/skills\/edited-s\/SKILL\.md: missing user-invocable/);
  for (const n of ['same', 'edited']) {
    const f = P('.mhw/method/skills/' + n + '-s/SKILL.md');
    put(f, read(f).replace('\n---\nSkill body', '\nuser-invocable: false\n---\nSkill body'));
  }
}

test('a project: each file the previous release rendered for Codex and Kiro is copied outside it, removed and named; an edited one stays and is named', { skip }, () => {
  freshProject();
  files('edited').forEach(edit);
  const was = snapshot(project);
  const before = Object.fromEntries(files('same').map((f) => [f, read(f)]));
  const c = mhw('install-user', '--check', '--managed-root=' + admin, '--project=' + project);
  assert.equal(c.code, 1, c.out);
  assert.match(c.out, /^STALE {3}Codex and Kiro project files: 4 file\(s\) .*; 4 file\(s\) left for you: /m);
  const d = mhw('install-user', '--dry-run', '--managed-root=' + admin, '--project=' + project);
  for (const f of files('same')) assert.ok(d.out.includes('WOULD REMOVE ' + f + ' '), d.out);
  assert.deepEqual(snapshot(project), was, 'check and dry-run write nothing');

  const r = inProject();
  assert.equal(r.code, 0, r.out);
  for (const [kind, at] of Object.entries(KINDS)) {
    const same = P(at('same'));
    assert.ok(!fs.existsSync(same), kind + ' stays\n' + r.out);
    assert.equal(read(copyOf(same)), before[same], kind + ': the copy');
    assert.equal(fs.statSync(copyOf(same)).mode & 0o777, 0o600, kind);
    assert.ok(lines(r.out, /^ *RETIRED /).some((l) => l.endsWith(same + ': removed from the project')), kind + ' is not named\n' + r.out);
    const mine = P(at('edited'));
    assert.equal(snapshot(project)[mine], was[mine], kind + ': the edited one changed\n' + r.out);
    assert.ok(lines(r.out, /^ *LEFT /).some((l) => l.includes(mine + ': changed since mhw wrote it')), kind + ' is not named\n' + r.out);
  }
  // Nothing new lands in the project, and Claude Code's copies and the owner's own files stay.
  const now = snapshot(project);
  assert.deepEqual(Object.keys(now).sort(), Object.keys(was).filter((f) => !files('same').includes(f)).sort());
  for (const f of ['.claude/skills/same-s/SKILL.md', '.claude/agents/same-a.md']) assert.ok(read(P(f)).includes(MARKER), f);
  for (const f of ['.kiro/agents/own.json', '.codex/config.toml']) assert.equal(now[P(f)], was[P(f)], f);
  assert.ok(!fs.existsSync(P('.agents/skills/same-s')), 'an emptied directory goes');
  // The journal has the copy and the removal of each, like the user layer's.
  const journal = fs.readdirSync(journalDir(env)).sort().map((f) => read(path.join(journalDir(env), f))).at(-1) || '';
  for (const f of files('same')) {
    const entries = journal.split('\n').filter(Boolean).map((l) => JSON.parse(l));
    assert.ok(entries.some((e) => JSON.stringify(e).includes('"remove"') && JSON.stringify(e).includes(JSON.stringify(f))), 'removal of ' + f);
    assert.ok(entries.some((e) => JSON.stringify(e).includes('"backup"') && JSON.stringify(e).includes(JSON.stringify(copyOf(f)))), 'copy of ' + f);
  }
  // A second run changes nothing, in the project or in the copies, and still names what is left.
  const copies = backups();
  const again = inProject();
  assert.equal(again.code, 0, again.out);
  assert.deepEqual(snapshot(project), now);
  assert.deepEqual(backups(), copies);
  assert.doesNotMatch(again.out, /RETIRED /);
  for (const f of files('edited')) assert.ok(again.out.includes(f), again.out);
});

test('a project: a linked, unparsable or renamed file stays and is named, and so does a skill Claude Code reads through a link', { skip }, () => {
  freshProject();
  const [codexAgent, skill, kiroAgent] = files('same');
  fs.renameSync(codexAgent, P('kept.toml'));
  fs.symlinkSync(P('kept.toml'), codexAgent);
  put(kiroAgent, read(kiroAgent).replace(/\}\s*$/, ''));
  put(P('.kiro/skills/renamed/SKILL.md'), read(P(KINDS['Kiro skill']('same'))));
  fs.rmSync(P('.claude/skills/same-s'), { recursive: true });
  fs.symlinkSync('../../.agents/skills/same-s', P('.claude/skills/same-s'));
  const r = inProject();
  assert.equal(r.code, 0, r.out);
  for (const [f, why] of [[codexAgent, 'a symbolic link'], [kiroAgent, 'mhw cannot parse it'], [P('.kiro/skills/renamed/SKILL.md'), 'a copy of a mhw file under a name']]) {
    assert.ok(fs.lstatSync(f), f);
    assert.ok(lines(r.out, /^ *LEFT /).some((l) => l.includes(f + ': ' + why)), f + '\n' + r.out);
  }
  assert.ok(namedAsLinked(r.out, [skill]), r.out);
  assert.ok(read(P('.claude/skills/same-s/SKILL.md')).includes(MARKER));
  assert.ok(!fs.existsSync(P(KINDS['Kiro skill']('same'))), 'control: an ordinary one goes');
});

test('a project: with no record of what mhw wrote, the file goes with a copy and its line says an edit cannot be told; by another path the record is found', { skip }, () => {
  freshProject();
  const [edited] = files('edited');
  edit(edited);
  const link = path.join(home, 'by-link');
  fs.symlinkSync(project, link);
  assert.ok(planRetire(env, link).project.left.some((l) => l.file.endsWith('/' + KINDS['Codex agent']('edited'))), 'the edit is seen by another path');
  fs.rmSync(journalDir(env), { recursive: true });
  const text = read(edited);
  const r = inProject();
  assert.equal(r.code, 0, r.out);
  assert.equal(read(copyOf(edited)), text);
  assert.ok(lines(r.out, /^ *RETIRED /).some((l) => l.includes(edited + ': removed from the project; no record says what mhw wrote there')), r.out);
});

test('a project the method step refuses is not cleaned either', { skip }, () => {
  freshProject();
  assert.equal(planRetire(env, project).project.own.length, 8, 'control');
  for (const dir of [home, path.join(home, '..'), path.join(home, 'absent')]) assert.equal(planRetire(env, dir).project.own.length, 0, dir);
  fs.renameSync(P('.kiro'), path.join(home, 'elsewhere'));
  fs.symlinkSync(path.join(home, 'elsewhere'), P('.kiro'));
  assert.equal(planRetire(env, project).project.own.length, 0, 'a carrier that leaves the project');
});

test('a skill Claude Code reads through a link of another name stays and is named, in the user files and in a project', { skip }, () => {
  freshProject();
  const user = H('.agents/skills/scm/SKILL.md');
  const inProj = P(KINDS['shared skill']('same'));
  const kiro = P(KINDS['Kiro skill']('same'));
  const text = Object.fromEntries([user, inProj, kiro].map((f) => [f, read(f)]));
  fs.symlinkSync('../../.agents/skills/scm', H('.claude/skills/my-scm'));
  fs.symlinkSync('../../.agents/skills/same-s', P('.claude/skills/my-name'));
  // A link to the file alone, in a skill directory of his own.
  fs.mkdirSync(P('.claude/skills/his'));
  fs.symlinkSync('../../../.kiro/skills/same-s/SKILL.md', P('.claude/skills/his/SKILL.md'));
  for (const turn of ['first', 'second']) {
    const r = inProject('--verbose');
    assert.equal(r.code, 0, r.out);
    for (const [f, link] of [[user, H('.claude/skills/my-scm/SKILL.md')], [inProj, P('.claude/skills/my-name/SKILL.md')], [kiro, P('.claude/skills/his/SKILL.md')]]) {
      assert.ok(fs.existsSync(link), turn + ' run: ' + link + ' is broken\n' + r.out);
      assert.equal(read(link), text[f], link);
    }
    assert.ok(namedAsLinked(r.out, [user, inProj, kiro]), r.out);
  }
  const u = mhw('uninstall', '--yes');
  assert.equal(u.code, 0, u.out);
  assert.equal(read(H('.claude/skills/my-scm/SKILL.md')), text[user], 'uninstall keeps it too');
  assert.ok(!fs.existsSync(H('.agents/skills/ci/SKILL.md')) && !fs.existsSync(P(KINDS['Codex agent']('same'))), 'control: the others go');
});

// The four ways a link can make a file Claude Code's. Each case runs in the user files; the text the owner added is in
// every linked file, so an edit is shown to be neither copied nor a reason to stop.
const LINKS = {
  'a skill, under its own name': { at: '.claude/skills/shell', to: '../../.agents/skills/shell', file: '.agents/skills/shell/SKILL.md', seen: '.claude/skills/shell/SKILL.md', updated: true, stays: true },
  'a skill, under another name': { at: '.claude/skills/my-scm', to: '../../.agents/skills/scm', file: '.agents/skills/scm/SKILL.md', seen: '.claude/skills/my-scm/SKILL.md', updated: false, stays: true },
  'the whole skills directory': { at: '.claude/skills', to: '../.agents/skills', file: '.agents/skills/shell/SKILL.md', seen: '.claude/skills/shell/SKILL.md', updated: true, stays: false },
  'the whole agents directory': { at: '.claude/agents', to: '../.kiro/agents', file: '.kiro/agents/developer.json', seen: '.claude/agents/software-engineer.md', updated: true, stays: false },
};
for (const [name, link] of Object.entries(LINKS)) {
  test('Claude Code reaches files through a link (' + name + '): the cleanup only names them, and the method step treats them as its own', { skip }, () => {
    fresh();
    fs.rmSync(H(link.at), { recursive: true, force: true });
    fs.symlinkSync(link.to, H(link.at));
    const agents = link.at.endsWith('agents');
    // Everything mhw wrote that the link reaches: the one skill, or the whole directory.
    const reached = () => Object.keys(snapshot(H(link.stays ? path.dirname(link.file) : link.file.split('/').slice(0, 2).join('/')))).filter((f) => read(f).includes(MARKER));
    const under = reached();
    assert.ok(under.includes(H(link.file)), 'control');
    edit(H(link.file));
    const his = read(H(link.file));
    const i = mhw('install', '--yes', '--no-admin');
    assert.equal(i.code, 0, i.out);
    assert.ok(namedAsLinked(i.out, under), i.out);
    assert.ok(!Object.keys(snapshot(path.join(data, 'retired-harnesses'))).some((f) => under.some((u) => f.endsWith(path.relative(home, u)))), 'no copy of a linked file');
    assert.ok(read(H(link.seen)).includes(MARKER), 'Claude Code still reads it');
    assert.equal(read(H(link.file)) === his, agents || !link.updated, 'only a skill mhw ships is updated through the link');
    // One mhw no longer ships goes with Claude Code's own files, unless its own directory is the link.
    const gone = H(agents ? '.claude/agents/old-one.md' : '.claude/skills/old-one/SKILL.md');
    if (!link.stays) {
      put(gone, read(H(link.seen)));
      // An agent's former name goes on mhw's own marker, and one of the owner's with that name stays.
      const former = H('.claude/agents/developer.md');
      if (agents) put(former, read(H(link.seen)));
      const again = mhw('install', '--yes', '--no-admin');
      assert.equal(again.code, 0, again.out);
      assert.ok(!fs.existsSync(gone), again.out);
      if (agents) {
        assert.ok(!fs.existsSync(former), again.out);
        put(former, '---\nname: developer\n---\nmine\n');
        const third = mhw('install', '--yes', '--no-admin');
        assert.equal(third.code, 0, third.out);
        assert.match(read(former), /^mine$/m);
        assert.ok(fs.existsSync(H(link.file)), 'the Kiro agent beside it stays');
        fs.rmSync(former);
      }
    }

    // Read again for skills: install wrote the ones this release adds or renames through the link too.
    const left = agents ? under.filter((f) => fs.existsSync(f)) : reached();
    if (!agents) edit(H(link.file));
    const u = mhw('uninstall', '--yes');
    assert.equal(u.code, 0, u.out);
    assert.ok(namedAsLinked(u.out, left), u.out);
    assert.equal(fs.existsSync(H(link.seen)), link.stays, u.out);
    if (agents) assert.ok(fs.existsSync(H(link.file)), 'the cleanup leaves the Kiro agent');
    else assert.deepEqual(fs.readdirSync(H('.agents/skills')).filter((n) => fs.existsSync(H('.agents/skills/' + n + '/SKILL.md'))).sort(), link.stays ? ['mine', path.basename(path.dirname(link.file))] : ['mine']);
    assert.ok(!backups().some((n) => fs.existsSync(path.join(data, 'retired-harnesses', n, link.file))), 'no copy');
  });
}

test('a project whose .claude/skills is a link to its .agents/skills: the cleanup only names the skills, and an edited one is rendered again', { skip }, () => {
  freshProject();
  fs.rmSync(P('.claude/skills'), { recursive: true });
  fs.symlinkSync('../.agents/skills', P('.claude/skills'));
  const [same, edited] = ['same', 'edited'].map((n) => P(KINDS['shared skill'](n)));
  edit(edited);
  const r = inProject();
  assert.equal(r.code, 0, r.out);
  assert.ok(namedAsLinked(r.out, [same, edited]), r.out);
  assert.doesNotMatch(read(edited), /# mine/);
  assert.ok(!fs.existsSync(copyOf(edited)) && fs.existsSync(copyOf(P(KINDS['Kiro skill']('same')))), 'control: an ordinary one is copied');
});

test('a project whose .kiro is a link to its .agents: each file is removed once; a link to a removed file is named as that', { skip }, () => {
  freshProject();
  fs.rmSync(P('.kiro'), { recursive: true });
  fs.symlinkSync('.agents', P('.kiro'));
  const r = inProject();
  assert.equal(r.code, 0, r.out);
  assert.doesNotMatch(r.out, /changed while mhw was running/);
  assert.ok(!fs.existsSync(P(KINDS['shared skill']('same'))));
  freshProject();
  fs.rmSync(P('.agents/skills'), { recursive: true });
  fs.symlinkSync('../.kiro/skills', P('.agents/skills'));
  const plan = planRetire(env, project).project;
  assert.deepEqual(plan.left.map((l) => l.why).sort(), ['edited', 'same'].map((n) => 'a symbolic link to ' + P(KINDS['Kiro skill'](n)) + ', which mhw removes'));
});
