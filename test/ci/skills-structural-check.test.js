// skills-structural-check (#553, slice (b) of #531): the structural, deterministic skills eval CI runs and
// delivery-ci requires, .github/scripts/skills-structural-check.js.
//   tree:        this repository passes, so every allowance entry matches an unresolved reference (a stale
//                entry is red), and the run prints the scope line that says what a green does not prove.
//   calibration: on a throwaway copy of method/ and docs/adr/, each arm goes red under its own mutation and a
//                clean copy stays green beside it: front-matter (a missing description, an unknown field, an
//                unknown preload), references (a dangling link, an unknown /name, a stale entry of each
//                kind), renders (a renderer corrupted per carrier, a dropped file, a lost stamp, a drifted
//                merge-authority projection, no projection at all).
//   wiring:      tests.yml runs it in its own job and delivery-ci needs that job.
import { test, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import {
  ROOT, ALLOWANCE, SCOPE, frontMatterFindings, referenceFindings, renderFindings, readAllowance, relativeLinks, slashNames, rawBody,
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
    ['a skill carrying an unknown field', 'method/skills/scm/SKILL.md', '\nname: "scm"\n', '\nname: "scm"\nversion: 1\n'],
    ['a skill whose name differs from its directory', 'method/skills/ci/SKILL.md', '\nname: "ci"\n', '\nname: "cii"\n'],
    ['an agent preloading a skill that does not exist', 'method/agents/developer.md', '\n  - shell\n', '\n  - no-such-skill\n'],
    ['a command with an unterminated front matter', 'method/commands/cleanup.md', '\n---\n', '\n'],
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

describe('references arm', () => {
  test('the link reader skips URLs, anchors, placeholders, code spans and fences', () => {
    const text = [
      '[a](https://example.org/x) [b](#here) [c](<p>) `[d](inline.md)` [e](real.md#part)',
      '```', '[f](fenced.md)', '```', '~~~~', '[g](tilde.md)', '~~~~', '[h](after.md)',
    ].join('\n');
    assert.deepEqual(relativeLinks(text), [[1, 'real.md#part'], [8, 'after.md']]);
    assert.deepEqual(slashNames('`/ci` and `/autonomy on` and /scm and `/x-y`\n```\n`/fenced`\n```'), [[1, 'ci'], [1, 'x-y']]);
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

  test('red: a backticked /name that names no method skill or command (a renamed skill left behind)', () => {
    const root = copy();
    edit(root, 'method/agents/developer.md', '`/code-review`', '`/code-reviews`');
    const found = referenceFindings(root, REAL);
    assert.ok(found.length >= 1);
    assert.ok(found.every((f) => /\/code-reviews names no method skill or command$/.test(f)), found.join('\n'));
  });

  test('red: an allowance entry of either kind that no longer matches is stale', () => {
    const root = copy();
    const links = { ...REAL, links: [...REAL.links, { file: 'method/skills/shell/SKILL.md', target: '../gone.md', reason: 'r' }] };
    assert.deepEqual(referenceFindings(root, links), ['references: stale allowance entry: method/skills/shell/SKILL.md -> ../gone.md']);
    const names = { ...REAL, names: [...REAL.names, { name: 'scm', reason: 'resolves, so the entry exempts nothing' }] };
    assert.deepEqual(referenceFindings(root, names), ['references: stale allowance entry: /scm']);
  });

  test('the fence reader closes a fence only with its own character', () => {
    const text = ['```', '~~~', '[a](inside.md)', '```', '[b](after.md)'].join('\n');
    assert.deepEqual(relativeLinks(text), [[5, 'after.md']]);
  });

  test('red: an agent name is not a /name (only skills and commands are)', () => {
    const root = copy();
    edit(root, 'method/skills/shell/SKILL.md', '\n## Working files', '\nAsk `/developer`.\n\n## Working files');
    assert.deepEqual(referenceFindings(root, REAL).map((f) => f.replace(/:\d+:/, ':N:')),
      ['references: method/skills/shell/SKILL.md:N: /developer names no method skill or command']);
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

  test('red: an allowance entry declared twice', () => {
    const root = copy();
    const twice = { ...REAL, names: [...REAL.names, REAL.names[0]] };
    assert.deepEqual(referenceFindings(root, twice), ['references: the allowance declares an entry twice']);
    const twiceLink = { ...REAL, links: [...REAL.links, REAL.links[0]] };
    assert.deepEqual(referenceFindings(root, twiceLink), ['references: the allowance declares an entry twice']);
  });

  test('red: a declared link stops being exempt for another file', () => {
    const root = copy();
    const entry = REAL.links[0];
    edit(root, 'method/skills/shell/SKILL.md', '\n## Working files', '\nSee [x](' + entry.target + ').\n\n## Working files');
    const found = referenceFindings(root, REAL);
    assert.equal(found.length, 1);
    assert.match(found[0], /^references: method\/skills\/shell\/SKILL\.md:/);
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
      if (text !== null) out.push([t[0], text, t[2]]);
    }
    return out;
  };
  /** @type {Array<[string, (file: string) => boolean, (text: string) => string | null, RegExp]>} */
  const cases = [
    ['a skill body loses its last line in the Claude Code carrier', (f) => f.endsWith('.claude/skills/shell/SKILL.md'),
      (t) => t.replace(/\n[^\n]*\n?$/, '\n'), /\.claude\/skills\/shell\/SKILL\.md \(from method\/skills\/shell\/SKILL\.md\): the body is not the source body/],
    ['a skill description changes in the Kiro carrier', (f) => f.endsWith('.kiro/skills/scm/SKILL.md'),
      (t) => t.replace(/^description: "/m, 'description: "X'), /\.kiro\/skills\/scm\/SKILL\.md .*the description differs/],
    ['a skill carrier is dropped', (f) => f.endsWith('.agents/skills/ci/SKILL.md'), () => null,
      /method\/skills\/ci\/SKILL\.md has 2 rendered files; expected 3/],
    ['a rendered file loses its provenance stamp', (f) => f.endsWith('.claude/skills/ci/SKILL.md'),
      (t) => t.replace(/source: method\/[^;]+;/, ''), /\.claude\/skills\/ci\/SKILL\.md carries no provenance stamp/],
    ['a command keeps its harness token unsubstituted', (f) => f.endsWith('.claude/commands/handoff.md'),
      (t) => t.replaceAll('claude-code', '{{agent-harness}}'), /\.claude\/commands\/handoff\.md .*the body is not the source body/],
    ['a command body is cut in its Codex skill', (f) => f.endsWith('.agents/skills/cleanup/SKILL.md'),
      (t) => t.slice(0, -40), /\.agents\/skills\/cleanup\/SKILL\.md .*the body is not the source body/],
    ['a command loses implicit-invocation off', (f) => f.endsWith('.agents/skills/cleanup/agents/openai.yaml'),
      (t) => t.replace('false', 'true'), /openai\.yaml .*implicit invocation is not off/],
    ['an agent loses a preload in its Claude Code carrier', (f) => f.endsWith('.claude/agents/developer.md'),
      (t) => t.replace('\n  - shell\n', '\n'), /\.claude\/agents\/developer\.md .*the preloaded skills differ/],
    ['an agent prompt is cut in its Kiro carrier', (f) => f.endsWith('.kiro/agents/developer.json'),
      (t) => { const d = JSON.parse(t); d.prompt = String(d.prompt).slice(0, -10); return JSON.stringify(d); },
      /\.kiro\/agents\/developer\.json .*the prompt is not the source body/],
    ['an agent loses a Kiro resource', (f) => f.endsWith('.kiro/agents/developer.json'),
      (t) => { const d = JSON.parse(t); d.resources = d.resources.slice(1); return JSON.stringify(d); },
      /\.kiro\/agents\/developer\.json .*the preloaded skills differ/],
    ['an agent body is cut in its Codex carrier', (f) => f.endsWith('.codex/agents/developer.toml'),
      (t) => t.replace(/[^"]{2}(?="\n$)/, ''), /\.codex\/agents\/developer\.toml .*the instructions do not end with the source body/],
    ['an agent name changes in its Kiro carrier', (f) => f.endsWith('.kiro/agents/developer.json'),
      (t) => { const d = JSON.parse(t); d.name = 'developerx'; return JSON.stringify(d); },
      /\.kiro\/agents\/developer\.json .*the name differs/],
    ['an agent description changes in its Kiro carrier', (f) => f.endsWith('.kiro/agents/developer.json'),
      (t) => { const d = JSON.parse(t); d.description = 'X' + d.description; return JSON.stringify(d); },
      /\.kiro\/agents\/developer\.json .*the description differs/],
    ['an agent description changes in its Codex carrier', (f) => f.endsWith('.codex/agents/developer.toml'),
      (t) => t.replace(/^description = "/m, 'description = "X'), /\.codex\/agents\/developer\.toml .*the description differs/],
    ['an agent description changes in its Claude Code carrier', (f) => f.endsWith('.claude/agents/developer.md'),
      (t) => t.replace(/^description: "/m, 'description: "X'), /\.claude\/agents\/developer\.md .*the description differs/],
    ['a skill name changes in its Claude Code carrier', (f) => f.endsWith('.claude/skills/shell/SKILL.md'),
      (t) => t.replace(/^name: "shell"$/m, 'name: "shellx"'), /\.claude\/skills\/shell\/SKILL\.md .*the name differs/],
    ['a command description changes in its Claude Code carrier', (f) => f.endsWith('.claude/commands/cleanup.md'),
      (t) => t.replace(/^description: "/m, 'description: "X'), /\.claude\/commands\/cleanup\.md .*the description differs/],
    ['a command description loses its source half in its Kiro skill', (f) => f.endsWith('.kiro/skills/cleanup/SKILL.md'),
      (t) => t.replace(/^(description: ".*)"$/m, '$1 X"'), /\.kiro\/skills\/cleanup\/SKILL\.md .*the description differs/],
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

  test('red: a merge-authority projection block that drifts from the contract', () => {
    const root = copy();
    edit(root, 'method/skills/quality-gates/SKILL.md', 'safe class -> `APPROVE-AND-MERGE`', 'safe class -> `APPROVE-PENDING-HUMAN`');
    assert.deepEqual(renderFindings(root), ['renders: method/skills/quality-gates/SKILL.md: the merge-authority projection block differs from the contract']);
  });

  test('red: a second, drifted projection block in a file whose first block is current', () => {
    const root = copy();
    const file = path.join(root, 'method', 'commands', 'autonomy.md');
    const text = fs.readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
    const at = text.indexOf('\n<!-- merge-authority:projection') + 1;
    const block = text.slice(at, text.indexOf('<!-- merge-authority:end -->', at) + '<!-- merge-authority:end -->'.length);
    fs.writeFileSync(file, text + '\n' + block.replace('safe class -> `APPROVE-AND-MERGE`', 'safe class -> `APPROVE-PENDING-HUMAN`') + '\n');
    assert.deepEqual(renderFindings(root), ['renders: method/commands/autonomy.md: the merge-authority projection block differs from the contract']);
  });

  test('red: no source carries a projection block, so that half would check nothing', () => {
    const root = copy();
    for (const rel of ['method/skills/agents-configuration/SKILL.md', 'method/skills/quality-gates/SKILL.md', 'method/agents/quality-assurance.md', 'method/commands/autonomy.md']) {
      edit(root, rel, '\n<!-- merge-authority:projection', '\n<!-- merge-authority:projectio');
    }
    assert.deepEqual(renderFindings(root), ['renders: no source carries a merge-authority projection block']);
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
