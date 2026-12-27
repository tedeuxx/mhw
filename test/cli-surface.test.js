// The CLI's final surface (#596, ADR-0057; section 4 of the CLI native baseline PRD): src/cli.js dispatches
// exactly the six public commands and the two documented internals, the help names the six and nothing
// else, and every word that left the CLI is refused. Only commands that are refused, or that print and
// stop before any git or network call, are run, each in a throwaway HOME.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { REMOVED_OPTIONS, METHOD_LINE } from '../src/lib/removed-options.js';
import { throwawayHome } from './helpers/home.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cli = await import(pathToFileURL(path.join(ROOT, 'src', 'cli.js')).href);
const usage = await import(pathToFileURL(path.join(ROOT, 'src', 'commands', 'usage.js')).href);

// The ruler, written here rather than read from the code: section 4 of the PRD, in the help's order.
const SIX = ['install', 'update', 'uninstall', 'status', 'check', 'mcp'];
const INTERNALS = ['install-user', 'install-admin'];
// Words that run inside phw install since the owner's ruling «Remover agora» on #596: refused by name.
const INSIDE_INSTALL = ['profile', 'chrome-debugging'];
// Words that left the CLI. The two refused by name print the route that replaced them.
const GONE = ['verify', 'install-windows', ...INSIDE_INSTALL, 'scan', 'hook', 'delivery', 'delivery-gate', 'policy', 'docs-baseline', 'worklog',
  'milestone', 'rite-cadence', 'launch-line', 'funnel-review', 'onboard', 'add-term', 'paste-wrapper', 'postinstall', 'recover', 'cloud'];

/** bin/phw.js in a throwaway HOME. @param {string[]} args @param {Record<string, string>} [more] environment */
function phw(args, more = {}) {
  const h = throwawayHome('cli-surface');
  try {
    const p = spawnSync(process.execPath, [path.join(ROOT, 'bin', 'phw.js'), ...args], { env: { ...h.env, ...more }, cwd: h.dir, encoding: 'utf8' });
    // status prints its NODE line before anything else, a refusal included (src/cli.js).
    return { code: p.status, out: p.stdout.replace(/\r\n/g, '\n').replace(args[0] === 'status' ? /^NODE .*\n/ : /^$/, ''), err: p.stderr.replace(/\r\n/g, '\n') };
  } finally {
    h.cleanup();
  }
}

test('the dispatch table holds exactly the six public commands and the two documented internals', () => {
  assert.deepEqual([...cli.COMMANDS.public], SIX);
  assert.deepEqual([...cli.COMMANDS.internal], INTERNALS);
  assert.deepEqual([...usage.PUBLIC_COMMANDS], SIX, 'the unknown-subcommand line and the help use the same list');
  for (const w of Object.keys(cli.REFUSED)) assert.ok(!SIX.includes(w) && !INTERNALS.includes(w), w + ' is refused, not dispatched');
});

test('the help names the six public commands and no other', () => {
  const text = usage.USAGE.replace(/\r\n/g, '\n');
  const named = [...new Set([...text.matchAll(/^ {4}\.\/phw ([a-z-]+)/gm)].map((m) => m[1]))];
  assert.deepEqual(named.sort(), [...SIX].sort());
  for (const w of [...INTERNALS, ...GONE]) assert.doesNotMatch(text, new RegExp('phw ' + w + '\\b'), w + ' is not in the help');
  // The overlay is an environment value (#751), every install brings the method, check --verify, and mcp check told
  // with its Windows limit stated. No removed option is offered.
  assert.match(text, /^ {4}WORKSTATION_OVERLAY=DIR\|repository\|none in the environment/m);
  assert.match(text.replace(/\s+/g, ' '), /phw install \[--yes\] \[--verbose\] .{0,220}the working method \(its agents and skills\) included/);
  for (const o of new Set(['--method', ...Object.values(REMOVED_OPTIONS).flatMap((x) => Object.keys(x))])) assert.ok(!new RegExp(o + '(?![a-z-])').test(text), o + ' is not in the help');
  assert.match(text, /^ {4}\.\/phw check --verify /m);
  assert.doesNotMatch(text, /plugin cutover/);
  assert.match(text, /on a Windows node\n +\(Git Bash\) it prints SKIP/);
  // The whole text (no argument) names the internals as internals.
  assert.match(usage.DOC.replace(/\s+/g, ' '), /The internals, outside that interface, are install-user and install-admin:/);
  assert.match(usage.DOC.replace(/\s+/g, ' '), /The profile check and the Chrome toggle run inside install-user, with no command of their own; a profile is compiled with node src\/commands\/profile\.js render\./);
});

