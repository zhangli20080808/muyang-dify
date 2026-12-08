import type { MigrationInterface, QueryRunner } from 'typeorm'
export class Publications1796800000000 implements MigrationInterface {
  async up(q: QueryRunner) {
    await q.query(`CREATE TABLE "WorkflowRelease" (
 id TEXT PRIMARY KEY,"workspaceId" TEXT NOT NULL REFERENCES "Workspace"(id) ON DELETE CASCADE,
 "appId" TEXT NOT NULL REFERENCES "App"(id) ON DELETE CASCADE,version INTEGER NOT NULL CHECK(version>0),
 "sourceRevision" INTEGER NOT NULL,"schemaVersion" INTEGER NOT NULL,definition JSONB NOT NULL,
 "createdById" TEXT NOT NULL REFERENCES "User"(id),"createdAt" TIMESTAMP(3) NOT NULL DEFAULT NOW());
 CREATE UNIQUE INDEX "WorkflowRelease_app_version_key" ON "WorkflowRelease" ("appId",version);
 ALTER TABLE "App" ADD COLUMN "publishedReleaseId" TEXT REFERENCES "WorkflowRelease"(id);
 CREATE FUNCTION immutable_workflow_release() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'Workflow releases are immutable'; END; $$;
 CREATE TRIGGER "WorkflowRelease_immutable" BEFORE UPDATE ON "WorkflowRelease" FOR EACH ROW EXECUTE FUNCTION immutable_workflow_release();
 CREATE TABLE "AppApiKey" (
 id TEXT PRIMARY KEY,"workspaceId" TEXT NOT NULL REFERENCES "Workspace"(id) ON DELETE CASCADE,
 "appId" TEXT NOT NULL REFERENCES "App"(id) ON DELETE CASCADE,"releaseId" TEXT NOT NULL REFERENCES "WorkflowRelease"(id),
 name TEXT NOT NULL,"tokenHash" TEXT NOT NULL,prefix TEXT NOT NULL,"createdById" TEXT NOT NULL REFERENCES "User"(id),
 "rateLimitPerMinute" INTEGER NOT NULL CHECK("rateLimitPerMinute" BETWEEN 1 AND 60),"windowStart" TIMESTAMP(3),
 "windowCount" INTEGER NOT NULL DEFAULT 0,"lastUsedAt" TIMESTAMP(3),"expiresAt" TIMESTAMP(3) NOT NULL,"revokedAt" TIMESTAMP(3),
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT NOW());
 CREATE UNIQUE INDEX "AppApiKey_tokenHash_key" ON "AppApiKey" ("tokenHash");
 CREATE INDEX "AppApiKey_app_idx" ON "AppApiKey" ("appId");
 ALTER TABLE "WorkflowRun" ADD COLUMN "releaseId" TEXT REFERENCES "WorkflowRelease"(id),
 ADD COLUMN "apiKeyId" TEXT REFERENCES "AppApiKey"(id), ADD COLUMN source TEXT NOT NULL DEFAULT 'draft' CHECK(source IN ('draft','published','api'));
 CREATE INDEX "WorkflowRun_published_user_idx" ON "WorkflowRun" ("appId","createdById",source,"createdAt");`)
  }
  async down() {
    throw new Error('Published history requires an explicit backup and rollback procedure.')
  }
}
