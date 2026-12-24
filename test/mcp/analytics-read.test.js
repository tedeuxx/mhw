// The analytics read server (#443, ADR-0064). Every credential here is synthetic: an RSA key generated
// for the test run and a made-up service-account email. No test reaches the network: fetch is a stub that
// records each request, and the stdio test starts the server with no credential, so it never calls out.
import '../helpers/isolate.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  server, credential, assertion, requestBody, reportUrl, decodeKey, SCOPE, TOKEN_URL, KEY_VAR, KEY_ITEM, PROPERTY_VAR, TOOL,
} from '../../src/mcp/analytics-read.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SERVER = path.join(ROOT, 'src', 'mcp', 'analytics-read.js');
const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const PEM = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
const EMAIL = 'synthetic-service-account-reader'; // not an address: the server only signs it as iss
const KEY_JSON = JSON.stringify({ type: 'service_account', client_email: EMAIL, private_key: PEM, token_uri: TOKEN_URL });
const PROPERTY = '123456';
const ENV = { [KEY_VAR]: KEY_JSON, [PROPERTY_VAR]: PROPERTY };
const ARGS = { start_date: '2026-11-01', end_date: '2026-11-30', metrics: ['sessions'], dimensions: ['sessionDefaultChannelGroup'] };
const TOKEN = 'synthetic-access-token';

/** A fetch stub: answers by URL, records every call. @param {Record<string, any>} [over] */
function stub(over = {}) {
  /** @type {Array<{ url: string, init: any }>} */
  const calls = [];
  const answers = {
    [TOKEN_URL]: { status: 200, body: { access_token: TOKEN, expires_in: 3600 } },
    [reportUrl(PROPERTY)]: { status: 200, body: { dimensionHeaders: [{ name: 'sessionDefaultChannelGroup' }], metricHeaders: [{ name: 'sessions' }], rows: [{ dimensionValues: [{ value: 'Direct' }], metricValues: [{ value: '42' }] }], rowCount: 1 } },
    ...over,
  };
  /** @type {any} */
  const fetch = async (/** @type {string} */ url, /** @type {any} */ init) => {
    calls.push({ url, init });
    const a = answers[url];
    if (!a) throw new Error('unexpected url');
    if (a === 'throw') throw new Error('network down');
    return { ok: a.status >= 200 && a.status < 300, status: a.status, json: async () => {
      if (a.raw !== undefined) throw new SyntaxError('Unexpected token in JSON: ' + a.raw);
      return a.body;
    } };
  };
  return { fetch, calls };
}

/** @param {any} h @param {any} args */
const call = (h, args, id = 1) => h.handle({ jsonrpc: '2.0', id, method: 'tools/call', params: { name: TOOL, arguments: args } });

test('the token request: a JWT signed by the key, for the read-only scope only, sent to the fixed endpoint', async () => {
  const s = stub();
  const out = await call(server({ env: ENV, fetch: s.fetch, now: () => 1_700_000_000_000 }), ARGS);
  assert.equal(out.result.isError, false);
  assert.equal(s.calls[0].url, TOKEN_URL);
  const form = new URLSearchParams(s.calls[0].init.body);
  assert.equal(form.get('grant_type'), 'urn:ietf:params:oauth:grant-type:jwt-bearer');
  const [h, c, sig] = /** @type {string} */ (form.get('assertion')).split('.');
  assert.ok(crypto.verify('RSA-SHA256', Buffer.from(h + '.' + c), publicKey, Buffer.from(sig, 'base64url')), 'bad signature');
  const claims = JSON.parse(Buffer.from(c, 'base64url').toString());
  assert.deepEqual(claims, { iss: EMAIL, scope: SCOPE, aud: TOKEN_URL, iat: 1_700_000_000, exp: 1_700_003_600 });
  assert.equal(SCOPE, 'https://www.googleapis.com/auth/analytics.readonly');
});

