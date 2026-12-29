// The fixed-pattern check (#588): src/hooks/pattern-check.js run as the agent harnesses run it, one JSON
// payload on stdin, per harness payload shape, block and pass. The outbound half runs against throwaway git
// repositories (global and system configuration off) whose remote-tracking refs are written with
// update-ref, so nothing is ever pushed. Every fixture is assembled at run time (J), so this file carries no
// literal finding. The mutation checks for each assertion are recorded in the pull request.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { J } from '../clean/corpus.js';
import { which } from '../helpers/home.js';
import { fixtureGit, fixtureRepo } from '../helpers/fixture-git.js';
import { Readable } from 'node:stream';
import { simpleCommands, actionsOf, pushRevisions, bodyFiles, addedBlocks, patchPath, headerPath, run, withoutCommandAttribution, preToolCheck, loadConfig } from '../../src/hooks/pattern-check.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SCRIPT = path.join(ROOT, 'src', 'hooks', 'pattern-check.js');
const PHW = path.join(ROOT, 'bin', 'phw.js');
const GIT = which('git');
const TOKEN = J('gh', 'p_', 'A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8');
const EMAIL = J('synthetic.person', '@', 'fixture-mail.dev');
const VENDOR = J('noreply', '@', 'anthropic.com');
const BASE = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'phw-588-')));
after(() => fs.rmSync(BASE, { recursive: true, force: true }));

/** Run the script with one payload. @param {string[]} args @param {unknown} payload @param {Record<string, string>} [env] */
function hook(args, payload, env = {}) {
  const p = spawnSync(process.execPath, [SCRIPT, ...args], {
    input: typeof payload === 'string' ? payload : JSON.stringify(payload), encoding: 'utf8',
    env: { PATH: process.env.PATH || '', HOME: path.join(BASE, 'nohome'), ...(process.env.SystemRoot ? { SystemRoot: process.env.SystemRoot } : {}), ...env },
    timeout: 30000,
  });
  return { code: p.status, stdout: p.stdout, stderr: p.stderr };
}

// ------------------------------------------------------------------------------------------- prompt

test('prompt: a synthetic token blocks, with a redacted copy and never the token', () => {
  const prompt = 'please use ' + TOKEN + ' for the call';
  const c = hook(['prompt', '--harness', 'claude'], { session_id: 's', hook_event_name: 'UserPromptSubmit', prompt });
  assert.equal(c.code, 0);
  const cj = JSON.parse(c.stdout);
  assert.equal(cj.decision, 'block');
  assert.deepEqual(cj.hookSpecificOutput, { hookEventName: 'UserPromptSubmit', suppressOriginalPrompt: true });
  assert.match(cj.reason, /credential in this prompt/);
  assert.match(cj.reason, /please use \[REDACTED:credential\] for the call/);
  assert.ok(!c.stdout.includes(TOKEN) && !c.stderr.includes(TOKEN));
});

test('prompt: a clean prompt passes silently, and the --harness value changes nothing', () => {
  for (const harness of ['claude', 'any-other']) {
    const r = hook(['prompt', '--harness', harness], { prompt: 'a clean prompt about git push and ' + J('example', '@', 'example.com') });
    assert.deepEqual(r, { code: 0, stdout: '', stderr: '' }, harness);
    assert.equal(JSON.parse(hook(['prompt', '--harness', harness], { prompt: TOKEN }).stdout).decision, 'block', harness);
  }
});

test('prompt: an e-mail address blocks; a term category is not this hook\'s', () => {
  const r = hook(['prompt', '--harness', 'claude'], { prompt: 'write to ' + EMAIL });
  assert.match(JSON.parse(r.stdout).reason, /email in this prompt/);
  // A health code is a pattern of a term category (health), left to `phw hook prompt`.
  assert.deepEqual(hook(['prompt', '--harness', 'claude'], { prompt: J('CID F', '32.1') + ' only' }), { code: 0, stdout: '', stderr: '' });
});

test('prompt: a payload that cannot be read is said, and passes', () => {
  const c = hook(['prompt', '--harness', 'claude'], 'not json');
  assert.equal(c.code, 0);
  assert.match(JSON.parse(c.stdout).systemMessage, /NOT checked/);
});

