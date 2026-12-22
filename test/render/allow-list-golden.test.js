// S19 parity (#490, convention 3 of #470): src/render/allow-list.js against the deleted global/allow-list.sh.
//   golden: transcripts/<scenario>.json holds, per run of the step in each scenario of allow-list-cases.js,
//           the exit code, stdout, stderr and the throwaway HOME's tree (path, kind, mode, and each file's
//           text), recorded from the shell original sourced the way install.sh sourced it: install.sh's own
//           helpers (raise, private_copy, is_managed, unstamp, same, stamp_of) cut out of the base
//           revision's install.sh, then allow_parse, then allow_step or allow_uninstall.
// POSIX only: the throwaway trees are POSIX (Windows runs the same installer under WSL or Git Bash since #606). The
// pure functions are tested on every OS in allow-list.test.js. Normalised before comparing: the scenario's
// directory (<T>) and CRLF. Intended differences: test/golden/S19/expected-differences.json. Since #756 the
// transcripts are recorded from the Node step: the Codex and Kiro lines and files are gone, and every other
// line of a kept scenario was compared with the shell recording and is unchanged.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readGolden, goldenPath } from '../helpers/golden.js';
import { writeAdmin as adminFixture, apply as applyChange, tree, assertTranscriptInventory }
  from '../helpers/install-golden.js';
import { SCENARIOS, STAMP } from './allow-list-cases.js';

const SLICE = 'S19';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const POSIX = process.platform !== 'win32';
const INPUTS = goldenPath(SLICE, 'inputs');
const NODE_SCRIPT = path.join(ROOT, 'src', 'render', 'allow-list.js');
const cleanups = /** @type {Array<() => void>} */ ([]);
after(() => cleanups.forEach((c) => c()));

/** @param {string} label */
function freshDir(label) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'mhw-s19-' + label + '-')));
  cleanups.push(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

/** The admin fixtures, under both platform paths so the scenario reads the same on macOS and Linux. @param {string} root @param {string} kind */
const writeAdmin = (root, kind) => adminFixture(root, kind, { inputs: INPUTS });

/** @param {{ T: string, H: string, P: string, A: string }} d @param {import('./allow-list-cases.js').Change} c */
const apply = (d, c) => applyChange(d, c, (kind) => writeAdmin(d.A, kind));

/**
 * Run one scenario.
 * @param {import('./allow-list-cases.js').Scenario} sc
 */
function runScenario(sc) {
  const T = freshDir(sc.name);
  const P = sc.layout === 'npm' ? path.join(T, 'lib', 'node_modules', 'mhw') : path.join(T, 'pkg');
  const d = { T, H: path.join(T, 'home'), P, A: path.join(T, 'admin') };
  fs.mkdirSync(d.H);
  fs.mkdirSync(path.join(T, 'tmp'));
  fs.cpSync(INPUTS + '/global', path.join(P, 'global'), { recursive: true });
  fs.cpSync(INPUTS + '/overlay', path.join(P, 'overlay'), { recursive: true });
  fs.writeFileSync(path.join(P, 'package.json'), '{"name": "mhw"}\n');
  writeAdmin(d.A, sc.admin || 'none');
  for (const c of sc.setup || []) apply(d, c);
  const norm = (/** @type {string} */ s) => s.replaceAll('\r\n', '\n').split(T).join('<T>');
  const runs = [];
  for (const r of sc.runs) {
    for (const c of r.before || []) apply(d, c);
    const stamp = r.stamp || STAMP;
    const overlay = r.overlay === false ? '' : path.join(P, 'overlay');
    /** @type {Record<string, string>} */
    const env = { PATH: process.env.PATH || '', HOME: d.H, TMPDIR: path.join(T, 'tmp'), LANG: 'C' };
    if (sc.cmd) env.MHW_CMD = sc.cmd;
    const args = r.phase === 'uninstall'
      ? ['--phase=uninstall', '--settings=' + d.H + '/.claude/settings.json', '--home=' + d.H]
      : ['--phase=' + r.phase, '--mode=' + (r.mode || 'install'), '--stamp=' + stamp, '--source=' + P + '/global/allow-list.conf',
        '--overlay=' + overlay, '--retired=' + P + '/global/allow-retired.conf', '--floor-words=' + path.join(INPUTS, 'floor.words'),
        '--floor-claude=' + path.join(INPUTS, 'floor.claude'), '--managed-root=' + d.A, '--settings=' + d.H + '/.claude/settings.json',
        '--home=' + d.H, '--repo-root=' + P, '--cmd=' + (sc.cmd || './mhw')];
    if (r.phase === 'uninstall') {
      // install.sh parses the list in every mode before anything else.
      const parse = spawnSync(process.execPath, [NODE_SCRIPT, '--phase=parse', '--source=' + P + '/global/allow-list.conf',
        '--overlay=' + overlay, '--floor-words=' + path.join(INPUTS, 'floor.words')], { encoding: 'utf8', env });
      assert.equal(parse.status, 0, parse.stderr);
    }
    const p = spawnSync(process.execPath, [NODE_SCRIPT, ...args], { encoding: 'utf8', env });
    runs.push({ run: r.label || (r.phase + (r.mode ? ' ' + r.mode : '')), code: p.status, stdout: norm(p.stdout), stderr: norm(p.stderr), tree: tree(d.H, norm) });
  }
  return runs;
}

/** The golden a scenario's Node side is held to: the shell's, or its own for a declared one. @param {import('./allow-list-cases.js').Scenario} sc */
const nodeGolden = (sc) => 'transcripts/' + sc.name + (sc.declared ? '.node.json' : '.json');

test('golden: the Node step matches the transcripts recorded from allow-list.sh', { skip: !POSIX && 'POSIX only' }, () => {
  for (const sc of SCENARIOS) {
    assert.deepEqual(runScenario(sc), readGolden(SLICE, nodeGolden(sc)), sc.name);
  }
});

test('declared: each declared scenario refuses visibly, leaves settings.json as it was, and the shell acted on it', { skip: !POSIX && 'POSIX only' }, () => {
  for (const sc of SCENARIOS.filter((s) => s.declared)) {
    /** @type {Array<{ run: string, code: number, stdout: string, stderr: string, tree: Array<{ path: string, data: string }> }>} */
    const node = readGolden(SLICE, nodeGolden(sc));
    /** @type {Array<{ stdout: string }>} */
    const shell = readGolden(SLICE, 'transcripts/' + sc.name + '.json');
    const text = /** @type {{ text: string }} */ ((sc.setup || [])[0]).text;
    for (const r of node) {
      assert.equal(r.code, 3, sc.name + ' ' + r.run);
      assert.match(r.stderr, /^REFUSE  <T>\/home\/\.claude\/settings\.json: not readable by the allow-list step/m, sc.name + ' ' + r.run);
      const settings = r.tree.find((e) => e.path === '.claude/settings.json');
      assert.equal(settings && settings.data, text.replaceAll('\r\n', '\n'), sc.name + ' ' + r.run);
    }
    // The record of what the shell did instead, on the machine the goldens were recorded on.
    const acted = shell.some((r) => /^(DRIFT|WOULD|CHANGED|MERGED|UNMERGED) /m.test(r.stdout));
    assert.equal(acted, sc.shellActs !== false, sc.name);
  }
});

test('every scenario has a golden transcript, and every transcript a scenario', { skip: !POSIX && 'POSIX only' }, () => {
  assertTranscriptInventory(SLICE, SCENARIOS);
});
