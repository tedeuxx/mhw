// No test reaches the machine it runs on: every test file loads test/helpers/isolate.js, and that module does what
// it says. The faults below are planted in a child process and aim at a stand-in for phw or at a path that cannot be
// written, so a guard that broke would fail here and still change nothing.
import { WHERE, PROGRAMS, mustNotStart } from './helpers/isolate.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const TEST = path.dirname(fileURLToPath(import.meta.url));
const ISOLATE = path.join(TEST, 'helpers', 'isolate.js');

/** The files a module imports or re-exports by a relative path, before it runs. @param {string} text @param {string} dir */
const imports = (text, dir) => [...text.matchAll(/^(?:(?:import|export)\s[^;'"]*?\sfrom\s*|import\s*)['"](\.[^'"]+)['"]/gm)].map((m) => path.resolve(dir, m[1]));

/** Does this file load isolate.js, by itself or through what it imports? @param {string} text @param {string} dir */
function isolated(text, dir) {
  const seen = new Set();
  const next = imports(text, dir);
  for (let f = next.pop(); f; f = next.pop()) {
    if (f === ISOLATE) return true;
    if (seen.has(f) || !f.startsWith(TEST + path.sep) || !fs.existsSync(f)) continue;
    seen.add(f);
    next.push(...imports(fs.readFileSync(f, 'utf8'), path.dirname(f)));
  }
  return false;
}

test('every test file loads the isolation, so one run alone has it too', () => {
  const files = fs.readdirSync(TEST, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.test.js')).map((f) => path.join(TEST, f));
  assert.ok(files.length > 100, 'the scope is dead');
  const without = files.filter((f) => !isolated(fs.readFileSync(f, 'utf8'), path.dirname(f))).map((f) => path.relative(TEST, f));
  assert.deepEqual(without, [], "these files run on the real machine: add `import './helpers/isolate.js';` (the path from the file) as the first import");
  const { scripts } = JSON.parse(fs.readFileSync(path.join(TEST, '..', 'package.json'), 'utf8'));
  assert.ok(scripts.test.startsWith('node --import ./test/helpers/isolate.js --test '), 'npm test loads it before any file');
});

test('a file that spawns phw and does not load it is found', () => {
  const planted = "import { spawnSync } from 'node:child_process';\nspawnSync(process.execPath, ['bin/phw.js', 'install', '--yes']);\n";
  assert.equal(isolated(planted, TEST), false);
  assert.equal(isolated("// import './helpers/isolate.js';\n" + planted, TEST), false, 'a comment is not an import');
  assert.equal(isolated("import './helpers/isolate.js';\n" + planted, TEST), true);
  assert.equal(isolated("import { which } from './helpers/home.js';\n" + planted, TEST), true, 'through a helper');
  assert.equal(isolated("import {\n  which,\n} from './helpers/home.js';\n" + planted, TEST), true, 'an import over several lines');
});

test('the suite does not start as root on a machine with the admin layer', () => {
  assert.match(mustNotStart(0, true), /^refused to start: .*node test\/as-nobody\.js/);
  // A runner or a container without phw, and any other user, start.
  for (const [uid, installed] of /** @type {[number | undefined, boolean][]} */ ([[0, false], [1000, true], [65534, true], [undefined, false]])) assert.equal(mustNotStart(uid, installed), '');
});

/** Read by the code, and they choose neither a place nor a program. PATH, HOME, USERPROFILE and the admin root have rules of their own. */
const OTHER = ['PATH', 'Path', 'HOME', 'USERPROFILE', 'WORKSTATION_MANAGED_ROOT', 'PATHEXT', 'SHELL', 'USER', 'COMPUTERNAME', 'SystemRoot', 'SYSTEMROOT', 'TMPDIR', 'TEMP', 'TMP', 'COLUMNS', 'NO_COLOR',
  'NODE_DEBUG', 'NODE_OPTIONS', 'container', 'CONTAINER_RUNTIME', 'ANTHROPIC_BASE_URL', 'CLAUDE_CODE_REMOTE', 'CLAUDE_CODE_PROJECTS_SESSION', 'CLAUDECODE', 'CLAUDE_CODE_ENTRYPOINT', 'CODEX_SANDBOX', 'CODEX_SANDBOX_NETWORK_DISABLED', 'PHW_INPUT_', 'PHW_BLOCK_TERMS', 'MHW_BLOCK_TERMS', 'PHW_HOOK_TEST', 'PHW_HOOK_DEADLINE_MS', 'PHW_ROLLBACK_DECLINED',
  'WORKSTATION_PREREQUISITES', 'WORKSTATION_GITHUB_URL', 'WORKSTATION_SONAR_URL', 'WORKSTATION_TFC_URL', 'WORKSTATION_LAUNCHER_PLATFORM'];

/** The environment variables that a source names: env.NAME, env['NAME'], and a quoted NAME that looks like a place. @param {string} text */
const variables = (text) => {
  const code = text.replace(/^\s*(?:\/\/|\*|\/\*).*$/gm, '');
  return [...code.matchAll(/\b(?:env|e|environ|\w*Env)\??\.([A-Z][A-Za-z0-9_]+|npm_\w+|container)\b/g), ...code.matchAll(/\benv\??\.?\[\s*['"](\w+)['"]/g),
    ...code.matchAll(/['"]((?:XDG|CLAUDE|CODEX|KIRO|WORKSTATION|PHW)_[A-Z0-9_]+|npm_config_\w+|[A-Z][A-Z0-9_]*_(?:HOME|DIR|ROOT|PREFIX|PATH|FILE))['"]/g)].map((m) => m[1]);
};

test('every environment variable that the code reads is known here, so a new one that moves a write is cleared', () => {
  const root = path.join(TEST, '..');
  const files = ['src', 'bin'].flatMap((d) => fs.readdirSync(path.join(root, d), { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.js')).map((f) => path.join(root, d, f)));
  const known = new Set([...WHERE, ...PROGRAMS, ...OTHER]);
  const read = new Set(files.flatMap((f) => variables(fs.readFileSync(f, 'utf8'))));
  for (const n of ['XDG_DATA_HOME', 'XDG_STATE_HOME', 'XDG_CONFIG_HOME', 'CODEX_HOME', 'APPDATA', 'npm_config_global_prefix', 'WORKSTATION_OVERLAY', 'PHW_JOURNAL', 'PHW_NODE']) assert.ok(read.has(n), 'the scan is dead: ' + n);
  assert.deepEqual([...read].filter((n) => !known.has(n)).sort(), [], 'does it choose where phw writes, or what it runs? Then WHERE or PROGRAMS in test/helpers/isolate.js; else OTHER here');
  assert.deepEqual(variables("ctx.env.NEW_PLACE; env['OTHER_PLACE']; const K = 'XDG_NEW_HOME'; // env.IN_A_COMMENT").sort(), ['IN_A_COMMENT', 'NEW_PLACE', 'OTHER_PLACE', 'XDG_NEW_HOME']);
});

/** What a test file may not write: a command as text for a shell, or sudo. @param {string} text */
const shells = (text) => [
  ...text.matchAll(/^import\s*\{[^}]*\bexec(?:Sync)?\b[^}]*\}\s*from\s*['"](?:node:)?child_process['"]/gm),
  ...text.matchAll(/\b(?:cp|childProcess|child_process)\.exec(?:Sync)?\(/g),
  ...text.matchAll(/\bshell:\s*true\b/g),
  ...text.matchAll(/\b(?:spawn|execFile)(?:Sync)?\(\s*['"](?:[^'"]*\/)?sudo['"]/g),
  ...text.matchAll(/['"\w)]\s*,\s*\[(?:\s*['"][^'"]*['"]\s*,)*?\s*['"]-[a-z]*c['"]\s*,\s*(['"`])(?:(?!\1).)*(?:\bsudo\b|\bphw\b|\binstall(?:-admin|-user)?\b)/g),
].map((m) => m[0]);

test('no test gives a shell a command as text that names phw, sudo or an install', () => {
  const own = fileURLToPath(import.meta.url); // it plants them, in strings
  const files = fs.readdirSync(TEST, { recursive: true, encoding: 'utf8' }).filter((f) => /\.m?js$/.test(f)).map((f) => path.join(TEST, f)).filter((f) => f !== own);
  assert.deepEqual(files.flatMap((f) => shells(fs.readFileSync(f, 'utf8').replace(/^\s*\/\/.*$/gm, '')).map((what) => path.relative(TEST, f) + ': ' + what)), [], 'use spawnSync(process.execPath, [phw, …]) with arguments');
  for (const t of ["import { exec } from 'node:child_process';", "import { spawn, execSync } from 'child_process';", "cp.execSync('x');", "spawnSync('phw install', { shell: true });", "spawnSync('sudo', ['-k']);",
    "spawnSync('/usr/bin/sudo', []);", "spawnSync('/bin/sh', ['-c', 'phw install --yes']);", "spawnSync('bash', ['-e', '-lc', `npm install -g x`]);", 'spawnSync(SH, ["-c", "sudo true"]);']) assert.equal(shells(t).length, 1, t);
  for (const t of ["spawnSync('/bin/sh', ['-c', 'exit 3']);", 'const m = /x/.exec(t);', "spawnSync(process.execPath, [phw, 'install', '--yes']);", "import { execFileSync } from 'node:child_process';"]) assert.deepEqual(shells(t), [], t);
});

/** Run code after the isolation, in a process whose HOME is the account's and which has no admin root. @param {string} code @param {string} [extra] what the caller's environment holds, set before it */
function planted(code, extra = '') {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'phw-planted-'));
  try {
    const phw = path.join(dir, 'phw.js');
    fs.writeFileSync(phw, "console.log(JSON.stringify([process.env.HOME, process.env.WORKSTATION_MANAGED_ROOT, 'ran']));\n");
    const file = path.join(dir, 'planted.mjs');
    fs.writeFileSync(file, 'import ' + JSON.stringify(pathToFileURL(ISOLATE).href) + ";\nimport cp, { spawnSync, execFileSync, execSync, fork } from 'node:child_process';\nimport fs from 'node:fs';\nimport os from 'node:os';\n"
      + 'const phw = ' + JSON.stringify(phw) + ';\nconst real = os.userInfo().homedir;\nconst node = process.execPath;\nconst show = (r) => process.stdout.write(String(r.stdout ?? r));\n' + code);
    // The child sets its own HOME, to the account's, because this process may not hand that one on.
    const start = 'process.env.HOME = os.userInfo().homedir; delete process.env.WORKSTATION_MANAGED_ROOT; ' + extra + ' await import(' + JSON.stringify(pathToFileURL(file).href) + ');';
    return spawnSync(process.execPath, ['--input-type=module', '-e', "import os from 'node:os'; " + start], { encoding: 'utf8', env: { PATH: process.env.PATH, TMPDIR: os.tmpdir(), TEMP: os.tmpdir(), SystemRoot: process.env.SystemRoot } });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test('a child that names no HOME or admin root gets throwaway ones, whatever call starts it', () => {
  const runs = ['show(spawnSync(node, [phw]));', 'show(spawnSync(node, [phw], { env: {} }));', "show(spawnSync(node, [phw], { env: { PATH: '/bin' } }));", 'show(execFileSync(node, [phw]));',
    "show(execSync(JSON.stringify(node) + ' ' + JSON.stringify(phw)));", "show(spawnSync('/bin/sh', ['-c', JSON.stringify(node) + ' ' + JSON.stringify(phw)]));", 'show(cp.spawnSync(node, [phw], undefined));', 'cp.execFile(node, [phw], (e, out) => show(out));', 'fork(phw);', "cp.spawn(node, [phw], { stdio: 'inherit' });"];
  for (const code of runs) {
    const r = planted(code);
    assert.equal(r.status, 0, code + '\n' + r.stderr);
    const [home, admin, ran] = JSON.parse(r.stdout);
    assert.equal(ran, 'ran');
    for (const dir of [home, admin]) assert.match(dir, /phw-isolated-/, code);
    assert.ok(!fs.existsSync(home), 'removed at exit');
  }
});

test('a test may leave the npm prefix out of a child by name, and nothing else', () => {
  const r = planted("show(spawnSync(node, ['-e', 'console.log(JSON.stringify([process.env.npm_config_prefix, process.env.HOME, process.env.WORKSTATION_MANAGED_ROOT]))'], "
    + '{ env: { npm_config_prefix: undefined, HOME: undefined, WORKSTATION_MANAGED_ROOT: undefined } }));');
  const [prefix, home, admin] = JSON.parse(r.stdout);
  assert.equal(prefix, null);
  for (const dir of [home, admin]) assert.match(dir, /phw-isolated-/);
});

test('a variable that the caller exported does not move a write out of the throwaway directories', () => {
  const names = [...WHERE, ...PROGRAMS];
  const set = names.map((n) => 'process.env[' + JSON.stringify(n) + "] = os.userInfo().homedir + '/moved';").join(' ');
  const said = 'const got = (e) => JSON.stringify(' + JSON.stringify(names) + ".filter((n) => (e[n] ?? '').includes('moved')));\n";
  const r = planted(said + "process.stdout.write(got(process.env) + '\\n'); show(spawnSync(node, ['-e', " + JSON.stringify("process.stdout.write(JSON.stringify(Object.entries(process.env).filter(([, v]) => v.includes('moved'))) + ' ' + process.env.npm_config_prefix)") + ']));', set);
  assert.equal(r.status, 0, r.stderr);
  const [here, child] = r.stdout.split('\n');
  assert.equal(here, '[]');
  assert.match(child, /^\[\] .*phw-isolated-/);
  const kept = planted("process.stdout.write(String(process.env.XDG_DATA_HOME === os.tmpdir() + '/kept'));", "process.env.XDG_DATA_HOME = os.tmpdir() + '/kept';");
  assert.equal(kept.stdout, 'true', 'a throwaway one stays');
});

test('what a test aims at the real machine is refused, and nothing runs', () => {
  const refused = [
    'show(spawnSync(node, [phw], { env: { HOME: real } }));',
    "show(spawnSync(node, [phw], { env: { WORKSTATION_MANAGED_ROOT: '' } }));",
    "show(spawnSync(node, [phw], { env: { WORKSTATION_MANAGED_ROOT: '/' } }));",
    // Only root gets that far: phw refuses these two to everyone else, and admin-golden.test.js runs them to see it.
    ...['[phw, \'install-admin\', \'--remove\']', '[phw, \'install-admin\', \'--apply=x\', \'--root=\']', '[\'/absent/install-admin.js\', \'--remove\']']
      .map((args) => 'process.getuid = () => 0; show(spawnSync(node, ' + args + '));'),
    "show(spawnSync('/absent/sudo', ['-k']));",
    ...["'sudo -k'", "'/absent/sudo -k'", "'true; sudo -k'", "node + ' ' + phw + ' install --yes'", "node + ' ' + phw + ' uninstall'", "node + ' ' + phw + ' install-admin --remove'"]
      .flatMap((text) => ['show(execSync(' + text + '));', 'cp.exec(' + text + ', (e, out) => show(out));', 'show(spawnSync(' + text + ', { shell: true }));', "show(spawnSync('/bin/sh', ['-ec', " + text + ']));']),
    "show(spawnSync(node, [phw], { env: { XDG_DATA_HOME: real + '/x' } }));",
    "fs.writeFileSync('/etc/claude-code/absent/x', '');",
    "await fs.promises.writeFile('/etc/claude-code/absent/x', '');",
    "fs.openSync('/etc/claude-code/absent/x', 'w');",
    "fs.writeFileSync(real + '/.claude/absent-dir/x', '');",
  ];
  for (const code of refused) {
    const r = planted(code);
    assert.notEqual(r.status, 0, code);
    assert.match(r.stderr, /isolate\.js: refused, a test must not touch this machine: /, code);
    assert.equal(r.stdout, '', code);
  }
  const kept = planted("show(spawnSync(node, [phw, 'install-admin', '--remove', '--root=' + process.env.WORKSTATION_MANAGED_ROOT])); fs.writeFileSync(os.tmpdir() + '/phw-planted-ok', ''); fs.rmSync(os.tmpdir() + '/phw-planted-ok');");
  assert.equal(kept.status, 0, kept.stderr);
});
