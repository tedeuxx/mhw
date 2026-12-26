// phw install-user (#503, S25 of #470) against throwaway HOMEs, never the real one: the cases of the deleted
// global/install.test.sh, one test per section, in its order and with its section numbers. Every run passes a
// throwaway --managed-root (carried from #502, 3a), so no case reads the admin layer under /Library or /etc.
// POSIX only: the throwaway trees are POSIX. Since #606 (ADR-0055) Windows runs this installer under WSL or
// Git Bash, which CI does not test. The parity with install.sh is install-user-golden.test.js.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { which } from '../helpers/home.js';
import { patternCmd } from '../../src/commands/install-user.js';
import { adminDropin } from '../../src/lib/readers/admin.js';
import { NO_THIRD_PARTY, THIRD_PARTY_HEADING } from '../../src/lib/third-party.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const PHW = path.join(ROOT, 'bin', 'phw.js');
const NAME = 'personal-multi-harness-workstation-configuration';
const MARKER = 'managed-by: ' + NAME;
const POSIX = process.platform !== 'win32';
const skip = !POSIX && 'POSIX only: the throwaway trees of this suite are POSIX; Windows is not tested by CI';
const BASE = POSIX ? fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 's25-install-'))) : '';
after(() => {
  if (BASE) fs.rmSync(BASE, { recursive: true, force: true });
});

// Sections 1-16 run with a copy of the repository overlay minus model-defaults.json, which would overwrite
// the settings they seed; section 17 runs the real overlay and asserts the model defaults (ADR-0035).
const MODELS_OFF = path.join(BASE, 'overlay-without-model-defaults');
if (POSIX) {
  fs.cpSync(path.join(ROOT, 'overlay'), MODELS_OFF, { recursive: true });
  fs.rmSync(path.join(MODELS_OFF, 'model-defaults.json'), { force: true });
}
const REPO_OVERLAY = path.join(ROOT, 'overlay');
const NODE = which('node') || process.execPath;

/** A fresh directory under BASE. @param {string} name */
function dir(name) {
  const d = path.join(BASE, name);
  fs.mkdirSync(d, { recursive: true });
  return d;
}

/** The data directory under a HOME. @param {string} h */
const data = (h) => h + '/.local/share/' + NAME;

/**
 * One run of the installer, as install.test.sh ran `sh install.sh`: HOME and the shell fixed, the overlay
 * without model defaults unless the arguments name one, XDG_DATA_HOME and ZDOTDIR unset unless
 * given, and always a throwaway admin root.
 * @param {string} home @param {string[]} [args] @param {Record<string, string | undefined>} [extra]
 * @returns {{ code: number | null, out: string, stdout: string, stderr: string }}
 */
function inst(home, args = [], extra = {}) {
  /** @type {Record<string, string>} */
  const env = { PATH: process.env.PATH || '', HOME: home, SHELL: '/bin/zsh', LANG: 'C', TMPDIR: dir('tmp'), WORKSTATION_OVERLAY: MODELS_OFF };
  for (const [k, v] of Object.entries(extra)) {
    if (v === undefined) delete env[k];
    else env[k] = v;
  }
  const all = args.some((a) => a.startsWith('--managed-root=')) ? args : [...args, '--managed-root=' + path.join(BASE, 'no-admin')];
  const p = spawnSync(process.execPath, [PHW, 'install-user', ...all], { env, encoding: 'utf8', timeout: 120000 });
  return { code: p.status, out: p.stdout + p.stderr, stdout: p.stdout, stderr: p.stderr };
}

/** The file's text, or null. @param {string} f */
function read(f) {
  try {
    return fs.readFileSync(f, 'utf8');
  } catch {
    return null;
  }
}
/** @param {string} f */
const json = (f) => JSON.parse(/** @type {string} */ (read(f)));
/** @param {string} f */
const exists = (f) => {
  try {
    fs.lstatSync(f);
    return true;
  } catch {
    return false;
  }
};
/** @param {string} f */
const mode = (f) => (fs.statSync(f).mode & 0o777).toString(8);
/** Every regular file under d. @param {string} d @returns {string[]} */
function files(d) {
  if (!exists(d)) return [];
  return fs.readdirSync(d, { recursive: true, withFileTypes: true }).filter((e) => e.isFile())
    .map((e) => path.join(e.parentPath, e.name));
}
/** @param {string} text @param {string} line */
const hasLine = (text, line) => text.split('\n').includes(line);

/** The managed targets of a HOME. @param {string} h */
const targets = (h) => [h + '/.claude/CLAUDE.md', h + '/.claude/settings.json', data(h) + '/clipboard.conf'];
/** @param {string} h */
const fingerprint = (h) => targets(h).map((f) => read(f) ?? 'absent ' + f);

/** Entries of the removed HITL picker guard in a settings file (must stay 0). @param {string} f */
const ours = (f) => (json(f).hooks?.PreToolUse ?? []).flatMap((/** @type {any} */ g) => g.hooks ?? [])
  .filter((/** @type {any} */ x) => String(x.command).includes(NAME + '/hitl-escalation-guard.sh')).length;
/**
 * Prompt-hook entries of ours (UserPromptSubmit) in a settings file: the fixed-pattern check's (the prompt hook
 * since #600), `phw hook prompt`'s (removed by #600) and the Python core's (removed by #488).
 * @param {string} f
 */
const pours = (f) => (json(f).hooks?.UserPromptSubmit ?? []).flatMap((/** @type {any} */ g) => g.hooks ?? [])
  .filter((/** @type {any} */ x) => String(x.command).includes('/pattern-check.js" prompt --harness ') || String(x.command).includes('/bin/mhw.js" hook prompt --harness ')
    || String(x.command).includes(NAME + '/clipboard_guard.py')).length;
/** How many times a rule is in permissions.deny. @param {string} f @param {string} r */
const hasRule = (f, r) => (json(f).permissions?.deny ?? []).filter((/** @type {string} */ x) => x === r).length;
/**
 * The prompt hook command install renders: the fixed-pattern check's prompt half since #600, its script beside
 * the settings file. @param {string} conf
 */
const hookCmd = (conf) => patternCmd('prompt', NODE, path.dirname(conf) + '/pattern-check/src/hooks/pattern-check.js', conf);

// What the source holds: the whole deny list, and the two rules only a machine without the admin layer gets.
const SOURCE = JSON.parse(fs.readFileSync(path.join(ROOT, 'global', 'permissions.json'), 'utf8'));
/** @type {string[]} */
const FLOOR = Object.values(SOURCE.deny).flat();
/** @type {string[]} */
const USER_RULES = [...FLOOR, ...SOURCE.denyWithoutAdminLayer];
const FLOOR_RULES = FLOOR.length;
const SYNTHETIC_KEY = 'AKI' + 'AQQQQRRRRSSSSTTTT';

/** Run a hook command as a harness would: through sh -c, the payload on stdin. @param {string} home @param {string} cmd @param {string} prompt @param {Record<string, string>} [extra] */
function runPaste(home, cmd, prompt, extra = {}) {
  const input = prompt === null ? '' : JSON.stringify({ hook_event_name: 'UserPromptSubmit', prompt });
  return spawnSync('/bin/sh', ['-c', cmd], { input, encoding: 'utf8', env: { PATH: process.env.PATH || '', HOME: home, ...extra } });
}

const H = POSIX ? dir('home-fresh') : '';
let freshOut = '';

