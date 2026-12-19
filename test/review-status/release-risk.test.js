// Issue #699: the release candidate's risk rule fails safe. `.github/scripts/release-risk.js` computes the
// import closure the `scm` rule names; whatever it cannot read or compute makes the candidate high risk
// (the harness-engineer lens advisory on PR #707). Each case runs the script as a process against a
// throwaway git repository: a trunk carrying the rule and an integration branch carrying the candidate.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { specifiers, parseRule, classify } from '../../.github/scripts/release-risk.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SCRIPT = path.join(ROOT, '.github', 'scripts', 'release-risk.js');
const cleanups = /** @type {Array<() => void>} */ ([]);
after(() => cleanups.forEach((c) => c()));

const RULE = {
  rule: 'release-risk',
  'high-risk-labels': ['semver:major'],
  'high-risk-paths': { 'deny floor': ['global/'], hooks: ['src/hooks/'] },
  'load-closure-of': ['src/hooks/', 'src/render/floor.js'],
};
/** @param {unknown} rule */
const skill = (rule) => '# scm\n\n```release-risk-rule\n' + JSON.stringify(rule, null, 2) + '\n```\n';

/**
 * A throwaway repository: `main` carries the rule and the tree; `next` carries the candidate's change.
 * @param {Record<string, string | null>} change a path's new text, or null to delete it
 * @param {{ rule?: string, tree?: Record<string, string> }} [o]
 */
function repo(change, o = {}) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'mhw-699-risk-')));
  cleanups.push(() => fs.rmSync(dir, { recursive: true, force: true }));
  const git = (/** @type {string[]} */ ...args) => {
    const r = spawnSync('git', ['-C', dir, '-c', 'user.name=t', '-c', 'user.email=t@example.invalid', ...args], { encoding: 'utf8' });
    assert.equal(r.status, 0, args.join(' ') + ': ' + r.stderr);
  };
  const write = (/** @type {Record<string, string | null>} */ files) => {
    for (const [rel, body] of Object.entries(files)) {
      const f = path.join(dir, rel);
      if (body === null) fs.rmSync(f);
      else {
        fs.mkdirSync(path.dirname(f), { recursive: true });
        fs.writeFileSync(f, body);
      }
    }
  };
  git('init', '-q', '-b', 'main');
  write({
    'method/skills/scm/SKILL.md': o.rule ?? skill(RULE),
    'global/deny-floor.conf': 'cmd sudo\n',
    'src/hooks/check.js': "import { clean } from '../lib/clean.js';\nexport const c = clean;\n",
    'src/lib/clean.js': "import './side.js';\nexport const clean = 1;\n",
    'src/lib/side.js': 'export {};\n',
    'src/render/floor.js': "/** @typedef {import('../lib/types.js').T} T */\nexport * from '../lib/shared.js';\n",
    'src/lib/types.js': 'export {};\n',
    'src/lib/shared.js': "import fs from 'node:fs';\nexport const s = fs;\n",
    'src/other.js': 'export const o = 1;\n',
    'README.md': 'readme\n',
    ...(o.tree || {}),
  });
  git('add', '-A');
  git('commit', '-q', '-m', 'base');
  git('checkout', '-q', '-b', 'next');
  write(change);
  git('add', '-A');
  git('commit', '-q', '-m', 'candidate');
  return dir;
}

/** @param {string} dir @param {string[]} [labels] */
function run(dir, labels = ['semver:minor']) {
  const p = spawnSync(process.execPath, [SCRIPT, ...labels.map((l) => '--label=' + l), '--base=main', '--head=next'], { cwd: dir, encoding: 'utf8' });
  return { code: p.status, lines: p.stdout.split('\n').filter(Boolean), err: p.stderr };
}

test('a candidate touching nothing high is low, and exits 0', () => {
  const r = run(repo({ 'README.md': 'changed\n', 'src/other.js': 'export const o = 2;\n' }));
  assert.deepEqual(r.lines, ['release-risk: low'], r.err);
  assert.equal(r.code, 0);
});

test('a path, a label and a file reached only through the closure each make it high', () => {
  let r = run(repo({ 'global/deny-floor.conf': 'cmd rm\n' }));
  assert.deepEqual(r.lines, ['release-risk: high', 'deny floor: global/deny-floor.conf']);
  assert.equal(r.code, 1);
  r = run(repo({ 'README.md': 'x\n' }), ['semver:major']);
  assert.deepEqual(r.lines, ['release-risk: high', 'label semver:major']);
  // side.js is reached by a side-effect import, types.js by a JSDoc type import, shared.js by an export-from.
  for (const f of ['src/lib/side.js', 'src/lib/types.js', 'src/lib/shared.js', 'src/lib/clean.js']) {
    r = run(repo({ [f]: 'export const changed = 1;\n' }));
    assert.deepEqual(r.lines, ['release-risk: high', 'import closure: ' + f], f);
  }
});

