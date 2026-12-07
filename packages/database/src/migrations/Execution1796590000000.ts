import type { MigrationInterface, QueryRunner } from 'typeorm'
export class Execution1796590000000 implements MigrationInterface {
  async up(r: QueryRunner) {
    await r.query(`
 CREATE TABLE "WorkflowRun" (
 id TEXT PRIMARY KEY,"workspaceId" TEXT NOT NULL REFERENCES "Workspace"(id) ON DELETE CASCADE,
 "appId" TEXT NOT NULL REFERENCES "App"(id) ON DELETE CASCADE,"createdById" TEXT NOT NULL REFERENCES "User"(id),
 revision INTEGER NOT NULL,definition JSONB NOT NULL,inputs JSONB NOT NULL,output JSONB,
 status TEXT NOT NULL DEFAULT 'queued',"errorCode" TEXT,"cancelRequested" BOOLEAN NOT NULL DEFAULT FALSE,
 "lastSequence" INTEGER NOT NULL DEFAULT 0,"workerId" TEXT,"leaseExpiresAt" TIMESTAMP(3),"startedAt" TIMESTAMP(3),"finishedAt" TIMESTAMP(3),"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP);
 CREATE INDEX "WorkflowRun_app_created_idx" ON "WorkflowRun" ("appId","createdAt");
 CREATE INDEX "WorkflowRun_queue_idx" ON "WorkflowRun" (status,"createdAt");
 CREATE TABLE "WorkflowNodeRun" (
 "runId" TEXT NOT NULL REFERENCES "WorkflowRun"(id) ON DELETE CASCADE,"nodeId" TEXT NOT NULL,status TEXT NOT NULL,output JSONB,usage JSONB,"errorCode" TEXT,"startedAt" TIMESTAMP(3),"finishedAt" TIMESTAMP(3),PRIMARY KEY("runId","nodeId"));
 CREATE TABLE "WorkflowRunEvent" (
 "runId" TEXT NOT NULL REFERENCES "WorkflowRun"(id) ON DELETE CASCADE,sequence INTEGER NOT NULL,payload JSONB NOT NULL,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY("runId",sequence));
 `)
  }
  async down() {
    throw new Error('Run history requires an explicit backup and rollback procedure.')
  }
}
