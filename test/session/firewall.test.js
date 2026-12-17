// The firewall in container mode (#621, ADR-0069): the placement table, the mounts, the macOS stage and the copy
// at start, against a throwaway home and a throwaway managed root. No runtime is started here; the read-only and
// restore behaviour inside a real container is test/session/firewall-container.test.js, which runs only when
// MHW_CONTAINER_TEST names a runtime.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  main, firewall, mountArgs, stageDir, stageManaged, unstage, startCommand, START, CLEARED, POLICY_IN, LOGIN_VOLUMES, LOGIN_TARGETS, HOOK_GAP, IMAGE,
  OUTBOUND_IN, WORK, hookPaths, rewriteHooks, HOOK_BIN_IN, C_NODE,
} from '../../src/session/launcher.js';
import { recordDir, SESSION_FILE } from '../../src/session/record.js';

const POSIX = process.platform !== 'win32';
const cleanups = /** @type {Array<() => void>} */ ([]);
after(() => cleanups.forEach((c) => c()));
const DROPIN = '50-personal-multi-harness-workstation-configuration.json';
const DATA = 'data/personal-multi-harness-workstation-configuration';

/** Every host file of every layer, for a platform's managed paths. @param {string} platform */
export function hostFiles(platform) {
  const lib = 'root/Library/Application Support';
  return [
    platform === 'darwin' ? lib + '/ClaudeCode/managed-settings.d/' + DROPIN : 'root/etc/claude-code/managed-settings.d/' + DROPIN,
    'root/etc/codex/requirements.toml',
    platform === 'darwin' ? lib + '/Kiro/managed-settings.json' : 'root/etc/kiro/managed-settings.json',
    'home/.claude/settings.json', 'home/.claude/CLAUDE.md',
    'home/.codex/rules/workstation-deny-floor.rules', 'home/.codex/rules/workstation-allow-list.rules',
    'home/.codex/workstation.config.toml', 'home/.codex/AGENTS.md',
    'home/.kiro/settings/permissions.yaml', 'home/.kiro/agents/workstation.json', 'home/.kiro/steering/workstation-global-brief.md',
    // The outbound check (#622): what mhw install places under the data directory, and the adapter beside the launcher.
    DATA + '/pattern-check/src/hooks/pattern-check.js', DATA + '/clipboard.conf', 'pre-push.js',
  ];
}

/** A throwaway host: a home and a managed root holding the given files, each with its own content. @param {string[]} files */
function host(files) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'mhw-fw-')));
  cleanups.push(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const f of ['home', 'root', 'bin']) fs.mkdirSync(path.join(dir, f));
  for (const f of files) {
    fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
    fs.writeFileSync(path.join(dir, f), 'content of ' + f + '\n');
  }
  return { dir, env: { HOME: path.join(dir, 'home'), WORKSTATION_MANAGED_ROOT: path.join(dir, 'root'), XDG_DATA_HOME: path.join(dir, 'data'),
    PATH: path.join(dir, 'bin') } };
}

