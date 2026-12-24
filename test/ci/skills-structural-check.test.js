// skills-structural-check (#553, slice (b) of #531): the structural, deterministic skills eval CI runs and
// delivery-ci requires, .github/scripts/skills-structural-check.js.
//   tree:        this repository passes, so every allowance entry matches an unresolved reference (a stale
//                entry is red), and the run prints the scope line that says what a green does not prove.
//   calibration: on a throwaway copy of method/ and docs/adr/, each arm goes red under its own mutation and a
//                clean copy stays green beside it: front-matter (a missing description, an unknown field, an
//                unknown preload), references (a dangling link, an unknown /name, a stale entry of each
//                kind), renders (a renderer corrupted per carrier, a dropped file, a lost stamp, a second
//                home for the merge-authority contract, a contract that does not parse).
//   wiring:      tests.yml runs it in its own job and delivery-ci needs that job.
import '../helpers/isolate.js';
import { test, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import {
  ROOT, ALLOWANCE, SCOPE, frontMatterFindings, invocationFindings, referenceFindings, renderFindings, readAllowance, relativeLinks, slashNames, rawBody,
} from '../../.github/scripts/skills-structural-check.js';
import { targets } from '../../src/render/method.js';

const SCRIPT = path.join(ROOT, '.github', 'scripts', 'skills-structural-check.js');
const work = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'mhw-553-structural-')));
after(() => fs.rmSync(work, { recursive: true, force: true }));
const REAL = readAllowance(path.join(ROOT, ALLOWANCE));

/** A throwaway root holding a copy of method/ and docs/adr/. */
function copy() {
  const dir = fs.mkdtempSync(path.join(work, 'r-'));
  fs.cpSync(path.join(ROOT, 'method'), path.join(dir, 'method'), { recursive: true });
  fs.cpSync(path.join(ROOT, 'docs', 'adr'), path.join(dir, 'docs', 'adr'), { recursive: true });
  return dir;
}

/**
 * Replace the first occurrence of `from` in root/rel, which must be present. The file is read with \r\n as \n
 * (a Windows checkout with core.autocrlf=true carries CRLF), and written back as LF, which the check accepts.
 * @param {string} root @param {string} rel @param {string} from @param {string} to
 */
function edit(root, rel, from, to) {
  const file = path.join(root, ...rel.split('/'));
  const text = fs.readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
  assert.ok(text.includes(from), rel + ' no longer holds the text this mutation edits: ' + JSON.stringify(from));
  fs.writeFileSync(file, text.replace(from, to));
}

/** @param {string[]} args */
function run(args) {
  const p = spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' });
  return { code: p.status, out: p.stdout + p.stderr };
}

describe('the tree', () => {
  test('this repository passes every arm, and says what a pass does not prove', () => {
    const r = run([]);
    assert.equal(r.code, 0, r.out);
    for (const arm of ['front-matter', 'references', 'renders']) assert.match(r.out, new RegExp('^ok {4}' + arm + '$', 'm'));
    assert.ok(r.out.includes(SCOPE), r.out);
    assert.match(SCOPE, /does not prove that a skill triggers, helps or is followed/);
  });

  test('a clean copy passes every arm (the control for the calibration below)', () => {
    const root = copy();
    assert.deepEqual(frontMatterFindings(root), []);
    assert.deepEqual(referenceFindings(root, REAL), []);
    assert.deepEqual(renderFindings(root), []);
  });

  test('usage errors and an unreadable allowance exit 2', () => {
    assert.equal(run(['--bogus']).code, 2);
    const bad = path.join(work, 'bad.json');
    fs.writeFileSync(bad, JSON.stringify({ links: [{ file: 'x', target: 'y', reason: '' }], names: [] }));
    assert.equal(run(['--allowance=' + bad]).code, 2);
    assert.equal(run(['--root=' + work]).code, 2);
  });
});

