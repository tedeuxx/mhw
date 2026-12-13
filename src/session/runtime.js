// The container runtime compatibility layer (#620, ADR-0067). mhw drives the command subset Podman and Docker
// share (`build`, `run`, `ps`, `stop`, `rm`, `image inspect`; the Compose specification is shared too and is
// not used by this launcher), with the same arguments on both. A small adapter per runtime covers only where
// they diverge; ADR-0067's table gives each divergence its evidence level.
//   - the image creation time `image inspect --format {{.Created}}` prints: Podman a Go time
//     (2026-12-11 22:04:21.49751598 +0000 UTC, measured, Podman 5.7.1), Docker RFC 3339 (documented);
//   - the macOS virtual machine: `podman machine` (measured) or Docker Desktop (documented), checked before a
//     container starts;
//   - the API socket path, recorded here for the console (Runtime 5/5);
//   - the user mapping for the firewall's host mounts (#621, ADR-0069): rootless Podman shows a host file as
//     root's inside the container, so the image's user (node, 1000) cannot read a 0600 one; Podman maps the host
//     user to 1000 with --userns=keep-id:uid=1000,gid=1000 (measured, Podman 5.7.1). Docker gets no argument: a
//     bind mount keeps the host owner (documented), so a 0600 host file is readable only when its owner is 1000.
// A runtime name without an adapter is refused as unsupported, never guessed.
// This file is copied beside the launcher by mhw install-user, so it imports nothing but node: modules.
import fs from 'node:fs';
import path from 'node:path';

/** The shared command subset: the only verbs the launcher passes to a runtime. */
export const SHARED = Object.freeze(['build', 'run', 'ps', 'stop', 'rm', 'image']);

/**
 * @typedef {{
 *   name: string,
 *   vmCheck: string[] | null,
 *   vmReady: (code: number, out: string) => boolean,
 *   vmHint: string,
 *   socket: string,
 *   userArgs: string[],
 *   mountUserArgs: string[],
 * }} Adapter
 */

/** @type {Readonly<Record<string, Adapter>>} */
export const ADAPTERS = Object.freeze({
  podman: {
    name: 'podman',
    // macOS only: the machine the containers run in. Its State is "running" when up (measured, Podman 5.7.1).
    vmCheck: ['machine', 'inspect', '--format', '{{.State}}'],
    vmReady: (code, out) => code === 0 && out.split('\n').map((l) => l.trim()).includes('running'),
    vmHint: 'start the Podman machine with `podman machine start`',
    socket: 'macOS: `podman machine inspect --format {{.ConnectionInfo.PodmanSocket.Path}}`; Linux: $XDG_RUNTIME_DIR/podman/podman.sock',
    userArgs: ['--userns=keep-id'],
    mountUserArgs: ['--userns=keep-id:uid=1000,gid=1000'],
  },
  docker: {
    name: 'docker',
    // macOS only: Docker Desktop's engine answers `docker info` when it runs (documented, not measured here).
    vmCheck: ['info', '--format', '{{.ServerVersion}}'],
    vmReady: (code) => code === 0,
    vmHint: 'start Docker Desktop',
    socket: '/var/run/docker.sock',
    userArgs: ['--user', '<uid>:<gid>'],
    mountUserArgs: [],
  },
});

export class UnsupportedRuntime extends Error {}

/**
 * The adapter of a mapped runtime; any other name throws UnsupportedRuntime, naming it.
 * @param {string} name
 * @returns {Adapter}
 */
export function adapterFor(name) {
  if (Object.hasOwn(ADAPTERS, name)) return ADAPTERS[name];
  throw new UnsupportedRuntime('container runtime "' + name + '" is unsupported: mhw maps ' + Object.keys(ADAPTERS).join(' and ')
    + ' only, and does not guess the commands of another (ADR-0067)');
}

const GO_TIME = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})(?:\.(\d+))?\s*(Z|[+-]\d{2}:?\d{2})?(?:\s+[A-Z]{2,5})?$/;

/**
 * An image's creation time in milliseconds since the epoch, from either runtime's `{{.Created}}`, or null.
 * @param {string} text
 * @returns {number | null}
 */
export function parseCreated(text) {
  const m = GO_TIME.exec(text.trim());
  if (!m) return null;
  const [, y, mo, d, h, mi, s, frac, zone] = m;
  const ms = Date.UTC(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), Number(s), frac ? Number((frac + '00').slice(0, 3)) : 0);
  if (!zone || zone === 'Z') return ms;
  const z = /^([+-])(\d{2}):?(\d{2})$/.exec(zone);
  if (!z) return null;
  const offset = (Number(z[2]) * 60 + Number(z[3])) * 60000;
  return z[1] === '+' ? ms - offset : ms + offset;
}

/**
 * A program on PATH, by absolute path: absolute PATH entries only, the first executable regular file.
 * @param {string} name @param {Record<string, string | undefined>} env
 * @returns {string | null}
 */
export function onPath(name, env) {
  for (const dir of (env.PATH || '').split(path.delimiter)) {
    if (!path.isAbsolute(dir)) continue;
    const p = path.join(dir, name);
    try {
      if (fs.statSync(p).isFile()) {
        fs.accessSync(p, fs.constants.X_OK);
        return p;
      }
    } catch {
      // not here
    }
  }
  return null;
}