test('the placement table: every layer, its Linux target, read-only or copied, with its evidence', { skip: !POSIX && 'POSIX paths' }, () => {
  const h = host(hostFiles('linux'));
  const fw = firewall(h.env, 'linux', h.dir);
  assert.deepEqual(fw.gaps, [HOOK_GAP]);
  const table = fw.layers.map((l) => [l.harness, l.target, l.how]);
  assert.deepEqual(table, [
    ['claude', '/etc/claude-code/managed-settings.d/' + DROPIN, 'ro'],
    ['codex', '/etc/codex/requirements.toml', 'ro'],
    ['kiro', '/etc/kiro/managed-settings.json', 'ro'],
    ['claude', '/home/node/.claude/settings.json', 'copy'],
    ['claude', '/home/node/.claude/CLAUDE.md', 'copy'],
    ['codex', '/home/node/.codex/rules/workstation-deny-floor.rules', 'copy'],
    ['codex', '/home/node/.codex/rules/workstation-allow-list.rules', 'copy'],
    ['codex', '/home/node/.codex/workstation.config.toml', 'copy'],
    ['codex', '/home/node/.codex/AGENTS.md', 'copy'],
    ['kiro', '/home/node/.kiro/settings/permissions.yaml', 'ro'],
    ['kiro', '/home/node/.kiro/agents/workstation.json', 'ro'],
    ['kiro', '/home/node/.kiro/steering/workstation-global-brief.md', 'ro'],
    ['outbound', OUTBOUND_IN.check, 'ro'],
    ['outbound', OUTBOUND_IN.conf, 'ro'],
    ['outbound', OUTBOUND_IN.prePush, 'ro'],
  ]);
  assert.equal(fw.layers[12].host, path.join(h.dir, DATA, 'pattern-check'), 'the installed check\'s directory, mounted whole');
  // Codex and Claude Code read their Linux managed paths in the image (a malformed file is refused at start).
  assert.match(fw.layers[1].evidence, /^documented; read in the image, measured 2026-12-12; on macOS, 2026-10-04$/);
  // On Linux the managed layer is mounted from /etc directly: nothing is staged.
  assert.ok(fw.layers.every((l) => !l.stage));
  // CODEX_HOME moves the Codex user layer's source, never its target.
  const moved = host(['codexhome/AGENTS.md']);
  const fwm = firewall({ ...moved.env, CODEX_HOME: path.join(moved.dir, 'codexhome') }, 'linux', moved.dir);
  assert.deepEqual(fwm.layers.map((l) => [l.host, l.target]), [[path.join(moved.dir, 'codexhome/AGENTS.md'), '/home/node/.codex/AGENTS.md']]);
});

test('the mounts: each layer read-only; a copied one under /opt/mhw/policy; a login volume per copied harness', { skip: !POSIX && 'POSIX paths' }, () => {
  const h = host(hostFiles('linux'));
  const args = mountArgs(firewall(h.env, 'linux', h.dir), '/stage');
  const vs = args.filter((_, i) => args[i - 1] === '-v');
  assert.equal(args.filter((a) => a === '-v').length, vs.length);
  const binds = vs.filter((v) => v.startsWith('/'));
  assert.equal(binds.length, 15);
  for (const v of binds) assert.ok(v.endsWith(':ro'), 'not read-only: ' + v);
  assert.ok(binds.includes(path.join(h.dir, 'home/.claude/settings.json') + ':' + POLICY_IN + '/claude/settings.json:ro'));
  assert.ok(binds.includes(path.join(h.dir, 'home/.codex/rules/workstation-deny-floor.rules') + ':' + POLICY_IN + '/codex/rules/workstation-deny-floor.rules:ro'));
  assert.ok(binds.includes(path.join(h.dir, 'home/.kiro/settings/permissions.yaml') + ':/home/node/.kiro/settings/permissions.yaml:ro'));
  assert.ok(binds.includes(path.join(h.dir, 'root/etc/codex/requirements.toml') + ':/etc/codex/requirements.toml:ro'));
  assert.deepEqual(vs.filter((v) => !v.startsWith('/')), Object.entries(LOGIN_VOLUMES).map(([n, v]) => v + ':' + LOGIN_TARGETS[n]));
  // No copied layer is mounted straight onto its place in the login volume.
  assert.ok(!binds.some((v) => v.includes(':/home/node/.claude') || v.includes(':/home/node/.codex')));
});

test('an absent layer is a gap, named, and is not mounted; a path a mount cannot carry is a gap too', { skip: !POSIX && 'POSIX paths' }, () => {
  const h = host(['home/.claude/settings.json']);
  const fw = firewall(h.env, 'linux', h.dir);
  assert.deepEqual(fw.layers.map((l) => l.target), ['/home/node/.claude/settings.json']);
  assert.equal(fw.gaps.length, 15);
  assert.ok(fw.gaps.some((g) => /^outbound pre-push adapter: .* is not placed, and a git push from the container is refused$/.test(g)));
  assert.ok(fw.gaps.some((g) => /^outbound check settings: .* is not placed$/.test(g)), 'without its settings the check runs on its defaults');
  assert.ok(fw.gaps.some((g) => /^kiro deny floor: .*permissions\.yaml is not on this host, so \/home\/node\/\.kiro\/settings\/permissions\.yaml is not placed$/.test(g)));
  const odd = host(['home/.claude/settings.json']);
  const colon = path.join(odd.dir, 'ho:me');
  fs.mkdirSync(path.join(colon, '.claude'), { recursive: true });
  fs.writeFileSync(path.join(colon, '.claude', 'settings.json'), '{}');
  const fwc = firewall({ ...odd.env, HOME: colon }, 'linux', odd.dir);
  assert.deepEqual(fwc.layers, []);
  assert.ok(fwc.gaps.some((g) => /holds a colon or a comma/.test(g)));
  // No HOME: the user layers are gaps, never read from a relative path.
  const nohome = firewall({ WORKSTATION_MANAGED_ROOT: h.env.WORKSTATION_MANAGED_ROOT }, 'linux');
  assert.ok(nohome.gaps.some((g) => /^claude user layer: HOME is not set/.test(g)));
});

