import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Exclusion,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';
import { User } from '../../users/entities/user.entity.js';
import { Room } from '../../rooms/entities/room.entity/room.entity.js';

export enum BookingStatus {
  PENDING = 'PENDING',
  CONFIRMED = 'CONFIRMED',
  REJECTED = 'REJECTED',
  CANCELLED = 'CANCELLED',
}

@Entity('Booking')
@Index('booking_user_created_idx', ['userId', 'createdAt'])
@Check(
  'booking_time_check',
  `isfinite("startAt")
   AND isfinite("endAt")
   AND "endAt" > "startAt"
   AND mod(extract(epoch FROM "startAt"), 900) = 0
   AND mod(extract(epoch FROM "endAt"), 900) = 0
   AND "endAt" - "startAt" >= interval '30 minutes'
   AND "endAt" - "startAt" <= interval '12 hours'`,
)
@Check('booking_guests_check', '"guests" >= 1')
@Check(
  'booking_amount_check',
  `"totalAmount" >= 0
   AND "cancellationFee" >= 0
   AND "cancellationFee" <= "totalAmount"`,
)
@Check(
  'booking_cancelled_at_check',
  `"status" <> 'CANCELLED' OR "cancelledAt" IS NOT NULL`,
)
@Exclusion(
  'booking_no_overlap',
  `USING gist (
    "roomId" WITH =,
    tstzrange("startAt", "endAt", '[)') WITH &&
  ) WHERE ("status" IN ('PENDING', 'CONFIRMED'))`,
)
export class Booking {
  @PrimaryColumn({ type: 'text' })
  id!: string;

  @Column({ type: 'text' })
  userId!: string;

  @ManyToOne(() => User, {
    nullable: false,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'userId' })
  user!: User;

  @Column({ type: 'text' })
  roomId!: string;

  @ManyToOne(() => Room, {
    nullable: false,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'roomId' })
  room!: Room;

  @Column({ type: 'timestamptz', precision: 3 })
  startAt!: Date;

  @Column({ type: 'timestamptz', precision: 3 })
  endAt!: Date;

  @Column({ type: 'integer' })
  guests!: number;

  @Column({ type: 'text' })
  contactName!: string;

  @Column({ type: 'text' })
  contactPhone!: string;

  @Column({ type: 'text', nullable: true })
  note!: string | null;

  @Column({
    type: 'enum',
    enum: BookingStatus,
    enumName: 'BookingStatus',
    default: BookingStatus.PENDING,
  })
  status!: BookingStatus;

  @Column({ type: 'integer' })
  totalAmount!: number;

  @Column({ type: 'integer', default: 0 })
  cancellationFee!: number;

  @Column({ type: 'timestamptz', precision: 3, nullable: true })
  cancelledAt!: Date | null;

  @Column({ type: 'text', nullable: true })
  statusReason!: string | null;

  @CreateDateColumn({ type: 'timestamptz', precision: 3 })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz', precision: 3 })
  updatedAt!: Date;
}