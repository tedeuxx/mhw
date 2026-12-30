// Issue #698 (PRD revision 5, decisions 2 to 7, 16 to 18, 31 and 32): five method skills become three.
// github absorbs merge-authority and merge-pull-request and states the release candidate's risk rule;
// definition-of-done absorbs quality-gates; workflow absorbs agents-configuration and orchestration and
// /autonomy loads it. Drift checks over STRINGS, one evaluation of the risk rule over two fixtures, and one
// render on a throwaway home: they assert the rules are WRITTEN and the retired copies REMOVED, never that a
// session follows them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT, methodHome, sourceCopy, read } from '../helpers/method-home.js';
import * as riskScript from '../../.github/scripts/release-risk.js';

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
  for (const name of ['github', 'definition-of-done', 'workflow']) {
    assert.ok(fs.existsSync(path.join(ROOT, 'method', 'skills', name, 'SKILL.md')), name);
  }
  const github = text('method/skills/github/SKILL.md');
  assert.ok(github.includes('```merge-authority-contract\n'), 'github carries the contract');
  assert.ok(github.includes('### Merge a pull request: the delivery route on GitHub rulesets'), 'github carries the merge act');
  assert.ok(text('method/skills/definition-of-done/SKILL.md').includes('## The CI/CD gates — criteria of this Definition of Done'));
  const workflow = text('method/skills/workflow/SKILL.md');
  for (const h of ['## The states', '## Review is routed by type', '## The loop-mode contract']) {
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

/** The rule block of github. */
function riskRule() {
  const github = text('method/skills/github/SKILL.md');
  const blocks = [...github.matchAll(/^```release-risk-rule\n([\s\S]*?)\n```$/gm)];
  assert.equal(blocks.length, 1, 'github carries exactly one release-risk-rule block');
  return JSON.parse(blocks[0][1]);
}

/** An entry matches a path: an entry ending in / matches the paths under it, any other that one path. @param {string} e @param {unknown} p */
const matches = (e, p) => (e.endsWith('/') ? String(p).startsWith(e) : p === e);

/**
 * The rule as github states it: high when any label is a high-risk label or any changed path matches an entry;
 * unreadable input is high.
 * @param {any} rule @param {{ labels?: unknown, paths?: unknown }} rc
 */
function classify(rule, rc) {
  if (!Array.isArray(rc.labels) || !Array.isArray(rc.paths)) return 'high';
  const entries = Object.values(rule['high-risk-paths']).flat();
  if (rc.labels.some((l) => rule['high-risk-labels'].includes(l))) return 'high';
  const loaded = closureOf(rule);
  return rc.paths.some((p) => entries.some((e) => matches(e, p)) || loaded.has(String(p))) ? 'high' : 'low';
}

/**
 * The import closure of the rule's load-closure-of entries, as github states it: every relative import, followed
 * transitively, from each root file (a directory entry roots every .js file under it).
 * @param {any} rule @returns {Set<string>}
 */
function closureOf(rule) {
  // #699: the script github names computes it, and a file it cannot follow throws rather than being skipped.
  const readAt = (/** @type {string} */ rel) => (fs.existsSync(path.join(ROOT, rel)) ? text(rel) : null);
  return riskScript.closure(readAt, filesUnder, rule['load-closure-of']);
}

test('github states the risk rule as labels and paths for the five classes the owner named', () => {
  const rule = riskRule();
  assert.equal(rule.rule, 'release-risk');
  assert.deepEqual(rule['high-risk-labels'], ['semver:major']);
  assert.deepEqual(Object.keys(rule['high-risk-paths']), ['deny floor', 'hooks', 'global brief', 'admin installer', 'merge route']);
  for (const [cls, entries] of Object.entries(rule['high-risk-paths'])) {
    assert.ok(Array.isArray(entries) && entries.length, cls);
    // The skill's former path names nothing here on purpose: a candidate that deletes it, or brings it back, is high.
    for (const e of entries.filter((x) => x !== riskScript.FORMER_RULE_FILE)) assert.ok(fs.existsSync(path.join(ROOT, e)), cls + ': ' + e + ' names nothing in this repository');
  }
  const github = flat(text('method/skills/github/SKILL.md'));
  assert.ok(github.includes('A **low-risk** release candidate merges on its own'));
  assert.ok(github.includes('A **high-risk** one is held for the owner\'s go'));
  assert.ok(github.includes('**When the labels or the changed paths cannot be read, it is high risk.**'));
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

test('each class the owner named classifies high on its own paths (lens F1 on PR #707)', () => {
  const rule = riskRule();
  const fx = JSON.parse(fs.readFileSync(path.join(FIXTURES, 'high-by-category.json'), 'utf8'));
  assert.deepEqual(Object.keys(fx.cases), Object.keys(rule['high-risk-paths']));
  for (const [cls, paths] of Object.entries(fx.cases)) {
    assert.equal(classify(rule, { labels: fx.labels, paths }), 'high', cls);
    // The class itself carries it: one of the case's paths matches an entry of that class.
    assert.ok(/** @type {string[]} */ (paths).some((p) => /** @type {string[]} */ (rule['high-risk-paths'][cls]).some((e) => matches(e, p))), cls + ': not matched by its own class');
  }
  // What an installed hook or a floor renderer loads is high through the closure, though no class names it (QA B1).
  const loaded = closureOf(rule);
  for (const p of fx.closure.paths) {
    assert.ok(loaded.has(p), p + ' is in the closure');
    assert.ok(!Object.values(rule['high-risk-paths']).flat().some((e) => matches(/** @type {string} */ (e), p)), p + ' is named by no class');
    assert.equal(classify(rule, { labels: fx.labels, paths: [p] }), 'high', p);
  }
  // Every file the lens and QA named is covered.
  for (const p of ['src/commands/install-user.js', 'src/lib/clean.js', 'src/lib/clean-unicode.js']) {
    assert.equal(classify(rule, { labels: [], paths: [p] }), 'high', p);
  }
  for (const p of ['.github/workflows/version-main.yml', '.github/workflows/semver-label.yml', 'src/commands/release-bump.js',
    'src/render/settings-merge.js', 'global/gh-api.conf', 'src/render/gh-api.js',
    riskScript.RULE_FILE, riskScript.FORMER_RULE_FILE, 'global/allow-list.conf', 'src/lib/merge-authority.js', 'method/skills/workflow/SKILL.md', 'method/skills/definition-of-done/SKILL.md', 'method/skills/quality-gate/SKILL.md', 'method/skills/copy-review/SKILL.md',
    'method/skills/post-merge/SKILL.md', 'method/skills/versioning/SKILL.md', 'method/skills/permission-rules/SKILL.md', 'method/skills/repository-settings/SKILL.md', 'method/skills/escalation/SKILL.md']) {
    assert.equal(classify(rule, { labels: [], paths: [p] }), 'high', p);
  }
  // Every file under a listed directory is high, as the directory entry says (global/, overlay/, src/hooks/).
  for (const dir of Object.values(rule['high-risk-paths']).flat().filter((e) => e.endsWith('/'))) {
    const under = filesUnder(dir.slice(0, -1));
    assert.ok(under.length, dir);
    for (const p of under) assert.equal(classify(rule, { labels: [], paths: [p] }), 'high', p);
  }
});

test('a floor file renamed out of its directory is high: the documented read turns renames off', () => {
  const rule = riskRule();
  const fx = JSON.parse(fs.readFileSync(path.join(FIXTURES, 'high-by-category.json'), 'utf8'));
  const github = text('method/skills/github/SKILL.md');
  const documented = /** @type {RegExpExecArray} */ (/^git diff --name-only[^\n]*$/m.exec(github))[0];
  assert.ok(documented.includes(' --no-renames '), documented);
  // A throwaway repository: commit the floor file, rename it, read the diff both ways.
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'phw-698-rename-'));
  try {
    const git = (/** @type {string[]} */ ...args) => {
      const r = spawnSync('git', ['-C', repo, '-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'diff.renames=true', ...args], { encoding: 'utf8' });
      assert.equal(r.status, 0, args.join(' ') + ': ' + r.stderr);
      return r.stdout;
    };
    git('init', '-q');
    fs.mkdirSync(path.join(repo, path.dirname(fx.rename.from)), { recursive: true });
    fs.writeFileSync(path.join(repo, fx.rename.from), 'deny Bash(sudo:*)\n'.repeat(20));
    git('add', '-A');
    git('commit', '-q', '-m', 'base');
    fs.mkdirSync(path.join(repo, path.dirname(fx.rename.to)), { recursive: true });
    git('mv', fx.rename.from, fx.rename.to);
    git('commit', '-q', '-m', 'rename');
    const paths = (/** @type {string} */ out) => out.split('\n').filter(Boolean);
    const withRenames = paths(git('diff', '--name-only', 'HEAD~1', 'HEAD'));
    const noRenames = paths(git('diff', '--name-only', '--no-renames', 'HEAD~1', 'HEAD'));
    assert.deepEqual(withRenames, [fx.rename.to], 'the control: by default git hides the source path');
    assert.equal(classify(rule, { labels: fx.labels, paths: withRenames }), 'low', 'the control: hidden, it reads low');
    assert.deepEqual(noRenames.sort(), [fx.rename.to, fx.rename.from].sort());
    assert.equal(classify(rule, { labels: fx.labels, paths: noRenames }), 'high');
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

test('the contract holds only a high-risk release candidate, in github', () => {
  const github = text('method/skills/github/SKILL.md');
  const contract = JSON.parse(/** @type {RegExpExecArray} */ (/^```merge-authority-contract\n([\s\S]*?)\n```$/m.exec(github))[1]);
  assert.equal(contract.version, 7);
  assert.ok(contract.holds['release-candidate'].startsWith('a high-risk release candidate under the risk rule in `github`'));
});

test("the owner's own merge after a verdict discharges a hold, in every surface (#737)", () => {
  const relay = "a dispatch, a relayed instruction or the orchestrator's prose is never that evidence";
  const github = flat(text('method/skills/github/SKILL.md'));
  for (const clause of ["#### The owner's own merge discharges a hold too", '**His merge is his go**, on the condition that `owner-merge` states.',
    '**`quality-assurance` verdicts first.**',
    'only while the newest verdict at that head is `APPROVE-PENDING-HUMAN`. Nobody asks him for a comment as well.',
    '**When he merges without such a verdict at the merged head, the merge discharges nothing**: post the post-merge record, unless the newest verdict there is `APPROVE-AND-MERGE`.',
    'Carry the `closes:` line on this verdict too: the Issue close after his own merge reads it.',
    'in its own envelope, which carries no verdict literal, and a finding in it goes to the failure path', '`merged_by` does not attribute',
    '**No agent merges a held pull request without an `APPROVE-AND-MERGE` at its head.**', relay,
    'When he merges it himself, there is no act of yours before *After the merge*.', '**As soon as the pull request is merged, whoever merged it, do what `post-merge` says before you report anything as delivered**']) {
    assert.ok(github.includes(clause), 'github: ' + clause);
  }
  const after = flat(text('method/skills/post-merge/SKILL.md'));
  for (const clause of ['**the URL of the newest `quality-assurance` verdict at the merged head, when it is `APPROVE-PENDING-HUMAN`**',
    '**otherwise the URL of the post-merge record**',
    'read it from the newest `APPROVE-PENDING-HUMAN` verdict at the merged head instead, or from the post-merge record.',
    '5. `delivery-ci` succeeded on the merged head, whoever merged', '**Whoever merged: `delivery-ci` succeeded on the merged head.**']) {
    assert.ok(after.includes(clause), 'post-merge: ' + clause);
  }
  const contract = JSON.parse(/** @type {RegExpExecArray} */ (/^```merge-authority-contract\n([\s\S]*?)\n```$/m.exec(text('method/skills/github/SKILL.md')))[1]);
  assert.ok(contract['owner-evidence'].includes(relay), 'the relay clause stays verbatim');
  /** @type {Record<string, string[]>} */
  const surfaces = {
    'workspace/README.md': ['**or his own merge of it** while the gate\'s newest verdict at its head is `APPROVE-PENDING-HUMAN`',
      'If he merges with no such verdict at the merged head (none, `REQUEST-CHANGES` or a malformed one), the merge discharges nothing', '**`merged_by` does not attribute**',
      '`delivery-ci` succeeded on the merged head, whoever merged', '`<!-- post-merge-record: quality-assurance -->`'],
    // Condensed to fit the carriers test's 30,000-byte bound with CRLF (Windows checkout); github carries the detail.
    // ADR-0080: the gate decides a high-risk candidate here once `main` carries the entry; a hold that is his is asked for as a comment.
    'AGENTS.md': ['until a release carries it there, a high-risk candidate waits for his comment. The other holds stand.',
      'GitHub\'s rules refuse his own merge while the verdict is `APPROVE-PENDING-HUMAN` (not yet seen).',
      'and `delivery-ci` green on the merged head);'],
    'method/skills/workflow/SKILL.md': ['**Never unless the newest verdict at that head is `APPROVE-PENDING-HUMAN`**, where the decision is his, **or `APPROVE-EXECUTOR-BLOCKED`**, where only the act is.'],
    'method/skills/definition-of-done/SKILL.md': ['| **`delivery-ci` on the merged head** | **required after every merge, whoever merged**'],
    'README.md': ['his own merge while the gate\'s newest verdict at its head is `APPROVE-PENDING-HUMAN`, with no comment and no re-verdict'],
  };
  for (const [rel, clauses] of Object.entries(surfaces)) {
    const t = flat(text(rel));
    for (const clause of clauses) assert.ok(t.includes(clause), rel + ': ' + clause);
  }
  // With LF; a CRLF checkout adds one byte per line, and test/delivery/carriers.test.js bounds that at 30,000.
  const agents = text('AGENTS.md');
  assert.ok(Buffer.byteLength(agents, 'utf8') + agents.split('\n').length - 1 <= 30000, 'AGENTS.md fits the carriers bound even with CRLF');
  for (const [rel, heading] of [['docs/adr/0032-this-repository-is-the-single-source-of-the-working-method.md',
    "## Amendment 2026-12-20: the owner's own merge discharges a hold, after the gate's verdict (#737)"],
  ['docs/adr/0045-delivery-route-on-github-rulesets-and-a-skill.md', "## Amendment 2026-12-20: the owner's own merge and the `main` bypass (#737), a hypothesis"]]) {
    const t = text(rel);
    assert.ok(t.includes('\n' + heading + '\n'), rel);
    assert.ok(t.indexOf(heading) < t.indexOf('\n## Links\n'), rel + ': appended before Links');
  }
  assert.ok(flat(text('docs/adr/0045-delivery-route-on-github-rulesets-and-a-skill.md')).includes('**It is a hypothesis, not measured,**'));
  assert.ok(flat(text('docs/adr/0032-this-repository-is-the-single-source-of-the-working-method.md')).includes('**the owner\'s merge discharges a hold only while the newest `quality-assurance` verdict at the merged head is `APPROVE-PENDING-HUMAN`.**'));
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
  for (const clause of ['**A criterion not met is rework of the same Issue, on the same pull request.** The verdict is `REQUEST-CHANGES` and names each one.',
    '`software-engineer` pushes the fix to the same branch and reports the new head, and the gate judges that head, until every criterion is met.',
    'It is **never a new Issue and never an escalation to the owner**.']) {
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

/** The owner's rule of 2026-12-30 (#890): ask for the act, never for a button or a merge method. */
const ACT_ALONE = 'name the act alone ("merge the pull request"), no button label or merge method';

test('every request for an owner act carries its full URL: the global brief and escalation (decision 31)', () => {
  const brief = section(text('global/AGENTS.md'), 'Escalating to the owner');
  for (const clause of ['**Every request for an owner act carries its full URL.**', 'A merge, a ratification, an install or a credential',
    'give the full URL of its object', 'never a bare `#N`', ACT_ALONE]) {
    assert.ok(brief.includes(clause), 'global brief: ' + clause);
  }
  const wf = flat(text('method/skills/escalation/SKILL.md'));
  for (const clause of ['**Every request for an owner act carries its full URL**',
    'a merge he holds, a ratification, an install, a credential', 'the **full URL** of its object', '**Never a bare `#N`**',
    '**Name the act alone: "merge the pull request", and the link.** Name no button, no menu and no merge method']) {
    assert.ok(wf.includes(clause), 'escalation: ' + clause);
  }
  // The rendered overlay carries the brief's rule too (node src/commands/profile.js render).
  const desktop = flat(text('overlay/desktop-instructions.md'));
  for (const clause of ['**Every request for an owner act carries its full URL.**', ACT_ALONE]) assert.ok(desktop.includes(clause), 'desktop: ' + clause);
  // A project thread reads the plugin's copy (#890).
  assert.ok(flat(JSON.parse(text('plugins/phw/hooks/brief-2.json')).hookSpecificOutput.additionalContext).includes(ACT_ALONE), 'plugin brief');
});

test('/autonomy loads workflow and restates no copy of the contract', () => {
  const autonomy = text('method/skills/autonomy/SKILL.md');
  const load = section(autonomy, 'Load `workflow` first');
  assert.ok(load.includes('**Before any mode runs, load the `workflow` skill, and follow it.**'));
  assert.ok(load.includes('**Where this command and those skills ever differ, the skills win.**'));
  assert.ok(autonomy.indexOf('## Load `workflow` first') < autonomy.indexOf('## The modes'), 'before the modes');
  assert.ok(!autonomy.includes('<!-- merge-authority:projection'), 'autonomy carries no projection block');
});

// ---------------------------------------------------------------------------------------------------
// Install removes the retired skills (the renderer's STALE pass, #61), in the user directory.

test('install removes the retired skills from the user-level skills directory', () => {
  const old = sourceCopy('pre-698');
  for (const name of RETIRED) {
    fs.mkdirSync(path.join(old, 'skills', name), { recursive: true });
    fs.writeFileSync(path.join(old, 'skills', name, 'SKILL.md'),
      '---\nname: "' + name + '"\ndescription: "The pre-#698 skill. Use when the test asks."\nuser-invocable: false\npurpose: "stand-in"\n---\nBody.\n');
  }
  const h = methodHome('pre-698');
  const dirs = ['.claude/skills'];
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
    for (const name of ['github', 'definition-of-done', 'workflow']) assert.ok(fs.existsSync(h.p(d + '/' + name + '/SKILL.md')), d + '/' + name);
  }
});

test('the owner gets a merge link on exactly the two verdicts that leave him the act', () => {
  const contract = JSON.parse(/** @type {RegExpExecArray} */ (/^```merge-authority-contract\n([\s\S]*?)\n```$/m.exec(text('method/skills/github/SKILL.md')))[1]);
  const rule = /^7\. \*\*The link to a pull request\.\*\*[\s\S]*?(?=^8\. )/m.exec(text('method/skills/workflow/SKILL.md'));
  assert.ok(rule);
  const named = contract.verdicts.filter((/** @type {string} */ v) => rule[0].includes('`' + v + '`'));
  assert.deepEqual(named, ['APPROVE-PENDING-HUMAN', 'APPROVE-EXECUTOR-BLOCKED']);
  // A held merge still waits for the first one alone.
  assert.ok(flat(text('method/skills/github/SKILL.md')).includes('only while the newest verdict at that head is `APPROVE-PENDING-HUMAN`. Nobody asks him for a comment as well.'));
});
