// Conversation rules (#431): short labels on every reference, the owner's fixed words, the scenario line
// before a question, and the versioned glossary of loop terms that the first-run tour (#432) reads.
// It asserts the rules are WRITTEN in the global brief, its desktop rendering and the glossary, and that
// the glossary keeps the shape a generator can parse. It never claims a session follows them.
import '../helpers/isolate.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { OWNER_WORDS, compileProfile, loadProfile, plain } from '../../src/commands/profile.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
/** CRLF and lone CR read as LF, as a Windows checkout may carry the files (the class #549 hit). @param {string} text */
const lf = (text) => text.replace(/\r\n?/g, '\n');
/** @param {string} rel */
const read = (rel) => lf(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
const HEADER = '| Term | Meaning | Termo | Significado |';
const WORDS = ['register', 'decide', 'explain', 'status', 'pause', 'another'];

/** The body of a `## title` section, up to the next `## `. @param {string} text @param {string} title */
function section(text, title) {
  const parts = lf(text).split('\n## ' + title + '\n');
  assert.equal(parts.length, 2, 'exactly one section ' + title);
  return parts[1].split('\n## ')[0];
}

/** The rows of the table opening a section's body, as arrays of trimmed cells. @param {string} body */
function table(body) {
  const lines = lf(body).split('\n').filter((l) => l.startsWith('|'));
  assert.equal(lines[0], HEADER);
  assert.equal(lines[1], '| --- | --- | --- | --- |');
  return lines.slice(2).map((l) => l.slice(1, -1).split(' | ').map((c) => c.trim()));
}

/** Issue or pull request numbers with no short label after them. @param {string} text */
const bareRefs = (text) => text.match(/(?<![\w/])#\d+\b(?! \()/g) ?? [];

/** The owner words the brief lists, in order. @param {string} brief */
function briefWords(brief) {
  const body = section(brief, 'Talking with the owner');
  return [...body.matchAll(/^ {3}- \*\*([a-z]+)\*\*: \S/gm)].map((m) => m[1]);
}

test('the glossary is two four-column tables, every cell filled, every term once (#431)', () => {
  const glossary = read('method/glossary.md');
  const rows = [...table(section(glossary, 'Owner words')), ...table(section(glossary, 'Loop terms'))];
  assert.ok(rows.length >= 30, 'rows: ' + rows.length);
  for (const row of rows) {
    assert.equal(row.length, 4, row.join(' | '));
    for (const cell of row) assert.ok(cell.length > 0, 'empty cell in ' + row.join(' | '));
  }
  for (const column of [0, 2]) {
    const terms = rows.map((r) => r[column]);
    assert.deepEqual(terms, [...new Set(terms)], 'a term appears twice in column ' + column);
  }
  const terms = rows.map((r) => r[0]);
  for (const term of ['scenario line', 'ready', 'rc/next', 'release candidate', 'decision', 'action']) {
    assert.ok(terms.includes(term), term);
  }
});

test('the owner words are the six fixed words, the same in the brief and the glossary (#431)', () => {
  const owner = table(section(read('method/glossary.md'), 'Owner words')).map((r) => r[0]);
  assert.deepEqual(owner, WORDS);
  assert.deepEqual(briefWords(read('global/AGENTS.md')), owner);
});

test('the brief writes the label rule, the no-approval rule and the glossary pointer (#431)', () => {
  const body = section(read('global/AGENTS.md'), 'Talking with the owner');
  assert.ok(body.includes('every Issue or pull request reference carries a short label'));
  assert.ok(body.includes('Never a bare number, each time it appears, in every list, table\n   cell and caption too.'));
  assert.ok(body.includes('Its first mention also says what it changes and for whom, or that no user will notice.'));
  assert.ok(body.includes('**No word is an approval.** "decide" records a decision; it does not authorise'));
  assert.ok(body.includes('the deny floor refuses'));
  assert.ok(body.includes('`method/glossary.md`'));
  assert.ok(fs.existsSync(path.join(ROOT, 'method', 'glossary.md')));
});

test('every message opens with its context and consequence, outside the unchanged stem limit (#431, #898)', () => {
  const escalation = section(read('global/AGENTS.md'), 'Escalating to the owner');
  assert.ok(escalation.includes('**Context and consequence first.** Open every message, question or act with one or two plain lines for a reader with no\n   background: what is happening and what it means for them.'));
  assert.ok(escalation.includes('They do not count in the question stem\'s limit.'));
  assert.ok(escalation.includes('`escalation` says how to give\n   a result, a cost and a link.'));
  assert.ok(!escalation.includes('The question goes first'));
  const profile = JSON.parse(read('overlay/profile.json'));
  assert.equal(profile.interaction.max_question_chars, 280);
  assert.ok(read('overlay/AGENTS.md').includes('a question stem is at most 280 characters'));
});

test('the desktop rendering carries the brief as written (#431)', () => {
  const desktop = read('overlay/desktop-instructions.md');
  const brief = read('global/AGENTS.md');
  for (const title of ['Escalating to the owner', 'Talking with the owner']) {
    assert.equal(section(desktop, title), section(brief, title), title);
  }
});

test('the rules and their pointers carry no bare reference (#431)', () => {
  assert.deepEqual(bareRefs('see #12, #34 (deny floor) and owner/repo#5'), ['#12'], 'calibration');
  assert.deepEqual(bareRefs(section(read('global/AGENTS.md'), 'Talking with the owner')), []);
  const needMe = read('method/skills/need-me/SKILL.md');
  const example = needMe.slice(needMe.indexOf('`Nothing pending:'), needMe.indexOf('queue.`'));
  assert.ok(example.length > 0);
  assert.deepEqual(bareRefs(example), []);
  assert.ok(needMe.includes("the common brief's **Talking with the owner**"));
  assert.ok(needMe.includes('one or two scenario lines in\nthe chat, with what is happening and what it means for him, then the ask;'));
});

test("another re-asks the same question with new options and keeps the queue (#431, owner decision on PR #630)", () => {
  const brief = section(read("global/AGENTS.md"), "Talking with the owner");
  assert.ok(brief.includes("**another**: ask the same question again with as many new options as the escalation rules allow, none of them\n     already offered; do not move on to the next pending item."));
  // The generic brief names no count; the owner's three comes from his overlay.
  assert.ok(!/\*\*another\*\*:[^\n]*three/.test(brief));
  const row = table(section(read("method/glossary.md"), "Owner words")).find((r) => r[0] === "another");
  assert.ok(row && row[1].startsWith("Ask the same question again with three options different"));
  assert.ok(row[1].includes("do not move on to the next pending item"));
  for (const text of [brief, read("method/glossary.md")]) assert.ok(!/pending the owner.s answer/i.test(text));
});

test("the glossary carries no unbuilt-tour claim, a true deny floor and the README evidence levels (#431, copy lens on PR #630; #432)", () => {
  const glossary = read("method/glossary.md");
  const adr = read("docs/adr/0013-hitl-escalation-calibration.md");
  // Whitespace is collapsed first: the claim can wrap across a line break.
  for (const text of [glossary, adr].map((s) => s.replace(/\s+/g, " "))) {
    assert.ok(!/\/welcome`?,? (the tour of #432 \(first-run tour\), )?renders/.test(text), "a present-tense tour claim");
    assert.ok(!/\(#432, `\/welcome`\) renders/.test(text), "a present-tense tour claim");
  }
  // #432 built the tour: the record keeps its not-built claim struck, the glossary keeps none, and the live text names the generator.
  assert.ok(!glossary.includes("not built"));
  assert.ok(adr.includes("~~that tour is not built.~~"));
  for (const text of [glossary, adr]) assert.ok(text.includes("node src/render/welcome.js"));
  const rows = new Map(table(section(glossary, "Loop terms")).map((r) => [r[0], r]));
  const floor = rows.get("deny floor");
  assert.ok(floor && floor[1].includes("command patterns and credential files") && floor[1].includes("Current state"));
  assert.ok(floor[3].includes("arquivos de credenciais"));
  assert.ok(!/every harness/i.test(floor[1]) && !/todo harness/i.test(floor[3]));
  // The evidence levels say what the README says (its opening definition of the four words).
  const readme = read("README.md");
  assert.ok(readme.includes("*written* (in the source and tested in CI)"));
  assert.ok(readme.includes("*enforced* (it refused or cleaned a real input)"));
  assert.equal(rows.get("written")?.[1], "Evidence level: in the source and tested in CI.");
  assert.equal(rows.get("loaded")?.[1], "Evidence level: the agent harness shows it.");
  assert.equal(rows.get("enforced")?.[1], "Evidence level: it refused or cleaned a real input.");
});

test("the owner words in his language load from the overlay and equal the glossary (#431, harness-engineer lens F1 on PR #630)", () => {
  const owner = table(section(read("method/glossary.md"), "Owner words")).map((r) => [r[0], r[2]]);
  assert.deepEqual(OWNER_WORDS["pt-BR"], owner);
  const profile = plain(loadProfile("overlay/profile.json", { cwd: ROOT, platform: process.platform }));
  assert.equal(profile.conversation.owner_words, "localized");
  assert.equal(profile.conversation.language, "pt-BR");
  const line = owner.map(([en, pt], i) => (i === owner.length - 1 ? "and " : "") + pt + " (" + en + ")").join(", ");
  const expected = "- **Owner words:** in Brazilian Portuguese, the global brief's fixed words are " + line
    + ", with the same effects as the English ones. No word is an approval.";
  for (const file of ["overlay/AGENTS.md", "overlay/desktop-instructions.md"]) assert.ok(read(file).includes(expected), file);
  assert.ok(compileProfile(profile)["AGENTS.md"].includes(expected));
  assert.ok(read("global/AGENTS.md").includes("as the owner overlay gives it in their language"));
  // Without the field, or in English, the generator adds no line: older profiles compile to the same bytes.
  const { owner_words: _unused, ...rest } = profile.conversation;
  const without = { ...profile, conversation: rest };
  const english = { ...profile, conversation: { ...profile.conversation, language: "en" } };
  for (const p of [without, english]) assert.ok(!compileProfile(p)["AGENTS.md"].includes("Owner words"));
});

test("a CRLF checkout parses to the same sections, rows and owner words as LF (#431, the Windows CI class of #549)", () => {
  const glossary = read("method/glossary.md");
  const brief = read("global/AGENTS.md");
  const crlf = (/** @type {string} */ s) => s.replace(/\n/g, "\r\n");
  assert.ok(crlf(glossary).includes("\r\n## Owner words\r\n"), "calibration: the variant really is CRLF");
  for (const title of ["Owner words", "Loop terms"]) {
    assert.deepEqual(table(section(crlf(glossary), title)), table(section(glossary, title)), title);
  }
  assert.deepEqual(briefWords(crlf(brief)), WORDS);
  assert.equal(section(crlf(brief), "Talking with the owner"), section(brief, "Talking with the owner"));
});