test('prompt: the configured block_categories and notices apply', () => {
  const conf = path.join(BASE, 'clipboard.conf');
  fs.writeFileSync(conf, 'block_categories=credential\nnotice_blocked=BLOQUEADO {categories}\n');
  assert.deepEqual(hook(['prompt', '--harness', 'claude', '--config', conf], { prompt: 'write to ' + EMAIL }), { code: 0, stdout: '', stderr: '' });
  assert.match(JSON.parse(hook(['prompt', '--harness', 'claude', '--config', conf], { prompt: TOKEN }).stdout).reason, /^BLOQUEADO credential/);
});

test('the check is the only prompt hook since #600: it blocks in every session, and the deferral flag is gone', () => {
  const payload = { prompt: 'key ' + TOKEN + ' and ' + EMAIL };
  // The paste wrapper's session marker silences nothing: `phw hook prompt`, which let a wrapped session's
  // prompts through, left the CLI, and the check blocks what is typed there as everywhere else.
  for (const marker of /** @type {Array<Record<string, string>>} */ ([{}, { PMHWC_PASTE_WRAPPER: '1' }])) {
    assert.match(hook(['prompt', '--harness', 'claude'], payload, marker).stdout, /"decision": "block"/, JSON.stringify(marker));
  }
  // --defer-to-paste-filter is an unknown argument now: refused with the usage error, never a silent pass.
  const r = hook(['prompt', '--harness', 'claude', '--defer-to-paste-filter'], payload);
  assert.equal(r.code, 2);
  assert.match(r.stderr, /unknown or incomplete argument: --defer-to-paste-filter/);
  // And phw itself no longer answers a hook: `phw hook prompt` is an unknown command.
  const o = spawnSync(process.execPath, [PHW, 'hook', 'prompt', '--harness', 'claude'], { input: JSON.stringify(payload), encoding: 'utf8', env: { PATH: process.env.PATH || '', HOME: path.join(BASE, 'nohome') } });
  assert.equal(o.status, 2);
  assert.equal(o.stdout, '');
  assert.ok(!o.stderr.includes(TOKEN));
});

// ------------------------------------------------------------------------------------------- parsing

test('the command reading finds git push (with -C, -c and wrappers) and gh pr create, and nothing else', () => {
  assert.deepEqual(simpleCommands("a 'b c' \"d\\\"e\" f\\ g; h && i | j"), [['a', 'b c', 'd"e', 'f g'], ['h'], ['i'], ['j']]);
  const cwd = path.resolve('/w');
  const at = (/** @type {string} */ p) => path.resolve(cwd, p);
  assert.deepEqual(actionsOf('git push', cwd), [{ kind: 'push', dir: cwd, gitDir: null, args: [] }]);
  assert.deepEqual(actionsOf('git -C repo -c a=b push origin HEAD', cwd), [{ kind: 'push', dir: at('repo'), gitDir: null, args: ['origin', 'HEAD'] }]);
  assert.deepEqual(actionsOf('cd x && FOO=1 env -i git -C "/abs dir" push', cwd)[0].dir, path.resolve('/abs dir'));
  assert.deepEqual(actionsOf('gh pr create --base rc/next --body-file b.md', cwd), [{ kind: 'pr', dir: cwd, args: ['--base', 'rc/next', '--body-file', 'b.md'] }]);
  assert.deepEqual(actionsOf('gh --repo o/r pr create -t x', cwd)[0].kind, 'pr');
  assert.deepEqual(actionsOf('git log --oneline', cwd), []);
  assert.deepEqual(actionsOf('gh pr view 3', cwd), []);
  assert.deepEqual(actionsOf('echo "$(git push)"', cwd), [{ kind: 'push', dir: cwd, gitDir: null, args: [] }], 'the text-level trigger');
  assert.deepEqual(pushRevisions(['-u', 'origin', 'feat', '+a:b', ':gone']), ['feat', 'a']);
  assert.deepEqual(pushRevisions(['origin']), ['HEAD']);
  assert.deepEqual(pushRevisions(['--all', 'origin']), ['--branches']);
  assert.deepEqual(bodyFiles(['--body-file', 'a', '-Fb', '--body-file=c', '-F', '-'], cwd), [at('a'), at('b'), at('c')]);
});

