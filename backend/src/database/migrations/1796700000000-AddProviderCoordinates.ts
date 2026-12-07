import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddProviderCoordinates1796700000000 implements MigrationInterface {
  name = 'AddProviderCoordinates1796700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "Providers" ADD COLUMN "latitude" double precision`);
    await queryRunner.query(`ALTER TABLE "Providers" ADD COLUMN "longitude" double precision`);
    await queryRunner.query(`ALTER TABLE "Providers" ADD CONSTRAINT "provider_coordinates_check" CHECK (
      ("latitude" IS NULL AND "longitude" IS NULL) OR
      ("latitude" BETWEEN -90 AND 90 AND "longitude" BETWEEN -180 AND 180)
    )`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "Providers" DROP CONSTRAINT "provider_coordinates_check"`);
    await queryRunner.query(`ALTER TABLE "Providers" DROP COLUMN "longitude"`);
    await queryRunner.query(`ALTER TABLE "Providers" DROP COLUMN "latitude"`);
  }
}
