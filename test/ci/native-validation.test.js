// native-validation (#758, ADR-0075), .github/scripts/native-validation.js. The decisions run against a stand-in
// for npm and for Claude Code; the real ones run in the native-validation job of tests.yml, on every pull request.
import '../helpers/isolate.js';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { CAUGHT, KINDS, MISSED, ROOT, SOUND, check, installArgs, realTools, validatorEnv } from '../../.github/scripts/native-validation.js';

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'mhw-758-native-'));
after(() => fs.rmSync(work, { recursive: true, force: true }));

/** Every Markdown file under dir. @param {string} dir @returns {string[]} */
const files = (dir) => fs.readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.md')).map((f) => path.join(dir, f));

/**
 * A stand-in validator: refuses a file with no description line or an unclosed quoted name.
 * @param {string} dir @param {(file: string) => boolean} [reads]
 */
function strict(dir, reads = () => true) {
  const bad = files(path.join(dir, '.claude')).filter(reads).filter((f) => {
    const text = fs.readFileSync(f, 'utf8').replaceAll('\r\n', '\n');
    return text.startsWith('---\n') && (!/^description:/m.test(text) || /^name: "[^"]*$/m.test(text));
  });
  return { ok: !bad.length, output: bad.join('\n') };
}

/**
 * @param {{ latest?: (dir: string) => { ok: boolean, output: string }, old?: (dir: string) => { ok: boolean, output: string }, install?: (spec: string) => void, edit?: (dir: string) => void }} o
 */
function run({ latest = strict, old = strict, install = () => {}, edit = () => {} } = {}) {
  const dir = fs.mkdtempSync(path.join(work, 's-'));
  const root = fs.mkdtempSync(path.join(work, 'r-'));
  fs.cpSync(path.join(ROOT, 'method'), path.join(root, 'method'), { recursive: true });
  edit(root);
  /** @type {string[]} */
  const lines = [];
  /** @type {string[]} */
  const specs = [];
  const code = check({
    root, dir, reviewed: '2.0.0',
    tools: {
      install: (spec) => {
        specs.push(spec);
        install(spec);
        return { version: spec === 'latest' ? '2.0.1' : spec, bin: spec };
      },
      validate: (bin, d) => (bin === 'latest' ? latest : old)(d),
      log: (l) => lines.push(l),
    },
  });
  return { code, out: lines.join('\n'), specs, dir };
}
/** @param {string} root */
const breakSkill = (root) => {
  const f = path.join(root, 'method', 'skills', 'github-actions', 'SKILL.md');
  fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace(/^description:/m, 'x:'));
};

