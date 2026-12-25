// Which layer carries the deny floor (ADR-0016, 2026-10-05 amendment): the FLOOR lines install.sh prints at
// the end of every run. The Node form of its report_floor (#491, S20 of #470), whose counts were jq programs.
// A report, never a status change: the admin copy is the owner's sudo act (mhw install-admin; install-managed.sh
// until #496), and its drift is mhw install-admin --check's to report.
//
//   node src/render/floor-report.js --settings=FILE --floor-claude=FILE [--managed-root=DIR] [--cmd=TEXT]
//
// node: modules only.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { codepointCompare } from '../lib/jq-json.js';
import { readSettings } from './settings-merge.js';
import { shellCount, records, adminFile } from './allow-list.js';
import { adminSupported, NO_ADMIN_HERE } from '../lib/environment.js';

/** @typedef {import('../lib/jq-json.js').JqValue} JqValue */

const PROG = 'floor-report.js';

/** @param {string} file */
function isFile(file) {
  try {
    return fs.statSync(file).isFile();
  } catch {
    return false;
  }
}

/**
 * report_floor's count of the floor rules a Claude Code settings file denies:
 * `[(.permissions.deny? // [])[] | select(. as $r | $f | index($r))] | unique | length`. The file is read
 * with the merge's own reader: what is not strict JSON (NaN, a byte-order mark, several documents, nesting
 * past 256) counts 0 and is named, so the report never credits a file the merge refused (PR #539 lens F2).
 * @param {string} file @param {string[]} want the floor rules as jq's unique left them (sorted by code point)
 * @returns {{ n: number, note: string }}
 */
export function denied(file, want) {
  if (!isFile(file)) return { n: 0, note: '' };
  const r = readSettings(file);
  if (r.kind === 'jq-only') return { n: 0, note: ' (not read: not strict JSON)' };
  if (r.kind !== 'object') return { n: 0, note: '' };
  return { n: deniedIn(r.value, want), note: '' };
}

/** The count over a read object. @param {Map<string, JqValue>} v @param {string[]} want */
function deniedIn(v, want) {
  const perms = v.get('permissions') ?? null;
  let deny = perms instanceof Map ? (perms.get('deny') ?? null) : null;
  if (deny === null || deny === false) deny = [];
  if (deny instanceof Map) deny = [...deny.values()];
  if (!Array.isArray(deny)) return 0;
  return shellCount(want, deny);
}

/** The text of a file, or '' when it cannot be read. @param {string} file */
function textOf(file) {
  try {
    return fs.readFileSync(file, 'latin1');
  } catch {
    return '';
  }
}

/**
 * The FLOOR lines.
 * @param {Record<string, string>} o
 * @param {{ out: (s: string) => void, platform: string }} io
 */
export function report(o, io) {
  const cmd = o['--cmd'] || './mhw';
  const floorRules = records(textOf(o['--floor-claude'])).filter((l) => l.length > 0);
  const want = [...new Set(floorRules)].sort(codepointCompare);
  const nWant = want.length;
  const user = denied(o['--settings'], want);
  // --managed-root empty: the real admin layer under /.
  const admin = denied(adminFile(o['--managed-root'] || '', io.platform), want);
  io.out('FLOOR   Claude Code: user layer ' + user.n + '/' + nWant + ' rules' + user.note + '; admin layer ' + admin.n + '/' + nWant + ' rules' + admin.note + '\n');
  if (admin.n === nWant) {
    io.out('FLOOR   carried by: the admin layer; the user copy stays as a fallback until it is retired (ADR-0016)\n');
  } else if (user.n !== nWant) {
    io.out('FLOOR   carried by: NO complete layer; run ' + cmd + ' install\n');
  } else if (admin.n > 0) {
    io.out('FLOOR   carried by: the user layer; the admin copy is INCOMPLETE (run ' + cmd + ' install)\n');
  } else {
    // #606: no admin copy to install on a Windows node.
    io.out('FLOOR   carried by: the user layer only; a session flag can drop it (--setting-sources project, measured); '
      + (adminSupported() ? 'install the admin copy with ' + cmd + ' install' : NO_ADMIN_HERE) + '\n');
  }
}

const OPTIONS = new Set(['--settings', '--floor-claude', '--managed-root', '--cmd']);
const REQUIRED = ['--settings', '--floor-claude'];
const USAGE = 'usage: ' + PROG + ' --settings=FILE --floor-claude=FILE [--managed-root=DIR] [--cmd=TEXT]\n';

/**
 * The command line. Returns the exit code.
 * @param {string[]} argv
 * @param {{ out?: (s: string) => void, err?: (s: string) => void, platform?: string }} [io]
 */
export function main(argv, io = {}) {
  const out = io.out || ((s) => process.stdout.write(s));
  const err = io.err || ((s) => process.stderr.write(s));
  /** @type {Record<string, string>} */
  const o = {};
  for (const a of argv) {
    const at = a.indexOf('=');
    const k = at < 0 ? a : a.slice(0, at);
    if (at < 0 || !OPTIONS.has(k) || Object.hasOwn(o, k)) {
      err(USAGE);
      return 2;
    }
    o[k] = a.slice(at + 1);
  }
  if (REQUIRED.some((k) => !o[k])) {
    err(USAGE);
    return 2;
  }
  report(o, { out, platform: io.platform || process.platform });
  return 0;
}

/** True when this file is the program node was started with. */
function isEntry() {
  try {
    return fs.realpathSync(process.argv[1] || '') === fs.realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
}

if (isEntry()) process.exitCode = main(process.argv.slice(2));
