// The release workflow itself (#473): .github/workflows/version-main.yml, read as text. No YAML library
// (the hook-path rule keeps dependencies out), so each assertion names the lines it reads.
import '../helpers/isolate.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const YAML = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'version-main.yml'), 'utf8').replace(/\r\n/g, '\n');
/** The workflow without its comment lines, so a comment never satisfies or fails an assertion. */
const CODE = YAML.split('\n').filter((l) => !/^\s*#/.test(l)).join('\n');

test('no Python remains in the release path', () => {
  for (const banned of [/setup-python/, /\bpip\b/, /python3? -c/, /\bpython3?\b/, /bump-my-version/]) {
    assert.doesNotMatch(CODE, banned, String(banned));
  }
});

test('the tag is made by the Node script, at the merge commit, and the tag output is what it printed', () => {
  assert.match(CODE, /tag="\$\(node src\/commands\/release-bump\.js tag "\$PART"\)"/);
  assert.match(CODE, /ref: \$\{\{ github\.event\.pull_request\.merge_commit_sha \}\}\n\s+fetch-depth: 0\n/);
  assert.match(CODE, /echo "tag=\$tag" >> "\$GITHUB_OUTPUT"/);
  assert.match(CODE, /\^v\[0-9\]\+\\\.\[0-9\]\+\\\.\[0-9\]\+\$/, 'a non-numeric tag stops the job before the push');
});

test('it pushes one tag and never a branch, with the job token only (#607)', () => {
  const pushes = [...CODE.matchAll(/git push.*/g)].map((m) => m[0]);
  assert.deepEqual(pushes, ['git push origin "refs/tags/$TAG"']);
  assert.doesNotMatch(CODE, /secrets\./, 'no credential but the job token');
  assert.deepEqual([...CODE.matchAll(/^\s*permissions:.*(?:\n\s+[a-z-]+: (?:read|write)$)*/gm)].map((m) => m[0].trim().split(/\s+/).join(' ')),
    ['permissions: {}', 'permissions: contents: write pull-requests: read']);
});

test('every action is pinned by a full commit SHA', () => {
  const uses = [...CODE.matchAll(/^\s*-?\s*uses:\s*(\S+)/gm)].map((m) => m[1]);
  assert.ok(uses.length >= 2, 'checkout and setup-node');
  for (const u of uses) assert.match(u, /^[\w.-]+\/[\w.-]+@[0-9a-f]{40}$/, u);
  assert.ok(uses.some((u) => u.startsWith('actions/setup-node@')));
});

// The loop guard. This workflow never runs on a push: it runs when a pull request into main is closed
// and merged, and it pushes a tag only (#607), so nothing it does can start it again. A `bump:`-prefix
// skip on a pushed head commit does not exist here because no push trigger does.
test('the loop guard: only a merged pull request into main starts a cut', () => {
  const on = /** @type {RegExpExecArray} */ (/^on:\n((?: {2}.*\n)+)/m.exec(YAML));
  assert.ok(on, 'an on: block');
  const triggers = on[1].split('\n').filter((l) => /^ {2}\S/.test(l)).map((l) => l.trim());
  assert.deepEqual(triggers, ['pull_request:']);
  assert.match(on[1], /branches: \[main\]/);
  assert.match(on[1], /types: \[closed\]/);
  assert.match(CODE, /if: github\.event\.pull_request\.merged == true/);
});

test('releases queue one behind another: the group is on the job, never on the workflow, and a waiting release is not cancelled (#757)', () => {
  assert.match(CODE, /^ {2}release:\n {4}if: [^\n]*\n {4}concurrency:\n {6}group: version-main\n {6}cancel-in-progress: false\n {6}queue: max\n/m);
  assert.equal(CODE.match(/concurrency:/g)?.length, 1);
});
