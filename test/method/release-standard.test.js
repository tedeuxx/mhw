// One release standard (#757): the version travels in the pull request. The skills state only that way, a project that has
// not moved is told to leave its release alone, and the example configuration is one release-bump.js accepts. All but the
// last test are drift checks over STRINGS: they assert what is written, never what a project's CI does.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT, SOURCE, read, flatten, methodFiles } from '../helpers/method-home.js';

const VERSIONING = 'method/skills/versioning/SKILL.md';
const ACTIONS = 'method/skills/github-actions/SKILL.md';
/** @param {string} rel */
const text = (rel) => read(path.join(ROOT, ...rel.split('/')));
/** One `## ` section. @param {string} rel @param {string} start */
const section = (rel, start) => {
  const parts = text(rel).split('\n## ').filter((p) => p.startsWith(start));
  assert.equal(parts.length, 1, rel + ': ' + start);
  return parts[0];
};
const RELEASE = text(VERSIONING);

test('versioning states the standard', () => {
  const live = flatten(RELEASE);
  for (const clause of ['**Every project releases the same way: the version travels in the pull request, and nothing is pushed to the trunk.**',
    '**Every pull request into the trunk carries exactly one `semver:major|minor|patch` label**',
    "**The version changes in that pull request**, in one commit: the trunk's version plus the label. Where the project has an integration branch, only the release candidate carries it",
    "**A required check refuses a version that is not the trunk's plus the label**", 'The branch must be up to date with the trunk to merge',
    '**After the merge, a job tags the merge commit and publishes the release, with its own token.** It never pushes to a branch',
    "**A project that deploys does it in the same run, after the tag, from the merge commit, and only while that commit is still the trunk's tip.**",
    'An older merge, re-run late, is tagged and published but never deployed', 'The run says so and names the tip, whose own run deploys.',
    "**Whoever merged checks that the tip's run finished its deploy**, and re-runs it when it was cancelled or failed.", 'If the tip has no such run, stop and tell the owner.',
    '**An automatic dependency update cannot set the version.** An agent adds the label and the version commit to that pull request before the review. This is not tested yet',
    '**The delivery gates Action applies the rule in every project**: gate `version` is the required check, and gate `version-tag` makes the tag after the merge.',
    '**The version commit in another project is made by hand**', "Do not copy mhw's script into a project: the copy ages."]) {
    assert.ok(live.includes(clause), clause);
  }
});

test('github-actions wires the same standard and sends the rules to versioning', () => {
  const live = flatten(section(ACTIONS, 'The version gate and the release') + section(ACTIONS, 'Tool section'));
  for (const clause of ['the version travels in the pull request, and nothing is pushed to the trunk after the merge',
    '**The version gate is a required check on every pull request into the trunk.**', 'on the merge commit and never on the trunk\'s tip',
    '`tedeuxx/mhw/actions/delivery-gates` with `gate: version`, pinned to a full commit SHA', 'it holds no token, so the job pushes the tag and publishes the release itself',
    'pushes one tag and publishes the release. It needs its own job token with contents write, and no stored credential.',
    '**Deploy and apply jobs come after the release job in the same run**, and check out the same merge commit.',
    '**Releases run one at a time, with the concurrency group on the job, never on the workflow**', '**The group queues every waiting run and cancels none in progress.**', '**a cancelled or failed release is re-run**',
    '`concurrency:` on each job, with `cancel-in-progress: false` and `queue: max` (without it, one run waits and a newer one cancels it)',
    "**Each of them first compares the merge commit with the trunk's tip, inside its own concurrency group, and runs only when they are the same.**", 'the job does nothing, says so and names the tip. When the tip cannot be read, it fails.',
    "**The tip's run deploys and applies everything the tip holds**, never only what its own pull request changed", 'Whoever merged checks that it finished, and re-runs it if not.']) {
    assert.ok(live.includes(clause), clause);
  }
});

test('a project that has not moved is told, in the same words in both skills, to leave its release alone', () => {
  const line = '**A project whose release workflow still pushes a version commit to its trunk has not moved to this standard.** Keep its release workflow, its labels, its credential and its protection bypass exactly as they are, and add no version commit to its pull requests. Before any re-run, look at what the first run did: the version commit, the tag or the release may already exist, and a second run can bump twice. Change any of this only in the one pull request that moves the whole release.';
  for (const rel of [VERSIONING, ACTIONS]) assert.equal(flatten(text(rel)).split(line).length, 2, rel);
});

