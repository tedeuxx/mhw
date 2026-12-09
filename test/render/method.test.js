// The working-method renderer's suite (Issue #61, ADR-0032): the node:test form of the deleted
// global/method/method_render_test.py (#489, S18 of #470), one test per Python test method, on throwaway
// homes only. The two regressions it exists for: a rendered agent that loses its tool list, and a rendered
// file that loses its provenance stamp (ADR-0029). Both are asserted per file, in every agent harness.
// Most of the rest are drift checks over STRINGS of method/: they assert a rule is WRITTEN, never that a
// session follows it.
import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { claudeCommand, commandAsSkill, codexPolicy, marker, SourceError, HARNESS_TOKEN } from '../../src/render/method.js';
import { parseToml } from '../../src/lib/toml.js';
import { asUri } from '../../src/render/method.js';
import { harnessPath } from '../helpers/home.js';
import {
  ROOT, SOURCE, MARKER, STAMP, OTHER, SCRIPTS_DIR, SKILLS, COMMANDS, byCode, methodHome, sourceCopy, tempDir, read, frontMatter,
  fieldsOf, markerLine, flatten, unstruckParagraphs, liveText, methodFiles, sourceAgents, filesUnder,
} from '../helpers/method-home.js';

const POSIX = process.platform !== 'win32';
/** @type {Record<string, string>} */
const KIRO = { Read: 'read', Grep: 'read', Glob: 'read', Write: 'write', Edit: 'write', Bash: 'shell' };
// Stated, not derived from the renderer: the documents a rite names and the render installs (#181). None
// since #599: the funnel-review store contract left with `mhw funnel-review`, and the rite carries the
// collection file's shape itself. The mechanism stays, exercised on a source copy below and in S18.
/** @type {string[]} */
const DOCUMENTS = [];
// The old command names, kept for one release as deprecated aliases (2026-10-26) and removed at #524 once
// that release had shipped. Stated, so the regression below names exactly what an earlier install left.
/** @type {Record<string, string>} */
const RETIRED_ALIASES = { 'new-idea': 'new-prd', 'idea-to-issues': 'prd-to-issues' };
const AGENTS = sourceAgents();
const ALL_MD = methodFiles('.md');

/** Every file the method renders into a home, relative. */
function allTargets() {
  /** @type {string[]} */
  const out = [];
  for (const s of SKILLS) out.push('.claude/skills/' + s + '/SKILL.md', '.agents/skills/' + s + '/SKILL.md', '.kiro/skills/' + s + '/SKILL.md');
  for (const c of COMMANDS) {
    out.push('.claude/commands/' + c + '.md', '.agents/skills/' + c + '/SKILL.md', '.agents/skills/' + c + '/agents/openai.yaml', '.kiro/skills/' + c + '/SKILL.md');
  }
  for (const a of Object.keys(AGENTS)) out.push('.claude/agents/' + a + '.md', '.codex/agents/' + a + '.toml', '.kiro/agents/' + a + '.json');
  out.push(...DOCUMENTS.map((d) => SCRIPTS_DIR + '/' + d));
  return out;
}

/** @param {string} file */
const src = (file) => path.join(SOURCE, ...file.split('/'));
/** @param {string} text @param {RegExp} re */
const count = (text, re) => (text.match(re) || []).length;

describe('the source shape', () => {
  test('the target set', () => {
    assert.deepEqual(Object.keys(AGENTS).sort(byCode), ['agents-lead', 'content-reviewer', 'content-writer', 'developer', 'product-lead',
      'quality-assurance', 'scrum-master', 'tech-lead']);
    assert.deepEqual(SKILLS, ['agents-configuration', 'shell', 'documentation-standard', 'engineering-standards', 'definition-of-ready',
      'definition-of-done', 'quality-gates', 'published-voice', 'scm', 'ci', 'provisioning', 'planning-poker', 'code-review',
      'content-publishing', 'orchestration',
      // #195: the canonical merge-authority contract.
      'merge-authority',
      // #591: the merge act on the delivery rulesets, which replaced mhw delivery.
      'merge-pull-request',
      // #567: the positioning-sync procedure, moved out of a private note.
      'positioning-sync',
      // #594: the worklog, which replaced mhw worklog.
      'worklog',
      // #599: onboarding, which replaced mhw onboard.
      'onboard',
      // The four rites moved at #130 (owner, 2026-10-12) and became skills on 2026-10-26 (owner: "para mim sao skills").
      'sprint-planning', 'sprint-review', 'sprint-retrospective', 'funnel-review'].sort(byCode));
    // #198 added /handoff; #522 added /backlog-grooming; #432 added /welcome; #441 added /session-lessons;
    // #435 added /cleanup.
    assert.deepEqual(COMMANDS, ['autonomy', 'new-issue', 'new-prd', 'prd-to-issues', 'what-else', 'blueprint', 'handoff', 'need-me',
      'backlog-grooming', 'welcome', 'session-lessons', 'cleanup'].sort(byCode));
  });

  test('no old command name is left', () => {
    // #524: the one-release aliases are gone; no command name carries "idea" (owner, 2026-10-26 and
    // 2026-11-20: "isso nao deveria existir depois do /new-prd").
    assert.deepEqual(COMMANDS.filter((c) => c.includes('idea')), []);
    for (const c of COMMANDS) {
      const file = src('commands/' + c + '.md');
      assert.ok(!frontMatter(file).join('\n').includes('deprecated-aliases'), c);
      assert.ok(!read(file).includes('is the old name of'), c);
    }
  });

  test('planning-poker no longer says reference pattern only', () => {
    const d = String(fieldsOf(src('skills/planning-poker/SKILL.md')).get('description'));
    assert.ok(!d.toLowerCase().includes('reference pattern'));
    assert.ok(d.includes('agents'));
  });

  test('every agent declares tools and preloads known skills', () => {
    for (const [name, a] of Object.entries(AGENTS)) for (const s of a.skills) assert.ok(SKILLS.includes(s), name);
    // #437 (ADR-0052): scrum-master reads the tracker itself; it holds no Write and no Edit.
    assert.deepEqual(AGENTS['scrum-master'].tools, ['Read', 'Grep', 'Glob', 'Bash']);
    // the browser grant stays read-only natively: the input-carrying tools are excluded
    assert.ok(AGENTS['product-lead'].excluded.includes('mcp__chrome-devtools__evaluate_script'));
  });
});

