import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'node:crypto';
import {
  EntityManager,
  QueryFailedError,
  Repository,
} from 'typeorm';
import { Provider } from '../providers/entities/providers.entity.js';
import { Room } from '../rooms/entities/room.entity/room.entity.js';
import { RoomBlock } from '../room-blocks/entities/room-block.entity/room-block.entity.js';
import { Role } from '../users/entities/user.entity.js';
import { CreateBookingDTO } from './dto/create-booking.dto.js';
import {
  Booking,
  BookingStatus,
} from './entities/booking.entity.js';
import { QueryBookingDTO } from './dto/query-booking.dto.js';
import { calculateBookingAmount } from './booking-pricing.js';
type Actor = {
  sub: string;
  role: Role;
};

const MINUTE_MS = 60_000;
const GRID_MS = 15 * MINUTE_MS;
const FREE_CANCEL_MS = 24 * 60 * MINUTE_MS;

@Injectable()
export class BookingsService {
  constructor(
    @InjectRepository(Booking)
    private readonly bookings: Repository<Booking>,
  ) { }

  async createBooking(dto: CreateBookingDTO, actor: Actor) {
    if (actor.role !== Role.CUSTOMER) {
      throw new ForbiddenException('Chỉ CUSTOMER được tạo booking');
    }

    const startAt = new Date(dto.startAt);

    if (
      !Number.isFinite(startAt.getTime()) ||
      startAt.getTime() % GRID_MS !== 0
    ) {
      throw new BadRequestException(
        'Giờ bắt đầu phải hợp lệ và đúng bước 15 phút',
      );
    }

    if (
      !Number.isInteger(dto.durationMinutes) ||
      dto.durationMinutes < 30 ||
      dto.durationMinutes > 720 ||
      dto.durationMinutes % 15 !== 0
    ) {
      throw new BadRequestException(
        'Thời lượng phải từ 30 đến 720 phút và là bội số của 15',
      );
    }

    const endAt = new Date(
      startAt.getTime() + dto.durationMinutes * MINUTE_MS,
    );

    try {
      const booking = await this.inTransaction(async (manager) => {
        // Cùng dòng Room mà RoomBlock khóa khi tạo/xóa block.
        const room = await manager.getRepository(Room).findOne({
          where: { id: dto.roomId },
          lock: { mode: 'pessimistic_read' },
        });

        if (!room) {
          throw new NotFoundException('Không tìm thấy phòng');
        }

        if (!room.isActive) {
          throw new ConflictException('ROOM_INACTIVE');
        }

        const provider = await manager.getRepository(Provider).findOne({
          where: { id: room.providerId },
          lock: { mode: 'pessimistic_read' },
        });

        if (!provider || !provider.isActive) {
          throw new ConflictException('PROVIDER_INACTIVE');
        }

        if (
          !Number.isInteger(dto.guests) ||
          dto.guests < 1 ||
          dto.guests > room.capacity
        ) {
          throw new BadRequestException(
            'Số khách vượt giới hạn sức chứa của phòng',
          );
        }

        const now = await this.databaseNow(manager);

        if (startAt.getTime() <= now.getTime()) {
          throw new BadRequestException(
            'Giờ bắt đầu phải nằm trong tương lai',
          );
        }

        // So sánh lịch mở cửa theo múi giờ Việt Nam,
        // không phụ thuộc múi giờ máy chạy NestJS.
        const [opening] = await manager.query(
          `
          SELECT (
            ($1::timestamptz AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
              = ($2::timestamptz AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
            AND
            ($1::timestamptz AT TIME ZONE 'Asia/Ho_Chi_Minh')::time
              >= $3::time
            AND
            ($2::timestamptz AT TIME ZONE 'Asia/Ho_Chi_Minh')::time
              <= $4::time
          ) AS "allowed"
          `,
          [startAt, endAt, room.openTime, room.closeTime],
        );

        if (!opening.allowed) {
          throw new ConflictException('OUTSIDE_OPENING_HOURS');
        }

        const blocked = await manager
          .getRepository(RoomBlock)
          .createQueryBuilder('block')
          .where('block.roomId = :roomId', { roomId: room.id })
          .andWhere('block.startAt < :endAt', { endAt })
          .andWhere('block.endAt > :startAt', { startAt })
          .getExists();

        if (blocked) {
          throw new ConflictException('ROOM_CLOSED');
        }

        const repository = manager.getRepository(Booking);

        const newBooking = repository.create({
          id: randomUUID(),
          userId: actor.sub,
          roomId: room.id,
          startAt,
          endAt,
          guests: dto.guests,
          contactName: dto.contactName,
          contactPhone: dto.contactPhone,
          note: dto.note ?? null,
          status: BookingStatus.PENDING,
          totalAmount: calculateBookingAmount(dto.durationMinutes),
          cancellationFee: 0,
          cancelledAt: null,
          statusReason: null,
        });

        // DB exclusion constraint xử lý đặt trùng,
        // kể cả khi hai request cùng vượt qua bước kiểm tra.
        return repository.save(newBooking);
      });

      return this.toResponse(booking);
    } catch (error) {
      if (error instanceof QueryFailedError) {
        const driver = error.driverError as {
          code?: string;
          constraint?: string;
        };

        if (
          driver.code === '23P01' &&
          driver.constraint === 'booking_no_overlap'
        ) {
          throw new ConflictException('ROOM_NOT_AVAILABLE');
        }
      }

      throw error;
    }
  }

