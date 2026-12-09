#!/usr/bin/env node
// The analytics read server (#443, ADR-0064): a local MCP server with ONE read-only tool, `run_report`,
// over the Google Analytics Data API. The funnel-review rite reads the site's own analytics through it
// instead of driving the owner's authenticated browser.
//
// It is started through the Keychain launcher (`mhw mcp launch`, ADR-0017), declared in the owner's local
// MCP definition:
//
//   "secrets": { "GA_SERVICE_ACCOUNT_KEY": "keychain:mcp.google-analytics.GA_SERVICE_ACCOUNT_KEY" },
//   "env":     { "GA_PROPERTY_ID": "<the property's numeric id>" }
//
// so the service-account key reaches this process as an environment value read from the login Keychain at
// launch, and is never written to a file. The stored value is the key's JSON or a one-line base64 of it
// (decodeKey). This file never prints the key, a token or an upstream body: every message names what
// failed (the variable, the Keychain item, the endpoint, the HTTP status and Google's error code word).
// A BLOCKER line is one of: credential missing, unusable or refused; property not declared or not found;
// service unreachable or failing (an outage or rate limit, never the credential's fault). Any other error
// is a request the caller must correct. `--check-key` checks the stored key locally, sending nothing.
//
// Least privilege is held by the credential, not by this code: the service account holds the Viewer role
// on the analytics property and nothing else, and the only OAuth scope this server ever requests is
// SCOPE below. The code adds a second bound: it sends requests to exactly two URLs (the token endpoint
// and the property's runReport endpoint) and exposes no other method.
//
// The transport is MCP over stdio: one JSON-RPC 2.0 message per line. node: modules only, so the file
// runs on its own wherever it is.
import crypto from 'node:crypto';
import readline from 'node:readline';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

export const SCOPE = 'https://www.googleapis.com/auth/analytics.readonly';
export const TOKEN_URL = 'https://oauth2.googleapis.com/token';
export const KEY_VAR = 'GA_SERVICE_ACCOUNT_KEY';
export const KEY_ITEM = 'mcp.google-analytics.GA_SERVICE_ACCOUNT_KEY';
export const PROPERTY_VAR = 'GA_PROPERTY_ID';
export const TOOL = 'run_report';
const SERVER_NAME = 'mhw-analytics-read';
const SERVER_VERSION = '1';
const DEFAULT_PROTOCOL = '2025-06-18';
const NAME_RE = /^[A-Za-z][A-Za-z0-9_]*(?::[A-Za-z0-9_]+)?$/;
const DATE_RE = /^(?:\d{4}-\d{2}-\d{2}|today|yesterday|\d{1,4}daysAgo)$/;
const MAX_LIMIT = 10000;

/** @param {string} propertyId */
export const reportUrl = (propertyId) => 'https://analyticsdata.googleapis.com/v1beta/properties/' + propertyId + ':runReport';

/** A failure the rite must report as a blocker, by name. */
export class Blocker extends Error {}

/** @param {Buffer | string} b */
const b64url = (b) => Buffer.from(b).toString('base64url');

/**
 * The key document from the stored value: the service-account JSON itself, or a one-line base64 of it
 * (the form the owner can store through `security -i` without the value in any argv, ADR-0064). Decoded in
 * memory only; null when it is neither.
 * @param {string} raw
 */
export function decodeKey(raw) {
  const text = raw.trim();
  /** @param {string} t */
  const parse = (t) => {
    try {
      return JSON.parse(t);
    } catch {
      return null;
    }
  };
  if (text.startsWith('{')) return parse(text);
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(text)) return null;
  return parse(Buffer.from(text, 'base64').toString('utf8'));
}

/**
 * The credential, parsed from the environment; never echoed.
 * @param {Record<string, string | undefined>} env @param {{ keyOnly?: boolean }} [opts]
 * @returns {{ email: string, key: string, property: string }}
 */
