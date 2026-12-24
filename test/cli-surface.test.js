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
import { throwawayHome } from './helpers/home.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cli = await import(pathToFileURL(path.join(ROOT, 'src', 'cli.js')).href);
const usage = await import(pathToFileURL(path.join(ROOT, 'src', 'commands', 'usage.js')).href);

// The ruler, written here rather than read from the code: section 4 of the PRD, in the help's order.
const SIX = ['install', 'update', 'uninstall', 'status', 'check', 'mcp'];
const INTERNALS = ['install-user', 'install-admin'];
// Words that run inside mhw install since the owner's ruling «Remover agora» on #596: refused by name.
const INSIDE_INSTALL = ['profile', 'chrome-debugging'];
// Words that left the CLI. The two refused by name print the route that replaced them.
const GONE = ['verify', 'install-windows', ...INSIDE_INSTALL, 'scan', 'hook', 'delivery', 'delivery-gate', 'policy', 'docs-baseline', 'worklog',
  'milestone', 'rite-cadence', 'launch-line', 'funnel-review', 'onboard', 'add-term', 'paste-wrapper', 'postinstall', 'recover', 'cloud'];

/** bin/mhw.js in a throwaway HOME. @param {string[]} args */
function mhw(args) {
  const h = throwawayHome('cli-surface');
  try {
    const p = spawnSync(process.execPath, [path.join(ROOT, 'bin', 'mhw.js'), ...args], { env: h.env, cwd: h.dir, encoding: 'utf8' });
    return { code: p.status, out: p.stdout.replace(/\r\n/g, '\n'), err: p.stderr.replace(/\r\n/g, '\n') };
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
  const named = [...new Set([...text.matchAll(/^ {4}\.\/mhw ([a-z-]+)/gm)].map((m) => m[1]))];
  assert.deepEqual(named.sort(), [...SIX].sort());
  for (const w of [...INTERNALS, ...GONE]) assert.doesNotMatch(text, new RegExp('mhw ' + w + '\\b'), w + ' is not in the help');
  // The rewrite (#596): --overlay and status --project shown, the --method text current, check --verify, and
  // mcp check with its Windows limit stated.
  assert.match(text, /^ {4}Every command but mcp takes --overlay=DIR\|none/m);
  assert.match(text, /^ {4}\.\/mhw status --project=DIR /m);
  assert.match(text, /^ {4}\.\/mhw check --verify /m);
  assert.match(text, /^ {4}\.\/mhw install --method +also install the working method/m);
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
    const r = mhw([w, ...args]);
    assert.equal(r.code, 2, w + ': ' + r.err);
    assert.doesNotMatch(r.err, /unknown subcommand/, w);
  }
});

test('every word that left the CLI is refused, and the unknown-subcommand line lists the six', () => {
  for (const w of GONE) {
    const r = mhw([w]);
    assert.equal(r.code, 2, w);
    assert.equal(r.out, '', w + ' printed nothing on stdout');
    if (Object.hasOwn(cli.REFUSED, w)) assert.equal(r.err, cli.REFUSED[w] + '\n', w);
    else assert.equal(r.err, 'mhw: unknown subcommand ' + w + ' (install, update, uninstall, status, check, mcp)\n', w);
  }
  assert.equal(mhw(['verify']).err, 'mhw: verify is now an option of check (#596): run `mhw check --verify`\n');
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
    const r = mhw([w]);
    assert.equal(r.code, 2, w);
    assert.equal(r.out, '', w);
    assert.equal(r.err, 'mhw: unknown subcommand ' + w + ' (install, update, uninstall, status, check, mcp)\n', w);
  }
});

test('the help\'s --overlay sentence is true: every command but mcp takes it, and each mcp subcommand refuses it', () => {
  // Each public command but mcp reads --overlay=none and then refuses a bad argument (exit 2, nothing run), so
  // the refusal names that argument and never --overlay.
  for (const w of SIX.filter((x) => x !== 'mcp')) {
    const r = mhw([w, '--overlay=none', '--bogus']);
    assert.equal(r.code, 2, w);
    assert.doesNotMatch(r.err, /--overlay/, w + ' took --overlay');
  }
  // mcp check is refused at parse: no server starts, no network.
  const c = mhw(['mcp', 'check', '--overlay=none']);
  assert.equal(c.code, 2);
  assert.match(c.err, /^mhw: unknown argument for mcp check: --overlay=none\n/);
  const l = mhw(['mcp', 'launch', '--overlay=none']);
  assert.equal(l.code, 2);
  assert.match(l.err, /^mcp-launch: unexpected argument \(not shown; /);
  // mcp render left the public surface (#759): refused by name, with the route, whatever follows it.
  for (const args of [[], ['--check'], ['--overlay=none']]) {
    const d = mhw(['mcp', 'render', ...args]);
    assert.equal(d.code, 2);
    assert.equal(d.err, cli.MCP_RENDER_GONE + '\n');
    assert.equal(d.out, '');
  }
  assert.doesNotMatch(usage.DOC + cli.MCP_USAGE, /mcp render/);
});

test('profile and chrome-debugging are refused by name, run nothing, and install-user runs both in process (#596)', () => {
  for (const [w, line] of [['profile', cli.PROFILE_GONE], ['chrome-debugging', cli.CHROME_GONE]]) {
    for (const args of [[w], [w, 'render', '--source', 'profile.json', '--output', '.'], [w, '--mode=install']]) {
      const r = mhw(args);
      assert.equal(r.code, 2, args.join(' '));
      assert.equal(r.out, '', args.join(' '));
      assert.equal(r.err, line + '\n', args.join(' '));
    }
    assert.match(line, /runs inside `mhw install` \(#596\)/);
    if (w === 'profile') {
      // Both places the compiler script lives, so the refusal is actionable from a checkout and an npm install.
      assert.ok(line.includes('`node src/commands/profile.js render` in a checkout'), line);
      assert.ok(line.includes('`node "$(npm root -g)/mhw/src/commands/profile.js" render` after an npm install'), line);
    }
  }
  const src = fs.readFileSync(path.join(ROOT, 'src', 'commands', 'install-user.js'), 'utf8').replace(/\r\n/g, '\n');
  assert.match(src, /^import \{ run as profileRun \} from '\.\/profile\.js';$/m);
  assert.match(src, /^import \{ main as chromeMain \} from '\.\.\/render\/chrome-debugging\.js';$/m);
  // No step spawns bin/mhw.js with either word any more.
  assert.doesNotMatch(src, /bin\/mhw\.js', '(profile|chrome-debugging)'/);
});
