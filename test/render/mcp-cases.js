// The S13 cases (#484, convention 3 of #470): each one builds a throwaway HOME, runs the MCP renderer
// through a list of steps and records what it printed and every file under that HOME. The golden test
// (test/render/mcp-golden.test.js) plays them on the head (node src/render/mcp.js). The cases of the local
// render left with it (#759). Every name, command and value here is SYNTHETIC.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const PROJECT = 'personal-multi-harness-workstation-configuration';
export const STAMP = 'release: v0.0.0-test; commit: synthetic';
// A synthetic value placed where a credential would sit, so a transcript can show it is never printed or
// copied. Fixed, so the transcripts are stable; nothing here is a credential.
export const CANARY = 'synthetic-s13-canary-4b1d7e';

/**
 * @typedef {{ home: string, data: string, base: string }} Where
 * @typedef {{ args: string[], pre?: (w: Where) => void, env?: Record<string, string>, unset?: string[] }} Step
 * @typedef {{ name: string, setup?: (w: Where) => void, steps: Step[], dirs?: string[] }} Case
 */

/** Write a fixture file, owner-only (0600) whatever the umask, so a transcript records the same mode on every runner. @param {string} file @param {string} text */
export function put(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
  fs.chmodSync(file, 0o600);
}
/** @param {string} file @param {unknown} doc */
export const putJson = (file, doc) => put(file, JSON.stringify(doc));
/** @param {Where} w */
export const sourcePath = (w) => path.join(w.data, 'local-overlay', 'mcp-servers.json');
/** @param {Where} w @param {unknown} doc */
export const source = (w, doc) => putJson(sourcePath(w), doc);
/** @param {Where} w */
const t = (w) => ({
  cc: path.join(w.home, '.claude.json'),
  settings: path.join(w.home, '.claude', 'settings.json'),
});
export const targets = t;

/** The standard definition: a plain server and a secret-bearing one (env: source). @param {Record<string, unknown>} [extra] */
export function sourceDoc(extra = {}) {
  return {
    version: 1,
    servers: {
      'fake-plain': { command: '/bin/echo', args: ['hello'], env: { FAKE_REGION: 'zz-1' } },
      'fake-secret': { command: '/bin/cat', args: ['-u'], secrets: { FAKE_API_TOKEN: 'env:FAKE_SRC_VAR' } },
      ...extra,
    },
  };
}

/** A HOME as an earlier release's local render left it (#759): two recorded servers, a hand server between keys. @param {Where} w */
export function renderedBefore(w) {
  source(w, sourceDoc());
  const launcher = path.join(w.data, 'mcp-launch.mjs');
  putJson(t(w).cc, {
    numStartups: 3,
    mcpServers: {
      'fake-plain': { type: 'stdio', command: '/bin/echo', args: ['hello'], env: { FAKE_REGION: 'zz-1' } },
      'fake-secret': { type: 'stdio', command: '/some/node', args: [launcher, '--secret', 'FAKE_API_TOKEN=env:FAKE_SRC_VAR', '--', '/bin/cat', '-u'] },
      'hand-made': { command: 'x', args: [], env: { HAND_TOKEN: CANARY } },
    },
  });
  putJson(path.join(w.data, 'mcp-managed.json'), { version: 1, surfaces: { 'claude-code': ['fake-plain', 'fake-secret'] }, stamps: { 'claude-code': STAMP } });
}

const LAUNCHER = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'src', 'commands', 'mcp-launch.js');
/** The definition's servers as the user configures them himself, one with secrets through the launcher (mhw renders none, #759). @param {string} definition @param {string[]} files */
export function configureByHand(definition, files) {
  /** @type {Array<[string, any]>} */
  const servers = Object.entries(JSON.parse(fs.readFileSync(definition, 'utf8')).servers);
  const mcpServers = Object.fromEntries(servers.map(([n, { command, args = [], env, secrets }]) => [n, {
    type: 'stdio',
    ...(secrets ? { command: process.execPath, args: [LAUNCHER, ...Object.entries(secrets).flatMap(([k, v]) => ['--secret', k + '=' + v]), '--', command, ...args] } : { command, args }),
    ...(env ? { env } : {}),
  }]));
  for (const f of files) putJson(f, { mcpServers });
}

/** The policy server's command and args, every surface by default, as the local definition copies it. @param {Record<string, unknown>} [change] */
export function policyCopy(change = {}) {
  const p = JSON.parse(fs.readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'global', 'mcp', 'policy-servers.json'), 'utf8'));
  const s = p.servers['chrome-devtools'];
  return { command: s.command, args: [...s.args], ...change };
}