// Issue #437 (ADR-0052): scrum-master reads the pool from the tracker itself, read-only, on the owner's
// middle path (issuecomment-7445285588): Kiro narrows its shell natively, Codex keeps the read-only sandbox
// and is handed the pool, Claude Code holds the list by instruction (measured: a Bash(<prefix>:*) agent
// entry is not honoured). The string checks assert the rule is WRITTEN; the render checks are in 'render'.
// git ls-remote is off the list: --upload-pack=<program> runs a program (#635 lens, measured).
const SM_SHELL = ['gh issue list', 'gh issue view', 'gh pr list', 'gh pr view', 'gh pr checks', 'gh pr diff', 'git log', 'git show'];
describe('scrum-master reads the tracker read-only (#437)', () => {
  const BRIEF = src('agents/scrum-master.md');
  test('it is granted reads and a narrowed shell, never Write or Edit, and preloads shell', () => {
    const a = AGENTS['scrum-master'];
    assert.ok(a.tools.includes('Bash'));
    for (const t of ['Write', 'Edit']) assert.ok(!a.tools.includes(t), t);
    assert.deepEqual(a.shell, SM_SHELL);
    for (const c of a.shell) assert.ok(/^(gh (issue|pr) (list|view|checks|diff)|git (log|show))$/.test(c), c);
    assert.ok(a.skills.includes('shell'));
    // no other agent declares one
    for (const [name, other] of Object.entries(AGENTS)) if (name !== 'scrum-master') assert.deepEqual(other.shell, [], name);
  });
  test('its brief lists the reads, the per-harness holder and its evidence, and cites the ruling', () => {
    const live = liveText(BRIEF);
    for (const needle of ['**What you may run — the prefixes in your `shell-allowlist:`, and nothing else:**', 'gh issue list --repo',
      'gh pr view', '`git ls-remote` is off the list', '**no option starting `--o`**', '**`gh api` is not on the list**', '**What you never run, whatever the spelling:**',
      '**measured: not accepted** (Claude Code 2.1.337, ADR-0052)', '**you do not query.**', 'issuecomment-7445285588',
      'pool-as-read:', 'read: <each repository you read']) {
      assert.ok(live.includes(needle), needle);
    }
    for (const c of SM_SHELL) assert.ok(live.includes('`' + c), c);
    assert.ok(!live.includes('pool-as-shown'));
    const d = String(fieldsOf(BRIEF).get('description'));
    assert.ok(d.includes('Reads the eligible pool from the tracker itself, read-only'));
    assert.ok(!d.includes('holds NO tools'));
  });
  test('no live sentence still says it holds no tools, or that the owner priced the grant', () => {
    // Every method file that names the profile (#635 lens: a hand list missed product-lead).
    const files = ALL_MD.filter((f) => read(src(f)).includes('scrum-master'));
    assert.ok(files.includes('agents/product-lead.md') && files.length > 10, files.join(','));
    for (const f of files) {
      // A paragraph that names the profile, and every paragraph of a section headed by it (a persona's
      // section about it says "It holds ..." without the name).
      const sections = read(src(f)).split(/\n(?=## )/).filter((sec) => sec.split('\n')[0].includes('scrum-master'));
      const inSection = sections.flatMap((sec) => sec.split('\n\n').map((p) => flatten(p).replace(/~~.*?~~/g, '')));
      for (const para of [...unstruckParagraphs(src(f)), ...inSection]) {
        if (!para.includes('scrum-master') && !inSection.includes(para) && f !== 'agents/scrum-master.md') continue;
        for (const stale of ['holds **no tools at all**', 'holds **no tools at all**', 'holds no tools', 'holds no `Bash`',
          'tool-less profile rank', 'You hold `tools: []`', 'You are shown a pool; you cannot query one', 'priced by the owner',
          'The owner priced that']) {
          assert.ok(!para.includes(stale), f + ': ' + stale);
        }
      }
    }
    assert.ok(!read(src('../docs/adr/0052-scrum-master-reads-the-tracker-read-only.md')).includes('The owner priced'));
  });
  test('the orchestration skill tells the main session not to assemble the pool, with the Codex exception', () => {
    const live = liveText(src('skills/orchestration/SKILL.md'));
    assert.ok(live.includes('8. **`scrum-master` reads the pool from the tracker itself; you do not assemble it**'));
    assert.ok(live.includes('never with a hand-made list of Issues'));
    assert.ok(live.includes('**The Codex exception:**'));
    assert.ok(live.includes('hand it their raw output unedited'));
    const plan = liveText(src('skills/sprint-planning/SKILL.md'));
    assert.ok(plan.includes("**it runs step 1's query itself, read-only, and derives the three classes.**"));
    assert.ok(plan.includes("the rite hands it step 1's raw query output, unedited"));
  });
});

// Issue #97: the former devops skill is split by capability. Each capability skill names the tool it is
// written for in an opening disclaimer, and keeps every tool-specific word in one closing section, so a
// tool switch replaces that section only. Vendor words outside both are the regression.
/** @type {Record<string, [string, RegExp]>} */
const CAPABILITY_SKILLS = {
  scm: ['GitHub', /\bGitHub\b|\bgh\b/],
  ci: ['GitHub Actions', /\bGitHub\b|\.github\/|workflow_dispatch|\buses:/],
  'quality-gates': ['SonarCloud', /Sonar|SONAR_/],
  provisioning: ['Terraform Cloud', /[Tt]erraform|\bTFC\b|TF_WORKSPACE/],
};
const DISCLAIMER_RE = /^> \*\*Written for the selected tool: (.+?)\.\*\*/;

/** (tool in the disclaimer, disclaimer lines, tool-section lines, every other line, section starts) of one skill. @param {string} name */
function capabilityParts(name) {
  const lines = read(src('skills/' + name + '/SKILL.md')).split('\n');
  const end = lines.indexOf('---', 1);
  const body = lines.slice(end + 1);
  const first = body.findIndex((l) => l.trim());
  const m = DISCLAIMER_RE.exec(body[first]);
  const tool = m ? m[1] : null;
  let last = first;
  while (last < body.length && body[last].startsWith('>')) last++;
  const disclaimer = m ? body.slice(first, last) : [];
  const starts = body.map((l, i) => (l.startsWith('## Tool section') ? i : -1)).filter((i) => i >= 0);
  const section = starts.length === 1 ? body.slice(starts[0]) : [];
  const rest = [...lines.slice(0, end + 1), ...body.slice(0, first), ...(m && starts.length === 1 ? body.slice(last, starts[0]) : body)];
  return { tool, disclaimer, section, rest, starts };
}

describe('capability skills', () => {
  test('devops is gone and no agent preloads it', () => {
    assert.ok(!SKILLS.includes('devops'));
    for (const [name, a] of Object.entries(AGENTS)) assert.ok(!a.skills.includes('devops'), name);
    for (const name of Object.keys(CAPABILITY_SKILLS)) assert.ok(SKILLS.includes(name));
  });
  test('each opens with the disclaimer naming its tool', () => {
    for (const [name, [tool]] of Object.entries(CAPABILITY_SKILLS)) {
      const p = capabilityParts(name);
      assert.equal(p.tool, tool, name + ': the body must open with the selected-tool disclaimer');
      assert.ok(p.disclaimer.map((l) => l.replace(/^[> ]+/, '')).join(' ').includes('replace that section only'), name);
    }
  });
  test('one closing tool section holds the tool', () => {
    for (const [name, [tool]] of Object.entries(CAPABILITY_SKILLS)) {
      const p = capabilityParts(name);
      assert.equal(p.starts.length, 1, name + ': exactly one tool section');
      assert.equal(p.section[0], '## Tool section — ' + tool, name);
      assert.deepEqual(p.section.slice(1).filter((l) => l.startsWith('## ')), [], name + ': the tool section must be the last section');
    }
  });
  test('scm keeps the two layers and deny wins', () => {
    const text = capabilityParts('scm').rest.join('\n');
    assert.ok(text.includes('Deny from any layer wins'));
    assert.ok(text.includes('settings.local.json'));
  });
  test('no tool word outside the disclaimer and the tool section', () => {
    for (const [name, [, pattern]] of Object.entries(CAPABILITY_SKILLS)) {
      assert.deepEqual(capabilityParts(name).rest.filter((l) => pattern.test(l)), [], name + ': tool-specific text outside its tool section');
    }
  });
});

// Issue #176 (owner, 2026-10-13: "Mover pro mhw"): the review routing, the loop-mode contract and the ask
// rules live in the method's `orchestration` skill, not in a project's root brief.
const ORCHESTRATION = src('skills/orchestration/SKILL.md');
const ROOT_BRIEF_BLOCKS = /loop-mode-contract|hitl-escalation-format|review-chain-routing/;
const CONSUMER_WORDS = /tadeumendonca|tedeuxx|apps\/fed|\.brand\b|-io\b/gi;
// The prose forms the pointers took before #176, when they sent a reader to a project's root brief.
const ROOT_BRIEF_PROSE = /root brief's \(`AGENTS\.md`\)|each repository's root brief \(`AGENTS\.md`\)|the root brief \(`AGENTS\.md`\), or the record|`AGENTS\.md`'s escalation section|`AGENTS\.md` wins|The root brief is where those rules bind/g;
// Every pointer site #176 wrote: ten repointed from a root brief, one added (new-issue.md).
const FORMER_POINTERS = [
  ['commands/autonomy.md', 'it lives in `docs/loop-mode.md`, and it is READ before the pool predicate', "the `orchestration` skill's *The loop-mode contract* section", 'The loop-mode contract'],
  ['commands/autonomy.md', 'surfaces what is missing', "the `orchestration` skill's *How to ask the owner* section", 'How to ask the owner'],
  ['skills/funnel-review/SKILL.md', 'rule 4, that makes it a decision', "the `orchestration` skill's *How to ask the owner*", 'How to ask the owner'],
  ['skills/funnel-review/SKILL.md', 'PR #528 found that it contradicts his own escalation rules', '(the root brief then, the `orchestration` skill since #176), so they win', 'How to ask the owner'],
  // Added by #176, not repointed: before it this site named only the user-level brief.
  ['commands/new-issue.md', 'This is the interview half of the HITL escalation format', "the method's `orchestration` skill, *How to ask the owner*", 'How to ask the owner'],
  ['skills/sprint-planning/SKILL.md', 'It is not an independent source', "the `orchestration` skill's *How to ask the owner*", 'How to ask the owner'],
  ['agents/scrum-master.md', 'and `scrum` is one value of a closed enum of two', '*The loop-mode contract* in the `orchestration` skill', 'The loop-mode contract'],
  ['agents/scrum-master.md', 'two branches whose verdicts each attest a head', '*The loop-mode contract* of the `orchestration` skill', 'The loop-mode contract'],
  ['skills/agents-configuration/SKILL.md', 'Two artifacts carry it and neither is this file.', '*The loop-mode contract* in the `orchestration` skill', 'The loop-mode contract'],
  ['skills/agents-configuration/SKILL.md', 'These rows route INTAKE. The REVIEW chain is routed too', 'It lives in the `orchestration` skill, *Review is routed by type*', 'Review is routed by type'],
  ['skills/agents-configuration/SKILL.md', 'THE REVIEW GATE DOES NOT', '*The loop-mode contract* of the `orchestration` skill', 'The loop-mode contract'],
];

/** One `## heading` section of the orchestration skill; whitespace-flattened unless flat is false. @param {string} heading */
function orchestrationSection(heading, flat = true) {
  const text = read(ORCHESTRATION);
  const start = text.indexOf('\n## ' + heading + '\n');
  assert.ok(start >= 0, heading);
  const end = text.indexOf('\n## ', start + 1);
  const section = text.slice(start, end === -1 ? text.length : end);
  return flat ? flatten(section) : section;
}

/** @param {RegExp} re a global pattern @param {(text: string) => string[]} parts */
function hitsIn(re, parts) {
  /** @type {string[]} */
  const hits = [];
  for (const rel of ALL_MD) for (const p of parts(src(rel))) for (const m of p.matchAll(re)) hits.push(rel + ': ' + m[0]);
  return hits;
}

describe('orchestration owns the blocks', () => {
  test('no method file points at a root-brief block', () => {
    /** @type {string[]} */
    const hits = [];
    for (const rel of ALL_MD) read(src(rel)).split('\n').forEach((l, n) => { if (ROOT_BRIEF_BLOCKS.test(l)) hits.push(rel + ':' + (n + 1)); });
    assert.deepEqual(hits, [], 'a method file still names a root-brief block');
  });
  test('the review route has one row per type and keeps the gate', () => {
    const section = orchestrationSection('Review is routed by type');
    for (const row of ['| `loop` | one `agents-lead` lens pass, plus the gate |',
      "| `product` | the leads' lenses as the change warrants, plus the gate |",
      '| `content` | `content-writer` drafts, `content-reviewer` repairs the draft in place (two rounds at most), plus the gate |']) {
      assert.ok(section.includes(row), row);
    }
    for (const clause of ['The gate runs on every merge request, under both of its lenses.', 'never removes a hold and never changes a verdict literal',
      'The reader-facing copy criterion fires whatever the type.', 'No rule keys on a round count.',
      '`loop` by `agents-lead` alone, `content` by `product-lead` alone']) {
      assert.ok(section.includes(clause), clause);
    }
  });
  test('the loop-mode contract keeps every untouchable', () => {
    const section = orchestrationSection('The loop-mode contract');
    for (const clause of ['never a permission rule', 'the permission floor', 'the gate and its lenses', 'head-scoped verdicts', 'only-the-owner-opens-work',
      '(`sp:N` in both modes)', "the routing labels or the container's existence", '`content` has no second mode', 'never on an empty pool',
      'Development parallelises; review does not.', 'The later merge request merges its base, keeps both sides and re-runs every gate before review.', '`docs/loop-mode.md`', 'this contract wins',
      'One issue, one git worktree; no count bounds development.', 'At most one merge request is in review at a time',
      "Remove a slice's worktree after its merge."]) {
      assert.ok(section.includes(clause), clause);
    }
  });
  test('shared files bar no parallel slice; the later one merges its base and review stays serial', () => {
    // Issue #438 (PRD section 3.2, the owner's answer: maximal parallelism).
    const contract = liveText(ORCHESTRATION);
    for (const clause of ['merges the current trunk into itself with a real merge commit', 'keeping the intent of both sides',
      'regenerates generated files from their sources', 're-runs the tests and CI checks on the merged head; then the review gate reviews that head',
      'is not merged: it is a trade, raised under the escalation standard', 'Shared files do not bar parallel development']) {
      assert.ok(contract.includes(clause), clause);
    }
    // The restatements carry the new rule, not only the absence of the old one.
    assert.ok(liveText(src('skills/agents-configuration/SKILL.md')).includes('merge the current trunk into the branch, keep both sides and re-run every gate before review'),
      'agents-configuration inner loop: merge-base sentence');
    const autonomy = liveText(src('commands/autonomy.md'));
    for (const clause of ['the later merge request merges its base, keeps both sides and re-runs every gate before review',
      'not the same Issue and not the merge request in review']) {
      assert.ok(autonomy.includes(clause), 'autonomy.md: ' + clause);
    }
    const sm = liveText(src('agents/scrum-master.md'));
    for (const clause of ['shared files no longer bar a selection between the drain\'s own slices', 'both go into the set',
      '**Review stays serial**', '`shared-files:` is a note for that merge, not a criterion']) {
      assert.ok(sm.includes(clause), clause);
    }
    // The retired rule may survive only inside a struck span, anywhere in the method.
    const retired = /prefer a smaller set over a colliding one|An item you cannot clear on this criterion does not go into the set|rebase onto the current trunk|rebase-before-gate|non-collision: |non-overlapping slice|nothing disjoint/gi;
    assert.deepEqual(hitsIn(retired, unstruckParagraphs), [], 'a method file still states the retired collision or rebase rule');
  });
  test('no method file reads the retired wip count', () => {
    // Issue #216 (owner, 2026-10-19): the numeric work-in-progress ceiling is retired. The record's field may
    // still be NAMED inside a struck span, never outside one.
    assert.deepEqual(hitsIn(/`wip:?`|\bwip: ?(?:\d|N\b)/g, unstruckParagraphs), [], 'a method file still names the retired wip count outside a struck span');
  });
  test('/autonomy off assumes no single slice in flight', () => {
    const text = read(src('commands/autonomy.md')).replace(/~~.*?~~/gs, '');
    const row = /** @type {RegExpExecArray} */ (/^\| `off` \|.*$/m.exec(text))[0];
    const reading = text.slice(text.indexOf('\n## Ratified reading (B)'), text.indexOf('\n## What this does NOT do'));
    let summary = text.slice(text.indexOf('\n## The closing summary'));
    summary = summary.slice(0, summary.indexOf('\n\n', summary.indexOf('\n\n') + 2));
    const singular = /\b(?:the|whatever|this) (?:in-flight|current) slice\b|\bwhatever slice\b|\bthe slice (?:is )?(?:already )?in flight\b|\bafter the current slice\b/gi;
    const hits = [row, reading, summary].flatMap((part) => [...flatten(part).matchAll(singular)].map((m) => m[0]));
    assert.deepEqual(hits, [], '`/autonomy off` still assumes a single slice in flight');
  });
  test('/autonomy on drains without a slice count', () => {
    const text = read(src('commands/autonomy.md')).replace(/~~.*?~~/gs, '');
    const row = /** @type {RegExpExecArray} */ (/^\| `on` \|.*$/m.exec(text))[0];
    const start = text.indexOf('\n# Mode: `on`\n') + '\n# Mode: `on`\n'.length;
    const opening = text.slice(start, text.indexOf('\n\n', start + 2));
    const hits = [row, opening].flatMap((part) => [...flatten(part).matchAll(/\bone (?:slice|issue|item|branch) at a time\b/gi)].map((m) => m[0]));
    assert.deepEqual(hits, [], '`/autonomy on` still drains one slice at a time');
  });
  test('How to ask carries the five rules', () => {
    assert.deepEqual([...orchestrationSection('How to ask the owner', false).matchAll(/^(\d)\. \*\*/gm)].map((m) => m[1]), ['1', '2', '3', '4', '5']);
    const section = orchestrationSection('How to ask the owner');
    for (const clause of ['One owner ask per activation or message.', 'Never move the remainder into a prose or numbered list',
      'the context lives in the options', 'four is a ceiling', 'is an order and a link, not a question',
      'An interview takes no options; an escalation always does.', 'Do not rebuild it.']) {
      assert.ok(section.includes(clause), clause);
    }
  });
  test('the skill names no consumer', () => {
    assert.deepEqual(read(ORCHESTRATION).split('\n').filter((l) => new RegExp(CONSUMER_WORDS.source, 'i').test(l)), []);
  });
  test('every former pointer names the skill', () => {
    // Per pointer, not per file; struck spans are removed first, so a struck pointer does not count.
    for (const [rel, anchor, pointer, heading] of FORMER_POINTERS) {
      assert.ok(read(ORCHESTRATION).includes('\n## ' + heading + '\n'), heading);
      const paragraphs = unstruckParagraphs(src(rel)).filter((p) => p.includes(anchor));
      assert.equal(paragraphs.length, 1, rel + ': anchor ' + anchor);
      assert.ok(paragraphs[0].includes(pointer), rel + ': the pointer at ' + anchor + ' no longer names the skill');
    }
  });
  test('no method file keeps a root-brief pointer in prose', () => {
    assert.deepEqual(hitsIn(ROOT_BRIEF_PROSE, unstruckParagraphs), [], 'a method file still points at a root brief for an orchestration rule');
  });
  test('the description carries the trigger', () => {
    assert.ok(String(fieldsOf(ORCHESTRATION).get('description')).includes('Use before dispatching a review, before any pool query or rite, and before any question, '
      + 'decision or action you put to the owner.'));
  });
  test('the tool-less profile and the lens preload it', () => {
    for (const name of ['scrum-master', 'agents-lead']) assert.ok(AGENTS[name].skills.includes('orchestration'), name);
  });
});

// Issue #180 (owner, 2026-10-16): the owner reads a piece in the application's preview mode before it
// publishes, never a Claude Artifact. Drift checks over STRINGS.
const OWNER_READ = "The owner reads a piece in the application's preview mode before it publishes: a new piece at "
  + "its held preview, a correction to a published piece as a pending revision at the piece's own URL. "
  + 'Never a Claude Artifact, a paste, a file or a screenshot. Where the preview mode cannot render the '
  + 'case, say so to the owner and stop: nothing goes live, and the change waits. This governs his read '
  + 'of a publication only, not an Artifact he asked for elsewhere, such as a closing-rite report.';
const OWNER_READ_SURFACES = ['agents/product-lead.md', 'skills/content-publishing/SKILL.md', 'skills/orchestration/SKILL.md'];
const CONTENT_PUBLISHING = src('skills/content-publishing/SKILL.md');
// An instruction that routes the owner's read to an Artifact (method_render_test.py's ARTIFACT_READ, with
// its case-insensitive spans spelled out, since JavaScript has no inline flag). "Artifact" is case-sensitive.
const ARTIFACT_READ = /\b(?:[Vv][Aa][Ll][Ii][Dd][Aa][Tt]|[Rr][Ee][Aa][Dd]|[Rr][Ee][Vv][Ii][Ee][Ww]|[Aa][Pp][Pp][Rr][Oo][Vv]|[Cc][Hh][Ee][Cc][Kk])\w*\b[^.]{0,120}?\b[Aa][Ss] [Aa][Nn]? ?(?:[Rr][Ee][Nn][Dd][Ee][Rr][Ee][Dd] |[Cc][Ll][Aa][Uu][Dd][Ee] )?Artifact\b|\bArtifact\b[^.]{0,40}\b[Ff][Oo][Rr] (?:[Hh][Ii][Mm]|[Tt][Hh][Ee] [Oo][Ww][Nn][Ee][Rr]) [Tt][Oo] (?:[Rr][Ee][Aa][Dd]|[Vv][Aa][Ll][Ii][Dd][Aa][Tt][Ee]|[Rr][Ee][Vv][Ii][Ee][Ww])\b/g;

/** One `### heading` section, flattened, up to the next heading of level 2 or 3. @param {string} file @param {string} heading */
function markdownSection(file, heading) {
  const text = read(file);
  const start = text.indexOf('\n### ' + heading);
  assert.ok(start >= 0, heading);
  const ends = [text.indexOf('\n## ', start + 1), text.indexOf('\n### ', start + 1)].filter((i) => i !== -1);
  return flatten(text.slice(start, ends.length ? Math.min(...ends) : text.length));
}

describe('the owner reads in the preview mode', () => {
  test('the sentence is on one line in exactly the three surfaces', () => {
    /** @type {Record<string, number[]>} */
    const found = {};
    for (const rel of ALL_MD) {
      const lines = read(src(rel)).split('\n').map((l, n) => (l.includes(OWNER_READ) && !l.includes('~~') ? n + 1 : 0)).filter(Boolean);
      if (lines.length) found[rel] = lines;
    }
    assert.deepEqual(Object.keys(found).sort(byCode), OWNER_READ_SURFACES, 'the owner-read sentence drifted or moved');
    for (const [rel, lines] of Object.entries(found)) assert.equal(lines.length, 1, rel + ': exactly one copy');
  });
  test('the Artifact pattern still matches the phrasings it was written for', () => {
    // Calibration: a pattern that matches nothing passes every file.
    for (const s of ['validate it as a rendered Artifact', 'Review the draft as an Artifact', 'an Artifact for the owner to read']) {
      assert.ok(new RegExp(ARTIFACT_READ.source).test(s), s);
    }
  });
  test('no method file routes the owner read to an Artifact', () => {
    assert.deepEqual(hitsIn(ARTIFACT_READ, unstruckParagraphs), [], "a method file routes the owner's read to an Artifact");
  });
  test('the correction case is specified', () => {
    const section = markdownSection(CONTENT_PUBLISHING, 'A correction to an already-published piece');
    for (const clause of ['*«Construir modo revisão»*', '**The public enumeration** drops a flagged piece', 'to the locale home', 'to the root redirect',
      '**The mechanism: a pending revision.**', 'It is **body-only**', 'it is two merges', '**The revision merge.**', '**His read.**',
      '**The release merge.**', '**His comment on this merge request, naming the URLs he read, records his read**',
      'nothing goes live, and the correction waits.']) {
      assert.ok(section.includes(clause), clause);
    }
    assert.deepEqual(section.match(CONSUMER_WORDS) || [], [], 'the method names no consumer path');
  });
  test('the conflicting-criterion rule and step 8 artifact', () => {
    assert.ok(flatten(read(CONTENT_PUBLISHING)).includes('**An acceptance criterion that contradicts it is a conflict to name, not an instruction.**'));
    assert.ok(markdownSection(CONTENT_PUBLISHING, '8 · His validation').includes('**What records his validation is his comment on the release merge request, naming the '
      + 'preview URLs he read.**'));
  });
  test('published needs the social pair', () => {
    // Issue #238 (owner, 2026-10-30): a content piece is not published until both social posts exist.
    const step10 = markdownSection(CONTENT_PUBLISHING, '10 · The social pair');
    for (const clause of ['**A new piece is published when its release is live AND both posts exist, each with its URL.**', '"released, social pair pending"',
      '**A `content` Issue closes only with a comment that records both post URLs.**', "Each post's text is SCANNED before it is posted"]) {
      assert.ok(step10.includes(clause), clause);
    }
    const step9 = markdownSection(CONTENT_PUBLISHING, '9 · Release');
    for (const clause of ['**Before the release merge**, draft the text of both posts', 'never with a closing keyword', 'Only then is the piece published.']) {
      assert.ok(step9.includes(clause), clause);
    }
    const section = orchestrationSection('How to ask the owner');
    assert.ok(section.includes('**Do not report a new `content` piece as published, done or reached until both of its social post URLs exist;'));
    assert.ok(section.includes('The definition is `content-publishing` step 10'));
  });
  test('the descriptions carry the owner read', () => {
    for (const file of [CONTENT_PUBLISHING, ORCHESTRATION]) {
      const d = String(fieldsOf(file).get('description'));
      assert.ok(d.includes('what the owner reads before a content merge'), file);
      assert.ok(d.includes('never a Claude Artifact'), file);
    }
  });
});

// Issue #197: the reader-facing lens leaves its artifact on the PR before the gate is dispatched, and the gate
// verifies it and refuses rather than relaying. Drift checks over STRINGS, at the *written* level.
const PRE_GATE_HEADING = 'Before the gate: the reader-facing lens leaves its artifact';
const PRE_GATE_CLAUSES = [
  'Do not dispatch `quality-assurance` before it is.',
  'Read the actual diff at its full current head.',
  'a path list and a file extension are signals only',
  'output visible only in a preview',
  'When you cannot tell, it is reader-facing.',
  'dispatch `product-lead` as the copy lens, whatever the type, `loop` included.',
  'You relay its returned verdict verbatim into one pull request comment, before you dispatch the gate.',
  'That comment is the canonical copy artifact; the gate verifies and references it and does not post a second copy.',
  'On a `content` diff, no copy verdict is owed.',
  'never paraphrase it in transit.',
  'If the comment cannot be posted, the phase is incomplete and the gate waits.',
  'A moved head needs a new artifact at the new head.',
  'prove the reader-facing projection byte-identical: `git diff --quiet <prior-head> <head> -- <reader-facing paths>` exits 0, where `<reader-facing paths>` is the union of the reader-facing paths in both heads\' diffs, so a reader-facing file first touched at the new head cannot escape the check.',
  "**Only the envelope's line-3 `verdict:` is the literal**",
  '**When two `copy-verdict` comments name the same head, the newest wins.**',
  'the round is complete only when the pull request carries a `gatekeeper-verdict` comment whose `head:` line names the current full head.',
  'No available layer can intercept an agent dispatch.',
  'a relay by the orchestrator has failed before.',
];
const PRE_GATE_TEMPLATE = ['<!-- copy-verdict: product-lead -->',
  'head: <the full 40-character head this artifact attests (on a carry-forward, the new head)>',
  'verdict: <exactly one of APPROVE, ADJUST, ESCALATE>',
  'carried-from: <only on a carry-forward: the prior head, then the comparison evidence>',
  '<!-- /copy-verdict -->'];
/** @type {Array<[string, string[], string[]]>} per consumer: file, clauses its live prose carries, clauses it no longer carries */
const PRE_GATE_CONSUMERS = [
  ['commands/autonomy.md',
    ['the lens runs, and leaves its artifact, before the gate.', '**before you dispatch `quality-assurance`**', 'the `orchestration` skill, *' + PRE_GATE_HEADING + '*',
      "the gate's refusal of criterion 10 is the backstop."],
    ['so an undispatched lens fails silently']],
  ['agents/quality-assurance.md',
    ['### Since mhw#197: verify the pre-gate copy artifact; refuse, do not relay', '**The relay is no longer yours.**',
      'Re-derive the trigger yourself, from the diff at the head you review.', 'your verdict is `REQUEST-CHANGES`**', '**Refuse, do not relay.**',
      'do not dispatch the lens yourself, do not post its verdict',
      '**An `APPROVE` or `ADJUST` artifact whose findings are all `ADVISORY` does not hold the merge; any `BLOCKING` finding does. An `ESCALATE` holds the merge through hold 4, whatever its severities**',
      '`git diff --quiet <prior-head> <head> -- <reader-facing paths>` exits 0', 'When two such comments name the current head, the newest wins;',
      "where `<reader-facing paths>` is the union of the reader-facing paths in both heads' diffs, so a reader-facing file first touched at the new head cannot escape the check",
      '10 · copy-artifact: <URL of the canonical pre-gate copy-verdict comment',
      '*its text is on the PR* means the canonical pre-gate copy artifact at the current head'],
    ['So you relay it, and the relay is now mandatory rather than permitted.', 'This adds no comment and no marker vocabulary',
      'you quote it **verbatim inside the `copy-verdict` fence**']],
  ['agents/product-lead.md',
    ['Since mhw#197 the ORCHESTRATOR quotes your verdict onto the PR VERBATIM', 'BEFORE it dispatches `quality-assurance`', 'You still post nothing.'],
    ['`quality-assurance` quotes your verdict onto the PR VERBATIM', "verbatim quote inside the gate's own marker"]],
  ['agents/agents-lead.md',
    ["the orchestrator's pre-gate copy artifact, one comment per head under the `copy-verdict` envelope."],
    ["verbatim quote inside the gate's own marker"]],
];

/** Per agent harness: the installed orchestration skill and quality-assurance agent, flattened. @param {import('../helpers/method-home.js').Home} home */
function preGateCarriers(home) {
  /** @type {Record<string, [string, string]>} */
  const out = {};
  for (const [harness, skill, agent] of [['claude-code', '.claude/skills/orchestration/SKILL.md', '.claude/agents/quality-assurance.md'],
    ['codex', '.agents/skills/orchestration/SKILL.md', '.codex/agents/quality-assurance.toml'],
    ['kiro', '.kiro/skills/orchestration/SKILL.md', '.kiro/agents/quality-assurance.json']]) {
    let text = read(home.p(agent));
    if (agent.endsWith('.toml')) text = parseToml(text).developer_instructions;
    else if (agent.endsWith('.json')) text = JSON.parse(text).prompt;
    out[harness] = [flatten(read(home.p(skill))), flatten(text)];
  }
  return out;
}

describe('the reader-facing lens before the gate', () => {
  test('the skill carries the pre-gate phase', () => {
    const section = orchestrationSection('Review is routed by type');
    assert.ok(section.includes('### ' + PRE_GATE_HEADING + ' (#197)'));
    for (const clause of PRE_GATE_CLAUSES) assert.ok(section.includes(clause), clause);
  });
  test('the artifact template keeps its lines in order', () => {
    const lines = orchestrationSection('Review is routed by type', false).split('\n').map((l) => l.trim());
    const at = PRE_GATE_TEMPLATE.map((want) => lines.indexOf(want));
    assert.ok(at.every((i) => i >= 0), 'a template line is missing');
    assert.deepEqual(at, [...at].sort((a, b) => a - b), 'the copy artifact template lines are out of order');
    assert.equal(at[1], at[0] + 1, 'head: must be the line directly under the envelope');
  });
  test('every consumer carries the rule and drops the gate relay', () => {
    for (const [rel, keep, drop] of PRE_GATE_CONSUMERS) {
      const text = liveText(src(rel));
      for (const clause of keep) assert.ok(text.includes(clause), rel + ' keeps ' + clause);
      for (const clause of drop) assert.ok(!text.includes(clause), rel + ' drops ' + clause);
    }
  });
  test('the rule reaches every agent harness carrier', () => {
    const home = methodHome();
    const r = home.run(['--mode=install']);
    assert.equal(r.code, 0, r.out);
    for (const [harness, [skill, agent]] of Object.entries(preGateCarriers(home))) {
      for (const clause of PRE_GATE_CLAUSES) assert.ok(skill.includes(clause), harness + ': ' + clause);
      for (const clause of PRE_GATE_CONSUMERS[1][1]) assert.ok(agent.includes(clause), harness + ' agent: ' + clause);
    }
  });
  test('a clause deleted from the source is missing from all three carriers', () => {
    // The source-mutation pair, run inside the suite: delete one clause from a copy of method/, install,
    // and each of the three carriers loses it; the unmutated install above carries it in all three.
    const copy = sourceCopy();
    const clause = 'Do not dispatch `quality-assurance` before it is.';
    const skill = path.join(copy, 'skills', 'orchestration', 'SKILL.md');
    const text = fs.readFileSync(skill, 'utf8');
    assert.equal(text.split(clause).length - 1, 1);
    fs.writeFileSync(skill, text.replace(clause, ''));
    const home = methodHome();
    const r = home.run(['--mode=install', '--source=' + copy]);
    assert.equal(r.code, 0, r.out);
    assert.deepEqual(Object.entries(preGateCarriers(home)).filter(([, [rendered]]) => !rendered.includes(clause)).map(([h]) => h), ['claude-code', 'codex', 'kiro']);
  });
});

// Issue #564 (owner, 2026-11-23): published-voice carries a closed catalog of social-post formats, and
// funnel-review compares posts by its code. Drift checks over strings: they assert the rule is WRITTEN.
const PUBLISHED_VOICE = src('skills/published-voice/SKILL.md');
const CATALOG_HEADING = '## The social-post catalog — rule 26, five formats, and the digest is one of them';
/** The catalog section, raw, up to the next level-2 heading. */
function catalogSection() {
  const text = read(PUBLISHED_VOICE);
  const start = text.indexOf('\n' + CATALOG_HEADING + '\n');
  assert.ok(start >= 0, 'the catalog section is missing');
  const end = text.indexOf('\n## ', start + 1);
  return text.slice(start, end === -1 ? text.length : end);
}
const CATALOG_CLAUSES = [
  'Every LinkedIn or X post is drafted in exactly ONE format from the closed catalog below',
  'it never judges the merit of the owner\'s idea.',
  '**`F1` runs outside the rotation.**', '**Otherwise alternate `F2` and an `F3` variant.**',
  '**The code is recorded with every published post**', '**A post published with no code is `unlabelled`.**',
  '**A reviewer who disagrees with the idea has no finding.**', 'never originate a thesis to fill a rotation slot.',
  // The vehicle rule in full (agents-lead A2 on PR #573): the prohibition list, the surviving bounds, F2's question.
  '**What neither may do, ever:** call the thesis wrong, weak, obvious, unoriginal, risky or not ready; swap it for a '
    + 'stronger one; soften it to be safer; or add a counter-argument he did not make.',
  '**Three bounds survive the merit rule, because none of them is about merit:** *The subject is bounded*',
  'every rule about third-party property; and **fidelity to the source**',
  'a claim false against the source is still repaired',
  '**one thesis, the owner\'s**, stated in the first line, and **one question to the audience**, closing the post.',
  '**Poll positions he does not hold are the format, not a counter-argument:**',
  '**Today that comparison reads LinkedIn only:**',
];
// The pointers that make the drafting, reviewing and publishing actors reach rule 26.
const CATALOG_POINTERS = [
  ['agents/content-writer.md', '**Pick its format code first, from `published-voice` rule 26\'s closed catalog**'],
  ['agents/content-reviewer.md', '**On any social post, check its format code against `published-voice` rule 26**'],
  // The reviewer keeps the truth repair and the merit ban (agents-lead B2 and A5 on PR #573).
  ['agents/content-reviewer.md', 'Repair the vehicle, and a claim false against the source under ground 2;'],
  ['agents/content-reviewer.md', 'disagreeing with his idea is never a finding.'],
  ['skills/content-publishing/SKILL.md', '**Both posts of this pair are format `F1`, the article digest**'],
  ['skills/funnel-review/SKILL.md', '**never with a guessed code**'],
];
describe('the social-post format catalog', () => {
  test('the drafting, reviewing, publishing and funnel surfaces point at rule 26', () => {
    for (const [rel, clause] of CATALOG_POINTERS) assert.ok(flatten(read(src(rel))).includes(clause), rel + ': ' + clause);
  });
  test('the skill carries no open question to the owner about the goal', () => {
    assert.ok(!flatten(catalogSection()).includes('that is his to say'));
  });
  test('the catalog lists the five codes, one row each, with their link rule', () => {
    const rows = catalogSection().split('\n').filter((l) => /^\| `F[0-9a-z]+` \|/.test(l));
    assert.deepEqual(rows.map((l) => l.split('|')[1].trim()), ['`F1`', '`F2`', '`F3a`', '`F3b`', '`F3c`']);
    assert.ok(rows[0].includes('| yes,'), 'F1 carries the canonical link');
    for (const row of rows.slice(1)) assert.ok(row.includes('| no |'), row);
  });
  test('the rotation, the label and the vehicle rule are written', () => {
    const section = flatten(catalogSection());
    for (const clause of CATALOG_CLAUSES) assert.ok(section.includes(clause), clause);
  });
  test('the catalog names no consumer', () => {
    assert.deepEqual(catalogSection().split('\n').filter((l) => new RegExp(CONSUMER_WORDS.source, 'i').test(l)), []);
  });
  test('funnel-review reads the format code', () => {
    const rite = flatten(read(src('skills/funnel-review/SKILL.md')));
    for (const clause of ['**Each post figure carries the post\'s format code**', '`<metric>.<format>.<post>`',
      '**When the report compares posts, it compares them BY FORMAT CODE (mhw#564).**',
      '**`unlabelled` posts are reported as such and left out of every per-format comparison.**']) assert.ok(rite.includes(clause), clause);
  });
  test('the catalog reaches every agent harness carrier', () => {
    const home = methodHome();
    const r = home.run(['--mode=install']);
    assert.equal(r.code, 0, r.out);
    for (const rendered of ['.claude/skills/published-voice/SKILL.md', '.agents/skills/published-voice/SKILL.md', '.kiro/skills/published-voice/SKILL.md']) {
      const text = flatten(read(home.p(rendered)));
      for (const clause of CATALOG_CLAUSES) assert.ok(text.includes(clause), rendered + ': ' + clause);
    }
  });
});

// Issue #129 (owner, 2026-09-30 to 2026-10-01): the editorial harness writes the site as an ongoing book.
// published-voice carries rules 27–35 (the canonical clauses), content-publishing the visual lane, and
// new-issue the one-question route for missing visual direction. Drift checks over STRINGS: they assert the
// rules are WRITTEN and reach every carrier. Presence is not proof that a draft obeyed them.
/** @type {Array<[string, string[]]>} */
const ONGOING_BOOK = [
  ['skills/published-voice/SKILL.md', [
    // Rule 27: the mission, the situated chapter, beside the reader, the hope, no navigation, no house style.
    'Write the site as an ongoing book: each article is a situated chapter in an unfinished learning',
    'both audience tiers learn alongside him',
    'The hope that this work may someday help someone, as books have helped him, is stated conditionally, never as a claim.',
    '"Chapter" is an editorial relationship, not navigation architecture.',
    "no article's subject, imagery or tone becomes the house style",
    // Rule 28: the exact mark, its tense, the terminal sequence, real text, the same mark in both editions.
    'Every article ends with one article-specific open reflection set as a quotation, followed',
    'immediately by the fixed signature `THIS IS WHAT I THOUGHT · tadeumendonca.io`. The quotation changes',
    '`THIS IS WHAT I THOUGHT` is the exact English editorial mark, and its past tense is load-bearing:',
    'is never reused as a generic slogan',
    'The quotation and the signature exist as real text in the article, and the metadata carries equivalent real text',
    'in English, in the English and the Portuguese editions alike, as a brand signature. There is no translated mark',
    // Rule 29: the thesis and both boundaries.
    'new modern art.* Here "modern art" means the art of this computing moment',
    'language is the material; constraints are the form; models are the instruments; feedback is the composition; emergent behaviour is the work; Git is memory and provenance.',
    'Boundary 1 — it is his situated thesis, not a definition.',
    'Boundary 2 — it is never mandatory subject matter.',
    // Rule 30: the pair is required, function not scene, alignment, honesty, accessibility, the card, the posts.
    '**30. Every article publication carries a recurring two-image composition: a cover directly below the',
    'only an argument bridge in the body is optional.',
    'The recurring identity is the FUNCTION, never a scene.',
    'an image that sits in the right slot but does not carry the argument fails this rule',
    'where that confusion is plausible, the rendered piece labels it as an illustration',
    'A third party is never depicted in a way that implies unsupported attendance, relationship, endorsement, speech or stance.',
    "The cover supplies the source identity of the article's OG and social card.",
    "its prose introduces the cover and footer illustrations, connects their two functions to the article's argument, and identifies them as generative-AI illustrations",
    'remove the attachment plan and every image reference from the publication package; if the post copy stays complete and unchanged, it did not anticipate the illustrations.',
    // Rules 31–35: the five refinements.
    '**31. A globally established technical term keeps its canonical English form in every edition,',
    'It is a terminology rule, not a licence to leave ordinary prose untranslated',
    'introduced together with its canonical English expansion, where it enters the argument',
    'No locally invented translation replaces the expansion, and the expansion is never deferred to a glossary',
    "mention links to that person's LinkedIn profile — only when the profile is reliably identified and",
    'Never guess from a homonym, never infer identity from a search result',
    'No confirmed profile → the name stays text',
    'first substantive reference, close to the paragraph it supports, and its visible, accessible title',
    'Incidental links are never auto-embedded.',
    'never describe it as tracking-free without measured evidence',
    'This rule selects and places; it does not render.',
    'it promotes a sentence the surrounding prose already earned, never',
    'Move the conclusion once.',
    'never every quotable sentence',
    // The honest limit.
    'No clause here, and no hook anywhere, judges whether an image is truthful',
    'presence is not proof that a draft obeyed them.',
  ]],
  ['skills/content-publishing/SKILL.md', [
    '### 4a · The visual pair — brief, generation, committed assets',
    "The visual brief — one durable file per article, committed on the piece's branch in the consuming repository",
    'a provenance and honesty matrix classifying every material element as factual, symbolic or playful;',
    'committed before the held preview',
    'are product-side work, tracked there and not claimed by this method.',
    'A green manifest proves placement and never alignment',
    'The cover supplies the source identity of the per-article card.',
    'The held-preview read covers the images.',
    "Does the piece carry the ruler's ongoing-book rules, 27 to 35?",
    'then `THIS IS WHAT I THOUGHT · tadeumendonca.io` as the final line',
    "Each post's prose is revised to introduce the cover and the footer illustrations",
    'never promise simultaneous native-media and card rendering.',
    'None of the three proves another.',
    'No hook and no check decides whether a cover or a footer is truthful',
  ]],
  ['commands/new-issue.md', [
    'The visual direction, only when the source does not settle it',
    'Ask one question at a time, and only the one the source leaves open:',
  ]],
];
// The clauses rule 28 and rule 35 replaced; struck in place, so they must not be live text any more.
const ONGOING_BOOK_STRUCK = [
  'The EN wording, including its tense, is his creative call',
  'A themed article ends with the signature',
  'It cannot decide the EN wording',
  'deliberately leaves the English one to him',
  'A pull-quote is not available and must not be asked for',
  'The Portuguese edition is a separate locale decision, and this rule makes none.',
  'Where the sign-off sits relative to the footer visual is not ruled',
];
// The owner's decision of 2026-12-05 on #129 («Antes da imagem»): after the act, the warm sign-off, then the
// reflective footer image, then the open reflection as a quotation, then the mark as the last line.
const CLOSING_ORDER = ['the warm sign-off', 'the reflective footer image', 'the open reflection as a quotation',
  '`THIS IS WHAT I THOUGHT · tadeumendonca.io` as the last line'];
// The owner's decision of 2026-12-05 on #129 («Igual nas duas»): one English mark in both editions. The
// former Portuguese closing line, in its ruled form (with its full stop), and any Portuguese rendering of
// the mark must not be live text in the ruler or the lane. The line survives only inside struck spans and
// in the historical quotation of the 2026-07-30 record, which carries no full stop.
const PT_MARK = /Isso é o que eu penso\.|o que eu pensei/i;
describe('the ongoing book (#129)', () => {
  test('the canonical clauses are written (presence only: not proof that a draft obeyed them)', () => {
    for (const [rel, clauses] of ONGOING_BOOK) {
      const text = liveText(src(rel));
      for (const clause of clauses) assert.ok(text.includes(clause), rel + ': ' + clause);
    }
  });
  test('the contradicted signature and pull-quote clauses are struck, not live', () => {
    const text = liveText(PUBLISHED_VOICE);
    for (const clause of ONGOING_BOOK_STRUCK) assert.ok(!text.includes(clause), 'still live: ' + clause);
  });
  test('one English mark closes both editions: no Portuguese line and no translated mark is live', () => {
    for (const rel of ['skills/published-voice/SKILL.md', 'skills/content-publishing/SKILL.md']) {
      const hit = liveText(src(rel)).match(PT_MARK);
      assert.equal(hit, null, rel + ': a Portuguese signature is live again: ' + (hit && hit[0]));
    }
  });
  test('the closing order is stated in the decided order (written, not obeyed)', () => {
    const text = liveText(PUBLISHED_VOICE);
    const start = text.indexOf('The closing order, after the act:');
    assert.ok(start >= 0, 'the closing-order clause is missing');
    const clause = text.slice(start, text.indexOf('as the last line', start) + 'as the last line'.length);
    const at = CLOSING_ORDER.map((step) => clause.indexOf(step));
    assert.ok(at.every((i) => i >= 0), 'a step is missing: ' + JSON.stringify(at));
    assert.deepEqual([...at].sort((a, b) => a - b), at, 'the closing order is stated otherwise');
    assert.ok(text.includes('The sign-off comes before the image, never after it, and nothing follows the mark.'));
    assert.ok(liveText(src('skills/content-publishing/SKILL.md')).includes('the footer after the final substantive act and after the warm sign-off, before the terminal quotation and the mark'));
  });
  test('the content pair reaches the rules through its shared preloads, and no brief copies them', () => {
    for (const name of ['content-writer', 'content-reviewer']) {
      for (const skill of ['published-voice', 'content-publishing']) assert.ok(AGENTS[name].skills.includes(skill), name + ' preloads ' + skill);
      const brief = read(src('agents/' + name + '.md'));
      for (const copy of ['THIS IS WHAT I THOUGHT', 'Harness engineering is the new modern art']) assert.ok(!brief.includes(copy), name + ' copies ' + copy);
    }
  });
  test('the clauses reach every agent harness carrier (presence only)', () => {
    const home = methodHome();
    const r = home.run(['--mode=install']);
    assert.equal(r.code, 0, r.out);
    /** @type {Record<string, string[]>} */
    const carriers = {
      'skills/published-voice/SKILL.md': ['.claude/skills/published-voice/SKILL.md', '.agents/skills/published-voice/SKILL.md', '.kiro/skills/published-voice/SKILL.md'],
      'skills/content-publishing/SKILL.md': ['.claude/skills/content-publishing/SKILL.md', '.agents/skills/content-publishing/SKILL.md', '.kiro/skills/content-publishing/SKILL.md'],
      'commands/new-issue.md': ['.claude/commands/new-issue.md', '.agents/skills/new-issue/SKILL.md', '.kiro/skills/new-issue/SKILL.md'],
    };
    for (const [rel, clauses] of ONGOING_BOOK) {
      for (const rendered of carriers[rel]) {
        const text = flatten(read(home.p(rendered)));
        for (const clause of clauses) assert.ok(text.includes(clause), rendered + ': ' + clause);
      }
    }
  });
});

// Issue #439: the head the builder reported is the head under review, and nothing it started is still running.
// Drift checks over STRINGS, at the *written* level: they assert the rule is carried, never that a session followed it.
const HEAD_CHECK_HEADING = 'Before the gate: the head the builder reported is the head under review';
const HEAD_CHECK_CLAUSES = [
  "**Do not dispatch `quality-assurance` until the builder's reported head is the pull request's current head.**",
  'declares that no background process it started is still running',
  '**They differ, or the report names no head: do not dispatch the gate.**',
  '**The report does not declare that nothing it started is still running: do not dispatch the gate.**',
  'The SHA-pinned verdict and merge are unchanged',
  'Run this first, before the reader-facing phase below, so no copy artifact is posted at a head that moves.',
];
const BUILDER_CLAUSE = '**Your report of done names the full forty-character head your work is on, and declares that no background process you started is still running** (mhw#439).';
const BUILDER_BRIEFS = ['agents/developer.md', 'agents/content-writer.md'];

describe('the builder reports a head and nothing running', () => {
  test('the skill carries the head check before the gate', () => {
    const section = orchestrationSection('Review is routed by type');
    assert.ok(section.includes('### ' + HEAD_CHECK_HEADING + ' (#439)'));
    for (const clause of HEAD_CHECK_CLAUSES) assert.ok(section.includes(clause), clause);
  });
  test('every builder brief requires the head and the nothing-running declaration', () => {
    for (const rel of BUILDER_BRIEFS) assert.ok(liveText(src(rel)).includes(BUILDER_CLAUSE), rel);
  });
  test('the rule reaches every agent harness carrier of the skill and of each builder brief', () => {
    const home = methodHome();
    const r = home.run(['--mode=install']);
    assert.equal(r.code, 0, r.out);
    for (const [harness, [skill]] of Object.entries(preGateCarriers(home))) {
      for (const clause of HEAD_CHECK_CLAUSES) assert.ok(skill.includes(clause), harness + ': ' + clause);
    }
    for (const name of ['developer', 'content-writer']) {
      for (const [harness, rel] of [['claude-code', '.claude/agents/' + name + '.md'], ['codex', '.codex/agents/' + name + '.toml'], ['kiro', '.kiro/agents/' + name + '.json']]) {
        let text = read(home.p(rel));
        if (rel.endsWith('.toml')) text = parseToml(text).developer_instructions;
        else if (rel.endsWith('.json')) text = JSON.parse(text).prompt;
        assert.ok(flatten(text).includes(BUILDER_CLAUSE), harness + ' ' + name);
      }
    }
  });
});

describe('render', () => {
  /** @type {import('../helpers/method-home.js').Home} */
  let h;
  /** @type {{ code: number, out: string }} */
  let first;
  before(() => {
    h = methodHome();
    first = h.run(['--mode=install']);
  });

  test('install writes every target', () => {
    assert.equal(first.code, 0, first.out);
    for (const rel of allTargets()) assert.ok(fs.statSync(h.p(rel)).isFile(), rel);
    assert.ok(first.out.includes('METHOD  installed: ' + Object.keys(AGENTS).length + ' agents, ' + SKILLS.length + ' skills, ' + COMMANDS.length + ' commands'));
  });

  test('no method script is installed, and the summary says so (#489)', () => {
    // D9 of #470: the rites run mhw commands, so the scripts directory receives the documents a rite names
    // and nothing else.
    const dir = h.p(SCRIPTS_DIR);
    assert.deepEqual(filesUnder(dir).map((f) => path.relative(dir, f).split(path.sep).join('/')), DOCUMENTS);
    assert.ok(first.out.includes('; the documents its rites name in ' + dir + ' (no scripts: the rites run mhw commands)'), first.out.slice(-300));
  });

  test('every rendered file carries the stamp', () => {
    const missing = allTargets().filter((rel) => {
      const line = markerLine(h.p(rel));
      return !(line.includes(MARKER) && line.includes('; source: method/') && line.includes('; ' + STAMP + ';'));
    });
    assert.deepEqual(missing, []);
  });

  test('a Claude Code agent carries its tool list and preloads', () => {
    for (const [name, a] of Object.entries(AGENTS)) {
      const fm = frontMatter(h.p('.claude/agents/' + name + '.md'));
      assert.deepEqual(fm.filter((l) => l.startsWith('tools:')), ['tools: ' + (a.tools.length ? a.tools.join(', ') : '[]')], name);
      assert.deepEqual(fm.filter((l) => l.startsWith('disallowedTools:')), a.excluded.length ? ['disallowedTools: ' + a.excluded.join(', ')] : [], name);
      assert.deepEqual(fm.filter((l) => l.startsWith('  - ')).map((l) => l.trim().slice(2)), a.skills, name);
    }
  });

  test('a Kiro agent carries its tool list', () => {
    for (const [name, a] of Object.entries(AGENTS)) {
      const doc = JSON.parse(read(h.p('.kiro/agents/' + name + '.json')));
      /** @type {string[]} */
      const want = [];
      for (const t of a.tools) {
        const tag = t.startsWith('mcp__') ? '@' + t.slice(5) : KIRO[t];
        if (!want.includes(tag)) want.push(tag);
      }
      assert.deepEqual(doc.tools, want, name);
      // Kiro carries no deny floor, so nothing may be auto-approved (agents-lead lens, PR #94).
      assert.ok(!('allowedTools' in doc), name);
      assert.deepEqual(doc.excludedTools || [], a.excluded.map((t) => '@' + t.slice(5).split('__').slice(0, 1)[0] + '/' + t.slice(5).split('__').slice(1).join('__')), name);
      assert.deepEqual(doc.resources, a.skills.map((s) => asUri(h.p('.kiro/skills/' + s + '/SKILL.md'), process.platform)), name);
      // The URI is the one Node's own file-URL builder gives for these plain paths.
      assert.deepEqual(doc.resources, a.skills.map((s) => pathToFileURL(h.p('.kiro/skills/' + s + '/SKILL.md')).href), name);
    }
  });

  test('a Codex agent carries its tool list as an instruction', () => {
    for (const [name, a] of Object.entries(AGENTS)) {
      const doc = parseToml(read(h.p('.codex/agents/' + name + '.toml')));
      assert.equal(doc.name, name.replaceAll('-', '_'));
      const di = String(doc.developer_instructions);
      assert.ok(di.includes('Allowed tools for this agent: ' + (a.tools.length ? a.tools.join(', ') : 'none') + '.'), name);
      assert.ok(di.includes('carries no tool list'), name);
      assert.ok(di.includes("inherit the parent session's MCP"), name);
      assert.ok(!di.includes('the one native narrowing'), name);
      if (a.excluded.length) assert.ok(di.includes('Excluded tools, even within a granted server: ' + a.excluded.join(', ') + '.'), name);
      // #437: a Bash narrowed by a shell-allowlist counts as no writing tool, so the sandbox stays.
      const writes = a.tools.some((t) => ['Write', 'Edit'].includes(t) || (t === 'Bash' && !a.shell.length));
      assert.equal(doc.sandbox_mode, writes ? undefined : 'read-only', name);
      assert.equal(di.includes('Shell commands are limited to these prefixes: ' + a.shell.join(', ') + '.'), a.shell.length > 0, name);
      assert.equal(di.includes('the orchestrator hands you their raw output instead'), a.shell.length > 0, name);
    }
  });

  test('a shell-allowlist is narrowed natively in Kiro only (#437)', () => {
    for (const [name, a] of Object.entries(AGENTS)) {
      const doc = JSON.parse(read(h.p('.kiro/agents/' + name + '.json')));
      const claude = frontMatter(h.p('.claude/agents/' + name + '.md'));
      // Claude Code: plain Bash, measured not narrowed by a Bash(<prefix>:*) entry (ADR-0052)
      assert.ok(!claude.some((l) => l.includes('Bash(')), name);
      if (!a.shell.length) {
        assert.equal(doc.toolsSettings, undefined, name);
        assert.equal(doc.permissions, undefined, name);
        continue;
      }
      const bash = doc.toolsSettings.execute_bash;
      assert.equal(bash.denyByDefault, true, name);
      assert.equal(bash.autoAllowReadonly, false, name);
      const res = bash.allowedCommands.map((/** @type {string} */ p) => new RegExp(p));
      const allowed = (/** @type {string} */ c) => res.some((/** @type {RegExp} */ r) => r.test(c));
      for (const c of a.shell) {
        assert.ok(allowed(c), c);
        assert.ok(allowed(c + ' --repo o/r --limit 200 --json number,labels -s open -- x'), c);
      }
      assert.ok(allowed('git log --max-count=5 --format=%h %s'));
      assert.ok(allowed('gh issue list --repo o/r --state open --limit 200 --json number,title,labels,milestone,updatedAt'));
      assert.ok(allowed('git show 1a2b3c4:docs/loop-mode.md'));
      assert.ok(allowed('gh pr list --repo o/r -s open -L 200 -R o/r --json number,headRefName'));
      assert.ok(allowed('gh issue view 7 -c --repo o/r --json title,body,comments'));
      // The #635 lens: a read prefix must not auto-approve a program or a file write.
      const WRITES = ['git log --output=/x/f', 'git log --output /x/f', 'git show --output=/x/f HEAD', 'git log --oneline --output=f',
        'git ls-remote --upload-pack=mkdir p', 'git ls-remote --heads origin',
        'gh issue edit 1 --repo o/r --add-label x', 'gh issue create --title t', 'gh api repos/o/r/milestones -X POST',
        'git push origin main', 'gh issue list --repo o/r; gh issue close 1', 'gh issue list > f', 'gh pr view 1 | sh',
        'xgh issue list', 'gh issue listing', 'gh issue list $(id)', 'gh issue list  --repo o/r',
        // The #635 lens at a2184aa: quoting, a backslash and a tab bypassed a character blocklist.
        "git log '--output=q1'", 'git log \\--output=q2', 'git log --"output=q3"', 'git log -1\t--output=q4',
        'git log --format=*', 'git show HEAD?', 'git show HEAD~1', 'git log ---output=q5',
        // The #635 lens at be443c8: gh's jq and template programs print the environment (env.HOME measured).
        'gh issue list --json number --jq env', 'gh issue list --json number --jq=env', 'gh issue list --json number -q env',
        'gh issue list --json number -qenv', 'gh issue view 1 --json body --template=x', 'gh issue view 1 --json body --template x',
        'gh pr list --json number -t x', 'gh pr list --json number -tx', 'gh pr view 1 --json body -cq env', 'gh pr view 1 --json body -cqenv'];
      for (const c of WRITES) assert.ok(!allowed(c), name + ': ' + c);
      // V3, read the documented way: deny wins over allow; a glob '*' matches any run of characters.
      const glob = (/** @type {string} */ g) => new RegExp('^' + g.split('*').map((p) => p.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('[\\s\\S]*') + '$');
      const hits = (/** @type {any} */ r, /** @type {string} */ c) => r.match.some((/** @type {string} */ g) => glob(g).test(c))
        && !(r.exclude || []).some((/** @type {string} */ g) => glob(g).test(c));
      const v3 = (/** @type {string} */ c) => {
        const effects = doc.permissions.rules.filter((/** @type {any} */ r) => hits(r, c)).map((/** @type {any} */ r) => r.effect);
        return effects.includes('deny') ? 'deny' : effects.includes('allow') ? 'allow' : 'none';
      };
      for (const c of a.shell) assert.equal(v3(c + ' --repo o/r --json number'), 'allow', c);
      // the gh 'q' glob still lets the ordinary reads through (#635 lens)
      assert.equal(v3('gh issue list --repo o/r --json number,title,labels,milestone --limit 200 -L200 -s open'), 'allow');
      assert.equal(v3('gh pr list --repo o/r --json number,headRefName --state open'), 'allow');
      // V3 splits a compound command and parses spacing itself, so those two shapes are 2.x-only checks here;
      // and a V3 glob cannot name a literal '*', so that one is left to the 2.x allowlist (ADR-0052).
      for (const c of WRITES.filter((w) => !w.includes(';') && !w.includes('  ') && !w.includes('*'))) {
        assert.equal(v3(c), 'deny', name + ' V3: ' + c);
      }
      assert.deepEqual(doc.permissions.rules.map((/** @type {any} */ r) => [r.capability, r.effect]),
        [['shell', 'allow'], ['shell', 'deny'], ['shell', 'deny']], name);
    }
  });

  test('commands per agent harness', () => {
    for (const c of COMMANDS) {
      assert.ok(read(h.p('.agents/skills/' + c + '/agents/openai.yaml')).includes('\npolicy:\n  allow_implicit_invocation: false\n'));
      assert.ok(read(h.p('.agents/skills/' + c + '/SKILL.md')).includes('Owner-typed command $' + c));
      assert.ok(read(h.p('.kiro/skills/' + c + '/SKILL.md')).includes('Owner-typed command /' + c));
      // #196: argument-hint only on the plugin standard's allowlisted owner-typed commands.
      const hinted = !['prd-to-issues', 'new-prd', 'what-else', 'need-me', 'backlog-grooming', 'welcome', 'session-lessons', 'cleanup'].includes(c);
      assert.equal(frontMatter(h.p('.claude/commands/' + c + '.md')).join('\n').includes('argument-hint:'), hinted, c);
    }
  });

  test('the retired aliases an earlier install left are removed', () => {
    // #524: a home carrying the eight stamped alias files from an earlier release.
    const home = methodHome();
    assert.equal(home.run(['--mode=install']).code, 0);
    /** @type {Record<string, string>} */
    const planted = {};
    for (const [alias, target] of Object.entries(RETIRED_ALIASES)) {
      const where = 'method/commands/' + target + '.md';
      const md = '---\n# ' + marker(where, OTHER) + '\nname: "' + alias + '"\ndescription: "Deprecated name of ' + target + '."\n---\nold body\n';
      planted['.claude/commands/' + alias + '.md'] = md;
      planted['.agents/skills/' + alias + '/SKILL.md'] = md;
      planted['.agents/skills/' + alias + '/agents/openai.yaml'] = codexPolicy(where, OTHER);
      planted['.kiro/skills/' + alias + '/SKILL.md'] = md;
    }
    assert.equal(Object.keys(planted).length, 8);
    for (const [rel, text] of Object.entries(planted)) {
      fs.mkdirSync(path.dirname(home.p(rel)), { recursive: true });
      fs.writeFileSync(home.p(rel), text);
    }
    let r = home.run(['--mode=check']);
    assert.equal(r.code, 1, r.out);
    /** @param {string} s */
    const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    for (const rel of Object.keys(planted)) assert.match(r.out, new RegExp('^STALE   .*' + esc(home.p(rel)) + ': ', 'm'), rel);
    r = home.run(['--mode=install']);
    assert.equal(r.code, 0, r.out);
    for (const rel of Object.keys(planted)) {
      assert.match(r.out, new RegExp('^REMOVED .*' + esc(home.p(rel)) + ' ', 'm'), rel);
      assert.ok(!fs.existsSync(home.p(rel)), rel);
    }
    for (const alias of Object.keys(RETIRED_ALIASES)) {
      assert.ok(!fs.existsSync(home.p('.agents/skills/' + alias)), alias);
      assert.ok(!fs.existsSync(home.p('.kiro/skills/' + alias)), alias);
    }
    for (const target of Object.values(RETIRED_ALIASES)) {
      for (const rel of ['.claude/commands/' + target + '.md', '.agents/skills/' + target + '/SKILL.md', '.agents/skills/' + target + '/agents/openai.yaml', '.kiro/skills/' + target + '/SKILL.md']) {
        assert.ok(fs.statSync(home.p(rel)).isFile(), rel);
      }
    }
    assert.equal(home.run(['--mode=check']).code, 0);
  });

  test('an unstamped copy of a retired alias is left alone', () => {
    // A copy whose managed-by line was edited away is the owner's file: never removed, never reported.
    const home = methodHome();
    assert.equal(home.run(['--mode=install']).code, 0);
    const f = home.p('.claude/commands/new-idea.md');
    const text = '---\ndescription: "my own copy"\n---\nedited by hand\n';
    fs.writeFileSync(f, text);
    for (const mode of ['check', 'install']) {
      const r = home.run(['--mode=' + mode]);
      assert.equal(r.code, 0, r.out);
      assert.ok(!r.out.includes('new-idea'), mode);
    }
    assert.equal(fs.readFileSync(f, 'utf8'), text);
  });

  test('an unknown front-matter field stops the render', () => {
    // #524: the retired field, restored, is refused rather than ignored; so is any other unknown field.
    for (const [rel, extra, field] of [['commands/new-prd.md', 'deprecated-aliases:\n  - new-idea\n', 'deprecated-aliases'],
      ['skills/shell/SKILL.md', 'colour: blue\n', 'colour'], ['agents/developer.md', 'colour: blue\n', 'colour']]) {
      const copy = sourceCopy();
      const f = path.join(copy, ...rel.split('/'));
      fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('\n---\n', '\n' + extra + '---\n'));
      const home = methodHome();
      const r = home.run(['--mode=install', '--source=' + copy]);
      assert.equal(r.code, 2, rel + ' ' + r.out);
      assert.ok(r.out.includes('method/' + rel + ': unknown front matter field ' + field), r.out);
      assert.ok(!fs.existsSync(home.p('.claude/commands')), rel);
    }
  });

  test('skill front matter is what Codex and Kiro read', () => {
    for (const s of [...SKILLS, ...COMMANDS]) {
      const fm = frontMatter(h.p('.kiro/skills/' + s + '/SKILL.md'));
      assert.ok(fm.includes('name: ' + JSON.stringify(s)), s);
      const desc = fm.filter((l) => l.startsWith('description: '));
      assert.equal(desc.length, 1);
      assert.ok(Array.from(JSON.parse(desc[0].slice('description: '.length))).length <= 1024);
    }
  });

  test('check is clean, then names each difference', () => {
    const home = methodHome();
    assert.equal(home.run(['--mode=install']).code, 0);
    let r = home.run(['--mode=check']);
    assert.equal(r.code, 0, r.out);
    assert.equal(count(r.out, /^OK /gm), allTargets().length);
    // another commit's stamp on unchanged content -> STAMP; a content change -> DRIFT; absent -> MISSING
    const f1 = home.p('.claude/agents/developer.md');
    fs.writeFileSync(f1, fs.readFileSync(f1, 'utf8').replace(STAMP, OTHER));
    const f2 = home.p('.kiro/agents/developer.json');
    fs.writeFileSync(f2, fs.readFileSync(f2, 'utf8').replace('"read"', '"web"'));
    fs.unlinkSync(home.p('.agents/skills/shell/SKILL.md'));
    r = home.run(['--mode=check']);
    assert.equal(r.code, 1);
    assert.match(r.out, /^STAMP {3}.*[\\/]\.claude[\\/]agents[\\/]developer\.md: .*commit: fedcba98/m);
    assert.match(r.out, /^DRIFT {3}.*[\\/]\.kiro[\\/]agents[\\/]developer\.json/m);
    assert.match(r.out, /^MISSING .*[\\/]\.agents[\\/]skills[\\/]shell[\\/]SKILL\.md/m);
    r = home.run(['--mode=install']);
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /^RESTAMPED .*developer\.md/m);
    assert.equal(home.run(['--mode=check']).code, 0);
  });

  test('dry-run writes nothing', () => {
    const home = methodHome();
    const r = home.run(['--mode=dry-run']);
    assert.equal(r.code, 0, r.out);
    assert.deepEqual(home.files(), []);
    assert.equal(count(r.out, /^WOULD WRITE /gm), allTargets().length);
  });

  test('off by default, then kept current', () => {
    const home = methodHome();
    for (const mode of ['install', 'check', 'dry-run']) {
      const r = home.run(['--mode=' + mode], { optIn: false });
      assert.equal(r.code, 0, r.out);
      assert.ok(r.out.includes('METHOD  not installed'));
    }
    assert.deepEqual(home.files(), []);
    assert.equal(home.run(['--mode=install']).code, 0);
    const f = home.p('.claude/agents/developer.md');
    fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace(STAMP, OTHER));
    const r = home.run(['--mode=check'], { optIn: false }); // once present, it is checked without the flag
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /^STAMP {3}.*developer\.md/m);
  });

  test('the home argument wins over HOME', () => {
    // mhw install-windows (install.ps1 until #497; removed by #606) passed --home=<profile> so a HOME set on Windows was never written to.
    const home = methodHome();
    const other = methodHome('other');
    const r = home.run(['--mode=install', '--home=' + other.root]);
    assert.equal(r.code, 0, r.out);
    assert.ok(fs.statSync(other.p('.claude/agents/developer.md')).isFile());
    assert.deepEqual(home.files(), []);
  });

  test('an unmanaged file is refused and kept', () => {
    const home = methodHome();
    const mine = home.p('.claude/agents/developer.md');
    fs.mkdirSync(path.dirname(mine), { recursive: true });
    fs.writeFileSync(mine, "owner's own agent\n");
    const r = home.run(['--mode=install']);
    assert.equal(r.code, 3, r.out);
    assert.match(r.out, /REFUSE {2}.*developer\.md/);
    assert.equal(fs.readFileSync(mine, 'utf8'), "owner's own agent\n");
  });

  test('STALE and uninstall touch only method files', () => {
    const home = methodHome();
    assert.equal(home.run(['--mode=install']).code, 0);
    const stale = home.p('.claude/agents/retired-persona.md');
    fs.writeFileSync(stale, '---\n# ' + MARKER + '; source: method/agents/retired-persona.md; ' + STAMP + '; do not edit\n---\n');
    const other = home.p('.claude/commands/breaking-glass.md'); // install.sh's own managed file, not the method's
    fs.writeFileSync(other, '<!-- ' + MARKER + '; source: global/x; ' + STAMP + ' -->\n');
    const owner = home.p('.claude/skills/owner-skill/SKILL.md');
    fs.mkdirSync(path.dirname(owner), { recursive: true });
    fs.writeFileSync(owner, '---\nname: owner-skill\n---\n');
    let r = home.run(['--mode=check']);
    assert.equal(r.code, 1);
    assert.match(r.out, /^STALE {3}.*retired-persona\.md/m);
    assert.ok(!r.out.includes('breaking-glass'));
    assert.equal(home.run(['--mode=install']).code, 0);
    assert.ok(!fs.existsSync(stale));
    r = home.run(['--mode=uninstall'], { stamp: null, optIn: false });
    assert.equal(r.code, 0, r.out);
    for (const rel of allTargets()) assert.ok(!fs.existsSync(home.p(rel)), rel);
    assert.ok(fs.existsSync(other) && fs.existsSync(owner));
  });

  test('a script an earlier version installed is reported STALE and removed (#489)', () => {
    // The Issue's criterion: no method/scripts/*.py copy is installed, and one left by an earlier version
    // is removed on install and reported STALE by check, as are its siblings in the other carriers.
    const home = methodHome();
    assert.equal(home.run(['--mode=install']).code, 0);
    const dir = home.p(SCRIPTS_DIR);
    // Since #599 no document is installed there, so the directory is the earlier version's.
    fs.mkdirSync(dir, { recursive: true });
    const left = path.join(dir, 'milestone-read.py');
    fs.writeFileSync(left, '#!/usr/bin/env python3\n# ' + marker('method/scripts/milestone-read.py', OTHER) + '\nprint(1)\n', { mode: 0o700 });
    const hand = path.join(dir, 'my-tool.py');
    fs.writeFileSync(hand, 'print("mine")\n');
    let r = home.run(['--mode=check']);
    assert.equal(r.code, 1, r.out);
    assert.ok(r.out.includes('STALE   ' + left + ': rendered by an earlier method; install removes it'), r.out);
    assert.ok(!r.out.includes('my-tool.py'));
    r = home.run(['--mode=install']);
    assert.equal(r.code, 0, r.out);
    assert.ok(r.out.includes('REMOVED ' + left + ' (no longer in method/)'), r.out);
    assert.ok(!fs.existsSync(left));
    assert.ok(fs.existsSync(hand), 'a file without the managed-by line is the owner\'s');
    assert.equal(home.run(['--mode=check']).code, 0);
  });

  test('no store contract is installed since #599, and the rite names no installed document', () => {
    // Issue #181 AC1 installed the funnel-review store contract beside the scripts; #599 removed it with
    // `mhw funnel-review`, and the rite now carries the collection file's shape itself. The worklog
    // contract is read only by a test in this source tree.
    const scripts = h.p(SCRIPTS_DIR);
    assert.ok(fs.statSync(src('scripts/worklog-contract/README.md')).isFile());
    assert.ok(!fs.existsSync(src('scripts/funnel-review-contract')), 'the funnel-review contract is back in the source');
    assert.ok(!fs.existsSync(path.join(scripts, 'worklog-contract')), 'the worklog contract was installed');
    assert.ok(!fs.existsSync(path.join(scripts, 'funnel-review-contract')), 'a funnel-review contract was installed');
    assert.ok(!fs.existsSync(path.join(scripts, 'funnel-review.sh')));
    assert.ok(!read(src('skills/funnel-review/SKILL.md')).includes('{{method-scripts}}/'));
    const old = 'docs/funnel-review/' + 'README.md';
    const named = filesUnder(SOURCE).filter((f) => ['.md', '.sh', '.py', '.tsv'].includes(path.extname(f)) && read(f).includes(old));
    assert.deepEqual(named, [], "a method file still names the consumer store's README as the contract");
  });

  test('an installed document is not executable', { skip: !POSIX && 'POSIX file modes' }, () => {
    // ADR-0032, amendment 2026-10-16. No method file names a document since #599, so a source copy names one.
    const home = methodHome();
    const copy = sourceCopy('document-source');
    fs.mkdirSync(path.join(copy, 'scripts', 'probe-contract'));
    fs.writeFileSync(path.join(copy, 'scripts', 'probe-contract', 'README.md'), '# probe\n');
    fs.appendFileSync(path.join(copy, 'skills', 'funnel-review', 'SKILL.md'), '\nSee `{{method-scripts}}/probe-contract/README.md`.\n');
    const r = home.run(['--mode=install', '--source=' + copy]);
    assert.equal(r.code, 0, r.out);
    const installed = path.join(home.p(SCRIPTS_DIR), 'probe-contract', 'README.md');
    assert.ok(fs.statSync(installed).isFile(), 'the named document was not installed');
    assert.equal(fs.statSync(installed).mode & 0o111, 0);
  });

  test('a document through a symbolic link stops the render', { skip: !POSIX && 'symbolic links' }, () => {
    // ADR-0032, amendment 2026-10-16: a named document that is a symbolic link, or sits in a symlinked
    // directory, is not loaded, so the body naming it stops the render with nothing written.
    const outside = tempDir('outside');
    fs.writeFileSync(path.join(outside, 'README.md'), '# outside\n');
    for (const kind of ['file', 'directory']) {
      const home = methodHome();
      const copy = sourceCopy('link-source');
      if (kind === 'file') {
        fs.mkdirSync(path.join(copy, 'scripts', 'linked'));
        fs.symlinkSync(path.join(outside, 'README.md'), path.join(copy, 'scripts', 'linked', 'README.md'));
      } else {
        fs.symlinkSync(outside, path.join(copy, 'scripts', 'linked'), 'dir');
      }
      const rite = path.join(copy, 'skills', 'funnel-review', 'SKILL.md');
      fs.appendFileSync(rite, '\nSee `{{method-scripts}}/linked/README.md`.\n');
      const r = home.run(['--mode=install', '--source=' + copy]);
      assert.equal(r.code, 2, kind + ' ' + r.out);
      assert.ok(r.out.includes('linked/README.md names no file'), kind);
      assert.deepEqual(home.files(), [], kind);
    }
  });

  test('a shell-allowlist without Bash, or with a non-literal entry, is refused (#437)', () => {
    for (const [from, to, said] of [
      ['tools: "Read, Grep, Glob, Bash"', 'tools: "Read, Grep, Glob"', 'shell-allowlist needs Bash in tools'],
      [', git log,', ', git log.*,', 'invalid shell-allowlist entry'],
      [', git log,', ', git,', 'invalid shell-allowlist entry'],
    ]) {
      const home = methodHome();
      const copy = sourceCopy('bad-shell');
      const f = path.join(copy, 'agents', 'scrum-master.md');
      const text = fs.readFileSync(f, 'utf8');
      assert.ok(text.includes(from), from);
      fs.writeFileSync(f, text.replace(from, to));
      const r = home.run(['--mode=install', '--source=' + copy]);
      assert.equal(r.code, 2, r.out);
      assert.ok(r.out.includes(said), r.out);
      assert.deepEqual(home.files(), []);
    }
  });

  test('a source agent without tools is refused', () => {
    const home = methodHome();
    const copy = sourceCopy('bad-source');
    const f = path.join(copy, 'agents', 'developer.md');
    fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace(/^tools:.*\n/m, ''));
    const r = home.run(['--mode=install', '--source=' + copy]);
    assert.equal(r.code, 2, r.out);
    assert.ok(r.out.includes('tools must be declared'));
    assert.deepEqual(home.files(), []);
  });
});

