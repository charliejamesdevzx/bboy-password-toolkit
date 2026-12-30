import { COMMON } from './common.js';
import { WORDS } from './wordlist.js';

/** Ceiling on the length of a password to estimate. */
export const MAX_PASSWORD_LENGTH = 4096;
/** Characters after this many are ignored, which can only lower the estimate. */
const ANALYZED = 128;

/**
 * @typedef {'common' | 'word' | 'sequence' | 'repeat' | 'keyboard' | 'date'} Pattern
 * @typedef {'very weak' | 'weak' | 'fair' | 'good' | 'strong'} Label
 * @typedef {{ start: number, end: number, bits: number, pattern: Pattern }} Match
 * @typedef {{ entropy: number, guesses: number, label: Label, patterns: Pattern[], advice: string[] }} Estimate
 */

/** Guesses for a character that fits no pattern: 10, far below the size of the alphabet. */
const CHARACTER_BITS = Math.log2(10);
/** The same for a letter that continues a run, since it may be a word missing from the lists. */
const RUN_BITS = 2;

/** Position in a guessing list, in bits. */
const RANKS = new Map(COMMON.map((word, i) => [word, Math.log2(i + 2)]));
for (const word of WORDS) if (!RANKS.has(word)) RANKS.set(word, Math.log2(WORDS.length));
const COMMON_SET = new Set(COMMON);
const LONGEST = Math.max(...[...RANKS.keys()].map((word) => word.length));

