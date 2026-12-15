import type { MigrationInterface, QueryRunner } from 'typeorm'
export class Study1797300000000 implements MigrationInterface {
  async up(q: QueryRunner) {
    await q.query(
      `CREATE TABLE "LearningProgress" ("userId" text NOT NULL REFERENCES "User"(id) ON DELETE CASCADE, chapter text NOT NULL, status text NOT NULL CHECK(status IN ('new','learning','mastered','review')), "updatedAt" timestamp(3) NOT NULL DEFAULT now(), PRIMARY KEY ("userId",chapter))`,
    )
    await q.query('ALTER TABLE "WorkflowRun" ADD COLUMN "conversationId" text')
    await q.query(
      'CREATE INDEX "WorkflowRun_conversation_idx" ON "WorkflowRun" ("conversationId","createdAt")',
    )
  }
  async down(q: QueryRunner) {
    await q.query('ALTER TABLE "WorkflowRun" DROP COLUMN "conversationId"')
    await q.query('DROP TABLE "LearningProgress"')
  }
}
