// The release inside the release candidate (#607, ADR-0002): whole releases on a throwaway repository with a
// bare remote, using this tree's real .bumpversion.toml, package.json and workflow steps. The `run` blocks
// are read from the workflow files and executed, with a stub gh that keeps its releases in a file, so what is
// tested is what GitHub Actions would run. What only GitHub can show (its merge ref, the ruleset, the token)
// is not here. POSIX: the steps are bash.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { throwawayHome, which } from '../helpers/home.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const GIT = which('git');
const BASH = which('bash');
const JQ = which('jq');
const skip = process.platform === 'win32' ? 'the workflow steps are bash' : (!GIT || !BASH || !JQ) && 'git, bash or jq is not on PATH';
const homes = /** @type {Array<() => void>} */ ([]);
after(() => homes.forEach((c) => c()));

/** The `run` block of the step called name in workflow file. @param {string} file @param {string} name */
function step(file, name) {
  const lines = fs.readFileSync(path.join(ROOT, '.github/workflows', file), 'utf8').split('\n');
  const at = lines.indexOf('      - name: ' + name);
  assert.ok(at >= 0, file + ': step ' + name);
  const run = lines.findIndex((l, i) => i > at && l.startsWith('        run: '));
  const inline = lines[run].slice('        run: '.length);
  if (inline !== '|') return inline;
  const end = lines.findIndex((l, i) => i > run && l !== '' && !l.startsWith('          '));
  return lines.slice(run + 1, end < 0 ? undefined : end).join('\n');
}

const GH = `#!/bin/bash
# api repos/o/r/pulls/7 --jq ... prints GH_LABELS, or fails; release view TAG ... prints isDraft or fails; release create TAG ... appends "TAG false".
if [ "$1" = api ]; then [ "$2" = repos/o/r/pulls/7 ] && [ "$3 $4" = "--jq [.labels[].name]" ] || exit 9; [ -z "$GH_FAIL" ] || exit 1; printf '%s' "$GH_LABELS"; exit 0; fi
if [ "$2" = view ]; then line="$(grep "^$3 " "$GH_DB")" || { echo "release not found" >&2; exit 1; }; echo "\${line#* }"; exit 0; fi
if [ "$2" = create ]; then echo "$3 false" >> "$GH_DB"; exit 0; fi
exit 9
`;