describe('the harness token', () => {
  // #198: {{agent-harness}} is substituted per carrier writer, with the harness passed explicitly, and stops
  // the render anywhere but a command body.
  const COMMAND = { description: 'd', purpose: '', hint: '', where: 'method/commands/x.md', body: '\nThis copy is for {{agent-harness}}.\n' };

  test('each writer substitutes its own harness', () => {
    assert.ok(claudeCommand(COMMAND, STAMP, 'claude-code').includes('This copy is for claude-code.'));
    assert.ok(commandAsSkill(COMMAND, 'x', '$x', STAMP, 'codex').includes('This copy is for codex.'));
    assert.ok(commandAsSkill(COMMAND, 'x', '/x', STAMP, 'kiro').includes('This copy is for kiro.'));
    assert.throws(() => claudeCommand(COMMAND, STAMP, 'claude'), SourceError);
  });

  test('the rendered carriers differ only where the token was', () => {
    const home = methodHome();
    assert.equal(home.run(['--mode=install']).code, 0);
    for (const [rel, harness] of [['.claude/commands/handoff.md', 'claude-code'], ['.agents/skills/handoff/SKILL.md', 'codex'], ['.kiro/skills/handoff/SKILL.md', 'kiro']]) {
      const text = read(home.p(rel));
      assert.ok(!text.includes(HARNESS_TOKEN), rel);
      assert.ok(text.includes('rendered for the agent harness `' + harness + '`'), rel);
    }
  });

  test('the token in a skill or agent body stops the render', () => {
    for (const rel of ['skills/shell/SKILL.md', 'agents/developer.md']) {
      const copy = sourceCopy();
      fs.appendFileSync(path.join(copy, ...rel.split('/')), '\n{{agent-harness}}\n');
      const home = methodHome();
      const r = home.run(['--mode=install', '--source=' + copy]);
      assert.equal(r.code, 2, r.out);
      assert.ok(r.out.includes('{{agent-harness}} is for command bodies only'));
      assert.deepEqual(home.files(), [], rel);
    }
  });
});

