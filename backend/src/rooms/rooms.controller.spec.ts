import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Test } from '@nestjs/testing';
import {
  ConflictException,
  NotFoundException,
} from '@nestjs/common';

import { RoomsController } from './rooms.controller.js';
import { RoomsService } from './rooms.service.js';
import { Room } from './entites/room.entity/room.entity.js';
import { CreateRoomDTO } from './dto/create-room.dto.js';
import { QueryRoomDTO } from './dto/query-room.dto.js';
import { RoomAvailabilityQueryDTO } from './dto/room-availability-query.dto.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles/roles.guard.js';

describe('RoomsController', () => {
  let controller: RoomsController;

  const roomId = '03ed5d31-4010-4149-a027-a44117906c83';
  const providerId = 'b31f69e9-ce8b-487e-a3e9-8826994e440c';

  const service = {
    findAll: jest.fn<RoomsService['findAll']>(),
    findRoom: jest.fn<RoomsService['findRoom']>(),
    createRoom: jest.fn<RoomsService['createRoom']>(),
    updateRoom: jest.fn<RoomsService['updateRoom']>(),
    deleteRoom: jest.fn<RoomsService['deleteRoom']>(),
    availability: jest.fn<RoomsService['availability']>(),
  };

  function createRoom(): Room {
    return Object.assign(new Room(), {
      id: roomId,
      providerId,
      name: 'Phòng họp A',
      description: null,
      capacity: 10,
      pricePerHour: 200000,
      openTime: '08:00:00',
      closeTime: '22:00:00',
      imageUrl: null,
      isActive: true,
      createdAt: new Date('2026-11-30T01:00:00Z'),
      updatedAt: new Date('2026-11-30T01:00:00Z'),
    });
  }

  function createDTO(): CreateRoomDTO {
    return Object.assign(new CreateRoomDTO(), {
      providerId,
      name: 'Phòng họp A',
      capacity: 10,
      pricePerHour: 200000,
      openTime: '08:00',
      closeTime: '22:00',
    });
  }

  beforeEach(async () => {
    jest.resetAllMocks();

    const module = await Test.createTestingModule({
      controllers: [RoomsController],
      providers: [
        {
          provide: RoomsService,
          useValue: service,
        },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(RolesGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get(RoomsController);
  });

  it('findAll: chuyển query và trả danh sách phân trang', async () => {
    const query = Object.assign(new QueryRoomDTO(), {
      q: 'họp',
      providerId,
      minCapacity: 5,
      minPrice: 100000,
      maxPrice: 300000,
      sortBy: 'pricePerHour',
      sortOrder: 'asc',
      page: 2,
      pageSize: 5,
    });

    const result = {
      items: [createRoom()],
      page: 2,
      pageSize: 5,
      total: 6,
    };

    service.findAll.mockResolvedValue(result);

    await expect(
      controller.findAll(query),
    ).resolves.toEqual(result);

    expect(service.findAll).toHaveBeenCalledWith(query);
  });

  it('findRoom: chuyển ID và trả chi tiết phòng', async () => {
    const room = createRoom();

    service.findRoom.mockResolvedValue(room);

    await expect(
      controller.findRoom(roomId),
    ).resolves.toEqual(room);

    expect(service.findRoom).toHaveBeenCalledWith(roomId);
  });

  it('findRoom: giữ nguyên lỗi không tìm thấy từ service', async () => {
    service.findRoom.mockRejectedValue(
      new NotFoundException('Không tìm thấy phòng'),
    );

    await expect(
      controller.findRoom(roomId),
    ).rejects.toThrow(NotFoundException);
  });

  it('createRoom: chuyển DTO và trả phòng mới', async () => {
    const dto = createDTO();
    const room = createRoom();

    service.createRoom.mockResolvedValue(room);

    await expect(
      controller.createRoom(dto),
    ).resolves.toEqual(room);

    expect(service.createRoom).toHaveBeenCalledWith(dto);
  });

  it('createRoom: giữ nguyên lỗi Provider ngừng hoạt động', async () => {
    service.createRoom.mockRejectedValue(
      new ConflictException('Provider đã ngừng hoạt động'),
    );

    await expect(
      controller.createRoom(createDTO()),
    ).rejects.toThrow(ConflictException);
  });

  it('updateRoom: chuyển đúng ID và các trường cập nhật', async () => {
    const dto = {
      name: 'Phòng họp A mới',
      capacity: 15,
    };

    const updated = Object.assign(createRoom(), dto);

    service.updateRoom.mockResolvedValue(updated);

    await expect(
      controller.updateRoom(roomId, dto),
    ).resolves.toEqual(updated);

    expect(service.updateRoom).toHaveBeenCalledWith(
      roomId,
      dto,
    );
  });

  it('deleteRoom: gọi service xóa mềm và không trả body', async () => {
    service.deleteRoom.mockResolvedValue(undefined);

    await expect(
      controller.deleteRoom(roomId),
    ).resolves.toBeUndefined();

    expect(service.deleteRoom).toHaveBeenCalledWith(roomId);
  });

  it('availability: chuyển ID và ngày để lấy lịch phòng', async () => {
    const query = Object.assign(
      new RoomAvailabilityQueryDTO(),
      {
        date: '2026-12-03',
      },
    );

    const result = {
      roomId,
      date: query.date,
      timezone: 'Asia/Ho_Chi_Minh',
      openTime: '08:00:00',
      closeTime: '22:00:00',
      stepMinutes: 15,
      minDurationMinutes: 30,
      maxDurationMinutes: 720,
      blockedRanges: [
        {
          type: 'BOOKING',
          startAt: '2026-12-03T02:00:00.000Z',
          endAt: '2026-12-03T03:00:00.000Z',
        },
      ],
    };

    service.availability.mockResolvedValue(result);

    await expect(
      controller.availability(roomId, query),
    ).resolves.toEqual(result);

    expect(service.availability).toHaveBeenCalledWith(
      roomId,
      query.date,
    );
  });
});