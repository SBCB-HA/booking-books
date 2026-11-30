import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateBooking1795932395165 implements MigrationInterface {
    name = 'CreateBooking1795932395165'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            'CREATE EXTENSION IF NOT EXISTS btree_gist',
        );
        await queryRunner.query(`CREATE TYPE "public"."BookingStatus" AS ENUM('PENDING', 'CONFIRMED', 'REJECTED', 'CANCELLED')`);
        await queryRunner.query(`CREATE TABLE "Booking" ("id" text NOT NULL, "userId" text NOT NULL, "roomId" text NOT NULL, "startAt" TIMESTAMP(3) WITH TIME ZONE NOT NULL, "endAt" TIMESTAMP(3) WITH TIME ZONE NOT NULL, "guests" integer NOT NULL, "contactName" text NOT NULL, "contactPhone" text NOT NULL, "note" text, "status" "public"."BookingStatus" NOT NULL DEFAULT 'PENDING', "totalAmount" integer NOT NULL, "cancellationFee" integer NOT NULL DEFAULT '0', "cancelledAt" TIMESTAMP(3) WITH TIME ZONE, "statusReason" text, "createdAt" TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "booking_cancelled_at_check" CHECK ("status" <> 'CANCELLED' OR "cancelledAt" IS NOT NULL), CONSTRAINT "booking_amount_check" CHECK ("totalAmount" >= 0
   AND "cancellationFee" >= 0
   AND "cancellationFee" <= "totalAmount"), CONSTRAINT "booking_guests_check" CHECK ("guests" >= 1), CONSTRAINT "booking_time_check" CHECK (isfinite("startAt")
   AND isfinite("endAt")
   AND "endAt" > "startAt"
   AND mod(extract(epoch FROM "startAt"), 900) = 0
   AND mod(extract(epoch FROM "endAt"), 900) = 0
   AND "endAt" - "startAt" >= interval '30 minutes'
   AND "endAt" - "startAt" <= interval '12 hours'), CONSTRAINT "booking_no_overlap" EXCLUDE USING gist (
    "roomId" WITH =,
    tstzrange("startAt", "endAt", '[)') WITH &&
  ) WHERE ("status" IN ('PENDING', 'CONFIRMED')), CONSTRAINT "PK_d448e3d9fb1fb94ebd66eac73a2" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "booking_user_created_idx" ON "Booking"  ("userId", "createdAt") `);
        await queryRunner.query(`ALTER TABLE "Booking" ADD CONSTRAINT "FK_bcee64f8c660e9fe63e2af23f22" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "Booking" ADD CONSTRAINT "FK_aa2b2e443cccef0d8ca3b6d17ab" FOREIGN KEY ("roomId") REFERENCES "Room"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "Booking" DROP CONSTRAINT "FK_aa2b2e443cccef0d8ca3b6d17ab"`);
        await queryRunner.query(`ALTER TABLE "Booking" DROP CONSTRAINT "FK_bcee64f8c660e9fe63e2af23f22"`);
        await queryRunner.query(`DROP INDEX "public"."booking_user_created_idx"`);
        await queryRunner.query(`DROP TABLE "Booking"`);
        await queryRunner.query(`DROP TYPE "public"."BookingStatus"`);
    }

}
