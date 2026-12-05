import 'reflect-metadata'
import {
  Body,
  Catch,
  Controller,
  Get,
  HttpException,
  HttpStatus,
  Module,
  Param,
  Post,
  Req,
  Res,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import type { Request, Response } from 'express'
import express from 'express'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { db } from '@zhiliu/database'
import { config } from '@zhiliu/config'
import {
  csrfToken,
  hashPassword,
  newToken,
  safeEqual,
  tokenHash,
  verifyPassword,
} from '@zhiliu/security'
const env = config(),
  cookieName = 'zhiliu_session'
const attempts = new Map<string, { count: number; until: number }>()
const dummyHash = hashPassword('invalid-user-placeholder')
function fail(status: number, code: string, message: string): never {
  throw new HttpException({ code, message }, status)
}
function envelope(req: Request, data: unknown) {
  return { data, requestId: (req as Request & { requestId: string }).requestId }
}
function readToken(req: Request) {
  const cookie = req.headers.cookie
    ?.split(';')
    .map((x) => x.trim())
    .find((x) => x.startsWith(cookieName + '='))
  return cookie?.slice(cookieName.length + 1) ?? ''
}
async function session(req: Request) {
  const token = readToken(req)
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) fail(401, 'UNAUTHENTICATED', '请先登录')
  const row = await db.session.findUnique({
    where: { tokenHash: tokenHash(token) },
    include: { user: true },
  })
  if (!row || row.expiresAt <= new Date()) fail(401, 'UNAUTHENTICATED', '会话已失效')
  return { row, token }
}
function checkOrigin(req: Request) {
  if (req.headers.origin !== env.APP_ORIGIN) fail(403, 'ORIGIN_REJECTED', '请求来源不受信任')
}
function setCookie(res: Response, token: string, clear = false) {
  const secure = process.env.NODE_ENV === 'production'
  res.setHeader(
    'Set-Cookie',
    `${cookieName}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${clear ? 0 : 28800}${secure ? '; Secure' : ''}`,
  )
}
function rateLimit(req: Request, action: string, maximum: number) {
  const key = `${action}:${req.ip ?? 'unknown'}`
  const now = Date.now()
  const previous = attempts.get(key)
  const record = previous && previous.until > now ? previous : { count: 0, until: now + 60000 }
  if (record.count >= maximum) fail(429, 'RATE_LIMITED', '尝试次数过多，请稍后重试')
  attempts.set(key, { count: record.count + 1, until: record.until })
  return key
}
@Catch()
class Errors implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp(),
      req = ctx.getRequest<Request>(),
      res = ctx.getResponse<Response>()
    const parseStatus = (error as { status?: number })?.status
    const status =
      error instanceof HttpException
        ? error.getStatus()
        : [400, 413].includes(parseStatus ?? 0)
          ? parseStatus!
          : 500
    const detail = error instanceof HttpException ? error.getResponse() : null
    const body =
      typeof detail === 'object' && detail ? (detail as { code?: string; message?: string }) : {}
    res.status(status).json({
      error: {
        code:
          body.code ??
          (status === 404
            ? 'NOT_FOUND'
            : status === 400
              ? 'INVALID_JSON'
              : status === 413
                ? 'PAYLOAD_TOO_LARGE'
                : 'INTERNAL_ERROR'),
        message: body.code
          ? body.message
          : status === 404
            ? '资源不存在'
            : status === 400
              ? '请求 JSON 格式无效'
              : status === 413
                ? '请求内容过大'
                : '服务暂时不可用',
      },
      requestId: (req as Request & { requestId: string }).requestId,
    })
    if (status === 500)
      console.error('Request failed', {
        requestId: (req as Request & { requestId: string }).requestId,
      })
  }
}
@Controller('api/v1')
class FoundationController {
  @Get('health/live') live(@Req() req: Request) {
    return envelope(req, { status: 'alive' })
  }
  @Get('health/ready') async ready(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const results = await Promise.allSettled([
      db.$queryRaw`SELECT 1`,
      fetch(`${env.QDRANT_URL}/collections`, {
        headers: { 'api-key': env.QDRANT_API_KEY },
        signal: AbortSignal.timeout(3000),
      }).then((r) => {
        if (!r.ok) throw new Error('Qdrant unavailable')
      }),
      db.workerHeartbeat
        .count({ where: { updatedAt: { gte: new Date(Date.now() - 20000) } } })
        .then((n) => {
          if (!n) throw new Error('Worker unavailable')
        }),
    ])
    const services = {
      postgres: results[0].status === 'fulfilled',
      qdrant: results[1].status === 'fulfilled',
      worker: results[2].status === 'fulfilled',
    }
    const ready = Object.values(services).every(Boolean)
    res.status(ready ? 200 : 503)
    return envelope(req, { status: ready ? 'ready' : 'degraded', services })
  }
  @Post('auth/login') async login(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Body() body: unknown,
  ) {
    checkOrigin(req)
    const attemptKey = rateLimit(req, 'login', 10)
    const parsed = z
      .object({ email: z.string().trim().email().max(254), password: z.string().min(1).max(256) })
      .strict()
      .safeParse(body)
    if (!parsed.success) fail(400, 'INVALID_INPUT', '请填写有效邮箱和密码')
    const user = await db.user.findUnique({ where: { email: parsed.data.email.toLowerCase() } })
    const ok = await verifyPassword(parsed.data.password, user?.passwordHash ?? (await dummyHash))
    if (!user || !ok) fail(401, 'INVALID_CREDENTIALS', '邮箱或密码错误')
    const token = newToken()
    await db.$transaction(async (tx) => {
      const old = readToken(req)
      if (old) await tx.session.deleteMany({ where: { tokenHash: tokenHash(old) } })
      await tx.session.deleteMany({ where: { userId: user.id, expiresAt: { lt: new Date() } } })
      await tx.session.create({
        data: {
          tokenHash: tokenHash(token),
          userId: user.id,
          expiresAt: new Date(Date.now() + 28800000),
        },
      })
    })
    attempts.delete(attemptKey)
    setCookie(res, token)
    res.status(HttpStatus.OK)
    return envelope(req, {
      user: { id: user.id, email: user.email, name: user.name },
      csrfToken: csrfToken(token, env.SESSION_SECRET),
    })
  }
  @Post('auth/register') async register(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Body() body: unknown,
  ) {
    checkOrigin(req)
    rateLimit(req, 'register', 10)
    const parsed = z
      .object({
        name: z.string().trim().min(2).max(40),
        email: z.string().trim().email().max(254),
        password: z.string().min(12).max(128),
      })
      .strict()
      .safeParse(body)
    if (!parsed.success)
      fail(400, 'INVALID_INPUT', '昵称需 2–40 字，邮箱需有效，密码需 12–128 个字符')
    const { name, password } = parsed.data
    const email = parsed.data.email.toLowerCase()
    const passwordHash = await hashPassword(password)
    const token = newToken()
    let user
    try {
      user = await db.$transaction(async (tx) => {
        const created = await tx.user.create({ data: { email, name, passwordHash } })
        await tx.workspace.create({
          data: {
            name: `${name}的工作空间`,
            members: { create: { userId: created.id, role: 'owner' } },
          },
        })
        const previous = readToken(req)
        if (previous) await tx.session.deleteMany({ where: { tokenHash: tokenHash(previous) } })
        await tx.session.create({
          data: {
            tokenHash: tokenHash(token),
            userId: created.id,
            expiresAt: new Date(Date.now() + 28800000),
          },
        })
        return created
      })
    } catch (error) {
      if ((error as { code?: string }).code === 'P2002')
        fail(409, 'EMAIL_ALREADY_REGISTERED', '该邮箱已注册，请直接登录')
      throw error
    }
    setCookie(res, token)
    res.status(201)
    return envelope(req, {
      user: { id: user.id, email: user.email, name: user.name },
      csrfToken: csrfToken(token, env.SESSION_SECRET),
    })
  }
  @Get('auth/me') async me(@Req() req: Request) {
    const { row, token } = await session(req)
    return envelope(req, {
      user: { id: row.user.id, email: row.user.email, name: row.user.name },
      csrfToken: csrfToken(token, env.SESSION_SECRET),
    })
  }
  @Post('auth/logout') async logout(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    checkOrigin(req)
    const { row, token } = await session(req)
    if (!safeEqual(String(req.headers['x-csrf-token'] ?? ''), csrfToken(token, env.SESSION_SECRET)))
      fail(403, 'CSRF_REJECTED', '请求校验失败')
    await db.session.delete({ where: { id: row.id } })
    setCookie(res, '', true)
    res.status(204)
  }
  @Get('workspaces') async workspaces(@Req() req: Request) {
    const { row } = await session(req)
    const rows = await db.workspaceMember.findMany({
      where: { userId: row.userId },
      include: { workspace: true },
      orderBy: { workspaceId: 'asc' },
    })
    return envelope(
      req,
      rows.map((m) => ({ id: m.workspaceId, name: m.workspace.name, role: m.role })),
    )
  }
  @Get('workspaces/:id') async workspace(@Req() req: Request, @Param('id') id: string) {
    const { row } = await session(req)
    const member = await db.workspaceMember.findUnique({
      where: { workspaceId_userId: { workspaceId: id, userId: row.userId } },
      include: { workspace: true },
    })
    if (!member) fail(404, 'NOT_FOUND', '空间不存在')
    return envelope(req, { id: member.workspaceId, name: member.workspace.name, role: member.role })
  }
}
@Module({ controllers: [FoundationController] })
class AppModule {}
async function main() {
  const app = await NestFactory.create(AppModule, { logger: ['error', 'warn'], bodyParser: false })
  app.use((req: Request, res: Response, next: () => void) => {
    ;(req as Request & { requestId: string }).requestId = randomUUID()
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    next()
  })
  app.use(express.json({ limit: '16kb' }))
  app.useGlobalFilters(new Errors())
  app.enableShutdownHooks()
  await app.listen(env.API_PORT, '127.0.0.1')
  console.log(`API listening on 127.0.0.1:${env.API_PORT}`)
}
setInterval(() => {
  for (const [key, record] of attempts) if (record.until < Date.now()) attempts.delete(key)
}, 60000).unref()
void main().catch(() => {
  console.error('API startup failed')
  process.exit(1)
})
