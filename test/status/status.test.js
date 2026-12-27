// phw status in Node (#493, S22 of #470): the cases global/workstation_test.py and its OwnerActions
// class held for the status view, moved with it. Pure rendering from hand-built facts, the readers on
// throwaway HOMEs and admin roots, and the owner-action count against a stand-in gh only (never the real
// one, never the network). The end-to-end parity is test/status/status-golden.test.js.
import { test, describe, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import * as st from '../../src/commands/status.js';
import { readHooks, hooksText, LEFTOVER, GUARD, OLD_PASTE, oldPasteLeftover, hookPromptLeftover, hookNodeText, termListsState } from '../../src/lib/readers/hooks.js';
import { adminState, adminInstalled, adminDropin, adminStamp, adminPresent, issues } from '../../src/lib/readers/admin.js';
import { USER_LEFT, ADMIN_LEFT } from '../../src/lib/retired.js';
import { readSettings, methodState, permissionsText, adminModeText, unreadSources } from '../../src/lib/readers/settings.js';
import { rootBriefFindings, mainCheckoutOf, workspace } from '../../src/lib/readers/workspace.js';
import * as oa from '../../src/lib/readers/owner-actions.js';
import * as lr from '../../src/lib/readers/latest-release.js';
import { which } from '../helpers/home.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const POSIX = process.platform !== 'win32';
const NAME = 'personal-multi-harness-workstation-configuration';
const MARKER = 'managed-by: ' + NAME;
st.useWordsOf(ROOT);
const W = st.words();
const STAMP = 'release: v3.1.0; commit: ' + 'a'.repeat(40);
const USER_FLOOR = 'the user layer only; a session flag can drop it (--setting-sources project, measured); install the admin copy with ./phw install --admin';
const ENV = { HOME: '/h' };

/** A throwaway directory, removed after the test. */
function tmp(label = 's22') {
  // .native: on Windows it expands an 8.3 short name (RUNNER~1), as the paths git prints are expanded.
  return fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'phw-' + label + '-')));
}
/** @param {string} file @param {string | Buffer} text */
function write(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
}

/** @param {Partial<st.Facts>} [over] @returns {st.Facts} */
function facts(over = {}) {
  return /** @type {st.Facts} */ ({
    source: STAMP, user_stamps: { 'Claude Code': STAMP }, admin: false, admin_stamp: 'none', user_issues: 0,
    admin_issues: 0, user_lines: ['OK      /h/.claude/CLAUDE.md (x)'], admin_lines: [],
    harnesses: { 'Claude Code': '2.1.0' },
    workspace: { name: 'proj', root: '/proj', carriers: ['AGENTS.md'] }, plugins: [],
    brief: 'installed (an instruction)', floor: USER_FLOOR, admin_state: 'absent',
    hooks: 'user layer (paste filter)',
    runtime: 'host (Linux x86_64; no container marker found)',
    chrome_debugging: 'off (devtools.remote_debugging.user-enabled absent; no DevToolsActivePort)', ...over,
  });
}

/** @param {string[]} out @param {string} label */
function row(out, label) {
  const hits = out.filter((l) => l.startsWith('  ' + label.padEnd(16) + ' '));
  assert.equal(hits.length, 1, label + ': ' + out.join('\n'));
  return hits[0].slice(19);
}

