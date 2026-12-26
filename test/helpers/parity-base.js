// The one rule for the base revision a "live:" or "golden:" parity arm compares the head with.
//
// The arms were written to compare a slice with the integration branch it lands on, rc/next. They used to
// read the pull request's base (origin/<GITHUB_BASE_REF>), which is rc/next on a slice but main on the
// release candidate (rc/next -> main): there the base was the last release, an old tree whose scripts no
// longer have the shape the arms expect, and the arms failed (PR #672). The base is now rc/next whatever
// the pull request targets. On the release candidate HEAD is rc/next itself, so the merge-base is the
// head's own tree and each arm takes its "the base revision no longer holds ... (this slice has merged)"
// skip, which is what a release candidate should do: every slice in it was compared when it merged.
//
// PHW_PARITY_BASE, when set, is used as given.
import { spawnSync } from 'node:child_process';

/** The integration branch every parity arm compares against, whatever the pull request's base is. */
export const PARITY_BRANCH = 'origin/rc/next';

/**
 * PHW_PARITY_BASE when set; else the merge-base of HEAD with origin/rc/next; else '' (not readable here).
 * @param {string} git absolute path of git @param {string} root the repository
 * @returns {string}
 */
export function parityBase(git, root) {
  if (process.env.PHW_PARITY_BASE) return process.env.PHW_PARITY_BASE;
  const p = spawnSync(git, ['-C', root, 'merge-base', 'HEAD', PARITY_BRANCH], { encoding: 'utf8' });
  return p.status === 0 ? p.stdout.trim() : '';
}
