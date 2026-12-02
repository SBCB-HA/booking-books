import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { In, LessThan, MoreThan, QueryFailedError } from 'typeorm';
import { Booking, BookingStatus } from '../bookings/entities/booking.entity.js';
import type { EntityManager, Repository } from 'typeorm';

import { RoomBlocksService } from './room-blocks.service.js';
import { RoomBlock } from './entities/room-block.entity/room-block.entity.js';
import { CreateRoomBlockDTO } from './dto/create-room-block.dto.js';
import { Room } from '../rooms/entities/room.entity/room.entity.js';
import { QueryRoomBlockDTO } from './dto/query-room-block.dto.js';

describe('RoomBlocksService', () => {
  let service: RoomBlocksService;

  const roomId = '03ed5d31-4010-4149-a027-a44117906c83';
  const blockId = '228298c1-1443-4813-92c6-4d582450511c';

  const roomRepository = {
    findOne: jest.fn<Repository<Room>['findOne']>(),
  };

  const blockRepository = {
    create: jest.fn<(input: Partial<RoomBlock>) => RoomBlock>(),
    save: jest.fn<(input: RoomBlock) => Promise<RoomBlock>>(),
    delete: jest.fn<Repository<RoomBlock>['delete']>(),
  };

  const bookingRepository = { existsBy: jest.fn<Repository<Booking>['existsBy']>() };
  const clockQuery = jest.fn<() => Promise<{ now: Date }[]>>();
  const manager = {
    query: clockQuery,
    getRepository: jest.fn<
      (
        entity: typeof Room | typeof RoomBlock | typeof Booking,
      ) => typeof roomRepository | typeof blockRepository | typeof bookingRepository
    >(),
  };

  const transaction = jest.fn<
    (
      isolationOrWork: 'READ COMMITTED' | ((manager: EntityManager) => Promise<RoomBlock | void>),
      callback?: (manager: EntityManager) => Promise<RoomBlock | void>,
    ) => Promise<RoomBlock | void>
  >();

  const findAndCount = jest.fn<Repository<RoomBlock>['findAndCount']>();
  const repository = {
    findAndCount,
    manager: {
      getRepository: manager.getRepository,
      transaction,
    },
  };

  function createDTO(): CreateRoomBlockDTO {
    return Object.assign(new CreateRoomBlockDTO(), {
      startAt: '2026-12-03T14:00:00+07:00',
      endAt: '2026-12-03T16:00:00+07:00',
      reason: 'Bảo trì máy lạnh',
    });
  }

  beforeEach(() => {
    jest.resetAllMocks();

    clockQuery.mockResolvedValue([{ now: new Date('2026-12-01T03:00:00Z') }]);
    bookingRepository.existsBy.mockResolvedValue(false);
    manager.getRepository.mockImplementation((entity) => {
      if (entity === Booking) return bookingRepository;
      if (entity === Room) {
        return roomRepository;
      }

      if (entity === RoomBlock) {
        return blockRepository;
      }

      throw new Error('Repository không được hỗ trợ trong test');
    });

    transaction.mockImplementation(async (isolationOrWork, callback) => {
      const work = typeof isolationOrWork === 'function' ? isolationOrWork : callback!;
      return work(manager as unknown as EntityManager);
    });

    roomRepository.findOne.mockResolvedValue(
      Object.assign(new Room(), {
        id: roomId,
        isActive: true,
      }),
    );

    blockRepository.create.mockImplementation((input) =>
      Object.assign(new RoomBlock(), input),
    );

    blockRepository.save.mockImplementation(async (input) =>
      Object.assign(input, {
        createdAt: new Date('2026-11-30T01:00:00Z'),
      }),
    );

    blockRepository.delete.mockResolvedValue({
      affected: 1,
      raw: [],
    });

    service = new RoomBlocksService(
      repository as unknown as Repository<RoomBlock>,
    );
  });

  describe('listRoomBlocks', () => {
    it('scopes room, stable sorting and correct pagination; maps response', async () => {
      const block = Object.assign(new RoomBlock(), { id: blockId, roomId, startAt: new Date('2027-01-02T07:00:00Z'), endAt: new Date('2027-01-02T09:00:00Z'), reason: 'Bảo trì', createdAt: new Date(), room: { private: true } });
      findAndCount.mockResolvedValue([[block], 11]);
      const result = await service.listRoomBlocks(roomId, Object.assign(new QueryRoomBlockDTO(), { page: 2, pageSize: 5, sortOrder: 'asc' }));
      expect(findAndCount).toHaveBeenCalledWith({ where: { roomId }, order: { startAt: 'ASC', id: 'ASC' }, skip: 5, take: 5 });
      expect(result).toMatchObject({ total: 11, page: 2, pageSize: 5 });
      expect(result.items[0]).not.toHaveProperty('room');
    });
    it('missing room gets 404 and never queries blocks', async () => {
      roomRepository.findOne.mockResolvedValue(null);
      await expect(service.listRoomBlocks(roomId, new QueryRoomBlockDTO())).rejects.toThrow(NotFoundException);
      expect(findAndCount).not.toHaveBeenCalled();
    });
    it('inactive room can list history; defaults to descending order', async () => {
      roomRepository.findOne.mockResolvedValue(Object.assign(new Room(), { id: roomId, isActive: false }));
      findAndCount.mockResolvedValue([[], 0]);
      await expect(service.listRoomBlocks(roomId, new QueryRoomBlockDTO())).resolves.toEqual({ items: [], total: 0, page: 1, pageSize: 10 });
      expect(findAndCount).toHaveBeenCalledWith(expect.objectContaining({ order: { startAt: 'DESC', id: 'ASC' } }));
    });
  });

  describe('createRoomBlock', () => {
    it('khóa phòng và tạo khoảng chặn với đúng thời gian UTC', async () => {
      const dto = createDTO();

      const result = await service.createRoomBlock(roomId, dto);

      expect(transaction).toHaveBeenCalledTimes(1);

      expect(roomRepository.findOne).toHaveBeenCalledWith({
        where: { id: roomId },
        lock: { mode: 'pessimistic_write' },
      });

      expect(blockRepository.create).toHaveBeenCalledWith({
        id: expect.any(String),
        roomId,
        startAt: new Date('2026-12-03T07:00:00Z'),
        endAt: new Date('2026-12-03T09:00:00Z'),
        reason: 'Bảo trì máy lạnh',
      });

      expect(blockRepository.save).toHaveBeenCalledTimes(1);

      expect(result).toEqual({
        id: expect.any(String),
        roomId,
        startAt: new Date('2026-12-03T07:00:00Z'),
        endAt: new Date('2026-12-03T09:00:00Z'),
        reason: 'Bảo trì máy lạnh',
        createdAt: new Date('2026-11-30T01:00:00Z'),
      });

      expect(result).not.toHaveProperty('room');
    });

    it('checks only live bookings with half-open overlap, after locking the room', async () => {
      await service.createRoomBlock(roomId, createDTO());
      expect(transaction).toHaveBeenCalledWith('READ COMMITTED', expect.any(Function));
      expect(bookingRepository.existsBy).toHaveBeenCalledWith({
        roomId,
        status: In([BookingStatus.PENDING, BookingStatus.CONFIRMED]),
        startAt: LessThan(new Date('2026-12-03T09:00:00Z')),
        endAt: MoreThan(new Date('2026-12-03T07:00:00Z')),
      });
      expect(roomRepository.findOne.mock.invocationCallOrder[0]).toBeLessThan(clockQuery.mock.invocationCallOrder[0]);
      expect(clockQuery.mock.invocationCallOrder[0]).toBeLessThan(bookingRepository.existsBy.mock.invocationCallOrder[0]);
      expect(bookingRepository.existsBy.mock.invocationCallOrder[0]).toBeLessThan(blockRepository.save.mock.invocationCallOrder[0]);
    });

    it('rejects an occupied period with 409 and never writes a block', async () => {
      bookingRepository.existsBy.mockResolvedValue(true);
      await expect(service.createRoomBlock(roomId, createDTO())).rejects.toMatchObject({
        status: 409, message: 'ROOM_BLOCK_HAS_BOOKINGS',
      });
      expect(blockRepository.create).not.toHaveBeenCalled();
      expect(blockRepository.save).not.toHaveBeenCalled();
    });

    it.each(['2026-12-03T09:00:00Z', '2026-12-03T09:00:00.001Z'])('rejects a block already ended at DB time %s', async (now) => {
      clockQuery.mockResolvedValue([{ now: new Date(now) }]);
      await expect(service.createRoomBlock(roomId, createDTO())).rejects.toMatchObject({
        status: 400, message: 'ROOM_BLOCK_ALREADY_ENDED',
      });
      expect(bookingRepository.existsBy).not.toHaveBeenCalled();
      expect(blockRepository.save).not.toHaveBeenCalled();
    });

    it('allows urgent maintenance already started but not ended', async () => {
      clockQuery.mockResolvedValue([{ now: new Date('2026-12-03T08:00:00Z') }]);
      await expect(service.createRoomBlock(roomId, createDTO())).resolves.toHaveProperty('id');
    });

    it('allows multi-day blocks outside opening hours and leaves other blocks alone', async () => {
      await service.createRoomBlock(roomId, Object.assign(createDTO(), {
        startAt: '2026-12-02T23:00:00+07:00', endAt: '2026-12-05T06:00:00+07:00',
      }));
      expect(blockRepository.save).toHaveBeenCalledTimes(1);
      expect(blockRepository.delete).not.toHaveBeenCalled();
    });

    it('không gửi reason thì lưu null', async () => {
      const dto = createDTO();
      delete dto.reason;

      const result = await service.createRoomBlock(roomId, dto);

      expect(result.reason).toBeNull();
    });

    it.each([
      {
        label: 'startAt',
        startAt: 'invalid-date',
        endAt: '2026-12-03T16:00:00+07:00',
      },
      {
        label: 'endAt',
        startAt: '2026-12-03T14:00:00+07:00',
        endAt: 'invalid-date',
      },
    ])('$label không phải ngày hợp lệ thì từ chối', async (input) => {
      const dto = Object.assign(createDTO(), {
        startAt: input.startAt,
        endAt: input.endAt,
      });

      await expect(
        service.createRoomBlock(roomId, dto),
      ).rejects.toThrow(BadRequestException);

      expect(transaction).not.toHaveBeenCalled();
    });

    it.each([
      '2026-12-03T14:00:00+07:00',
      '2026-12-03T13:00:00+07:00',
    ])('endAt=%s không sau startAt thì từ chối', async (endAt) => {
      const dto = Object.assign(createDTO(), { endAt });

      await expect(
        service.createRoomBlock(roomId, dto),
      ).rejects.toThrow(BadRequestException);

      expect(transaction).not.toHaveBeenCalled();
    });

    it.each([
      {
        label: 'giờ bắt đầu lệch 15 phút',
        startAt: '2026-12-03T14:10:00+07:00',
        endAt: '2026-12-03T16:00:00+07:00',
      },
      {
        label: 'giờ kết thúc lệch 15 phút',
        startAt: '2026-12-03T14:00:00+07:00',
        endAt: '2026-12-03T16:05:00+07:00',
      },
      {
        label: 'thời gian có mili giây lệch lưới',
        startAt: '2026-12-03T14:00:00.001+07:00',
        endAt: '2026-12-03T16:00:00+07:00',
      },
    ])('$label thì từ chối', async (input) => {
      const dto = Object.assign(createDTO(), {
        startAt: input.startAt,
        endAt: input.endAt,
      });

      await expect(
        service.createRoomBlock(roomId, dto),
      ).rejects.toThrow(BadRequestException);

      expect(transaction).not.toHaveBeenCalled();
    });

    it('phòng không tồn tại thì từ chối', async () => {
      roomRepository.findOne.mockResolvedValue(null);

      await expect(
        service.createRoomBlock(roomId, createDTO()),
      ).rejects.toThrow(NotFoundException);

      expect(blockRepository.save).not.toHaveBeenCalled();
    });

    it('phòng ngừng hoạt động thì từ chối', async () => {
      roomRepository.findOne.mockResolvedValue(
        Object.assign(new Room(), {
          id: roomId,
          isActive: false,
        }),
      );

      await expect(
        service.createRoomBlock(roomId, createDTO()),
      ).rejects.toThrow(ConflictException);

      expect(blockRepository.save).not.toHaveBeenCalled();
    });

    it('vi phạm CHECK thời gian thì chuyển thành BadRequestException', async () => {
      const driverError = Object.assign(
        new Error('check constraint violation'),
        {
          code: '23514',
          constraint: 'room_block_time_check',
        },
      );

      blockRepository.save.mockRejectedValue(
        new QueryFailedError(
          'INSERT INTO "RoomBlock" ...',
          [],
          driverError,
        ),
      );

      await expect(
        service.createRoomBlock(roomId, createDTO()),
      ).rejects.toThrow(BadRequestException);
    });

    it('CHECK khác thì giữ nguyên lỗi DB', async () => {
      const driverError = Object.assign(
        new Error('another check violation'),
        {
          code: '23514',
          constraint: 'another_constraint',
        },
      );

      const error = new QueryFailedError(
        'INSERT INTO "RoomBlock" ...',
        [],
        driverError,
      );

      blockRepository.save.mockRejectedValue(error);

      await expect(
        service.createRoomBlock(roomId, createDTO()),
      ).rejects.toBe(error);
    });

    it('lỗi khác thì giữ nguyên lỗi', async () => {
      const error = new Error('Database connection failed');

      blockRepository.save.mockRejectedValue(error);

      await expect(
        service.createRoomBlock(roomId, createDTO()),
      ).rejects.toBe(error);
    });
  });

  describe('deleteRoomBlock', () => {
    it('khóa phòng và xóa đúng block thuộc phòng đó', async () => {
      await expect(
        service.deleteRoomBlock(roomId, blockId),
      ).resolves.toBeUndefined();

      expect(roomRepository.findOne).toHaveBeenCalledWith({
        where: { id: roomId },
        lock: { mode: 'pessimistic_write' },
      });

      expect(blockRepository.delete).toHaveBeenCalledWith({
        id: blockId,
        roomId,
      });
    });

    it('phòng không tồn tại thì từ chối', async () => {
      roomRepository.findOne.mockResolvedValue(null);

      await expect(
        service.deleteRoomBlock(roomId, blockId),
      ).rejects.toThrow(NotFoundException);

      expect(blockRepository.delete).not.toHaveBeenCalled();
    });

    it('block không tồn tại hoặc không thuộc phòng thì từ chối', async () => {
      blockRepository.delete.mockResolvedValue({
        affected: 0,
        raw: [],
      });

      await expect(
        service.deleteRoomBlock(roomId, blockId),
      ).rejects.toThrow(NotFoundException);

      expect(blockRepository.delete).toHaveBeenCalledWith({
        id: blockId,
        roomId,
      });
    });
  });
});