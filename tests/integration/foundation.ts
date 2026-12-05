import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { PrismaClient } from '../../packages/database/src/index'
const db = new PrismaClient()
const base = process.env.API_URL ?? 'http://127.0.0.1:4301'
const origin = process.env.APP_ORIGIN!
async function call(path: string, options: RequestInit = {}) {
  const response = await fetch(base + '/api/v1' + path, options)
  const body = response.status === 204 ? null : await response.json()
  return { response, body }
}
async function main() {
  const suffix = randomUUID()
  const foreign = await db.workspace.create({ data: { name: 'Integration fixture ' + suffix } })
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
    r = await call('/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'https://invalid.example' },
      body: JSON.stringify({
        email: process.env.ADMIN_EMAIL,
        password: process.env.ADMIN_PASSWORD,
      }),
    })
    assert.equal(r.response.status, 403)
    r = await call('/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: origin },
      body: JSON.stringify({ email: process.env.ADMIN_EMAIL, password: 'wrong-password' }),
    })
    assert.equal(r.response.status, 401)
    r = await call('/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: origin },
      body: JSON.stringify({
        email: process.env.ADMIN_EMAIL,
        password: process.env.ADMIN_PASSWORD,
      }),
    })
    assert.equal(r.response.status, 200)
    const cookie = r.response.headers.get('set-cookie')!.split(';')[0],
      csrf = r.body.data.csrfToken
    assert.match(r.response.headers.get('set-cookie')!, /HttpOnly/)
    const rawToken = cookie.split('=')[1]
    assert.equal(await db.session.count({ where: { tokenHash: rawToken } }), 0)
    const auth = { Cookie: cookie, Origin: origin, 'Content-Type': 'application/json' }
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
    assert.equal(r.response.status, 403)
    r = await call('/auth/logout', { method: 'POST', headers: { ...auth, 'X-CSRF-Token': csrf } })
    assert.equal(r.response.status, 204)
    r = await call('/auth/me', { headers: auth })
    assert.equal(r.response.status, 401)
    console.log(
      'PASS: authentication, origin, session digest, workspace isolation, CSRF and logout.',
    )
    r = await call('/health/ready')
    assert.equal(r.response.status, 200)
    assert.equal(r.body.data.status, 'ready')
    console.log(
      'PASS: anonymous access, origin, invalid credentials, login, HttpOnly cookie, session digest, workspace access/isolation, CSRF, logout, readiness.',
    )
  } finally {
    await db.workspace.delete({ where: { id: foreign.id } })
    await db.$disconnect()
  }
}
main().catch((error: Error) => {
  console.error('Foundation integration checks failed:', error.message)
  process.exitCode = 1
})
