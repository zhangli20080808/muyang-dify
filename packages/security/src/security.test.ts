import { test } from 'node:test'
import assert from 'node:assert/strict'
import { hashPassword, verifyPassword, newToken, tokenHash, csrfToken, safeEqual } from './index'
test('password hashes are salted; incorrect and malformed hashes fail', async () => {
  const a = await hashPassword('correct-password'),
    b = await hashPassword('correct-password')
  assert.notEqual(a, b)
  assert.equal(await verifyPassword('correct-password', a), true)
  assert.equal(await verifyPassword('wrong-password', a), false)
  assert.equal(await verifyPassword('correct-password', 'invalid'), false)
})
test('session tokens and CSRF tokens are bound to the session and secret', () => {
  const a = newToken(),
    b = newToken()
  assert.notEqual(a, b)
  assert.notEqual(tokenHash(a), a)
  assert.notEqual(csrfToken(a, 'secret'), csrfToken(b, 'secret'))
  assert.notEqual(csrfToken(a, 'secret'), csrfToken(a, 'different-secret'))
  assert.equal(safeEqual('same', 'same'), true)
  assert.equal(safeEqual('a', 'ab'), false)
})