describe('the check', () => {
  test('passes a sound method, on the latest version only, and leaves no planted file', () => {
    const r = run();
    assert.equal(r.code, 0, r.out);
    assert.deepEqual(r.specs, ['latest']);
    for (const d of CAUGHT) assert.ok(r.out.includes('refuses, under ' + d.kind + ': ' + d.what), r.out);
    for (const d of MISSED) assert.ok(r.out.includes('does NOT refuse, under ' + d.kind + ': ' + d.what), r.out);
    assert.equal(files(r.dir).filter((f) => f.includes('mhw-planted')).length, 0);
    for (const kind of KINDS) assert.ok(fs.existsSync(path.join(r.dir, '.claude', kind)), kind);
  });
  test('a defect both versions refuse is the pull request\'s', () => {
    const r = run({ edit: breakSkill });
    assert.equal(r.code, 1);
    assert.match(r.out, /refused by Claude Code 2\.0\.1 and by 2\.0\.0; fix the file/);
    assert.doesNotMatch(r.out, /UPSTREAM/);
    assert.deepEqual(r.specs, ['latest', '2.0.0']);
  });
  test('a method only the latest version refuses: the validator changed, and the pull request is not cleared', () => {
    const r = run({ latest: () => ({ ok: false, output: 'new rule' }) });
    assert.equal(r.code, 3);
    assert.match(r.out, /Claude Code 2\.0\.1 refuses what 2\.0\.0 accepts, so its validator changed/);
    assert.match(r.out, /If this pull request added or changed the file named above, fix it here\. If not, the cause is UPSTREAM/);
    assert.doesNotMatch(r.out, /not (?:this|the method in this) pull request/);
    assert.match(r.out, /new rule/);
  });
  test('an install that fails is upstream\'s; a failed comparison claims nothing', () => {
    const none = run({ install: () => { throw new Error('404'); } });
    assert.equal(none.code, 3);
    assert.match(none.out, /UPSTREAM.*could not be installed: 404/);
    const half = run({ edit: breakSkill, install: (spec) => { if (spec !== 'latest') throw new Error('404'); } });
    assert.equal(half.code, 1);
    assert.match(half.out, /is not known/);
  });
  test('a validator that stops reading any one kind is not a green', () => {
    for (const kind of KINDS) {
      const r = run({ latest: (dir) => strict(dir, (f) => !f.includes(path.join('.claude', kind))) });
      assert.equal(r.code, 3, kind);
      assert.match(r.out, new RegExp('no longer refuses broken YAML under ' + kind));
    }
  });
  test('a refusal that does not name the planted file, or of a sound one, is not a green', () => {
    const vague = run({ latest: (dir) => ({ ok: strict(dir).ok, output: 'something' }) });
    assert.equal(vague.code, 3);
    const talks = run({ latest: () => ({ ok: true, output: 'read mhw-planted' }) });
    assert.equal(talks.code, 3);
    const harsh = run({ latest: (dir) => ({ ok: !files(dir).some((f) => f.includes('mhw-planted')), output: 'no' }) });
    assert.match(harsh.out, /refuses a sound planted file under skills/);
  });
  test('every kind has a control and its two required refusals', () => {
    assert.deepEqual(SOUND.map((d) => d.kind), [...KINDS]);
    for (const kind of KINDS) assert.equal(CAUGHT.filter((d) => d.kind === kind).length, 2);
  });
});

