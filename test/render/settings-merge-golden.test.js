// S20 parity (#491, convention 3 of #470): install.sh's merge_settings, uninstall_user and report_floor, now
// src/render/settings-merge.js and src/render/floor-report.js, against the jq programs they replaced.
//   golden: transcripts/<scenario>.json holds, per run in each scenario of settings-merge-cases.js, the exit
//           code, stdout, stderr and the throwaway HOME's tree (path, kind, mode, and each file's text),
//           recorded from the base revision's install.sh: its functions cut out of it and run the way
//           install.sh ran them (set -eu), on frozen floor inputs (test/golden/S20/inputs).
//   head:   since #503 (S25) deleted install.sh, the same steps of `mhw install-user` (mergeSettings,
//           uninstallUser, reportFloor), each run alone by test/helpers/install-step-driver.js, so the wiring is
//           held to the golden too. Since #756 the transcripts are recorded from that side: the Codex and Kiro
//           lines and files are gone, and every other line of a kept scenario was compared with the recording
//           of the jq programs and is unchanged.
// POSIX only: the throwaway trees are POSIX (Windows runs the same installer under WSL or Git Bash since #606). The pure functions are
// tested on every OS in settings-merge.test.js. Normalised before comparing: the scenario's directory (<T>)
// and CRLF. Intended differences: test/golden/S20/expected-differences.json.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readGolden, goldenPath } from '../helpers/golden.js';
import { writeAdmin as adminFixture, apply as applyChange, tree, hunksAsSets, assertTranscriptInventory }
  from '../helpers/install-golden.js';
import { SCENARIOS, STAMP } from './settings-merge-cases.js';

const SLICE = 'S20';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const POSIX = process.platform !== 'win32';
const INPUTS = goldenPath(SLICE, 'inputs');
const cleanups = /** @type {Array<() => void>} */ ([]);
after(() => cleanups.forEach((c) => c()));

