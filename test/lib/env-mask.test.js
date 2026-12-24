// #733 (ADR-0072): a dry run never prints a settings `env` value, where the owner keeps MHW_BLOCK_TERMS.
// src/lib/env-mask.js masks each value; the two renderers that print a diff of ~/.claude/settings.json
// (settings-merge.js and allow-list.js) use it, and their own tests drive a dry run over a listed term.
// Every term here is an invented placeholder. The mutation checks are recorded in the pull request.
import '../helpers/isolate.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse, stringify, equal } from '../../src/lib/jq-json.js';
import { maskedEnv, HIDDEN, HIDDEN_CHANGED } from '../../src/lib/env-mask.js';

const doc = (/** @type {unknown} */ v) => /** @type {any} */ (parse(JSON.stringify(v)));

test('#733: every env value is masked, the keys stay, a changed value reads as changed, and nothing else moves', () => {
  const before = doc({ model: 'm', env: { MHW_BLOCK_TERMS: 'colleague=Zelia Placeholder', KEPT: 'same', GONE: 'x' } });
  const after = doc({ model: 'm', env: { MHW_BLOCK_TERMS: 'colleague=Other Placeholder', KEPT: 'same', NEW: 'y' } });
  const [b, a] = maskedEnv(before, after, equal);
  const text = stringify(b) + stringify(a);
  for (const v of ['Zelia', 'zelia', 'Other Placeholder', 'colleague=', 'same', '"x"', '"y"']) assert.ok(!text.includes(v), v);
  assert.deepEqual([...b.get('env').keys()], ['MHW_BLOCK_TERMS', 'KEPT', 'GONE']);
  assert.equal(b.get('env').get('MHW_BLOCK_TERMS'), HIDDEN);
  assert.equal(a.get('env').get('MHW_BLOCK_TERMS'), HIDDEN_CHANGED);
  assert.equal(a.get('env').get('KEPT'), HIDDEN);
  assert.equal(a.get('env').get('NEW'), HIDDEN);
  assert.equal(a.get('model'), 'm');
  assert.equal(before.get('env').get('KEPT'), 'same', 'the inputs are not changed');
  // An env that is not an object is hidden whole; a document with no env is returned as it is.
  const [s] = maskedEnv(doc({ env: 'colleague=Zelia' }), doc({}), equal);
  assert.equal(s.get('env'), HIDDEN);
  const plain = doc({ a: 1 });
  assert.equal(maskedEnv(plain, plain, equal)[0], plain);
});