/** A repository released once at 1.4.2: main and rc/next at the same commit, on a bare remote. */
function world() {
  const h = throwawayHome('release-cycle', {
    GIT_AUTHOR_NAME: 'test', GIT_AUTHOR_EMAIL: 'test@example.invalid', GIT_COMMITTER_NAME: 'test', GIT_COMMITTER_EMAIL: 'test@example.invalid',
  });
  homes.push(h.cleanup);
  const repo = path.join(h.dir, 'repo');
  const bin = path.join(h.dir, 'ghbin');
  const db = path.join(h.dir, 'releases');
  for (const d of [repo, bin]) fs.mkdirSync(d);
  fs.writeFileSync(path.join(bin, 'gh'), GH, { mode: 0o755 });
  fs.writeFileSync(db, 'v1.4.2 false\n');
  const env = { ...h.env, GH_DB: db, PATH: [bin, ...[process.execPath, GIT, BASH, JQ].map((p) => path.dirname(String(p))), '/usr/bin', '/bin'].join(':') };
  const run = (/** @type {string} */ cmd, /** @type {string[]} */ args, extra = {}) => spawnSync(cmd, args, { cwd: repo, env: { ...env, ...extra }, encoding: 'utf8' });
  const git = (/** @type {string[]} */ ...args) => {
    const p = run(String(GIT), args);
    assert.equal(p.status, 0, 'git ' + args.join(' ') + ': ' + p.stderr);
    return p.stdout.trim();
  };
  const save = (/** @type {string} */ file, /** @type {string} */ text) => {
    fs.writeFileSync(path.join(repo, file), text);
    git('add', file);
    git('commit', '-q', '-m', 'change ' + file);
  };
  git('init', '-q', '-b', 'main');
  git('init', '-q', '--bare', '../remote.git');
  git('remote', 'add', 'origin', '../remote.git');
  for (const [k, v] of [['commit.gpgsign', 'false'], ['tag.gpgsign', 'false'], ['core.autocrlf', 'false']]) git('config', k, v);
  fs.symlinkSync(path.join(ROOT, 'src'), path.join(repo, 'src'));
  fs.writeFileSync(path.join(repo, '.git/info/exclude'), '/src\n');
  const at = (/** @type {string} */ f) => fs.readFileSync(path.join(ROOT, f), 'utf8').replaceAll('\r\n', '\n');
  save('.bumpversion.toml', at('.bumpversion.toml').replace(/^current_version = ".*"$/m, 'current_version = "1.4.2"'));
  save('package.json', at('package.json').replace(/^ {2}"version": ".*"/m, '  "version": "1.4.2"'));
  save('npm-shrinkwrap.json', at('npm-shrinkwrap.json').replace(/("name": "phw",\n +"version": )".*"/g, '$1"1.4.2"'));
  git('tag', '-a', 'v1.4.2', '-m', 'v1.4.2');
  git('branch', 'rc/next');
  git('push', '-q', 'origin', 'main', 'rc/next', 'v1.4.2');

  const script = (/** @type {string[]} */ ...args) => run(process.execPath, [path.join(ROOT, 'src/commands/release-bump.js'), ...args]);
  /** One workflow step under bash -e, as Actions runs it. @param {string} text @param {Record<string, string>} extra */
  const sh = (text, extra) => run(String(BASH), ['-e', '-o', 'pipefail', '-c', text], extra);
  return {
    repo, git, save, script, sh,
    releases: () => fs.readFileSync(db, 'utf8').trim().split('\n'),
    setReleases: (/** @type {string} */ t) => fs.writeFileSync(db, t),
    version: (/** @type {string} */ rev) => /^current_version = "(.*)"$/m.exec(git('show', rev + ':.bumpversion.toml'))?.[1],
    /** Merge branch into target with a real merge commit, as the forge does. @param {string} branch @param {string} target */
    merge: (branch, target) => {
      git('switch', '-q', target);
      git('merge', '-q', '--no-ff', '-m', 'merge ' + branch, branch);
      git('push', '-q', 'origin', target);
      return git('rev-parse', 'HEAD');
    },
    /** The release slice of workspace/README.md, step 0. @param {string} part @param {string} name */
    slice: (part, name) => {
      git('fetch', '-q', 'origin');
      git('switch', '-q', '-c', name, 'origin/rc/next');
      git('merge', '-q', '-m', 'merge main', 'origin/main');
      return script('prepare', part);
    },
    /** semver-label's version step, on a test merge of rc/next into main. @param {string} part */
    check: (part) => {
      git('switch', '-q', '--detach', 'origin/main');
      git('merge', '-q', '--no-ff', '-m', 'test merge', 'rc/next');
      return sh(step('semver-label.yml', 'Require the version of main bumped by the label'), { PART: part });
    },
    /** version-main's three steps at a merge commit. @param {string} sha @param {string} part */
    publish: (sha, part) => {
      git('switch', '-q', '--detach', sha);
      const out = path.join(repo, '.git/output');
      fs.writeFileSync(out, '');
      const t = sh(step('version-main.yml', 'Tag the merged version'), { PART: part, GITHUB_OUTPUT: out });
      if (t.status !== 0) return t;
      const TAG = fs.readFileSync(out, 'utf8').trim().replace('tag=', '');
      const p = sh(step('version-main.yml', 'Push the tag'), { TAG });
      return p.status !== 0 ? p : sh(step('version-main.yml', 'Publish GitHub Release'), { TAG });
    },
    remote: () => git('ls-remote', 'origin').split('\n').map((l) => l.split('\t')).filter(([, r]) => r !== 'HEAD'),
  };
}

