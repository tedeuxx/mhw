// An operating-system error as CPython names and prints it (#482), shared by the ports that report one. node: modules only.
import { pyRepr } from './py.js';

/** An OSError as CPython names and prints it. */
export class PyOSError extends Error {
  /** @param {string} cls @param {string} message */
  constructor(cls, message) {
    super(message);
    this.cls = cls;
  }
}

const LINUX = process.platform === 'linux';
/** @type {Record<string, [number, string, string]>} */
const ERRNO = {
  ENOENT: [2, 'No such file or directory', 'FileNotFoundError'],
  EACCES: [13, 'Permission denied', 'PermissionError'],
  EPERM: [1, 'Operation not permitted', 'PermissionError'],
  EISDIR: [21, 'Is a directory', 'IsADirectoryError'],
  ENOTDIR: [20, 'Not a directory', 'NotADirectoryError'],
  ELOOP: [LINUX ? 40 : 62, 'Too many levels of symbolic links', 'OSError'],
  ENAMETOOLONG: [LINUX ? 36 : 63, 'File name too long', 'OSError'],
  EEXIST: [17, 'File exists', 'FileExistsError'],
};

/**
 * The CPython exception a failed file operation raises.
 * @param {unknown} e
 * @param {string} [file] the name the message carries
 */
export function pyOSError(e, file) {
  const err = /** @type {NodeJS.ErrnoException} */ (e);
  const [n, what, cls] = ERRNO[err.code || ''] || [Math.abs(err.errno || 0), err.message, 'OSError'];
  return new PyOSError(cls, '[Errno ' + n + '] ' + what + (file === undefined ? '' : ': ' + pyRepr(file)));
}