test('1. dry-run writes nothing', { skip }, () => {
  const h = dir('home-dry');
  const r = inst(h, ['--dry-run']);
  assert.equal(r.code, 0, r.out);
  assert.deepEqual(files(h), [], 'dry-run wrote a file');
  assert.match(r.stdout, /^WOULD WRITE/m);
  assert.match(r.stdout, /^WOULD MERGE/m);
  assert.match(r.stdout, /^\+.*pattern-check\.js\\?" prompt --harness claude/m);
  assert.doesNotMatch(r.stdout, /hook prompt --harness/);
  assert.match(r.stdout, /^\+ *"Bash\(git push \*--force\*\)"/m);
});

test('2. fresh install', { skip }, () => {
  const r = inst(H);
  freshOut = r.stdout;
  assert.equal(r.code, 0, r.out);
  for (const f of targets(H)) assert.ok(fs.statSync(f).isFile(), 'missing: ' + f);
  const claude = /** @type {string} */ (read(H + '/.claude/CLAUDE.md'));
  assert.match(claude, /^## Escalating to the owner/m);
  assert.match(claude, /^## Owner overlay/m);
  // The HITL picker guard is removed (Issue #60): no script, limits or hook entry.
  const s = H + '/.claude/settings.json';
  assert.ok(!exists(data(H) + '/hitl-escalation-guard.sh') && !exists(data(H) + '/hitl.conf'));
  assert.equal(ours(s), 0);
  // PreToolUse holds one group since #588: the fixed-pattern check on the Bash tool, and nothing else.
  const pre = json(s).hooks?.PreToolUse ?? [];
  assert.equal(pre.length, 1);
  assert.equal(pre[0].matcher, 'Bash');
  assert.ok(pre[0].hooks.length === 1 && pre[0].hooks[0].command.includes('/pattern-check/src/hooks/pattern-check.js" pre-tool --harness claude'));
  assert.ok(!/** @type {string} */ (read(s)).includes('AskUserQuestion'));
  const briefs = [H + '/.claude/CLAUDE.md'];
  for (const b of briefs) {
    const t = /** @type {string} */ (read(b));
    // The interaction standards (Issue #60), and no session-type intake.
    assert.ok(t.includes('one extreme, the opposite extreme, and the middle ground'), b);
    assert.ok(t.includes('one question per message; a question stem is at most 280 characters; the reasoning goes in a linked artifact'), b);
    assert.ok(t.includes('talk to the owner in Brazilian Portuguese in everything made for the owner to read: chat, reports, artifacts and pickers. Only text for an outside audience is in English'), b);
    assert.ok(!t.includes('session-policy.json') && !t.includes('Melhoria de harness'), b);
    // The ten commandments (Issue #77) open every brief, before the mission.
    const first = t.split('\n').find((l) => l.startsWith('## '));
    assert.equal(first, '## Ten commandments for working with an agent harness every day', b);
    const titles = ['1. **Native first, thin on top, one source for all.**', '2. **Talk plainly with your agents.**',
      '3. **No build without an agreed document.**', '4. **The issue tracker is the bus; where a session runs does not matter.**',
      '5. **The orchestrator talks, the agents work, each with least privilege for its purpose and full',
      '6. **Defend the perimeter, teach the behaviour, clean without asking.**', "7. **Probe, don't pretend.**",
      '8. **Track agent harness consumption per Issue.**', '9. **Less is more, and design the context for attention.**',
      '10. **Use conflict between agents to reach consensus.**'];
    assert.equal(titles.filter((x) => t.split('\n').some((l) => l.startsWith(x))).length, 10, b);
    assert.ok(!t.includes('Talk like executives'), b);
    // ADR-0015's first lock, quoted word for word.
    const lockBrief = section(t, /^### Ethical lock on the owner/).filter((l) => l.startsWith('> ')).map((l) => l.slice(2)).join(' ').replace(/ +/g, ' ').trim();
    assert.equal(lockBrief, LOCK_ADR, b);
    assert.ok(/none does yet, and until a project.s does, this half is written/.test(t), b);
    assert.ok(/^policy only and does not change that project.s merge route/m.test(t), b);
    assert.ok(!t.includes("which each project's CI/CD carries"), b);
  }
  assert.equal(inst(H, ['--check']).code, 0);
  // The restart guard and /breaking-glass are removed (ADR-0028).
  const both = /** @type {string} */ (read(s));
  assert.ok(!both.includes('restart_guard') && !both.includes('breaking_glass'));
  assert.ok(!exists(data(H) + '/restart_guard.py') && !exists(data(H) + '/breaking_glass.py') && !exists(H + '/.claude/commands/breaking-glass.md'));
  // No restart-guard event; PreToolUse is the fixed-pattern check's (#588).
  assert.deepEqual(Object.keys(json(s).hooks).sort(), ['PreToolUse', 'UserPromptSubmit']);
});

/** The lines of a markdown section, from the heading matching re to the next ## or ### heading. @param {string} t @param {RegExp} re */
function section(t, re) {
  const lines = t.split('\n');
  const i = lines.findIndex((l) => re.test(l));
  if (i < 0) return [];
  const j = lines.findIndex((l, k) => k > i && /^###? /.test(l));
  return lines.slice(i + 1, j < 0 ? undefined : j);
}
const LOCK_ADR = (() => {
  if (!POSIX) return '';
  const t = /** @type {string} */ (read(path.join(ROOT, 'docs', 'adr', '0015-master-of-first-principles-ethical-locks-on-own-aims.md')));
  const lines = t.split('\n');
  const i = lines.findIndex((l) => l.startsWith('### Amendment'));
  const j = lines.findIndex((l, k) => k > i && l.startsWith('The first concrete lock protects'));
  const flat = lines.slice(i + 1, j < 0 ? undefined : j).join(' ').replace(/ +/g, ' ');
  const m = /(Local and recoverable work is autonomous by default\..*before material advancement\.)/.exec(flat);
  return m ? m[1] : '';
})();

test('2. the requirements document section 1c carries the brief\'s ten commandments word for word', { skip }, () => {
  /** @param {string} t @param {RegExp} re */
  const ten = (t, re) => section(t, re).filter((l) => /^ *[0-9]|^ {3}/.test(l)).join('\n');
  const brief = ten(/** @type {string} */ (read(path.join(ROOT, 'global', 'AGENTS.md'))), /^## Ten commandments/);
  const prd = ten(/** @type {string} */ (read(path.join(ROOT, 'docs', 'mhw-product-requirements-document-project.md'))), /^## 1c\. Ten commandments/);
  assert.ok(brief.length > 0);
  assert.equal(brief, prd);
});

test('2a. an earlier release\'s restart guard and breaking glass are removed cleanly, only by an install', { skip }, () => {
  const hl = dir('home-legacy');
  fs.mkdirSync(hl + '/.claude/commands', { recursive: true });
  inst(hl);
  fs.mkdirSync(data(hl) + '/restart-state', { recursive: true });
  const legacy = '/usr/bin/python3 -I -B "' + data(hl) + '/restart_guard.py" --harness claude-code';
  const s = json(hl + '/.claude/settings.json');
  s.hooks.SessionStart = [{ hooks: [{ type: 'command', command: legacy, timeout: 10 }] }];
  s.hooks.PreToolUse = [...(s.hooks.PreToolUse ?? []), { hooks: [{ type: 'command', command: legacy, timeout: 10 }] },
    { hooks: [{ type: 'command', command: '/foreign/pre.sh' }] },
    { matcher: 'AskUserQuestion', hooks: [{ type: 'command', command: '"' + data(hl) + '/hitl-escalation-guard.sh"', timeout: 5 }] }];
  fs.writeFileSync(hl + '/.claude/settings.json', JSON.stringify(s, null, 2) + '\n');
  for (const f of ['restart_guard.py', 'breaking_glass.py', 'hitl-escalation-guard.sh', 'hitl.conf']) {
    fs.writeFileSync(data(hl) + '/' + f, '#!/usr/bin/env python3\n# ' + MARKER + '; source: x\n');
  }
  fs.writeFileSync(hl + '/.claude/commands/breaking-glass.md', '---\n---\n<!-- ' + MARKER + '; source: x -->\n');
  fs.writeFileSync(data(hl) + '/restart-state/claude-code-0123.json', '{}');
  const ck = inst(hl, ['--check']);
  assert.equal(ck.code, 1, ck.out);
  assert.equal(ck.out.split('\n').filter((l) => l.startsWith('STALE')).length, 7, ck.out);
  assert.match(ck.out, /^DRIFT .*settings\.json/m);
  assert.match(ck.out, /^STALE .*hitl-escalation-guard\.sh/m);
  assert.match(ck.out, /^STALE .*hitl\.conf/m);
  assert.match(ck.out, /^STALE .*settings\.json: the removed HITL picker guard/m);
  assert.ok(exists(data(hl) + '/hitl-escalation-guard.sh') && exists(data(hl) + '/restart_guard.py'), 'check changed something');
  assert.equal(ours(hl + '/.claude/settings.json'), 1);
  assert.equal(inst(hl).code, 0);
  const both = /** @type {string} */ (read(hl + '/.claude/settings.json'));
  assert.ok(!both.includes('restart_guard') && !both.includes('breaking_glass'));
  for (const f of ['restart_guard.py', 'breaking_glass.py', 'restart-state', 'hitl-escalation-guard.sh', 'hitl.conf']) assert.ok(!exists(data(hl) + '/' + f), f);
  assert.ok(!exists(hl + '/.claude/commands/breaking-glass.md'));
  const after_ = json(hl + '/.claude/settings.json');
  assert.equal((after_.hooks.SessionStart ?? []).length, 0);
  assert.equal(after_.hooks.PreToolUse.flatMap((/** @type {any} */ g) => g.hooks).filter((/** @type {any} */ x) => x.command === '/foreign/pre.sh').length, 1);
  assert.equal(pours(hl + '/.claude/settings.json'), 1);
  assert.equal(ours(hl + '/.claude/settings.json'), 0);
  assert.ok(!both.includes('AskUserQuestion'));
  assert.equal(inst(hl, ['--check']).code, 0);
  fs.writeFileSync(hl + '/.claude/commands/breaking-glass.md', 'mine\n');
  const r = inst(hl);
  assert.equal(read(hl + '/.claude/commands/breaking-glass.md'), 'mine\n');
  assert.match(r.out, /^NOTE .*breaking-glass\.md/m);
});

test('2b. the deny floor, rendered for Claude Code', { skip }, () => {
  const s = H + '/.claude/settings.json';
  const doc = json(s);
  assert.ok(FLOOR_RULES > 0);
  assert.deepEqual(doc.permissions.deny, USER_RULES, 'without the admin layer, the whole list and its two additions');
  assert.ok(!('defaultMode' in doc.permissions), 'the starting mode is the admin layer\'s');
  // The subcommands the owner left open stay open.
  for (const c of ['terraform fmt -recursive', 'terraform validate', 'terraform plan', 'terraform version']) {
    assert.equal(ccDeny(s, c), '', c);
  }
});

/**
 * Claude Code's matcher, as install.test.sh modelled it (read from the 2.1.319 bundle): a rule ending in
 * ":*" is a word prefix; any other rule holding "*" is anchored at both ends with "*" read as ".*"; a rule
 * with no "*" is exact. The first rule that denies the command, or ''.
 * @param {string} f @param {string} c
 */
function ccDeny(f, c) {
  for (const r of json(f).permissions?.deny ?? []) {
    if (!r.startsWith('Bash(')) continue;
    const b = r.slice(5, -1);
    if (b.endsWith(':*')) {
      const p = b.slice(0, -2);
      if (c === p || c.startsWith(p + ' ')) return r;
    } else if (b.includes('*')) {
      const re = new RegExp('^' + b.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replaceAll('*', '.*') + '$');
      if (re.test(c)) return r;
    } else if (c === b) return r;
  }
  return '';
}

test('2b\'\'. Issue #466: the trunk push through git -C <checkout> is refused, whatever the checkout', { skip }, () => {
  const s = H + '/.claude/settings.json';
  const miss = [];
  const over = [];
  for (const p of ['/somewhere/checkout', 'relative/dir']) {
    for (const d of [p, p + '/']) {
      for (const f of ['origin main', 'origin main:main', 'origin main:refs/heads/main', 'origin main --force', 'origin HEAD:main', 'origin HEAD:refs/heads/main',
        'origin refs/heads/main', 'origin +main', 'origin :main', 'origin --delete main', '-u origin main', '-u origin HEAD:main', '--set-upstream origin main',
        '--set-upstream origin HEAD:main', '--all']) {
        if (!ccDeny(s, 'git -C ' + d + ' push ' + f)) miss.push('git -C ' + d + ' push ' + f);
      }
      for (const f of ['push -u origin loop/466-x', 'push origin loop/466-x', 'push origin HEAD:loop/466-x', 'status', 'fetch origin main']) {
        const hit = ccDeny(s, 'git -C ' + d + ' ' + f);
        if (hit) over.push('git -C ' + d + ' ' + f + ' <- ' + hit);
      }
    }
  }
  assert.deepEqual(miss, []);
  assert.deepEqual(over, []);
});

test('2c. the paste filter: its settings, one UserPromptSubmit entry, no LaunchAgent', { skip }, () => {
  assert.ok(!exists(data(H) + '/clipboard_guard.py'), 'the Python core was installed');
  const cc = data(H) + '/clipboard.conf';
  const conf = /** @type {string} */ (read(cc));
  assert.ok(hasLine(conf, 'block_categories=employer-client-term,credential,email,payment-card,cpf,cnpj,phone,health,colleague-name'));
  assert.match(conf, /^notice_blocked=Filtro de colagem/m);
  assert.ok(!exists(data(H) + '/local-overlay'), 'the installer created the local overlay');
  const s = H + '/.claude/settings.json';
  assert.equal(pours(s), 1);
  const want = hookCmd(cc);
  assert.equal(json(s).hooks.UserPromptSubmit.flatMap((/** @type {any} */ g) => g.hooks).filter((/** @type {any} */ x) => x.command === want && x.timeout === 30).length, 1);
  // The registered command, run as the harness runs it: a hit blocks, a clean prompt prints nothing.
  const cmd = json(s).hooks.UserPromptSubmit[0].hooks[0].command;
  const out = runPaste(H, cmd, 'deploy with ' + SYNTHETIC_KEY + ' please').stdout;
  const blocked = JSON.parse(out);
  assert.equal(blocked.decision, 'block');
  assert.equal(blocked.hookSpecificOutput.suppressOriginalPrompt, true);
  assert.ok(!out.includes(SYNTHETIC_KEY) && out.includes('REDACTED:credential'));
  assert.equal(runPaste(H, cmd, 'refactor the parser').stdout, '');
  assert.ok(!exists(H + '/Library/LaunchAgents'), 'a LaunchAgent was written');
});

test('2c\'. #590: the paste wrapper is removed; a fresh install writes no snippet and no shell start-up block', { skip }, () => {
  assert.ok(!exists(data(H) + '/paste_wrapper.py'));
  assert.ok(!exists(data(H) + '/paste-filter.sh'));
  assert.ok(!exists(data(H) + '/shell-rc-created.list'));
  for (const rc of ['.zshrc', '.bashrc', '.bash_profile', '.bash_login', '.profile', '.zprofile', '.zshenv']) assert.ok(!exists(H + '/' + rc), rc);
  assert.ok(!freshOut.includes('paste-wrapper') && !freshOut.includes('automatic paste cleaning'), freshOut);
  // `phw paste-wrapper` is an unknown subcommand: exit 2, nothing run.
  const p = spawnSync(process.execPath, [PHW, 'paste-wrapper', 'check'], { encoding: 'utf8', env: { ...process.env, PHW_NODE: process.execPath } });
  assert.equal(p.status, 2, p.stdout + p.stderr);
  assert.equal(p.stdout, '');
  assert.match(p.stderr, /^phw: unknown argument for paste-wrapper: check\n$/);
  const bare = spawnSync(process.execPath, [PHW, 'paste-wrapper'], { encoding: 'utf8', env: { ...process.env, PHW_NODE: process.execPath } });
  assert.equal(bare.status, 2);
  assert.match(bare.stderr, /^phw: unknown subcommand paste-wrapper /);
  // A PHW_NODE that is not an executable file is refused, exit 2: no prompt hook written.
  const nb = dir('node-pin');
  fs.writeFileSync(nb + '/not-node', 'not a program\n');
  const hx = dir('home-node-refused');
  const r = inst(hx, ['--overlay=none'], { PHW_NODE: nb + '/not-node' });
  assert.equal(r.code, 2, r.out);
  assert.ok(r.out.includes('REFUSE  paste filter: PHW_NODE (' + nb + '/not-node) is not an executable file; the hook is not registered'));
  assert.ok(!r.out.includes('paste wrapper cannot run'), r.out);
  assert.ok(!exists(hx + '/.claude/settings.json') || pours(hx + '/.claude/settings.json') === 0);
});

const RC_BEGIN = '# >>> ' + NAME + ': paste wrapper (ADR-0011); managed block, phw uninstall removes it';
const RC_END = '# <<< ' + NAME + ': paste wrapper';
/** The block an earlier install wrote for a HOME, with its final newline. @param {string} home */
const blockOf = (home) => RC_BEGIN + '\n[ -r "' + data(home) + '/paste-filter.sh" ] && . "' + data(home) + '/paste-filter.sh"\n' + RC_END + '\n';
/** An earlier install's managed snippet (its marker in the first line). @param {string} home */
function oldSnippet(home) {
  fs.mkdirSync(data(home), { recursive: true });
  fs.writeFileSync(data(home) + '/paste-filter.sh', '# ' + MARKER + '; source: global/install.sh (paste wrapper, ADR-0011); release: v10.1.0; commit: x; do not edit\n'
    + 'claude() { "/n" "/m/bin/phw.js" paste-wrapper run --config "/c" -- claude "$@"; }\n');
}

test('2c\'\'. #590: an install over an earlier one removes the old block with a backup, and the snippet; check and dry-run name them', { skip }, () => {
  const h3 = dir('home-old-wrapper');
  const owner = 'export SYNTHETIC_OWNER_SETTING=1\n# owner line two\n';
  const before = owner + blockOf(h3);
  fs.writeFileSync(h3 + '/.zshrc', before);
  fs.writeFileSync(h3 + '/.bash_profile', 'export P=1\n' + blockOf(h3));
  oldSnippet(h3);
  // --check: each leftover is STALE (drift), and nothing changes.
  const c = inst(h3, ['--check']);
  assert.equal(c.code, 1, c.out);
  assert.ok(c.out.includes('STALE   ' + h3 + "/.zshrc: the retired paste wrapper's start-up block (#590: a pasted credential is caught by the hook on submit) is still there; install removes it"), c.out);
  assert.ok(c.out.includes('STALE   ' + h3 + '/.bash_profile: '), c.out);
  assert.ok(c.out.includes('STALE   ' + data(h3) + "/paste-filter.sh: the paste wrapper's shell snippet, removed (#590"), c.out);
  // --dry-run: says what install would do, writes nothing.
  const d = inst(h3, ['--dry-run']);
  assert.equal(d.code, 0, d.out);
  assert.ok(d.out.includes('WOULD CHANGE ' + h3 + '/.zshrc: paste-wrapper start-up block present -> absent (backup ' + h3 + '/.zshrc.pmhwc-backup)'), d.out);
  assert.ok(d.out.includes('WOULD REMOVE ' + data(h3) + '/paste-filter.sh'), d.out);
  assert.equal(read(h3 + '/.zshrc'), before);
  assert.ok(exists(data(h3) + '/paste-filter.sh'));
  // install: the block leaves both files, each keeps a 0600 backup of what it held, the snippet goes.
  const r = inst(h3);
  assert.equal(r.code, 0, r.out);
  assert.equal(read(h3 + '/.zshrc'), owner);
  assert.equal(read(h3 + '/.zshrc.pmhwc-backup'), before);
  assert.equal(mode(h3 + '/.zshrc.pmhwc-backup'), '600');
  assert.equal(read(h3 + '/.bash_profile'), 'export P=1\n');
  assert.ok(!exists(data(h3) + '/paste-filter.sh'));
  assert.ok(r.out.includes('CHANGED ' + h3 + '/.zshrc: paste-wrapper start-up block present -> absent ('), r.out);
  assert.ok(r.out.includes('REMOVED ' + data(h3) + "/paste-filter.sh (the paste wrapper's shell snippet, removed (#590"), r.out);
  assert.equal(inst(h3, ['--check']).code, 0);
  // A second install changes nothing and keeps the backup it wrote.
  const again = inst(h3);
  assert.equal(again.code, 0);
  assert.ok(!again.out.includes('.zshrc'), again.out);
  assert.equal(read(h3 + '/.zshrc.pmhwc-backup'), before);
});

test('2c\'\'\'. #590: an existing start-up file backup is never overwritten; the removal backup takes the next free name', { skip }, () => {
  const h4 = dir('home-old-backup');
  fs.writeFileSync(h4 + '/.zshrc.pmhwc-backup', 'the backup an earlier install kept\n');
  fs.writeFileSync(h4 + '/.zshrc', 'export A=1\n' + blockOf(h4));
  const r = inst(h4);
  assert.equal(r.code, 0, r.out);
  assert.equal(read(h4 + '/.zshrc.pmhwc-backup'), 'the backup an earlier install kept\n');
  assert.equal(read(h4 + '/.zshrc.pmhwc-backup.1'), 'export A=1\n' + blockOf(h4));
  assert.equal(mode(h4 + '/.zshrc.pmhwc-backup.1'), '600');
  assert.equal(read(h4 + '/.zshrc'), 'export A=1\n');
  assert.ok(r.out.includes('previous file kept as ' + h4 + '/.zshrc.pmhwc-backup.1'), r.out);
  // A file an earlier install created holding only the block is removed; the explicit --shell-rc file too.
  const h5 = dir('home-old-created');
  fs.mkdirSync(data(h5), { recursive: true });
  fs.writeFileSync(data(h5) + '/shell-rc-created.list', h5 + '/.zshrc\n');
  fs.writeFileSync(h5 + '/.zshrc', blockOf(h5));
  fs.writeFileSync(h5 + '/custom-rc', 'c\n' + blockOf(h5));
  const u = inst(h5, ['--shell-rc=' + h5 + '/custom-rc']);
  assert.equal(u.code, 0, u.out);
  assert.ok(!exists(h5 + '/.zshrc'));
  assert.ok(!exists(data(h5) + '/shell-rc-created.list'));
  assert.equal(read(h5 + '/custom-rc'), 'c\n');
});

/** A string as a literal regular expression. @param {string} s */
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

test('2d. a managed watcher plist left by an earlier version is removed on install; launchctl never runs', { skip }, () => {
  const h2 = dir('home-oldplist');
  const pl = h2 + '/Library/LaunchAgents/local.' + NAME + '.clipboard-guard.plist';
  fs.mkdirSync(path.dirname(pl), { recursive: true });
  fs.writeFileSync(pl, '<?xml version="1.0" encoding="UTF-8"?>\n<!-- ' + MARKER + '; source: global/install.sh (clipboard guard, ADR-0011); version: 0.7.2 -->\n<plist version="1.0"><dict/></plist>\n');
  const fakebin = dir('fakebin-launchctl');
  const calls = BASE + '/launchctl.calls';
  fs.writeFileSync(fakebin + '/launchctl', '#!/bin/sh\necho launchctl >> "' + calls + '"\n', { mode: 0o755 });
  const PATHX = fakebin + ':' + (process.env.PATH || '');
  let r = inst(h2, ['--check'], { PATH: PATHX });
  assert.equal(r.code, 1);
  assert.match(r.stdout, /^STALE .*clipboard-guard\.plist/m);
  assert.ok(exists(pl));
  r = inst(h2, ['--dry-run'], { PATH: PATHX });
  assert.equal(r.code, 0);
  assert.match(r.stdout, /^WOULD REMOVE .*clipboard-guard\.plist/m);
  assert.ok(exists(pl));
  r = inst(h2, [], { PATH: PATHX });
  assert.equal(r.code, 0);
  assert.ok(!exists(pl));
  assert.ok(r.stdout.includes('launchctl bootout gui/$(id -u)/local.' + NAME + '.clipboard-guard'));
  assert.ok(!exists(calls), 'the installer ran launchctl');
  assert.equal(inst(h2, ['--check']).code, 0);
  fs.writeFileSync(pl, 'my own agent\n');
  r = inst(h2);
  assert.equal(r.code, 0);
  assert.equal(read(pl), 'my own agent\n');
  assert.ok(r.stdout.includes('NOT managed by this project; left alone'));
});

test('3. idempotent re-run', { skip }, () => {
  const before = fingerprint(H);
  assert.equal(inst(H).code, 0);
  assert.deepEqual(fingerprint(H), before);
});

test('4. drift detection, then repair', { skip }, () => {
  fs.appendFileSync(H + '/.claude/CLAUDE.md', 'local edit\n');
  assert.equal(inst(H, ['--check']).code, 1);
  assert.equal(inst(H).code, 0);
  assert.equal(inst(H, ['--check']).code, 0);
  const s = H + '/.claude/settings.json';
  /** @param {(d: any) => void} edit */
  const editS = (edit) => {
    const d = json(s);
    edit(d);
    fs.writeFileSync(s, JSON.stringify(d, null, 2) + '\n');
  };
  editS((d) => { d.hooks.PreToolUse = [...(d.hooks.PreToolUse ?? []), { matcher: 'AskUserQuestion', hooks: [{ type: 'command', command: '"' + data(H) + '/hitl-escalation-guard.sh"' }] }]; });
  let r = inst(H, ['--check']);
  assert.equal(r.code, 1);
  assert.match(r.stdout, /^STALE .*settings\.json: the removed HITL picker guard/m);
  assert.equal(inst(H).code, 0);
  assert.equal(ours(s), 0);
  editS((d) => { d.permissions.deny = d.permissions.deny.filter((/** @type {string} */ x) => x !== 'Bash(rm -rf*)'); });
  r = inst(H, ['--check']);
  assert.equal(r.code, 1);
  assert.ok(r.out.includes('1 deny-floor rule(s) missing'));
  assert.equal(inst(H).code, 0);
  assert.equal(hasRule(s, 'Bash(rm -rf*)'), 1);
  fs.appendFileSync(data(H) + '/clipboard.conf', 'block_categories=email\n');
  assert.equal(inst(H, ['--check']).code, 1);
  inst(H);
  editS((d) => { delete d.hooks.UserPromptSubmit; });
  assert.equal(inst(H, ['--check']).code, 1);
  assert.equal(inst(H).code, 0);
  assert.equal(pours(s), 1);
});

test('5. refuse an unmanaged file', { skip }, () => {
  const h = dir('home-unmanaged');
  fs.mkdirSync(h + '/.claude');
  fs.writeFileSync(h + '/.claude/CLAUDE.md', 'my own hand-written brief\n');
  assert.equal(inst(h).code, 3);
  assert.equal(read(h + '/.claude/CLAUDE.md'), 'my own hand-written brief\n');
  assert.equal(inst(h, ['--check']).code, 3);
  // A file is managed only with the marker in its first five lines: on line six it is refused.
  fs.writeFileSync(h + '/.claude/CLAUDE.md', 'a\nb\nc\nd\ne\n<!-- ' + MARKER + ' -->\n');
  const r = inst(h);
  assert.equal(r.code, 3);
  assert.ok(r.out.includes('REFUSE  ' + h + '/.claude/CLAUDE.md: exists and is NOT managed by this project'));
  fs.writeFileSync(h + '/.claude/CLAUDE.md', 'a\nb\nc\nd\n<!-- ' + MARKER + ' -->\n');
  const r5 = inst(h);
  assert.ok(!r5.out.includes('REFUSE  ' + h + '/.claude/CLAUDE.md'), r5.out);
  assert.match(r5.stdout, new RegExp('^WROTE   ' + esc(h) + '/\\.claude/CLAUDE\\.md', 'm'));
});

test('6. merge into an existing settings file keeps everything else', { skip }, () => {
  const h = dir('home-settings');
  fs.mkdirSync(h + '/.claude');
  const s = h + '/.claude/settings.json';
  fs.writeFileSync(s, '{\n    "model" : "some-model",\n    "enabledPlugins" : { "a@b" : true },\n'
    + '    "permissions" : { "allow" : [ "Bash(ls:*)" ], "ask" : [ "Edit(\\/x)" ], "deny" : [ "Bash(my-own-rule:*)", "Bash(rm -rf:*)" ] },\n'
    + '    "hooks" : {\n        "PreToolUse" : [ { "hooks" : [ { "type" : "command", "command" : "\\/opt\\/status" } ] } ],\n'
    + '        "Stop" : [ { "hooks" : [ { "type" : "command", "command" : "\\/opt\\/status" } ] } ]\n    }\n}\n', { mode: 0o600 });
  const orig = json(s);
  let r = inst(h, ['--dry-run']);
  assert.equal(r.code, 0);
  assert.deepEqual(json(s), orig);
  assert.ok(r.out.includes('re-serialized'));
  assert.equal(inst(h).code, 0);
  const d = json(s);
  d.hooks.PreToolUse = d.hooks.PreToolUse.filter((/** @type {any} */ g) => g.hooks.every((/** @type {any} */ x) => !String(x.command).includes(NAME + '/')));
  delete d.hooks.UserPromptSubmit;
  delete d.hooks.SessionStart;
  for (const k of [NAME, NAME + '-owned-deny', NAME + '-owned-allow']) delete d[k];
  delete d.permissions.defaultMode;
  assert.deepEqual(d.deniedMcpServers, [{ serverName: 'claude-in-chrome' }]);
  delete d.deniedMcpServers;
  d.permissions.deny = d.permissions.deny.slice(0, 2);
  d.permissions.allow = d.permissions.allow.slice(0, 1);
  assert.deepEqual(d, orig, 'pre-existing content changed');
  const full = json(s);
  assert.deepEqual(full.permissions.deny, ['Bash(my-own-rule:*)', 'Bash(rm -rf:*)', ...USER_RULES], 'his rules stay, first and as he wrote them');
  assert.equal(hasRule(s, 'Bash(my-own-rule:*)'), 1);
  assert.deepEqual(json(s + '.pmhwc-backup'), orig);
  assert.equal(mode(s), '600');
  const snap = read(s);
  assert.equal(inst(h).code, 0);
  assert.equal(read(s), snap);
  // 7. stale and duplicate entries of the removed picker guard all go; foreign hooks in the same group survive.
  let x = json(s);
  x.hooks.PreToolUse.push({ matcher: 'AskUserQuestion', hooks: [{ type: 'command', command: '/old/path/' + NAME + '/hitl-escalation-guard.sh' }] },
    { matcher: 'AskUserQuestion', hooks: [{ type: 'command', command: '/old2/' + NAME + '/hitl-escalation-guard.sh' }, { type: 'command', command: '/someone/else.sh' }] });
  fs.writeFileSync(s, JSON.stringify(x, null, 2));
  assert.equal(inst(h).code, 0);
  assert.equal(ours(s), 0);
  assert.equal(json(s).hooks.PreToolUse.flatMap((/** @type {any} */ g) => g.hooks).filter((/** @type {any} */ y) => y.command === '/someone/else.sh').length, 1);
  x = json(s);
  x.hooks.UserPromptSubmit.push({ hooks: [{ type: 'command', command: '/usr/bin/python3 /old/' + NAME + '/clipboard_guard.py prompt-hook' }] },
    { hooks: [{ type: 'command', command: '/usr/bin/python3 /old2/' + NAME + '/clipboard_guard.py prompt-hook' }, { type: 'command', command: '/someone/prompt-logger.sh' }] });
  fs.writeFileSync(s, JSON.stringify(x, null, 2));
  assert.equal(inst(h).code, 0);
  assert.equal(pours(s), 1);
  assert.equal(json(s).hooks.UserPromptSubmit.flatMap((/** @type {any} */ g) => g.hooks).filter((/** @type {any} */ y) => y.command === '/someone/prompt-logger.sh').length, 1);
  // 7b. a group that held only a stale entry of ours is removed, not left empty.
  const groups = json(s).hooks.PreToolUse.length;
  x = json(s);
  x.hooks.PreToolUse.push({ matcher: 'AskUserQuestion', hooks: [{ type: 'command', command: '/stale/' + NAME + '/hitl-escalation-guard.sh' }] });
  fs.writeFileSync(s, JSON.stringify(x, null, 2));
  assert.equal(inst(h).code, 0);
  assert.equal(json(s).hooks.PreToolUse.length, groups);
  assert.ok(json(s).hooks.PreToolUse.every((/** @type {any} */ g) => g.hooks.length > 0));
  r = inst(h, ['--check']);
  assert.equal(r.code, 0, r.out);
});

test('8. invalid settings are refused and left untouched', { skip }, () => {
  const h = dir('home-badjson');
  fs.mkdirSync(h + '/.claude');
  fs.writeFileSync(h + '/.claude/settings.json', '{ "model": \n');
  assert.equal(inst(h).code, 3);
  assert.equal(read(h + '/.claude/settings.json'), '{ "model": \n');
});

test('9. --overlay=none renders the generic policy only', { skip }, () => {
  const h = dir('home-generic');
  assert.equal(inst(h, ['--overlay=none']).code, 0);
  assert.doesNotMatch(/** @type {string} */ (read(h + '/.claude/CLAUDE.md')), /^## Owner overlay/m);
  assert.doesNotMatch(/** @type {string} */ (read(data(h) + '/clipboard.conf')), /^notice_blocked=/m);
});

test('9b. a structured profile changed without regeneration is refused before writing any target', { skip }, () => {
  const pd = dir('profile-stale');
  for (const f of ['profile.json', 'AGENTS.md', 'clipboard.conf', 'desktop-instructions.md', 'profile-plan.json']) fs.copyFileSync(path.join(REPO_OVERLAY, f), pd + '/' + f);
  const p = json(pd + '/profile.json');
  p.session_start.priority = 'speed';
  fs.writeFileSync(pd + '/profile.json', JSON.stringify(p, null, 2) + '\n');
  const before = read(pd + '/AGENTS.md');
  const h = dir('home-profile-stale');
  const r = inst(h, ['--overlay=' + pd]);
  assert.equal(r.code, 1, r.out);
  assert.ok(r.out.startsWith('DRIFT: '), r.out);
  assert.match(r.out, /^REFUSE  the compiled files of .* are not current; in that folder, run `node ".*profile\.js" render --source profile\.json --output \.`, then install again$/m);
  assert.deepEqual(files(h), []);
  assert.equal(read(pd + '/AGENTS.md'), before, 'install never writes the overlay (ADR-0018)');
  // The owner regenerates with the compiler's script (`phw profile render` until #596).
  const g = spawnSync(process.execPath, [path.join(ROOT, 'src', 'commands', 'profile.js'), 'render', '--source', 'profile.json', '--output', '.'], { cwd: pd, encoding: 'utf8' });
  assert.equal(g.status, 0, g.stderr);
  assert.equal(inst(h, ['--overlay=' + pd]).code, 0);
  assert.ok(/** @type {string} */ (read(h + '/.claude/CLAUDE.md')).includes('Prioritize lower latency'));
  // The check runs in process since #596: with no node on PATH and no PHW_NODE it still runs.
  const hn = dir('home-profile-no-node');
  const n = inst(hn, ['--dry-run', '--overlay=' + pd], { PATH: '/usr/bin:/bin', PHW_NODE: undefined });
  assert.ok(n.out.startsWith('OK: generated overlay is current\n'), n.out.slice(0, 200));
});

test('9b2. a release that changes the baseline still installs on a profile compiled before it, and says what to render', { skip }, () => {
  // The baseline is embedded in desktop-instructions.md alone, a file that install does not read.
  const pd = dir('profile-older-baseline');
  for (const f of ['profile.json', 'AGENTS.md', 'clipboard.conf', 'desktop-instructions.md', 'profile-plan.json']) fs.copyFileSync(path.join(REPO_OVERLAY, f), pd + '/' + f);
  for (const f of ['principles.md', 'third-party.md']) fs.copyFileSync(path.join(REPO_OVERLAY, f), pd + '/' + f);
  fs.appendFileSync(pd + '/desktop-instructions.md', 'a line of an older baseline\n');
  const h = dir('home-older-baseline');
  const r = inst(h, ['--overlay=' + pd]);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /^NOTE    your profile: .*desktop-instructions\.md is older than this release; in that folder, run /m);
  assert.ok(read(h + '/.claude/CLAUDE.md'));
  // Control: a file that install does read still refuses.
  fs.appendFileSync(pd + '/AGENTS.md', 'an edit by hand\n');
  assert.equal(inst(dir('home-older-baseline-2'), ['--overlay=' + pd]).code, 1);
});

test('9b4. install names a brief with no third-party rules, and only that one', { skip }, () => {
  const pd = dir('profile-third-party');
  const note = (/** @type {string} */ home, /** @type {string[]} */ ...more) => inst(dir(home), ['--overlay=' + pd, ...more]).out.split('\n').filter((l) => l === NO_THIRD_PARTY).length;
  fs.writeFileSync(pd + '/AGENTS.md', '# Mine\n');
  assert.equal(note('home-third-party-none'), 1);
  assert.equal(note('home-third-party-check', '--check'), 1, 'check says it too');
  fs.writeFileSync(pd + '/AGENTS.md', '# Mine\n\n' + THIRD_PARTY_HEADING + '\n\n- Mine.\n');
  assert.equal(note('home-third-party'), 0);
});

test('9b3. without the admin layer, install says that auto-mode.json is not installed; with no such file it says nothing', { skip }, () => {
  const pd = dir('profile-auto-mode');
  assert.doesNotMatch(inst(dir('home-auto-mode-none'), ['--overlay=' + pd]).out, /auto-mode\.json/);
  fs.writeFileSync(pd + '/auto-mode.json', '{"hard_deny": ["Mine: never."]}');
  assert.match(inst(dir('home-auto-mode'), ['--overlay=' + pd]).out, /^NOTE {4}your profile: auto-mode\.json is not installed here: only the system-wide protections carry it$/m);
});

test('9c. no route writes the overlay: install, check, dry run, phw check and the admin stage (#596, ADR-0018)', { skip }, () => {
  // A fresh overlay holding only profile.json: every route reports the missing generated files and writes none.
  const pd = dir('profile-only');
  fs.copyFileSync(path.join(REPO_OVERLAY, 'profile.json'), pd + '/profile.json');
  const only = () => fs.readdirSync(pd).sort();
  for (const args of [[], ['--check'], ['--dry-run']]) {
    const r = inst(dir('home-profile-only'), [...args, '--overlay=' + pd]);
    assert.equal(r.code, 1, args.join(' ') + ': ' + r.out);
    assert.match(r.out, /DRIFT: AGENTS\.md/, args.join(' '));
    assert.deepEqual(only(), ['profile.json'], 'install-user ' + args.join(' '));
  }
  const root = dir('admin-root-profile-only');
  /** @type {Record<string, string>} */
  const env = { PATH: process.env.PATH || '', HOME: dir('home-profile-only-check'), SHELL: '/bin/zsh', LANG: 'C', TMPDIR: dir('tmp'),
    WORKSTATION_MANAGED_ROOT: root };
  const c = spawnSync(process.execPath, [PHW, 'check', '--overlay=' + pd], { env, encoding: 'utf8', timeout: 120000 });
  assert.notEqual(c.status, 0, c.stdout + c.stderr);
  assert.deepEqual(only(), ['profile.json'], 'phw check');
  // The admin layer's stage runs install-user in install mode on a throwaway HOME: it refuses too.
  const a = spawnSync(process.execPath, [PHW, 'install-admin', '--check', '--root=' + root], { env: { ...env, WORKSTATION_OVERLAY: pd }, encoding: 'utf8', timeout: 120000 });
  assert.equal(a.status, 2, a.stdout + a.stderr);
  assert.match(a.stdout + a.stderr, /REFUSE  phw install-user could not render the hook files .*: the compiled files of .* are not current/, 'the stage was reached, and the cause is named');
  assert.deepEqual(only(), ['profile.json'], 'install-admin --check: ' + a.stdout + a.stderr);
});

test('10. a permissions section of the wrong shape is refused and left untouched', { skip }, () => {
  const h = dir('home-badperms');
  fs.mkdirSync(h + '/.claude');
  fs.writeFileSync(h + '/.claude/settings.json', '{ "permissions": { "deny": "Bash(rm -rf:*)" } }\n');
  assert.equal(inst(h).code, 3);
  assert.equal(read(h + '/.claude/settings.json'), '{ "permissions": { "deny": "Bash(rm -rf:*)" } }\n');
});

test('11. an overlay deny-floor.conf is no longer read: install says so, and it neither adds a rule nor stops the run', { skip }, () => {
  const ov = dir('overlay-floor');
  fs.writeFileSync(ov + '/deny-floor.conf', '# owner extra\ncmd make deploy\npath ~/.ssh\n');
  const h = dir('home-overlay');
  const r = inst(h, ['--overlay=' + ov]);
  assert.equal(r.code, 0, r.out);
  assert.ok(r.stdout.includes('NOTE    ' + ov + '/deny-floor.conf is no longer read; put your own rules in permissions.deny of ' + h + '/.claude/settings.json'), r.stdout);
  assert.deepEqual(json(h + '/.claude/settings.json').permissions.deny, USER_RULES);
  assert.doesNotMatch(inst(h, ['--uninstall', '--overlay=' + ov]).stdout, /no longer read/);
});

test('11b. #759: an upgrade takes out the rules phw recorded as its own, and keeps the owner\'s and any it never recorded', { skip }, () => {
  // Settings as an earlier release left them: its rules beside his, and the record naming only its own.
  const was = ['Bash(sudo:*)', 'Edit(~/.aws/credentials)', 'Bash(git push origin main:*)', 'Read(~/.netrc)'];
  const his = ['Bash(my-own-rule:*)', 'Bash(terraform plan:*)'];
  const before = (/** @type {string} */ h) => {
    fs.mkdirSync(h + '/.claude', { recursive: true });
    fs.writeFileSync(h + '/.claude/settings.json', JSON.stringify({ permissions: { allow: ['Bash(git diff:*)'], defaultMode: 'acceptEdits', deny: [...his, ...was, 'Edit(**/.git/config)', 'Bash(gh api *hostname*)'] },
      [NAME]: MARKER + '; release: v11.0.0; commit: abc; do not edit', [NAME + '-owned-deny']: was,
      [NAME + '-owned-allow']: { allow: ['Bash(git diff:*)'], deny: ['Edit(**/.git/config)', 'Bash(gh api *hostname*)'], defaultMode: 'acceptEdits' } }, null, 2) + '\n');
    return h + '/.claude/settings.json';
  };
  // Without the admin layer: his rules, then the whole list, each rule once: "Read(~/.netrc)" was in the old list
  // and "Bash(gh api *hostname*)" beside the old allow list; both are in this one.
  const h = dir('home-upgrade');
  let s = before(h);
  assert.equal(inst(h, ['--check']).code, 1, 'an old layer is drift');
  assert.equal(inst(h).code, 0);
  let perms = json(s).permissions;
  assert.deepEqual([...perms.deny].sort(), [...his, ...USER_RULES].sort());
  assert.ok(!perms.allow.includes('Bash(git diff:*)') && !('defaultMode' in perms), 'the allow and the mode phw recorded leave too');
  assert.equal(inst(h, ['--check']).code, 0);
  assert.equal(inst(h, ['--uninstall']).code, 0);
  assert.deepEqual(json(s).permissions.deny, his, 'uninstall leaves only his');
  // Behind a complete admin layer: only his are left.
  const hm = dir('home-upgrade-managed');
  const root = dir('root-upgrade');
  const drop = (process.platform === 'darwin' ? root + '/Library/Application Support/ClaudeCode' : root + '/etc/claude-code') + '/managed-settings.d/50-' + NAME + '.json';
  fs.mkdirSync(path.dirname(drop), { recursive: true });
  fs.writeFileSync(drop, JSON.stringify({ permissions: { deny: FLOOR, disableBypassPermissionsMode: 'disable' } }));
  s = before(hm);
  assert.equal(inst(hm, ['--managed-root=' + root]).code, 0);
  perms = json(s).permissions;
  assert.deepEqual(perms.deny.filter((/** @type {string} */ x) => !x.startsWith('Edit(//')), his);
  assert.equal(inst(hm, ['--check', '--managed-root=' + root]).code, 0);
  // The admin layer has the whole list and not the bypass switch: the two rules that stand in for it are here, and
  // only them; they leave again once the switch is back.
  for (const off of [undefined, 'enable']) {
    fs.writeFileSync(drop, JSON.stringify({ permissions: { deny: FLOOR, disableBypassPermissionsMode: off } }));
    assert.equal(inst(hm, ['--check', '--managed-root=' + root]).code, 1, 'the missing switch is drift');
    assert.equal(inst(hm, ['--managed-root=' + root]).code, 0);
    assert.deepEqual(json(s).permissions.deny.filter((/** @type {string} */ x) => !x.startsWith('Edit(//')), [...his, ...SOURCE.denyWithoutAdminLayer]);
    fs.writeFileSync(drop, JSON.stringify({ permissions: { deny: FLOOR, disableBypassPermissionsMode: 'disable' } }));
    assert.equal(inst(hm, ['--managed-root=' + root]).code, 0);
    assert.deepEqual(json(s).permissions.deny.filter((/** @type {string} */ x) => !x.startsWith('Edit(//')), his);
  }
  // A layer with no record of its rules (before v4.0.0): nothing says they are phw's, so they stay.
  const ho = dir('home-unrecorded');
  s = before(ho);
  const d = json(s);
  delete d[NAME + '-owned-deny'];
  fs.writeFileSync(s, JSON.stringify(d, null, 2) + '\n');
  assert.equal(inst(ho).code, 0);
  for (const x of was) assert.equal(hasRule(s, x), 1, x);
});

test('12. XDG_DATA_HOME is honoured: the paste filter and its data go there, and the entries point there', { skip }, () => {
  const h = dir('home-xdg');
  const x = dir('xdg-data');
  assert.equal(inst(h, [], { XDG_DATA_HOME: x }).code, 0);
  const xd = x + '/' + NAME;
  assert.ok(exists(xd + '/clipboard.conf') && !exists(data(h)));
  // One prompt entry reads it: the fixed-pattern check's (#588), whose script is there too. The paste filter's
  // `phw hook prompt` entry read it as well until #600 removed that command.
  assert.equal(json(h + '/.claude/settings.json').hooks.UserPromptSubmit.flatMap((/** @type {any} */ g) => g.hooks)
    .filter((/** @type {any} */ y) => String(y.command).includes(xd + '/clipboard.conf')).length, 1);
  assert.ok(exists(xd + '/pattern-check/src/hooks/pattern-check.js'));
  assert.equal(inst(h, ['--check'], { XDG_DATA_HOME: x }).code, 0);
});

test('12b. #488: an install over an earlier release retires the Python core; #589: its term list is moved aside', { skip }, () => {
  const h = dir('home-488');
  fs.mkdirSync(data(h) + '/local-overlay', { recursive: true });
  fs.mkdirSync(h + '/.claude');
  fs.writeFileSync(data(h) + '/clipboard_guard.py', '#!/usr/bin/python3\n# ' + MARKER + '; source: global/clipboard/clipboard_guard.py; release: v1.0.0; commit: x; do not edit, re-run the installer\n');
  fs.writeFileSync(h + '/.claude/settings.json', JSON.stringify({ hooks: { UserPromptSubmit: [{ hooks: [{ type: 'command', command: '/usr/bin/python3 -I -B /x/' + NAME + '/clipboard_guard.py prompt-hook --harness claude' }] }] } }) + '\n');
  fs.writeFileSync(data(h) + '/local-overlay/clipboard-terms', '# header\n' + 'ab'.repeat(32) + '\n');
  const r = inst(h);
  assert.equal(r.code, 0, r.out);
  assert.ok(!exists(data(h) + '/clipboard_guard.py'));
  assert.match(r.out, /^REMOVED .*clipboard_guard\.py \(the Python prompt hook core/m);
  assert.equal(pours(h + '/.claude/settings.json'), 1);
  const want = hookCmd(data(h) + '/clipboard.conf');
  assert.equal(json(h + '/.claude/settings.json').hooks.UserPromptSubmit.flatMap((/** @type {any} */ g) => g.hooks).filter((/** @type {any} */ y) => y.command === want).length, 1);
  assert.doesNotMatch(r.out, /Keychain salt|add-term/);
  assert.match(r.out, /^REMOVED .*local-overlay\/clipboard-terms \(a hashed term list or its salt from an earlier install, no longer read/m);
  assert.ok(!exists(data(h) + '/local-overlay/clipboard-terms'));
  assert.ok(!exists(data(h) + '/local-overlay/clipboard-salt'));
});

test('12c. #589: a term list and salt an earlier install left: check names them, dry-run moves nothing, install and uninstall move them aside with a backup notice', { skip }, () => {
  const h = dir('home-589');
  const lo = data(h) + '/local-overlay';
  const left = ['clipboard-salt', 'clipboard-terms', 'clipboard-terms-health', 'clipboard-terms-colleague', 'clipboard-terms.old-salt'];
  const plant = () => {
    fs.mkdirSync(lo, { recursive: true });
    for (const f of left) fs.writeFileSync(lo + '/' + f, 'cd'.repeat(32) + '\n', { mode: 0o644 });
  };
  // A fresh install writes none of them.
  assert.equal(inst(h).code, 0);
  for (const f of left) assert.ok(!exists(lo + '/' + f), 'install wrote ' + f);
  plant();
  fs.writeFileSync(lo + '/owner-file.txt', '{}\n');
  const check = inst(h, ['--check']);
  assert.equal(check.code, 1, check.out);
  for (const f of left) assert.match(check.out, new RegExp('^STALE {3}' + (lo + '/' + f).replaceAll('.', '\\.') + ': a hashed term list or its salt', 'm'));
  const dry = inst(h, ['--dry-run']);
  assert.match(dry.out, /^WOULD REMOVE .*clipboard-salt \(/m);
  for (const f of left) assert.ok(exists(lo + '/' + f) && !exists(lo + '/' + f + '.pmhwc-backup'), 'dry-run moved ' + f);
  const r = inst(h);
  assert.equal(r.code, 0, r.out);
  for (const f of left) {
    const bak = lo + '/' + f + '.pmhwc-backup';
    assert.ok(r.out.includes('REMOVED ' + lo + '/' + f + ' (a hashed term list or its salt from an earlier install, no longer read (#589; since #733 a listed term lives in PHW_BLOCK_TERMS); backup kept as '
      + bak + ', 0600: delete it when you no longer need it)'), f);
    assert.ok(!exists(lo + '/' + f), f + ' is still there');
    assert.equal(fs.statSync(bak).mode & 0o777, 0o600, f + ': the backup is 0600');
  }
  assert.ok(exists(lo + '/owner-file.txt'), "another file of the local overlay is the owner's and stays");
  // QA A2: a second leftover with the same name never overwrites the first backup, and the notice names the new one.
  fs.writeFileSync(lo + '/clipboard-salt', 'second\n');
  const again = inst(h);
  assert.ok(again.out.includes('backup kept as ' + lo + '/clipboard-salt.pmhwc-backup.1, 0600'), again.out);
  assert.equal(fs.readFileSync(lo + '/clipboard-salt.pmhwc-backup', 'utf8'), 'cd'.repeat(32) + '\n', 'the first backup was overwritten');
  fs.rmSync(lo + '/clipboard-salt.pmhwc-backup.1');
  assert.equal(inst(h, ['--check']).code, 0, 'check is clean once they are moved aside');
  assert.doesNotMatch(inst(h).out, /a hashed term list or its salt/, 'a second install has nothing to move');
  // Uninstall moves them aside too, and the directory goes when nothing else is left in it.
  plant();
  fs.rmSync(lo + '/owner-file.txt');
  for (const f of left) fs.rmSync(lo + '/' + f + '.pmhwc-backup');
  const u = inst(h, ['--uninstall']);
  for (const f of left) {
    assert.match(u.out, new RegExp('^REMOVED ' + (lo + '/' + f).replaceAll('.', '\\.') + ' \\(a hashed term list', 'm'));
    assert.ok(exists(lo + '/' + f + '.pmhwc-backup'), f + ': uninstall kept a backup');
  }
  for (const f of left) fs.rmSync(lo + '/' + f + '.pmhwc-backup');
  plant();
  for (const f of left) fs.rmSync(lo + '/' + f);
  fs.writeFileSync(lo + '/clipboard-salt', 'x\n');
  inst(h);
  assert.ok(!exists(lo + '/clipboard-salt'));
  fs.rmSync(lo + '/clipboard-salt.pmhwc-backup');
  inst(h);
  assert.ok(!exists(lo), 'an empty local overlay directory is removed');
});

test('13. a data path the hook command cannot quote safely: the paste filter is refused, not mis-quoted', { skip }, () => {
  const h = dir('home-quote');
  const x = dir('xdg-q"uote');
  fs.mkdirSync(h + '/.claude');
  fs.writeFileSync(h + '/.claude/settings.json', JSON.stringify({ hooks: { UserPromptSubmit: [{ hooks: [{ type: 'command', command: '/usr/bin/python3 /old/' + NAME + '/clipboard_guard.py prompt-hook' }] }] } }) + '\n');
  const r = inst(h, [], { XDG_DATA_HOME: x });
  assert.equal(r.code, 2, r.out);
  assert.match(r.out, /^REFUSE {2}paste filter/m);
  assert.equal(pours(h + '/.claude/settings.json'), 0);
});

test('14. --hooks=managed: the user layer drops every hook entry of ours', { skip }, () => {
  const h = dir('home-managed');
  fs.mkdirSync(h + '/.claude');
  fs.writeFileSync(h + '/.claude/settings.json', JSON.stringify({ hooks: { PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: '/foreign/guard.sh' }] }] } }) + '\n');
  assert.equal(inst(h).code, 0);
  assert.equal(inst(h, ['--check', '--hooks=managed']).code, 1);
  const r = inst(h, ['--hooks=managed']);
  assert.equal(r.code, 0, r.out);
  const s = h + '/.claude/settings.json';
  assert.equal(ours(s), 0);
  assert.equal(pours(s), 0);
  assert.ok(!/** @type {string} */ (read(s)).includes(NAME + '/restart_guard.py'));
  assert.equal(json(s).hooks.PreToolUse.flatMap((/** @type {any} */ g) => g.hooks).filter((/** @type {any} */ y) => y.command === '/foreign/guard.sh').length, 1);
  assert.ok(json(s).permissions.deny.includes('Bash(sudo *)'));
  assert.ok(exists(h + '/.claude/CLAUDE.md') && exists(data(h) + '/clipboard.conf'));
  assert.equal(inst(h, ['--check', '--hooks=managed']).code, 0);
  assert.equal(inst(h, ['--check']).code, 1);
});

test('14b. #714: with no --hooks=, the mode follows the admin layer under --managed-root; an explicit --hooks= wins', { skip }, () => {
  const h = dir('home-derived');
  // A stamped admin drop-in under one throwaway root (what adminInstalled reads), an unstamped one under a
  // second, and nothing under a third: the host's /etc is never read.
  const stamped = dir('admin-stamped');
  const legacy = dir('admin-legacy');
  const none = dir('admin-none');
  /** @type {Array<[string, object]>} */
  const dropins = [[stamped, { [NAME]: MARKER + '; release: v0.0.0; commit: abc; do not edit' }], [legacy, {}]];
  for (const [root, doc] of dropins) {
    const f = adminDropin({ WORKSTATION_MANAGED_ROOT: root });
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, JSON.stringify(doc) + '\n');
  }
  const at = (/** @type {string} */ root) => '--managed-root=' + root;
  const line = (/** @type {string} */ mode, /** @type {string} */ why) => new RegExp('^HOOKS   ' + mode + ' \\(' + why + '\\)$', 'm');
  const dropin = (/** @type {string} */ root) => esc(adminDropin({ WORKSTATION_MANAGED_ROOT: root }));
  // Admin installed: a plain install writes no hook entry of ours in the user layer.
  let r = inst(h, [at(stamped)]);
  assert.equal(r.code, 0, r.out);
  const s = h + '/.claude/settings.json';
  assert.equal(pours(s), 0);
  assert.doesNotMatch(r.out, /^HOOKS /m); // the line is for check and dry run only
  // ... and a check with no flag reports OK, naming the derived mode and its source.
  r = inst(h, ['--check', at(stamped)]);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, line('managed', 'derived: the admin layer is installed \\(' + dropin(stamped) + '\\)'));
  r = inst(h, ['--dry-run', at(stamped)]);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, line('managed', 'derived: the admin layer is installed \\(' + dropin(stamped) + '\\)'));
  // An explicit --hooks=user wins over the admin layer: the user layer is then missing its hook entries.
  r = inst(h, ['--check', '--hooks=user', at(stamped)]);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, line('user', '--hooks=user'));
  // No admin layer, or an unstamped one: user mode, as before #714, so the same tree drifts.
  for (const root of [none, legacy]) {
    r = inst(h, ['--check', at(root)]);
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, line('user', 'derived: no installed admin layer \\(' + dropin(root) + '\\)'));
  }
  // An explicit --hooks=managed wins with no admin layer.
  r = inst(h, ['--check', '--hooks=managed', at(none)]);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, line('managed', '--hooks=managed'));
  // With no admin layer a plain install writes the user-level hooks, as before.
  r = inst(h, [at(none)]);
  assert.equal(r.code, 0, r.out);
  assert.equal(pours(s), 1);
});

