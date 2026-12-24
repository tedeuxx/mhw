// The three leads hold their mandate only, and each procedure is in one skill (#757). Drift checks over STRINGS: they
// assert that the rules are written, once and where a reader is sent, never that a session follows them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { SOURCE, read, flatten, fieldsOf } from '../helpers/method-home.js';
import { lensDecision } from '../../.github/scripts/review-status.js';

const LEADS = ['product-lead', 'tech-lead', 'harness-engineer'];
const RITES = ['work-selection', 'copy-review', 'sprint-review'];
const HISTORY = [/~~/, /#\d/, /\bADR-\d/, /\b20\d\d-\d\d-\d\d\b/, /[Ss]truck/, /\bdecision \d/, /[Ff]ormer/, /permission-guard|wip-guard|mcp-guard/];
const agentFile = (/** @type {string} */ n) => path.join(SOURCE, 'agents', n + '.md');
const skillFile = (/** @type {string} */ n) => path.join(SOURCE, 'skills', n, 'SKILL.md');
const agent = (/** @type {string} */ n) => read(agentFile(n));
const skill = (/** @type {string} */ n) => read(skillFile(n));
/** The text under one `## ` heading. @param {string} body @param {string} heading */
function part(body, heading) {
  const found = body.split('\n## ').filter((p) => p.startsWith(heading + '\n'));
  assert.equal(found.length, 1, 'one section named ' + heading);
  return found[0];
}
/** @param {string} name */
function mandate(name) {
  const m = /\| You do \| You never do \|\n\|---\|---\|\n\| (.*?) \| (.*?) \|\n/.exec(agent(name));
  assert.ok(m, name + ': the mandate table');
  return { does: m[1], never: m[2] };
}

test('each brief stays under 1,000 tokens and each skill under 5,000, with the rule in force only', () => {
  // About four characters a token.
  for (const n of fs.readdirSync(path.join(SOURCE, 'agents'))) assert.ok(read(path.join(SOURCE, 'agents', n)).length < 4000, n);
  for (const n of RITES) assert.ok(skill(n).length < 20000, n);
  for (const text of [...LEADS.map(agent), ...RITES.map(skill)]) for (const re of HISTORY) assert.doesNotMatch(text, re);
  for (const n of RITES) assert.equal(String(fieldsOf(skillFile(n)).get('user-invocable')), 'false', n);
});

test('each lead starts with 20,000 tokens or less, and with the command rules alone', () => {
  // Its brief, the skill it preloads, the list of every skill, and what Claude Code adds (about 9,300 characters, measured).
  const body = (/** @type {string} */ t) => t.slice(t.indexOf('\n---\n') + 5).length;
  const dir = path.join(SOURCE, 'skills');
  const listing = fs.readdirSync(dir).filter((d) => fs.existsSync(skillFile(d)))
    .reduce((n, d) => n + d.length + 4 + String(fieldsOf(skillFile(d)).get('description')).length, 0);
  for (const name of LEADS) {
    const preloads = [...agent(name).split('\n---\n')[0].matchAll(/^ {2}- (.+)$/gm)].map((m) => m[1]);
    assert.deepEqual(preloads, ['shell'], name);
    const total = body(agent(name)) + body(skill('shell')) + listing + 9300;
    assert.ok(total <= 80000, name + ' ' + total);
  }
});

/** @type {Record<string, { does: string[], never: string[] }>} */
const MANDATES = {
  'product-lead': { does: ['order the eligible work and select the next item', "close a `product` Issue's description with `tech-lead`, and a `content` one alone",
    'review what a change publishes, as the copy lens', 'sweep the running product when an iteration closes', 'estimate `product` and `content` items'],
  never: ['write or edit copy or code', 'open an Issue', 'apply a label', 'place work in a sprint', 'merge, judge merge readiness', "take part in closing a `loop` Issue's description"] },
  'tech-lead': { does: ["close a `product` Issue's description with `product-lead`", 'hold the architecture decisions and write their records', 'say what must exist first',
    'plan how we would know it worked', 'estimate `product` items'],
  never: ['build, edit source', 'review a diff for correctness', 'open an Issue', 'apply a label', 'merge, judge merge readiness', 'choose the next item', "closing a `loop` or `content` Issue's description"] },
  'harness-engineer': { does: ["close a `loop` Issue's description alone", 'test a harness proposal before the build', 'review the change on its pull request',
    'decide which layer can hold a control, and write the record of that decision', 'estimate `loop` items'],
  never: ['build the change (`software-engineer` does)', "merge, give the gate's verdict", 'open an Issue', 'apply a label'] },
};
test('each mandate says what the agent does and never does', () => {
  for (const [name, { does, never }] of Object.entries(MANDATES)) {
    const m = mandate(name);
    for (const act of does) assert.ok(m.does.includes(act), name + ' does: ' + act);
    for (const act of never) assert.ok(m.never.includes(act), name + ' never: ' + act);
    assert.ok(agent(name).includes('Anything outside that row belongs to someone else: name who, and stop.'), name);
  }
  // The builder of a loop change and its reviewer are two agents.
  assert.ok(String(fieldsOf(agentFile('software-engineer')).get('description')).includes('Build one ready Issue, of the product or of the harness'));
});

/** What each brief keeps because a skill cannot: it must hold before any skill loads. @type {Record<string, string[]>} */
const LIMITS = {
  'product-lead': ['Everything else you say is advice.',
    "On the method's own text you judge what it claims and how clearly it reads, never how the machinery works", "A new public claim or an endorsement is the owner's to decide: that is an `ESCALATE`.",
    '**You post only your own copy verdict, your own requests and that event.**', '**Nothing from a private directory goes into anything you return or post.**',
    '**In the browser you only look.** Never log in, send a form or type a credential.', '**Say what you could not see**'],
  'tech-lead': ['**Read what was already decided before you propose.**', '**First ask whether the instrumentation that a document claims exists at all.** Collecting anything about a reader is the owner\'s to decide.',
    '**A claim about the system is checked, or you say that it is not.**', '**SOUND**, with what you checked; **ADJUST**, with the part to change and what keeping it costs; **RECONSIDER**, with the record or the measurement it goes against.',
    "A decision about the harness or the loop is `harness-engineer`'s to record", '**`Write` and `Edit` are for the decision records, `docs/adr/`, and your own retrospective file and scratch files.**'],
  'harness-engineer': ['**Every finding says how to check it**', 'Without one it is a hypothesis, and you call it that.', 'the file wins, and you say so.',
    '**When nothing you can show to be false remains, close the lens and stop.** Never make up a finding, and never hold a change for tidiness.',
    'A moved head needs a new one; never edit an old one.', '**Before there is a pull request, your findings go on the Issue, without that marker**'],
};
test('each brief keeps the limits that must hold before a skill loads', () => {
  for (const [name, words] of Object.entries(LIMITS)) for (const w of words) assert.ok(flatten(agent(name)).includes(w), name + ': ' + w);
  for (const [name, other] of [['product-lead', 'tech-lead'], ['tech-lead', 'product-lead']]) {
    assert.ok(flatten(agent(name)).includes('**`' + other + '` is your counterpart.** Disagree first, then give the builder one demand. What you two cannot settle goes back with both positions.'), name);
  }
});

/** @type {Record<string, string[]>} */
const LOADS = {
  'product-lead': ['work-selection', 'definition-of-ready', 'copy-review', 'sprint-review', 'planning-poker', 'escalation'],
  'tech-lead': ['definition-of-ready', 'documentation-standard', 'engineering-standards', 'github', 'github-actions', 'terraform', 'versioning', 'planning-poker', 'escalation'],
  'harness-engineer': ['definition-of-ready', 'planning-poker', 'github', 'permission-rules', 'github-actions', 'versioning', 'documentation-standard', 'escalation'],
};
test('each brief names the skill of each task, every one exists, and it stops without one it needs', () => {
  for (const [name, skills] of Object.entries(LOADS)) {
    const loads = part(agent(name), 'What you load');
    assert.deepEqual([...new Set([...loads.matchAll(/`([a-z-]+)`/g)].map((m) => m[1]))].sort(), [...skills].sort(), name);
    for (const s of skills) assert.ok(fs.existsSync(skillFile(s)), s);
    assert.ok(loads.includes('**If you cannot load it, stop and return that.**'), name);
  }
});

test('the marker the lens brief shows is the one the check reads', () => {
  const fences = [...part(agent('harness-engineer'), 'What you post').matchAll(/^```\n([\s\S]*?)\n```$/gm)];
  assert.equal(fences.length, 1);
  const head = 'a'.repeat(40);
  const closed = fences[0][1].replace(/<one line: [^>]*>/, 'read the diff').replace(/<the full [^>]*>/, head);
  const comment = (/** @type {string} */ body) => [{ body, authorAssociation: 'OWNER' }];
  const say = (/** @type {string} */ body) => lensDecision(/** @type {any} */ (comment(body)), head, ['.claude/x.json'], /** @type {any} */ (() => []), 'consumer');
  assert.equal(say(closed), 'the lens is CLOSED at this head');
  assert.throws(() => say(closed.replace('\nthe lens is CLOSED', '')), /does not say the lens is CLOSED/);
});

/** Each procedure that left a brief: the skill, its section and its words there. @type {[string, string, string][]} */
const MOVED = [
  ['work-selection', 'What you read', '**While you order or select, you only read.**'],
  ['work-selection', 'What you read', '**A `content` Issue is in the pool only when the owner put it there.**'],
  ['work-selection', 'What you read', 'follow the record and say what contradicts it: a new order is a proposal, never a quiet change.'],
  ['work-selection', 'How you order', '1. **`loop` before `product`**, among what is eligible.'],
  ['work-selection', 'How you order', '2. **Inside a type, by worth**: what the reader or the loop gains, against what the item costs and what waiting costs.'],
  ['work-selection', 'How you order', '**Give the reason and the price of each place in one line, marked `judgement`**'],
  ['work-selection', 'How you order', '**An order comes with its cost**: what waits because of it. Name what you did not recommend, and why.'],
  ['work-selection', 'Several items at once', 'No number limits the set, and none is a target.'],
  ['work-selection', 'Several items at once', 'write `UNASSESSED` and what you were not shown; do not guess.'],
  ['work-selection', 'The record', '**The main session writes it, word for word, to `docs/selection/<sprint title>.md`**'],
  ['work-selection', 'The record', '**One agent and one stage in each selection.**'],
  ['work-selection', 'The verdict, when you are asked about an order', 'All four are advice.'],
  ['copy-review', 'How the lens judges', '**`BLOCKING`: something published is false now**: untrue, not earned, contradicted by another live surface, or a breach of confidentiality.'],
  ['copy-review', 'How the lens judges', '**Without that, it is advisory at most.**'],
  ['copy-review', 'How the lens judges', '**Every finding quotes the sentence, gives one clause for its class, and points a direction**; it never rewrites.'],
  ['copy-review', 'How the lens judges', '**When the diff touches a block that describes the loop, read the whole block, not only the changed lines**'],
  ['copy-review', 'How the lens judges', 'Check every proper noun against the written rule.'],
  ['copy-review', 'How the lens judges', '**Does it claim too little?**'],
  ['copy-review', 'How the lens judges', '**`APPROVE`**: publish it as it is. **`ADJUST`**: publish it after the findings. **`ESCALATE`**: it makes a new public claim, or an endorsement, that only the owner can decide.'],
  ['copy-review', 'How a lens verdict reads', "One finding is enough, however small. The gate's verdict is `REQUEST-CHANGES` until it is repaired."],
  ['sprint-review', 'What it is', '**It is not a gate and gives no verdict.**'],
  ['sprint-review', 'What it is', 'none is ever passed on as a false published claim.'],
  ['sprint-review', 'The main session: before the dispatch', "**Run the project's own route generator**"],
  ['sprint-review', 'The sweep', '**Open every route, on a phone viewport and on a desktop one, in every locale.**'],
  ['sprint-review', 'The sweep', "**Open the reader's view in an isolated context**"],
  ['sprint-review', 'The report', '**`routes emitted: N` and `routes visited: N` come first**'],
  ['sprint-review', 'The report', 'The two halves are never merged, and **an empty half says that it is empty**.'],
  ['sprint-review', 'The report', 'the routes could not be listed; the browser did not start or the first page failed; fewer routes were visited than emitted, for any reason.'],
  ['sprint-review', 'After the sweep', 'as `github-milestones`, *Rites ran*, says'],
  ['sprint-review', 'After the sweep', '**The findings are proposals.** Nothing here opens an Issue.'],
];
test('each procedure that left a brief is in the skill that owns it, and in no brief', () => {
  for (const [name, heading, words] of MOVED) {
    assert.ok(flatten(part(skill(name).replaceAll('\n## Selection <N>', '\n# Selection <N>'), heading)).includes(words), name + ', ' + heading + ': ' + words);
    for (const a of LEADS) assert.ok(!flatten(agent(a)).includes(words), a + ' still holds: ' + words);
  }
});

test('the selection record is one block, in order, and ends on its closing word', () => {
  const m = /\n```\n(## Selection [\s\S]*?)\n```\n/.exec(skill('work-selection'));
  assert.ok(m);
  const at = ['## Selection <N>', 'iteration:', 'pool-as-read:', 'read:', '### Eligible pool, ranked', '### Selection <k> of <N>', 'profile: <one agent>', 'stage: ',
    'item: #<n>', 'because: ', 'shared-files: ', '### What I could not see', 'SELECTION-RECORD'].map((w) => m[1].indexOf(w));
  assert.ok(at.every((x, i) => x >= 0 && (i === 0 || x > at[i - 1])), JSON.stringify(at));
  assert.ok(m[1].endsWith('\nSELECTION-RECORD'));
});

test('a call that needs GraphQL is written in its REST form', () => {
  for (const [n, t] of [...[...LEADS, 'software-engineer'].map((n) => [n, agent(n).split('\n---\n').slice(1).join('')]), ...RITES.map((n) => [n, skill(n)])]) {
    assert.doesNotMatch(t, /gh (?:pr|issue) (?:view|list|diff|checks|merge|comment|edit)/, n);
  }
  assert.ok(skill('sprint-review').includes("gh api repos/<owner>/<repo>/pulls/<n>/files -X GET -f per_page=100 -f page=<page> --jq '\"\\(length) on this page\", .[].filename'"));
});

test('every read that a task of product-lead needs is in the closed list of shell, word for word', () => {
  const inFence = (/** @type {string} */ t) => [...t.matchAll(/^```\n(gh api [\s\S]*?)\n```$/gm)].map((m) => m[1]);
  const list = inFence(part(skill('shell'), 'A shell limited to a list'));
  for (const name of ['work-selection', 'copy-review']) for (const c of inFence(skill(name))) assert.ok(list.includes(c), name + ': ' + c);
  const pool = inFence(part(skill('sprint-planning'), 'Step 1 — assemble the pool'));
  assert.equal(pool.length, 1);
  assert.ok(pool[0].includes('-X GET') && list.includes(pool[0]), pool[0]);
  const diff = list.filter((c) => c.includes('/pulls/<n>/files '));
  assert.equal(diff.length, 1);
  assert.ok(inFence(skill('copy-review')).includes(diff[0]));
  assert.doesNotMatch(skill('copy-review'), /git diff --no-renames/);
});

test('every agent that works on an Issue records its own event before it returns', () => {
  const words = '**Before you return, record your own event with `worklog`, without `usage`.**';
  for (const n of fs.readdirSync(path.join(SOURCE, 'agents'))) {
    // scrum-master's record of its own act is its entry.
    assert.equal(flatten(read(path.join(SOURCE, 'agents', n))).split(words).length - 1, n === 'scrum-master.md' ? 0 : 1, n);
  }
  assert.ok(flatten(skill('worklog')).includes('`scrum-master` records only its own acts, and that comment is its entry.'));
  assert.ok(flatten(skill('worklog')).includes('An agent whose shell is limited to a list writes no file and does not run the check below'));
});

test('planning ranks by the same rule as selection, and keeps no second one', () => {
  const plan = flatten(skill('sprint-planning'));
  assert.ok(plan.includes('**It ranks as `work-selection`, *How you order*, says**: `loop` before `product`, and inside a type by worth'));
  assert.ok(plan.includes('**Do not reorder it yourself.**'));
  assert.doesNotMatch(plan, /Invent no other rule|None orders within a class|ranks by the ratified rules alone/);
});

test('a false claim is described in the same words everywhere, and they agree with hold 4', () => {
  const words = '**A published claim shown to be false goes back to its author for repair, as rework on the same pull request. While a `BLOCKING` truth finding stands at the head being merged, hold 4 of `github` applies. A new copy verdict at the repaired head clears it.**';
  const files = ['method/agents/product-lead.md', 'method/skills/copy-review/SKILL.md', 'method/skills/definition-of-done/SKILL.md'];
  for (const f of files) assert.equal(flatten(read(path.join(SOURCE, '..', f))).split(words).length - 1, 1, f);
  for (const dir of ['agents', 'skills']) for (const e of fs.readdirSync(path.join(SOURCE, dir), { recursive: true })) {
    const f = path.join(SOURCE, dir, String(e));
    if (f.endsWith('.md')) assert.doesNotMatch(flatten(read(f)), /nothing for the owner to decide|false goes back for rework/, f);
  }
  const github = flatten(skill('github'));
  assert.ok(github.includes('4. **An explicit `ESCALATE` from a lens**, or a `BLOCKING` truth finding from `product-lead`.'));
  assert.ok(github.includes('"lens-escalate": "an explicit lens `ESCALATE`, or a `BLOCKING` truth finding from `product-lead`"'));
});
