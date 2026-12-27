// phw install, update and uninstall in Node (#495, S24 of #470; postinstall until #584): the cases of the deleted
// global/workstation_test.py that the parity golden (lifecycle-golden.test.js) does not already hold, as
// node:test. Throwaway HOMEs and admin roots only (WORKSTATION_MANAGED_ROOT, so no sudo ever runs); never a
// real configuration. The pty arm runs a real terminal through test/helpers/pty-run.py (CPython's pty module),
// since #590 removed the vendored node-pty with the paste wrapper, its only runtime user.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { throwawayHome, which } from '../helpers/home.js';
import { issues, show, adminAccess, asRoot, SUDO, confirm } from '../../src/lib/lifecycle.js';
import { install } from '../../src/commands/install.js';
import { uninstall } from '../../src/commands/uninstall.js';
import { latestRelease, updateLines, npmBinary, update } from '../../src/commands/update.js';
import { main, parse } from '../../src/commands/lifecycle.js';
import { adminPresent } from '../../src/lib/readers/admin.js';
import { NO_THIRD_PARTY, PROFILE_NOTE } from '../../src/lib/third-party.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const POSIX = process.platform !== 'win32';
const JQ = !!which('jq');
const cleanups = /** @type {Array<() => void>} */ ([]);
after(() => cleanups.forEach((c) => c()));

/** An Io that keeps what it is given. */
function sink() {
  const s = { text: '', err: '', io: /** @type {import('../../src/lib/lifecycle.js').Io} */ ({ out: (t) => { s.text += t; }, err: (t) => { s.err += t; }, tty: false }) };
  return s;
}

/** A throwaway HOME and admin root, with an environment that names nothing of the real one. @param {string} label */
function box(label) {
  const h = throwawayHome(label);
  cleanups.push(h.cleanup);
  // The installers' own rule: a start-up file is written for $SHELL; /bin/sh is one they know no file for.
  const env = { PATH: process.env.PATH || '', HOME: h.home, TMPDIR: path.join(h.dir, 'tmp'), WORKSTATION_MANAGED_ROOT: h.root, SHELL: '/bin/sh',
    LANG: 'C.UTF-8', WORKSTATION_OVERLAY: 'none', PHW_NODE: process.execPath, PHW_CMD: './phw' };
  return { ...h, env };
}

/** Files under dir, relative. @param {string} dir */
const filesUnder = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter((d) => d.isFile()) : []);

test('install lines: an owner value is a pending write; CHANGED, RETIRED and LEFT lines are always shown (Issue #145)', () => {
  const drift = ['DRIFT   /h/.claude/settings.json: install would change model "opus[1m]" -> "claude-opus-5-5[1m]" (model defaults claude-code)',
    'OK      /h/.claude/settings.json: x (model defaults claude-code)'];
  assert.equal(issues(drift), 1);
  const changed = ['CHANGED /h/.claude/settings.json: model "opus[1m]" -> "claude-opus-5-5[1m]" (model defaults claude-code; previous file kept as /h/.claude/settings.json.pmhwc-models-backup)'];
  assert.equal(issues(changed), 0);
  const s = sink();
  show(['OK      /h/a', 'CHANGED /h/.zshrc: paste-wrapper start-up block present -> absent (previous file kept as /h/.zshrc.pmhwc-backup)', 'WROTE   /h/b',
    'RETIRED /h/.codex/AGENTS.md: removed', 'LEFT    /h/.kiro/settings/mcp.json: a symbolic link; nothing changed'], false, s.io);
  assert.deepEqual(s.text.split('\n').filter(Boolean), ['    CHANGED /h/.zshrc: paste-wrapper start-up block present -> absent (previous file kept as /h/.zshrc.pmhwc-backup)',
    '    RETIRED /h/.codex/AGENTS.md: removed', '    LEFT    /h/.kiro/settings/mcp.json: a symbolic link; nothing changed']);
});

test('install shows the notes on the profile without --verbose, and no other NOTE', () => {
  const s = sink();
  show([NO_THIRD_PARTY, PROFILE_NOTE + 'x', 'NOTE    other'], false, s.io);
  assert.deepEqual(s.text.split('\n').filter(Boolean), ['    ' + NO_THIRD_PARTY, '    ' + PROFILE_NOTE + 'x']);
});

