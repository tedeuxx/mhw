// The review and the retrospective write no file, and file Issues by agreement (#881). Drift checks over STRINGS: they
// assert that each rule is written in its part, not that a model follows it. The blocks that read and write the
// milestone run in rite-record.test.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { JQ, NEED, ROOT, readRepo } from '../helpers/skill-block.js';

const flat = (/** @type {string} */ s) => s.replace(/\s+/g, ' ');
const skill = (/** @type {string} */ name) => readRepo(path.join('method', 'skills', name, 'SKILL.md'));
/** The text under a heading, to the next heading of its level or above. @param {string} text @param {string} heading */
function part(text, heading) {
  const lines = text.split('\n');
  const at = lines.findIndex((l) => l.replace(/^#+ /, '') === heading && l.startsWith('#'));
  assert.ok(at >= 0, 'no heading: ' + heading);
  const level = /** @type {RegExpMatchArray} */ (lines[at].match(/^#+/))[0].length;
  let fence = false;
  const end = lines.findIndex((l, i) => {
    if (l.startsWith('```')) fence = !fence;
    return i > at && !fence && new RegExp(`^#{1,${level}} `).test(l);
  });
  return flat(lines.slice(at, end < 0 ? lines.length : end).join('\n'));
}
/** @param {string} text @param {string[]} words */
const has = (text, words) => { for (const w of words) assert.ok(text.includes(w), w); };

const GONE = /docs\/(retrospective|iteration-sweep)\b|retrospective file/i;

test('no file of method/ or of the plugin sends an agent to a record that no longer exists', () => {
  for (const known of ['ls -d docs/retrospective/*/', 'to `docs/iteration-sweep/<iteration>.md`', 'your own\n  retrospective file.']) assert.match(flat(known), GONE);
  for (const dir of ['method', 'plugins/phw']) {
    const files = fs.readdirSync(path.join(ROOT, dir), { recursive: true, withFileTypes: true }).filter((e) => e.isFile());
    assert.ok(files.length > 30, dir + ': ' + files.length);
    const hits = files.map((e) => path.join(e.parentPath, e.name)).filter((f) => GONE.test(flat(fs.readFileSync(f, 'utf8'))));
    assert.deepEqual(hits.map((f) => path.relative(ROOT, f)), [], dir);
  }
});

test('the first consultation is isolated, and only the second carries what the others found', () => {
  const retro = skill('sprint-retrospective');
  const first = part(retro, 'Step 2 — the first question, each agent alone');
  has(first, ['One at a time. Each dispatch carries, for that agent and that iteration only:',
    "**Never put in another agent's artifacts, and never summarise the iteration.**", 'The `Not filed` lines of past milestones are not in this dispatch.',
    '**Each agent returns its findings as text, and writes no file.** At most two each']);
  has(part(retro, 'Step 3 — the second question, and the agreement'), ['**Every agent asked gets all the findings, word for word**, with the `Not filed` lines']);
  has(flat(retro), ['**Ask every agent that ran, one with no `Write` too.**']);
});

test('a finding is filed only by agreement, in each rite', () => {
  has(part(skill('sprint-retrospective'), 'Step 3 — the second question, and the agreement'), [
    '**file**, **do not file**, with why, or **already covered by `#n`**', 'If only one agent ran, `harness-engineer` joins to answer, or `tech-lead` when that one is `harness-engineer`.',
    '**A finding is filed when at least one agent besides its author agrees and none objects.**',
    '**An objection gets one more round.** If it stands, the finding is not filed, and the executive report names it with the objection.']);
  has(part(skill('sprint-review'), 'After the sweep'), ['**Then dispatch `tech-lead` once, with the findings word for word.**',
    '**A finding is filed when `product-lead` and `tech-lead` both agree.**', 'A `FAILED` sweep files none.',
    '**Tell the owner at once about a mechanical finding that breaks the product for a reader.**']);
});

test('what a rite files has no ready and no milestone, and its text is public', () => {
  has(part(skill('sprint-coordination'), 'What a closing rite files'), ['**`sprint-review` and `sprint-retrospective` write no file.**',
    '**The main session files what the agents agree on**', 'no agent that a rite dispatches files an Issue.', '**File through `new-issue`**, the intake included',
    '**No milestone and no `ready`, whatever the type**: the owner gives it.', 'A finding that an open Issue covers becomes a comment there.',
    'closed as not planned counts as declined.', '`new-issue`, *When it belongs to another repository*.', 'no personal data, nothing about third parties.',
    'A confidentiality or safety finding goes to the owner and is written in neither.']);
});

test('the result line is written by every run, one with no finding and a failed one included', () => {
  const p = part(skill('github-milestones'), 'The result of a review or a retrospective');
  has(p, ['add their lines before `## Rites ran`, and update once', 'Result of sprint-retrospective 2026-01-15: 4 asked, 5 findings, filed #<n> #<n>, 3 not filed',
    'Result of sprint-review 2026-01-15: FAILED, <why>; filed none', '**Every run writes its result**, one with `0 findings, filed none, 0 not filed` too.']);
  has(part(skill('sprint-review'), 'After the sweep'), ['**Then the main session records the run**, a `FAILED` one too: the result, the findings not filed and the rite\'s line']);
  has(part(skill('sprint-retrospective'), 'Step 4 — file, then record'), ["the result, the findings not filed and the rite's line: `github-milestones`, *Rites ran*. A run that failed is recorded too."]);
});

// What a sprint delivered (#912).
test('the line in AGENTS.md selects the review of what was delivered; without it no route still means FAILED', () => {
  const review = skill('sprint-review');
  has(part(review, 'What was delivered'), ['**This part runs in every project.**',
    '**A project with no pages says so with the line `sprint-review: no pages`, alone, in its root `AGENTS.md`.** There, this part is the whole review',
    'Without the line the sweep runs too, and a project whose routes cannot be listed has `FAILED`', 'Never take a generator that broke for a project with no pages.']);
  assert.ok(readRepo('AGENTS.md').split(/\r?\n/).includes('sprint-review: no pages'), 'this repository has no pages');
  // The sweep of a project with pages keeps its words.
  has(part(review, '2. List the routes'), ['**If no generator is named, or it fails, or it prints no route, the sweep has `FAILED`**, and the report says why.']);
  has(part(review, 'The sweep'), ['**Open every route, on a phone viewport and on a desktop one, in every locale.** On each page: - take a screenshot and look at it;']);
});

test('an item is delivered only when the thing itself is there, and a link to a comment is never evidence', () => {
  const p = part(skill('sprint-review'), 'What was delivered');
  has(p, ['closed and open, and those on the `Returned to the pool` line', 'the one that starts with the marker `closing-comment:v1`', 'the message says that the comment is missing',
    '**`product-lead` checks the evidence, in the one dispatch of this rite**: it did not build the items.',
    '**delivered**: the changed artifact, or a direct result of its use, is there and shows what the closing comment says;',
    '**not proven**: there is neither, or it does not show that. A link to a comment or to a discussion is never the evidence.', '**not finished**: the item left the iteration, or is still open with work left, with why;', '**merged, to be proven in use**']);
  assert.ok(readRepo('method/skills/post-merge/SKILL.md').includes('<!-- closing-comment:v1 -->'), 'the comment that it looks for');
});

test('one message to the owner: five parts in order, the state of the collection, and no question', () => {
  const p = part(skill('sprint-review'), 'The message to the owner');
  const parts = ['**the problem**', '**what was done**, and "not released yet" when no release carries it', '**what he gains**', '**what is missing** or not proven', '**the evidence itself**, an excerpt of at most six lines or the figure recorded'];
  has(p, ['**The main session sends one message, in the chat and in his language, when the review ends**', 'in at most five short lines', ...parts,
    '**It closes with the state of the collection**', 'say that the collection was not measured.', '**It asks nothing.**']);
  const at = parts.map((w) => p.indexOf(w));
  assert.deepEqual(at, [...at].sort((a, b) => a - b));
  // Told once: the report of the retrospective points to it.
  const report = part(skill('sprint-retrospective'), 'Step 6 — one executive report, reviewed by three leads');
  has(report, ['**What was delivered is in the message of `sprint-review`**: point to it, and repeat none of it.', 'It says what the audience did, what the method should change, and which decisions wait for him']);
  assert.ok(!report.includes('It says what was delivered'));
});

test('the retrospective reads what each Issue used, split by agent, and hands it to each agent (#864)', () => {
  const retro = skill('sprint-retrospective');
  has(part(retro, 'Step 1 — who ran, and what each review cost'), ['**Then read what each Issue of the iteration used, split by agent**', '**What is missing is said as missing, never as zero**',
    '**A total marked shared holds a session that worked on other Issues too**']);
  has(part(retro, 'Step 2 — the first question, each agent alone'), ["step 1's usage of those Issues, split by agent, with what is not recorded;"]);
});

test('each finding not filed keeps a line with its reason, and the next rites read every milestone', () => {
  has(part(skill('github-milestones'), 'The result of a review or a retrospective'), [
    'Not filed, sprint-retrospective 2026-01-15: <the finding> (<the reason, in a few words>)', '**Each other finding not filed has one `Not filed` line**, with its reason.',
    'It writes again each finding of them that is still declined, and keeps their `filed` numbers in its result.', '**If GitHub refuses the length, shorten the reasons and keep every finding.**']);
  has(part(skill('sprint-coordination'), 'What a closing rite files'), ['**A declined finding stays declined.** The main session reads the `Not filed` lines of every milestone, open and closed',
    "to `product-lead` with the sweep, and to the agents with the retrospective's second question, never with the first.",
    'only if it got worse or the reason no longer holds, and the agent says which. One that breaks the product is always reported.']);
  has(part(skill('sprint-review'), '3. Dispatch `product-lead`, once'), ['**Give it also the `Not filed` lines of every milestone**, open and closed']);
  has(part(skill('github-milestones'), 'The result of a review or a retrospective'), ['keeps their `filed` numbers in its result.',
    '**A rite that files a declined finding removes its old `Not filed` line**, in whichever milestone holds it', 'as `<owner>/<repo>#<n>` for one of another repository.']);
});

test('the three places that say who opens work name the one exception, and a dispatched agent still files nothing', () => {
  has(part(skill('workflow'), 'Review does not open work'), ['**Only the owner decides what enters the queue.** A closing rite is the exception: the main session files what its agents agree on',
    'with no `ready` (`sprint-coordination`, *What a closing rite files*).', '**A dispatched agent files no Issue.**']);
  has(flat(skill('new-issue')), ['**Filed by a closing rite, whatever the type**: do not apply it. The owner gives it.',
    'The one exception is what the agents of a closing rite agreed on: it gets no `ready` and no milestone', 'No agent that the rite dispatches files an Issue.']);
  has(part(skill('sprint-planning'), 'What the closing rites filed'), ['as awaiting the owner**: no `ready`, no milestone', 'That filing by agreement is the one exception to who opens work.']);
  has(part(skill('sprint-planning'), '3b · activate'), ['**he may name those that become `ready`**', 'joins the end of the composition; naming them as he confirms is `confirm`, not `change`.']);
});

test('both leads answer each finding of the review, and a covered one is a yes', () => {
  has(part(skill('sprint-review'), 'The report'), ['**`product-lead` ends each finding with `file` or `do not file`, with why.**']);
  has(part(skill('sprint-coordination'), 'What a closing rite files'), ['**The answer `already covered by #n` is a yes to that comment, not an objection.**']);
});

test('a content finding goes to the owner, is not filed, is not declined, and is counted', () => {
  has(part(skill('sprint-coordination'), 'What a closing rite files'), [
    '**The rite files no `content` finding**: it goes to the owner in the executive report. Nobody declined it, so it gets no `Not filed` line.']);
  has(part(skill('github-milestones'), 'The result of a review or a retrospective'), [
    '**`content` findings are counted apart**: add `, <n> content for the owner` to the result.', '**Each other finding not filed has one `Not filed` line**']);
});

test('the search of closed Issues shows how each one was closed', { skip: NEED }, () => {
  const program = /issues\?state=closed&[^\n]*--jq '([^\n]*)'`/.exec(skill('new-issue'));
  assert.ok(program, 'no closed-Issue read');
  const issues = [{ number: 4, state_reason: 'not_planned', title: 'refused' }, { number: 5, state_reason: 'completed', title: 'delivered' }];
  const r = spawnSync(/** @type {string} */ (JQ), ['-r', program[1]], { input: JSON.stringify(issues), encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, '2 on this page\n4\tnot_planned\trefused\n5\tcompleted\tdelivered\n');
});

test('each agent brief but the gate\'s says that it answers a closing rite, and the gate\'s mandate gains no act', () => {
  const dir = path.join(ROOT, 'method', 'agents');
  for (const f of fs.readdirSync(dir).filter((x) => x !== 'quality-assurance.md')) has(flat(readRepo(path.join('method', 'agents', f))), ['; answer a closing rite | ']);
  assert.doesNotMatch(readRepo(path.join('method', 'agents', 'quality-assurance.md')), /answer a closing rite/);
});

test('quality-assurance writes in the repository on no dispatch', () => {
  has(flat(readRepo(path.join('method', 'agents', 'quality-assurance.md'))), ["You write in the repository on no dispatch, a closing rite's included."]);
});
