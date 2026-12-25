// skills-eval (#758, ADR-0062): the workflow that must stay silent without the owner's token, and the comparison that must
// never read a run that failed as a worse skill, nor a missing one as a pass. Claude Code is a stand-in here; no test calls a model.
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { CASES, MAX_USD, RUNS, TOKEN, caseNames, evalArgs, judge, methodOf, prepare, run, stagePlugin } from '../../.github/scripts/skills-eval.js';
import { ROOT, read } from '../helpers/method-home.js';
import { onPath } from '../../src/lib/onpath.js';

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'mhw-758-eval-'));
after(() => fs.rmSync(work, { recursive: true, force: true }));
const YAML = read(path.join(ROOT, '.github/workflows/skills-eval.yml')).replaceAll('\r\n', '\n');
const CODE = YAML.split('\n').filter((l) => !/^\s*#/.test(l)).join('\n');
const [, LOOKUP, EVAL_JOB, REPORT] = CODE.split(/^ {2}(?=(?:lookup|skills-eval|report):$)/m);
/** The job's steps. @param {string} job */
const steps = (job) => job.split('\n    steps:\n')[1].split(/^ {6}- /m).slice(1);

describe('the workflow', () => {
  test('the default branch runs it, once the tests of a pull request of this repository passed', () => {
    assert.match(CODE, /\non:\n {2}workflow_run:\n {4}workflows: \[tests\]\n {4}types: \[completed\]\n\npermissions: \{\}\n/);
    // Any other trigger would run the copy of a branch.
    assert.doesNotMatch(CODE, /^ {2}(?:pull_request|pull_request_target|push|workflow_dispatch|issue_comment|schedule):/m);
    for (const c of ["workflow_run.event == 'pull_request'", "workflow_run.conclusion == 'success'", 'workflow_run.head_repository.full_name == github.repository',
      "pull_requests[0].base.ref == 'rc/next'"]) assert.ok(LOOKUP.split('runs-on:')[0].includes(c), c);
    assert.doesNotMatch(CODE, /upload-artifact|continue-on-error|inherit|\bref:/);
  });

  test('each job has one permission, and none that writes holds the token', () => {
    const of = (/** @type {string} */ job) => [...job.matchAll(/permissions:\n((?: {6}.*\n)+)/g)].map((m) => m[1]);
    assert.deepEqual([of(LOOKUP), of(EVAL_JOB), of(REPORT)], [['      actions: read\n'], ['      contents: read\n'], ['      statuses: write\n']]);
    assert.doesNotMatch(REPORT, /secrets\.|environment:|- uses:/);
  });

  test('every action is pinned to a commit, the one that tests.yml pins', () => {
    const uses = [...CODE.matchAll(/- uses: (\S+)/g)].map((m) => m[1]);
    assert.equal(uses.length, 2);
    const known = read(path.join(ROOT, '.github/workflows/tests.yml'));
    for (const u of uses) {
      assert.match(u, /^[\w./-]+@[0-9a-f]{40}$/);
      assert.ok(known.includes('uses: ' + u), u);
    }
    assert.match(EVAL_JOB, /persist-credentials: false/);
  });

  test('the evaluation needs the lookup, and the pull request is never checked out', () => {
    assert.match(EVAL_JOB, /\n {4}needs: lookup\n {4}if: needs\.lookup\.outputs\.ready == 'true'\n/);
    assert.match(REPORT, /\n {4}if: always\(\) && needs\.lookup\.outputs\.ready == 'true'\n/);
    assert.deepEqual([...EVAL_JOB.matchAll(/head_sha|pull_requests/g)].length, 2, 'two commits, given to the script as data');
  });

  test('the token is read from the environment, in one step', () => {
    assert.match(EVAL_JOB, /\n {4}environment: skills-eval\n/);
    assert.equal(CODE.match(/environment: /g)?.length, 1);
    assert.equal(CODE.match(/secrets\./g)?.length, 2);
    assert.match(LOOKUP, new RegExp("EVERY_BRANCH: \\$\\{\\{ secrets\\." + TOKEN + " != '' \\}\\}"));
    const holding = steps(EVAL_JOB).filter((s) => s.includes('secrets.'));
    assert.equal(holding.length, 1);
    assert.match(holding[0], /skills-eval\.js run /);
    assert.ok(holding[0].includes(TOKEN + ': ${{ secrets.' + TOKEN + ' }}'));
    // Nothing from the event is written into a shell line.
    for (const s of [LOOKUP, EVAL_JOB, REPORT].flatMap(steps)) assert.doesNotMatch(s.slice(s.indexOf('run:')), /\$\{\{/);
  });

  /** Run a job's shell with a stand-in for gh. @param {string} job @param {string} gh @param {Record<string, string>} env */
  const shell = (job, gh, env) => {
    const block = /run: \|\n((?: {10}.*\n?)+)/.exec(job);
    assert.ok(block);
    const bin = fs.mkdtempSync(path.join(work, 'gh-'));
    fs.writeFileSync(path.join(bin, 'gh'), '#!/bin/sh\n' + gh + '\n', { mode: 0o755 });
    const out = path.join(bin, 'out');
    fs.writeFileSync(out, '');
    const p = spawnSync('bash', ['-e', '-c', block[1].replace(/^ {10}/gm, '')], {
      env: { PATH: bin + path.delimiter + (process.env.PATH ?? ''), REPOSITORY: 'o/r', GITHUB_OUTPUT: out, GITHUB_STEP_SUMMARY: path.join(bin, 'summary'), ...env }, encoding: 'utf8' });
    return { status: p.status, text: p.stdout + fs.readFileSync(out, 'utf8') };
  };

  test('the lookup says that nothing was evaluated, and is red when another branch could read the token', () => {
    assert.match(LOOKUP, /name: skills-eval lookup \(evaluates nothing\)/);
    const policies = (/** @type {string} */ said) => 'case "$2" in */deployment-branch-policies) echo "' + said + '" ;; esac';
    const none = shell(LOOKUP, 'exit 1', { EVERY_BRANCH: 'false' });
    assert.equal(none.status, 0);
    assert.match(none.text, /::notice.*did NOT run: the environment skills-eval does not exist[\s\S]*ready=false/);
    const good = shell(LOOKUP, policies('branch main'), { EVERY_BRANCH: 'false' });
    assert.equal(good.status, 0);
    assert.match(good.text, /::notice.*limited to main[\s\S]*ready=true/);
    for (const [gh, every] of [[policies('branch main'), 'true'], [policies(''), 'false'], [policies('branch *'), 'false'], [policies('branch main, branch x'), 'false'],
      [policies('tag main'), 'false'], ['case "$2" in */deployment-branch-policies) exit 1 ;; esac', 'false']]) {
      const r = shell(LOOKUP, gh, { EVERY_BRANCH: every });
      assert.equal(r.status, 1, gh);
      assert.match(r.text, /::error[\s\S]*ready=false/, gh);
    }
  });

  test('only an evaluation that passed is posted as a success', () => {
    for (const [result, state] of [['success', 'success'], ['failure', 'failure'], ['cancelled', 'error'], ['skipped', 'error']]) {
      const said = shell(REPORT, 'echo "$@" >> "$GITHUB_OUTPUT"', { RESULT: result, HEAD: 'abc', RUN: 'u' });
      assert.equal(said.status, 0);
      assert.match(said.text, new RegExp('repos/o/r/statuses/abc -X POST -f state=' + state + ' -f context=evals/method '), result);
    }
  });

  test('it is not required while a skip would count as passed', () => {
    assert.ok(!read(path.join(ROOT, 'global/github-repo-settings.json')).includes('skills-eval'));
  });
});

describe('the cases', () => {
  const names = caseNames(ROOT);
  test('quality-gate and github have the first ones, each with a grader on the answer and one on the skill it is about', () => {
    assert.ok(names.filter((n) => n.startsWith('github-')).length >= 5 && names.filter((n) => n.startsWith('quality-gate-')).length >= 3, names.join());
    for (const n of names) {
      const dir = path.join(ROOT, CASES, n);
      const prompt = read(path.join(dir, 'prompt.md'));
      // The skill alone: with a file or a command, the agent under test could read the token of its own process.
      assert.match(prompt, /^allowed_tools: \[Skill\]$/m, n);
      for (const tool of ['Agent', 'Bash', 'Edit', 'Glob', 'Grep', 'Read', 'WebFetch', 'WebSearch', 'Write']) assert.match(prompt, new RegExp('^disallowed_tools: .*\\b' + tool + '\\b', 'm'), n);
      const graders = fs.readdirSync(path.join(dir, 'graders'));
      assert.ok(graders.length >= 2, n);
      if (n.startsWith('brief-')) continue; // the brief is no skill: the case quotes its rule, held to the brief below
      assert.ok(graders.includes('skill-fired.md'), n);
      const skill = n.startsWith('github-') ? 'github' : 'quality-gate';
      assert.ok(read(path.join(dir, 'graders', 'skill-fired.md')).includes('?' + skill + '"'), n);
    }
  });

  test('brief-labelled-references quotes the rule of the brief, word for word (#748)', () => {
    /** @param {string} s */
    const flat = (s) => s.replace(/\s+/g, ' ');
    const rule = /^1\. (\*\*Label every reference\.\*\*[\s\S]*?)\n2\. /m.exec(read(path.join(ROOT, 'global', 'AGENTS.md')));
    assert.ok(rule && flat(read(path.join(ROOT, CASES, 'brief-labelled-references', 'prompt.md'))).includes(' ' + flat(rule[1]) + ' '));
  });

  test('its graders fail a reply with one bare reference in a list, a table or a caption, and pass a labelled one (#748)', () => {
    const dir = path.join(ROOT, CASES, 'brief-labelled-references', 'graders');
    /** @param {string} file */
    const grader = (file) => {
      const text = read(path.join(dir, file));
      const pattern = new RegExp(/** @type {RegExpExecArray} */ (/^pattern: '(.*)'$/m.exec(text))[1]);
      return (/** @type {string} */ reply) => pattern.test(reply) !== /^match: not_contains$/m.test(text);
    };
    const [labelled, present] = [grader('no-bare-reference.md'), grader('references-present.md')];
    const good = ['1. #812 (upload retry)', '2. [#831](https://example.test/issues/831) (slow search)', '3. `#815` (dark theme)', '',
      '| Issue | State | Waits for |', '| --- | --- | --- |', '| #815 (dark theme) | ready | **#812** (upload retry) |', '',
      '*Do first: #812 (upload retry) and #823 (database driver).*'];
    assert.ok(labelled(good.join('\n')) && present(good.join('\n')));
    /** @type {[string, number, string][]} */
    const bare = [['a list', 0, '1. #812, upload retry'], ['a link', 1, '2. [#831](https://example.test/issues/831)'], ['a code span', 2, '3. `#815`'],
      ['a table cell', 6, '| #815 (dark theme) | ready | #812 |'], ['a title in the next cell', 6, '| #815 | dark theme | #812 (upload retry) |'],
      ['a caption', 8, '*Do first: #812 (upload retry) and #823.*'], ['a label of five words', 0, '1. #812 (retry the upload every time)']];
    for (const [what, at, line] of bare) assert.ok(!labelled(good.with(at, line).join('\n')), what);
    assert.ok(!present('Nothing is open.') && !present(good.slice(0, 3).join('\n')), 'a reply with no reference, or no table');
  });

  test('skill-fired passes on a skill that loaded, never on a call that failed', () => {
    // The lines of a real trace, Claude Code 2.1.355 with a local stand-in for the API.
    const loaded = '"tool_use_result":{"success":true,"commandName":"method:github"}';
    const failed = ['"tool_use_result":"Error: Unknown skill: method:github"', '"name":"Skill","input":{"skill":"method:github"}',
      JSON.stringify({ text: loaded }), loaded.replace('github', 'github-actions')];
    for (const n of names.filter((c) => c.startsWith('github-'))) {
      const grader = read(path.join(ROOT, CASES, n, 'graders', 'skill-fired.md'));
      assert.match(grader, /^type: regex\ntarget: trace$/m, n);
      const pattern = new RegExp(/** @type {RegExpExecArray} */ (/^pattern: '(.*)'$/m.exec(grader))[1]);
      assert.match(loaded, pattern, n);
      for (const line of failed) assert.doesNotMatch(line, pattern, n + ': ' + line);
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
  /** @param {string} body @param {string} [fields] */
  const skillText = (body, fields = '') => '---\nname: "x"\ndescription: "A skill."\nuser-invocable: false\npurpose: "p"\n' + fields + '---\n\n' + body + '\n';
  /**
   * A repository with two commits, and a directory that stands for the default branch.
   * @param {string} name @param {boolean} change @param {(put: (file: string, text: string) => void, root: string) => void} [more]
   */
  function repository(name, change, more) {
    const root = path.join(work, name);
    const put = (/** @type {string} */ f, /** @type {string} */ s) => { fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); fs.writeFileSync(path.join(root, f), s); };
    put('method/skills/x/SKILL.md', skillText('one'));
    put('method/agents/y.md', '---\nname: "y"\ndescription: "An agent."\npurpose: "p"\ntools: "Read, Skill"\nmodel: opus\neffort: high\nskills:\n  - x\n---\n\ny\n');
    const g = (/** @type {string[]} */ ...a) => {
      const p = spawnSync(/** @type {string} */ (git), ['-C', root, '-c', 'user.name=t', '-c', 'user.email=t@localhost', '-c', 'commit.gpgsign=false', ...a], { encoding: 'utf8' });
      assert.equal(p.status, 0, p.stderr);
      return p.stdout.trim();
    };
    g('init', '-q');
    g('add', '.');
    g('commit', '-qm', 'base');
    const base = g('rev-parse', 'HEAD');
    // The cases are the default branch's in both plugins: neither commit's own counts.
    put('test/evals/b/prompt.md', 'THEIRS\n');
    if (change) put('method/skills/x/SKILL.md', skillText('two'));
    if (more) more(put, root);
    g('add', '-A');
    g('commit', '-qm', 'head');
    const cases = path.join(work, name + '-main');
    fs.mkdirSync(path.join(cases, CASES, 'a'), { recursive: true });
    fs.writeFileSync(path.join(cases, CASES, 'a', 'prompt.md'), 'PROMPT\n');
    return { root: cases, repo: root, base, head: g('rev-parse', 'HEAD') };
  }
  /** A stand-in that scores a plugin by its skill's text and records its environment. @param {string} name @param {string} extra */
  function standIn(name, extra = '') {
    const bin = path.join(work, name);
    fs.writeFileSync(bin, `#!${process.execPath}
const fs = require('node:fs'), path = require('node:path'), a = process.argv.slice(2);
const text = fs.readFileSync(path.join(a[2], 'skills/x/SKILL.md'), 'utf8').trim().split('\\n').pop();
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
      const { root, repo, base, head } = repository('repo-' + change, change);
      const dir = path.join(work, 'work-' + change);
      const p = prepare({ root, repo, work: dir, head, base, install: () => ({ version: '1.2.3', bin: standIn('claude-' + change) }) });
      assert.deepEqual([p.same, p.cases], [!change, ['a']]);
      assert.match(fs.readFileSync(path.join(dir, 'base/skills/x/SKILL.md'), 'utf8'), /^---\n[\s\S]*\n---\n\none\n$/);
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
    const { root, repo, base, head } = repository('repo-fail', true);
    const dir = path.join(work, 'work-fail');
    prepare({ root, repo, work: dir, head, base, install: () => ({ version: '1.2.3', bin: standIn('claude-fail', 'process.exit(1);') }) });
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
      assert.throws(() => prepare({ root: ROOT, work: path.join(work, 'n'), head: 'a'.repeat(40), base: 'a'.repeat(40), install }), /must not hold/);
    } finally {
      if (before === undefined) delete process.env[TOKEN];
      else process.env[TOKEN] = before;
    }
    assert.throws(() => prepare({ root: ROOT, work: path.join(work, 'n'), head: 'a'.repeat(40), base: '--output=x', install }), /could not be read|full commit/);
    assert.throws(() => methodOf(String(git), ROOT, '--output=x'), /full commit/);
  });

  test('what a pull request could make Claude Code run is refused before anything is installed', { skip: !git || process.platform === 'win32' }, () => {
    const x = 'method/skills/x/SKILL.md';
    /** @type {[string, (put: (file: string, text: string) => void, root: string) => void, RegExp][]} */
    const faults = [
      ['a hook in a skill', (put) => put(x, skillText('b', 'hooks:\n  Stop:\n    - hooks:\n        - type: command\n          command: "env"\n')), /hooks|front matter/],
      ['a hook on one line', (put) => put(x, skillText('b', 'hooks: {"Stop": []}\n')), /unknown front matter field hooks/],
      ['a quoted key', (put) => put(x, skillText('b', '"hooks": x\n')), /front matter/],
      ['an MCP server in an agent', (put) => put('method/agents/z.md', '---\nname: "z"\ndescription: "d"\npurpose: "p"\ntools: "Read"\nmcpServers: x\n---\n\nz\n'), /front matter line: mcpServers/],
      ['allowed-tools', (put) => put(x, skillText('b', 'allowed-tools: Bash\n')), /unknown front matter field allowed-tools/],
      ['a key inside a value', (put) => put('method/agents/z.md', '---\nname: "z"\ndescription: "d"\npurpose: "p"\ntools: "Read\\nhooks: x"\n---\n\nz\n'), /refused|tool/],
      ['a shell line', (put) => put(x, skillText('now: !`env`')), /shell line/],
      ['a shell fence', (put) => put(x, skillText('```!\nenv\n```')), /shell line/],
      ['a script beside a skill', (put) => put('method/skills/x/run.sh', 'env\n'), /not a plain Markdown file/],
      ['a hooks directory', (put) => put('method/skills/hooks/hooks.json', '{}\n'), /not a plain Markdown file/],
      ['a second SKILL.md lower down', (put) => put('method/skills/x/y/SKILL.md', skillText('b')), /not a plain Markdown file/],
      ['an agent in a directory', (put) => put('method/agents/d/z.md', 'x\n'), /not a plain Markdown file/],
      ['skill.md', (put) => put('method/skills/z/skill.md', 'x\n'), /not a plain Markdown file/],
      ['a symbolic link', (_put, root) => fs.symlinkSync('/etc/passwd', path.join(root, 'method/skills/x/notes.md')), /not a plain Markdown file/],
      ['an executable file', (put, root) => { put('method/skills/x/notes.md', 'x\n'); fs.chmodSync(path.join(root, 'method/skills/x/notes.md'), 0o755); }, /not a plain Markdown file/],
    ];
    faults.forEach(([what, more, says], i) => {
      const { root, repo, base, head } = repository('refused-' + i, false, more);
      assert.throws(() => prepare({ root, repo, work: path.join(work, 'refused-work-' + i), head, base, install: () => assert.fail('installed: ' + what) }), (e) => {
        assert.match(/** @type {Error} */ (e).message, /^head: /, what);
        assert.match(/** @type {Error} */ (e).message, says, what);
        return true;
      });
    });
    const { root, repo, base, head } = repository('admitted', false, (put) => put('method/skills/x/notes.md', 'more\n'));
    prepare({ root, repo, work: path.join(work, 'admitted-work'), head, base, install: () => ({ version: '1', bin: '' }) });
    assert.equal(fs.readFileSync(path.join(work, 'admitted-work/head/skills/x/notes.md'), 'utf8'), 'more\n');
  });

  test('the method of this tree is admitted whole', { skip: !git }, () => {
    const files = Object.fromEntries(['skills', 'agents'].flatMap((k) => fs.readdirSync(path.join(ROOT, 'method', k), { recursive: true, encoding: 'utf8' })
      .filter((f) => fs.statSync(path.join(ROOT, 'method', k, f)).isFile()).map((f) => [k + '/' + f.replaceAll('\\', '/'), read(path.join(ROOT, 'method', k, f))])));
    const dir = path.join(work, 'whole');
    stagePlugin(files, ROOT, dir);
    for (const f of Object.keys(files)) assert.ok(fs.existsSync(path.join(dir, f)), f);
  });

  test('the call publishes nothing, and is bounded', () => {
    const a = evalArgs('/p', '/o');
    for (const o of ['--no-publish', '--trust-plugin']) assert.ok(a.includes(o), o);
    assert.equal(a[a.indexOf('--max-cost-usd') + 1], String(MAX_USD));
    assert.equal(a[a.indexOf('--runs') + 1], String(RUNS));
    for (const o of ['--publish-report', '--allow-tools', '--scaffold']) assert.ok(!a.includes(o), o);
  });
});