describe('front-matter arm', () => {
  /** @type {Array<[string, string, string, string]>} */
  const cases = [
    ['a skill without its description', 'method/skills/shell/SKILL.md', '\ndescription: ', '\nx-description: '],
    ['a skill carrying an unknown field', 'method/skills/github/SKILL.md', '\nname: "github"\n', '\nname: "github"\nversion: 1\n'],
    ['a skill whose name differs from its directory', 'method/skills/github-actions/SKILL.md', '\nname: "github-actions"\n', '\nname: "github-action"\n'],
    ['an agent preloading a skill that does not exist', 'method/agents/software-engineer.md', '\n  - shell\n', '\n  - no-such-skill\n'],
    ['a command with an unterminated front matter', 'method/skills/cleanup/SKILL.md', '\n---\n', '\n'],
  ];
  for (const [what, rel, from, to] of cases) {
    test('red: ' + what, () => {
      const root = copy();
      edit(root, rel, from, to);
      const found = frontMatterFindings(root);
      assert.equal(found.length, 1, what);
      assert.match(found[0], /^front-matter: /);
      assert.equal(run(['--root=' + root, '--allowance=' + path.join(ROOT, ALLOWANCE)]).code, 1);
    });
  }
});

describe('who invokes each skill', () => {
  /** @type {Array<[string, string, string]>} */
  const cases = [
    ['omitted', '\nuser-invocable: false\n', '\n'],
    ['not a boolean', '\nuser-invocable: false\n', '\nuser-invocable: no\n'],
    ['empty', '\nuser-invocable: false\n', '\nuser-invocable:\n'],
    ['declared twice', '\nuser-invocable: false\n', '\nuser-invocable: false\nuser-invocable: true\n'],
  ];
  for (const [what, from, to] of cases) {
    test('red: user-invocable ' + what, () => {
      const root = copy();
      edit(root, 'method/skills/shell/SKILL.md', from, to);
      // Asserted on the check's own reading, so it holds even if the renderer stopped refusing.
      const found = invocationFindings(root);
      assert.equal(found.length, 1, found.join('\n'));
      assert.match(found[0], /^front-matter: method\/skills\/shell\/SKILL\.md: declare `user-invocable: true`/);
      const r = run(['--root=' + root, '--allowance=' + path.join(ROOT, ALLOWANCE)]);
      assert.equal(r.code, 1);
      assert.ok(r.out.includes(found[0]), r.out);
    });
  }
  test('red: a field named only in the body does not count', () => {
    const root = copy();
    edit(root, 'method/skills/shell/SKILL.md', '\nuser-invocable: false\n', '\n');
    fs.appendFileSync(path.join(root, 'method', 'skills', 'shell', 'SKILL.md'), '\nuser-invocable: false\n');
    assert.equal(invocationFindings(root).length, 1);
  });
  test('red: a command file left in method/commands', () => {
    const root = copy();
    fs.mkdirSync(path.join(root, 'method', 'commands'));
    fs.writeFileSync(path.join(root, 'method', 'commands', 'probe.md'), '---\nname: probe\ndescription: d\n---\nx\n');
    assert.match(invocationFindings(root).join('\n'), /^front-matter: method\/commands\/probe\.md: a command is a skill/);
  });
});

