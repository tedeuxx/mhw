// The merge-authority contract (#195), moved from global/merge_authority_test.py with the check (#494, S23
// of #470): the contract has one home, the github skill, and no other method file restates it (#757); and
// `mhw check --project=DIR` against a project brief. Throwaway HOMEs and project directories only; nothing outside TMPDIR is written.
//
// Every negative case mutates the SUBJECT (a method file's text, a project brief, an installed copy),
// asserts red, restores it and asserts green. These are checks over strings and one bounded block: they
// cannot observe a gate follow the contract, and a paraphrase outside the parsed surface stays a false
// negative (asserted below, so the limit is visible).
import { test, describe, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as ma from '../../src/lib/merge-authority.js';
import { splitFrontMatter } from '../../src/render/method.js';
import { MERGE_LITERALS, RETIRED_LITERALS } from '../../.github/scripts/review-status.js';
import { throwawayHome } from '../helpers/home.js';
import { BLOCK, CORRECTED_SECTION, HISTORY, LEGACY_SECTION, RC_BRIEF, brief } from './briefs.js';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SKILL = path.join(REPO, 'method', 'skills', ma.SKILL, 'SKILL.md');
/** A file as Python's read_text read it: universal newlines (a Windows checkout has CRLF). @param {string} p */
const readText = (p) => fs.readFileSync(p, 'utf8').replaceAll('\r\n', '\n');
/** @param {string} rel */
const read = (rel) => readText(path.join(REPO, rel));
const CONTRACT = ma.parseContract(readText(SKILL), 'source');
const TRUNK = CONTRACT.models['trunk-single-env'];
/** Every .md under a directory, recursively. @param {string} dir @returns {string[]} */
function markdown(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return markdown(p);
    return e.name.endsWith('.md') ? [p] : [];
  });
}
/** The source files the acceptance greps read: every method/*.md and workspace/README.md. */
const SOURCES = [...markdown(path.join(REPO, 'method')), path.join(REPO, 'workspace', 'README.md')];

/**
 * A method source's front matter, read by the renderer's own parser (src/render/method.js, Node since
 * #489), as the rendered agent metadata is.
 * @param {string} text
 * @returns {Record<string, string | string[]>}
 */
const frontMatter = (text) => Object.fromEntries(splitFrontMatter(text, 'qa').fields);

const HOME = 'method/skills/' + ma.SKILL + '/SKILL.md';
/** Every method source but the contract's home, and the workspace route, by path. */
const OTHERS = SOURCES.map((p) => path.relative(REPO, p).split(path.sep).join('/')).filter((rel) => rel !== HOME);

