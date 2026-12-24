// The content lane left the method (#577; ADR-0066). Two things are held here:
//   1. the method ships none of the six names, and every method file that still names one carries the
//      content-lane note, with each site that routes work to the lane conditional on the project carrying it;
//   2. a user-level copy an earlier release left goes, with a copy of it beside it, and the project that uses the
//      lane keeps its own (#700); an uninstall leaves no copy in place and no record behind.
// Every run is on throwaway directories under the OS temporary directory: no real configuration is read or
// written. The rules in (1) are checked as WRITTEN text, never as what a session does.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { methodHome, sourceCopy, read, filesUnder, flatten, SOURCE, ROOT } from '../helpers/method-home.js';
import { LEFT_THE_METHOD } from '../../src/render/method.js';

const AGENTS = ['content-writer', 'content-reviewer'];
const SKILLS = ['published-voice', 'content-publishing', 'positioning-sync', 'funnel-review'];
const LANE = [...AGENTS, ...SKILLS];
const NAMES = new RegExp('(' + LANE.join('|') + ')');
// Two sentences of the note, whatever the rest says about where a project keeps its own.
const NOTE = ['`positioning-sync` and `funnel-review` are not shipped by the method.',
  'Where the project carries no content lane, none of them exists: do not dispatch or load one, and say so.'].map(flatten);
const CONDITION = 'where the project carries a content lane';
const rel = (/** @type {string} */ f) => path.relative(SOURCE, f).split(path.sep).join('/');

describe('the method ships no content lane (#577)', () => {
  test('the six names are gone from method/ and the renderer declares exactly them as having left', () => {
    for (const a of AGENTS) assert.ok(!fs.existsSync(path.join(SOURCE, 'agents', a + '.md')), a + ' is back in method/agents');
    for (const s of SKILLS) assert.ok(!fs.existsSync(path.join(SOURCE, 'skills', s)), s + ' is back in method/skills');
    assert.deepEqual([...LEFT_THE_METHOD].sort(), [...LANE].sort());
  });

  test('a fresh render writes none of them into any carrier', () => {
    const h = methodHome();
    const r = h.run(['--mode=install']);
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /METHOD {2}installed: 6 agents, 32 skills \(11 typed by the user as \/<name>\)/); // #757 added copy-review
    for (const f of h.files()) assert.doesNotMatch(path.basename(f) === 'SKILL.md' ? path.basename(path.dirname(f)) : path.basename(f), NAMES, f);
  });

  test('every method file that names one carries the content-lane note', () => {
    const naming = filesUnder(SOURCE).filter((f) => f.endsWith('.md') && NAMES.test(read(f)));
    assert.ok(naming.length >= 10, 'the sweep found ' + naming.length + ' files; its pattern is dead');
    const missing = naming.filter((f) => !NOTE.every((n) => flatten(read(f)).includes(n))).map(rel);
    assert.deepEqual(missing, []);
  });

  // The sites that route work to the lane: each line must carry the condition, so the method never sends a
  // dispatch, a stage or a rite to a name the project may not ship.
  const SITES = /** @type {Array<[string, string]>} */ ([
    ['skills/workflow/SKILL.md', '| `content` | where the project carries a content lane: its'],
    ['skills/workflow/SKILL.md', '| ready → **in progress** | `content` |'],
    ['skills/workflow/SKILL.md', '| in progress → **drafted** | `content` only |'],
    ['skills/workflow/SKILL.md', '| `content` | `product-lead` · '],
    ['skills/workflow/SKILL.md', '**The order is `/sprint-review` → `/funnel-review`'],
    ['skills/workflow/SKILL.md', '`sprint-review`, `funnel-review` (a project-level rite'],
    ['skills/sprint-retrospective/SKILL.md', 'consultation could not read. The full order is `/sprint-review` → `/funnel-review`'],
    ['skills/sprint-retrospective/SKILL.md', '**This rite is the consolidation point** because it runs after `/sprint-review` and, where the project'],
    ['skills/sprint-planning/SKILL.md', 'funnel candidates open in docs/funnel-review/: <n>'],
    ['skills/new-issue/SKILL.md', '`/sprint-retrospective`, `/funnel-review`'],
    ['agents/developer.md', '- **You do not build `content`-typed Issues.** That is `content-writer`\'s, where the project carries a'],
  ]);
  for (const [file, needle] of SITES) {
    test('routing site is conditional: ' + file + ' — ' + needle.slice(0, 40), () => {
      const text = read(path.join(SOURCE, file));
      const at = text.indexOf(needle);
      assert.ok(at >= 0, 'site gone: ' + needle);
      // The site's own line, plus its continuation line where the site wraps.
      const end = text.indexOf('\n', text.indexOf('\n', at) + 1);
      assert.ok(flatten(text.slice(at, end < 0 ? undefined : end)).includes(CONDITION), file + ': ' + needle + ' lost its condition');
    });
  }

  test('the rites the closing order names are conditional, and the retrospective skips a missing funnel rite', () => {
    const retro = flatten(read(path.join(SOURCE, 'skills/sprint-retrospective/SKILL.md')));
    assert.ok(retro.includes('Elsewhere there is no `/funnel-review` to run: skip it, say so in the report, and start step 1.'));
    const planning = flatten(read(path.join(SOURCE, 'skills/sprint-planning/SKILL.md')));
    assert.ok(planning.includes('*"funnel candidates: none — the project carries no content lane"*'));
    assert.ok(!planning.includes('`skills/funnel-review/SKILL.md` defines the shape'));
  });
});