describe('the status view', () => {
  test('in a project thread both views say that what is installed is not applied, and elsewhere neither changes (#798)', () => {
    const plain = st.renderStatus(facts());
    const there = st.renderStatus(facts({ thread: true }));
    assert.match(there[1], /^ {2}NOT APPLIED {6}of an install, a claude\.ai project thread loads only the skills, not the brief, deny list, hooks or agents/);
    assert.deepEqual(there.filter((_, i) => i !== 1), plain);
    const summary = st.renderSummary(facts({ thread: true }), ENV);
    assert.match(row(summary, 'protections'), /^NOT APPLIED HERE: .*phw's plugin.* · brief /);
    assert.equal(summary.length, st.renderSummary(facts(), ENV).length);
    assert.deepEqual(st.renderStatus(facts({ thread: false })), plain);
    assert.ok(![...plain, ...st.renderSummary(facts(), ENV)].join('\n').includes('NOT APPLIED'));
  });

  test('short view', () => {
    const out = st.renderStatus(facts());
    assert.ok(out.length <= 17); // 16 since the hook node and 17 since the term lists (#488)
    assert.ok(out.includes('  source           v3.1.0 @ aaaaaaa (this checkout)'));
    assert.ok(out.includes('  installed        user: v3.1.0 @ aaaaaaa · admin: not installed'));
    assert.ok(out.includes('  check            matches this checkout'));
    assert.ok(out.includes('  agent harnesses  Claude Code'));
    assert.ok(!out.join('\n').includes('version key'));
    assert.ok(out.some((l) => l.startsWith('  layers           managed: absent · user: installed · workspace: proj (AGENTS.md) · plugin: none')));
    assert.ok(!out.some((l) => l.startsWith('  |')));
  });
  test('differences, and the admin layer', () => {
    const out = st.renderStatus(facts({ admin: true, admin_stamp: STAMP, user_issues: 1, admin_issues: 2 }));
    assert.ok(out.includes('  check            3 target(s) differ (admin layer: 2); run ./phw install'));
    assert.ok(out.includes('  installed        user: v3.1.0 @ aaaaaaa · admin: v3.1.0 @ aaaaaaa'));
    assert.ok(out.some((l) => l.includes('managed: installed')));
  });
  test('two user stamps are both shown', () => {
    const other = 'release: unreleased, after v3.0.0; commit: ' + 'b'.repeat(40) + '-dirty';
    const out = st.renderStatus(facts({ user_stamps: { 'Claude Code': STAMP, 'Another harness': other } }));
    assert.ok(out.includes('  installed        user: unreleased, after v3.0.0 @ bbbbbbb-dirty / v3.1.0 @ aaaaaaa · admin: not installed'));
  });
  test('verbose adds detail', () => {
    assert.ok(st.renderStatus(facts({ harnesses: { 'Claude Code': null } }), true).includes('  agent harness    Claude Code: not on PATH'));
    const out = st.renderStatus(facts({ plugins: ['p@m'] }), true);
    assert.ok(out.includes('  plugin           p@m'));
    assert.ok(out.includes('  | OK      /h/.claude/CLAUDE.md (x)'));
  });
  test('the permissions line, and the chrome debugging line', () => {
    assert.ok(st.renderStatus(facts({ permissions: 'Claude Code: acceptEdits (user), 37 allow rules' })).includes('  permissions      Claude Code: acceptEdits (user), 37 allow rules'));
    assert.ok(!st.renderStatus(facts()).some((l) => l.startsWith('  permissions')));
    assert.ok(st.renderStatus(facts()).includes('  chrome debugging off (devtools.remote_debugging.user-enabled absent; no DevToolsActivePort)'));
    assert.ok(!st.renderStatus(facts({ chrome_debugging: null })).some((l) => l.startsWith('  chrome debugging')));
  });
  test('the issue count: neither OK nor SKIP', () => {
    assert.equal(issues(['OK      a', 'STAMP   b', 'DRIFT   c', 'MISSING d', 'STALE   e', 'SKIP    f', 'FLOOR   g', 'NOTE    h', 'SOURCE  i']), 4);
  });
  test('stamps: the short form and the release field', () => {
    assert.equal(st.shortStamp(STAMP), 'v3.1.0 @ aaaaaaa');
    assert.equal(st.shortStamp('none'), 'none');
    assert.equal(st.shortStamp(''), 'none');
    assert.equal(st.shortStamp('release: a; commit: x; commit: y'), 'a; commit: x @ y');
    assert.equal(st.shortStamp('release: a; commit: b c'), 'release: a; commit: b c');
    assert.equal(st.releaseOf(STAMP), 'v3.1.0');
    assert.equal(st.releaseOf('other'), 'other');
    assert.equal(st.releaseOf(''), 'none');
  });
  test('the admin layer report names each entry and removed control', () => {
    const lines = ['STALE   /r/bin/restart_guard.py: x', 'STALE   /r/breaking-glass/', 'DRIFT   /r/bin/clipboard_guard.py (stamp)', 'MISSING /r/m.json'];
    assert.deepEqual(st.renderStatus(facts({ admin_lines: lines, admin_code: 1, admin_issues: 4 })).filter((l) => l.startsWith('  admin layer')), [
      '  admin layer      the admin layer differs from this checkout: 4 target(s)',
      '  admin layer      STALE restart_guard.py, breaking-glass',
      '  admin layer      DRIFT clipboard_guard.py',
      '  admin layer      MISSING m.json',
      '  admin layer      removed controls still installed: restart guard, timed breaking-glass',
      '  admin layer      ' + W.adminNext]);
  });
});

describe('the runtime summary', () => {
  const OTHER = 'release: v3.0.0; commit: ' + 'b'.repeat(40);
  const STAMP_LINE = 'STAMP   /h/.claude/agents/x.md: content matches, but it carries (' + OTHER + ') and the source is (' + STAMP + ')';
  const brief = st.briefPaths(ENV)['Claude Code'];
  test('user drift is named by category with the next step', () => {
    const lines = ['SOURCE  release: v3.1.0; commit: aaaaaaa', 'OK      /h/.claude/agents/x.md (x)', 'DRIFT   ' + brief + ' (release: v3.0.0; commit: bbbbbbb)', 'FLOOR   carried by: the user layer only'];
    const out = st.renderSummary(facts({ user_lines: lines, user_issues: 1 }), ENV);
    assert.ok(out.length <= 10);
    const r = row(out, 'protections');
    assert.ok(r.includes('drift: 1 target(s) in brief — next: ' + W.cmd + ' install'));
    assert.ok(!r.includes(brief));
    assert.ok(!r.includes('bbbbbbb'));
  });
  test('a clean check shows no drift text', () => {
    const r = row(st.renderSummary(facts({ user_lines: ['OK      ' + brief + ' (x)', 'SKIP    something', 'FLOOR   carried by: the admin layer'] }), ENV), 'protections');
    for (const w of ['drift', 'stamp:', 'next:']) assert.ok(!r.includes(w));
  });
  test('a STAMP-only user check is not clean, and is worded apart from content drift', () => {
    assert.equal(st.driftText([STAMP_LINE], [], 0, ENV), 'stamp: 1 target(s) from v3.0.0 @ bbbbbbb, content matches — next: ' + W.cmd + ' install');
    const r = row(st.renderSummary(facts({ user_lines: ['OK      /h/x (y)', STAMP_LINE] }), ENV), 'protections');
    assert.ok(r.includes(' · stamp: 1 target(s) from v3.0.0 @ bbbbbbb'));
    assert.ok(!r.includes('/h/.claude/agents'));
    const drift = 'DRIFT   ' + brief + ' (' + OTHER + ')';
    assert.equal(st.driftText([drift, STAMP_LINE, STAMP_LINE.replace('x.md', 'y.md')], [], 0, ENV),
      'drift: 1 target(s) in brief; stamp: 2 target(s) from v3.0.0 @ bbbbbbb, content matches — next: ' + W.cmd + ' install');
  });
  test('the summary names the compared source', () => {
    const out = st.renderSummary(facts({ user_stamps: { 'Claude Code': OTHER } }), ENV);
    assert.equal(row(out, 'workstation'), 'v3.0.0 @ bbbbbbb · source: checkout v3.1.0 @ aaaaaaa');
    assert.equal(st.sourceText(STAMP), 'checkout v3.1.0 @ aaaaaaa');
  });
  test('an admin STAMP is a stamp, not admin drift', () => {
    const admin = [STAMP_LINE.replace('/h/.claude/agents/x.md', '/Library/x/managed-settings.d/50-x.json')];
    for (const code of [0, 1]) assert.equal(st.driftText([], admin, code, ENV), 'stamp: 1 target(s) from admin v3.0.0 @ bbbbbbb, content matches — next: ' + W.cmd + ' install');
    assert.equal(st.stampOrigin('STAMP   /h/x: other'), 'another source');
    assert.equal(st.stampOrigin('STAMP   /h/.claude.json: policy MCP server(s) match, but recorded under (' + OTHER + ') and the source is (' + STAMP + ')'), 'v3.0.0 @ bbbbbbb');
    assert.equal(st.stampOrigin('STAMP   x carries (none) y'), 'another source');
  });
  test('categories and the admin layer', () => {
    const user = ['MISSING /h/.zshrc: no paste-wrapper start-up block; install adds it',
      'DRIFT   /h/.claude/settings.json (2 deny-floor rule(s) missing; or a hook entry is missing)',
      'STALE   /h/.local/share/x/restart-state: the removed restart guard\'s baselines',
      'REFUSE  /h/x/hooks.json: exists and is NOT managed by this project',
      'MISSING /h/.claude/skills/shell/SKILL.md', 'DRIFT   /h/somewhere/else.txt'];
    const admin = ['DRIFT   /Library/Application Support/ClaudeCode/managed-settings.d/50-x.json (stamp)'];
    assert.ok(row(st.renderSummary(facts({ user_lines: user, admin_lines: admin, admin_code: 1 }), ENV), 'protections')
      .includes('drift: 7 target(s) in paste wrapper, deny floor, removed controls, hooks, method, other, admin deny floor or connector acts — next: ' + W.cmd + ' install'));
    assert.equal(st.driftText([], ['NOTE    could not read'], 3, ENV), 'drift: 1 target(s) in admin layer — next: ' + W.cmd + ' install');
    assert.equal(st.driftText([], [], 0, ENV), '');
  });
  test('every item in ten lines', () => {
    const out = st.renderSummary(facts(), ENV);
    assert.ok(out.length <= 10);
    assert.equal(row(out, 'agent harness'), 'Claude Code 2.1.0');
    assert.equal(row(out, 'model, effort'), 'Claude Code: default; the session\'s own values: Claude Code /status');
    assert.equal(row(out, 'workstation'), 'v3.1.0 @ aaaaaaa · source: checkout v3.1.0 @ aaaaaaa');
    assert.equal(row(out, 'layers'), 'managed: absent · user: installed · workspace: proj · plugin: none');
    assert.equal(row(out, 'overrides'), 'no workspace setting overrides a user default');
    assert.equal(row(out, 'cannot override'), 'nothing (no admin layer) · deny floor NOT locked: ' + USER_FLOOR);
    assert.ok(row(out, 'protections').includes('brief installed (an instruction)'));
    assert.ok(row(out, 'protections').includes('evidence: installed; loaded and enforced need a session canary'));
    assert.equal(row(out, 'permission mode'), 'Claude Code: default; session flags: Claude Code /status');
    assert.equal(row(out, 'runtime'), 'host (Linux x86_64; no container marker found)');
  });
  test('a workspace value overrides the user one, and hooks off is named', () => {
    /** @type {import('../../src/lib/readers/settings.js').Setting[]} */
    const settings = [['Claude Code', 'user', 'permissions.defaultMode', 'default'], ['Claude Code', 'workspace', 'permissions.defaultMode', 'acceptEdits'],
      ['Claude Code', 'user', 'model', 'opus'], ['Claude Code', 'user', 'disableAllHooks', 'true']];
    const out = st.renderSummary(facts({ settings, admin: true }), ENV);
    assert.equal(row(out, 'overrides'), 'HOOKS OFF: disableAllHooks in Claude Code user; Claude Code permissions.defaultMode = acceptEdits');
    assert.equal(row(out, 'permission mode'), 'Claude Code: permissions.defaultMode acceptEdits (workspace); session flags: Claude Code /status');
    assert.equal(row(out, 'model, effort'), 'Claude Code: model opus (user); the session\'s own values: Claude Code /status');
    assert.equal(row(out, 'cannot override'), 'managed layer (admin-owned) · deny floor NOT locked: ' + USER_FLOOR);
  });
  test('the mode the admin layer sets is the one in effect, whatever another layer says', () => {
    /** @type {import('../../src/lib/readers/settings.js').Setting[]} */
    const settings = [['Claude Code', 'user', 'permissions.defaultMode', 'plan'], ['Claude Code', 'workspace', 'permissions.defaultMode', 'acceptEdits']];
    const root = tmp('admin-mode');
    const env = { HOME: path.join(root, 'home'), WORKSTATION_MANAGED_ROOT: path.join(root, 'root') };
    const line = () => row(st.renderSummary(facts({ settings, admin_mode: adminModeText(env) }), ENV), 'permission mode');
    try {
      assert.ok(line().startsWith('Claude Code: permissions.defaultMode acceptEdits (workspace); '), 'no admin layer');
      write(adminDropin(env), JSON.stringify({ permissions: { deny: [] } }));
      assert.ok(line().startsWith('Claude Code: permissions.defaultMode acceptEdits (workspace); '), 'an admin layer that sets no mode');
      write(adminDropin(env), JSON.stringify({ permissions: { defaultMode: 'auto' } }));
      assert.ok(line().startsWith('Claude Code: permissions.defaultMode auto (admin); '), line());
      write(adminDropin(env), '{');
      assert.ok(line().startsWith('Claude Code: not read (' + adminDropin(env)), line());
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
  test('the floor is locked only in the admin layer', () => {
    const adminFloor = 'the admin layer; the user copy stays as a fallback until it is retired (ADR-0016)';
    assert.equal(row(st.renderSummary(facts({ admin: true, admin_state: 'installed', floor: adminFloor }), ENV), 'cannot override'), 'managed layer (admin-owned) · deny floor: ' + adminFloor);
    const none = 'NO complete layer; run ./phw install, then ./phw install --admin';
    assert.equal(row(st.renderSummary(facts({ floor: none }), ENV), 'cannot override'), 'nothing (no admin layer) · deny floor NOT locked: ' + none);
  });
  test('a legacy drop-in is never absent', () => {
    for (const [state, want] of [['legacy', 'installed (legacy, pre-#66; reinstall to update)'], ['unreadable', 'present, not read'], ['absent', 'absent']]) {
      assert.ok(row(st.renderSummary(facts({ admin_state: state }), ENV), 'layers').startsWith('managed: ' + want + ' · '));
      assert.ok(st.renderStatus(facts({ admin_state: state })).some((l) => l.startsWith('  layers           managed: ' + want + ' · ')));
    }
    assert.ok(st.renderStatus(facts({ admin_state: 'legacy' })).includes('  installed        user: v3.1.0 @ aaaaaaa · admin: installed (legacy, pre-#66; reinstall to update)'));
    assert.ok(row(st.renderSummary(facts({ admin_state: 'legacy' }), ENV), 'cannot override').startsWith('managed layer (admin-owned) · deny floor NOT locked: '));
  });
  test('no agent harness', () => {
    const out = st.renderSummary(facts({ harnesses: { 'Claude Code': null } }), ENV);
    assert.ok(out.length <= 10);
    assert.equal(row(out, 'agent harness'), 'none detected on PATH');
    assert.equal(row(out, 'model, effort'), 'Claude Code: default; the session\'s own values: Claude Code /status');
  });
});

describe('the models and MCP lines', () => {
  /** @param {string[]} lines */
  function mcp(lines) {
    const out = st.renderStatus(facts({ user_lines: lines }));
    const start = out.findIndex((l) => l.startsWith('  mcp active set   '));
    assert.ok(start >= 0);
    const rest = [];
    for (const l of out.slice(start + 1)) {
      if (!l.startsWith(st.MCP_INDENT) || l.startsWith(st.MCP_INDENT + ' ')) break;
      rest.push(l.slice(19));
    }
    return /** @type {[string, string[]]} */ ([out[start].slice(19), rest]);
  }
  const tag = ' (MCP active set)';
  test('the active set names what is on outside and what is missing', () => {
    assert.equal(mcp([])[0], 'not read (the check printed no MCP active-set line)');
    const skip = 'SKIP    MCP active set: not declared in /d/mcp-servers.json (no "active_set"), so nothing is turned off';
    assert.equal(mcp([skip + tag])[0], 'not declared in /d/mcp-servers.json (no "active_set"), so nothing is turned off');
    const ok = ['OK      claude-code: nothing on outside the set (2 turned off by phw) (/h/.claude/settings.json)' + tag];
    assert.deepEqual(mcp(ok), ['declared; nothing on outside the set and no set member missing', []]);
    const lines = [...ok,
      'DRIFT   claude-code: on outside the set: synth-b (1); install turns them off (/h/.claude/settings.json)' + tag,
      'ABSENT  claude-code: set member(s) not configured: synth-a (1); add them yourself, with claude mcp add or as connectors in your claude.ai account (/h/.claude.json)' + tag,
      'REPORT  claude-desktop: on outside the set, no native switch for one server (remove it by hand): synth-c (1) (/h/Library/Application Support/Claude/claude_desktop_config.json)' + tag,
      'NOTE    claude-code: 1 claude.ai connector(s) declared on (/h/.claude/settings.json)' + tag];
    const [head, rest] = mcp(lines);
    assert.equal(head, '3 finding(s); ' + W.fix + ' turns off what is on outside the set in 1 agent harness(es)');
    assert.equal(mcp(lines.slice(2, 4))[0], '2 finding(s)');
    assert.deepEqual(rest, ['claude-code: on outside the set: synth-b (1); install turns them off',
      'claude-code: set member(s) not configured: synth-a (1); add them yourself, with claude mcp add or as connectors in your claude.ai account',
      'claude-desktop: on outside the set, no native switch for one server (remove it by hand): synth-c (1)']);
    assert.equal(issues(lines), 1);
  });
  test('an undeclared set shows the pending turn-off of claude-in-chrome under its line (#701)', () => {
    const skip = 'SKIP    MCP active set: not declared in /d/mcp-servers.json (no "active_set"), so no server but claude-in-chrome is turned off' + tag;
    assert.deepEqual(mcp([skip, 'DRIFT   claude-code: on: claude-in-chrome (1); install turns them off (/h/.claude/settings.json)' + tag]),
      ['not declared in /d/mcp-servers.json (no "active_set"), so no server but claude-in-chrome is turned off', ['claude-code: on: claude-in-chrome (1); install turns them off']]);
  });
  test('a missing declared secret is named in the view and counted in the summary; none declared, no line (#749)', () => {
    const bare = st.renderStatus(facts({}));
    assert.ok(!bare.some((l) => l.includes('mcp secrets')));
    const f = facts({ mcp_secrets: { missing: 1, unread: 0, lines: ['1 declared, 1 missing', 'a: K MISSING (x); fix: y'] } });
    const out = st.renderStatus(f);
    const i = out.indexOf('  mcp secrets      1 declared, 1 missing');
    assert.ok(i > 0);
    assert.equal(out[i + 1], st.MCP_INDENT + 'a: K MISSING (x); fix: y');
    assert.match(row(st.renderSummary(f, ENV), 'protections'), / · MCP SECRETS 1 missing \(.* status\) · evidence/);
    assert.equal(st.renderSummary(f, ENV).length, st.renderSummary(facts({}), ENV).length);
    const u = facts({ mcp_secrets: { missing: 0, unread: 1, lines: ['0 declared, none missing, 1 server(s) not read', 'a: NOT READ'] } });
    assert.match(row(st.renderSummary(u, ENV), 'protections'), / · MCP SECRETS 1 not read \(.* status\) · evidence/);
  });
  test('the active set never reads clean when an agent harness was not read', () => {
    const skip = 'SKIP    claude-desktop: not readable JSON (/h/claude_desktop_config.json)' + tag;
    const absent = 'SKIP    claude-desktop: not installed (/h/Claude absent)' + tag;
    const ok = 'OK      claude-code: nothing on outside the set (0 turned off by phw) (/h/.claude/settings.json)' + tag;
    assert.deepEqual(mcp([skip, ok]), ['declared; not read for claude-desktop', ['claude-desktop: not read: not readable JSON']]);
    assert.equal(mcp([absent, ok])[0], 'declared; nothing on outside the set and no set member missing');
    assert.ok(mcp([skip, 'DRIFT   claude-code: on outside the set: synth-b (1); install turns them off (/h/k.json)' + tag])[0].startsWith('not read for claude-desktop; 1 finding(s); '));
  });
  test('--mcp-connect is refused by status, in every form, and names phw mcp check (#595)', () => {
    // The connection test moved to phw mcp check (test/mcp/check.test.js): status starts no process.
    for (const bad of ['--mcp-connect', '--mcp-connect=2', '--mcp-connect=30', '--mcp-connect=0', '--mcp-connect=x', '--mcp-connect=99999']) {
      /** @type {string[]} */
      const err = [];
      /** @type {string[]} */
      const out = [];
      assert.equal(st.main([bad], { WORKSTATION_OVERLAY: 'none' }, { err: (l) => err.push(l), out: (l) => out.push(l) }), 2, bad);
      assert.deepEqual(err, ['phw: status --mcp-connect was removed: the MCP connection test is now `phw mcp check [--timeout=SECONDS]`']);
      assert.deepEqual(out, [], bad + ': nothing is printed or run');
    }
    assert.equal(typeof (/** @type {Record<string, unknown>} */ (st)).mcpConnectStatus, 'undefined', 'status no longer carries the connection test');
  });
  const SETTINGS = /** @type {import('../../src/lib/readers/settings.js').Setting[]} */ ([['Claude Code', 'user', 'model', 'claude-opus-5-5[1m]'],
    ['Claude Code', 'user', 'effortLevel', 'medium']]);
  /** @param {string[]} lines @param {typeof SETTINGS} [settings] */
  const models = (lines, settings = SETTINGS) => row(st.renderStatus(facts({ settings, user_lines: lines })), 'models');
  const values = 'Claude Code: model claude-opus-5-5[1m] (user), effortLevel medium (user)';
  const ok = ['OK      /h/.claude/settings.json: x (model defaults claude-code)'];
  test('values and the policy state', () => {
    assert.equal(models([]), values + '; policy: none (no model-defaults.json in the overlay)');
    assert.equal(models(ok), values + '; policy: matches');
    const differ = ['DRIFT   /h/.claude/settings.json: install would change effortLevel "high" -> "medium" (model defaults claude-code)'];
    assert.equal(models(differ), values + '; policy: 1 harness(es) differ; phw install sets them');
  });
  test('a workspace override is never reported as matching', () => {
    const line = models(ok, [...SETTINGS, ['Claude Code', 'workspace', 'model', 'claude-haiku-x']]);
    assert.ok(line.includes('Claude Code: model claude-haiku-x (workspace)'));
    assert.ok(!line.includes('policy: matches'));
    assert.ok(line.includes('policy: user layer matches; overridden by the workspace: Claude Code model'));
  });
});

describe('the root brief', () => {
  const SHADOW = (/** @type {string} */ n) => n + ': AGENTS.md is the root brief; this file makes Claude Code ignore AGENTS.md';
  /** @type {string} */
  let top;
  /** @type {string} */
  let dir;
  beforeEach(() => {
    dir = tmp('root-brief');
    top = path.join(dir, 'parent', 'repo');
    fs.mkdirSync(top, { recursive: true });
  });
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));
  const env = () => ({ HOME: path.join(dir, 'nohome'), PATH: process.env.PATH || '' });
  const local = () => rootBriefFindings(top, env()).filter((f) => !f.includes('(ancestor)'));
  /** @param {number} n */
  const agents = (n) => fs.writeFileSync(path.join(top, 'AGENTS.md'), 'x'.repeat(n));
  test('a clean workspace has no finding; each shadowing file is named; a directory is not', () => {
    agents(100);
    assert.deepEqual(local(), []);
    for (const n of ['CLAUDE.md', '.claude/CLAUDE.md', 'CLAUDE.local.md']) {
      write(path.join(top, n), '@AGENTS.md\n');
      assert.deepEqual(local(), [SHADOW(n)]);
      fs.unlinkSync(path.join(top, n));
    }
    fs.mkdirSync(path.join(top, 'CLAUDE.md'));
    assert.deepEqual(local(), []);
  });
  test('each ancestor shadow is named, and the user-level brief is not one', () => {
    agents(100);
    for (const n of ['CLAUDE.md', '.claude/CLAUDE.md', 'CLAUDE.local.md']) {
      const p = path.join(path.dirname(top), n);
      write(p, 'x\n');
      assert.ok(rootBriefFindings(top, env()).includes(p + ' (ancestor): this file makes Claude Code ignore AGENTS.md'));
      fs.unlinkSync(p);
    }
    const home = path.dirname(top);
    write(path.join(home, '.claude', 'CLAUDE.md'), 'x\n');
    assert.deepEqual(rootBriefFindings(top, { HOME: home, PATH: process.env.PATH || '' }).filter((f) => f.includes(home + path.sep)), []);
  });
  test('a long AGENTS.md is no finding, and neither is none', () => {
    assert.deepEqual(local(), []);
    agents(40000);
    assert.deepEqual(local(), []);
  });
  test('the workspace carries the findings; status and summary report them', { skip: !which('git') && 'needs git' }, () => {
    agents(100);
    assert.equal(spawnSync(/** @type {string} */ (which('git')), ['-C', top, 'init', '-q']).status, 0);
    write(path.join(top, 'CLAUDE.md'), 'x\n');
    assert.ok(/** @type {string[]} */ (workspace(env(), top).brief).includes(SHADOW('CLAUDE.md')));
    const found = [SHADOW('CLAUDE.md'), SHADOW('CLAUDE.local.md')];
    const space = { name: 'proj', root: '/proj', carriers: ['AGENTS.md', 'CLAUDE.md'], brief: found };
    assert.deepEqual(st.renderStatus(facts({ workspace: space })).filter((l) => l.startsWith('  root brief       ')).map((l) => l.slice(19)), found);
    const summary = st.renderSummary(facts({ workspace: space }), ENV);
    assert.ok(summary.length <= 10);
    assert.ok(row(summary, 'layers').includes('workspace: proj (root brief: 2 finding(s); ' + W.cmd + ' status)'));
    const clean = { ...space, brief: [] };
    assert.ok(!st.renderStatus(facts({ workspace: clean })).some((l) => l.startsWith('  root brief')));
    assert.ok(!st.renderSummary(facts({ workspace: clean }), ENV).join(' ').includes('root brief'));
  });
});

describe('the root brief in git worktrees', { skip: !which('git') && 'needs git' }, () => {
  /** @type {string} */
  let outer;
  /** @type {string} */
  let dir;
  const GIT = /** @type {string} */ (which('git'));
  /** @param {string} cwd @param {string[]} args */
  const git = (cwd, ...args) => assert.equal(spawnSync(GIT, ['-c', 'user.email=t@example.invalid', '-c', 'user.name=t', '-C', cwd, ...args]).status, 0, args.join(' '));
  const env = () => ({ HOME: path.join(dir, 'nohome'), PATH: process.env.PATH || '' });
  beforeEach(() => {
    dir = tmp('root-brief-wt');
    outer = path.join(dir, 'outer');
    for (const n of ['CLAUDE.md', '.claude/CLAUDE.md', 'CLAUDE.local.md', 'AGENTS.md']) write(path.join(outer, n), 'x\n');
    git(outer, 'init', '-q');
    git(outer, 'add', '-A');
    git(outer, 'commit', '-q', '-m', 'init');
  });
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));
  /** @param {string} t */
  const outerHits = (t) => rootBriefFindings(t, env()).filter((f) => f.startsWith(outer + path.sep) && f.includes('(ancestor'));
  /** @param {string} rel */
  function worktree(rel) {
    const t = path.join(outer, rel);
    fs.mkdirSync(path.dirname(t), { recursive: true });
    git(outer, 'worktree', 'add', '-q', '--detach', t);
    for (const n of ['CLAUDE.md', '.claude/CLAUDE.md', 'CLAUDE.local.md']) fs.unlinkSync(path.join(t, n));
    return t;
  }
  test('a linked worktree skips its main checkout, under .claude or elsewhere', () => {
    const w = worktree('.claude/worktrees/w');
    assert.equal(mainCheckoutOf(w, env()), outer);
    assert.deepEqual(outerHits(w), []);
    assert.deepEqual(outerHits(worktree('sub/f')), []);
  });
  test('a separate repository nested in a checkout inherits its shadows', () => {
    const t = path.join(outer, '.claude', 'worktrees', 'e');
    write(path.join(t, 'AGENTS.md'), 'x\n');
    git(t, 'init', '-q');
    assert.equal(mainCheckoutOf(t, env()), null);
    assert.deepEqual(outerHits(t).sort(), ['CLAUDE.md', '.claude/CLAUDE.md', 'CLAUDE.local.md']
      .map((n) => path.join(outer, n) + ' (ancestor): this file makes Claude Code ignore AGENTS.md').sort());
  });
  test('an ancestor above the main checkout is named as not measured', () => {
    const above = path.join(dir, 'CLAUDE.md');
    write(above, 'x\n');
    assert.ok(rootBriefFindings(worktree('sub/f'), env()).includes(above + ' (ancestor above the main checkout, not measured): this file makes Claude Code ignore AGENTS.md'));
  });
});