test('the report request: POST to the property runReport only, bearer token, the validated body', async () => {
  const s = stub();
  const out = await call(server({ env: ENV, fetch: s.fetch }), { ...ARGS, limit: 50 });
  assert.equal(s.calls.length, 2);
  assert.equal(s.calls[1].url, 'https://analyticsdata.googleapis.com/v1beta/properties/123456:runReport');
  assert.equal(s.calls[1].init.method, 'POST');
  assert.equal(s.calls[1].init.headers.authorization, 'Bearer ' + TOKEN);
  assert.deepEqual(JSON.parse(s.calls[1].init.body), {
    dateRanges: [{ startDate: '2026-11-01', endDate: '2026-11-30' }],
    metrics: [{ name: 'sessions' }], dimensions: [{ name: 'sessionDefaultChannelGroup' }], limit: 50,
  });
  const data = JSON.parse(out.result.content[0].text);
  assert.equal(data.rowCount, 1);
  assert.equal(data.rows[0].metricValues[0].value, '42');
  for (const c of s.calls) assert.ok([TOKEN_URL, reportUrl(PROPERTY)].includes(c.url), c.url);
});

test('the token is cached until close to expiry, then fetched again', async () => {
  let t = 0;
  const s = stub();
  const h = server({ env: ENV, fetch: s.fetch, now: () => t });
  await call(h, ARGS, 1);
  await call(h, ARGS, 2);
  assert.equal(s.calls.filter((c) => c.url === TOKEN_URL).length, 1);
  t = 3600 * 1000;
  await call(h, ARGS, 3);
  assert.equal(s.calls.filter((c) => c.url === TOKEN_URL).length, 2);
});

test('one tool, read-only: tools/list names run_report alone and marks it read-only', async () => {
  const out = await server({ env: ENV, fetch: stub().fetch }).handle({ jsonrpc: '2.0', id: 1, method: 'tools/list' });
  assert.deepEqual(out.result.tools.map((/** @type {any} */ t) => t.name), [TOOL]);
  assert.equal(out.result.tools[0].annotations.readOnlyHint, true);
  assert.equal(out.result.tools[0].annotations.destructiveHint, false);
  const other = await server({ env: ENV, fetch: stub().fetch }).handle({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'run_admin', arguments: {} } });
  assert.equal(other.error.code, -32602);
});

/** The text of a failing call, and a check that it leaks nothing. @param {any} out */
function blocker(out) {
  assert.equal(out.result.isError, true);
  const text = out.result.content[0].text;
  for (const secret of [PEM, 'PRIVATE KEY', TOKEN, KEY_JSON, B64]) assert.ok(!text.includes(secret), 'the message carries a secret');
  return text;
}

test('a missing credential is a BLOCKER naming the variable and the Keychain item, and calls nothing', async () => {
  const s = stub();
  const text = blocker(await call(server({ env: { [PROPERTY_VAR]: PROPERTY }, fetch: s.fetch }), ARGS));
  assert.match(text, /^BLOCKER analytics credential missing: /);
  assert.ok(text.includes(KEY_VAR) && text.includes(KEY_ITEM));
  assert.equal(KEY_ITEM, 'mcp.google-analytics.GA_SERVICE_ACCOUNT_KEY');
  assert.equal(s.calls.length, 0);
});

test('a refused credential is a BLOCKER naming it and the HTTP status, never the upstream body', async () => {
  const body = { error: { code: 403, status: 'PERMISSION_DENIED', message: 'User ' + EMAIL + ' does not have sufficient permissions' } };
  const s = stub({ [reportUrl(PROPERTY)]: { status: 403, body } });
  const text = blocker(await call(server({ env: ENV, fetch: s.fetch }), ARGS));
  assert.equal(text, 'BLOCKER analytics credential refused by the Data API: HTTP 403 PERMISSION_DENIED (' + KEY_VAR + ', login Keychain item ' + KEY_ITEM + ')');
  const t = stub({ [TOKEN_URL]: { status: 400, body: { error: 'invalid_grant', error_description: 'Invalid JWT Signature.' } } });
  const text2 = blocker(await call(server({ env: ENV, fetch: t.fetch }), ARGS));
  assert.equal(text2, 'BLOCKER analytics credential refused by the token endpoint: HTTP 400 invalid_grant (' + KEY_VAR + ', login Keychain item ' + KEY_ITEM + ')');
  assert.equal(t.calls.length, 1);
});