test('sudo never runs without a terminal, and is one call that asks for the password itself (Issue #113)', () => {
  const s = sink();
  assert.equal(adminAccess(false, {}, s.io), false);
  assert.equal(s.text, '');
  assert.equal(adminAccess(true, {}, s.io), true);
  assert.match(s.text, /==> Administrator access\n/);
  assert.equal(adminAccess(false, { WORKSTATION_MANAGED_ROOT: '/tmp/x' }, s.io), true);
  const [exe, args] = asRoot(['/bin/sh', 'x.sh', '--remove'], {});
  assert.equal(exe, SUDO);
  assert.equal(args[0], '-k');
  assert.ok(!args.includes('-n') && !args.includes('-v'));
  assert.deepEqual(args.slice(-3), ['/bin/sh', 'x.sh', '--remove']);
  assert.deepEqual(asRoot(['/bin/sh', 'x.sh', '--remove'], { WORKSTATION_MANAGED_ROOT: '/tmp/r' }), ['/bin/sh', ['x.sh', '--remove', '--root=/tmp/r']]);
});

test('latest release: numeric order and strictness', () => {
  assert.equal(latestRelease(['v3.0.0', 'v3.10.0', 'v3.9.9', 'v4.0.0-rc1', 'v10', 'latest', 'v3.2.1']), 'v3.10.0');
  assert.equal(latestRelease(['v1', 'rc', 'v2.0.0-beta']), null);
  assert.equal(latestRelease([' v1.0.0 ', 'v1.0.0']), 'v1.0.0');
});

test('update lines: the npm line for no tag, a tag, and a refused tag', () => {
  const major = /^current_version\s*=\s*"(\d+\.\d+\.\d+)"/m.exec(fs.readFileSync(path.join(ROOT, '.bumpversion.toml'), 'utf8'));
  assert.deepEqual(updateLines(undefined, ROOT).out, ['UPDATE  run this npm line, then phw install:', 'RUN     npm install -g github:tedeuxx/phw#semver:^' + major?.[1]]);
  assert.deepEqual(updateLines('v4.2.0', ROOT).out?.[1], 'RUN     npm install -g github:tedeuxx/phw#v4.2.0');
  for (const bad of ['4.2.0', 'v4.2', 'main', 'v4.2.0;x']) assert.deepEqual(updateLines(bad, ROOT), { code: 2, err: 'REFUSE  the tag must be a numeric release, vX.Y.Z' });
  assert.deepEqual(updateLines(undefined, path.join(ROOT, 'no-such-dir')).out?.[1], 'RUN     npm install -g github:tedeuxx/phw#semver:*');
});

test('npm is found beside the running node by absolute path, never on PATH', { skip: !POSIX && 'POSIX: phw update in an npm install is macOS and Linux' }, () => {
  const b = box('npm-binary');
  const node = path.join(b.dir, 'n', 'node');
  fs.mkdirSync(path.dirname(node));
  fs.writeFileSync(node, '');
  assert.equal(npmBinary({}, node), null);
  fs.writeFileSync(path.join(b.dir, 'n', 'npm'), '#!/bin/sh\n', { mode: 0o755 });
  assert.equal(npmBinary({}, node), path.join(b.dir, 'n', 'npm'));
  assert.equal(npmBinary({ PHW_NPM: '/abs/npm' }, node), '/abs/npm');
  assert.equal(npmBinary({ PHW_NPM: 'rel/npm' }, 'node'), null);
});

test('update without git on PATH refuses with a line, before anything runs', { skip: !POSIX && 'POSIX' }, () => {
  const b = box('nogit');
  const root = path.join(b.dir, 'checkout');
  fs.mkdirSync(path.join(root, '.git'), { recursive: true });
  const s = sink();
  assert.equal(update(undefined, {}, { PATH: path.join(b.dir, 'empty') }, s.io, { root }), 2);
  assert.equal(s.err, 'REFUSE  git was not found on PATH; update needs it\n');
  assert.equal(s.text, '');
});

