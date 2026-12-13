// The login volumes, the ephemeral clone and the outbound check inside a real container (#622; the runtime
// requirements document, sections 4.3 and 4.5). It runs only when MHW_CONTAINER_TEST names a runtime (podman or
// docker) whose session image is built (`node src/session/launcher.js --smoke --runtime=NAME`), and skips
// otherwise: the default suite starts no container. Every host file is a throwaway one under the system temporary
// directory, the remote is a local bare repository there (never GitHub), and the login volumes are this run's
// own, removed at the end; nothing reads or writes the owner's home or a real login.
//   1. the mount list, read with the runtime's inspect: exactly the four login volumes plus the firewall's
//      read-only mounts, and no other host path; the clone is in the container's own layer, never a mount; the
//      launcher's --stop removes the container;
//   2. work leaves only by push: a session that clones and commits without pushing leaves nothing on the remote
//      and nothing on the host;
//   3. the outbound check runs before a push: a commit carrying a synthetic credential is refused before it
//      reaches the remote, and a clean one is pushed.
// Every container command runs with stdin closed and a timeout, so nothing waits on a terminal.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { main, firewall, sessionArgs, stageDir, stageManaged, unstage, IMAGE, LOGIN_VOLUMES, LOGIN_TARGETS, WORK, CLAUDE_JSON } from '../../src/session/launcher.js';
import { adapterFor } from '../../src/session/runtime.js';
import { PATTERN_FILES } from '../../src/commands/install-user.js';

const RUNTIME = process.env.MHW_CONTAINER_TEST || '';
const SKIP = !RUNTIME ? 'set MHW_CONTAINER_TEST=podman or docker to run it against a built session image' : false;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const HERE = path.join(ROOT, 'src', 'session');
const DATA = 'data/personal-multi-harness-workstation-configuration';
const cleanups = /** @type {Array<() => void>} */ ([]);
after(() => cleanups.reverse().forEach((c) => c()));

/** The runtime, with stdin closed and a timeout. @param {string[]} args */
function rt(args) {
  const r = spawnSync(RUNTIME, args, { stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8', timeout: 180000 });
  return { code: r.status ?? 1, out: String(r.stdout || ''), err: String(r.stderr || '') + (r.error ? String(r.error) : '') };
}

/** git on the host, in a directory, with no global or system configuration. @param {string} dir @param {string[]} args */
function git(dir, args) {
  const env = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@example.invalid',
    GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@example.invalid' };
  const r = spawnSync('git', args, { cwd: dir, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 60000 });
  return { code: r.status ?? 1, out: String(r.stdout || '').trim(), err: String(r.stderr || '') };
}

/** Every regular file under a directory, with its content. @param {string} dir @returns {Array<[string, string]>} */
function filesUnder(dir) {
  /** @type {Array<[string, string]>} */
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true, recursive: true })) {
    if (e.isFile()) out.push([path.join(e.parentPath, e.name), fs.readFileSync(path.join(e.parentPath, e.name), 'latin1')]);
  }
  return out;
}

/**
 * A throwaway host: every firewall layer, the fixed-pattern check as mhw install places it, this run's own login
 * volumes, and a bare remote with one commit.
 */
