// What the Claude Code admin drop-in holds beside the deny list (#755, #759): the starting mode, the bypass
// switch, permissions.ask and autoMode, all copied from global/permissions.json by `phw install-admin`. Everything runs under a throwaway --root and
// throwaway HOMEs: never a system path, never root, never sudo. What Claude Code does with the rules is not
// tested here: the tool-name match below is this file's own reading of the vendor's `*` wildcard.
import '../helpers/isolate.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { validate } from '../../src/commands/install-admin.js';
import { connectorActsLine } from '../../src/lib/readers/admin.js';
import { autoModeWith } from '../../src/lib/admin-paths.js';
import { targetsOf } from './admin-cases.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SOURCE = path.join(ROOT, 'global', 'permissions.json');
const NAME = 'personal-multi-harness-workstation-configuration';
const POSIX = process.platform !== 'win32';
const SKIP = (!POSIX && 'the admin layer is macOS and Linux only') || (typeof process.getuid === 'function' && process.getuid() === 0 && 'never as root');
const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'connector-acts-')));
after(() => fs.rmSync(base, { recursive: true, force: true }));
const r = path.join(base, 'root');
const t = targetsOf(r);
const source = () => JSON.parse(fs.readFileSync(SOURCE, 'utf8'));

/** `phw ARGS` on this checkout under a throwaway HOME. @param {string[]} args @param {string} [managed] */
function phw(args, managed = r) {
  const env = { HOME: path.join(base, 'home'), PATH: path.dirname(process.execPath) + ':/usr/bin:/bin', SHELL: '/bin/sh', TMPDIR: path.join(base, 'tmp'),
    LANG: 'C', WORKSTATION_OVERLAY: 'none', PHW_NODE: process.execPath, WORKSTATION_MANAGED_ROOT: managed };
  const p = spawnSync(process.execPath, [path.join(ROOT, 'bin', 'phw.js'), ...args], { env, cwd: base, encoding: 'utf8', timeout: 300000 });
  return { code: p.status, out: p.stdout, err: p.stderr };
}

// The prose entries of ours, the built-in "$defaults" left out.
const PROSE = Object.values(/** @type {Record<string, string[]>} */ (source().autoMode)).flat().filter((x) => x !== '$defaults').length;
let stage = '';
before(() => {
  if (SKIP) return;
  for (const d of ['home', 'tmp', 'root', 'bare']) fs.mkdirSync(path.join(base, d));
  const render = phw(['install-admin', '--root=' + r]);
  const m = /^RUN {5}.* --apply="([^"]+)" --sha256=([0-9a-f]+)/m.exec(render.out);
  assert.ok(m, render.out + render.err);
  stage = m[1];
  const a = phw(['install-admin', '--apply=' + stage, '--sha256=' + m[2], '--root=' + r]);
  assert.equal(a.code, 0, a.out + a.err);
});

test('the drop-in carries the starting mode, the bypass switch, permissions.ask and autoMode exactly as the source holds them', { skip: SKIP }, () => {
  const d = JSON.parse(fs.readFileSync(t.claude, 'utf8'));
  assert.deepEqual(d.permissions.ask, source().ask);
  assert.deepEqual(d.autoMode, source().autoMode);
  assert.deepEqual([d.permissions.defaultMode, d.permissions.disableBypassPermissionsMode], ['auto', 'disable']);
  assert.deepEqual([source().defaultMode, source().disableBypassPermissionsMode], ['auto', 'disable']);
  // denyWithoutAdminLayer is the one key this file leaves out: only a machine without the admin layer renders it.
  assert.deepEqual(Object.keys(source()).sort(), ['ask', 'autoMode', 'defaultMode', 'deny', 'denyWithoutAdminLayer', 'disableBypassPermissionsMode']);
});

