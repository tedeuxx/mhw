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
  for (const needle of ['@anthropic-ai/claude-code', '@openai/codex', 'cli.kiro.dev/install', 'USER node']) assert.ok(text.includes(needle), needle);
});
