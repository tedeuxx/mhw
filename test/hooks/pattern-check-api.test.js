// The fixed-pattern check on a pull request opened with gh api (#680). The method opens one that way, because a cloud
// session refuses gh pr create, so the call must be read as gh pr create is: its text, its body file and the commits.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { J } from '../clean/corpus.js';
import { which } from '../helpers/home.js';
import { fixtureGit, fixtureRepo } from '../helpers/fixture-git.js';
import { actionsOf, createsByApi, apiFiles, loadConfig, preToolCheck } from '../../src/hooks/pattern-check.js';

// Built at run time, synthetic: no credential or address stands in this file.
const TOKEN = J('gh', 'p_', 'A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8');
const EMAIL = J('synthetic.person', '@', 'fixture-mail.dev');
const BASE = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'phw-680-')));
after(() => fs.rmSync(BASE, { recursive: true, force: true }));
const GIT = which('git');
const skip = !GIT && 'needs git';
const g = fixtureGit(GIT || 'git', BASE);
const ENV = { PATH: process.env.PATH, HOME: BASE, GIT_CONFIG_GLOBAL: os.devNull, GIT_CONFIG_SYSTEM: os.devNull };
const CONF = loadConfig(null, ENV);

/** @param {string} command @param {string} cwd */
const check = (command, cwd) => preToolCheck(CONF, Buffer.from(JSON.stringify({ hook_event_name: 'PreToolUse', cwd, tool_name: 'Bash', tool_input: { command } })), ENV);

const PULLS = 'repos/o/r/pulls';
const FIELDS = '-f base=rc/next -f head=b -f title=t';

/** A pull request opened with its body in FILE: every place and spelling that gh reads. @param {string} f */
const withFile = (f) => [
  `gh api ${PULLS} -X POST ${FIELDS} -F body=@${f} --jq .number`,
  `gh api -X POST -F body=@${f} ${FIELDS} ${PULLS}`,
  `gh api ${PULLS} ${FIELDS} -F body=@${f}`,
  `gh api ${PULLS} -XPOST ${FIELDS} -Fbody=@${f}`,
  `gh api -iXPOST ${PULLS} -iF body=@${f}`,
  `gh api --method=POST /${PULLS} --field=body=@${f}`,
  `gh api --method post '${PULLS}?x=1' --field "body=@${f}"`,
  `gh api https://api.github.com/${PULLS}/ -H 'Accept: a' -F 'body=@${f}'`,
  `gh api repositories/1/pulls -F body=@${f}`,
  `gh api 'repos/{owner}/{repo}/pull%73' -F body=@${f}`,
  `gh api -X "$M" ${PULLS} -F body=@${f}`,
  `gh api -X GET -X POST ${PULLS} -F body=@${f}`,
  `gh api -F body=@${f} -- ${PULLS}`,
  `gh --hostname h api ${PULLS} -F body=@${f}`,
  `GH_TOKEN=x env gh api ${PULLS} \\\n  -F body=@${f}`,
  `N=$(gh api ${PULLS} -F body=@${f} --jq .number)`,
  `N="$(gh api ${PULLS} -f title="a b" -F body=@${f} --jq .number)"`,
  `git push; N="$(gh api ${PULLS} -F body=@${f})"`,
  `echo "\`gh api ${PULLS} -F body=@${f}\`"`,
  `bash -c 'gh api ${PULLS} -F body=@${f}' && echo done`,
];

test('a pull request opened with gh api: a finding in its body file is refused in every form, and a clean one passes', { skip }, () => {
  const r = fixtureRepo(g, BASE, 'files', []);
  fs.writeFileSync(path.join(r, 'bad.md'), 'line\nkey ' + TOKEN + '\n');
  fs.writeFileSync(path.join(r, 'ok.md'), 'an ordinary body\n');
  for (const c of withFile('bad.md')) {
    const out = check(c, r);
    assert.equal(out.code, 2, c);
    assert.match(out.stderr, /bad\.md:2: credential/, c);
    assert.ok(!out.stderr.includes(TOKEN));
  }
  for (const c of withFile('ok.md')) assert.deepEqual(check(c, r), { stdout: '', stderr: '', code: 0 }, c);
  for (const c of withFile('none.md')) assert.match(check(c, r).stderr, /could not run/, c);
});

