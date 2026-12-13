// #620: the session launcher's additions, taken out of a head-side transcript before it is compared with a
// golden recorded before #620 (the S25 user-layer installer golden and S24's lifecycle golden). Each golden's
// expected-differences.json names this as a declared difference; what is taken out is exactly what #620 adds
// to those runs, and test/session/install-session.test.js holds the additions themselves:
//   - every path under the data directory's session/ (the launcher, record.js, runtime.js, the Containerfile
//     and their package.json);
//   - every output line that names one of them, and a dry run's whole WOULD WRITE block for one;
//   - mhw install's session-mode lines: its plan line, the recorded line, and the next step naming the launcher.
// Anything else is still compared.

const SESSION = /personal-multi-harness-workstation-configuration\/session(?:[/\s]|$)/;

/** A path of the launcher's own files. @param {string} p */
export const sessionPath = (p) => SESSION.test(p);

/** The mhw install lines #620 adds. @param {string} l */
const installLine = (l) => /^Session mode: /.test(l) || /^NOTE +the session mode record /.test(l)
  || /Start a session on the host or in a container with /.test(l);

/**
 * Output without the launcher: a dry run's WOULD WRITE block for one of its files goes, then every line naming
 * one of them, and mhw install's session-mode lines. A numbered next-step list is renumbered when a step goes.
 * @param {string} text
 */
export function stripSession(text) {
  if (!/personal-multi-harness-workstation-configuration\/session|Session mode: |Start a session on the host/.test(text)) return text;
  const out = text.replace(/^WOULD WRITE ([^\n]*) \((\d+|<N>) bytes\):\n----- begin \1\n[\s\S]*?----- end \1\n/gm,
    (whole, file) => (sessionPath(file) ? '' : whole));
  const lines = out.split('\n').filter((l) => !SESSION.test(l) && !installLine(l));
  let n = 0;
  let inList = false;
  return lines.map((l) => {
    const m = /^(\d+)\. (.*)$/.exec(l);
    if (!m) {
      if (l.trim() === '') inList = false;
      return l;
    }
    if (!inList || m[1] === '1') n = 0;
    inList = true;
    n += 1;
    return n + '. ' + m[2];
  }).join('\n');
}
