// A synthetic tracker for the tests of the sprint's page and of its Project: gh's answers, as a function. No network.
import assert from 'node:assert/strict';

export const REPO = 'acme/widgets';
export const HEAD = 'a'.repeat(40);
export const NOW = new Date('2026-11-04T12:00:00Z');

export const label = (/** @type {string} */ name) => ({ name });
export const issue = (/** @type {number} */ number, over = {}) => ({ number, node_id: 'I_' + number, title: 'Title ' + number, body: 'Opening ' + number + '.', state: 'open',
  created_at: '2026-10-30T09:00:00Z', closed_at: null, state_reason: null, labels: ['loop', 'ready', 'sp:2'].map(label), milestone: { number: 2 }, ...over });
export const pull = (/** @type {number} */ number, /** @type {number} */ cites, over = {}) => ({ number, title: 'pr', body: 'Refs #' + cites, state: 'closed', draft: false,
  created_at: '2026-11-02T10:00:00Z', merged_at: '2026-11-02T11:00:00Z', base: { ref: 'rc/next' }, head: { sha: HEAD }, ...over });
export const opened = { state: 'open', merged_at: null };
export const sprint = (/** @type {number} */ number, over = {}) => ({ number, title: 'sprint-0' + number, state: 'open',
  created_at: '2026-11-01T00:00:00Z', due_on: '2026-11-08T00:00:00Z', closed_at: null, ...over });
export const comment = (/** @type {string} */ body, at = '2026-11-02T10:30:00Z', who = 'OWNER') => ({ body, created_at: at, author_association: who });
export const gate = (/** @type {string} */ literal, at = '2026-11-03T08:00:00Z', who = 'OWNER') =>
  comment('<!-- gatekeeper-verdict: quality-assurance -->\n' + literal + '\nhead: ' + HEAD + '\nowner-check: none', at, who);
export const record = (/** @type {string} */ state, over = {}, at = '2026-11-02T10:30:00Z', who = 'OWNER') => comment('<!-- worklog-event:v1 -->\n```json\n' + JSON.stringify({ stage: 'build',
  run_id: 'run-1', timestamp: '2026-11-02T10:30:00Z', evidence: [], handoff: { state, to: null }, ...over }) + '\n```\n', at, who);

/** @typedef {{ milestones: any[], issues: any[], pulls: any[], timelines: Record<number, any[]>, threads: Record<number, any[]> }} World */
/** @param {Partial<World>} over @returns {World} */
export const world = (over) => ({ milestones: [sprint(2)], issues: [], pulls: [], timelines: {}, threads: {}, ...over });

/** @param {World} w @param {string[]} [calls] @param {string} [fail] */
export function runner(w, calls = [], fail = '') {
  return (/** @type {string} */ tool, /** @type {string[]} */ args) => {
    assert.equal(tool, 'gh');
    assert.deepEqual([args[0], args[2], args[3]], ['api', '-X', 'GET'], 'only a read by its method');
    calls.push(args.join(' '));
    const endpoint = args[1].replace('repos/' + REPO + '/', '');
    /** @type {any} */
    const fields = Object.fromEntries(args.slice(4).filter((a) => a !== '-f').map((a) => a.split('=')));
    if (fail === endpoint) return { code: 1, stdout: '', stderr: 'no' };
    const page = (/** @type {any[]} */ list) => ({ code: 0, stderr: '', stdout: JSON.stringify(list.slice((Number(fields.page) - 1) * 100, Number(fields.page) * 100)) });
    if (endpoint === 'milestones') return page(w.milestones);
    if (endpoint === 'pulls') return page(w.pulls.filter((p) => p.state === fields.state));
    if (endpoint === 'issues') return page([...w.issues, ...w.pulls.map((p) => issue(p.number, { state: p.state, labels: [], milestone: null, pull_request: {} }))]);
    if (endpoint === 'issues/comments') {
      return page(Object.entries(w.threads).flatMap(([n, list]) => list.map((c) => ({ ...c, issue_url: 'https://api.github.com/repos/' + REPO + '/issues/' + n }))));
    }
    const m = /^issues\/(\d+)\/timeline$/.exec(endpoint);
    if (m) return page(w.timelines[Number(m[1])] ?? []);
    throw new Error('unexpected endpoint ' + endpoint);
  };
}
