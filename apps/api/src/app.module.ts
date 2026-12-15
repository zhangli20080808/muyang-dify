import { LearningNotesModule } from './learning-notes/learning-notes.module'
import { KnowledgeModule } from './knowledge/knowledge.module'
import { PublicationsModule } from './publications/publications.module'
import { ModelsModule } from './models/models.module'
import { RunsModule } from './runs/runs.module'
import { AppsModule } from './apps/apps.module'
import { WorkflowsModule } from './workflows/workflows.module'
import { Module } from '@nestjs/common'
import { APP_FILTER } from '@nestjs/core'
import { InfrastructureModule } from './infrastructure/infrastructure.module'
import { AuthModule } from './auth/auth.module'
import { HealthModule } from './health/health.module'
import { WorkspacesModule } from './workspaces/workspaces.module'
import { ApiExceptionFilter } from './common/filters/api-exception.filter'
@Module({
  imports: [
    InfrastructureModule,
    LearningNotesModule,
    KnowledgeModule,
    AuthModule,
    HealthModule,
    WorkspacesModule,
    AppsModule,
    WorkflowsModule,
    RunsModule,
    ModelsModule,
    PublicationsModule,
  ],
  providers: [{ provide: APP_FILTER, useClass: ApiExceptionFilter }],
})
export class AppModule {}
