// S24 parity (#495, convention 3 of #470): phw install, update, uninstall, postinstall and the usage text in
// Node (src/commands/lifecycle.js, install.js, update.js, uninstall.js; postinstall.js until #584) against the deleted
// global/workstation.py, reached through the shell ./phw. Throwaway HOMEs, a throwaway admin root
// (WORKSTATION_MANAGED_ROOT, so no sudo ever runs) and a stand-in npm (PHW_NPM) only; an update runs on the
// case's own git origin and clone, never on this checkout.
// Each case (test/lifecycle/cases.js) runs its steps on a fresh HOME through `node <tree>/bin/phw.js`, on a
// copy of the tree with a synthetic provenance stamp (.workstation-archive), so both sides print the same.
// Each step records its exit code, stdout and stderr, and the case ends with the written file tree of the
// HOME and the admin root (content, mode, link-ness), all normalised. The live arm compares it all; the
// golden keeps the tree without content (forGolden below).
//   golden: each case runs on the head and is compared with the transcript recorded from the original
//           (macOS, where the transcripts were recorded: the installers' target lists differ per OS).
//   live:   where the base revision still holds global/workstation.py, the original runs beside the head on
//           the same case (macOS and Linux). PHW_UPDATE_GOLDEN=1 rewrites the transcripts from the original
//           side only. PHW_S24_LIVE_REQUIRED=1 turns a skip into a failure while the base still holds it.
// Both sides run their tree with the frozen method of test/golden/S24/inputs/method, so a later change to
// method/ does not move the goldens.
// The intended differences are in test/golden/S24/expected-differences.json, with reasons.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { readGolden, writeGolden, UPDATE } from '../helpers/golden.js';
import { throwawayHome, which } from '../helpers/home.js';
import { copyWorkingTree, snapshotTree, setRelease } from '../helpers/parity.js';
import { goldenName, differences as diffsOf, baseTree } from '../helpers/mcp-golden.js';
import { stripStream as stripMethodStream } from '../helpers/s700.js';
import { harnessPathOf, withoutEmptiedEtc, stripStream as withoutHarnesses } from '../helpers/s756.js';
import { played } from '../helpers/removed-args.js';
import { stripMcpStream } from '../helpers/s759.js';
import { CASES, git } from './cases.js';
import { load } from '../../src/render/method.js';
import { unifiedHunks } from '../../src/lib/unified-diff.js';
import { stubInstallers, stubEnv } from './stub-installers.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SLICE = 'S24';
const METHOD = path.join(ROOT, 'test', 'golden', SLICE, 'inputs', 'method');
const POSIX = process.platform !== 'win32';
const DARWIN = process.platform === 'darwin';
const NODE = process.execPath;
/** @type {Array<{ case: string[], stream: string[], base?: string, head: string, replace: string, why: string, observed?: boolean, pinned_by?: any }>} */
const expected = readGolden(SLICE, 'expected-differences.json');
const RECORDED = readGolden(SLICE, 'recorded-from.json');
const COMMIT = 'c'.repeat(40);
const TOOLS = ['node', 'python3', 'jq', 'git'];
/** The write journal under the state directory (#550): ~/.local/state, the project's directory, the journal, its run files. */
const JOURNAL = /^\.local\/state(\/personal-multi-harness-workstation-configuration(\/journal(\/[0-9]{8}T[0-9]{9}Z-[0-9]+\.jsonl)?)?)?$/;
const h = throwawayHome('lifecycle-golden');
// Development only: PHW_S24_ONLY=<case,...> plays (and with PHW_UPDATE_GOLDEN=1 records) those cases.
const ONLY = (process.env.PHW_S24_ONLY || '').split(',').filter(Boolean);
const PLAYED = CASES.filter((c) => !ONLY.length || ONLY.includes(c.name));
after(() => h.cleanup());

