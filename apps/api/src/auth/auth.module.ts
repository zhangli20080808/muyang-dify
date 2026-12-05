import { Module } from '@nestjs/common'
import { InfrastructureModule } from '../infrastructure/infrastructure.module'
import { AuthController } from './auth.controller'
import { AuthService } from './auth.service'
import { SessionService } from './session.service'
import { RateLimitService } from './rate-limit.service'
import { SessionGuard } from './guards/session.guard'
import { OriginGuard } from './guards/origin.guard'
import { AuthRateLimitGuard } from './guards/auth-rate-limit.guard'
@Module({
  imports: [InfrastructureModule],
  controllers: [AuthController],
  providers: [
    AuthService,
    SessionService,
    RateLimitService,
    SessionGuard,
    OriginGuard,
    AuthRateLimitGuard,
  ],
  exports: [SessionGuard, SessionService],
})
export class AuthModule {}