test('every public command and internal is answered by its own module, not refused as unknown', () => {
  // Arguments each command refuses at parsing, so nothing installs, fetches or reads a network.
  /** @type {Record<string, string[]>} */
  const refusedAtParse = {
    install: ['--bogus'], update: ['--nope'], uninstall: ['--bogus'], status: ['--bogus'], check: ['--bogus'],
    mcp: ['nope'], 'install-user': ['--bogus'], 'install-admin': ['--bogus'],
  };
  assert.deepEqual(Object.keys(refusedAtParse).sort(), [...SIX, ...INTERNALS].sort());
  for (const [w, args] of Object.entries(refusedAtParse)) {
    const r = phw([w, ...args]);
    assert.equal(r.code, 2, w + ': ' + r.err);
    assert.doesNotMatch(r.err, /unknown subcommand/, w);
  }
});

test('every word that left the CLI is refused, and the unknown-subcommand line lists the six', () => {
  for (const w of GONE) {
    const r = phw([w]);
    assert.equal(r.code, 2, w);
    assert.equal(r.out, '', w + ' printed nothing on stdout');
    if (Object.hasOwn(cli.REFUSED, w)) assert.equal(r.err, cli.REFUSED[w] + '\n', w);
    else assert.equal(r.err, 'phw: unknown subcommand ' + w + ' (install, update, uninstall, status, check, mcp)\n', w);
  }
  assert.equal(phw(['verify']).err, 'phw: verify is now an option of check (#596): run `phw check --verify`\n');
});