describe('the settings readers', () => {
  /** @type {string} */
  let dir;
  beforeEach(() => { dir = tmp('settings'); });
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));
  test('user and workspace layers', () => {
    const home = path.join(dir, 'home');
    write(path.join(home, '.claude', 'settings.json'), JSON.stringify({ model: 'opus', permissions: { defaultMode: 'plan', deny: ['x'] } }));
    write(path.join(dir, 'proj', '.claude', 'settings.json'), JSON.stringify({ disableAllHooks: true }));
    write(path.join(home, '.codex', 'config.toml'), 'model = "gpt-x"  # note\napproval_policy = \'never\'\n[profiles.a]\nsandbox_mode = "x"\n');
    assert.deepEqual(readSettings({ HOME: home }, path.join(dir, 'proj')), [['Claude Code', 'user', 'model', 'opus'],
      ['Claude Code', 'user', 'permissions.defaultMode', 'plan'], ['Claude Code', 'workspace', 'disableAllHooks', 'true']], 'his Codex file is not read');
  });
  test('values as json.dumps printed them', () => {
    const home = path.join(dir, 'home');
    write(path.join(home, '.claude', 'settings.json'), '{"model": "café\\"", "effortLevel": 1.0, "disableAllHooks": [1]}');
    const got = readSettings({ HOME: home }, null);
    assert.ok(got.some((s) => s[2] === 'model' && s[3] === 'caf\\u00e9\\'));
    assert.ok(got.some((s) => s[2] === 'effortLevel' && s[3] === '1.0'));
    assert.ok(!got.some((s) => s[2] === 'disableAllHooks'));
  });
  test('the permissions line counts Claude Code\'s allow rules, and no other harness\'s', () => {
    const home = path.join(dir, 'home');
    write(path.join(home, '.claude', 'settings.json'), JSON.stringify({ permissions: { allow: ['a', 'b'], defaultMode: 'acceptEdits' } }));
    write(path.join(home, '.codex', 'rules', 'workstation-allow-list.rules'), 'x(decision="allow")\ny(decision="forbidden")\nz(decision="allow")\n');
    assert.equal(permissionsText({ HOME: home, WORKSTATION_MANAGED_ROOT: path.join(dir, 'root') }, null),
      'Claude Code: acceptEdits (user), 2 allow rules');
  });
  test('the method: not installed, and a duplicate named', () => {
    const m = methodState(['METHOD  not installed: 6 agents'], ['tadeumendonca-skills@tadeumendonca']);
    assert.deepEqual(m, { installed: false, duplicate: [] });
    assert.equal(st.methodText(m), 'not installed; next: ' + W.cmd + ' install');
    const d = methodState(['METHOD  installed: 8 agents'], ['tadeumendonca-skills@tadeumendonca']);
    assert.deepEqual(d.duplicate, ['Claude Code']);
    assert.ok(st.methodText(d).includes('DUPLICATE') && st.methodText(d).includes('disable it with /plugin in Claude Code'));
    assert.deepEqual(methodState(['METHOD  installed: 8 agents'], []).duplicate, []);
    assert.equal(st.methodText(undefined), 'not reported');
  });
});

