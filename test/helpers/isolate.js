// No test reaches the machine it runs on. Every test file loads this module, through a shared helper or by itself
// (test/isolation.test.js refuses one that does not), and `npm test` loads it before any file, so a file that forgot is
// covered there too. It has no function to call: importing it is the whole of it. Product code knows nothing about it.
//
// In this process: HOME, USERPROFILE and WORKSTATION_MANAGED_ROOT name throwaway directories. A value the caller gave is
// kept only when it is under the temporary directory: HOME is always set, and to the real one.
//
// For a process a test starts, by any call of node:child_process:
//   - an `env` that leaves out HOME or WORKSTATION_MANAGED_ROOT gets the throwaway value, because without them mhw falls
//     back to the account's home and to the real admin layer;
//   - an `env` that names the real home, or an empty or root "/" admin root, is refused, and so are the real sudo and,
//     as root, `mhw install-admin --apply` and `--remove` with no throwaway --root: it does not read the variable, and refuses
//     every other user by itself.
//
// For what the test does itself: a write through node:fs to the real admin layer, or to a dot file of the real home, is
// refused. It is how product code called in this process, with an environment of its own, is held.
//
// What it does not see: a script that a child runs and that sets these variables itself, or starts its child with
// `env -i`; and a write by such a child. It stops mistakes, not an author who means to.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import childProcess from 'node:child_process';
import { syncBuiltinESMExports } from 'node:module';

const ADMIN = 'WORKSTATION_MANAGED_ROOT';
/** The account's home, whatever HOME says. */
const REAL_HOME = os.userInfo().homedir;
const NAME = 'personal-multi-harness-workstation-configuration';
const REAL_ADMIN = ['/etc/' + NAME, '/etc/claude-code', '/etc/codex', '/etc/kiro', ...['ClaudeCode', NAME, 'Kiro'].map((d) => '/Library/Application Support/' + d)];

/** The real path of p, or of its nearest existing parent with the rest appended. @param {string} p @returns {string} */
function real(p) {
  const at = path.resolve(p);
  try {
    return fs.realpathSync(at);
  } catch {
    const up = path.dirname(at);
    return up === at ? at : path.join(real(up), path.basename(at));
  }
}
/** Is p dir, or under it? @param {string} p @param {string} dir */
const within = (p, dir) => p === dir || p.startsWith(dir.endsWith(path.sep) ? dir : dir + path.sep);
const TMP = [...new Set([os.tmpdir(), ...(process.platform === 'win32' ? [] : ['/tmp'])].map(real))];
/** @param {string | undefined} p */
const throwaway = (p) => !!p && path.isAbsolute(p) && TMP.some((t) => real(p) !== t && within(real(p), t));

const own = fs.mkdtempSync(path.join(real(os.tmpdir()), 'mhw-isolated-'));
process.on('exit', () => fs.rmSync(own, { recursive: true, force: true }));
/** @type {Record<string, string>} */
const SAFE = {};
for (const [name, dir] of [['HOME', 'home'], [ADMIN, 'admin']]) {
  const given = process.env[name];
  SAFE[name] = given && throwaway(given) ? given : path.join(own, dir);
  fs.mkdirSync(SAFE[name], { recursive: true });
}
Object.assign(process.env, SAFE, { USERPROFILE: SAFE.HOME });

/** @param {string} what */
const refuse = (what) => { throw new Error('test/helpers/isolate.js: refused, a test must not touch this machine: ' + what); };

/** The environment a child gets: what the test wrote, the missing names filled in. @param {NodeJS.ProcessEnv} env */
function childEnv(env) {
  const out = { ...env };
  for (const name of Object.keys(SAFE)) if (out[name] === undefined) out[name] = SAFE[name];
  const home = out.HOME ?? '';
  if (home && !throwaway(home) && real(home) === real(REAL_HOME)) refuse('HOME is the account\'s own');
  if (!out[ADMIN] || real(out[ADMIN]) === '/') refuse(ADMIN + ' is empty or "/", which is the real admin layer');
  return out;
}

