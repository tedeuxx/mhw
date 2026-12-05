// The repository-content cases of the deleted workspace/delivery_test.py (#474), unchanged in what they
// assert, plus what the moves add: since #591 the carriers name the merge-pull-request skill and its one
// pinned gh pr merge, no live instruction names the Python route, and `mhw delivery` is an unknown
// command.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { which } from '../helpers/home.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
/** @param {string} rel */
const exists = (rel) => fs.existsSync(path.join(ROOT, rel));
/** @param {string} rel */
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
/** Whitespace collapsed, as the old suite's " ".join(text.split()). @param {string} rel */
const flat = (rel) => read(rel).split(/\s+/).filter(Boolean).join(' ');
/** The text with every struck span removed. @param {string} rel */
const liveOf = (rel) => read(rel).replace(/~~[\s\S]*?~~/g, '');

test('no session-type intake is registered anywhere (Issue #60)', () => {
  assert.ok(!exists('workspace/startup.py'));
  assert.ok(!exists('.claude/commands/session-start.md'));
  assert.ok(!exists('.agents/skills/source-command-session-start'));
  for (const file of ['.claude/settings.json', '.claude/settings.local.json', '.codex/hooks.json']) {
    if (!exists(file)) continue;
    const hooks = JSON.parse(read(file)).hooks || {};
    assert.ok(!('SessionStart' in hooks), file);
    assert.ok(!JSON.stringify(hooks).includes('startup.py'), file);
  }
  const policy = JSON.parse(read('workspace/session-policy.json'));
  assert.deepEqual(Object.keys(policy).filter((k) => k.startsWith('entry_')), []);
  assert.equal(policy.integration_branch, 'rc/next');
  // #133 (owner decision 2026-11-01): his comment is the go, the gate executes the release merge.
  assert.equal(policy.release_merge, 'quality-assurance-on-owner-comment');
  for (const carrier of ['AGENTS.md', 'global/AGENTS.md', 'workspace/README.md', '.kiro/steering/workspace-session.md',
    'overlay/AGENTS.md', 'overlay/desktop-instructions.md']) {
    for (const phrase of ['Melhoria de harness', 'Session type', 'improvement session']) {
      assert.ok(!flat(carrier).includes(phrase), carrier + ': ' + phrase);
    }
  }
});

test('the Kiro steering forbids inferring a session type', () => {
  const text = flat('.kiro/steering/workspace-session.md');
  assert.ok(text.startsWith('--- inclusion: always ---'));
  assert.ok(text.includes('Do not infer or announce a type for the session (bugfix or any other) from the task; this workspace has none.'));
});

test('the brief declares the personal sphere (ADR-0035 decision 1)', () => {
  const brief = read('AGENTS.md');
  const head = brief.split('\n## ')[0];
  assert.deepEqual(brief.match(/^sphere: .*$/gm), ['sphere: personal']);
  assert.match(head, /^sphere: personal$/m);
  assert.ok(head.split(/\s+/).join(' ').includes('stop-on-undeclared default is not adopted'));
});

test('AGENTS.md is the only root brief, under Codex\'s limit (ADR-0037)', () => {
  for (const name of ['CLAUDE.md', '.claude/CLAUDE.md', 'CLAUDE.local.md']) assert.ok(!exists(name), name);
  const size = fs.statSync(path.join(ROOT, 'AGENTS.md')).size;
  assert.ok(size <= 30000, 'AGENTS.md is ' + size + " bytes; condense it before Codex's 32768");
  assert.ok(flat('AGENTS.md').includes('the root instruction file is `AGENTS.md` alone'));
});

test('the carriers state who merges (Issue #60)', () => {
  for (const carrier of ['AGENTS.md', 'workspace/README.md', '.kiro/steering/workspace-session.md']) {
    assert.ok(flat(carrier).includes('rc/next'), carrier);
    assert.match(flat(carrier), /owner/i, carrier);
  }
});

test('the session-finish skill stays removed (PR #233)', () => {
  for (const rel of ['.claude/skills/session-finish', '.agents/skills/session-finish', '.kiro/skills/session-finish',
    '.claude/commands/session-finish.md', '.agents/skills/source-command-session-finish']) {
    assert.ok(!exists(rel), rel);
  }
  assert.ok(!flat('AGENTS.md').includes('/session-finish'));
  assert.ok(!flat('AGENTS.md').includes('$session-finish'));
});

test('the carriers route every merge through the merge-pull-request skill, pinned to the head (#591)', () => {
  for (const carrier of ['workspace/README.md', 'AGENTS.md', '.kiro/steering/workspace-session.md']) {
    assert.ok(flat(carrier).includes('merge-pull-request'), carrier);
    assert.ok(flat(carrier).includes('gh pr merge N --merge --match-head-commit'), carrier);
    assert.ok(!/\.\/mhw delivery (merge|verify)/.test(liveOf(carrier)), carrier + ': a live mention of the removed command');
  }
  assert.ok(exists('method/skills/merge-pull-request/SKILL.md'));
  assert.ok(!exists('src/commands/delivery.js'));
  assert.ok(!exists('workspace/delivery.py'));
  assert.ok(!exists('workspace/delivery_test.py'));
  assert.ok(!read('overlay/allow-list.conf').includes('delivery_test.py'));
});

