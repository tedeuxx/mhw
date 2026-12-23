// Issue #757, PRD revision 6, decision 51: a skill is named after the tool or the capability it configures.
// Five skills changed their name. Four criteria: method/ holds the new names only and each keeps
// user-invocable: false; no live text names an old one; an install over the previous release leaves the new
// names only; and nothing the user wrote is lost, a skill of his own and a hand edit of an old copy included.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT, SOURCE, MARKER, methodHome, tempDir, fieldsOf, read } from '../helpers/method-home.js';
import { previousRelease } from '../helpers/previous-release.js';
import { RENAMED_SKILLS } from '../../src/render/method.js';
import { FORMER_RULE_FILE } from '../../.github/scripts/release-risk.js';

/** @type {Array<[string, string]>} */
const RENAMES = [['scm', 'github'], ['ci', 'github-actions'], ['provisioning', 'terraform'],
  ['onboard', 'repository-onboarding'], ['code-review', 'quality-gate']];

test('the method carries the five new names, none typed by the user, and no old one', () => {
  assert.deepEqual([...RENAMED_SKILLS], RENAMES);
  for (const [old, now] of RENAMES) {
    assert.ok(!fs.existsSync(path.join(SOURCE, 'skills', old)), old);
    const f = fieldsOf(path.join(SOURCE, 'skills', now, 'SKILL.md'));
    assert.equal(f.get('name'), now);
    assert.equal(f.get('user-invocable'), 'false', now);
  }
});

// What an agent or a reader acts on today. Decision records, requirements, planning and retrospective records,
// golden transcripts and the fixtures of an earlier release are history and keep the names they were written with.
const LIVE = ['method', 'src', 'global', 'overlay', '.github', 'actions', 'workspace', 'AGENTS.md', 'README.md', 'distribution.json', 'test',
  'docs/runbooks', 'docs/prerequisites.md', 'docs/project-policy-contract.md'];
