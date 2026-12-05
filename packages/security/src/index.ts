import { scrypt as scryptCallback, randomBytes, createHash, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
const scrypt = promisify(scryptCallback)
export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString('hex')
  const key = (await scrypt(password, salt, 64)) as Buffer
  return `scrypt:${salt}:${key.toString('hex')}`
}
export async function verifyPassword(password: string, encoded: string) {
  const [kind, salt, value] = encoded.split(':')
  if (kind !== 'scrypt' || !salt || !value) return false
  const expected = Buffer.from(value, 'hex')
  if (expected.length !== 64) return false
  const actual = (await scrypt(password, salt, 64)) as Buffer
  return timingSafeEqual(expected, actual)
}
export const newToken = () => randomBytes(32).toString('base64url')
export const tokenHash = (token: string) => createHash('sha256').update(token).digest('hex')
