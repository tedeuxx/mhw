// delivery-ci, the one check of tests.yml the rulesets require. The script judged here is the workflow's own,
// read from its `run:` block and run under bash with jq, as the runner does: it must be red when a job it
// waits for failed, was cancelled, or was skipped where it should have run. The rest of the file pins what the
// script relies on: it always runs, it needs every other job, and only the macOS jobs can be skipped, by base branch.
import '../helpers/isolate.js';
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DIR = path.join(ROOT, '.github', 'workflows');
/** @param {string} f */
const read = (f) => fs.readFileSync(path.join(DIR, f), 'utf8').replaceAll('\r\n', '\n');
const TESTS = read('tests.yml');
const MACOS = ['macos-node', 'macos-suites', 'macos-canary'];

/** { job: its block } of a workflow text, by this repository's layout (two-space job names). @param {string} text */
function jobsOf(text) {
  const parts = text.split('\njobs:\n')[1].split(/^ {2}(?=[\w-]+:$)/m).slice(1);
  return Object.fromEntries(parts.map((p) => [p.slice(0, p.indexOf(':')), p]));
}
const JOBS = jobsOf(TESTS);
const OTHERS = Object.keys(JOBS).filter((n) => n !== 'delivery-ci');
const LINUX = OTHERS.filter((n) => !MACOS.includes(n));

/** The script of delivery-ci's one step, dedented. */
function script() {
  const block = /^ {8}run: \|\n((?: {10}.*\n| *\n)+)/m.exec(JOBS['delivery-ci']);
  assert.ok(block, 'delivery-ci has a run block');
  return block[1].replace(/^ {10}/gm, '');
}

/** @param {string} base @param {Record<string, string>} results */
function judge(base, results) {
  const needs = Object.fromEntries(Object.entries(results).map(([k, result]) => [k, { result, outputs: {} }]));
  // The runner starts a run block with `bash -e {0}`.
  const p = spawnSync('bash', ['-e', '-c', script()], {
    env: { PATH: process.env.PATH || '', BASE: base, RESULTS: JSON.stringify(needs, null, 2) }, encoding: 'utf8', timeout: 30000,
  });
  assert.equal(p.error, undefined);
  return { code: p.status, text: p.stdout + p.stderr };
}
/** @param {string[]} names @param {string} result */
const all = (names, result) => Object.fromEntries(names.map((n) => [n, result]));
const RC = all(OTHERS, 'success');
const SLICE = { ...all(LINUX, 'success'), ...all(MACOS, 'skipped') };
/** Red, and it names the job and what happened to it. @param {{ code: number | null, text: string }} r @param {string} named */
function red(r, named) {
  assert.notEqual(r.code, 0, 'green with ' + named);
  assert.ok(r.text.includes(named), JSON.stringify(named) + ' not in ' + r.text);
}
const jq = spawnSync('jq', ['--version']).status === 0;
// Only a machine without jq skips; a CI runner has it, and there its absence is a failure.
const skip = !jq && !process.env.CI && 'jq is not installed';

describe('the verdict', { skip }, () => {
  test('the release candidate is green only when every job, macOS included, succeeded', () => {
    const r = judge('main', RC);
    assert.equal(r.code, 0, r.text);
  });
  test('a slice is green with its macOS jobs skipped', () => {
    const r = judge('rc/next', SLICE);
    assert.equal(r.code, 0, r.text);
  });
  for (const result of ['failure', 'cancelled', 'skipped']) {
    test('a Linux job that is ' + result + ' is red on both bases', () => {
      for (const job of LINUX) {
        red(judge('rc/next', { ...SLICE, [job]: result }), job + ': ' + result);
        red(judge('main', { ...RC, [job]: result }), job + ': ' + result);
      }
    });
    test('a macOS job that is ' + result + ' is red on the release candidate', () => {
      for (const job of MACOS) red(judge('main', { ...RC, [job]: result }), job + ': ' + result);
    });
  }
  test('a macOS job that failed or was cancelled is red on a slice too', () => {
    for (const job of MACOS) {
      for (const result of ['failure', 'cancelled']) red(judge('rc/next', { ...SLICE, [job]: result }), job + ': ' + result);
    }
  });
  test('a slice\'s results are red on the release candidate, naming every skipped macOS job', () => {
    const r = judge('main', SLICE);
    for (const job of MACOS) red(r, job + ': skipped');
  });
  test('a macOS job missing from needs is red on both bases', () => {
    for (const job of MACOS) {
      for (const [base, results] of /** @type {const} */ ([['main', RC], ['rc/next', SLICE]])) {
        red(judge(base, Object.fromEntries(Object.entries(results).filter(([k]) => k !== job))), job + ': not waited for');
      }
    }
  });
  test('an unknown or empty base, a result it does not know and no results at all are red', () => {
    for (const base of ['', 'release', 'Main', 'rc/next2']) red(judge(base, RC), 'unknown base branch: ' + base);
    red(judge('main', { ...RC, node: '' }), 'node: ');
    red(judge('main', { ...RC, node: 'neutral' }), 'node: neutral');
    for (const base of ['main', 'rc/next']) assert.notEqual(judge(base, {}).code, 0, base);
  });
});

describe('what the verdict relies on', () => {
  test('delivery-ci always runs, and needs every other job of the workflow', () => {
    const job = JOBS['delivery-ci'];
    assert.match(job, /^ {4}if: always\(\)$/m);
    const needs = /^ {4}needs: \[([^\]]*)\]$/m.exec(job);
    assert.ok(needs);
    assert.deepEqual(needs[1].split(', ').sort(), [...OTHERS].sort());
    assert.match(job, /^ {10}BASE: \$\{\{ github\.base_ref \}\}$/m);
    assert.match(job, /^ {10}RESULTS: \$\{\{ toJSON\(needs\) \}\}$/m);
    assert.doesNotMatch(job, /continue-on-error/);
  });
  test('the workflow runs on every pull request into both branches', () => {
    assert.match(TESTS, /^on:\n {2}pull_request:\n {4}branches: \[main, rc\/next\]\n\npermissions/m);
  });
  test('the macOS jobs, and only they, carry a condition, and it is the base branch', () => {
    for (const name of OTHERS) {
      const conditions = [...JOBS[name].matchAll(/^ {4}if: (.*)$/gm)].map((m) => m[1]);
      const runner = /^ {4}runs-on: (.*)$/m.exec(JOBS[name]);
      assert.ok(runner, name);
      assert.deepEqual(conditions, MACOS.includes(name) ? ["github.base_ref == 'main'"] : [], name);
      assert.equal(runner[1], MACOS.includes(name) ? 'macos-latest' : 'ubuntu-latest', name);
    }
  });
  test('no job hides a failure, and none needs another that could skip it', () => {
    for (const name of OTHERS) assert.doesNotMatch(JOBS[name], /^ {4}(?:continue-on-error|needs|strategy):/m, name);
    assert.doesNotMatch(TESTS, /continue-on-error/);
  });
  test('no workflow runs on Windows, and no other workflow on macOS', () => {
    for (const f of fs.readdirSync(DIR).filter((n) => /\.ya?ml$/.test(n))) {
      const yaml = read(f).split('\n').filter((l) => !/^\s*#/.test(l)).join('\n');
      assert.doesNotMatch(yaml, /windows-(?:latest|\d)/, f);
      if (f !== 'tests.yml') assert.doesNotMatch(yaml, /macos-(?:latest|\d)/, f);
    }
  });
});
