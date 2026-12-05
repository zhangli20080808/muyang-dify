import { randomBytes } from 'node:crypto'
import { existsSync, writeFileSync } from 'node:fs'
if (existsSync('.env')) {
  console.log('.env exists; preserved.')
  process.exit(0)
}
const password = randomBytes(24).toString('hex')
const env = `POSTGRES_PASSWORD=${password}\nDATABASE_URL=postgresql://zhiliu:${password}@127.0.0.1:55432/zhiliu\nQDRANT_URL=http://127.0.0.1:56333\nQDRANT_API_KEY=${randomBytes(32).toString('hex')}\nAPI_PORT=4301\nAPI_URL=http://127.0.0.1:4301\nAPP_ORIGIN=http://localhost:4300\nSESSION_SECRET=${randomBytes(32).toString('hex')}\nADMIN_EMAIL=admin@zhiliu.local\nADMIN_PASSWORD=${randomBytes(18).toString('base64url')}\n`
writeFileSync('.env', env, { mode: 0o600 })
console.log('Created private .env; administrator credentials are stored locally.')
