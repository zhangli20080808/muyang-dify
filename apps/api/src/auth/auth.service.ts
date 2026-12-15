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
  // user 已由登录认证流程校验；previousToken 是请求携带的旧令牌，attemptKey 用于限流。
  async login(user: CurrentUser, previousToken: string, attemptKey: string) {
    // await 等待签发完成；issued 包含 JWT 原文和它对应的过期时间。
    const issued = await this.tokens.issue(user.id)

    // 事务把下面的数据库操作组成一组：全部成功才提交，任一步失败则回滚。
    // tx 是本次事务专用的 EntityManager；事务里的数据库操作都通过它执行。
    await this.db.transaction(async (tx) => {
      const old = previousToken
      // getRepository(Session) 取得会话表的操作入口。
      // 旧令牌可能为空；非空时按摘要删除对应会话，使该旧令牌不能继续通过会话校验。
      if (old) await tx.getRepository(Session).delete({ tokenHash: tokenHash(old) })

      // LessThan(new Date()) 表示过期时间早于当前时刻，只清理当前用户的过期会话。
      await tx.getRepository(Session).delete({ userId: user.id, expiresAt: LessThan(new Date()) })
      await tx.getRepository(Session).save(
        // create 只在内存中构造实体；外层 save 才会把它写入数据库。
        tx.create(Session, {
          // tokenHash 将令牌转换为摘要；数据库保存摘要，不保存 JWT 原文。
          tokenHash: tokenHash(issued.accessToken),
          userId: user.id,
          expiresAt: issued.expiresAt,
        }),
      )
    })
    // 数据库事务成功后，清除本次登录对应的限流计数。
    this.rateLimits.reset(attemptKey)
    return {
      // 客户端使用原始令牌；后续请求通常通过 Authorization: Bearer <令牌> 发送。
      accessToken: issued.accessToken,
      tokenType: 'Bearer' as const, // as const 让 TypeScript 将类型收窄为字面量 'Bearer'。
      expiresIn: ACCESS_TOKEN_TTL_SECONDS, // 有效期，单位是秒。
      user: { id: user.id, email: user.email, name: user.name },
    }
  }

  async register(body: RegisterDto, previousToken: string) {
    if (process.env.DISABLE_REGISTRATION === 'true')
      fail(403, 'REGISTRATION_CLOSED', '此站点已关闭注册')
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