describe('the hooks reader', () => {
  /** @type {string} */
  let dir;
  /** @type {Record<string, string>} */
  let env;
  /** @type {string} */
  let data;
  beforeEach(() => {
    dir = tmp('hooks');
    env = { HOME: path.join(dir, 'home'), WORKSTATION_MANAGED_ROOT: path.join(dir, 'root') };
    data = path.join(env.HOME, '.local', 'share', NAME);
  });
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));
  /** @param {string} event @param {string} command */
  const entry = (event, command) => ({ hooks: { [event]: [{ hooks: [{ type: 'command', command }] }] } });
  test('nothing installed', () => {
    assert.deepEqual(readHooks(env), { user: [], admin: [] });
    assert.equal(hooksText(readHooks(env)), 'admin: none · user: none');
  });
  /**
   * The prompt hook command as phw install-user renders it since #600: the fixed-pattern check's prompt half.
   * @param {string} node @param {string} script @param {string} harness
   */
  const nodeCmd = (node, script, harness) => '/usr/bin/env -u NODE_OPTIONS -u NODE_ICU_DATA -u NODE_PATH -u NODE_COMPILE_CACHE "' + node + '" "'
    + script + '" prompt --harness ' + harness + ' --config "' + path.join(data, 'clipboard.conf') + '"';
  /** `phw hook prompt`'s command, as installers rendered it from #488 until #600. @param {string} node @param {string} phwJs @param {string} harness */
  const oldCmd = (node, phwJs, harness) => '/usr/bin/env -u NODE_OPTIONS -u NODE_ICU_DATA -u NODE_PATH -u NODE_COMPILE_CACHE "' + node + '" "'
    + phwJs + '" hook prompt --harness ' + harness + ' --config "' + path.join(data, 'clipboard.conf') + '"';
  const script = () => path.join(data, 'pattern-check', 'src', 'hooks', 'pattern-check.js');
  test('user entries count only with their node and entry (#488)', () => {
    const node = path.join(data, 'node');
    const phw = script();
    write(path.join(env.HOME, '.claude', 'settings.json'), JSON.stringify(entry('UserPromptSubmit', nodeCmd(node, phw, 'claude'))));
    // PR #536 lens B3: a registered hook that cannot start is a FAIL item, never just absent.
    assert.deepEqual(readHooks(env).user, ['fixed-pattern check (Claude Code) FAIL: ' + node + ' and ' + phw + ' not found, the prompt hook cannot start']);
    write(node, '#\n');
    assert.deepEqual(readHooks(env).user, ['fixed-pattern check (Claude Code) FAIL: ' + phw + ' not found, the prompt hook cannot start'], 'the entry it runs is missing');
    assert.match(hooksText(readHooks(env)), /user: fixed-pattern check \(Claude Code\) FAIL: .*pattern-check\.js not found/);
    write(phw, '#\n');
    write(path.join(env.HOME, '.codex', 'hooks.json'), JSON.stringify(entry('UserPromptSubmit', nodeCmd(node, phw, 'codex'))));
    assert.deepEqual(readHooks(env).user, ['fixed-pattern check (Claude Code)'], 'a Codex entry is a leftover, never a hook in force');
    assert.ok(hookNodeText(env).startsWith(node + ' ('), hookNodeText(env));
    if (process.getuid && process.getuid() !== 0) assert.match(hookNodeText(env), /owner-writable: a process running as you can replace it, or the libraries it loads/);
    fs.unlinkSync(node);
    assert.equal(hookNodeText(env), 'FAIL ' + node + ' not found: the prompt hook cannot run');
  });
  test('the command wrapped in the start fallback is read as the prompt hook (#488)', () => {
    const node = path.join(data, 'node');
    const phw = script();
    const wrapped = "/bin/sh -c '" + nodeCmd(node, phw, 'claude') + ' || { printf "%s\\n" "{}"; exit 0; }\'';
    write(path.join(env.HOME, '.claude', 'settings.json'), JSON.stringify(entry('UserPromptSubmit', wrapped)));
    write(node, '#\n');
    write(phw, '#\n');
    assert.deepEqual(readHooks(env).user, ['fixed-pattern check (Claude Code)']);
    fs.unlinkSync(phw);
    assert.match(String(readHooks(env).user), /FAIL: .*pattern-check\.js not found/);
  });
  test('a `phw hook prompt` entry an earlier install left is named as a leftover, never as the prompt hook (#600)', () => {
    const node = path.join(data, 'node');
    const phw = path.join(data, 'pkg', 'bin', 'mhw.js');
    write(node, '#\n');
    write(phw, '#\n');
    write(path.join(env.HOME, '.claude', 'settings.json'), JSON.stringify(entry('UserPromptSubmit', oldCmd(node, phw, 'claude'))));
    assert.deepEqual(readHooks(env).user, [hookPromptLeftover('Claude Code')]);
    assert.equal(hookNodeText(env), 'no prompt hook registered');
  });
  test('the Python hook an earlier install left registered is named (#488)', () => {
    write(path.join(env.HOME, '.claude', 'settings.json'), JSON.stringify(entry('UserPromptSubmit', 'python3 ' + path.join(data, OLD_PASTE) + ' prompt-hook')));
    write(path.join(data, OLD_PASTE), '#\n');
    assert.deepEqual(readHooks(env).user, [oldPasteLeftover('Claude Code')]);
    assert.equal(hookNodeText(env), 'no prompt hook registered');
  });
  // #589: no term list and no salt is read any more; what an earlier install left is named until install
  // moves it aside, in both views, and never read (only its presence counts).
  const lists = () => path.join(data, 'local-overlay');
  test('term lists: none left is ok', () => {
    assert.deepEqual(termListsState(env), [true, 'none (no hashed term list since #589)']);
    write(path.join(lists(), 'mcp-servers.json'), '{}');
    assert.equal(termListsState(env)[0], true, 'another file of the local overlay is not a leftover');
  });
  test('term lists: a leftover list or salt is named in both views', () => {
    write(path.join(lists(), 'clipboard-terms-health'), '# header\n' + 'ab'.repeat(32) + '\n');
    write(path.join(lists(), 'clipboard-salt'), 'not a salt\n');
    write(path.join(lists(), 'clipboard-terms.old-salt'), '');
    const [ok, text] = termListsState(env);
    assert.equal(ok, false);
    assert.match(text, /clipboard-salt, .*clipboard-terms-health, .*clipboard-terms\.old-salt: left by an earlier install, no longer read \(#589\); phw install moves them aside$/);
    assert.doesNotMatch(text, /hash|re-add|add-term/);
    const fx = facts({ terms: termListsState(env) });
    assert.ok(st.renderStatus(fx).some((l) => l.startsWith('  term lists       ') && l.includes('left by an earlier install')));
    assert.match(st.renderSummary(fx, ENV).join('\n'), /protections .* · TERMS .*left by an earlier install/);
  });
  test('a removed picker guard entry is named; an unreadable file is not read', () => {
    write(path.join(env.HOME, '.claude', 'settings.json'), JSON.stringify(entry('PreToolUse', '"' + path.join(data, GUARD) + '"')));
    assert.deepEqual(readHooks(env).user, [LEFTOVER]);
    write(path.join(env.HOME, '.claude', 'settings.json'), 'not json');
    assert.equal(readHooks(env).user, 'not read');
    assert.equal(hooksText(readHooks(env)), 'admin: none · user: not read');
  });
  test('the admin drop-in\'s state', () => {
    assert.equal(adminState(env), 'absent');
    /** @type {Record<string, unknown>} */
    const legacy = { hooks: { PreToolUse: [{ matcher: 'AskUserQuestion', hooks: [{ type: 'command', command: '/bin/sh "/x/' + NAME + '/bin/' + GUARD + '"', timeout: 5 }] }] }, permissions: { deny: ['Bash(sudo:*)'] } };
    write(adminDropin(env), JSON.stringify(legacy));
    assert.equal(adminState(env), 'legacy');
    assert.equal(adminInstalled(env), false);
    write(adminDropin(env), '{not json');
    assert.equal(adminState(env), 'unreadable');
    legacy[NAME] = 'stamp';
    write(adminDropin(env), JSON.stringify(legacy));
    assert.equal(adminState(env), 'installed');
    assert.equal(adminInstalled(env), true);
  });
  test('the admin layer', () => {
    const bin = env.WORKSTATION_MANAGED_ROOT + (process.platform === 'darwin' ? '/Library/Application Support/' : '/etc/') + NAME + '/bin';
    const doc = /** @type {Record<string, any>} */ (entry('PreToolUse', '/bin/sh "' + path.join(bin, GUARD) + '"'));
    const node = path.join(data, 'node');
    const entryJs = path.join(bin, 'hook', 'src', 'hooks', 'pattern-check.js');
    const adminCmd = '/usr/bin/env -u NODE_OPTIONS -u NODE_ICU_DATA -u NODE_PATH -u NODE_COMPILE_CACHE "' + node + '" "' + entryJs + '" prompt --harness claude --config "x"';
    Object.assign(doc.hooks, entry('UserPromptSubmit', adminCmd).hooks);
    doc[NAME] = 'stamp';
    write(adminDropin(env), JSON.stringify(doc));
    write(node, '#\n');
    write(entryJs, '#\n');
    assert.deepEqual(readHooks(env).admin, [LEFTOVER, 'fixed-pattern check (Claude Code)']);
    // #600: an admin layer from before #600 still registers hook-entry.js; it is a leftover, not the prompt hook.
    const oldEntry = path.join(bin, 'hook', 'src', 'commands', 'hook-entry.js');
    write(oldEntry, '#\n');
    Object.assign(doc.hooks, entry('UserPromptSubmit', adminCmd.replace(entryJs + '" prompt', oldEntry + '"')).hooks);
    write(adminDropin(env), JSON.stringify(doc));
    assert.deepEqual(readHooks(env).admin, [LEFTOVER, hookPromptLeftover('Claude Code')]);
  });
});

