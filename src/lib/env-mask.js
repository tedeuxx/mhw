// The `env` values of a Claude Code settings document, masked before a dry run prints a diff of it (#733,
// ADR-0072). The owner's PHW_BLOCK_TERMS list lives in that `env`, and a diff prints context lines, so an
// unmasked diff would show the list to whoever reads the output, an agent included. Each value becomes a
// fixed placeholder: the key stays visible, and so does a change (a value that differs between the two
// sides reads HIDDEN_CHANGED on the after side), but never the value. node: modules only.

/** What a masked value reads. */
export const HIDDEN = '<value hidden>';
/** What a masked value reads on the after side when it differs from the before side. */
export const HIDDEN_CHANGED = '<value hidden, changed>';

/**
 * The two documents with every `env` value replaced by a placeholder; an `env` that is not an object is
 * replaced whole. A document that is not an object, or carries no `env`, is returned as it is.
 * @template T
 * @param {T} before @param {T} after
 * @param {(a: any, b: any) => boolean} equal how two values compare (jq's equality)
 * @returns {[T, T]}
 */
export function maskedEnv(before, after, equal) {
  const envOf = (/** @type {unknown} */ d) => (d instanceof Map && d.get('env') instanceof Map ? /** @type {Map<string, unknown>} */ (d.get('env')) : null);
  const b = envOf(before);
  const a = envOf(after);
  /** @param {unknown} d @param {Map<string, unknown> | null} env @param {Map<string, unknown> | null} other */
  const mask = (d, env, other) => {
    if (!env) {
      // an `env` that is not an object is hidden whole
      if (!(d instanceof Map) || !d.has('env')) return d;
      const out = new Map(/** @type {Map<string, unknown>} */ (d));
      out.set('env', HIDDEN);
      return out;
    }
    const m = new Map();
    for (const [k, v] of env) m.set(k, other && other.has(k) && !equal(other.get(k), v) ? HIDDEN_CHANGED : HIDDEN);
    const out = new Map(/** @type {Map<string, unknown>} */ (d));
    out.set('env', m);
    return out;
  };
  return [/** @type {T} */ (mask(before, b, null)), /** @type {T} */ (mask(after, a, b))];
}
