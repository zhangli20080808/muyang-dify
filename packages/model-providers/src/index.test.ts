import { test } from 'node:test'
import assert from 'node:assert/strict'
import { encryptKey, decryptKey, assertEndpoint } from './index'
const key = 'a'.repeat(64)
test('credentials use authenticated encryption with random IV and space/connection binding', () => {
  const a = encryptKey('fixture-only', key, 'w:c'),
    b = encryptKey('fixture-only', key, 'w:c')
  assert.notEqual(a, b)
  assert.ok(!a.includes('fixture-only'))
  assert.equal(decryptKey(a, key, 'w:c'), 'fixture-only')
  assert.throws(() => decryptKey(a, key, 'other:c'))
  assert.throws(() => decryptKey(a, 'b'.repeat(64), 'w:c'))
  assert.throws(() => decryptKey(a.slice(0, -3) + 'xxx', key, 'w:c'))
  assert.throws(() => encryptKey('x', undefined, 'w:c'))
})
test('only explicitly allowed HTTPS hosts without redirect or credential destinations are accepted', () => {
  assert.ok(assertEndpoint('https://api.deepseek.com/v1', 'api.deepseek.com'))
  for (const url of [
    'http://api.deepseek.com',
    'https://api.deepseek.com.evil.test',
    'https://user:pass@api.deepseek.com',
    'https://api.deepseek.com?q=1',
    'https://127.0.0.1',
    'https://api.deepseek.com:8443',
    'https://api.deepseek.com/#x',
  ])
    assert.throws(() => assertEndpoint(url, 'api.deepseek.com'))
})