describe('references arm', () => {
  test('the link reader skips URLs, anchors, placeholders, code spans and fences', () => {
    const text = [
      '[a](https://example.org/x) [b](#here) [c](<p>) `[d](inline.md)` [e](real.md#part)',
      '```', '[f](fenced.md)', '```', '~~~~', '[g](tilde.md)', '~~~~', '[h](after.md)',
    ].join('\n');
    assert.deepEqual(relativeLinks(text), [[1, 'real.md#part'], [8, 'after.md']]);
    assert.deepEqual(slashNames('`/github-actions` and `/autonomy on` and /github and `/x-y`\n```\n`/fenced`\n```'), [[1, 'github-actions'], [1, 'x-y']]);
    assert.equal(rawBody('---\nname: x\n---\nbody\n'), 'body\n');
    assert.equal(rawBody('no front matter'), null);
  });

  test('red: a relative link that names no file', () => {
    const root = copy();
    edit(root, 'method/skills/shell/SKILL.md', '\n## Working files', '\nSee [the map](../../../docs/no-such-map.md).\n\n## Working files');
    const found = referenceFindings(root, REAL);
    assert.equal(found.length, 1);
    assert.match(found[0], /^references: method\/skills\/shell\/SKILL\.md:\d+: the link \.\.\/\.\.\/\.\.\/docs\/no-such-map\.md names no file$/);
  });

  test('green: the same link once the file exists (control)', () => {
    const root = copy();
    edit(root, 'method/skills/shell/SKILL.md', '\n## Working files', '\nSee [the map](../../../docs/adr/README.md).\n\n## Working files');
    assert.deepEqual(referenceFindings(root, REAL), []);
  });

  test('red: a backticked /name that names no method skill (a renamed skill left behind)', () => {
    const root = copy();
    edit(root, 'method/agents/software-engineer.md', '- `quality-gate`, ', '- `/code-reviews`, ');
    const found = referenceFindings(root, REAL);
    assert.ok(found.length >= 1);
    assert.ok(found.every((f) => /\/code-reviews names no method skill$/.test(f)), found.join('\n'));
  });

  test('red: an allowance entry of either kind that no longer matches is stale', () => {
    const root = copy();
    const links = { ...REAL, links: [...REAL.links, { file: 'method/skills/shell/SKILL.md', target: '../gone.md', reason: 'r' }] };
    assert.deepEqual(referenceFindings(root, links), ['references: stale allowance entry: method/skills/shell/SKILL.md -> ../gone.md']);
    const names = { ...REAL, names: [...REAL.names, { name: 'github', reason: 'resolves, so the entry exempts nothing' }] };
    assert.deepEqual(referenceFindings(root, names), ['references: stale allowance entry: /github']);
  });

  test('the fence reader closes a fence only with its own character', () => {
    const text = ['```', '~~~', '[a](inside.md)', '```', '[b](after.md)'].join('\n');
    assert.deepEqual(relativeLinks(text), [[5, 'after.md']]);
  });

  test('red: an agent name is not a /name (only skills are)', () => {
    const root = copy();
    edit(root, 'method/skills/shell/SKILL.md', '\n## Working files', '\nAsk `/software-engineer`.\n\n## Working files');
    assert.deepEqual(referenceFindings(root, REAL).map((f) => f.replace(/:\d+:/, ':N:')),
      ['references: method/skills/shell/SKILL.md:N: /software-engineer names no method skill']);
  });

  /** @type {Array<[string, string, RegExp]>} */
  const shapes = [
    ['a titled link', '[t](../../../docs/none.md "a title")', /the link \.\.\/\.\.\/\.\.\/docs\/none\.md names no file$/],
    ['a reference definition', '[ref]: ../../../docs/none.md', /the link \.\.\/\.\.\/\.\.\/docs\/none\.md names no file$/],
    ['a target above the repository root', '[o](../../../../outside.md)', /the link \.\.\/\.\.\/\.\.\/\.\.\/outside\.md resolves outside the repository$/],
    ['an absolute target', '[a](/etc/hosts)', /the link \/etc\/hosts resolves outside the repository$/],
  ];
  for (const [what, line, expected] of shapes) {
    test('red: ' + what, () => {
      const root = copy();
      edit(root, 'method/skills/shell/SKILL.md', '\n## Working files', '\n' + line + '\n\n## Working files');
      const found = referenceFindings(root, REAL);
      assert.equal(found.length, 1, found.join('\n'));
      assert.match(found[0], expected);
    });
  }

  test('red: a target outside the repository is refused even when declared', () => {
    const root = copy();
    edit(root, 'method/skills/shell/SKILL.md', '\n## Working files', '\n[o](../../../../outside.md)\n\n## Working files');
    const declared = { ...REAL, links: [...REAL.links, { file: 'method/skills/shell/SKILL.md', target: '../../../../outside.md', reason: 'r' }] };
    const found = referenceFindings(root, declared);
    assert.ok(found.some((f) => /resolves outside the repository$/.test(f)), found.join('\n'));
  });

  /** Made up: the method itself declares no link. */
  const GONE = { file: 'method/skills/shell/SKILL.md', target: '../gone.md', reason: 'r' };
  test('red: an allowance entry declared twice', () => {
    const root = copy();
    const twice = { ...REAL, names: [...REAL.names, REAL.names[0]] };
    assert.deepEqual(referenceFindings(root, twice), ['references: the allowance declares an entry twice']);
    edit(root, 'method/skills/shell/SKILL.md', '\n## Working files', '\nSee [x](../gone.md).\n\n## Working files');
    const twiceLink = { ...REAL, links: [...REAL.links, GONE, GONE] };
    assert.deepEqual(referenceFindings(root, twiceLink), ['references: the allowance declares an entry twice']);
  });

  test('red: a declared link stops being exempt for another file', () => {
    const root = copy();
    for (const f of ['shell', 'worklog']) fs.appendFileSync(path.join(root, 'method', 'skills', f, 'SKILL.md'), '\nSee [x](../gone.md).\n');
    const found = referenceFindings(root, { ...REAL, links: [...REAL.links, GONE] });
    assert.equal(found.length, 1);
    assert.match(found[0], /^references: method\/skills\/worklog\/SKILL\.md:/);
  });
});

