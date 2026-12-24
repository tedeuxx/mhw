// How something reaches the owner is one skill, out of `workflow` and `engineering-standards` (#757). Drift checks over
// STRINGS: they assert that each rule is written once and that a reader is sent to it, never that a session follows it. The
// route, the meeting and the limits of `scrum-master` are pinned in scrum-master-mandate.test.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, read, flatten } from '../helpers/method-home.js';

const HOME = 'method/skills/escalation/SKILL.md';
/** @param {string} rel */
const text = (rel) => read(path.join(ROOT, ...rel.split('/')));
const SKILL = text(HOME);
/** @param {string} t @param {string} key */
const field = (t, key) => new RegExp('^' + key + ': (.*)$', 'm').exec(t.split('\n---\n')[0])?.[1] ?? '';
/** @param {string} t @param {string} heading */
function part(t, heading) {
  const parts = t.split('\n## ').filter((p) => p.startsWith(heading + '\n'));
  assert.equal(parts.length, 1, 'one section named ' + heading);
  return flatten(parts[0]);
}
const FILES = ['method/agents', 'method/skills'].flatMap((d) => fs.readdirSync(path.join(ROOT, d), { recursive: true }).map(String)
  .filter((f) => f.endsWith('.md')).map((f) => d + '/' + f.split(path.sep).join('/')));

