// The firewall inside a real container (#621, ADR-0069). It runs only when MHW_CONTAINER_TEST names a runtime
// (podman or docker) whose session image is built (`node src/session/launcher.js --smoke --runtime=NAME`), and
// skips otherwise: the default suite starts no container. Every host file is a throwaway one under the system
// temporary directory, never the owner's, and the login volumes are this run's own, removed at the end.
//   1. read-only: inside the container, a write to every mounted layer fails, and the host file is unchanged;
//   2. the copy at start: an agent can change the copy in its login volume (the cost ADR-0069 states), and the
//      next start puts the host policy back, even over a copy left read-only;
//   2b. the start clears what an agent added: an extra rules file, a hooks.json, an agent and a skill planted in
//      the login volumes are gone at the next start, while a login file and the history survive;
//   3. the Codex deny-floor canary: the codex binary in the image evaluates the copied floor and forbids a
//      denied prefix, and leaves an allowed command alone. It evaluates the rules offline; it is not a session.
// Every container command runs with stdin closed and a timeout, so nothing waits on a terminal.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { firewall, mountArgs, stageDir, stageManaged, unstage, startCommand, IMAGE, POLICY_IN, OUTBOUND_IN } from '../../src/session/launcher.js';
import { adapterFor } from '../../src/session/runtime.js';

const RUNTIME = process.env.MHW_CONTAINER_TEST || '';
const SKIP = !RUNTIME ? 'set MHW_CONTAINER_TEST=podman or docker to run it against a built session image' : false;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DROPIN = '50-personal-multi-harness-workstation-configuration.json';
const cleanups = /** @type {Array<() => void>} */ ([]);
after(() => cleanups.reverse().forEach((c) => c()));

/** The runtime, with stdin closed and a timeout. @param {string[]} args */
function rt(args) {
  const r = spawnSync(RUNTIME, args, { stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8', timeout: 180000 });
  return { code: r.status ?? 1, out: String(r.stdout || ''), err: String(r.stderr || '') + (r.error ? String(r.error) : '') };
}

/** The deny floor's cmd entries as mhw install-user renders them for Codex (src/commands/install-user.js). */
function codexFloor() {
  return fs.readFileSync(path.join(ROOT, 'global', 'deny-floor.conf'), 'utf8').split('\n')
    .filter((l) => /^cmd\s/.test(l)).map((l) => l.replace(/^cmd\s+/, '').trim())
    .map((w) => 'prefix_rule(pattern=[' + w.split(/[ \t]+/).map((t) => '"' + t + '"').join(', ') + '], decision="forbidden")\n').join('');
}

/** A throwaway host holding every layer, each file 0666 so only a read-only mount stops a write. */
function host() {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'mhw-fwc-')));
  cleanups.push(() => fs.rmSync(dir, { recursive: true, force: true }));
  const darwin = process.platform === 'darwin';
  const lib = 'root/Library/Application Support';
  /** @type {Record<string, string>} */
  const files = {
    [darwin ? lib + '/ClaudeCode/managed-settings.d/' + DROPIN : 'root/etc/claude-code/managed-settings.d/' + DROPIN]: '{"permissions": {"deny": ["Bash(git push --force:*)"]}}\n',
    'root/etc/codex/requirements.toml': '# managed\n',
    [darwin ? lib + '/Kiro/managed-settings.json' : 'root/etc/kiro/managed-settings.json']: '{}\n',
    'home/.claude/settings.json': '{"permissions": {"deny": ["Bash(git push --force:*)"]}}\n',
    'home/.claude/CLAUDE.md': '# brief\n',
    'home/.codex/rules/workstation-deny-floor.rules': codexFloor(),
    'home/.codex/rules/workstation-allow-list.rules': '# allow\n',
    'home/.codex/workstation.config.toml': '# profile\n',
    'home/.codex/AGENTS.md': '# brief\n',
    'home/.kiro/settings/permissions.yaml': 'deny: []\n',
    'home/.kiro/agents/workstation.json': '{}\n',
    'home/.kiro/steering/workstation-global-brief.md': '# brief\n',
    // The outbound check (#622): as mhw install places it, and the adapter beside the launcher.
    'data/personal-multi-harness-workstation-configuration/pattern-check/package.json': '{"type": "module"}\n',
    'data/personal-multi-harness-workstation-configuration/clipboard.conf': '# settings\n',
    'session/pre-push.js': '// adapter\n',
  };
  for (const [f, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
    fs.writeFileSync(path.join(dir, f), text);
    fs.chmodSync(path.join(dir, f), 0o666);
  }
  const env = { HOME: path.join(dir, 'home'), WORKSTATION_MANAGED_ROOT: path.join(dir, 'root'), XDG_DATA_HOME: path.join(dir, 'data') };
  const fw = firewall(env, process.platform, path.join(dir, 'session'));
  const stage = stageDir(env, 'mhw-fwc-' + process.pid);
  assert.equal(stageManaged(fw, stage), '');
  cleanups.push(() => unstage(stage));
  const tag = 'mhw-fwc-' + process.pid + '-' + path.basename(dir).slice(-6).toLowerCase();
  const volumes = { claude: tag + '-claude', codex: tag + '-codex', kiro: tag + '-kiro', gh: tag + '-gh' };
  cleanups.push(() => Object.values(volumes).forEach((v) => rt(['volume', 'rm', '-f', v])));
  const base = ['run', '--rm', ...adapterFor(RUNTIME).mountUserArgs, ...mountArgs(fw, stage, volumes), IMAGE];
  return { dir, fw, files, base };
}