export function credential(env, opts = {}) {
  const raw = env[KEY_VAR];
  if (!raw) {
    throw new Blocker('BLOCKER analytics credential missing: ' + KEY_VAR + ' is not set (login Keychain item '
      + KEY_ITEM + '; the launcher normally refuses to start without it)');
  }
  /** @type {any} */
  const doc = decodeKey(raw);
  if (!doc || typeof doc !== 'object' || doc.type !== 'service_account' || typeof doc.client_email !== 'string'
    || typeof doc.private_key !== 'string') {
    throw new Blocker('BLOCKER analytics credential unusable: ' + KEY_VAR + ' (login Keychain item ' + KEY_ITEM
      + ') is not a service-account key');
  }
  if (doc.token_uri !== undefined && doc.token_uri !== TOKEN_URL) {
    throw new Blocker('BLOCKER analytics credential unusable: ' + KEY_VAR + ' names a token endpoint other than ' + TOKEN_URL);
  }
  if (opts.keyOnly) return { email: doc.client_email, key: doc.private_key, property: '' };
  const property = env[PROPERTY_VAR] || '';
  if (!/^\d+$/.test(property)) {
    throw new Blocker('BLOCKER analytics property not declared: ' + PROPERTY_VAR + ' must be the property\'s numeric id');
  }
  return { email: doc.client_email, key: doc.private_key, property };
}

/**
 * The signed JWT assertion for the token exchange (RFC 7523), scope fixed to SCOPE.
 * @param {string} email @param {string} key @param {number} nowSec
 */
export function assertion(email, key, nowSec) {
  const head = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = b64url(JSON.stringify({ iss: email, scope: SCOPE, aud: TOKEN_URL, iat: nowSec, exp: nowSec + 3600 }));
  const data = head + '.' + claims;
  let sig;
  try {
    sig = crypto.sign('RSA-SHA256', Buffer.from(data), key);
  } catch {
    throw new Blocker('BLOCKER analytics credential unusable: the private key in ' + KEY_VAR + ' (login Keychain item '
      + KEY_ITEM + ') cannot sign');
  }
  return data + '.' + b64url(sig);
}

/** The upstream error code word (PERMISSION_DENIED, invalid_grant), or ''; never its message. @param {any} res */
async function codeOf(res) {
  const body = await jsonOf(res);
  const s = body && body.error && typeof body.error === 'object' ? body.error.status : body && body.error;
  return typeof s === 'string' && /^[A-Za-z_]{1,40}$/.test(s) ? ' ' + s : '';
}

/** The service failing, not the credential: an outage or a rate limit. @param {any} res @param {string} what */
async function failing(res, what) {
  return new Blocker('BLOCKER analytics service failing: ' + what + ' answered HTTP ' + res.status + (await codeOf(res))
    + ' (the credential is not the cause; retry later)');
}

/** A body read as JSON, or null; an unreadable body never reaches a message. @param {any} res */
async function jsonOf(res) {
  try {
    return await res.json();
  } catch {
    return null;
  }
}

/** An upstream status, named without its body. @param {any} res @param {string} what */
async function refused(res, what) {
  const code = await codeOf(res);
  return new Blocker('BLOCKER analytics credential refused by ' + what + ': HTTP ' + res.status + code + ' ('
    + KEY_VAR + ', login Keychain item ' + KEY_ITEM + ')');
}

/**
 * Validated runReport request body from the tool arguments; a refusal names the argument, never a value it
 * cannot vouch for.
 * @param {any} args
 */
