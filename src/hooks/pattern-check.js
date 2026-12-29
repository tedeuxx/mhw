// The fixed-pattern check (#588, slice 2a of the CLI native baseline PRD, sections 5 and 6; ADR-0033 and
// ADR-0035 decision 7, 2026-11-23 amendments). A script `phw install` installs as a file, beside a copy of
// the cleaning core it imports (../lib/clean.js, ../lib/clean-unicode.js), and that Claude Code runs
// from a NATIVE command hook. No hook command names `phw`. ~~It checks the fixed-format categories only
// (FIXED_CATEGORIES: credentials, e-mail addresses, card and identity numbers, phone numbers); the term
// categories are the model's since `phw hook prompt` left the CLI (#600; PRD section 6).~~ It checks the
// fixed-format categories (FIXED_CATEGORIES: credentials, e-mail addresses, card and identity numbers,
// phone numbers) and, in its prompt mode only, the owner's listed terms below; any other term is left to
// the agent's judgement through the global brief.
// Since #733 (ADR-0072) the prompt mode also blocks the owner's own listed terms, read from PHW_BLOCK_TERMS
// (`category=term;category=term`, see termsOf): case- and accent-insensitive, whole words, never printed.
// The pre-tool mode reads no term. The heuristic colleague and health patterns stay off.
//
//   node pattern-check.js prompt   --harness claude [--config FILE]
//       Before each prompt (UserPromptSubmit). A finding blocks the prompt and shows a redacted copy:
//       {"decision": "block", "reason": ...} with suppressOriginalPrompt, and exit 0. A clean prompt prints
//       nothing. A check that could not run says so ({"systemMessage": ...}) and the prompt passes.
//       Since #600 it is the only prompt hook, in every session: in one the paste wrapper started (until
//       #590) the wrapper has already cleaned a pasted finding, so this hook reads the cleaned text, and it
//       blocks what is typed. (--defer-to-paste-filter, which kept it silent while `phw hook prompt` ran
//       beside it, went with that hook.)
//   node pattern-check.js pre-tool --harness claude [--config FILE]
//       Before a tool call (PreToolUse). Only a shell command that runs `git push` (`git -C DIR push`
//       included), `gh pr create` or a `gh api` call that opens a pull request (#680: `POST .../pulls`, read by
//       ghApiCreate) is checked; every other call passes at once. Checked: the command text
//       (a pull request's title and body included), the file a `--body-file`/`-F` or `--input` names, and every commit
//       that push would send: its message and the lines it adds (as the outbound scan reads them; the vendor
//       no-reply address of the attribution trailer excepted). A finding blocks the call:
//       exit 2, the findings on stderr, never the matched text. A check that could not run blocks too
//       (fail closed): the outbound act is the boundary, and the owner can still push from his own terminal.
//       A call that both creates a commit (git commit, merge, am, cherry-pick, revert, commit-tree) and pushes
//       (git push or gh pr create) is refused before any git read, with a notice to split it into two calls:
//       the hook cannot see a commit made in the same call when it reads what the push would send (#725, option B).
//       A call that only quotes such a command passes (#759): every command in it must be on a short list of
//       programs that cannot run their arguments (quotesOnly below); any other call keeps the reading above.
//       The 20 s deadline holds for what can be interrupted: each git call gets the time left as its
//       timeout and is killed at it, a --body-file that is not a regular file or is over max_bytes is
//       refused unread, and a pass that arrives after the deadline is turned into a block. The core's own
//       pattern work on the text runs to its end (it is bounded by max_bytes, not by the clock).
//
// --harness takes any name and its value changes nothing: a hook command an earlier release wrote, and the owner kept,
// may name another, and it must not start to fail.
// --config is the paste filter's clipboard.conf: its block_categories (intersected with the fixed set) and
// its notice templates apply, so a localised overlay localises these messages too. Without it, the defaults.
// It prints positions and categories, never the matched text, and writes nothing. node: modules and the
// two core files only (test/install/pattern-check.test.js holds the closure).
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as core from '../lib/clean.js';

export const MODES = Object.freeze(['prompt', 'pre-tool']);
/** The hook gives up after this long; Claude Code allows the hook 30 s. */
export const DEADLINE_MS = 20000;

/**
 * The deadline: DEADLINE_MS, or a shorter one from PHW_HOOK_DEADLINE_MS (a whole number of milliseconds),
 * read only when PHW_HOOK_TEST=1 is set too, as `phw hook prompt` read it: tests only, and it can only
 * shorten the wait.
 * @param {Record<string, string | undefined>} env
 */
export function deadlineOf(env) {
  const v = env.PHW_HOOK_TEST === '1' ? env.PHW_HOOK_DEADLINE_MS || '' : '';
  return /^\d{1,6}$/.test(v) && Number(v) > 0 && Number(v) < DEADLINE_MS ? Number(v) : DEADLINE_MS;
}
const FIXED = new Set(core.FIXED_CATEGORIES);

/** The notices. The first four keep the keys `phw hook prompt` used (until #600), so an overlay localising them still applies. */
export const NOTICES = Object.freeze({
  notice_blocked: 'Paste filter (ADR-0033): {categories} in this prompt. It was NOT sent, and nothing '
    + 'was changed. A redacted copy is below: submit that instead, or edit your prompt.',
  notice_cleaned_too_long: 'The redacted copy is {chars} characters, too long to show here.',
  notice_too_large: 'Paste filter (ADR-0033): this prompt is over {max} bytes and was NOT checked.',
  notice_error: 'Paste filter (ADR-0033): internal error ({error}); this prompt was NOT checked.',
  notice_outbound_blocked: 'Outbound check (ADR-0035 decision 7): this command would send {categories}. It was NOT '
    + 'run. Where, never the text:',
  notice_outbound_fix: 'Remove it from the command, or rewrite the unpushed commit that introduced it (not with a '
    + 'follow-up commit, which still sends the first), then run the command again.',
  notice_outbound_error: 'Outbound check (ADR-0035 decision 7): the check could not run ({error}), so this command '
    + 'was NOT run. Run it from your own terminal if you have checked it yourself.',
  notice_outbound_split: 'Outbound check (ADR-0035 decision 7): this command creates a commit and pushes in one call, '
    + 'and the hook cannot see a commit made in the same call, so it cannot check it before it is sent. It was NOT run. '
    + 'Split it: run the commit in one call, then the push (or gh pr create) in the next.',
});
const DEFAULTS = Object.freeze({ ...core.DEFAULTS, ...NOTICES });

// --------------------------------------------------------------------------------------- shared

/** The class name of an error, never its message. @param {unknown} e */
export function errorClass(e) {
  if (e instanceof core.PyError) return e.pyClass;
  if (e && typeof e === 'object' && 'code' in e && typeof (/** @type {any} */ (e).code) === 'string') return core.osErrorClass(e);
  return e instanceof Error && /^[A-Za-z]+$/.test(e.name) ? e.name : 'Error';
}

/** A notice, or its default when the configured template is broken. @param {Record<string, string>} conf @param {string} key @param {Record<string, string | number>} [v] */
function notice(conf, key, v = {}) {
  try {
    return core.pyFormat(conf[key], v);
  } catch {
    return core.pyFormat(/** @type {Record<string, string>} */ (DEFAULTS)[key], v);
  }
}