/** What names one hold, for a paragraph that lists them. */
const HOLD_WORDS = [/expan(?:sion|ds?) of (?:the gate's|your|its) own authority/i, /\bharness diff\b[^.]*\bmarker\b/i,
  /\b(?:anything|any change|a diff) in iac\//i, /\blens ESCALATE\b|\bESCALATE from a lens\b|\bBLOCKING truth finding\b/];
/** Another actor than the gate executing a merge. "the owner merges it himself" is the contract's own wording. */
const OTHER_EXECUTOR = /\bthe owner merges\b(?! it himself)|the owner only on the four surviving holds|gate still never merges them|promotion is the owner's|only the owner merges it|\b(?:the main session|the orchestrator|developer|tech-lead|product-lead|scrum-master|harness-engineer) (?:merges|executes the merge)\b/gi;

/**
 * How a file restates the contract, in its live prose: a contract block, a generated copy, a list of the
 * holds, another count of them, another executor, a class mapped to a verdict, a verdict the contract does
 * not have, or a known legacy phrase. A check over strings: a paraphrase in other words is not caught.
 * @param {string} text @returns {string[]}
 */
function restatements(text) {
  /** @type {string[]} */
  const found = [];
  if (/^\s*(?:`{3,}|~{3,})merge-authority-contract/m.test(text)) found.push('a contract block');
  if (text.includes(ma.PROJECTION_BEGIN)) found.push('a generated copy');
  const live = ma.liveProse(text);
  for (const block of live.split(/\n\s*\n/)) {
    const flat = ma.flatten(block);
    if (HOLD_WORDS.filter((w) => w.test(flat)).length > 1) found.push('a list of the holds: ' + flat.slice(0, 60));
  }
  const flat = ma.flatten(live);
  for (const m of flat.matchAll(/\b(two|three|five|six|seven) (?:surviving )?holds\b|\b(?:a|the) (?:fifth|sixth) hold\b/gi)) found.push('another count of the holds: ' + m[0]);
  for (const m of flat.matchAll(OTHER_EXECUTOR)) found.push('another executor: ' + m[0]);
  for (const m of flat.matchAll(/\b(?:safe|boundary)(?: class)? ?(?:->|→|merges under|returns|is) ?(APPROVE-[A-Z-]+|REQUEST-CHANGES)/gi)) found.push('a class mapped to a verdict: ' + m[0]);
  for (const m of flat.matchAll(/\bAPPROVE-[A-Z]+(?:-[A-Z]+)*/g)) {
    if (!CONTRACT.verdicts.includes(m[0])) found.push('a verdict the contract does not have: ' + m[0]);
  }
  found.push(...ma.legacyFindings(text));
  return found;
}

/** Rules that moved to the contract's home, each by words that carry it. */
const MOVED = [
  'the in-pattern implementation of an already-approved spec or ADR',
  "a pull request that creates or changes an ADR's decision",
  'Significance beats in-pattern: a change that crosses a significance boundary is boundary class even when it looks routine.',
  'When it is unclear whether a hold applies, it applies.',
  'merging it would mean the gate ratified its own mandate',
  'Detect it with the script, never by eye.',
  'Only the newest lens marker counts.',
  'holding the merge is what lets a human read it',
  'An ESCALATE holds the merge whatever its findings are marked',
  'The gate merges only when the newest trusted `quality-assurance` verdict on the pull request approves the current head.',
  'reads that verdict on the pull request, whole, before it merges',
  'never takes it from its dispatch',
  'Attempt the authorised merge once per head',
  'Once per head, never in a retry loop.',
  'Do not route around the refusal',
  'Never for a refusal by the workstation deny floor.',
  'One act, not a list.',
  'Post it before the merge',
  'The order is verdict, then Issue comment, then merge.',
  'A reference in the middle of a line is missed.',
  'write the line although the forge closes nothing',
  'A negated keyword still links.',
];

describe('the contract has one home (#757)', () => {
  test('one contract block, in the github skill, and no other file restates it', () => {
    assert.equal(read(HOME).split('```merge-authority-contract\n').length, 2);
    assert.ok(!read(HOME).includes(ma.PROJECTION_BEGIN));
    assert.ok(OTHERS.length > 25);
    for (const rel of OTHERS) assert.deepEqual(restatements(read(rel)), [], rel);
  });

  test('each way of restating it is found, in every file, and history is not', () => {
    const plants = [
      ['```merge-authority-contract\n{}\n```', 'a contract block'],
      [ma.projection(CONTRACT), 'a generated copy'],
      ["1. **An expansion of the gate's own authority.**\n2. **A harness diff with no `harness-engineer` marker.**", 'a list of the holds'],
      ['The gate stops on anything in `iac/` and on an explicit lens `ESCALATE`.', 'a list of the holds'],
      ['It merges unless one of the three holds applies.', 'another count of the holds'],
      ['The release candidate is the fifth hold.', 'another count of the holds'],
      ['On a hold the owner merges.', 'another executor'],
      ['When the checks are green, the orchestrator merges.', 'another executor'],
      ['A boundary class -> `APPROVE-PENDING-HUMAN`.', 'a class mapped to a verdict'],
      ['Boundary class merges under `APPROVE-AND-MERGE-BOUNDARY`.', 'a verdict the contract does not have'],
      ['Post `APPROVE-WITH-NOTES`.', 'a verdict the contract does not have'],
      ['The gate escalates the boundary class to the owner.', 'boundary class'],
    ];
    for (const rel of OTHERS) {
      const original = read(rel);
      // Above its first section and at its end: a fence or a strike in between must not hide a plant.
      const at = original.search(/^## /m);
      for (const [plant, what] of plants) {
        for (const planted of [original + '\n\n' + plant + '\n', ...(at < 0 ? [] : [original.slice(0, at) + plant + '\n\n' + original.slice(at)])]) {
          assert.ok(restatements(planted).some((f) => f.includes(what)), rel + ': ' + plant.slice(0, 50));
        }
      }
    }
    assert.deepEqual(restatements('~~On a hold the owner merges.~~\n\n> On a hold the owner merges.\n'), []);
  });

  test('each moved rule is in the home, once, and in no other file', () => {
    const home = ma.flatten(ma.liveProse(read(HOME)));
    const rest = OTHERS.map((rel) => /** @type {const} */ ([rel, ma.flatten(read(rel))]));
    for (const rule of MOVED) {
      const words = ma.flatten(rule);
      assert.equal(home.split(words).length - 1, 1, rule);
      for (const [rel, text] of rest) assert.ok(!text.includes(words), rel + ': ' + rule);
    }
  });

  test('every file that needs the rules names the skill and a section it has', () => {
    const headings = new Set([...read(HOME).matchAll(/^#{2,6} (.+)$/gm)].map((m) => ma.flatten(m[1])));
    // *Merge authority* is the short name of its section, used by every pointer.
    assert.ok([...headings].some((h) => h.startsWith('Merge authority')));
    const pointers = { 'method/agents/quality-assurance.md': 'Merge authority', 'method/skills/workflow/SKILL.md': 'Merge authority',
      'method/skills/definition-of-done/SKILL.md': 'Merge authority', 'method/skills/autonomy/SKILL.md': 'Merge authority',
      'method/skills/quality-gate/SKILL.md': 'Merge authority', 'method/skills/terraform/SKILL.md': 'Merge authority',
      'method/skills/new-issue/SKILL.md': 'The two classes', 'method/agents/harness-engineer.md': 'What each hold covers' };
    for (const [rel, title] of Object.entries(pointers)) {
      const flat = read(rel).split(/\s+/).join(' ');
      assert.ok(new RegExp('`/?github`, \\*' + title + '\\*').test(flat), rel + ': ' + title);
      assert.ok([...headings].some((h) => h === title || h.startsWith(title + ' ')), title);
    }
  });

  test('whoever reads a pointer has the skill, or is told to load it and can', () => {
    const load = { 'method/skills/workflow/SKILL.md': '**Load each part before you need it:** `escalation` before you raise or put anything to the owner; `github-milestones` to find, read or write a sprint; `github` before you merge, classify a change, read a gate verdict, or tell the owner that a merge waits for him;',
      'method/skills/definition-of-done/SKILL.md': 'load that skill before you act on a merge.',
      'method/skills/autonomy/SKILL.md': 'Load `github` too before anything about a merge',
      'method/skills/new-issue/SKILL.md': 'load that skill to classify',
      'method/agents/quality-assurance.md': '**Before you review or merge, load `definition-of-done` for the criteria, `github`, *Merge authority*,' };
    for (const [rel, words] of Object.entries(load)) assert.ok(read(rel).split(/\s+/).join(' ').includes(words), rel);
    const agents = OTHERS.filter((rel) => rel.startsWith('method/agents/'));
    assert.ok(agents.length > 5);
    for (const rel of agents) {
      const fields = frontMatter(read(rel));
      assert.ok(fields.skills.includes(ma.SKILL) || String(fields.tools).split(', ').includes('Skill'), rel);
    }
  });

  test('a refusal by the forge is never an executor-blocked merge', () => {
    const flat = read('method/skills/github/SKILL.md').split(/\s+/).join(' ');
    assert.ok(flat.includes('**A merge that the harness refuses to dispatch**, before it reaches the forge:'));
    assert.ok(flat.includes('**A refusal by the forge is another case, and never `APPROVE-EXECUTOR-BLOCKED`**'));
  });

  test("the gate's brief keeps the limit of its mandate, and no more", () => {
    const text = read('method/agents/quality-assurance.md');
    const start = text.indexOf('## Classify — who may merge\n');
    const part = text.slice(start, text.indexOf('\n## ', start + 5));
    const flat = part.split(/\s+/).join(' ');
    for (const words of ['**You merge what you clear**, the safe and the boundary class alike where the contract clears both, and only when the newest trusted `quality-assurance` verdict approves the current head. If another instance posted it, read it whole first.',
      '**The four holds stop you**, and so does a high-risk release candidate: you do not merge, and you send the decision through `escalation`, *The route*.',
      "**Only the owner's own act discharges a hold.**", '**You merge only when your dispatch gives you the turn.**']) assert.ok(flat.includes(words), words);
    assert.ok(flat.length < 1300, String(flat.length));
  });
});

describe('the contract', () => {
  test('the contract maps both models', () => {
    assert.deepEqual(Object.keys(CONTRACT.models).sort(), ['gitflow-multi-env', 'trunk-single-env']);
    assert.equal(TRUNK.executor, 'quality-assurance');
    assert.deepEqual(TRUNK.holds, ['gate-authority', 'harness-marker', 'iac', 'lens-escalate']);
    // #134 (contract v3): one clearance literal for both classes; the boundary literal is retired.
    assert.equal(TRUNK.boundary, 'APPROVE-AND-MERGE');
    assert.equal(TRUNK.safe, TRUNK.boundary);
    assert.deepEqual(CONTRACT['retired-verdicts'], ['APPROVE-AND-MERGE-BOUNDARY']);
    assert.ok(!CONTRACT.verdicts.includes('APPROVE-AND-MERGE-BOUNDARY'));
    const gitflow = CONTRACT.models['gitflow-multi-env'];
    // The trunk executor rule is not imported: in gitflow the boundary class is itself a hold.
    assert.equal(gitflow.boundary, 'APPROVE-PENDING-HUMAN');
    assert.ok(gitflow.holds.includes('boundary-class'));
    // #133 (contract v2): held merges, the promotion included, are executed by the gate on the owner's cited comment.
    assert.equal(gitflow['promotion-executor'], 'quality-assurance');
    assert.equal(gitflow['hold-executor'], 'quality-assurance');
    assert.equal(TRUNK['hold-executor'], 'quality-assurance');
    // The rc/next variant (github): a declared integration branch adds the release-candidate hold.
    assert.deepEqual(TRUNK['with-integration-branch'], { holds: ['release-candidate'], 'promotion-executor': 'quality-assurance' });
    assert.ok(ma.projection(CONTRACT).includes('release candidate'));
  });

  test('the gate is told to load the contract, can, and its description carries the mapping', () => {
    const fields = frontMatter(read('method/agents/quality-assurance.md'));
    assert.ok(String(fields.tools).split(', ').includes('Skill'));
    assert.ok(ma.flatten(read('method/agents/quality-assurance.md')).includes('If you cannot load one that you need, do not review or merge: return that.'));
    const desc = String(fields.description).toLowerCase();
    for (const key of ['safe', 'boundary', 'on-hold']) assert.ok(desc.includes(TRUNK[key].toLowerCase()), key);
    assert.ok(desc.includes('the ' + { 4: 'four', 5: 'five' }[/** @type {4 | 5} */ (TRUNK.holds.length)] + ' holds'));
  });

  test('the delivery route merges on exactly the trunk clearances', () => {
    assert.deepEqual([...MERGE_LITERALS], [...new Set([TRUNK.safe, TRUNK.boundary])]);
    assert.deepEqual([...RETIRED_LITERALS], CONTRACT['retired-verdicts']);
  });
});

describe('one clearance literal (#134)', () => {
  test('the contract is version 5 and carries the owner-check rule', () => {
    assert.equal(CONTRACT.version, 5);
    const rule = CONTRACT['owner-check'];
    for (const needle of ['`owner-check:` line directly under its `head:` line', '`none`', 'exactly one live act',
      'each Issue the pull request references', 'malformed']) assert.ok(rule.includes(needle), needle);
    const text = ma.projection(CONTRACT);
    assert.ok(text.includes('- Owner check: ' + rule + '.'));
    assert.ok(text.includes('- Retired verdicts, refused by every reader: `APPROVE-AND-MERGE-BOUNDARY`.'));
  });

  test('no method or workspace file names the retired literal in live prose', () => {
    for (const p of SOURCES) {
      const text = readText(p);
      if (!text.includes('APPROVE-AND-MERGE-BOUNDARY')) continue;
      const block = ma.projectionBlock(text);
      const rest = block ? text.replaceAll(block, '') : text;
      assert.doesNotMatch(ma.liveProse(rest), /(?<![A-Z-])APPROVE-AND-MERGE-BOUNDARY(?![A-Z-])/, path.relative(REPO, p));
    }
  });

  test('the gate template and rules carry the owner-check line', () => {
    const text = read(HOME);
    const skill = read('method/skills/quality-gate/SKILL.md');
    let template = skill.slice(skill.indexOf('<!-- gatekeeper-verdict: quality-assurance -->'));
    template = template.slice(0, template.indexOf('```'));
    const lines = template.split('\n');
    assert.ok(lines[2].startsWith('head: '), lines[2]);
    assert.ok(lines[3].startsWith('owner-check: none'), lines[3]);
    const flat = ma.flatten(text);
    for (const needle of ['every gate verdict carries an owner-check: line directly under its head: line', 'a value other than none is also posted, verbatim, on each Issue the pull request references',
      'A verdict without the line is malformed', 'Post it before the merge, whatever the literal, on each Issue that', 'One act, not a list.']) assert.ok(flat.includes(needle), needle.slice(0, 40));
    assert.ok(read('workspace/README.md').includes('APPROVE-AND-MERGE\n   head: <the full 40-character head SHA>\n   owner-check: none\n'));
  });

  test('every fenced verdict template carries owner-check on line 4', () => {
    let total = 0;
    for (const rel of ['method/skills/quality-gate/SKILL.md', 'workspace/README.md']) {
      const lines = read(rel).split('\n');
      /** @type {string | null} */
      let fence = null;
      let found = 0;
      for (const [i, line] of lines.entries()) {
        const m = /^\s*(`{3,}|~{3,})/.exec(line);
        if (m) {
          fence = fence ? null : m[1];
          continue;
        }
        if (fence && line.trim() === '<!-- gatekeeper-verdict: quality-assurance -->') {
          const four = lines.slice(i, i + 4).map((x) => x.trim());
          assert.ok(four[2].startsWith('head: ') && four[3].startsWith('owner-check:'), rel + ':' + (i + 1));
          found++;
        }
      }
      assert.ok(found, rel);
      total += found;
    }
    // The quality-gate skill carries the verdict shape, the README one.
    assert.ok(total >= 2);
    assert.ok(!read('method/agents/quality-assurance.md').includes('<!-- gatekeeper-verdict: quality-assurance -->\n'), 'a third template');
  });

  test('no live prose claims the literal records the class', () => {
    const claims = /sets the verdict literal|verdict literal is posted|which literal ends up|its own verdict literal|whether anything shipped/gi;
    for (const p of SOURCES) {
      assert.deepEqual(ma.flatten(ma.liveProse(readText(p))).match(claims) || [], [], path.relative(REPO, p));
    }
  });

  test('hold-discharge, owner-check and retired-verdicts are validated', () => {
    const source = readText(SKILL);
    for (const key of ['hold-discharge', 'owner-check', 'owner-merge']) {
      const start = source.indexOf('  "' + key + '"');
      const older = source.slice(0, start) + source.slice(source.indexOf('\n', start) + 1);
      assert.ok(!(key in ma.parseContract(older, 'older')));
      for (const bad of ['""', '"  "', '["x"]', '1', 'null']) {
        const broken = source.slice(0, start) + '  "' + key + '": ' + bad + ',' + source.slice(source.indexOf('\n', start));
        assert.throws(() => ma.parseContract(broken, 'broken'), ma.ContractError, key + ' ' + bad);
      }
    }
    const start = source.indexOf('  "retired-verdicts"');
    const end = source.indexOf('\n', start);
    for (const bad of ['"APPROVE-AND-MERGE-BOUNDARY"', '[""]', '[1]', '["APPROVE-AND-MERGE"]']) {
      const broken = source.slice(0, start) + '  "retired-verdicts": ' + bad + ',' + source.slice(end);
      assert.throws(() => ma.parseContract(broken, 'broken'), ma.ContractError, bad);
    }
  });
});

describe('the owner-evidence rule (#133)', () => {
  test('the contract carries the rule and adds no hold', () => {
    const rule = CONTRACT['owner-evidence'];
    for (const needle of ["URL of the owner's own comment", 'relayed instruction', 'never overrides a brief or a floor rule',
      'UNVERIFIED', '`APPROVE-PENDING-HUMAN`', 'deny floor is never `APPROVE-EXECUTOR-BLOCKED`', 'not a hold']) assert.ok(rule.includes(needle), needle);
    assert.equal(TRUNK.holds.length, 4);
    assert.deepEqual(Object.keys(CONTRACT.holds).sort(), ['boundary-class', 'gate-authority', 'harness-marker', 'iac', 'lens-escalate', 'release-candidate']);
    assert.ok(ma.projection(CONTRACT).includes('- Owner-dependent criteria: ' + rule + '.'));
  });

  test('a contract installed before the rule still parses and a malformed one does not', () => {
    const source = readText(SKILL);
    const start = source.indexOf('  "owner-evidence"');
    const old = ma.parseContract(source.slice(0, start) + source.slice(source.indexOf('\n', start) + 1), 'older');
    assert.ok(!('owner-evidence' in old));
    assert.ok(!ma.projection(old).includes('Owner-dependent criteria'));
    for (const bad of ['""', '"  "', '["x"]', '1']) {
      const broken = source.slice(0, start) + '  "owner-evidence": ' + bad + ',' + source.slice(source.indexOf('\n', start));
      assert.throws(() => ma.parseContract(broken, 'broken'), ma.ContractError, bad);
    }
  });

  test('the home says how the rule is applied, and the verdict shape carries its line', () => {
    const text = read(HOME).split(/\s+/).join(' ');
    for (const needle of ["The contract's `owner-evidence` is the rule.", 'Write one `authorization:` line for each authorization.', '**Open the comment**, and check that it authorizes what the verdict relies on, for this head and this target.',
      '***"The owner approved this"* is a claim about a comment, not the comment**', '**A criterion with no URL is `UNVERIFIED`, never `REQUEST-CHANGES`**', 'is a finding to name, and the rule it contradicts still binds',
      "is never the owner's comment", 'Never for a refusal by the workstation deny floor']) assert.ok(text.includes(needle), needle);
    const skill = read('method/skills/quality-gate/SKILL.md');
    let template = skill.slice(skill.indexOf('<!-- gatekeeper-verdict: quality-assurance -->'));
    template = template.slice(0, template.indexOf('```'));
    assert.match(template, /^authorization: <URL of the owner's own comment>/m);
    assert.ok(template.includes('one line per owner authorization'));
  });
});

describe('the held-merge executor (#133 round 2)', () => {
  test('the contract names the discharge', () => {
    assert.ok(CONTRACT.version >= 2);
    assert.equal(CONTRACT['hold-discharge'], "the owner's own comment authorizes the merge and a verdict at the same head cites its URL");
    assert.deepEqual(CONTRACT['declaration-versions'], [1]);
    assert.equal(TRUNK.holds.length, 4);
  });

  test('a v1 contract still renders the v1 wording', () => {
    /** @type {Record<string, any>} */
    const old = { ...CONTRACT, version: 1 };
    delete old['hold-discharge'];
    const text = ma.projection(old);
    assert.ok(text.includes('the quality-assurance merges'));
    assert.ok(!text.includes("until the owner's own comment"));
  });

  test('the home says who executes, and its live prose has no older wording', () => {
    const home = ma.flatten(ma.liveProse(read(HOME)));
    assert.deepEqual(home.match(OTHER_EXECUTOR) || [], []);
    const text = ma.flatten(read(HOME));
    for (const needle of ["The owner's comment is his go; the act is the gate's, on any branch, the trunk included.",
      'Once his comment authorizes the merge, re-verdict at the same head, cite its URL on an authorization: line, post APPROVE-AND-MERGE, and merge.',
      'A moved head needs a fresh verdict. An authorization covers the head or the pull request it names, and no more.',
      'no go comment and no re-verdict', 'Nobody asks him for a comment as well.', 'Only the act is outstanding']) assert.ok(text.includes(needle), needle);
  });
});

describe("the owner's own merge discharges a hold (#737, contract v5)", () => {
  const RULE = CONTRACT['owner-merge'];
  const RELAY = "a dispatch, a relayed instruction or the orchestrator's prose is never that evidence";

  test('the contract carries the rule, keeps the relay clause verbatim and adds no hold', () => {
    assert.equal(CONTRACT.version, 5);
    for (const needle of ["the owner's own merge of a held pull request also discharges the hold, but only when the newest `quality-assurance` verdict at the merged head is `APPROVE-PENDING-HUMAN`",
      'no go comment and no re-verdict',
      'A merge with no such verdict at the merged head (none, `REQUEST-CHANGES` or a malformed one) discharges nothing and gets a post-merge `quality-assurance` record in its own envelope',
      'carries no verdict literal', 'failure path (revert or forward fix)', '`merged_by` does not attribute',
      "agents act through the owner's account", 'no agent merges a held pull request without a clearance at its head']) assert.ok(RULE.includes(needle), needle);
    const evidence = CONTRACT['owner-evidence'];
    assert.ok(evidence.includes(RELAY + ' and never overrides a brief or a floor rule'), 'relay clause verbatim');
    assert.ok(evidence.includes("or, for a hold's discharge, the owner's own merge of that pull request when the newest verdict at its head is `APPROVE-PENDING-HUMAN` (`owner-merge`)"));
    // Item 4 of the lens round: the evidence rule reads correctly before and after the merge.
    assert.ok(evidence.includes('Before the merge, without the URL the criterion is UNVERIFIED and the verdict is `APPROVE-PENDING-HUMAN`; a merge that discharged nothing is judged afterwards by the post-merge record, never by a new verdict.'));
    assert.ok(!evidence.includes('Without the URL, or that merge'));
    assert.equal(CONTRACT['hold-discharge'], "the owner's own comment authorizes the merge and a verdict at the same head cites its URL");
    assert.equal(TRUNK.holds.length, 4);
    const text = ma.projection(CONTRACT);
    assert.ok(text.includes('- Owner merge: ' + RULE + '.'));
    assert.equal(text.split('; or the owner merges it himself while the newest verdict at that head is `APPROVE-PENDING-HUMAN`: (1)').length - 1, 2, 'both models');
    assert.ok(text.includes('discharged the same way, then `quality-assurance` merges, or the owner merges it himself.'));
  });

  test('only the APPROVE-PENDING-HUMAN literal discharges: pinned in owner-merge, owner-evidence and the projection (lens M1 on PR #738)', () => {
    const onHold = TRUNK['on-hold'];
    assert.equal(onHold, 'APPROVE-PENDING-HUMAN');
    assert.ok(RULE.includes('only when the newest `quality-assurance` verdict at the merged head is `' + onHold + '`'));
    assert.ok(CONTRACT['owner-evidence'].includes('when the newest verdict at its head is `' + onHold + '`'));
    for (const other of ['APPROVE-AND-MERGE', 'APPROVE-EXECUTOR-BLOCKED']) {
      assert.ok(!RULE.includes('verdict at the merged head is `' + other + '`'), other);
    }
    assert.ok(RULE.includes('(none, `REQUEST-CHANGES` or a malformed one) discharges nothing'));
    // The literal in the projection comes from each model's on-hold, not from a hard-coded string.
    /** @type {Record<string, any>} */
    const renamed = JSON.parse(JSON.stringify(CONTRACT));
    renamed.models['trunk-single-env']['on-hold'] = 'REQUEST-CHANGES';
    assert.ok(ma.projection(renamed).includes('while the newest verdict at that head is `REQUEST-CHANGES`: (1)'));
  });

  test('a v4 contract (no owner-merge) still renders the v4 wording', () => {
    /** @type {Record<string, any>} */
    const old = { ...CONTRACT, version: 4 };
    delete old['owner-merge'];
    const text = ma.projection(old);
    assert.ok(!text.includes('the owner merges it himself'));
    assert.ok(!text.includes('Owner merge:'));
    assert.ok(text.includes('then `quality-assurance` merges: (1)'));
    assert.ok(text.includes('The promotion is held the same way, then `quality-assurance` merges it.'));
  });

  test('post-merge carries the post-merge record template with its fields and no verdict literal', () => {
    const text = read('method/skills/post-merge/SKILL.md');
    assert.ok(!read(HOME).includes('\nmerge_commit_sha: '), 'one template');
    assert.equal(text.split('\n<!-- post-merge-record: quality-assurance -->\n').length, 2, 'one template');
    let record = text.slice(text.indexOf('\n<!-- post-merge-record: quality-assurance -->\n') + 1);
    record = record.slice(0, record.indexOf('```'));
    const lines = record.split('\n');
    for (const [i, key] of ['pr: ', 'merge_commit_sha: ', 'merged_at: ', 'merged_by: ', 'newest-verdict: ', 'merged-head: ', 'delivery-ci: ', 'finding: ', 'closes: '].entries()) {
      assert.ok(lines[i + 1].startsWith(key), key);
    }
    // Item 5 of the lens round: the template's own merged_by note says it does not attribute.
    assert.equal(lines[4], 'merged_by: <the merged_by login the forge reports — it does NOT attribute the merge>');
    assert.ok(lines[9].includes('only when finding is none'));
    for (const v of [...CONTRACT.verdicts, ...CONTRACT['retired-verdicts']]) assert.ok(!record.includes(v), v);
    assert.ok(!record.includes('gatekeeper-verdict'));
    const flat = ma.flatten(text);
    assert.ok(flat.includes('A finding is not a re-verdict'));
    assert.ok(ma.flatten(read(HOME)).includes('mergedby does not attribute, because agents act through'));
    // The notes of the verdict shape, which is in the quality-gate skill.
    const shape = ma.flatten(read('method/skills/quality-gate/SKILL.md'));
    for (const needle of ['on APPROVE-PENDING-HUMAN too: if the owner merges the held PR himself, the Issue close reads this line',
      'never for his own merge: his merge discharges the hold while your newest verdict at that head is APPROVE-PENDING-HUMAN']) assert.ok(shape.includes(needle), needle);
  });
});

describe('a project brief against the installed contract', () => {
  /** @type {import('../helpers/home.js').Home} */
  let h;
  /** @type {string} */
  let project;
  const skillText = readText(SKILL);
  const install = () => {
    for (const [, p] of ma.installedSkillPaths(h.home)) {
      fs.mkdirSync(path.dirname(p), { recursive: true });
      fs.writeFileSync(p, '---\nmanaged-by: x\n---\n' + skillText);
    }
  };
  /** @param {string} text */
  const writeBrief = (text) => fs.writeFileSync(path.join(project, 'AGENTS.md'), brief(text));
  const check = () => ma.checkProject(project, h.home);
  /** @param {string | null} needle @param {number} [code] */
  const red = (needle, code = 1) => {
    const [got, lines] = check();
    assert.equal(got, code, lines.join('\n'));
    if (needle) assert.ok(lines.some((l) => l.includes(needle)), needle + ' in ' + lines.join('\n'));
  };
  const green = () => {
    const [got, lines] = check();
    assert.equal(got, 0, lines.join('\n'));
  };
  /** @param {string} line */
  const withLine = (line) => CORRECTED_SECTION.replace('- loop-model:', line + '\n- loop-model:');
  beforeEach(() => {
    h = throwawayHome('merge-authority');
    project = path.join(h.dir, 'project');
    fs.mkdirSync(project);
    install();
  });
  afterEach(() => h.cleanup());

  test('scenario 1: the legacy brief is red and the corrected one green', () => {
    writeBrief(LEGACY_SECTION + '\n' + BLOCK);
    red('changes method-owned merge authority: the gate escalates the boundary class');
    red('claims it wins over the method');
    writeBrief(LEGACY_SECTION);
    red('no `<!-- merge-authority:begin -->` block');
    writeBrief(CORRECTED_SECTION);
    green();
  });

  test('scenario 2: an executor override is named', () => {
    for (const line of ['- executor: owner', '- merged-by: developer', '- merges: orchestrator']) {
      writeBrief(withLine(line));
      red('executor override');
      writeBrief(CORRECTED_SECTION);
      green();
    }
  });

  test('scenario 3: a hold added, removed or replaced is red', () => {
    for (const [line, needle] of [['- hold: owner ratification for all published content', 'hold override'],
      ['- holds-removed: iac', 'hold override'], ['- holds: (1) iac (2) articles', 'hold override'],
      ['- verdict: APPROVE-PENDING-HUMAN for boundary', 'verdict override'], ['- boundary: owner', 'class relationship override'],
      ['- boundary-trigger: published content, which the owner ratifies before merge', 'may classify, not assign authority'],
      ['- reviewer: product-lead', 'unknown key']]) {
      writeBrief(withLine(line));
      red(needle);
      writeBrief(CORRECTED_SECTION);
      green();
    }
  });

  test('scenario 4: a project boundary trigger is green', () => {
    writeBrief(CORRECTED_SECTION.replace('<!-- merge-authority:end -->', "- boundary-trigger: any change under `apps/edge/` or to a public route's metadata\n<!-- merge-authority:end -->"));
    green();
  });

  test('scenario 5: each model validates and an unknown one does not', () => {
    writeBrief(CORRECTED_SECTION.replaceAll('trunk-single-env', 'gitflow-multi-env'));
    green();
    writeBrief(CORRECTED_SECTION.replace('- loop-model: trunk-single-env', '- loop-model: trunk-multi-env'));
    red('not one the contract maps');
    writeBrief(CORRECTED_SECTION.replace('- loop-model: trunk-single-env', '- loop-model: gitflow-multi-env'));
    red('the prose names loop model `trunk-single-env`');
    writeBrief(CORRECTED_SECTION);
    green();
  });

  test('scenario 7: history, quotes and fences stay green', () => {
    writeBrief(CORRECTED_SECTION + HISTORY);
    green();
    // The calibration: the same sentence outside the struck span is red.
    writeBrief(CORRECTED_SECTION + HISTORY + '\nThe gate escalates the **boundary class** to the owner.\n');
    red('escalates the boundary class');
  });

  test('scenario 8: a paraphrase outside the block is a known false negative', () => {
    // Documented limit, asserted so it stays visible: this paraphrase overrides the executor in words the
    // check does not know, and it passes.
    writeBrief(CORRECTED_SECTION + "\nEvery boundary diff waits for the owner's own click.\n");
    green();
  });

  test('scenario 9: an absent or older method fails closed', () => {
    writeBrief(CORRECTED_SECTION);
    for (const [, p] of ma.installedSkillPaths(h.home)) fs.rmSync(p);
    red('CANNOT VALIDATE (fail closed)', 2);
    red('mhw install --method', 2);
    install();
    writeBrief(CORRECTED_SECTION.replace('merge-authority v1', 'merge-authority v2'));
    red('understands only v1', 2);
    writeBrief(CORRECTED_SECTION);
    green();
  });

  test('an installed copy that does not parse fails closed (exit 2)', () => {
    writeBrief(CORRECTED_SECTION);
    const copy = ma.installedSkillPaths(h.home)[0][1];
    const original = readText(copy);
    fs.writeFileSync(copy, original.replace('```merge-authority-contract', '```json'));
    red('expected one', 2);
    fs.writeFileSync(copy, original);
    green();
  });

  test('a missing, duplicated or unclosed block is red', () => {
    writeBrief(CORRECTED_SECTION.replace(BLOCK, ''));
    red('no `<!-- merge-authority:begin -->` block');
    writeBrief(CORRECTED_SECTION + '\n' + BLOCK);
    red('2 declaration blocks');
    writeBrief(CORRECTED_SECTION.replace('<!-- merge-authority:end -->', ''));
    red('never closed');
    writeBrief(CORRECTED_SECTION.replace('- contract: merge-authority v1\n', ''));
    red('exactly one `contract');
    // B2 (PR #423): a fence opened inside a list item, indented past three spaces, is still a fence.
    writeBrief(CORRECTED_SECTION + '\n- an example, quoted:\n\n    ```\n' + BLOCK + '    ```\n');
    green();
    // A marker not at column 0 (here inside a list item) is not a declaration.
    writeBrief(CORRECTED_SECTION.replace(BLOCK, BLOCK.split('\n').map((l) => '  ' + l).join('\n')));
    red('no `<!-- merge-authority:begin -->` block');
    writeBrief(CORRECTED_SECTION);
    green();
  });

  test('an integration-branch brief keeps the release-candidate hold', () => {
    // Lens on PR #419: the rc/next variant's release-candidate hold must be the contract's. This repository's
    // own brief is the subject, as global/merge_authority_test.py had it.
    const own = read('AGENTS.md');
    const declared = BLOCK.replace('- loop-model: trunk-single-env\n', '- loop-model: trunk-single-env\n- integration-branch: rc/next\n');
    fs.writeFileSync(path.join(project, 'AGENTS.md'), own + '\n' + declared);
    green();
    fs.writeFileSync(path.join(project, 'AGENTS.md'), own + '\n' + BLOCK);
    red('no `integration-branch`');
    fs.writeFileSync(path.join(project, 'AGENTS.md'), RC_BRIEF + '\n' + BLOCK);
    red('no `integration-branch`');
    fs.writeFileSync(path.join(project, 'AGENTS.md'), own + '\n' + declared);
    green();
  });

  test('the release-candidate hold cannot be turned off', () => {
    const rc = CORRECTED_SECTION.replace('- loop-model: trunk-single-env\n', '- loop-model: trunk-single-env\n- integration-branch: rc/next\n');
    for (const [line, needle] of [['- rc-hold: none', 'hold override'], ['- promotion-executor: quality-assurance', 'executor override'],
      ['- integration-branch: rc/other', 'at most one']]) {
      writeBrief(rc.replace('- loop-model:', line + '\n- loop-model:'));
      red(needle);
      writeBrief(rc);
      green();
    }
    writeBrief(rc.replaceAll('trunk-single-env', 'gitflow-multi-env'));
    red('no integration-branch variant');
    writeBrief(rc + '\nSlices merge into rc/next; the release candidate waits for the owner.\n');
    green();
  });

  test('an undecodable copy or empty declaration-versions fails closed', () => {
    writeBrief(CORRECTED_SECTION);
    const copy = ma.installedSkillPaths(h.home)[0][1];
    const original = fs.readFileSync(copy);
    fs.writeFileSync(copy, Buffer.from([0xff, 0xfe, 0x00, 0x6e]));
    red('cannot be read', 2);
    fs.writeFileSync(copy, Buffer.from(original.toString('utf8').replace('"declaration-versions": [1]', '"declaration-versions": []')));
    red('non-empty list', 2);
    fs.writeFileSync(copy, original);
    green();
  });

  test('no AGENTS.md is red, and one that is not UTF-8 is a finding, not a crash', () => {
    red('no AGENTS.md');
    fs.writeFileSync(path.join(project, 'AGENTS.md'), Buffer.from([0x23, 0x20, 0xff, 0x0a]));
    red('is not readable UTF-8');
  });
});
