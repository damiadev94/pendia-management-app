// Leaves the Turso database ready: tables, the account and, if given, the data of the .exe.
// Usage: npm run preparar [-- <organizador.db>]
import { deepStrictEqual } from 'node:assert'
import { randomBytes } from 'node:crypto'
import type { Client } from '@libsql/client'
import { createAuth, setAccount } from '../src/server/auth'
import { createDatabase, type AppDatabase } from '../src/server/db/client'
import { migrateDatabase } from '../src/server/db/migrate'
import { exportData, replaceData } from '../src/server/services/backup'
import { ask } from './ask'
import { describeData, readDataFile } from './read-data'
import { connectToTurso, MIGRATIONS } from './turso'

async function importFile(db: AppDatabase, path: string): Promise<void> {
  const incoming = await readDataFile(path)
  const current = await exportData(db)
  if (current.projects.length + current.tasks.length + current.inbox.length > 0) {
    throw new Error(
      `La base ya tiene ${describeData(current)}. No la piso: para reemplazarla usá "npm run restaurar".`
    )
  }
  await replaceData(db, incoming)
  // Read back and compare every field: the import is done only if nothing differs.
  deepStrictEqual(await exportData(db), incoming)
  console.log(`✓ Datos cargados y comprobados: ${describeData(incoming)}.`)
}

async function prepareAccount(client: Client, db: AppDatabase): Promise<void> {
  const { rows } = await client.execute('SELECT email FROM auth_user')
  const existing = rows[0]?.['email']
  if (typeof existing === 'string') {
    const answer = await ask(`Ya existe la cuenta ${existing}. ¿Cambiar la contraseña? (s/N) `)
    if (answer.toLowerCase() !== 's') return
  }
  const email = typeof existing === 'string' ? existing : await ask('Email para entrar: ')
  if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error('Ese email no es válido.')
  const password = await ask('Contraseña nueva (10 caracteres o más, no se ve al escribir): ', {
    hidden: true
  })
  if (password.length < 10) throw new Error('La contraseña tiene que tener 10 caracteres o más.')
  if ((await ask('Repetila: ', { hidden: true })) !== password) {
    throw new Error('Las contraseñas no coinciden.')
  }
  // Only used to hash and store the password; the page signs its sessions with its own secret.
  const auth = createAuth({
    db,
    secret: randomBytes(32).toString('hex'),
    origins: ['http://localhost']
  })
  await setAccount(auth, email.toLowerCase(), password)
  console.log(`✓ Cuenta lista: ${email.toLowerCase()}`)
  if (typeof existing !== 'string') {
    console.log(
      `\nPara Vercel, usá esta clave como BETTER_AUTH_SECRET (no la compartas):\n${randomBytes(32).toString('base64url')}`
    )
  }
}

async function main(): Promise<void> {
  const client = connectToTurso()
  try {
    await migrateDatabase(client, MIGRATIONS)
    console.log('✓ Base al día.')
    const db = createDatabase(client)
    const path = process.argv[2]
    if (path) await importFile(db, path)
    await prepareAccount(client, db)
  } finally {
    client.close()
  }
}

main().catch((error: unknown) => {
  console.error(`✗ ${error instanceof Error ? error.message : String(error)}`)
  process.exitCode = 1
})
