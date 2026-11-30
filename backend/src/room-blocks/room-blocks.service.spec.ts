import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import type { EntityManager, Repository } from 'typeorm';

import { RoomBlocksService } from './room-blocks.service.js';
import { RoomBlock } from './entities/room-block.entity/room-block.entity.js';
import { CreateRoomBlockDTO } from './dto/create-room-block.dto.js';
import { Room } from '../rooms/entites/room.entity/room.entity.js';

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

  const manager = {
    getRepository: jest.fn<
      (
        entity: typeof Room | typeof RoomBlock,
      ) => typeof roomRepository | typeof blockRepository
    >(),
  };

  const transaction = jest.fn<
    (
      work: (manager: EntityManager) => Promise<RoomBlock | void>,
    ) => Promise<RoomBlock | void>
  >();

  const repository = {
    manager: {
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

    manager.getRepository.mockImplementation((entity) => {
      if (entity === Room) {
        return roomRepository;
      }

      if (entity === RoomBlock) {
        return blockRepository;
      }

      throw new Error('Repository không được hỗ trợ trong test');
    });

    transaction.mockImplementation(async (work) =>
      work(manager as unknown as EntityManager),
    );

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