/** Why the cases cannot run here, or ''. */
export function missing() {
  if (!POSIX) return 'POSIX only: the throwaway trees of this suite are POSIX; Windows is not tested by CI';
  for (const t of TOOLS) if (!which(t)) return t + ' is not on PATH';
  return '';
}

/** @param {string} tree */
function archive(tree) {
  fs.writeFileSync(path.join(tree, '.workstation-archive'), 'commit: ' + COMMIT + '\ndescribe: v3.1.0\n');
}

/** A copy of a tree, stamped v3.1.0. @param {string} from @param {string} dest */
function copyTree(from, dest) {
  if (from === ROOT) copyWorkingTree(ROOT, dest);
  else fs.cpSync(from, dest, { recursive: true, verbatimSymlinks: true });
  // The method is a frozen input: every install brings it and the golden keeps each
  // installed path, so the checkout's own method/ would move the golden on every method change, and with
  // workstation.py retired the golden can no longer be re-recorded. Copied from origin/rc/next at b3c3b16,
  // the method the goldens hold, then brought to the form the renderer requires (#757: each commands/<name>.md
  // moved to skills/<name>/SKILL.md, every skill declares user-invocable; the paths are declared in
  // expected-differences.json). The S25 pattern, test/install/install-user-golden.test.js.
  fs.rmSync(path.join(dest, 'method'), { recursive: true, force: true });
  fs.cpSync(METHOD, path.join(dest, 'method'), { recursive: true });
  fs.rmSync(path.join(dest, '.git'), { recursive: true, force: true });
  // Both sides, the head's copy and the base's: the base tree already carries the head's release (extractRevision).
  assert.ok(setRelease(dest, RECORDED_RELEASE), 'no release to pin in ' + dest);
  archive(dest);
}

/**
 * The release the goldens hold. The lifecycle commands print the tree's own release ("==> phw <release> will
 * change this workstation"), so the checkout's release is a frozen input like method/ above: a version bump
 * would otherwise move the golden, which can no longer be re-recorded. It did on the release candidate
 * (PR #672): its merge ref carries main's bump commit, 10.1.1, and the golden arm failed on macOS. Every copy
 * this file plays, head or base, carries it.
 */
const RECORDED_RELEASE = '10.1.0';

/** @param {string} text @param {Array<[string, string]>} subs */
function normalise(text, subs) {
  let t = text.replaceAll('\r\n', '\n');
  for (const [a, b] of [...subs].sort((x, y) => y[0].length - x[0].length)) if (a) t = t.replaceAll(a, b);
  // The two sides' trees are different commits of the case's own repository.
  // #842: the brief's marker line names its profile, and the original took overlay/ when nothing named one, which the
  // runner now names (play); test/install/profile-memory.test.js holds both.
  t = t.replaceAll(/; profile: [^;\n]*(?=; release: )/g, '').replaceAll('overlay=repository ', 'overlay=<unset> ');
  return t.replaceAll(/(release: [^;\n]*; commit: )[0-9a-f]{40}/g, '$1<COMMIT>').replaceAll(/\(detached; was [0-9a-f]{7,40}\)/g, '(detached; was <COMMIT>)');
}

/** The PATH directory of a case: links to its tools and the stand-in npm. @param {string} dir */
function binDir(dir) {
  const bin = path.join(dir, 'bin');
  fs.mkdirSync(bin, { recursive: true });
  for (const t of TOOLS) fs.symlinkSync(t === 'node' ? NODE : /** @type {string} */ (which(t)), path.join(bin, t));
  const npm = path.join(dir, 'npm-stand-in');
  fs.writeFileSync(npm, '#!/bin/sh\nfor a in "$@"; do printf \'%s\\n\' "$a" >> "$NPM_LOG"; done\nexit "${NPM_EXIT:-0}"\n');
  fs.chmodSync(npm, 0o700);
  return bin;
}

