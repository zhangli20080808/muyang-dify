import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { tokenHash } from '../../packages/security/src/index'
import {
  createDatabase,
  User,
  Session,
  Workspace,
  WorkspaceMember,
  In,
} from '../../packages/database/src/index'
const db = createDatabase()
const base = process.env.API_URL ?? 'http://127.0.0.1:4301'
const origin = process.env.APP_ORIGIN!
async function call(path: string, options: RequestInit = {}) {
  const response = await fetch(base + '/api/v1' + path, options)
  const body = response.status === 204 ? null : await response.json()
  return { response, body }
}
async function main() {
  await db.initialize()
  const suffix = randomUUID()
  const foreign = await db
    .getRepository(Workspace)
    .save(db.getRepository(Workspace).create({ name: 'Integration fixture ' + suffix }))
  try {
    let r = await call('/auth/me')
    assert.equal(r.response.status, 401)
    r = await call('/workspaces')
    assert.equal(r.response.status, 401)
    r = await call('/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: origin },
      body: '{',
    })
    assert.equal(r.response.status, 400)
    assert.ok(r.body.requestId)
    for (const body of [
      {},
      { email: 123, password: 'x' },
      { email: 'not-email', password: 'x' },
      { email: process.env.ADMIN_EMAIL, password: 'x', extra: true },
    ]) {
      r = await call('/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      assert.equal(r.response.status, 400)
      assert.equal(r.body.error.code, 'INVALID_INPUT')
    }
    r = await call('/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: origin },
      body: JSON.stringify({ email: process.env.ADMIN_EMAIL, password: 'wrong-password' }),
    })
    assert.equal(r.response.status, 401)
    assert.equal(r.body.error.code, 'INVALID_CREDENTIALS')
    r = await call('/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: origin },
      body: JSON.stringify({
        email: `  ${process.env.ADMIN_EMAIL!.toUpperCase()}  `,
        password: process.env.ADMIN_PASSWORD,
      }),
    })
    assert.equal(r.response.status, 200)
    const token = r.body.data.accessToken
    assert.equal(r.body.data.tokenType, 'Bearer')
    assert.equal(r.body.data.expiresIn, 31536000)
    assert.equal(r.body.data.csrfToken, undefined)
    assert.equal(r.response.headers.get('set-cookie'), null)
    assert.equal(token.split('.').length, 3)
    assert.equal(await db.getRepository(Session).count({ where: { tokenHash: token } }), 0)
    assert.equal(
      await db.getRepository(Session).count({ where: { tokenHash: tokenHash(token) } }),
      1,
    )
    const auth = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }
    // Neither the legacy Cookie nor a custom token header authenticates requests.
    for (const headers of [{ Cookie: `zhiliu_session=${token}` }, { token }] as Record<
      string,
      string
    >[]) {
      const rejected = await call('/auth/me', { headers })
      assert.equal(rejected.response.status, 401)
    }
    const [head, payload, signature] = token.split('.')
    const tampered = `${head}.${payload}.${signature[0] === 'a' ? 'b' : 'a'}${signature.slice(1)}`
    const rejected = await call('/auth/me', { headers: { Authorization: `Bearer ${tampered}` } })
    assert.equal(rejected.response.status, 401)
    r = await call('/auth/me', { headers: auth })
    assert.equal(r.response.status, 200)
    assert.equal(r.body.data.user.email, process.env.ADMIN_EMAIL)
    r = await call('/workspaces', { headers: auth })
    assert.equal(r.response.status, 200)
    assert.ok(r.body.data.some((w: { id: string }) => w.id === 'workspace_default'))
    r = await call('/workspaces/workspace_default', { headers: auth })
    assert.equal(r.response.status, 200)
    assert.equal(r.body.data.role, 'owner')
    r = await call('/workspaces/' + foreign.id, { headers: auth })
    assert.equal(r.response.status, 404)
    r = await call('/auth/logout', { method: 'POST', headers: auth })
    assert.equal(r.response.status, 204)
    r = await call('/auth/me', { headers: auth })
    assert.equal(r.response.status, 401)
    console.log(
      'PASS: JWT Bearer authentication, signature verification, token digest, workspace isolation and immediate logout revocation.',
    )
    r = await call('/health/ready')
    for (const name of ['postgres', 'qdrant', 'worker']) {
      assert.equal(typeof r.body.data.services[name], 'boolean')
    }
    const ready = Object.values(r.body.data.services).every(Boolean)
    assert.equal(r.response.status, ready ? 200 : 503)
    assert.equal(r.body.data.status, ready ? 'ready' : 'degraded')
    console.log('Readiness:', r.body.data)
    console.log(
      'PASS: anonymous access, invalid credentials, login, JWT Bearer, legacy cookie rejection, tampering, workspace isolation, logout and readiness.',
    )
  } finally {
    await db.getRepository(Workspace).delete({ id: foreign.id })
    if (db.isInitialized) await db.destroy()
  }
}
main().catch((error: Error) => {
  console.error('Foundation integration checks failed:', error.message)
  process.exitCode = 1
})
