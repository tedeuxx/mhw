// Issue #698 (PRD revision 5, decisions 2 to 7, 16 to 18, 31 and 32): five method skills become three.
// scm absorbs merge-authority and merge-pull-request and states the release candidate's risk rule;
// definition-of-done absorbs quality-gates; workflow absorbs agents-configuration and orchestration and
// /autonomy loads it. Drift checks over STRINGS, one evaluation of the risk rule over two fixtures, and one
// render on a throwaway home: they assert the rules are WRITTEN and the retired copies REMOVED, never that a
// session follows them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, methodHome, sourceCopy, read } from '../helpers/method-home.js';

const RETIRED = ['merge-authority', 'merge-pull-request', 'quality-gates', 'agents-configuration', 'orchestration'];
const FIXTURES = path.join(ROOT, 'test', 'method', 'fixtures', 'release-risk');
/** @param {string} rel */
const text = (rel) => read(path.join(ROOT, ...rel.split('/')));
/** @param {string} s */
const flat = (s) => s.split(/\s+/).filter(Boolean).join(' ');

// ---------------------------------------------------------------------------------------------------
// Where the rules went.

test('the five retired skills are gone and their three homes exist', () => {
  for (const name of RETIRED) assert.ok(!fs.existsSync(path.join(ROOT, 'method', 'skills', name)), name);
  for (const name of ['scm', 'definition-of-done', 'workflow']) {
    assert.ok(fs.existsSync(path.join(ROOT, 'method', 'skills', name, 'SKILL.md')), name);
  }
  const scm = text('method/skills/scm/SKILL.md');
  assert.ok(scm.includes('```merge-authority-contract\n'), 'scm carries the contract');
  assert.ok(scm.includes('### Merge a pull request: the delivery route on GitHub rulesets'), 'scm carries the merge act');
  assert.ok(text('method/skills/definition-of-done/SKILL.md').includes('## The CI/CD gates — criteria of this Definition of Done'));
  const workflow = text('method/skills/workflow/SKILL.md');
  for (const h of ['## The states', '## Review is routed by type', '## The loop-mode contract', '## How to ask the owner']) {
    assert.ok(workflow.includes('\n' + h + '\n'), h);
  }
});

/** Every file under a directory, relative to the root. @param {string} dir @returns {string[]} */
function filesUnder(dir) {
  return fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((e) => {
    const rel = dir + '/' + e.name;
    return e.isDirectory() ? filesUnder(rel) : [rel];
  });
}

// A reference to a retired skill by name. `merge-authority` stays the CONTRACT's name (its fence, its
// markers, its declaration line) until #700, so only the skill forms of that one are references.
const REFERENCE = new RegExp([
  String.raw`\bmerge-pull-request\b`, String.raw`\bquality-gates\b`, String.raw`\bagents-configuration\b`,
  '`orchestration`', String.raw`/orchestration\b`, String.raw`\borchestration skill`, String.raw`skills/orchestration\b`,
  String.raw`merge-authority\`? skill`, String.raw`skills/merge-authority\b`, '`/merge-authority`',
].join('|'), 'g');

/** The references in a text: struck spans and lines that name #698 (the provenance of the move) are history. @param {string} t */
function references(t) {
  return t.replace(/~~[\s\S]*?~~/g, '').split('\n').filter((l) => !l.includes('#698')).flatMap((l) => l.match(REFERENCE) || []);
}

test('every reference in method/, global/ and src/ points at the new names (grep)', () => {
  /** @type {string[]} */
  const hits = [];
  for (const dir of ['method', 'global', 'src']) {
    for (const rel of filesUnder(dir)) {
      if (!/\.(md|js|json|conf|toml|ya?ml|txt|sh)$/.test(rel)) continue;
      for (const m of references(text(rel))) hits.push(rel + ': ' + m);
    }
  }
  assert.deepEqual(hits, []);
});

test('the grep sees a reference, and lets struck history and #698 provenance through', () => {
  assert.deepEqual(references('see `quality-gates` here'), ['quality-gates']);
  assert.deepEqual(references('load the `orchestration` skill'), ['`orchestration`']);
  assert.deepEqual(references('the merge-authority skill'), ['merge-authority skill']);
  assert.deepEqual(references('the `merge-authority` contract, its `merge-authority:projection` block'), []);
  assert.deepEqual(references('~~read\n`agents-configuration`~~ now `workflow`'), []);
  assert.deepEqual(references('absorbed `merge-pull-request` at #698'), []);
});

// ---------------------------------------------------------------------------------------------------
// The release candidate's risk rule (decisions 6 and 7).