/**
 * One case on one side: every step's exit code, stdout and stderr, and the written tree at the end.
 * @param {import('./cases.js').Case} c @param {string} from the phw tree (the head's ROOT, or the base's)
 */
function play(c, from) {
  const base = fs.mkdtempSync(path.join(h.dir, 'case-'));
  const home = path.join(base, 'home');
  const root = path.join(base, 'root');
  const tmp = path.join(base, 'tmp');
  for (const d of [home, root, tmp]) fs.mkdirSync(d, { recursive: true });
  const gitExe = /** @type {string} */ (which('git'));
  let tree = path.join(base, 'tree');
  /** @type {import('./cases.js').Where} */
  const w = { home, root, dir: base, tree, git: gitExe };
  if (c.layout === 'git') {
    const origin = path.join(base, 'origin');
    copyTree(from, origin);
    fs.rmSync(path.join(origin, '.workstation-archive'));
    git(w, origin, 'init', '-q');
    git(w, origin, 'add', '-A');
    git(w, origin, 'commit', '-q', '-m', 'base');
    git(w, origin, 'tag', 'v9.0.0');
    fs.appendFileSync(path.join(origin, 'global', 'AGENTS.md'), '\nline added in 9.1\n');
    git(w, origin, 'commit', '-q', '-am', 'next');
    git(w, origin, 'tag', 'v9.1.0');
    tree = path.join(base, 'clone');
    w.tree = tree;
    git(w, base, 'clone', '-q', origin, tree);
    git(w, tree, 'checkout', '-q', 'v9.0.0');
  } else {
    copyTree(from, tree);
    // A checkout to phw (package.json and .git), no repository to git.
    if (c.layout === 'checkout') fs.mkdirSync(path.join(tree, '.git'));
  }
  if (c.stub) stubInstallers(tree);
  fs.mkdirSync(path.join(base, 'overlay'));
  const bin = binDir(base);
  c.setup?.(w);
  /** @type {Array<[string, string]>} */
  const subs = [[fs.realpathSync(tree), '<ROOT>'], [tree, '<ROOT>'], [home, '<HOME>'], [root, '<ADMIN>'], [base, '<TMP>'], [NODE, '<NODE>'], [bin, '<BIN>']];
  /** @type {Record<string, unknown>} */
  const out = {};
  for (const [i, step] of c.steps.entries()) {
    step.pre?.(w);
    /** @type {Record<string, string>} */
    const env = { PATH: bin + ':/usr/bin:/bin', HOME: home, TMPDIR: tmp, WORKSTATION_MANAGED_ROOT: root, LANG: 'C.UTF-8', SHELL: '/bin/sh',
      NPM_LOG: path.join(base, 'npm-args'), GIT_CONFIG_NOSYSTEM: '1',
      // git never looks for a repository above the case's directory, so no step can reach another checkout.
      GIT_CEILING_DIRECTORIES: base };
    if (c.stub) Object.assign(env, stubEnv(base));
    for (const [k, v] of Object.entries({ ...(c.env || {}), ...(step.env || {}) })) env[k] = v.replaceAll('<NPM>', path.join(base, 'npm-stand-in'));
    const args = step.args.map((a) => (a === '<OVERLAY>' ? '--overlay=' + path.join(base, 'overlay') : a));
    const now = played(tree, args);
    // #842: a step that names no profile played on the original with this copy's overlay/: it is named here.
    const named = from === ROOT && !('WORKSTATION_OVERLAY' in env) ? { WORKSTATION_OVERLAY: 'repository' } : {};
    const p = spawnSync(NODE, now.argv, { env: { ...env, ...named, ...now.env }, cwd: base, encoding: 'utf8', timeout: 600000 });
    const label = 'step' + i + ' ' + step.args.join(' ');
    out[label] = { code: p.status };
    out[label + ' stdout'] = normalise(p.stdout, subs);
    out[label + ' stderr'] = normalise(p.stderr, subs);
    const recorded = step.post?.(w);
    if (recorded !== undefined) out[label + ' recorded'] = normalise(recorded, subs);
  }
  /** @type {Record<string, string>} */
  const files = {};
  for (const [label, dir] of /** @type {const} */ ([['home', home], ['admin', root]])) {
    const entries = snapshotTree(dir, subs);
    // #550 (ADR-0053): the install's write journal, one file per run named by its start and pid, whose digests
    // change with every rendered byte; it is left out here, with a ~/.local that holds nothing else, and held by
    // test/install/journal.test.js.
    const localElse = entries.some((e) => e.path.startsWith('.local/') && !JOURNAL.test(e.path));
    for (const e of entries) {
      if (JOURNAL.test(e.path) || (e.path === '.local' && !localElse)) continue;
      // npm's and the installers' own backups carry a timestamp in their name; their content is compared.
      files[label + '/' + e.path.replaceAll(/\d{8}T?\d{6}(\.\d+)?/g, '<STAMP>')] = e.kind + ' ' + e.mode + ' ' + e.data;
    }
  }
  out.files = files;
  // Each case copies the tree (a git case three times): free it now, not at the end of the file.
  fs.rmSync(base, { recursive: true, force: true });
  return out;
}