const LEET = new Map(
  Object.entries({ 0: 'o', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', '@': 'a', $: 's', '+': 't' }),
);

const KEYBOARD = [
  '`1234567890-=',
  '~!@#$%^&*()_+',
  'qwertyuiop[]',
  'asdfghjkl;',
  'zxcvbnm,./',
  'qwertzuiop',
  'azertyuiop',
  'qsdfghjklm',
  '1qaz',
  '2wsx',
  '3edc',
  '4rfv',
  '5tgb',
  '6yhn',
  '7ujm',
].flatMap((row) => [row, [...row].reverse().join('')]);
const KEYBOARD_BITS = Math.log2(KEYBOARD.join('').length);

const ADVICE = Object.freeze({
  common: 'Avoid common passwords and names, including with swapped letters such as 0 for o.',
  word: 'A few dictionary words are easy to guess. Use six or more chosen at random.',
  sequence: 'Avoid sequences such as abc or 4321.',
  repeat: 'Repeating characters or groups adds very little.',
  keyboard: 'Avoid runs of neighbouring keys such as qwerty.',
  date: 'Avoid dates and years.',
});

/**
 * Lower-cases one character at a time, so positions never shift.
 * @param {string[]} characters
 */
function lowerCase(characters) {
  return characters.map((character) => {
    const lower = character.toLowerCase();
    return [...lower].length === 1 ? lower : character;
  });
}

/**
 * Finds known words, forwards and backwards, with common letter swaps.
 * @param {string[]} characters
 * @param {Match[]} matches
 */
function findWords(characters, matches) {
  const lower = lowerCase(characters);
  const readings = [
    { text: lower, bits: 0 },
    ...['i', 'l'].map((one) => ({
      text: lower.map((c) => (c === '1' || c === '!' ? one : (LEET.get(c) ?? c))),
      bits: 1,
    })),
  ];
  for (const { text, bits } of readings) {
    for (let start = 0; start < text.length; start++) {
      for (let end = start + 3; end <= Math.min(text.length, start + LONGEST); end++) {
        const slice = text.slice(start, end);
        const capitals = characters
          .slice(start, end)
          .filter((c, i) => c !== lower[start + i]).length;
        // One capital, or all of them, is the usual habit. Others are counted one bit each.
        const caseBits = capitals === end - start ? 1 : capitals;
        for (const [word, extra] of /** @type {[string, number][]} */ ([
          [slice.join(''), 0],
          [slice.reverse().join(''), 1],
        ])) {
          const rank = RANKS.get(word);
          if (rank === undefined) continue;
          matches.push({
            start,
            end,
            bits: rank + bits + extra + caseBits,
            pattern: COMMON_SET.has(word) ? 'common' : 'word',
          });
        }
      }
    }
  }
}

/**
 * Finds runs with a constant step, such as abc, 9876 and 2468.
 * @param {string[]} characters
 * @param {Match[]} matches
 */
function findSequences(characters, matches) {
  const codes = lowerCase(characters).map((c) =>
    /^[\p{L}\p{N}]$/u.test(c) ? c.codePointAt(0) : 0,
  );
  const step = (/** @type {number} */ i) =>
    codes[i] && codes[i + 1] ? (codes[i + 1] ?? 0) - (codes[i] ?? 0) : 0;
  for (let start = 0; start < codes.length; start++) {
    const size = step(start);
    if (size === 0 || Math.abs(size) > 2) continue;
    for (let end = start + 2; end <= codes.length && step(end - 2) === size; end++) {
      if (end - start < 3) continue;
      const pool = /\d/.test(characters[start] ?? '') ? 10 : 26;
      const bits = Math.log2(pool) + Math.log2(end - start) + Math.abs(size);
      matches.push({ start, end, bits, pattern: 'sequence' });
    }
  }
}

/**
 * @param {string[]} characters
 * @param {Match[]} matches
 */
function findKeyboardRuns(characters, matches) {
  const lower = lowerCase(characters);
  for (let start = 0; start < lower.length; start++) {
    for (let end = start + 3; end <= lower.length; end++) {
      const run = lower.slice(start, end).join('');
      if (!KEYBOARD.some((row) => row.includes(run))) break;
      const bits = KEYBOARD_BITS + Math.log2(end - start);
      matches.push({ start, end, bits, pattern: 'keyboard' });
    }
  }
}

/** @param {number} day @param {number} month */
const isDay = (day, month) => day >= 1 && day <= 31 && month >= 1 && month <= 12;
/** @param {number} year */
const isYear = (year) => year >= 1900 && year <= 2099;

/**
 * @param {string[]} characters
 * @param {Match[]} matches
 */
function findDates(characters, matches) {
  for (let start = 0; start < characters.length; start++) {
    for (let end = start + 4; end <= Math.min(characters.length, start + 10); end++) {
      const text = characters.slice(start, end).join('');
      const year = /^\d{4}$/.test(text) && isYear(Number(text));
      if (year) matches.push({ start, end, bits: Math.log2(200), pattern: 'date' });
      const parts =
        /^(\d{1,2})([-/. ]?)(\d{1,2})\2(\d{4}|\d{2})$/.exec(text) ??
        /^(\d{4})([-/. ]?)(\d{1,2})\2(\d{1,2})$/.exec(text);
      if (!parts || (parts[2] === '' && text.length !== 6 && text.length !== 8)) continue;
      const [a, b, c] = [Number(parts[1]), Number(parts[3]), Number(parts[4])];
      const last = isDay(a, b) || isDay(b, a);
      const yearLast = last && (parts[4]?.length === 2 || isYear(c));
      const yearFirst = isYear(a) && (isDay(c, b) || isDay(b, c));
      if (!yearLast && !yearFirst) continue;
      // Any day in two centuries, in one of four orders, with or without a separator.
      const bits = Math.log2(365 * 200 * 4) + (parts[2] === '' ? 0 : 2);
      matches.push({ start, end, bits, pattern: 'date' });
    }
  }
}

/**
 * Finds a group followed by copies of itself, such as aaaa or abcabc.
 * @param {string[]} characters
 * @param {Match[]} matches
 * @param {number} depth
 */
function findRepeats(characters, matches, depth) {
  const count = characters.length;
  /** @type {Map<string, number>} */
  const known = new Map();
  for (let size = 1; size <= count / 2; size++) {
    // same[i] is how many characters from i equal the ones `size` places later.
    const same = new Array(count + 1).fill(0);
    for (let i = count - size - 1; i >= 0; i--) {
      same[i] = characters[i] === characters[i + size] ? same[i + 1] + 1 : 0;
    }
    for (let start = 0; start + size * 2 <= count; start++) {
      const copies = Math.floor(same[start] / size) + 1;
      if (copies < 2 || size * copies < 3) continue;
      const group = characters.slice(start, start + size);
      const key = group.join('');
      const bits = known.get(key) ?? search(group, depth + 1).bits;
      known.set(key, bits);
      for (let n = 2; n <= copies; n++) {
        if (size * n < 3) continue;
        matches.push({
          start,
          end: start + size * n,
          bits: bits + Math.log2(n),
          pattern: 'repeat',
        });
      }
    }
  }
}

/**
 * Finds the cheapest way to build the text from patterns and single characters.
 * @param {string[]} characters
 * @param {number} [depth]
 * @returns {{ bits: number, patterns: Set<Pattern> }}
 */
function search(characters, depth = 0) {
  /** @type {Match[]} */
  const matches = [];
  findWords(characters, matches);
  findSequences(characters, matches);
  findKeyboardRuns(characters, matches);
  findDates(characters, matches);
  // One level of nesting covers groups that are themselves patterns, and keeps the work bounded.
  if (depth === 0) findRepeats(characters, matches, depth);

  /** @type {Match[][]} */
  const endingAt = Array.from({ length: characters.length + 1 }, () => []);
  for (const match of matches) endingAt[match.end]?.push(match);

  /** @type {{ bits: number, from: number, pattern?: Pattern }[]} */
  const best = [{ bits: 0, from: 0 }];
  /** @type {Set<string>} */
  const symbols = new Set();
  let run = '';
  for (let end = 1; end <= characters.length; end++) {
    const character = characters[end - 1] ?? '';
    // A separator that was used before, as in one-two-three, is not a new choice.
    const reused = symbols.has(character);
    if (/^[^\p{L}\p{N}]$/u.test(character)) symbols.add(character);
    const kind = /^\p{Ll}$/u.test(character) ? 'l' : /^\p{Lu}$/u.test(character) ? 'u' : '';
    run = kind !== '' && run.startsWith(kind) ? run + kind : kind;
    const own = reused ? 0 : run.length > 2 ? RUN_BITS : CHARACTER_BITS;
    /** @type {{ bits: number, from: number, pattern?: Pattern }} */
    let choice = { bits: (best[end - 1]?.bits ?? 0) + own, from: end - 1 };
    for (const { start, bits, pattern } of endingAt[end] ?? []) {
      const total = (best[start]?.bits ?? 0) + bits;
      if (total < choice.bits) choice = { bits: total, from: start, pattern };
    }
    best.push(choice);
  }

  /** @type {Set<Pattern>} */
  const patterns = new Set();
  for (let end = characters.length; end > 0; ) {
    const step = best[end];
    if (step?.pattern) patterns.add(step.pattern);
    end = step?.from ?? 0;
  }
  return { bits: best[characters.length]?.bits ?? 0, patterns };
}

/** @param {number} bits @returns {Label} */
function labelFor(bits) {
  if (bits < 28) return 'very weak';
  if (bits < 40) return 'weak';
  if (bits < 50) return 'fair';
  return bits < 60 ? 'good' : 'strong';
}

/**
 * Estimates how many guesses an attacker who knows common habits would need. This is a heuristic:
 * it cannot know whether a password has leaked, is reused, or relates to its owner. The result
 * never contains any part of the password.
 * @param {string} password
 * @returns {Estimate}
 */
export function estimateStrength(password) {
  if (typeof password !== 'string') throw new TypeError('Password must be a string');
  if (password.length > MAX_PASSWORD_LENGTH) {
    throw new RangeError(`Password exceeds ${MAX_PASSWORD_LENGTH} characters`);
  }
  const characters = [...password.normalize('NFC')];
  const { bits, patterns } = search(characters.slice(0, ANALYZED));
  const label = labelFor(bits);
  const found = [...patterns].sort();
  /** @type {string[]} */
  const advice = label === 'strong' ? [] : found.map((pattern) => ADVICE[pattern]);
  if (characters.length < 12) advice.push('Use at least 12 characters; longer is better.');
  if (label !== 'strong') advice.push('Let a password manager generate and store a random one.');
  return {
    entropy: Math.round(bits * 10) / 10,
    guesses: Math.round(2 ** bits),
    label,
    patterns: found,
    advice,
  };
}
