// #756: phw no longer supports Codex and Kiro, so an install writes nothing for either and no view reports them. The
// installer and status goldens were recorded while it did, from originals that are gone. This takes the material of
// those two harnesses out of BOTH sides before they are compared, so everything a transcript says about Claude Code
// and about phw itself is still held to the recording. Each golden's expected-differences.json names it, and
// test/install/retired-harnesses.test.js holds what replaced that material: the cleanup, and its lines.
//   - every path under .codex, .kiro or .agents, and phw's own records about either harness;
//   - a dry run's WOULD WRITE block for one of those files;
//   - every output line that names either harness or one of those paths, unless the line only lists the harnesses
//     beside Claude Code: there the list is reduced to Claude Code (JOINT).

/** Kiro's admin directory on macOS and phw's file in it, as a transcript's admin root records them: these two paths only. */
const KIRO_ADMIN_MAC = /^admin\/Library\/Application Support\/Kiro(?:\/managed-settings\.json)?$/;

/** A path of either harness, or phw's own record of what it wrote for them. @param {string} p */
export const harnessPathOf = (p) => KIRO_ADMIN_MAC.test(p) || /(?:^|\/)\.(?:codex|kiro|agents)(?:\/|$)|(?:^|\/)(?:codex|kiro)(?:\/|$)|<CODEX_DIR>|<KIRO_FILE>|kiro-permissions-owned|retired-harnesses/.test(p);

/**
 * A recorded file: phw's model-defaults record loses the files of either harness, and goes when it holds no other.
 * @template {{ path: string, kind?: string, data?: string }} E
 * @param {E} e @returns {E[]}
 */
function stripEntry(e) {
  if (harnessPathOf(e.path)) return [];
  if (!e.path.endsWith('/model-defaults.json') || !e.data?.startsWith('{')) return [e];
  const doc = JSON.parse(e.data);
  for (const f of Object.keys(doc.set || {})) if (harnessPathOf(f)) delete doc.set[f];
  return Object.keys(doc.set || {}).length ? [{ ...e, data: JSON.stringify(doc, null, 2) + '\n' }] : [];
}

