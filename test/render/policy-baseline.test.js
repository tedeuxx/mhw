// The tracked baseline tool set (#628, One tool per capability 4/4; ADR-0041, amendment of 2026-12-09;
// the rule is ADR-0060). global/mcp/policy-servers.json is the tracked baseline: every server in it is a
// public vendor tool rendered the same into Claude Code, Codex and Kiro. This suite holds that parity on
// the file itself: each entry names "surfaces" explicitly, and its set is exactly those three. A server
// that cannot run on one agent harness is either left out of the file or listed in EXCEPTIONS below, and
// each exception must also be stated, by name, in ADR-0041's amendment of 2026-12-09.
// It reads tracked files only; it renders nothing and touches no HOME. Line endings are normalised.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
/** @param {string} rel */
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n');
const BASELINE = ['claude-code', 'codex', 'kiro'];
const AMENDMENT = '## Amendment 2026-12-09: the tracked baseline';

/** @type {Record<string, string[]>} name -> the surfaces it keeps, for a server that cannot run on one of the three. None today. */
const EXCEPTIONS = {};

/**
 * The parity errors of a policy document; empty means every entry keeps parity.
 * @param {any} doc @param {Record<string, string[]>} exceptions @returns {string[]}
 */
function parityErrors(doc, exceptions) {
  const errs = [];
  const servers = doc && doc.servers;
  if (!servers || typeof servers !== 'object' || !Object.keys(servers).length) return ['no servers'];
  for (const [name, s] of Object.entries(servers)) {
    const want = [...(Object.hasOwn(exceptions, name) ? exceptions[name] : BASELINE)].sort();
    if (!Array.isArray(s.surfaces)) { errs.push(name + ': "surfaces" is not stated'); continue; }
    const got = [...new Set(s.surfaces)].sort();
    if (got.length !== s.surfaces.length || JSON.stringify(got) !== JSON.stringify(want)) {
      errs.push(name + ': surfaces ' + JSON.stringify(s.surfaces) + ', expected ' + JSON.stringify(want));
    }
  }
  return errs;
}

test('every tracked baseline server is rendered to Claude Code, Codex and Kiro alike', () => {
  const doc = JSON.parse(read('global/mcp/policy-servers.json'));
  assert.deepEqual(parityErrors(doc, EXCEPTIONS), []);
});

test('every exception is stated by name in ADR-0041\'s amendment of 2026-12-09', () => {
  const adr = read('docs/adr/0041-mcp-active-set-native-switch-off-per-harness.md');
  const at = adr.indexOf(AMENDMENT);
  assert.ok(at >= 0, 'the amendment heading is missing');
  const next = adr.indexOf('\n## ', at + 1);
  const section = adr.slice(at, next < 0 ? adr.length : next);
  for (const name of Object.keys(EXCEPTIONS)) assert.ok(section.includes('`' + name + '`'), name + ' is not stated');
});

test('the parity rule refuses a missing surface, a fourth surface, an implicit default and a repeat', () => {
  /** @param {string[] | undefined} s */
  const one = (s) => ({ servers: { x: s === undefined ? {} : { surfaces: s } } });
  assert.deepEqual(parityErrors(one(['claude-code', 'codex', 'kiro']), {}), []);
  assert.equal(parityErrors(one(['claude-code', 'codex']), {}).length, 1);
  assert.equal(parityErrors(one(['claude-code', 'codex', 'kiro', 'claude-desktop']), {}).length, 1);
  assert.equal(parityErrors(one(undefined), {}).length, 1);
  assert.equal(parityErrors(one(['claude-code', 'codex', 'kiro', 'kiro']), {}).length, 1);
  assert.deepEqual(parityErrors(one(['claude-code', 'codex']), { x: ['codex', 'claude-code'] }), []);
  assert.deepEqual(parityErrors({ servers: {} }, {}), ['no servers']);
});
