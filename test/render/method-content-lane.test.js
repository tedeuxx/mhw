// The content lane left the method for project level (#577; ADR-0066). Two things are held here:
//   1. the method ships none of the six names, and every method file that still names one carries the
//      content-lane note, with each site that routes work to the lane conditional on the project carrying it;
//   2. the install order: a user-level copy of a moved name stays (HELD) until a project copy is in place,
//      and a user-level uninstall leaves no copy and no record behind.
// Every run is on throwaway directories under the OS temporary directory: no real configuration is read or
// written. The rules in (1) are checked as WRITTEN text, never as what a session does.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { methodHome, sourceCopy, tempDir, read, filesUnder, flatten, SOURCE, ROOT } from '../helpers/method-home.js';
import { MOVED_TO_PROJECT } from '../../src/render/method.js';

const AGENTS = ['content-writer', 'content-reviewer'];
const SKILLS = ['published-voice', 'content-publishing', 'positioning-sync', 'funnel-review'];
const MOVED = [...AGENTS, ...SKILLS];
const NAMES = new RegExp('(' + MOVED.join('|') + ')');
const NOTE = flatten('**The content lane is project-level (mhw#577).** `content-writer`, `content-reviewer`, `published-voice`, '
  + '`content-publishing`, `positioning-sync` and `funnel-review` are not shipped by the method. A project that carries the lane '
  + 'renders them from its own `.mhw/method/` with `mhw install --project=<dir>`. **A project carries the content lane when its '
  + 'own `.mhw/method/` carries these files**; a user-level copy still `HELD` from an older install does not count. Where the '
  + 'project carries no content lane, none of them exists: do not dispatch or load one, and say so.');
const CONDITION = 'where the project carries a content lane';
const rel = (/** @type {string} */ f) => path.relative(SOURCE, f).split(path.sep).join('/');

describe('the method ships no content lane (#577)', () => {
  test('the six names are gone from method/ and the renderer declares exactly them as moved', () => {
    for (const a of AGENTS) assert.ok(!fs.existsSync(path.join(SOURCE, 'agents', a + '.md')), a + ' is back in method/agents');
    for (const s of SKILLS) assert.ok(!fs.existsSync(path.join(SOURCE, 'skills', s)), s + ' is back in method/skills');
    assert.deepEqual([...MOVED_TO_PROJECT.keys()].sort(), [...MOVED].sort());
    for (const n of MOVED) assert.equal(MOVED_TO_PROJECT.get(n), 577);
  });

  test('a fresh render writes none of them into any carrier', () => {
    const h = methodHome();
    const r = h.run(['--mode=install']);
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /METHOD {2}installed: 6 agents, 16 skills, 12 commands/); // #698 merged five skills into three
    for (const f of h.files()) assert.doesNotMatch(path.basename(f) === 'SKILL.md' ? path.basename(path.dirname(f)) : path.basename(f), NAMES, f);
  });

  test('every method file that names one carries the content-lane note', () => {
    const naming = filesUnder(SOURCE).filter((f) => f.endsWith('.md') && NAMES.test(read(f)));
    assert.ok(naming.length >= 10, 'the sweep found ' + naming.length + ' files; its pattern is dead');
    const missing = naming.filter((f) => !flatten(read(f)).includes(NOTE)).map(rel);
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
    ['commands/new-issue.md', '`/sprint-retrospective`, `/funnel-review`'],
    ['agents/scrum-master.md', 'rounds, where the project carries a content lane. You may select either as a `stage:` only there'],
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
      '---\nname: ' + s + '\ndescription: A stand-in for the test. Use when the test asks.\npurpose: "stand-in"\n---\nBody.\n');
  }
  for (const a of AGENTS) {
    fs.writeFileSync(path.join(dir, 'agents', a + '.md'),
      '---\nname: ' + a + '\ndescription: A stand-in for the test.\npurpose: "stand-in"\ntools: Read, Grep\nskills:\n  - published-voice\n  - shell\n---\nBody.\n');
  }
}

/** A consuming project that carries the lane in .mhw/method/. */
function consumer() {
  const dir = tempDir('consumer');
  addLane(path.join(dir, '.mhw', 'method'));
  return dir;
}

