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

test('what makes a decision his: an agent decides what can be undone with evidence, and a promise that changes is always his', () => {
  const p = part(SKILL, "What makes a decision the owner's");
  for (const words of ['**Decide what can be undone and what you have the evidence for, then report it.** Raise it when either is missing.',
    '**A change to what an Issue promises always goes to the owner**, however small or easy to undo: adding to it, cutting it, deferring it or dropping it.',
    '**Carrying out a decision already made is not a new decision.**', '**There is no escalation without work on a filed Issue**, whether or not a sprint is open.',
    '**No number says how far time or cost may run before you raise it.** Do not invent one.']) assert.ok(p.includes(words), words);
  // The user brief says the same, and the test it replaces is in no method file.
  assert.ok(flatten(text('global/AGENTS.md')).includes('4. **Decide what is yours.** If it is reversible and you have the evidence, decide and report. Ask only what is the owner\'s.'));
  assert.ok(flatten(SKILL).includes('it is the floor: where it and this skill differ, follow the stricter.**'));
  const former = /trade test|act with a trade|trades? (?:nothing|scope for|time, cost)|trigger is a (?:\*\*)?trade/i;
  assert.match('**The trigger is a trade** of time', former);
  for (const rel of FILES) assert.doesNotMatch(flatten(text(rel)), former, rel);
});

test('a decision has options, an act has none, and the five rules keep their words', () => {
  const d = part(SKILL, 'Decision or act');
  for (const words of ['| The form | options, each with its consequence | the opening, then one line: the act and the full URL. No options, no recommendation |',
    '**The test: is there a second option you would defend?** If not, it is an act.', 'because the loop cannot perform it, never because a choice exists.']) assert.ok(d.includes(words), words);
  const ask = part(SKILL, 'How to ask the owner');
  for (const words of ['**Rule 1 governs every ask directed to the owner', 'Keep every remaining ask until after he answers',
    'Each option states its consequence in its own visible text.', 'cannot be reduced to that many choices is not ready to reach him.', 'every option is the same act at a different time.',
    '**Never a bare `#N`**, and never a number with only a label', 'he would never see the question it suppressed.']) assert.ok(ask.includes(words), words);
});

// Each of the six rules of #898 stands in one file. The first mention stands in the skill too: a subagent does not get that part of the brief.
test('context and consequence, the first mention, a result, a cost and a link: each rule in its place (#898)', () => {
  const ask = part(SKILL, 'How to ask the owner');
  const here = ['**A result comes in this order:** the problem, what changed, what he gains, what is missing, the evidence last.',
    '**Evidence is the thing itself, shown in the text**: the configuration that changed, as a short excerpt before and after with a link to the file at its commit, or the direct result of its use, such as the figure recorded. A link to a comment or to an Issue\'s discussion is not evidence.',
    // A subscription, a spend limit, neither.
    '**A request that spends says its estimated share of the weekly allowance, how much is used and when it renews**, with no dollar figure.',
    'With no allowance, it gives the share of his spend limit; with neither, the list price. What cannot be read is "not known", never a guess.',
    '**Beside a link, say where it was seen to open badly, where it opened well, and when.** If nobody looked, say nothing. Keep the observation where the project records the link; a newer one replaces it.'];
  for (const words of here) assert.ok(ask.includes(words), words);
  assert.ok(ask.includes('**Context and consequence open every message**, in one or two plain lines, and assume that he has no background.'));
  assert.ok(ask.includes('**The first mention of an Issue or a pull request says what it changes and for whom**, or that no user will notice'));
  const brief = flatten(text('global/AGENTS.md'));
  assert.ok(brief.includes('**Context and consequence first.**') && brief.includes('Its first mention also says what it changes and for whom'));
  for (const rel of [...FILES.filter((f) => f !== HOME), 'global/AGENTS.md']) {
    for (const words of here) assert.ok(!flatten(text(rel)).includes(words), rel + ': ' + words);
  }
  for (const rel of [...FILES, 'global/AGENTS.md']) assert.doesNotMatch(text(rel), /technical register/i, rel);
  // The cost of a choice is the share, never tokens, and the record of an answer quotes what he read.
  assert.ok(part(SKILL, "What makes a decision the owner's").includes('in its share of the allowance (*How to ask the owner*) and in scope.'));
  assert.ok(flatten(text('method/skills/need-me/SKILL.md')).includes('quoting the question as he read it, its opening lines included, and his words'));
  assert.ok(flatten(text('method/skills/sprint-retrospective/SKILL.md')).includes('Take up to ten of the iteration, the newest first, and count how many opened with the context and the consequence and held one decision'));
});

test('workflow keeps what always reaches the owner, whether or not the skill loads, and says when to load it', () => {
  const p = part(text('method/skills/workflow/SKILL.md'), 'Impediments and escalations');
  assert.ok(p.includes('**An act that only the owner may perform, a lens `ESCALATE`, and a confidentiality or safety finding always reach him**, whatever else happens, and whether or not that skill loads. A confidentiality or safety finding never goes in a tracker comment.'));
  assert.ok(p.includes('**No agent puts to the owner what work on a filed Issue raises, and neither does the main session on its own account: `scrum-master` assesses it first. Load `escalation` before you raise something, answer a request, call or join a meeting, or put any question, decision or action to the owner.**'));
});

/** @type {[string, string][]} */
const LOADS = [
  ['method/agents/tech-lead.md', '- to raise anything for the owner, or when a meeting calls you: `escalation`.'],
  ['method/agents/product-lead.md', '- to raise anything for the owner, or when a meeting calls you: `escalation`.'],
  ['method/agents/harness-engineer.md', '- to raise anything for the owner, or when a meeting calls you: `escalation`.'],
  ['method/agents/software-engineer.md', '- `escalation`, before you raise something'],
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
  assert.ok(paragraphs.length > 18, String(paragraphs.length));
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

test('every pointer to a part of the old workflow names a section that exists', () => {
  const heads = (/** @type {string} */ n) => [...text('method/skills/' + n + '/SKILL.md').replace(/^```[\s\S]*?^```$/gm, '').matchAll(/^#{2,3} (.+)$/gm)].map((m) => m[1]);
  /** @type {Record<string, number>} */
  const seen = {};
  for (const name of ['workflow', 'escalation', 'github-milestones', 'sprint-coordination']) {
    const have = heads(name);
    // The one shortened form in use is a heading up to its colon.
    const ok = (/** @type {string} */ h) => have.some((x) => x === h || x.startsWith(h + ': '));
    for (const rel of FILES) {
      for (const m of flatten(text(rel)).matchAll(new RegExp('`/?' + name + "`(?: skill)?(?:'s|,)? ?\\(?\\*{1,2}([A-Z][^*]+?)\\*{1,2}", 'g'))) {
        // `name` **Bold sentence.** is prose, not a pointer.
        if (/[.:]$/.test(m[1])) continue;
        seen[name] = (seen[name] ?? 0) + 1;
        assert.ok(ok(m[1]), rel + ' -> ' + name + ': ' + m[1]);
      }
    }
  }
  assert.ok(seen.workflow > 3 && seen.escalation > 5 && seen['github-milestones'] > 3 && seen['sprint-coordination'] >= 1, JSON.stringify(seen));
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