test('macOS: the managed layer is copied from /Library to a stage under the home, mounted from there, then removed', { skip: !POSIX && 'POSIX paths' }, () => {
  const h = host(hostFiles('darwin'));
  const fw = firewall(h.env, 'darwin', h.dir);
  assert.deepEqual(fw.layers.filter((l) => l.stage).map((l) => l.stage), ['claude/' + DROPIN, 'codex/requirements.toml', 'kiro/managed-settings.json']);
  const stage = stageDir(h.env, 'mhw-session-7');
  assert.equal(stage, path.join(h.dir, 'data/personal-multi-harness-workstation-configuration/session/firewall/mhw-session-7'));
  fs.mkdirSync(path.join(stage, 'old'), { recursive: true });
  assert.equal(stageManaged(fw, stage), '');
  assert.ok(!fs.existsSync(path.join(stage, 'old')), 'the stage is made afresh');
  assert.equal(fs.readFileSync(path.join(stage, 'kiro/managed-settings.json'), 'utf8'),
    'content of root/Library/Application Support/Kiro/managed-settings.json\n');
  assert.equal(fs.statSync(path.join(stage, 'codex/requirements.toml')).mode & 0o777, 0o600);
  const binds = mountArgs(fw, stage).filter((v) => v.startsWith(stage));
  assert.deepEqual(binds, [path.join(stage, 'claude', DROPIN) + ':/etc/claude-code/managed-settings.d/' + DROPIN + ':ro',
    path.join(stage, 'codex/requirements.toml') + ':/etc/codex/requirements.toml:ro', path.join(stage, 'kiro/managed-settings.json') + ':/etc/kiro/managed-settings.json:ro']);
  unstage(stage);
  assert.ok(!fs.existsSync(path.dirname(stage)), 'the firewall directory goes once it is empty');
});

test('a container session prints the placement, stages before the run and unstages after; a dry run writes nothing', { skip: !POSIX && 'POSIX paths' }, () => {
  const h = host(hostFiles('darwin'));
  fs.writeFileSync(path.join(h.dir, 'bin', 'podman'), '', { mode: 0o755 });
  fs.mkdirSync(recordDir(h.env), { recursive: true });
  fs.writeFileSync(path.join(recordDir(h.env), SESSION_FILE), JSON.stringify({ session_mode: 'container', container_runtime: 'podman' }));
  const stage = stageDir(h.env, 'mhw-session-9');
  let seenStaged = false;
  /** @type {string[]} */
  let runArgs = [];
  /** @type {import('../../src/session/launcher.js').Exec} */
  const exec = (_bin, args) => {
    if (args[0] === 'machine') return { code: 0, out: 'running\n' };
    if (args[0] === 'image') return { code: 0, out: new Date().toISOString() + '\n' };
    if (args[0] === 'run') {
      runArgs = args;
      seenStaged = fs.existsSync(path.join(stage, 'codex/requirements.toml'));
    }
    return { code: 0, out: '' };
  };
  let err = '';
  const io = { out: () => {}, err: (/** @type {string} */ t) => { err += t; } };
  assert.equal(main(['--issue=9', '--', '--resume'], h.env, { exec, io, platform: 'darwin', tty: false, here: h.dir, origin: () => '' }), 0, err);
  assert.ok(seenStaged, 'the stage exists while the container runs');
  assert.ok(!fs.existsSync(stage), 'the stage is removed when the session ends');
  assert.deepEqual(runArgs.slice(runArgs.indexOf(IMAGE)), [IMAGE, ...startCommand(['claude', '--resume'])]);
  assert.equal((err.match(/^FIREWALL /gm) || []).length, 15);
  assert.match(err, /^FIREWALL claude user layer: copied at start to \/home\/node\/\.claude\/settings\.json \(documented\)$/m);
  assert.match(err, /^FIREWALL kiro managed layer: read-only at \/etc\/kiro\/managed-settings\.json \(documented\)$/m);
  assert.match(err, /^GAP {5}a user-layer hook whose command names a host path/m);
  // A dry run prints the same run and stages nothing.
  let out = '';
  const dry = { out: (/** @type {string} */ t) => { out += t; }, err: () => {} };
  assert.equal(main(['--issue=9', '--dry-run'], h.env, { exec, io: dry, platform: 'darwin', tty: false, here: h.dir, origin: () => '' }), 0);
  assert.match(out, /^WOULD RUN .* run --rm -i --name mhw-session-9 --userns=keep-id:uid=1000,gid=1000 /m);
  assert.ok(!fs.existsSync(path.dirname(stage)));
});