test('what it cannot compute is high: it fails safe, never open', () => {
  /** @type {Array<[string, string, ReturnType<typeof run>]>} */
  const cases = [
    ['a relative import that resolves to no file at the head', 'src/lib/gone.js',
      run(repo({ 'src/lib/clean.js': "import './gone.js';\nexport const clean = 1;\n", 'README.md': 'x\n' }))],
    ['a dynamic import whose argument is not a literal', 'not a string literal',
      run(repo({ 'src/lib/side.js': 'const n = "./x.js";\nawait import(n);\n' }))],
    ['a root that names nothing at the head', 'src/render/floor.js',
      run(repo({ 'src/render/floor.js': null }))],
    ['a directory root with no .js file at the head', 'holds no .js file',
      run(repo({ 'README.md': 'x\n' }, { rule: skill({ ...RULE, 'load-closure-of': ['docs/'] }) }))],
    ['no rule block on the trunk', '0 release-risk-rule blocks',
      run(repo({ 'README.md': 'x\n' }, { rule: '# scm\n' }))],
    ['a malformed rule block on the trunk', 'not in the form scm states',
      run(repo({ 'README.md': 'x\n' }, { rule: skill({ ...RULE, 'load-closure-of': [] }) }))],
    ['no label given', 'labels were not given', run(repo({ 'README.md': 'x\n' }), [])],
  ];
  for (const [name, why, r] of cases) {
    assert.equal(r.lines[0], 'release-risk: high', name);
    assert.ok(r.lines.slice(1).some((l) => l.startsWith('cannot compute, so high: ') && l.includes(why)), name + '\n' + r.lines.join('\n'));
    assert.equal(r.code, 1, name);
  }
});

test('the rule is read from the trunk: a candidate that loosens it is judged by the trunk\'s', () => {
  const loose = skill({ ...RULE, 'high-risk-paths': { 'deny floor': ['nothing/'], hooks: ['nothing/'] } });
  const r = run(repo({ 'method/skills/scm/SKILL.md': loose, 'global/deny-floor.conf': 'cmd rm\n' }));
  assert.deepEqual(r.lines, ['release-risk: high', 'deny floor: global/deny-floor.conf']);
});

test('a usage error and an unreadable ref are high', () => {
  const dir = repo({ 'README.md': 'x\n' });
  let p = spawnSync(process.execPath, [SCRIPT, '--nope'], { cwd: dir, encoding: 'utf8' });
  assert.equal(p.status, 2);
  assert.equal(p.stdout.split('\n')[0], 'release-risk: high');
  p = spawnSync(process.execPath, [SCRIPT, '--label=semver:minor', '--base=main', '--head=missing'], { cwd: dir, encoding: 'utf8' });
  assert.equal(p.status, 1);
  assert.match(p.stdout, /^release-risk: high\ncannot compute, so high: git /);
});

test('the pieces: specifiers, the rule parser and classify never throw', () => {
  assert.deepEqual(specifiers("import a from './a.js';\nexport { b } from \"../b.js\";\nimport './c.js';\nimport x from 'node:fs';\nimport('./d.js');", 'f'),
    ['./a.js', '../b.js', './c.js', './d.js']);
  assert.throws(() => specifiers('import(`./${n}`)', 'f'), /not a string literal/);
  assert.throws(() => parseRule('```release-risk-rule\n{}\n```\n```release-risk-rule\n{}\n```'), /2 release-risk-rule blocks/);
  const r = classify({ ruleText: () => { throw new Error('boom'); }, labels: ['x'], paths: () => [], readAt: () => null, listAt: () => [] });
  assert.deepEqual(r, { risk: 'high', reasons: ['cannot compute, so high: boom'] });
});

test('scm names the script and states that an uncomputable closure is high', () => {
  const scm = fs.readFileSync(path.join(ROOT, 'method', 'skills', 'scm', 'SKILL.md'), 'utf8').split(/\s+/).join(' ');
  assert.ok(scm.includes('node .github/scripts/release-risk.js --label=<label>'));
  assert.ok(scm.includes('**When the closure cannot be computed, the release candidate is high risk**'));
});