describe('renders arm', () => {
  /** @typedef {ReturnType<typeof targets>} Targets */
  /**
   * A renderer whose output is changed by `f` for the files `pick` selects.
   * @param {(file: string) => boolean} pick @param {(text: string) => string | null} f null drops the file
   * @returns {typeof targets}
   */
  const corrupt = (pick, f) => (src, docs, stamp, ctx) => {
    /** @type {Targets} */
    const out = [];
    for (const t of targets(src, docs, stamp, ctx)) {
      if (!pick(t[0].split(path.sep).join('/'))) {
        out.push(t);
        continue;
      }
      const text = f(t[1]);
      if (text !== null) out.push(t[2] === undefined ? [t[0], text] : [t[0], text, t[2]]);
    }
    return out;
  };
  /** @type {Array<[string, (file: string) => boolean, (text: string) => string | null, RegExp]>} */
  const cases = [
    ['a skill body loses its last line', (f) => f.endsWith('.claude/skills/shell/SKILL.md'),
      (t) => t.replace(/\n[^\n]*\n?$/, '\n'), /\.claude\/skills\/shell\/SKILL\.md \(from method\/skills\/shell\/SKILL\.md\): the body is not the source body/],
    ['a skill description changes', (f) => f.endsWith('.claude/skills/github/SKILL.md'),
      (t) => t.replace(/^description: "/m, 'description: "X'), /\.claude\/skills\/github\/SKILL\.md .*the description differs/],
    ['a skill is dropped', (f) => f.endsWith('.claude/skills/github-actions/SKILL.md'), () => null,
      /method\/skills\/github-actions\/SKILL\.md has 0 rendered files; expected 1/],
    ['a rendered file loses its provenance stamp', (f) => f.endsWith('.claude/skills/github-actions/SKILL.md'),
      (t) => t.replace(/source: method\/[^;]+;/, ''), /\.claude\/skills\/github-actions\/SKILL\.md carries no provenance stamp/],
    ['a command body is cut', (f) => f.endsWith('.claude/skills/cleanup/SKILL.md'),
      (t) => t.slice(0, -40), /\.claude\/skills\/cleanup\/SKILL\.md .*the body is not the source body/],
    ['an agent loses a preload', (f) => f.endsWith('.claude/agents/software-engineer.md'),
      (t) => t.replace('\n  - shell\n', '\n'), /\.claude\/agents\/software-engineer\.md .*the preloaded skills differ/],
    ['an agent body is cut', (f) => f.endsWith('.claude/agents/software-engineer.md'),
      (t) => t.slice(0, -10), /\.claude\/agents\/software-engineer\.md .*the body is not the source body/],
    ['an agent name changes', (f) => f.endsWith('.claude/agents/software-engineer.md'),
      (t) => t.replace(/^name: .*$/m, 'name: developerx'), /\.claude\/agents\/software-engineer\.md .*the name differs/],
    ['an agent description changes', (f) => f.endsWith('.claude/agents/software-engineer.md'),
      (t) => t.replace(/^description: "/m, 'description: "X'), /\.claude\/agents\/software-engineer\.md .*the description differs/],
    ['a skill name changes', (f) => f.endsWith('.claude/skills/shell/SKILL.md'),
      (t) => t.replace(/^name: "shell"$/m, 'name: "shellx"'), /\.claude\/skills\/shell\/SKILL\.md .*the name differs/],
    ['a command description changes', (f) => f.endsWith('.claude/skills/cleanup/SKILL.md'),
      (t) => t.replace(/^description: "/m, 'description: "X'), /\.claude\/skills\/cleanup\/SKILL\.md .*the description differs/],
  ];
  for (const [what, pick, f, expected] of cases) {
    test('red: ' + what, () => {
      const found = renderFindings(ROOT, corrupt(pick, f));
      assert.ok(found.length >= 1, what + ' stayed green');
      assert.ok(found.some((x) => expected.test(x)), found.join('\n'));
    });
  }

  test('green: an unchanged renderer (control)', () => {
    assert.deepEqual(renderFindings(ROOT, corrupt(() => false, (t) => t)), []);
  });

  const CONTRACT_HOME = 'method/skills/github/SKILL.md';
  test('red: a generated copy of the merge-authority contract comes back, in any source, the home included', () => {
    for (const rel of ['method/agents/quality-assurance.md', 'method/skills/workflow/SKILL.md', CONTRACT_HOME]) {
      const root = copy();
      fs.appendFileSync(path.join(root, rel), '\n<!-- merge-authority:projection v5: generated -->\n<!-- merge-authority:end -->\n');
      assert.deepEqual(renderFindings(root), ['renders: ' + rel + ': a generated copy of the merge-authority contract; point to ' + CONTRACT_HOME + ' instead']);
    }
  });

  test('red: a second contract block, in another source and in the home', () => {
    const block = '\n```merge-authority-contract\n{}\n```\n';
    let root = copy();
    fs.appendFileSync(path.join(root, 'method/skills/definition-of-done/SKILL.md'), block);
    assert.deepEqual(renderFindings(root), ['renders: method/skills/definition-of-done/SKILL.md: a second merge-authority contract block; its one home is ' + CONTRACT_HOME]);
    root = copy();
    fs.appendFileSync(path.join(root, CONTRACT_HOME), block);
    const found = renderFindings(root);
    assert.equal(found.length, 1, found.join('\n'));
    assert.match(found[0], /^renders: the merge-authority contract does not parse: /);
  });

  test('red: the home has no readable contract', () => {
    const root = copy();
    edit(root, CONTRACT_HOME, '\n```merge-authority-contract\n', '\n```json\n');
    const found = renderFindings(root);
    assert.equal(found.length, 1, found.join('\n'));
    assert.match(found[0], /^renders: the merge-authority contract does not parse: /);
  });
});

describe('wiring', () => {
  test('tests.yml runs the check in its own job, and delivery-ci needs that job', () => {
    const yml = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'tests.yml'), 'utf8').replaceAll('\r\n', '\n');
    const needs = /^ {4}needs: \[([^\]]*)\]/m.exec(yml);
    assert.ok(needs, 'delivery-ci has a needs list');
    assert.ok(needs[1].split(',').map((s) => s.trim()).includes('skills-structural-check'), needs[1]);
    const job = /^ {2}skills-structural-check:\n([\s\S]*?)(?=^ {2}[a-z][\w-]*:\n|(?![\s\S]))/m.exec(yml);
    assert.ok(job, 'the job exists');
    assert.match(job[1], /node \.github\/scripts\/skills-structural-check\.js/);
    assert.match(job[1], /node --test test\/ci\/skills-structural-check\.test\.js/);
    assert.doesNotMatch(job[1], /secrets\./);
  });
});