test('two releases in a row: each candidate contains main, is bumped once and is tagged at its merge', { skip }, () => {
  const w = world();
  const merges = [];
  for (const [i, part, want] of /** @type {Array<[number, string, string]>} */ ([[1, 'minor', '1.5.0'], [2, 'patch', '1.5.1']])) {
    w.git('switch', '-q', 'rc/next');
    w.save('work' + i, 'x\n');
    w.git('push', '-q', 'origin', 'rc/next');
    if (i === 2) {
      // The merge commit of release 1 is only on main: the candidate is behind until the slice carries it.
      assert.equal(w.git('rev-list', '--count', 'rc/next..origin/main'), '1');
      assert.match(w.check(part).stderr, /the version is not bumped: the trunk carries 1\.5\.0/);
    }
    const p = w.slice(part, 'release/' + i);
    assert.equal(p.stdout, 'v' + want + '\n', p.stderr);
    assert.deepEqual(w.git('diff', '--name-only', 'origin/rc/next', 'HEAD').split('\n'), ['.bumpversion.toml', 'npm-shrinkwrap.json', 'package.json'],
      'the merge of main adds no change of its own');
    w.merge('release/' + i, 'rc/next');
    assert.equal(w.git('rev-list', '--count', 'rc/next..origin/main'), '0', 'the candidate is up to date with main');
    const c = w.check(part);
    assert.equal(c.status, 0, c.stderr);
    const sha = w.merge('rc/next', 'main');
    merges.push(sha);
    const before = w.remote().filter(([, r]) => r.startsWith('refs/heads/'));
    const done = w.publish(sha, part);
    assert.equal(done.status, 0, done.stderr);
    assert.deepEqual(w.remote().filter(([, r]) => r.startsWith('refs/heads/')), before, 'no branch moved');
    assert.equal(w.git('rev-parse', 'v' + want + '^{commit}'), sha);
    assert.equal(w.git('cat-file', '-t', 'v' + want), 'tag', 'annotated, so git describe finds it');
  }
  assert.deepEqual(w.releases(), ['v1.4.2 false', 'v1.5.0 false', 'v1.5.1 false']);
  assert.match(w.git('for-each-ref', '--format=%(contents:subject)', 'refs/tags/v1.5.1'), /^bump: 1\.5\.0 → 1\.5\.1$/);

  // Re-runs, the older one included, change nothing.
  const [refs, releases] = [w.remote(), w.releases()];
  for (const [i, part] of [[0, 'minor'], [1, 'patch']]) assert.equal(w.publish(merges[Number(i)], String(part)).status, 0);
  assert.deepEqual(w.remote(), refs);
  assert.deepEqual(w.releases(), releases);
});

test('before the merge: a missing, a double and a stale bump are red, and prepare corrects the last two', { skip }, () => {
  const w = world();
  const missing = w.check('patch');
  assert.match(missing.stderr, /not bumped: the trunk carries 1\.4\.2 and the label says patch, so the merge must carry 1\.4\.3/);
  assert.match(missing.stdout, /^::error::See workspace\/README\.md, Releasing the candidate, step 0$/m);

  w.slice('patch', 'release/a');
  w.merge('release/a', 'rc/next');
  assert.equal(w.check('patch').status, 0);
  const stale = w.check('minor');
  assert.equal(stale.status, 2);
  assert.match(stale.stderr, /bumped wrongly: .* the label says minor, so the merge must carry 1\.5\.0, not 1\.4\.3/);

  assert.match(w.slice('patch', 'release/again').stderr, /already carries 1\.4\.3.*; nothing to commit\. If the label changed, run prepare with its part/, 'a second run never adds to the first');
  assert.equal(w.slice('minor', 'release/b').stdout, 'v1.5.0\n', 'counted from main, not from 1.4.3');
  w.merge('release/b', 'rc/next');
  assert.equal(w.check('minor').status, 0);

  w.git('switch', '-q', 'rc/next');
  for (const f of ['.bumpversion.toml', 'package.json', 'npm-shrinkwrap.json']) w.save(f, fs.readFileSync(path.join(w.repo, f), 'utf8').replaceAll('1.5.0', '1.6.0'));
  assert.match(w.check('minor').stderr, /must carry 1\.5\.0, not 1\.6\.0/, 'a double bump');
  w.git('switch', '-q', 'rc/next');
  w.save('.bumpversion.toml', fs.readFileSync(path.join(w.repo, '.bumpversion.toml'), 'utf8').replace('1.6.0', '1.5.0'));
  assert.match(w.check('minor').stderr, /package\.json does not carry 1\.5\.0/, 'the two files disagree');
});

