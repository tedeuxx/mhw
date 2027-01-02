// The README's `## CI` section against the files it lists (#929): the workflow files, and the required checks of each
// delivery branch in global/github-repo-settings.json. It reads names only: it does not prove that a description is
// true, nor that GitHub's rulesets match the file.
// A workflow is a `*.yml` name in the first cell of a table row. A check is a backticked name, outside parentheses, in
// a bullet whose bold lead names its branches. The check runs on the tree, and must find each fault planted in a
// document of the test's own, so that a rewording of the README breaks no planted fault.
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

test('the CI section of the README names every workflow file and the required checks of each branch', () => {
  assert.deepEqual(findings(read('README.md'), sources()), []);
});

// Two rows, one without a link; a bullet of both branches, wrapped and with a name in parentheses; a bullet of one
// branch; and a section after it, which is not read.
const DOC = `# A project

## CI

| Workflow | Starts on |
| --- | --- |
| [\`one.yml\`](.github/workflows/one.yml) | a pull request |
| \`two.yaml\` | a merge |

- **Both \`rc/next\` and \`main\`:** a pull request, and \`build\`, \`scan\` (what \`docs/\` holds is left out)
  and \`review/route\`.
- **\`rc/next\` only:** \`review/issue\`.

## Next

| \`three.yml\` | not a workflow of the CI section |
- **\`main\`:** \`elsewhere\`.
`;
/** @type {Lists} */
const LISTS = {
  workflows: ['one.yml', 'two.yaml'],
  checks: { 'rc/next': ['build', 'scan', 'review/route', 'review/issue'], main: ['build', 'scan', 'review/route'] },
};

test('each planted fault is found', () => {
  assert.deepEqual(findings(DOC, LISTS), []);
  const says = (/** @type {string} */ doc, /** @type {Lists} */ lists, /** @type {string} */ text, /** @type {string} */ what) => {
    assert.ok(findings(doc, lists).some((f) => f.includes(text)), what + ': no finding says "' + text + '" in ' + JSON.stringify(findings(doc, lists)));
  };
  const at = 'README.md, "## CI"';
  says(DOC, { ...LISTS, workflows: [...LISTS.workflows, 'no-such.yml'] }, 'workflows: not in ' + at + ': no-such.yml', 'a workflow added');
  says(DOC, { ...LISTS, workflows: ['two.yaml'] }, 'workflows: in ' + at + ', not in the files: one.yml', 'a workflow removed');
  says(DOC, { ...LISTS, workflows: ['uno.yml', 'two.yaml'] }, 'workflows: not in ' + at + ': uno.yml', 'a workflow renamed');
  says(DOC, { ...LISTS, workflows: [] }, 'workflows: the files give an empty list', 'no workflow file');
  for (const [branch, checks] of Object.entries(LISTS.checks)) {
    const of = (/** @type {string[]} */ names) => ({ ...LISTS, checks: { ...LISTS.checks, [branch]: names } });
    const label = 'required checks of ' + branch + ': ';
    says(DOC, of([...checks, 'no-such']), label + 'not in ' + at + ': no-such', branch + ': a check added');
    says(DOC, of(checks.slice(1)), label + 'in ' + at + ', not in the files: build', branch + ': a check removed');
    says(DOC, of(['renamed', ...checks.slice(1)]), label + 'not in ' + at + ': renamed', branch + ': a check renamed');
    says(DOC, of([]), label + 'the files give an empty list', branch + ': no check');
  }
  says(DOC, { ...LISTS, checks: {} }, 'the files give no branch', 'no ruleset');
  /** @param {string} what @param {RegExp} from @param {string} to @param {string} text */
  const planted = (what, from, to, text) => {
    const doc = DOC.replace(from, to);
    assert.ok(doc !== DOC, what + ': the fault was not planted');
    says(doc, LISTS, text, what);
  };
  planted('no section', /^## CI$/m, '## Continuous integration', 'there is no "## CI" section');
  planted('a row gone', /^\| `two\.yaml`.*\n/m, '', 'workflows: not in ' + at + ': two.yaml');
  planted('a row twice', /^\| `two\.yaml`.*$/m, '$&\n$&', 'workflows: listed twice: two.yaml');
  planted('no table', /(?:^\|.*\n)+(?=\n- )/m, '', 'workflows: ' + at + ' gives an empty list');
  planted('no bullet of both branches', /^- \*\*Both `rc\/next` and `main`:\*\*/m, '- **Both:**', 'required checks of main: ' + at + ' gives an empty list');
  planted('a check gone', /`scan` /, '', 'required checks of main: not in ' + at + ': scan');
});