/** A HOME with every kind of server the active set meets (mcp_render_test.py's active_home). @param {Where} w */
export function activeHome(w) {
  const x = t(w);
  source(w, { version: 1, servers: { 'set-a': { command: '/bin/echo' } }, active_set: { connectors: { 'Synth On': 'on', 'Synth Off': 'off' } } });
  putJson(x.cc, { numStartups: 3, mcpServers: { 'set-a': { type: 'stdio', command: '/bin/echo' }, 'out-u': { type: 'stdio', command: '/bin/echo' }, 'chrome-devtools': { command: '/bin/sh' }, 'claude-in-chrome': { command: '/bin/echo' } } });
  putJson(x.settings, { model: 'synthetic', deniedMcpServers: [{ serverName: 'owners-own' }] });
  const synced = path.join(w.home, '.claude', 'plugins', 'synced', 'src1', 'plug1');
  putJson(path.join(synced, '.mcp.json'), { mcpServers: { web: { type: 'http', url: 'https://synth.example/mcp' }, varred: { command: '${CLAUDE_PLUGIN_ROOT}/bin/x' }, leaky: { type: 'http', url: 'https://synth.example/mcp?token=' + CANARY }, envurl: { type: 'http', url: 'https://${SYNTH_HOST}/mcp' } } });
  const inst = path.join(w.home, '.claude', 'plugins', 'cache', 'mkt', 'plug2', '1.0.0');
  putJson(path.join(inst, '.claude-plugin', 'plugin.json'), { name: 'plug2', mcpServers: { local: { command: '/bin/cat', args: ['-u'] } } });
  putJson(path.join(w.home, '.claude', 'plugins', 'installed_plugins.json'), { version: 2, plugins: { 'plug2@mkt': [{ installPath: inst, scope: 'user' }] } });
}

const P = (/** @type {string} */ mode, /** @type {string[]} */ ...more) => ({ args: ['--policy', '--mode=' + mode, '--stamp=' + STAMP, ...more] });
const A = (/** @type {string} */ mode, /** @type {string[]} */ ...more) => ({ args: ['--active', '--mode=' + mode, '--stamp=' + STAMP, ...more] });

