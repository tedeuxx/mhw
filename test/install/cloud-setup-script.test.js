// The Claude Code cloud environment's setup script is documented, not generated (Issue #581; the owner's
// decisions of 2026-11-23 and 2026-12-05: "Doc + canary"). Its install line is the same one install line
// as everywhere; since #711 the lines before it put Node.js 26 first on PATH, because the VM's own Node.js
// (v22) is older than the package's engines.node. This pins that the install line in
// docs/runbooks/cloud-environment.md is one `phw install` accepts, and the properties the VM needs: npx from
// this repository, a release range (never a branch, never a release before the npx route), --yes (the
// setup script has no terminal) and no other option (install brings the method on its own since #751), and Node.js 26 checked
// and linked onto PATH before the install runs. It reads the runbook, CRLF-normalised, and runs no network
// and no install; the script itself was run once in a throwaway Ubuntu container (#711).
import '../helpers/isolate.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from '../../src/commands/lifecycle.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const RUNBOOK = path.join(ROOT, 'docs', 'runbooks', 'cloud-environment.md');
const MARKER = '<!-- cloud-setup-script -->';
/** v11 is the first release with the npx route (#584, semver:major) and machine detection (#580). */
const FIRST_NPX_MAJOR = 11;

/** The repository npm names, from package.json (git+https://github.com/OWNER/REPO.git -> OWNER/REPO). */
function repository() {
  const url = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).repository.url;
  const m = /github\.com\/([^/]+\/[^/.]+)(?:\.git)?$/.exec(url);
  assert.ok(m, 'package.json repository is a GitHub URL: ' + url);
  return m[1];
}

/**
 * The lines of the fenced block right after the marker, blank and comment lines dropped.
 * @param {string} text the runbook
 */
export function setupLines(text) {
  const t = text.replace(/\r\n/g, '\n');
  const at = t.split(MARKER);
  assert.equal(at.length, 2, 'exactly one ' + MARKER + ' marker');
  const m = /^\s*```sh\n([\s\S]*?)\n```/.exec(at[1]);
  assert.ok(m, 'a ```sh block follows the marker');
  return m[1].split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
}

/** Shell words of one line: single-quoted spans kept whole, quotes removed. @param {string} line */
export function words(line) {
  return [...line.matchAll(/'([^']*)'|(\S+)/g)].map((m) => (m[1] !== undefined ? m[1] : m[2]));
}

/** The index of the one install line: the line that runs npx. @param {string[]} lines */
export function installIndex(lines) {
  const at = lines.flatMap((l, i) => (words(l)[0] === 'npx' ? [i] : []));
  assert.equal(at.length, 1, 'exactly one npx line: ' + JSON.stringify(lines));
  return at[0];
}

test('the install line is an npx line that phw install accepts, with --yes alone', () => {
  const lines = setupLines(fs.readFileSync(RUNBOOK, 'utf8'));
  const [npx, yes, spec, sub, ...flags] = words(lines[installIndex(lines)]);
  assert.deepEqual([npx, yes, sub], ['npx', '-y', 'install']);
  const p = parse('install', flags);
  assert.ok(!('err' in p), 'install accepts ' + flags.join(' ') + ('err' in p ? ': ' + p.err : ''));
  if ('err' in p) return;
  assert.equal(p.yes, true, '--yes: the setup script has no terminal');
  assert.deepEqual(flags, ['--yes'], 'no option install refuses, and none it does not need');
  assert.equal(p.admin || p.noAdmin, false, 'both layers: as root the managed layer is applied directly');
  const m = /^github:([^#]+)#semver:>=(\d+)\.(\d+)\.(\d+)$/.exec(spec);
  assert.ok(m, 'a release range of this repository, never a branch: ' + spec);
  if (!m) return;
  assert.equal(m[1], repository());
  assert.ok(Number(m[2]) >= FIRST_NPX_MAJOR, 'no release before the npx route: ' + spec);
});

test('Node.js 26 is downloaded, checked and first on PATH, and phw linked onto it, before the install line (#711, #713)', () => {
  const lines = setupLines(fs.readFileSync(RUNBOOK, 'utf8'));
  const before = lines.slice(0, installIndex(lines));
  assert.equal(lines[0], 'set -eu', 'a failed step stops the script');
  const has = (/** @type {RegExp} */ re, /** @type {string} */ why) =>
    assert.ok(before.some((l) => re.test(l)), why + ': ' + JSON.stringify(before));
  has(/https:\/\/nodejs\.org\/dist\/latest-v26\.x/, 'Node.js 26 from nodejs.org');
  has(/SHASUMS256\.txt/, 'the checksum list');
  has(/sha256sum -c/, 'the archive is checked against it');
  has(/^ln -sf "\$N\/bin\/node" .*"\$HOME\/\.local\/bin\/"$/, 'node linked into ~/.local/bin, ahead of the VM node on PATH');
  has(/^ln -sf "\$N\/bin\/node" .*"\$N\/bin\/phw" "\$N\/bin\/mhw" "\$HOME\/\.local\/bin\/"$/, 'phw and its alias mhw linked into ~/.local/bin: npm -g writes it to $N/bin, which is not on the session PATH (#713)');
  has(/^export PATH="\$HOME\/\.local\/bin:\$PATH"$/, 'the install itself runs on Node.js 26');
});

test('the parser reads a CRLF runbook and refuses a missing or doubled marker', () => {
  const block = MARKER + '\r\n```sh\r\n# a comment\r\nnpx -y \'github:a/b#semver:>=11.0.0\' install --yes\r\n```\r\n';
  assert.deepEqual(setupLines('x\r\n' + block), ["npx -y 'github:a/b#semver:>=11.0.0' install --yes"]);
  assert.deepEqual(words("npx -y 'github:a/b#semver:>=11.0.0' install"), ['npx', '-y', 'github:a/b#semver:>=11.0.0', 'install']);
  assert.throws(() => setupLines('no marker'));
  assert.throws(() => setupLines(block + block));
});