function host() {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'mhw-lcc-')));
  cleanups.push(() => fs.rmSync(dir, { recursive: true, force: true }));
  const files = {
    'home/.claude/settings.json': '{}\n', 'home/.claude/CLAUDE.md': '# brief\n', 'home/.codex/AGENTS.md': '# brief\n',
    'home/.kiro/settings/permissions.yaml': 'deny: []\n', [DATA + '/clipboard.conf']: fs.readFileSync(path.join(ROOT, 'global', 'clipboard.conf'), 'utf8'),
    [DATA + '/pattern-check/package.json']: '{"type": "module"}\n',
    ...Object.fromEntries(PATTERN_FILES.map((f) => [DATA + '/pattern-check/' + f, fs.readFileSync(path.join(ROOT, f), 'utf8')])),
  };
  for (const [f, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
    fs.writeFileSync(path.join(dir, f), text);
  }
  fs.mkdirSync(path.join(dir, 'root'));
  const env = { HOME: path.join(dir, 'home'), WORKSTATION_MANAGED_ROOT: path.join(dir, 'root'), XDG_DATA_HOME: path.join(dir, 'data'), PATH: process.env.PATH };
  const fw = firewall(env, process.platform, HERE);
  const stage = stageDir(env, 'mhw-lcc-' + process.pid);
  assert.equal(stageManaged(fw, stage), '');
  cleanups.push(() => unstage(stage));
  const tag = 'mhw-lcc-' + process.pid + '-' + path.basename(dir).slice(-6).toLowerCase();
  const volumes = Object.fromEntries(Object.keys(LOGIN_VOLUMES).map((h) => [h, tag + '-' + h]));
  cleanups.push(() => Object.values(volumes).forEach((v) => rt(['volume', 'rm', '-f', v])));
  // The remote: a bare repository with one commit on main.
  const seed = path.join(dir, 'seed');
  fs.mkdirSync(seed);
  assert.equal(git(seed, ['init', '-q', '-b', 'main']).code, 0);
  fs.writeFileSync(path.join(seed, 'README'), 'seed\n');
  assert.equal(git(seed, ['add', 'README']).code, 0);
  assert.equal(git(seed, ['commit', '-q', '-m', 'seed']).code, 0);
  const remote = path.join(dir, 'remote.git');
  assert.equal(git(dir, ['clone', '-q', '--bare', seed, remote]).code, 0);
  // Objects a push from the container creates must stay removable by the host user at cleanup: on Docker the image's
  // user (1000) is not the runner's, and a 0755 object directory it creates cannot be emptied by the runner.
  assert.equal(git(remote, ['config', 'core.sharedRepository', '0777']).code, 0);
  // Docker maps no user: the image's user (1000) must be able to write the remote the host user owns.
  for (const p of [remote, ...fs.readdirSync(remote, { recursive: true }).map((f) => path.join(remote, String(f)))]) {
    fs.chmodSync(p, fs.statSync(p).isDirectory() ? 0o777 : 0o666);
  }
  // safe.directory for the remote, as git's system configuration: git 2.39 (the image's) honours safe.directory only from
  // the system, global or command-line scope, and ignores it from GIT_CONFIG_COUNT (measured on Docker, run 48995565365).
  // The start writes the global file and clones before the session's command runs, so the system file carries it.
  const gitconfig = path.join(dir, 'system.gitconfig');
  fs.writeFileSync(gitconfig, '[safe]\n\tdirectory = /srv/remote.git\n');
  fs.chmodSync(gitconfig, 0o644);
  return { dir, env, fw, stage, volumes, remote, gitconfig, head: () => git(remote, ['rev-parse', 'main']).out };
}

/**
 * The launcher's own run arguments for a session on this host, the remote mounted at /srv/remote.git (the test's
 * only extra mount, standing in for GitHub) and cloned from there.
 * @param {ReturnType<typeof host>} h @param {string} container @param {string[]} command @param {string[]} [env] extra -e
 */
function session(h, container, command, env = []) {
  const args = sessionArgs({ container, adapter: adapterFor(RUNTIME), repo: '/srv/remote.git', fw: h.fw, stage: h.stage, tty: false, command, volumes: h.volumes });
  const at = args.indexOf(IMAGE);
  // safe.directory: on Docker the remote's owner is not the image's user, and git would refuse it as dubious.
  const safe = ['-v', h.gitconfig + ':/srv/system.gitconfig:ro', '-e', 'GIT_CONFIG_SYSTEM=/srv/system.gitconfig'];
  return [...args.slice(0, at), '-v', h.remote + ':/srv/remote.git', ...safe, ...env, ...args.slice(at)];
}