/**
 * The recorded side with every file an expected difference declares as the head's only (base ^<absent>$) named as
 * absent. The comparison visits the paths either side has, so one that neither has would pass unseen: the head must
 * write each declared path.
 * @param {string} name @param {Record<string, any>} base
 */
function withHeadOnly(name, base) {
  const files = expected.filter((e) => e.base === '^<absent>$' && e.case.includes(name)).flatMap((e) => e.stream)
    .filter((s) => s.startsWith('file ')).map((s) => [s.slice('file '.length), '<absent>']);
  return files.length ? { ...base, files: { ...Object.fromEntries(files), ...base.files } } : base;
}

/** Both sides without Codex and Kiro (#756) and without #759's MCP material. @param {string} t @param {string} s */
const stripStream = (t, s) => stripMcpStream(stripMethodStream(t, s), s);
/** @param {string} name @param {Record<string, any>} base @param {Record<string, any>} head */
const differences = (name, base, head) => diffsOf(expected, name, withHeadOnly(name, withoutEmptiedEtc(base, head)), head, stripStream);

/**
 * A transcript as the golden keeps it. The live arm compares the written files' content between the two
 * sides; the golden keeps each file's path, kind and mode, and a rendered file's sha256 as a placeholder,
 * so a later change to what the installers render (a deny-floor rule, the brief) does not read as a
 * change of phw install, which a deleted original could no longer re-record.
 * @param {Record<string, any>} t
 */
export function forGolden(t) {
  /** @type {Record<string, any>} */
  const out = {};
  for (const [k, v] of Object.entries(t)) {
    if (k === 'files') out.files = Object.fromEntries(Object.entries(v).map(([f, e]) => [f, String(e).split(' ').slice(0, 2).join(' ')]));
    else out[k] = typeof v === 'string' ? v.replaceAll(/sha256: [0-9a-f]{64}/g, 'sha256: <SHA256>') : v;
  }
  return out;
}
/** One difference as its title and the lines that differ, with their line numbers. @param {string} d */
function differing(d) {
  const [title, was, now] = d.split(/\n--- (?:original|head)\n/);
  return title + '\n' + unifiedHunks((was ?? '') + '\n', (now ?? '') + '\n', 0);
}
// Development only: PHW_S24_DIFF_FILE=<path> also writes the differences found there, in full.
/** @param {string[]} diffs */
const report = (diffs) => {
  if (process.env.PHW_S24_DIFF_FILE && diffs.length) fs.writeFileSync(process.env.PHW_S24_DIFF_FILE, diffs.join('\n\n=====\n\n'));
  assert.equal(diffs.length, 0, diffs.map(differing).join('\n'));
};

