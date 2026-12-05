import { test } from 'node:test'
import assert from 'node:assert/strict'
import { hashPassword, verifyPassword, newToken, tokenHash } from './index'
test('password hashes are salted; incorrect and malformed hashes fail', async () => {
  const a = await hashPassword('correct-password'),
    b = await hashPassword('correct-password')
  assert.notEqual(a, b)
  assert.equal(await verifyPassword('correct-password', a), true)
  assert.equal(await verifyPassword('wrong-password', a), false)
  assert.equal(await verifyPassword('correct-password', 'invalid'), false)
})
test('token identifiers are random and digests do not expose the raw value', () => {
  const a = newToken(),
    b = newToken()
  assert.notEqual(a, b)
  assert.notEqual(tokenHash(a), a)
  assert.equal(tokenHash(a).length, 64)
  assert.notEqual(tokenHash(a), tokenHash(b))
})
