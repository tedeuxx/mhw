// The S14 parity cases (#485, convention 3 of #470): the MCP active set and its connection check, each
// case on a throwaway HOME, every step through `node src/render/mcp.js`, whose --active mode ran the deleted
// global/mcp/mcp_active.py and mcp_connect.py at the base revision and runs src/commands/mcp-active.js and
// mcp-connect.js at the head. The S13 cases (test/render/mcp-cases.js) keep their four active-set cases;
// these add the shapes and refusals they do not reach. Every name, command and value here is SYNTHETIC.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { put, putJson, source, sourcePath, targets as t, activeHome, policyCopy, CANARY, STAMP, configureByHand } from '../render/mcp-cases.js';

export { CANARY };
export const STUB_SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'helpers', 'mcp-connect-stub.js');

/**
 * @typedef {{ home: string, data: string, base: string, url: string, closed: string }} Where
 * @typedef {{ args: string[], pre?: (w: Where) => void, env?: Record<string, string>, unset?: string[] }} Step
 * @typedef {{ name: string, setup?: (w: Where) => void, steps: Step[], dirs?: string[] }} Case
 */

const A = (/** @type {string} */ mode, /** @type {string[]} */ ...more) => ({ args: ['--active', '--mode=' + mode, '--stamp=' + STAMP, ...more] });
const C = (/** @type {string[]} */ ...more) => ({ args: ['--active', '--mode=connect', '--timeout=2', ...more] });
/** @param {Where} _w @param {string} file */
const readJ = (_w, file) => JSON.parse(fs.readFileSync(file, 'utf8'));
/** @param {Where} w @param {unknown} doc */
const settings = (w, doc) => putJson(t(w).settings, doc);
const SET = { version: 1, active_set: {}, servers: { 'set-a': { command: '/bin/echo' } } };

/** A stub server's entry: node runs the stub copied under <BASE>. @param {Where} w @param {string} mode @param {Record<string, unknown>} [more] */
function stub(w, mode, more = {}) {
  return { command: process.execPath, args: [path.join(w.base, 'stub.mjs'), mode, path.join(w.base, 'pid-' + mode)], ...more };
}
/** @param {Where} w */
const copyStub = (w) => fs.copyFileSync(STUB_SRC, path.join(w.base, 'stub.mjs'));

/** @param {Where} w */
const byHand = (w) => configureByHand(sourcePath(w), [t(w).cc]);

