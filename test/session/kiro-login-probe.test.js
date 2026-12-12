// The Kiro CLI login probe's non-login parts (#623): its syntax, the dry run, the steps before the login, the
// outcome logic and the mask, against a stub runtime. Nothing here logs in or starts Podman: the login needs the
// owner's own account and runs only in his terminal.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { main, mask, maskStream, shown, plan, ROOT, VOLUME, PROBE_IMAGE } from './kiro-login-probe.js';
import { LOGIN_TARGETS } from '../../src/session/launcher.js';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'kiro-login-probe.js');
const POSIX = process.platform !== 'win32';
const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'mhw-kiro-probe-')));
after(() => fs.rmSync(dir, { recursive: true, force: true }));
fs.writeFileSync(path.join(dir, 'podman'), '', { mode: 0o755 });
const ENV = { PATH: dir };

/**
 * A stub runtime answering each step. @param {Record<string, number>} [codes] exit codes by step name
 * (version, exists, create, control, login, whoami, chat, build)
 */
function stub(codes = {}) {
  /** @type {Array<{ args: string[], how: string }>} */
  const calls = [];
  const p = plan([]);
  const named = /** @type {Array<[string, string[]]>} */ (Object.entries(p));
  /** @type {import('./kiro-login-probe.js').Run} */
  const run = async (_bin, args, how) => {
    // The control and the survival whoami are the same command: the first is the control, the next the survival.
    const seen = calls.some((c) => c.args.join(' ') === p.control.join(' '));
    calls.push({ args, how });
    let name = named.find(([, a]) => a.join(' ') === args.join(' '))?.[0] || (args.includes('login') ? 'login' : args[0] === 'machine' ? 'machine' : '?');
    if (name === 'control' && seen) name = 'whoami';
    const dflt = { exists: 1, control: 1 }[name] ?? 0;
    const code = codes[name] ?? dflt;
    return { code, out: name === 'version' ? 'kiro-cli 3.10.2\n' : name === 'machine' ? 'running\n' : '' };
  };
  return { calls, run, p };
}

function sink() {
  const s = { out: '', err: '', io: { out: (/** @type {string} */ t) => { s.out += t; }, err: (/** @type {string} */ t) => { s.err += t; } } };
  return s;
}

const opts = (/** @type {ReturnType<typeof stub>} */ st, /** @type {ReturnType<typeof sink>} */ s, tty = true) =>
  ({ run: st.run, io: s.io, tty, platform: 'linux', commit: () => '0'.repeat(40) });