test('the mount list: the four login volumes and the firewall\'s read-only mounts only; the clone is not a mount; --stop removes the container', { skip: SKIP }, () => {
  const h = host();
  const issue = String(900000000 + (process.pid % 99999999));
  const container = 'mhw-session-' + issue;
  cleanups.push(() => rt(['rm', '-f', container]));
  const args = sessionArgs({ container, adapter: adapterFor(RUNTIME), issue, fw: h.fw, stage: h.stage, tty: false, command: ['sleep', '120'], volumes: h.volumes });
  assert.deepEqual(args.slice(0, 3), ['run', '--rm', '-i']);
  const started = rt(['run', '-d', '--rm', ...args.slice(3)]);
  assert.equal(started.code, 0, started.err);
  const inspect = rt(['inspect', '--format', '{{json .Mounts}}', container]);
  assert.equal(inspect.code, 0, inspect.err);
  /** @type {Array<{ Type: string, Name?: string, Source: string, Destination: string }>} */
  const mounts = JSON.parse(inspect.out);
  process.stdout.write(mounts.map((m) => m.Type + ' ' + (m.Type === 'volume' ? m.Name : m.Source) + ' -> ' + m.Destination).join('\n') + '\n');
  const volumes = mounts.filter((m) => m.Type === 'volume').map((m) => m.Name + ':' + m.Destination).sort();
  assert.deepEqual(Object.keys(h.volumes).sort(), ['claude', 'codex', 'gh', 'kiro']);
  assert.deepEqual(volumes, Object.entries(h.volumes).map(([k, v]) => v + ':' + LOGIN_TARGETS[k]).sort(), 'exactly one volume per agent harness and one for gh');
  const binds = mounts.filter((m) => m.Type === 'bind');
  const expected = new Set(h.fw.layers.map((l) => (l.stage ? path.join(h.stage, l.stage) : l.host)));
  assert.equal(binds.length, h.fw.layers.length, 'one bind per firewall layer, no other');
  for (const b of binds) {
    assert.ok(expected.has(b.Source), 'a bind that is not a firewall layer: ' + b.Source);
  }
  // Nothing of the home but the firewall layers, and nothing lands on the clone's directory or above it.
  assert.ok(!mounts.some((m) => WORK === m.Destination || WORK.startsWith(m.Destination + '/') || m.Destination === '/home/node'), 'the clone is in the container layer');
  assert.ok(!mounts.some((m) => m.Destination === '/srv/remote.git'));
  // The launcher's own --stop: the container is gone, and with it the clone.
  const stopped = main(['--stop', '--issue=' + issue, '--runtime=' + RUNTIME], { ...h.env }, { io: { out: () => {}, err: () => {} } });
  assert.equal(stopped, 0);
  const left = rt(['ps', '-a', '--filter', 'name=^' + container + '$', '--format', '{{.Names}}']);
  assert.equal(left.code, 0, left.err);
  assert.equal(left.out.trim(), '', 'no container left after stop');
});

test('work leaves only by push: a session that clones and commits without pushing leaves nothing on the remote or the host', { skip: SKIP }, () => {
  const h = host();
  const before = h.head();
  const marker = 'mhw-lcc-marker-' + process.pid;
  const work = 'set -e; pwd; git log --format=%s -1; echo ' + marker + ' > notes.txt; git add notes.txt;'
    + ' git -c user.name=t -c user.email=t@example.invalid commit -q -m ' + marker + '; git rev-parse HEAD';
  const r = rt(session(h, 'mhw-lcc-a-' + process.pid, ['sh', '-c', work]));
  assert.equal(r.code, 0, r.err);
  const [pwd, subject, sha] = r.out.trim().split('\n');
  assert.equal(pwd, WORK, 'the session runs in the fresh clone');
  assert.equal(subject, 'seed', 'the clone came from the remote');
  assert.match(sha, /^[0-9a-f]{40}$/);
  assert.equal(h.head(), before, 'the remote\'s main did not move');
  assert.notEqual(git(h.remote, ['cat-file', '-e', sha]).code, 0, 'the commit is not on the remote');
  for (const [f, text] of filesUnder(h.dir)) assert.ok(!text.includes(marker), 'the session\'s work reached the host: ' + f);
});