/** The settings, or the defaults when there is no file. @param {string | null} file @param {Record<string, string | undefined>} env */
export function loadConfig(file, env) {
  return core.loadConfig(file, { env, defaults: DEFAULTS });
}

/** The fixed categories this configuration blocks. @param {Record<string, string>} conf */
export function blocked(conf) {
  return new Set([...core.blockingSet(conf)].filter((c) => FIXED.has(c)));
}

/**
 * The fixed-format findings in text that conf blocks, as spans. No term list is read: the core runs its
 * patterns only.
 * @param {string} text @param {Set<string>} cats
 * @returns {Array<[number, number, string]>}
 */
export function fixedSpans(text, cats) {
  return core.findSpans(text).filter((s) => cats.has(s[2]));
}

/** JSON as `phw hook prompt` wrote it: ASCII only, ", " and ": " separators. @param {unknown} v @returns {string} */
export function asciiJson(v) {
  if (typeof v === 'string') return JSON.stringify(v).replace(/[\u007f-\uffff]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
  if (v === null || typeof v === 'boolean' || typeof v === 'number') return String(v);
  if (Array.isArray(v)) return '[' + v.map(asciiJson).join(', ') + ']';
  return '{' + Object.entries(/** @type {Record<string, unknown>} */ (v)).map(([k, x]) => asciiJson(k) + ': ' + asciiJson(x)).join(', ') + '}';
}

/** The payload object; throws a PyError naming why it is not one. @param {Buffer} raw */
export function payloadOf(raw) {
  let text;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(raw);
  } catch {
    throw new core.PyError('UnicodeDecodeError');
  }
  let v;
  try {
    v = JSON.parse(text);
  } catch {
    throw new core.PyError('JSONDecodeError');
  }
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw new core.PyError('ValueError');
  return /** @type {Record<string, unknown>} */ (v);
}

// --------------------------------------------------------------------------------------- listed terms

/**
 * The categories a listed term may carry (#733, ADR-0072), by the name written before the `=`: the category
 * itself, or its short form. Any other name makes the entry malformed, and it is skipped.
 */
export const TERM_CATEGORIES = Object.freeze({
  'employer-client-term': 'employer-client-term', 'employer-client': 'employer-client-term',
  'colleague-name': 'colleague-name', colleague: 'colleague-name',
});

/**
 * The owner's listed terms (#733, ADR-0072), from PHW_BLOCK_TERMS: `category=term;category=term`. Each entry
 * splits on its first `=`; the category is trimmed and lower-cased, and the term becomes its normalised word
 * sequence (the core's tokens: NFKD, case folded, letters and digits). An entry with no `=`, an unknown
 * category or a term with no word is skipped. Unset or empty lists nothing: no default ships, and install
 * never writes the variable. The terms are never printed.
 * @param {string | undefined} value
 * @returns {Array<{ category: string, words: string[] }>}
 */
export function termsOf(value) {
  if (typeof value !== 'string') return [];
  /** @type {Array<{ category: string, words: string[] }>} */
  const out = [];
  for (const entry of value.split(';')) {
    const eq = entry.indexOf('=');
    if (eq < 0) continue;
    const name = entry.slice(0, eq).trim().toLowerCase();
    const category = Object.hasOwn(TERM_CATEGORIES, name) ? /** @type {Record<string, string>} */ (TERM_CATEGORIES)[name] : null;
    const words = core.tokens(entry.slice(eq + 1)).map((t) => t[2]);
    if (category && words.length) out.push({ category, words });
  }
  return out;
}

/**
 * The terms of PHW_BLOCK_TERMS and of MHW_BLOCK_TERMS, its name until the rename to phw. Both count: a list left
 * under the old name must never stop blocking without a word.
 * @param {Record<string, string | undefined>} env
 */
export const listedTerms = (env) => [...termsOf(env.PHW_BLOCK_TERMS), ...termsOf(env.MHW_BLOCK_TERMS)];

/**
 * The listed terms in text, as spans: each term's word sequence against consecutive words of the text, so
 * a term matches whole words only, whatever their case or accents ("ana" never matches inside "banana").
 * @param {string} text @param {Array<{ category: string, words: string[] }>} terms
 * @returns {Array<[number, number, string]>}
 */
export function termSpans(text, terms) {
  if (!terms.length) return [];
  const toks = core.tokens(text);
  /** @type {Array<[number, number, string]>} */
  const spans = [];
  for (const { category, words } of terms) {
    for (let i = 0; i + words.length <= toks.length; i++) {
      if (words.every((w, j) => toks[i + j][2] === w)) spans.push([toks[i][0], toks[i + words.length - 1][1], category]);
    }
  }
  return spans;
}

// --------------------------------------------------------------------------------------- prompt

/**
 * What the prompt hook writes for one payload. A listed term (#733) blocks whatever block_categories says:
 * the owner listed it on purpose.
 * @param {Record<string, string>} conf @param {Buffer} raw
 * @param {Array<{ category: string, words: string[] }>} [terms] the owner's listed terms (termsOf)
 * @returns {{ stdout: string, stderr: string, code: number }}
 */
export function promptCheck(conf, raw, terms = []) {
  /** @param {string} msg */
  const warnOut = (msg) => ({ stdout: asciiJson({ systemMessage: msg }) + '\n', stderr: '', code: 0 });
  try {
    const max = core.pyInt(conf.max_bytes);
    if (raw.length > max * 6 + 65536) return warnOut(notice(conf, 'notice_too_large', { max: conf.max_bytes }));
    const prompt = payloadOf(raw).prompt;
    if (typeof prompt !== 'string') throw new core.PyError('ValueError');
    if (Buffer.byteLength(prompt, 'utf8') > max) return warnOut(notice(conf, 'notice_too_large', { max: conf.max_bytes }));
    const spans = [...fixedSpans(prompt, blocked(conf)), ...termSpans(prompt, terms)];
    if (!spans.length) return { stdout: '', stderr: '', code: 0 };
    const cleaned = core.sanitise(prompt, spans);
    const chars = [...cleaned].length;
    const parts = [notice(conf, 'notice_blocked', { categories: core.categories(spans).join(', ') })];
    parts.push(chars <= core.pyInt(conf.show_cleaned_chars) ? '\n' + cleaned : notice(conf, 'notice_cleaned_too_long', { chars }));
    const reason = parts.join('\n');
    const out = { decision: 'block', reason, hookSpecificOutput: { hookEventName: 'UserPromptSubmit', suppressOriginalPrompt: true } };
    return { stdout: asciiJson(out) + '\n', stderr: '', code: 0 };
  } catch (e) {
    return warnOut(notice(conf, 'notice_error', { error: errorClass(e) }));
  }
}

// --------------------------------------------------------------------------------------- the command

/**
 * The simple commands of a shell command text, each as its words: quotes and backslashes are read the way
 * sh reads them; ; & | ( ) and a newline end a command. Substitutions are not expanded (the text-level
 * trigger below catches what this misses).
 * @param {string} text
 * @returns {string[][]}
 */
export function simpleCommands(text) {
  /** @type {Lexer} */
  const L = { text, i: 0, word: '', inWord: false, words: [], cmds: [] };
  while (L.i < text.length) lexStep(L);
  endCmd(L);
  return L.cmds;
}

/** @typedef {{ text: string, i: number, word: string, inWord: boolean, words: string[], cmds: string[][] }} Lexer */

