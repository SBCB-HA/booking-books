import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'node:crypto';
import { EntityManager, QueryFailedError, Repository } from 'typeorm';
import { Booking, BookingStatus } from '../bookings/entities/booking.entity.js';
import { Provider } from '../providers/entities/providers.entity.js';
import { Room } from './entities/room.entity/room.entity.js';
import { CreateRoomDTO } from './dto/create-room.dto.js';
import { UpdateRoomDTO } from './dto/update-room.dto.js';
import { QueryRoomDTO } from './dto/query-room.dto.js';
import { SearchRoomDTO } from './dto/search-room.dto.js';
import { distanceKm } from './distance.js';

// Map markers need finite numbers; a half-set or non-numeric pair is treated as "no location".
function providerLocation(provider: Pick<Provider, 'latitude' | 'longitude'>) {
  const latitude = provider.latitude == null ? NaN : Number(provider.latitude);
  const longitude = provider.longitude == null ? NaN : Number(provider.longitude);
  return Number.isFinite(latitude) && Number.isFinite(longitude)
    ? { latitude, longitude }
    : { latitude: null, longitude: null };
}
@Injectable()
export class RoomsService {
  constructor(
    @InjectRepository(Room)
    private readonly rooms: Repository<Room>,
  ) { }

  async searchAvailable(dto: SearchRoomDTO) {
    const hasOffset = /(?:Z|[+-]\d{2}:\d{2})$/i;
    const start = new Date(dto.startAt);
    const end = new Date(dto.endAt);
    if (!hasOffset.test(dto.startAt) || !hasOffset.test(dto.endAt)
      || !Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime())) {
      throw new BadRequestException('Thời gian phải là ISO 8601 kèm múi giờ');
    }
    const durationMinutes = (end.getTime() - start.getTime()) / 60_000;
    const vietnamTime = (value: Date) => new Date(value.getTime() + 7 * 60 * 60_000).toISOString();
    const localStart = vietnamTime(start);
    const localEnd = vietnamTime(end);

    if (start.getTime() <= Date.now() || start.getTime() % 900_000 !== 0
      || end.getTime() % 900_000 !== 0
      || durationMinutes < 30 || durationMinutes > 720
      || localStart.slice(0, 10) !== localEnd.slice(0, 10)) {
      throw new BadRequestException('Khung giờ phải ở tương lai, cùng ngày Việt Nam, dài 30–720 phút và đúng bước 15 phút');
    }
    if ((dto.latitude == null) !== (dto.longitude == null)) {
      throw new BadRequestException('Vị trí cần đủ cả latitude và longitude');
    }

    const rooms = await this.rooms.createQueryBuilder('room')
      .innerJoinAndSelect('room.provider', 'provider')
      .where('room.isActive = true AND provider.isActive = true')
      .andWhere('room.openTime <= CAST(:localStart AS time)', { localStart: localStart.slice(11, 19) })
      .andWhere('room.closeTime >= CAST(:localEnd AS time)', { localEnd: localEnd.slice(11, 19) })
      .andWhere(dto.minCapacity == null ? '1 = 1' : 'room.capacity >= :minCapacity', { minCapacity: dto.minCapacity })
      .andWhere(`NOT EXISTS (
        SELECT 1 FROM "Booking" booking
        WHERE booking."roomId" = room.id
          AND booking.status IN ('PENDING', 'CONFIRMED')
          AND booking."startAt" < :endAt AND booking."endAt" > :startAt
      )`)
      .andWhere(`NOT EXISTS (
        SELECT 1 FROM "RoomBlock" block
        WHERE block."roomId" = room.id
          AND block."startAt" < :endAt AND block."endAt" > :startAt
      )`)
      .setParameters({ startAt: start, endAt: end })
      .orderBy('room.name', 'ASC')
      .getMany();

