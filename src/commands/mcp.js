// mhw mcp, with no argument (#750): the MCP step of `mhw install` on its own. The same two runs of
// src/render/mcp.js, with the same stamp: --policy (chrome-devtools, what earlier releases rendered, the
// credential launcher), then --active (the MCP active set).
//
// It says what will change and waits for RETURN, as install does. It takes no flag: without a terminal it
// changes nothing and names `mhw install --yes`, which runs this step too. What an agent session may not
// write, the renderer refuses or skips here as it does under install; nothing here loosens that.
//
// Exit 0 done, nothing to change, or no terminal · 1 aborted · 2 or 3 something the renderer refused.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { STDIO, capture, confirm, heading, interactive } from '../lib/lifecycle.js';
import { deriveStamp } from '../lib/user-layer.js';
import { readVersion } from './install-user.js';

/** @typedef {Record<string, string | undefined>} Env */
/** @typedef {import('../lib/lifecycle.js').Io} Io */

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const RENDER = path.join(ROOT, 'src', 'render', 'mcp.js');

/**
 * @param {Env} env @param {Io} [io]
 * @param {{ asking?: boolean, confirm?: typeof confirm }} [t] tests only: a terminal or not, and the RETURN answer
 * @returns {number}
 */
export function mcpInstall(env, io = STDIO, t = {}) {
  const version = readVersion(ROOT);
  if (!version) {
    io.err('cannot read current_version from .bumpversion.toml\n');
    return 2;
  }
  const stamp = deriveStamp(ROOT, version, env);
  /** @type {Env} */
  const child = { ...env };
  delete child.MHW_JOURNAL; // an inherited journal belongs to another run
  /** Both runs in one mode: the worst code, and every line. @param {string} mode @returns {[number, string[]]} */
  const both = (mode) => {
    const runs = ['--policy', '--active'].map((which) => capture(process.execPath, [RENDER, which, '--mode=' + mode, '--stamp=' + stamp], child));
    return [Math.max(...runs.map(([code]) => code)), runs.flatMap(([, lines]) => lines)];
  };
  const print = (/** @type {string[]} */ lines) => {
    for (const l of lines) io.out(l + '\n');
  };
  const [drift, checked] = both('check');
  if (drift === 0) {
    heading('The MCP servers already match this release', env, io);
    return 0;
  }
  // A refused definition is said, and what does not depend on it (the browser denial) is still offered.
  if (drift > 1 && !checked.some((l) => /^(DRIFT|MISSING|STAMP|STALE) /.test(l))) {
    print(checked);
    return drift;
  }
  heading('mhw will change the MCP servers:', env, io);
  print(both('dry-run')[1]);
  if (!(t.asking ?? interactive())) {
    io.out('\nNothing was changed: no terminal to confirm in. Run `mhw mcp` in a terminal; `mhw install --yes` runs this step too.\n');
    return 0;
  }
  io.out('\n');
  if (!(t.confirm || confirm)(env, io)) {
    io.out('Aborted; nothing was changed.\n');
    return 1;
  }
  const [code, done] = both('install');
  print(done);
  if (code === 0) io.out('RESTART REQUIRED: open fresh Claude Code sessions before further work.\n');
  return code;
}
