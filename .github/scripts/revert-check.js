#!/usr/bin/env node
// revert-check (ADR-0081): do this pull request's own tests notice when its change is taken back?
//
// For each file that the pull request changes, outside test/ and docs/, it puts back that one file as the base has it, runs the test
// files that the pull request changes, and restores it. `noticed` means that at least one of them went red. `NOT NOTICED` means that
// they stay green without that file's change: nothing among them asserts it.
//
//   node <this file> --base=<commit>                               in a checkout of the pull request, with its dependencies installed
//
// agent-review.js runs the default branch's copy of it, in a container with no network and no token, because it runs the pull
// request's tests. A test that lies about its own colour is not found here: a reader of the diff finds it.
//
// It informs. A finding is not always a defect (a comment, a file that another suite covers), so it exits 0 whatever it
// finds, and 2 when it could not run. It does not choose a mutation as a reviewer would: it only takes the change back, whole files at a time.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { onPath } from '../../src/lib/onpath.js';

/** No new run starts after this long; what was left out is listed. */
export const BUDGET_MS = 10 * 60000;
/** One run of the changed tests. A run that is cut short is not a red. */
export const RUN_MS = 2 * 60000;

/** @typedef {{ tests: string[], sources: string[] }} Changed */
/** @typedef {'red' | 'green' | 'timeout'} Colour */

/** @param {string[]} paths every path the pull request changes @param {(file: string) => boolean} exists in the head @returns {Changed} */
export const sort = (paths, exists) => ({
  tests: paths.filter((p) => /^test\/.*\.test\.js$/.test(p) && exists(p)),
  sources: paths.filter((p) => !/^(?:test|docs)\//.test(p)),
});

/**
 * @param {Changed} changed
 * @param {{ colour: () => Colour, without: (file: string, during: () => Colour) => Colour, now: () => number }} act
 * @returns {string[]} the report
 */
export function check({ tests, sources }, { colour, without, now }) {
  const lines = ['revert-check: ' + sources.length + ' changed files outside test/ and docs/, ' + tests.length + ' changed test files'];
  if (!sources.length) return [...lines, 'nothing to take back'];
  if (!tests.length) return [...lines, 'NO TEST CHANGED: nothing here can notice the change; the rest of the suite was not tried'];
  const start = now();
  const whole = colour();
  if (whole !== 'green') return [...lines, 'NOT JUDGED: the changed tests are ' + whole + ' with the whole change in place'];
  /** @type {string[]} */
  const left = [];
  for (const file of sources) {
    if (now() - start > BUDGET_MS) {
      left.push(file);
      continue;
    }
    const c = without(file, colour);
    const word = { red: 'noticed      ', green: 'NOT NOTICED  ', timeout: 'cut short    ' }[c];
    lines.push(word + JSON.stringify(file));
  }
  return [...lines, ...left.map((f) => 'not tried    ' + JSON.stringify(f)), 'one file at a time, against the changed tests only'];
}

/** @param {string} root @param {string} base @returns {string[]} */
export function real(root, base) {
  const git = onPath('git', process.env);
  if (!git || !/^[0-9a-f]{40}$/.test(base)) throw new Error('git and a full base commit are needed');
  /** @param {string[]} args */
  const ask = (args) => {
    const p = spawnSync(git, ['-C', root, ...args], { maxBuffer: 64 * 1024 * 1024 });
    if (p.status !== 0) throw new Error('git ' + args[0] + ' failed');
    return p.stdout;
  };
  const from = ask(['merge-base', base, 'HEAD']).toString().trim();
  const at = (/** @type {string} */ f) => path.join(root, f);
  const paths = ask(['diff', '--no-renames', '--name-only', '-z', from, 'HEAD']).toString().split('\0').filter(Boolean);
  const changed = sort(paths, (f) => fs.existsSync(at(f)));
  /** @returns {Colour} */
  const colour = () => {
    // The names come from the pull request: ./ keeps one from being read as an option.
    const p = spawnSync(process.execPath, ['--import', './test/helpers/isolate.js', '--test', ...changed.tests.map((t) => './' + t)],
      { cwd: root, stdio: 'ignore', timeout: RUN_MS });
    if (p.error || p.status === null) return 'timeout';
    return p.status === 0 ? 'green' : 'red';
  };
  /** @param {string} file @param {() => Colour} during */
  const without = (file, during) => {
    const now = fs.existsSync(at(file)) ? { text: fs.readFileSync(at(file)), mode: fs.statSync(at(file)).mode } : null;
    const was = ask(['ls-tree', '--name-only', from, '--', file]).length ? ask(['show', from + ':' + file]) : null;
    try {
      if (was) {
        fs.mkdirSync(path.dirname(at(file)), { recursive: true });
        fs.writeFileSync(at(file), was);
      } else fs.rmSync(at(file), { force: true });
      return during();
    } finally {
      if (now) {
        fs.writeFileSync(at(file), now.text, { mode: now.mode });
        fs.chmodSync(at(file), now.mode);
      } else fs.rmSync(at(file), { force: true });
    }
  };
  return check(changed, { colour, without, now: Date.now });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const base = /^--base=(.+)$/.exec(process.argv[2] ?? '')?.[1] ?? '';
    process.stdout.write(real(process.cwd(), base).join('\n') + '\n');
  } catch (e) {
    process.stdout.write('::error::revert-check: ' + /** @type {Error} */ (e).message + '\n');
    process.exitCode = 2;
  }
}