test('the copy at start: a policy directory is copied into the login volume before the session; a failed copy stops it', () => {
  assert.deepEqual(startCommand(['codex', 'exec']), ['sh', '-c', START, 'mhw-start', 'codex', 'exec']);
  assert.match(START, /^set -eu; /);
  assert.ok(START.includes('cp -Rf /opt/mhw/policy/$h/. "$d"/'));
  assert.ok(START.endsWith('; cd ' + WORK + '; exec "$@"'));
});

test('the start clears the policy-bearing paths of each login volume first, and never a login file', () => {
  assert.deepEqual([...CLEARED.claude], ['settings.json', 'settings.local.json', 'CLAUDE.md', 'CLAUDE.local.md', 'agents', 'skills',
    'commands', 'hooks', 'plugins', 'output-styles', 'rules']);
  assert.deepEqual([...CLEARED.codex], ['config.toml', 'managed_config.toml', 'workstation.config.toml', 'AGENTS.md', 'AGENTS.override.md',
    'hooks.json', 'rules', 'prompts', 'skills']);
  assert.deepEqual([...CLEARED.gh], ['config.yml']);
  for (const h of /** @type {const} */ (['claude', 'codex', 'gh'])) {
    assert.ok(START.includes(h + ') d=' + LOGIN_TARGETS[h] + "; l='" + CLEARED[h].join(' ') + "';;"), h);
    for (const login of ['.credentials.json', '.claude.json', 'auth.json', 'hosts.yml', 'projects', 'sessions', 'history.jsonl']) assert.ok(!CLEARED[h].includes(login), login);
  }
  // The removal runs before the copy, in the same loop pass, and stops the start when it fails (set -e).
  const clear = START.indexOf('for p in $l; do rm -rf "$d/$p"; done; ');
  assert.ok(clear > 0 && clear < START.indexOf('cp -Rf'), START);
});

// #621, the owner's ruling "Hooks rodando" (2026-12-13): the managed layer's hook commands name the host's node and
// bin directory, so the launcher rewrites both and mounts the bin directory read-only.
const HOST_NODE = '/opt/homebrew/bin/node';
/** A managed hook command as install-admin renders it. @param {string} bin @param {string} h */
const hookCmd = (bin, h) => '/bin/sh -c \'/usr/bin/env -u NODE_OPTIONS -u NODE_ICU_DATA -u NODE_PATH -u NODE_COMPILE_CACHE "' + HOST_NODE + '" "'
  + bin + '/hook/src/hooks/pattern-check.js" pre-tool --harness ' + h + ' --config "' + bin + '/clipboard.conf" || exit 2\'';
/** @param {string} bin */
const claudeManaged = (bin) => JSON.stringify({ hooks: { PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: hookCmd(bin, 'claude') }] }] },
  permissions: { deny: ['Bash(git push --force:*)'] } }, null, 2) + '\n';
/** @param {string} bin */
const codexManaged = (bin) => '[hooks]\nmanaged_dir = ' + JSON.stringify(bin) + '\n\n[[hooks.PreToolUse.hooks]]\ntype = "command"\ncommand = '
  + JSON.stringify(hookCmd(bin, 'codex')) + '\n';

