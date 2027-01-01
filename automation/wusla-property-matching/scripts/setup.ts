// Writes .env with random secrets. Never overwrites one.
import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'

if (existsSync('.env')) { console.log('.env exists already. Nothing was changed.'); process.exit(1) }
writeFileSync('.env', readFileSync('.env.example', 'utf8').replace(/^([A-Z_]+)=$/gm, (_, k) => `${k}=${randomBytes(24).toString('hex')}`), { mode: 0o600 })
console.log('Wrote .env with new secrets.')