test('an unusable credential, an undeclared property and an unreachable endpoint are BLOCKERs too', async () => {
  for (const [env, re] of /** @type {Array<[Record<string, string>, RegExp]>} */ ([
    [{ [KEY_VAR]: 'not json', [PROPERTY_VAR]: PROPERTY }, /^BLOCKER analytics credential unusable: /],
    [{ [KEY_VAR]: JSON.stringify({ type: 'service_account', client_email: EMAIL, private_key: 'not a key' }), [PROPERTY_VAR]: PROPERTY }, /cannot sign$/],
    [{ [KEY_VAR]: JSON.stringify({ type: 'service_account', client_email: EMAIL, private_key: PEM, token_uri: 'https://elsewhere.example/token' }), [PROPERTY_VAR]: PROPERTY }, /token endpoint other than/],
    [{ [KEY_VAR]: KEY_JSON }, /^BLOCKER analytics property not declared: GA_PROPERTY_ID/],
  ])) {
    const s = stub();
    assert.match(blocker(await call(server({ env, fetch: s.fetch }), ARGS)), re);
    assert.equal(s.calls.length, 0);
  }
  const down = stub({ [TOKEN_URL]: 'throw' });
  assert.match(blocker(await call(server({ env: ENV, fetch: down.fetch }), ARGS)), /^BLOCKER analytics unreachable: /);
});

test('the arguments are validated before anything is read or sent', async () => {
  for (const bad of [{ ...ARGS, start_date: '1/11/2026' }, { ...ARGS, metrics: [] }, { ...ARGS, metrics: ['sessions; drop'] },
    { ...ARGS, limit: 0 }, { ...ARGS, dimension_filter: [] }]) {
    assert.throws(() => requestBody(bad));
    const s = stub();
    const out = await call(server({ env: ENV, fetch: s.fetch }), bad);
    assert.equal(out.result.isError, true);
    assert.equal(s.calls.length, 0);
  }
  assert.deepEqual(requestBody({ start_date: '28daysAgo', end_date: 'yesterday', metrics: ['customEvent:piece'] }).metrics, [{ name: 'customEvent:piece' }]);
});

test('the parsed credential exposes no more than it needs', () => {
  assert.deepEqual(Object.keys(credential(ENV)).sort(), ['email', 'key', 'property']);
  assert.equal(assertion(EMAIL, PEM, 0).split('.').length, 3);
});

test('stdio: it answers initialize and tools/list, and a call without the credential is the BLOCKER', () => {
  const lines = [
    { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '0' } } },
    { jsonrpc: '2.0', method: 'notifications/initialized' },
    { jsonrpc: '2.0', id: 2, method: 'tools/list' },
    { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: TOOL, arguments: ARGS } },
  ].map((m) => JSON.stringify(m)).join('\r\n') + '\r\n';
  const env = { ...process.env };
  delete env[KEY_VAR];
  const p = spawnSync(process.execPath, [SERVER], { input: lines, encoding: 'utf8', env, timeout: 20000 });
  assert.equal(p.status, 0, p.stderr);
  const out = p.stdout.trim().split(/\r?\n/).map((l) => JSON.parse(l));
  assert.deepEqual(out.map((o) => o.id), [1, 2, 3]);
  assert.equal(out[0].result.serverInfo.name, 'mhw-analytics-read');
  assert.equal(out[2].result.isError, true);
  assert.match(out[2].result.content[0].text, /^BLOCKER analytics credential missing: GA_SERVICE_ACCOUNT_KEY/);
});

test('through the Keychain launcher: a missing secret stops the start by name; a present one reaches the server', () => {
  // env: stands in for keychain: here, so the real Keychain is never read (issue #58); the launcher's
  // keychain: path is launch.test.js's subject.
  const launch = (/** @type {Record<string, string | undefined>} */ extra) => {
    const env = { ...process.env, ...extra };
    for (const k of Object.keys(env)) if (env[k] === undefined) delete env[k];
    return spawnSync(process.execPath, [path.join(ROOT, 'bin', 'mhw.js'), 'mcp', 'launch', '--secret', KEY_VAR + '=env:SYNTH_GA_KEY',
      '--', process.execPath, SERVER], { input: JSON.stringify({ jsonrpc: '2.0', id: 7, method: 'tools/list' }) + '\n', encoding: 'utf8', env, timeout: 20000 });
  };
  const missing = launch({ SYNTH_GA_KEY: undefined });
  assert.notEqual(missing.status, 0);
  assert.equal(missing.stdout, '');
  assert.ok(missing.stderr.includes('secret ' + KEY_VAR + ':'), missing.stderr);
  const present = launch({ SYNTH_GA_KEY: KEY_JSON });
  assert.equal(present.status, 0, present.stderr);
  assert.equal(JSON.parse(present.stdout).result.tools[0].name, TOOL);
  assert.ok(!present.stdout.includes(PEM) && !present.stderr.includes(PEM));
});