/** The rule block of scm. */
function riskRule() {
  const scm = text('method/skills/scm/SKILL.md');
  const blocks = [...scm.matchAll(/^```release-risk-rule\n([\s\S]*?)\n```$/gm)];
  assert.equal(blocks.length, 1, 'scm carries exactly one release-risk-rule block');
  return JSON.parse(blocks[0][1]);
}

/**
 * The rule as scm states it: high when any label is a high-risk label or any changed path matches an entry (an
 * entry ending in / matches the paths under it, any other entry that one path); unreadable input is high.
 * @param {any} rule @param {{ labels?: unknown, paths?: unknown }} rc
 */
function classify(rule, rc) {
  if (!Array.isArray(rc.labels) || !Array.isArray(rc.paths)) return 'high';
  const entries = Object.values(rule['high-risk-paths']).flat();
  if (rc.labels.some((l) => rule['high-risk-labels'].includes(l))) return 'high';
  const hit = rc.paths.some((p) => entries.some((e) => (e.endsWith('/') ? String(p).startsWith(e) : p === e)));
  return hit ? 'high' : 'low';
}

test('scm states the risk rule as labels and paths for the five classes the owner named', () => {
  const rule = riskRule();
  assert.equal(rule.rule, 'release-risk');
  assert.deepEqual(rule['high-risk-labels'], ['semver:major']);
  assert.deepEqual(Object.keys(rule['high-risk-paths']), ['deny floor', 'hooks', 'global brief', 'admin installer', 'merge route']);
  for (const [cls, entries] of Object.entries(rule['high-risk-paths'])) {
    assert.ok(Array.isArray(entries) && entries.length, cls);
    for (const e of entries) assert.ok(fs.existsSync(path.join(ROOT, e)), cls + ': ' + e + ' names nothing in this repository');
  }
  const scm = flat(text('method/skills/scm/SKILL.md'));
  assert.ok(scm.includes('A **low-risk** release candidate merges on its own'));
  assert.ok(scm.includes('A **high-risk** one waits for the owner\'s go, his own comment authorizing the merge, cited by URL'));
  assert.ok(scm.includes('**When the labels or the changed paths cannot be read, it is high risk.**'));
});

test('the low-risk fixture is low and the high-risk fixture is high', () => {
  const rule = riskRule();
  for (const name of ['low', 'high']) {
    const rc = JSON.parse(fs.readFileSync(path.join(FIXTURES, name + '.json'), 'utf8'));
    assert.equal(rc.expected, name);
    assert.equal(classify(rule, rc), name, name + '.json');
  }
  const low = JSON.parse(fs.readFileSync(path.join(FIXTURES, 'low.json'), 'utf8'));
  // Controls: the label alone, a directory entry, and unreadable input each make a candidate high.
  assert.equal(classify(rule, { ...low, labels: ['semver:major'] }), 'high');
  assert.equal(classify(rule, { ...low, paths: [...low.paths, 'src/hooks/pattern-check.js'] }), 'high');
  assert.equal(classify(rule, { labels: null, paths: low.paths }), 'high');
});

test('the contract holds only a high-risk release candidate, in scm and in every projection', () => {
  const scm = text('method/skills/scm/SKILL.md');
  const contract = JSON.parse(/** @type {RegExpExecArray} */ (/^```merge-authority-contract\n([\s\S]*?)\n```$/m.exec(scm))[1]);
  assert.equal(contract.version, 4);
  assert.ok(contract.holds['release-candidate'].startsWith('a high-risk release candidate under the risk rule in `scm`'));
  for (const rel of ['method/skills/workflow/SKILL.md', 'method/skills/definition-of-done/SKILL.md', 'method/agents/quality-assurance.md']) {
    assert.ok(text(rel).includes('this hold is added: a high-risk release candidate under the risk rule in `scm`'), rel);
  }
});

// ---------------------------------------------------------------------------------------------------
// The merge basis and the CI stack (decisions 4 and 5), the rework loop (decision 32), owner acts by URL (31).

test('definition-of-done: the three rulers are the only basis, and the CI regression stack has no bypass', () => {
  const dod = flat(text('method/skills/definition-of-done/SKILL.md'));
  assert.ok(dod.includes('**The Definition of Ready, this Definition of Done and the Issue\'s own acceptance criteria are the only basis the gate merges on**'));
  assert.ok(dod.includes('**The CI regression stack is required for every merge, with no bypass**'));
  assert.ok(dod.includes('an owner\'s go discharges a hold, never a gate'));
});