describe('the exposure', () => {
  test('npm runs no install script and the validator inherits nothing but PATH', () => {
    const args = installArgs('/d', 'latest');
    assert.ok(args.includes('--ignore-scripts'));
    assert.equal(args.at(-1), '@anthropic-ai/claude-code@latest');
    assert.deepEqual(Object.keys(validatorEnv('/h')).sort(), ['CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC', 'DISABLE_AUTOUPDATER', 'HOME', 'PATH']);
    assert.equal(validatorEnv('/h').HOME, '/h');
  });
  test('its job is one delivery-ci needs, read-only, with no secret and no later step of ours', () => {
    const yml = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'tests.yml'), 'utf8').replaceAll('\r\n', '\n');
    assert.ok(/^ {4}needs: \[([^\]]*)\]/m.exec(yml)?.[1].split(',').map((s) => s.trim()).includes('native-validation'));
    const job = /^ {2}native-validation:\n([\s\S]*?)(?=^ {2}[a-z#])/m.exec(yml)?.[1] ?? '';
    assert.match(job, /^ {4}permissions:\n {6}contents: read\n {4}steps:$/m);
    assert.match(job, /persist-credentials: false/);
    assert.doesNotMatch(job, /\$\{\{|continue-on-error/);
    assert.match(job, /run: node \.github\/scripts\/native-validation\.js\n*$/);
  });
});

// The real tools against a stand-in npm on PATH, which installs a stand-in claude; both record how they were run.
describe('the real tools', { skip: process.platform === 'win32' && 'the stand-ins are POSIX executables; the job runs on Linux' }, () => {
  /** @param {{ audit?: number, install?: number, claude?: number }} [exits] */
  function standIns({ audit = 0, install = 0, claude = 0 } = {}) {
    const dir = fs.mkdtempSync(path.join(fs.realpathSync(work), 't-'));
    const log = path.join(dir, 'log');
    const record = "const fs = require('node:fs'), path = require('node:path');\nfs.appendFileSync(" + JSON.stringify(log)
      + ", JSON.stringify({ tool: path.basename(__filename), args: process.argv.slice(2), env: process.env, cwd: process.cwd() }) + '\\n');\n";
    const shebang = '#!' + process.execPath + '\n';
    const claudeText = shebang + record + "console.log('claude spoke');\nprocess.exit(" + claude + ');\n';
    fs.mkdirSync(path.join(dir, 'bin'));
    fs.writeFileSync(path.join(dir, 'bin', 'npm'), shebang + record + `
const args = process.argv.slice(2);
if (args[0] === 'audit') process.exit(${audit});
if (${install}) process.exit(${install});
const scope = path.join(args[args.indexOf('--prefix') + 1], 'node_modules', '@anthropic-ai');
const native = path.join(scope, 'claude-code-' + process.platform + '-' + process.arch);
fs.mkdirSync(path.join(scope, 'claude-code'), { recursive: true });
fs.mkdirSync(native);
fs.writeFileSync(path.join(scope, 'claude-code', 'package.json'), '{"version":"9.9.9"}');
fs.writeFileSync(path.join(native, 'claude'), ${JSON.stringify(claudeText)}, { mode: 0o755 });
`, { mode: 0o755 });
    /** @template T @param {(t: ReturnType<typeof realTools>) => T} act */
    const during = (act) => {
      const before = process.env.PATH;
      process.env.PATH = path.join(dir, 'bin');
      process.env.MHW_JOB_VARIABLE = 'of the job';
      try {
        return act(realTools(dir));
      } finally {
        process.env.PATH = before;
        delete process.env.MHW_JOB_VARIABLE;
      }
    };
    /** @returns {Array<{ tool: string, args: string[], env: Record<string, string>, cwd: string }>} */
    const calls = () => fs.readFileSync(log, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    return { dir, during, calls };
  }

  test('install runs npm with no install script, then audits the latest at high; the recorded version is not audited', () => {
    const s = standIns();
    const got = s.during((t) => [t.install('latest'), t.install('2.0.0')]);
    assert.deepEqual(got.map((g) => g.version), ['9.9.9', '9.9.9']);
    const [latest, old] = ['claude-latest', 'claude-2.0.0'].map((n) => path.join(s.dir, n));
    assert.deepEqual(s.calls().map((c) => c.args), [
      installArgs(latest, 'latest'), ['audit', '--prefix', latest, '--audit-level=high'], installArgs(old, '2.0.0'),
    ]);
  });
  test('a failed install or audit stops the check', () => {
    assert.throws(() => standIns({ install: 1 }).during((t) => t.install('latest')), /npm install failed/);
    assert.throws(() => standIns({ audit: 1 }).during((t) => t.install('latest')), /npm audit failed/);
  });
  test('the validator is run strict, in the stage, with none of the job\'s variables and a home of its own', () => {
    const s = standIns();
    const answer = s.during((t) => t.validate(t.install('latest').bin, s.dir));
    assert.deepEqual(answer, { ok: true, output: 'claude spoke\n' });
    const run1 = /** @type {ReturnType<typeof s.calls>[number]} */ (s.calls().at(-1));
    assert.equal(run1.tool, 'claude');
    assert.deepEqual(run1.args, ['plugin', 'validate', '--strict', s.dir]);
    assert.equal(run1.cwd, s.dir);
    assert.equal(run1.env.MHW_JOB_VARIABLE, undefined);
    assert.ok(run1.env.HOME.startsWith(path.join(s.dir, 'home-')), run1.env.HOME);
    assert.equal(s.calls()[0].env.MHW_JOB_VARIABLE, 'of the job'); // the control: npm does inherit it
  });
  test('a validator that exits non-zero is a refusal, with its words', () => {
    const s = standIns({ claude: 1 });
    assert.deepEqual(s.during((t) => t.validate(t.install('latest').bin, s.dir)), { ok: false, output: 'claude spoke\n' });
  });
});
