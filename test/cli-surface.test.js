// The CLI's final surface (#596, ADR-0057; section 4 of the CLI native baseline PRD): src/cli.js dispatches
// exactly the six public commands and the four documented internals, the help names the six and nothing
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
const INTERNALS = ['install-user', 'install-admin', 'profile', 'chrome-debugging'];
// Words that left the CLI. The two refused by name print the route that replaced them.
const GONE = ['verify', 'install-windows', 'scan', 'hook', 'delivery', 'delivery-gate', 'policy', 'docs-baseline', 'worklog',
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

test('the dispatch table holds exactly the six public commands and the four documented internals', () => {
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
  // mcp check told from mcp render --check, with its Windows limit stated.
  assert.match(text, /^ {4}Every command takes --overlay=DIR\|none/m);
  assert.match(text, /^ {4}\.\/mhw status --project=DIR /m);
  assert.match(text, /^ {4}\.\/mhw check --verify /m);
  assert.match(text, /^ {4}\.\/mhw install --method +also install the working method/m);
  assert.doesNotMatch(text, /plugin cutover/);
  assert.match(text, /on a Windows node\n +\(Git Bash\) it prints SKIP/);
  // The whole text (no argument) names the internals as internals.
  assert.match(usage.DOC.replace(/\s+/g, ' '), /The internals, outside that interface, are install-user, install-admin, profile and chrome-debugging/);
});

test('every public command and internal is answered by its own module, not refused as unknown', () => {
  // Arguments each command refuses at parsing, so nothing installs, fetches or reads a network.
  /** @type {Record<string, string[]>} */
  const refusedAtParse = {
    install: ['--bogus'], update: ['--nope'], uninstall: ['--bogus'], status: ['--bogus'], check: ['--bogus'],
    mcp: ['nope'], 'install-user': ['--bogus'], 'install-admin': ['--bogus'], profile: ['nope'], 'chrome-debugging': ['--bogus'],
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

test('src/cli.js routes nothing outside its two tables but the refusals and the usage text', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src', 'cli.js'), 'utf8').replace(/\r\n/g, '\n');
  const body = src.slice(src.indexOf('export function main('));
  // main compares argv[0] with no literal word: every word goes through PUBLIC, INTERNAL or REFUSED.
  assert.doesNotMatch(body, /argv\[0\] === '/);
  assert.doesNotMatch(body, /word === '/);
});
