import { Module } from '@nestjs/common'
import { AuthModule } from '../auth/auth.module'
import { InfrastructureModule } from '../infrastructure/infrastructure.module'
import { AppsModule } from '../apps/apps.module'
import { WorkflowsController } from './workflows.controller'
import { WorkflowsService } from './workflows.service'
@Module({
  imports: [InfrastructureModule, AuthModule, AppsModule],
  controllers: [WorkflowsController],
  providers: [WorkflowsService],
})
export class WorkflowsModule {}
