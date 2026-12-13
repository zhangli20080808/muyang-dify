import type { MigrationInterface, QueryRunner } from 'typeorm'
export class Knowledge1796900000000 implements MigrationInterface {
  async up(q: QueryRunner) {
    await q.query(`CREATE TABLE "KnowledgeBase" (
      id TEXT PRIMARY KEY, "workspaceId" TEXT NOT NULL REFERENCES "Workspace"(id) ON DELETE CASCADE,
      name TEXT NOT NULL, "connectionId" TEXT NOT NULL REFERENCES "ModelConnection"(id) ON DELETE RESTRICT,
      model TEXT NOT NULL, dimensions INTEGER NOT NULL CHECK(dimensions BETWEEN 1 AND 8192),
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT NOW());
      CREATE INDEX ON "KnowledgeBase" ("workspaceId");
      CREATE TABLE "KnowledgeDocument" (
      id TEXT PRIMARY KEY, "knowledgeBaseId" TEXT NOT NULL REFERENCES "KnowledgeBase"(id) ON DELETE CASCADE,
      name TEXT NOT NULL, source TEXT NOT NULL, checksum TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('queued','processing','ready','failed','deleted')),
      "activeGeneration" TEXT, "processingGeneration" TEXT, "leaseExpiresAt" TIMESTAMP(3),
      "errorCode" TEXT, "deletedAt" TIMESTAMP(3), "createdAt" TIMESTAMP(3) NOT NULL DEFAULT NOW());
      CREATE INDEX ON "KnowledgeDocument" (status,"createdAt");
      CREATE TABLE "KnowledgeChunk" (
      id TEXT PRIMARY KEY, "documentId" TEXT NOT NULL REFERENCES "KnowledgeDocument"(id) ON DELETE CASCADE,
      generation TEXT NOT NULL, ordinal INTEGER NOT NULL, content TEXT NOT NULL,
      "startLine" INTEGER NOT NULL, "endLine" INTEGER NOT NULL,
      UNIQUE("documentId",generation,ordinal));`)
  }
  async down(q: QueryRunner) {
    await q.query('DROP TABLE "KnowledgeChunk", "KnowledgeDocument", "KnowledgeBase"')
  }
}
