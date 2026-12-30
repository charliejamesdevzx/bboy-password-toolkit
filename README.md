# bboy-password-toolkit

Generate passwords and passphrases and estimate password strength, from the command line or JavaScript. It works entirely offline and has no runtime dependencies.

All random choices use Node's `crypto.randomInt`, which is cryptographically secure and has no modulo bias.

## Install

Requires Node.js 22 or later.

```bash
npm install --global github:charliejamesdevzx/bboy-password-toolkit#v1.0.0
```

## Command line

```bash
bboy-password-toolkit generate --output password.txt
bboy-password-toolkit generate -o strong.txt --length 30 --no-symbols --exclude-ambiguous
bboy-password-toolkit passphrase -o phrase.txt --words 7 --capitalize
bboy-password-toolkit strength
```

Generated values are never printed. They go to a new file that only your user account can read, one per line, and the terminal shows only how many were saved and their entropy. An existing file is never replaced. Move the value to a password manager, then delete the file.

Passwords contain at least one character from each selected class. Whole passwords are drawn until one qualifies, so no position is predictable. The entropy is calculated from the exact number of possible results.

Passphrases use 2,351 common English words written for this project. Each word adds log2(2,351), about 11.2 bits, so the default of six gives 67.2 bits. The figure assumes an attacker knows the wordlist and your settings.

### Strength

`strength` asks for the password without showing it, or reads one line from standard input. It never accepts a password as an argument, because arguments are visible to other programs and saved in shell history, and it never prints any part of the password. For `Summer2024!` it reports:

```text
Strength: very weak
Estimate: about 2^18 guesses
Patterns: common, date
- Avoid common passwords and names, including with swapped letters such as 0 for o.
- Avoid dates and years.
- Use at least 12 characters; longer is better.
- Let a password manager generate and store a random one.
```

Exit codes are `0` for success, `1` for a weak or very weak password, and `2` for a usage error.

## Library

```js
import { estimateStrength, generatePassphrase, generatePassword } from 'bboy-password-toolkit';

generatePassword({ length: 24, symbols: false }); // { password, entropy }
generatePassphrase({ words: 7, separator: ' ' }); // { passphrase, entropy }
estimateStrength('qwertyuiop').label; // 'very weak'
```

`estimateStrength` returns `entropy` in bits, `guesses`, `label`, `patterns` and `advice`.

## Limits and security

- The strength result is an estimate, not a guarantee. It looks for common passwords, listed words, sequences, repeats, keyboard runs and dates, including reversed text and simple letter swaps. Its lists are short and mostly English, and it cannot know if a password has leaked, is reused, or relates to you.
- The estimate is deliberately low for random text, about 3.3 bits per character at most. A generated 20-character password has about 130 bits, but is usually estimated between 50 and 66. For generated values, rely on the entropy shown when they are made.
- Labels change at 28, 40, 50 and 60 bits. Only the first 128 characters are analyzed, and the maximum length is 4096.
- JavaScript cannot reliably erase strings from memory, so a password may stay there until the process ends.
- The output file is not encrypted. Backups and folder syncing can copy it, and deleting it may not erase it from the disk, so do not keep it longer than needed. On Windows the file gets the permissions of its folder instead of being limited to your account.
- To store passwords for users of your own service, use a password hash such as Argon2id or scrypt. This tool does not do that.

See [SECURITY.md](SECURITY.md) to report a vulnerability and [CONTRIBUTING.md](CONTRIBUTING.md) to contribute.

## License

[MIT](LICENSE)
