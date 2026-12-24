// The method's agent briefs, skills and commands name tadeumendonca-skills as the method's plugin-form
// mirror (Issue #579, ADR-0061). mhw's method/ is the source; tadeumendonca-skills is a Claude Code plugin
// that mirrors it. This suite fails when a file in method/agents/, method/skills/ or method/commands/
// carries the old "text moved from the plugin" notice, describes the mirror or its rules and hooks as
// retired, archived or deprecated, or keeps the evidence command that no longer runs. Each
// pattern is calibrated against a known-present hit, so a dead pattern fails instead of passing quietly.
// It checks wording, not truth: it cannot tell whether the mirror really carries what mhw maintains.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { SOURCE, read, methodFiles } from '../helpers/method-home.js';

const under = (/** @type {string} */ dir) => methodFiles('.md', path.join(SOURCE, dir)).map((rel) => path.join(SOURCE, dir, ...rel.split('/')));
const AGENTS = under('agents');
// The owner extended #579 to the skills and commands on PR #601 ("Estender o #601", 2026-11-23).
const OTHERS = under('skills');

/** A brief as one line: blockquote markers dropped, whitespace collapsed, so a rewrap cannot hide a phrase. */
const flat = (/** @type {string} */ text) => text.split('\n').map((l) => l.replace(/^>\s?/, '')).join(' ').replace(/\s+/g, ' ');
/** A flat brief with the dots of file names masked (`mcp-guard.sh` -> `mcp-guard_sh`), because the patterns' `[^.]`
 *  windows stop at a sentence's dot and must not stop at a file name's (#601, lens round 2). */
const masked = (/** @type {string} */ text) => flat(text).replace(/\S+?\.(?:sh|py|md|json)\b/g, (m) => m.replace(/\./g, '_'));