describe('inputs on which workstation.py stopped with a traceback read as unreadable (expected-differences.json)', () => {
  /** @type {string} */
  let dir;
  /** @type {Record<string, string>} */
  let env;
  beforeEach(() => {
    dir = tmp('no-traceback');
    env = { HOME: path.join(dir, 'home'), WORKSTATION_MANAGED_ROOT: path.join(dir, 'root'), PATH: process.env.PATH || '' };
  });
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));
  test('a drop-in stamp key that is not a string reads as no stamp', () => {
    write(adminDropin(env), JSON.stringify({ [NAME]: 5 }));
    assert.equal(adminInstalled(env), true);
    assert.equal(adminStamp(env), 'none');
  });
  test('a drop-in that is JSON but not an object is present, not read: never installed (PR #535 lens 2)', () => {
    for (const doc of [[NAME], [], NAME, 5, null]) {
      write(adminDropin(env), JSON.stringify(doc));
      assert.equal(adminInstalled(env), false, JSON.stringify(doc));
      assert.equal(adminState(env), 'unreadable', JSON.stringify(doc));
      assert.equal(adminStamp(env), 'none');
      const f = facts({ admin: adminInstalled(env), admin_state: adminState(env) });
      assert.ok(row(st.renderSummary(f, ENV), 'layers').startsWith('managed: present, not read · '));
      assert.ok(st.renderStatus(f).includes('  installed        user: v3.1.0 @ aaaaaaa · admin: not installed'));
    }
  });
  test('a requirements.toml that is there and not UTF-8 counts as present, so the admin check runs (PR #535 lens 1)', () => {
    write(env.WORKSTATION_MANAGED_ROOT + '/etc/codex/requirements.toml', Buffer.concat([Buffer.from('# ' + MARKER + '\n'), Buffer.from([0xff, 0x0a])]));
    assert.equal(adminPresent(env), true);
    write(env.WORKSTATION_MANAGED_ROOT + '/etc/codex/requirements.toml', '# not ours\n');
    assert.equal(adminPresent(env), false);
  });
  test('the permissions line says not read for a file that is there and cannot be read, never 0 (PR #535 lens 1)', () => {
    write(path.join(env.HOME, '.claude', 'settings.json'), 'not json');
    const line = permissionsText(env, null);
    assert.equal(line, 'Claude Code: mode not read (' + path.join(env.HOME, '.claude', 'settings.json') + ' is not readable UTF-8 JSON), allow rules not read (' +
      path.join(env.HOME, '.claude', 'settings.json') + ' is not readable UTF-8 JSON)');
    assert.ok(!/\b0 allow rules|default \(none set\)/.test(line), line);
  });
  test('a setting source that is there and cannot be read never reads as default (PR #535 lens 1)', () => {
    write(path.join(env.HOME, '.claude', 'settings.json'), '{');
    const unread = unreadSources(env, null);
    assert.deepEqual(unread.map((u) => u.harness + ' ' + u.layer), ['Claude Code user']);
    const f = facts({ settings: [], unread, plugins: [] });
    const models = row(st.renderStatus(f), 'models');
    assert.ok(models.startsWith('Claude Code: not read (' + path.join(env.HOME, '.claude', 'settings.json') + ' is not readable UTF-8 JSON)'), models);
    assert.ok(row(st.renderStatus(f), 'layers').endsWith('plugin: not read (' + path.join(env.HOME, '.claude', 'settings.json') + ' is not readable UTF-8 JSON)'));
    assert.ok(row(st.renderSummary(f, ENV), 'permission mode').startsWith('Claude Code: not read ('));
    assert.ok(!row(st.renderSummary(f, ENV), 'model, effort').includes('Claude Code: default'));
    const ws = path.join(dir, 'proj');
    write(path.join(ws, '.claude', 'settings.json'), Buffer.from([0xff]));
    const wsUnread = unreadSources(env, ws).filter((u) => u.layer === 'workspace');
    assert.equal(row(st.renderSummary(facts({ settings: [], unread: wsUnread }), ENV), 'overrides'),
      'Claude Code not read (' + path.join(ws, '.claude', 'settings.json') + ' is not readable UTF-8 JSON)');
  });
  test('a hooks value that is truthy but not an object counts no hook', () => {
    write(path.join(env.HOME, '.claude', 'settings.json'), JSON.stringify({ hooks: ['x'] }));
    assert.deepEqual(readHooks(env).user, []);
  });
  test('settings nested past any recursion limit are not read', () => {
    write(path.join(env.HOME, '.claude', 'settings.json'), '['.repeat(200000));
    assert.deepEqual(readSettings(env, null), []);
    assert.equal(readHooks(env).user, 'not read');
  });
  test('no git on PATH: not in a git repository', () => {
    assert.deepEqual(workspace({ PATH: path.join(dir, 'nothing') }, dir), { name: '', root: null, carriers: [] });
  });
  test('QA ST2: an admin --check that fails with no counted line is still a difference, never `matches`', () => {
    const out = st.renderStatus(facts({ admin_code: 3, admin_issues: 0, admin_lines: ['NOTE    could not read'] }));
    assert.ok(out.includes('  check            1 target(s) differ (admin layer: 1); run ./phw install'), out.join('\n'));
    assert.ok(!out.some((l) => l.includes('matches this checkout')));
    assert.ok(st.renderStatus(facts({ admin_code: 0, admin_issues: 0 })).includes('  check            matches this checkout'));
  });
  test('QA ST7: briefs carrying different stamps read as mixed, which is no release', () => {
    const other = 'release: v3.2.0; commit: ' + 'b'.repeat(40);
    assert.equal(st.installedRelease({ 'Claude Code': STAMP, 'Another harness': other }), 'mixed');
    assert.equal(st.installedRelease({ 'Claude Code': STAMP, 'Another harness': STAMP }), 'v3.1.0');
    assert.equal(st.installedRelease({}), 'none');
  });
  test('QA AD3: a requirements.toml without our managed-by line is not an admin layer of ours', () => {
    write(env.WORKSTATION_MANAGED_ROOT + '/etc/codex/requirements.toml', '[hooks]\n# someone else\'s\n');
    assert.equal(adminPresent(env), false);
    write(env.WORKSTATION_MANAGED_ROOT + '/etc/codex/requirements.toml', '# ' + MARKER + '\n');
    assert.equal(adminPresent(env), true);
  });
  test('the workspace is the git root of the current directory', { skip: (!POSIX && 'POSIX only: the readers name paths as pathlib does on POSIX, and on Windows phw status is install.ps1 -Check') || (!which('git') && 'needs git') }, () => {
    const repo = path.join(dir, 'repo');
    const sub = path.join(repo, 'src', 'lib');
    fs.mkdirSync(sub, { recursive: true });
    assert.equal(spawnSync(/** @type {string} */ (which('git')), ['-C', repo, 'init', '-q']).status, 0);
    const wenv = { PATH: process.env.PATH || '', HOME: env.HOME };
    const top = workspace(wenv, sub);
    assert.equal(top.name, 'repo');
    assert.equal(fs.realpathSync.native(/** @type {string} */ (top.root)), fs.realpathSync.native(repo));
  });
});