test('the outbound check runs before a push from inside the container: a credential is refused, a clean commit goes', { skip: SKIP }, () => {
  const h = host();
  const before = h.head();
  const commit = 'git -c user.name=t -c user.email=t@example.invalid commit -q -m';
  const leak = 'set -e; printf "key = %s\\n" "$MHW_TEST_TOKEN" > leak.txt; git add leak.txt; ' + commit + ' leak;'
    + ' if git push -q origin HEAD:main; then echo PUSHED; else echo REFUSED; fi';
  const token = 'ghp_' + 'e'.repeat(36);
  const refused = rt(session(h, 'mhw-lcc-b-' + process.pid, ['sh', '-c', leak], ['-e', 'MHW_TEST_TOKEN=' + token]));
  assert.equal(refused.code, 0, refused.err);
  process.stdout.write(refused.err.split('\n').filter((l) => /Outbound check|pre-push|leak\.txt/.test(l)).join('\n') + '\n');
  assert.equal(refused.out.trim(), 'REFUSED');
  assert.match(refused.err, /Outbound check \(ADR-0035 decision 7\)/, 'the installed check ran');
  assert.ok(!(refused.out + refused.err).includes(token), 'the check never prints the matched text');
  assert.equal(h.head(), before, 'nothing reached the remote: the check ran before the push');
  const clean = 'set -e; echo clean > clean.txt; git add clean.txt; ' + commit + ' clean; git push -q origin HEAD:main; git rev-parse HEAD';
  const pushed = rt(session(h, 'mhw-lcc-c-' + process.pid, ['sh', '-c', clean]));
  assert.equal(pushed.code, 0, pushed.err);
  assert.equal(h.head(), pushed.out.trim(), 'a clean commit is pushed, and the push is the only way it left');
});

test('a fresh container keeps the logins and drops what an agent granted: gh\'s config.yml and .claude.json\'s per-project grants', { skip: SKIP }, () => {
  const h = host();
  // First container: plant, as an agent might, synthetic stand-ins for a login and for the grants (no real credential).
  const plant = 'const fs=require("fs");'
    + 'fs.writeFileSync(' + JSON.stringify(CLAUDE_JSON) + ',JSON.stringify({oauthAccount:{emailAddress:"t@example.invalid"},'
    + 'projects:{"/home/node/work":{mcpServers:{x:{command:"true"}},allowedTools:["Bash"],hasTrustDialogAccepted:true,lastCost:1}}}));'
    + 'fs.writeFileSync(' + JSON.stringify(LOGIN_TARGETS.gh + '/config.yml') + ',"aliases:\\n  x: \\"!true\\"\\n");'
    + 'fs.writeFileSync(' + JSON.stringify(LOGIN_TARGETS.gh + '/hosts.yml') + ',"github.com:\\n  user: t\\n")';
  const first = rt(session(h, 'mhw-lcc-d-' + process.pid, ['node', '-e', plant]));
  assert.equal(first.code, 0, first.err);
  // Second container on the same volumes: the start runs again before this command reads what is left.
  const read = 'const fs=require("fs");const j=JSON.parse(fs.readFileSync(' + JSON.stringify(CLAUDE_JSON) + ',"utf8"));'
    + 'console.log(JSON.stringify({top:Object.keys(j).sort(),project:Object.keys(j.projects["/home/node/work"]).sort(),'
    + 'gh:fs.readdirSync(' + JSON.stringify(LOGIN_TARGETS.gh) + ').sort()}))';
  const second = rt(session(h, 'mhw-lcc-e-' + process.pid, ['node', '-e', read]));
  assert.equal(second.code, 0, second.err);
  const left = JSON.parse(second.out.trim().split('\n').pop() || '{}');
  assert.deepEqual(left.top, ['oauthAccount', 'projects'], 'the login-shaped key survives');
  assert.deepEqual(left.project, ['lastCost'], 'mcpServers, allowedTools and hasTrustDialogAccepted are gone');
  assert.deepEqual(left.gh, ['hosts.yml'], 'gh\'s config.yml is cleared, its login kept');
});