  async findMine(userId: string, query: QueryBookingDTO) {
    return this.listBookings(query, userId);
  }

  async findAll(query: QueryBookingDTO) {
    return this.listBookings(query);
  }

  private async listBookings(
    query: QueryBookingDTO,
    userId?: string,
  ) {
    if (
      query.fromDate &&
      query.toDate &&
      query.fromDate > query.toDate
    ) {
      throw new BadRequestException(
        'Ngày bắt đầu bộ lọc không được sau ngày kết thúc',
      );
    }

    const qb = this.bookings
      .createQueryBuilder('booking')
      .where('1 = 1');

    // ID chủ booking lấy từ Guard, không lấy từ query.
    if (userId !== undefined) {
      qb.andWhere('booking.userId = :userId', { userId });
    }

    if (query.status) {
      qb.andWhere('booking.status = :status', {
        status: query.status,
      });
    }

    if (query.roomId) {
      qb.andWhere('booking.roomId = :roomId', {
        roomId: query.roomId,
      });
    }

    // Lọc theo giờ bắt đầu booking, tính ngày theo giờ Việt Nam.
    if (query.fromDate) {
      qb.andWhere(
        `booking.startAt >= (
        CAST(:fromDate AS date)::timestamp
        AT TIME ZONE 'Asia/Ho_Chi_Minh'
      )`,
        { fromDate: query.fromDate },
      );
    }

    if (query.toDate) {
      qb.andWhere(
        `booking.startAt < (
        (CAST(:toDate AS date) + 1)::timestamp
        AT TIME ZONE 'Asia/Ho_Chi_Minh'
      )`,
        { toDate: query.toDate },
      );
    }

    const sortColumns = {
      createdAt: 'booking.createdAt',
      startAt: 'booking.startAt',
      totalAmount: 'booking.totalAmount',
    };

    const [bookings, total] = await qb
      .orderBy(
        sortColumns[query.sortBy],
        query.sortOrder === 'asc' ? 'ASC' : 'DESC',
      )
      .addOrderBy('booking.id', 'ASC')
      .skip((query.page - 1) * query.pageSize)
      .take(query.pageSize)
      .getManyAndCount();

    return {
      items: bookings.map((booking) => this.toResponse(booking)),
      page: query.page,
      pageSize: query.pageSize,
      total,
    };
  }
  async findBooking(id: string, actor: Actor) {
    const booking = await this.findAccessible(
      this.bookings.manager,
      id,
      actor,
    );

    return this.toResponse(booking);
  }

  async cancellationPreview(id: string, actor: Actor) {
    const booking = await this.findAccessible(
      this.bookings.manager,
      id,
      actor,
    );

    const now = await this.databaseNow(this.bookings.manager);

    return {
      bookingId: booking.id,
      totalAmount: booking.totalAmount,
      ...this.cancellationQuote(booking, actor, now),
      calculatedAt: now,
    };
  }

