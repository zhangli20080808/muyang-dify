import { randomBytes } from 'node:crypto'
import { existsSync, writeFileSync, readFileSync, appendFileSync } from 'node:fs'
if (existsSync('.env')) {
  if (!/^MODEL_ENCRYPTION_KEY=.+$/m.test(readFileSync('.env', 'utf8'))) {
    appendFileSync('.env', `\nMODEL_ENCRYPTION_KEY=${randomBytes(32).toString('hex')}\n`)
    console.log('Added model encryption key; existing secrets preserved.')
  }
  if (!/^JWT_SECRET=/m.test(readFileSync('.env', 'utf8'))) {
    appendFileSync('.env', `\nJWT_SECRET=${randomBytes(32).toString('hex')}\n`)
    console.log('Added JWT signing key to existing .env.')
  } else console.log('.env exists; preserved.')
  process.exit(0)
}
const password = randomBytes(24).toString('hex')
const env = `MODEL_ENCRYPTION_KEY=${randomBytes(32).toString('hex')}\nPOSTGRES_PASSWORD=${password}\nDATABASE_URL=postgresql://zhiliu:${password}@127.0.0.1:55432/zhiliu\nQDRANT_URL=http://127.0.0.1:56333\nQDRANT_API_KEY=${randomBytes(32).toString('hex')}\nAPI_PORT=4301\nAPI_URL=http://127.0.0.1:4301\nAPP_ORIGIN=http://localhost:4300\nJWT_SECRET=${randomBytes(32).toString('hex')}\nADMIN_EMAIL=admin@zhiliu.local\nADMIN_PASSWORD=${randomBytes(18).toString('base64url')}\n`
writeFileSync('.env', env, { mode: 0o600 })
console.log('Created private .env; administrator credentials are stored locally.')
