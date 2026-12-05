import { Inject, Injectable } from '@nestjs/common'
import { hashPassword, newToken, safeEqual, tokenHash, verifyPassword } from '@zhiliu/security'
import { DATABASE, type Database } from '../infrastructure/infrastructure.module'
import { fail } from '../common/http/api-error'
import { SessionService, SESSION_TTL_SECONDS, type AuthSession } from './session.service'
import { RateLimitService } from './rate-limit.service'
import type { LoginDto, RegisterDto } from './dto/auth.schema'
@Injectable()
export class AuthService {
  private readonly dummyHash = hashPassword('invalid-user-placeholder')
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    @Inject(SessionService) private readonly sessions: SessionService,
    @Inject(RateLimitService) private readonly rateLimits: RateLimitService,
  ) {}
  async login(body: LoginDto, previousToken: string, attemptKey: string) {
    const user = await this.db.user.findUnique({ where: { email: body.email.toLowerCase() } })
    const ok = await verifyPassword(body.password, user?.passwordHash ?? (await this.dummyHash))
    if (!user || !ok) fail(401, 'INVALID_CREDENTIALS', '邮箱或密码错误')
    const token = newToken()
    await this.db.$transaction(async (tx) => {
      const old = previousToken
      if (old) await tx.session.deleteMany({ where: { tokenHash: tokenHash(old) } })
      await tx.session.deleteMany({ where: { userId: user.id, expiresAt: { lt: new Date() } } })
      await tx.session.create({
        data: {
          tokenHash: tokenHash(token),
          userId: user.id,
          expiresAt: new Date(Date.now() + SESSION_TTL_SECONDS * 1000),
        },
      })
    })
    this.rateLimits.reset(attemptKey)
    return {
      token,
      user: { id: user.id, email: user.email, name: user.name },
      csrfToken: this.sessions.csrfToken(token),
    }
  }

  async register(body: RegisterDto, previousToken: string) {
    const { name, password } = body
    const email = body.email.toLowerCase()
    const passwordHash = await hashPassword(password)
    const token = newToken()
    let user
    try {
      user = await this.db.$transaction(async (tx) => {
        const created = await tx.user.create({ data: { email, name, passwordHash } })
        await tx.workspace.create({
          data: {
            name: `${name}的工作空间`,
            members: { create: { userId: created.id, role: 'owner' } },
          },
        })
        const previous = previousToken
        if (previous) await tx.session.deleteMany({ where: { tokenHash: tokenHash(previous) } })
        await tx.session.create({
          data: {
            tokenHash: tokenHash(token),
            userId: created.id,
            expiresAt: new Date(Date.now() + SESSION_TTL_SECONDS * 1000),
          },
        })
        return created
      })
    } catch (error) {
      if ((error as { code?: string }).code === 'P2002')
        fail(409, 'EMAIL_ALREADY_REGISTERED', '该邮箱已注册，请直接登录')
      throw error
    }
    return {
      token,
      user: { id: user.id, email: user.email, name: user.name },
      csrfToken: this.sessions.csrfToken(token),
    }
  }

  async logout(auth: AuthSession, csrf: string) {
    if (!safeEqual(csrf, this.sessions.csrfToken(auth.token)))
      fail(403, 'CSRF_REJECTED', '请求校验失败')
    await this.db.session.delete({ where: { id: auth.row.id } })
  }
}