test('the probe script parses', () => {
  const r = spawnSync(process.execPath, ['--check', SCRIPT], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
});

test('the dry run prints every command and runs none, stopping nothing short of the login it never starts', { skip: !POSIX && 'POSIX paths' }, async () => {
  const st = stub();
  const s = sink();
  assert.equal(await main(['--dry-run'], {}, opts(st, s)), 0);
  assert.deepEqual(st.calls, [], 'nothing runs');
  assert.match(s.out, /^WOULD {3}LOGIN {3}podman run --rm -i -t .* kiro-cli login --use-device-flow$/m);
  assert.ok(!s.out.includes(ROOT), 'no absolute path of the checkout (the owner\'s home) is printed');
  assert.match(s.out, /^WOULD {3}BUILD {3}podman build -f \.\/global\/container\/Containerfile -t localhost\/mhw-kiro-probe:latest \.\/global\/container$/m);
});

test('the run up to the login: build, version, a fresh volume where the launcher mounts Kiro CLI\'s login, a control that must fail', { skip: !POSIX && 'POSIX paths' }, async () => {
  const st = stub();
  const s = sink();
  assert.equal(await main(['--stop-before-login'], ENV, opts(st, s, false)), 0, s.err);
  assert.deepEqual(st.calls.map((c) => c.args.slice(0, 2).join(' ')), ['build -f', 'run --rm', 'volume exists', 'volume create', 'run --rm']);
  assert.ok(st.calls.every((c) => !c.args.includes('login')), 'no login');
  const control = st.calls[4].args;
  assert.ok(control.includes(VOLUME + ':' + LOGIN_TARGETS.kiro), 'the probe volume on the launcher\'s Kiro login target');
  assert.ok(control.includes('--userns=keep-id:uid=1000,gid=1000'), 'the launcher\'s Podman user mapping');
  assert.match(s.out, /^OK {6}Kiro CLI version: kiro-cli 3\.10\.2 \(exit 0\)$/m);
  assert.match(s.out, /^PASS {4}control: .* exited 1/m);
  assert.match(s.out, /^STOP {4}before the login/m);
});

test('the full run: both measurements pass -> supported, exit 0; the survival output is discarded', { skip: !POSIX && 'POSIX paths' }, async () => {
  const st = stub();
  const s = sink();
  assert.equal(await main(['--', '--license', 'free'], ENV, opts(st, s)), 0, s.err);
  const login = st.calls.find((c) => c.args.includes('login'));
  assert.equal(login?.how, 'login');
  assert.deepEqual(login?.args.slice(-4), ['login', '--use-device-flow', '--license', 'free']);
  for (const c of st.calls.filter((x) => x.args.includes('whoami') || x.args.includes('chat'))) assert.equal(c.how, 'quiet', c.args.join(' '));
  const surv = st.calls.filter((c) => c.args[0] === 'run' && !c.args.includes('-t') && (c.args.includes('chat') || c.args.includes('whoami'))).slice(1);
  assert.equal(surv.length, 2, 'whoami and chat after the login, each in its own fresh container');
  assert.ok(surv.every((c) => c.args.includes('--rm') && !c.args.includes('-i')), 'no terminal and no input: a login asked again fails');
  assert.match(s.out, /^RESULT {2}supported: Kiro CLI kiro-cli 3\.10\.2; set KIRO_CONTAINER .* to 'supported'$/m);
  assert.match(s.out, /^CLEANUP node test\/session\/kiro-login-probe\.js --cleanup$/m);
});

for (const [failed, code] of /** @type {Array<[string, number]>} */ ([['login', 1], ['whoami', 1], ['chat', 1]])) {
  test('the full run: ' + failed + ' fails -> refused, exit 1', { skip: !POSIX && 'POSIX paths' }, async () => {
    const st = stub({ [failed]: code });
    const s = sink();
    assert.equal(await main([], ENV, opts(st, s)), 1, s.out);
    assert.match(s.out, /^RESULT {2}refused: .* to 'refused'$/m);
  });
}

for (const [why, codes, tty] of /** @type {Array<[string, Record<string, number>, boolean]>} */ ([
  ['the control finds a login already there', { control: 0 }, true],
  ['the control fails for another reason than not logged in', { control: 125 }, true],
  ['the probe volume already exists', { exists: 0 }, true],
  ['the build fails', { build: 1 }, true],
  ['the version is not read', { version: 125 }, true],
  ['there is no terminal for the login', {}, false],
])) {
  test('nothing is measured when ' + why + ': exit 2, no login', { skip: !POSIX && 'POSIX paths' }, async () => {
    const st = stub(codes);
    const s = sink();
    assert.equal(await main([], ENV, opts(st, s, tty)), 2, s.out + s.err);
    assert.ok(st.calls.every((c) => !c.args.includes('login')), 'no login started');
    assert.doesNotMatch(s.out, /^RESULT/m);
  });
}

test('cleanup removes the probe volume and the probe image', { skip: !POSIX && 'POSIX paths' }, async () => {
  const st = stub();
  const s = sink();
  assert.equal(await main(['--cleanup'], ENV, opts(st, s)), 0);
  assert.deepEqual(st.calls.map((c) => c.args), [['volume', 'rm', VOLUME], ['image', 'rm', PROBE_IMAGE]]);
  assert.equal(await main(['--nope'], ENV, opts(stub(), sink())), 2, 'an unknown argument is refused');
  assert.equal(await main([], { PATH: path.join(dir, 'none') }, opts(stub(), sink())), 2, 'no podman on PATH');
});

// Synthetic values only, built at run time so no identifier-shaped literal sits in the repository.
const at = String.fromCharCode(64);
const EMAIL = 'someone' + at + 'example.invalid';
const ACCOUNT = '1234' + '5678' + '9012';
const DIRECTORY = 'd-' + '0123456789';

test('the mask: an e-mail, an account number, an ARN, a directory id and a start-URL host; the Builder ID device URL and code stay', () => {
  const text = 'Logged in as ' + EMAIL + ' account ' + ACCOUNT + ' arn:aws:iam::' + ACCOUNT + ':user/x https://' + DIRECTORY
    + '.awsapps.com/start https://corp.awsapps.com/start directory ' + DIRECTORY + '.';
  const m = mask(text);
  for (const v of [EMAIL, ACCOUNT, DIRECTORY, 'corp.awsapps', 'arn:aws']) assert.ok(!m.includes(v), v);
  const device = 'Open https://view.awsapps.com/start/#/device?user_code=ABCD-EFGH and enter ABCD-EFGH';
  assert.equal(mask(device), device);
  const notEmail = 'prompt node' + at + 'localhost $';
  assert.equal(mask(notEmail), notEmail, 'an @ with no dotted domain is not an e-mail address');
  // A trailing '.' or '-' is split off before the domain test and kept after the mask (synthetic example.com).
  const addr = 'someone' + at + 'example.com';
  const deep = 'someone' + at + 'mail.example.com';
  assert.equal(mask('Signed in as ' + addr + '.'), 'Signed in as <masked-email>.', 'an address ending a sentence');
  assert.equal(mask('as ' + addr + '. Done'), 'as <masked-email>. Done', 'an address followed by ". Done"');
  assert.equal(mask(addr + '-'), '<masked-email>-', 'an address followed by "-"');
  assert.equal(mask('user ' + deep + '.'), 'user <masked-email>.', 'a multi-label domain followed by "."');
  assert.equal(shown('/x/podman', ['login', '--identity-provider', 'https://' + DIRECTORY + '.awsapps.com/start', '--region', 'us-east-1']),
    'podman login --identity-provider <masked> --region us-east-1');
  assert.equal(shown('podman', ['--identity-provider=corp']), 'podman --identity-provider=<masked>');
  assert.equal(shown('podman', ['--identity-provider', 'corp-start']), 'podman --identity-provider <masked>', 'a value that is not a URL');
});

test('the streaming mask holds a value split across chunks until it is whole, and flushes a prompt with no newline', async () => {
  let out = '';
  const ms = maskStream((s) => { out += s; }, 20);
  ms.push('user: some');
  ms.push('one' + at + 'exam');
  ms.push('ple.invalid\nDevice code: ');
  ms.push('WXYZ-1234');
  await new Promise((r) => setTimeout(r, 60));
  assert.equal(out, 'user: <masked-email>\nDevice code: WXYZ-1234');
  ms.end();
});
