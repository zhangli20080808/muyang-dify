import { User, Session, Workspace, WorkspaceMember, LessThan } from '@zhiliu/database'
import { Inject, Injectable } from '@nestjs/common'
import { hashPassword, tokenHash, verifyPassword } from '@zhiliu/security'
import { DATABASE, type Database } from '../infrastructure/infrastructure.module'
import { fail } from '../common/http/api-error'
import { TokenService, ACCESS_TOKEN_TTL_SECONDS, type AuthIdentity } from './token.service'
import { RateLimitService } from './rate-limit.service'
import type { CurrentUser } from '@zhiliu/contracts'
import type { LoginDto, RegisterDto } from './dto/auth.schema'
@Injectable()
export class AuthService {
  private readonly dummyHash = hashPassword('invalid-user-placeholder')
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    @Inject(TokenService) private readonly tokens: TokenService,
    @Inject(RateLimitService) private readonly rateLimits: RateLimitService,
  ) {}
  async validateUser(body: LoginDto): Promise<CurrentUser> {
    const user = await this.db
      .getRepository(User)
      .findOne({ where: { email: body.email.toLowerCase() } })
    const ok = await verifyPassword(body.password, user?.passwordHash ?? (await this.dummyHash))
    if (!user || !ok) fail(401, 'INVALID_CREDENTIALS', '邮箱或密码错误')
    return { id: user.id, email: user.email, name: user.name }
  }
  async login(user: CurrentUser, previousToken: string, attemptKey: string) {
    const issued = await this.tokens.issue(user.id)
    await this.db.transaction(async (tx) => {
      const old = previousToken
      if (old) await tx.getRepository(Session).delete({ tokenHash: tokenHash(old) })
      await tx.getRepository(Session).delete({ userId: user.id, expiresAt: LessThan(new Date()) })
      await tx.getRepository(Session).save(
        tx.create(Session, {
          tokenHash: tokenHash(issued.accessToken),
          userId: user.id,
          expiresAt: issued.expiresAt,
        }),
      )
    })
    this.rateLimits.reset(attemptKey)
    return {
      accessToken: issued.accessToken,
      tokenType: 'Bearer' as const,
      expiresIn: ACCESS_TOKEN_TTL_SECONDS,
      user: { id: user.id, email: user.email, name: user.name },
    }
  }

  async register(body: RegisterDto, previousToken: string) {
    const { name, password } = body
    const email = body.email.toLowerCase()
    const passwordHash = await hashPassword(password)
    let user
    try {
      user = await this.db.transaction(async (tx) => {
        const created = await tx.save(User, tx.create(User, { email, name, passwordHash }))
        const issued = await this.tokens.issue(created.id)
        const space = await tx.save(Workspace, tx.create(Workspace, { name: `${name}的工作空间` }))
        await tx.save(
          WorkspaceMember,
          tx.create(WorkspaceMember, { workspaceId: space.id, userId: created.id, role: 'owner' }),
        )
        const previous = previousToken
        if (previous) await tx.getRepository(Session).delete({ tokenHash: tokenHash(previous) })
        await tx.getRepository(Session).save(
          tx.create(Session, {
            tokenHash: tokenHash(issued.accessToken),
            userId: created.id,
            expiresAt: issued.expiresAt,
          }),
        )
        return { ...created, issued }
      })
    } catch (error) {
      if ((error as { driverError?: { code?: string } }).driverError?.code === '23505')
        fail(409, 'EMAIL_ALREADY_REGISTERED', '该邮箱已注册，请直接登录')
      throw error
    }
    return {
      accessToken: user.issued.accessToken,
      tokenType: 'Bearer' as const,
      expiresIn: ACCESS_TOKEN_TTL_SECONDS,
      user: { id: user.id, email: user.email, name: user.name },
    }
  }

  async logout(auth: AuthIdentity) {
    await this.db.getRepository(Session).delete({ id: auth.row.id })
  }
}
