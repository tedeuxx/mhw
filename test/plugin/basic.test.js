// The basic plugin (plugins/phw-basic/) is written by hand: what a person who does not write software must never meet, and
// what the lesson's own check depends on.
import '../helpers/isolate.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../../src/plugin/build.js';

const PLUGIN = path.join(ROOT, 'plugins/phw-basic');
const SKILL = path.join(PLUGIN, 'skills/welcome');
const read = (/** @type {string} */ f) => fs.readFileSync(path.join(SKILL, f), 'utf8');
const files = fs.readdirSync(PLUGIN, { recursive: true, withFileTypes: true }).filter((e) => e.isFile())
  .map((e) => path.relative(PLUGIN, path.join(e.parentPath, e.name)).split(path.sep).join('/')).sort();

test('it holds a skill and its files, and nothing that runs', () => {
  assert.deepEqual(files.filter((f) => !f.endsWith('.png')), [
    '.claude-plugin/plugin.json', 'LICENSE', 'README.md', 'skills/welcome/SKILL.md', 'skills/welcome/example/job.md', 'skills/welcome/steps.md']);
  const manifest = JSON.parse(fs.readFileSync(path.join(PLUGIN, '.claude-plugin/plugin.json'), 'utf8'));
  assert.deepEqual(Object.keys(manifest).sort(), ['author', 'description', 'license', 'name', 'repository']);
  assert.equal(manifest.name, 'phw-basic');
});

test('the skill runs nothing when it loads: no shell line, and no other key in the frontmatter', () => {
  const [, front] = read('SKILL.md').split(/^---$/m);
  assert.deepEqual([...front.matchAll(/^(\S[^:]*):/gm)].map((m) => m[1]), ['name', 'description', 'user-invocable']);
  for (const f of ['SKILL.md', 'steps.md', 'example/job.md']) assert.doesNotMatch(read(f), /(?:^|[^`!])!`|^[ \t>]*(?:`{3,}|~{3,})[ \t]*!/m, f);
});

test('the marketplace does not list it before the owner has seen it, and the lesson keeps its limits', () => {
  const listed = JSON.parse(fs.readFileSync(path.join(ROOT, '.claude-plugin/marketplace.json'), 'utf8')).plugins.map((/** @type {any} */ p) => p.name);
  assert.deepEqual(listed, ['phw']);
  for (const limit of ['Send nothing.', 'Stay out of their mail.', 'Delete nothing of theirs.', 'Install and connect nothing for them.']) assert.ok(read('SKILL.md').includes('**' + limit + '**'), limit);
});

test('the description has no angle bracket: claude.ai refuses the upload', () => {
  const description = /^description: "(.*)"$/m.exec(read('SKILL.md'))?.[1] ?? '';
  assert.ok(description.length > 0 && description.length <= 1024);
  assert.doesNotMatch(description, /[<>]/);
});

test('every relative link resolves', () => {
  for (const f of ['SKILL.md', 'steps.md', 'example/job.md']) {
    for (const [, to] of read(f).matchAll(/\]\((?!https?:)([^)]+)\)/g)) assert.ok(fs.existsSync(path.join(SKILL, path.dirname(f), to)), f + ' -> ' + to);
  }
});

test('the lesson has its twelve steps, each with what the person learns', () => {
  const steps = read('steps.md').split(/^## /m).slice(1);
  assert.deepEqual(steps.map((s) => Number.parseInt(s, 10)), Array.from({ length: 12 }, (_, i) => i + 1));
  for (const s of steps) assert.match(s, /\*\*Learns:\*\*/, s.slice(0, 40));
});

test('the sums that the lesson checks are right, and the planted difference is there', () => {
  const job = read('example/job.md');
  const rows = [...job.matchAll(/^\| [^|]+ \| (\d+) \| (\d+) \| \|$/gm)].map(([, q, p]) => Number(q) * Number(p));
  assert.deepEqual(rows, [180, 270, 130, 240, 210, 80]);
  assert.equal(rows.reduce((a, b) => a + b, 0), 1110);
  assert.match(job, /\*\*1,110\*\*, which is 90 under the\s+1,200/);
  assert.match(job, /He worked for two hours/);
  assert.match(job, /^\| Plumber, hours \| 3 \| 90 \|/m);
  assert.match(job, /With two hours, the sum is 1,020/);
});

test('the six drawings are the ones that the job names', () => {
  const named = [...read('example/job.md').matchAll(/^\| `(IMG_\d+\.png)`/gm)].map((m) => m[1]);
  assert.equal(named.length, 6);
  assert.deepEqual(files.filter((f) => f.endsWith('.png')), named.map((n) => 'skills/welcome/example/photos/' + n).sort());
});

test('it never speaks of code, branches or pull requests', () => {
  for (const f of ['SKILL.md', 'steps.md', 'example/job.md']) assert.doesNotMatch(read(f), /pull request|\bbranch|\bcommit\b|terminal|npm|node\.js/i, f);
});