describe('through the installer', { skip: !POSIX && 'POSIX only: the throwaway trees of this suite are POSIX; Windows (WSL or Git Bash since #606) is measured by the Git Bash leg of the windows job' }, () => {
  // mhw install-user (install.sh until #503) runs the method as its own step, with its own stamp, by the
  // node that runs mhw; uninstall removes it. The admin root is a throwaway directory, as every installer run here.
  /** @param {string} home @param {string[]} args */
  function installer(home, args) {
    const env = { PATH: harnessPath(), HOME: home, MHW_NODE: process.execPath, WORKSTATION_MANAGED_ROOT: path.join(home, '..', 'admin'), TMPDIR: path.join(home, '..', 'tmp') };
    fs.mkdirSync(env.TMPDIR, { recursive: true });
    const p = spawnSync(process.execPath, [path.join(ROOT, 'bin', 'mhw.js'), 'install-user', ...args, '--managed-root=' + env.WORKSTATION_MANAGED_ROOT], { env, encoding: 'utf8' });
    return { code: p.status, out: p.stdout + p.stderr, stdout: p.stdout };
  }

  test('install, check, uninstall', () => {
    const root = tempDir('installer');
    const home = path.join(root, 'home');
    fs.mkdirSync(home);
    let r = installer(home, []);
    assert.equal(r.code, 0, r.out);
    assert.ok(r.stdout.includes('METHOD  not installed'), r.out); // off by default until the plugin cutover
    assert.ok(!fs.existsSync(path.join(home, '.claude', 'agents', 'developer.md')));
    r = installer(home, ['--method']);
    assert.equal(r.code, 0, r.out);
    const source = /** @type {RegExpExecArray} */ (/^SOURCE {2}(.*)$/m.exec(r.stdout))[1];
    assert.ok(markerLine(path.join(home, '.kiro', 'agents', 'quality-assurance.json')).includes('; ' + source + ';'));
    assert.ok(r.stdout.includes('METHOD  installed: '));
    assert.ok(!fs.existsSync(path.join(home, SCRIPTS_DIR, 'milestone-read.py')));
    r = installer(home, ['--check']);
    assert.equal(r.code, 0, r.out);
    r = installer(home, ['--uninstall']);
    assert.equal(r.code, 0, r.out);
    assert.ok(!fs.existsSync(path.join(home, '.claude', 'agents', 'developer.md')));
    assert.ok(!fs.existsSync(path.join(home, '.codex', 'agents', 'developer.toml')));
  });

  test('the installer no longer edits the plugin settings', () => {
    // #206: install.sh --method renders the method and leaves an enabled tadeumendonca-skills plugin, and the
    // file holding it, exactly as they were.
    const root = tempDir('installer');
    const home = path.join(root, 'home');
    fs.mkdirSync(path.join(home, '.claude'), { recursive: true });
    fs.writeFileSync(path.join(home, '.claude', 'settings.json'), JSON.stringify({ enabledPlugins: { 'tadeumendonca-skills@tadeumendonca': true } }) + '\n');
    const r = installer(home, ['--method']);
    assert.equal(r.code, 0, r.out);
    assert.ok(r.stdout.includes('METHOD  installed: '));
    assert.ok(!r.stdout.includes('tadeumendonca-skills@tadeumendonca'));
    assert.equal(JSON.parse(fs.readFileSync(path.join(home, '.claude', 'settings.json'), 'utf8')).enabledPlugins['tadeumendonca-skills@tadeumendonca'], true);
    assert.deepEqual(filesUnder(home).filter((f) => f.endsWith('.pmhwc-plugin-backup')), [], 'nothing was retired, so no backup');
    assert.ok(!fs.existsSync(path.join(ROOT, 'global', 'method', 'plugin_retire.py')));
  });

  test('without node, the method step is skipped and says so', () => {
    const root = tempDir('installer');
    const home = path.join(root, 'home');
    fs.mkdirSync(home);
    const env = { PATH: harnessPath(), HOME: home, MHW_NODE: path.join(root, 'no-node'), WORKSTATION_MANAGED_ROOT: path.join(root, 'admin'), TMPDIR: root };
    const p = spawnSync(process.execPath, [path.join(ROOT, 'bin', 'mhw.js'), 'install-user', '--method', '--overlay=none', '--managed-root=' + path.join(root, 'admin')], { env, encoding: 'utf8' });
    assert.ok(p.stdout.includes('REFUSE  the working method (method/): MHW_NODE (' + env.MHW_NODE + ') is not an executable file; nothing written'), p.stdout + p.stderr);
    assert.ok(!fs.existsSync(path.join(home, '.claude', 'agents')));
  });
});

