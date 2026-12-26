// Records how Claude Code itself reads the deny list, for test/plugin/guard-corpus.json. Run by hand, on Linux as root, after a new
// Claude Code version or a change to global/permissions.json:
//
//   unshare -mn node test/plugin/native-oracle.js [--plugin] < commands.json > results.json
//
// commands.json is a list of [tool, input]. A stand-in for the model on 127.0.0.1 asks Claude Code for each call in turn, in a
// throwaway HOME that holds only the deny list (or, with --plugin, only plugins/phw). No model is called. No call that needs an
// approval runs, because nobody is there to give it, and `unshare -n` leaves the calls that do run without a network.
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { onPath } from '../../src/lib/onpath.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const plugin = process.argv.includes('--plugin') ? path.join(ROOT, 'plugins', 'phw') : null;
const claude = onPath('claude', process.env);
if (!claude) throw new Error('claude is not on PATH');
/** @type {[string, Record<string, unknown>][]} */
const calls = JSON.parse(fs.readFileSync(0, 'utf8'));
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'phw-oracle-'));
const home = path.join(work, 'home');
const cwd = path.join(work, 'cwd');
fs.mkdirSync(path.join(home, '.claude'), { recursive: true });
fs.mkdirSync(cwd);
const must = (/** @type {string} */ c, /** @type {string[]} */ a) => {
  const r = spawnSync(c, a, { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(c + ': ' + r.stderr);
};
// `ip link set lo up`, where the image has no `ip`: SIOCSIFFLAGS with IFF_UP.
must('python3', ['-I', '-c', "import fcntl,socket,struct;fcntl.ioctl(socket.socket(),0x8914,struct.pack('16sh14x',b'lo',1))"]);
if (fs.existsSync('/etc/claude-code')) must('mount', ['-t', 'tmpfs', 'none', '/etc/claude-code']);
const p = JSON.parse(fs.readFileSync(path.join(ROOT, 'global', 'permissions.json'), 'utf8'));
const deny = [...Object.values(p.deny).flat(), ...p.denyWithoutAdminLayer];
fs.writeFileSync(path.join(home, '.claude', 'settings.json'), JSON.stringify(plugin ? {} : { permissions: { deny } }));

/** @type {{ call: unknown, denied: boolean, text: string }[]} */
const results = [];
const server = http.createServer((req, res) => {
  let body = '';
  req.on('data', (c) => { body += c; });
  req.on('end', () => {
    if (!String(req.url).includes('/messages') || String(req.url).includes('count_tokens')) {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end('{"input_tokens":1}');
      return;
    }
    const q = JSON.parse(body);
    if (process.env.PHW_ORACLE_REQUESTS) fs.appendFileSync(process.env.PHW_ORACLE_REQUESTS, body + '\n');
    const blocks = (q.messages ?? []).flatMap((/** @type {any} */ m) => (Array.isArray(m.content) ? m.content : []));
    const answer = blocks.find((/** @type {any} */ b) => b.type === 'tool_result' && b.tool_use_id === 'toolu_' + results.length);
    if (answer) {
      const text = typeof answer.content === 'string' ? answer.content : JSON.stringify(answer.content);
      const denied = /has been denied|denied by your permission|Blocked by phw|is denied|covered by a Read deny rule/i.test(text);
      results.push({ call: calls[results.length], denied, text: text.slice(0, 200) });
    }
    const next = q.tools?.length ? calls[results.length] : undefined;
    const block = next ? { type: 'tool_use', id: 'toolu_' + results.length, name: next[0], input: {} } : { type: 'text', text: '' };
    const delta = next ? { type: 'input_json_delta', partial_json: JSON.stringify(next[1]) } : { type: 'text_delta', text: 'done' };
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    for (const e of [
      { type: 'message_start', message: { id: 'msg_' + results.length, type: 'message', role: 'assistant', model: q.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } } },
      { type: 'content_block_start', index: 0, content_block: block },
      { type: 'content_block_delta', index: 0, delta },
      { type: 'content_block_stop', index: 0 },
      { type: 'message_delta', delta: { stop_reason: next ? 'tool_use' : 'end_turn', stop_sequence: null }, usage: { output_tokens: 1 } },
      { type: 'message_stop' },
    ]) res.write('event: ' + e.type + '\ndata: ' + JSON.stringify(e) + '\n\n');
    res.end();
  });
});
server.listen(0, '127.0.0.1', () => {
  const { port } = /** @type {import('node:net').AddressInfo} */ (server.address());
  const args = ['-p', 'go', '--max-turns', String(calls.length + 5), ...(plugin ? ['--plugin-dir', plugin] : [])];
  const env = { PATH: process.env.PATH, HOME: home, ANTHROPIC_BASE_URL: 'http://127.0.0.1:' + port, ANTHROPIC_API_KEY: 'stand-in', DISABLE_AUTOUPDATER: '1', CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1' };
  const c = spawn(claude, args, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] });
  c.stdout.pipe(process.stderr);
  c.stderr.pipe(process.stderr);
  c.on('close', () => {
    fs.writeSync(1, JSON.stringify(results, null, 1) + '\n');
    fs.rmSync(work, { recursive: true, force: true });
    process.exit(results.length === calls.length ? 0 : 1);
  });
});