export function requestBody(args) {
  if (!args || typeof args !== 'object') throw new Error('arguments must be an object');
  const { start_date: start, end_date: end, metrics, dimensions = [], dimension_filter: filter, limit } = args;
  if (typeof start !== 'string' || !DATE_RE.test(start)) throw new Error('start_date must be YYYY-MM-DD, today, yesterday or NdaysAgo');
  if (typeof end !== 'string' || !DATE_RE.test(end)) throw new Error('end_date must be YYYY-MM-DD, today, yesterday or NdaysAgo');
  const names = (/** @type {any} */ list, /** @type {string} */ what, /** @type {boolean} */ required) => {
    if (!Array.isArray(list) || (required && list.length === 0) || list.length > 10
      || !list.every((n) => typeof n === 'string' && NAME_RE.test(n))) {
      throw new Error(what + ' must be ' + (required ? '1 to 10' : 'at most 10') + ' API names');
    }
    return list.map((name) => ({ name }));
  };
  /** @type {Record<string, any>} */
  const body = { dateRanges: [{ startDate: start, endDate: end }], metrics: names(metrics, 'metrics', true) };
  if (dimensions.length) body.dimensions = names(dimensions, 'dimensions', false);
  if (filter !== undefined) {
    if (!filter || typeof filter !== 'object' || Array.isArray(filter)) throw new Error('dimension_filter must be an object');
    body.dimensionFilter = filter;
  }
  if (limit !== undefined) {
    if (!Number.isInteger(limit) || limit < 1 || limit > MAX_LIMIT) throw new Error('limit must be an integer from 1 to ' + MAX_LIMIT);
    body.limit = limit;
  }
  return body;
}

/**
 * The server state: one cached token, the injected environment, fetch and clock.
 * @param {{ env: Record<string, string | undefined>, fetch: typeof fetch, now?: () => number }} deps
 */