/** @type {Case[]} */
export const CASES = [
  {
    name: 'active-claude-plugins',
    setup: (w) => {
      source(w, { version: 1, active_set: { connectors: { 'Synth A': 'on', 'Synth B': 'on', 'Synth Z': 'off' } }, servers: { 'set-a': { command: '/bin/cat', args: ['-u'] }, 'set-web': { command: '/bin/echo' } } });
      putJson(t(w).cc, { mcpServers: { 'set-a': { type: 'stdio', command: '/bin/cat', args: ['-u'] }, 'set-web': { type: 'http', url: 'https://Set.Example./mcp' }, 'u-out': { command: '/bin/echo' } } });
      const synced = path.join(w.home, '.claude', 'plugins', 'synced');
      putJson(path.join(synced, 'src-b', 'pb', '.mcp.json'), { flat: { command: '/bin/date' }, 'same-host': { type: 'http', url: 'https://set.example:443/other' }, wild: { type: 'http', url: 'https://*.synth.example/mcp' } });
      putJson(path.join(synced, 'src-a', 'pa', '.mcp.json'), { mcpServers: { dup: { command: '/bin/date' }, cred: { type: 'http', url: 'https://u:' + CANARY + '@synth.example/mcp' }, argcred: { command: '/bin/x', args: ['--token', 'Bearer ' + CANARY] } } });
      putJson(path.join(synced, 'src-a', 'pa', '.claude-plugin', 'plugin.json'), { name: 'pa', mcpServers: { inl: { command: '/bin/inline' }, bad: 3 } });
      putJson(path.join(synced, '.hidden', 'ph', '.mcp.json'), { mcpServers: { hidden: { command: '/bin/hidden' } } });
      put(path.join(synced, 'src-a', 'not-a-dir'), 'x');
      put(path.join(synced, 'src-c', 'pc', '.mcp.json'), '{ broken');
      const inst = path.join(w.base, 'installed', 'pi');
      putJson(path.join(inst, '.mcp.json'), { mcpServers: { inst: { command: '/bin/inst', args: ['${CLAUDE_PLUGIN_ROOT}'] }, plain: { command: '/bin/plain' } } });
      putJson(path.join(w.home, '.claude', 'plugins', 'installed_plugins.json'), { version: 2, plugins: { 'pi@mkt': [{ installPath: inst }, { installPath: '' }, 'x'], 'gone@mkt': [{ installPath: path.join(w.base, 'no-such') }], weird: 3 } });
      settings(w, { model: 'synthetic', deniedMcpServers: [{ serverUrl: 'https://*.example/*' }, { serverName: 'owners-own' }, 'odd', { serverCommand: ['/bin/cat', '-u'] }] });
    },
    steps: [A('check'), A('install'), A('check'), A('dry-run'), A('uninstall'), A('check')],
  },
  {
    name: 'active-claude-refusals',
    setup: (w) => source(w, SET),
    steps: [
      { args: A('install').args, pre: (w) => settings(w, { deniedMcpServers: { a: 1 } }) },
      { args: A('install').args, pre: (w) => settings(w, [1]) },
      { args: A('install').args, pre: (w) => { settings(w, {}); put(t(w).cc, '{ nope'); } },
      { args: A('install').args, pre: (w) => putJson(t(w).cc, { mcpServers: ['x'] }) },
      { args: A('install').args, pre: (w) => fs.rmSync(t(w).settings) },
      A('uninstall'),
    ],
  },
  {
    name: 'active-manifest-shapes',
    setup: (w) => source(w, SET),
    steps: [
      { args: A('check').args, pre: (w) => putJson(path.join(w.data, 'mcp-managed.json'), { version: 1, surfaces: {}, active: { 'claude-code': [{ entry: {}, label: 3 }] } }) },
      { args: A('check').args, pre: (w) => putJson(path.join(w.data, 'mcp-managed.json'), { version: 1, surfaces: {}, active: [] }) },
      { args: A('check').args, pre: (w) => put(path.join(w.data, 'mcp-managed.json'), '{ nope') },
      { args: A('install').args, pre: (w) => putJson(path.join(w.data, 'mcp-managed.json'), { version: 1, surfaces: { codex: ['x'] }, stamps: {}, active: { codex: { gone: null } } }) },
      A('uninstall'),
    ],
  },
  { name: 'active-not-installed', dirs: [], setup: (w) => source(w, SET), steps: [A('check'), A('install'), { args: A('check').args, pre: (w) => source(w, { version: 1, servers: {} }) }] },
  {
    name: 'active-source-option',
    setup: (w) => {
      activeHome(w);
      putJson(path.join(w.base, 'elsewhere.json'), SET);
    },
    steps: [
      A('check', '--source=<BASE>/elsewhere.json'),
      A('check', '--source=<BASE>/absent.json'),
      { args: A('check', '--source=<BASE>/broken.json').args, pre: (w) => put(path.join(w.base, 'broken.json'), '{ nope') },
      A('check', '--source=<BASE>/elsewhere.json', '--mode=install'),
      A('uninstall', '--source=<BASE>/absent.json'),
    ],
  },
  {
    name: 'active-policy-member-and-desktop',
    setup: (w) => {
      source(w, { version: 1, active_set: {}, servers: { 'set-a': { command: '/bin/echo' }, 'chrome-devtools': policyCopy() } });
      putJson(t(w).cc, { mcpServers: { 'chrome-devtools': { command: '/bin/sh' } } });
    },
    steps: [A('check'), { ...A('install'), pre: byHand }, A('check')],
  },
  // ---------------------------------------------------------------------------- the connection check
  {
    name: 'connect-stdio',
    setup: (w) => {
      copyStub(w);
      /** @type {Record<string, unknown>} */
      const servers = Object.fromEntries(['ok', 'error', 'exit', 'sigterm', 'fork-ok', 'fork-exit', 'float-id', 'hang', 'eof', 'eof-exit'].map((m) => ['s-' + m, stub(w, m)]));
      servers['s-secret'] = stub(w, 'needenv', { secrets: { SYNTH_TOKEN: 'env:SYNTH_SRC' } });
      servers['s-nocmd'] = { command: '/bin/echo' };
      servers['s-nobin'] = { command: '/bin/echo' };
      source(w, { version: 1, active_set: {}, servers });
      byHand(w);
    },
    steps: [
      {
        ...C(),
        env: { SYNTH_SRC: 'synthetic-token-' + CANARY, SYNTH_CANARY: CANARY },
        pre: (w) => {
          const cc = readJ(w, t(w).cc);
          cc.mcpServers['s-nocmd'] = { type: 'stdio' };
          cc.mcpServers['s-nobin'] = { command: '/no/such/synthetic-binary' };
          cc.mcpServers['not-a-member'] = { command: '/usr/bin/touch', args: [path.join(w.base, 'started')] };
          cc.mcpServers['claude-in-chrome'] = { command: '/usr/bin/touch', args: [path.join(w.base, 'started')] };
          putJson(t(w).cc, cc);
        },
      },
    ],
  },
  {
    name: 'connect-expansion',
    setup: (w) => {
      copyStub(w);
      const ac = { command: process.execPath, args: [path.join(w.base, 'stub.mjs'), 'argcheck', path.join(w.base, 'pid-argcheck'), 'expanded-value'], env: { SYNTH_E: 'expanded-value' } };
      source(w, { version: 1, active_set: {}, servers: { 's-arg': ac } });
      byHand(w);
    },
    steps: [
      {
        ...C(),
        env: { SYNTH_X: 'expanded-value', SYNTH_EMPTY: '' },
        pre: (w) => {
          const d = readJ(w, t(w).cc);
          d.mcpServers['s-arg'].args[3] = '${SYNTH_EMPTY:-expanded-value}';
          d.mcpServers['s-arg'].env = { SYNTH_E: '${SYNTH_UNSET:-expanded}-${SYNTH_EMPTY}value', SYNTH_LATER: '${SYNTH_E}' };
          putJson(t(w).cc, d);
        },
      },
    ],
  },
  {
    name: 'connect-http',
    setup: (w) => {
      source(w, { version: 1, active_set: {}, servers: Object.fromEntries(['h-ok', 'h-login', 'h-bare', 'h-empty', 'h-404', 'h-500', 'h-sse', 'h-sse-post', 'h-302', 'h-307', 'h-loop', 'h-closed', 'h-env', 'h-header', 'h-userinfo', 'h-redir-userinfo'].map((n) => [n, { command: '/bin/echo' }])) });
      byHand(w);
    },
    steps: [
      {
        ...C(),
        env: { SYNTH_HOST_URL: '<URL>' },
        pre: (w) => {
          /** @type {Record<string, unknown>} */
          const http = {
            'h-ok': { type: 'http', url: w.url + '/ok' },
            'h-login': { type: 'http', url: w.url + '/login' },
            'h-bare': { type: 'http', url: w.url + '/bare401' },
            'h-empty': { type: 'http', url: w.url + '/empty401' },
            'h-404': { url: w.url + '/missing' },
            'h-500': { type: 'http', url: w.url + '/boom' },
            'h-sse': { type: 'sse', url: w.url + '/sse' },
            'h-sse-post': { transport: 'http', url: w.url + '/sse' },
            'h-302': { type: 'http', url: w.url + '/redir302' },
            'h-307': { type: 'http', url: w.url + '/redir307' },
            'h-loop': { type: 'sse', url: w.url + '/loop' },
            'h-closed': { type: 'http', url: w.closed + '/mcp' },
            'h-env': { type: 'http', url: '${SYNTH_HOST_URL}/ok' },
            'h-header': { type: 'http', url: w.url + '/ok', headers: { 'X-Synth-Auth': CANARY } },
            'h-userinfo': { type: 'http', url: w.url.replace('//', '//synthuser:' + CANARY + '@') + '/ok' },
            'h-redir-userinfo': { type: 'sse', url: w.url + '/touser' },
          };
          const d = readJ(w, t(w).cc);
          for (const [n, e] of Object.entries(http)) d.mcpServers[n] = e;
          putJson(t(w).cc, d);
        },
      },
    ],
  },
  {
    // A URL with no scheme: the original's urllib refused it outside its try, so a traceback ended the run
    // at the first such server (exit 1); the Node check reports it and goes on.
    name: 'connect-not-a-url',
    setup: (w) => {
      source(w, { version: 1, active_set: {}, servers: { 'h-noscheme': { command: '/bin/echo' } } });
      byHand(w);
    },
    steps: [
      {
        ...C(),
        pre: (w) => {
          const d = readJ(w, t(w).cc);
          d.mcpServers['h-noscheme'] = { type: 'http', url: 'no-scheme-here' };
          putJson(t(w).cc, d);
        },
      },
    ],
  },
  {
    name: 'connect-unreadable-and-undeclared',
    setup: (w) => {
      copyStub(w);
      source(w, { version: 1, active_set: {}, servers: { 's-ok': stub(w, 'ok') } });
      byHand(w);
    },
    steps: [
      { ...C(), pre: (w) => put(t(w).cc, '{ broken') },
      { ...C(), pre: (w) => putJson(t(w).cc, { mcpServers: [] }) },
      { ...C(), pre: (w) => putJson(t(w).cc, ['x']) },
      { ...C(), pre: (w) => putJson(t(w).cc, { mcpServers: {} }) },
      { ...C(), pre: (w) => source(w, { version: 1, servers: {} }) },
      { ...C(), pre: (w) => fs.rmSync(sourcePath(w)) },
      { ...C('--source=<BASE>/broken.json'), pre: (w) => put(path.join(w.base, 'broken.json'), '{ nope') },
    ],
  },
];