// Issue #567: the positioning-sync procedure is a method skill, so every agent harness runs the same steps.
// A rule that lived only in a consumer's private, untracked note reached no agent. These are drift checks
// over the skill's STRINGS: they assert the procedure is written, never that a session followed it.
describe('the positioning-sync skill', () => {
  const POSITIONING_SYNC = src('skills/positioning-sync/SKILL.md');
  test('it carries the procedure and its key clauses', () => {
    const text = flatten(read(POSITIONING_SYNC));
    for (const clause of [
      'a positioning change propagates to every public surface in one batch, or it does not propagate.',
      'a read-only connector cannot write a profile',
      'Nothing is typed or saved on any surface before his ok.',
      '**Headline coherent across surfaces**',
      '**Years of experience consistent**',
      '**Contact address consistent**',
      '**The portfolio points at existing, non-empty repositories**',
      '**No client name on any surface**',
      '## Choices and their trade-offs',
      '**All of this is an instruction.**',
      // The lens on PR #575: order, the single ask, the relay, the record step and the consumer's surface list.
      '**No browser write starts until every gated change in the batch has merged.**',
      'a held site merge holds the whole batch.',
      '**Put the whole batch to the owner as one activation**',
      '**His ok on the text is not merge authorisation**',
      '**it posts nothing. The main session relays that result verbatim onto the Issue**',
      '**The batch is every surface the consuming project\'s surfaces list in `<private-dir>` names**',
      // The owner's ruling on #567: no record of what shipped; the live surfaces are the truth.
      '**There is no record of what shipped (owner\'s ruling on #567).**',
      'the coherence check below reads them live.',
      // The lens at 29c3475 (A7, A8): the drafts are not a record, and step 4's prose carries the order.
      'The drafts in `<private-dir>` are a working location for his read, not a record; they are not updated to match what shipped.',
      'The main session writes the drafts, in an attended session, in `<private-dir>`',
      '**The professional-network profile.** Once steps 1 to 3 have merged,',
    ]) assert.ok(text.includes(clause), clause);
    // A9: a blank line keeps the no-record ruling out of step 6's list item.
    assert.ok(read(POSITIONING_SYNC).includes('with the new positioning.\n\n**There is no record of what shipped'), 'the ruling renders inside step 6');
    const rows = read(POSITIONING_SYNC).split('\n').filter((l) => /^\| \d+ \|/.test(l));
    assert.deepEqual(rows.map((l) => l.split('|')[2].trim()), ['gated', 'gated', 'gated', 'browser', 'browser', 'browser'],
      'gated steps come before browser writes, and no record step follows them');
    // A record of what shipped, by any of its likely wordings: a copy step, a write-back to what shipped,
    // or live text written into the private directory. The one negated sentence above is removed first.
    const negated = 'they are not updated to match what shipped.';
    assert.deepEqual(text.replace(negated, '').match(
      /canonical[- ]copy|record step|update the record|(?:updated?|copied|written|brought) (?:back )?to (?:match )?what (?:actually )?shipped|to what (?:actually )?shipped|(?:update|write|copy)[^.]*<private-dir>[^.]*live text|live text[^.]*into[^.]*<private-dir>/gi) || [], [],
      'a step that keeps a record of what shipped is back');
  });
  test('it points at the skills that own the rest instead of restating them', () => {
    const text = read(POSITIONING_SYNC);
    for (const skill of ['published-voice', 'content-publishing', 'orchestration', 'merge-authority']) {
      assert.ok(text.includes('the `' + skill + '` skill'), skill);
    }
  });
  test('it names no consumer', () => {
    assert.deepEqual(read(POSITIONING_SYNC).split('\n').filter((l) => new RegExp(CONSUMER_WORDS.source, 'i').test(l)), []);
  });
  test('product-lead points at it', () => {
    const text = read(src('agents/product-lead.md'));
    assert.equal(count(text, /the `positioning-sync` skill/g), 2);
    assert.ok(!text.includes('and a sync playbook'));
  });
});