/** @param {Lexer} L */
function endWord(L) {
  if (L.inWord) L.words.push(L.word);
  L.word = '';
  L.inWord = false;
}

/** @param {Lexer} L */
function endCmd(L) {
  endWord(L);
  if (L.words.length) L.cmds.push(L.words);
  L.words = [];
}

/** '...': everything to the next single quote, literally (or to the end, unterminated). @param {Lexer} L */
function singleQuoted(L) {
  const end = L.text.indexOf("'", L.i + 1);
  const stop = end < 0 ? L.text.length : end;
  L.word += L.text.slice(L.i + 1, stop);
  L.inWord = true;
  L.i = stop + 1;
}

/** A double-quoted run: a backslash escapes only a double quote, a backslash, a dollar sign, a backtick and a newline. @param {Lexer} L */
function doubleQuoted(L) {
  const t = L.text;
  let j = L.i + 1;
  L.inWord = true;
  while (j < t.length && t[j] !== '"') {
    if (t[j] === '\\' && j + 1 < t.length && '"\\$`\n'.includes(t[j + 1])) j++;
    L.word += t[j];
    j++;
  }
  L.i = j + 1;
}

/** A backslash outside quotes: the next character literally; before a newline, a line continuation. @param {Lexer} L */
function backslash(L) {
  // A backslash that ends the text escapes nothing: the length is checked, never an undefined read.
  if (L.i + 1 < L.text.length && L.text[L.i + 1] !== '\n') {
    L.word += L.text[L.i + 1];
    L.inWord = true;
  }
  L.i += 2;
}

/** One character (or quoted run) of the command text. @param {Lexer} L */
function lexStep(L) {
  const c = L.text[L.i];
  if (c === "'") return singleQuoted(L);
  if (c === '"') return doubleQuoted(L);
  if (c === '\\') return backslash(L);
  if (c === '#' && !L.inWord) {
    const nl = L.text.indexOf('\n', L.i);
    L.i = nl < 0 ? L.text.length : nl; // the comment runs to the newline, which still ends the command
    return undefined;
  }
  if (';&|()\n'.includes(c)) endCmd(L);
  else if (c === ' ' || c === '\t' || c === '\r') endWord(L);
  else {
    L.word += c;
    L.inWord = true;
  }
  L.i++;
  return undefined;
}

const WRAPPERS = new Set(['command', 'env', 'nohup', 'time', 'exec', 'builtin', 'noglob']);
// git's global options that take the next word as their value (git(1), "OPTIONS").
const GIT_VALUE = new Set(['-C', '-c', '--git-dir', '--work-tree', '--namespace', '--exec-path', '--super-prefix', '--config-env', '--list-cmds']);
const GH_VALUE = new Set(['-R', '--repo', '--hostname']);

/**
 * @typedef {{ kind: 'push', dir: string, gitDir: string | null, args: string[] }
 *   | { kind: 'pr' | 'api', dir: string, args: string[] }} Action
 */

/**
 * The outbound acts in one command text: `git ... push` (each -C applied in order, relative to cwd) and
 * `gh ... pr create`, plus one textual fallback act when the word reading found none.
 * @param {string} text @param {string} cwd @param {Action[]} [parsed] parsedActionsOf(text, cwd), when already read
 * @returns {Action[]}
 */
export function actionsOf(text, cwd, parsed = parsedActionsOf(text, cwd)) {
  const acts = [...parsed];
  // A push or pull request the word reading did not see (inside $(...), backticks, eval, sh -c):
  // check this directory's outgoing commits anyway. Over-triggering costs one check; missing one costs a leak.
  if (!acts.length && (mentionsInOrder(text, ['git', 'push']) || mentionsInOrder(text, ['gh', 'pr', 'create']))) {
    acts.push({ kind: 'push', dir: cwd, gitDir: null, args: [] });
  }
  const known = new Set(acts.map((a) => JSON.stringify(a)));
  return [...acts, ...nestedApiCreates(text, cwd).filter((a) => !known.has(JSON.stringify(a)))];
}

/**
 * The outbound acts the word reading parses in one command text, without actionsOf's textual fallback act.
 * @param {string} text @param {string} cwd
 * @returns {Action[]}
 */
export function parsedActionsOf(text, cwd) {
  /** @type {Action[]} */
  const acts = [];
  for (const cmd of simpleCommands(text)) {
    const i = programIndex(cmd);
    const prog = path.basename(cmd[i] || '');
    const read = Object.hasOwn(READERS, prog) ? READERS[/** @type {'git' | 'gh'} */ (prog)] : null;
    const act = read ? read(cmd, i, cwd) : null;
    if (act) acts.push(act);
  }
  return acts;
}

const ASSIGNMENT = /^[A-Za-z_]\w*=/;

/**
 * True when one line of text holds the words of seq, in that order (other words between them): what
 * /\bgit\b[^\n]*\bpush\b/ tested, in one linear pass. That regular expression backtracked over every pair
 * of positions (about 24 KB of command text took 50 s), and the text is the agent's command.
 * @param {string} text @param {string[]} seq
 */
export function mentionsInOrder(text, seq) {
  for (const line of text.split('\n')) {
    let k = 0;
    for (const w of line.split(/\W+/)) {
      if (w === seq[k]) k++;
      if (k === seq.length) return true;
    }
  }
  return false;
}

// The git subcommands that create a commit (#725, option B). A commit made and pushed in the same call does
// not exist yet when this hook reads what the push would send, so such a call is refused and the agent is
// told to split it. Not here, and stated in the README: rebase, pull, stash, tag and notes; a git alias
// (`git ci`); a wrapper or script file that commits and pushes without naming both in the command text.
export const COMMIT_VERBS = new Set(['commit', 'merge', 'am', 'cherry-pick', 'revert', 'commit-tree']);

/** The index of the subcommand word of `git [options] <sub>` (past -C, -c and the other global options). @param {string[]} words @param {number} i the index of the git word */
function gitSubcommandIndex(words, i) {
  let j = i + 1;
  while (j < words.length && words[j].startsWith('-')) j += GIT_VALUE.has(words[j]) ? 2 : 1;
  return j;
}

/** True when a command the word reading sees is `git [options] <a COMMIT_VERBS subcommand>`. @param {string} text */
export function createsCommit(text) {
  return simpleCommands(text).some((cmd) => {
    const i = programIndex(cmd);
    return path.basename(cmd[i] || '') === 'git' && COMMIT_VERBS.has(cmd[gitSubcommandIndex(cmd, i)]);
  });
}

/**
 * The text-level fallback (#725): a `git <commit verb>` followed, later in the text, by a `git push` or a
 * `gh pr create`, read over the whole text (newlines included) as words split at blanks, quotes and shell
 * punctuation. It sees what the word reading does not: `sh -c '...'`, `bash -lc "..."`, $(...), backticks
 * and eval. One linear pass (the scan resumes at the subcommand). It can over-trigger (`git push` quoted in
 * a commit message): quotesOnly sets that aside when every command is inert (#759); else it costs one extra call.
 * @param {string} text
 */
