// The previous release's own tree, for the tests of what an install does over a home that release wrote: the
// tag's files, extracted with git archive, so the home under test is that code's real output and never a
// hand-made copy of it. Tests only; POSIX (it needs git and tar). CI checks out the whole history with its tags,
// and there a missing tag is a failure, never a skip.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractRevision } from './parity.js';

/** The last release that installed for Codex and Kiro, and the commit its tag names. */
export const PREVIOUS = 'v11.4.0';
const PREVIOUS_COMMIT = '9075fcc64b2d4400d73e431dd291304403ef1cc9';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

/**
 * Extract the previous release into dir (created), and return its ./mhw entry, or null when this checkout does
 * not hold it (a shallow clone, or a source archive).
 * @param {string} dir
 */
export function previousRelease(dir) {
  const found = [PREVIOUS, PREVIOUS_COMMIT].some((rev) => extractRevision(ROOT, rev, dir));
  if (!found && process.env.CI) throw new Error('this checkout does not hold ' + PREVIOUS + ' (fetch the tags)');
  return found ? path.join(dir, 'bin', 'mhw.js') : null;
}
