// #700 and #751: mhw reads, validates and writes no file a project declares, and no text it ships still offers an
// option that left the command line. Two sweeps over the tracked tree, each calibrated on a known hit.
// Text sweeps: they say what the source contains, not what a program does. The refusals are test/cli-surface.test.js's
// and test/action/gates.test.js's.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { removedOption, METHOD_OPTION } from '../src/lib/removed-options.js';
import { which } from './helpers/home.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** The five structures a project used to declare to mhw, by the words that only they use. */
const STRUCTURES = /project-policy|documentation-baseline|docs-baseline|\.workstation-version|version key|merge-authority:begin|declarationBlocks|checkDeclaration|\.mhw\/method/i;

/** Where one may still be named, and why. Each is a refusal or a removal, and reads nothing. */
const ALLOWED = new Map([
  ['src/action/gates.js', 'refuses a removed gate by name'],
  ['actions/delivery-gates/action.yml', 'says which gates were removed'],
  ['src/cli.js', 'says which commands left the CLI'],
]);

/**
 * Text another change rewrites in the same release: it still names a structure or a removed option. A file leaves this
 * list when that change lands; nothing else may join it.
 */
const PENDING = new Set(['global/AGENTS.md', 'overlay/desktop-instructions.md', 'method/README.md', 'method/agents/developer.md', 'method/agents/harness-engineer.md',
  'method/agents/product-lead.md', 'method/agents/tech-lead.md', 'method/skills/definition-of-done/SKILL.md', 'method/skills/documentation-standard/SKILL.md',
  'method/skills/engineering-standards/SKILL.md', 'method/skills/github/SKILL.md', 'method/skills/new-issue/SKILL.md', 'method/skills/quality-gate/SKILL.md',
  'method/skills/repository-onboarding/SKILL.md', 'method/skills/repository-settings/SKILL.md', 'method/skills/sprint-planning/SKILL.md',
  'method/skills/sprint-retrospective/SKILL.md', 'method/skills/sprint-review/SKILL.md', 'method/skills/workflow/SKILL.md']);

/** @param {string[]} where */
function tracked(...where) {
  const git = which('git');
  assert.ok(git, 'needs git');
  const p = spawnSync(git, ['-C', ROOT, 'ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', ...where], { encoding: 'utf8' });
  assert.equal(p.status, 0, p.stderr);
  return p.stdout.split('\0').filter((f) => f && fs.existsSync(path.join(ROOT, f)) && fs.statSync(path.join(ROOT, f)).isFile());
}
const read = (/** @type {string} */ f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

test('no structure a project declared is read, validated or written by what mhw ships', () => {
  const files = tracked('src', 'global', 'actions', 'method', 'overlay', 'bin', '.github', 'package.json');
  assert.ok(files.length > 100, 'the sweep read ' + files.length + ' files');
  const named = files.filter((f) => STRUCTURES.test(read(f)));
  assert.deepEqual(named.filter((f) => !ALLOWED.has(f) && !PENDING.has(f)), []);
  for (const f of ALLOWED.keys()) assert.ok(named.includes(f), f + ' names none any more: take it off the list');
  // Calibration: each word the pattern is made of is one it finds.
  for (const w of ['project-policy.json', 'docs/documentation-baseline.json', 'gate: docs-baseline', '.workstation-version', '<!-- merge-authority:begin -->', '.mhw/method/agents']) {
    assert.match(w, STRUCTURES);
  }
  for (const gone of ['src/commands/project-policy.js', 'src/commands/docs-baseline.js', 'src/commands/delivery-gate.js', 'src/lib/readers/version-key.js', 'global/project-policy',
    'docs/documentation-baseline.json', '.workstation-version', '.github/workflows/docs-baseline.yml', 'src/mcp/analytics-read.js']) {
    assert.ok(!fs.existsSync(path.join(ROOT, gone)), gone + ' is back');
  }
});

/**
 * The removed options, and the one that does nothing, a text tells its reader to use: in each `mhw <command> ...`, up to the end of the code span or
 * line. Struck text and a comment's own history ("was `mhw status --mcp-connect` until v11") are not instructions.
 * @param {string} text
 */
export function offered(text) {
  /** @type {string[]} */
  const out = [];
  const live = text.replace(/~~[\s\S]*?~~/g, '').replace(/\bwas `[^`]*`|`[^`]*` until\b/g, '');
  for (const m of live.matchAll(/\bmhw(?:@\S+|#\S+)? (install|update|uninstall|status|check)(?![\w-])([^`|\n]*)/g)) {
    for (const [o] of m[2].matchAll(/(?<![\w-])--[a-z][a-z-]*/g)) if (removedOption(m[1], o) || (m[1] === 'install' && o === METHOD_OPTION)) out.push(m[1] + ' ' + o);
  }
  return out;
}

test('no live text offers an option that left the command line (#751)', () => {
  assert.deepEqual(offered('run `mhw install --yes --method`, `./mhw check --prerequisites` and `mhw status --project=.`'), ['install --method', 'check --prerequisites', 'status --project']);
  assert.deepEqual(offered("npx -y 'github:tedeuxx/mhw#semver:>=11.0.0' install --yes --method\n"), ['install --method'], 'the npx line');
  assert.deepEqual(offered('~~`mhw install --method`~~ `mhw install --yes`; `mhw check --verify`; `mhw install-user --overlay=none`; `mhw mcp render --project`'), []);
  // Decision records, requirement documents and dated records say what was decided when, so they are not read.
  const files = tracked('src', 'global', 'method', 'overlay', 'workspace', '.github', 'README.md', 'AGENTS.md', 'docs/runbooks', 'docs/new-workstation.md', 'docs/prerequisites.md');
  const bad = files.filter((f) => !PENDING.has(f)).flatMap((f) => offered(read(f)).map((o) => f + ': ' + o));
  assert.deepEqual(bad, []);
});