/** @type {Case[]} */
export const CASES = [
  {
    // #759: what an earlier release rendered from the local definition leaves; the hand server and the other keys stay.
    name: 'retire-the-local-render',
    setup: renderedBefore,
    steps: [P('check'), P('dry-run'), P('install'), P('check'), P('install'), P('uninstall')],
  },
  {
    name: 'invalid-definitions',
    setup: (w) => source(w, { version: 1, servers: { s: { command: 'x', env: { MY_SECRET: 'v' } } } }),
    steps: [
      A('check'),
      { ...A('check'), pre: (w) => source(w, { version: 1, servers: { s: { command: 'x', env: { SETTING: 'gh' + 'p_' + 'Q'.repeat(36) } } } }) },
      {
        ...A('check'),
        pre: (w) => source(w, {
          version: 2,
          extra: 1,
          servers: {
            'bad name': { command: 'x' },
            k: { command: 'x', commandd: 'y', args: ['--auth-token=v', 'a\nb'], secrets: { T: 'file:/x', V: 'env:BAD-NAME' }, surfaces: ['vim'] },
            e: { command: ' ', env: { T: 'v' }, not_secret: ['T'], secrets: { T: 'env:V' } },
          },
          active_set: { connectors: { ' Synth': 'maybe' }, unknown: 1, description: 3 },
        }),
      },
      { ...A('check'), pre: (w) => put(sourcePath(w), '{ "version": 1, ') },
      { ...A('check'), pre: (w) => fs.rmSync(sourcePath(w)) },
      { ...A('check', '--source=' + '<BASE>/a-directory'), pre: (w) => fs.mkdirSync(path.join(w.base, 'a-directory'), { recursive: true }) },
    ],
  },
  {
    name: 'agent-session',
    setup: renderedBefore,
    steps: [
      { ...P('install'), env: { CLAUDECODE: '1', XDG_DATA_HOME: '<BASE>/elsewhere-data' }, pre: (w) => fs.cpSync(path.join(w.home, '.local', 'share'), path.join(w.base, 'elsewhere-data'), { recursive: true }) },
      { ...P('install'), env: { CLAUDECODE: '1' } },
      { args: ['--scan'], env: { CLAUDECODE: '1' } },
    ],
  },
  {
    name: 'usage',
    steps: [{ args: [] }, { args: ['--dry-run'] }, { args: ['--adopt'] }, { args: ['--bogus'] }, { args: ['--surfaces=vim,claude-code'] }, { args: ['--surfaces='] }, { args: ['--policy', '--active'] }, P('report'), { args: ['--policy', '--stamp='] }, { args: ['--policy', '--adopt'] }, A('report'), { args: ['--active', '--stamp='] }, { args: ['--active', '--adopt'] }, { args: ['--active', '--mode=connect', '--timeout=0'] }, { args: ['--active', '--mode=check', '--timeout=5'] }],
  },
  {
    name: 'scan-integer-like-server-names',
    setup: (w) => {
      const server = (/** @type {string} */ n) => '"' + n + '": {"command": "x", "env": {"SVC_TOKEN": "' + CANARY + '-' + n + '"}}';
      const text = '{"mcpServers": {' + ['zeta', '7', '10'].map(server).join(', ') + ', "2": {"url": "https://h/mcp?token=' + CANARY + '"}}}';
      put(t(w).cc, text);
      put(t(w).cc + '.pmhwc-backup', text);
    },
    steps: [{ args: ['--scan'] }, { args: ['--scan', '--surfaces=claude-code'] }],
  },
  {
    name: 'scan',
    setup: (w) => {
      putJson(t(w).cc, {
        mcpServers: {
          'svc-a': { command: 'x', args: ['--api-key', CANARY + '-0'], env: { SVC_TOKEN: CANARY + '-1', REGION: 'eu' } },
          'svc-r': { url: 'https://h/mcp', bearer_token: CANARY + '-2' },
          'svc-b': { command: 'x', args: ['--password=' + CANARY + '-3'], headers: { Authorization: CANARY + '-4' } },
          'svc-u': { url: 'https://h/mcp?access_token=' + CANARY + '-5' },
          'svc-c': { command: 'x', env: { SETTING: 'gh' + 'p_' + 'W'.repeat(36) } },
        },
      });
      fs.copyFileSync(t(w).cc, t(w).cc + '.pmhwc-backup');
      fs.copyFileSync(t(w).cc, t(w).cc + '.new.4242');
      put(t(w).cc + '.pmhwc-mcp-policy-backup', '{ broken');
    },
    steps: [{ args: ['--scan'] }, { args: ['--scan', '--surfaces=claude-code'] }],
  },
  {
    name: 'policy-install-check-uninstall',
    setup: (w) => putJson(t(w).cc, { numStartups: 7, mcpServers: { mine: { command: '/bin/echo' } } }),
    steps: [P('check'), P('dry-run'), P('install'), P('install'), P('check'), { args: ['--policy', '--mode=check', '--stamp=release: other; commit: other'] }, { args: ['--policy', '--mode=dry-run', '--stamp=release: other; commit: other'] }, P('uninstall'), P('uninstall')],
  },
  {
    name: 'policy-refusals',
    setup: (w) => putJson(t(w).cc, { mcpServers: { 'chrome-devtools': { command: 'npx', args: ['chrome-devtools-mcp@latest'] } } }),
    steps: [P('install'), P('install', '--stamp=x'), { args: P('install').args, pre: (w) => put(t(w).cc, '[1, 2]') }, { args: P('install').args, pre: (w) => put(t(w).cc, '{"mcpServers": []}') }, { args: P('install').args, pre: (w) => put(t(w).cc, '{ nope') }],
  },
  { name: 'policy-not-installed', dirs: [], steps: [P('install'), P('check')] },
  {
    name: 'active-install-check-uninstall',
    setup: activeHome,
    steps: [A('check'), A('dry-run'), A('install'), A('check'), A('install'), A('uninstall'), A('check')],
  },
  {
    name: 'active-undeclared-and-absent',
    setup: (w) => {
      activeHome(w);
      source(w, { version: 1, servers: { 'set-a': { command: '/bin/echo' } } });
    },
    steps: [A('check'), A('install'), { args: A('install').args, pre: (w) => fs.rmSync(sourcePath(w)) }],
  },
  {
    name: 'active-a-server-joins-the-set',
    setup: activeHome,
    steps: [
      A('install'),
      { args: A('install').args, pre: (w) => source(w, { version: 1, active_set: {}, servers: { 'set-a': { command: '/bin/echo' }, 'out-b': { command: '/bin/echo' } } }) },
      { args: A('install').args, pre: (w) => source(w, { version: 1, servers: { 'set-a': { command: '/bin/echo' } } }) },
    ],
  },
  {
    name: 'active-with-the-policy',
    setup: (w) => source(w, { version: 1, active_set: {}, servers: { 'set-a': { command: '/bin/echo', surfaces: ['claude-code'] }, 'chrome-devtools': policyCopy(), 'fake-secret': { command: '/bin/cat', secrets: { S_TOKEN: 'env:S_SRC,keychain:synthetic.svc' } } } }),
    steps: [P('install'), A('check'), A('install'), A('check')],
  },
];
