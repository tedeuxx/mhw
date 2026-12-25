// The delivery gates Action (#592, #700, ADR-0046): actions/delivery-gates/action.yml and its engine,
// src/action/gates.js. Its interface is public: another project's release calls it. This file holds the input mapping,
// each gate run as the Action's step (`--action`), the refusal by name of every gate that was removed, the Action
// file's security properties, and that no removed command came back. Every run is in a throwaway directory.
import '../helpers/isolate.js';
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { plan, inputs, outputLines, writeOutputs, dispatch, GATES, OUTPUT_GATES, REMOVED_GATES } from '../../src/action/gates.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const ENGINE = path.join(ROOT, 'src', 'action', 'gates.js');
const ACTION = path.join(ROOT, 'actions', 'delivery-gates', 'action.yml');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mhw-action-'));
/** A minimal environment; Windows needs SystemRoot for a child node. @type {Record<string, string>} */
const ENV = { PATH: process.env.PATH || '', HOME: tmp, USERPROFILE: tmp };
if (process.env.SystemRoot) ENV.SystemRoot = process.env.SystemRoot;
after(() => fs.rmSync(tmp, { recursive: true, force: true }));

/** @param {Record<string, string>} values */
const from = (values) => inputs(Object.fromEntries(Object.entries(values).map(([k, v]) => ['MHW_INPUT_' + k.toUpperCase().replaceAll('-', '_'), v])));

/** The Action's step, as action.yml runs it. @param {Record<string, string>} values @param {Record<string, string>} [extra] */
function step(values, extra = {}) {
  /** @type {Record<string, string>} */
  const env = { ...ENV, ...extra };
  for (const [k, v] of Object.entries(values)) env['MHW_INPUT_' + k.toUpperCase().replaceAll('-', '_')] = v;
  const p = spawnSync(process.execPath, [ENGINE, '--action'], { cwd: ROOT, env, encoding: 'utf8', timeout: 60000 });
  return { code: p.status, out: p.stdout, err: p.stderr };
}

test('each gate maps its inputs to the arguments the engine takes', () => {
  const all = { 'project-dir': 'p', name: 'env', protection: 'prot.json', part: 'minor' };
  /** @type {Record<string, string[]>} */
  const want = {
    environment: ['environment', '--name=env', '--protection=prot.json'],
    version: ['version', 'check', 'minor', '--repo=p'],
    'version-tag': ['version', 'tag', 'minor', '--repo=p'],
  };
  assert.deepEqual(Object.keys(want), GATES);
  for (const gate of GATES) assert.deepEqual(plan(from({ ...all, gate })), { run: want[gate] }, gate);
  assert.deepEqual(plan(from({ gate: 'version', part: 'minor' })), { run: ['version', 'check', 'minor', '--repo=.'] });
  assert.deepEqual(plan(from({ gate: 'environment' })), { run: ['environment', '--name=', '--protection='] }, 'a required flag is passed empty');
  for (const gate of ['', 'nope', 'Version', 'constructor']) assert.ok('error' in plan(from({ gate })), JSON.stringify(gate));
});

test('only key=value lines become outputs, and only of the gates that print them', () => {
  assert.deepEqual(outputLines('tag=v1.2.3\nOK  something\nmode=manual\n'), ['tag=v1.2.3', 'mode=manual']);
  assert.deepEqual([...OUTPUT_GATES].sort(), ['version', 'version-tag']);
  const out = path.join(tmp, 'output-filter');
  fs.writeFileSync(out, 'before=1\n');
  writeOutputs(out, 'OK  something\ntag=v1.2.3\nNOTE  more\n');
  assert.equal(fs.readFileSync(out, 'utf8'), 'before=1\ntag=v1.2.3\n');
  writeOutputs(out, 'OK  nothing to output\n');
  assert.equal(fs.readFileSync(out, 'utf8'), 'before=1\ntag=v1.2.3\n');
});

