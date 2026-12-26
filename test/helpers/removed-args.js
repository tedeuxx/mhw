// How a case recorded with an argument phw no longer takes is played now (#700, #751). The transcripts keep the words
// they were recorded with; the runner turns each into what replaced it, so every other byte is still compared:
//   --overlay=X         WORKSTATION_OVERLAY=X in the environment
//   --method            nothing: every install renders the method
//   status --project=X  the directory status runs in
//   check --prerequisites  the prerequisites section alone, run from the tree's own module (check always prints it last)
// The refusal of each word is test/cli-surface.test.js's. node: modules only.
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PREREQUISITES = path.join(path.dirname(fileURLToPath(import.meta.url)), 'prerequisites-driver.js');

/**
 * @param {string} tree the phw under test @param {string[]} args a case's arguments, the command first
 * @returns {{ argv: string[], env: Record<string, string>, cwd: string | null }} what node runs, and what it adds
 */
export function played(tree, args) {
  /** @type {Record<string, string>} */
  const env = {};
  /** @type {string | null} */
  let cwd = null;
  let prerequisites = false;
  const rest = args.filter((a) => {
    if (a.startsWith('--overlay=')) env.WORKSTATION_OVERLAY = a.slice('--overlay='.length);
    else if (args[0] === 'status' && a.startsWith('--project=')) cwd = a.slice('--project='.length) || null;
    else if (args[0] === 'check' && a === '--prerequisites') prerequisites = true;
    else return !(args[0] === 'install' && a === '--method');
    return false;
  });
  return { argv: prerequisites ? [PREREQUISITES, tree] : [path.join(tree, 'bin', 'phw.js'), ...rest], env, cwd };
}
