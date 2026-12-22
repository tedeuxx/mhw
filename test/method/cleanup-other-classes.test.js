// #436: /cleanup's other classes, tool caches, unused container images and old harness-config backups, in the
// same scan and under the same one confirmation as the git classes (#435). The command is an instruction, so
// this suite does what the git-classes suite does: it pins the rules in the command's text, and it runs the
// command's own lines, read out of method/skills/cleanup/SKILL.md, in a throwaway HOME. Every item file there is
// made unreadable (mode 000) and carries a marker: a step that read a file's content would fail or print it.
// The container engine is a stub on the PATH; no real engine, cache or backup of the machine is touched.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { tempDir } from '../helpers/method-home.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const COMMAND = fs.readFileSync(path.join(ROOT, 'method/skills/cleanup/SKILL.md'), 'utf8').replace(/\r\n?/g, '\n');

/** Whitespace collapsed. @param {string} s */
const flat = (s) => s.split(/\s+/).filter(Boolean).join(' ');
/** The `## <heading>` section, whitespace collapsed. @param {string} heading */
const sectionOf = (heading) => {
  const body = COMMAND.split('\n## ' + heading + '\n')[1];
  return body === undefined ? '' : flat(body.split('\n## ')[0]);
};
/** Every code span of a text. @param {string} text */
const spans = (text) => [...text.matchAll(/`([^`]+)`/g)].map((m) => m[1]);
/** The first code span starting with a prefix. @param {string} text @param {string} prefix */
function spanStarting(text, prefix) {
  const hits = spans(text).filter((s) => s.startsWith(prefix));
  assert.equal(hits.length >= 1, true, 'the command names `' + prefix + '…`');
  return hits[0];
}
/** The one code span equal to a text. @param {string} text @param {string} span */
function spanExact(text, span) {
  assert.ok(spans(text).includes(span), 'the command names `' + span + '`');
  return span;
}
/** Split a command span into words as sh would: blanks separate, single quotes group and are removed. @param {string} s */
const words = (s) => [...s.matchAll(/(?:'[^']*'|[^\s'])+/g)].map((m) => m[0].replace(/'([^']*)'/g, '$1'));

const OTHER = sectionOf('The other classes: proof per item');
const SCAN = sectionOf('Scan: read-only after the fetch, per class');
const REMOVE = sectionOf('Remove: re-check each item just before acting');
/** The removal steps of the new classes: from step 3 to the git no-force rule. */
const REMOVE_NEW = (REMOVE.split('3. **For each confirmed cache:**')[1] ?? '').split('Never `--force`, `-f` or `-D`.')[0];
const NEVER = sectionOf('What this command never does');
const PROJECT = 'personal-multi-harness-workstation-configuration';

/** The procedure the command states, as argument vectors with placeholders. */
const STEPS = {
  npmWhere: words(spanStarting(OTHER, 'npm config')),
  npmClean: words(spanStarting(OTHER, 'npm cache')),
  pipWhere: words(spanStarting(OTHER, 'python3 -m pip cache dir')),
  pipClean: words(spanStarting(OTHER, 'python3 -m pip cache purge')),
  goWhere: words(spanStarting(OTHER, 'go env')),
  goClean: words(spanStarting(OTHER, 'go clean')),
  npmSize: words(spanExact(OTHER, 'du -sk CACHE/_cacache')),
  cacheSize: words(spanExact(OTHER, 'du -sk CACHE')),
  engineUp: words(spanStarting(OTHER, 'ENGINE version')),
  dangling: words(spanStarting(OTHER, 'ENGINE image ls')),
  containers: words(spanStarting(OTHER, 'ENGINE ps')),
  containerImage: words(spanStarting(OTHER, 'ENGINE container inspect')),
  imageSize: words(spanStarting(OTHER, 'ENGINE image inspect')),
  imageRemove: words(spanStarting(REMOVE, 'ENGINE image rm')),
  findBackups: words(spanStarting(OTHER, 'find -H ROOT')),
  noJournal: spanStarting(OTHER, '-cmin'),
  sameFs: words(spanStarting(OTHER, 'df -P BACKUP STATE')),
  backupSize: words(spanStarting(OTHER, 'du -sk BACKUP')),
  holdDir: words(spanStarting(REMOVE, 'mkdir -p')),
  holdMode: words(spanStarting(REMOVE, 'chmod 700')),
  hold: words(spanStarting(REMOVE, 'mv -n BACKUP')),
  restore: words(spanStarting(REMOVE, 'mv -n HELD')),
};
/** The caches, in the command's table order. */
const CACHES = [
  { tool: 'npm', where: STEPS.npmWhere, clean: STEPS.npmClean },
  { tool: 'pip', where: STEPS.pipWhere, clean: STEPS.pipClean },
  { tool: 'go', where: STEPS.goWhere, clean: STEPS.goClean },
];
const MARKER = 'CONTENT-MARKER-436';
const IMG = { a: 'a'.repeat(64), b: 'b'.repeat(64), tagged: 'c'.repeat(64) };

test('/cleanup pins the other classes (#436)', () => {
  const all = flat(COMMAND);
  // The same scan and the same one confirmation.
  assert.ok(OTHER.startsWith('Three more classes (#436). Each is scanned, confirmed and removed with the git classes, under the same one confirmation.'));
  for (const row of ['| tool caches | N |', '| unused container images | N |', '| old backups (moved to the hold, not deleted) | N |']) {
    assert.ok(SCAN.includes(row), row);
  }
  assert.ok(sectionOf('Ask the owner, once').includes('One confirmation covers the whole removal.'));
  // Regenerable: a closed list, removed by each tool's own command.
  assert.ok(OTHER.includes('the tool\'s own clean command removes that cache and nothing else. The class is this closed list:'));
  assert.ok(OTHER.includes('| npm | `npm config get cache` | `npm cache clean --force` |'));
  assert.ok(OTHER.includes('| pip | `python3 -m pip cache dir` | `python3 -m pip cache purge` |'));
  assert.ok(OTHER.includes('| Go build cache | `go env GOCACHE` | `go clean -cache` |'));
  assert.ok(OTHER.includes('Any other cache is not in this class.'));
  assert.ok(OTHER.includes('that is not an existing directory, or that is HOME or `/`, has no item'));
  // Unused images: dangling and used by no container; tagged images, the portable suite's included, kept.
  assert.ok(OTHER.includes('An image is removable only when both hold:'));
  assert.ok(OTHER.includes('ENGINE is `podman` when it is on the PATH, otherwise `docker`.'));
  assert.ok(OTHER.includes('A tagged image is never a candidate, so the images of the portable suite (#442) are kept as long as they are tagged.'));
  assert.ok(sectionOf('Remove: re-check each item just before acting').includes('On a container engine, never `-f`, `--force` or a `prune`.'));
  assert.doesNotMatch(all, /ENGINE (image |system )?prune|ENGINE image rm[^`]*(-f\b|--force)|docker (system|image) prune/);
  // Old backups: held, never deleted; never one the newest install run may need; restorable.
  assert.ok(OTHER.includes('**Old backups are held, never deleted.**'));
  assert.ok(OTHER.includes('**The MCP configuration backups are never in this class.**'));
  assert.ok(OTHER.includes('STATE is `$XDG_STATE_HOME` when it is an absolute path, otherwise `~/.local/state`'));
  assert.ok(OTHER.includes('splitting its output on NUL characters.'));
  assert.ok(sectionOf('Report').includes('for each held backup its original path and the file it copies'));
  assert.ok(sectionOf('Report').includes("its `du -sk` before the clean less its `du -sk` after"));
  assert.ok(NEVER.includes('It never forces a git or container removal, never unlocks a worktree and never prunes one. The one forced command it runs is npm\'s cache clean'));
  assert.ok(sectionOf('What nothing enforces').includes("Nothing stops a session running a container engine's `prune`, a forced `image rm` or another tool's cache command: the deny floor lists none of them."));
  assert.ok(OTHER.includes('The roots are HOME with DEPTH 1 (the shell start-up files) and `~/.claude`, `${CODEX_HOME:-~/.codex}` and `~/.kiro` with DEPTH 4.'));
  assert.ok(REMOVE.includes('and check that nothing is at HELD yet.'));
  assert.ok(OTHER.includes('`! -cnewer JOURNAL` selects those.'));
  assert.ok(OTHER.includes('replace `! -cnewer JOURNAL` with `-cmin +1440`'));
  assert.ok(OTHER.includes('a move inside one filesystem is a rename and reads nothing, while a move across filesystems copies the content.'));
  assert.ok(REMOVE.includes('The move is done only when BACKUP is gone and HELD exists'));
  assert.ok(sectionOf('Report').includes('the restore command, `mv -n HELD BACKUP`'));
  assert.ok(NEVER.includes('It never deletes a backup: it moves an old one to the hold, inside one filesystem.'));
  assert.doesNotMatch(OTHER + REMOVE, /`rm |`mv (?!-n )/, 'a backup is moved without overwriting, never removed');
  // No content is read: the rule, and no content-reading command anywhere in the new classes' steps.
  assert.ok(OTHER.includes('**Every step below reads names, sizes and times, never a file\'s content**'));
  assert.ok(NEVER.includes('It never reads a cache file, an image layer or a backup: no `cat`, no `head`, no hash.'));
  // An allowlist: every code span in the new classes' scan, removal and report text is one of the command
  // lines below, each of which reads names, sizes or times, or a non-command token (a name, flag or path).
  const commands = new Set([
    'npm config get cache', 'npm cache clean --force', 'python3 -m pip cache dir', 'python3 -m pip cache purge',
    'go env GOCACHE', 'go clean -cache', 'du -sk CACHE/_cacache', 'du -sk CACHE', 'du -sk BACKUP', 'du -sk WORKTREE', 'du -sk',
    'ENGINE version', 'ENGINE image ls --filter dangling=true --no-trunc --quiet', 'ENGINE ps --all --no-trunc --quiet',
    "ENGINE container inspect --format '{{.Image}}' CONTAINER", "ENGINE image inspect --format '{{.Size}}' IMAGE", 'ENGINE image rm IMAGE',
    spanStarting(OTHER, 'find -H ROOT'), 'df -P BACKUP STATE', 'df -P BACKUP HOME', 'df -P', 'find',
    'mkdir -p HELD_DIR', 'chmod 700 HOLD', 'mv -n BACKUP HELD', 'mv -n HELD BACKUP', 'mhw install', 'mhw mcp render --scan',
  ]);
  const token = /^(?:[-.~$!/{_]|sha256:$|STATE\/|podman$|docker$|prune$|config\.toml$|settings\/mcp\.json$)/;
  const scope = [OTHER, SCAN, REMOVE_NEW, sectionOf('Report')].join(' ');
  assert.deepEqual(spans(scope).filter((x) => !commands.has(x) && !token.test(x)), [],
    'every code span of the new classes is a listed command line or a name, flag or path');
  // Each item is re-checked just before acting.
  for (const s of ['run its location command again right before acting', 'run both image conditions again right before acting',
    'run its `find` line and the `df -P` check again right before acting']) assert.ok(REMOVE.includes(s), s);
});