// A project's pinned reference may move to this version while its workflow still names one of these: the step must
// fail and say what to do, and never pass as a gate that found nothing.
test('a gate that was removed is refused by name, and never passes', () => {
  assert.deepEqual(Object.keys(REMOVED_GATES).sort(), ['classify', 'container', 'contract', 'docs-baseline', 'installed-stg', 'prod-validation', 'recovery-plan']);
  const out = path.join(tmp, 'removed-output');
  for (const gate of Object.keys(REMOVED_GATES)) {
    fs.writeFileSync(out, '');
    const r = step({ gate, part: 'minor', name: 'n', protection: 'p' }, { GITHUB_OUTPUT: out });
    assert.equal(r.code, 2, gate);
    assert.equal(r.out, '', gate);
    assert.match(r.err, new RegExp('^BLOCK {2}delivery gates action: the ' + gate + ' gate was removed: .*Remove this step'), gate);
    assert.equal(fs.readFileSync(out, 'utf8'), '', gate);
    assert.ok(!GATES.includes(gate), gate);
  }
  for (const word of ['policy', 'delivery-gate', 'docs-baseline']) assert.equal(dispatch([word, 'check'], ENV), 2, word);
  const unknown = step({ gate: 'deploy' });
  assert.equal(unknown.code, 2);
  assert.match(unknown.err, /^BLOCK {2}delivery gates action: unknown gate "deploy" \(environment, version, version-tag\)$/m);
});

