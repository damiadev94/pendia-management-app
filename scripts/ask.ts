import { createInterface } from 'node:readline/promises'
import { Writable } from 'node:stream'

/** Asks in the terminal. A hidden answer (password) is not shown while typing. */
export async function ask(question: string, { hidden = false } = {}): Promise<string> {
  let muted = false
  const output = new Writable({
    write(chunk: Buffer, _encoding, done) {
      if (!muted) process.stdout.write(chunk)
      done()
    }
  })
  const terminal = createInterface({ input: process.stdin, output, terminal: process.stdin.isTTY })
  try {
    // readline has to print the question itself: it clears the line before it starts, so a
    // question printed by anyone else disappears.
    const answer = terminal.question(question)
    muted = hidden
    return (await answer).trim()
  } finally {
    terminal.close()
    if (hidden) process.stdout.write('\n')
  }
}