describe('the command', () => {
  test('the real command reads the session: the note shows with a project thread\'s variables and not without them (#798)', { skip: !POSIX && 'POSIX only' }, () => {
    const dir = tmp('thread');
    try {
      const env = { PATH: process.env.PATH || '', HOME: dir, WORKSTATION_MANAGED_ROOT: path.join(dir, 'admin'), CLAUDE_CODE_REMOTE: 'true' };
      const bin = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'bin', 'phw.js');
      /** @param {Record<string, string>} more */
      const run = (more) => spawnSync(process.execPath, [bin, 'status'], { env: { ...env, ...more }, cwd: dir, encoding: 'utf8' }).stdout;
      assert.match(run({ CLAUDE_CODE_PROJECTS_SESSION: '1' }), /^Workstation status\n {2}NOT APPLIED /m);
      const regular = run({});
      assert.match(regular, /^Workstation status$/m);
      assert.ok(!regular.includes('NOT APPLIED'));
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
  test('WORKSTATION_OVERLAY takes none, repository or an existing directory, and refuses before anything runs', () => {
    const dir = tmp('overlay');
    try {
      fs.mkdirSync(path.join(dir, 'prof'));
      fs.writeFileSync(path.join(dir, 'file'), 'x');
      assert.equal(st.validOverlay('none', {}, dir), 'none');
      assert.equal(st.validOverlay('prof', {}, dir), path.join(dir, 'prof'));
      assert.equal(st.validOverlay('~/prof', { HOME: dir }, '/'), path.join(dir, 'prof'));
      for (const bad of ['file', 'missing', '', '-x', '--hooks=user', 'a\0b']) assert.equal(st.validOverlay(bad, {}, dir), null, bad);
      /** @type {string[]} */
      const err = [];
      /** @type {string[]} */
      const out = [];
      assert.equal(st.main([], { WORKSTATION_OVERLAY: '/nonexistent/overlay/dir' }, { err: (l) => err.push(l), out: (l) => out.push(l) }), 2);
      assert.deepEqual([err, out], [["phw: WORKSTATION_OVERLAY takes 'none', 'repository' or an existing directory"], []]);
      assert.equal(st.main(['--yes'], {}, { err: (l) => err.push(l), out: (l) => out.push(l) }), 2);
      assert.equal(err[1], 'phw: unknown argument for status: --yes');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
  test('the words follow the copy: a checkout says ./phw, a package phw', () => {
    const dir = tmp('words');
    try {
      fs.writeFileSync(path.join(dir, 'package.json'), '{}');
      assert.deepEqual([st.wordsOf(dir).cmd, st.wordsOf(dir).source], ['phw', 'this package']);
      fs.mkdirSync(path.join(dir, '.git'));
      assert.deepEqual([st.wordsOf(dir).cmd, st.wordsOf(dir).source], ['./phw', 'this checkout']);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
  test('npm notes: a package not set up yet, and the package before the rename beside it', () => {
    const dir = tmp('npm');
    try {
      const pkg = path.join(dir, 'node_modules', 'phw');
      write(path.join(pkg, 'package.json'), '{}');
      assert.deepEqual(st.npmNotes(STAMP, {}, pkg), [st.NOT_RUN + ': this package is v3.1.0 @ aaaaaaa, the user layer carries nothing; run phw install']);
      assert.deepEqual(st.npmNotes(STAMP, { 'Claude Code': STAMP }, pkg), []);
      write(path.join(dir, 'node_modules', NAME, 'package.json'), '{"version": "4.1.0"}');
      assert.deepEqual(st.npmNotes(STAMP, { 'Claude Code': STAMP }, pkg), ['the v4.1.0 package (the first name of phw) is still installed beside phw; ' + st.UPGRADE_FIRST + ', then run phw update (the user layer stays)']);
      fs.mkdirSync(path.join(pkg, '.git'));
      assert.deepEqual(st.npmNotes(STAMP, {}, pkg), []);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

// A stand-in gh (ADR-0035, decision 9). It logs its arguments and answers per STUB_* variables; never the
// real gh, never the network. `exec sleep` so a timeout kills the process holding the pipes.
const STUB_GH = `#!/bin/sh
printf '%s\\n' "$*" >> "$STUB_LOG"
case "$*" in
  api*/issues\\?*) [ -n "$STUB_SLEEP" ] && exec sleep "$STUB_SLEEP"
         [ -n "$STUB_ERR" ] && printf '%s\\n' "$STUB_ERR" >&2
         [ -n "$STUB_DEPTH" ] && { head -c "$STUB_DEPTH" /dev/zero | tr '\\0' '['; exit 0; }
         [ -n "$STUB_BYTES" ] && { printf '\\377\\376'; exit 0; }
         p=\${2##*&page=}
         [ "$p" = "$STUB_FAIL_PAGE" ] && { echo 'error connecting to api.github.com' >&2; exit 1; }
         [ -n "$STUB_PAGES" ] && { cat "$STUB_PAGES/$p" 2>/dev/null || echo 0; exit 0; }
         printf '%s' "$STUB_ISSUES"; exit "\${STUB_CODE:-0}" ;;
  api*/labels/*) [ -n "$STUB_LABEL_ERR" ] && printf '%s\\n' "$STUB_LABEL_ERR" >&2
         printf '%s' "$STUB_LABEL"; exit "\${STUB_LABEL_CODE:-0}" ;;
  api*/releases/latest*) [ -n "$STUB_SLEEP" ] && exec sleep "$STUB_SLEEP"
       [ -n "$STUB_ERR" ] && printf '%s\\n' "$STUB_ERR" >&2
       printf '%s\\n' "$STUB_LATEST"; exit "\${STUB_CODE:-0}" ;;
esac
exit 99
`;

/**
 * A throwaway directory holding the stand-in gh and its call log, fresh for each test of the suite that calls it.
 * @param {string} prefix
 */
function stubGh(prefix) {
  const s = { dir: '', gh: '', log: '' };
  beforeEach(() => {
    s.dir = tmp(prefix);
    fs.mkdirSync(path.join(s.dir, 'bin'));
    s.gh = path.join(s.dir, 'bin', 'gh');
    s.log = path.join(s.dir, 'gh.log');
    fs.writeFileSync(s.gh, STUB_GH);
    fs.chmodSync(s.gh, 0o755);
  });
  afterEach(() => fs.rmSync(s.dir, { recursive: true, force: true }));
  return s;
}

describe('the owner-action count: read with gh, read-only; not read (<reason>) and never a false 0', { skip: !POSIX && 'the stand-in gh is a POSIX sh script' }, () => {
  const g = stubGh('owner');
  /** @param {Record<string, string>} stub @param {number} [timeout] */
  const read = (stub, timeout) => oa.read({ gh: g.gh, timeout, env: { PATH: '/usr/bin:/bin', STUB_LOG: g.log, STUB_ISSUES: '0', ...stub } });
  const LIST = 'api repos/tedeuxx/phw/issues?labels=owner-action&state=open&per_page=100&page=1 --jq if type=="array" then length,(.[]|select(.pull_request|not)|.number) else error("not a list") end';
  const ABSENT = { STUB_LABEL: '{"message":"Not Found","status":"404"}', STUB_LABEL_CODE: '1', STUB_LABEL_ERR: 'gh: Not Found (HTTP 404)' };
  const calls = () => (fs.existsSync(g.log) ? fs.readFileSync(g.log, 'utf8').split('\n').filter(Boolean) : []);
  test('a count above zero reads open issues with the label only', () => {
    const r = read({ STUB_ISSUES: '4\n1\n7\n9\n' });
    assert.deepEqual(r, [3, '']);
    assert.equal(oa.text(r), '3 open');
    assert.deepEqual(calls(), [LIST]);
  });
  test('zero only after the label is confirmed; an absent label is not a zero', () => {
    const r = read({ STUB_LABEL: 'owner-action\n' });
    assert.deepEqual(r, [0, '']);
    assert.equal(oa.text(r), '0 open');
    assert.deepEqual(calls(), [LIST, 'api repos/tedeuxx/phw/labels/owner-action --jq .name']);
    assert.equal(oa.text(read(ABSENT)), 'not read (label owner-action absent in tedeuxx/phw)');
  });
  test('gh missing from PATH', () => {
    assert.equal(oa.text(oa.read({ env: { PATH: path.join(g.dir, 'nothing') } })), 'not read (gh not found)');
    assert.deepEqual(calls(), []);
  });
  test('gh errors are classified, never printed', () => {
    for (const [stub, reason] of /** @type {Array<[Record<string, string>, string]>} */ ([
      [{ STUB_CODE: '4', STUB_ERR: 'To get started with GitHub CLI, please run: gh auth login' }, 'gh not authenticated'],
      [{ STUB_CODE: '1', STUB_ERR: 'HTTP 401: Bad credentials (https://api.github.com/repos)' }, 'gh not authenticated'],
      [{ STUB_CODE: '1', STUB_ERR: 'error connecting to api.github.com' }, 'offline, GitHub unreachable'],
      [{ STUB_CODE: '1', STUB_ERR: 'secret-ish detail' }, 'gh exited 1'],
      [{ STUB_ISSUES: 'not json' }, 'gh output not understood'],
      [{ STUB_ISSUES: '{"number": 1}' }, 'gh output not understood'],
      [{ STUB_ISSUES: '[1]' }, 'gh output not understood'],
      [{ STUB_ISSUES: '2\n1\nnull\n' }, 'gh output not understood'],
      [{ STUB_ISSUES: '' }, 'gh output not understood'],
      [{ STUB_ISSUES: '1\n7\n9\n' }, 'gh output not understood'],
      [{ STUB_ISSUES: '101\n7\n' }, 'gh output not understood'],
      [{ STUB_CODE: '1', STUB_ERR: 'gh: Not Found (HTTP 404)' }, 'gh exited 1'],
      [{ STUB_LABEL_CODE: '1' }, 'gh exited 1'],
      [{ STUB_LABEL: 'owner-actions' }, 'gh output not understood'],
      [{}, 'gh output not understood'],
      [{ STUB_BYTES: '1' }, 'gh output not understood'],
      [{ STUB_DEPTH: '1000000' }, 'gh output not understood']])) {
      const r = read(stub);
      assert.equal(r[0], null, reason);
      assert.equal(oa.text(r), 'not read (' + reason + ')');
      assert.ok(!oa.text(r).includes('secret-ish'));
    }
  });
  /** Page files for the stand-in gh, each led by its size; `prs` of the entries are pull requests. @param {Array<{ from: number, size: number, prs?: number }>} pages */
  const pages = (pages) => {
    const dir = path.join(g.dir, 'pages');
    fs.mkdirSync(dir, { recursive: true });
    pages.forEach((p, i) => fs.writeFileSync(path.join(dir, String(i + 1)), [p.size, ...Array.from({ length: p.size - (p.prs ?? 0) }, (_, k) => p.from + k)].join('\n') + '\n'));
    return dir;
  };
  test('every page is read until a short one, whatever share of a page is pull requests', () => {
    const paged = (/** @type {number[]} */ ns) => ns.map((n) => LIST.replace('&page=1 ', '&page=' + n + ' '));
    assert.deepEqual(read({ STUB_PAGES: pages([{ from: 1, size: 100 }, { from: 201, size: 5 }]) }), [105, '']);
    assert.deepEqual(calls(), paged([1, 2]));
    fs.rmSync(g.log);
    // A full first page of pull requests only is not the end, and not a zero.
    assert.deepEqual(read({ STUB_PAGES: pages([{ from: 1, size: 100, prs: 100 }, { from: 201, size: 100, prs: 1 }, { from: 401, size: 1 }]) }), [100, '']);
    assert.deepEqual(calls(), paged([1, 2, 3]));
    // An issue that moved to the next page between two reads counts once.
    assert.deepEqual(read({ STUB_PAGES: pages([{ from: 1, size: 100 }, { from: 100, size: 2 }, { from: 401, size: 1 }]) }), [101, '']);
  });
  test('a page that fails gives no count, whatever the pages before it held', () => {
    const three = pages([{ from: 1, size: 100 }, { from: 201, size: 100 }, { from: 401, size: 1 }]);
    for (const p of ['1', '2', '3']) assert.equal(oa.text(read({ STUB_PAGES: three, STUB_FAIL_PAGE: p })), 'not read (offline, GitHub unreachable)', 'page ' + p);
    fs.writeFileSync(path.join(three, '2'), '');
    assert.equal(oa.text(read({ STUB_PAGES: three })), 'not read (gh output not understood)');
  });
  test('a gh that never serves a short page ends as not read', () => {
    const many = pages(Array.from({ length: oa.MAX_PAGES + 1 }, (_, i) => ({ from: 1 + 100 * i, size: 100 })));
    assert.equal(oa.text(read({ STUB_PAGES: many })), 'not read (more than 20 pages of issues)');
    assert.equal(calls().length, oa.MAX_PAGES);
  });
  test('no program of phw lets gh page by itself', () => {
    const at = path.join(import.meta.dirname, '..', '..');
    const files = ['src', 'actions', '.github', 'method', 'global', 'bin'].filter((d) => fs.existsSync(path.join(at, d)))
      .flatMap((d) => fs.readdirSync(path.join(at, d), { withFileTypes: true, recursive: true }))
      .filter((e) => e.isFile() && /\.(?:m?js|sh|ya?ml|py)$/.test(e.name)).map((e) => path.join(e.parentPath, e.name));
    assert.ok(files.length > 40, String(files.length));
    assert.deepEqual(files.filter((f) => /--paginate|--slurp\b/.test(fs.readFileSync(f, 'utf8'))).map((f) => path.relative(at, f)), []);
  });
  test('the timeout is bounded; an unrunnable gh; an unknown reason', () => {
    assert.equal(oa.text(read({ STUB_SLEEP: '5' }, 0.5)), 'not read (gh timed out after 0.5s)');
    fs.chmodSync(g.gh, 0o644);
    assert.equal(oa.text(read({})), 'not read (gh could not run)');
    assert.equal(oa.text([null, '']), 'not read (unknown)');
  });
  test('both views show it, and a not read never shows a zero', () => {
    for (const value of ['3 open', 'not read (gh not found)']) {
      assert.ok(st.renderStatus(facts({ owner_actions: value })).includes('  owner actions    ' + value + ' · label owner-action in tedeuxx/phw'));
      const summary = st.renderSummary(facts({ owner_actions: value }), ENV);
      assert.ok(summary.length <= 10);
      assert.ok(summary.some((l) => l.startsWith('  workstation      ') && l.endsWith(' · owner actions: ' + value)));
    }
    for (const out of [st.renderStatus(facts({ owner_actions: 'not read (gh not found)' })), st.renderSummary(facts({ owner_actions: 'not read (gh not found)' }), ENV)]) {
      assert.deepEqual(out.filter((l) => /owner actions.*\b0 open/.test(l)), []);
    }
  });
});

// Under Git Bash the node is the Windows node, and the installer's --check prints brief paths with `\` and `/`
// mixed (windows job at e056d80: status counted no brief while check found them OK). #606, ADR-0055.
describe('the brief across path separators (#606)', () => {
  const env = { HOME: 'D:\\a\\home' };
  const ok = (/** @type {string} */ p) => 'OK      ' + p + ' (release: v1.0.0; commit: abc)';
  test('a mixed or backslash-only check line names the brief', () => {
    for (const p of ['D:\\a\\home/.claude/CLAUDE.md', 'D:\\a\\home\\.claude\\CLAUDE.md']) {
      assert.equal(st.summariseProtections([ok(p)], env).brief, 'installed (an instruction)', p);
      assert.equal(st.driftCategory('DRIFT   ' + p + ': differs', env), 'brief', p);
    }
  });
  test('control: a line for another file is not the brief', () => {
    assert.equal(st.summariseProtections([ok('D:\\a\\home\\.claude\\settings.json')], env).brief, 'NOT installed as this copy renders it');
  });
});

test('the protections line says when the installed brief has no third-party rules, and only then', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'no-third-party-'));
  try {
    const brief = home + '/.claude/CLAUDE.md';
    fs.mkdirSync(path.dirname(brief), { recursive: true });
    const said = () => st.summariseProtections(['OK      ' + brief + ' (release: v1.0.0; commit: abc)'], { HOME: home, WORKSTATION_MANAGED_ROOT: home }).brief;
    fs.writeFileSync(brief, '# Mine\n');
    assert.equal(said(), 'installed (an instruction), with NO third-party rules');
    fs.writeFileSync(brief, '# Mine\n\n## Third-party rules\n\n- Mine.\n');
    assert.equal(said(), 'installed (an instruction)');
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test('the protections line says that no profile is chosen, never "your profile", when there is none', { skip: process.platform === 'win32' && 'no admin layer on Windows' }, () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'no-profile-'));
  try {
    const brief = root + (process.platform === 'darwin' ? '/Library/Application Support/ClaudeCode' : '/etc/claude-code') + '/CLAUDE.md';
    fs.mkdirSync(path.dirname(brief), { recursive: true });
    fs.writeFileSync(brief, '<!-- managed-by: personal-multi-harness-workstation-configuration; x -->\n\n' + fs.readFileSync(path.join(ROOT, 'global', 'AGENTS.md'), 'utf8'));
    const env = { HOME: root, WORKSTATION_MANAGED_ROOT: root };
    const ok = 'OK      ' + root + '/.claude/CLAUDE.md (release: v1.0.0; commit: abc)';
    assert.equal(st.summariseProtections([ok], { ...env, WORKSTATION_OVERLAY: 'none' }).brief, 'installed (an instruction); the baseline is in the admin layer, and no profile is chosen');
    assert.equal(st.summariseProtections([ok], { ...env, WORKSTATION_OVERLAY: 'repository' }).brief, 'installed (an instruction); the baseline is in the admin layer, your profile in the user layer');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

// Several controls write ~/.claude/settings.json. Each row: the writer, words its source still prints (so a row whose
// line is no longer real goes red), a whole line of it, and the category.
describe('the drift category is what the line says it is, not the file several controls share', () => {
  const S = '/h/.claude/settings.json';
  const MERGE = 'src/render/settings-merge.js';
  const ALLOW = 'src/render/allow-list.js';
  const MODELS = 'src/render/model-defaults.js';
  const ACTIVE = 'src/commands/mcp-active.js';
  const env = { HOME: '/h' };
  const rows = /** @type {Array<[string, string, string, string]>} */ ([
    // A real floor drift is always called one.
    [MERGE, ' deny-floor rule(s) missing; or a hook entry is missing or stale; ', 'DRIFT   ' + S + ' (185 deny-floor rule(s) missing; or a hook entry is missing or stale; none)', 'deny floor'],
    [MERGE, ' deny-floor rule(s) missing; or a hook entry is missing or stale; ', 'DRIFT   ' + S + ' (1 deny-floor rule(s) missing; or a hook entry is missing or stale; release: v9.9.9; commit: aaaaaaa)', 'deny floor'],
    [MERGE, ' deny-floor rule(s) missing; or a hook entry is missing or stale; ', 'DRIFT   ' + S + ' (10 deny-floor rule(s) missing; or a hook entry is missing or stale; none)', 'deny floor'],
    [MERGE, "'MISSING ' + f.settings", 'MISSING ' + S, 'deny floor'],
    [MERGE, ': not a readable JSON object; left untouched', 'REFUSE  ' + S + ': not a readable JSON object; left untouched', 'deny floor'],
    [MERGE, ': not readable by the settings merge (jq reads it, strict JSON does not: ', 'REFUSE  ' + S + ': not readable by the settings merge (jq reads it, strict JSON does not: NaN, a byte-order mark, several documents, nesting past 256 levels or the like); left untouched', 'deny floor'],
    [MERGE, ': its hooks or permissions section has an unexpected shape; left untouched', 'REFUSE  ' + S + ': its hooks or permissions section has an unexpected shape; left untouched', 'deny floor'],
    [MERGE, 'REFUSE  the deny floor ', 'REFUSE  the deny floor /tmp/paste/floor cannot be read; ' + S + ' left untouched', 'deny floor'],
    ['src/commands/install-user.js', ' to merge the hook entry and the deny floor; left untouched', 'REFUSE  ' + S + ': PHW_NODE (/opt/paste/model) is not an executable file to merge the hook entry and the deny floor; left untouched', 'deny floor'],
    // The same writer with every floor rule present, and its removed guard.
    [MERGE, ' deny-floor rule(s) missing; or a hook entry is missing or stale; ', 'DRIFT   ' + S + ' (0 deny-floor rule(s) missing; or a hook entry is missing or stale; none)', 'hooks or a retired deny rule'],
    [MERGE, ": the removed HITL picker guard's PreToolUse(AskUserQuestion) entry; install removes it", 'STALE   ' + S + ": the removed HITL picker guard's PreToolUse(AskUserQuestion) entry; install removes it", 'removed controls'],
    // The allow list, whose tier also carries the gh api and credential-file denies, and the gh api rules.
    [ALLOW, ' (allow list or permission mode differs from the ', 'DRIFT   ' + S + ' (allow list or permission mode differs from the narrow tier)', 'allow list with its denies or permission mode'],
    [ALLOW, ': install would change permissions.allow ', 'DRIFT   ' + S + ': install would change permissions.allow Bash(find:*) present -> absent (retired, ADR-0035 decision 4)', 'allow list with its denies or permission mode'],
    [ALLOW, ': its permissions section has an unexpected shape; allow list not merged', 'REFUSE  ' + S + ': its permissions section has an unexpected shape; allow list not merged', 'allow list with its denies or permission mode'],
    [ALLOW, ': not readable by the allow-list step (', 'REFUSE  ' + S + ': not readable by the allow-list step (jq reads it, strict JSON does not: NaN, a byte-order mark, several documents or the like); left untouched', 'allow list with its denies or permission mode'],
    [ALLOW, ' (moved into the baseline, ADR-0048)', 'DRIFT   ' + S + ': install would change permissions.deny Bash(gh api:*) present -> absent (moved into the baseline, ADR-0048)', 'gh api rules'],
    // The model defaults.
    [MODELS, ': install would change ', 'DRIFT   ' + S + ': install would change model "a" -> "b" (model defaults claude-code)', 'models'],
    [MODELS, ': install would change ', 'STALE   ' + S + ': install would change effortLevel "a" -> (absent) (model defaults claude-code)', 'models'],
    [MODELS, ': not readable as its format; model defaults left untouched', 'REFUSE  ' + S + ': not readable as its format; model defaults left untouched', 'models'],
    [MODELS, ' holds a value phw cannot read, the policy says ', 'REFUSE  ' + S + ': model holds a value phw cannot read, the policy says "b" (model defaults claude-code); not readable, so not overwritten', 'models'],
    // The MCP active set, with server names that look like another control.
    [ACTIVE, 'turned off by phw and no longer outside the set: ', 'DRIFT   claude-code: turned off by phw and no longer outside the set: plugin:data:definite (1); install turns them back on (' + S + ') (MCP active set)', 'MCP servers'],
    [ACTIVE, 'on outside the set: ', 'DRIFT   claude-code: on outside the set: paste-model, 3 deny-floor rule(s) missing, hook (3); install turns them off (' + S + ') (MCP active set)', 'MCP servers'],
    [ACTIVE, "'REFUSE  ' + surface + ': ' + msg", 'REFUSE  claude-code: not readable JSON (JSONDecodeError); left untouched (' + S + ') (MCP active set)', 'MCP servers'],
  ]);
  for (const [writer, words, line, category] of rows) {
    test(category + ': ' + line.slice(0, 110), () => {
      assert.ok(fs.readFileSync(path.join(ROOT, writer), 'utf8').replaceAll("\\'", "'").includes(words), writer + ' no longer prints: ' + words);
      assert.equal(st.driftCategory(line, env), category);
    });
  }
  test('other files with the same confusion', () => {
    for (const [line, category] of [
      ['REFUSE  /h/.claude.json: server(s) paste-x, model-hook already exist and were not written by phw (by hand, or by `claude mcp add`). Remove them, then re-run; nothing was written', 'MCP servers'],
      ['DRIFT   /h/.claude.json: install would change paste absent -> /bin/hook (policy MCP servers, ADR-0038)', 'MCP servers'],
      ['DRIFT   /h/.codex/config.toml: install would change paste absent -> /bin/hook (policy MCP servers, ADR-0038)', 'MCP servers'],
      ['REFUSE  the Kiro deny floor: PHW_NODE (/opt/paste/node) is not an executable file; nothing written', 'deny floor'],
      ['MISSING /h/.claude/skills/model-hook/SKILL.md', 'method'],
      ['STALE   /h/.claude/skills/old-one/SKILL.md: rendered by an earlier method; install removes it', 'method'],
      ['REFUSE  the working method: method/agents/hooks.md: skills must be a list; nothing of it was written', 'method'],
      ['REFUSE  paste filter: node (26 or later) not found; the hook is not registered', 'hooks'],
      ['STALE   /h/.claude/commands/breaking-glass.md: the removed /breaking-glass command (ADR-0028); install removes it', 'removed controls'],
      ['MISSING /h/.local/share/personal-multi-harness-workstation-configuration/model-defaults.json', 'models'],
      ['DRIFT   /h/.local/share/personal-multi-harness-workstation-configuration/pattern-check/lib/clean.js (none)', 'hooks'],
      ['DRIFT   /h/.claude/CLAUDE.md (none)', 'brief'],
      ['DRIFT   /h/.kiro/settings/permissions.yaml (none)', 'deny floor'],
      ['MISSING /h/.local/share/personal-multi-harness-workstation-configuration/mcp-managed.json', 'MCP servers'],
      ['MISSING /h/.codex/rules/workstation-allow-list.rules', 'allow list with its denies or permission mode'],
      ['MISSING /etc/personal-multi-harness-workstation-configuration/bin/hook/src/commands/hook-entry.js', 'hooks'],
      ['DRIFT   /h/.codex/rules/workstation-deny-floor.rules (none)', 'deny floor'],
      ['REFUSE  the deny floor /tmp/method/hooks/floor cannot be read; /h/.claude/settings.json left untouched', 'deny floor'],
    ]) assert.equal(st.driftCategory(line, env), category, line);
  });
  test('a missing gh api or credential-file deny is not called the allow list alone', () => {
    const line = 'DRIFT   ' + S + ' (allow list or permission mode differs from the narrow tier)';
    assert.equal(st.driftText([line], [], 0, env), 'drift: 1 target(s) in allow list with its denies or permission mode — next: ' + W.cmd + ' install');
  });
  test('an admin document that does not validate is the admin deny floor', () => {
    const words = 'REFUSE  the rendered admin document does not validate';
    assert.ok(fs.readFileSync(path.join(ROOT, 'src/commands/install-admin.js'), 'utf8').includes(words));
    assert.equal(st.driftText([], [words], 1, env), 'drift: 1 target(s) in admin deny floor — next: ' + W.cmd + ' install');
  });
  test('the name of the home directory never decides, and a line no writer claims on settings.json is the deny floor', () => {
    for (const home of ['/Users/paste', '/Users/hook-model', 'D:\\allow-list\\mcp']) {
      const line = 'DRIFT   ' + home + '/.claude/settings.json (2 deny-floor rule(s) missing; or a hook entry is missing or stale; none)';
      assert.equal(st.driftCategory(line, { HOME: home }), 'deny floor', line);
      assert.equal(st.driftCategory('MISSING ' + home + '/.claude/settings.json', { HOME: home }), 'deny floor', home);
      assert.equal(st.driftCategory('DRIFT   ' + home + '/elsewhere.txt', { HOME: home }), 'other', home);
    }
    assert.equal(st.driftCategory('DRIFT   ' + S + ': a new control nobody listed', env), 'deny floor');
  });
});

describe('what an earlier release left for Codex and Kiro (#756)', () => {
  const user = 'STALE   ' + USER_LEFT + '3 file(s) an earlier release wrote are still there; ./phw install removes them';
  test('one line of its own, no drift count twice, and none when nothing is left', () => {
    const f = facts({ user_lines: [user], user_issues: 1 });
    const out = st.renderStatus(f).filter((l) => /Codex|Kiro/.test(l));
    assert.equal(out.length, 1, out.join('\n'));
    assert.match(out[0], /^ {2}leftovers {8}.*phw install/);
    // One line for each layer, and a file left for the owner (a NOTE) is shown too.
    const both = st.renderStatus(facts({ user_lines: [user], user_issues: 1, admin_lines: ['NOTE    ' + ADMIN_LEFT + '1 file(s) left for you: /a'] })).filter((l) => /Codex|Kiro/.test(l));
    assert.deepEqual(both.map((l) => l.slice(0, 19)), ['  leftovers        ', '  leftovers        ']);
    assert.ok(both[1].endsWith('left for you: /a'));
    assert.ok(!st.renderStatus(facts()).some((l) => /leftovers|Codex|Kiro/.test(l)));
    assert.ok(row(st.renderSummary(f, ENV), 'protections').includes('Codex and Kiro leftovers'));
  });
});

// #680, freshness: the latest published release beside the installed one, read with `gh api` (REST, which a
// Claude Code cloud VM serves); never a guess when it cannot be read, and the fix named for where it runs.
describe('the latest release: read with gh api, compared with the installed one, the fix per place', { skip: !POSIX && 'the stand-in gh is a POSIX sh script' }, () => {
  const g = stubGh('latest');
  /** @param {Record<string, string>} stub @param {number} [timeout] */
  const read = (stub, timeout) => lr.read({ gh: g.gh, timeout, env: { PATH: '/usr/bin:/bin', STUB_LOG: g.log, STUB_LATEST: '', ...stub } });
  test('one REST call, the tag name only', () => {
    assert.deepEqual(read({ STUB_LATEST: 'v12.3.4' }), ['v12.3.4', '']);
    assert.deepEqual(fs.readFileSync(g.log, 'utf8').split('\n').filter(Boolean), ['api repos/tedeuxx/phw/releases/latest --jq .tag_name']);
  });
  test('anything but a plain vX.Y.Z, or any gh failure, is not read, with the reason and never the error text', () => {
    for (const [stub, reason] of /** @type {Array<[Record<string, string>, string]>} */ ([
      [{ STUB_LATEST: 'v12.3.4-rc.1' }, 'gh output not understood'],
      [{ STUB_LATEST: '' }, 'gh output not understood'],
      [{ STUB_CODE: '4', STUB_ERR: 'please run gh auth login' }, 'gh not authenticated'],
      [{ STUB_CODE: '1', STUB_ERR: 'error connecting to api.github.com' }, 'offline, GitHub unreachable'],
      [{ STUB_CODE: '1', STUB_ERR: 'secret-ish detail' }, 'gh exited 1']])) {
      assert.deepEqual(read(stub), [null, reason]);
    }
    assert.deepEqual(read({ STUB_SLEEP: '5' }, 0.5), [null, 'gh timed out after 0.5s']);
    assert.deepEqual(lr.read({ env: { PATH: path.join(g.dir, 'nothing') } }), [null, 'gh not found']);
  });
  test('the verdict: current, behind, absent, not a release, not read', () => {
    const latest = /** @type {lr.Result} */ (['v11.1.0', '']);
    assert.deepEqual(lr.verdict('v11.1.0', latest), { state: 'current', text: 'v11.1.0 (current)' });
    assert.deepEqual(lr.verdict('v11.2.0', latest), { state: 'current', text: 'v11.1.0 (current)' });
    assert.deepEqual(lr.verdict('v11.0.9', latest), { state: 'behind', text: 'v11.1.0, BEHIND (installed v11.0.9)' });
    assert.deepEqual(lr.verdict('v10.9.9', latest).state, 'behind');
    assert.deepEqual(lr.verdict('v11.1.0', ['v12.0.0', '']).state, 'behind');
    assert.deepEqual(lr.verdict('none', latest), { state: 'absent', text: 'v11.1.0, NOT INSTALLED' });
    assert.equal(lr.verdict('unreleased, after v11.0.0', latest).state, 'not a release');
    assert.equal(lr.verdict('mixed', latest).state, 'not a release');
    assert.deepEqual(lr.verdict('v11.0.0', [null, 'gh exited 1']), { state: 'not read', text: 'not read (gh exited 1)' });
  });
  test('the fix: the setup script in the cloud, the update command or the install line locally, nothing when current', () => {
    const script = "npx -y 'github:tedeuxx/phw#semver:>=11.1.0' install --yes";
    const runbook = 'https://github.com/tedeuxx/phw/blob/main/docs/runbooks/cloud-environment.md';
    const behind = lr.fixText('behind', 'v11.1.0', { remote: true, cmd: 'phw' });
    assert.ok(behind.startsWith('cloud: in the environment setup script, set the install line to `' + script + '`'), behind);
    assert.ok(behind.includes('keep the lines before it that put Node.js 26 and phw on PATH (' + runbook + ')'), behind);
    // With no phw there may be no script at all (#711): the whole runbook block, not the install line alone.
    const absent = lr.fixText('absent', 'v11.1.0', { remote: true, cmd: 'phw' });
    assert.ok(absent.startsWith('cloud: set the environment setup script to the block in ' + runbook + ', with its install line `' + script + '`'), absent);
    for (const cloud of [behind, absent]) assert.ok(cloud.includes('clears the cached setup'), cloud);
    assert.equal(lr.fixText('behind', 'v11.1.0', { remote: false, cmd: './phw' }), 'run `./phw update`');
    assert.equal(lr.fixText('absent', 'v11.1.0', { remote: false, cmd: 'phw' }), 'run `' + script + '`');
    for (const state of ['current', 'not a release', 'not read']) assert.equal(lr.fixText(state, 'v11.1.0', { remote: true, cmd: 'phw' }), '');
  });
  test('both views show it; the summary keeps its ten lines', () => {
    const latest = { text: 'v11.1.0, BEHIND (installed v11.0.0)', fix: 'cloud: set the environment setup script to `x`' };
    const full = st.renderStatus(facts({ latest }));
    const i = full.indexOf('  latest release   ' + latest.text);
    assert.ok(i > 0);
    assert.equal(full[i + 1], '                   fix: ' + latest.fix);
    const summary = st.renderSummary(facts({ latest }), ENV);
    assert.ok(summary.length <= 10);
    assert.ok(summary.some((l) => l.startsWith('  workstation      ') && l.includes(' · latest: ' + latest.text + '; fix: ' + latest.fix + ' · source: ')));
    assert.ok(!st.renderStatus(facts({})).some((l) => l.includes('latest release')));
  });
});
