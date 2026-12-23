// How a project adjusts mhw (#757): the explanation has one home, repository-onboarding, and nothing still says that
// a project skill with mhw's name replaces mhw's, because Claude Code ignores it. Drift checks over STRINGS: they
// assert what is written, never what a harness loads (docs/native-enforcement-matrix.md records what was measured).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT, read, flatten } from '../helpers/method-home.js';

const HOME = 'method/skills/repository-onboarding/SKILL.md';
const HEADING = 'How a project adjusts an mhw skill or agent';
/** @param {string} rel */
const text = (rel) => read(path.join(ROOT, ...rel.split('/')));
/** The text in force: struck text removed, paragraph by paragraph. @param {string} rel */
const live = (rel) => flatten(text(rel).split('\n\n').map((p) => flatten(p).replace(/~~.*?~~/g, '')).join(' '));
const SECTION = (() => {
  const parts = text(HOME).split('\n## ').filter((p) => p.startsWith(HEADING + '\n'));
  assert.equal(parts.length, 1, 'one section');
  return parts[0];
})();

test('the section states what works, what does not, what is not built and what is never adjusted', () => {
  for (const clause of ['**Every project works the same way unless it has a real case.**', '**A skill that mhw does not have is the normal case and needs none of this.**',
    "Write a project skill **under another name**, and add one line to the project's `AGENTS.md`", "An agent that preloads mhw's skill still carries it",
    'Checked on one Claude Code version: the text reaches the agent. Whether the agent follows it was not measured.',
    'Claude Code does not read `AGENTS.md` where the project has a `CLAUDE.md`, a `.claude/CLAUDE.md` or a `CLAUDE.local.md`',
    'Start from a copy of `~/.claude/agents/<name>.md`, without its `managed-by` line. Never `quality-assurance` or `harness-engineer`', 'It replaces the whole mhw agent in that project.',
    "**What does not work: a project skill with the same name as an mhw skill.** Claude Code loads mhw's copy and ignores the project's, with no warning.",
    '**What is not built:** an mhw skill that reads a file of adjustments kept in the project.',
    '**What no project adjusts, by any of these ways:** the merge rules, the Definition of Done, the holds, the verdicts and the safety rules in `~/.claude/CLAUDE.md`. A project may add to them, a criterion to the Definition of Done for example, and never loosens one.']) {
    assert.ok(flatten(SECTION).includes(clause), clause);
  }
  for (const re of [/~~/, /#\d/, /\bADR-\d/, /\b20\d\d-\d\d-\d\d\b/, /\bdecision \d/]) assert.doesNotMatch(SECTION, re);
});

test('an agent and a person are both sent there', () => {
  assert.match(text(HOME).split('\n---\n')[0], /^description: ".*when a project needs to work differently from one of mhw's skills or agents, or to add a skill of its own.*"$/m);
  assert.ok(live('README.md').includes('(method/skills/repository-onboarding/SKILL.md), *' + HEADING + '*'));
});

const CHECK = "Before dispatching either, the main session checks that the checkout's `.claude/agents/` defines neither; if it does, stop and tell the owner.";
const DISPATCH = 'Before every dispatch of the gate or the harness lens';
test('no project replaces the gate or the harness lens: the rule is where a project reads it and where the main session dispatches', () => {
  assert.ok(flatten(SECTION).includes('**No project replaces `quality-assurance` or `harness-engineer`.** ' + CHECK));
  assert.ok(flatten(SECTION).includes('The command is in `workflow`, *' + DISPATCH + '*.'));
  const workflow = live('method/skills/workflow/SKILL.md');
  assert.ok(text('method/skills/workflow/SKILL.md').includes('\n### ' + DISPATCH + ': the project does not replace them\n'));
  assert.ok(workflow.includes('**No project replaces `quality-assurance` or `harness-engineer`. ' + CHECK + '**'));
  assert.ok(workflow.includes('**The `name:` field decides, never the file name**'));
  assert.ok(workflow.includes('a name you cannot read counts as one of the two'));
  const prd = live('docs/mhw-product-requirements-document-project.md');
  assert.ok(prd.includes("its Definition of Ready, criteria added to its Definition of Done, the profiles' mandates (never those of `quality-assurance` and `harness-engineer`)"));
  assert.ok(prd.includes('its Definition of Done may only add criteria'));
});

test('the command in workflow prints the name of each project agent, nested, quoted or in the main checkout of a worktree, and nothing when there is none', { skip: process.platform === 'win32' }, () => {
  const command = /```\n(find -L [^\n]*)\n```/.exec(text('method/skills/workflow/SKILL.md'))?.[1];
  assert.ok(command);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mhw-agents-'));
  const tree = dir + '-tree';
  const run = (cwd = path.join(dir, 'src')) => spawnSync('bash', ['-c', command], { cwd, encoding: 'utf8' }).stdout;
  /** @param {string} rel @param {string} body */
  const put = (rel, body) => { fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true }); fs.writeFileSync(path.join(dir, rel), body); };
  try {
    put('src/keep', '');
    assert.equal(spawnSync('git', ['init', '-q', dir]).status, 0);
    put('method/agents/quality-assurance.md', '---\nname: quality-assurance\n---\n');
    assert.equal(run(), '', 'control: a file outside .claude/agents is not a project agent');
    put('.claude/agents/a/other.md', '---\nname: "quality-assurance"\n---\n');
    put('src/.claude/agents/z.md', '---\r\n"name" : harness-engineer\r\n---\r\n');
    assert.match(run(), /a\/other\.md:2:name: "quality-assurance"/);
    assert.match(run(), /src\/\.claude\/agents\/z\.md:2:"name" : harness-engineer/);
    // Claude Code loads the main checkout's agents in a linked worktree that has none, so the command reads both.
    /** @param {string[]} args */
    const git = (...args) => assert.equal(spawnSync('git', ['-C', dir, '-c', 'user.name=t', '-c', 'user.email=t@example.invalid', ...args]).status, 0);
    git('commit', '-q', '--allow-empty', '-m', 'x');
    git('worktree', 'add', '-q', '--detach', tree);
    assert.equal(fs.existsSync(path.join(tree, '.claude')), false);
    assert.match(run(tree), /a\/other\.md:2:name: "quality-assurance"/);
  } finally { for (const d of [dir, tree]) fs.rmSync(d, { recursive: true, force: true }); }
});

