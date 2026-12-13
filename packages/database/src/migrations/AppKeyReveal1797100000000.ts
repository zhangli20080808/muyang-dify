import type { MigrationInterface, QueryRunner } from 'typeorm'
export class AppKeyReveal1797100000000 implements MigrationInterface {
  async up(q: QueryRunner) {
    await q.query('ALTER TABLE "AppApiKey" ADD COLUMN "encryptedToken" TEXT')
  }
  async down(q: QueryRunner) {
    await q.query('ALTER TABLE "AppApiKey" DROP COLUMN "encryptedToken"')
  }
}
