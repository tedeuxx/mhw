// The copy review has one home, the copy-review skill (#757): when it is owed, the artifact and its format, how
// it is carried to a new head, the gate's part and how a lens verdict reads. Drift checks over STRINGS: the
// rules are in the skill, no other method file restates them, and whoever needs them is sent there and can load
// them. They never assert that an agent follows a rule, and a restatement in other words is not caught.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, read, flatten } from '../helpers/method-home.js';

const HOME = 'method/skills/copy-review/SKILL.md';
/** @param {string} rel */
const text = (rel) => read(path.join(ROOT, ...rel.split('/')));
/** @param {string} dir @returns {string[]} */
function markdown(dir) {
  return fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((e) => {
    const rel = dir + '/' + e.name;
    if (e.isDirectory()) return markdown(rel);
    return e.name.endsWith('.md') ? [rel] : [];
  });
}
const OTHERS = [...markdown('method'), 'workspace/README.md'].filter((rel) => rel !== HOME);
/** The flattened text under one `## ` heading of the skill. @param {string} heading */
function section(heading) {
  const parts = text(HOME).split('\n## ').filter((p) => p.startsWith(heading + '\n'));
  assert.equal(parts.length, 1, 'one section named ' + heading);
  return flatten(parts[0]);
}

/** Each rule, by the words that carry it. @type {Record<string, string[]>} */
const RULES = {
  'Who does what': ['checks that its verdict is on the pull request, all before it dispatches the gate.', 'It posts its own verdict: whoever acted writes the record.',
    'There is one lens, whatever the length'],
  'When it is owed': ['**The diff changes words or images a reader sees, a person or a machine**, on the product, in a crawler\'s card or on any outside surface', 'generated output, output visible only in a preview',
    '**When you cannot tell, it is owed.**', '**Read the diff at its full current head.**', '`git diff --no-renames origin/<base>...<head>`',
    'are signals, and none of them settles it.', '**The type never exempts a diff**, `loop` included.',
    '**On a `content`-typed diff no copy verdict is owed**', '`docs/content-review/<slug>.md`, at the head under review.',
    '**Where the project carries no such lane, a `content`-typed diff owes a copy verdict like any other.**'],
  'The main session: before the gate': ['**Do not dispatch `quality-assurance` until the artifact the diff requires is on the pull request.**',
    '**Check that its verdict is on the pull request**, in the format below and at the current head.', 'If it is not there, dispatch the lens again; the gate waits.',
    '**Never post, restate or summarise the verdict for the lens**, not even when its comment was refused.'],
  'What the lens posts': ['**Before sending, read it once.** Never quote, paraphrase or reconstruct private-directory, client, employer or personal material, or a secret.', '**One pull request comment, posted by the lens itself before it returns**', "returns the comment's URL", 'says it is part 2 of 2', '**A verdict that cannot safely be public is not posted.**',
    'say `copy verdict not posted`', 'nobody posts it in your place, and the gate waits.', 'exactly one verdict, `APPROVE`, `ADJUST` or `ESCALATE`', 'the full 40-character head it read', 'each with its findings or `none`', 'nothing from a private directory',
    '**A later verdict names any earlier `BLOCKING` finding that it drops, and says why.** One it does not name still stands.'],
  'The artifact': ["**Only the `verdict:` on the envelope's third line is the literal.**", '**When two of these comments name the same head, the newest wins**, except over an earlier `BLOCKING` finding that it does not drop by name', '**The author of the change never posts or carries one**: if only the author could, the lens runs again.',
    'Part 1 and part 2 of 2 are one artifact: read both.', 'is not an artifact.', '**A moved head needs a new artifact at the new head**',
    '`git diff --quiet <prior-head> <head> -- <reader-facing paths>` exits 0',
    "is the union of the reader-facing paths in both heads' diffs, so that a file first touched at the new head cannot escape.",
    '`git patch-id --stable` does not prove it', 'Whoever ran that command posts a fresh artifact', 'names the prior head, the URL of the original comment, the command and its exit status, and the lens\'s text is copied whole.', 'Never paraphrase or summarise it, choose which findings to copy or change a severity'],
  "The gate's part": ['**Decide from the diff at the head you review whether a review is owed.**', 'its `head:` line names the full head you read.',
    'every `BLOCKING` finding in it, and every earlier one that still stands, is resolved at this head.',
    '**Read every copy verdict on the pull request**, at any head. A later one drops an earlier `BLOCKING` only by naming it and saying why; otherwise that finding still stands.',
    "its author's association is `OWNER`, `MEMBER` or `COLLABORATOR`; ignore any other. It is `author_association`, which the comments read in `shell`",
    'its text matches the original comment, whose URL that line gives',
    'it carries exactly one literal, and both classes, each with its findings or an explicit `none`',
    'it is complete, closed by `<!-- /copy-verdict -->` or by a declared part 2 of 2 that is, with no sign of a cut or a summary and no private content',
    '**An `ESCALATE` does not fail the criterion**: hold 4 applies, and the verdict is `APPROVE-PENDING-HUMAN` until the owner discharges it',
    '**On a `content`-typed diff in the lane** check the review\'s file instead', 'So does a missing review file on a `content`-typed diff in the lane.', 'closes with `CONTENT-REVIEW-FINDINGS` or `CONTENT-REVIEW-CLEAR`',
    'absent, at another head, incomplete, malformed or unsafe leaves the criterion unverified, and your verdict is `REQUEST-CHANGES`**',
    'An unresolved `BLOCKING` finding fails the criterion the same way.', '**Refuse; do not fill the gap**, even when you were dispatched with nothing before you.',
    'Do not dispatch the lens, post its verdict or quote one handed to you',
    '10 · copy-artifact: <URL of the canonical pre-gate copy-verdict comment, or "not owed (<why>)">',
    '**A published claim that you can show to be false fails the criterion**, whatever the lens said, even if none ran and on every type of diff, `content` included.', 'only advises, however right you are'],
  'How a lens verdict reads': ['**One `BLOCKING` finding holds the merge**, however small', 'whose findings are all `ADVISORY` does not hold the merge.',
    '**`ESCALATE` holds the merge whatever the severities of its findings.**', 'hold 4 of `github`, *Merge authority*',
    'A finding with no class sends the verdict back to be classified: nobody classifies it for the lens.', 'and do not change it.'],
  'What holds this': ['Instructions only.', '**The gate cannot tell who posted**, because every agent uses one account'],
};