test('before the merge: main carrying a version no tag names is red, and so is a branch without main', { skip }, () => {
  const w = world();
  w.slice('patch', 'release/a');
  w.merge('release/a', 'rc/next');
  const sha = w.merge('rc/next', 'main');
  // Release 1.4.3 merged but its workflow failed. The next candidate must not cut 1.4.4 over it.
  w.slice('patch', 'release/b');
  w.merge('release/b', 'rc/next');
  assert.match(w.check('patch').stderr, /the trunk carries 1\.4\.3 but the highest release tag is v1\.4\.2/);
  assert.equal(w.publish(sha, 'patch').status, 0);
  assert.equal(w.check('patch').status, 0);

  w.git('switch', '-q', '-c', 'release/no-main', 'v1.4.2');
  assert.match(w.script('prepare', 'patch').stderr, /does not contain origin\/main; merge it first/);
});

test('after the merge: an unbumped merge, a wrong label and a tag elsewhere cut nothing', { skip }, () => {
  const w = world();
  w.git('switch', '-q', 'rc/next');
  w.save('work', 'x\n');
  const unbumped = w.merge('rc/next', 'main');
  const refs = w.remote();
  assert.match(w.publish(unbumped, 'patch').stderr, /the version is not bumped/);
  assert.deepEqual(w.remote(), refs);

  w.slice('patch', 'release/a');
  w.merge('release/a', 'rc/next');
  const sha = w.merge('rc/next', 'main');
  const edited = w.publish(sha, 'minor');
  assert.match(edited.stderr, /bumped wrongly.*edited after the merge, put it back and run this again/);
  assert.match(edited.stdout, /^::error::See workspace\/README\.md, Boundaries and recovery$/m);
  w.git('tag', '-a', 'v1.4.3', '-m', 'elsewhere', unbumped);
  assert.match(w.publish(sha, 'patch').stderr, /tag v1\.4\.3 already exists at .*; do not move it, the owner decides the repair/);
  assert.deepEqual(w.releases(), ['v1.4.2 false']);
});

test('after the merge: a re-run finishes a release that stopped after the tag, and leaves a draft alone', { skip }, () => {
  const w = world();
  w.slice('patch', 'release/a');
  w.merge('release/a', 'rc/next');
  const sha = w.merge('rc/next', 'main');
  assert.equal(w.publish(sha, 'patch').status, 0);
  w.setReleases('v1.4.2 false\n');
  assert.equal(w.publish(sha, 'patch').status, 0);
  assert.deepEqual(w.releases(), ['v1.4.2 false', 'v1.4.3 false']);
  w.setReleases('v1.4.2 false\nv1.4.3 true\n');
  assert.equal(w.publish(sha, 'patch').status, 1);
  assert.deepEqual(w.releases(), ['v1.4.2 false', 'v1.4.3 true']);
});