test('a project that has not moved is exempt from both Version rows and from the plain re-run', () => {
  const rows = text('method/skills/definition-of-done/SKILL.md').split('\n').filter((l) => l.startsWith('| Version |'));
  assert.equal(rows.length, 2);
  for (const row of rows) assert.ok(row.includes('; not in a project that has not moved to that standard (`versioning`)'), row);
  assert.ok(flatten(text('method/skills/post-merge/SKILL.md')).includes("When the project has not moved to it, a second run can bump twice: follow that skill's paragraph on such a project first."));
  assert.ok(flatten(text('method/skills/repository-settings/SKILL.md')).includes('No release under the standard in `versioning` needs a bypass.'));
});

test('no method file instructs the old way', () => {
  const OLD = [/bump-my-version/, /VERSION_BUMP_TOKEN/, /loop[- ]guard/i, /version-develop/, /auto-bump/i, /version-bump actor/, /bumps after the merge/, /patch bumps on push/, /`release\.yml`/];
  for (const md of methodFiles('.md')) for (const re of OLD) assert.doesNotMatch(read(path.resolve(SOURCE, md)), re, md);
});

test('github-actions follows the rules for skills: no history, no citation, under the size target', () => {
  const body = text(ACTIONS);
  for (const re of [/~~/, /#\d/, /\bADR-\d/, /\b20\d\d-\d\d-\d\d\b/, /\bformer(ly)?\b/i, /\blegacy\b/]) assert.doesNotMatch(body, re);
  // The target is 5,000 estimated tokens; bytes divided by three over-estimates English prose.
  assert.ok(Buffer.byteLength(body) / 3 < 5000, String(Buffer.byteLength(body)));
  for (const re of [/~~/, /#\d/, /\bADR-\d/, /\b20\d\d-\d\d-\d\d\b/]) assert.doesNotMatch(RELEASE, re);
});

test("the example configuration runs mhw's script through a release, and a wrong version is refused", { skip: process.platform === 'win32' }, () => {
  const config = /```toml\n([\s\S]*?)```/.exec(RELEASE)?.[1];
  assert.ok(config);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mhw-release-'));
  /** @param {string[]} args */
  const git = (...args) => {
    const r = spawnSync('git', ['-C', dir, '-c', 'user.name=t', '-c', 'user.email=t@example.invalid', ...args], { encoding: 'utf8' });
    assert.equal(r.status, 0, args.join(' ') + ': ' + r.stderr);
    return r.stdout.trim();
  };
  /** @param {string[]} args */
  const script = (...args) => spawnSync(process.execPath, [path.join(ROOT, 'src', 'commands', 'release-bump.js'), ...args, '--repo=' + dir], {
    encoding: 'utf8', env: { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@example.invalid', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@example.invalid' },
  });
  try {
    fs.writeFileSync(path.join(dir, '.bumpversion.toml'), config);
    fs.writeFileSync(path.join(dir, 'VERSION'), '0.1.0\n');
    git('init', '-q', '-b', 'main');
    git('add', '-A');
    git('commit', '-qm', 'init');
    git('tag', 'v0.1.0');
    git('switch', '-qc', 'slice');
    const prepared = script('prepare', 'minor', '--base=main');
    assert.equal(prepared.status, 0, prepared.stderr);
    assert.equal(fs.readFileSync(path.join(dir, 'VERSION'), 'utf8'), '0.2.0\n');
    git('switch', '-q', 'main');
    git('merge', '-q', '--no-ff', 'slice', '-m', 'merge');
    assert.equal(script('check', 'patch').status, 2, 'another label is refused');
    assert.equal(script('check', 'minor').status, 0);
    assert.equal(script('tag', 'minor').stdout, 'v0.2.0\n');
    assert.equal(script('tag', 'minor').status, 0, 'a re-run keeps the tag');
    assert.equal(git('rev-parse', 'v0.2.0^{commit}'), git('rev-parse', 'HEAD'));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