test('ADR-0078: an npm install is not updated to a release from before the rename; it says how to go back', { skip: !POSIX && 'POSIX' }, () => {
  const b = box('rename');
  const root = path.join(b.dir, 'pkg');
  fs.mkdirSync(root);
  fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ name: 'phw', version: '13.0.0' }));
  const npm = path.join(b.dir, 'npm');
  fs.writeFileSync(npm, '#!/bin/sh\necho ran >> "' + path.join(b.dir, 'ran') + '"\nexit 9\n', { mode: 0o755 });
  const s = sink();
  assert.equal(update('v12.1.0', {}, { PHW_NPM: npm }, s.io, { root }), 2);
  assert.ok(s.err.includes('`npm uninstall -g phw`, `npm install -g github:tedeuxx/phw#v12.1.0`, then `mhw install`'), s.err);
  // v4's command had another name, so the way back names that one.
  const old = sink();
  assert.equal(update('v4.1.0', {}, { PHW_NPM: npm }, old.io, { root }), 2);
  assert.ok(old.err.includes('#v4.1.0`, then `workstation install`'), old.err);
  assert.ok(!fs.existsSync(path.join(b.dir, 'ran')), 'npm ran');
  // Control: the first release under the new name reaches npm.
  assert.equal(update('v13.0.0', {}, { PHW_NPM: npm }, sink().io, { root }), 9);
  assert.ok(fs.existsSync(path.join(b.dir, 'ran')));
});

test('ADR-0078: mhw is phw with one line of notice on stderr, as a package command and in a checkout', () => {
  /** @param {string} file @param {string[]} args */
  const run = (file, args) => {
    const p = spawnSync(process.execPath, [path.join(ROOT, file), ...args], { encoding: 'utf8', timeout: 60000 });
    return [p.status, p.stdout, p.stderr];
  };
  const notice = 'mhw is now phw: run `phw` instead; the `mhw` command is removed in the next major release\n';
  for (const args of [['--help'], ['no-such-command']]) {
    const [code, out, err] = run('bin/phw.js', args);
    for (const file of ['bin/mhw.js', 'mhw']) assert.deepEqual(run(file, args), [code, out, notice + err], file + ' ' + args[0]);
  }
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).bin, { phw: 'bin/phw.js', mhw: 'bin/mhw.js' });
});

test('main refuses a bad WORKSTATION_OVERLAY before running anything, for install, update and uninstall', () => {
  for (const cmd of ['install', 'uninstall', 'update']) {
    const s = sink();
    assert.equal(main([cmd], { PATH: '', WORKSTATION_OVERLAY: '/nonexistent/overlay/dir' }, { io: s.io }), 2);
    assert.equal(s.err, "phw: WORKSTATION_OVERLAY takes 'none', 'repository' or an existing directory\n");
    assert.equal(s.text, '');
  }
  assert.deepEqual(parse('update', ['v1.0.0', '--yes']), { command: 'update', verbose: false, admin: false, wanted: 'v1.0.0', yes: true, noAdmin: false, method: false });
  assert.deepEqual(parse('install', ['--yes', 'x']), { err: 'phw: unknown argument for install: x' });
});

test('RETURN reads one key; anything else aborts (no terminal: the first character of a line)', { skip: !POSIX && 'POSIX' }, () => {
  // Without a terminal on fd 0, confirm() reads a line; the parity golden never reaches it (no terminal).
  const probe = 'import { confirm } from ' + JSON.stringify(path.join(ROOT, 'src', 'lib', 'lifecycle.js')) + ';\n'
    + 'process.exitCode = confirm({}, { out: () => {}, err: () => {}, tty: false }) ? 0 : 1;\n';
  for (const [input, code] of /** @type {Array<[string, number]>} */ ([['\n', 0], ['n\n', 1], ['', 1], ['yes\n', 1], ['x', 1], ['\r\n', 0]])) {
    const p = spawnSync(process.execPath, ['--input-type=module', '-e', probe], { input, encoding: 'utf8', timeout: 20000 });
    assert.equal(p.status, code, JSON.stringify(input) + ': ' + p.stderr);
  }
  assert.equal(typeof confirm, 'function');
});

test('an admin layer that was planned and not installed is not a success (PR #114 lens)', { skip: (!POSIX || !JQ) && 'POSIX sh and jq' }, () => {
  const b = box('partial');
  const s = sink();
  const code = install({ yes: true }, b.env, s.io, { asking: false, access: () => false });
  assert.equal(code, 1, s.text);
  assert.ok(s.text.includes('Partly installed: your settings are in place; the system-wide protections are not.'), s.text);
  assert.ok(!s.text.includes('Installation successful!'));
  assert.match(s.text, /^1\. Run `\S+ install` in a terminal to install the system-wide protections/m);
  assert.ok(fs.existsSync(path.join(b.home, '.claude', 'CLAUDE.md')));
  assert.deepEqual(filesUnder(b.root), []);
});