    const items: Array<ReturnType<RoomsService['toResponse']> & {
      providerName: string; address: string; latitude: number | null;
      longitude: number | null; distanceKm: number | null;
    }> = [];
    // Location never removes a room: every room that passes the time, capacity, opening-hours and
    // availability checks is returned. With a location, rooms are sorted by straight-line (Haversine)
    // distance, nearest first; rooms whose provider has no coordinates come last with distanceKm null.
    for (const room of rooms) {
      const provider = room.provider;
      const location = providerLocation(provider);
      const distance = dto.latitude == null || location.latitude == null || location.longitude == null
        ? null
        : Math.round(distanceKm(dto.latitude, dto.longitude!, location.latitude, location.longitude) * 100) / 100;
      items.push({ ...this.toResponse(room), providerName: provider.name, address: provider.address, ...location, distanceKm: distance });
    }
    if (dto.latitude != null) {
      items.sort((a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity) || a.name.localeCompare(b.name));
    }
    return { items, total: items.length };
  }

  async findAll(query: QueryRoomDTO, includeInactive = false) {
    const qb = this.rooms
      .createQueryBuilder('room')
      .innerJoin('room.provider', 'provider');

    if (includeInactive) {
      qb.where('1 = 1');
    } else {
      qb.where('room.isActive = :active', { active: true })
        .andWhere('provider.isActive = :providerActive', { providerActive: true });
    }

    if (query.q) {
      qb.andWhere('room.name ILIKE :keyword', {
        keyword: `%${query.q}%`,
      });
    }

    if (query.providerId) {
      qb.andWhere('room.providerId = :providerId', {
        providerId: query.providerId,
      });
    }

    if (query.minCapacity !== undefined) {
      qb.andWhere('room.capacity >= :minCapacity', {
        minCapacity: query.minCapacity,
      });
    }

    const sortColumns = {
      name: 'room.name',
      createdAt: 'room.createdAt',
      capacity: 'room.capacity',
    };

    const [rooms, total] = await qb
      .orderBy(
        sortColumns[query.sortBy],
        query.sortOrder === 'asc' ? 'ASC' : 'DESC',
      )
      .addOrderBy('room.id', 'ASC')
      .skip((query.page - 1) * query.pageSize)
      .take(query.pageSize)
      .getManyAndCount();

    return {
      items: rooms.map((room) => this.toResponse(room)),
      page: query.page,
      pageSize: query.pageSize,
      total,
    };
  }

  async findForManagement(query: QueryRoomDTO) {
    return this.findAll(query, true);
  }

  async findRoom(id: string) {
    const room = await this.rooms.findOne({
      where: {
        id,
        isActive: true,
        provider: { isActive: true },
      },
      relations: { provider: true },
    });

    if (!room) {
      throw new NotFoundException('Không tìm thấy phòng');
    }

    return { ...this.toResponse(room), address: room.provider?.address ?? null,
      providerName: room.provider?.name ?? null,
      latitude: room.provider?.latitude ?? null,
      longitude: room.provider?.longitude ?? null };
  }

  async createRoom(dto: CreateRoomDTO) {
    this.validateOpeningHours(dto.openTime, dto.closeTime);

    try {
      const room = await this.rooms.manager.transaction(async (manager) => {
        await this.assertActiveProvider(manager, dto.providerId);

        const repository = manager.getRepository(Room);

        const newRoom = repository.create({
          id: randomUUID(),
          providerId: dto.providerId,
          name: dto.name,
          description: dto.description ?? null,
          capacity: dto.capacity,
          // Legacy storage only; all bookings use shared duration pricing.
          pricePerHour: 0,
          openTime: dto.openTime,
          closeTime: dto.closeTime,
          imageUrl: dto.imageUrl ?? null,
          isActive: true,
        });

        return repository.save(newRoom);
      });

      return this.toResponse(room);
    } catch (error) {
      this.rethrowDatabaseError(error);
    }
  }

  async updateRoom(id: string, dto: UpdateRoomDTO) {
    const changes = {
      name: dto.name,
      description: dto.description,
      capacity: dto.capacity,
      openTime: dto.openTime,
      closeTime: dto.closeTime,
      imageUrl: dto.imageUrl,
    };

    if (!Object.values(changes).some((value) => value !== undefined)) {
      throw new BadRequestException('Cần ít nhất một trường để cập nhật');
    }

    // Chỉ description và imageUrl được phép xóa bằng null
    const { description: _description, imageUrl: _imageUrl, ...required } = changes;
    if (Object.values(required).some((value) => value === null)) {
      throw new BadRequestException('Trường bắt buộc không được là null');
    }

    try {
      const room = await this.rooms.manager.transaction(async (manager) => {
        const repository = manager.getRepository(Room);

        const existing = await repository.findOne({
          where: { id },
          lock: { mode: 'pessimistic_write' },
        });

        if (!existing) {
          throw new NotFoundException('Không tìm thấy phòng');
        }

        if (!existing.isActive) {
          throw new ConflictException('Phòng đã ngừng hoạt động');
        }

        await this.assertActiveProvider(manager, existing.providerId);

        this.validateOpeningHours(
          dto.openTime ?? existing.openTime,
          dto.closeTime ?? existing.closeTime,
        );

        const capacity = dto.capacity ?? existing.capacity;
        const openTime = dto.openTime ?? existing.openTime;
        const closeTime = dto.closeTime ?? existing.closeTime;
        const scheduleChanged = capacity !== existing.capacity
          || openTime.slice(0, 5) !== existing.openTime.slice(0, 5)
          || closeTime.slice(0, 5) !== existing.closeTime.slice(0, 5);

        if (scheduleChanged) {
          // Room write lock serializes with booking creation/confirmation.
          // Read the database clock after acquiring it; include ongoing bookings.
          const incompatible = await manager.getRepository(Booking)
            .createQueryBuilder('booking')
            .where('booking.roomId = :roomId', { roomId: id })
            .andWhere('booking.status IN (:...statuses)', { statuses: [BookingStatus.PENDING, BookingStatus.CONFIRMED] })
            .andWhere('booking.endAt > clock_timestamp()')
            .andWhere(`(
              booking.guests > :capacity
              OR (booking.startAt AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
                <> (booking.endAt AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
              OR (booking.startAt AT TIME ZONE 'Asia/Ho_Chi_Minh')::time < CAST(:openTime AS time)
              OR (booking.endAt AT TIME ZONE 'Asia/Ho_Chi_Minh')::time > CAST(:closeTime AS time)
            )`, { capacity, openTime, closeTime })
            .getExists();
          if (incompatible) {
            throw new ConflictException('ROOM_CHANGE_CONFLICTS_WITH_BOOKINGS');
          }
        }

        const definedChanges = Object.fromEntries(
          Object.entries(changes).filter(([, value]) => value !== undefined),
        );

        await repository.update({ id }, definedChanges);

        return repository.findOneByOrFail({ id });
      });

      return this.toResponse(room);
    } catch (error) {
      this.rethrowDatabaseError(error);
    }
  }

  async deleteRoom(id: string): Promise<void> {
    const result = await this.rooms.update({ id }, { isActive: false });

    if (!result.affected) {
      throw new NotFoundException('Không tìm thấy phòng');
    }
  }

  private async assertActiveProvider(
    manager: EntityManager,
    providerId: string,
  ): Promise<void> {
    const provider = await manager.getRepository(Provider).findOne({
      where: { id: providerId },
      lock: { mode: 'pessimistic_read' },
    });

    if (!provider) {
      throw new NotFoundException('Không tìm thấy Provider');
    }

    if (!provider.isActive) {
      throw new ConflictException('Provider đã ngừng hoạt động');
    }
  }

  private rethrowDatabaseError(error: unknown): never {
    if (error instanceof QueryFailedError) {
      const driverError = error.driverError as {
        code?: string;
        constraint?: string;
      };

      if (
        driverError.code === '23514' &&
        driverError.constraint?.startsWith('room_')
      ) {
        throw new BadRequestException(
          'Thông tin phòng vi phạm quy tắc sức chứa, giá hoặc giờ mở cửa',
        );
      }
    }

    throw error;
  }
  async availability(id: string, date: string) {
  const room = await this.rooms.findOne({
    where: {
      id,
      isActive: true,
      provider: { isActive: true },
    },
  });

  if (!room) {
    throw new NotFoundException('Không tìm thấy phòng');
  }

  const blockedRanges = await this.rooms.manager.query(
    `
    WITH bounds AS (
      SELECT
        ($2::date)::timestamp
          AT TIME ZONE 'Asia/Ho_Chi_Minh' AS day_start,
        ($2::date + 1)::timestamp
          AT TIME ZONE 'Asia/Ho_Chi_Minh' AS day_end
    )
    SELECT
      'BOOKING' AS "type",
      GREATEST(b."startAt", bounds.day_start) AS "startAt",
      LEAST(b."endAt", bounds.day_end) AS "endAt",
      NULL::text AS "reason"
    FROM "Booking" b
    CROSS JOIN bounds
    WHERE b."roomId" = $1
      AND b."status" IN ('PENDING', 'CONFIRMED')
      AND b."startAt" < bounds.day_end
      AND b."endAt" > bounds.day_start

    UNION ALL

    SELECT
      'ROOM_BLOCK' AS "type",
      GREATEST(rb."startAt", bounds.day_start) AS "startAt",
      LEAST(rb."endAt", bounds.day_end) AS "endAt",
      NULLIF(TRIM(rb."reason"), '') AS "reason"
    FROM "RoomBlock" rb
    CROSS JOIN bounds
    WHERE rb."roomId" = $1
      AND rb."startAt" < bounds.day_end
      AND rb."endAt" > bounds.day_start

    ORDER BY "startAt", "endAt"
    `,
    [id, date],
  );

  return {
    roomId: room.id,
    date,
    timezone: 'Asia/Ho_Chi_Minh',
    openTime: room.openTime,
    closeTime: room.closeTime,
    stepMinutes: 15,
    minDurationMinutes: 30,
    maxDurationMinutes: 720,
    blockedRanges,
  };
}

  private validateOpeningHours(openTime: string, closeTime: string): void {
    // DTO nhận HH:mm; PostgreSQL có thể trả HH:mm:ss.
    const open = openTime.slice(0, 5);
    const close = closeTime.slice(0, 5);

    if (open >= close) {
      throw new BadRequestException(
        'Giờ mở cửa phải trước giờ đóng cửa; chưa hỗ trợ mở qua đêm',
      );
    }
  }

  private toResponse(room: Room) {
    return {
      id: room.id,
      providerId: room.providerId,
      name: room.name,
      description: room.description,
      capacity: room.capacity,
      openTime: room.openTime,
      closeTime: room.closeTime,
      imageUrl: room.imageUrl,
      isActive: room.isActive,
      createdAt: room.createdAt,
      updatedAt: room.updatedAt,
    };
  }
}
