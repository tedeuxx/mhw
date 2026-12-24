// The tracked baseline tool set (#628, One tool per capability 4/4): global/mcp/policy-servers.json is the
// tracked baseline, and every server in it is a public vendor tool rendered into Claude Code. This suite
// holds that each entry states "surfaces" explicitly, as exactly that one.
// It reads tracked files only; it renders nothing and touches no HOME. Line endings are normalised.
import '../helpers/isolate.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
/** @param {string} rel */
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n');
const BASELINE = ['claude-code'];

/**
 * The errors of a policy document; empty means every entry states the baseline surface.
 * @param {any} doc @returns {string[]}
 */
function surfaceErrors(doc) {
  const servers = doc && doc.servers;
  if (!servers || typeof servers !== 'object' || !Object.keys(servers).length) return ['no servers'];
  return Object.entries(servers).filter(([, s]) => JSON.stringify(s.surfaces) !== JSON.stringify(BASELINE))
    .map(([name, s]) => name + ': surfaces ' + JSON.stringify(s.surfaces) + ', expected ' + JSON.stringify(BASELINE));
}

test('every tracked baseline server is rendered to Claude Code', () => {
  assert.deepEqual(surfaceErrors(JSON.parse(read('global/mcp/policy-servers.json'))), []);
});

test('the rule refuses a missing surface, another surface, an implicit default and a repeat', () => {
  /** @param {string[] | undefined} s */
  const one = (s) => ({ servers: { x: s === undefined ? {} : { surfaces: s } } });
  assert.deepEqual(surfaceErrors(one(['claude-code'])), []);
  for (const s of [[], ['claude-code', 'claude-desktop'], undefined, ['claude-code', 'claude-code']]) assert.equal(surfaceErrors(one(s)).length, 1);
  assert.deepEqual(surfaceErrors({ servers: {} }), ['no servers']);
});
