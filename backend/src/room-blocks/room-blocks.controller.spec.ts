import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Test } from '@nestjs/testing';
import {
  ConflictException,
  NotFoundException,
} from '@nestjs/common';

import { RoomBlocksController } from './room-blocks.controller.js';
import { RoomBlocksService } from './room-blocks.service.js';
import { CreateRoomBlockDTO } from './dto/create-room-block.dto.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles/roles.guard.js';

describe('RoomBlocksController', () => {
  let controller: RoomBlocksController;

  const roomId = '03ed5d31-4010-4149-a027-a44117906c83';
  const blockId = '228298c1-1443-4813-92c6-4d582450511c';

  const service = {
    createRoomBlock: jest.fn<RoomBlocksService['createRoomBlock']>(),
    deleteRoomBlock: jest.fn<RoomBlocksService['deleteRoomBlock']>(),
  };

  function createDTO(): CreateRoomBlockDTO {
    return Object.assign(new CreateRoomBlockDTO(), {
      startAt: '2026-12-03T14:00:00+07:00',
      endAt: '2026-12-03T16:00:00+07:00',
      reason: 'Bảo trì máy lạnh',
    });
  }

  beforeEach(async () => {
    jest.resetAllMocks();

    const module = await Test.createTestingModule({
      controllers: [RoomBlocksController],
      providers: [
        {
          provide: RoomBlocksService,
          useValue: service,
        },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(RolesGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get(RoomBlocksController);
  });

  it('createRoomBlock: chuyển roomId và DTO, trả khoảng chặn mới', async () => {
    const dto = createDTO();

    const result = {
      id: blockId,
      roomId,
      startAt: new Date('2026-12-03T07:00:00Z'),
      endAt: new Date('2026-12-03T09:00:00Z'),
      reason: 'Bảo trì máy lạnh',
      createdAt: new Date('2026-11-30T01:00:00Z'),
    };

    service.createRoomBlock.mockResolvedValue(result);

    await expect(
      controller.createRoomBlock(roomId, dto),
    ).resolves.toEqual(result);

    expect(service.createRoomBlock).toHaveBeenCalledWith(
      roomId,
      dto,
    );
  });

  it('createRoomBlock: giữ nguyên lỗi phòng ngừng hoạt động', async () => {
    service.createRoomBlock.mockRejectedValue(
      new ConflictException('Phòng đã ngừng hoạt động'),
    );

    await expect(
      controller.createRoomBlock(roomId, createDTO()),
    ).rejects.toThrow(ConflictException);
  });

  it('deleteRoomBlock: chuyển roomId và blockId, không trả body', async () => {
    service.deleteRoomBlock.mockResolvedValue(undefined);

    await expect(
      controller.deleteRoomBlock(roomId, blockId),
    ).resolves.toBeUndefined();

    expect(service.deleteRoomBlock).toHaveBeenCalledWith(
      roomId,
      blockId,
    );
  });

  it('deleteRoomBlock: giữ nguyên lỗi không tìm thấy từ service', async () => {
    service.deleteRoomBlock.mockRejectedValue(
      new NotFoundException('Không tìm thấy khoảng chặn'),
    );

    await expect(
      controller.deleteRoomBlock(roomId, blockId),
    ).rejects.toThrow(NotFoundException);
  });
});