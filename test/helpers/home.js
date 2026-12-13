// Throwaway HOMEs for tests: a fresh directory under the OS temporary directory (TMPDIR, which CI points
// at RUNNER_TEMP), never a real HOME. The environment it returns names only that directory.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/**
 * @typedef {{ dir: string, home: string, root: string, env: Record<string, string>, cleanup: () => void }} Home
 */

/**
 * @param {string} [label]
 * @param {Record<string, string>} [extra] added to the environment
 * @returns {Home}
 */
export function throwawayHome(label = 'home', extra = {}) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'mhw-test-' + label + '-')));
  const home = path.join(dir, 'home');
  const root = path.join(dir, 'root');
  const tmp = path.join(dir, 'tmp');
  for (const d of [home, root, tmp]) fs.mkdirSync(d);
  /** @type {Record<string, string>} */
  const env = {
    PATH: process.env.PATH || '',
    HOME: home,
    USERPROFILE: home,
    CODEX_HOME: path.join(home, '.codex'),
    TMPDIR: tmp,
    WORKSTATION_MANAGED_ROOT: root,
    LANG: 'C.UTF-8',
    ...extra,
  };
  if (process.env.SystemRoot) env.SystemRoot = process.env.SystemRoot;
  return { dir, home, root, env, cleanup: () => fs.rmSync(dir, { recursive: true, force: true }) };
}

/**
 * The first executable called name on PATH, as an absolute path, or null. Tests only: runtime code
 * never looks a program up on PATH.
 * @param {string} name
 */
export function which(name) {
  const exts = process.platform === 'win32' ? ['.exe', '.cmd', ''] : [''];
  for (const dir of (process.env.PATH || '').split(path.delimiter)) {
    if (!dir || !path.isAbsolute(dir)) continue;
    for (const ext of exts) {
      const p = path.join(dir, name + ext);
      try {
        fs.accessSync(p, fs.constants.X_OK);
        if (fs.statSync(p).isFile()) return p;
      } catch {
        // not here
      }
    }
  }
  return null;
}

/**
 * A directory holding a stub `codex` and `kiro-cli`, so a test's machine carries both optional harnesses
 * without a file in its HOME: mhw install configures only the harnesses it finds (Issue #580). Put the
 * returned directory first on the test's PATH. POSIX: each stub is a shell script printing a version.
 * @param {string} dir created when absent
 * @returns {string} dir
 */
export function harnessStubs(dir) {
  fs.mkdirSync(dir, { recursive: true });
  for (const name of ['codex', 'kiro-cli']) {
    fs.writeFileSync(path.join(dir, name), '#!/bin/sh\necho "' + name + ' 0.0.0-stub"\n', { mode: 0o755 });
  }
  return dir;
}

/** @type {string | null} */
let stubPath = null;

/**
 * process.env.PATH with a stub codex and kiro-cli first, so a test's machine carries both optional harnesses
 * whatever the host has (#580: a CI runner has neither, a workstation may have both). The stub directory is
 * made once per test process, under the OS temporary directory, and removed when the process exits.
 */
export function harnessPath() {
  if (stubPath === null) {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), 'mhw-harness-stubs-'));
    process.on('exit', () => fs.rmSync(d, { recursive: true, force: true }));
    stubPath = harnessStubs(d);
  }
  return stubPath + path.delimiter + (process.env.PATH || '');
}