/** The release and commit of a file's stamp (settings: our key). @param {string} f */
function stampIn(f) {
  const text = f.endsWith('/settings.json') ? String(json(f)[NAME] ?? '') : (/** @type {string} */ (read(f)).split('\n').find((l) => l.includes(MARKER)) ?? '');
  const m = /.*; (release: [^;"]*; commit: [^;"]*);/.exec(text);
  return m ? m[1] : '';
}

test('15. the provenance stamp: every rendered file names the release and commit it came from', { skip }, () => {
  const hs = dir('stamp');
  const r = inst(hs);
  assert.equal(r.code, 0, r.out);
  const src = (r.stdout.split('\n').find((l) => l.startsWith('SOURCE  ')) ?? '').slice('SOURCE  '.length);
  const git = which('git');
  const head = git ? spawnSync(git, ['-C', ROOT, 'rev-parse', '--verify', 'HEAD'], { encoding: 'utf8' }).stdout.trim() : 'unknown';
  if (head && spawnSync(/** @type {string} */ (git), ['-C', ROOT, 'rev-parse', '--show-toplevel'], { encoding: 'utf8' }).stdout.trim() === fs.realpathSync(ROOT)) {
    assert.match(src, new RegExp('^release: .*; commit: ' + head + '(-dirty)?$'));
  }
  assert.deepEqual(targets(hs).filter((f) => stampIn(f) !== src), []);
  const c0 = inst(hs, ['--check']);
  assert.equal(c0.code, 0);
  assert.ok(c0.stdout.split('\n').filter((l) => /^OK .*release: /.test(l)).length >= targets(hs).length);
  const other = '0123456789abcdef0123456789abcdef01234567';
  for (const f of [hs + '/.claude/CLAUDE.md', data(hs) + '/clipboard.conf', hs + '/.claude/settings.json']) {
    fs.writeFileSync(f, /** @type {string} */ (read(f)).replace(/; commit: [^;"]*;/, '; commit: ' + other + ';'));
  }
  const c1 = inst(hs, ['--check']);
  assert.equal(c1.code, 1);
  assert.equal(c1.stdout.split('\n').filter((l) => new RegExp('^STAMP .*commit: ' + other).test(l)).length, 3, c1.out);
  assert.doesNotMatch(c1.stdout, /^DRIFT/m);
  assert.equal(inst(hs).code, 0);
  assert.equal(inst(hs, ['--check']).code, 0);
  fs.appendFileSync(data(hs) + '/clipboard.conf', 'x\n');
  const c2 = inst(hs, ['--check']);
  assert.equal(c2.code, 1);
  assert.match(c2.stdout, /^DRIFT .*clipboard\.conf/m);
});

test('15b. which release a stamp names: the tag rule, in a throwaway git repository', { skip: skip || (!which('git') && 'needs git') }, () => {
  const tr = dir('tagrepo');
  for (const d of ['global', 'overlay', 'bin', 'src', '.bumpversion.toml', 'package.json', 'method']) fs.cpSync(path.join(ROOT, d), path.join(tr, d), { recursive: true });
  const git = /** @type {string} */ (which('git'));
  /** @param {string[]} a */
  const g = (...a) => spawnSync(git, ['-C', tr, '-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'commit.gpgsign=false', '-c', 'tag.gpgSign=false', ...a], { encoding: 'utf8' });
  const home = dir('tag-home');
  const stamp = () => {
    const p = spawnSync(process.execPath, [path.join(tr, 'bin', 'phw.js'), 'install-user', '--dry-run', '--overlay=none', '--managed-root=' + path.join(BASE, 'no-admin')],
      { encoding: 'utf8', env: { PATH: process.env.PATH || '', HOME: home, LANG: 'C', TMPDIR: dir('tmp') } });
    return (p.stdout.split('\n').find((l) => l.startsWith('SOURCE  ')) ?? '').slice('SOURCE  '.length);
  };
  g('-c', 'init.defaultBranch=main', 'init', '-q');
  g('add', '-A');
  g('commit', '-qm', 'one');
  const c1 = g('rev-parse', 'HEAD').stdout.trim();
  assert.equal(stamp(), 'release: unreleased, no tag reachable; commit: ' + c1);
  g('tag', 'v9.8.7');
  assert.equal(stamp(), 'release: v9.8.7; commit: ' + c1);
  fs.appendFileSync(tr + '/global/clipboard.conf', '# local edit\n');
  assert.equal(stamp(), 'release: unreleased, after v9.8.7; commit: ' + c1 + '-dirty');
  g('commit', '-qam', 'two');
  const c2 = g('rev-parse', 'HEAD').stdout.trim();
  assert.equal(stamp(), 'release: unreleased, after v9.8.7; commit: ' + c2);
  // A tag that is not purely numeric is never a release (ADR-0002): when it is the nearest, the stamp says
  // no tag is reachable, as install.sh's did (git describe returns it, and it fails the numeric test).
  g('tag', 'v9.9.0-rc1');
  assert.equal(stamp(), 'release: unreleased, no tag reachable; commit: ' + c2);
  // Outside a git checkout, the fields come from .workstation-archive, taken only in exactly its shape.
  const ar = dir('archive-tree');
  for (const d of ['global', 'bin', 'src', '.bumpversion.toml', 'package.json', 'method']) fs.cpSync(path.join(tr, d), path.join(ar, d), { recursive: true });
  const archStamp = () => {
    const p = spawnSync(process.execPath, [path.join(ar, 'bin', 'phw.js'), 'install-user', '--dry-run', '--overlay=none', '--managed-root=' + path.join(BASE, 'no-admin')],
      { encoding: 'utf8', env: { PATH: process.env.PATH || '', HOME: home, LANG: 'C', TMPDIR: dir('tmp') } });
    return (p.stdout.split('\n').find((l) => l.startsWith('SOURCE  ')) ?? '').slice('SOURCE  '.length);
  };
  const sha = 'a'.repeat(40);
  const version = /current_version\s*=\s*"([0-9.]+)"/.exec(/** @type {string} */ (read(ar + '/.bumpversion.toml')))?.[1];
  for (const [describe, want] of [['v1.2.3', 'release: v1.2.3; commit: ' + sha], ['v1.2.3-4-gabc1234', 'release: unreleased, after v1.2.3; commit: ' + sha],
    ['', 'release: unreleased, no tag reachable; commit: ' + sha], ['$Format:%(describe)$', 'release: unknown, not a git checkout (.bumpversion.toml says ' + version + '); commit: unknown']]) {
    fs.writeFileSync(ar + '/.workstation-archive', 'commit: ' + sha + '\ndescribe: ' + describe + '\n');
    assert.equal(archStamp(), want, describe);
  }
  fs.writeFileSync(ar + '/.workstation-archive', 'commit: $Format:%H$\n');
  assert.equal(archStamp(), 'release: unknown, not a git checkout (.bumpversion.toml says ' + version + '); commit: unknown');
});

test('16. --check reports which layer carries the deny floor; the report never changes the exit status', { skip }, () => {
  const hf = dir('floor-layer');
  const mr = dir('floor-root');
  assert.equal(inst(hf, ['--managed-root=' + mr]).code, 0);
  let r = inst(hf, ['--check', '--managed-root=' + mr]);
  assert.equal(r.code, 0);
  assert.match(r.out, new RegExp('^FLOOR {3}Claude Code: user layer ' + FLOOR_RULES + '/' + FLOOR_RULES + ' rules; admin layer 0/' + FLOOR_RULES + ' rules', 'm'));
  assert.match(r.out, /^FLOOR {3}carried by: the user layer only/m);
  // The admin layer by its installer, `phw install-admin` (global/install-managed.sh until #496), under the throwaway root.
  const mgr = [path.join(ROOT, 'bin', 'phw.js'), 'install-admin'];
  const tmp = dir('tmp-mgr');
  const render = spawnSync(process.execPath, [...mgr, '--root=' + mr], { encoding: 'utf8', env: { PATH: process.env.PATH || '', HOME: hf, TMPDIR: tmp, LANG: 'C' } });
  const line = (render.stdout + render.stderr).split('\n').find((l) => l.startsWith('RUN     ')) ?? '';
  const stage = /--apply="([^"]*)"/.exec(line)?.[1];
  const sha = /--sha256=([0-9a-f]*)/.exec(line)?.[1];
  const apply = spawnSync(process.execPath, [...mgr, '--apply=' + stage, '--sha256=' + sha, '--root=' + mr], { encoding: 'utf8', env: { PATH: process.env.PATH || '', TMPDIR: tmp, LANG: 'C' } });
  assert.equal(apply.status, 0, apply.stdout + apply.stderr);
  // #714: with the admin layer installed, a check with no --hooks= reads the user layer in managed mode, so the
  // user-mode hook entries the first install wrote are drift until a flagless install takes them out.
  r = inst(hf, ['--check', '--managed-root=' + mr]);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /^HOOKS {3}managed \(derived: the admin layer is installed /m);
  assert.equal(inst(hf, ['--managed-root=' + mr]).code, 0);
  r = inst(hf, ['--check', '--managed-root=' + mr]);
  assert.equal(r.code, 0, r.out);
  assert.ok(r.out.includes('user layer 0/' + FLOOR_RULES + ' rules; admin layer ' + FLOOR_RULES + '/' + FLOOR_RULES + ' rules'), r.out);
  assert.match(r.out, /^FLOOR {3}carried by: the admin layer/m);
  assert.match(r.out, /^OK {6}.*settings\.json \(hook entries present; the admin layer carries the deny list; /m);
  const drop = process.platform === 'darwin' ? mr + '/Library/Application Support/ClaudeCode/managed-settings.d/50-' + NAME + '.json'
    : mr + '/etc/claude-code/managed-settings.d/50-' + NAME + '.json';
  const dd = json(drop);
  dd.permissions.deny = dd.permissions.deny.filter((/** @type {string} */ x) => x !== 'Bash(sudo *)');
  fs.writeFileSync(drop, JSON.stringify(dd, null, 2));
  r = inst(hf, ['--check', '--managed-root=' + mr]);
  assert.ok(r.out.includes('admin layer ' + (FLOOR_RULES - 1) + '/' + FLOOR_RULES + ' rules'));
  assert.match(r.out, /^FLOOR {3}carried by: NO complete layer; run /m);
  assert.equal(r.code, 1, 'the user layer owes the list again');
  assert.equal(inst(hf, ['--managed-root=' + mr]).code, 0);
  assert.deepEqual(json(hf + '/.claude/settings.json').permissions.deny, USER_RULES);
  r = inst(hf, ['--check', '--managed-root=' + mr]);
  assert.match(r.out, /^FLOOR {3}carried by: the user layer; the admin copy is INCOMPLETE/m);
});

test('17. the session-start model defaults, through the installer with the repository overlay', { skip }, () => {
  const policy = json(path.join(REPO_OVERLAY, 'model-defaults.json'));
  const hm = dir('home-models');
  fs.mkdirSync(hm + '/.claude');
  fs.writeFileSync(hm + '/.claude/settings.json', '{"theme": "dark"}\n');
  const ov = ['--overlay=' + REPO_OVERLAY];
  const first = inst(hm, ov);
  assert.equal(first.code, 0, first.out);
  let s = json(hm + '/.claude/settings.json');
  assert.equal(s.model, policy['claude-code'].model);
  assert.equal(s.effortLevel, policy['claude-code'].effort);
  assert.equal(s.theme, 'dark');
  assert.equal(inst(hm, ['--check', ...ov]).code, 0);
  s.model = 'sonnet';
  fs.writeFileSync(hm + '/.claude/settings.json', JSON.stringify(s, null, 2) + '\n');
  const pinned = policy['claude-code'].model;
  let r = inst(hm, ['--check', ...ov]);
  assert.equal(r.code, 1);
  assert.ok(r.out.includes('DRIFT   ' + hm + '/.claude/settings.json: install would change model "sonnet" -> "' + pinned + '"'));
  assert.doesNotMatch(r.out, /^KEPT/m);
  r = inst(hm, ov);
  assert.equal(r.code, 0);
  assert.equal(json(hm + '/.claude/settings.json').model, pinned);
  assert.ok(r.out.includes('CHANGED ' + hm + '/.claude/settings.json: model "sonnet" -> "' + pinned + '"'));
  assert.ok(!r.out.includes('Delete the key'));
  assert.equal(inst(hm, ['--check', ...ov]).code, 0);
  inst(hm, ['--uninstall']);
  s = json(hm + '/.claude/settings.json');
  assert.deepEqual({ model: s.model, effortLevel: s.effortLevel ?? null, theme: s.theme }, { model: 'sonnet', effortLevel: null, theme: 'dark' });
  const hm2 = dir('home-models-owner');
  fs.mkdirSync(hm2 + '/.claude');
  fs.writeFileSync(hm2 + '/.claude/settings.json', '{"theme": "dark", "model": "sonnet"}\n');
  r = inst(hm2, ov);
  assert.equal(r.code, 0);
  assert.equal(json(hm2 + '/.claude/settings.json').model, pinned);
  inst(hm2, ['--uninstall']);
  s = json(hm2 + '/.claude/settings.json');
  assert.deepEqual({ model: s.model, theme: s.theme }, { model: 'sonnet', theme: 'dark' });
});

test('18. the user-level allow entries the policy retired are removed with a backup, old -> new', { skip }, () => {
  const ha = dir('home-allow-retired');
  fs.mkdirSync(ha + '/.claude');
  const s = ha + '/.claude/settings.json';
  fs.writeFileSync(s, JSON.stringify({ permissions: { allow: ['Bash(ls:*)', 'Bash(find:*)', 'Bash(awk:*)', 'Bash(find *)', 'Bash(find*)', 'Bash(awk *)', 'Bash(awk*)', 'Bash(gawk:*)', 'Bash(findmnt:*)', 'Bash(find)', 'Bash(awk)'] }, theme: 'dark' }) + '\n');
  const seed = read(s);
  const what = 'Bash(awk *) present -> absent; Bash(awk*) present -> absent; Bash(awk:*) present -> absent; Bash(find *) present -> absent; Bash(find*) present -> absent; Bash(find:*) present -> absent';
  const kept = ['Bash(ls:*)', 'Bash(gawk:*)', 'Bash(findmnt:*)', 'Bash(find)', 'Bash(awk)'];
  let r = inst(ha, ['--check']);
  assert.equal(r.code, 1);
  assert.ok(r.out.includes('DRIFT   ' + s + ': install would change permissions.allow ' + what));
  inst(ha, ['--dry-run']);
  assert.equal(read(s), seed);
  r = inst(ha);
  assert.equal(r.code, 0);
  /** @param {string[]} l */
  const pick = (l) => l.filter((x) => /^Bash\((ls|find|awk|gawk)/.test(x));
  assert.deepEqual(pick(json(s).permissions.allow), kept);
  assert.equal(json(s).theme, 'dark');
  assert.equal(json(s + '.pmhwc-allow-backup').permissions.allow.filter((/** @type {string} */ x) => /^Bash\((find|awk)/.test(x)).length, 9);
  assert.ok(r.out.includes('CHANGED ' + s + ': permissions.allow ' + what + ' (retired, ADR-0035 decision 4; previous file kept as ' + s + '.pmhwc-allow-backup)'));
  assert.equal(inst(ha, ['--check']).code, 0);
  r = inst(ha);
  assert.doesNotMatch(r.out, /^CHANGED .*permissions\.allow/m);
  r = inst(ha, ['--uninstall']);
  assert.deepEqual(json(s).permissions.allow, kept);
  assert.ok(r.out.includes('NOTE    ' + s + ': the allow entries the policy retired are in ' + s + '.pmhwc-allow-backup'));
});

test('19. a Codex config.toml phw never wrote is not touched, named or backed up, and no value of it is printed', { skip }, () => {
  const hc = dir('home-mcp-retired');
  fs.mkdirSync(hc + '/.codex');
  const canary = 'canary-' + 'value-' + '7311';
  const mine = 'approval_policy = "on-request"\n\n[mcp_servers.aws-api]\ncommand = "uvx"\n\n[mcp_servers.aws-api.env]\nAWS_PROFILE = "' + canary + '"\n\n[mcp_servers.keep]\ncommand = "keep"\n';
  fs.writeFileSync(hc + '/.codex/config.toml', mine, { mode: 0o600 });
  const r = inst(hc);
  assert.equal(r.code, 0, r.out);
  assert.equal(read(hc + '/.codex/config.toml'), mine);
  assert.deepEqual(fs.readdirSync(hc + '/.codex'), ['config.toml']);
  assert.ok(!r.out.includes('config.toml') && !r.out.includes('aws-api') && !r.out.includes(canary), r.out);
});

test('19b. the policy MCP server: chrome-devtools in ~/.claude.json, old -> new, an 0600 backup, removed on uninstall', { skip }, () => {
  const hp = dir('home-mcp-policy');
  fs.mkdirSync(hp + '/.claude');
  fs.writeFileSync(hp + '/.claude.json', JSON.stringify({ numStartups: 2, mcpServers: { mine: { command: '/bin/echo' } } }) + '\n', { mode: 0o644 });
  const seed = read(hp + '/.claude.json');
  let r = inst(hp);
  assert.equal(r.code, 0);
  assert.ok(r.out.includes('CHANGED ' + hp + '/.claude.json: chrome-devtools absent -> /bin/sh -c '));
  const arg = json(hp + '/.claude.json').mcpServers['chrome-devtools'].args[1];
  assert.ok(arg.includes('--autoConnect') && !arg.includes('--allowedUrlPattern'));
  assert.equal(json(hp + '/.claude.json').mcpServers.mine.command, '/bin/echo');
  assert.equal(read(hp + '/.claude.json.pmhwc-mcp-policy-backup'), seed);
  assert.equal(mode(hp + '/.claude.json.pmhwc-mcp-policy-backup'), '600');
  assert.equal(inst(hp, ['--check']).code, 0);
  r = inst(hp, ['--uninstall']);
  assert.equal(r.code, 0);
  assert.ok(!('chrome-devtools' in json(hp + '/.claude.json').mcpServers));
  assert.equal(json(hp + '/.claude.json').mcpServers.mine.command, '/bin/echo');
  assert.match(r.out, new RegExp('CHANGED ' + esc(hp) + '/\\.claude\\.json: chrome-devtools .* -> absent'));
});

test('19d. Chrome\'s remote-debugging key, through the installer: an on key is reported OK and untouched', { skip }, () => {
  const hc = dir('home-chrome-debugging');
  const hcl = process.platform === 'darwin' ? hc + '/Library/Application Support/Google/Chrome/Local State' : hc + '/.config/google-chrome/Local State';
  fs.mkdirSync(path.dirname(hcl), { recursive: true });
  fs.writeFileSync(hcl, '{"devtools":{"remote_debugging":{"user-enabled":true}},"other":1}');
  let r = inst(hc);
  assert.equal(r.code, 0);
  assert.ok(r.out.includes('OK      ' + hcl + ': devtools.remote_debugging.user-enabled = true (Chrome remote debugging)'));
  assert.equal(read(hcl), '{"devtools":{"remote_debugging":{"user-enabled":true}},"other":1}');
  r = inst(hc, ['--check']);
  assert.equal(r.code, 0);
  assert.ok(r.out.includes('OK      ' + hcl + ': devtools.remote_debugging.user-enabled = true (Chrome remote debugging)'));
});

test('19c. the MCP active set, through the installer', { skip }, () => {
  const ha = dir('home-mcp-active');
  fs.mkdirSync(data(ha) + '/local-overlay', { recursive: true });
  // The owner's own servers: one in the set, one outside it.
  fs.writeFileSync(ha + '/.claude.json', JSON.stringify({ mcpServers: { 'set-a': { command: '/bin/echo' }, 'out-b': { command: '/bin/echo' } } }) + '\n');
  const denied = () => JSON.stringify(json(ha + '/.claude/settings.json').deniedMcpServers ?? []);
  const def = data(ha) + '/local-overlay/mcp-servers.json';
  fs.writeFileSync(def, '{"version": 1, "servers": {"set-a": {"command": "/bin/echo"}}}\n');
  let r = inst(ha);
  assert.equal(r.code, 0);
  assert.ok(r.out.includes('SKIP    MCP active set: not declared'));
  assert.equal(denied(), '[{"serverName":"claude-in-chrome"}]', 'denied with no declared set too (#701)');
  assert.ok(exists(data(ha) + '/mcp-launch.mjs'), 'the launcher comes with every install (#749)');
  fs.writeFileSync(def, '{"version": 1, "servers": {"set-a": {"command": "/bin/echo"}}, "active_set": {}}\n');
  assert.equal(inst(ha, ['--check']).code, 1);
  r = inst(ha);
  assert.equal(r.code, 0);
  assert.ok(r.out.includes('turned off out-b (1)'), r.out);
  assert.ok(denied().includes('out-b') && !denied().includes('set-a'), denied());
  assert.equal(inst(ha, ['--check']).code, 0);
  r = inst(ha, ['--uninstall']);
  assert.equal(r.code, 0);
  assert.equal(denied(), '[]');
  assert.ok(r.out.includes('turned back on out-b, claude-in-chrome (2)'), r.out);
  assert.ok(!exists(data(ha) + '/mcp-launch.mjs'));
});

test('20. install and uninstall leave the owner\'s ~/.zshrc byte for byte; an old block is taken out on uninstall too (#590)', { skip }, () => {
  const hu = dir('home-uninstall-rc');
  fs.writeFileSync(hu + '/.zshrc', 'export MINE=1\nalias ll="ls -l"\n');
  const z = read(hu + '/.zshrc');
  assert.equal(inst(hu).code, 0);
  assert.equal(read(hu + '/.zshrc'), z, 'install adds no block');
  assert.ok(!exists(hu + '/.zshrc.pmhwc-backup'));
  fs.appendFileSync(hu + '/.zshrc', blockOf(hu));
  assert.equal(inst(hu, ['--uninstall']).code, 0);
  assert.equal(read(hu + '/.zshrc'), z);
  assert.equal(read(hu + '/.zshrc.pmhwc-backup'), z + blockOf(hu));
});

test('21. every backup of a harness config the installer writes is owner-only (0600)', { skip }, () => {
  const hb = dir('home-backups');
  fs.mkdirSync(hb + '/.claude');
  fs.writeFileSync(hb + '/.claude/settings.json', '{"model": "owner-model", "permissions": {"allow": ["Bash(find:*)"]}}\n', { mode: 0o644 });
  // An earlier install's paste-wrapper block (#590): its removal keeps a backup too.
  fs.writeFileSync(hb + '/.zshrc', 'export MINE=1\n' + blockOf(hb), { mode: 0o644 });
  assert.equal(inst(hb, ['--overlay=' + REPO_OVERLAY]).code, 0);
  const backups = files(hb).filter((f) => /\.pmhwc-.*backup$/.test(f));
  // settings.json before the merge, the claude-in-chrome entry, the model pin and the allow removal, and the start-up file.
  assert.equal(backups.length, 5, backups.join(' '));
  assert.deepEqual(backups.filter((b) => mode(b) !== '600'), []);
});

test('22. the uninstall backup of ~/.claude/settings.json is owner-only too', { skip }, () => {
  const hu = dir('home-uninstall-backup');
  assert.equal(inst(hu).code, 0);
  fs.chmodSync(hu + '/.claude/settings.json', 0o644);
  fs.rmSync(hu + '/.claude/settings.json.pmhwc-backup', { force: true });
  const r = inst(hu, ['--uninstall']);
  assert.equal(r.code, 0);
  const ub = hu + '/.claude/settings.json.pmhwc-backup';
  assert.equal(mode(ub), '600');
  assert.ok(json(ub)[NAME] !== undefined);
  assert.match(r.out, /^UNMERGED /m);
});

test('23. the README states each #145 behaviour still carried', () => {
  const readme = /** @type {string} */ (read(path.join(ROOT, 'README.md')));
  for (const needle of ['install writes the policy\'s value over any other', 'uninstall restores the value it replaced',
    'install also removes the user-level `Bash(find:*)` and `Bash(awk:*)`']) {
    assert.ok(readme.includes(needle), needle);
  }
  // #590: the start-up block #145 wrote is struck, and the README says plainly what replaced it and where
  // nothing does.
  for (const needle of ['paste wrapper and nothing cleans a paste when you paste it.', '*«Só hook no envio»*',
    'so an existing backup is never overwritten']) {
    assert.ok(readme.includes(needle), needle);
  }
  assert.ok(!readme.includes('`phw uninstall` removes exactly'), 'the #145 block is no longer described as installed');
});

test('mcp_step\'s two refusals: no node is a SKIP, a PHW_NODE that is not executable is refused, never another node', { skip }, async () => {
  const { mcpStep } = await import('../../src/commands/install-user.js');
  const notExec = path.join(dir('mcp-step'), 'not-executable');
  fs.writeFileSync(notExec, '#!/bin/sh\nexit 0\n', { mode: 0o644 });
  for (const [env, want] of [[{ PATH: dir('mcp-step-empty-path') }, 'SKIP    the policy MCP servers and the MCP active set: node (26 or later) is required\n'],
    [{ PATH: dir('mcp-step-empty-path'), PHW_NODE: notExec }, 'REFUSE  the MCP servers: PHW_NODE (' + notExec + ') is not an executable file; nothing written\n']]) {
    let out = '';
    const ctx = /** @type {any} */ ({ env, status: 0, mode: 'check', stamp: 'x', scriptDir: '/nonexistent', io: { out: (/** @type {string} */ s) => { out += s; }, err: () => {} } });
    mcpStep(ctx);
    assert.equal(out, want);
    assert.equal(ctx.status, 2);
  }
});
