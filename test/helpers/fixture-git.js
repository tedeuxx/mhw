// A throwaway git repository for the fixed-pattern check's tests (#588, #725): git run with the global and
// system configuration off and fixed identities, and a repository whose first commit origin/main already holds.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { J } from '../clean/corpus.js';

/**
 * A git runner: g(repo, args) runs git -C repo args and returns its stdout, failing the test on a non-zero exit.
 * @param {string} git the git executable @param {string} home the HOME it runs with
 */
export function fixtureGit(git, home) {
  /** @param {string} repo @param {string[]} args */
  return (repo, args) => {
    const p = spawnSync(git, ['-C', repo, ...args], {
      encoding: 'utf8',
      env: {
        PATH: process.env.PATH || '', HOME: home, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1',
        GIT_AUTHOR_NAME: 'Fixture', GIT_AUTHOR_EMAIL: J('fixture', '@', 'example.com'), GIT_COMMITTER_NAME: 'Fixture',
        GIT_COMMITTER_EMAIL: J('fixture', '@', 'example.com'),
      },
    });
    assert.equal(p.status, 0, p.stderr);
    return p.stdout;
  };
}

/**
 * A repository with one commit already on its remote-tracking ref, then the given unpushed commits.
 * @param {(repo: string, args: string[]) => string} g a fixtureGit runner @param {string} base the parent directory
 * @param {string} name @param {Array<{ file?: string, text?: string, message: string }>} [unpushed]
 */
export function fixtureRepo(g, base, name, unpushed = []) {
  const r = path.join(base, name);
  fs.mkdirSync(r);
  g(r, ['init', '-q', '-b', 'main']);
  fs.writeFileSync(path.join(r, 'README.md'), 'start\n');
  g(r, ['add', '.']);
  g(r, ['commit', '-q', '-m', 'start']);
  g(r, ['update-ref', 'refs/remotes/origin/main', 'HEAD']);
  for (const [i, c] of unpushed.entries()) {
    fs.writeFileSync(path.join(r, c.file || 'f' + i + '.txt'), c.text ?? 'line ' + i + '\n');
    g(r, ['add', '.']);
    g(r, ['commit', '-q', '-m', c.message]);
  }
  return r;
}