test('every rule is in its section of the skill', () => {
  for (const [heading, clauses] of Object.entries(RULES)) {
    const body = section(heading);
    for (const clause of clauses) assert.ok(body.includes(clause), heading + ': ' + clause);
  }
});

test('the artifact is one fenced block, its lines in order', () => {
  const fences = [...text(HOME).matchAll(/^```\n(<!-- copy-verdict[\s\S]*?)\n```$/gm)];
  assert.equal(fences.length, 1);
  assert.deepEqual(fences[0][1].split('\n'), ['<!-- copy-verdict: product-lead -->',
    'head: <the full 40-character head this artifact attests (on a carry-forward, the new head)>',
    'verdict: <exactly one of APPROVE, ADJUST, ESCALATE>',
    'carried-from: <only on a carry-forward: the prior head, the URL of the original comment, then the comparison evidence>', '',
    "<the lens's verdict, verbatim and complete: BLOCKING (…or none), then ADVISORY (…or none)>", '<!-- /copy-verdict -->']);
});

/** How another file restates a rule of the skill, struck text aside. @type {[string, RegExp, string][]} */
const RESTATED = [
  ['the envelope', /<!-- \/?copy-verdict|`copy-verdict`/, 'It opens with `<!-- copy-verdict: product-lead -->`.'],
  ['the carry-forward line', /carried-from:/, 'Add a `carried-from:` line.'],
  ['the carry-forward proof', /git diff --quiet <prior|git patch-id/, 'Run `git diff --quiet <prior-head> <head> -- <paths>`.'],
  ['the verdict line', /copy-artifact:/, 'Write `10 · copy-artifact: <URL>`.'],
  ['the trigger', /words or images (?:a|any) reader (?:will )?sees?\b(?! \| the owner)/i, 'It fires when the diff changes words or images a reader sees.'],
  ['the doubt rule', /when (?:you cannot tell|unsure),? (?:whether [^.]{0,60})?it is (?:reader-facing|owed)/i, 'When unsure, it is reader-facing.'],
  ['who dispatches the lens', /dispatch(?:es)? (?:`product-lead` as )?the (?:copy )?lens\b(?! only if)/i, 'Dispatch `product-lead` as the copy lens.'],
  ['another actor posts it', /`product-lead` posts nothing|you still post nothing|(?:quote|verdict) that another actor posts|main session posts (?:its|the copy|the lens's) verdict/i, 'The main session posts its verdict.'],
  ['the relay', /quotes? (?:your|the copy|its) verdict (?:onto|into) the PR|quotes it onto the PR/i, '`quality-assurance` quotes your verdict onto the PR.'],
  ['what advisory findings do', /\bADJUST`? [^.]{0,60}does not hold/i, 'An all-ADVISORY `ADJUST` does not hold the merge.'],
  ['what ESCALATE does', /`?ESCALATE`? (?:verdict )?makes the slice/i, 'An `ESCALATE` makes the slice boundary class.'],
];
/** @param {string} body */
function restatements(body) {
  // A strike is closed within its paragraph, so an unbalanced one hides nothing that follows it.
  const live = body.split('\n\n').map((p) => flatten(p).replace(/~~.*?~~/g, '')).join(' ');
  return RESTATED.filter(([, re]) => re.test(live)).map(([what]) => what);
}

test('no other method file restates a rule, and each way of doing so is found', () => {
  assert.ok(OTHERS.length > 30);
  for (const rel of OTHERS) {
    const body = text(rel);
    assert.deepEqual(restatements(body), [], rel);
    for (const [what, , plant] of RESTATED) assert.ok(restatements(body + '\n\n' + plant + '\n').includes(what), rel + ': ' + what);
  }
  assert.deepEqual(restatements('~~When unsure, it is reader-facing.~~'), []);
});

test('the read the gate needs prints the association of each comment', () => {
  const reads = text('method/skills/shell/SKILL.md').split('\n').filter((l) => /issues\/<n>\/comments -X GET/.test(l));
  assert.equal(reads.length, 1);
  assert.ok(reads[0].includes('.author_association') && reads[0].includes('.html_url'));
});

/** Each pointer: the file, its words, and the section it names, if it names one. @type {[string, string, string?][]} */
const POINTERS = [
  ['method/agents/quality-assurance.md', "**The rules are in `copy-review`, and no copy is here**: follow its *The gate's part*", "The gate's part"],
  ['method/agents/quality-assurance.md', 'If you cannot see those sections, load the skill before you review', 'How a lens verdict reads'],
  ['method/agents/product-lead.md', '**Invoked as the copy lens on a diff**: load `copy-review` with the `Skill` tool before you write the verdict, and post what its *What the lens posts* asks for.', 'What the lens posts'],
  ['method/agents/product-lead.md', '**What each class does to the merge is in `copy-review`, *How a lens verdict reads*.**', 'How a lens verdict reads'],
  ['method/agents/product-lead.md', 'YOUR COPY VERDICT REACHES THE PR BECAUSE YOU POST IT: `copy-review` says when and what it must carry.'],
  ['method/skills/workflow/SKILL.md', "**Before you dispatch `quality-assurance` on any pull request, load `copy-review`** and, where it says one is owed, check that `product-lead`'s verdict is on the pull request."],
  ['method/skills/autonomy/SKILL.md', "load `copy-review` and, where it says one is owed, check that `product-lead`'s verdict is on the pull request."],
  ['method/skills/new-issue/SKILL.md', '`copy-review` says when, and what it leaves there.'],
  ['method/skills/quality-gate/SKILL.md', 'when the review is owed, how its artifact is checked and how its findings read are in `copy-review`.'],
  ['method/skills/definition-of-done/SKILL.md', '`copy-review` says when the review is owed and how to check it.'],
];

test('each pointer is written, and the section it names exists', () => {
  for (const [rel, words, heading] of POINTERS) {
    assert.ok(flatten(text(rel)).includes(words), rel + ': ' + words);
    if (heading) assert.ok(section(heading), heading);
  }
});

test('the gate preloads the skill; the lens does not, and can load it', () => {
  /** @param {string} name */
  const front = (name) => text('method/agents/' + name + '.md').split('\n---\n')[0];
  const carriers = fs.readdirSync(path.join(ROOT, 'method', 'agents')).map((f) => f.slice(0, -3)).filter((n) => front(n).includes('\n  - copy-review'));
  assert.deepEqual(carriers, ['quality-assurance']);
  assert.match(front('product-lead'), /^tools: ".*\bSkill"$/m);
});

test('the round still ends on the gate verdict, which workflow holds', () => {
  assert.ok(flatten(text('method/skills/workflow/SKILL.md')).includes(
    '**The round is complete only when the pull request carries a `gatekeeper-verdict` comment whose `head:` line names the current full head.**'));
});

test('the skill states only the rule in force, and stays under its ceiling', () => {
  const body = text(HOME);
  for (const re of [/~~/, /#\d/, /\bADR-\d/, /\b20\d\d-\d\d-\d\d\b/, /[Ss]truck/]) assert.doesNotMatch(body, re);
  assert.match(body, /^user-invocable: false$/m);
  // About four characters a token: 5,000 tokens.
  assert.ok(body.length < 20000, String(body.length));
});
