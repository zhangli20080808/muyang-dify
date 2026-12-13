import type { MigrationInterface, QueryRunner } from 'typeorm'
export class LocalEmbedding1797000000000 implements MigrationInterface {
  async up(q: QueryRunner) {
    await q.query(`ALTER TABLE "KnowledgeBase" ADD COLUMN provider TEXT NOT NULL DEFAULT 'openai' CHECK (provider IN ('openai','ollama'));
      ALTER TABLE "KnowledgeBase" ALTER COLUMN "connectionId" DROP NOT NULL;
      ALTER TABLE "KnowledgeBase" ADD CONSTRAINT "KnowledgeBase_provider_connection_check" CHECK ((provider='openai' AND "connectionId" IS NOT NULL) OR (provider='ollama' AND "connectionId" IS NULL));`)
  }
  async down(q: QueryRunner) {
    await q.query(
      `ALTER TABLE "KnowledgeBase" DROP CONSTRAINT "KnowledgeBase_provider_connection_check"; ALTER TABLE "KnowledgeBase" ALTER COLUMN "connectionId" SET NOT NULL; ALTER TABLE "KnowledgeBase" DROP COLUMN provider;`,
    )
  }
}
