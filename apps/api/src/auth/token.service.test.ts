import 'reflect-metadata'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Request } from 'express'
import { JwtService } from '@nestjs/jwt'
import { tokenHash } from '@zhiliu/security'
import type { Database } from '../infrastructure/infrastructure.module'
import { TokenService, JWT_ISSUER, JWT_AUDIENCE } from './token.service'

const secret = 'test-only-signing-secret-at-least-32-characters'
function fixture() {
  const jwt = new JwtService({
    secret,
    signOptions: { algorithm: 'HS256', issuer: JWT_ISSUER, audience: JWT_AUDIENCE },
    verifyOptions: { algorithms: ['HS256'], issuer: JWT_ISSUER, audience: JWT_AUDIENCE },
  })
  const records = new Map<string, { userId: string; expiresAt: Date }>()
  const database = {
    session: {
      findUnique: async ({ where }: { where: { tokenHash: string } }) =>
        records.get(where.tokenHash) ?? null,
    },
  } as unknown as Database
  const tokens = new TokenService(database, jwt)
  const request = (token: string) => ({ headers: { authorization: `Bearer ${token}` } }) as Request
  const allow = (token: string, userId = 'user-a', expiresAt = new Date(Date.now() + 60000)) =>
    records.set(tokenHash(token), { userId, expiresAt })
  return { jwt, records, tokens, request, allow }
}

test('JWT authentication requires a live token record matching the signed subject', async () => {
  const { tokens, request, allow, records } = fixture()
  const { accessToken } = await tokens.issue('user-a')
  await assert.rejects(tokens.authenticate(request(accessToken)), { status: 401 })
  allow(accessToken)
  assert.equal((await tokens.authenticate(request(accessToken))).row.userId, 'user-a')
  allow(accessToken, 'user-b')
  await assert.rejects(tokens.authenticate(request(accessToken)), { status: 401 })
  allow(accessToken, 'user-a', new Date(Date.now() - 1000))
  await assert.rejects(tokens.authenticate(request(accessToken)), { status: 401 })
  records.clear()
  await assert.rejects(tokens.authenticate(request(accessToken)), { status: 401 })
})

test('JWT verification rejects expired, incomplete, wrong-key, wrong-algorithm and wrong-context tokens even when their digest exists', async () => {
  const { jwt, tokens, request, allow } = fixture()
  const now = Math.floor(Date.now() / 1000)
  const payload = { sub: 'user-a', jti: 'unique-token', iat: now, exp: now + 60 }
  const invalid = [
    await jwt.signAsync({ ...payload, exp: now - 1 }),
    await jwt.signAsync({ sub: 'user-a', jti: 'unique-token' }),
    await jwt.signAsync({ ...payload, jti: undefined }),
    await jwt.signAsync(payload, { secret: 'a-different-test-secret-at-least-32-characters' }),
    await jwt.signAsync(payload, { algorithm: 'HS384' }),
    await jwt.signAsync(payload, { issuer: 'untrusted-issuer' }),
    await jwt.signAsync(payload, { audience: 'another-application' }),
  ]
  for (const token of invalid) {
    allow(token)
    await assert.rejects(tokens.authenticate(request(token)), { status: 401 })
  }
})
