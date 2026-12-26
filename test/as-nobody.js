// Run the tests as nobody, on a copy, where test/helpers/isolate.js refuses root: `node test/as-nobody.js [test files]`.
// The copy holds what git tracks and what is new here, as it stands in the work tree, with this repository's history. It goes when the run ends.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { onPath } from '../src/lib/onpath.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
if (process.getuid?.() !== 0) {
  process.stderr.write('test/as-nobody.js: only root needs it. Run npm test.\n');
  process.exit(2);
}
/** A program by its absolute path. @param {string} name */
const program = (name) => {
  const at = onPath(name, process.env);
  if (!at) throw new Error(name + ' is not on PATH');
  return at;
};
/** @param {string} name @param {string[]} args */
const ask = (name, args) => spawnSync(program(name), args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
/** @param {string} name @param {string[]} args */
const must = (name, args) => {
  const p = ask(name, args);
  if (p.status !== 0) throw new Error(name + ' ' + args.join(' ') + ': ' + (p.stderr || p.error));
  return p.stdout;
};
// Private to one user, root while it is filled and nobody after that. nobody must be able to walk to it.
const base = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'phw-as-nobody-'));
let code = 1;
try {
  const copy = path.join(base, 'copy');
  must('git', ['clone', '-q', '--no-hardlinks', ROOT, copy]);
  const main = ask('git', ['-C', ROOT, 'rev-parse', '-q', '--verify', 'origin/rc/next']).stdout.trim();
  if (main) must('git', ['-C', copy, 'update-ref', 'refs/remotes/origin/rc/next', must('git', ['-C', ROOT, 'merge-base', 'HEAD', main]).trim()]);
  const list = (/** @type {string[]} */ ...args) => must('git', ['-C', ROOT, ...args]).split('\0').filter(Boolean);
  // Staged or not, and in the middle of a merge too: whatever differs from the last commit, then what is new.
  for (const f of [...list('diff', '--name-only', '--no-renames', '-z', 'HEAD'), ...list('ls-files', '-z', '--others', '--exclude-standard')]) {
    fs.rmSync(path.join(copy, f), { force: true });
    if (fs.lstatSync(path.join(ROOT, f), { throwIfNoEntry: false })) fs.cpSync(path.join(ROOT, f), path.join(copy, f), { recursive: true });
  }
  fs.mkdirSync(path.join(base, 'tmp'));
  // A node of nobody's own, as on a workstation: two tests read who can write it. npm is linked beside it, where a test looks.
  const real = fs.realpathSync(process.execPath);
  const node = path.join(base, 'bin', 'node');
  fs.mkdirSync(path.dirname(node));
  fs.copyFileSync(real, node);
  fs.chmodSync(node, 0o700);
  for (const tool of ['npm', 'npx']) if (fs.existsSync(path.join(path.dirname(real), tool))) fs.symlinkSync(path.join(path.dirname(real), tool), path.join(path.dirname(node), tool));
  must('chown', ['-R', 'nobody', base]);
  /** @param {string[]} command @param {import('node:child_process').SpawnSyncOptions} options */
  const asNobody = (command, options) => spawnSync(program('setpriv'), ['--reuid=nobody', '--regid=' + must('id', ['-g', 'nobody']).trim(), '--clear-groups', program('env'), '-i',
    'PATH=' + [path.dirname(node), path.dirname(real), '/usr/bin', '/bin'].join(':'), 'LANG=C.UTF-8', 'TMPDIR=' + path.join(base, 'tmp'), ...command], options);
  if (asNobody([node, '--version'], { stdio: 'ignore' }).status !== 0) throw new Error('nobody cannot run ' + node + ': set TMPDIR to a directory that every user can walk to');
  const files = process.argv.slice(2);
  code = asNobody([node, '--import', './test/helpers/isolate.js', '--test', ...(files.length ? files : ['test/**/*.test.js'])], { cwd: copy, stdio: 'inherit' }).status ?? 1;
} finally {
  fs.rmSync(base, { recursive: true, force: true });
}
process.exitCode = code;