test('the release risk rule is adjusted by no project', () => {
  assert.ok(live('method/skills/github/SKILL.md').includes("**The paths are this workstation repository's, and no project adjusts this rule.** A project skill with this skill's name is not loaded. In any repository other than mhw's own, every release candidate is `high`."));
});

/** The former claim, in the words it was written in. @type {[RegExp, string][]} */
const STALE = [
  [/project-level skill of the same name/, 'overrides this skill through its own hierarchy, a project-level skill of the same name'],
  [/agent (?:and|or) skill of the same name|project-level agent or skill in `\.claude\/`/, 'by placing an agent or skill of the same name at project level'],
  [/overrides (?:this|the) skill through its harness's own/, "A repository overrides the skill through its harness's own agent and skill hierarchy"],
];
test('no live text says that a project skill with the same name replaces mhw\'s, and each way of saying it is found', () => {
  const files = ['README.md', 'AGENTS.md', 'global/AGENTS.md', 'workspace/README.md', 'docs/mhw-product-requirements-document-project.md',
    'docs/adr/0015-master-of-first-principles-ethical-locks-on-own-aims.md',
    ...['method/agents', 'method/skills'].flatMap((d) => fs.readdirSync(path.join(ROOT, d), { recursive: true }).map(String)
      .filter((f) => f.endsWith('.md')).map((f) => d + '/' + f.split(path.sep).join('/')))];
  assert.ok(files.length > 36);
  for (const rel of files) for (const [re] of STALE) assert.doesNotMatch(live(rel), re, rel);
  for (const [re, plant] of STALE) assert.match(plant, re);
});