test('src/cli.js and the lifecycle module route on no literal word outside the six', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src', 'cli.js'), 'utf8').replace(/\r\n/g, '\n');
  const body = src.slice(src.indexOf('export function main('));
  // main compares argv[0] with no literal word, in either quote: every word goes through PUBLIC, INTERNAL or REFUSED.
  assert.deepEqual([...body.matchAll(/(['"`])([a-z][a-z-]*)\1/g)].map((m) => m[2]), [], 'a quoted word in main');
  // The lifecycle module answers install, update, uninstall and the usage words; any other bare quoted word in
  // its code (comments aside) is a route the tables do not show. 'err' and 'none' are a key and a message word.
  const life = fs.readFileSync(path.join(ROOT, 'src', 'commands', 'lifecycle.js'), 'utf8').replace(/\r\n/g, '\n')
    .split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*\*)/.test(l)).join('\n').replace(/\/\/.*$/gm, '');
  const words = new Set([...life.matchAll(/(['"`])([a-z][a-z-]*)\1/g)].map((m) => m[2]));
  const allowed = new Set([...SIX, 'help', 'err', 'none']);
  assert.deepEqual([...words].filter((w) => !allowed.has(w)), [], 'a word lifecycle.js routes on that is not public');
});

test('words in no table get the unknown-subcommand line, and nothing runs', () => {
  for (const w of ['doctor', 'setup', 'version', 'init', 'run']) {
    const r = phw([w]);
    assert.equal(r.code, 2, w);
    assert.equal(r.out, '', w);
    assert.equal(r.err, 'phw: unknown subcommand ' + w + ' (install, update, uninstall, status, check, mcp)\n', w);
  }
});

// The owner's decision on #751, option by option: what each removed one must name as its replacement. Written here, not
// read from src/lib/removed-options.js.
/** @type {Array<[string, string[], string]>} */
const REPLACED = [
  ['install', ['--project=/x', '--project'], 'run `phw install`'],
  ['status', ['--project=/x', '--project', '--project='], 'run `phw status` from that project\'s directory'],
  ['status', ['--mcp-connect', '--mcp-connect=5'], '`phw mcp check [--timeout=SECONDS]`'],
  ['check', ['--project=/x', '--project'], 'run `phw check` for this workstation'],
  ['check', ['--prerequisites'], '`phw check` always checks them'],
  ...SIX.filter((w) => w !== 'mcp').map((w) => /** @type {[string, string[], string]} */ ([w, ['--overlay=none', '--overlay=/nonexistent', '--overlay'], 'WORKSTATION_OVERLAY=none phw ' + w])),
];

test('each option that left the public commands is refused by name with its replacement, and nothing runs (#751)', () => {
  const told = new Set();
  for (const [command, forms, replacement] of REPLACED) {
    for (const form of forms) {
      const name = form.split('=')[0];
      told.add(command + ' ' + name);
      for (const args of [[command, form], [command, '--yes', form].filter((a) => a !== '--yes' || ['install', 'update', 'uninstall'].includes(command))]) {
        const r = phw(args);
        assert.equal(r.code, 2, args.join(' ') + ': ' + r.err);
        assert.equal(r.out, '', args.join(' ') + ' printed nothing on stdout');
        assert.ok(r.err.startsWith('phw: ' + command + ' ' + name + ' was removed: '), r.err);
        assert.ok(r.err.includes(replacement), args.join(' ') + ': ' + r.err);
        assert.equal(r.err.trimEnd().split('\n').length, 1, r.err);
      }
    }
  }
  const listed = Object.entries(REMOVED_OPTIONS).flatMap(([c, o]) => Object.keys(o).map((n) => c + ' ' + n));
  assert.deepEqual(listed.sort(), [...told].sort(), 'every removed option is told here, and no other');
  // Controls: a word that only starts like a removed option, and one removed from another command, are unknown.
  for (const args of [['install', '--methods'], ['update', '--method'], ['check', '--verify-all']]) {
    assert.equal(phw(args).err, 'phw: unknown argument for ' + args[0] + ': ' + args[1] + '\n');
  }
});

// The setup script phw documented up to 11.4.0 runs `install --yes --method` under `set -e` and takes any later release.
test('install --method does nothing but say so, in one line, and the install goes on (#751)', () => {
  assert.match(METHOD_LINE, /^phw: --method does nothing now: .*the working method.*\n$/);
  for (const o of [undefined, { WORKSTATION_OVERLAY: 'none' }]) {
    // No --yes and no terminal: install prints its plan and changes nothing.
    const without = phw(['install', '--no-admin'], o);
    const r = phw(['install', '--no-admin', '--method'], o);
    assert.match(without.out, /phw will change this workstation/);
    assert.deepEqual([r.code, r.out, r.err], [without.code, METHOD_LINE + without.out, without.err]);
  }
  assert.deepEqual(phw(['install', '--method', '--bogus']), { code: 2, out: '', err: 'phw: unknown argument for install: --bogus\n' }, 'a refusal prints no other line');
});

test('a bad WORKSTATION_OVERLAY is refused by name by every command but mcp, and mcp takes no --overlay', () => {
  for (const w of SIX.filter((x) => x !== 'mcp')) {
    const r = phw([w], { WORKSTATION_OVERLAY: '/no/such/overlay/dir' });
    assert.deepEqual([r.code, r.err, r.out], [2, "phw: WORKSTATION_OVERLAY takes 'none', 'repository' or an existing directory\n", ''], w);
  }
  // mcp check is refused at parse: no server starts, no network.
  const c = phw(['mcp', 'check', '--overlay=none']);
  assert.equal(c.code, 2);
  assert.match(c.err, /^phw: unknown argument for mcp check: --overlay=none\n/);
  const l = phw(['mcp', 'launch', '--overlay=none']);
  assert.equal(l.code, 2);
  assert.match(l.err, /^mcp-launch: unexpected argument \(not shown; /);
  // mcp render left the public surface (#759): refused by name, with the route, whatever follows it.
  for (const args of [[], ['--check'], ['--overlay=none']]) {
    const d = phw(['mcp', 'render', ...args]);
    assert.equal(d.code, 2);
    assert.equal(d.err, cli.MCP_RENDER_GONE + '\n');
    assert.equal(d.out, '');
  }
  assert.doesNotMatch(usage.DOC + cli.MCP_USAGE, /mcp render/);
});

test('profile and chrome-debugging are refused by name, run nothing, and install-user runs both in process (#596)', () => {
  for (const [w, line] of [['profile', cli.PROFILE_GONE], ['chrome-debugging', cli.CHROME_GONE]]) {
    for (const args of [[w], [w, 'render', '--source', 'profile.json', '--output', '.'], [w, '--mode=install']]) {
      const r = phw(args);
      assert.equal(r.code, 2, args.join(' '));
      assert.equal(r.out, '', args.join(' '));
      assert.equal(r.err, line + '\n', args.join(' '));
    }
    assert.match(line, /runs inside `phw install` \(#596\)/);
    if (w === 'profile') {
      // Both places the compiler script lives, so the refusal is actionable from a checkout and an npm install.
      assert.ok(line.includes('`node src/commands/profile.js render` in a checkout'), line);
      assert.ok(line.includes('`node "$(npm root -g)/phw/src/commands/profile.js" render` after an npm install'), line);
    }
  }
  const src = fs.readFileSync(path.join(ROOT, 'src', 'commands', 'install-user.js'), 'utf8').replace(/\r\n/g, '\n');
  assert.match(src, /^import \{ run as profileRun \} from '\.\/profile\.js';$/m);
  assert.match(src, /^import \{ main as chromeMain \} from '\.\.\/render\/chrome-debugging\.js';$/m);
  // No step spawns bin/phw.js with either word any more.
  assert.doesNotMatch(src, /bin\/phw\.js', '(profile|chrome-debugging)'/);
});