/** Every user-level file of a moved name in the home. @param {ReturnType<typeof methodHome>} h */
const movedUserFiles = (h) => h.files().filter((f) => {
  const n = path.basename(f) === 'SKILL.md' ? path.basename(path.dirname(f)) : path.basename(f).replace(/\.(md|toml|json)$/, '');
  return MOVED.includes(n);
});

/** A Codex home that trusts the project, so the Codex hold (#576) does not mask the one under test. @param {string} dir */
function trusting(dir) {
  const codexHome = tempDir('codex');
  fs.writeFileSync(path.join(codexHome, 'config.toml'), '[projects."' + dir.replaceAll('\\', '\\\\') + '"]\ntrust_level = "trusted"\n');
  return { CODEX_HOME: codexHome };
}

describe('the install order of a moved name (#577, criterion 3)', () => {
  test('installing the release before the project copy exists removes no copy of the lane: each is HELD', () => {
    const h = methodHome();
    assert.equal(h.run(['--mode=install', '--source=' + oldSource()]).code, 0);
    const before = movedUserFiles(h);
    assert.equal(before.length, AGENTS.length * 3 + SKILLS.length * 3, before.join('\n'));
    const r = h.run(['--mode=install']);
    assert.equal(r.code, 0, r.out);
    assert.deepEqual(movedUserFiles(h), before, 'a user copy of the lane was removed with no project copy in place\n' + r.out);
    for (const f of before) assert.ok(r.out.includes('HELD    ' + f + ': '), f + ' not reported HELD\n' + r.out);
    assert.match(r.out, /content-writer moved to project level \(mhw#577\)/);
    assert.ok(!r.out.includes('REMOVED'), r.out);
    // check reports the same holds, and they do not fail it.
    const c = h.run(['--mode=check']);
    assert.equal(c.code, 0, c.out);
    assert.match(c.out, /HELD {4}.*funnel-review/);
  });

  test('the project install writes the project copies first, then removes the user copies, and records the project', () => {
    const h = methodHome();
    const dir = consumer();
    const env = trusting(dir);
    assert.equal(h.run(['--mode=install', '--source=' + oldSource()], { env }).code, 0);
    assert.equal(h.run(['--mode=install'], { env }).code, 0);
    const held = movedUserFiles(h).concat(filesUnder(env.CODEX_HOME).filter((f) => /content-(writer|reviewer)\.toml$/.test(f)));
    assert.equal(held.length, AGENTS.length * 3 + SKILLS.length * 3, held.join('\n'));
    const r = h.run(['--mode=install', '--project=' + dir], { env });
    assert.equal(r.code, 0, r.out);
    assert.deepEqual(movedUserFiles(h), [], r.out);
    assert.deepEqual(filesUnder(env.CODEX_HOME).filter((f) => /content-(writer|reviewer)\.toml$/.test(f)), [], r.out);
    const lines = r.stdout.split('\n');
    const lastWrote = Math.max(...lines.map((l, i) => (l.startsWith('WROTE') && l.includes(dir) ? i : -1)));
    for (const f of held) {
      const i = lines.findIndex((l) => l === 'REMOVED ' + f + ' (no longer in method/)');
      assert.ok(i > lastWrote, f + ' removed before the project copies were written\n' + r.out);
    }
    assert.ok(fs.existsSync(path.join(dir, '.claude', 'agents', 'content-writer.md')));
    assert.ok(fs.existsSync(path.join(dir, '.agents', 'skills', 'funnel-review', 'SKILL.md')));
    const record = path.join(h.root, '.local', 'share', 'personal-multi-harness-workstation-configuration', 'method', 'project-moves.json');
    assert.deepEqual(JSON.parse(read(record)), { projects: [dir] });
    // A later run without --project reads the record and holds nothing, removes nothing.
    const later = h.run(['--mode=install'], { env });
    assert.equal(later.code, 0, later.out);
    assert.doesNotMatch(later.out, /HELD|REMOVED/);
  });

  test('a user copy of a moved name is removed only when its own carrier\'s project copy is there', () => {
    const h = methodHome();
    const dir = consumer();
    const env = trusting(dir);
    assert.equal(h.run(['--mode=install', '--source=' + oldSource()], { env }).code, 0);
    assert.equal(h.run(['--mode=install', '--project=' + dir], { env }).code, 0);
    // The record names the project; a user copy written again by an old release is removed only while the
    // project still carries the counterpart in the same carrier.
    assert.equal(h.run(['--mode=install', '--source=' + oldSource()], { env }).code, 0);
    fs.rmSync(path.join(dir, '.kiro'), { recursive: true });
    const r = h.run(['--mode=install'], { env });
    assert.equal(r.code, 0, r.out);
    const left = movedUserFiles(h).map((f) => path.relative(h.root, f).split(path.sep)[0]);
    assert.deepEqual([...new Set(left)], ['.kiro'], r.out);
  });

  test('a project carrier that is the user carrier is not a project copy: its user copies stay HELD', { skip: process.platform === 'win32' && 'symlinks need privilege on Windows' }, () => {
    // A project .claude symlinked to ~/.claude: the counterpart path resolves to the user copy itself, which
    // carries the user tag, not the project's. Counting it as placed would remove the only copy (mhw#577, A1).
    const h = methodHome();
    const dir = consumer();
    const env = trusting(dir);
    assert.equal(h.run(['--mode=install', '--source=' + oldSource()], { env }).code, 0);
    assert.equal(h.run(['--mode=install', '--project=' + dir], { env }).code, 0);
    assert.equal(h.run(['--mode=install', '--source=' + oldSource()], { env }).code, 0);
    fs.rmSync(path.join(dir, '.claude'), { recursive: true });
    fs.symlinkSync(path.join(h.root, '.claude'), path.join(dir, '.claude'));
    const r = h.run(['--mode=install'], { env });
    assert.equal(r.code, 0, r.out);
    const left = movedUserFiles(h).filter((f) => !f.startsWith(dir + path.sep));
    assert.deepEqual([...new Set(left.map((f) => path.relative(h.root, f).split(path.sep)[0]))], ['.claude'], r.out);
    assert.equal(left.length, AGENTS.length + SKILLS.length, r.out);
  });

  test('a recorded project whose carriers no longer carry a moved name leaves the record', () => {
    const h = methodHome();
    const dir = consumer();
    const env = trusting(dir);
    assert.equal(h.run(['--mode=install', '--source=' + oldSource()], { env }).code, 0);
    assert.equal(h.run(['--mode=install', '--project=' + dir], { env }).code, 0);
    const record = path.join(h.root, '.local', 'share', 'personal-multi-harness-workstation-configuration', 'method', 'project-moves.json');
    assert.deepEqual(JSON.parse(read(record)), { projects: [dir] });
    // The project is deleted: no project carrier holds a moved name any more.
    fs.rmSync(dir, { recursive: true });
    const r = h.run(['--mode=install'], { env });
    assert.equal(r.code, 0, r.out);
    assert.ok(!fs.existsSync(record), 'the record still names a project that carries no moved name\n' + r.out);
    assert.match(r.out, /MOVES {3}.*no project carries a moved agent or skill/);
  });

  test('a user-level uninstall leaves no copy of the lane and no record (no half state)', () => {
    const h = methodHome();
    assert.equal(h.run(['--mode=install', '--source=' + oldSource()]).code, 0);
    assert.equal(h.run(['--mode=install']).code, 0);
    const dir = consumer();
    assert.equal(h.run(['--mode=install', '--project=' + dir]).code, 0);
    const r = h.run(['--mode=uninstall']);
    assert.equal(r.code, 0, r.out);
    assert.deepEqual(movedUserFiles(h), []);
    const share = path.join(h.root, '.local', 'share', 'personal-multi-harness-workstation-configuration', 'method');
    assert.ok(!fs.existsSync(path.join(share, 'project-moves.json')), r.out);
    assert.ok(!fs.existsSync(path.join(share, 'project-holds.json')), r.out);
    // The project carriers are the project's: a user-level uninstall leaves them.
    assert.ok(fs.existsSync(path.join(dir, '.claude', 'agents', 'content-writer.md')));
  });
});

test('the ADR records the move and its install order', () => {
  const adr = fs.readdirSync(path.join(ROOT, 'docs', 'adr')).find((f) => f.startsWith('0066-'));
  assert.ok(adr, 'no ADR-0066');
  const text = flatten(read(path.join(ROOT, 'docs', 'adr', /** @type {string} */ (adr))));
  assert.ok(text.includes('- **Status:** ~~proposed~~ accepted')); // ratified 2026-12-19 (#692)
  for (const n of MOVED) assert.ok(text.includes('`' + n + '`'), n);
  assert.ok(text.includes('mhw install --project=<consumer>'));
});
