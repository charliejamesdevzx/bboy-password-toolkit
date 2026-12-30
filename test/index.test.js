import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  estimateStrength,
  generatePassphrase,
  generatePassword,
  MAX_PASSWORD_LENGTH,
  WORD_COUNT,
} from '../src/index.js';
import { WORDS } from '../src/wordlist.js';

const CLASS_PATTERNS = {
  lower: /[a-z]/,
  upper: /[A-Z]/,
  digits: /[0-9]/,
  symbols: /[^A-Za-z0-9]/,
};

test('every selected class appears and no other does', () => {
  const names = /** @type {(keyof typeof CLASS_PATTERNS)[]} */ (Object.keys(CLASS_PATTERNS));
  for (let mask = 1; mask < 16; mask++) {
    const selected = Object.fromEntries(names.map((name, i) => [name, Boolean(mask & (1 << i))]));
    for (let i = 0; i < 100; i++) {
      const { password } = generatePassword({ length: 4 + (i % 9), ...selected });
      assert.equal(password.length, 4 + (i % 9));
      for (const name of names) {
        assert.equal(CLASS_PATTERNS[name].test(password), selected[name], `${name} ${mask}`);
      }
    }
  }
});

test('required classes do not favour any position', () => {
  // With length 4 and 4 classes, every order of the classes must be equally likely.
  const rounds = 8000;
  const digitAt = [0, 0, 0, 0];
  for (let i = 0; i < rounds; i++) {
    const at = generatePassword({ length: 4 }).password.search(/\d/);
    digitAt[at] = (digitAt[at] ?? 0) + 1;
  }
  // Six standard deviations of a binomial count with p = 1/4.
  const slack = 6 * Math.sqrt(rounds * 0.25 * 0.75);
  for (const count of digitAt) assert.ok(Math.abs(count - rounds / 4) < slack, digitAt.join());
});

test('characters are uniformly distributed', () => {
  const counts = new Map();
  const { password: first } = generatePassword({
    length: 1024,
    upper: false,
    symbols: false,
    lower: false,
  });
  assert.match(first, /^\d{1024}$/);
  const rounds = 60;
  for (let i = 0; i < rounds; i++) {
    const options = { length: 1024, upper: false, symbols: false, lower: false };
    for (const c of generatePassword(options).password) counts.set(c, (counts.get(c) ?? 0) + 1);
  }
  const expected = (rounds * 1024) / 10;
  let chiSquare = 0;
  for (const digit of '0123456789')
    chiSquare += ((counts.get(digit) ?? 0) - expected) ** 2 / expected;
  // For 9 degrees of freedom, a fair source exceeds 60 about once in a billion runs.
  assert.ok(chiSquare < 60, `chi-square ${chiSquare}`);
});

test('ambiguous characters can be left out', () => {
  for (let i = 0; i < 50; i++) {
    const { password } = generatePassword({ length: 500, excludeAmbiguous: true });
    assert.doesNotMatch(password, /[0Oo1lI|]/);
  }
});

test('password entropy is the logarithm of the exact number of possibilities', () => {
  const digits = { lower: false, upper: false, symbols: false };
  assert.ok(Math.abs(generatePassword({ length: 6, ...digits }).entropy - Math.log2(1e6)) < 1e-9);
  // Letters of both cases, length 4: all strings, less the all-lower and all-upper ones.
  const letters = generatePassword({ length: 4, digits: false, symbols: false }).entropy;
  assert.ok(Math.abs(letters - Math.log2(52 ** 4 - 2 * 26 ** 4)) < 1e-9);
  const long = generatePassword({ length: 1024, ...digits }).entropy;
  assert.ok(Math.abs(long - 1024 * Math.log2(10)) < 1e-6);
});

test('rejects unusable options', () => {
  for (const length of [3, 1025, 4.5, Number.NaN, -1]) {
    assert.throws(() => generatePassword({ length }), RangeError);
  }
  const none = { lower: false, upper: false, digits: false, symbols: false };
  assert.throws(() => generatePassword(none), RangeError);
  for (const words of [2, 65, 3.5]) assert.throws(() => generatePassphrase({ words }), RangeError);
  for (const separator of ['', 'a', '-x-', '\n', '-'.repeat(9)]) {
    assert.throws(() => generatePassphrase({ separator }), RangeError);
  }
});

