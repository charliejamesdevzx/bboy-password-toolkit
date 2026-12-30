import { randomInt } from 'node:crypto';
import { WORDS } from './wordlist.js';

const CLASSES = Object.freeze({
  lower: 'abcdefghijklmnopqrstuvwxyz',
  upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  digits: '0123456789',
  // Printable ASCII without space, quotes, backtick and backslash, which often break when pasted.
  symbols: '!#$%&()*+,-./:;<=>?@[]^_{|}~',
});

const AMBIGUOUS = new Set('0Oo1lI|');

/** Number of words a passphrase is drawn from. */
export const WORD_COUNT = WORDS.length;

/**
 * @typedef {{ length?: number, lower?: boolean, upper?: boolean, digits?: boolean, symbols?: boolean, excludeAmbiguous?: boolean }} PasswordOptions
 * @typedef {{ words?: number, separator?: string, capitalize?: boolean }} PassphraseOptions
 */

/** @param {number} value @param {number} min @param {number} max @param {string} name */
function checkWhole(value, min, max, name) {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new RangeError(`${name} must be a whole number from ${min} to ${max}`);
  }
}

/** @param {bigint} value a positive integer of any size */
function log2(value) {
  const bits = value.toString(2);
  return bits.length - 53 > 0
    ? Math.log2(Number(BigInt(`0b${bits.slice(0, 53)}`))) + bits.length - 53
    : Math.log2(Number(value));
}

/**
 * Counts the strings of a length that contain every class, by inclusion and exclusion.
 * @param {string[]} classes
 * @param {number} length
 */
function countPasswords(classes, length) {
  const total = classes.join('').length;
  let count = 0n;
  for (let mask = 0; mask < 1 << classes.length; mask++) {
    const missing = classes.filter((_, i) => mask & (1 << i));
    const term = BigInt(total - missing.join('').length) ** BigInt(length);
    count += missing.length % 2 ? -term : term;
  }
  return count;
}

/**
 * Generates a random password containing every selected class. Whole candidates are drawn until one
 * qualifies, so each qualifying password is equally likely and no position is special.
 * @param {PasswordOptions} [options]
 * @returns {{ password: string, entropy: number }} entropy is exact, in bits
 */
export function generatePassword(options = {}) {
  const { length = 20, excludeAmbiguous = false } = options;
  checkWhole(length, 4, 1024, 'Length');
  const classes = Object.entries(CLASSES)
    .filter(([name]) => options[/** @type {keyof typeof CLASSES} */ (name)] ?? true)
    .map(([, characters]) =>
      excludeAmbiguous ? [...characters].filter((c) => !AMBIGUOUS.has(c)).join('') : characters,
    );
  if (classes.length === 0) throw new RangeError('Select at least one character class');
  const alphabet = classes.join('');
  // The least likely case, length 4 with 4 classes, still succeeds about once in 14 tries.
  for (;;) {
    let password = '';
    for (let i = 0; i < length; i++) password += alphabet[randomInt(alphabet.length)];
    if (classes.every((characters) => [...password].some((c) => characters.includes(c)))) {
      return { password, entropy: log2(countPasswords(classes, length)) };
    }
  }
}

/**
 * Generates a passphrase of independently chosen words. Words can repeat, which is what makes the
 * stated entropy exact.
 * @param {PassphraseOptions} [options]
 * @returns {{ passphrase: string, entropy: number }} entropy counts the words only, in bits
 */
export function generatePassphrase(options = {}) {
  const { words = 6, separator = '-', capitalize = false } = options;
  checkWhole(words, 3, 64, 'Words');
  // Without a visible boundary, different word choices could give the same text.
  if (typeof separator !== 'string' || !/^[^\p{L}\p{C}]{1,8}$/u.test(separator)) {
    throw new RangeError('Separator must be 1 to 8 characters, without letters');
  }
  const chosen = Array.from({ length: words }, () => {
    const word = WORDS[randomInt(WORDS.length)] ?? '';
    return capitalize ? word.charAt(0).toUpperCase() + word.slice(1) : word;
  });
  return { passphrase: chosen.join(separator), entropy: words * Math.log2(WORDS.length) };
}