/** @param {string} p @param {string} text */
function plant(p, text) {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, text + '\n');
  fs.chmodSync(p, 0);
}
/** A pause long enough for two status-change times to differ. @param {number} ms */
const pause = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
/** @param {string} p */
const mode = (p) => fs.lstatSync(p).mode & 0o777;

test('/cleanup removes regenerable caches and unused images, holds old backups, and reads no file content (#436)', {
  skip: (process.platform === 'win32' && 'du, df and POSIX paths') || (process.getuid?.() === 0 && 'root reads a mode-000 file'),
}, (t) => {
  const dir = tempDir('cleanup-other');
  const home = path.join(dir, 'home');
  const bin = path.join(dir, 'bin');
  fs.mkdirSync(home);
  fs.mkdirSync(bin);
  const log = path.join(dir, 'engine.log');
  // The engine stub answers the command's own lines and records every call; it is first on the PATH, so
  // ENGINE resolves to it and no real engine is reached.
  fs.writeFileSync(path.join(bin, 'podman'), [
    '#!/bin/sh',
    'printf "%s\\n" "$*" >> "' + log + '"',
    'case "$*" in',
    '  "version") exit 0 ;;',
    '  "image ls --filter dangling=true --no-trunc --quiet") printf "sha256:' + IMG.a + '\\nsha256:' + IMG.b + '\\n" ;;',
    '  "ps --all --no-trunc --quiet") echo c1 ;;',
    '  "container inspect --format {{.Image}} c1") echo ' + IMG.b + ' ;;',
    '  "image inspect --format {{.Size}} "*) echo 1000 ;;',
    '  "image rm sha256:' + IMG.a + '") exit 0 ;;',
    '  *) exit 9 ;;',
    'esac',
    '',
  ].join('\n'), { mode: 0o755 });
  /** @type {Record<string, string>} */
  const env = { PATH: bin + path.delimiter + (process.env.PATH ?? ''), HOME: home, LANG: 'C', LC_ALL: 'C', GOTOOLCHAIN: 'local', GOFLAGS: '',
    PIP_DISABLE_PIP_VERSION_CHECK: '1', npm_config_update_notifier: 'false' };
  /** Every stdout and stderr a step printed. @type {string[]} */
  const printed = [];
  /** @param {string[]} argv @param {Record<string, string>} [values] */
  const run = (argv, values = {}) => {
    // A placeholder is a whole word or a word's first path segment (`CACHE/_cacache`).
    const [cmd, ...args] = argv.map((w) => values[w] ?? w.replace(/^[A-Z_]+(?=\/)/, (m) => values[m] ?? m));
    const r = spawnSync(String(cmd), args, { cwd: home, env, encoding: 'utf8' });
    printed.push(r.stdout ?? '', r.stderr ?? '');
    return { code: r.status, out: (r.stdout ?? '').trim() };
  };

  // Old backups, written and made unreadable before the newest install run opened its journal file.
  const old = [
    path.join(home, '.zshrc.pmhwc-backup'),
    path.join(home, '.claude', 'settings.json.pmhwc-backup'),
    path.join(home, '.codex', 'config.toml.pmhwc-models-backup'),
    path.join(home, '.kiro', 'settings', 'permissions.yaml.pmhwc-backup.1'),
    path.join(home, '.claude', 'a', 'b', 'c', 'deep.pmhwc-backup'),
  ];
  const outOfScope = [
    path.join(home, '.claude', 'a', 'b', 'c', 'd', 'too-deep.pmhwc-backup'), // below DEPTH 4
    path.join(home, 'projects', 'x.pmhwc-backup'), // HOME is read to DEPTH 1 only
    path.join(home, '.claude', 'settings.json'), // not a backup
    path.join(home, '.claude', 'notes.pmhwc-backupx'), // not a backup name
  ];
  for (const p of [...old, ...outOfScope]) plant(p, MARKER + ' ' + p);
  fs.symlinkSync(old[1], path.join(home, '.claude', 'link.pmhwc-backup')); // a link is never a candidate
  // B1 (PR #659 lens): the MCP configuration backups `mhw mcp render --scan` reads stay where it reads them.
  // The Claude Code one holds a synthetic credential-like key; they are readable, because the scan reads them.
  // Table-driven over all six excluded names: each of the three MCP configuration files, with both suffixes,
  // planted at the root where `mhw mcp render --scan` reads it, before the journal opens (so each would be
  // old if it were not excluded).
  const MCP_FILES = [
    { file: path.join(home, '.claude.json'), empty: '{}\n' }, // HOME, depth 1
    { file: path.join(home, '.codex', 'config.toml'), empty: '' }, // ${CODEX_HOME:-~/.codex}
    { file: path.join(home, '.kiro', 'settings', 'mcp.json'), empty: '{}\n' }, // ~/.kiro/settings
  ];
  const mcpBackups = MCP_FILES.flatMap(({ file }) => ['.pmhwc-backup', '.pmhwc-mcp-policy-backup'].map((suffix) => file + suffix));
  assert.equal(mcpBackups.length, 6);
  for (const p of mcpBackups) {
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, MCP_FILES.find((m) => p.startsWith(m.file + '.'))?.empty ?? '', { mode: 0o600 });
  }
  // The Claude Code backup holds a synthetic credential-like key, which the scan must still see afterwards.
  fs.writeFileSync(mcpBackups[0], '{ "mcpServers": { "svc": { "command": "x", "env": { "SVC_TOKEN": "synthetic-value-436" } } } }\n', { mode: 0o600 });
  // ~/.kiro is a symbolic link to a directory elsewhere: `find -H` follows the root, and only the root.
  fs.renameSync(path.join(home, '.kiro'), path.join(dir, 'kiro-real'));
  fs.symlinkSync(path.join(dir, 'kiro-real'), path.join(home, '.kiro'));
  const mcpScan = () => spawnSync(process.execPath, [path.join(ROOT, 'src/render/mcp.js'), '--scan'],
    { cwd: home, env: { PATH: env.PATH, HOME: home, MHW_NODE: process.execPath }, encoding: 'utf8' });
  const before = mcpScan();
  assert.equal(before.status, 0, before.stderr);
  assert.match(before.stdout, /svc\tenv\.SVC_TOKEN/, 'calibration: the scan sees the credential in the Claude Code backup');
  // Caches: npm's real cache layout, unreadable files inside.
  const npmEntry = path.join(home, '.npm', '_cacache', 'content-v2', 'sha512', 'ab', 'cd', 'entry');
  plant(npmEntry, MARKER + ' npm');
  pause(50);
  const state = path.join(home, '.local', 'state');
  const journal = path.join(state, PROJECT, 'journal');
  fs.mkdirSync(journal, { recursive: true, mode: 0o700 });
  fs.writeFileSync(path.join(journal, '20261209T000000000Z-1.jsonl'), '', { mode: 0o600 });
  pause(50);
  // A backup the newest install run wrote: its roll-back may need it, so it is never old.
  const fresh = path.join(home, '.claude', 'fresh.pmhwc-backup');
  plant(fresh, MARKER + ' fresh');

  // Scan, tool caches. pip and Go take part where this machine has them, each in the throwaway HOME.
  const has = (/** @type {string[]} */ argv) => spawnSync(String(argv[0]), argv.slice(1), { cwd: home, env, encoding: 'utf8' }).status === 0;
  /** @type {{tool: string, cache: string, clean: string[], seeded: string}[]} */
  const caches = [];
  for (const c of CACHES) {
    if (c.tool === 'pip' && !has(['python3', '-m', 'pip', '--version'])) continue;
    if (c.tool === 'go' && !has(['go', 'version'])) continue;
    const where = run(c.where);
    assert.equal(where.code === 0 && where.out !== '', true, c.tool + ' names its cache');
    const cache = where.out.split('\n').pop() ?? '';
    const seeded = c.tool === 'npm' ? npmEntry
      : c.tool === 'pip' ? path.join(cache, 'http-v2', 'a', 'b', 'entry') : path.join(cache, 'ab', 'abcd-d');
    if (c.tool !== 'npm') plant(seeded, MARKER + ' ' + c.tool);
    assert.ok(fs.statSync(cache).isDirectory() && cache !== home && cache !== '/', c.tool + ': an existing directory, not HOME');
    assert.ok(cache.startsWith(home + path.sep), c.tool + ' resolves its cache inside the throwaway HOME: ' + cache);
    assert.equal(run(c.tool === 'npm' ? STEPS.npmSize : STEPS.cacheSize, { CACHE: cache }).code, 0, c.tool + ' size');
    caches.push({ tool: c.tool, cache, clean: c.clean, seeded });
  }
  assert.ok(caches.some((c) => c.tool === 'npm'), 'npm takes part');
  t.diagnostic('caches exercised: ' + caches.map((c) => c.tool).join(', '));

  // Scan, container images.
  assert.equal(run(STEPS.engineUp, { ENGINE: 'podman' }).code, 0);
  const bare = (/** @type {string} */ id) => id.replace(/^sha256:/, '');
  const inUse = () => run(STEPS.containers, { ENGINE: 'podman' }).out.split('\n').filter(Boolean)
    .map((c) => bare(run(STEPS.containerImage, { ENGINE: 'podman', CONTAINER: c }).out));
  const removableImages = () => run(STEPS.dangling, { ENGINE: 'podman' }).out.split('\n').filter(Boolean)
    .filter((id) => !inUse().includes(bare(id)));
  const images = removableImages();
  for (const id of images) assert.equal(run(STEPS.imageSize, { ENGINE: 'podman', IMAGE: id }).code, 0);

  // Scan, old backups.
  const findOld = () => {
    const roots = [[home, '1'], [path.join(home, '.claude'), '4'], [path.join(home, '.codex'), '4'], [path.join(home, '.kiro'), '4']];
    return roots.filter(([r]) => fs.existsSync(r)).flatMap(([r, depth]) => {
      const f = run(STEPS.findBackups, { ROOT: r, DEPTH: depth, JOURNAL: journal });
      assert.equal(f.code, 0, 'find in ' + r);
      return f.out.split('\0').filter(Boolean);
    });
  };
  const mount = (/** @type {string} */ line) => line.trim().split(/\s+/).slice(5).join(' ');
  const sameFs = (/** @type {string} */ b) => {
    const d = run(STEPS.sameFs, { BACKUP: b, STATE: fs.existsSync(state) ? state : home });
    const lines = d.out.split('\n');
    return d.code === 0 && lines.length === 3 && mount(lines[1]) === mount(lines[2]);
  };
  const backups = findOld().filter(sameFs);
  assert.deepEqual([...backups].sort(), [...old].sort(), 'exactly the old backups in scope are listed');
  for (const b of backups) assert.equal(run(STEPS.backupSize, { BACKUP: b }).code, 0);

  // The owner confirmed every listed item. Remove, re-checking each item just before acting.
  for (const c of caches) {
    const again = run(CACHES.find((x) => x.tool === c.tool)?.where ?? []);
    assert.equal(again.out.split('\n').pop(), c.cache);
    assert.equal(run(c.clean).code, 0, c.tool + ' clean');
    assert.equal(fs.existsSync(c.seeded), false, c.tool + ': the cache entry is gone');
    if (c.tool === 'npm') assert.equal(fs.existsSync(path.join(c.cache, '_cacache')), false, 'npm: the measured directory is what the clean removed');
  }
  for (const id of images) {
    if (!removableImages().includes(id)) continue;
    assert.equal(run(STEPS.imageRemove, { ENGINE: 'podman', IMAGE: id }).code, 0);
  }
  const hold = path.join(state, PROJECT, 'cleanup-hold', '20261209T120000Z');
  for (const b of backups) {
    assert.ok(findOld().includes(b) && sameFs(b));
    const held = hold + b;
    assert.equal(fs.existsSync(held), false);
    assert.equal(run(STEPS.holdDir, { HELD_DIR: path.dirname(held) }).code, 0);
    assert.equal(run(STEPS.holdMode, { HOLD: hold }).code, 0);
    assert.equal(run(STEPS.hold, { BACKUP: b, HELD: held }).code, 0);
    assert.equal(fs.existsSync(b), false, 'moved: ' + b);
    assert.equal(mode(held), 0, 'held unchanged, still unreadable: ' + held);
  }

  // B1: the MCP backups were never listed, are still in place, and the scan still sees the credential.
  for (const p of mcpBackups) {
    assert.ok(!backups.includes(p), 'never listed: ' + p);
    assert.ok(fs.existsSync(p) && !fs.existsSync(hold + p), 'still in place after the hold step: ' + p);
  }
  const after = mcpScan();
  assert.equal(after.status, 0, after.stderr);
  assert.match(after.stdout, /svc\tenv\.SVC_TOKEN/, 'the scan still sees the credential after /cleanup');
  // No file content was read: every item was unreadable and every step succeeded, and nothing printed the marker.
  assert.deepEqual(printed.filter((t) => t.includes(MARKER)), [], 'no step printed a file\'s content');
  // Images: only the dangling one no container uses was removed, unforced; the tagged one was never named.
  const calls = fs.readFileSync(log, 'utf8');
  assert.match(calls, new RegExp('^image rm sha256:' + IMG.a + '$', 'm'));
  assert.doesNotMatch(calls, new RegExp('image rm [^\\n]*' + IMG.b));
  assert.doesNotMatch(calls, /prune|(^|\s)(-f|--force)(\s|$)|system /m);
  assert.doesNotMatch(calls, new RegExp(IMG.tagged));
  // Kept: everything out of scope, the link and the backup the newest run wrote.
  for (const p of [...outOfScope, fresh]) assert.equal(mode(p), 0, 'kept: ' + p);
  assert.ok(fs.lstatSync(path.join(home, '.claude', 'link.pmhwc-backup')).isSymbolicLink());
  // The hold is owner-only and restorable, content intact.
  assert.equal(mode(hold), 0o700);
  const back = old[1];
  assert.equal(run(STEPS.restore, { HELD: hold + back, BACKUP: back }).code, 0);
  fs.chmodSync(back, 0o600);
  assert.equal(fs.readFileSync(back, 'utf8'), MARKER + ' ' + back + '\n', 'restored as it was');
});

