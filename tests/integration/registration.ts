import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { PrismaClient } from '../../packages/database/src/index'
import { tokenHash } from '../../packages/security/src/index'
const db = new PrismaClient()
const base = process.env.API_URL ?? 'http://127.0.0.1:4301'
const origin = process.env.APP_ORIGIN!
const suffix = randomUUID()
const email = `registration-${suffix}@example.test`
const raceEmail = `race-${suffix}@example.test`
const password = `Test-${randomUUID()}`
const name = `注册测试${suffix.slice(0, 8)}`
async function call(path: string, options: RequestInit = {}) {
  const response = await fetch(base + '/api/v1' + path, options)
  return { response, body: response.status === 204 ? null : await response.json() }
}
const headers = { 'Content-Type': 'application/json', Origin: origin }
const register = (body: unknown) =>
  call('/auth/register', { method: 'POST', headers, body: JSON.stringify(body) })
async function main() {
  try {
    let r = await call('/auth/register', {
      method: 'POST',
      headers: { ...headers, Origin: 'https://invalid.example' },
      body: JSON.stringify({ name, email, password }),
    })
    assert.equal(r.response.status, 403)
    r = await register({ name, email, password: 'short' })
    assert.equal(r.response.status, 400)
    r = await register({ name, email: 'bad-email', password })
    assert.equal(r.response.status, 400)
    assert.equal(await db.user.count({ where: { email } }), 0)
    r = await register({ name, email: `  ${email.toUpperCase()}  `, password })
    assert.equal(r.response.status, 201)
    assert.equal(r.body.data.user.email, email)
    assert.equal(r.body.data.user.passwordHash, undefined)
    const cookie = r.response.headers.get('set-cookie')!.split(';')[0]
    const csrf = r.body.data.csrfToken
    const user = await db.user.findUniqueOrThrow({
      where: { email },
      include: { memberships: { include: { workspace: true } } },
    })
    assert.notEqual(user.passwordHash, password)
    assert.equal(user.memberships.length, 1)
    assert.equal(user.memberships[0].role, 'owner')
    assert.equal(user.memberships[0].workspace.name, name + '的工作空间')
    assert.notEqual(user.memberships[0].workspaceId, 'workspace_default')
    const raw = cookie.split('=')[1]
    assert.equal(
      await db.session.count({ where: { userId: user.id, tokenHash: tokenHash(raw) } }),
      1,
    )
    r = await call('/auth/me', { headers: { Cookie: cookie } })
    assert.equal(r.response.status, 200)
    r = await call('/workspaces', { headers: { Cookie: cookie } })
    assert.equal(r.body.data.length, 1)
    r = await call('/workspaces/workspace_default', { headers: { Cookie: cookie } })
    assert.equal(r.response.status, 404)
    r = await register({ name, email, password })
    assert.equal(r.response.status, 409)
    assert.equal(await db.workspaceMember.count({ where: { userId: user.id } }), 1)
    r = await call('/auth/logout', {
      method: 'POST',
      headers: { ...headers, Cookie: cookie, 'X-CSRF-Token': csrf },
    })
    assert.equal(r.response.status, 204)
    r = await call('/auth/me', { headers: { Cookie: cookie } })
    assert.equal(r.response.status, 401)
    r = await call('/auth/login', {
      method: 'POST',
      headers,
      body: JSON.stringify({ email, password }),
    })
    assert.equal(r.response.status, 200)
    const loginCookie = r.response.headers.get('set-cookie')!.split(';')[0]
    r = await call('/auth/me', { headers: { Cookie: loginCookie } })
    assert.equal(r.body.data.user.id, user.id)
    const concurrent = await Promise.all([
      register({ name, email: raceEmail, password }),
      register({ name, email: raceEmail, password }),
    ])
    assert.deepEqual(concurrent.map((x) => x.response.status).sort(), [201, 409])
    const racer = await db.user.findUniqueOrThrow({
      where: { email: raceEmail },
      include: { memberships: true, sessions: true },
    })
    assert.equal(racer.memberships.length, 1)
    assert.equal(racer.sessions.length, 1)
    console.log(
      'PASS: registration validation, atomic user/workspace/session creation, normalization, auto-login, isolation, duplicate email, logout/relogin, concurrent registration rollback.',
    )
  } finally {
    const users = await db.user.findMany({
      where: { email: { in: [email, raceEmail] } },
      include: { memberships: { include: { workspace: true } } },
    })
    const ids = users.flatMap((u) =>
      u.memberships
        .filter((m) => m.workspace.name === name + '的工作空间')
        .map((m) => m.workspaceId),
    )
    await db.$transaction(async (tx) => {
      await tx.user.deleteMany({ where: { email: { in: [email, raceEmail] } } })
      await tx.workspace.deleteMany({ where: { id: { in: ids } } })
    })
    await db.$disconnect()
  }
}
main().catch((error: Error) => {
  console.error('Registration checks failed:', error.message)
  process.exitCode = 1
})