export function server(deps) {
  const now = deps.now || (() => Date.now());
  /** @type {{ token: string, until: number } | null} */
  let cached = null;

  /** @param {{ email: string, key: string }} cred */
  async function token(cred) {
    if (cached && cached.until > now()) return cached.token;
    const jwt = assertion(cred.email, cred.key, Math.floor(now() / 1000));
    let res;
    try {
      res = await deps.fetch(TOKEN_URL, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: jwt }).toString(),
      });
    } catch {
      throw new Blocker('BLOCKER analytics unreachable: the token endpoint ' + TOKEN_URL + ' did not answer');
    }
    if ([400, 401, 403].includes(res.status)) throw await refused(res, 'the token endpoint');
    if (!res.ok) throw await failing(res, 'the token endpoint');
    /** @type {any} */
    const body = await jsonOf(res);
    if (!body || typeof body.access_token !== 'string') {
      throw new Blocker('BLOCKER analytics service failing: the token endpoint returned no token (the credential is not the cause; retry later)');
    }
    const life = Number.isFinite(body.expires_in) ? body.expires_in : 3600;
    cached = { token: body.access_token, until: now() + Math.max(0, life - 60) * 1000 };
    return cached.token;
  }

  /** @param {any} args */
  async function runReport(args) {
    const body = requestBody(args);
    const cred = credential(deps.env);
    const access = await token(cred);
    let res;
    try {
      res = await deps.fetch(reportUrl(cred.property), {
        method: 'POST',
        headers: { authorization: 'Bearer ' + access, 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
    } catch {
      throw new Blocker('BLOCKER analytics unreachable: the Data API did not answer');
    }
    if (res.status === 401 || res.status === 403) {
      cached = null;
      throw await refused(res, 'the Data API');
    }
    if (res.status === 404) throw new Blocker('BLOCKER analytics property not found: HTTP 404 (' + PROPERTY_VAR + ')');
    if (res.status === 429 || res.status >= 500) throw await failing(res, 'the Data API');
    if (!res.ok) throw new Error('the report request was rejected: HTTP ' + res.status + (await codeOf(res)) + '; correct the arguments');
    /** @type {any} */
    const out = await jsonOf(res);
    if (!out || typeof out !== 'object') throw new Blocker('BLOCKER analytics service failing: the Data API returned an unreadable report (retry later)');
    return {
      dimensionHeaders: out.dimensionHeaders || [],
      metricHeaders: out.metricHeaders || [],
      rows: out.rows || [],
      rowCount: out.rowCount || 0,
    };
  }

  const tools = [{
    name: TOOL,
    description: 'Read one report from the site analytics property (Google Analytics Data API runReport), read-only. '
      + 'Returns headers, rows and the row count. A missing or refused credential is an error starting with BLOCKER.',
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    inputSchema: {
      type: 'object',
      properties: {
        start_date: { type: 'string', description: 'YYYY-MM-DD, today, yesterday or NdaysAgo' },
        end_date: { type: 'string', description: 'YYYY-MM-DD, today, yesterday or NdaysAgo' },
        metrics: { type: 'array', items: { type: 'string' }, description: 'Data API metric names, 1 to 10' },
        dimensions: { type: 'array', items: { type: 'string' }, description: 'Data API dimension names, at most 10' },
        dimension_filter: { type: 'object', description: 'A Data API FilterExpression' },
        limit: { type: 'integer', minimum: 1, maximum: MAX_LIMIT },
      },
      required: ['start_date', 'end_date', 'metrics'],
    },
  }];

  /**
   * One JSON-RPC message in, one response out (null for a notification).
   * @param {any} msg
   * @returns {Promise<any>}
   */
  async function handle(msg) {
    if (!msg || typeof msg !== 'object' || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') {
      return { jsonrpc: '2.0', id: msg && msg.id !== undefined ? msg.id : null, error: { code: -32600, message: 'invalid request' } };
    }
    if (msg.id === undefined) return null; // a notification: nothing is answered
    const reply = (/** @type {any} */ result) => ({ jsonrpc: '2.0', id: msg.id, result });
    if (msg.method === 'initialize') {
      const asked = msg.params && typeof msg.params.protocolVersion === 'string' ? msg.params.protocolVersion : DEFAULT_PROTOCOL;
      return reply({ protocolVersion: asked, capabilities: { tools: {} }, serverInfo: { name: SERVER_NAME, version: SERVER_VERSION } });
    }
    if (msg.method === 'ping') return reply({});
    if (msg.method === 'tools/list') return reply({ tools });
    if (msg.method === 'tools/call') {
      const name = msg.params && msg.params.name;
      if (name !== TOOL) return { jsonrpc: '2.0', id: msg.id, error: { code: -32602, message: 'unknown tool' } };
      try {
        const out = await runReport(msg.params.arguments);
        return reply({ content: [{ type: 'text', text: JSON.stringify(out) }], isError: false });
      } catch (e) {
        const text = e instanceof Blocker || e instanceof Error ? e.message : 'the report failed';
        return reply({ content: [{ type: 'text', text }], isError: true });
      }
    }
    return { jsonrpc: '2.0', id: msg.id, error: { code: -32601, message: 'method not found' } };
  }

  return { handle };
}

/** Serve on stdio until stdin closes. */
async function main() {
  // node opens its inspector on SIGUSR1 when nothing listens for it, and the launcher forwards SIGUSR1 here
  // (src/commands/mcp-launch.js); this process holds the key, so the signal is listened for and ignored.
  process.on('SIGUSR1', () => {});
  if (process.argv.includes('--check-key')) {
    // Local only, no network: is the stored key a service-account key that signs? (ADR-0064, the owner's
    // store-and-launch measurement.) It prints a fixed line, never a value.
    try {
      const c = credential(process.env, { keyOnly: true });
      assertion(c.email, c.key, 0);
      process.stdout.write('OK analytics key usable: a service-account key that signs (' + KEY_VAR + '); nothing was sent\n');
    } catch (e) {
      process.stdout.write((e instanceof Blocker ? e.message : 'BLOCKER analytics credential unusable') + '\n');
      process.exitCode = 1;
    }
    return;
  }
  const s = server({ env: process.env, fetch: globalThis.fetch });
  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
  for await (const line of rl) {
    if (!line.trim()) continue;
    let msg;
    try {
      msg = JSON.parse(line);
    } catch {
      process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'parse error' } }) + '\n');
      continue;
    }
    const out = await s.handle(msg);
    if (out) process.stdout.write(JSON.stringify(out) + '\n');
  }
}

/** The URL of the script node was asked to run, or '' when there is none. */
function invoked() {
  try {
    return process.argv[1] ? pathToFileURL(fs.realpathSync(process.argv[1])).href : '';
  } catch {
    return '';
  }
}
if (import.meta.url === invoked()) await main();
