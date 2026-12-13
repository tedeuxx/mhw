// The Claude Code cloud environment's setup script is the one documented install line (Issue #581; the
// owner's decisions of 2026-11-23 and 2026-12-05: "Doc + canary", no generated script). This pins that the
// line in docs/runbooks/cloud-environment.md is one `mhw install` accepts, and the properties the VM needs:
// npx from this repository, a release range (never a branch, never a release before the npx route), and
// --yes (the setup script has no terminal) with --method (the same skills as a local session). It reads
// the runbook, CRLF-normalised, and runs no network and no install.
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

test('the setup script is one npx line that mhw install accepts, with --yes and --method', () => {
  const lines = setupLines(fs.readFileSync(RUNBOOK, 'utf8'));
  assert.equal(lines.length, 1, 'one line: ' + JSON.stringify(lines));
  const [npx, yes, spec, sub, ...flags] = words(lines[0]);
  assert.deepEqual([npx, yes, sub], ['npx', '-y', 'install']);
  const p = parse('install', flags);
  assert.ok(!('err' in p), 'install accepts ' + flags.join(' ') + ('err' in p ? ': ' + p.err : ''));
  if ('err' in p) return;
  assert.equal(p.yes, true, '--yes: the setup script has no terminal');
  assert.equal(p.method, true, '--method: the same skills as a local session');
  assert.equal(p.admin || p.noAdmin, false, 'both layers: as root the managed layer is applied directly');
  const m = /^github:([^#]+)#semver:>=(\d+)\.(\d+)\.(\d+)$/.exec(spec);
  assert.ok(m, 'a release range of this repository, never a branch: ' + spec);
  if (!m) return;
  assert.equal(m[1], repository());
  assert.ok(Number(m[2]) >= FIRST_NPX_MAJOR, 'no release before the npx route: ' + spec);
});

test('the parser reads a CRLF runbook and refuses a missing or doubled marker', () => {
  const block = MARKER + '\r\n```sh\r\n# a comment\r\nnpx -y \'github:a/b#semver:>=11.0.0\' install --yes\r\n```\r\n';
  assert.deepEqual(setupLines('x\r\n' + block), ["npx -y 'github:a/b#semver:>=11.0.0' install --yes"]);
  assert.deepEqual(words("npx -y 'github:a/b#semver:>=11.0.0' install"), ['npx', '-y', 'github:a/b#semver:>=11.0.0', 'install']);
  assert.throws(() => setupLines('no marker'));
  assert.throws(() => setupLines(block + block));
});
