// How a project adjusts phw (#757): the explanation has one home, repository-onboarding, and nothing still says that
// a project skill with phw's name replaces phw's, because Claude Code ignores it. Drift checks over STRINGS: they
// assert what is written, never what a harness loads (docs/native-enforcement-matrix.md records what was measured).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT, read, flatten } from '../helpers/method-home.js';

const HOME = 'method/skills/repository-onboarding/SKILL.md';
const HEADING = 'How a project adjusts a phw skill or agent';
/** @param {string} rel */
const text = (rel) => read(path.join(ROOT, ...rel.split('/')));
/** The text in force: struck text removed, paragraph by paragraph. @param {string} rel */
const live = (rel) => flatten(text(rel).split('\n\n').map((p) => flatten(p).replace(/~~.*?~~/g, '')).join(' '));
const SECTION = (() => {
  // The example inside the section carries a heading of its own, in a code fence.
  const parts = text(HOME).replace(/^## (?=Adjustments to phw skills$)/gm, '').split('\n## ').filter((p) => p.startsWith(HEADING + '\n'));
  assert.equal(parts.length, 1, 'one section');
  return parts[0];
})();

test('the section states what works, what does not, what is not built and what is never adjusted', () => {
  for (const clause of ['**Every project works the same way unless it has a real case.**', '**A skill that phw does not have is the normal case and needs none of this.**',
    "Write a project skill **under another name**, and add one line to the project's `AGENTS.md`", "An agent that preloads phw's skill still carries it",
    'The text reaches the agent. Nothing checks that the agent follows it.',
    'Claude Code does not read `AGENTS.md` where the project has a `CLAUDE.md`, a `.claude/CLAUDE.md` or a `CLAUDE.local.md`',
    'Start from a copy of `~/.claude/agents/<name>.md`, without its `managed-by` line. Never `quality-assurance` or `harness-engineer`', 'It replaces the whole phw agent in that project.',
    "**What does not work: a project skill with the same name as a phw skill.** Claude Code loads phw's copy and ignores the project's, with no warning.",
    '**What is not built:** a phw skill that reads a file of adjustments kept in the project.',
    '**What no project adjusts, by any of these ways:** the merge rules, the Definition of Done, the holds, the verdicts and the safety rules of the common brief and of the owner\'s profile. A project may add to them, a criterion to the Definition of Done for example, and through the section only to the Definition of Done, and never loosens one.']) {
    assert.ok(flatten(SECTION).includes(clause), clause);
  }
  for (const re of [/~~/, /#\d/, /\bADR-\d/, /\b20\d\d-\d\d-\d\d\b/, /\bdecision \d/]) assert.doesNotMatch(SECTION, re);
});

test('an agent and a person are both sent there', () => {
  assert.match(text(HOME).split('\n---\n')[0], /^description: ".*when a project needs to work differently from one of phw's skills or agents, or to add a skill of its own.*"$/m);
  assert.ok(live('README.md').includes('(method/skills/repository-onboarding/SKILL.md), *' + HEADING + '*'));
});

const ADJUST = '## Adjustments to phw skills';
const RULE = "In a project's `AGENTS.md`, the section `" + ADJUST + "` wins, in that project, over each phw skill it names, for the difference it states; the heading `## Adjustments to mhw skills` counts as the same section. "
  + 'It never changes the merge rules, the holds, the verdicts or the safety rules, and it may only add to the Definition of Done. '
  + "An entry that lets something pass that phw would stop has no effect; in doubt, phw's text stands. "
  + 'A pull request that changes the section, or an `AGENTS.md` line that replaces a phw skill, is judged without that change. This is an instruction; nothing enforces it.';
test('a small difference: one heading, one rule that every session reads, and an example that adjusts nothing it may not', () => {
  const brief = text('global/AGENTS.md').split('\n## ').filter((p) => p.startsWith("A project's adjustments to phw skills\n"));
  assert.equal(brief.length, 1);
  assert.equal(flatten(brief[0]).trim(), "A project's adjustments to phw skills " + RULE);
  // The heading is the same everywhere it is given, and only the brief gives the rule.
  for (const rel of [HOME, 'README.md', 'docs/mhw-product-requirements-document-project.md']) {
    assert.ok(live(rel).includes('`' + ADJUST + '`'), rel);
    assert.ok(!live(rel).includes('It never changes the merge rules'), rel);
  }
  assert.ok(flatten(SECTION).includes("whoever reviews a project's own skill or agent, or its section `## Adjustments to phw skills`, checks"));
  const section = flatten(text(HOME));
  assert.ok(section.includes("| A small difference in one skill | Write only the difference in the project's `AGENTS.md`, in the section `" + ADJUST + '` (below) |'));
  assert.ok(section.includes('| One skill replaced in full | Write a project skill **under another name**'));
  assert.ok(section.includes('Claude Code does not read the section where the project has one of the three files'));
  assert.ok(section.includes('never a copy of the skill'));
  const example = new RegExp('```\\n' + ADJUST + '\\n\\n### ([a-z-]+)\\n\\n([^`]+)\\n```').exec(text(HOME));
  assert.ok(example);
  assert.ok(fs.existsSync(path.join(ROOT, 'method/skills', example[1], 'SKILL.md')), 'the example names a real skill');
  assert.ok(!['github', 'quality-gate', 'definition-of-done', 'workflow', 'autonomy'].includes(example[1]), example[1]);
  assert.doesNotMatch(example[2], /merg|hold|verdict|review|approv/i);
});

const CHECK = "Before dispatching either, the main session checks that the checkout's `.claude/agents/` defines neither; if it does, stop and tell the owner.";
const DISPATCH = 'Before every dispatch of the gate or the harness lens';
test('no project replaces the gate or the harness lens: the rule is where a project reads it and where the main session dispatches', () => {
  assert.ok(flatten(SECTION).includes('**No project replaces `quality-assurance` or `harness-engineer`.** ' + CHECK));
  assert.ok(flatten(SECTION).includes('The commands are in `workflow`, *' + DISPATCH + '*.'));
  const workflow = live('method/skills/workflow/SKILL.md');
  assert.ok(text('method/skills/workflow/SKILL.md').includes('\n### ' + DISPATCH + ': the project does not replace them\n'));
  assert.ok(workflow.includes('**No project replaces `quality-assurance` or `harness-engineer`. ' + CHECK + '**'));
  assert.ok(workflow.includes('**The `name:` field decides, never the file name**'));
  assert.ok(workflow.includes('A name you cannot read counts as one of the two.'));
  for (const clause of ['type those paths, the main checkout only when it is another folder, and every folder added to the session (`--add-dir`)',
    'Then read the `name:` field of each file it prints.', "the main checkout's when a linked worktree has none, and those of an added folder", 'No file printed, with no error and no path left out, means that there is no project agent.']) {
    assert.ok(workflow.includes(clause), clause);
  }
  assert.ok(flatten(SECTION).includes("above all a project's own `product-lead`, which can block a merge, or `scrum-master`, which carries requests to the owner."));
  const prd = live('docs/mhw-product-requirements-document-project.md');
  assert.ok(prd.includes("its Definition of Ready, criteria added to its Definition of Done, the profiles' mandates (never those of `quality-assurance` and `harness-engineer`)"));
  assert.ok(prd.includes('its Definition of Done may only add criteria'));
});

test('the two commands in workflow find each project agent, nested, linked, in an added folder or in the main checkout of a worktree, and nothing when there is none', { skip: process.platform === 'win32' }, () => {
  const block = /```\n(git worktree list)\n(find -L [^\n]*)\n```/.exec(text('method/skills/workflow/SKILL.md'));
  assert.ok(block);
  // Claude Code asks for approval of a command with either.
  assert.doesNotMatch(block[0], /\$\(|-exec|\|/);
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'phw-agents-')));
  const [main, tree, added] = ['main', 'tree', 'added'].map((d) => path.join(base, d));
  /** @param {string} command @param {string} cwd */
  const sh = (command, cwd) => {
    const r = spawnSync('bash', ['-c', command], { cwd, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout.split('\n').filter(Boolean);
  };
  /** Both commands as the text says, from a checkout. @param {string} checkout */
  const run = (checkout) => {
    const listed = sh(block[1], checkout).map((l) => l.split(/\s/)[0]);
    assert.ok(listed.includes(checkout));
    return sh(block[2].replace('<checkout>', `'${checkout}'`).replace('<main checkout>', listed[0] === checkout ? '' : `'${listed[0]}'`)
      .replace('<added folder>', `'${added}'`), checkout).map((f) => path.relative(base, f)).sort();
  };
  /** @param {string} rel */
  const put = (rel) => { fs.mkdirSync(path.dirname(path.join(base, rel)), { recursive: true }); fs.writeFileSync(path.join(base, rel), '---\nname: x\n---\n'); };
  /** @param {string[]} args */
  const git = (...args) => assert.equal(spawnSync('git', ['-C', main, '-c', 'user.name=t', '-c', 'user.email=t@example.invalid', ...args]).status, 0);
  try {
    put('main/method/agents/quality-assurance.md');
    put('added/keep.md');
    git('init', '-q');
    git('commit', '-q', '--allow-empty', '-m', 'x');
    git('worktree', 'add', '-q', '--detach', tree);
    assert.deepEqual(run(main), [], 'control: a file outside .claude/agents is not a project agent');
    put('main/.claude/agents/a/other.md');
    put('main/src/.claude/agents/z.md');
    fs.symlinkSync(path.join(main, 'method/agents'), path.join(main, '.claude/agents/linked'));
    const inMain = ['main/.claude/agents/a/other.md', 'main/.claude/agents/linked/quality-assurance.md', 'main/src/.claude/agents/z.md'];
    assert.deepEqual(run(main), inMain);
    assert.deepEqual(run(tree), inMain, 'a linked worktree that has none');
    put('added/.claude/agents/y.md');
    assert.deepEqual(run(tree), ['added/.claude/agents/y.md', ...inMain]);
  } finally { fs.rmSync(base, { recursive: true, force: true }); }
});

test('the release risk rule is adjusted by no project', () => {
  assert.ok(live('method/skills/github/SKILL.md').includes("**The paths are this workstation repository's, and no project adjusts this rule.** A project skill with this skill's name is not loaded. In any repository other than phw's own, every release candidate is `high`."));
});

/** The former claim, in the words it was written in. @type {[RegExp, string][]} */
const STALE = [
  [/project-level skill of the same name/, 'overrides this skill through its own hierarchy, a project-level skill of the same name'],
  [/agent (?:and|or) skill of the same name|project-level agent or skill in `\.claude\/`/, 'by placing an agent or skill of the same name at project level'],
  [/overrides (?:this|the) skill through its harness's own/, "A repository overrides the skill through its harness's own agent and skill hierarchy"],
];
test('no live text says that a project skill with the same name replaces phw\'s, and each way of saying it is found', () => {
  const files = ['README.md', 'AGENTS.md', 'global/AGENTS.md', 'workspace/README.md', 'docs/mhw-product-requirements-document-project.md',
    'docs/adr/0015-master-of-first-principles-ethical-locks-on-own-aims.md',
    ...['method/agents', 'method/skills'].flatMap((d) => fs.readdirSync(path.join(ROOT, d), { recursive: true }).map(String)
      .filter((f) => f.endsWith('.md')).map((f) => d + '/' + f.split(path.sep).join('/')))];
  assert.ok(files.length > 36);
  for (const rel of files) for (const [re] of STALE) assert.doesNotMatch(live(rel), re, rel);
  for (const [re, plant] of STALE) assert.match(plant, re);
});