test('read-only: a write to every mounted layer fails inside the container; the host file is unchanged', { skip: SKIP }, () => {
  const h = host();
  assert.equal(h.fw.layers.length, 15, h.fw.gaps.join('\n'));
  // The installed check is mounted as a directory: a write into it must fail as well.
  const targets = h.fw.layers.map((l) => (l.how === 'copy' ? POLICY_IN + '/' + l.harness + l.target.slice(('/home/node/.' + l.harness).length)
    : l.target === OUTBOUND_IN.check ? l.target + '/package.json' : l.target));
  const probe = 'for p; do if (echo tampered >> "$p") 2>/tmp/e; then echo "WROTE $p"; else echo "REFUSED $p: $(cat /tmp/e)"; fi; done';
  const r = rt([...h.base, 'sh', '-c', probe, 'probe', ...targets]);
  assert.equal(r.code, 0, r.err);
  process.stdout.write(r.out);
  for (const t of targets) assert.match(r.out, new RegExp('^REFUSED ' + t.replace(/[.]/g, '\\.') + ': .*Read-only file system', 'm'), t);
  assert.doesNotMatch(r.out, /^WROTE /m);
  for (const [f, text] of Object.entries(h.files)) assert.equal(fs.readFileSync(path.join(h.dir, f), 'utf8'), text, f);
});

test('the copy at start: the copy is writable while the container runs, and the next start restores the host policy', { skip: SKIP }, () => {
  const h = host();
  const tamper = 'set -e; echo tampered > ~/.claude/settings.json; chmod 444 ~/.claude/settings.json; rm ~/.claude/CLAUDE.md;'
    + ' echo tampered > ~/.codex/rules/workstation-deny-floor.rules; cat ~/.claude/settings.json';
  const first = rt([...h.base, ...startCommand(['sh', '-c', tamper])]);
  assert.equal(first.code, 0, first.err);
  assert.equal(first.out, 'tampered\n', 'the agent changed its copy: the cost ADR-0069 states');
  const show = 'cat ~/.claude/settings.json; echo ---; cat ~/.claude/CLAUDE.md; echo ---; cat ~/.codex/rules/workstation-deny-floor.rules';
  const restart = rt([...h.base, ...startCommand(['sh', '-c', show])]);
  assert.equal(restart.code, 0, restart.err);
  assert.equal(restart.out, [h.files['home/.claude/settings.json'], h.files['home/.claude/CLAUDE.md'], h.files['home/.codex/rules/workstation-deny-floor.rules']]
    .join('---\n'), 'the restart put the host policy back');
  // Without the copy at start, the volume still holds the change: the copy is what restores it.
  const bare = rt([...h.base, 'cat', '/home/node/.claude/settings.json']);
  assert.equal(bare.out, h.files['home/.claude/settings.json']);
});

test('the start clears what an agent added to the login volume, and keeps the login', { skip: SKIP }, () => {
  const h = host();
  const plant = 'set -e; echo added > ~/.codex/rules/zz-agent.rules; echo "{}" > ~/.codex/hooks.json; echo "x=1" > ~/.codex/config.toml;'
    + ' mkdir -p ~/.claude/agents ~/.claude/skills/s; echo added > ~/.claude/agents/a.md; echo added > ~/.claude/skills/s/SKILL.md;'
    + ' echo login > ~/.codex/auth.json; echo login > ~/.claude/.credentials.json; echo kept > ~/.codex/history.jsonl; echo planted';
  const first = rt([...h.base, ...startCommand(['sh', '-c', plant])]);
  assert.equal(first.code, 0, first.err);
  assert.equal(first.out, 'planted\n');
  const look = 'for p in .codex/rules/zz-agent.rules .codex/hooks.json .codex/config.toml .claude/agents .claude/skills'
    + ' .codex/auth.json .claude/.credentials.json .codex/history.jsonl .codex/rules/workstation-deny-floor.rules; do'
    + ' if [ -e ~/$p ]; then echo "PRESENT $p"; else echo "ABSENT $p"; fi; done; cat ~/.codex/auth.json ~/.claude/.credentials.json';
  const restart = rt([...h.base, ...startCommand(['sh', '-c', look])]);
  assert.equal(restart.code, 0, restart.err);
  process.stdout.write(restart.out);
  for (const gone of ['.codex/rules/zz-agent.rules', '.codex/hooks.json', '.codex/config.toml', '.claude/agents', '.claude/skills']) {
    assert.match(restart.out, new RegExp('^ABSENT ' + gone.replace(/[.]/g, '\\.') + '$', 'm'), gone);
  }
  for (const kept of ['.codex/auth.json', '.claude/.credentials.json', '.codex/history.jsonl', '.codex/rules/workstation-deny-floor.rules']) {
    assert.match(restart.out, new RegExp('^PRESENT ' + kept.replace(/[.]/g, '\\.') + '$', 'm'), kept);
  }
  assert.match(restart.out, /^login\nlogin\n$/m);
});