/** A method source that still ships synthetic stand-ins for the six names (the release before #577). */
function oldSource() {
  const src = sourceCopy('old');
  addLane(src);
  return src;
}

/** Synthetic stand-ins of the lane, in the method format, under dir/{agents,skills}. @param {string} dir */
function addLane(dir) {
  fs.mkdirSync(path.join(dir, 'agents'), { recursive: true });
  for (const s of SKILLS) {
    fs.mkdirSync(path.join(dir, 'skills', s), { recursive: true });
    fs.writeFileSync(path.join(dir, 'skills', s, 'SKILL.md'),
      '---\nname: ' + s + '\ndescription: A stand-in for the test. Use when the test asks.\nuser-invocable: false\npurpose: "stand-in"\n---\nBody.\n');
  }
  for (const a of AGENTS) {
    fs.writeFileSync(path.join(dir, 'agents', a + '.md'),
      '---\nname: ' + a + '\ndescription: A stand-in for the test.\npurpose: "stand-in"\ntools: Read, Grep\nskills:\n  - published-voice\n  - shell\n---\nBody.\n');
  }
}

/** @param {string} f @param {string} text */
function put(f, text) {
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, text);
}

/** Every user-level file of a name that left the method in the home, copies aside. @param {ReturnType<typeof methodHome>} h */
const laneFiles = (h) => h.files().filter((f) => {
  const n = path.basename(f) === 'SKILL.md' ? path.basename(path.dirname(f)) : path.basename(f).replace(/\.md$/, '');
  return LANE.includes(n);
});
const share = (/** @type {ReturnType<typeof methodHome>} */ h) => path.join(h.root, '.local', 'share', 'personal-multi-harness-workstation-configuration', 'method');

describe('a user-level copy an earlier release left (#700)', () => {
  /** A home an earlier release left the lane in, its two records of projects included. */
  function earlier() {
    const h = methodHome();
    assert.equal(h.run(['--mode=install', '--source=' + oldSource()]).code, 0);
    fs.writeFileSync(path.join(share(h), 'project-moves.json'), '{"projects": ["/synthetic"]}\n');
    return h;
  }

  test('install removes each copy, keeps what it held beside it, and says who keeps its own; a second run says nothing', () => {
    const h = earlier();
    const before = laneFiles(h);
    assert.equal(before.length, LANE.length, before.join('\n'));
    const text = new Map(before.map((f) => [f, read(f)]));
    const c = h.run(['--mode=check']);
    assert.equal(c.code, 1, 'check names them as drift\n' + c.out);
    for (const f of before) assert.ok(c.out.includes(f), c.out);
    assert.deepEqual(laneFiles(h), before, 'check removes nothing');
    const r = h.run(['--mode=install']);
    assert.equal(r.code, 0, r.out);
    assert.deepEqual(laneFiles(h), [], r.out);
    for (const f of before) {
      const said = r.out.split('\n').find((l) => l.startsWith('LEFT') && l.includes(f)) || r.out.split('\n').find((l) => l.includes(f)) || '';
      assert.match(said, /a project that uses it keeps its own in its \.claude directory/, f + '\n' + r.out);
      const kept = h.files().filter((x) => x.startsWith(f + '.pmhwc-backup'));
      assert.equal(kept.length, 1, 'one copy of ' + f);
      assert.equal(read(kept[0]), text.get(f));
      if (process.platform !== 'win32') assert.equal(fs.statSync(kept[0]).mode & 0o777, 0o600);
    }
    assert.ok(!fs.existsSync(path.join(share(h), 'project-moves.json')), r.out);
    assert.equal(h.run(['--mode=check']).code, 0);
    const again = h.run(['--mode=install']);
    assert.doesNotMatch(again.out, NAMES);
  });

  test('uninstall leaves no copy in place and no record', () => {
    const h = earlier();
    const r = h.run(['--mode=uninstall']);
    assert.equal(r.code, 0, r.out);
    assert.deepEqual(laneFiles(h), []);
    assert.ok(!fs.existsSync(path.join(share(h), 'project-moves.json')), r.out);
  });

  test('a file of the same name that mhw did not write is the owner\'s: it stays', () => {
    const h = methodHome();
    put(h.p('.claude/agents/content-writer.md'), '---\nname: content-writer\n---\nmine\n');
    const r = h.run(['--mode=install']);
    assert.equal(read(h.p('.claude/agents/content-writer.md')), '---\nname: content-writer\n---\nmine\n', r.out);
  });

  test('the renderer takes no project: the argument is refused', () => {
    const h = methodHome();
    const r = h.run(['--mode=install', '--project=' + h.root]);
    assert.equal(r.code, 2, r.out);
    assert.deepEqual(h.files(), []);
  });
});

test('the ADR records the six names and that a project keeps its own', () => {
  const adr = fs.readdirSync(path.join(ROOT, 'docs', 'adr')).find((f) => f.startsWith('0066-'));
  assert.ok(adr, 'no ADR-0066');
  const text = flatten(read(path.join(ROOT, 'docs', 'adr', /** @type {string} */ (adr))));
  assert.ok(text.includes('- **Status:** ~~proposed~~ accepted')); // ratified 2026-12-19 (#692)
  for (const n of LANE) assert.ok(text.includes('`' + n + '`'), n);
  assert.ok(text.includes('a project that uses the lane keeps its own files in its `.claude/`'));
});
