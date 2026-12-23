// How a project adjusts mhw (#757): the explanation has one home, repository-onboarding, and nothing still says that
// a project skill with mhw's name replaces mhw's, because Claude Code ignores it. Drift checks over STRINGS: they
// assert what is written, never what a harness loads (docs/native-enforcement-matrix.md records what was measured).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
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
    "Write `.claude/agents/<the agent's name>.md` in the project", 'It replaces the whole mhw agent in that project.',
    "**What does not work: a project skill with the same name as an mhw skill.** Claude Code loads mhw's copy and ignores the project's, with no warning.",
    '**What is not built:** an mhw skill that reads a file of adjustments kept in the project.',
    '**What no project adjusts, by any of these ways:** the merge rules, the holds, the verdicts and the safety rules. A project agent or skill may add to them and never loosens one.']) {
    assert.ok(flatten(SECTION).includes(clause), clause);
  }
  for (const re of [/~~/, /#\d/, /\bADR-\d/, /\b20\d\d-\d\d-\d\d\b/, /\bdecision \d/]) assert.doesNotMatch(SECTION, re);
});

test('an agent and a person are both sent there', () => {
  assert.match(text(HOME).split('\n---\n')[0], /^description: ".*when a project needs to work differently from one of mhw's skills or agents, or to add a skill of its own.*"$/m);
  assert.ok(live('README.md').includes('(method/skills/repository-onboarding/SKILL.md), *' + HEADING + '*'));
});

test('the release risk rule is adjusted by no project', () => {
  assert.ok(live('method/skills/github/SKILL.md').includes("**The paths are this workstation repository's, and no project adjusts this rule.** A project skill with this skill's name is not loaded. In a repository whose own high-risk paths differ, the rule cannot be computed from these paths, so its release candidate is `high`."));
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