test('a failed admin-layer removal still removes the user layer, and the uninstall is incomplete (QA U2 on PR #542)', { skip: !POSIX && 'the admin layer is macOS and Linux only' }, () => {
  // workstation.py went on to install.sh --uninstall after install-managed.sh --remove failed; so does Node, with
  // the installers that replaced them (phw install-admin, #496, and phw install-user, #503).
  const b = box('remove-fails');
  const dropin = b.root + (process.platform === 'darwin' ? '/Library/Application Support/ClaudeCode' : '/etc/claude-code')
    + '/managed-settings.d/50-personal-multi-harness-workstation-configuration.json';
  fs.mkdirSync(path.dirname(dropin), { recursive: true });
  fs.writeFileSync(dropin, '{"personal-multi-harness-workstation-configuration": "x"}');
  /** @type {string[][]} */
  const calls = [];
  const s = sink();
  const code = uninstall({ yes: true }, b.env, s.io, {
    asking: false, access: () => true,
    run: (exe, args) => {
      calls.push([exe, ...args]);
      return args.includes('--remove') ? [5, ['REFUSE  stand-in: the removal failed']] : [0, ['REMOVED stand-in user layer']];
    },
  });
  assert.equal(code, 1, s.text);
  assert.equal(calls.length, 2, JSON.stringify(calls));
  assert.ok(calls[0].includes('--remove') && calls[0].includes('install-admin') && calls[0][0] === process.execPath, JSON.stringify(calls[0]));
  assert.ok(calls[1].includes('--uninstall') && calls[1].includes('install-user') && calls[1][0] === process.execPath, JSON.stringify(calls[1]));
  assert.ok(s.text.includes('==> Removing your settings\n'), s.text);
  assert.ok(s.text.includes('Uninstall incomplete:\n  - System-wide protections (exit 5; `'), s.text);
  assert.ok(!s.text.includes('Uninstall complete.'), s.text);
});

test('a managed brief of phw\'s left alone on disk is still an admin layer to remove; someone else\'s is not', { skip: !POSIX && 'the admin layer is macOS and Linux only' }, () => {
  // An earlier release's uninstall does not know the file, so it stays behind after a rollback.
  const b = box('brief-left');
  const brief = b.root + (process.platform === 'darwin' ? '/Library/Application Support/ClaudeCode' : '/etc/claude-code') + '/CLAUDE.md';
  fs.mkdirSync(path.dirname(brief), { recursive: true });
  fs.writeFileSync(brief, '# A company\'s own brief\n');
  assert.equal(adminPresent(b.env), false);
  fs.writeFileSync(brief, '<!-- managed-by: personal-multi-harness-workstation-configuration; source: global/AGENTS.md; release: v1.0.0; commit: abc; do not edit, re-run the installer -->\n\n# phw global brief\n');
  assert.equal(adminPresent(b.env), true);
  const s = sink();
  assert.equal(uninstall({ yes: true }, b.env, s.io, { asking: false, access: () => false }), 1, s.text);
  assert.ok(!s.text.includes('Uninstall complete.'), s.text);
});

test('an uninstall that leaves the admin layer is partly removed, and names no npm uninstall (PR #114 lens)', { skip: (!POSIX || !JQ) && 'POSIX sh and jq' }, () => {
  const b = box('partial-un');
  const s = sink();
  assert.equal(install({ yes: true }, b.env, s.io, { asking: false }), 0, s.text);
  assert.ok(adminPresent(b.env));
  const u = sink();
  const code = uninstall({ yes: true }, b.env, u.io, { asking: false, access: () => false, npm: true });
  assert.equal(code, 1, u.text);
  assert.ok(adminPresent(b.env));
  assert.ok(u.text.includes('Partly removed: your settings are gone; the system-wide protections are still installed.'), u.text);
  assert.ok(!u.text.includes('Uninstall complete.'));
  assert.ok(!u.text.includes('npm uninstall'));
  assert.match(u.text, /^1\. Run `\S+ uninstall` in a terminal to remove the system-wide protections/m);
});

/** @param {string} section */
function briefSection(section) {
  const brief = fs.readFileSync(path.join(ROOT, 'global', 'AGENTS.md'), 'utf8').replaceAll('\r\n', '\n');
  assert.ok(brief.includes('\n## ' + section + '\n'), section);
  return brief.split('\n## ' + section + '\n')[1].split('\n## ')[0].split(/\s+/).filter(Boolean).join(' ');
}

