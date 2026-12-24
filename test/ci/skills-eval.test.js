// skills-eval (#758, ADR-0062): the workflow that must stay silent without the owner's token, and the comparison that must
// never read a run that failed as a worse skill, nor a missing one as a pass. Claude Code is a stand-in here; no test calls a model.
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { CASES, MAX_USD, RUNS, TOKEN, caseNames, evalArgs, judge, prepare, run } from '../../.github/scripts/skills-eval.js';
import { ROOT, read } from '../helpers/method-home.js';
import { onPath } from '../../src/lib/onpath.js';

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'mhw-758-eval-'));
after(() => fs.rmSync(work, { recursive: true, force: true }));
const YAML = read(path.join(ROOT, '.github/workflows/skills-eval.yml')).replaceAll('\r\n', '\n');
const CODE = YAML.split('\n').filter((l) => !/^\s*#/.test(l)).join('\n');
const [, TOKEN_JOB, EVAL_JOB] = CODE.split(/^ {2}(?=(?:token|skills-eval):$)/m);
/** The job's steps. @param {string} job */
const steps = (job) => job.split('\n    steps:\n')[1].split(/^ {6}- /m).slice(1);

describe('the workflow', () => {
  test('it runs on a pull request, never on pull_request_target, with no permission but reading', () => {
    assert.match(CODE, /\non:\n {2}pull_request:\n {4}branches: \[main, rc\/next\]\n\npermissions: \{\}\n/);
    assert.doesNotMatch(CODE, /pull_request_target|workflow_run|workflow_dispatch|issue_comment/);
    assert.doesNotMatch(TOKEN_JOB, /permissions:/);
    assert.deepEqual([...EVAL_JOB.matchAll(/permissions:\n((?: {6}.*\n)+)/g)].map((m) => m[1]), ['      contents: read\n']);
    assert.doesNotMatch(CODE, /upload-artifact|continue-on-error|inherit/);
  });

  test('every action is pinned to a commit, the one that tests.yml pins', () => {
    const uses = [...CODE.matchAll(/uses: (\S+)/g)].map((m) => m[1]);
    assert.equal(uses.length, 2);
    const known = read(path.join(ROOT, '.github/workflows/tests.yml'));
    for (const u of uses) {
      assert.match(u, /^[\w./-]+@[0-9a-f]{40}$/);
      assert.ok(known.includes('uses: ' + u), u);
    }
    assert.match(EVAL_JOB, /persist-credentials: false/);
  });

  test('the evaluation is skipped without the token, and for a fork', () => {
    assert.match(EVAL_JOB, /\n {4}needs: token\n {4}if: needs\.token\.outputs\.present == 'true' && github\.event\.pull_request\.head\.repo\.full_name == github\.repository\n/);
  });

  test('the token reaches one step, and the lookup reads only whether it exists', () => {
    assert.equal(CODE.match(/secrets\./g)?.length, 2);
    assert.match(TOKEN_JOB, new RegExp("PRESENT: \\$\\{\\{ secrets\\." + TOKEN + " != '' \\}\\}"));
    const holding = steps(EVAL_JOB).filter((s) => s.includes('secrets.'));
    assert.equal(holding.length, 1);
    assert.match(holding[0], /skills-eval\.js run /);
    assert.ok(holding[0].includes(TOKEN + ': ${{ secrets.' + TOKEN + ' }}'));
    // Nothing from the event is written into a shell line.
    for (const s of [...steps(TOKEN_JOB), ...steps(EVAL_JOB)]) assert.doesNotMatch(s.slice(s.indexOf('run:')), /\$\{\{/);
  });

  test('the lookup says that nothing was evaluated, and its name does not claim otherwise', () => {
    assert.match(TOKEN_JOB, /name: skills-eval token lookup \(evaluates nothing\)/);
    const block = /run: \|\n((?: {10}.*\n?)+)/.exec(TOKEN_JOB);
    assert.ok(block);
    /** @param {string} present @param {string} same */
    const say = (present, same) => {
      const out = path.join(work, 'out');
      fs.writeFileSync(out, '');
      const p = spawnSync('bash', ['-e', '-c', block[1].replace(/^ {10}/gm, '')], {
        env: { PATH: process.env.PATH ?? '', PRESENT: present, SAME_REPOSITORY: same, GITHUB_OUTPUT: out, GITHUB_STEP_SUMMARY: path.join(work, 'summary') }, encoding: 'utf8' });
      assert.equal(p.status, 0, p.stderr);
      return p.stdout + fs.readFileSync(out, 'utf8');
    };
    assert.match(say('false', 'true'), /did NOT run: the secret \w+ does not exist[\s\S]*present=false/);
    assert.match(say('false', 'false'), /did NOT run: this pull request comes from a fork/);
    assert.match(say('true', 'true'), /The token exists[\s\S]*present=true/);
  });

  test('it is not required while a skip would count as passed', () => {
    assert.ok(!read(path.join(ROOT, 'global/github-repo-settings.json')).includes('skills-eval'));
  });
});

describe('the cases', () => {
  const names = caseNames(ROOT);
  test('quality-gate and github have the first ones, each with a grader on the answer and one on the skill', () => {
    assert.ok(names.filter((n) => n.startsWith('github-')).length >= 5 && names.filter((n) => n.startsWith('quality-gate-')).length >= 3, names.join());
    for (const n of names) {
      const dir = path.join(ROOT, CASES, n);
      const prompt = read(path.join(dir, 'prompt.md'));
      // The skill alone: with a file or a command, the agent under test could read the token of its own process.
      assert.match(prompt, /^allowed_tools: \[Skill\]$/m, n);
      for (const tool of ['Agent', 'Bash', 'Edit', 'Glob', 'Grep', 'Read', 'WebFetch', 'WebSearch', 'Write']) assert.match(prompt, new RegExp('^disallowed_tools: .*\\b' + tool + '\\b', 'm'), n);
      const graders = fs.readdirSync(path.join(dir, 'graders'));
      assert.ok(graders.includes('skill-fired.md') && graders.length >= 2, n);
      const skill = n.startsWith('github-') ? 'github' : 'quality-gate';
      assert.ok(read(path.join(dir, 'graders', 'skill-fired.md')).includes('?' + skill + '"'), n);
    }
  });
});

/** @typedef {import('../../.github/scripts/skills-eval.js').Doc} Doc */
const plan = { version: '1.2.3', bin: '', cases: ['a', 'b'], same: false };
/** @param {Record<string, number>} scores @returns {Doc} */
const doc = (scores) => ({ partial: false, costUsd: 1.5, cases: Object.entries(scores).map(([name, score]) => ({ name, aggregates: { score }, arms: { with: Array.from({ length: RUNS }, () => ({ error: null })) } })) });

describe('the comparison', () => {
  test('worse is more than one run of a case; less is printed and passes', () => {
    const at = (/** @type {number} */ a) => judge(plan, doc({ a, b: 1 }), doc({ a: 1, b: 1 }));
    assert.equal(at(1).code, 0);
    assert.equal(at(2 / 3).code, 0);
    assert.match(at(2 / 3).lines.join('\n'), /^lower a: 1\.00 -> 0\.67 \(within one run\)$/m);
    assert.equal(at(0.6).code, 1);
    assert.match(at(0.6).lines.join('\n'), /^WORSE a[\s\S]*::error::skills-eval: 1 of 2 cases are worse/m);
    // The mean hides it: one case better, one worse.
    assert.equal(judge(plan, doc({ a: 0, b: 1 }), doc({ a: 1, b: 0 })).code, 1);
    assert.match(judge(plan, doc({ a: 0, b: 1 }), doc({ a: 0, b: 1 })).lines.join('\n'), /^dead {2}a/m);
  });

  test('the same method on both sides is not compared, and says so', () => {
    const r = judge({ ...plan, same: true }, doc({ a: 0, b: 1 }), null);
    assert.equal(r.code, 0);
    assert.match(r.lines.join('\n'), /nothing was compared/);
    assert.doesNotMatch(r.lines.join('\n'), /PASS/);
  });

  test('a run that is missing, cut short or ended on an error is never judged', () => {
    const good = doc({ a: 1, b: 1 });
    /** @type {[string, Doc | null][]} */
    const faults = [['none', null], ['partial', { ...good, partial: true, partialReason: 'cost_ceiling' }], ['no cases', { ...good, cases: [] }],
      ['one case', doc({ a: 1 })], ['another case', doc({ a: 1, c: 1 })]];
    for (const [what, change] of /** @type {[string, (d: any) => void][]} */ ([['an API error', (d) => { d.cases[0].arms.with[1].error = 'SECRET TEXT'; }],
      ['a skipped grader', (d) => { d.cases[0].arms.with[0].skippedPaidGraders = true; }], ['an abort', (d) => { d.cases[0].arms.with[0].aborted = {}; }],
      ['a run missing', (d) => { d.cases[0].arms.with.pop(); }], ['no score', (d) => { delete d.cases[0].aggregates; }]])) {
      const d = structuredClone(good);
      change(d);
      faults.push([what, d]);
    }
    for (const [what, bad] of faults) {
      for (const r of [judge(plan, bad, good), judge(plan, good, bad), judge({ ...plan, same: true }, bad, null)]) {
        assert.equal(r.code, 3, what);
        assert.match(r.lines.join('\n'), /NOT JUDGED/, what);
        assert.doesNotMatch(r.lines.join('\n'), /SECRET TEXT|WORSE|PASS/, what);
      }
    }
  });
});

describe('prepare and run, with a stand-in for Claude Code', () => {
  const git = onPath('git', process.env);
  /** A repository with two commits, and the first one. @param {string} name @param {boolean} change */
  function repository(name, change) {
    const root = path.join(work, name);
    const put = (/** @type {string} */ f, /** @type {string} */ s) => { fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); fs.writeFileSync(path.join(root, f), s); };
    put('method/skills/x/SKILL.md', 'one\n');
    put('method/agents/y.md', 'y\n');
    const g = (/** @type {string[]} */ ...a) => {
      const p = spawnSync(/** @type {string} */ (git), ['-C', root, '-c', 'user.name=t', '-c', 'user.email=t@localhost', '-c', 'commit.gpgsign=false', ...a], { encoding: 'utf8' });
      assert.equal(p.status, 0, p.stderr);
      return p.stdout.trim();
    };
    g('init', '-q');
    g('add', '.');
    g('commit', '-qm', 'base');
    const base = g('rev-parse', 'HEAD');
    // The cases are the head's in both plugins: the base has none.
    put('test/evals/a/prompt.md', 'PROMPT\n');
    if (change) put('method/skills/x/SKILL.md', 'two\n');
    return { root, base };
  }
  /** A stand-in that scores a plugin by its skill's text and records its environment. @param {string} name @param {string} extra */
  function standIn(name, extra = '') {
    const bin = path.join(work, name);
    fs.writeFileSync(bin, `#!${process.execPath}
const fs = require('node:fs'), path = require('node:path'), a = process.argv.slice(2);
const text = fs.readFileSync(path.join(a[2], 'skills/x/SKILL.md'), 'utf8').trim();
fs.writeFileSync(${JSON.stringify(path.join(work, 'seen'))}, JSON.stringify({ env: process.env, a, evals: fs.readdirSync(path.join(a[2], 'evals')) }));
console.log('PROMPT'); console.error('ANSWER');
${extra}
fs.writeFileSync(a[a.indexOf('--json') + 1], JSON.stringify({ costUsd: 1, cases: [{ name: 'a', aggregates: { score: text === 'one' ? 1 : 0 }, arms: { with: [{}, {}, {}] } }] }));
`, { mode: 0o755 });
    return bin;
  }
  /** @param {string} dir @param {string | undefined} token */
  function go(dir, token) {
    const before = process.env[TOKEN];
    /** @type {string[]} */
    const lines = [];
    if (token) process.env[TOKEN] = token;
    else delete process.env[TOKEN];
    try {
      return { code: run(dir, (l) => void lines.push(l)), log: lines.join('\n') };
    } finally {
      if (before === undefined) delete process.env[TOKEN];
      else process.env[TOKEN] = before;
    }
  }

  test('a worse head is red, the same head is not compared, and the log carries no prompt, answer or token', { skip: !git }, () => {
    for (const change of [true, false]) {
      const { root, base } = repository('repo-' + change, change);
      const dir = path.join(work, 'work-' + change);
      const p = prepare({ root, work: dir, base, install: () => ({ version: '1.2.3', bin: standIn('claude-' + change) }) });
      assert.deepEqual([p.same, p.cases], [!change, ['a']]);
      assert.equal(fs.readFileSync(path.join(dir, 'base/skills/x/SKILL.md'), 'utf8'), 'one\n');
      // The command itself, so that whatever Claude Code prints through it is seen too.
      const ran = spawnSync(process.execPath, [path.join(ROOT, '.github/scripts/skills-eval.js'), 'run', '--work=' + dir],
        { env: { PATH: process.env.PATH ?? '', [TOKEN]: 'the-token-value', OTHER: 'x' }, encoding: 'utf8' });
      const log = ran.stdout + ran.stderr;
      assert.equal(ran.status, change ? 1 : 0, log);
      assert.match(log, change ? /^WORSE a: 1\.00 -> 0\.00$/m : /nothing was compared/);
      assert.doesNotMatch(log, /PROMPT|ANSWER|the-token-value/);
      const seen = JSON.parse(fs.readFileSync(path.join(work, 'seen'), 'utf8'));
      assert.deepEqual(Object.keys(seen.env).filter((k) => !/^(?:__|LC_|PWD|SHLVL|_$)/.test(k)).sort(),
        ['CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC', TOKEN, 'DISABLE_AUTOUPDATER', 'HOME', 'PATH'].sort());
      assert.deepEqual(seen.evals, ['a']);
    }
  });

  test('without the token nothing runs, and a failed Claude Code is not a verdict', { skip: !git }, () => {
    const { root, base } = repository('repo-fail', true);
    const dir = path.join(work, 'work-fail');
    prepare({ root, work: dir, base, install: () => ({ version: '1.2.3', bin: standIn('claude-fail', 'process.exit(1);') }) });
    assert.throws(() => go(dir, undefined), /is not set, so nothing ran/);
    const { code, log } = go(dir, 't');
    assert.equal(code, 3, log);
    assert.match(log, /NOT JUDGED/);
  });

  test('the install step refuses to hold the token, and a base that is not a commit', () => {
    const before = process.env[TOKEN];
    const install = () => assert.fail('not reached');
    try {
      process.env[TOKEN] = 't';
      assert.throws(() => prepare({ root: ROOT, work: path.join(work, 'n'), base: 'a'.repeat(40), install }), /must not hold/);
    } finally {
      if (before === undefined) delete process.env[TOKEN];
      else process.env[TOKEN] = before;
    }
    assert.throws(() => prepare({ root: ROOT, work: path.join(work, 'n'), base: '--output=x', install }), /full commit/);
  });

  test('the call publishes nothing, and is bounded', () => {
    const a = evalArgs('/p', '/o');
    for (const o of ['--no-publish', '--trust-plugin']) assert.ok(a.includes(o), o);
    assert.equal(a[a.indexOf('--max-cost-usd') + 1], String(MAX_USD));
    assert.equal(a[a.indexOf('--runs') + 1], String(RUNS));
    for (const o of ['--publish-report', '--allow-tools', '--scaffold']) assert.ok(!a.includes(o), o);
  });
});