const HISTORY = [/^test\/golden\//, /\/fixtures\//, /^test\/render\/skill-renames\.test\.js$/, /^test\/install\/retired-harnesses\.test\.js$/];
// A path or a slash name of any of the five, a preload entry, and a name in backticks or after "skill". `ci`
// alone in backticks is also a check's name and a lane, so it counts only as a path, a slash name or a preload.
const OLD = new RegExp([
  String.raw`(?<!claude-)skills/(?:scm|ci|provisioning|onboard|code-review)(?![\w-])`,
  String.raw`'skills', '(?:scm|ci|provisioning|onboard|code-review)'`,
  '`/(?:scm|ci|provisioning|onboard|code-review)(?![\\w:-])',
  '`(?:scm|provisioning|onboard|code-review)`',
  String.raw`^ {2}- (?:scm|ci|provisioning|onboard|code-review)$`,
  String.raw`\b(?:skill|see) (?:scm|ci|provisioning|onboard|code-review)\b(?!-)`,
  String.raw`(?<![\w.-])scm(?![\w.-])`,
].join('|'), 'm');

/** The lines of a text that name an old skill, the former path of the risk rule and the renderer's rename map aside. @param {string} text */
const live = (text) => text.replaceAll(FORMER_RULE_FILE, '').replaceAll("['scm', 'github']", '').split('\n').filter((l) => OLD.test(l));

test('no live surface names an old skill', () => {
  const r = spawnSync('git', ['-C', ROOT, 'ls-files', '--', ...LIVE], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  assert.equal(r.status, 0, r.stderr);
  const files = r.stdout.split('\n').filter((f) => /\.(?:md|js|json|ya?ml|conf)$/.test(f) && !HISTORY.some((h) => h.test(f)) && fs.existsSync(path.join(ROOT, f)));
  assert.ok(files.length > 100, String(files.length));
  assert.deepEqual(files.flatMap((f) => live(read(path.join(ROOT, f))).map((l) => f + ': ' + l.trim().slice(0, 160))), []);
});

test('the rule itself: an old name is found, a word that only looks like one is not', () => {
  for (const l of ['see `scm`', '`/ci` skill', 'method/skills/provisioning/SKILL.md', '  - code-review', 'the method skill onboard,', '(see ci)', 'in scm.x and scm', "path.join('skills', 'ci', 'SKILL.md')"]) {
    assert.deepEqual(live(l), [l]);
  }
  for (const l of ['`mhw onboard`', 'https://git-scm.com/downloads', "'/code-review:code-review x'", '`ci` for app repos', 'npm ci', 'test/ci/x.test.js', FORMER_RULE_FILE]) {
    assert.deepEqual(live(l), [], l);
  }
});

const old = process.platform === 'win32' ? null : previousRelease(tempDir('previous'));
const SKIP = old ? false : 'this checkout does not hold the previous release, or it is Windows (no git archive and tar)';
const file = (/** @type {string} */ name) => '.claude/skills/' + name + '/SKILL.md';

/** A home the previous release's own CLI installed the method into. @param {string} label */
function upgraded(label) {
  const home = methodHome(label);
  const env = { PATH: process.env.PATH || '', HOME: home.root };
  /** @param {string} bin @param {string[]} args */
  const mhw = (bin, args) => {
    const r = spawnSync(process.execPath, [bin, ...args], { cwd: home.root, env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    return { code: r.status, out: r.stdout + r.stderr };
  };
  const first = mhw(String(old), ['install', '--yes', '--no-admin', '--method']);
  for (const [was] of RENAMES) assert.ok(read(home.p(file(was))).includes(MARKER), 'the previous release installed ' + was + '\n' + first.out.slice(-2000));
  return { home, install: (/** @type {string[]} */ ...more) => mhw(path.join(ROOT, 'bin', 'mhw.js'), ['install', '--yes', '--no-admin', '--method', ...more]) };
}

describe('an install over the previous release', { skip: SKIP }, () => {
  test('replaces the five skills: no old name, no backup, and the new names in place', () => {
    const { home, install } = upgraded('up-clean');
    const r = install('--verbose');
    assert.equal(r.code, 0, r.out);
    for (const [was, now] of RENAMES) {
      assert.ok(!fs.existsSync(home.p('.claude/skills/' + was)), was + ' is gone, directory included');
      assert.ok(r.out.includes('REMOVED ' + home.p(file(was))), r.out);
      assert.match(read(home.p(file(now))), new RegExp('^name: "?' + now + '"?$', 'm'));
    }
    assert.ok(!r.out.includes('LEFT    ' + home.p('.claude')), r.out);
    assert.ok(!r.out.includes('REFUSE'), r.out);
    assert.doesNotMatch(read(home.p('.claude/agents/developer.md')), /^ {2}- (?:scm|ci|provisioning|code-review)$/m);
    // A second run changes nothing more.
    assert.ok(!install('--verbose').out.includes('REMOVED ' + home.p('.claude/skills')));
  });

  test('a hand edit of an old copy is kept beside it, where Claude Code loads no skill', () => {
    const { home, install } = upgraded('up-edited');
    const edited = read(home.p(file('scm'))) + '\nmy own note\n';
    fs.writeFileSync(home.p(file('scm')), edited);
    fs.writeFileSync(home.p('.claude/skills/ci/notes.md'), 'mine\n');
    const r = install();
    assert.ok(!fs.existsSync(home.p(file('scm'))), 'the old name is not a skill any more');
    const bak = home.p(file('scm') + '.pmhwc-backup');
    assert.equal(read(bak), edited);
    assert.equal(fs.statSync(bak).mode & 0o777, 0o600);
    assert.ok(r.out.includes('LEFT    ' + bak), r.out);
    assert.ok(fs.existsSync(home.p(file('github'))));
    // A file of the user's inside an old directory stays, and so does the directory.
    assert.equal(read(home.p('.claude/skills/ci/notes.md')), 'mine\n');
    assert.ok(!fs.existsSync(home.p(file('ci'))));
    assert.ok(!fs.existsSync(home.p(file('ci') + '.pmhwc-backup')), 'the copy mhw wrote needs no backup');
  });

  test('a skill of the user\'s own is never touched: one under an old name, and one already under a new name', () => {
    const { home, install } = upgraded('up-own');
    const mine = '---\nname: "x"\ndescription: "mine"\n---\nmine\n';
    fs.writeFileSync(home.p(file('provisioning')), mine);
    fs.mkdirSync(home.p('.claude/skills/github'), { recursive: true });
    fs.writeFileSync(home.p(file('github')), mine);
    const r = install();
    assert.equal(read(home.p(file('provisioning'))), mine);
    assert.equal(read(home.p(file('github'))), mine);
    assert.ok(r.out.includes('REFUSE  ' + home.p(file('github')) + ': exists and is NOT managed'), r.out);
    assert.equal(r.code, 1, 'the refusal is loud');
    // The old copy goes all the same, so mhw's skill is then under neither name until the user moves his own.
    assert.ok(!fs.existsSync(home.p(file('scm'))));
  });
});

test('an old copy the write journal does not name is kept as a backup too, and check and dry-run say so', () => {
  const home = methodHome('unknown');
  assert.equal(home.run(['--mode=install']).code, 0);
  const was = home.p(file('scm'));
  fs.mkdirSync(path.dirname(was));
  fs.copyFileSync(home.p(file('github')), was);
  fs.writeFileSync(was + '.pmhwc-backup', 'an earlier backup\n');
  const text = read(was);
  for (const mode of ['check', 'dry-run']) assert.ok(home.run(['--mode=' + mode]).out.includes('a copy stays in ' + was + '.pmhwc-backup.2'), mode);
  assert.ok(fs.existsSync(was));
  assert.equal(home.run(['--mode=install']).code, 0);
  assert.ok(!fs.existsSync(was));
  assert.equal(read(was + '.pmhwc-backup'), 'an earlier backup\n', 'a backup is never overwritten');
  assert.equal(read(was + '.pmhwc-backup.2'), text);
});
