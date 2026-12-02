import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'node:crypto';
import { In, LessThan, MoreThan, QueryFailedError, Repository } from 'typeorm';
import { Booking, BookingStatus } from '../bookings/entities/booking.entity.js';
import { Room } from '../rooms/entities/room.entity/room.entity.js';
import { CreateRoomBlockDTO } from './dto/create-room-block.dto.js';
import { RoomBlock } from './entities/room-block.entity/room-block.entity.js';
import { QueryRoomBlockDTO } from './dto/query-room-block.dto.js';

const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;

@Injectable()
export class RoomBlocksService {
  constructor(
    @InjectRepository(RoomBlock)
    private readonly roomBlocks: Repository<RoomBlock>,
  ) {}

  async listRoomBlocks(roomId: string, query: QueryRoomBlockDTO) {
    // Cho phép xem/gỡ lịch khóa cũ ngay cả khi phòng đã ngừng hoạt động.
    const room = await this.roomBlocks.manager.getRepository(Room).findOne({ where: { id: roomId } });
    if (!room) throw new NotFoundException('Không tìm thấy phòng');
    const [items, total] = await this.roomBlocks.findAndCount({
      where: { roomId },
      order: { startAt: query.sortOrder === 'asc' ? 'ASC' : 'DESC', id: 'ASC' },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    });
    return { items: items.map((block) => this.toResponse(block)), total, page: query.page, pageSize: query.pageSize };
  }

  async createRoomBlock(
    roomId: string,
    dto: CreateRoomBlockDTO,
  ) {
    const startAt = new Date(dto.startAt);
    const endAt = new Date(dto.endAt);

    this.validateTimeRange(startAt, endAt);

    try {
      const block = await this.roomBlocks.manager.transaction(
        'READ COMMITTED',
        async (manager) => {
          // Khóa Room trước khi tạo block.
          const room = await manager.getRepository(Room).findOne({
            where: { id: roomId },
            lock: { mode: 'pessimistic_write' },
          });

          if (!room) {
            throw new NotFoundException('Không tìm thấy phòng');
          }

          if (!room.isActive) {
            throw new ConflictException('Phòng đã ngừng hoạt động');
          }

          // Read the DB clock after acquiring the lock: a request may have waited.
          const [clock] = await manager.query('SELECT clock_timestamp() AS "now"');
          if (endAt.getTime() <= new Date(clock.now).getTime()) {
            throw new BadRequestException('ROOM_BLOCK_ALREADY_ENDED');
          }

          // createBooking holds a read lock on this same Room until commit.
          // Strict comparisons implement [startAt, endAt): adjacent ranges are allowed.
          const occupied = await manager.getRepository(Booking).existsBy({
            roomId: room.id,
            status: In([BookingStatus.PENDING, BookingStatus.CONFIRMED]),
            startAt: LessThan(endAt),
            endAt: MoreThan(startAt),
          });
          if (occupied) {
            throw new ConflictException('ROOM_BLOCK_HAS_BOOKINGS');
          }

          const repository = manager.getRepository(RoomBlock);

          const newBlock = repository.create({
            id: randomUUID(),
            roomId: room.id,
            startAt,
            endAt,
            reason: dto.reason ?? null,
          });

          return repository.save(newBlock);
        },
      );

      return this.toResponse(block);
    } catch (error) {
      if (error instanceof QueryFailedError) {
        const driverError = error.driverError as {
          code?: string;
          constraint?: string;
        };

        if (
          driverError.code === '23514' &&
          driverError.constraint === 'room_block_time_check'
        ) {
          throw new BadRequestException(
            'Khoảng chặn phải hợp lệ và đúng bước 15 phút',
          );
        }
      }

      throw error;
    }
  }

  async deleteRoomBlock(
    roomId: string,
    blockId: string,
  ): Promise<void> {
    await this.roomBlocks.manager.transaction(async (manager) => {
      // Dùng cùng thứ tự khóa như khi tạo block.
      const room = await manager.getRepository(Room).findOne({
        where: { id: roomId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!room) {
        throw new NotFoundException('Không tìm thấy phòng');
      }

      const result = await manager.getRepository(RoomBlock).delete({
        id: blockId,
        roomId,
      });

      if (!result.affected) {
        throw new NotFoundException(
          'Không tìm thấy khoảng chặn thuộc phòng này',
        );
      }
    });
  }

  private validateTimeRange(startAt: Date, endAt: Date): void {
    const start = startAt.getTime();
    const end = endAt.getTime();

    if (!Number.isFinite(start) || !Number.isFinite(end)) {
      throw new BadRequestException('Ngày giờ không hợp lệ');
    }

    if (end <= start) {
      throw new BadRequestException(
        'Thời gian kết thúc phải sau thời gian bắt đầu',
      );
    }

    if (
      start % FIFTEEN_MINUTES_MS !== 0 ||
      end % FIFTEEN_MINUTES_MS !== 0
    ) {
      throw new BadRequestException(
        'Thời gian bắt đầu và kết thúc phải đúng bước 15 phút',
      );
    }
  }

  private toResponse(block: RoomBlock) {
    return {
      id: block.id,
      roomId: block.roomId,
      startAt: block.startAt,
      endAt: block.endAt,
      reason: block.reason,
      createdAt: block.createdAt,
    };
  }
}