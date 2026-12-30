import { closeSync, openSync, rmSync, writeFileSync } from 'node:fs';

/**
 * Creates a file that only the current user can read. It never replaces or follows anything that
 * exists at the path, including a symbolic link. Windows ignores the mode and uses the
 * permissions of the folder.
 * @param {string} path
 * @param {string} text
 */
export function writePrivateFile(path, text) {
  let handle;
  try {
    handle = openSync(path, 'wx', 0o600);
  } catch (error) {
    const code = /** @type {NodeJS.ErrnoException} */ (error).code;
    throw new Error(
      code === 'EEXIST'
        ? 'The output file already exists and was left unchanged'
        : `Cannot create the output file (${code})`,
    );
  }
  let complete = false;
  try {
    writeFileSync(handle, text);
    complete = true;
  } finally {
    closeSync(handle);
    if (!complete) rmSync(path, { force: true });
  }
}
