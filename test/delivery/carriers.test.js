// The repository-content cases of the deleted workspace/delivery_test.py (#474), unchanged in what they
// assert, plus what the moves add: since #591 the carriers name the scm skill and its one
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
  // #699 (PRD revision 5, decision 6): a low-risk candidate merges on its own; only a high-risk one waits.
  assert.equal(policy.release_merge, 'quality-assurance-low-risk-alone-high-risk-on-owner-comment');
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

test('the carriers route every merge through the scm skill, pinned to the head (#591)', () => {
  for (const carrier of ['workspace/README.md', 'AGENTS.md', '.kiro/steering/workspace-session.md']) {
    assert.ok(flat(carrier).includes('scm'), carrier);
    assert.ok(flat(carrier).includes('gh pr merge N --merge --match-head-commit'), carrier);
    assert.ok(!/\.\/mhw delivery (merge|verify)/.test(liveOf(carrier)), carrier + ': a live mention of the removed command');
  }
  assert.ok(exists('method/skills/scm/SKILL.md'));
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
  const t = text.replace(/\r\n?/g, '\n');
  // Any heading level (#698 moved the merge skill's sections into scm, two levels down); the section ends
  // at the next heading of the same or a higher level.
  const m = new RegExp('\\n(#{2,6}) ' + heading.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).exec(t);
  if (!m) return '';
  const rest = t.slice(m.index + m[0].length);
  const end = new RegExp('\\n#{1,' + m[1].length + '} ').exec(rest);
  const body = end ? rest.slice(0, end.index) : rest;
  return body.split(/\s+/).filter(Boolean).join(' ');
};

/** @param {string} skill the skill text @param {string} qa the quality-assurance brief text */
function assertCloseStep(skill, qa) {
  const after = sectionOf(skill, 'After the merge');
  const step = after.split('**A slice into the declared integration branch (`rc/next` here): close the Issues it delivered** (#434).')[1];
  assert.ok(step, 'the close step sits in After the merge');
  const close = step.split('- **The release candidate:**')[0];
  // The base condition, both ways.
  assert.ok(close.includes('Run this only when `baseRefName` is the integration branch:'));
  assert.ok(close.includes('**Never run this on a merge into `main`, and do not count on that merge to close a slice\'s Issue.**'));
  assert.ok(close.includes('The release candidate\'s body carries no closing keyword (`closingIssuesReferences` was `[]` on #468, #461 and #451), and commits use `Refs #N` by convention.'));
  assert.ok(close.includes('A stray closing keyword in a commit message still closes its Issue when the release candidate merges, so this step is the close a slice relies on, not the only possible one.'));
  assert.ok(!/candidate.s merge closes nothing|is the only close\./.test(close), 'no claim that the RC merge closes nothing');
  assert.ok(!/closing keywords run themselves/.test(close));
  // The Issue set is the verdict's closes: line at the merged head, never the body.
  assert.ok(close.includes('**The Issues are exactly the `closes:` line of the `APPROVE-AND-MERGE` verdict at the merged head**, the verdict whose `head:` line equals the `headRefOid` the merge was pinned to.'));
  assert.ok(close.includes('With no `closes:` line, close nothing and report that.'));
  assert.ok(close.includes('Never widen the set from the PR body'));
  assert.ok(close.includes('An Issue the selector returns and `closes:` does not name stays open'));
  assert.ok(close.includes('it is not declared delivered on the gate\'s `closes:` line'));
  assert.ok(!close.includes('scan('), 'no selector of its own in the skill');
  assert.ok(!/delivers only in part/.test(close), 'no partial-delivery exception');
  // Only open Issues, as completed, citing the merge commit this merge made.
  assert.ok(close.includes('`mergeCommit.oid` from the read above'));
  assert.ok(close.includes('**For each Issue on the `closes:` line that is still open**'));
  assert.match(close, /`gh issue close ISSUE --repo OWNER\/REPO --reason completed --comment "[^"`]*merge commit MERGE_SHA[^"`]*"`/);
  assert.ok(close.includes('"Delivered into INTEGRATION_BRANCH by #N'));
  // The gate writes the line on such a slice, with only the Issues it verified delivered.
  const shape = qa.replace(/\r\n?/g, '\n').split(/\s+/).join(' ');
  assert.ok(shape.includes('**On a slice into the declared integration branch (`rc/next` here), write the line although the forge closes nothing (#434).**'));
  assert.ok(shape.includes('Name on `closes:` the Issues you verified this PR delivers at this head, and only those'));
  assert.ok(shape.includes('closes: <every Issue number this PR delivers, space-separated'));
  assert.ok(shape.includes('A stray closing keyword in a commit message still closes its Issue when the release candidate merges'));
}

test('the merge skill closes a slice\'s Issues after its merge into rc/next, citing the merge commit (#434)', () => {
  const skill = read('method/skills/scm/SKILL.md');
  const qa = read('method/agents/quality-assurance.md');
  assertCloseStep(skill, qa);
  assertCloseStep(skill.replace(/\n/g, '\r\n'), qa.replace(/\n/g, '\r\n'));
  assert.ok(sectionOf(skill, 'What holds this, at its real level')
    .includes('the Issue close after a slice merges into the integration branch'), 'stated as an instruction');
  const route = flat('workspace/README.md');
  assert.ok(route.includes('After a slice merges into `rc/next`, the executor closes the Issues on the gate verdict\'s `closes:` line, citing the merge commit, by the skill\'s *After the merge* step (#434).'));
  assert.ok(route.includes('the release candidate\'s body carries none, and commits keep a non-closing `Refs #N` by convention, so that step is the close a slice relies on (a stray closing keyword in a commit message still closes its Issue when the release candidate merges).'));
  const status = liveOf('method/commands/autonomy.md').split(/\s+/).join(' ');
  assert.ok(status.includes('until someone closes the Issue by hand. The release candidate\'s merge does not close it: its body carries no closing keyword, and commits use `Refs #N` by convention (a stray closing keyword in a commit message would still close its Issue then).'));
  assert.ok(!status.includes('until the release candidate lands'), 'no RC-merge fallback in live text');
});

test('the release-candidate route names the informative model-graded eval, run in a cloud session, and its evidence level (#554, #699)', () => {
  const route = liveOf('workspace/README.md').split(/\s+/).join(' ');
  const release = route.slice(route.indexOf('## Releasing the candidate'), route.indexOf('## Boundaries and recovery'));
  const clauses = [
    // #699 (ADR-0062 ratified with one change, 2026-12-19): quality-assurance runs it in a cloud session.
    '**Before the merge, `quality-assurance` runs the model-graded skills eval in a cloud session**',
    '`claude plugin eval` in the session, against this PR\'s head.',
    'Claude Code 2.1.353 in a cloud VM ran one bare case, one run, an LLM grader, in 4 seconds for USD 0.02.',
    '**The target is the owner\'s to choose, and none resolves yet**',
    'the repository has no plugin manifest and no eval suite (no `evals/` directory), so until one is authored the step has nothing to run.',
    'The result is informative: it is not a merge condition, and a missing or failing result does not hold the merge.',
    'No API secret goes into CI, and CI makes no model call.',
    '**Evidence level: an instruction; nothing enforces it.** No check, status or ruleset runs the eval or reads its result.',
    'the structural check `skills-structural-check` (#553)',
    '*ADR-0062\'s reading, ratified:* run it with `--no-publish`',
    'with `--output-dir` and `--report` pointing outside this checkout',
    '`evals/results/` is gitignored',
    'no prompts, transcripts or grader text.',
    '0062-the-model-graded-skills-eval-runs-locally-before-the-release-candidate.md',
  ];
  for (const clause of clauses) assert.ok(release.includes(clause), clause);
  // Inversions a reworded step could slip in beside the pinned clauses.
  for (const m of release.matchAll(/\bholds? the merge/g)) {
    assert.ok(release.slice(Math.max(0, m.index - 9), m.index) === 'does not ', 'only "does not hold the merge"');
  }
  assert.ok(!/(?<!No )API secret (goes|is) (in|into) CI/.test(release), 'no API secret in CI');
  assert.ok(!/\b(is|are) enforced\b/i.test(release), 'not enforced');
  const ignored = read('.gitignore').split(/\r?\n/);
  assert.ok(ignored.includes('evals/results/'), 'the default eval output is gitignored');
  const adrPath = 'docs/adr/0062-the-model-graded-skills-eval-runs-locally-before-the-release-candidate.md';
  assert.ok(exists(adrPath));
  const adr = read(adrPath).split(/\s+/).join(' ');
  assert.match(read(adrPath), /^- \*\*Status:\*\* ~~proposed~~ accepted/m); // ratified 2026-12-19 (#692)
  for (const clause of [
    '`skills-structural-check` job',
    'No API secret goes into CI and no CI job calls a model.',
    'It is not a merge condition: no check, status or ruleset reads it, and a missing or failing result does not hold the merge.',
    '**It is an instruction, and nothing enforces it.**',
    '`--no-publish` keeps the HTML report off claude.ai',
    'No prompts, transcripts or grader text',
    'with `--output-dir` and `--report` pointing outside the checkout, and `.gitignore` carries `evals/results/`',
    '**No eval suite exists yet.**',
    'The target is the owner\'s to choose, and none resolves yet',
    'effectiveness of subagents',
  ]) assert.ok(adr.includes(clause), clause);
});
