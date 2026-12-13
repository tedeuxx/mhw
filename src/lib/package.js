// This copy of mhw as a package: its root, its name and its version, read from package.json (Issue #68,
// ADR-0034). It lived in src/commands/postinstall.js until #584 removed the postinstall and `mhw
// postinstall`. node: modules only.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

/** @param {string} root */
function packageJson(root) {
  return JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
}

/**
 * The npm package name of this install: mhw, or the name an earlier release shipped.
 * @param {string} root
 */
export function packageName(root = ROOT) {
  try {
    const name = packageJson(root).name;
    return typeof name === 'string' && name ? name : 'mhw';
  } catch {
    return 'mhw';
  }
}

/**
 * This package's version as install names it: "v" and package.json's version, or "(version not read)".
 * @param {string} root
 */
export function packageVersion(root) {
  try {
    const v = packageJson(root).version;
    return 'v' + (v === undefined ? '?' : String(v));
  } catch {
    return '(version not read)';
  }
}

/**
 * True when this copy is the one `npx` unpacked into its cache (<cache>/_npx/<hash>/node_modules/<name>),
 * the copy `npx -y github:tedeuxx/mhw install` runs (Issue #584). That copy is temporary: npm may clear
 * it at any time, so the workstation is never installed from it.
 * @param {string} root
 */
export function npxCopy(root = ROOT) {
  let dir;
  try {
    dir = fs.realpathSync(root);
  } catch {
    return false;
  }
  const parts = dir.split(path.sep);
  const i = parts.length - 2;
  return i >= 2 && parts[i] === 'node_modules' && parts[i - 2] === '_npx';
}
