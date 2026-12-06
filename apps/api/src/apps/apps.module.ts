import { Module } from '@nestjs/common'
import { AuthModule } from '../auth/auth.module'
import { InfrastructureModule } from '../infrastructure/infrastructure.module'
import { WorkspacesModule } from '../workspaces/workspaces.module'
import { AppsService } from './apps.service'
import { AppsController } from './apps.controller'
@Module({
  imports: [InfrastructureModule, AuthModule, WorkspacesModule],
  providers: [AppsService],
  controllers: [AppsController],
  exports: [AppsService],
})
export class AppsModule {}
