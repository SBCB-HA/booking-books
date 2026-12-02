import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddPasswordReset1796217782834 implements MigrationInterface {
  name = 'AddPasswordReset1796217782834';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE "User" ADD COLUMN "tokenVersion" integer NOT NULL DEFAULT 0',
    );
    await queryRunner.query(
      'ALTER TABLE "User" ADD CONSTRAINT "user_token_version_check" CHECK ("tokenVersion" >= 0)',
    );
    await queryRunner.query(
      'CREATE TABLE "PasswordResetToken" (' +
        '"id" text NOT NULL, ' +
        '"userId" text NOT NULL, ' +
        '"tokenHash" varchar(64) NOT NULL, ' +
        '"tokenVersion" integer NOT NULL, ' +
        '"expiresAt" timestamptz NOT NULL, ' +
        '"usedAt" timestamptz, ' +
        '"createdAt" timestamptz NOT NULL DEFAULT now(), ' +
        'CONSTRAINT "PK_password_reset_token" PRIMARY KEY ("id"), ' +
        'CONSTRAINT "UQ_password_reset_token_hash" UNIQUE ("tokenHash"), ' +
        'CONSTRAINT "FK_password_reset_user" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE, ' +
        'CONSTRAINT "password_reset_version_check" CHECK ("tokenVersion" >= 0)' +
      ')',
    );
    await queryRunner.query(
      'CREATE INDEX "password_reset_user_idx" ON "PasswordResetToken" ("userId")',
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE "PasswordResetToken"');
    await queryRunner.query(
      'ALTER TABLE "User" DROP CONSTRAINT "user_token_version_check"',
    );
    await queryRunner.query(
      'ALTER TABLE "User" DROP COLUMN "tokenVersion"',
    );
  }
}
