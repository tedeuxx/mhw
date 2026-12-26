// Golden files (convention 3 of #470): the original implementation's normalised transcripts, committed
// under test/golden/<slice>/, so parity survives the original's deletion as a regression test.
// PHW_UPDATE_GOLDEN=1 writes them instead of reading them; the parity test refuses to do that against
// anything but the recorded base revision.
import './isolate.js';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * A recorded text with today's name: the golden files were recorded when phw was called mhw, and they stay as they
 * were recorded. Both names have three letters, so no padding or column moves. What an earlier release wrote on a
 * machine keeps its name: the backup suffix (.pmhwc-), the prompt hook and the term check it registered, and its container sessions.
 * @param {string} text
 */
export const renamed = (text) => text.replace(/(PMHWC|pmhwc|localhost\/mhw-session|mhw-login-\w+|mhw third-party term check|bin\/mhw\.js(?:\\?["'\\])* hook prompt)|mhw|MHW/g,
  (m, kept) => kept ?? (m === 'mhw' ? 'phw' : 'PHW'));

/**
 * The other way round, for a golden that holds digests of what phw wrote: today's output with the name it had when
 * the golden was recorded, before it is hashed, so the digest is compared too.
 * @param {string} text
 */
export const asRecorded = (text) => text.replaceAll('phw', 'mhw').replaceAll('PHW', 'MHW');

/** A copy of a frozen input tree whose .conf files, which phw's parsers read, carry today's name; a brief and a skill are copied
 * as they are, because what phw writes from one carries its digest. @param {string} from @param {string} to */
export function copyRenamed(from, to) {
  fs.cpSync(from, to, { recursive: true });
  for (const f of fs.readdirSync(to, { recursive: true, encoding: 'utf8' })) {
    const p = path.join(to, f);
    if (p.endsWith('.conf') && fs.lstatSync(p).isFile()) fs.writeFileSync(p, renamed(fs.readFileSync(p, 'utf8')));
  }
}

export const GOLDEN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'golden');

/**
 * @param {string} slice e.g. 'S01'
 * @param {string} name a file under the slice's directory
 */
export function goldenPath(slice, name) {
  return path.join(GOLDEN, slice, name);
}

/**
 * @param {string} slice
 * @param {string} name
 * @param {{ raw?: boolean }} [o] raw: as it was recorded, for a test whose inputs are frozen beside it
 * @returns {any}
 */
export function readGolden(slice, name, o = {}) {
  return JSON.parse((o.raw ? String : renamed)(fs.readFileSync(goldenPath(slice, name), 'utf8')));
}

/**
 * @param {string} slice
 * @param {string} name
 * @param {unknown} value
 */
export function writeGolden(slice, name, value) {
  const file = goldenPath(slice, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(value, null, 2) + '\n');
}

export const UPDATE = process.env.PHW_UPDATE_GOLDEN === '1';