  async transition(
    id: string,
    target: BookingStatus,
    actor: Actor,
    reason?: string | null,
  ) {
    if (
      target !== BookingStatus.CONFIRMED &&
      target !== BookingStatus.REJECTED &&
      target !== BookingStatus.CANCELLED
    ) {
      throw new BadRequestException('Trạng thái đích không hợp lệ');
    }

    const staff = this.isStaff(actor);
    const cleanReason = reason?.trim() || null;

    if (target !== BookingStatus.CANCELLED && !staff) {
      throw new ForbiddenException('Bạn không có quyền xử lý booking');
    }

    if (target === BookingStatus.REJECTED && !cleanReason) {
      throw new BadRequestException('Cần nhập lý do từ chối');
    }

    const result = await this.inTransaction(async (manager) => {
      const booking = await this.findAccessible(
        manager,
        id,
        actor,
        true,
      );

      const allowed =
        booking.status === BookingStatus.PENDING ||
        (
          booking.status === BookingStatus.CONFIRMED &&
          target === BookingStatus.CANCELLED
        );

      if (!allowed) {
        throw new ConflictException('INVALID_STATUS_TRANSITION');
      }

      if (target === BookingStatus.CONFIRMED) {
        const room = await manager.getRepository(Room).findOne({
          where: { id: booking.roomId },
          lock: { mode: 'pessimistic_read' },
        });
        if (!room || !room.isActive) {
          throw new ConflictException('ROOM_INACTIVE');
        }

        const provider = await manager.getRepository(Provider).findOne({
          where: { id: room.providerId },
          lock: { mode: 'pessimistic_read' },
        });
        if (!provider || !provider.isActive) {
          throw new ConflictException('PROVIDER_INACTIVE');
        }

        if (booking.guests > room.capacity) {
          throw new ConflictException('BOOKING_CAPACITY_EXCEEDED');
        }
        const [opening] = await manager.query(`
          SELECT (
            ($1::timestamptz AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
              = ($2::timestamptz AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
            AND ($1::timestamptz AT TIME ZONE 'Asia/Ho_Chi_Minh')::time >= $3::time
            AND ($2::timestamptz AT TIME ZONE 'Asia/Ho_Chi_Minh')::time <= $4::time
          ) AS "allowed"
        `, [booking.startAt, booking.endAt, room.openTime, room.closeTime]);
        if (!opening.allowed) {
          throw new ConflictException('OUTSIDE_OPENING_HOURS');
        }

        // Check blocks after locking the same Room used by block writes.
        const blocked = await manager
          .getRepository(RoomBlock)
          .createQueryBuilder('block')
          .where('block.roomId = :roomId', {
            roomId: booking.roomId,
          })
          .andWhere('block.startAt < :endAt', {
            endAt: booking.endAt,
          })
          .andWhere('block.endAt > :startAt', {
            startAt: booking.startAt,
          })
          .getExists();

        if (blocked) {
          throw new ConflictException('ROOM_CLOSED');
        }

      }

      // The room/provider locks may have waited: check start time afterwards.
      const now = await this.databaseNow(manager);

      if (
        target === BookingStatus.CONFIRMED &&
        now.getTime() >= booking.startAt.getTime()
      ) {
        throw new ConflictException('BOOKING_ALREADY_STARTED');
      }

      let cancellationFee = 0;

      if (target === BookingStatus.CANCELLED) {
        const quote = this.cancellationQuote(booking, actor, now);

        if (!quote.canCancel) {
          throw new ConflictException('CANCEL_NOT_ALLOWED');
        }

        cancellationFee = quote.cancellationFee;
      }

      const repository = manager.getRepository(Booking);

      const update = await repository.update(
        { id: booking.id, status: booking.status },
        {
          status: target,
          statusReason: cleanReason,
          cancellationFee,
          cancelledAt:
            target === BookingStatus.CANCELLED ? now : null,
        },
      );

      if (!update.affected) {
        throw new ConflictException('INVALID_STATUS_TRANSITION');
      }

      return repository.findOneByOrFail({ id: booking.id });
    });

    return this.toResponse(result);
  }

  private async findAccessible(
    manager: EntityManager,
    id: string,
    actor: Actor,
    lock = false,
  ): Promise<Booking> {
    const where = this.isStaff(actor)
      ? { id }
      : { id, userId: actor.sub };

    const booking = await manager.getRepository(Booking).findOne({
      where,
      ...(lock
        ? { lock: { mode: 'pessimistic_write' as const } }
        : {}),
    });

    if (!booking) {
      throw new NotFoundException('Không tìm thấy booking');
    }

    return booking;
  }

  private cancellationQuote(
    booking: Booking,
    actor: Actor,
    now: Date,
  ) {
    const holding =
      booking.status === BookingStatus.PENDING ||
      booking.status === BookingStatus.CONFIRMED;

    if (!holding) {
      return { canCancel: false, cancellationFee: 0 };
    }

    if (this.isStaff(actor)) {
      return { canCancel: true, cancellationFee: 0 };
    }

    const remaining = booking.startAt.getTime() - now.getTime();

    if (remaining <= 0) {
      return { canCancel: false, cancellationFee: 0 };
    }

    const cancellationFee =
      booking.status === BookingStatus.CONFIRMED &&
        remaining < FREE_CANCEL_MS
        ? Math.ceil(booking.totalAmount / 2)
        : 0;

    return { canCancel: true, cancellationFee };
  }

  private isStaff(actor: Actor): boolean {
    return actor.role === Role.STAFF || actor.role === Role.ADMIN;
  }

  private async databaseNow(manager: EntityManager): Promise<Date> {
    const [row] = await manager.query(
      'SELECT clock_timestamp() AS "now"',
    );

    return new Date(row.now);
  }

  private async inTransaction<T>(
    work: (manager: EntityManager) => Promise<T>,
  ): Promise<T> {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        return await this.bookings.manager.transaction(
          'READ COMMITTED',
          work,
        );
      } catch (error) {
        const code =
          error instanceof QueryFailedError
            ? (error.driverError as { code?: string }).code
            : undefined;

        if (
          attempt === 2 ||
          (code !== '40P01' && code !== '40001')
        ) {
          throw error;
        }
      }
    }

    throw new Error('Không thể hoàn tất transaction');
  }

  private toResponse(booking: Booking) {
    return {
      id: booking.id,
      userId: booking.userId,
      roomId: booking.roomId,
      startAt: booking.startAt,
      endAt: booking.endAt,
      guests: booking.guests,
      contactName: booking.contactName,
      contactPhone: booking.contactPhone,
      note: booking.note,
      status: booking.status,
      totalAmount: booking.totalAmount,
      cancellationFee: booking.cancellationFee,
      cancelledAt: booking.cancelledAt,
      statusReason: booking.statusReason,
      createdAt: booking.createdAt,
      updatedAt: booking.updatedAt,
    };
  }
}