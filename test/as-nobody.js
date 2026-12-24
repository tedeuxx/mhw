// Run the tests as nobody, on a copy, where test/helpers/isolate.js refuses root: `node test/as-nobody.js [test files]`.
// The copy holds what git tracks and what is new here, as it stands in the work tree, with this repository's history. It goes when the run ends.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
if (process.getuid?.() !== 0) {
  process.stderr.write('test/as-nobody.js: only root needs it. Run npm test.\n');
  process.exit(2);
}
/** @param {string} file @param {string[]} args */
const must = (file, args) => {
  const p = spawnSync(file, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (p.status !== 0) throw new Error(file + ' ' + args.join(' ') + ': ' + (p.stderr || p.error));
  return p.stdout;
};
// Under /tmp, whatever TMPDIR is: nobody must be able to walk to it.
const base = fs.mkdtempSync('/tmp/mhw-as-nobody-');
let code = 1;
try {
  const copy = path.join(base, 'copy');
  must('git', ['clone', '-q', '--no-hardlinks', ROOT, copy]);
  const main = spawnSync('git', ['-C', ROOT, 'rev-parse', '-q', '--verify', 'origin/rc/next'], { encoding: 'utf8' }).stdout.trim();
  if (main) must('git', ['-C', copy, 'update-ref', 'refs/remotes/origin/rc/next', must('git', ['-C', ROOT, 'merge-base', 'HEAD', main]).trim()]);
  const list = (/** @type {string[]} */ ...args) => must('git', ['-C', ROOT, 'ls-files', '-z', ...args]).split('\0').filter(Boolean);
  for (const f of list('--modified', '--others', '--exclude-standard')) {
    fs.rmSync(path.join(copy, f), { force: true });
    if (fs.lstatSync(path.join(ROOT, f), { throwIfNoEntry: false })) fs.cpSync(path.join(ROOT, f), path.join(copy, f), { recursive: true });
  }
  for (const f of list('--deleted')) fs.rmSync(path.join(copy, f), { force: true });
  fs.mkdirSync(path.join(base, 'tmp'));
  must('chown', ['-R', 'nobody', base]);
  const node = fs.realpathSync(process.execPath);
  const files = process.argv.slice(2);
  code = spawnSync('setpriv', ['--reuid=nobody', '--regid=' + must('id', ['-g', 'nobody']).trim(), '--clear-groups', 'env', '-i', 'PATH=' + path.dirname(node) + ':/usr/bin:/bin', 'LANG=C.UTF-8',
    'TMPDIR=' + path.join(base, 'tmp'), node, '--import', './test/helpers/isolate.js', '--test', ...(files.length ? files : ['test/**/*.test.js'])], { cwd: copy, stdio: 'inherit' }).status ?? 1;
} finally {
  fs.rmSync(base, { recursive: true, force: true });
}
process.exitCode = code;
