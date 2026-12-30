import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { EventEmitter } from 'node:events';
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promptHidden } from '../src/prompt.js';

const CLI = fileURLToPath(new URL('../bin/cli.js', import.meta.url));

/** @param {string[]} args @param {string | Buffer} [input] */
const run = (args, input = '') =>
  spawnSync(process.execPath, [CLI, ...args], { input, encoding: 'utf8', timeout: 10_000 });

const dir = mkdtempSync(join(tmpdir(), 'bboy-password-'));
after(() => rmSync(dir, { recursive: true }));

test('saves passwords to a private file and never prints them', () => {
  const path = join(dir, 'passwords.txt');
  const result = run(['generate', '--length', '30', '--count', '5', '--no-symbols', '-o', path]);
  assert.equal(result.status, 0);
  assert.match(result.stdout, /^Saved 5 to the output file\nEntropy: 178\.\d bits each\n$/);
  assert.equal(result.stderr, '');
  const lines = readFileSync(path, 'utf8').trimEnd().split('\n');
  assert.equal(new Set(lines).size, 5);
  for (const line of lines) {
    assert.match(line, /^[A-Za-z0-9]{30}$/);
    assert.ok(!result.stdout.includes(line));
  }
  if (process.platform !== 'win32') assert.equal(statSync(path).mode & 0o777, 0o600);

  const plain = join(dir, 'plain.txt');
  run(['generate', '--exclude-ambiguous', '--output', plain]);
  assert.match(readFileSync(plain, 'utf8'), /^[^0Oo1lI|\n]{20}\n$/);
});

test('saves passphrases', () => {
  const path = join(dir, 'phrase.txt');
  const options = ['--words', '4', '--separator', '_', '--capitalize'];
  const result = run(['passphrase', ...options, '-o', path]);
  assert.equal(result.stdout, 'Saved 1 to the output file\nEntropy: 44.8 bits\n');
  assert.match(readFileSync(path, 'utf8'), /^[A-Z][a-z]+(_[A-Z][a-z]+){3}\n$/);
});

test('refuses to print, overwrite or follow a link', () => {
  for (const command of ['generate', 'passphrase']) {
    for (const args of [[], ['-o', '-'], ['-o', '']]) {
      const result = run([command, ...args]);
      assert.equal(result.status, 2);
      assert.equal(result.stdout, '');
      assert.match(result.stderr, /--output/);
    }
  }
  const existing = join(dir, 'existing.txt');
  writeFileSync(existing, 'keep');
  const refused = run(['generate', '-o', existing]);
  assert.equal(refused.status, 2);
  assert.match(refused.stderr, /already exists and was left unchanged/);
  assert.equal(readFileSync(existing, 'utf8'), 'keep');

  if (process.platform !== 'win32') {
    const target = join(dir, 'target.txt');
    symlinkSync(target, join(dir, 'link.txt'));
    assert.equal(run(['generate', '-o', join(dir, 'link.txt')]).status, 2);
    assert.equal(existsSync(target), false);
    assert.equal(run(['generate', '-o', '/dev/stdout']).status, 2);
  }
  assert.match(run(['generate', '-o', join(dir, 'no', 'x')]).stderr, /ENOENT/);
});

test('strength reads standard input and never repeats the password', () => {
  const secret = 'walnut19981225';
  for (const ending of ['', '\n', '\r\n']) {
    const result = run(['strength'], secret + ending);
    assert.equal(result.status, 1);
    assert.match(result.stdout, /^Strength: (very )?weak\n/);
    assert.doesNotMatch(result.stdout + result.stderr, /walnut|1998/);
  }
  assert.equal(run(['strength'], 'vR8!kQ2@zM5#wX9%tB4&hN7*').status, 0);
});

test('a password given as an argument is refused and not repeated', () => {
  for (const args of [
    ['strength', 'hunter2secret'],
    ['strength', '--hunter2secret'],
    ['strength', '-hunter2secret'],
    ['generate', '--hunter2secret'],
    ['generate', 'hunter2secret'],
    ['hunter2secret'],
    ['--hunter2secret', 'strength'],
  ]) {
    const result = run(args, 'x');
    assert.equal(result.status, 2, args.join(' '));
    assert.equal(result.stdout, '');
    assert.doesNotMatch(result.stderr, /hunter2/);
  }
});

test('usage errors exit with 2', () => {
  assert.equal(run(['--help']).status, 0);
  assert.equal(run(['strength', '--help']).status, 0);
  assert.equal(run([]).status, 2);
  assert.equal(run(['generate', '--length', '3', '-o', join(dir, 'unused')]).status, 2);
  assert.equal(run(['generate', '--length', '1e2', '-o', join(dir, 'unused')]).status, 2);
  assert.equal(run(['generate', '--count', '1001', '-o', join(dir, 'unused')]).status, 2);
  assert.equal(run(['passphrase', '--separator', '', '-o', join(dir, 'unused')]).status, 2);
  assert.equal(run(['strength'], '').status, 2);
  assert.equal(run(['strength'], 'two\nlines').status, 2);
  assert.equal(run(['strength'], 'a'.repeat(100_000)).status, 2);
  assert.equal(run(['strength'], Buffer.from([0xff, 0xfe])).status, 2);
});

/** @param {string[]} chunks */
async function type(chunks) {
  /** @type {string[]} */
  const log = [];
  const input = Object.assign(new EventEmitter(), {
    setRawMode: (/** @type {boolean} */ on) => log.push(`raw ${on}`),
    setEncoding: () => {},
    resume: () => {},
    pause: () => {},
  });
  const output = { write: (/** @type {string} */ text) => log.push(text) };
  const answer = promptHidden(/** @type {any} */ (input), output, 'Password: ');
  for (const chunk of chunks) input.emit('data', chunk);
  try {
    return { value: await answer, log };
  } catch (error) {
    return { error, log };
  }
}

test('the hidden prompt handles editing keys and shows nothing', async () => {
  const quiet = ['raw true', 'Password: ', 'raw false', '\n'];
  const plain = await type(['s', 'e', 'x', '\u007f', '\u001b[A', 'cret\r']);
  assert.deepEqual(plain, { value: 'secret', log: quiet });
  assert.deepEqual(await type(['wrong\u0015', 'é😀\u007f', '\n']), { value: 'é', log: quiet });
  const cancelled = await type(['abc', '\u0003']);
  assert.match(String(cancelled.error), /Cancelled/);
  assert.deepEqual(cancelled.log, quiet);
});
