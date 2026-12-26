// Where the profile (the overlay directory) is, for whoever reads it without rendering it. node: modules only.
import path from 'node:path';

/**
 * The overlay directory, or null for none: WORKSTATION_OVERLAY, else this copy's own overlay/.
 * @param {Record<string, string | undefined>} env @param {string} root the package or checkout root
 */
export function overlayDir(env, root) {
  const value = env.WORKSTATION_OVERLAY;
  if (value === 'none' || value === '') return null;
  return value ?? path.join(root, 'overlay');
}