test('workflow states the rework loop as a loop step (decision 32)', () => {
  const wf = flat(text('method/skills/workflow/SKILL.md'));
  for (const clause of ['**2. A criterion not met is rework of the same Issue, on the same pull request (decision 32,',
    'https://github.com/tedeuxx/mhw/issues/682#issuecomment-7870653027',
    'the work goes back to `developer` as **rework of the same Issue on the same pull request**',
    'It is **never a new Issue** and **never an escalation to the owner**',
    '`quality-assurance` re-verdicts at that head, and the loop repeats until every criterion is met']) {
    assert.ok(wf.includes(clause), clause);
  }
});

/** One `## heading` section, flattened. @param {string} t @param {string} heading */
function section(t, heading) {
  const start = t.indexOf('\n## ' + heading + '\n');
  assert.ok(start >= 0, heading);
  const end = t.indexOf('\n## ', start + 1);
  return flat(t.slice(start, end === -1 ? undefined : end));
}

test('every request for an owner act carries its full URL: the global brief and workflow (decision 31)', () => {
  const brief = section(text('global/AGENTS.md'), 'Escalating to the owner');
  for (const clause of ['**Every request for an owner act carries its full URL.**', 'A merge, a ratification, an install or a credential',
    'give the full URL of its object', 'never a bare `#N`']) {
    assert.ok(brief.includes(clause), 'global brief: ' + clause);
  }
  const wf = flat(text('method/skills/workflow/SKILL.md'));
  for (const clause of ['**3. Every request for an owner act carries its full URL (decision 31).**',
    '(a merge he holds, a ratification, an install, a credential)', 'the **full URL** of its object', '**Never a bare `#N`**']) {
    assert.ok(wf.includes(clause), 'workflow: ' + clause);
  }
  // The rendered overlay carries the brief's rule too (node src/commands/profile.js render).
  assert.ok(flat(text('overlay/desktop-instructions.md')).includes('**Every request for an owner act carries its full URL.**'));
});

test('/autonomy loads workflow and restates no copy of the contract', () => {
  const autonomy = text('method/commands/autonomy.md');
  const load = section(autonomy, 'Load `workflow` first (#698)');
  assert.ok(load.includes('**Before any mode runs, load the `workflow` skill, and follow it.**'));
  assert.ok(load.includes('**Where this command and those skills ever differ, the skills win.**'));
  assert.ok(autonomy.indexOf('## Load `workflow` first') < autonomy.indexOf('## The ~~three~~ four modes'), 'before the modes');
  assert.ok(!autonomy.includes('<!-- merge-authority:projection'), 'autonomy carries no projection block');
});

// ---------------------------------------------------------------------------------------------------
// Install removes the retired skills (the renderer's STALE pass, #61), in every harness's user directory.

test('install removes the retired skills from each harness\'s user-level skills directory', () => {
  const old = sourceCopy('pre-698');
  for (const name of RETIRED) {
    fs.mkdirSync(path.join(old, 'skills', name), { recursive: true });
    fs.writeFileSync(path.join(old, 'skills', name, 'SKILL.md'),
      '---\nname: "' + name + '"\ndescription: "The pre-#698 skill. Use when the test asks."\npurpose: "stand-in"\n---\nBody.\n');
  }
  const h = methodHome('pre-698');
  const dirs = ['.claude/skills', '.agents/skills', '.kiro/skills'];
  const first = h.run(['--mode=install', '--source=' + old]);
  assert.equal(first.code, 0, first.out);
  for (const d of dirs) for (const name of RETIRED) assert.ok(fs.existsSync(h.p(d + '/' + name + '/SKILL.md')), d + '/' + name + ' installed first');
  const check = h.run(['--mode=check']);
  for (const d of dirs) for (const name of RETIRED) assert.ok(check.out.includes('STALE   ' + h.p(d + '/' + name + '/SKILL.md')), 'check names ' + d + '/' + name);
  const again = h.run(['--mode=install']);
  assert.equal(again.code, 0, again.out);
  for (const d of dirs) {
    for (const name of RETIRED) {
      assert.ok(!fs.existsSync(h.p(d + '/' + name)), d + '/' + name + ' removed');
      assert.ok(again.out.includes('REMOVED ' + h.p(d + '/' + name + '/SKILL.md')), 'reported: ' + d + '/' + name);
    }
    for (const name of ['scm', 'definition-of-done', 'workflow']) assert.ok(fs.existsSync(h.p(d + '/' + name + '/SKILL.md')), d + '/' + name);
  }
});