test('environment: passes only when that environment requires a reviewer', () => {
  const file = path.join(tmp, 'protection.json');
  const reviewers = [{ type: 'User', reviewer: { login: 'someone' } }];
  const held = { name: 'prod', protection_rules: [{ type: 'wait_timer', wait_timer: 5 }, { type: 'required_reviewers', reviewers }] };
  /** @param {unknown} doc @param {string} [name] */
  const run = (doc, name = 'prod') => {
    fs.writeFileSync(file, typeof doc === 'string' || Buffer.isBuffer(doc) ? doc : JSON.stringify(doc));
    return step({ gate: 'environment', name, protection: file });
  };
  const ok = run(held);
  assert.equal(ok.code, 0, ok.err);
  assert.equal(ok.out, 'OK  environment: prod requires a reviewer\n');
  /** @type {Array<[string, unknown, RegExp]>} */
  const blocked = [
    ['another environment', { ...held, name: 'stg' }, /the protection read is for "stg", not prod \(a missing environment is created unprotected/],
    ['no name', { protection_rules: held.protection_rules }, /is for no name, not prod/],
    ['a wait timer only', { name: 'prod', protection_rules: held.protection_rules.slice(0, 1) }, /prod has no required reviewer, so nothing waits for the owner's approval/],
    ['reviewers empty', { name: 'prod', protection_rules: [{ type: 'required_reviewers', reviewers: [] }] }, /has no required reviewer/],
    ['no rules', { name: 'prod' }, /has no required reviewer/],
    ['rules not a list', { name: 'prod', protection_rules: { type: 'required_reviewers', reviewers } }, /has no required reviewer/],
    ['not an object', [held], /is not a JSON object/],
    ['null', 'null', /is not a JSON object/],
    ['malformed', '{', /is malformed \(not UTF-8 JSON\)/],
    ['not UTF-8', Buffer.from([0x7b, 0xff, 0x7d]), /is malformed/],
  ];
  for (const [what, doc, says] of blocked) {
    const r = run(doc);
    assert.equal(r.code, 1, what + ': ' + r.err);
    assert.equal(r.out, '', what);
    assert.match(r.err, says, what);
    assert.match(r.err, /^BLOCK {2}environment: /, what);
  }
  fs.rmSync(file);
  assert.match(step({ gate: 'environment', name: 'prod', protection: file }).err, /is missing or unreadable \(ENOENT\)/);
  fs.writeFileSync(file, JSON.stringify({ ...held, name: 'p\uFFFD' }));
  for (const values of [{ name: '', protection: file }, { name: 'prod', protection: '' }, { name: 'p\uFFFD', protection: file }]) {
    assert.equal(step({ gate: 'environment', ...values }).code, 2, JSON.stringify(values));
  }
  for (const args of [[], ['--name=prod'], ['--protection=' + file, '--name=prod'], ['--name=prod', '--protection=' + file, '--skip']]) {
    assert.equal(dispatch(['environment', ...args], ENV), 2, args.join(' '));
  }
});

// #599: onboard left too, with launch-line and funnel-review (CLI native baseline PRD, section 5).
test('the three commands are unknown to the CLI, and so are onboard, launch-line and funnel-review', () => {
  for (const argv of [['policy', 'check'], ['delivery-gate', 'contract'], ['docs-baseline', 'check'], ['policy'],
    ['onboard'], ['onboard', '--project=' + path.join(tmp, 'absent')], ['launch-line', '--resolve', 'codex'], ['funnel-review', 'sprint-01']]) {
    const p = spawnSync(process.execPath, [path.join(ROOT, 'bin', 'mhw.js'), ...argv], { cwd: tmp, env: ENV, encoding: 'utf8' });
    assert.equal(p.status, 2, argv.join(' '));
    assert.equal(p.stdout, '', argv.join(' '));
    // The lifecycle parser's refusal, on every OS since #606 (the Windows plan left src/cli.js).
    assert.match(p.stderr, new RegExp('^mhw: unknown (?:subcommand|argument for) ' + argv[0] + '\\b'), argv.join(' '));
  }
  const usage = spawnSync(process.execPath, [path.join(ROOT, 'bin', 'mhw.js'), '--help'], { cwd: tmp, env: ENV, encoding: 'utf8' });
  assert.doesNotMatch(usage.stdout, /policy check|delivery-gate|docs-baseline|onboard|launch-line|funnel-review/);
});

test('the Action: pinned, no secret, no token, inputs only through env', () => {
  // A Windows checkout writes CRLF (core.autocrlf); the YAML is read as LF.
  const body = fs.readFileSync(ACTION, 'utf8').replaceAll('\r\n', '\n');
  const yaml = body.split('\n').filter((l) => !/^\s*#/.test(l)).join('\n');
  const uses = [...yaml.matchAll(/^\s*- uses: (\S+)$/gm)].map((m) => m[1]);
  assert.ok(uses.length >= 1);
  for (const u of uses) assert.match(u, /^[\w.-]+\/[\w.-]+@[0-9a-f]{40}$/, u);
  assert.doesNotMatch(yaml, /secrets\.|github\.token|GITHUB_TOKEN|GH_TOKEN/);
  assert.match(yaml, /^ {2}using: composite$/m);
  // Every run block carries no expression.
  // There is exactly one run block (QA A5 on #611: every one is read, not only the first).
  const runs = [...yaml.matchAll(/^\s*(?:- )?run:(.*)$/gm)].map((m) => m[1].trim());
  assert.deepEqual(runs, ['node "$GITHUB_ACTION_PATH/../../src/action/gates.js" --action']);
  // Every declared input but node-version reaches the engine as MHW_INPUT_<NAME>, and nothing else does.
  const declared = [...yaml.split('\noutputs:\n')[0].matchAll(/^ {2}([a-z-]+):$/gm)].map((m) => m[1]).filter((n) => n !== 'node-version');
  const env = [...yaml.matchAll(/^ {8}MHW_INPUT_([A-Z_]+): \$\{\{ inputs\.([a-z-]+) \}\}$/gm)];
  assert.deepEqual(env.map((m) => m[2]), declared);
  for (const m of env) assert.equal(m[1], m[2].toUpperCase().replaceAll('-', '_'));
  // Every output the gates print is declared.
  assert.deepEqual([...yaml.matchAll(/^ {4}value: \$\{\{ steps\.gate\.outputs\.([a-z_]+) \}\}$/gm)].map((m) => m[1]), ['tag']);
  assert.match(yaml, /^outputs:\n {2}tag:$/m);
});

// ---- the release version, in a project that is not mhw (#757) ----------------------------------------
test('version and version-tag: the rule, the tag, and what each refusal says', { skip: process.platform === 'win32' && 'POSIX paths' }, () => {
  const dir = path.join(tmp, 'project');
  const out = path.join(tmp, 'version-output');
  const who = { GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@example.invalid', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@example.invalid' };
  /** @param {string[]} args */
  const git = (...args) => {
    const r = spawnSync('git', args, { cwd: dir, env: { ...ENV, ...who }, encoding: 'utf8' });
    assert.equal(r.status, 0, args.join(' ') + ': ' + r.stderr);
    return r.stdout.trim();
  };
  // What the pull request's configuration may say beyond the version.
  let tagName = 'v{new_version}', filename = 'VERSION', more = '';
  /** @param {string} v @param {string} [second] */
  const write = (v, second = v) => {
    fs.writeFileSync(path.join(dir, '.bumpversion.toml'), '[tool.bumpversion]\ncurrent_version = "' + v + '"\nparse = "(?P<major>\\\\d+)\\\\.(?P<minor>\\\\d+)\\\\.(?P<patch>\\\\d+)"\n'
      + 'serialize = ["{major}.{minor}.{patch}"]\ntag = true\ntag_name = "' + tagName + '"\n' + more + 'commit = true\nmessage = "bump"\ntag_message = "bump: {current_version} to {new_version}"\nallow_dirty = false\n\n'
      + '[[tool.bumpversion.files]]\nfilename = "' + filename + '"\nsearch = "{current_version}"\nreplace = "{new_version}"\n');
    fs.writeFileSync(path.join(dir, 'VERSION'), second + '\n');
  };
  /** @param {string} gate @param {string} part @param {string} [where] */
  const gate = (gate, part, where = dir) => {
    fs.writeFileSync(out, '');
    const r = step({ gate, part, 'project-dir': where }, { ...who, GITHUB_OUTPUT: out });
    // Nothing of mhw's own in a message another project reads.
    assert.doesNotMatch(r.out + r.err, /workspace\/|version-main|\bmain\b|release candidate|rc\/next|ADR-/, r.err);
    // Nothing the configuration says starts a line of its own, or holds the runner's other command marker.
    assert.equal(r.err.split('\n').length, r.code === 0 ? 1 : 2, JSON.stringify(r.err));
    assert.doesNotMatch(r.err.trimEnd(), /[\p{Cc}\u2028\u2029]|##\[/u, JSON.stringify(r.err));
    if (r.code !== 0) {
      assert.match(r.err, new RegExp('^BLOCK {2}' + gate + ': '), r.err);
      assert.equal(fs.readFileSync(out, 'utf8'), '', 'a refusal writes no output');
    }
    return r;
  };
  /** A pull request's merge into the trunk. @param {string} name @param {() => void} change */
  const merge = (name, change) => {
    git('switch', '-q', '-C', name, 'develop');
    change();
    git('commit', '-qam', name);
    git('switch', '-q', '--detach', 'develop');
    git('merge', '-q', '--no-ff', name, '-m', 'merge ' + name);
  };
  fs.mkdirSync(dir);
  git('init', '-q', '-b', 'develop');
  write('0.1.0');
  git('add', '-A');
  git('commit', '-qm', 'init');

  merge('good', () => write('0.2.0'));
  let r = gate('version', 'minor');
  assert.equal(r.code, 1);
  assert.match(r.err, /the trunk carries 0\.1\.0 but the highest release tag is absent; finish the release of 0\.1\.0 first.*fetch every tag/);
  git('tag', 'v0.1.0', 'develop');
  r = gate('version', 'minor');
  assert.equal(r.code, 0, r.err);
  assert.equal(fs.readFileSync(out, 'utf8'), 'tag=v0.2.0\n');
  assert.equal(git('tag', '--list'), 'v0.1.0', 'the check makes no tag');
  r = gate('version', 'patch');
  assert.equal(r.code, 1);
  assert.match(r.err, /bumped wrongly: the trunk carries 0\.1\.0 and the label says patch, so the merge must carry 0\.1\.1, not 0\.2\.0\. Set the version in \.bumpversion\.toml and in every file it lists/);
  for (const part of ['', 'none', '--repo=/']) assert.equal(gate('version', part).code, 2, part);

  // The wrong checkouts cannot be judged.
  git('switch', '-q', 'good');
  r = gate('version', 'minor');
  assert.equal(r.code, 2);
  assert.match(r.err, /not a merge commit/);
  git('switch', '-q', '--detach', 'develop');
  git('merge', '-q', '--no-ff', 'good', '-m', 'merge good');
  const shallow = path.join(tmp, 'shallow');
  git('branch', '-f', 'merged', 'HEAD');
  git('clone', '-q', '--depth=2', '--branch=merged', 'file://' + dir, shallow);
  r = gate('version', 'minor', shallow);
  assert.equal(r.code, 2);
  assert.match(r.err, /shallow; check out with fetch-depth: 0/);
  assert.equal(gate('version', 'minor', tmp).code, 2, 'not a repository');

  // The tag, on the merge; a second run keeps it.
  r = gate('version-tag', 'minor');
  assert.equal(r.code, 0, r.err);
  assert.equal(fs.readFileSync(out, 'utf8'), 'tag=v0.2.0\n');
  assert.equal(git('cat-file', '-t', 'v0.2.0'), 'tag');
  assert.equal(git('rev-parse', 'v0.2.0^{commit}'), git('rev-parse', 'HEAD'));
  assert.equal(gate('version-tag', 'minor').code, 0);
  assert.equal(gate('version-tag', 'major').code, 1, 'the label must match the merge');

  merge('none', () => fs.appendFileSync(path.join(dir, 'VERSION'), '\n'));
  assert.match(gate('version', 'patch').err, /the version is not bumped/);
  merge('half', () => write('0.1.1', '0.1.0'));
  r = gate('version', 'patch');
  assert.equal(r.code, 1);
  assert.match(r.err, /VERSION does not carry 0\.1\.1/);
  // The configuration belongs to the pull request: it may choose neither the tag nor a line of the log.
  for (const [i, bad] of ['v{new_version};id', 'v{new_version}\\ntag=v9.9.9', 'V{new_version}', 'v{new_version} ', '{new_version}', 'v1.0.0', '--force'].entries()) {
    tagName = bad;
    merge('tag' + i, () => write('0.1.1'));
    for (const name of ['version', 'version-tag']) {
      r = gate(name, 'patch');
      assert.equal(r.code, 2, name + ' ' + bad);
      assert.match(r.err, /tag_name must give v0\.1\.1, not "/);
    }
    assert.equal(git('tag', '--list'), 'v0.1.0\nv0.2.0', bad);
  }
  tagName = 'v{new_version}';
  for (const bad of ['x\\n::warning::hi', 'x\\r::warning::hi', 'x\\u2028::warning::hi', 'x##[warning]hi', '/x\\n::warning::hi']) {
    filename = bad;
    merge('name' + bad.length + (bad.charCodeAt(2) || 0), () => write('0.1.1'));
    r = gate('version', 'patch');
    // git takes a name with brackets as a pattern that matches no file: a wrong version, not an unreadable file.
    assert.equal(r.code, bad.includes('[') ? 1 : 2, bad + ' ' + r.err);
  }
  filename = 'VERSION';
  merge('current', () => write('0.1.1\\n::error::hi'));
  r = gate('version', 'patch');
  assert.equal(r.code, 1);
  assert.match(r.err, /not 0\.1\.1\\u000a::error::hi\./);
  more = '"k\\n::warning::hi" = true\n';
  merge('key', () => write('0.1.1'));
  assert.match(gate('version', 'patch').err, /unsupported key k\\u000a::warning::hi/);
  more = '';

  // An entry may not leave the list, or look elsewhere, while it still finds a version: nothing would check it again.
  const config = path.join(dir, '.bumpversion.toml');
  const pkg = path.join(dir, 'pkg.json');
  /** @param {string} v @param {{ entry?: string, at?: string | null }} [how] */
  const two = (v, { entry = '"version": "{current_version}"', at = '{"version": "' + v + '"}' } = {}) => {
    write(v);
    if (entry) {
      fs.appendFileSync(config, '\n[[tool.bumpversion.files]]\nfilename = "pkg.json"\nsearch = ' + JSON.stringify(entry)
        + '\nreplace = ' + JSON.stringify(entry.replace('current', 'new')) + '\n');
    }
    if (at === null) git('rm', '-qf', 'pkg.json');
    else fs.writeFileSync(pkg, at + '\n');
  };
  git('switch', '-q', 'develop');
  two('0.1.0');
  git('add', '-A');
  git('commit', '-qm', 'two files');
  git('tag', '-d', 'v0.2.0');
  /** @param {string} name @param {Parameters<typeof two>[1]} how @param {number} code @param {RegExp} [says] */
  const listed = (name, how, code, says) => {
    merge(name, () => two('0.1.1', how));
    const got = gate('version', 'patch');
    assert.equal(got.code, code, name + ': ' + got.err);
    if (says) assert.match(got.err, says, name);
  };
  listed('kept', {}, 0);
  listed('left-old', { entry: '', at: '{"version": "0.1.0"}' }, 1, /no longer looks for the version in pkg\.json where the trunk does, and a version is still there\. Put the entry back/);
  const gone = /no longer looks for the version in pkg\.json/;
  listed('left-new', { entry: '' }, 1, gone);
  listed('left-other', { entry: '', at: '{"version": "9.9.9"}' }, 1, gone);
  listed('file-gone', { entry: '', at: null }, 0);
  listed('no-version', { entry: '', at: '{"private": true, "node": "26.0.0"}' }, 0);
  listed('moved', { entry: '"other": "{current_version}"', at: '{"version": "0.1.0", "other": "0.1.1"}' }, 1, gone);
  listed('moved-new', { entry: '"other": "{current_version}"', at: '{"version": "0.1.1", "other": "0.1.1"}' }, 1, gone);
  listed('reworded', { entry: '"release": "{current_version}"', at: '{"release": "0.1.1"}' }, 0);
  listed('no-place', { entry: '"private"', at: '{"private": true}' }, 0);
  listed('no-place-left', { entry: '"private"', at: '{"private": true, "version": "0.1.1"}' }, 1, gone);

  // A trunk whose entry finds a bare number, beside a dependency at the same version: a longer search only narrows it.
  /** @param {string} name @param {string} entry @param {string} at */
  const trunk = (name, entry, at) => {
    git('switch', '-q', 'develop');
    two('0.1.0', { entry, at });
    git('add', '-A');
    git('commit', '-qm', name);
  };
  trunk('bare', '{current_version}', '{"version": "0.1.0", "needs": "0.1.0"}');
  const needs = '{"version": "0.1.1", "needs": "0.1.0"}';
  listed('narrowed', { at: needs }, 0);
  listed('narrowed-wrong', { at: '{"version": "0.1.0", "needs": "0.1.0"}' }, 1, /pkg\.json does not carry 0\.1\.1/);
  listed('bare-left', { entry: '', at: needs }, 1, gone);

  // A trunk entry that names no version, as a changelog's: it may stay, change or leave, and nothing is compared there.
  trunk('changelog', '## Unreleased', '## Unreleased');
  listed('changelog-kept', { entry: '## Unreleased', at: '## Unreleased\n\n## 0.1.1' }, 0);
  listed('changelog-not-found', { entry: '## Unreleased', at: '## 0.1.1' }, 0);
  listed('changelog-left', { entry: '', at: '## Unreleased' }, 0);
  listed('changelog-reworded', { entry: '## Next', at: '## Next\n\n## Unreleased' }, 0);
  git('tag', '-a', 'v0.2.0', '-m', 'x', 'good');
  merge('late', () => two('0.2.0'));
  r = gate('version-tag', 'minor');
  assert.equal(r.code, 2, 'the tag is at another commit');
  assert.match(r.err, /already exists at/);
});
