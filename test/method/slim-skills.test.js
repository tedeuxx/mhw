// The skills, the installed brief and the root brief state only the rule in force (#757, decisions 48, 49, 55, 58, 63).
// Drift checks over STRINGS: one home for each paragraph, the REST form where a cloud session refuses the other, and clauses
// that must stay. History, citations, sizes and the protections are in harness-text.test.js. No check asserts that an agent follows a rule.
// Every skill is slimmed: a skill that carries history has no list to stand on.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, read, byCode } from '../helpers/method-home.js';
import { flat, prose } from '../helpers/harness-text.js';

const DIR = path.join(ROOT, 'method', 'skills');
const ALL = fs.readdirSync(DIR).filter((n) => fs.existsSync(path.join(DIR, n, 'SKILL.md'))).sort(byCode);
const SLIM = ALL;
/** @param {string} name */
const skill = (name) => read(path.join(DIR, name, 'SKILL.md'));
/** @param {string} rel */
const text = (rel) => read(path.join(ROOT, ...rel.split('/')));

test('no paragraph is written in two slimmed skills', () => {
  // One text in several places by design, each held equal by its own test: the content-lane note
  // (test/render/method-content-lane.test.js), the unmoved project's line (release-standard.test.js) and the rites' notice.
  const SHARED = ['**The content lane is project-level.**', '**A project whose release workflow still pushes', "**The owner does not type this skill's name**"];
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
