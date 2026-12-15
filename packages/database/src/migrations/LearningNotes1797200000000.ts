import type { MigrationInterface, QueryRunner } from 'typeorm'
export class LearningNotes1797200000000 implements MigrationInterface {
  async up(q: QueryRunner) {
    await q.query(
      `CREATE TABLE "LearningNote" ("id" text CONSTRAINT "LearningNote_pkey" PRIMARY KEY, "userId" text NOT NULL, "chapter" text NOT NULL, "title" text NOT NULL, "content" text NOT NULL, "createdAt" timestamp(3) NOT NULL DEFAULT now(), "updatedAt" timestamp(3) NOT NULL DEFAULT now(), CONSTRAINT "LearningNote_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE)`,
    )
    await q.query(
      'CREATE INDEX "LearningNote_userId_chapter_idx" ON "LearningNote" ("userId", "chapter")',
    )
  }
  async down(q: QueryRunner) {
    await q.query('DROP TABLE "LearningNote"')
  }
}