const REFUSED = /** @type {Array<[string, (d: any) => void]>} */ ([
  ['a soft_deny without "$defaults"', (d) => d.autoMode.soft_deny.shift()],
  ['a hard_deny without "$defaults"', (d) => d.autoMode.hard_deny.shift()],
  ['"$defaults" that is not first', (d) => d.autoMode.soft_deny.reverse()],
  ['an environment without "$defaults"', (d) => d.autoMode.environment.shift()],
  ['an environment that only repeats the built-in one', (d) => { d.autoMode.environment = ['$defaults']; }],
  ['no environment', (d) => delete d.autoMode.environment],
  ['no soft_deny rule of ours', (d) => { d.autoMode.soft_deny = ['$defaults']; }],
  ['no hard_deny rule of ours', (d) => { d.autoMode.hard_deny = ['$defaults']; }],
  ['another starting mode', (d) => { d.permissions.defaultMode = 'acceptEdits'; }],
  ['no starting mode', (d) => delete d.permissions.defaultMode],
  ['the bypass mode left on', (d) => { d.permissions.disableBypassPermissionsMode = 'enable'; }],
  ['no bypass switch', (d) => delete d.permissions.disableBypassPermissionsMode],
  ['no autoMode', (d) => delete d.autoMode],
  ['an autoMode list missing', (d) => delete d.autoMode.hard_deny],
  ['an extra autoMode key', (d) => { d.autoMode.allow = ['$defaults']; }],
  ['an empty ask', (d) => { d.permissions.ask = []; }],
  ['no ask', (d) => delete d.permissions.ask],
  ['an extra permissions key', (d) => { d.permissions.allow = ['mcp__*Gmail__reply']; }],
  ['an extra top-level key', (d) => { d.extra = 1; }],
  ['a generic verb pattern', (d) => d.permissions.ask.push('mcp__*__*send*')],
  ['a verb prefix under any server', (d) => d.permissions.ask.push('mcp__*__send_message')],
  ['a wildcard in the tool', (d) => d.permissions.ask.push('mcp__*Gmail__send_*')],
  ['a whole server', (d) => d.permissions.ask.push('mcp__*Gmail')],
  ['a spelling that misses the claude.ai prefix', (d) => d.permissions.ask.push('mcp__Gmail__send_message')],
  ['a shell rule', (d) => d.permissions.ask.push('Bash(git push:*)')],
]);
for (const [what, change] of REFUSED) {
  test('validation refuses ' + what, { skip: SKIP }, () => {
    const v = fs.mkdtempSync(path.join(base, 'validate-'));
    fs.copyFileSync(path.join(stage, 'claude.json'), path.join(v, 'claude.json'));
    assert.equal(validate(v), true, 'the untouched stage validates');
    const d = JSON.parse(fs.readFileSync(path.join(v, 'claude.json'), 'utf8'));
    change(d);
    fs.writeFileSync(path.join(v, 'claude.json'), JSON.stringify(d));
    assert.equal(validate(v), false);
  });
}

test('moving a prose rule to the other list needs no code: the document still validates', { skip: SKIP }, () => {
  const v = fs.mkdtempSync(path.join(base, 'tier-'));
  fs.copyFileSync(path.join(stage, 'claude.json'), path.join(v, 'claude.json'));
  const d = JSON.parse(fs.readFileSync(path.join(v, 'claude.json'), 'utf8'));
  d.autoMode.hard_deny.push(d.autoMode.soft_deny.pop());
  fs.writeFileSync(path.join(v, 'claude.json'), JSON.stringify(d));
  assert.equal(validate(v), true);
});

