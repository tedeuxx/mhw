// Issue #757, PRD revision 6, decision 51: a skill is named after the tool or the capability it configures.
// Five skills changed their name. Four criteria: method/ holds the new names only and each keeps
// user-invocable: false; no live text names an old one; an install over the previous release leaves the new
// names only; and nothing the user wrote is lost, a skill of his own and a hand edit of an old copy included.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT, SOURCE, MARKER, methodHome, tempDir, fieldsOf, read, spawnMhw, notIsolated } from '../helpers/method-home.js';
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
  // The admin root is a directory of the test: as root, `mhw uninstall --yes` would remove the machine's own.
  const env = { PATH: process.env.PATH || '', HOME: home.root, WORKSTATION_MANAGED_ROOT: tempDir(label + '-admin') };
  /** @param {string} bin @param {string[]} args */
  const mhw = (bin, args) => spawnMhw(bin, args, { cwd: home.root, env });
  const first = mhw(String(old), ['install', '--yes', '--no-admin', '--method']);
  for (const [was] of RENAMES) assert.ok(read(home.p(file(was))).includes(MARKER), 'the previous release installed ' + was + '\n' + first.out.slice(-2000));
  const now = (/** @type {string[]} */ args) => mhw(path.join(ROOT, 'bin', 'mhw.js'), args);
  return { home, mhw: now, install: (/** @type {string[]} */ ...more) => now(['install', '--yes', '--no-admin', '--method', ...more]) };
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
    assert.doesNotMatch(read(home.p('.claude/agents/software-engineer.md')), /^ {2}- (?:scm|ci|provisioning|code-review)$/m);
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
    const refusal = [...new Set(r.out.split('\n').filter((l) => l.includes('REFUSE')))];
    assert.equal(refusal.length, 1, r.out);
    for (const part of ['REFUSE  ' + home.p(file('github')) + ': exists and is NOT managed', 'your own skill in ' + home.p('.claude/skills/github') + ' blocks the new name',
      'stays in ' + home.p(file('scm')), 'Rename or move your directory, then run install again']) assert.ok(refusal[0].includes(part), refusal[0]);
    assert.ok(refusal[0].includes('an agent that loads github gets your skill, not mhw\'s'), refusal[0]);
    assert.equal(r.code, 1, 'the refusal is loud');
  });

  test('while the new name is blocked the old copy stays, on every run; once it is free the next install moves it', () => {
    const { home, install, mhw } = upgraded('up-blocked');
    const was = home.p(file('scm'));
    const before = read(was);
    const mine = '---\nname: "github"\ndescription: "mine"\n---\nmine\n';
    fs.mkdirSync(home.p('.claude/skills/github'), { recursive: true });
    fs.writeFileSync(home.p(file('github')), mine);
    for (let n = 0; n < 2; n++) {
      const r = install('--verbose');
      assert.equal(r.code, 1);
      assert.equal(read(was), before, 'run ' + n + ' leaves the old copy as it was');
      assert.ok(r.out.includes('HELD    ' + was), r.out);
      assert.ok(!r.out.includes('REMOVED ' + was) && !r.out.includes('LEFT    ' + was), r.out);
      assert.ok(!fs.existsSync(home.p(file('ci'))), 'a name that is free moves all the same');
    }
    const c = mhw(['check']);
    assert.notEqual(c.code, 0, 'check reports the refusal');
    assert.ok(c.out.includes('REFUSE  ' + home.p(file('github'))), c.out);
    assert.ok(c.out.includes('HELD    ' + was), c.out);
    assert.ok(!c.out.includes('STALE   ' + was), c.out);
    const s = mhw(['status', '--verbose']);
    assert.match(s.out, /^  check +1 target\(s\) differ/m, s.out);
    assert.ok(s.out.includes('HELD    ' + was), s.out);
    assert.ok(!s.out.includes('STALE   ' + was), s.out);
    fs.renameSync(home.p('.claude/skills/github'), home.p('.claude/skills/my-github'));
    const done = install('--verbose');
    assert.equal(done.code, 0, done.out);
    assert.ok(done.out.includes('REMOVED ' + was), done.out);
    assert.ok(!fs.existsSync(path.dirname(was)), 'moved with no backup: the journal shows mhw wrote it');
    assert.ok(read(home.p(file('github'))).includes(MARKER));
    assert.equal(read(home.p(file('my-github'))), mine);
  });

  test('uninstall removes the kept old copy, names it, and leaves the user\'s own skill', () => {
    const { home, install, mhw } = upgraded('up-uninstall');
    fs.mkdirSync(home.p('.claude/skills/github'), { recursive: true });
    fs.writeFileSync(home.p(file('github')), 'mine\n');
    install();
    assert.ok(fs.existsSync(home.p(file('scm'))));
    const u = mhw(['uninstall', '--yes', '--verbose']);
    assert.ok(u.out.includes('REMOVED ' + home.p(file('scm'))), u.out);
    assert.ok(!u.out.includes('REMOVED ' + home.p(file('github'))), u.out);
    assert.ok(!fs.existsSync(home.p('.claude/skills/scm')));
    assert.equal(read(home.p(file('github'))), 'mine\n');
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
  for (const mode of ['check', 'dry-run']) assert.ok(home.run(['--mode=' + mode]).out.includes('so install will keep a copy in ' + was + '.pmhwc-backup.2'), mode);
  assert.ok(fs.existsSync(was));
  assert.equal(home.run(['--mode=install']).code, 0);
  assert.ok(!fs.existsSync(was));
  assert.equal(read(was + '.pmhwc-backup'), 'an earlier backup\n', 'a backup is never overwritten');
  assert.equal(read(was + '.pmhwc-backup.2'), text);
});

