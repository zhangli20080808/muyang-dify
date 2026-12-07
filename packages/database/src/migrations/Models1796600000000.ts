import type { MigrationInterface, QueryRunner } from 'typeorm'
export class Models1796600000000 implements MigrationInterface {
  async up(q: QueryRunner) {
    await q.query(`CREATE TABLE "ModelConnection" (
 id TEXT PRIMARY KEY,"workspaceId" TEXT NOT NULL REFERENCES "Workspace"(id) ON DELETE CASCADE,
 name TEXT NOT NULL,"baseUrl" TEXT NOT NULL,"encryptedKey" TEXT NOT NULL,models JSONB NOT NULL,
 enabled BOOLEAN NOT NULL DEFAULT TRUE,"tokenParameter" TEXT NOT NULL DEFAULT 'max_tokens',
 "disableThinking" BOOLEAN NOT NULL DEFAULT TRUE,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT NOW(),"updatedAt" TIMESTAMP(3) NOT NULL DEFAULT NOW());
 CREATE INDEX "ModelConnection_workspaceId_idx" ON "ModelConnection" ("workspaceId");`)
  }
  async down(q: QueryRunner) {
    await q.query('DROP TABLE "ModelConnection"')
  }
}
