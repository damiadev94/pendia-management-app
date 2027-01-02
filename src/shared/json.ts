// Instants travel and are stored as ISO text. They come back as Date, like the services use them.
const INSTANT_FIELDS = new Set(['createdAt', 'doneAt', 'processedAt'])

export function parseWithInstants(text: string): unknown {
  return JSON.parse(text, (key, value: unknown) =>
    INSTANT_FIELDS.has(key) && typeof value === 'string' ? new Date(value) : value
  )
}