test('every case has a golden transcript, every golden a case, and every expected difference names a case and says why', () => {
  const names = new Set(CASES.map((c) => c.name));
  assert.equal(names.size, CASES.length, 'case names are unique');
  const dir = path.join(ROOT, 'test', 'golden', SLICE, 'transcripts');
  for (const n of names) assert.ok(fs.existsSync(path.join(dir, n + '.json')), 'no golden for ' + n);
  for (const f of fs.readdirSync(dir)) assert.ok(names.has(f.replace(/\.json$/, '')), 'golden without a case: ' + f);
  for (const e of expected) {
    for (const n of e.case) assert.ok(n === '*' || names.has(n), 'unknown case ' + n);
    assert.ok(e.why && e.why.length > 40, 'an expected difference states why');
    assert.doesNotThrow(() => new RegExp(e.head));
    // A residual (observed: false) is a difference no transcript shows; it names the test that pins it.
    if (e.observed === false) {
      assert.deepEqual(e.stream, ['residual'], 'a residual matches no stream');
      const file = path.join(ROOT, e.pinned_by.file);
      assert.ok(fs.existsSync(file), 'no such test file ' + e.pinned_by.file);
      assert.ok(fs.readFileSync(file, 'utf8').includes("test('" + e.pinned_by.test + "'"), 'no test named ' + e.pinned_by.test + ' in ' + e.pinned_by.file);
    }
  }
  assert.equal(expected.filter((e) => e.observed === false).length, 4, 'the four residuals of PR #542');
});

// The transcripts are macOS's, and that arm runs there only: what #756 leaves out of them is checked on every system.
test('#756 leaves out of the recorded admin files the two harnesses\' own paths and an emptied admin/etc, and nothing else', () => {
  const gone = new Set();
  const kept = new Set();
  for (const c of CASES) {
    const was = readGolden(SLICE, goldenName(c.name));
    const files = Object.keys(was.files || {});
    // The head: the recorded files without either harness's, and without a directory only they were in.
    const mine = files.filter((f) => !harnessPathOf(f) && !(f === 'admin/etc' && files.every((x) => !x.startsWith('admin/etc/') || harnessPathOf(x))));
    const head = { ...was, files: Object.fromEntries(mine.map((f) => [f, was.files[f]])) };
    assert.deepEqual(diffsOf([], c.name, withoutEmptiedEtc(was, head), head, stripStream), [], c.name);
    for (const f of files) if (f.startsWith('admin/')) (mine.includes(f) ? kept : gone).add(f);
  }
  const kiro = 'admin/Library/Application Support/Kiro';
  assert.deepEqual([...gone].sort(), [kiro, kiro + '/managed-settings.json', 'admin/etc', 'admin/etc/codex', 'admin/etc/codex/requirements.toml']);
  assert.ok([...kept].some((f) => f.includes('/ClaudeCode/managed-settings.d/')), 'control: Claude Code\'s file is compared');
  assert.ok([...kept].some((f) => f.includes('/personal-multi-harness-workstation-configuration/')), 'control: phw\'s own files are compared');
});

