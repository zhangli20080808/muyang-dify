import { Module } from '@nestjs/common'
import { AuthModule } from '../auth/auth.module'
import { AppsModule } from '../apps/apps.module'
import { InfrastructureModule } from '../infrastructure/infrastructure.module'
import { KnowledgeController } from './knowledge.controller'
import { KnowledgeService } from './knowledge.service'
@Module({
  imports: [AuthModule, AppsModule, InfrastructureModule],
  controllers: [KnowledgeController],
  providers: [KnowledgeService],
})
export class KnowledgeModule {}
