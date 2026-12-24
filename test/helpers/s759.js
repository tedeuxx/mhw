// #759, #749 and #701: every install now writes the credential launcher (mcp-launch.mjs) and the deniedMcpServers
// entry for claude-in-chrome, whether or not a definition or an active set exists. The installer, status, check and
// lifecycle goldens were recorded before. This takes that material out of BOTH sides before they are compared, so
// everything else is still held to the transcripts; test/render/mcp.test.js and test/mcp/active.test.js hold the
// material itself. Each golden's expected-differences.json names it.
//   - the launcher's copy, the active set's backup of settings.json and, when it records nothing else, the manifest;
//   - the entry in settings.json and in the manifest;
//   - every output line about the launcher, or about that one entry where no active set is declared, the words of
//     the undeclared set's line, the refusal beside the settings step's own, and which of the two steps says the manifest left.
const MARK = / \(MCP active set\)$/;

/** An output line about this material. @param {string} line */
const ours = (line) => /\/mcp-launch\.mjs\b/.test(line) || /\/mcp-managed\.json \(it recorded only /.test(line)
  || /^ *claude-code: on: claude-in-chrome \(1\)/.test(line)
  // Status shows the active set's refusal of a settings file under an undeclared set too; the settings step's own stays.
  || /^ {19}claude-code: not readable JSON \([A-Za-z]+\); left untouched$/.test(line)
  || (MARK.test(line) && /\bclaude-code: (?:turned (?:off|back on) claude-in-chrome \(1\)|(?:would change: )?on: claude-in-chrome \(1\)|turned off by mhw and no longer outside the set: claude-in-chrome \(1\)|1 turned off by mhw)/.test(line))
  || (MARK.test(line) && /^REFUSE {2}claude-code: (?:its (?:permissions|hooks|hooks or permissions) section has an unexpected shape|not readable by the settings merge); left untouched/.test(line));

/** Output without it. @param {string} text */
export const stripMcpOutput = (text) => text.split('\n').filter((l) => !ours(l)).join('\n')
  .replaceAll('so no server but claude-in-chrome is turned off', 'so nothing is turned off');

/** A file's text without the entry; any other text unchanged. @param {string} text */
export const stripMcpFile = (text) => text
  .replace(/,\s*"deniedMcpServers": \[\s*\{\s*"serverName": "claude-in-chrome"\s*\}\s*\]/, '')
  .replace(/,\s*"active": \{\s*"claude-code": \[\s*\{\s*"entry": \{\s*"serverName": "claude-in-chrome"\s*\},\s*"label": "claude-in-chrome"(?:,\s*"created": true)?\s*\}\s*\],\s*"stamp": "[^"\n]*"\s*\}/, '');

/** A path of this material. @param {string} p */
export const mcpPath = (p) => /(?:^|\/)mcp-launch\.mjs$|\.pmhwc-mcp-active-backup$/.test(p);

/**
 * The runs of an installer scenario without it, either side.
 * @template {{ stdout: string, stderr: string, tree: Array<{ path: string }> }} R
 * @param {R[]} runs @returns {R[]}
 */
export const stripMcp = (runs) => runs.map((r) => ({ ...r, stdout: stripMcpOutput(r.stdout), stderr: stripMcpOutput(r.stderr), tree: r.tree.filter((e) => !mcpPath(e.path)) }));

/** One compared text of a status, check or lifecycle case without it. @param {string} text @param {string} stream */
export function stripMcpStream(text, stream) {
  if (stream.startsWith('file ')) return mcpPath(stream.slice('file '.length)) ? '<not compared: #759>' : stripMcpFile(text);
  return stripMcpOutput(text);
}