test('an option with no value at the end of a git command is read without failing (Sonar: the !== undefined that read as always true)', () => {
  const cwd = path.resolve('/w');
  // A trailing -C or --git-dir has no value: before #588's fix the missing word reached path.resolve and threw.
  assert.deepEqual(actionsOf('git -C', cwd), []);
  assert.deepEqual(actionsOf('git --git-dir', cwd), []);
  assert.deepEqual(actionsOf('git push origin main; git -C', cwd), [{ kind: 'push', dir: cwd, gitDir: null, args: ['origin', 'main'] }]);
  // With its value, each still applies; an attached value too.
  assert.deepEqual(actionsOf('git --git-dir .g -C r push', cwd), [{ kind: 'push', dir: path.resolve(cwd, 'r'), gitDir: path.resolve(cwd, '.g'), args: [] }]);
  assert.deepEqual(actionsOf('git -C=r push', cwd), [{ kind: 'push', dir: path.resolve(cwd, 'r'), gitDir: null, args: [] }]);
});

test('a backslash that ends the command text escapes nothing (Sonar: the !== undefined that read as always true)', () => {
  assert.deepEqual(simpleCommands('git push origin\\'), [['git', 'push', 'origin']]);
  assert.deepEqual(simpleCommands('\\'), []);
  // A backslash before a newline continues the line; before anything else it keeps that character.
  assert.deepEqual(simpleCommands('git \\\npush a\\ b'), [['git', 'push', 'a b']]);
});

test('the patch reader cuts trailing tabs in linear time (no backtracking on attacker-controlled commit text)', () => {
  assert.equal(patchPath('b/f.txt\t\t'), 'f.txt');
  assert.equal(patchPath('"b/a b"\t'), 'a b');
  assert.equal(patchPath('/dev/null'), null);
  assert.equal(headerPath('diff --git a/x b/x'), 'x');
  assert.equal(headerPath('diff --git "a/x y" "b/x y"'), 'x y');
  assert.equal(headerPath('diff --git weird'), null);
  // 100 000 tabs followed by one more character: a trailing-tab regular expression backtracks over each
  // start position (seconds); a scan is microseconds.
  const evil = '+++ b/f' + '\t'.repeat(100000) + 'x';
  const t0 = process.hrtime.bigint();
  const blocks = addedBlocks('diff --git a/f b/f\n' + evil + '\n@@ -0,0 +1 @@\n+line\n');
  const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  assert.equal(blocks.length, 1);
  assert.ok(ms < 500, 'took ' + ms + ' ms');
});

// ------------------------------------------------------------------------------------------- outbound

const g = fixtureGit(GIT || 'git', path.join(BASE, 'nohome'));
/** @param {string} name @param {Array<{ file?: string, text?: string, message: string }>} unpushed */
const repo = (name, unpushed) => fixtureRepo(g, BASE, name, unpushed);

/** The pre-tool payload for a command run in cwd. @param {string} command @param {string} cwd */
const toolPayload = (command, cwd) => ({ session_id: 's', hook_event_name: 'PreToolUse', cwd, tool_name: 'Bash', tool_input: { command, description: 'd' } });
const PRE = ['pre-tool', '--harness', 'claude'];
// The outbound half runs from POSIX hooks only: on Windows outside WSL no hook is registered (#588; #606, ADR-0055), so these cases are POSIX.
const skipGit = (!GIT && 'git is not on PATH') || (process.platform === 'win32' && 'Windows carries no hook (#588)');

test('pre-tool: a token in an unpushed commit\'s added line blocks git push', { skip: skipGit }, () => {
  const r = repo('token-line', [{ file: 'config.txt', text: 'one\ntoken=' + TOKEN + '\n', message: 'add config' }]);
  const short = g(r, ['rev-parse', '--short', 'HEAD']).trim();
  const out = hook(PRE, toolPayload('git push origin main', r));
  assert.equal(out.code, 2);
  assert.equal(out.stdout, '');
  assert.match(out.stderr, new RegExp('  ' + short + ':config.txt:2: credential, \\d+ chars'));
  assert.ok(!out.stderr.includes(TOKEN));
});

test('pre-tool: an e-mail address in an unpushed commit\'s message blocks git push', { skip: skipGit }, () => {
  const r = repo('email-message', [{ message: 'fix\n\nreported by ' + EMAIL }]);
  const out = hook(PRE, toolPayload('git push', r));
  assert.equal(out.code, 2);
  assert.match(out.stderr, /:message: email, \d+ chars/);
});