test('the version step runs only into main, reads the label just checked, and writes nothing', () => {
  const yaml = fs.readFileSync(path.join(ROOT, '.github/workflows/semver-label.yml'), 'utf8').replaceAll('\r\n', '\n');
  const code = yaml.split('\n').filter((l) => !/^\s*#/.test(l)).join('\n');
  assert.equal([...code.matchAll(/^ {8}if: github\.base_ref == 'main'$/gm)].length, 3, 'checkout, setup-node and the version step');
  assert.match(code, /PART: \$\{\{ steps\.label\.outputs\.part \}\}\n\s+run: \|\n\s+node src\/commands\/release-bump\.js check "\$PART" \|\| \{/);
  assert.match(code, /types: \[opened, reopened, synchronize, labeled, unlabeled\]/, 'a label change checks the version again');
  assert.doesNotMatch(code, /: write$/m);
  assert.doesNotMatch(code, /^\s+ref:/m, 'the merge commit, whose first parent is main');
  for (const [, u] of code.matchAll(/uses:\s*(\S+)/g)) assert.match(u, /@[0-9a-f]{40}$/, u);
});

test('a partial bump, either way round, is red, and prepare completes it', { skip }, () => {
  const all = ['.bumpversion.toml', 'npm-shrinkwrap.json', 'package.json'];
  for (const wrong of all) {
    const w = world();
    w.git('switch', '-q', 'rc/next');
    for (const right of all.filter((f) => f !== wrong)) w.save(right, fs.readFileSync(path.join(w.repo, right), 'utf8').replaceAll('1.4.2', '1.4.3'));
    w.git('push', '-q', 'origin', 'rc/next');
    assert.equal(w.check('patch').status, 2, wrong);
    const p = w.slice('patch', 'release/fix');
    assert.equal(p.stdout, 'v1.4.3\n', p.stderr);
    assert.deepEqual(w.git('diff', '--name-only', 'HEAD^', 'HEAD'), wrong, 'only the wrong file changes');
    assert.equal(w.git('log', '-1', '--format=%s'), 'bump: 1.4.2 → 1.4.3');
    w.merge('release/fix', 'rc/next');
    const c = w.check('patch');
    assert.equal(c.status, 0, c.stderr);
  }
});

test('both workflows judge the labels the pull request has now, and stop when they cannot read them', { skip }, () => {
  const w = world();
  const out = path.join(w.repo, '.git/output');
  for (const [file, name] of [['semver-label.yml', 'Require exactly one semver label'], ['version-main.yml', 'Resolve the released part from the PR label']]) {
    const code = fs.readFileSync(path.join(ROOT, '.github/workflows', file), 'utf8').split('\n').filter((l) => !/^\s*#/.test(l)).join('\n');
    assert.doesNotMatch(code, /event\.pull_request\.labels/, file + ': the event is replayed by a re-run');
    assert.match(code, /^ {6}pull-requests: read$/m, file);
    const run = (/** @type {Record<string, string>} */ extra) => {
      fs.writeFileSync(out, '');
      const p = w.sh(step(file, name), { GH_REPO: 'o/r', PR: '7', GITHUB_OUTPUT: out, ...extra });
      return [p.status, fs.readFileSync(out, 'utf8')];
    };
    assert.deepEqual(run({ GH_LABELS: '["loop","semver:minor"]' }), [0, 'part=minor\n'], file);
    for (const labels of ['[]', '["loop"]', '["semver:minor","semver:patch"]', '["semver:none"]', '', 'null', '{}', 'not json']) {
      assert.deepEqual(run({ GH_LABELS: labels }), [1, ''], file + ': ' + labels);
    }
    assert.deepEqual(run({ GH_FAIL: '1', GH_LABELS: '["semver:minor"]' }), [1, ''], file + ': a failed read');
  }
});

test('after the merge: a label edited later refuses and cuts no second version', { skip }, () => {
  const w = world();
  w.slice('patch', 'release/a');
  w.merge('release/a', 'rc/next');
  const sha = w.merge('rc/next', 'main');
  assert.equal(w.publish(sha, 'patch').status, 0);
  const [refs, releases] = [w.remote(), w.releases()];
  assert.match(w.publish(sha, 'minor').stderr, /bumped wrongly/);
  assert.deepEqual([w.remote(), w.releases()], [refs, releases]);
  assert.equal(w.publish(sha, 'patch').status, 0, 'the label put back');
  // The hand fallback of workspace/README.md: a tag at the merge, pushed by the owner, then the re-run.
  w.setReleases('v1.4.2 false\n');
  w.git('push', '-q', 'origin', ':refs/tags/v1.4.3');
  w.git('tag', '-d', 'v1.4.3');
  w.git('tag', '-a', 'v1.4.3', '-m', 'bump: 1.4.2 → 1.4.3', sha);
  w.git('push', '-q', 'origin', 'v1.4.3');
  assert.equal(w.publish(sha, 'patch').status, 0);
  assert.deepEqual(w.releases(), ['v1.4.2 false', 'v1.4.3 false']);
});

test('the label step hands the version step the part', { skip }, () => {
  const w = world();
  const out = path.join(w.repo, '.git/output');
  const p = w.sh(step('semver-label.yml', 'Require exactly one semver label'), { GH_LABELS: '["loop","semver:minor"]', GH_REPO: 'o/r', PR: '7', GITHUB_OUTPUT: out });
  assert.equal(p.status, 0, p.stderr);
  assert.equal(fs.readFileSync(out, 'utf8'), 'part=minor\n');
});
