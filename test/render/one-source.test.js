// phw is the only harness repository (requirements document, decision 83; ADR-0061, last amendment). The
// method once had a second home, the tadeumendonca-skills plugin, and its texts explained which hooks were that
// plugin's. This suite fails when a text of the method names that repository again, or speaks of a plugin's hooks
// as something beside the method. It reads the files a session loads; the worklog fixtures under
// method/scripts/ are recorded events and keep the names they were written with.
import '../helpers/isolate.js';
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { SOURCE, read, methodFiles } from '../helpers/method-home.js';

/** @type {[string, RegExp, string][]} label, pattern, a known-present hit that must match */
const FORBIDDEN = [
  ['the old repository', /tadeumendonca-skills/i, '`tedeuxx/tadeumendonca-skills` is its plugin-form mirror'],
  ['the mirror', /\bplugin(?:'s|-form)? mirror\b/i, "hooks named below are the plugin mirror's, not controls you have"],
  ["the notice about a plugin's hooks", /\bhooks named below\b/i, 'Read this first: hooks named below are'],
  ['a retired plugin', /\b(?:retired|archived|deprecated|abandoned) plugin\b/i, "the retired plugin's `mcp-guard.sh`"],
];
/** One line, blockquote markers dropped, so a rewrap cannot hide a phrase. */
const flat = (/** @type {string} */ text) => text.split('\n').map((l) => l.replace(/^>\s?/, '')).join(' ').replace(/\s+/g, ' ');
/** @param {string} text */
const hits = (text) => FORBIDDEN.filter(([, re]) => re.test(flat(text))).map(([label]) => label);

describe('the method has one source (decision 83)', () => {
  test('every pattern catches its known-present hit, also across a wrapped quote', () => {
    for (const [label, , hit] of FORBIDDEN) assert.ok(hits(hit).includes(label), label);
    assert.deepEqual(hits('> hooks\n> named below'), ["the notice about a plugin's hooks"]);
  });
  test('no agent, skill or glossary text names the old repository or its hooks', () => {
    const files = methodFiles('.md').filter((rel) => !rel.startsWith('scripts/'));
    assert.ok(files.length >= 40, String(files.length));
    const found = files.flatMap((rel) => hits(read(path.join(SOURCE, ...rel.split('/')))).map((label) => rel + ': ' + label));
    assert.deepEqual(found, []);
  });
});