test('pre-tool: git -C <dir> push is checked in <dir>, from any working directory', { skip: skipGit }, () => {
  const r = repo('dash-c', [{ file: 'a.txt', text: TOKEN + '\n', message: 'a' }]);
  const elsewhere = repo('dash-c-clean', []);
  const out = hook(PRE, toolPayload('git -C ' + r + ' push origin main', elsewhere));
  assert.equal(out.code, 2);
  assert.match(out.stderr, /:a\.txt:1: credential/);
  // The same command against the clean repository passes.
  assert.deepEqual(hook(PRE, toolPayload('git -C ' + elsewhere + ' push', r)), { code: 0, stdout: '', stderr: '' });
});

test('pre-tool: a clean push passes; a pushed commit, the attribution trailer and a non-push command are not findings', { skip: skipGit }, () => {
  const r = repo('clean', [{ message: 'feat: x\n\nCo-Authored-By: Claude <' + VENDOR + '>' }]);
  assert.deepEqual(hook(PRE, toolPayload('git push -u origin main', r)), { code: 0, stdout: '', stderr: '' });
  // A finding already on the remote-tracking ref is not sent again.
  const sent = repo('already-sent', [{ file: 'x.txt', text: TOKEN + '\n', message: 'x' }]);
  g(sent, ['update-ref', 'refs/remotes/origin/main', 'HEAD']);
  fs.writeFileSync(path.join(sent, 'y.txt'), 'clean\n');
  g(sent, ['add', '.']);
  g(sent, ['commit', '-q', '-m', 'y']);
  assert.deepEqual(hook(PRE, toolPayload('git push', sent)), { code: 0, stdout: '', stderr: '' });
  // Not an outbound act: passes even over a dirty history.
  const dirty = repo('not-push', [{ file: 'z.txt', text: TOKEN + '\n', message: 'z' }]);
  assert.deepEqual(hook(PRE, toolPayload('git log --oneline', dirty)), { code: 0, stdout: '', stderr: '' });
  assert.deepEqual(hook(PRE, { hook_event_name: 'PreToolUse', cwd: dirty, tool_name: 'Read', tool_input: { file_path: 'z.txt' } }), { code: 0, stdout: '', stderr: '' });
});

test('pre-tool: gh pr create is checked in its text, its body file and the commits it may push', { skip: skipGit }, () => {
  const r = repo('pr', []);
  const text = hook(PRE, toolPayload('gh pr create --title t --body "mail ' + EMAIL + '"', r));
  assert.equal(text.code, 2);
  assert.match(text.stderr, /  command:1: email/);
  fs.writeFileSync(path.join(r, 'body.md'), 'line\nkey ' + TOKEN + '\n');
  const body = hook(PRE, toolPayload('gh pr create --base main --body-file body.md', r));
  assert.equal(body.code, 2);
  assert.match(body.stderr, /body\.md:2: credential/);
  fs.writeFileSync(path.join(r, 'clean.md'), 'a clean body\n');
  assert.deepEqual(hook(PRE, toolPayload('gh pr create --body-file clean.md', r)), { code: 0, stdout: '', stderr: '' });
  const dirty = repo('pr-dirty', [{ file: 'k.txt', text: TOKEN + '\n', message: 'k' }]);
  assert.equal(hook(PRE, toolPayload('gh pr create --fill', dirty)).code, 2);
});

test('pre-tool: a check that cannot run blocks the outbound act (fail closed) and says why', { skip: skipGit }, () => {
  const r = repo('no-git', [{ message: 'clean' }]);
  const out = hook(PRE, toolPayload('git push', r), { PATH: '/nonexistent' });
  assert.equal(out.code, 2);
  assert.match(out.stderr, /could not run \(GitNotFound\)/);
  const bad = hook(PRE, 'not json');
  assert.equal(bad.code, 2);
  assert.match(bad.stderr, /could not run/);
});

// ------------------------------------------------------------------------------------------- the trailer in a command (#724)

// The attribution trailer typed inline (-m, a heredoc, bash -lc) beside git push: only the exact listed address,
// after a Co-Authored-By: that starts a line or comes right after a quote (#877), inside <…>, followed by a
// quote, a ) or the end of the line, is exempt. Called directly (exported functions), never through an installed
// hook; the #877 entry-point test runs the plugin's push-check.js as a child process.
const VENDOR2 = J('noreply', '@', 'openai.com');
const TRAILER = 'Co-Authored-By: Claude Opus 5.5 <' + VENDOR + '>';

