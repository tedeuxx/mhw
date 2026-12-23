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

const GITHUB = 'method/skills/github/SKILL.md';
const ACTIONS = 'method/skills/github-actions/SKILL.md';
/** @param {string} rel */
const text = (rel) => read(path.join(ROOT, ...rel.split('/')));
/** One `## ` section. @param {string} rel @param {string} start */
const section = (rel, start) => {
  const parts = text(rel).split('\n## ').filter((p) => p.startsWith(start));
  assert.equal(parts.length, 1, rel + ': ' + start);
  return parts[0];
};
const RELEASE = section(GITHUB, 'Versioning and the release flow');

test('github states the standard', () => {
  const live = flatten(RELEASE);
  for (const clause of ['**Every project releases the same way: the version travels in the pull request, and nothing is pushed to the trunk.**',
    '**Every pull request into the trunk carries exactly one `semver:major|minor|patch` label**',
    "**The version changes in that pull request**, in one commit: the trunk's version plus the label. Where the project has an integration branch, only the release candidate carries it",
    "**A required check refuses a version that is not the trunk's plus the label**", 'The branch must be up to date with the trunk to merge',
    '**After the merge, a job tags the merge commit and publishes the release, with its own token.** It never pushes to a branch',
    '**A project that deploys does it in the same run, after the tag, from the merge commit.**',
    '**An automatic dependency update cannot set the version.** An agent adds the label and the version commit to that pull request before the review. This is not tested yet',
    '**The gap: another project has no supported way to run that script.**', 'Do not copy it into a project: the copy ages.']) {
    assert.ok(live.includes(clause), clause);
  }
});

test('github-actions wires the same standard and sends the rules to github', () => {
  const live = flatten(section(ACTIONS, 'The version gate and the release'));
  for (const clause of ['the version travels in the pull request, and nothing is pushed to the trunk after the merge',
    '**The version gate is a required check on every pull request into the trunk.**', 'on the merge commit and never on the trunk\'s tip',
    'pushes one tag and publishes the release. It needs its own job token with contents write, and no stored credential.',
    '**Deploy jobs come after the release job in the same run**, and check out the same merge commit.']) {
    assert.ok(live.includes(clause), clause);
  }
});

test('a project that has not moved is told, in the same words in both skills, to leave its release alone', () => {
  const line = '**A project whose release workflow still pushes a version commit to its trunk has not moved to this standard: keep its release workflow, its labels and its credential exactly as they are, and change them only in the one pull request that moves the whole release.**';
  for (const rel of [GITHUB, ACTIONS]) assert.equal(flatten(text(rel)).split(line).length, 2, rel);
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
