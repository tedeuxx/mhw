// #700 and #751: what left mhw between the recordings and now, taken out of BOTH sides before they are compared, so
// everything else a transcript says is still held to it (the pattern of s756.js, which this runs first).
//   - the workstation version key: its status lines, and the file that carried it in the list of carriers;
//   - the working method, which every install brings now and only `--method` did then: its lines and its files.
// What replaced each is held by its own test: test/status/status.test.js, test/install/method-in-every-install.test.js.
import { stripStream as withoutHarnesses } from './s756.js';

/** @param {string} text */
export function stripKey(text) {
  return text.replace(/^ {2}version key .*\n(?: {19}Workstation version key: .*\n)?/gm, '')
    .replace(/^ {2}Workstation version key: .*\n/gm, '')
    .replace(/ · version key: (?:(?! · ).)*/g, '')
    .replace(/(workspace: \w+) \(\.workstation-version\)/g, '$1 (no carrier)')
    .replace(/(workspace: \w+ \()\.workstation-version, /g, '$1')
    .replace(/, \.workstation-version(?=[,)])/g, '');
}

/** @param {string} text @param {string} stream */
export function stripStream(text, stream) {
  if (!stream.startsWith('file ')) return stripMethodLines(stripKey(withoutHarnesses(text, stream)));
  return METHOD_PATH.test(stream.slice(5)) ? '' : withoutHarnesses(text, stream);
}

const DATA = '.local/share/personal-multi-harness-workstation-configuration';
const METHOD_PATH = /^(?:home\/)?(?:\.claude\/(?:agents|skills)|\.local\/share\/personal-multi-harness-workstation-configuration\/method)(?:\/|$)/;

/** The method step's lines. @param {string} text */
export const stripMethodLines = (text) => text.replace(/^(?: {2}\| | {4})?(?:METHOD {2}|(?:SKIP|REFUSE) +the working method ).*\n/gm, '')
  .replace(/^ {2}(?:method {11}|- The working method, new on this machine).*\n/gm, '')
  .replace(/^(?: {2}\| | {4})?[A-Z][A-Z ]*[A-Z] +\S*\/(?:\.claude\/(?:agents|skills)|personal-multi-harness-workstation-configuration\/method)\/.*\n/gm, '');

/**
 * Recorded or replayed runs without the method. The recorded uninstall left the method's empty directories, and so the
 * data directory above them; it goes with them. @template {{ stdout: string, stderr: string, tree: Array<{ path: string }> }} T
 * @param {T[]} runs @returns {T[]}
 */
export const stripMethod = (runs) => runs.map((r) => {
  const tree = r.tree.filter((e) => !METHOD_PATH.test(e.path));
  const emptied = r.tree.some((e) => e.path === DATA + '/method') && !tree.some((e) => e.path.startsWith(DATA + '/'));
  return { ...r, stdout: stripMethodLines(r.stdout), stderr: stripMethodLines(r.stderr), tree: emptied ? tree.filter((e) => e.path !== DATA) : tree };
});
