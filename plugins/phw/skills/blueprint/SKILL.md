---
# managed-by: personal-multi-harness-workstation-configuration; source: method/skills/blueprint/SKILL.md; plugin phw; do not edit, re-run the installer
name: "blueprint"
description: "Carry a project's agent harness setup between projects as a requirements document. export writes the effective setup as docs/{repo}-product-requirements-document-agent-harness-setup.md; import reads such a document and changes nothing before an alignment interview, then turns what was agreed into Issues. Use when the owner wants to copy a setup to or from another project."
argument-hint: "export | import <path to the requirements document>"
user-invocable: true
metadata:
  purpose: "a project's effective agent harness setup travels to other projects in the document format every repository already uses"
---

Run `$ARGUMENTS`: `export`, or `import <path>`. With no argument, ask which one, with `export`
recommended.

## export

Write the **effective** agent harness setup of the current project, the one a session here actually
runs with, as a requirements document.

1. **Read what is in effect**, layer by layer, and note where each part comes from: the user-level brief,
   the project brief (`AGENTS.md`, or a vendor-named brief where a project still has one, steering), the settings and permission layers, agents,
   skills, commands, hooks, MCP server names, and the delivery route. Where the project offers a runtime
   summary command, use its output.
2. **Name what both levels define.** Run the block in *Defined at both levels* and copy its lines into the document:
   each agent and skill that the user's folder and the repository both define, both files, and which one wins.
3. **Write** `docs/<git-repo-name>-product-requirements-document-agent-harness-setup.md`, following
   `documentation-standard`:
   - the **target behaviour and why** of each part, in English;
   - each agent, skill and command, with the level it comes from: workstation or repository;
   - one Mermaid diagram of the layers, stacked and labelled;
   - each control at its real evidence level (written, installed, loaded, enforced) and per agent harness;
   - what the importer must supply locally (accounts, secrets by name, paths), as a list of inputs.
4. **Sanitise:** no secret values, no personal data, no client or employer material, no machine-specific
   paths beyond placeholders. Name a secret by its name and location only.
5. Show the path and a three-line summary. Deliver it through the repository's own route.

### Defined at both levels

On Claude Code the two kinds go opposite ways, both measured, and neither gives a warning:

- **An agent: the repository's wins.** The `name:` field decides, never the file name, and nested files count.
- **A skill: the user's wins**, and the repository's copy is ignored. The name of the skill's folder decides.

Run this from the folder the session started in. It only reads, and prints the kind, the name, the winner and both files:

```sh
# same-name: read
node -e '
const fs = require("fs"), path = require("path"), os = require("os");
const git = (...args) => require("child_process").execFileSync("git", args, { encoding: "utf8" });
const real = (p) => { try { return fs.realpathSync(p); } catch { return ""; } };
const files = (dir, seen = []) => {
  if (!real(dir) || seen.includes(real(dir))) return [];
  return fs.readdirSync(dir).flatMap((n) => {
    const p = path.join(dir, n);
    return real(p) && fs.statSync(p).isDirectory() ? files(p, [...seen, real(dir)]) : [p];
  });
};
const agents = (dir) => files(path.join(dir, "agents")).filter((p) => p.endsWith(".md") && real(p)).flatMap((p) => {
  const head = /^---\r?\n([^]*?)\r?\n---/.exec(fs.readFileSync(p, "utf8"));
  const name = head && /^name:[ \t]*["\u0027]?([^"\u0027\r\n#]+)/m.exec(head[1]);
  return name ? [["agent", name[1].trim(), p]] : [];
});
const skills = (dir) => (real(path.join(dir, "skills")) ? fs.readdirSync(path.join(dir, "skills")) : [])
  .map((n) => ["skill", n, path.join(dir, "skills", n, "SKILL.md")]).filter((s) => real(s[2]));
const user = process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), ".claude");
const top = real(git("rev-parse", "--show-toplevel").trim());
const dirs = [];
for (let d = real("."); ; d = path.dirname(d)) {
  dirs.push(path.join(d, ".claude"));
  if (d === top || d === path.dirname(d)) break;
}
const repo = dirs.filter((d) => real(d) !== real(user));
const main = path.join(git("worktree", "list", "--porcelain").split("\n")[0].slice("worktree ".length), ".claude");
const ours = [...repo.flatMap(agents), ...repo.flatMap(skills)];
if (real(main) !== real(user) && !dirs.some((d) => real(d) && real(d) === real(main))) {
  if (!real(path.join(top, ".claude", "agents"))) ours.push(...agents(main));
  if (!real(path.join(top, ".claude", "skills"))) ours.push(...skills(main));
}
const both = [...agents(user), ...skills(user)].flatMap(([kind, name, mine]) => ours.filter((o) => o[0] === kind && o[1] === name)
  .map((o) => [kind, name, kind === "agent" ? "the repository wins" : "the user wins", mine, o[2]].join("\t")));
console.log(both.join("\n") || "no agent or skill is defined at both levels");
'
```

**In a claude.ai project thread**, the user's folder is not the user's layer: that is phw's plugin, the account's preferences and the
project's instructions. Take the plugin's agents and skills from the session's own list, where they start with `phw:`. They sit beside the repository's,
so neither replaces the other. Permission rules and hooks of the repository's settings file are **written**, not enforced, there. Copy no
personal text from the preferences or the instructions: name the part and what it is for.

The script does not read a folder added to the session, a plugin or a command file: name in the document each of these that is in use.

## import

Read a requirements document in that format (`$ARGUMENTS` after `import`) and bring it into the current
project. **Nothing is changed before the alignment interview is complete**: no file, setting, label or
Issue.

1. **Read** the document and the current project's effective setup (as in `export`, steps 1 and 2).
2. **Compare:** list what the document adds, what it changes and what conflicts with this project.
3. **Run the alignment interview** (next section).
4. **Record the agreement:** write the agreed target as this project's own requirements document,
   then offer `prd-to-issues` to turn it into tracked work. The changes are built by the loop, through
   the repository's normal gates, never applied by this command.

## Alignment interview

- With the person running the session, before anything changes: what they expect the imported setup to
  do here, and each add, change and conflict from step 2, each with a recommended answer.
- One question per message where the workstation's brief limits asks.
- An item they do not accept is left out and written down as left out, with the reason.
- The interview is complete only when every item from step 2 has an answer.

## What this command never does

- It never merges, publishes or releases anything, and it never adds a hook.
- `import` never writes a file or setting before the interview is complete, and never applies a
  configuration change directly: changes go through Issues and the normal gates.
- `export` never copies a secret value, personal data or third-party material into the document.