// The golden arm below is macOS only, so the frozen method it installs is checked here on every system.
test('the frozen method is one the renderer accepts, and its files are the recorded ones but for the declared moves', () => {
  const { skills, agents } = load(METHOD, 'method', process.platform);
  const inMethod = (/** @type {string} */ f) => /^home\/\.claude\/(?:agents|commands|skills)(?:\/|$)/.test(f);
  /** @type {Record<string, string>} */
  const head = { 'home/.claude/agents': 'dir 755', 'home/.claude/skills': 'dir 755' };
  for (const n of agents.keys()) head['home/.claude/agents/' + n + '.md'] = 'file 644';
  for (const n of skills.keys()) Object.assign(head, { ['home/.claude/skills/' + n]: 'dir 755', ['home/.claude/skills/' + n + '/SKILL.md']: 'file 644' });
  const was = Object.fromEntries(Object.entries(readGolden(SLICE, goldenName('install-user-layer')).files).filter(([f]) => inMethod(f)));
  // Without stripStream's method rule, which takes these very files out of the golden arm (#751).
  const diffs = (/** @type {Record<string, string>} */ files) => diffsOf(expected, 'install-user-layer', withHeadOnly('install-user-layer', { files: was }), { files }, withoutHarnesses);
  assert.deepEqual(diffs(head), []);
  const { 'home/.claude/skills/handoff/SKILL.md': _, ...without } = head;
  assert.equal(diffs(without).length, 1, 'a moved skill the head does not write');
  assert.equal(diffs({ ...head, 'home/.claude/commands/handoff.md': 'file 644' }).length, 1, 'a command file the head still writes');
  assert.equal(diffs({ ...head, 'home/.claude/commands/other.md': 'file 644' }).length, 1, 'a command file nothing declares');
});

test('#756 keeps admin/etc in the comparison when anything else is under it, or the head has it too', () => {
  const codex = { 'admin/etc': 'dir 755', 'admin/etc/codex': 'dir 755', 'admin/etc/codex/requirements.toml': 'file 644' };
  const diffs = (/** @type {any} */ was, /** @type {any} */ now) => diffsOf([], 'x', withoutEmptiedEtc({ files: was }, { files: now }), { files: now }, stripStream).length;
  assert.equal(diffs(codex, {}), 0);
  assert.equal(diffs({ ...codex, 'admin/etc/claude-code': 'dir 755' }, {}), 2, 'both the directory and the other path');
  assert.equal(diffs(codex, { 'admin/etc': 'dir 700' }), 1, 'a changed mode is still seen');
  assert.equal(diffs({ 'admin/etc': 'dir 755' }, {}), 1, 'an empty one no harness explains');
  assert.equal(diffs({}, { 'admin/etc': 'dir 755' }), 1, 'one only the head has');
  assert.equal(diffs({ 'admin/Library/Application Support/Kiro/other.json': 'file 644', 'admin/Library/Application Support/KiroX': 'dir 755' }, {}), 2);
});

test('golden: the Node lifecycle commands match the transcripts of workstation.py', { skip: (!DARWIN && 'the transcripts were recorded on macOS; these cases run in CI on the release candidate only') || missing() || (UPDATE && 'PHW_UPDATE_GOLDEN=1') }, () => {
  /** @type {string[]} */
  const diffs = [];
  for (const c of PLAYED) diffs.push(...differences(c.name, readGolden(SLICE, goldenName(c.name)), forGolden(play(c, ROOT))));
  report(diffs);
});

test('live: the lifecycle commands of the base revision\'s workstation.py, side by side with the head', (t) => {
  const why = missing();
  const py = which('python3');
  const version = py ? spawnSync(py, ['-c', 'import platform; print(platform.python_version())'], { encoding: 'utf8' }).stdout.trim() : '';
  const holds = why || (version !== RECORDED.cpython && 'needs CPython ' + RECORDED.cpython + ' (found ' + (version || 'none') + ')') || '';
  const base = holds || baseTree({ root: ROOT, dir: h.dir, holds: path.join('global', 'workstation.py') });
  if (!path.isAbsolute(base)) {
    if (process.env.PHW_S24_LIVE_REQUIRED === '1' && !base.includes('has merged')) assert.fail('the live arm is required here: ' + base);
    t.skip(base);
    return;
  }
  /** @type {string[]} */
  const diffs = [];
  for (const c of PLAYED) {
    const was = play(c, base);
    if (UPDATE) {
      assert.ok(DARWIN, 'the transcripts are recorded on macOS');
      writeGolden(SLICE, goldenName(c.name), forGolden(was));
    }
    diffs.push(...differences(c.name, was, play(c, ROOT)));
  }
  report(diffs);
});