test('#724: withoutCommandAttribution cuts only the exact address token, and only in the trailer shape', () => {
  const cut = 'Co-Authored-By: Claude Opus 5.5 <>';
  /** @type {Array<[string, string]>} accepted: [command, expected text] */
  const accepted = [
    ['git commit -m "feat: x\n\n' + TRAILER + '" && git push', 'git commit -m "feat: x\n\n' + cut + '" && git push'],
    ["bash -lc 'git commit -m \"x\n\n" + TRAILER + "\" && git push'", "bash -lc 'git commit -m \"x\n\n" + cut + "\" && git push'"],
    ["git commit -F - <<'EOF'\nfeat: x\n\n" + TRAILER + '\nEOF\ngit push', "git commit -F - <<'EOF'\nfeat: x\n\n" + cut + '\nEOF\ngit push'],
    ['x\n' + TRAILER + ')', 'x\n' + cut + ')'],
    ['x\n' + TRAILER + " \t'", 'x\n' + cut + " \t'"],
    ['x\nco-authored-by: Codex <' + VENDOR2 + '>"', 'x\nco-authored-by: Codex <>"'],
  ];
  for (const [cmd, want] of accepted) assert.equal(withoutCommandAttribution(cmd), want, JSON.stringify(cmd));
  // Not the trailer shape, or not the exact token: the text is unchanged, so the address is still scanned.
  const unchanged = [
    'git commit -m "see ' + TRAILER + '"', // in the middle of a text
    'git commit -m " ' + TRAILER + '"', // indented inside the quote
    'x\n ' + TRAILER, // indented
    'x\nCo-Authored-By: <' + VENDOR + '>', // no name
    'x\nCo-Authored-By:  \t <' + VENDOR + '>', // a blank name
    'x\nCo-Authored-By: C <x' + VENDOR + '>', // a prefix on the token
    'x\nCo-Authored-By: C <' + VENDOR + '.evil.dev>', // a suffix on the token
    'x\nCo-Authored-By: C <' + VENDOR + '> and more', // text after the address
    'x\nCo-Authored-By: C <' + VENDOR + '>x', // a character after >
    'x\nCo-Authored-By: C <' + EMAIL + '>', // another address
    'x\nSigned-off-by: C <' + VENDOR + '>', // another trailer
    'x\nCo-Authored-By C <' + VENDOR + '>', // no colon
  ];
  for (const cmd of unchanged) assert.equal(withoutCommandAttribution(cmd), cmd, JSON.stringify(cmd));
});