test('the managed hook commands: their host node and bin directory are found and rewritten, JSON and TOML alike', () => {
  const bin = '/Library/Application Support/x/bin';
  for (const text of [JSON.stringify(JSON.parse(claudeManaged(bin))), codexManaged(bin)]) {
    assert.deepEqual(hookPaths(text), { node: HOST_NODE, bin });
    const out = rewriteHooks(text, { node: HOST_NODE, bin });
    assert.ok(!out.includes(HOST_NODE) && !out.includes(bin), out);
    assert.ok(out.includes(C_NODE) && out.includes(HOOK_BIN_IN + '/hook/src/hooks/pattern-check.js') && out.includes(HOOK_BIN_IN + '/clipboard.conf'));
  }
  assert.equal(JSON.parse(rewriteHooks(claudeManaged(bin), { node: HOST_NODE, bin })).permissions.deny[0], 'Bash(git push --force:*)');
  assert.match(rewriteHooks(codexManaged(bin), { node: HOST_NODE, bin }), /^managed_dir = "\/opt\/mhw\/hook-bin"$/m);
  assert.equal(hookPaths('{"permissions":{}}'), null, 'a layer with no hook is copied as it is');
});

for (const platform of ['linux', 'darwin']) {
  test('on ' + platform + ' the managed hooks are staged rewritten, and their scripts mounted read-only at ' + HOOK_BIN_IN, { skip: !POSIX && 'POSIX paths' }, () => {
    const h = host(hostFiles(platform));
    const bin = path.join(h.dir, 'adminbin');
    fs.mkdirSync(path.join(bin, 'hook/src/hooks'), { recursive: true });
    fs.writeFileSync(path.join(bin, 'hook/src/hooks/pattern-check.js'), 'check\n');
    fs.writeFileSync(path.join(bin, 'clipboard.conf'), 'conf\n');
    const [claude, codex] = hostFiles(platform);
    fs.writeFileSync(path.join(h.dir, claude), claudeManaged(bin));
    fs.writeFileSync(path.join(h.dir, codex), codexManaged(bin));
    const fw = firewall(h.env, platform, h.dir);
    assert.deepEqual(fw.gaps, [HOOK_GAP]);
    assert.deepEqual(fw.layers.filter((l) => l.rewrite).map((l) => l.harness), ['claude', 'codex']);
    const stage = stageDir(h.env, 'mhw-session-621');
    assert.equal(stageManaged(fw, stage), '');
    const staged = fs.readFileSync(path.join(stage, 'claude', DROPIN), 'utf8');
    assert.ok(!staged.includes(bin) && !staged.includes(HOST_NODE) && staged.includes(C_NODE));
    assert.ok(fs.readFileSync(path.join(stage, 'codex/requirements.toml'), 'utf8').includes('managed_dir = "' + HOOK_BIN_IN + '"'));
    assert.equal(fs.readFileSync(path.join(stage, 'hook-bin/hook/src/hooks/pattern-check.js'), 'utf8'), 'check\n');
    const binds = mountArgs(fw, stage, {}).filter((v) => v.startsWith('/'));
    assert.ok(binds.includes(path.join(stage, 'hook-bin') + ':' + HOOK_BIN_IN + ':ro'));
    assert.ok(binds.includes(path.join(stage, 'claude', DROPIN) + ':/etc/claude-code/managed-settings.d/' + DROPIN + ':ro'));
    assert.ok(!binds.some((v) => v.startsWith(bin)), 'the host bin directory is never mounted itself');
    unstage(stage);
    // The scripts absent: a gap that says what follows, and nothing mounted at HOOK_BIN_IN.
    fs.rmSync(bin, { recursive: true });
    const gone = firewall(h.env, platform, h.dir);
    assert.ok(gone.gaps.some((g) => g.startsWith('managed hook scripts: ' + bin + ' is not on this host') && /every Bash command is refused/.test(g)));
    assert.ok(!gone.layers.some((l) => l.target === HOOK_BIN_IN));
    // A hook command in a form the rewrite does not know: copied unchanged, and a gap says what follows.
    fs.writeFileSync(path.join(h.dir, claude), JSON.stringify({ hooks: { PreToolUse: [{ hooks: [{ command: 'node /x/pattern-check.js' }] }] } }));
    const odd = firewall(h.env, platform, h.dir);
    assert.ok(odd.gaps.some((g) => g.startsWith('claude managed hooks: the hook command is not in the form')));
    assert.ok(!odd.layers.find((l) => l.harness === 'claude' && l.layer === 'managed layer')?.rewrite);
  });
}
