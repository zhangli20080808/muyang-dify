import { Session } from '@zhiliu/database'
import { Inject, Injectable } from '@nestjs/common'
import { JwtService } from '@nestjs/jwt'
import type { Request } from 'express'
import { newToken, tokenHash } from '@zhiliu/security'
import { DATABASE, type Database } from '../infrastructure/infrastructure.module'
import { fail } from '../common/http/api-error'
// One year is defined as 365 days.
export const ACCESS_TOKEN_TTL_SECONDS = 365 * 24 * 60 * 60
export const JWT_ISSUER = 'zhiliu-api'
export const JWT_AUDIENCE = 'zhiliu-client'
interface AccessPayload {
  sub: string
  jti: string
  exp: number
  iat: number
}
@Injectable()
export class TokenService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    @Inject(JwtService) private readonly jwt: JwtService,
  ) {}
  readToken(req: Request) {
    const match = /^Bearer ([^\s]+)$/i.exec(req.headers.authorization ?? '')
    return match?.[1] ?? ''
  }
  async issue(userId: string) {
    const issuedAt = Math.floor(Date.now() / 1000)
    const expiresAt = issuedAt + ACCESS_TOKEN_TTL_SECONDS
    const accessToken = await this.jwt.signAsync({
      sub: userId,
      jti: newToken(),
      iat: issuedAt,
      exp: expiresAt,
    })
    return { accessToken, expiresAt: new Date(expiresAt * 1000) }
  }
  async validateIdentity(token: string, claims: unknown) {
    if (!claims || typeof claims !== 'object') fail(401, 'UNAUTHENTICATED', '登录令牌无效')
    const payload = claims as Partial<AccessPayload>
    if (
      typeof payload.sub !== 'string' ||
      typeof payload.jti !== 'string' ||
      !Number.isInteger(payload.exp) ||
      !Number.isInteger(payload.iat)
    )
      fail(401, 'UNAUTHENTICATED', '登录令牌无效')
    // Keep revocation state so logout invalidates the token immediately.
    // JwtStrategy verifies the signature before calling this method.
    const row = await this.db.getRepository(Session).findOne({
      where: { tokenHash: tokenHash(token) },
      relations: { user: true },
    })
    if (!row || row.userId !== payload.sub || row.expiresAt <= new Date())
      fail(401, 'UNAUTHENTICATED', '登录令牌已失效')
    return { row }
  }
}
export type AuthIdentity = Awaited<ReturnType<TokenService['validateIdentity']>>
