/**
 * Reads one line from a terminal without displaying it.
 * @param {import('node:tty').ReadStream} input
 * @param {{ write: (text: string) => unknown }} output
 * @param {string} question
 * @returns {Promise<string>}
 */
export function promptHidden(input, output, question) {
  return new Promise((resolve, reject) => {
    /** @type {string[]} */
    let typed = [];

    /** @param {() => void} settle */
    const finish = (settle) => {
      input.off('data', onData);
      input.off('end', onEnd);
      input.setRawMode(false);
      input.pause();
      output.write('\n');
      settle();
    };
    const onEnd = () => finish(() => reject(new Error('Input ended')));

    /** @param {string} chunk */
    const onData = (chunk) => {
      // Arrow and function keys arrive as escape sequences, not as text.
      if (chunk.startsWith('\u001b')) return;
      for (const character of chunk) {
        if (character === '\r' || character === '\n') {
          return finish(() => resolve(typed.join('')));
        }
        // Ctrl+C and Ctrl+D are not turned into signals in raw mode.
        if (character === '\u0003' || character === '\u0004') {
          return finish(() => reject(new Error('Cancelled')));
        }
        if (character === '\u007f' || character === '\b') typed.pop();
        else if (character === '\u0015') typed = [];
        else if (character >= ' ') typed.push(character);
      }
    };

    // Turn echo off before asking, so nothing typed early is shown.
    input.setRawMode(true);
    input.setEncoding('utf8');
    input.on('data', onData);
    input.on('end', onEnd);
    output.write(question);
    input.resume();
  });
}
