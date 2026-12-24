// No test reaches the machine it runs on: every test file loads test/helpers/isolate.js, and that module does what
// it says. The faults below are planted in a child process and aim at a stand-in for mhw or at a path that cannot be
// written, so a guard that broke would fail here and still change nothing.
import './helpers/isolate.js';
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

test('a file that spawns mhw and does not load it is found', () => {
  const planted = "import { spawnSync } from 'node:child_process';\nspawnSync(process.execPath, ['bin/mhw.js', 'install', '--yes']);\n";
  assert.equal(isolated(planted, TEST), false);
  assert.equal(isolated("// import './helpers/isolate.js';\n" + planted, TEST), false, 'a comment is not an import');
  assert.equal(isolated("import './helpers/isolate.js';\n" + planted, TEST), true);
  assert.equal(isolated("import { which } from './helpers/home.js';\n" + planted, TEST), true, 'through a helper');
  assert.equal(isolated("import {\n  which,\n} from './helpers/home.js';\n" + planted, TEST), true, 'an import over several lines');
});

/** Run code after the isolation, in a process whose HOME is the account's and which has no admin root. @param {string} code */
function planted(code) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mhw-planted-'));
  try {
    const mhw = path.join(dir, 'mhw.js');
    fs.writeFileSync(mhw, "console.log(JSON.stringify([process.env.HOME, process.env.WORKSTATION_MANAGED_ROOT, 'ran']));\n");
    const file = path.join(dir, 'planted.mjs');
    fs.writeFileSync(file, 'import ' + JSON.stringify(pathToFileURL(ISOLATE).href) + ";\nimport cp, { spawnSync, execFileSync, execSync, fork } from 'node:child_process';\nimport fs from 'node:fs';\nimport os from 'node:os';\n"
      + 'const mhw = ' + JSON.stringify(mhw) + ';\nconst real = os.userInfo().homedir;\nconst node = process.execPath;\nconst show = (r) => process.stdout.write(String(r.stdout ?? r));\n' + code);
    // The child sets its own HOME, to the account's, because this process may not hand that one on.
    const start = 'process.env.HOME = os.userInfo().homedir; delete process.env.WORKSTATION_MANAGED_ROOT; await import(' + JSON.stringify(pathToFileURL(file).href) + ');';
    return spawnSync(process.execPath, ['--input-type=module', '-e', "import os from 'node:os'; " + start], { encoding: 'utf8', env: { PATH: process.env.PATH, TMPDIR: os.tmpdir(), TEMP: os.tmpdir(), SystemRoot: process.env.SystemRoot } });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test('a child that names no HOME or admin root gets throwaway ones, whatever call starts it', () => {
  const runs = ['show(spawnSync(node, [mhw]));', 'show(spawnSync(node, [mhw], { env: {} }));', "show(spawnSync(node, [mhw], { env: { PATH: '/bin' } }));", 'show(execFileSync(node, [mhw]));',
    "show(execSync(JSON.stringify(node) + ' ' + JSON.stringify(mhw)));", 'show(cp.spawnSync(node, [mhw], undefined));', 'cp.execFile(node, [mhw], (e, out) => show(out));', 'fork(mhw);', "cp.spawn(node, [mhw], { stdio: 'inherit' });"];
  for (const code of runs) {
    const r = planted(code);
    assert.equal(r.status, 0, code + '\n' + r.stderr);
    const [home, admin, ran] = JSON.parse(r.stdout);
    assert.equal(ran, 'ran');
    for (const dir of [home, admin]) assert.match(dir, /mhw-isolated-/, code);
    assert.ok(!fs.existsSync(home), 'removed at exit');
  }
});

test('what a test aims at the real machine is refused, and nothing runs', () => {
  const refused = [
    'show(spawnSync(node, [mhw], { env: { HOME: real } }));',
    "show(spawnSync(node, [mhw], { env: { WORKSTATION_MANAGED_ROOT: '' } }));",
    "show(spawnSync(node, [mhw], { env: { WORKSTATION_MANAGED_ROOT: '/' } }));",
    // Only root gets that far: mhw refuses these two to everyone else, and admin-golden.test.js runs them to see it.
    ...['[mhw, \'install-admin\', \'--remove\']', '[mhw, \'install-admin\', \'--apply=x\', \'--root=\']', '[\'/absent/install-admin.js\', \'--remove\']']
      .map((args) => 'process.getuid = () => 0; show(spawnSync(node, ' + args + '));'),
    "show(spawnSync('/absent/sudo', ['-k']));",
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
  const kept = planted("show(spawnSync(node, [mhw, 'install-admin', '--remove', '--root=' + process.env.WORKSTATION_MANAGED_ROOT])); fs.writeFileSync(os.tmpdir() + '/mhw-planted-ok', ''); fs.rmSync(os.tmpdir() + '/mhw-planted-ok');");
  assert.equal(kept.status, 0, kept.stderr);
});