test('/cleanup old-backup rule calibrated: without the journal reference, a fresh backup would be held (#436)', {
  skip: (process.platform === 'win32' && 'POSIX find') || (process.getuid?.() === 0 && 'root'),
}, () => {
  // The reference is what keeps the newest run's backups: the same find without it lists a fresh backup,
  // and the documented no-journal form (-cmin +1440) keeps it.
  const dir = tempDir('cleanup-calib');
  const b = path.join(dir, 'x.pmhwc-backup');
  plant(b, MARKER);
  const withoutRef = STEPS.findBackups.filter((w, i, a) => !(w === '!' && a[i + 1] === '-cnewer') && !(w === '-cnewer' || a[i - 1] === '-cnewer'));
  const noJournalForm = words(spanStarting(OTHER, 'find -H ROOT').replace('! -cnewer JOURNAL', STEPS.noJournal));
  const go = (/** @type {string[]} */ argv) => spawnSync(String(argv[0]), argv.slice(1).map((w) => ({ ROOT: dir, DEPTH: '1' })[w] ?? w), { encoding: 'utf8' }).stdout.replace(/\0/g, '\n').trim();
  assert.equal(go(withoutRef), b, 'calibration: without the reference the fresh backup is listed');
  assert.equal(go(noJournalForm), '', 'the no-journal form keeps a backup changed in the last day');
});