const B64 = Buffer.from(KEY_JSON).toString('base64');

test('the stored form: a one-line base64 of the key JSON is decoded in memory and signs like the JSON itself', async () => {
  assert.ok(!B64.includes('\n') && B64.length > 128, 'the synthetic base64 is one line and longer than a typed prompt takes');
  assert.deepEqual(decodeKey(B64), JSON.parse(KEY_JSON));
  assert.deepEqual(decodeKey(B64 + '\n'), JSON.parse(KEY_JSON));
  const s = stub();
  const out = await call(server({ env: { [KEY_VAR]: B64, [PROPERTY_VAR]: PROPERTY }, fetch: s.fetch }), ARGS);
  assert.equal(out.result.isError, false);
  const [h, c, sig] = /** @type {string} */ (new URLSearchParams(s.calls[0].init.body).get('assertion')).split('.');
  assert.ok(crypto.verify('RSA-SHA256', Buffer.from(h + '.' + c), publicKey, Buffer.from(sig, 'base64url')));
  for (const bad of [Buffer.from('not json').toString('base64'), 'not*base64', Buffer.from('{"type":"user"}').toString('base64')]) {
    assert.match(blocker(await call(server({ env: { [KEY_VAR]: bad, [PROPERTY_VAR]: PROPERTY }, fetch: stub().fetch }), ARGS)),
      /^BLOCKER analytics credential unusable: /);
  }
});

test('a non-numeric GA_PROPERTY_ID is refused before anything is sent', async () => {
  for (const id of ['properties/123', 'abc', '12 3']) {
    const s = stub();
    assert.match(blocker(await call(server({ env: { [KEY_VAR]: KEY_JSON, [PROPERTY_VAR]: id }, fetch: s.fetch }), ARGS)),
      /^BLOCKER analytics property not declared: /);
    assert.equal(s.calls.length, 0);
  }
});

test('an outage is not a refusal: 5xx and 429 are "service failing", and say the credential is not the cause', async () => {
  const cases = /** @type {Array<[Record<string, any>, RegExp]>} */ ([
    [{ [TOKEN_URL]: { status: 503, body: { error: 'temporarily_unavailable' } } }, /^BLOCKER analytics service failing: the token endpoint answered HTTP 503 temporarily_unavailable/],
    [{ [reportUrl(PROPERTY)]: { status: 500, body: { error: { status: 'INTERNAL' } } } }, /^BLOCKER analytics service failing: the Data API answered HTTP 500 INTERNAL/],
    [{ [reportUrl(PROPERTY)]: { status: 429, body: { error: { status: 'RESOURCE_EXHAUSTED' } } } }, /^BLOCKER analytics service failing: the Data API answered HTTP 429/],
    [{ [TOKEN_URL]: { status: 200, raw: 'oops-body-text' } }, /^BLOCKER analytics service failing: the token endpoint returned no token/],
    [{ [reportUrl(PROPERTY)]: { status: 200, raw: 'oops-body-text' } }, /^BLOCKER analytics service failing: the Data API returned an unreadable report/],
    [{ [reportUrl(PROPERTY)]: 'throw' }, /^BLOCKER analytics unreachable: the Data API did not answer/],
    [{ [reportUrl(PROPERTY)]: { status: 404, body: {} } }, /^BLOCKER analytics property not found: HTTP 404 \(GA_PROPERTY_ID\)$/],
  ]);
  for (const [over, re] of cases) {
    const text = blocker(await call(server({ env: ENV, fetch: stub(over).fetch }), ARGS));
    assert.match(text, re);
    assert.ok(!text.includes('oops') && !text.includes('refused'), text);
  }
  for (const [over] of cases.slice(0, 5)) assert.match(blocker(await call(server({ env: ENV, fetch: stub(over).fetch }), ARGS)), /the credential is not the cause|retry later/);
});

