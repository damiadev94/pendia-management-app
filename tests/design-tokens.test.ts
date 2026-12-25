import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

// DESIGN.md §2 and §10: no hexadecimal color outside tokens.css.
const RENDERER_DIRECTORY = resolve('src/renderer')
const TOKENS_FILE = join(RENDERER_DIRECTORY, 'styles', 'tokens.css')
const HEX_COLOR = /#[0-9a-fA-F]{3,8}\b/g

function listSourceFiles(directory: string): string[] {
  return readdirSync(directory).flatMap((name) => {
    const fullPath = join(directory, name)
    if (statSync(fullPath).isDirectory()) return listSourceFiles(fullPath)
    return /\.(tsx?|css)$/.test(name) ? [fullPath] : []
  })
}

describe('design tokens', () => {
  it('has no hex colors outside tokens.css', () => {
    const offenders = listSourceFiles(RENDERER_DIRECTORY)
      .filter((file) => file !== TOKENS_FILE)
      .flatMap((file) => {
        const matches = readFileSync(file, 'utf8').match(HEX_COLOR) ?? []
        return matches.map((match) => `${relative(RENDERER_DIRECTORY, file)}: ${match}`)
      })

    expect(offenders).toEqual([])
  })
})
