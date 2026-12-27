// The parts of `github` that are one activity each are skills of their own (#757). Drift checks over STRINGS, except the
// risk rule, which is run: they assert that the rules are written and reachable, never that a session loads the skill.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, read, flatten } from '../helpers/method-home.js';

const PARTS = ['post-merge', 'versioning', 'permission-rules', 'repository-settings'];
/** @param {string} name */
const skill = (name) => read(path.join(ROOT, 'method', 'skills', name, 'SKILL.md'));
/** @param {string} name */
const agent = (name) => read(path.join(ROOT, 'method', 'agents', name + '.md'));
const GITHUB = skill('github');
const HISTORY = [/~~[^`…]/, /#\d/, /\bADR-\d/, /\b20\d\d-\d\d-\d\d\b/, /\bformer(ly)?\b/i, /\blegacy\b/i, /\bmeasured (on|20)/i, /Claude Code \d/];
/** @param {string} t @param {string} key */
const field = (t, key) => new RegExp('^' + key + ': (.*)$', 'm').exec(t.split('\n---\n')[0])?.[1] ?? '';

test('each part states only the rule in force, under the size target', () => {
  for (const name of PARTS) {
    const t = skill(name);
    for (const re of HISTORY) assert.doesNotMatch(t, re, name);
    // The target is 5,000 estimated tokens; bytes divided by three over-estimates English prose.
    assert.ok(Buffer.byteLength(t) / 3 < 5000, name + ': ' + Buffer.byteLength(t));
  }
});

test('the description says when to load it and when not, and the owner does not type it', () => {
  for (const name of PARTS) {
    const d = field(skill(name), 'description');
    assert.match(d, / Use (when|before|right after) /, name);
    const not = / Not for (.*)"$/.exec(d);
    assert.ok(not, name);
    for (const [, other] of not[1].matchAll(/see ([a-z-]+)/g)) assert.ok(fs.existsSync(path.join(ROOT, 'method', 'skills', other, 'SKILL.md')), name + ': ' + other);
    assert.equal(field(skill(name), 'user-invocable'), 'false', name);
  }
});

test('github says, where each part is needed, to load it, and keeps no copy', () => {
  const live = flatten(GITHUB);
  for (const words of ['**Load `versioning` before you choose or judge the label, set or change a version, or re-run or repair a release.**',
    '**Load `permission-rules` before you add or change an allow, ask or deny entry, or explain a refusal or an unexpected prompt.**',
    "**Load `repository-settings` before you set or check a repository's protection, merge methods, required statuses or review app.**",
    '**Load `post-merge` before you merge: it holds the proof and the closing steps. If it does not load, do not merge.**',
    '**As soon as the pull request is merged, whoever merged it, do what `post-merge` says before you report anything as delivered**',
    'load that skill to post one.**']) assert.equal(live.split(words).length, 2, words);
  // Every paragraph of a part is in that part only.
  const paragraphs = (/** @type {string} */ t) => t.split(/\n\s*\n/).map(flatten).filter((p) => p.length > 80);
  const seen = new Map([...paragraphs(GITHUB)].map((p) => [p, 'github']));
  for (const name of PARTS) for (const p of paragraphs(skill(name))) {
    assert.ok(!seen.has(p), name + ' and ' + seen.get(p) + ': ' + p.slice(0, 80));
    seen.set(p, name);
  }
});

test('what is hard to undo stays in github', () => {
  for (const heading of ['Merge authority — the canonical contract', 'The contract', 'What each hold covers', 'The four verdicts',
    'Who executes a held merge', "The owner's own merge discharges a hold too", 'The evidence rule for owner-dependent criteria',
    'Before the merge: every condition', 'One merge at a time', 'The merge']) {
    assert.match(GITHUB, new RegExp('^#{2,6} ' + heading, 'm'), heading);
  }
  for (const name of PARTS) assert.doesNotMatch(skill(name), /```(merge-authority-contract|release-risk-rule)|gh pr merge N|pulls\/N\/merge/, name);
});

test('a release is announced only when all five of its proofs hold', () => {
  const live = flatten(skill('post-merge'));
  for (const words of ['Do not announce a release until all of these hold:', '1. the pull request is `MERGED` with a merge commit;',
    '2. the newest run of the release workflow for that change succeeded', '3. the latest release is published, neither draft nor prerelease, and its numeric SemVer tag is newer',
    '4. that tag contains the merge commit', '5. `delivery-ci` succeeded on the merged head, whoever merged.']) assert.ok(live.includes(words), words);
});