const NAME = String.raw`\x60?(?:tedeuxx\/)?tadeumendonca-skills\x60?`;
const RETIRED = String.raw`(?:retired|archived|deprecated|decommissioned|defunct|dead|no longer maintained)`;
/** @type {[string, RegExp, string][]} label, pattern, a known-present hit that must match */
const FORBIDDEN = [
  ['the old notice', /text moved from the `tadeumendonca-skills` plugin/i,
    'This text moved from the `tadeumendonca-skills` plugin. Where it names'],
  ['the retired plugin', new RegExp(String.raw`\b` + RETIRED + String.raw` plugin\b`, 'i'),
    "hooks named below are the retired plugin's, not controls you have"],
  ['the deprecated plugin', new RegExp(String.raw`\b` + RETIRED + String.raw` plugin\b`, 'i'),
    "that README lived only in the deprecated plugin's own store"],
  ['the retired hook or guard', new RegExp(String.raw`\b` + RETIRED + String.raw` (?:hook|guard)s?\b`, 'i'),
    'was the form the retired hook could not check.'],
  // Scripts only: a retired persona brief (`security.md`, absorbed 2026-08-04) is a true retirement.
  ['retired, then a script name', new RegExp(String.raw`\b` + RETIRED + String.raw`\s+\x60?[\w/-]+_(?:sh|py)\b`, 'i'),
    "in the plugin, part of the discipline was enforced — its retired `permission-guard.sh` denied"],
  ["the plugin's file, then is retired", new RegExp(String.raw`\bplugin(?:'s)?\b[^.]{0,60}\b(?:is|are|was|were) ` + RETIRED + String.raw`\b`, 'i'),
    "The plugin's `mcp-guard.sh` that held this is retired."],
  ["the plugin's hooks retired", /\bplugin's hooks (?:were |are |have )?retired\b/i,
    "Since the plugin's hooks retired (#61), product-lead holds"],
  ['the mirror named, then retired', new RegExp(NAME + String.raw`[^.]{0,60}\b` + RETIRED + String.raw`\b`, 'i'),
    'The `tadeumendonca-skills` repository is retired'],
  ['retired, then the mirror named', new RegExp(String.raw`\b` + RETIRED + String.raw`\b[^.]{0,30}` + NAME, 'i'),
    'the retired tadeumendonca-skills plugin'],
  // The plugin's rules and hooks did not retire: they do not run in this method, and the mirror still
  // runs them (permission-guard.sh carries rule 5e at cd25a4df). These catch the sentences that said so.
  ["the plugin's retired rule or guard", /\bplugin(?:'s)? (?:retired|dead|defunct)\b/i,
    "a real downgrade from the plugin's retired rule 5e, stated plainly"],
  ["the plugin's rule, then retired", /\bplugin(?:'s)? (?:rule|guard|hook)s?\b[^.]{0,20}\b(?:retired|dead|defunct)\b/i,
    "(an instruction since the plugin's rule 5e retired), so its findings"],
  ['retired with the plugin', /\b(?:retired|dead|defunct)\b[^.]{0,20}\bplugin\b/i,
    "That hook is retired with the plugin's hooks (requirements document"],
  ['the plugin, then retired, nearby', new RegExp(String.raw`\bplugin\b[^.]{0,25}\b` + RETIRED + String.raw`\b`, 'i'),
    'the plugin, which is now archived'],
  // #61 is the Issue that took the plugin's hooks out of this method; they did not retire there.
  ['retired (#61)', /\b(?:is|are|was|were) retired \(#61\)/i,
    "never prevention. It is retired (#61); the check is now"],
  ['retired since #61', /\bretired since #61\b/i,
    'a hook that could refuse a prompt (retired since #61), which under a'],
  ['the evidence command that no longer runs', /gh issue view 393 --repo tedeuxx\/tadeumendonca-skills/,
    'Read that report with `gh issue view 393 --repo tedeuxx/tadeumendonca-skills --json body --jq .body`.'],
];

describe('the plugin mirror notice in the method files (#579)', () => {
  test('every forbidden pattern catches its known-present hit', () => {
    for (const [label, re, hit] of FORBIDDEN) assert.match(masked(hit), re, label);
  });
  test('the agent briefs are found', () => {
    // Six since #577: content-writer and content-reviewer left for project level.
    assert.ok(AGENTS.length >= 6, String(AGENTS.length));
    assert.ok(OTHERS.length >= 13, String(OTHERS.length));
  });
  test('no method file carries the old notice or calls the mirror retired', () => {
    const found = [];
    for (const f of [...AGENTS, ...OTHERS]) {
      const text = masked(read(f));
      for (const [label, re] of FORBIDDEN) {
        const m = text.match(re);
        if (m) found.push(path.relative(SOURCE, f) + ': ' + label + ': ' + m[0]);
      }
    }
    assert.deepEqual(found, []);
  });
  test('every file that names plugin hooks says mhw is the source and the plugin its mirror', () => {
    const missing = [];
    const noticed = { agents: 0, others: 0 };
    for (const [kind, files] of /** @type {const} */ ([['agents', AGENTS], ['others', OTHERS]])) {
      for (const f of files) {
        const text = flat(read(f));
        if (!/hooks named below/i.test(text)) continue;
        noticed[kind] += 1;
        const rel = path.relative(SOURCE, f);
        if (!/hooks named below are the plugin mirror's, not controls you have/i.test(text)) missing.push(rel + ': heading');
        if (!text.includes('The source of this text is the `method/` directory of `tedeuxx/mhw`; `tedeuxx/tadeumendonca-skills` is its plugin-form mirror')) missing.push(rel + ': source line');
      }
    }
    assert.deepEqual(missing, []);
    // Seven briefs carried the notice on 2026-11-23 (tech-lead never did), and thirteen skills and
    // commands; #577 moved two of each (content-writer, content-reviewer, content-publishing, funnel-review)
    // to project level, so five and eleven. #757: definition-of-done names no plugin hook any more, and nor does github, so nine, and nor do scrum-master and
    // quality-assurance, so three.
    // The other skills stopped naming plugin hooks (#757): autonomy, sprint-review and workflow are left, so three.
    // Fewer means one lost it.
    assert.ok(noticed.agents >= 3, String(noticed.agents));
    assert.ok(noticed.others >= 3, String(noticed.others));
  });
});
