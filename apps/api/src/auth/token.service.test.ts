import 'reflect-metadata'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Test } from '@nestjs/testing'
import { AppModule } from '../app.module'
import { JwtService } from '@nestjs/jwt'
import { tokenHash } from '@zhiliu/security'
import { API_CONFIG, DATABASE, type Database } from '../infrastructure/infrastructure.module'
import { TokenService, JWT_ISSUER, JWT_AUDIENCE } from './token.service'

const secret = 'test-only-signing-secret-at-least-32-characters'
async function fixture() {
  const jwt = new JwtService({
    secret,
    signOptions: { algorithm: 'HS256', issuer: JWT_ISSUER, audience: JWT_AUDIENCE },
    verifyOptions: { algorithms: ['HS256'], issuer: JWT_ISSUER, audience: JWT_AUDIENCE },
  })
  const records = new Map<
    string,
    { userId: string; expiresAt: Date; user: { id: string; email: string; name: string } }
  >()
  process.env.DATABASE_URL ||= 'postgresql://test:test@127.0.0.1/test'
  const database = {
    options: { type: 'postgres' },
    entityMetadatas: [],
    getRepository: () => ({
      findOne: async ({ where }: { where: { tokenHash: string } }) =>
        records.get(where.tokenHash) ?? null,
    }),
  } as unknown as Database
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(DATABASE)
    .useValue(database)
    .overrideProvider(API_CONFIG)
    .useValue({ JWT_SECRET: secret })
    .compile()
  const app = module.createNestApplication({ logger: false })
  await app.listen(0, '127.0.0.1')
  const url = await app.getUrl()
  const tokens = module.get(TokenService)
  const authenticate = async (token: string) => {
    const response = await fetch(url + '/api/v1/auth/me', {
      headers: { Authorization: `Bearer ${token}` },
    })
    const body = await response.json()
    if (!response.ok)
      throw Object.assign(new Error(body.error.message), { status: response.status })
    return body.data
  }
  const allow = (token: string, userId = 'user-a', expiresAt = new Date(Date.now() + 60000)) =>
    records.set(tokenHash(token), {
      userId,
      expiresAt,
      user: { id: userId, email: 'test@example.test', name: '测试' },
    })
  return { jwt, records, tokens, authenticate, allow, app }
}

test('JWT authentication requires a live token record matching the signed subject', async (context) => {
  const { tokens, authenticate, allow, records, app } = await fixture()
  context.after(() => app.close())
  const { accessToken } = await tokens.issue('user-a')
  await assert.rejects(authenticate(accessToken), { status: 401 })
  allow(accessToken)
  assert.equal((await authenticate(accessToken)).user.id, 'user-a')
  allow(accessToken, 'user-b')
  await assert.rejects(authenticate(accessToken), { status: 401 })
  allow(accessToken, 'user-a', new Date(Date.now() - 1000))
  await assert.rejects(authenticate(accessToken), { status: 401 })
  records.clear()
  await assert.rejects(authenticate(accessToken), { status: 401 })
})

test('JWT verification rejects expired, incomplete, wrong-key, wrong-algorithm and wrong-context tokens even when their digest exists', async (context) => {
  const { jwt, authenticate, allow, app } = await fixture()
  context.after(() => app.close())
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
    await assert.rejects(authenticate(token), { status: 401 })
  }
})