test('the wordlist is large, unique and simple', () => {
  assert.equal(WORD_COUNT, WORDS.length);
  assert.ok(WORDS.length >= 1024);
  assert.equal(new Set(WORDS).size, WORDS.length);
  for (const word of WORDS) assert.match(word, /^[a-z]{3,8}$/);
});

test('passphrases use listed words and state the matching entropy', () => {
  const list = new Set(WORDS);
  const seen = new Set();
  for (let i = 0; i < 5000; i++) {
    const { passphrase, entropy } = generatePassphrase({ words: 5, separator: ' ' });
    const words = passphrase.split(' ');
    assert.equal(words.length, 5);
    for (const word of words) {
      assert.ok(list.has(word));
      seen.add(word);
    }
    assert.ok(Math.abs(2 ** (entropy / 5) - WORDS.length) < 1e-6);
  }
  // 25,000 draws leave each word unseen with probability below 1 in 40,000.
  assert.ok(seen.size > WORDS.length - 10);
  assert.match(
    generatePassphrase({ words: 3, capitalize: true }).passphrase,
    /^([A-Z][a-z]+-?){3}$/,
  );
});

test('only the cryptographic random source is used', () => {
  const source = readFileSync(new URL('../src/generate.js', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /Math\.random/);
  assert.match(source, /import \{ randomInt \} from 'node:crypto'/);
});

test('recognizes each weak pattern', () => {
  /** @type {[string, string][]} */
  const weak = [
    ['password', 'common'],
    ['PASSWORD', 'common'],
    ['P@ssw0rd!', 'common'],
    ['drowssap', 'common'],
    ['l1verp00l', 'common'],
    ['Summer2024!', 'date'],
    ['walnut', 'word'],
    ['abcdefgh', 'sequence'],
    ['97531', 'sequence'],
    ['zzzzzzzzzzzzzzzzzzzz', 'repeat'],
    ['x7Kx7Kx7Kx7K', 'repeat'],
    ['sdfghjkl', 'keyboard'],
    ['lkjhgfds', 'keyboard'],
    ['25/12/1998', 'date'],
    ['12251998', 'date'],
    ['1998-12-25', 'date'],
  ];
  for (const [password, pattern] of weak) {
    const result = estimateStrength(password);
    assert.equal(result.label, 'very weak', password);
    assert.ok(
      result.patterns.some((found) => found === pattern),
      `${password}: ${result.patterns}`,
    );
    assert.ok(result.advice.length > 0);
  }
});

test('unlisted lower-case words are not mistaken for random letters', () => {
  for (const password of ['xylophone', 'bureaucracy', 'rhododendron']) {
    assert.match(estimateStrength(password).label, /weak/);
  }
});

test('never claims more than the true entropy of a generated secret, beyond its separator', () => {
  for (let i = 0; i < 500; i++) {
    const phrase = generatePassphrase({ words: 3 + (i % 5) });
    assert.ok(estimateStrength(phrase.passphrase).entropy <= phrase.entropy + 3.5);
    const made = generatePassword({ length: 8 + (i % 20) });
    assert.ok(estimateStrength(made.password).entropy <= made.entropy);
  }
});

test('long random passwords are rated well', () => {
  for (let i = 0; i < 200; i++) {
    const { label } = estimateStrength(generatePassword({ length: 24 }).password);
    assert.ok(label === 'strong' || label === 'good', label);
  }
});

test('the result does not contain the password', () => {
  const sample = 'walnut-copper-19981225';
  const text = JSON.stringify(estimateStrength(sample));
  for (const part of sample.split('-')) assert.ok(!text.includes(part));
});

test('handles empty, very long and unusual input in bounded time', () => {
  assert.equal(estimateStrength('').label, 'very weak');
  assert.throws(() => estimateStrength('a'.repeat(MAX_PASSWORD_LENGTH + 1)), RangeError);
  assert.throws(() => estimateStrength(/** @type {any} */ (undefined)), TypeError);
  const started = performance.now();
  for (const unit of [
    'a',
    'ab',
    '12',
    'aabaabaaab',
    'qwertyuiop',
    '😀',
    'İ',
    '\ud800',
    '__proto__',
  ]) {
    const text = unit.repeat(Math.floor(MAX_PASSWORD_LENGTH / unit.length));
    const { entropy, guesses } = estimateStrength(text);
    assert.ok(Number.isFinite(guesses) && entropy < 40, `${unit}: ${entropy}`);
  }
  assert.ok(performance.now() - started < 15_000);
});
