// phw check as a command (#494, S23 of #470): its arguments, where the overlay travels, the
// prerequisites section it always prints, and which implementation each platform reaches. Throwaway HOMEs only; the
// prerequisites section reads an empty declaration so nothing on this machine's PATH is probed.
import { test, describe, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import * as check from '../../src/commands/check.js';
import { throwawayHome } from '../helpers/home.js';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

describe('arguments', () => {
  /** @type {import('../helpers/home.js').Home} */
  let h;
  beforeEach(() => { h = throwawayHome('check-args'); });
  afterEach(() => h.cleanup());

  test('an unknown argument or a bad overlay is a usage error, before anything runs', () => {
    const overlay = "phw: WORKSTATION_OVERLAY takes 'none', 'repository' or an existing directory";
    /** @type {Array<[string[], string, Record<string, string>]>} */
    const cases = [[['--bogus'], 'phw: unknown argument for check: --bogus', {}], [['--verbose'], 'phw: unknown argument for check: --verbose', {}],
      [[], overlay, { WORKSTATION_OVERLAY: '/nonexistent/s23' }], [[], overlay, { WORKSTATION_OVERLAY: '-x' }], [['--verify'], overlay, { WORKSTATION_OVERLAY: '/nonexistent/s23' }]];
    for (const [argv, msg, more] of cases) {
      /** @type {string[]} */
      const err = [];
      /** @type {string[]} */
      const out = [];
      assert.equal(check.main(argv, { ...h.env, ...more }, { cwd: h.dir, out: (l) => out.push(l), err: (l) => err.push(l) }), 2, argv.join(' '));
      assert.deepEqual(err, [msg]);
      assert.deepEqual(out, []);
    }
  });

  test('the overlay travels in the environment, never in an installer\'s argv', () => {
    const dir = path.join(h.dir, 'prof');
    fs.mkdirSync(dir);
    const p = check.parse(['--verify'], { ...h.env, WORKSTATION_OVERLAY: 'prof' }, h.dir);
    assert.ok(p.err === undefined);
    assert.equal(p.child.WORKSTATION_OVERLAY, fs.realpathSync(dir));
    assert.equal(p.verify, true);
    const none = check.parse([], { ...h.env, WORKSTATION_OVERLAY: 'none' }, h.dir);
    const unset = check.parse([], h.env, h.dir);
    assert.ok(none.err === undefined && unset.err === undefined);
    assert.equal(none.child.WORKSTATION_OVERLAY, 'none');
    assert.equal(unset.child.WORKSTATION_OVERLAY, 'none', 'a new machine: none, given to every child');
    for (const args of [check.userCheck(['--check', '--hooks=user'], p.child)[1],
      check.adminCheck(['--check'], p.child)[1]]) {
      assert.ok(!args.some((a) => a.includes('overlay') || a.includes('prof')), args.join(' '));
    }
    assert.deepEqual(check.adminCheck(['--check'], { WORKSTATION_MANAGED_ROOT: '/r' })[1].slice(-3), ['install-admin', '--check', '--root=/r']);
  });
});

describe('the prerequisites section', { skip: process.platform === 'win32' && 'POSIX paths' }, () => {
  test('phw check always prints it, after the installed state, and a missing required item fails the check', () => {
    const h = throwawayHome('check-prereq');
    try {
      const decl = path.join(h.dir, 'decl.json');
      const env = { ...h.env, WORKSTATION_PREREQUISITES: decl, WORKSTATION_OVERLAY: 'none', PATH: '/usr/bin:/bin' };
      /** @param {string} command @param {Record<string, string>} [more] */
      const run = (command, more = {}) => {
        fs.writeFileSync(decl, JSON.stringify({ lanes: {}, items: [{ id: 'x', name: 'x', category: 'c', required: 'required', manual: 'm', presence: { commands: [command] } }] }));
        const p = spawnSync(process.execPath, [path.join(REPO, 'bin', 'phw.js'), 'check'], { env: { ...env, ...more }, cwd: h.dir, encoding: 'utf8' });
        return p.stdout;
      };
      const missing = run('checkov');
      assert.match(missing, /^MISSING [^\n]*CLAUDE\.md/m, 'the installed state is in the same run');
      assert.ok(missing.indexOf('PREREQ  ') > missing.indexOf('METHOD  '), 'after the installed state');
      assert.match(missing, /^PREREQ {2}1 required item\(s\) missing; check-only, nothing was applied$/m);
      assert.match(run('git'), /^PREREQ {2}0 required item\(s\) missing/m);
      // #798: a project thread gets one more line, the last; a regular cloud session gets none.
      assert.match(run('git', { CLAUDE_CODE_REMOTE: 'true', CLAUDE_CODE_PROJECTS_SESSION: '1' }), /\nTHREAD {2}of an install, a claude\.ai project thread loads only the skills[^\n]*\n$/);
      assert.ok(!run('git', { CLAUDE_CODE_REMOTE: 'true' }).includes('THREAD  '));
    } finally {
      h.cleanup();
    }
  });
});

describe('where phw check runs', () => {
  test('./phw is the Node command (#495), and the Python check is gone', () => {
    const launcher = fs.readFileSync(path.join(REPO, 'phw'), 'utf8').replaceAll('\r\n', '\n');
    assert.match(launcher, /^#!\/usr\/bin\/env node\n/);
    assert.match(launcher, /^import '\.\/bin\/phw\.js';$/m);
    for (const gone of ['workstation.py', 'prerequisites.py', 'prerequisites_test.py', 'merge_authority.py', 'merge_authority_test.py']) {
      assert.ok(!fs.existsSync(path.join(REPO, 'global', gone)), gone);
    }
  });

});
