// The skills, the installed brief and the root brief state only the rule in force (#757, decisions 48, 49, 55, 58, 63).
// Drift checks over STRINGS: no history, no citation used as justification, a size target, one home for each
// paragraph, and the REST form where a cloud session refuses the other. They never assert that an agent follows a rule.
// Every skill is slimmed: a skill that carries history has no list to stand on.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, read, byCode } from '../helpers/method-home.js';

const DIR = path.join(ROOT, 'method', 'skills');
const ALL = fs.readdirSync(DIR).filter((n) => fs.existsSync(path.join(DIR, n, 'SKILL.md'))).sort(byCode);
const SLIM = ALL;
/** Above the target, on purpose: the merge contract, and the gate's evidence, review and verdict, each stay in one text. */
const OVER = ['github', 'quality-gate'];
const TARGET = 20000;
/** @param {string} name */
const skill = (name) => read(path.join(DIR, name, 'SKILL.md'));
/** @param {string} rel */
const text = (rel) => read(path.join(ROOT, ...rel.split('/')));
/** @param {string} s */
const flat = (s) => s.split(/\s+/).filter(Boolean).join(' ');
/** The prose: fenced blocks and code spans out, because an example carries numbers and colours. @param {string} s */
const prose = (s) => s.replace(/^( *)(`{3,})[^\n]*\n[\s\S]*?^\1\2`*$/gm, '').replace(/`[^`\n]*`/g, '');
const HISTORY = [/~~/, /(?<!PR |session, )#\d/, /\bADR-\d/, /\b20\d\d-\d\d-\d\d\b/, /\bformer(?:ly)?\b/i, /\bmeasured (?:on|20)/i, /Claude Code \d/];
/** @param {string} s */
const history = (s) => HISTORY.filter((re) => re.test(prose(s))).map(String);

test('the history patterns catch what they are for, and the prose filter hides only code', () => {
  for (const hit of ['~~old~~', 'gone since #61.', 'see ADR-0012', 'on 2026-11-01', 'the former skill', 'measured on a build', 'Claude Code 2.1']) {
    assert.notDeepEqual(history(hit), [], hit);
  }
  assert.deepEqual(history('```\n~~x~~ #12\n```\nUse `#456 (ADRs)`.\n'), []);
  assert.notDeepEqual(history('```\nx\n```\nSince #12.\n'), []);
});

test('every slimmed skill, the brief and AGENTS.md carry no history and cite no record', () => {
  assert.ok(SLIM.length >= 25, String(SLIM.length));
  const found = [...SLIM.map((n) => /** @type {const} */ ([n, skill(n)])),
    ...['global/AGENTS.md', 'AGENTS.md'].map((f) => /** @type {const} */ ([f, text(f)]))]
    .flatMap(([n, t]) => history(t).map((h) => n + ': ' + h));
  assert.deepEqual(found, []);
});

test('a slimmed skill is within the target, and the ones above it are named', () => {
  const over = SLIM.filter((n) => skill(n).length > TARGET);
  assert.deepEqual(over, OVER);
});

test('no paragraph is written in two slimmed skills', () => {
  // One text in several places by design, each held equal by its own test: the content-lane note
  // (test/render/method-content-lane.test.js), the unmoved project's line (release-standard.test.js) and the rites' notice.
  const SHARED = ['**The content lane is project-level.**', '**A project whose release workflow still pushes', "> **The owner does not type this skill's name**"];
  /** @type {Map<string, string>} */
  const seen = new Map();
  const twice = [];
  for (const n of SLIM) {
    for (const p of new Set(prose(skill(n).split('\n---\n').slice(1).join('\n')).split(/\n\s*\n/).map(flat))) {
      if (p.length < 160 || SHARED.some((s) => p.startsWith(s))) continue;
      const first = seen.get(p);
      if (first) twice.push(first + ' and ' + n + ': ' + p.slice(0, 80));
      seen.set(p, n);
    }
  }
  assert.ok(seen.size > 100, String(seen.size));
  assert.deepEqual(twice, []);
});

