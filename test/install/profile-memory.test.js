// The installed brief names the profile it was made with, and that is what an unset WORKSTATION_OVERLAY means
// (#842). Every case runs phw on a throwaway HOME and admin root, with profiles of its own: a folder, this copy's
// overlay/ (by the word repository) or none. POSIX.
import '../helpers/isolate.js';
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT, tempDir, spawnPhw, read } from '../helpers/method-home.js';
import { copyWorkingTree, snapshotTree, extractRevision } from '../helpers/parity.js';
import { encodeProfile, decodeProfile, profileField } from '../../src/lib/marker.js';
import { targets } from '../../src/lib/admin-paths.js';
import { envForRelease } from '../../src/commands/update.js';
import { install } from '../../src/commands/install.js';
import { overlayOf } from '../../src/commands/status.js';

const SKIP = process.platform === 'win32' ? 'POSIX only' : false;
const PHW = path.join(ROOT, 'bin', 'phw.js');
const BRIEF = '.claude/CLAUDE.md';
const NAME = 'personal-multi-harness-workstation-configuration';
const DATA = '.local/share/' + NAME;
/** The previous release and the commit its tag names. */
const V13_1 = 'v13.1.0';

/** @param {string} f @param {string} text */
function put(f, text) {
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, text);
}

/** A profile folder whose every file says mark. @param {string} mark @param {string} [dir] */
function profile(mark, dir = path.join(tempDir('profile'), mark)) {
  put(path.join(dir, 'AGENTS.md'), '- ' + mark + ' brief rule\n');
  put(path.join(dir, 'auto-mode.json'), JSON.stringify({ hard_deny: [mark + ' deny rule'] }) + '\n');
  put(path.join(dir, 'clipboard.conf'), 'max_bytes=' + (100000 + mark.length) + '\n');
  return dir;
}

/** A throwaway station: its HOME, admin root and a phw that runs there. @param {string} [bin] */
function machine(bin = PHW) {
  const home = tempDir('pm-home');
  const root = tempDir('pm-root');
  const none = path.join(tempDir('pm-pre'), 'none.json');
  fs.writeFileSync(none, '{"items": []}\n');
  /** @type {Record<string, string>} */
  const env = { PATH: process.env.PATH || '', HOME: home, WORKSTATION_MANAGED_ROOT: root, WORKSTATION_PREREQUISITES: none, TMPDIR: tempDir('pm-tmp') };
  const t = targets(root);
  const p = (/** @type {string} */ rel) => path.join(home, rel);
  /** @param {string[]} args @param {Record<string, string>} [more] @param {string} [entry] */
  const phw = (args, more = {}, entry = bin) => spawnPhw(entry, args, { cwd: home, env: { ...env, ...more } });
  /** The internals, which name their admin root by flag too. @param {string[]} args */
  const internal = (args) => phw([...args, (args[0] === 'install-user' ? '--managed-root=' : '--root=') + root]);
  return {
    home, root, env, p, phw, internal, t,
    brief: () => read(p(BRIEF)),
    field: () => profileField(read(p(BRIEF)).split('\n')[0]),
    dropin: () => JSON.parse(read(t.claude)),
    snapshot: () => JSON.stringify([snapshotTree(home), snapshotTree(root)]),
  };
}

/** Installs, and fails the test with the output when it did not. */
function installed(/** @type {ReturnType<typeof machine>} */ m, /** @type {string[]} */ args = [], /** @type {Record<string, string>} */ more = {}, /** @type {string=} */ entry = undefined) {
  const r = m.phw(['install', '--yes', ...args], more, entry);
  assert.equal(r.code, 0, r.out);
  return r;
}

/** The admin layer's auto mode rules, as one string. */
const rules = (/** @type {ReturnType<typeof machine>} */ m) => JSON.stringify(m.dropin().autoMode);
const ownerRule = JSON.parse(read(path.join(ROOT, 'overlay', 'auto-mode.json'))).hard_deny?.[0]
  ?? Object.values(JSON.parse(read(path.join(ROOT, 'overlay', 'auto-mode.json'))))[0][0];