test('no live instruction names the Python route: every remaining mention is struck', { skip: !which('git') && 'no git' }, () => {
  const git = /** @type {string} */ (which('git'));
  const p = spawnSync(git, ['-C', ROOT, 'grep', '-n', '-F', 'python3 -B workspace/delivery.py'], { encoding: 'utf8' });
  assert.ok(p.status === 0 || p.status === 1, p.stderr);
  const live = p.stdout.split('\n').filter(Boolean).filter((l) => !l.includes('~~`python3 -B workspace/delivery.py'))
    .filter((l) => !l.startsWith('test/delivery/carriers.test.js:'));
  assert.deepEqual(live, []);
});

test('mhw delivery is an unknown command (#591): it merges nothing and runs no gh', { skip: process.platform === 'win32' && './mhw is the POSIX launcher' }, () => {
  for (const args of [['delivery'], ['delivery', 'merge', '--pr', '1'], ['delivery', 'verify', '--pr', '1'], ['delivery', '--help']]) {
    const sh = spawnSync(path.join(ROOT, 'mhw'), args, { encoding: 'utf8', env: { PATH: path.dirname(process.execPath) + ':/usr/bin:/bin' } });
    assert.notEqual(sh.status, 0, args.join(' '));
    assert.match(sh.stderr, /^mhw: unknown (subcommand delivery |argument for delivery: )/, args.join(' '));
    assert.ok(!sh.stdout.includes('MERGED'));
  }
});

test('the global brief and its renderings carry no rule to run mhw scan (#600)', () => {
  // `mhw scan` left the CLI (CLI native baseline PRD, section 5): brief rule 8 is removed from the source,
  // from the owner overlay's rendering of it, and from the repository brief. The fixed-pattern check's
  // PreToolUse hook carries the outbound check now.
  for (const carrier of ['global/AGENTS.md', 'overlay/desktop-instructions.md', 'overlay/AGENTS.md', 'AGENTS.md']) {
    const text = flat(carrier);
    assert.ok(!/run `?(\.\/)?mhw scan`?/.test(text), carrier + ': a rule to run mhw scan');
    assert.ok(!text.includes('Before every push and pull request'), carrier + ': brief rule 8');
  }
  // The brief's "What you must do" list ends at rule 7 now, in the source and in the overlay's rendering.
  for (const carrier of ['global/AGENTS.md', 'overlay/desktop-instructions.md']) {
    const must = read(carrier).split('## What you must do')[1].split('\n## ')[0];
    assert.deepEqual(must.match(/^\d+\. /gm), ['1. ', '2. ', '3. ', '4. ', '5. ', '6. ', '7. '], carrier);
  }
});

// #434: a slice's Issue closes at its merge into rc/next, by the skill's After-the-merge step.
/** The `## <heading>` section of a Markdown text, CRLF normalised, whitespace collapsed. */
const sectionOf = (/** @type {string} */ text, /** @type {string} */ heading) => {
  const body = text.replace(/\r\n?/g, '\n').split('\n## ' + heading)[1];
  return body === undefined ? '' : body.split('\n## ')[0].split(/\s+/).filter(Boolean).join(' ');
};

/** @param {string} skill the skill text @param {string} qa the quality-assurance brief text */
function assertCloseStep(skill, qa) {
  const after = sectionOf(skill, 'After the merge');
  const step = after.split('**A slice into `rc/next`: close its Issues** (#434).')[1];
  assert.ok(step, 'the close step sits in After the merge');
  const close = step.split('- **The release candidate:**')[0];
  // The base condition, both ways.
  assert.ok(close.includes('only when `baseRefName` is `rc/next`'));
  assert.ok(close.includes('**Never on a merge into `main`.**'));
  // The Issue set is quality-assurance's selector, reused, and that selector still unions both sources.
  assert.ok(close.includes('`method/agents/quality-assurance.md`, criterion 11, the selector command'));
  assert.ok(close.includes('Do not write a second selector.'));
  assert.ok(!close.includes('scan('), 'no second selector in the skill');
  const selector = qa.replace(/\r\n?/g, '\n').split('- **The Issues are the ones the PR body references')[1];
  assert.ok(selector, 'the quality-assurance selector exists');
  const command = selector.split('```')[1];
  assert.match(command, /refs\?/);
  assert.match(command, /closingIssuesReferences\[\]\.number/);
  assert.match(command, /EMPTY:/);
  // The close cites the merge commit this merge made.
  assert.ok(close.includes('`mergeCommit.oid` from the read above'));
  assert.match(close, /`gh issue close ISSUE --repo OWNER\/REPO --reason completed --comment "[^"`]*merge commit MERGE_SHA[^"`]*"`/);
  assert.ok(close.includes('keep a non-closing `Refs #N`'));
}

test('the merge skill closes a slice\'s Issues after its merge into rc/next, citing the merge commit (#434)', () => {
  const skill = read('method/skills/merge-pull-request/SKILL.md');
  const qa = read('method/agents/quality-assurance.md');
  assertCloseStep(skill, qa);
  assertCloseStep(skill.replace(/\n/g, '\r\n'), qa.replace(/\n/g, '\r\n'));
  assert.ok(sectionOf(skill, 'What holds this, at its real level')
    .includes('the Issue close after a slice merges into `rc/next`'), 'stated as an instruction');
  const route = flat('workspace/README.md');
  assert.ok(route.includes('After a slice merges into `rc/next`, the executor closes the Issues it delivers, citing the merge commit, by the skill\'s *After the merge* step (#434)'));
  assert.ok(route.includes('commits therefore keep a non-closing `Refs #N`'));
});
