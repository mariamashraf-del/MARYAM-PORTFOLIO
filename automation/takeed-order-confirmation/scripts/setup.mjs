// Writes .env from .env.example, with a random value for every empty secret. An existing .env is never changed.
import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'

const root = new URL('..', import.meta.url)
const target = new URL('.env', root)
if (existsSync(target)) {
  console.log('There is already a .env file. Nothing was changed.')
} else {
  const text = readFileSync(new URL('.env.example', root), 'utf8')
    .replace(/^# Copy of[^]*?\n\n/, '')
    .replace(/^OFFICE_PASSWORD=$/m, () => `OFFICE_PASSWORD=${randomBytes(6).toString('hex')}`)
    .replace(/^([A-Z0-9_]+)=$/gm, (_, name) => `${name}=${randomBytes(24).toString('hex')}`)
  writeFileSync(target, text, { mode: 0o600 })
  console.log('Wrote .env with new secrets.')
}
console.log(`The office password is: ${/^OFFICE_PASSWORD=(.*)$/m.exec(readFileSync(target, 'utf8'))?.[1]}`)
