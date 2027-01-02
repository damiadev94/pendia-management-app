import { createInterface } from 'node:readline/promises'
import { Writable } from 'node:stream'

/** Asks in the terminal. A hidden answer (password) is not shown while typing. */
export async function ask(question: string, { hidden = false } = {}): Promise<string> {
  process.stdout.write(question)
  const output = new Writable({
    write(chunk: Buffer, _encoding, done) {
      if (!hidden) process.stdout.write(chunk)
      done()
    }
  })
  const terminal = createInterface({ input: process.stdin, output, terminal: process.stdin.isTTY })
  try {
    return (await terminal.question('')).trim()
  } finally {
    terminal.close()
    if (hidden) process.stdout.write('\n')
  }
}