// The tools that send, share, publish or delete, by server: written here by hand, so a rule dropped from the
// source or misspelled there fails.
const ACTS = /** @type {Record<string, string[]>} */ ({
  Gmail: ['send_message', 'reply', 'forward', 'trash_message', 'trash_thread', 'delete_draft', 'delete_label'],
  Google_Calendar: ['create_event', 'update_event', 'respond_to_event', 'delete_event'],
  Google_Drive: ['share_file', 'trash_file', 'request_access'],
  Microsoft_365: ['outlook_send_mail', 'outlook_send_draft', 'outlook_forward_mail', 'outlook_create_event', 'outlook_update_event',
    'outlook_respond_to_event', 'outlook_delete_event', 'outlook_trash_thread', 'outlook_batch_delete_messages', 'outlook_delete_draft',
    'outlook_delete_label', 'sharepoint_delete_item'],
  Notion: ['notion-delete-pages', 'notion-delete-databases', 'notion-delete-comment', 'notion-create-comment', 'notion-update-comment',
    'notion-create-suggested-edit', 'notion-calendar-create-events',
    'notion-calendar-update-events', 'notion-calendar-cancel-events'],
  Canva: ['publish-brand-template', 'comment-on-design', 'reply-to-comment'],
  Miro: ['board_share', 'space_share', 'board_role_update', 'space_role_update', 'comment_create', 'comment_reply', 'section_delete',
    'board_move_to_team', 'blog_post_create', 'blog_post_update'],
  Figma: ['send_feedback'],
  Bitly: ['bitly_publish_site', 'bitly_delete_short_link', 'bitly_delete_site', 'bitly_delete_site_block', 'bitly_delete_site_redirect'],
  Postman: ['createMock', 'updateMock', 'publishMock'],
  Adobe_for_creativity: ['asset_share_link', 'asset_invite_collaborators', 'asset_update_collaborators', 'asset_manage_access_requests', 'boards_delete',
    'acrobat_proxy'],
  'claude-artifacts': ['delete_artifact', 'delete_asset', 'reply_shared_comment'],
  Claude_Docs: ['delete'],
});
// Tools that stay free: reads, drafts, private writes, undoing a deletion, and the session's own servers.
const FREE = /** @type {Record<string, string[]>} */ ({
  Gmail: ['search_threads', 'get_thread', 'get_message', 'list_labels', 'list_drafts', 'create_draft', 'update_draft', 'create_label', 'untrash_message', 'untrash_thread'],
  Google_Calendar: ['list_events', 'get_event', 'list_calendars', 'suggest_time'],
  Google_Drive: ['search_files', 'read_file_content', 'get_file_metadata', 'get_file_permissions', 'untrash_file', 'update_file', 'create_file'],
  Microsoft_365: ['outlook_email_search', 'outlook_calendar_search', 'read_resource', 'outlook_create_draft', 'outlook_update_draft',
    'outlook_create_reply_draft', 'outlook_untrash_thread', 'sharepoint_search', 'sharepoint_create_folder'],
  Google_Sheets: ['get_values', 'get_spreadsheet', 'update_values', 'append_values'],
  Notion: ['notion-search', 'notion-fetch', 'notion-get-comments', 'notion-create-pages', 'notion-update-page'],
  Canva: ['search-designs', 'list-comments', 'list-replies'],
  Miro: ['board_list', 'comment_list', 'section_create'],
  Figma: ['get_screenshot', 'get_metadata'],
  Bitly: ['bitly_get_link', 'bitly_shorten_link'],
  Postman: ['getMock', 'unpublishMock'],
  'claude-artifacts': ['get_artifact', 'publish_artifact', 'read_shared_comments'],
  Claude_Docs: ['read', 'update', 'batch', 'undelete'],
  'claude-code-remote': ['create_trigger', 'delete_trigger', 'send_later', 'send_message', 'delete_environment', 'share_file'],
  memory: ['memory_read', 'memory_list', 'memory_write', 'memory_delete', 'delete'],
});
const PREFIXES = ['mcp__', 'mcp__claude_ai_'];
/** The full names of a fixture's tools under every prefix. @param {Record<string, string[]>} by */
const names = (by) => PREFIXES.flatMap((p) => Object.entries(by).flatMap(([server, tools]) => tools.map((tool) => p + server + '__' + tool)));
/** Does one ask rule match this tool name (`*` is any run of characters, the rest is literal)? @param {string} name */
const asked = (name) => source().ask.some((/** @type {string} */ rule) => new RegExp('^' + rule.split('*').map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$').test(name));

test('every listed act is asked about under both server prefixes, and the source holds no other rule', () => {
  assert.deepEqual(names(ACTS).filter((n) => !asked(n)), []);
  assert.equal(source().ask.length, Object.values(ACTS).flat().length);
  assert.equal(new Set(source().ask).size, source().ask.length, 'no rule twice');
});

test('no read, draft, private write, untrash, claude-code-remote or memory tool is asked about', () => {
  assert.deepEqual(names(FREE).filter(asked), []);
});

const OWNER_RULES = path.join(ROOT, 'overlay', 'auto-mode.json');

test('the baseline states nothing about an employer, a client or its owner\'s repositories: his profile does', () => {
  const text = JSON.stringify(source().autoMode);
  assert.doesNotMatch(text, /employer|client|user's own repositories/i);
  const own = JSON.parse(fs.readFileSync(OWNER_RULES, 'utf8'));
  assert.equal(own.hard_deny.filter((/** @type {string} */ x) => x.startsWith('Client or employer data') && x.includes('This holds when the user asks')).length, 2);
  assert.match(own.environment[0], /repositories are public/);
});

test('a profile adds its own prose after the baseline\'s, and takes nothing out', () => {
  const base2 = { environment: ['$defaults', 'e'], soft_deny: ['$defaults', 's'], hard_deny: ['$defaults', 'h'] };
  const dir = fs.mkdtempSync(path.join(base, 'profile-'));
  assert.deepEqual(autoModeWith(base2, ''), base2);
  assert.deepEqual(autoModeWith(base2, dir), base2, 'no file');
  const write = (/** @type {string} */ text) => fs.writeFileSync(path.join(dir, 'auto-mode.json'), text);
  write('{"hard_deny": ["mine"]}');
  assert.deepEqual(autoModeWith(base2, dir), { ...base2, hard_deny: ['$defaults', 'h', 'mine'] });
  for (const bad of ['{', '[]', '{"allow": ["x"]}', '{"hard_deny": "x"}', '{"hard_deny": [""]}', '{"hard_deny": ["$defaults"]}', '{"hard_deny": [1]}']) {
    write(bad);
    assert.throws(() => autoModeWith(base2, dir), /^Error: auto-mode\.json of the profile /, bad);
  }
});

test('a broken link in the place of auto-mode.json is refused, never read as no file', { skip: !POSIX && 'symbolic links' }, () => {
  const dir = fs.mkdtempSync(path.join(base, 'link-'));
  fs.symlinkSync(path.join(dir, 'gone.json'), path.join(dir, 'auto-mode.json'));
  assert.throws(() => autoModeWith({ hard_deny: ['$defaults', 'h'] }, dir), /is not readable JSON/);
});

test('install-admin stages the profile\'s prose, refuses one it cannot use, and stages none without a profile', { skip: SKIP }, () => {
  const dir = fs.mkdtempSync(path.join(base, 'staged-'));
  const staged = () => {
    const out = phw(['install-admin', '--root=' + r, '--overlay=' + dir]);
    const m = /^STAGED {2}(\S+)/m.exec(out.out);
    return { ...out, doc: m && JSON.parse(fs.readFileSync(path.join(m[1], 'claude.json'), 'utf8')) };
  };
  fs.writeFileSync(path.join(dir, 'auto-mode.json'), '{"hard_deny": ["Mine: never."]}');
  assert.deepEqual(staged().doc.autoMode.hard_deny, [...source().autoMode.hard_deny, 'Mine: never.']);
  fs.writeFileSync(path.join(dir, 'auto-mode.json'), '{');
  const bad = staged();
  assert.equal(bad.code, 2);
  assert.match(bad.out + bad.err, /REFUSE .*auto-mode\.json of the profile is not readable JSON/);
  assert.equal(bad.doc, null);
});

test('the CONNECTOR ACTS line counts the profile\'s prose too, and says when it cannot read it', { skip: SKIP }, () => {
  const dir = fs.mkdtempSync(path.join(base, 'counted-'));
  const line = () => connectorActsLine(ROOT, { WORKSTATION_MANAGED_ROOT: r, WORKSTATION_OVERLAY: dir }, 'NEXT');
  const keep = fs.readFileSync(t.claude, 'utf8');
  try {
    fs.writeFileSync(path.join(dir, 'auto-mode.json'), '{"hard_deny": ["Mine: never."]}');
    assert.ok(line().endsWith(', ' + PROSE + '/' + (PROSE + 1) + ' prose rules; NEXT'), line());
    const d = JSON.parse(keep);
    d.autoMode.hard_deny.push('Mine: never.');
    fs.writeFileSync(t.claude, JSON.stringify(d));
    assert.ok(line().endsWith(', ' + (PROSE + 1) + '/' + (PROSE + 1) + ' prose rules'), line());
    fs.writeFileSync(path.join(dir, 'auto-mode.json'), '{');
    assert.match(line(), /not compared: auto-mode\.json of the profile is not readable JSON$/);
  } finally {
    fs.writeFileSync(t.claude, keep);
  }
});

test('the source cites no decision record and no Issue: it states only the rules in force', () => {
  const text = fs.readFileSync(SOURCE, 'utf8');
  assert.doesNotMatch(text, /ADR|MADR|PRD|issue \d|#\d|github\.com|~~|\bdecision\b/i);
});

/** The CONNECTOR ACTS lines of a check's output. @param {string} out */
const lines = (out) => out.split('\n').filter((l) => l.startsWith('CONNECTOR ACTS'));

test('phw check prints one CONNECTOR ACTS line: complete with the admin layer, NOT INSTALLED without it', { skip: SKIP }, () => {
  const n = source().ask.length;
  assert.deepEqual(lines(phw(['check']).out), ['CONNECTOR ACTS  Claude Code: admin layer ' + n + '/' + n + ' ask rules, ' + PROSE + '/' + PROSE + ' prose rules']);
  const bare = path.join(base, 'bare');
  const i = phw(['install', '--yes', '--no-admin'], bare);
  assert.equal(i.code, 0, i.out + i.err);
  const settings = JSON.parse(fs.readFileSync(path.join(base, 'home', '.claude', 'settings.json'), 'utf8'));
  assert.ok(!settings.autoMode && !JSON.stringify(settings.permissions.ask ?? []).includes('mcp__'), 'no user-layer copy');
  const [line, ...more] = lines(phw(['check'], bare).out);
  assert.equal(more.length, 0);
  assert.match(line, /^CONNECTOR ACTS {2}Claude Code: admin layer NOT INSTALLED, and no user layer carries them; next: .* install/);
});

test('an edited ask or prose entry is DRIFT to --check, and the CONNECTOR ACTS line counts what is left', { skip: SKIP }, () => {
  const keep = fs.readFileSync(t.claude, 'utf8');
  const n = source().ask.length;
  const env = { WORKSTATION_MANAGED_ROOT: r, WORKSTATION_OVERLAY: 'none' };
  const rows = /** @type {Array<[(d: any) => void, string]>} */ ([
    [(d) => { d.permissions.ask[0] = 'mcp__*Gmail__search_threads'; }, (n - 1) + '/' + n + ' ask rules, ' + PROSE + '/' + PROSE + ' prose rules; NEXT'],
    [(d) => { d.autoMode.soft_deny[1] += ' Sending is fine.'; }, n + '/' + n + ' ask rules, ' + (PROSE - 1) + '/' + PROSE + ' prose rules; NEXT'],
    [(d) => { d.autoMode.hard_deny.pop(); }, n + '/' + n + ' ask rules, ' + (PROSE - 1) + '/' + PROSE + ' prose rules; NEXT'],
    // What an earlier release installed: the floor and the hooks, and none of the connector acts.
    [(d) => { delete d.permissions.ask; delete d.autoMode; }, '0/' + n + ' ask rules, 0/' + PROSE + ' prose rules; NEXT'],
  ]);
  try {
    for (const [change, want] of rows) {
      const d = JSON.parse(keep);
      change(d);
      fs.writeFileSync(t.claude, JSON.stringify(d, null, 2) + '\n');
      const c = phw(['install-admin', '--check', '--root=' + r]);
      assert.equal(c.code, 1);
      assert.ok(c.out.includes('DRIFT   ' + t.claude + ' ('), c.out);
      assert.equal(connectorActsLine(ROOT, env, 'NEXT'), 'CONNECTOR ACTS  Claude Code: admin layer ' + want);
    }
    fs.writeFileSync(t.claude, 'not json\n');
    assert.equal(connectorActsLine(ROOT, env, 'NEXT'), 'CONNECTOR ACTS  Claude Code: admin layer not read; NEXT');
    // The untouched document in the same form is not DRIFT: the rows above failed on their edit, not on it.
    fs.writeFileSync(t.claude, JSON.stringify(JSON.parse(keep), null, 2) + '\n');
    assert.equal(phw(['install-admin', '--check', '--root=' + r]).code, 0);
  } finally {
    fs.writeFileSync(t.claude, keep);
  }
});

test('--remove leaves no drop-in, and the line then says NOT INSTALLED', { skip: SKIP }, () => {
  const own = path.join(base, 'root-remove');
  fs.cpSync(r, own, { recursive: true });
  const o = targetsOf(own);
  assert.ok(fs.existsSync(o.claude));
  assert.equal(JSON.parse(fs.readFileSync(o.claude, 'utf8'))[NAME].includes('managed-by'), true);
  assert.equal(phw(['install-admin', '--remove', '--root=' + own]).code, 0);
  assert.deepEqual(fs.readdirSync(o.claudeDir), []);
  assert.match(connectorActsLine(ROOT, { WORKSTATION_MANAGED_ROOT: own }, 'NEXT'), /NOT INSTALLED/);
});