const inJson = (/** @type {string} */ s) => JSON.stringify(s).slice(1, -1);

describe('the profile an unset WORKSTATION_OVERLAY means', { skip: SKIP }, () => {
  test('a new machine with nothing named gets no profile, and the plan says so and how to name one', () => {
    const m = machine();
    const r = installed(m);
    assert.equal(m.field(), 'none');
    for (const f of ['principles.md', 'third-party.md']) {
      const lines = read(path.join(ROOT, 'overlay', f)).split('\n').filter((l) => l.length > 40);
      assert.ok(lines.length, f);
      for (const l of lines) assert.ok(!m.brief().includes(l), f + ' reached the brief: ' + l);
    }
    assert.ok(!rules(m).includes(inJson(ownerRule)), 'no auto mode rule of the owner\'s');
    const settings = JSON.parse(read(m.p('.claude/settings.json')));
    assert.equal(settings.model, undefined);
    assert.equal(settings.effortLevel, undefined);
    assert.ok(r.out.includes('Profile: none. No profile is applied;') && r.out.includes('WORKSTATION_OVERLAY=DIR')
      && r.out.includes('WORKSTATION_OVERLAY=repository'), r.out);
  });

  /** A brief with v13.1.0's marker line stays on the owner's profile. @param {ReturnType<typeof machine>} m */
  function keepsTheOwner(m) {
    assert.equal(m.field(), null, 'control: the brief has no profile field');
    assert.match(m.brief().split('\n')[0], /; source: [^;]*\+ overlay; release: /);
    const r = installed(m);
    assert.equal(m.field(), 'repository');
    assert.ok(m.brief().includes(read(path.join(ROOT, 'overlay', 'AGENTS.md')).trim()));
    assert.ok(rules(m).includes(inJson(ownerRule)));
    assert.ok(r.out.includes('Profile: repository, which is overlay/ of this copy'), r.out);
    const before = m.snapshot();
    installed(m);
    assert.equal(m.snapshot(), before, 'a second install changes nothing');
  }

  test('a brief with v13.1.0\'s marker line keeps the owner\'s profile', () => {
    const m = machine();
    installed(m, [], { WORKSTATION_OVERLAY: 'repository' });
    // v13.1.0's line, from its src/commands/install-user.js: managed-by; source; release and commit; sha256.
    const [, ...body] = m.brief().split('\n');
    const head = '<!-- managed-by: ' + NAME + '; source: the baseline in the admin layer + overlay; release: v13.1.0; commit: '
      + 'a'.repeat(40) + '; sha256: ' + 'b'.repeat(64) + '; do not edit, re-run the installer -->';
    fs.writeFileSync(m.p(BRIEF), [head, ...body].join('\n'));
    keepsTheOwner(m);
  });

  const oldTree = tempDir('pm-v13');
  const old = SKIP ? false : extractRevision(ROOT, V13_1, oldTree);
  if (!old && process.env.CI) throw new Error('this checkout does not hold ' + V13_1 + ' (fetch the tags)');
  test('a machine the v13.1.0 code itself installed keeps the owner\'s profile', { skip: old ? false : 'no ' + V13_1 + ' tag here' }, () => {
    const m = machine();
    installed(m, [], {}, path.join(oldTree, 'bin', 'phw.js'));
    keepsTheOwner(m);
  });

  for (const [label, value] of /** @type {Array<[string, () => string]>} */ ([['a folder', () => profile('ALPHA')], ['none', () => 'none']])) {
    test('a machine installed with ' + label + ' keeps it through install, check and status', () => {
      const m = machine();
      const named = value();
      installed(m, [], { WORKSTATION_OVERLAY: named });
      const before = m.snapshot();
      installed(m);
      assert.equal(m.snapshot(), before, 'install changes nothing');
      const c = m.phw(['check']);
      assert.equal(c.code, 0, c.out);
      assert.ok(!/^(DRIFT|STAMP|MISSING)/m.test(c.out) && !c.out.includes('PROFILE  '), c.out);
      const s = m.phw(['status']);
      assert.equal(s.code, 0, s.out);
      assert.ok(s.out.includes('  profile          ' + named + '\n'), s.out);
      assert.equal(rules(m).includes('ALPHA deny rule'), label === 'a folder');
      // The admin layer is compared with the same profile: its prose count is complete.
      assert.match(c.out, /CONNECTOR ACTS {2}Claude Code: admin layer (\d+)\/\1 ask rules, (\d+)\/\2 prose rules\n/);
    });
  }

  /** A git checkout of this tree with a release tag, for update. */
  function checkout() {
    const tree = path.join(tempDir('pm-checkout'), 'tree');
    copyWorkingTree(ROOT, tree);
    const git = (/** @type {string[]} */ ...a) => {
      const r = spawnSync('git', ['-C', tree, '-c', 'user.name=t', '-c', 'user.email=t@invalid', '-c', 'init.defaultBranch=main', ...a], { encoding: 'utf8' });
      assert.equal(r.status, 0, a.join(' ') + ': ' + r.stderr);
      return r.stdout.trim();
    };
    fs.rmSync(path.join(tree, '.git'), { recursive: true, force: true });
    git('init', '-q');
    git('add', '-A');
    git('commit', '-q', '-m', 'one');
    git('tag', 'v99.0.0');
    git('remote', 'add', 'origin', tree);
    return { tree, git, entry: path.join(tree, 'bin', 'phw.js') };
  }

  test('update in a checkout keeps the recorded profile with the variable unset', () => {
    const c = checkout();
    const m = machine(c.entry);
    const dir = profile('BRAVO');
    installed(m, [], { WORKSTATION_OVERLAY: dir });
    const r = m.phw(['update', '--yes']);
    assert.equal(r.code, 0, r.out);
    assert.ok(r.out.includes('UPDATE  checked out v99.0.0'), r.out);
    assert.equal(decodeProfile(String(m.field())), dir);
    assert.ok(m.brief().includes('BRAVO brief rule'));
  });

  /** A copy as npm installs it (no .git), and a stand-in npm that runs script and exits 0. @param {string} script */
  function npmCopy(script = '') {
    const tree = path.join(tempDir('pm-npm'), 'lib', 'node_modules', 'phw');
    copyWorkingTree(ROOT, tree);
    fs.rmSync(path.join(tree, '.git'), { recursive: true, force: true });
    const npm = path.join(tempDir('pm-npmbin'), 'npm');
    fs.writeFileSync(npm, '#!/bin/sh\n' + script + '\nexit 0\n', { mode: 0o755 });
    return { tree, npm, entry: path.join(tree, 'bin', 'phw.js') };
  }

  test('update in an npm install keeps the recorded profile with the variable unset', () => {
    const c = npmCopy();
    const m = machine(c.entry);
    const dir = profile('CHARLIE');
    installed(m, [], { WORKSTATION_OVERLAY: dir });
    const r = m.phw(['update', '--yes'], { PHW_NPM: c.npm });
    assert.equal(r.code, 0, r.out);
    assert.equal(decodeProfile(String(m.field())), dir);
    assert.ok(m.brief().includes('CHARLIE brief rule'));
  });

  test('update to a release with no profile field passes none or the folder, with a note, and nothing for repository', () => {
    for (const [recorded, passed, note] of /** @type {Array<[string | null, string, boolean]>} */ ([[null, 'unset', false], ['none', 'none', true], ['DIR', 'DIR', true]])) {
      // The stand-in npm makes the copy an older release: a marker.js with no field, and an entry that prints what it got.
      const c = npmCopy('printf "// no field\\n" > "$TREE/src/lib/marker.js"; printf "console.log(\'GOT \' + (process.env.WORKSTATION_OVERLAY ?? \'unset\'));\\n" > "$TREE/bin/phw.js"');
      const m = machine(c.entry);
      const value = recorded === 'DIR' ? profile('DELTA') : recorded ?? 'repository';
      installed(m, ['--no-admin'], { WORKSTATION_OVERLAY: value });
      const r = m.phw(['update', 'v13.1.0', '--yes'], { PHW_NPM: c.npm, TREE: c.tree });
      assert.equal(r.code, 0, r.out);
      assert.ok(r.out.includes('GOT ' + (passed === 'DIR' ? value : passed) + '\n'), value + ': ' + r.out);
      assert.equal(r.out.includes('this older release does not remember the profile: keep WORKSTATION_OVERLAY=' + value + ' exported'), note, r.out);
    }
    // This copy has the field, so its environment is passed as it is.
    const env = { WORKSTATION_OVERLAY: 'repository' };
    assert.equal(envForRelease(ROOT, env, { out: () => {}, err: () => {} }), env);
  });

  const FIELDS = /** @type {Array<[string, string]>} */ ([['relative%2Fpath', 'relative/path'], ['%E0%A4%A', 'broken encoding'], ['', 'empty']]);

  test('a recorded folder that is gone, or a field that names nothing, stops install, update, check and status, and uninstall still runs', () => {
    const c = checkout();
    const m = machine(c.entry);
    const dir = profile('ECHO');
    installed(m, [], { WORKSTATION_OVERLAY: dir });
    const head = c.git('rev-parse', 'HEAD');
    const stops = (/** @type {string} */ named) => {
      const before = m.snapshot();
      for (const args of [['install', '--yes'], ['update', '--yes'], ['check'], ['check', '--verify'], ['status'], ['status', '--summary']]) {
        const r = m.phw(args);
        assert.equal(r.code, 2, args.join(' ') + '\n' + r.out);
        assert.ok(r.out.includes(named) && r.out.includes('Put it back, name another') && r.out.includes('WORKSTATION_OVERLAY=none'), r.out);
        assert.equal(m.snapshot(), before, args.join(' ') + ' wrote');
      }
      for (const args of [['install-user'], ['install-user', '--check'], ['install-admin'], ['install-admin', '--check']]) {
        const r = m.internal(args);
        assert.equal(r.code, 2, args.join(' ') + '\n' + r.out);
        assert.ok(r.out.includes(named), r.out);
      }
      assert.equal(c.git('rev-parse', 'HEAD'), head);
      assert.equal(c.git('rev-parse', '--abbrev-ref', 'HEAD'), 'main', 'nothing was checked out');
    };
    fs.renameSync(dir, dir + '.away');
    stops(dir);
    fs.writeFileSync(dir, 'a file');
    stops(dir);
    fs.rmSync(dir);
    const [first, ...body] = m.brief().split('\n');
    for (const [field] of FIELDS) {
      fs.writeFileSync(m.p(BRIEF), [first.replace(/; profile: [^;]*/, '; profile: ' + field), ...body].join('\n'));
      stops('the profile field of ~/.claude/CLAUDE.md cannot be read');
    }
    const r = m.phw(['uninstall', '--yes']);
    assert.equal(r.code, 0, r.out);
    assert.ok(!fs.existsSync(m.p(BRIEF)) && !fs.existsSync(m.t.claude), r.out);
  });

  /** The marker line of a file of phw's without its profile field, as an earlier release wrote it. @param {string} f */
  const asEarlier = (f) => fs.writeFileSync(f, read(f).replace(/; profile: [^;\n]*/, ''));
  const userConf = (/** @type {ReturnType<typeof machine>} */ m) => m.p(DATA + '/clipboard.conf');
  const adminConf = (/** @type {ReturnType<typeof machine>} */ m) => m.t.bin + '/clipboard.conf';
  const dropData = (/** @type {ReturnType<typeof machine>} */ m) => fs.rmSync(m.p(DATA), { recursive: true, force: true });

  test('no brief and no record that can be trusted: the profile is not known', () => {
    /** @type {Array<[string, (m: ReturnType<typeof machine>) => void]>} */
    const traces = [
      ['a clipboard.conf of an earlier release', (m) => asEarlier(userConf(m))],
      ['a clipboard.conf of an earlier release alone', (m) => { asEarlier(userConf(m)); fs.rmSync(m.root, { recursive: true, force: true }); fs.mkdirSync(m.root); }],
      ['the admin layer alone, recording a folder', dropData],
      ['the admin layer of an earlier release alone', (m) => { dropData(m); asEarlier(adminConf(m)); }],
    ];
    for (const [label, leave] of traces) {
      const m = machine();
      installed(m, [], { WORKSTATION_OVERLAY: profile('FOXTROT') });
      fs.rmSync(m.p(BRIEF));
      leave(m);
      const before = m.snapshot();
      for (const args of [['install'], ['install', '--yes'], ['update', '--yes'], ['install-user'], ['install-admin']]) {
        const r = args[0].startsWith('install-') ? m.internal(args) : m.phw(args);
        assert.equal(r.code, 2, label + ' ' + args.join(' ') + '\n' + r.out);
        assert.ok(r.out.includes('phw finds an install on this machine and no record of the profile it was made with') && r.out.includes('WORKSTATION_OVERLAY=DIR'), r.out);
        assert.equal(m.snapshot(), before, label + ': ' + args.join(' ') + ' wrote');
      }
      const c = m.phw(['check']);
      assert.equal(c.code, 1, c.out);
      assert.ok(c.out.includes('PROFILE  not known'), c.out);
      const s = m.phw(['status']);
      assert.equal(s.code, 0, s.out);
      assert.ok(s.out.includes('  profile          not known'), s.out);
      assert.ok(m.phw(['status', '--summary']).out.includes(' · PROFILE not known'));
    }
  });

  test('with no brief, the record of the user layer is read, and the admin layer\'s when it says none', () => {
    const dir = profile('KILO');
    const m = machine();
    installed(m, [], { WORKSTATION_OVERLAY: dir });
    fs.rmSync(m.p(BRIEF));
    installed(m);
    assert.equal(decodeProfile(String(m.field())), dir);
    assert.ok(m.brief().includes('KILO brief rule'));
    const none = machine();
    installed(none, [], { WORKSTATION_OVERLAY: 'none' });
    fs.rmSync(none.p(BRIEF));
    dropData(none);
    installed(none);
    assert.equal(none.field(), 'none');
  });

  for (const layers of [[], ['--no-admin']]) {
    test('a first install that left the user\'s own CLAUDE.md alone is repeated once it is moved ' + (layers[0] ?? '(both layers)'), () => {
      for (const [named, field] of /** @type {Array<[Record<string, string>, string]>} */ ([[{}, 'none'], [{ WORKSTATION_OVERLAY: profile('LIMA') }, 'LIMA']])) {
        const m = machine();
        put(m.p(BRIEF), '# mine\n');
        const first = m.phw(['install', '--yes', ...layers], named);
        assert.equal(first.code, 1, first.out);
        assert.equal(m.brief(), '# mine\n');
        fs.renameSync(m.p(BRIEF), m.p('mine.md'));
        const again = installed(m, layers);
        assert.ok(String(m.field()).endsWith(field), again.out);
      }
    });
  }

  test('install --admin on a new machine, then install: none goes on, and a folder is asked for', () => {
    const m = machine();
    installed(m, ['--admin']);
    installed(m, ['--admin']);
    installed(m);
    assert.equal(m.field(), 'none');
    const other = machine();
    installed(other, ['--admin'], { WORKSTATION_OVERLAY: profile('MIKE') });
    const r = other.phw(['install', '--yes']);
    assert.equal(r.code, 2, r.out);
    assert.ok(r.out.includes('no record of the profile'), r.out);
  });

  test('a run stopped between the two layers reaches the roll-back offer, then goes on with none or asks', () => {
    for (const named of /** @type {Array<Record<string, string>>} */ ([{}, { WORKSTATION_OVERLAY: profile('NOVEMBER') }])) {
      const m = machine();
      installed(m, ['--admin'], named);
      // As a stopped run leaves its journal: no end event.
      const journals = m.p('.local/state/' + NAME + '/journal');
      for (const f of fs.readdirSync(journals)) {
        const file = path.join(journals, f);
        fs.writeFileSync(file, read(file).split('\n').filter((l) => !l.includes('"event":"end"')).join('\n'));
      }
      assert.ok(m.phw(['status']).out.includes('stopped part-way'), 'control: status names the run');
      const r = m.phw(['install', '--yes']);
      const offer = r.out.indexOf('An earlier install stopped part-way');
      assert.ok(offer >= 0, r.out);
      if (named.WORKSTATION_OVERLAY === undefined) {
        assert.equal(r.code, 0, r.out);
        assert.equal(m.field(), 'none');
      } else {
        assert.equal(r.code, 2, r.out);
        assert.ok(r.out.indexOf('no record of the profile') > offer, r.out);
        assert.ok(!fs.existsSync(m.p(BRIEF)));
      }
    }
  });

  test('uninstall with a recorded folder that is gone, or is a file, removes everything', () => {
    for (const spoil of [(/** @type {string} */ _d) => {}, (/** @type {string} */ d) => fs.writeFileSync(d, 'a file')]) {
      const m = machine();
      const dir = profile('OSCAR');
      installed(m, [], { WORKSTATION_OVERLAY: dir });
      fs.renameSync(dir, dir + '.away');
      spoil(dir);
      const r = m.phw(['uninstall', '--yes']);
      assert.equal(r.code, 0, r.out);
      for (const f of [m.p(BRIEF), m.t.claude, m.t.brief, userConf(m), adminConf(m)]) assert.ok(!fs.existsSync(f), f + '\n' + r.out);
      for (const d of ['.claude/agents', '.claude/skills']) {
        assert.deepEqual(fs.existsSync(m.p(d)) ? fs.readdirSync(m.p(d)) : [], [], d + '\n' + r.out);
      }
      assert.ok(!read(m.p('.claude/settings.json')).includes('pattern-check'), r.out);
    }
  });

  test('the fixed-pattern check still reads clipboard.conf, with the profile field on its marker line', () => {
    const dir = profile('PAPA');
    put(path.join(dir, 'clipboard.conf'), 'notice_blocked=PAPA blocked {categories}\n');
    const m = machine();
    installed(m, [], { WORKSTATION_OVERLAY: dir });
    for (const [script, conf] of [[m.p(DATA + '/pattern-check/src/hooks/pattern-check.js'), userConf(m)], [m.t.bin + '/hook/src/hooks/pattern-check.js', adminConf(m)]]) {
      if (!fs.existsSync(script)) installed(m, ['--no-admin']);
      assert.equal(profileField(read(conf).split('\n')[0]), encodeProfile(dir), conf);
      const token = ['gh', 'p_', 'Ab'.repeat(18)].join('');
      const r = spawnSync(process.execPath, [script, 'prompt', '--harness', 'claude', '--config', conf], { input: JSON.stringify({ prompt: 'x ' + token }), env: m.env, encoding: 'utf8' });
      assert.ok(r.stdout.includes('PAPA blocked'), script + ': ' + r.stdout + r.stderr);
    }
  });

  test('the variable wins and is kept, also between two profiles that render the same text', () => {
    const m = machine();
    const one = profile('GOLF');
    const two = path.join(tempDir('profile'), 'twin');
    fs.cpSync(one, two, { recursive: true });
    installed(m, [], { WORKSTATION_OVERLAY: one });
    for (const args of [['check'], ['status'], ['status', '--summary']]) {
      const r = m.phw(args, { WORKSTATION_OVERLAY: two });
      assert.ok(r.out.includes('WORKSTATION_OVERLAY names ' + two + '; installed: ' + one), args.join(' ') + '\n' + r.out);
    }
    installed(m, [], { WORKSTATION_OVERLAY: two });
    assert.equal(decodeProfile(String(m.field())), two);
    const three = profile('HOTEL');
    installed(m, [], { WORKSTATION_OVERLAY: three });
    assert.equal(decodeProfile(String(m.field())), three);
    assert.ok(m.brief().includes('HOTEL brief rule') && !m.brief().includes('GOLF'));
    assert.ok(rules(m).includes('HOTEL deny rule') && !rules(m).includes('GOLF'));
    installed(m);
    assert.equal(decodeProfile(String(m.field())), three);
  });

  test('repository is recorded as the word from a checkout and an npm install, never as a path', () => {
    for (const c of [checkout(), npmCopy()]) {
      const m = machine(c.entry);
      const env = { WORKSTATION_OVERLAY: 'repository' };
      installed(m, [], env);
      assert.equal(m.field(), 'repository');
      assert.ok(!m.brief().includes(c.tree), 'no path of the copy');
      for (const args of [['check'], ['status']]) {
        const r = m.phw(args, env);
        assert.equal(r.code, 0, args.join(' ') + '\n' + r.out);
      }
      const u = m.phw(['update', '--yes'], { ...env, ...('npm' in c ? { PHW_NPM: String(c.npm) } : {}) });
      assert.equal(u.code, 0, u.out);
      assert.equal(m.field(), 'repository');
      const r = m.phw(['uninstall', '--yes'], env);
      assert.equal(r.code, 0, r.out);
    }
  });

  test('a folder named ./repository is that folder, and the word reaches the npx route as the word', () => {
    const dir = tempDir('pm-rel');
    fs.mkdirSync(path.join(dir, 'repository'));
    const here = overlayOf({ HOME: dir, WORKSTATION_OVERLAY: './repository' }, dir);
    assert.ok(!('err' in here));
    assert.equal(here.env.WORKSTATION_OVERLAY, path.join(dir, 'repository'));
    const npx = path.join(tempDir('pm-npx'), '_npx', 'abc', 'node_modules', 'phw');
    put(path.join(npx, 'package.json'), '{"name": "phw", "version": "13.2.0"}\n');
    /** @type {Array<string | undefined>} */
    const got = [];
    const run = (/** @type {string} */ _exe, /** @type {string[]} */ args) => {
      if (args[0] !== 'pack') return /** @type {[number, string[]]} */ ([0, []]);
      fs.writeFileSync(path.join(args[args.indexOf('--pack-destination') + 1], 'phw.tgz'), 'x');
      return /** @type {[number, string[]]} */ ([0, ['phw.tgz']]);
    };
    const modules = tempDir('pm-modules');
    put(path.join(modules, 'lib', 'node_modules', 'phw', 'bin', 'phw.js'), '');
    const resolved = overlayOf({ HOME: dir, WORKSTATION_MANAGED_ROOT: dir, WORKSTATION_OVERLAY: 'repository' }, dir);
    assert.ok(!('err' in resolved));
    install({ yes: true }, { HOME: dir, WORKSTATION_MANAGED_ROOT: dir, PHW_NPM: '/stand-in/npm', npm_config_global_prefix: modules, ...resolved.env },
      { out: () => {}, err: () => {} }, { root: npx, asking: false, run, pass: (_e, _a, env) => { got.push(env.WORKSTATION_OVERLAY); return 0; } });
    assert.deepEqual(got, ['repository']);
  });

  test('a folder whose name holds what could end the field or the comment is read back as the same folder', () => {
    const name = 'a b;c"d%e@f é-->g';
    const dir = profile('INDIA', path.join(tempDir('profile'), name));
    const m = machine();
    installed(m, [], { WORKSTATION_OVERLAY: dir });
    const line = m.brief().split('\n')[0];
    assert.equal(line.indexOf('-->'), line.length - 3, line);
    assert.match(line, /; release: [^;]+; commit: [^;]+; sha256: [0-9a-f]{64}; do not edit, re-run the installer -->$/);
    assert.equal(decodeProfile(String(m.field())), dir);
    const before = m.snapshot();
    installed(m);
    assert.equal(m.snapshot(), before);
    assert.equal(decodeProfile(encodeProfile('/x/a;b -->')), '/x/a;b -->');
  });

  test('the admin stage, rendered with the variable unset, holds the recorded profile', () => {
    const m = machine();
    const dir = profile('JULIETT');
    installed(m, ['--no-admin'], { WORKSTATION_OVERLAY: dir });
    const r = m.internal(['install-admin']);
    assert.equal(r.code, 0, r.out);
    const stage = String(/STAGED {2}(\S+)/.exec(r.out)?.[1]);
    assert.ok(read(path.join(stage, 'claude.json')).includes('JULIETT deny rule'), 'auto mode rules');
    // The settings come from install-user in a throwaway home, where the installed brief is not visible.
    assert.ok(read(path.join(stage, 'bin', 'clipboard.conf')).includes('max_bytes=100007'), 'clipboard.conf');
  });
});