/** Lines both sides print, whose wording lists every harness on one of them. @type {Array<[RegExp, string]>} */
const JOINT = [
  [/^((?: {2}\| | {4})?RISK {4}admin deny floor incomplete \(Claude Code: \w+), Codex: \w+ tier\)/gm, '$1 tier)'],
  [/^((?: {2}\| | {4})?ALLOW {3}Claude Code: \w+ tier) · Codex: .*$/gm, '$1'],
  [/^((?: {4})?RESTART REQUIRED: open fresh Claude Code), Codex and Kiro( sessions before further work)(?:\.|; Codex hook trust .*)$/gm, '$1$2.'],
  [/^(METHOD {2}installed: .* into Claude Code \([^)]*\)), Codex \(.*?\) and Kiro \([^)]*\)/gm, '$1'],
  // phw install, update, uninstall and the usage text.
  [/(Your settings in Claude Code), Codex and Kiro\b/g, '$1'],
  [/(Your settings in Claude Code that phw wrote), and anything it still has in Codex or Kiro(?:, or from local container sessions)?( \(your own entries stay); in Codex and Kiro where phw can tell them from its own, and a copy of each file is kept\)/g, '$1$2)'],
  [/(Open new Claude Code), Codex and Kiro (sessions: )/g, '$1 $2'],
  [/^( +Claude Code), Codex and Kiro carriers, (before any user copy is removed;)$/gm, '$1 files, $2'],
  // phw check: the admin files its ADMIN lines name.
  [/^(ADMIN {3}(?:DRIFT|MISSING|STAMP) .*?), requirements\.toml$/gm, '$1'],
  [/^(ADMIN {3}(?:DRIFT|MISSING|STAMP) .*?), managed-settings\.json$/gm, '$1'],
  // phw status: one segment per harness, the harness lists, and what depends on how many there are.
  [/ · (?:Codex|Kiro): (?:(?! · |; (?:policy|the session's own values|session flags|overridden by)).)*/g, ''],
  [/(; (?:the session's own values|session flags): Claude Code \/status), Codex \/status, Kiro \/context show, \/tools/g, '$1'],
  [/^( {2}agent harness {4}Claude Code .*?) · Codex .*$/gm, '$1'],
  [/^( {2}agent harnesses {2}Claude Code), Codex, Kiro$/gm, '$1'],
  [/(; overridden by the workspace: .*?), Kiro chat\.defaultModel/g, '$1'],
  [/(workspace: key \([^)]*?)((?:, \.(?:codex|kiro|agents))+)\)/g, '$1)'],
  [/(?:, )?<the prompt hook> \((?:Codex|Kiro CLI V3)\)/g, ''],
  [/(?:, )?removed restart guard still registered \(Codex\)/g, ''],
  [/( · user:) *(?= · |$)/gm, '$1 none'],
  [/\b(brief:?) installed in 3\/3 agent harnesses \(an instruction\)/g, '$1 installed (an instruction)'],
  [/\b(brief:?) installed in [01]\/3 agent harnesses \(an instruction\)/g, '$1 NOT installed as this copy renders it'],
  [/^( {2}overrides .*?)((?:; (?:Codex|Kiro) [^;\n]*)+)$/gm, '$1'],
  [/(plugin is also enabled in Claude Code) and Codex\b/g, '$1'],
  [/(root brief: )\d+( finding\(s\))/g, '$1<N>$2'],
  // The harness-independent actions of a contract copy: S23 broke Kiro's copy, the only one read now is Claude Code's.
  [/Kiro copy <HOME>\/\.kiro\/skills\//g, 'Claude Code copy <HOME>/.claude/skills/'],
  [/(drift: <N> target\(s\) in )[^—]*(?= — next)/g, '$1<kinds>'],
  [/^(INSTALLED .*), <CODEX_DIR>\/requirements\.toml, <KIRO_FILE>$/gm, '$1'],
  [/^(THEN {4}.* then open fresh Claude Code), Codex and Kiro sessions$/gm, '$1 sessions'],
];

/** phw's data directory itself. */
const DATA = '/personal-multi-harness-workstation-configuration';

/** Output without either harness. @param {string} text */
export function stripHarnesses(text) {
  let out = text.replace(/^WOULD WRITE ([^\n]*?)(?: \((?:\d+|<N>) bytes\))?:\n----- begin \1\n[\s\S]*?----- end \1\n/gm,
    (whole, file) => (harnessPathOf(file) ? '' : whole)).replace(/^WOULD MERGE [^\n]*permissions\.yaml: [^\n]*\n(?: {2}[^\n]*\n)*/gm, '');
  for (const [re, to] of JOINT) out = out.replaceAll(re, to);
  return out.split('\n').filter((l) => !/codex|kiro/i.test(l) && !harnessPathOf(l) && !/^REMOVED .*\/personal-multi-harness-workstation-configuration \(empty\)$/.test(l)).join('\n');
}

/**
 * The runs of a scenario without either harness, either side.
 * @param {any[]} runs each with stdout, stderr and the written tree
 * @returns {any[]}
 */
export function stripRetired(runs) {
  let emptied = false; // phw's model-defaults record held the two harnesses only, so its own lines go with it
  return runs.map((r) => {
    /** @type {Array<{ path: string }>} */
    const tree = r.tree.flatMap(stripEntry);
    const record = (/** @type {Array<{ path: string }>} */ t) => t.some((e) => e.path.endsWith('/model-defaults.json'));
    if (record(r.tree)) emptied = !record(tree);
    const text = (/** @type {string} */ t) => stripHarnesses(t).split('\n').filter((l) => !(emptied && /^(WROTE|OK|REMOVED) .*\/model-defaults\.json/.test(l))).join('\n');
    // An uninstall keeps the data directory while it holds the copies the cleanup made: nothing else is in it.
    const kept = tree.filter((e) => !(e.path.endsWith(DATA) && !tree.some((x) => x.path.startsWith(e.path + '/'))));
    return { ...r, stdout: text(r.stdout), stderr: text(r.stderr), tree: kept };
  });
}

/**
 * A recorded transcript's files without admin/etc, where the Codex admin file was the only thing under it and the
 * other side has no such directory: on macOS nothing else of phw's goes to /etc. With any other path recorded under
 * it, or with the directory on the other side too, it stays and is compared.
 * @param {Record<string, any>} was @param {Record<string, any>} now @returns {Record<string, any>}
 */
export function withoutEmptiedEtc(was, now) {
  const files = was.files || {};
  if (!('admin/etc' in files) || 'admin/etc' in (now.files || {})) return was;
  const under = Object.keys(files).filter((f) => f.startsWith('admin/etc/'));
  if (!under.length || !under.every(harnessPathOf)) return was;
  const { 'admin/etc': _, ...rest } = files;
  return { ...was, files: rest };
}

/**
 * One compared text of a status, check or lifecycle case without either harness; a file's text is left out by its path.
 * @param {string} text @param {string} stream
 */
export function stripStream(text, stream) {
  if (stream.startsWith('file ')) return harnessPathOf(stream.slice('file '.length)) ? '<not compared: Codex or Kiro>' : text;
  return stripHarnesses(text);
}