export function mentionsCommitThenPush(text) {
  const w = text.split(/[\s'"`;&|()$\\]+/);
  let committed = false;
  let i = 0;
  while (i < w.length) {
    const prog = path.basename(w[i]);
    let next = i + 1;
    if (prog === 'git') {
      const j = gitSubcommandIndex(w, i);
      if (w.slice(i + 1, j).some((x) => GIT_VALUE.has(x) || (x.includes('=') && GIT_VALUE.has(x.slice(0, x.indexOf('=')))))) {
        // A value-taking option was skipped, and the split may have cut its quoted value (`-C "x push"`) into
        // several words, so the verb's position is unknown. Read the whole span up to the next git or gh word:
        // a push in it after an earlier commit refuses, and a commit verb in it counts as a commit for a later
        // span. A push in the same span as the commit does not refuse, so a commit alone whose message says
        // "push" still passes (#725, QA round 3).
        let end = j;
        while (end < w.length && !['git', 'gh'].includes(path.basename(w[end]))) end++;
        const span = w.slice(j, end);
        if (committed && span.includes('push')) return true;
        if (span.some((x) => COMMIT_VERBS.has(x))) committed = true;
        i = end;
        continue;
      }
      if (COMMIT_VERBS.has(w[j])) committed = true;
      else if (committed && w[j] === 'push') return true;
      next = Math.max(next, j);
    } else if (prog === 'gh' && committed) {
      const j = ghSubcommandIndex(w, i);
      if (w[j] === 'pr' && w[j + 1] === 'create') return true;
      if (w[j] === 'api') {
        let end = j;
        while (end < w.length && !['git', 'gh'].includes(path.basename(w[end]))) end++;
        if (createsByApi(w.slice(j + 1, end))) return true;
      }
      next = Math.max(next, j);
    }
    i = next;
  }
  return false;
}

/** The index of the subcommand word of `gh [options] <sub>`. @param {string[]} words @param {number} i the index of the gh word */
function ghSubcommandIndex(words, i) {
  let j = i + 1;
  while (j < words.length && words[j].startsWith('-')) j += GH_VALUE.has(words[j]) ? 2 : 1;
  return j;
}

/**
 * True when one call both creates a commit and pushes (#725): a commit verb and an outbound act the word
 * reading parsed, in any order, or the text-level commit-then-push fallback. `parsed` must be the acts of
 * parsedActionsOf, never actionsOf's textual fallback act: that act fires on the words `git` and `push` on
 * one line, so a commit whose message says "push" would be refused although it pushes nothing.
 * @param {string} text @param {Action[]} parsed the outbound acts parsedActionsOf found in text
 */
export function commitAndPush(text, parsed) {
  return (parsed.length > 0 && createsCommit(text)) || mentionsCommitThenPush(text);
}

// ------------------------------------------------------------------- a call that only quotes an outbound act

// #759: a search, a commit message or a note that only QUOTES a push sends nothing, and the readers above
// cannot tell. quotesOnly() accepts one small shape of call, whole, and preToolCheck then sets their answer
// aside. Anything else keeps the refusal: a missed push is far worse than a refused quotation. When in doubt,
// take a form or a program OUT. The shape: plain words, or words quoted from end to end; programs that cannot
// run their arguments; and at most one <<'EOF' heredoc, which must end the call.
const ANY_ARGUMENT = new Set(['cat', 'echo', 'head', 'tail', 'wc', 'ls', 'cd']);
// Short options without -z (rg starts a decompressor) and -Q; long ones such as rg --pre run a program, and so
// do some of ugrep's, which can stand behind the name grep.
const SEARCH = /^-[A-PR-Za-y0-9]+$/;
const HISTORY = /^(?:--|-p|-\d+|--(?:oneline|stat|name-only|cached|grep))$/;
/** The other programs, each with the only options it may carry. @type {Map<string, RegExp>} */
const LISTED_OPTIONS = new Map([
  ['grep', SEARCH], ['rg', SEARCH], ['git log', HISTORY], ['git show', HISTORY], ['git diff', HISTORY],
  ['git grep', /^(?:--|-[nliwEFc]+)$/], ['git add', /^(?:--|-A|-u)$/], ['git status', /^(?:-s|-sb|--short)$/],
  ['git commit', /^(?:-[aqsmF]?|-am|--amend|--no-edit)$/],
]);
// Blanks | a harmless redirection | a separator | a word | the heredoc, with the file `cat` writes it to.
const TOKEN = /[ \t]+|2>(?:&1|\/dev\/null)(?=[\s;|&]|$)|(&&|\|\|?|;|\n)|([\w./:@%+,-]+|'[^']*'|"[^"$`\\]*")(?=[\s;|&]|$)|(>>? ?[\w./-]+ )?<<'(\w+)'\n/y;

/** True when no word of one command can run anything. @param {string[]} words */
function inert(words) {
  if (!words.length || ANY_ARGUMENT.has(words[0])) return true;
  let k = 0; // where the program name ends: git's is its subcommand, past one -C DIR
  if (words[0] === 'git') k = words[1] === '-C' ? 3 : 1;
  const options = LISTED_OPTIONS.get(k ? 'git ' + words[k] : words[0]);
  return options !== undefined && words.slice(k + 1).every((w) => !w.startsWith('-') || options.test(w));
}

/** True when the whole call is the small shape above, so none of its words can push. @param {string} text */
export function quotesOnly(text) {
  /** @type {string[][]} */
  const cmds = [[]];
  // bash drops a NUL it reads from a file, which can turn a heredoc line into its delimiter.
  if (/[^\P{Cc}\t\n]/u.test(text)) return false;
  TOKEN.lastIndex = 0;
  while (TOKEN.lastIndex < text.length) {
    const m = TOKEN.exec(text);
    if (!m) return false;
    if (m[1]) cmds.push([]);
    else if (m[2]) cmds[cmds.length - 1].push(/^['"]/.test(m[2]) ? m[2].slice(1, -1) : m[2]);
    else if (m[4]) {
      // A file it writes could be a git hook or a program: only `cat` writes, and only `cd` may come before.
      if (m[3] && (cmds[cmds.length - 1][0] !== 'cat' || cmds.slice(0, -1).some((c) => c[0] !== 'cd'))) return false;
      // The first line that starts like the delimiter must be the last of the call.
      const body = text.slice(TOKEN.lastIndex);
      const end = body.search(new RegExp('^[ \\t]*' + m[4], 'm'));
      return end >= 0 && body.slice(end).trim() === m[4] && cmds.every(inert);
    }
  }
  return cmds.every(inert);
}

/** Where the program word is: past every leading VAR=value and wrapper (env -i, command -p, ...). @param {string[]} cmd */
export function programIndex(cmd) {
  let i = 0;
  for (;;) {
    while (i < cmd.length && ASSIGNMENT.test(cmd[i])) i++;
    if (i >= cmd.length || !WRAPPERS.has(cmd[i])) return i;
    i++;
    while (i < cmd.length && cmd[i].startsWith('-')) i++;
  }
}

/**
 * The value of the option at cmd[j]: after its '=', else the next word, or null when there is none (a
 * trailing `git -C`).
 * @param {string[]} cmd @param {number} j @param {number} eq the index of '=' in cmd[j], or -1
 * @returns {string | null}
 */
function optionValue(cmd, j, eq) {
  if (eq > 0) return cmd[j].slice(eq + 1);
  return j + 1 < cmd.length ? cmd[j + 1] : null;
}

/** `git [options] push ...`, each -C applied in order. @param {string[]} cmd @param {number} i @param {string} cwd @returns {Action | null} */
function gitPush(cmd, i, cwd) {
  let dir = cwd;
  /** @type {string | null} */
  let gitDir = null;
  let j = i + 1;
  while (j < cmd.length && cmd[j].startsWith('-')) {
    const eq = cmd[j].indexOf('=');
    const name = eq > 0 ? cmd[j].slice(0, eq) : cmd[j];
    const value = optionValue(cmd, j, eq);
    if (name === '-C' && value !== null) dir = path.resolve(dir, value);
    if (name === '--git-dir' && value !== null) gitDir = path.resolve(dir, value);
    j += GIT_VALUE.has(name) && eq < 0 ? 2 : 1;
  }
  return cmd[j] === 'push' ? { kind: 'push', dir, gitDir, args: cmd.slice(j + 1) } : null;
}

/** `gh [options] pr create ...`, or a `gh [options] api ...` that opens a pull request. @param {string[]} cmd @param {number} i @param {string} cwd @returns {Action | null} */
function ghCreate(cmd, i, cwd) {
  const j = ghSubcommandIndex(cmd, i);
  if (cmd[j] === 'api') return createsByApi(cmd.slice(j + 1)) ? { kind: 'api', dir: cwd, args: cmd.slice(j + 1) } : null;
  if (cmd[j] !== 'pr') return null;
  return cmd.slice(j + 1).find((w) => !w.startsWith('-')) === 'create' ? { kind: 'pr', dir: cwd, args: cmd.slice(j + 2) } : null;
}

const READERS = Object.freeze({ git: gitPush, gh: ghCreate });

/** The options of `gh api` that take a value, by their long names; the short ones map to them. */
const API_SHORT = Object.freeze({ X: 'method', f: 'raw-field', F: 'field', H: 'header', q: 'jq', t: 'template', p: 'preview' });
const API_VALUE = new Set([...Object.values(API_SHORT), 'input', 'cache', 'hostname']);

/**
 * The words after `gh api` as gh reads them: the values of each option, in order, and the endpoint. An option is
 * `--name value`, `--name=value`, `-X value`, `-Xvalue`, `-X=value`, or a short one after `-i` in one word.
 * @param {string[]} args
 * @returns {{ options: Array<[string, string]>, endpoint: string }}
 */
export function apiCall(args) {
  /** @type {Array<[string, string]>} */
  const options = [];
  /** @type {string[]} */
  const plain = [];
  for (let k = 0; k < args.length; k++) {
    const a = args[k];
    if (a === '--') {
      plain.push(...args.slice(k + 1));
      break;
    }
    const long = /^--([a-z-]+)(?:=([^]*))?$/.exec(a);
    const short = /^-i*([XfFHqtp])=?([^]*)$/.exec(a);
    if (long && API_VALUE.has(long[1])) options.push([long[1], long[2] ?? args[++k] ?? '']);
    else if (!long && short) options.push([/** @type {Record<string, string>} */ (API_SHORT)[short[1]], short[2] || (args[++k] ?? '')]);
    else if (!a.startsWith('-') || a === '-') plain.push(a);
  }
  return { options, endpoint: plain[0] ?? '' };
}

/**
 * True when `gh api <args>` opens a pull request: its endpoint ends in `/pulls`, and its method is not a read. With no
 * method gh sends POST as soon as there is a field or an input. A method that is not a plain word (`$M`) counts as a write.
 * @param {string[]} args
 */
export function createsByApi(args) {
  const { options, endpoint } = apiCall(args);
  const cut = endpoint.search(/[?#]/);
  let where = cut < 0 ? endpoint : endpoint.slice(0, cut);
  try {
    where = decodeURIComponent(where);
  } catch {
    // not percent-encoded: read as it is
  }
  let end = where.length;
  while (where[end - 1] === '/') end--;
  if (!where.slice(0, end).toLowerCase().endsWith('/pulls')) return false;
  const method = options.findLast(([n]) => n === 'method');
  if (method) return !['GET', 'HEAD'].includes(method[1].toUpperCase());
  return options.some(([n]) => n === 'field' || n === 'raw-field' || n === 'input');
}

/** The files a `gh api` call reads: `-F key=@FILE` and `--input FILE`, standard input left out as in bodyFiles. @param {string[]} args @param {string} cwd */
export function apiFiles(args, cwd) {
  /** @type {string[]} */
  const out = [];
  for (const [name, value] of apiCall(args).options) {
    if (name === 'input') out.push(value);
    if (name === 'field' && value.slice(value.indexOf('=') + 1).startsWith('@')) out.push(value.slice(value.indexOf('=') + 2));
  }
  return out.filter((f) => f !== '-').map((f) => path.resolve(cwd, f));
}

const NESTS = new Set(['sh', 'bash', 'dash', 'zsh', 'ksh', 'eval', 'xargs']);

/**
 * The `gh api` creates inside a text that a shell runs (`"$(...)"`, backticks, `sh -c '...'`, eval), each read from its
 * `gh` word to the end of its command. Read only when the call holds such a form, because the same words in a comment's
 * text open nothing. At most 200 are read; more is a refusal.
 * @param {string} text @param {string} cwd @returns {Action[]}
 */
function nestedApiCreates(text, cwd) {
  if (!/\$\(|`/.test(text) && !text.split(/[^\w-]+/).some((w) => NESTS.has(w))) return [];
  const starts = [...text.matchAll(/(?<![\w.-])gh[ \t]+(?=\S)/g)].map((m) => m.index).filter((at) => /^gh[ \t][^\n]*\bapi\b/.test(text.slice(at, at + 300)));
  if (starts.length > 200) throw new core.PyError('TooLargeToCheck');
  /** @type {Action[]} */
  const out = [];
  for (const at of starts) {
    const quote = text[at - 1];
    const end = quote === "'" || quote === '"' ? text.indexOf(quote, at) : -1;
    const act = ghCreate(firstCommand(end < 0 ? text.slice(at) : text.slice(at, end)), 0, cwd);
    if (act) out.push(act);
  }
  return out;
}

/** The first simple command of a text; a backtick outside quotes ends it too. @param {string} text @returns {string[]} */
function firstCommand(text) {
  /** @type {Lexer} */
  const L = { text, i: 0, word: '', inWord: false, words: [], cmds: [] };
  while (L.i < text.length && !L.cmds.length && text[L.i] !== '`') lexStep(L);
  endCmd(L);
  return L.cmds[0] ?? [];
}

/** The files a `gh pr create` reads its body from (--body-file F, -F F, --body-file=F), relative to cwd. @param {string[]} args @param {string} cwd */
export function bodyFiles(args, cwd) {
  /** @type {string[]} */
  const out = [];
  for (let k = 0; k < args.length; k++) {
    const a = args[k];
    if ((a === '--body-file' || a === '-F') && k + 1 < args.length) out.push(args[++k]);
    else if (a.startsWith('--body-file=')) out.push(a.slice('--body-file='.length));
    else if (a.startsWith('-F') && a.length > 2) out.push(a.slice(2));
  }
  return out.filter((f) => f !== '-').map((f) => path.resolve(cwd, f));
}

// --------------------------------------------------------------------------------------- the commits

const OBJECT_ID = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/;
const HUNK = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/;
const ATTRIBUTION_ADDRESSES = ['noreply' + '@' + 'anthropic.com', 'noreply' + '@' + 'openai.com'];
const ATTRIBUTION_TRAILER = new RegExp(String.raw`(?<![^\n])` + core.ci('co-authored-by') + String.raw`:([^<>\n]*)<(?:`
  + ATTRIBUTION_ADDRESSES.map((a) => a.replaceAll('.', String.raw`\.`)).join('|') + String.raw`)>[ \t]*(?![^\n])`, 'gu');
// git's push options that take the next word (git-push(1)); a refspec is any other word after the remote.
const PUSH_VALUE = new Set(['--repo', '--receive-pack', '--exec', '-o', '--push-option', '--signed']);

/** The message with only the vendor address of each attribution trailer cut, as the outbound scan reads it. @param {string} message */
export function withoutAttributionTrailer(message) {
  return message.replace(ATTRIBUTION_TRAILER, (whole, name) => (core.strip(name) ? whole.slice(0, 'co-authored-by:'.length + name.length) : whole));
}

// The same trailer as it stands in a command's text (#724): an -m argument, a heredoc or a bash -lc string,
// where a quote or a ) may follow the address on its line. The trailer starts a line, or comes right after a
// quote, as in -m "<trailer>" (#877). Only the address token itself is exempt.
// The name stops before another co-authored-by:, which keeps the scan linear: every quote can open a trailer, and a
// name that ran to the end of the line from each one took a 1 MB command past the hook's timeout. So a trailer
// whose name holds the key is scanned whole, and refused; one quoted inside such a name is still read by itself.
const COMMAND_ATTRIBUTION = new RegExp(String.raw`(?<![^\n"'])(` + core.ci('co-authored-by') + String.raw`:((?:(?!` + core.ci('co-authored-by') + String.raw`:)[^<>\n])*)<)(?:`
  + ATTRIBUTION_ADDRESSES.map((a) => a.replaceAll('.', String.raw`\.`)).join('|') + String.raw`)(?=>[ \t]*(?:["')]|(?![^\n])))`, 'gu');

/**
 * The command text with only the vendor address cut from each attribution trailer: Co-Authored-By: at the
 * start of a line or right after a quote, a non-empty name that does not hold that key again, then exactly a
 * listed address inside <…>, followed by a quote, a ) or the end of the line. The name, and everything else in
 * the command, is still scanned.
 * @param {string} command
 */
export function withoutCommandAttribution(command) {
  return command.replace(COMMAND_ATTRIBUTION, (whole, head, name) => (core.strip(name) ? head : whole));
}

/**
 * The revisions a push names: each refspec's source (a leading + dropped; an empty source deletes and sends
 * nothing), --all/--branches/--mirror/--tags as git rev-list reads them, or HEAD when none is named.
 * @param {string[]} args
 */
export function pushRevisions(args) {
  /** @type {string[]} */
  const revs = [];
  /** @type {string[]} */
  const positional = [];
  for (let k = 0; k < args.length; k++) {
    const a = args[k];
    if (a === '--all' || a === '--branches') revs.push('--branches');
    else if (a === '--mirror') revs.push('--all');
    else if (a === '--tags') revs.push('--tags');
    else if (a === '--') {
      positional.push(...args.slice(k + 1));
      break;
    } else if (a.startsWith('-')) {
      if (PUSH_VALUE.has(a)) k++;
    } else positional.push(a);
  }
  for (const spec of positional.slice(1)) {
    const src = spec.replace(/^\+/, '').split(':')[0];
    if (src) revs.push(src);
  }
  if (!revs.some((r) => !r.startsWith('--')) && !revs.includes('--branches') && !revs.includes('--all')) revs.push('HEAD');
  return revs;
}

/**
 * Run git; [exit code, stdout]. Never through a shell. It gets what is left of the hook's deadline as its
 * timeout and is killed when that runs out (SIGKILL): the check then throws TimeoutError, which blocks the
 * call. A synchronous child cannot be interrupted by the asynchronous deadline in run(), so this is where
 * the deadline holds for git.
 * @param {{ git: string, env: Record<string, string | undefined>, deadlineAt: number }} ctx @param {string} dir @param {string | null} gitDir @param {string[]} args
 * @returns {[number, string]}
 */
function git(ctx, dir, gitDir, args) {
  const left = ctx.deadlineAt - Date.now();
  if (left <= 0) throw new core.PyError('TimeoutError');
  const p = spawnSync(ctx.git, [...(gitDir ? ['--git-dir=' + gitDir] : []), ...args], {
    cwd: dir, env: ctx.env, maxBuffer: 1 << 30, shell: false, windowsHide: true, timeout: left, killSignal: 'SIGKILL',
  });
  if (p.error && /** @type {NodeJS.ErrnoException} */ (p.error).code === 'ETIMEDOUT') throw new core.PyError('TimeoutError');
  if (p.error) throw new core.PyError('GitStartError');
  if (p.signal) throw new core.PyError('TimeoutError');
  return [p.status === null ? 1 : p.status, new TextDecoder('utf-8').decode(p.stdout)];
}

/**
 * [path, first line, text or null] from a -U0 patch: each hunk's added lines as one block; a binary file is
 * one entry with text null. The outbound scan (.github/scripts/outbound-scan.js) imports this reader.
 * @param {string} patch
 * @returns {Array<[string, number, string | null]>}
 */
export function addedBlocks(patch) {
  /** @type {Array<{ path: string, first: number, lines: string[] | null }>} */
  const blocks = [];
  /** @type {string | null} */
  let file = null;
  /** @type {{ path: string, first: number, lines: string[] } | null} */
  let current = null;
  for (const line of patch.split('\n')) {
    if (line.startsWith('diff --git ')) {
      current = null;
      file = headerPath(line);
    } else if (line.startsWith('@@')) {
      current = hunkStart(line, file);
      if (current) blocks.push(current);
    } else if (current !== null) {
      if (line.startsWith('+')) current.lines.push(line.slice(1));
    } else if (line.startsWith('+++ ')) {
      file = patchPath(line.slice(4));
    } else if (line.startsWith('Binary files ') && file) {
      blocks.push({ path: file, first: 0, lines: null });
    }
  }
  return blocks.map((b) => [b.path, b.first, b.lines === null ? null : b.lines.join('\n') + '\n']);
}

/** The new-side path of a 'diff --git a/<path> b/<path>' line, or null. @param {string} line */
export function headerPath(line) {
  const head = line.slice('diff --git '.length);
  if (head.endsWith('"') && head.includes(' "b/')) return head.slice(head.lastIndexOf(' "b/') + 4, -1);
  if (head.includes(' b/')) return head.slice(head.lastIndexOf(' b/') + 3);
  return null;
}

/**
 * The path of a '+++ b/<path>' line, or null for /dev/null. Trailing tabs are cut by a scan, not a regular
 * expression, so a long run of tabs costs linear time.
 * @param {string} name
 */
export function patchPath(name) {
  let end = name.length;
  while (end > 0 && name[end - 1] === '\t') end--;
  let n = name.slice(0, end);
  if (n.length > 1 && n.startsWith('"') && n.endsWith('"')) n = n.slice(1, -1);
  return n.startsWith('b/') ? n.slice(2) : null;
}

/** A hunk header's block, or null. @param {string} line @param {string | null} file */
function hunkStart(line, file) {
  const m = HUNK.exec(line);
  return m && file ? { path: file, first: Number(m[1]), lines: /** @type {string[]} */ ([]) } : null;
}

/** [line (1-based), category, length] for each finding in text. @param {string} text @param {Set<string>} cats */
function located(text, cats) {
  const o = core.offsets(text);
  return fixedSpans(text, cats).map(([s, e, cat]) => {
    const unit = o.toUnit(s);
    let line = 1;
    for (let i = text.indexOf('\n'); i >= 0 && i < unit; i = text.indexOf('\n', i + 1)) line++;
    return /** @type {[number, string, number]} */ ([line, cat, e - s]);
  }).sort((a, b) => a[0] - b[0] || core.CATEGORY_ORDER.indexOf(a[1]) - core.CATEGORY_ORDER.indexOf(b[1]));
}

/**
 * The findings in what one push would send: every commit reachable from its revisions and from no
 * remote-tracking ref, its message and the lines it adds (a merge's message only, as the outbound scan).
 * @param {{ git: string, env: Record<string, string | undefined>, deadlineAt: number, limit: number, cats: Set<string> }} ctx
 * @param {string} dir @param {string | null} gitDir @param {string[]} revs
 * @returns {Array<[string, string, number]>} [where, category, length]
 */
export function outgoingFindings(ctx, dir, gitDir, revs) {
  if (!fs.existsSync(dir)) return []; // git -C <missing> push fails by itself and sends nothing
  const [inRepo] = git(ctx, dir, gitDir, ['rev-parse', '--git-dir']);
  if (inRepo) return []; // not a repository: git push itself fails, and sends nothing
  const wanted = resolvedRevisions(ctx, dir, gitDir, revs);
  if (!wanted.length) return []; // nothing that resolves: an empty repository, or a refspec git push refuses
  const [c2, log] = git(ctx, dir, gitDir, ['log', '--reverse', '--format=%x00%H %h %P%n%B%x00', '-p', '-U0', '--no-color',
    '--no-ext-diff', '--no-textconv', '--no-renames', '--diff-merges=off', ...wanted, '--not', '--remotes', '--']);
  if (c2) throw new core.PyError('GitLogError');
  if (Buffer.byteLength(log, 'utf8') > ctx.limit * 4) throw new core.PyError('TooLargeToCheck');
  /** @type {Array<[string, string, number]>} */
  const found = [];
  const parts = log.split('\0');
  for (let k = 1; k + 1 < parts.length; k += 2) found.push(...commitFindings(ctx, parts[k], parts[k + 1] || ''));
  return found;
}

/**
 * The revisions as git rev-list reads them: an option kept, a name resolved to its commit, a name that does
 * not resolve left out.
 * @param {{ git: string, env: Record<string, string | undefined>, deadlineAt: number }} ctx @param {string} dir @param {string | null} gitDir @param {string[]} revs
 */
function resolvedRevisions(ctx, dir, gitDir, revs) {
  /** @type {string[]} */
  const wanted = [];
  for (const r of revs) {
    if (r.startsWith('--')) {
      wanted.push(r);
      continue;
    }
    const [code, out] = git(ctx, dir, gitDir, ['rev-parse', '--verify', '--quiet', '--end-of-options', r + '^{commit}']);
    if (!code && OBJECT_ID.test(core.strip(out))) wanted.push(core.strip(out));
  }
  return wanted;
}

/**
 * One commit's findings: its message (head line '<full> <short> <parents>', then the body), and the lines
 * its patch adds.
 * @param {{ limit: number, cats: Set<string> }} ctx @param {string} record @param {string} patch
 * @returns {Array<[string, string, number]>}
 */
function commitFindings(ctx, record, patch) {
  const nl = record.indexOf('\n');
  const short = (nl < 0 ? record : record.slice(0, nl)).split(' ')[1] || '';
  const message = nl < 0 ? '' : record.slice(nl + 1);
  /** @type {Array<[string, string, number]>} */
  const found = located(withoutAttributionTrailer(message), ctx.cats).map(([, cat, len]) => [short + ':message', cat, len]);
  for (const [file, first, text] of addedBlocks(patch)) {
    if (text === null) continue; // binary: a text pattern cannot read it (the outbound scan names it SKIPPED)
    if (Buffer.byteLength(text, 'utf8') > ctx.limit) throw new core.PyError('TooLargeToCheck');
    for (const [line, cat, len] of located(text, ctx.cats)) found.push([short + ':' + file + ':' + (first + line - 1), cat, len]);
  }
  return found;
}

/** The first git on PATH, by absolute path (src/lib/onpath.js's rule, kept here so the script stays self-contained). @param {Record<string, string | undefined>} env */
export function gitOnPath(env) {
  const win = process.platform === 'win32';
  const exts = win ? (env.PATHEXT || '.EXE;.CMD;.BAT').split(';').filter(Boolean) : [''];
  for (const dir of (env.PATH || env.Path || '').split(path.delimiter)) {
    if (!path.isAbsolute(dir)) continue;
    for (const ext of exts) {
      const p = path.join(dir, 'git' + ext.toLowerCase());
      try {
        if (fs.statSync(p).isFile()) {
          if (!win) fs.accessSync(p, fs.constants.X_OK);
          return p;
        }
      } catch {
        // not here
      }
    }
  }
  return null;
}

/**
 * A --body-file's bytes. It is opened without blocking (a FIFO would otherwise wait for a writer), and
 * anything but a regular file (a FIFO, a device, a directory) or a file over limit bytes is refused before
 * a byte is read, so the check blocks the call instead of hanging or reading without end.
 * @param {string} file @param {number} limit
 */
export function readBodyFile(file, limit) {
  const fd = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NONBLOCK ?? 0));
  try {
    const st = fs.fstatSync(fd);
    if (!st.isFile()) throw new core.PyError('NotARegularFile');
    if (st.size > limit) throw new core.PyError('TooLargeToCheck');
    const buf = Buffer.alloc(st.size);
    let off = 0;
    while (off < st.size) {
      const n = fs.readSync(fd, buf, off, st.size - off, off);
      if (n === 0) break;
      off += n;
    }
    return buf.subarray(0, off);
  } finally {
    fs.closeSync(fd);
  }
}

/** Every string in a JSON document, a line each. @param {unknown} v @returns {string} */
function jsonStrings(v) {
  if (typeof v === 'string') return v;
  return v && typeof v === 'object' ? Object.values(v).map(jsonStrings).join('\n') : '';
}

/**
 * The findings in the files a pull request's text comes from. In a JSON file (`--input`) a string's own escapes can hide
 * a finding, so its strings are read too when the text shows none.
 * @param {string[]} files @param {number} limit @param {Set<string>} cats
 * @returns {Array<[string, string, number]>}
 */
function bodyFindings(files, limit, cats) {
  /** @type {Array<[string, string, number]>} */
  const found = [];
  for (const f of files) {
    const text = new TextDecoder('utf-8').decode(readBodyFile(f, limit));
    let at = located(text, cats);
    let where = f + ':';
    if (!at.length) {
      try {
        at = located(jsonStrings(JSON.parse(text)), cats);
        where = f + ' (JSON strings):';
      } catch (e) {
        if (!(e instanceof SyntaxError)) throw e; // not JSON: the text above was all of it
      }
    }
    for (const [line, cat, len] of at) found.push([where + line, cat, len]);
  }
  return found;
}

/**
 * What the pre-tool hook writes for one payload. Every harness: exit 0 and nothing to pass; exit 2 and the
 * message on stderr to block.
 * @param {Record<string, string>} conf @param {Buffer} raw @param {Record<string, string | undefined>} env
 * @param {number} [deadlineAt] the epoch millisecond by which git must have answered
 * @returns {{ stdout: string, stderr: string, code: number }}
 */
export function preToolCheck(conf, raw, env, deadlineAt = Date.now() + DEADLINE_MS) {
  const pass = { stdout: '', stderr: '', code: 0 };
  /** @param {string} msg */
  const block = (msg) => ({ stdout: '', stderr: msg + '\n', code: 2 });
  let payload;
  try {
    payload = payloadOf(raw);
  } catch (e) {
    return block(notice(conf, 'notice_outbound_error', { error: errorClass(e) }));
  }
  const input = payload.tool_input;
  const rawCmd = input && typeof input === 'object' ? /** @type {Record<string, unknown>} */ (input).command : undefined;
  const command = typeof rawCmd === 'string' ? rawCmd : Array.isArray(rawCmd) && rawCmd.every((w) => typeof w === 'string') ? rawCmd.join(' ') : null;
  if (command === null) return pass; // not a shell command: nothing to check
  const cwd = typeof payload.cwd === 'string' && path.isAbsolute(payload.cwd) ? payload.cwd : process.cwd();
  let parsed;
  let acts;
  try {
    parsed = parsedActionsOf(command, cwd);
    acts = actionsOf(command, cwd, parsed);
  } catch (e) {
    return block(notice(conf, 'notice_outbound_error', { error: errorClass(e) }));
  }
  const split = commitAndPush(command, parsed);
  // #759: the acts above are only quoted when every command of the call is inert. A command given as a list of
  // words is joined text here, not a shell text, so it is never read this way.
  if ((split || acts.length) && typeof rawCmd === 'string' && quotesOnly(command)) return pass;
  // Refused before any git read (#725): the commit this call would create cannot be checked yet.
  if (split) return block(notice(conf, 'notice_outbound_split'));
  if (!acts.length) return pass;
  try {
    const cats = blocked(conf);
    const limit = core.pyInt(conf.max_bytes);
    /** @type {Array<[string, string, number]>} */
    const found = located(withoutCommandAttribution(command), cats).map(([line, cat, len]) => /** @type {[string, string, number]} */ (['command:' + line, cat, len]));
    const g = gitOnPath(env);
    if (!g) throw new core.PyError('GitNotFound');
    const ctx = { git: g, env, limit, cats, deadlineAt };
    const seen = new Set();
    for (const a of acts) {
      if (a.kind !== 'push') found.push(...bodyFindings(a.kind === 'pr' ? bodyFiles(a.args, a.dir) : apiFiles(a.args, a.dir), limit, cats));
      const gitDir = a.kind === 'push' ? a.gitDir : null;
      const revs = a.kind === 'push' ? pushRevisions(a.args) : ['HEAD']; // gh pr create may push the branch, and a gh api create offers it
      const key = a.dir + '\0' + gitDir + '\0' + revs.join('\0');
      if (seen.has(key)) continue;
      seen.add(key);
      found.push(...outgoingFindings(ctx, a.dir, gitDir, revs));
    }
    if (!found.length) return pass;
    const names = core.CATEGORY_ORDER.filter((c) => found.some((f) => f[1] === c));
    return block([notice(conf, 'notice_outbound_blocked', { categories: names.join(', ') }),
      ...found.map(([where, cat, len]) => '  ' + where + ': ' + cat + ', ' + len + ' chars'),
      notice(conf, 'notice_outbound_fix')].join('\n'));
  } catch (e) {
    return block(notice(conf, 'notice_outbound_error', { error: errorClass(e) }));
  }
}

// --------------------------------------------------------------------------------------- the CLI

/** Read stdin up to max bytes (or its end). @param {NodeJS.ReadableStream} stdin @param {number} max @returns {Promise<Buffer>} */
function readUpTo(stdin, max) {
  return new Promise((resolve, reject) => {
    /** @type {Buffer[]} */
    const chunks = [];
    let n = 0;
    const done = () => {
      stdin.removeAllListeners('data');
      if (typeof (/** @type {any} */ (stdin).pause) === 'function') stdin.pause();
      resolve(Buffer.concat(chunks).subarray(0, max));
    };
    stdin.on('data', (/** @type {Buffer} */ c) => {
      chunks.push(c);
      n += c.length;
      if (n >= max) done();
    });
    stdin.on('end', done);
    stdin.on('error', reject);
  });
}

/**
 * The CLI. argv: the words after the script.
 * @param {string[]} argv @param {Record<string, string | undefined>} env
 * @param {{ stdin?: NodeJS.ReadableStream, deadlineMs?: number }} [io]
 * @returns {Promise<{ stdout: string, stderr: string, code: number }>}
 */
export async function run(argv, env, io = {}) {
  const [mode, ...rest] = argv;
  /** @type {string | null} */
  let config = null;
  /** @type {string | null} */
  let harness = null;
  while (rest.length) {
    const flag = /** @type {string} */ (rest.shift());
    if (flag === '--config' && rest.length) config = /** @type {string} */ (rest.shift());
    else if (flag === '--harness' && rest.length) harness = /** @type {string} */ (rest.shift());
    else return { stdout: '', stderr: 'pattern-check: unknown or incomplete argument: ' + flag + '\n', code: 2 };
  }
  if (!MODES.includes(mode) || !harness) {
    return { stdout: '', stderr: 'usage: pattern-check.js prompt|pre-tool --harness claude [--config FILE]\n', code: 2 };
  }
  /** @param {string} error */
  const failed = (error) => {
    if (mode === 'pre-tool') return { stdout: '', stderr: core.pyFormat(NOTICES.notice_outbound_error, { error }) + '\n', code: 2 };
    const msg = core.pyFormat(NOTICES.notice_error, { error });
    return { stdout: asciiJson({ systemMessage: msg }) + '\n', stderr: '', code: 0 };
  };
  let conf;
  try {
    conf = loadConfig(config, env);
  } catch (e) {
    return failed(errorClass(e));
  }
  const c = conf;
  const ms = io.deadlineMs ?? deadlineOf(env);
  const deadlineAt = Date.now() + ms;
  /** @type {NodeJS.Timeout | undefined} */
  let timer;
  const deadline = new Promise((resolve) => {
    timer = setTimeout(() => resolve(failed('TimeoutError')), ms);
  });
  const work = (async () => {
    let raw;
    try {
      raw = await readUpTo(io.stdin || process.stdin, core.pyInt(c.max_bytes) * 6 + 65536 + 1);
    } catch (e) {
      return failed(errorClass(e));
    }
    if (mode === 'prompt') return promptCheck(c, raw, listedTerms(env));
    const r = preToolCheck(c, raw, env, deadlineAt);
    // Synchronous work past the deadline (the core's patterns on a long text) cannot be interrupted; an
    // answer that comes in late is not trusted as a pass.
    return r.code === 0 && Date.now() > deadlineAt ? failed('TimeoutError') : r;
  })();
  try {
    return /** @type {{ stdout: string, stderr: string, code: number }} */ (await Promise.race([work, deadline]));
  } finally {
    clearTimeout(timer);
  }
}

// Run directly: exit as soon as the answer is written, even if stdin stays open.
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  run(process.argv.slice(2), process.env).then((r) => {
    if (r.stdout) fs.writeSync(1, r.stdout);
    if (r.stderr) fs.writeSync(2, r.stderr);
    process.exit(r.code);
  }, () => process.exit(process.argv[2] === 'pre-tool' ? 2 : 0));
}
