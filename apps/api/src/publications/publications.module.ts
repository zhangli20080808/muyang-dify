import { Module } from '@nestjs/common'
import { InfrastructureModule } from '../infrastructure/infrastructure.module'
import { AppsModule } from '../apps/apps.module'
import { AuthModule } from '../auth/auth.module'
import { RunsModule } from '../runs/runs.module'
import { PublicationsController } from './publications.controller'
import { InvocationsController } from './invocations.controller'
import { PublicationsService } from './publications.service'
import { AppKeyGuard } from './app-key.guard'
@Module({
  imports: [InfrastructureModule, AppsModule, AuthModule, RunsModule],
  controllers: [PublicationsController, InvocationsController],
  providers: [PublicationsService, AppKeyGuard],
})
export class PublicationsModule {}