test('#724: preToolCheck passes the inline trailer beside git push and still refuses any real address', { skip: skipGit }, () => {
  const r = repo('trailer-inline', [{ message: 'clean' }]);
  const conf = loadConfig(null, {});
  const env = { PATH: process.env.PATH || '', HOME: path.join(BASE, 'nohome'), GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
  /** @param {string} command */
  const check = (command) => preToolCheck(conf, Buffer.from(JSON.stringify(toolPayload(command, r))), env);
  const pass = { stdout: '', stderr: '', code: 0 };
  // Since #725 a git commit and a push in one call are refused before the command text is scanned, so the
  // inline trailer reaches the scan beside a push through a message that creates no commit: git tag -a.
  // -m, a heredoc and bash -lc, each with git push in the same call.
  assert.deepEqual(check('git tag -a v1 -m "feat: x\n\n' + TRAILER + '" && git push'), pass);
  assert.deepEqual(check("git tag -a v1 -F - <<'EOF'\nfeat: x\n\n" + TRAILER + '\nEOF\ngit push'), pass);
  assert.deepEqual(check("bash -lc 'git tag -a v1 -m \"feat: x\n\n" + TRAILER + "\" && git push'"), pass);
  // Changed on purpose by #877: the trailer as the first thing inside its own -m was refused under #724.
  assert.deepEqual(check('git tag -a v1 -m "' + TRAILER + '" && git push'), pass);
  // The commit forms #724 was written for are #725's split refusal now, trailer or not.
  for (const cmd of [
    'git commit -m "feat: x\n\n' + TRAILER + '" && git push',
    "git commit -F - <<'EOF'\nfeat: x\n\n" + TRAILER + '\nEOF\ngit push',
    "bash -lc 'git commit -m \"feat: x\n\n" + TRAILER + "\" && git push'",
  ]) {
    const out = check(cmd);
    assert.equal(out.code, 2, JSON.stringify(cmd));
    assert.match(out.stderr, /creates a commit and pushes in one call/);
  }
  /** @type {Array<[string, RegExp]>} refused: [command, where the finding is] */
  const refused = [
    ['git tag -a v1 -m "feat: x\n\nCo-Authored-By: ' + EMAIL + ' <' + VENDOR + '>" && git push', /command:3: email/], // the name part
    ['git tag -a v1 -m "feat: x\n\nCo-Authored-By: C <' + EMAIL + '>" && git push', /command:3: email/],
    ['git tag -a v1 -m "feat: x ' + EMAIL + '\n\n' + TRAILER + '" && git push', /command:1: email/],
    ['git tag -a v1 -m "feat: x\n\nCo-Authored-By: C <x' + VENDOR + '>" && git push', /command:3: email/],
    ['git tag -a v1 -m "see ' + TRAILER + '" && git push', /command:1: email/],
  ];
  for (const [cmd, where] of refused) {
    const out = check(cmd);
    assert.equal(out.code, 2, JSON.stringify(cmd));
    assert.match(out.stderr, where);
    assert.ok(!out.stderr.includes(EMAIL) && !out.stderr.includes(VENDOR));
  }
});

// ------------------------------------------------------------------------------------- the trailer after a quote (#877)

test('#877: withoutCommandAttribution cuts the address of a trailer that starts right after a quote', () => {
  const cut = 'Co-Authored-By: Claude Opus 5.5 <>';
  for (const [before, end] of [['-m "', '"'], ["-m '", "'"], ['--message="', '"'], ['--trailer "', '"']]) {
    assert.equal(withoutCommandAttribution('git commit ' + before + TRAILER + end), 'git commit ' + before + cut + end, before);
  }
  const lower = 'git commit -m "co-authored-by: Codex <';
  assert.equal(withoutCommandAttribution(lower + VENDOR2 + '>"'), lower + '>"');
  // Accepted by #877: a quote inside a message is a quote too. Only a listed address leaves the scan.
  assert.equal(withoutCommandAttribution('git commit -m "a \'b\'' + TRAILER + '"'), 'git commit -m "a \'b\'' + cut + '"');
  // Right after a quote, everything else about the shape still holds: the text is unchanged.
  for (const body of [
    'Co-Authored-By: <' + VENDOR + '>', // no name
    'Co-Authored-By:  \t <' + VENDOR + '>', // a blank name
    'Signed-off-by: C <' + VENDOR + '>', // another trailer's key
    'Co-Authored-By: C <x' + VENDOR + '>', // a prefix on the token
    'Co-Authored-By: C <' + VENDOR + '.evil.dev>', // a suffix on the token
    'Co-Authored-By: C <' + EMAIL + '>', // another address
    'Co-Authored-By: C <' + VENDOR + '> and more', // text after the address
  ]) {
    for (const q of ['"', "'"]) {
      const cmd = 'git commit -m ' + q + body + q;
      assert.equal(withoutCommandAttribution(cmd), cmd, JSON.stringify(cmd));
    }
  }
});

test('#877: the name stops before another co-authored-by:, whatever its length', () => {
  const tail = ' <' + VENDOR + '>"';
  const open = '-m "Co-Authored-By: ';
  // The two sides of the stop. A long name is still a name; a name that holds the key, in any case, is not cut.
  const long = 'a'.repeat(5000);
  assert.equal(withoutCommandAttribution(open + long + tail), open + long + ' <>"');
  for (const name of ['see Co-Authored-By: C', 'x co-authored-by: y']) {
    for (const cmd of [open + name + tail, 'x\nCo-Authored-By: ' + name + tail]) {
      assert.equal(withoutCommandAttribution(cmd), cmd, JSON.stringify(cmd));
    }
  }
  // The key with no colon is not the key, and a trailer quoted inside such a name is read by itself.
  assert.equal(withoutCommandAttribution(open + 'co-authored-by C' + tail), open + 'co-authored-by C <>"');
  assert.equal(withoutCommandAttribution(open + 'a "Co-Authored-By: C' + tail), open + 'a "Co-Authored-By: C <>"');
});

test('#877: a long line of quoted trailer keys is read in linear time', () => {
  // 512 KB with no <. Linear: a few milliseconds. With the name running to the end of the line: several seconds.
  const unit = '"Co-Authored-By: a ';
  const line = unit.repeat(Math.ceil((512 * 1024) / unit.length));
  const started = Date.now();
  assert.equal(withoutCommandAttribution(line), line);
  const took = Date.now() - started;
  assert.ok(took < 2000, took + ' ms');
});

test('#877: the plugin entry point passes the trailer after a quote, with and without a repository, and nothing wider', { skip: skipGit }, () => {
  const inside = repo('trailer-quoted', [{ message: 'clean' }]);
  const outside = path.join(BASE, 'trailer-outside');
  fs.mkdirSync(outside);
  const env = { PATH: process.env.PATH || '', HOME: path.join(BASE, 'nohome'), GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
  /** @param {string} command @param {string} cwd */
  const check = (command, cwd) => {
    const p = spawnSync(process.execPath, [path.join(ROOT, 'src', 'plugin', 'push-check.js')], { input: JSON.stringify(toolPayload(command, cwd)), env, encoding: 'utf8', timeout: 30000 });
    return { code: p.status, stderr: p.stderr };
  };
  // A word with $ keeps the commit outside quotesOnly, and "push" in the title brings it to the scan.
  const commit = 'cd $D && git commit -m "probe the push check" ';
  const passing = [
    commit + '-m "' + TRAILER + '"',
    commit + "-m '" + TRAILER + "'",
    commit + '--message="' + TRAILER + '"',
    commit + '--trailer "' + TRAILER + '"',
    'cd $D && git commit push.md -m "' + TRAILER + '"',
    'git tag -a v1 -m "' + TRAILER + '" && git push',
  ];
  for (const cmd of passing) {
    for (const cwd of [inside, outside]) assert.deepEqual(check(cmd, cwd), { code: 0, stderr: '' }, JSON.stringify(cmd) + ' ' + path.basename(cwd));
  }
  // A commit and a push in one call: the address is no longer the reason. Inside a repository the split refusal stays.
  const both = 'git commit -m "x" -m "' + TRAILER + '" && git push';
  assert.deepEqual(check(both, outside), { code: 0, stderr: '' });
  const split = check(both, inside);
  assert.equal(split.code, 2);
  assert.match(split.stderr, /creates a commit and pushes in one call/);
  const refused = [
    commit + '-m "Co-Authored-By: ' + EMAIL + ' <' + VENDOR + '>"', // the name part
    commit + '-m "Co-Authored-By: C <' + EMAIL + '>"',
    commit + '-m "' + EMAIL + '" -m "' + TRAILER + '"',
    commit + '-m "see ' + TRAILER + '"',
    commit + '-m " ' + TRAILER + '"',
    commit + '-m "Co-Authored-By:   <' + VENDOR + '>"',
    commit + '-m "Signed-off-by: C <' + VENDOR + '>"',
    commit + '-m "Co-Authored-By: C <x' + VENDOR + '>"',
    commit + '-m "Co-Authored-By: C <' + VENDOR + '.evil.dev>"',
  ];
  for (const cmd of refused) {
    for (const cwd of [inside, outside]) {
      const out = check(cmd, cwd);
      assert.equal(out.code, 2, JSON.stringify(cmd) + ' ' + path.basename(cwd));
      assert.match(out.stderr, /email/);
      assert.ok(!out.stderr.includes(EMAIL) && !out.stderr.includes(VENDOR));
    }
  }
});

// ------------------------------------------------------------------------------------------- the deadline

// QA on PR #605: synchronous work cannot be interrupted by the asynchronous deadline, so each place that can
// run long is bounded where it runs. Each row: what is slow or endless, the expected answer, and a wall-clock
// ceiling well under the harness's 30 s. The deadline is shortened to 1.5 s (PHW_HOOK_TEST=1 only).
test('the pre-tool deadline holds where synchronous work could outlast it (table)', { skip: (!GIT && 'git is not on PATH') || (process.platform === 'win32' && 'POSIX: a FIFO and a shell-script git') }, () => {
  const dir = path.join(BASE, 'deadline');
  fs.mkdirSync(dir);
  const r = repo('deadline-repo', [{ message: 'clean' }]);
  // A git that answers only after 10 s: the hook must kill it and block, not wait and pass.
  const slow = path.join(dir, 'slowbin');
  fs.mkdirSync(slow);
  fs.writeFileSync(path.join(slow, 'git'), '#!/bin/sh\nsleep 10\nexec ' + JSON.stringify(GIT) + ' "$@"\n', { mode: 0o755 });
  const fifo = path.join(r, 'body.fifo');
  assert.equal(spawnSync('mkfifo', [fifo]).status, 0);
  const huge = path.join(r, 'huge.md');
  fs.writeFileSync(huge, '');
  fs.truncateSync(huge, 2_000_000); // over max_bytes (1 000 000), sparse
  const env = { PHW_HOOK_TEST: '1', PHW_HOOK_DEADLINE_MS: '1500' };
  /** @type {Array<{ name: string, command: string, env?: Record<string, string>, code: number, stderr: RegExp, ms: number }>} */
  const rows = [
    { name: 'a slow git is killed at the deadline', command: 'git push', env: { PATH: slow + ':' + (process.env.PATH || '') }, code: 2, stderr: /could not run \(TimeoutError\)/, ms: 6000 },
    { name: 'a FIFO body file is refused unread', command: 'gh pr create --body-file body.fifo', code: 2, stderr: /could not run \(NotARegularFile\)/, ms: 6000 },
    { name: 'a device body file is refused unread', command: 'gh pr create --body-file /dev/zero', code: 2, stderr: /could not run \(NotARegularFile\)/, ms: 6000 },
    { name: 'a body file over max_bytes is refused unread', command: 'gh pr create --body-file huge.md', code: 2, stderr: /could not run \(TooLargeToCheck\)/, ms: 6000 },
    { name: 'a long command text is read in linear time', command: 'echo ' + 'gh pr '.repeat(4000), code: 0, stderr: /^$/, ms: 6000 },
  ];
  for (const row of rows) {
    const t0 = Date.now();
    const out = hook(PRE, toolPayload(row.command, r), { ...env, ...(row.env || {}) });
    const ms = Date.now() - t0;
    assert.equal(out.code, row.code, row.name + ': ' + out.stderr);
    assert.match(out.stderr, row.stderr, row.name);
    assert.ok(ms < row.ms, row.name + ': took ' + ms + ' ms');
  }
});

// The table's late-pass row, run in process so the payload arrives at once (QA round 2 on PR #605): a
// 4.8 MB non-push command text takes longer than a 40 ms deadline to read, and the pass it reaches comes in
// late, so it must turn into a block. With the late-pass rule removed the answer is a pass (code 0).
test('the pre-tool deadline: a pass that comes in after the deadline is a block (late-pass row)', async () => {
  const payload = Buffer.from(JSON.stringify({ hook_event_name: 'PreToolUse', cwd: BASE, tool_name: 'Bash', tool_input: { command: 'echo ' + 'a '.repeat(2_400_000) } }));
  const r = await run(PRE, { PATH: process.env.PATH || '' }, { stdin: Readable.from([payload]), deadlineMs: 40 });
  assert.equal(r.code, 2);
  assert.match(r.stderr, /could not run \(TimeoutError\)/);
});

// ------------------------------------------------------------------------------------------- self-contained

test('the script imports only node: modules and its two core files', () => {
  const seen = new Set();
  const queue = [SCRIPT];
  const foreign = [];
  while (queue.length) {
    const f = /** @type {string} */ (queue.shift());
    if (seen.has(f)) continue;
    seen.add(f);
    const code = fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    for (const m of code.matchAll(/(?:^|[\s;}])(?:import|export)\s*(?:[^'"`;]*?\sfrom\s*)?['"]([^'"]+)['"]|\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/gm)) {
      const spec = m[1] || m[2];
      if (spec.startsWith('node:')) continue;
      if (spec.startsWith('./') || spec.startsWith('../')) queue.push(path.resolve(path.dirname(f), spec));
      else foreign.push(spec);
    }
  }
  assert.deepEqual(foreign, []);
  assert.deepEqual([...seen].map((f) => path.relative(ROOT, f).split(path.sep).join('/')).sort(),
    ['src/hooks/pattern-check.js', 'src/lib/clean-unicode.js', 'src/lib/clean.js']);
});
