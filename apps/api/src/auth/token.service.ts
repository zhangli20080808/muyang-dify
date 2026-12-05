import { Inject, Injectable } from '@nestjs/common'
import { JwtService } from '@nestjs/jwt'
import type { Request } from 'express'
import { newToken, tokenHash } from '@zhiliu/security'
import { DATABASE, type Database } from '../infrastructure/infrastructure.module'
import { fail } from '../common/http/api-error'
export const ACCESS_TOKEN_TTL_SECONDS = 28800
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
  async authenticate(req: Request) {
    const token = this.readToken(req)
    if (!token) fail(401, 'UNAUTHENTICATED', '请先登录')
    let payload: AccessPayload
    try {
      payload = await this.jwt.verifyAsync<AccessPayload>(token)
    } catch {
      fail(401, 'UNAUTHENTICATED', '登录令牌无效或已过期')
    }
    if (
      typeof payload.sub !== 'string' ||
      typeof payload.jti !== 'string' ||
      !Number.isInteger(payload.exp) ||
      !Number.isInteger(payload.iat)
    )
      fail(401, 'UNAUTHENTICATED', '登录令牌无效')
    // Keep revocation state so logout invalidates the token immediately.
    // Legacy opaque Cookie sessions cannot pass the JWT verification above.
    const row = await this.db.session.findUnique({
      where: { tokenHash: tokenHash(token) },
      include: { user: true },
    })
    if (!row || row.userId !== payload.sub || row.expiresAt <= new Date())
      fail(401, 'UNAUTHENTICATED', '登录令牌已失效')
    return { row }
  }
}
export type AuthIdentity = Awaited<ReturnType<TokenService['authenticate']>>