test('a hand-edited old copy whose new name is blocked stays as it is, with no backup, and check and dry-run agree', () => {
  const home = methodHome('blocked-edited');
  assert.equal(home.run(['--mode=install']).code, 0);
  const was = home.p(file('scm'));
  fs.renameSync(home.p('.claude/skills/github'), path.dirname(was));
  fs.appendFileSync(was, 'my own note\n');
  const text = read(was);
  fs.mkdirSync(home.p('.claude/skills/github'));
  fs.writeFileSync(home.p(file('github')), 'mine\n');
  for (const mode of ['check', 'dry-run', 'install']) {
    const r = home.run(['--mode=' + mode]);
    assert.equal(r.code, 3, mode);
    assert.ok(r.out.includes('HELD    ' + was), r.out);
    assert.doesNotMatch(r.out, /^(?:STALE|WOULD REMOVE|REMOVED|LEFT) /m, mode);
    assert.equal(read(was), text, mode);
    assert.deepEqual(fs.readdirSync(path.dirname(was)), ['SKILL.md'], mode);
  }
});

test('the helper spawns no mhw run whose HOME or admin root is the machine\'s own', () => {
  const HOME = tempDir('iso-home');
  const root = tempDir('iso-admin');
  const ok = { HOME, WORKSTATION_MANAGED_ROOT: root };
  assert.equal(notIsolated(['uninstall', '--yes'], ok), null);
  assert.equal(notIsolated(['install-admin', '--remove', '--root=' + root], ok), null);
  assert.equal(notIsolated(['install-user', '--managed-root=' + root], ok), null);
  /** @type {Array<[string[], Record<string, string | undefined>]>} */
  const refused = [
    [['uninstall', '--yes'], { HOME }], [['install', '--yes'], { HOME, WORKSTATION_MANAGED_ROOT: '' }],
    [['uninstall', '--yes'], { HOME, WORKSTATION_MANAGED_ROOT: '/' }], [['uninstall', '--yes'], { HOME, WORKSTATION_MANAGED_ROOT: ROOT }],
    [['uninstall', '--yes'], { HOME, WORKSTATION_MANAGED_ROOT: path.dirname(root) }],
    [['uninstall', '--yes'], { WORKSTATION_MANAGED_ROOT: root }], [['uninstall', '--yes'], { HOME: ROOT, WORKSTATION_MANAGED_ROOT: root }],
    [['install-admin', '--remove'], ok], [['install-admin', '--remove', '--root='], ok], [['install-admin', '--remove', '--managed-root=' + root], ok],
    [['install-user', '--uninstall'], ok],
  ];
  // The entry leaves a file when it runs, so a refusal is shown to have spawned nothing.
  const ran = path.join(root, 'ran');
  const entry = path.join(root, 'entry.mjs');
  fs.writeFileSync(entry, 'import fs from "node:fs"; fs.writeFileSync(' + JSON.stringify(ran) + ', "");\n');
  for (const [args, env] of refused) {
    assert.throws(() => spawnMhw(entry, args, { env, cwd: HOME }), /^Error: not spawned: /, args.join(' ') + ' ' + JSON.stringify(env));
    assert.ok(!fs.existsSync(ran), args.join(' '));
  }
  assert.equal(spawnMhw(entry, ['uninstall', '--yes'], { env: ok, cwd: HOME }).code, 0);
  assert.ok(fs.existsSync(ran));
});