test('it states only the rule in force, under the size target, and the owner does not type it', () => {
  for (const re of [/~~/, /#\d/, /\bADR-\d/, /\b20\d\d-\d\d-\d\d\b/, /\bdecision \d/, /\bstruck\b/i, /\bformer(ly)?\b/i, /-guard|\bhooks?\/|Codex|Kiro/]) assert.doesNotMatch(SKILL, re);
  // The target is 5,000 estimated tokens; bytes divided by three over-estimates English prose.
  assert.ok(Buffer.byteLength(SKILL) / 3 < 5000, String(Buffer.byteLength(SKILL)));
  assert.equal(field(SKILL, 'user-invocable'), 'false');
});

test('what makes a decision his: the wording in force, unchanged until he settles it against the user brief', () => {
  const p = part(SKILL, "What makes a decision the owner's");
  for (const words of ['**There is no escalation without work on a filed Issue.**', 'never whether a sprint is open',
    '**The trigger is a trade** of time (hours of work and of waiting), cost (tokens) or scope (what the Issue promises) for that item.',
    '**Anything that moves scope is a candidate, not an automatic escalation.**',
    "**An act with no trade is the loop's, however irreversible it is.**", "**An act with a trade is the owner's, however cheap and reversible it is.**",
    "**This loop's rule is the trade test**, not *reversibility, not seniority*", 'it decides what may never execute without a human, not whose decision a choice is.',
    '**No number says how far time or cost may run before it is worth escalating.** Do not invent one.']) assert.ok(p.includes(words), words);
  // The other wording, in the user brief: neither was changed here.
  assert.ok(flatten(text('global/AGENTS.md')).includes('4. **Decide what is yours.** If it is reversible and you have the evidence, decide and report. Ask only what is his.'));
  assert.ok(flatten(SKILL).includes('it is the floor: where it and this skill differ, follow the stricter.**'));
});

test('a decision has options, an act has none, and the five rules keep their words', () => {
  const d = part(SKILL, 'Decision or act');
  for (const words of ['| The form | options, each with its consequence | one line: the act and the full URL. No options, no recommendation |',
    '**The test: is there a second option you would defend?** If not, it is an act.', 'because the loop cannot perform it, never because a choice exists.']) assert.ok(d.includes(words), words);
  const ask = part(SKILL, 'How to ask the owner');
  for (const words of ['**Rule 1 governs every ask directed to the owner', 'Keep every remaining ask until after he answers', '**The interruption is a tweet; the context lives in the options**',
    'name the objects, not the process', 'cannot be reduced to that many choices is not ready to reach him.', 'every option is the same act at a different time.',
    '**Never a bare `#N`**, and never a number with only a label', 'he would never see the question it suppressed.']) assert.ok(ask.includes(words), words);
});

test('workflow keeps what always reaches the owner, whether or not the skill loads, and says when to load it', () => {
  const p = part(text('method/skills/workflow/SKILL.md'), 'Impediments and escalations');
  assert.ok(p.includes('**An act that only the owner may perform, a lens `ESCALATE`, and a confidentiality or safety finding always reach him**, whatever else happens, and whether or not that skill loads. A confidentiality or safety finding never goes in a tracker comment.'));
  assert.ok(p.includes('**No agent puts to the owner what work on a filed Issue raises, and neither does the main session on its own account: `scrum-master` assesses it first. Load `escalation` before you raise something, answer a request, call or join a meeting, or put any question, decision or action to the owner.**'));
});

/** @type {[string, string][]} */
const LOADS = [
  ['method/agents/tech-lead.md', '**Load `escalation` before you raise something for the owner or answer in a meeting.**'],
  ['method/agents/product-lead.md', '**Load `escalation` before you raise something for the owner or answer in a meeting.**'],
  ['method/agents/harness-engineer.md', '**Load `escalation` before you raise something for the owner or answer in a meeting.**'],
  ['method/agents/quality-assurance.md', '- `escalation`, when you have something to raise;'],
  ['method/skills/autonomy/SKILL.md', '**Load `escalation` too before you put anything to the owner or raise something for him**'],
  ['method/skills/need-me/SKILL.md', "the `escalation` skill's **How to ask the owner**, where it is installed. Load it."],
  ['method/skills/engineering-standards/SKILL.md', '`escalation` holds it: what may interrupt him, by which route, and in which form. Load it before you put anything to him.'],
];
test('each reader is told to load it, and can; only scrum-master starts with it', () => {
  for (const [rel, words] of LOADS) assert.ok(flatten(text(rel)).includes(words), rel);
  for (const rel of FILES.filter((f) => f.startsWith('method/agents/'))) {
    const front = text(rel).split('\n---\n')[0] + '\n';
    assert.equal(front.includes('\n  - escalation\n'), rel.endsWith('/scrum-master.md'), rel);
    assert.ok(field(text(rel), 'tools').replace(/"/g, '').split(', ').includes('Skill'), rel);
  }
});

test('no other method file keeps the text, and every pointer names a section that exists', () => {
  const paragraphs = SKILL.split('\n---\n')[1].split(/\n\s*\n/).map(flatten).filter((p) => p.length > 80 && !p.startsWith("The owner reads a piece in the application's"));
  assert.ok(paragraphs.length > 20, String(paragraphs.length));
  const moved = /The escalation standard|DECISION or ACTION|Who composes the options|`workflow`(?: skill)?(?:'s|,)? \*(?:How to ask the owner|The route|The meeting)\*/;
  assert.match("the `workflow` skill's *How to ask the owner*", moved);
  let pointers = 0;
  for (const rel of FILES.filter((f) => f !== HOME)) {
    const body = flatten(text(rel));
    for (const p of paragraphs) assert.ok(!body.includes(p), rel + ': ' + p.slice(0, 80));
    assert.doesNotMatch(body, moved, rel);
    for (const m of body.matchAll(/`escalation`(?: skill)?(?:'s|,| \()* ?\(?\*{1,2}([A-Z][^*]+?)\*{1,2}/g)) {
      pointers++;
      assert.ok(SKILL.includes('\n## ' + m[1] + '\n'), rel + ': ' + m[1]);
    }
  }
  assert.ok(pointers >= 9, String(pointers));
});

test('a change to it makes a release candidate high risk: it says who waits for whom', () => {
  const rule = JSON.parse(/** @type {RegExpExecArray} */ (/^```release-risk-rule\n([\s\S]*?)\n```$/m.exec(text('method/skills/github/SKILL.md')))[1]);
  assert.ok(rule['high-risk-paths']['merge route'].includes(HOME));
});

test('the two rules about controls stay in engineering-standards', () => {
  const p = part(text('method/skills/engineering-standards/SKILL.md'), 'How something reaches the human');
  assert.ok(p.includes('**A preventive control whose false positives cannot be seen by the person it protects is worse than no control**'));
  assert.ok(p.includes('**A control is not in force until you have measured that its layer sees the act**'));
});