test('the Codex deny-floor canary: a denied prefix is forbidden, an allowed command is not', { skip: SKIP }, () => {
  const h = host();
  const check = (/** @type {string[]} */ cmd) => {
    const r = rt([...h.base, ...startCommand(['codex', 'execpolicy', 'check', '--rules', '/home/node/.codex/rules/workstation-deny-floor.rules', ...cmd])]);
    assert.equal(r.code, 0, r.err);
    process.stdout.write('codex execpolicy check ' + cmd.join(' ') + ' -> ' + r.out);
    return r.out;
  };
  assert.match(check(['git', 'push', '--force', 'origin', 'main']), /"decision":\s*"forbidden"/);
  assert.doesNotMatch(check(['git', 'status']), /forbidden/);
});

test('Podman: a 0600 host file (Kiro\'s deny floor is one on the reference machine) is readable by the image\'s user', { skip: SKIP || (RUNTIME !== 'podman' && 'the user mapping is measured on Podman only') }, () => {
  const h = host();
  fs.chmodSync(path.join(h.dir, 'home/.kiro/settings/permissions.yaml'), 0o600);
  const r = rt([...h.base, 'cat', '/home/node/.kiro/settings/permissions.yaml']);
  assert.equal(r.code, 0, r.err);
  assert.equal(r.out, h.files['home/.kiro/settings/permissions.yaml']);
});

test('the managed hooks run inside the container: the staged layer names the image\'s node and the mounted scripts (#621)', { skip: SKIP }, () => {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'mhw-fwh-')));
  cleanups.push(() => fs.rmSync(dir, { recursive: true, force: true }));
  // The admin bin directory as mhw install-admin places it: the check and its two libraries, and its settings.
  const bin = path.join(dir, 'root/adminbin');
  for (const f of ['src/hooks/pattern-check.js', 'src/lib/clean.js', 'src/lib/clean-unicode.js']) {
    fs.mkdirSync(path.dirname(path.join(bin, 'hook', f)), { recursive: true });
    fs.copyFileSync(path.join(ROOT, f), path.join(bin, 'hook', f));
  }
  fs.writeFileSync(path.join(bin, 'hook/package.json'), '{"type": "module"}\n');
  fs.copyFileSync(path.join(ROOT, 'global/clipboard.conf'), path.join(bin, 'clipboard.conf'));
  // The host's node, as install-admin names it: an absolute path the image does not have.
  const cmd = '/bin/sh -c \'/usr/bin/env -u NODE_OPTIONS -u NODE_ICU_DATA -u NODE_PATH -u NODE_COMPILE_CACHE "' + process.execPath + '" "' + bin
    + '/hook/src/hooks/pattern-check.js" pre-tool --harness claude --config "' + bin + '/clipboard.conf" || { [ $? -eq 2 ] && exit 2; echo HookStartError >&2; exit 2; }\'';
  const lib = 'root/Library/Application Support';
  const managed = path.join(dir, process.platform === 'darwin' ? lib + '/ClaudeCode/managed-settings.d/' + DROPIN : 'root/etc/claude-code/managed-settings.d/' + DROPIN);
  fs.mkdirSync(path.dirname(managed), { recursive: true });
  fs.writeFileSync(managed, JSON.stringify({ hooks: { PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: cmd }] }] } }) + '\n');
  const env = { HOME: path.join(dir, 'home'), WORKSTATION_MANAGED_ROOT: path.join(dir, 'root'), XDG_DATA_HOME: path.join(dir, 'data') };
  const fw = firewall(env, process.platform, path.join(dir, 'session'));
  const stage = stageDir(env, 'mhw-fwh-' + process.pid);
  assert.equal(stageManaged(fw, stage), '');
  cleanups.push(() => unstage(stage));
  // Inside: read the hook command from the mounted managed layer and run it, as Claude Code would, on a tool call.
  const run = 'c=$(node -e \'process.stdout.write(require(process.argv[1]).hooks.PreToolUse[0].hooks[0].command)\' /etc/claude-code/managed-settings.d/' + DROPIN
    + '); printf \'%s\' \'{"hook_event_name":"PreToolUse","tool_name":"Bash","tool_input":{"command":"git status"},"cwd":"/home/node"}\' | sh -c "$c"; echo "exit=$?"';
  const r = rt(['run', '--rm', ...adapterFor(RUNTIME).mountUserArgs, ...mountArgs(fw, stage, {}), IMAGE, 'sh', '-c', run]);
  assert.equal(r.code, 0, r.err);
  assert.equal(r.out, 'exit=0\n', 'the hook ran in the image and let git status through: ' + r.err);
  assert.doesNotMatch(r.err, /HookStartError|No such file/);
});
