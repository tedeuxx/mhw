// The README's `## CI` section against the files it lists (#929): the workflow files, and the required checks of each
// delivery branch in global/github-repo-settings.json. It reads names only: it does not prove that a description is
// true, nor that GitHub's rulesets match the file.
// A workflow is a `*.yml` name in the first cell of a table row. A check is a backticked name, outside parentheses, in
// a bullet whose bold lead names its branches. The check runs on the tree and must then find each fault planted in it.
import '../helpers/isolate.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compare } from '../helpers/lists.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (/** @type {string} */ f) => fs.readFileSync(path.join(ROOT, f), 'utf8').replaceAll('\r\n', '\n');

/** @typedef {{ workflows: string[], checks: Record<string, string[]> }} Lists */

/** The names the files hold. @returns {Lists} */
function sources() {
  /** @type {{ conditions: { ref_name: { include: string[] } }, rules: { type: string, parameters: { required_status_checks: { context: string }[] } }[] }[]} */
  const rulesets = JSON.parse(read('global/github-repo-settings.json')).rulesets;
  /** @type {Record<string, string[]>} */
  const checks = {};
  for (const r of rulesets) {
    const required = r.rules.filter((x) => x.type === 'required_status_checks').flatMap((x) => x.parameters.required_status_checks.map((c) => c.context));
    for (const ref of r.conditions.ref_name.include) (checks[ref.replace('refs/heads/', '')] ??= []).push(...required);
  }
  return { workflows: fs.readdirSync(path.join(ROOT, '.github/workflows')).filter((f) => /\.ya?ml$/.test(f)), checks };
}

/** What is wrong with the CI section of a README. @param {string} readme @param {Lists} real */
function findings(readme, real) {
  const section = /^## CI\n([^]*?)(?=^## |(?![^]))/m.exec(readme)?.[1];
  if (section === undefined) return ['README.md: there is no "## CI" section'];
  const where = 'README.md, "## CI"';
  const workflows = section.split('\n').filter((l) => l.startsWith('|'))
    .flatMap((l) => [...new Set(l.split('|')[1].match(/[\w.-]+\.ya?ml\b/g) ?? [])]);
  const out = compare('workflows', workflows, real.workflows, where);
  // A bullet with its indented lines: the branches of its bold lead, then the checks after it.
  const bullets = [...section.matchAll(/^- \*\*([^*\n]+)\*\*(.*(?:\n {2}.*)*)/gm)];
  const branches = Object.keys(real.checks);
  if (!branches.length) out.push('required checks: the files give no branch');
  for (const branch of branches) {
    const listed = bullets.filter((b) => b[1].includes('`' + branch + '`'))
      .flatMap((b) => [...b[2].replace(/\([^()]*\)/g, '').matchAll(/`([^`]+)`/g)].map((m) => m[1]));
    out.push(...compare('required checks of ' + branch, listed, real.checks[branch], where));
  }
  return out;
}

const README = read('README.md');

test('the CI section of the README names every workflow file and the required checks of each branch', () => {
  assert.deepEqual(findings(README, sources()), []);
});

test('each planted fault is found', () => {
  const real = sources();
  const says = (/** @type {string} */ readme, /** @type {Lists} */ lists, /** @type {string} */ text, /** @type {string} */ what) => {
    assert.ok(findings(readme, lists).some((f) => f.includes(text)), what + ': no finding says "' + text + '" in ' + JSON.stringify(findings(readme, lists)));
  };
  const [first, ...rest] = real.workflows;
  says(README, { ...real, workflows: [...real.workflows, 'no-such.yml'] }, 'workflows: not in README.md, "## CI": no-such.yml', 'a workflow added');
  says(README, { ...real, workflows: rest }, 'not in the files: ' + first, 'a workflow removed');
  says(README, { ...real, workflows: ['renamed-' + first, ...rest] }, ': renamed-' + first, 'a workflow renamed');
  says(README, { ...real, workflows: [] }, 'workflows: the files give an empty list', 'no workflow file');
  for (const [branch, checks] of Object.entries(real.checks)) {
    const of = (/** @type {string[]} */ names) => ({ ...real, checks: { ...real.checks, [branch]: names } });
    const label = 'required checks of ' + branch + ': ';
    says(README, of([...checks, 'no-such']), label + 'not in README.md, "## CI": no-such', branch + ': a check added');
    says(README, of(checks.slice(1)), label + 'in README.md, "## CI", not in the files: ' + checks[0], branch + ': a check removed');
    says(README, of(['renamed', ...checks.slice(1)]), label + 'not in README.md, "## CI": renamed', branch + ': a check renamed');
    says(README, of([]), label + 'the files give an empty list', branch + ': no check');
  }
  says(README, { ...real, checks: {} }, 'the files give no branch', 'no ruleset');
  /** @param {string} what @param {RegExp} from @param {string} to @param {string} text */
  const planted = (what, from, to, text) => {
    const doc = README.replace(from, to);
    assert.notEqual(doc, README, what + ': the fault was not planted');
    says(doc, real, text, what);
  };
  const row = /^\| \[`tests\.yml`\].*$/m;
  planted('no section', /^## CI$/m, '## Continuous integration', 'there is no "## CI" section');
  planted('a row gone', row, '', 'not in README.md, "## CI": tests.yml');
  planted('a row twice', row, '$&\n$&', 'listed twice: tests.yml');
  planted('no table', /^## CI\n[^]*?(?=^## )/m, (/** @type {string} */ (/^## CI\n[^]*?(?=^## )/m.exec(README)?.[0])).replace(/^\|.*\n/gm, ''), 'workflows: README.md, "## CI" gives an empty list');
  planted('no bullet of both branches', /^- \*\*Both `rc\/next` and `main`:\*\*/m, '- **Both branches:**', 'required checks of main: README.md, "## CI" gives an empty list');
  planted('a check gone', /`scan`, /, '', 'required checks of main: not in README.md, "## CI": scan');
});
