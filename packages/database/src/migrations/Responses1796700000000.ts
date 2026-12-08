import type { MigrationInterface, QueryRunner } from 'typeorm'
export class Responses1796700000000 implements MigrationInterface {
  async up(q: QueryRunner) {
    await q.query(
      `ALTER TABLE "ModelConnection" ADD COLUMN "apiProtocol" TEXT NOT NULL DEFAULT 'chat_completions' CHECK ("apiProtocol" IN ('chat_completions', 'responses'))`,
    )
  }
  async down(q: QueryRunner) {
    await q.query('ALTER TABLE "ModelConnection" DROP COLUMN "apiProtocol"')
  }
}