test('a rejected request (400) is a plain error for the rite to correct, not a BLOCKER, and leaks no body', async () => {
  const s = stub({ [reportUrl(PROPERTY)]: { status: 400, body: { error: { status: 'INVALID_ARGUMENT', message: 'Field oops is not a valid dimension' } } } });
  const text = blocker(await call(server({ env: ENV, fetch: s.fetch }), ARGS));
  assert.equal(text, 'the report request was rejected: HTTP 400 INVALID_ARGUMENT; correct the arguments');
});

test('--check-key: local only, a fixed OK line for a usable key (base64 too), the BLOCKER line otherwise', () => {
  const run = (/** @type {string | undefined} */ key) => {
    const env = { ...process.env };
    delete env[KEY_VAR];
    delete env[PROPERTY_VAR];
    if (key !== undefined) env[KEY_VAR] = key;
    return spawnSync(process.execPath, [SERVER, '--check-key'], { encoding: 'utf8', env, timeout: 20000 });
  };
  for (const key of [KEY_JSON, B64]) {
    const ok = run(key);
    assert.equal(ok.status, 0, ok.stderr);
    assert.equal(ok.stdout, 'OK analytics key usable: a service-account key that signs (' + KEY_VAR + '); nothing was sent\n');
  }
  const missing = run(undefined);
  assert.equal(missing.status, 1);
  assert.match(missing.stdout, /^BLOCKER analytics credential missing: /);
  const bad = run(Buffer.from(JSON.stringify({ type: 'service_account', client_email: EMAIL, private_key: 'nope' })).toString('base64'));
  assert.equal(bad.status, 1);
  assert.match(bad.stdout, /cannot sign\n$/);
});

test('SIGUSR1 opens no debugger in the process that holds the key', { skip: process.platform === 'win32' }, async () => {
  const child = spawn(process.execPath, [SERVER], { env: { ...process.env, [KEY_VAR]: KEY_JSON, [PROPERTY_VAR]: PROPERTY }, stdio: ['pipe', 'pipe', 'pipe'] });
  let err = '';
  child.stderr.on('data', (b) => { err += b; });
  let out = '';
  child.stdout.on('data', (b) => { out += b; });
  // Wait for the server to answer once, so the listener is in place before the signal.
  child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' }) + '\n');
  await new Promise((resolve) => { const t = setInterval(() => { if (out.includes('"id":1')) { clearInterval(t); resolve(null); } }, 10); });
  child.kill('SIGUSR1');
  await new Promise((resolve) => setTimeout(resolve, 500));
  child.stdin.end();
  const code = await new Promise((resolve) => child.on('close', resolve));
  assert.equal(code, 0);
  assert.ok(!err.includes('Debugger listening'), err);
  assert.equal(err, '');
});

test('an unusable stored key never comes back in the message: through the tool and through --check-key (#660 gate)', async () => {
  const stored = [
    KEY_JSON.slice(0, -1),
    JSON.stringify({ type: 'authorized_user', private_key: PEM }),
    JSON.stringify({ type: 'service_account', private_key: PEM }),
  ].flatMap((v) => [v, Buffer.from(v).toString('base64')]);
  for (const value of stored) {
    /** @param {string} text */
    const clean = (text) => {
      assert.match(text, /^BLOCKER analytics credential unusable/);
      for (const secret of [PEM, 'PRIVATE KEY', value]) assert.ok(!text.includes(secret), 'the message carries the stored value');
    };
    const s = stub();
    const out = await call(server({ env: { [KEY_VAR]: value, [PROPERTY_VAR]: PROPERTY }, fetch: s.fetch }), ARGS);
    assert.equal(out.result.isError, true);
    clean(out.result.content[0].text);
    assert.equal(s.calls.length, 0);
    /** @type {Record<string, string | undefined>} */
    const env = { ...process.env, [KEY_VAR]: value };
    delete env[PROPERTY_VAR];
    const p = spawnSync(process.execPath, [SERVER, '--check-key'], { encoding: 'utf8', env, timeout: 20000 });
    assert.equal(p.status, 1);
    clean(p.stdout);
    for (const secret of [PEM, 'PRIVATE KEY', value]) assert.ok(!p.stderr.includes(secret), 'stderr carries the stored value');
  }
});