/** @param {string} label */
function freshDir(label) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 's20-' + label + '-')));
  cleanups.push(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

/** @param {string} root @param {string} kind */
const writeAdmin = (root, kind) => adminFixture(root, kind, { inputs: INPUTS });

/** @param {{ T: string, H: string, A: string }} d @param {import('./settings-merge-cases.js').Change} c */
const apply = (d, c) => applyChange(d, c, (kind) => writeAdmin(d.A, kind));

/**
 * Run one scenario through the steps of `mhw install-user`.
 * @param {import('./settings-merge-cases.js').Scenario} sc
 */
function runScenario(sc) {
  const T = freshDir(sc.name);
  const d = { T, H: path.join(T, 'home'), A: path.join(T, 'admin') };
  fs.mkdirSync(d.H);
  fs.mkdirSync(path.join(T, 'tmp'));
  writeAdmin(d.A, sc.admin || 'none');
  for (const c of sc.setup || []) apply(d, c);
  const norm = (/** @type {string} */ s) => s.replaceAll('\r\n', '\n').split(T).join('<T>');
  const runs = [];
  for (const r of sc.runs) {
    for (const c of r.before || []) apply(d, c);
    const p = spawnSync(process.execPath, [path.join(ROOT, 'test', 'helpers', 'install-step-driver.js')], {
      encoding: 'utf8',
      env: { PATH: process.env.PATH || '', HOME: d.H, TMPDIR: path.join(T, 'tmp'), LANG: 'C', MHW_NODE: process.execPath,
        A_WRAP_NODE: '/opt/s20/bin/node', A_WRAP_MHW: '/opt/s20/mhw/bin/mhw.js',
        A_SCRIPT_DIR: path.join(ROOT, 'global'),
        A_MODE: r.mode || 'install', A_HOOKS: r.hooks || 'user', A_PASTE_OK: r.paste === false ? '0' : '1', A_PATTERN_OFF: '1', A_PASTE_LEGACY: '1', A_STAMP: r.stamp || STAMP,
        A_MANAGED_ROOT: d.A, A_FLOOR: path.join(INPUTS, 'deny-floor.conf'),
        A_FLOOR_CLAUDE: path.join(INPUTS, sc.floor === 'dup' ? 'floor-dup.claude' : 'floor.claude'),
        A_NODE: process.execPath, A_PHASE: r.phase },
    });
    runs.push({ run: r.label || (r.phase + (r.mode && r.phase === 'merge' ? ' ' + r.mode : '')), code: p.status, stdout: norm(p.stdout), stderr: norm(p.stderr), tree: tree(d.H, norm) });
  }
  return runs;
}

/** @type {Array<{ name: string, stream: string, pattern: string | null, why: string }>} */
const expected = readGolden(SLICE, 'expected-differences.json');

/**
 * Each expected difference that names a pattern, applied to a transcript from either side: the matching
 * lines are removed or rewritten, so everything around them is still compared.
 * @param {Array<{ run: string, code: number | null, stdout: string, stderr: string, tree: unknown }>} runs
 */
function intended(runs) {
  const rules = expected.filter((e) => e.pattern).map((e) => ({ re: new RegExp(/** @type {string} */ (e.pattern)), stream: e.stream }));
  const strip = (/** @type {string} */ text, /** @type {string} */ stream) => text.split('\n')
    .filter((l) => !rules.some((x) => x.stream === stream && x.re.test(l))).join('\n');
  return runs.map((r) => ({ ...r, stdout: strip(r.stdout, 'stdout'), stderr: strip(r.stderr, 'stderr') }));
}

/** The golden a scenario's Node side is held to: the shell's, or its own for a declared one. @param {import('./settings-merge-cases.js').Scenario} sc */
const nodeGolden = (sc) => 'transcripts/' + sc.name + (sc.declared ? '.node.json' : '.json');

test('golden: the Node steps, through install.sh, match the transcripts recorded from the jq programs', { skip: !POSIX && 'POSIX only' }, () => {
  const failed = [];
  for (const sc of SCENARIOS) {
    try {
      assert.deepEqual(hunksAsSets(intended(runScenario(sc))), hunksAsSets(intended(readGolden(SLICE, nodeGolden(sc)))), sc.name);
    } catch (e) {
      failed.push(e instanceof Error ? e.message : String(e));
    }
  }
  assert.deepEqual(failed, []);
});

test('declared: each declared scenario refuses visibly and leaves settings.json as it was', { skip: !POSIX && 'POSIX only' }, () => {
  for (const sc of SCENARIOS.filter((s) => s.declared)) {
    /** @type {Array<{ run: string, code: number, stdout: string, stderr: string, tree: Array<{ path: string, data: string }> }>} */
    const node = readGolden(SLICE, nodeGolden(sc));
    /** @type {Array<{ stdout: string, tree: Array<{ path: string, data: string }> }>} */
    const shell = readGolden(SLICE, 'transcripts/' + sc.name + '.json');
    const text = /** @type {{ text: string }} */ ((sc.setup || [])[0]).text;
    for (const r of node) {
      if (r.run === 'report') continue;
      assert.equal(r.code, 3, sc.name + ' ' + r.run);
      assert.match(r.stderr, /^REFUSE  <T>\/home\/\.claude\/settings\.json: not (readable by the settings merge|a readable JSON object of the expected shape)/m, sc.name + ' ' + r.run);
      const settings = r.tree.find((e) => e.path === '.claude/settings.json');
      assert.equal(settings && settings.data, text, sc.name + ' ' + r.run);
    }
    // The record of what the shell did instead, on the machine the goldens were recorded on.
    const acted = shell.some((r) => /^(DRIFT|WOULD|MERGED|UNMERGED|OK) /m.test(r.stdout));
    assert.equal(acted, sc.shellActs !== false, sc.name);
  }
});

test('every scenario has a golden transcript, and every transcript a scenario', { skip: !POSIX && 'POSIX only' }, () => {
  assertTranscriptInventory(SLICE, SCENARIOS);
});