test("the user-level brief's session-start, goal, close and hook sections (Issues #80, #11, #65; ADR-0035)", () => {
  const cases = /** @type {Array<[string, string[]]>} */ ([
    ['Session-start runtime summary', ['phw status --summary', 'phw status --verbose', 'Claude Code `/status`', 'agent harness']],
    ['Session goal anchor', ['objective with the owner in one line', 'Claude Code `/goal`', 'first reply', 'not a hook']],
    ['Session close', ['`Objective reached: <objective>`', 'evidence', 'Never ask whether to close', 'what is left', 'not a hook']],
    ['Hooks only for existential risk', ['Use hooks on this workstation only to mitigate existential risk', 'An exception is the owner\'s, declared in the profile.',
      'leftover to remove, not an exception; `phw status` lists it', 'not enforcement']],
  ]);
  for (const [section, needles] of cases) {
    const text = briefSection(section);
    for (const n of needles) assert.ok(text.includes(n), section + ': ' + n);
  }
  // The reference owner's own exception stands in his profile, not in the common brief.
  const own = fs.readFileSync(path.join(ROOT, 'overlay', 'principles.md'), 'utf8').split(/\s+/).join(' ');
  for (const n of ['The one exception to *Hooks only for existential risk* is the iTerm `cc-status` hooks', 'they make no permission decision',
    "add one line to the model's context on each prompt submit and at session start."]) assert.ok(own.includes(n), n);
});

// ------------------------------------------------------------------- the conversation in a real terminal

const PY = which('python3');
// The pty driver is CPython (#590; declared in .github/runtime-guard-allowance.json, #502). Off CI a missing
// python3 skips the arm; on CI (CI set, as every GitHub runner sets it) it fails, so the arm never goes dark there.
const ON_CI = !!process.env.CI;
const ptySkip = (!POSIX && 'POSIX') || (!JQ && 'needs jq') || (!PY && !ON_CI && 'needs python3 for the pty driver') || false;

/** `./phw install` with no overlay on a pty, answering the prompt with key. @param {ReturnType<typeof box>} b @param {string} key */
function inTerminal(b, key) {
  assert.ok(PY, 'CI is set and python3 is not on PATH: the pty driver (test/helpers/pty-run.py) cannot run, and on CI that is a failure, not a skip');
  /** @type {Record<string, string>} */
  const env = { ...b.env, TERM: 'dumb', NO_COLOR: '1' };
  env.WORKSTATION_OVERLAY = 'none';
  const p = spawnSync(/** @type {string} */ (PY), ['-I', '-B', path.join(ROOT, 'test', 'helpers', 'pty-run.py'), Buffer.from(key).toString('hex'), '120', '--',
    process.execPath, path.join(ROOT, 'phw'), 'install'], { cwd: b.dir, env, encoding: 'utf8', timeout: 150000 });
  assert.equal(p.status, 0, p.stderr);
  const r = JSON.parse(p.stdout.trim().split('\n').pop() || '{}');
  assert.notEqual(r.code, null, 'no exit within 120 s: ' + String(r.text).slice(-400));
  return { code: /** @type {number} */ (r.code), text: String(r.text).replaceAll('\r\n', '\n') };
}

test('live: in a real terminal, RETURN installs and another key aborts (Issue #113)', { skip: ptySkip }, () => {
  const b = box('pty');
  const brief = path.join(b.home, '.claude', 'CLAUDE.md');
  const no = inTerminal(b, 'n');
  assert.equal(no.code, 1, no.text);
  assert.ok(no.text.includes('Aborted; nothing was changed.'), no.text);
  assert.ok(!fs.existsSync(brief));
  const ctrlC = inTerminal(b, '\x03');
  assert.equal(ctrlC.code, 1, ctrlC.text);
  assert.ok(!fs.existsSync(brief));
  // RETURN is the only answer it asks for.
  const yes = inTerminal(b, '\r');
  assert.equal(yes.code, 0, yes.text);
  assert.ok(yes.text.includes('Installation successful!'), yes.text);
  assert.match(yes.text, /^1\. Open new Claude Code sessions/m);
  assert.ok(fs.existsSync(brief));
  // Short: the result and the next steps, not the installers' lines, and no question beyond the first.
  assert.doesNotMatch(yes.text, /session mode|container/i);
  assert.ok(yes.text.trim().split('\n').length <= 20, yes.text);
});
