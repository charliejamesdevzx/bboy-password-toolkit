#!/usr/bin/env node
import { parseArgs } from 'node:util';
import {
  estimateStrength,
  generatePassphrase,
  generatePassword,
  MAX_PASSWORD_LENGTH,
} from '../src/index.js';
import { writePrivateFile } from '../src/private-file.js';
import { promptHidden } from '../src/prompt.js';

const HELP = `Usage: bboy-password-toolkit <generate|passphrase> --output <file> [options]
       bboy-password-toolkit strength

generate:
  --length <4-1024>       Characters (default 20)
  --no-lower, --no-upper, --no-digits, --no-symbols
                          Leave out a character class
  --exclude-ambiguous     Leave out 0 O o 1 l I |

passphrase:
  --words <3-64>          Words (default 6)
  --separator <text>      Between words, without letters (default -)
  --capitalize            Start each word with a capital

generate and passphrase:
  -o, --output <file>     New file for the result, one per line. Required, because
                          generated values are never printed
  --count <1-1000>        How many (default 1)

strength:
  Asks for the password without showing it, or reads one line from standard
  input. It takes no arguments, because arguments are visible to other programs
  and saved in shell history.

  -h, --help              Show this help

Exit codes: 0 success, 1 weak or very weak password, 2 usage error`;

/** @param {string} message @param {number} code */
function stop(message, code) {
  console.error(message);
  process.exitCode = code;
}

/** @param {string | undefined} path */
function checkOutput(path) {
  if (path === undefined || path === '' || path === '-') {
    throw new TypeError('Name a new file with --output. Generated values are never printed');
  }
  return path;
}

/** @param {string} text @param {string} name */
function wholeNumber(text, name) {
  if (!/^\d{1,6}$/.test(text)) throw new RangeError(`${name} must be a whole number`);
  return Number(text);
}

/**
 * @param {string | undefined} output
 * @param {string} countText
 * @param {() => { text: string, entropy: number }} make
 */
function saveMany(output, countText, make) {
  const path = checkOutput(output);
  const count = wholeNumber(countText, 'Count');
  if (count < 1 || count > 1000) throw new RangeError('Count must be from 1 to 1000');
  const made = Array.from({ length: count }, make);
  writePrivateFile(path, made.map((item) => `${item.text}\n`).join(''));
  console.log(`Saved ${count} to the output file`);
  console.log(`Entropy: ${made[0]?.entropy.toFixed(1)} bits${count > 1 ? ' each' : ''}`);
}

async function readPassword() {
  if (process.stdin.isTTY) return promptHidden(process.stdin, process.stderr, 'Password: ');
  const chunks = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    size += chunk.length;
    if (size > MAX_PASSWORD_LENGTH * 4) throw new RangeError('Input is too long');
    chunks.push(chunk);
  }
  let text;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks));
  } catch {
    throw new TypeError('Input is not valid UTF-8');
  }
  const password = text.replace(/\r?\n$/, '');
  if (/[\r\n]/.test(password)) throw new TypeError('Expected a single line');
  return password;
}

async function strength() {
  const password = await readPassword();
  if (password === '') throw new TypeError('No password was given');
  const { label, entropy, patterns, advice } = estimateStrength(password);
  console.log(`Strength: ${label}`);
  console.log(`Estimate: about 2^${Math.round(entropy)} guesses`);
  if (patterns.length > 0) console.log(`Patterns: ${patterns.join(', ')}`);
  for (const line of advice) console.log(`- ${line}`);
  if (label === 'very weak' || label === 'weak') process.exitCode = 1;
}

/** @param {string[]} args */
function generate(args) {
  const { values } = parseArgs({
    args,
    options: {
      length: { type: 'string', default: '20' },
      count: { type: 'string', default: '1' },
      output: { type: 'string', short: 'o' },
      'no-lower': { type: 'boolean', default: false },
      'no-upper': { type: 'boolean', default: false },
      'no-digits': { type: 'boolean', default: false },
      'no-symbols': { type: 'boolean', default: false },
      'exclude-ambiguous': { type: 'boolean', default: false },
    },
  });
  const options = {
    length: wholeNumber(values.length, 'Length'),
    lower: !values['no-lower'],
    upper: !values['no-upper'],
    digits: !values['no-digits'],
    symbols: !values['no-symbols'],
    excludeAmbiguous: values['exclude-ambiguous'],
  };
  saveMany(values.output, values.count, () => {
    const { password, entropy } = generatePassword(options);
    return { text: password, entropy };
  });
}

/** @param {string[]} args */
function passphrase(args) {
  const { values } = parseArgs({
    args,
    options: {
      words: { type: 'string', default: '6' },
      count: { type: 'string', default: '1' },
      output: { type: 'string', short: 'o' },
      separator: { type: 'string', default: '-' },
      capitalize: { type: 'boolean', default: false },
    },
  });
  const { separator, capitalize } = values;
  const words = wholeNumber(values.words, 'Words');
  saveMany(values.output, values.count, () => {
    const { passphrase: text, entropy } = generatePassphrase({ words, separator, capitalize });
    return { text, entropy };
  });
}

async function main() {
  const [command, ...args] = process.argv.slice(2);
  if (command === '--help' || command === '-h' || args[0] === '--help' || args[0] === '-h') {
    return console.log(HELP);
  }
  if (command === 'generate') return generate(args);
  if (command === 'passphrase') return passphrase(args);
  if (command === 'strength' && args.length === 0) return strength();
  if (command === 'strength') {
    return stop(
      'Error: strength takes no arguments. If you typed a password, it is now in your shell history.',
      2,
    );
  }
  return stop(HELP, 2);
}

main().catch((error) => {
  // parseArgs quotes the argument in its message. Do not repeat it, in case it was a password.
  const code = /** @type {NodeJS.ErrnoException} */ (error).code ?? '';
  const message = code.startsWith('ERR_PARSE_ARGS')
    ? 'Unknown or incomplete option. See --help.'
    : error instanceof Error
      ? error.message
      : String(error);
  stop(`Error: ${message}`, 2);
});