test('the slimmed skills write the REST form: a cloud session refuses gh issue and gh pr', () => {
  // shell names them as the example of where --repo goes, and in the section for an agent limited to a list.
  const found = SLIM.filter((n) => n !== 'shell').flatMap((n) => (skill(n).match(/\bgh (?:issue|pr|label) (?:view|list|create|comment|edit|close|diff|checks|merge)\b[^`\n]*/g) || [])
    .map((m) => n + ': ' + m));
  // The pinned merge and its cloud form are both in github, the merge's own skill. autonomy names one only to say that it is refused.
  assert.deepEqual(found.filter((f) => f !== 'autonomy: gh pr merge --squash' && !/^(?:github|post-merge|permission-rules|versioning|repository-settings): /.test(f)), []);
});

test('native first: one line at intake, asked for by ready and checked by done', () => {
  assert.match(skill('new-issue'), /^native: /m);
  const ready = flat(skill('definition-of-ready'));
  assert.ok(ready.includes('**On a `loop` Issue, a `native:` line**'));
  assert.ok(flat(skill('definition-of-done')).includes('**Native first** — on a `loop` Issue, the build uses the native mechanism'));
  assert.ok(flat(text('global/AGENTS.md')).includes('Commandment 1 is applied at intake: the `new-issue` skill asks'));
});

test('whoever did the work records it, and only the dispatching session reports usage', () => {
  const w = flat(skill('worklog'));
  for (const clause of ['**Who records it: whoever did the work, at that moment, and never another on their behalf.**',
    'writes its own event before it returns', 'It leaves `usage` out', '`scrum-master` records only its own acts']) assert.ok(w.includes(clause), clause);
});

test('memory is an inbox: saved at once, promoted by pull request, removed only with a yes', () => {
  const brief = text('global/AGENTS.md').split("\n## Claude's memory is an inbox\n");
  assert.equal(brief.length, 2, 'one section');
  const s = flat(brief[1].split('\n## ')[0]);
  for (const clause of ['is saved in memory at once', '**Promote it by pull request**', 'remove it only with his yes.**',
    'never anything that *What you must do* keeps off this machine']) assert.ok(s.includes(clause), clause);
  assert.match(flat(skill('sprint-retrospective')), /memory/);
});

test('the brief keeps the evidence of the deployment lock in its own words', () => {
  const lock = flat(text('global/AGENTS.md').split("\n## Ethical lock on the owner's own aims\n")[1].split('\n## ')[0]);
  for (const clause of ['with this evidence, for the exact revision', '**the regression suite complete and green**', '**the installed revision proven in STG**',
    'anything medium or higher, unclassified or inconclusive blocks', "needs the owner's explicit approval for that revision and that deployment", '**recovery prepared**']) {
    assert.ok(lock.includes(clause), clause);
  }
});

test('autonomy keeps every act that stays forbidden, and the warning that a prompt protects nothing there', () => {
  const s = skill('autonomy').split('\n## What autonomy does NOT extend to\n');
  assert.equal(s.length, 2, 'one section');
  const part = s[1].split('\n## ')[0];
  const items = [...part.replace(/\n  /g, ' ').matchAll(/^- (.*)[;.]$/gm)].map((m) => m[1]);
  // Each act is on its own line, so a missing one is a missing item and never a shorter sentence.
  assert.deepEqual(items, ["pushing or merging to `main` outside the reviewer's verdict", 'merging to any other branch outside it, `rc/next` included', '`terraform apply` and `terraform destroy`', 'direct cloud mutation',
    '`rm -rf`', 'the hard reset, `git reset --hard`', 'force-push', "secret writes, GitHub's and AWS's",
    'repository deletion, archive and rename: `gh repo delete`, `gh repo archive`, `gh repo rename`', '`--dangerously-skip-permissions`',
    'what else the deny floor refuses by prefix: any recursive `rm`, `git clean -f`, `gh pr merge --squash` and `-s`, releases, package publishing and `sudo`; and a `gh api` write method spelled before the endpoint, by the user-level rules']);
  const p = flat(part);
  for (const clause of ['**This command grants nothing.** These stay forbidden under autonomy:',
    'Autonomy is about **not asking on in-pattern work**, never about widening the floor.',
    '**A mitigation that reads *"it becomes a prompt"* does not fire under autonomy**: autonomy mode answers that prompt, and the act runs with nobody asked. Only a deny holds.']) {
    assert.ok(p.includes(clause), clause);
  }
});

test('autonomy keeps its stops and the acts it leaves to the owner', () => {
  const s = flat(skill('autonomy'));
  for (const clause of ['**the entry snapshot is exhausted**; or - a slice shows that the plan behind it was wrong: say what changed; or - the owner interrupts.',
    'If any exists, **the drain does not enter**', '**Stop on a disagreement between them, and say which repository says what.**',
    'refused by name: no default', "**`ready` on `loop` is the owner's decision**", 'whose composition the owner confirms',
    '**Pick up nothing new.**', 'escalates only the four holds in `github`, *Merge authority*', 'one at a time.**',
    'No subagent but `software-engineer` files Issues.']) {
    assert.ok(s.includes(clause), clause);
  }
});
