// The one container definition (#620, ADR-0067): runtime-neutral, and its base an official image pinned by
// digest. Reads the file only; building it is measured in the pull request (Podman on the reference machine)
// and by .github/workflows/container-image.yml (Docker on a GitHub-hosted runner), not here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const FILE = path.join(ROOT, 'global', 'container', 'Containerfile');

/**
 * Every FROM line's image, and whether each is pinned by an @sha256: digest of 64 hex digits.
 * @param {string} text
 * @returns {Array<{ image: string, pinned: boolean }>}
 */
export function bases(text) {
  return text.split('\n').filter((l) => /^\s*FROM\s/i.test(l)).map((l) => {
    const image = l.trim().split(/\s+/).find((w, i) => i > 0 && !w.startsWith('--')) || '';
    return { image, pinned: /@sha256:[0-9a-f]{64}$/.test(image) };
  });
}

test('the definition is at global/container/Containerfile, and every base is pinned by digest', () => {
  const found = bases(fs.readFileSync(FILE, 'utf8'));
  assert.ok(found.length >= 1, 'no FROM line');
  for (const b of found) assert.ok(b.pinned, 'not pinned by digest: ' + b.image);
  // An official image: Docker Hub's library namespace.
  assert.match(found[0].image, /^docker\.io\/library\/[a-z0-9.-]+:[\w.-]+@sha256:/);
});

test('the check fails on a tag-only base (and on a short or uppercase digest)', () => {
  for (const bad of ['FROM node:24-bookworm-slim', 'FROM docker.io/library/node:latest AS base', 'FROM node@sha256:abc',
    'FROM --platform=linux/amd64 node:24', 'FROM node@sha256:' + 'A'.repeat(64)]) {
    assert.ok(bases(bad).some((b) => !b.pinned), bad);
  }
  assert.ok(bases('FROM --platform=linux/amd64 node:24@sha256:' + 'a'.repeat(64)).every((b) => b.pinned));
});

test('the definition names no runtime: one file for Podman and Docker alike', () => {
  const text = fs.readFileSync(FILE, 'utf8').split('\n').filter((l) => !l.trimStart().startsWith('#')).join('\n');
  assert.doesNotMatch(text, /podman|docker(?!\.io\/library\/)/i);
  // The three agent harnesses, installed for an unprivileged user.
  for (const needle of ['@anthropic-ai/claude-code@', '@openai/codex@', 'prod.download.cli.kiro.dev/stable/', 'USER node']) assert.ok(text.includes(needle), needle);
});

/**
 * The supply-chain findings a Containerfile must not carry: a download piped into a shell, an npm install that
 * runs every package's scripts, an npm package without an exact version, a curl not held to HTTPS and TLS 1.2.
 * @param {string} text the file without its comment lines
 * @returns {string[]}
 */
export function supplyFindings(text) {
  const out = [];
  const runs = text.replace(/\\\n/g, ' ');
  if (/\b(?:curl|wget)\b[^\n;&]*\|\s*(?:ba|z)?sh\b/.test(runs)) out.push('a download piped into a shell');
  for (const m of runs.matchAll(/\bnpm\s+(?:install|i|ci)\b([^\n;&]*)/g)) {
    if (!/--ignore-scripts\b/.test(m[1])) out.push('npm install without --ignore-scripts');
    for (const p of m[1].split(/\s+/).filter((w) => /^"?@?[a-z]/.test(w) && !w.startsWith('-'))) {
      if (!/@(?:\d+\.\d+\.\d+|\$\{[A-Z_]+\})"?$/.test(p.replace(/^"?@/, ''))) out.push('npm package without an exact version: ' + p);
    }
  }
  // curl in command position (after RUN or a separator), not as an apt package name.
  for (const m of runs.matchAll(/(?:\bRUN\s+|[;&|]\s*)curl\b([^\n;&|]*)/g)) {
    if (!m[1].includes("--proto '=https'") || !/--tlsv1\.[23]\b/.test(m[1])) out.push('curl not held to HTTPS and TLS 1.2');
  }
  if (/\bcurl\b/.test(runs) && !/sha256sum -c/.test(runs)) out.push('a download with no checksum check');
  return out;
}

const code = (/** @type {string} */ t) => t.split('\n').filter((l) => !l.trimStart().startsWith('#')).join('\n');

test('the definition carries no supply-chain finding, and each finding is caught when planted', () => {
  const text = code(fs.readFileSync(FILE, 'utf8'));
  assert.deepEqual(supplyFindings(text), []);
  const planted = [
    ['RUN curl -fsSL https://x.example/install | bash', 'piped'],
    ['RUN npm install -g --ignore-scripts @openai/codex', 'exact version'],
    ['RUN npm install -g @openai/codex@1.2.3', '--ignore-scripts'],
    ["RUN curl -fsSL -o f https://x.example/f && echo \"0  f\" | sha256sum -c -", 'HTTPS'],
    ["RUN curl --proto '=https' --tlsv1.2 -fsSL -o f https://x.example/f", 'checksum'],
  ];
  for (const [line, what] of planted) assert.ok(supplyFindings(line).some((x) => x.includes(what)), line);
});