test('a JSON input is read as text and as its strings', { skip }, () => {
  const r = fixtureRepo(g, BASE, 'json', []);
  const doc = JSON.stringify({ title: 't', body: 'write to ' + EMAIL });
  fs.writeFileSync(path.join(r, 'plain.json'), doc);
  fs.writeFileSync(path.join(r, 'escaped.json'), doc.replace('@', String.raw`\u0040`));
  fs.writeFileSync(path.join(r, 'ok.json'), '{"title":"t","body":"b","draft":true,"n":null}');
  for (const form of ['--input ', '--input=']) {
    for (const f of ['plain.json', 'escaped.json']) assert.match(check(`gh api ${PULLS} ${form}${f}`, r).stderr, /json.*:\d+: email/, form + f);
    assert.equal(check(`gh api ${PULLS} ${form}ok.json`, r).code, 0);
  }
});

test('the title and an inline body are read, and so are the commits the pull request offers', { skip }, () => {
  const r = fixtureRepo(g, BASE, 'inline', []);
  for (const opt of ['-f ', '-f', '--raw-field ', '--raw-field=', '-F ', '--field=']) {
    for (const key of ['title', 'body']) assert.match(check(`gh api ${PULLS} ${opt}${key}="mail ${EMAIL}"`, r).stderr, /command:1: email/, opt + key);
  }
  assert.equal(check(`gh api ${PULLS} -X POST ${FIELDS} -f body='an ordinary body'`, r).code, 0);
  const dirty = fixtureRepo(g, BASE, 'dirty', [{ file: 'k.txt', text: TOKEN + '\n', message: 'k' }]);
  assert.equal(check(`gh api ${PULLS} -X POST ${FIELDS} -f body=b`, dirty).code, 2);
  // A commit made in the same call cannot be read before it is offered (#725).
  for (const c of [`git commit -m x && gh api ${PULLS} ${FIELDS}`, `sh -c 'git commit -m x; gh api ${PULLS} -X POST ${FIELDS}'`]) assert.match(check(c, r).stderr, /creates a commit and pushes/, c);
});

test('a read, and any other endpoint, stays as it was', { skip }, () => {
  const dirty = fixtureRepo(g, BASE, 'reads', [{ file: 'k.txt', text: TOKEN + '\n', message: 'k' }]);
  for (const c of [`gh api ${PULLS}`, `gh api ${PULLS} -X GET -f state=open -f per_page=100`, `N="$(gh api -XGET ${PULLS} -f state=open)"`, `gh api -X=GET ${PULLS} -f state=open`, `gh api ${PULLS}/3 -X GET`, `gh api ${PULLS}/3 -X PATCH -F body=@none.md`,
    'gh api repos/o/r/issues -X POST -F body=@none.md', `gh api ${PULLS}/3/merge -X PUT -f sha=1`, `gh api repos/o/r/issues/3/comments -f body='open it with gh api ${PULLS} -F body=@none.md'`, `git commit -m x && gh api ${PULLS} -X GET`]) {
    assert.deepEqual(check(c, dirty), { stdout: '', stderr: '', code: 0 }, c);
  }
});

test('the call is read as gh reads it', () => {
  const cwd = path.resolve('/w');
  assert.equal(createsByApi([PULLS, '-X']), true, 'an option with no value');
  for (const tail of ['?a=b', '#x', '/?a=b', '//', '?a=/issues', '#?', '?\n/x']) assert.equal(createsByApi([PULLS + tail, '-f', 'a=b']), true, JSON.stringify(tail));
  assert.equal(createsByApi(['repos/o/r/issues?x=/pulls', '-f', 'a=b']), false, 'what follows ? is no part of the path');
  assert.equal(createsByApi(['repos/o/r/pulls%', '-f', 'a=b']), false, 'not percent-encoded');
  assert.equal(createsByApi([PULLS, '-q', '-f', '-t', '-F']), false, 'the value of another option is no field');
  assert.deepEqual(apiFiles([PULLS, '-F', 'body=@-', '--input', '-', '-f', 'body=@literal', '-F', 'n=1', '-F', 'body=@a'], cwd), [path.resolve(cwd, 'a')]);
  assert.deepEqual(apiFiles([PULLS, '--', '-F', 'body=@a'], cwd), [], 'no option after --');
  assert.equal(actionsOf(`gh api ${PULLS} -F body=@a; echo $(date)`, cwd).length, 1, 'read once');
  // Many forms in one text are refused, not read without end.
  assert.throws(() => actionsOf('echo "' + '$(gh api x)'.repeat(201) + '"', cwd));
});