test('no agent preloads a part, each one that needs it is told to load it, and can', () => {
  const NEEDS = { 'quality-assurance': ['post-merge', 'versioning'], 'software-engineer': ['versioning', 'permission-rules'],
    'harness-engineer': ['versioning', 'permission-rules'], 'tech-lead': ['versioning'] };
  for (const file of fs.readdirSync(path.join(ROOT, 'method', 'agents'))) {
    const name = file.replace(/\.md$/, '');
    const front = agent(name).split('\n---\n')[0];
    for (const part of PARTS) assert.ok(!front.includes('- ' + part + '\n') && !front.endsWith('- ' + part), name + ' preloads ' + part);
    for (const part of NEEDS[/** @type {keyof typeof NEEDS} */ (name)] ?? []) assert.ok(agent(name).includes('`' + part + '`') || agent(name).includes('`/' + part + '`'), name + ': ' + part);
    assert.ok(field(agent(name), 'tools').replace(/"/g, '').split(', ').includes('Skill'), name);
  }
});

test('a rule that left github is still in the release risk rule: a change to any part is high risk', () => {
  const rule = JSON.parse(/** @type {RegExpExecArray} */ (/^```release-risk-rule\n([\s\S]*?)\n```$/m.exec(GITHUB))[1]);
  for (const name of PARTS) assert.ok(rule['high-risk-paths']['merge route'].includes('method/skills/' + name + '/SKILL.md'), name);
});

test('the list of skills every session sees does not grow with the split', () => {
  // Each session gets the name and the description of every skill. Before the splits: 28 skills, 15,717 characters. Each more
  // costs four of list marks, and the pointers to the first four add up to 127 to what an agent preloads.
  const dir = path.join(ROOT, 'method', 'skills');
  const total = fs.readdirSync(dir).filter((d) => fs.existsSync(path.join(dir, d, 'SKILL.md')))
    .reduce((n, d) => n + d.length + (JSON.parse(field(skill(d), 'description'))).length, 0);
  // 28 skills were there when the limit was measured; each one more costs its list punctuation.
  assert.ok(total + 8 * 4 + 127 <= 15717, String(total));
});

test('the README counts the skills and who types them, and the push to main is stated as the floor leaves it', () => {
  const dir = path.join(ROOT, 'method', 'skills');
  const typed = fs.readdirSync(dir).filter((d) => fs.existsSync(path.join(dir, d, 'SKILL.md'))).map((d) => field(skill(d), 'user-invocable'));
  const words = '6 agents and ' + typed.length + ' skills';
  assert.ok(flatten(read(path.join(ROOT, 'README.md'))).includes(words), words);
  const count = (/** @type {string} */ v) => typed.filter((t) => t === v).length;
  assert.ok(read(path.join(ROOT, 'README.md')).includes("`true` on the owner's " + count('true') + ' commands, `false` on the other ' + count('false') + ','));
  // Another settings layer may deny it, so the text speaks for the floor only.
  assert.ok(skill('permission-rules').includes('**A bare `git push` while on `main` is not denied by the floor.**'));
  assert.ok(skill('permission-rules').includes('Eight temporary patterns refuse a push that names'));
  assert.ok(flatten(GITHUB).includes('No direct push to the trunk (the deny floor passes a bare `git push`),'));
});

test('github states only the rule in force, says each once, and does not grow back', () => {
  for (const re of [...HISTORY, /\bstruck\b/i, /\bdecision \d/, /permission-guard|wip-guard/]) assert.doesNotMatch(GITHUB, re);
  // About 9,300 tokens at four characters each. The target is 5,000: what is left above it is rules, not prose.
  assert.ok(GITHUB.length <= 37800, String(GITHUB.length));
  const contract = JSON.parse(/** @type {RegExpExecArray} */ (/^```merge-authority-contract\n([\s\S]*?)\n```$/m.exec(GITHUB))[1]);
  const prose = flatten(GITHUB.replace(/^```[\s\S]*?^```$/gm, ''));
  for (const key of ['owner-check', 'owner-merge', 'owner-evidence']) {
    // The block carries the rule: twelve words of it in a row in the prose are a second home.
    const words = contract[key].split(' ');
    for (let i = 0; i + 12 <= words.length; i++) assert.ok(!prose.includes(words.slice(i, i + 12).join(' ')), key + ': ' + words.slice(i, i + 12).join(' '));
  }
});

test('the steps before a merge that no status covers are all in github', () => {
  const at = GITHUB.indexOf('#### Before the merge: every condition');
  const steps = flatten(GITHUB.slice(at, GITHUB.indexOf('#### One merge at a time')));
  for (const words of ['1. **The pull request is open, and its head is the one that was reviewed.**', '2. **Every status in the table is success on this head**, in its newest run. A newer failed or running run blocks',
    'a status that is not there yet is pending, never a pass',
    '**Where no review status can be posted**, because the repository has no `review-status` workflow on its default branch, check directly what each `review/` row says, or by the dry run. Merge only when each one holds.',
    '**`review/harness-engineer` does not apply to a release candidate.**', '3. **No other check on the head is failed or pending**', '4. **`mergeable_state` is `clean` or `has_hooks`.** On `unknown`, read again; on anything else, stop',
    'Never use *Update branch* or `--admin` for it.', "5. **On a merge that publishes to production, or a high-risk release candidate, the owner's go**", "6. **On a release candidate, also do what the repository's own delivery route asks"]) assert.ok(steps.includes(words), words);
  assert.ok(flatten(GITHUB).includes('**Merge commits only: never squash, never rebase.**'));
  assert.ok(flatten(GITHUB).includes('**Anything else, a failed fetch included: do not merge.** Say which. If the base moved, the author takes it in,'));
  // Both merge commands pin the head that was read.
  for (const cmd of ['gh pr merge N --repo OWNER/REPO --merge --match-head-commit HEAD_SHA', 'gh api repos/OWNER/REPO/pulls/N/merge -X PUT -f merge_method=merge -f sha=HEAD_SHA']) assert.ok(GITHUB.includes('\n' + cmd + '\n'), cmd);
  assert.ok(flatten(GITHUB).includes('Never `--squash`, `--rebase`, `--auto` or `--admin`'));
});