test('a link that leads nowhere at a new name is refused by name, in every mode, and the old copy stays', { skip: process.platform === 'win32' && 'POSIX links' }, () => {
  const home = methodHome('dead-link');
  assert.equal(home.run(['--mode=install']).code, 0);
  const was = home.p(file('scm'));
  const dir = home.p('.claude/skills/github');
  fs.renameSync(dir, path.dirname(was));
  fs.symlinkSync(home.p('nowhere'), dir);
  for (const mode of ['check', 'dry-run', 'install']) {
    const r = home.run(['--mode=' + mode]);
    assert.equal(r.code, 3, mode + r.out);
    for (const part of ['REFUSE  ' + home.p(file('github')) + ': ' + dir + ' is a link that leads nowhere', 'stays in ' + was, 'Remove or repair the link, then run install again']) assert.ok(r.out.includes(part), mode + r.out);
    assert.ok(r.out.includes('HELD    ' + was), r.out);
    assert.ok(fs.existsSync(was) && fs.lstatSync(dir).isSymbolicLink(), mode);
  }
  fs.unlinkSync(dir);
  assert.equal(home.run(['--mode=install']).code, 0);
  assert.ok(!fs.existsSync(was) && read(home.p(file('github'))).includes(MARKER));
  // With no old copy, the refusal says only what is in the way.
  fs.renameSync(dir, home.p('moved'));
  fs.symlinkSync(home.p('nowhere'), dir);
  const r = home.run(['--mode=install']);
  assert.equal(r.code, 3);
  assert.match(r.out, /leads nowhere, so nothing can be written there; until that is fixed an agent that loads \S+ finds no skill; remove or repair the link, then run install again$/m);
});

test('a project agent that preloads an old name stops the install, unless the project carries its own skill of that name', () => {
  const home = methodHome('project-old');
  const put = (/** @type {string} */ rel, /** @type {string} */ text) => {
    const f = home.p('work/proj/.mhw/method/' + rel);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, text);
  };
  const agent = (/** @type {string} */ name) => put('agents/own-agent.md', '---\nname: own-agent\ndescription: d\ntools: Read\nskills:\n  - ' + name + '\n---\nBody.\n');
  const install = () => home.run(['--mode=install', '--project=' + home.p('work/proj')]);
  put('skills/own/SKILL.md', '---\nname: own\ndescription: d\nuser-invocable: false\n---\nBody.\n');
  for (const [was, now] of RENAMES) {
    agent(was);
    const r = install();
    assert.equal(r.code, 2, r.out);
    assert.ok(r.out.includes('preloads unknown skill ' + was), r.out);
    agent(now);
    assert.equal(install().code, 0, now);
  }
  agent('scm');
  put('skills/scm/SKILL.md', '---\nname: scm\ndescription: d\nuser-invocable: false\n---\nBody.\n');
  assert.equal(install().code, 0);
});