// Issue #578: product-lead keeps its method-wide core in the method, and a consuming project's market
// side (positioning, career, cross-surface sync, the route generator the sweep runs) is a rule in that
// project's own root brief. The brief names no consumer path, name or private directory. The method's
// own repository and its plugin mirror are not consumers (ADR-0061), so they are masked before the scan.
// Drift checks over STRINGS, at the *written* level: they cannot tell whether a project's rule exists.
const PRODUCT_LEAD = 'agents/product-lead.md';
const MARKET_CONSUMER = new RegExp(CONSUMER_WORDS.source + String.raw`|routes\.mjs|positioning\.md|surfaces\.md|cloudfront|linkedin`, 'i');
const METHOD_REPOS = /\btedeuxx\/mhw\b|(?:\btedeuxx\/)?\btadeumendonca-skills\b/gi;
/** Lines that name a consumer, after the method's own repositories are masked. CRLF-safe. @param {string} text */
const consumerLines = (text) => text.split(/\r?\n/).map((l) => l.replace(METHOD_REPOS, '')).filter((l) => MARKET_CONSUMER.test(l));

describe('product-lead: the core stays, the market side is the project\'s (#578)', () => {
  test('the brief names no consumer path, name or private directory', () => {
    assert.deepEqual(consumerLines(read(src(PRODUCT_LEAD))), []);
  });
  test('the scan is calibrated: each consumer form is caught, the method repositories are not', () => {
    for (const hit of ['The boundary is `tadeumendonca-io`.', 'in `-io` as well', 'read `.brand/` first',
      '`apps/fed/scripts/routes.mjs`', 'Read `positioning.md` and `surfaces.md`', 'his CloudFront logs',
      'posting to LinkedIn']) {
      assert.equal(consumerLines(hit).length, 1, hit);
    }
    assert.equal(consumerLines('the boundary is `tadeumendonca-io`\r\nnext line').length, 1, 'CRLF');
    for (const clean of ['`tedeuxx/mhw` is the source; `tedeuxx/tadeumendonca-skills` is its mirror',
      'https://github.com/tedeuxx/mhw/issues/437', 'the plugin mirror `-skills`']) {
      assert.deepEqual(consumerLines(clean), [], clean);
    }
  });
  test('the core is still there', () => {
    const text = read(src(PRODUCT_LEAD));
    for (const clause of ['## The one thing you can block, stated before anything else',
      '# PART ONE — TRUTH. BLOCKING when the finding asserts that something published is FALSE.',
      '## You hold a browser — the ITERATION-CLOSE REGRESSION SWEEP of the live site (#355)',
      'Write it to **`docs/iteration-sweep/<iteration>.md`** in the consuming repository',
      '## Your verdict — exactly one, from the vocabulary that matches the invocation']) {
      assert.ok(text.includes(clause), clause);
    }
  });
  test('the market side is pointed at, not carried', () => {
    const text = read(src(PRODUCT_LEAD));
    assert.ok(text.includes("# PART THREE — THE MARKET SIDE IS THE PROJECT'S. Read its rule; the method carries none."));
    assert.ok(text.includes('*"no market rule in this project\'s brief"*'));
    // Needles, case-insensitive, for the career audit's vocabulary that left with PART THREE. Strings, not
    // meaning: a market rule reworded past every needle passes. The content-stream section is skipped: it
    // names the classes nobody reads on that lane, and it moves with the content lane (#577).
    const start = text.indexOf('## Your scope on the content stream');
    const end = text.indexOf('\n## ', start + 1);
    assert.ok(start > 0 && end > start, 'content-stream section found');
    const outside = text.slice(0, start) + text.slice(end);
    for (const gone of [/# PART THREE — CAREER/i, /the product IS the owner's presence/i, /hiring[- ]manager/i,
      /machine screens?/i, /\bATS\b/, /keyword fit/i, /target roles?/i, /evidence proximity/i,
      /the market that hires/i, /positioning (?:change|source|layer|is not landing)/i, /track record of the owner/i]) {
      assert.ok(!gone.test(outside), String(gone));
    }
  });
  test('no method file dispatches product-lead for the market half unconditionally', () => {
    const newIssue = read(src('commands/new-issue.md'));
    assert.ok(!newIssue.includes('**It also holds the market'), 'new-issue');
    assert.ok(newIssue.includes('only where the project\'s root brief gives it one'), 'new-issue');
    assert.ok(read(src('skills/sprint-review/SKILL.md')).includes("named in the consuming project's own root brief"), 'sprint-review');
    assert.ok(read(src('skills/positioning-sync/SKILL.md')).includes("**It runs only in a project whose root brief gives `product-lead` the market side (mhw#578).**"), 'positioning-sync');
    assert.ok(read(src('skills/funnel-review/SKILL.md')).includes('**In a project with no such rule, do not dispatch it for this rite: say so.**'), 'funnel-review');
  });
  test('sibling briefs describe the market side as conditional', () => {
    const techLead = read(src('agents/tech-lead.md'));
    assert.ok(!techLead.includes('which holds both the product and the market side'), 'tech-lead description');
    assert.ok(!/It argues from what the\s+reader and the market need;/.test(techLead), 'tech-lead peer');
    assert.ok(!read(src('agents/agents-lead.md')).includes("`product-lead`'s boundary is `tadeumendonca-io`"), 'agents-lead');
  });
  test('an orchestrator-loaded surface says to name the root brief in the dispatch', () => {
    const flat = (/** @type {string} */ s) => s.replace(/\s+/g, ' ');
    assert.ok(flat(read(src('skills/orchestration/SKILL.md'))).includes("Where the consuming project's root brief carries a market rule for it (mhw#578), name that brief's path and section in the dispatch;"), 'orchestration');
    assert.ok(flat(read(src('commands/new-issue.md'))).includes("When you want the market half, name the project's root-brief path and its market section in the `product-lead` dispatch."), 'new-issue');
  });
});
