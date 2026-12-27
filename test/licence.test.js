// One licence for everything this repository hands out: the package and both plugins, each with the text beside it.
import './helpers/isolate.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../src/plugin/build.js';

const read = (/** @type {string} */ f) => fs.readFileSync(path.join(ROOT, f), 'utf8').replaceAll('\r\n', '\n');
/** SHA-256 of https://www.apache.org/licenses/LICENSE-2.0.txt, whose copyright line is a placeholder. */
const APACHE = 'cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30';

test('LICENSE is the Apache License 2.0 with nothing changed but its copyright line', () => {
  const text = read('LICENSE').replace(/^ {3}Copyright 20\d\d .+$/m, '   Copyright [yyyy] [name of copyright owner]');
  assert.equal(createHash('sha256').update(text).digest('hex'), APACHE);
});

test('each thing an install copies carries the text and names it', () => {
  for (const dir of ['plugins/phw', 'plugins/phw-basic']) {
    assert.equal(read(dir + '/LICENSE'), read('LICENSE'), dir);
    assert.equal(JSON.parse(read(dir + '/.claude-plugin/plugin.json')).license, 'Apache-2.0', dir);
  }
  assert.equal(JSON.parse(read('package.json')).license, 'Apache-2.0');
  assert.equal(JSON.parse(read('npm-shrinkwrap.json')).packages[''].license, 'Apache-2.0');
});