/** @param {string} file @param {string[]} args */
function checkCommand(file, args) {
  if (path.basename(file) === 'sudo' && !throwaway(file)) refuse('sudo');
  const words = [file, ...args.map(String)];
  const at = words.findIndex((w, i) => path.basename(w) === 'install-admin.js' || (w === 'install-admin' && i > 0 && /^mhw(?:\.js)?$/.test(path.basename(words[i - 1]))));
  if (process.getuid?.() !== 0 || at < 0 || !words.slice(at).some((w) => /^--(?:apply|remove)(?:=|$)/.test(w))) return;
  const root = words.slice(at).findLast((w) => w.startsWith('--root='));
  if (!root || !throwaway(root.slice('--root='.length))) refuse('install-admin that writes, with no throwaway --root');
}

/** @type {any} */
const cp = childProcess;
for (const name of ['spawn', 'spawnSync', 'execFile', 'execFileSync', 'exec', 'execSync', 'fork']) {
  const original = cp[name];
  cp[name] = (/** @type {any[]} */ ...given) => {
    const [file, ...rest] = given;
    const args = Array.isArray(rest[0]) ? rest[0] : [];
    checkCommand(String(file), args);
    // The options: the first plain object after the command and its arguments; before a callback when there is none.
    let i = rest.findIndex((a) => a && typeof a === 'object' && !Array.isArray(a));
    if (i < 0) {
      i = rest.findIndex((a) => typeof a === 'function' || a === undefined || a === null);
      if (i < 0) i = rest.length;
      rest.splice(i, typeof rest[i] === 'function' ? 0 : 1, {});
    }
    rest[i] = { ...rest[i], env: childEnv(rest[i].env ?? process.env) };
    return original(file, ...rest);
  };
}

/** @param {unknown} p */
function checkWrite(p) {
  if (typeof p !== 'string' && !(p instanceof URL) && !Buffer.isBuffer(p)) return; // a descriptor, checked when it was opened
  const at = real(p instanceof URL ? p.pathname : String(p));
  if (TMP.some((t) => within(at, t))) return;
  if (REAL_ADMIN.some((d) => within(at, d) || within(at, real(d)))) refuse('a write under the real admin layer: ' + at);
  if (path.relative(real(REAL_HOME), at).startsWith('.') && within(at, real(REAL_HOME))) refuse('a write to a dot file of the real home: ' + at);
}
/** The arguments of each call that name what it writes. @type {Record<string, number[]>} */
const WRITES = {
  writeFile: [0], appendFile: [0], mkdir: [0], rm: [0], rmdir: [0], unlink: [0], truncate: [0], chmod: [0], chown: [0], lchown: [0],
  utimes: [0], lutimes: [0], rename: [0, 1], copyFile: [1], cp: [1], symlink: [1], link: [1], createWriteStream: [0],
};
for (const [holder, suffixes] of /** @type {[any, string[]][]} */ ([[fs, ['', 'Sync']], [fs.promises, ['']]])) {
  for (const suffix of suffixes) {
    for (const [name, which] of Object.entries({ ...WRITES, open: [0] })) {
      const original = holder[name + suffix];
      if (typeof original !== 'function') continue;
      holder[name + suffix] = function guarded(/** @type {any[]} */ ...given) {
        const reads = name === 'open' && (given[1] === undefined || typeof given[1] === 'function' || given[1] === 'r'
          || (typeof given[1] === 'number' && (given[1] & (fs.constants.O_WRONLY | fs.constants.O_RDWR | fs.constants.O_CREAT)) === 0));
        if (!reads) for (const n of which) checkWrite(given[n]);
        return original.apply(this, given);
      };
      // fs.promises and util.promisify read what the original carries.
      Object.defineProperties(holder[name + suffix], Object.fromEntries(Object.entries(Object.getOwnPropertyDescriptors(original)).filter(([k]) => !['length', 'name', 'prototype', 'arguments', 'caller'].includes(k))));
    }
  }
}
// `import { spawnSync } from 'node:child_process'` reads these too.
syncBuiltinESMExports();
