import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import type { EntityManager, Repository } from 'typeorm';

import { RoomsService } from './rooms.service.js';
import { Room } from './entities/room.entity/room.entity.js';
import { Booking } from '../bookings/entities/booking.entity.js';
import { Provider } from '../providers/entities/providers.entity.js';
import { CreateRoomDTO } from './dto/create-room.dto.js';
import { UpdateRoomDTO } from './dto/update-room.dto.js';
import { QueryRoomDTO } from './dto/query-room.dto.js';

type BlockedRange = {
  type: 'BOOKING' | 'ROOM_BLOCK';
  startAt: string;
  endAt: string;
  reason: string | null;
};

describe('RoomsService', () => {
  let service: RoomsService;

  const queryBuilder = {
    innerJoin: jest.fn<
      (relation: string, alias: string) => unknown
    >(),
    where: jest.fn<
      (condition: string, parameters: Record<string, unknown>) => unknown
    >(),
    andWhere: jest.fn<
      (condition: string, parameters: Record<string, unknown>) => unknown
    >(),
    orderBy: jest.fn<
      (column: string, direction: string) => unknown
    >(),
    addOrderBy: jest.fn<
      (column: string, direction: string) => unknown
    >(),
    skip: jest.fn<(offset: number) => unknown>(),
    take: jest.fn<(limit: number) => unknown>(),
    getManyAndCount: jest.fn<
      () => Promise<[Room[], number]>
    >(),
  };

  const roomRepository = {
    findOne: jest.fn<Repository<Room>['findOne']>(),
    create: jest.fn<(input: Partial<Room>) => Room>(),
    save: jest.fn<(input: Room) => Promise<Room>>(),
    update: jest.fn<Repository<Room>['update']>(),
    findOneByOrFail: jest.fn<Repository<Room>['findOneByOrFail']>(),
  };

  const providerRepository = {
    findOne: jest.fn<Repository<Provider>['findOne']>(),
  };

  const bookingQuery = {
    where: jest.fn<(condition: string, parameters?: Record<string, unknown>) => unknown>(),
    andWhere: jest.fn<(condition: string, parameters?: Record<string, unknown>) => unknown>(),
    getExists: jest.fn<() => Promise<boolean>>(),
  };
  const bookingRepository = { createQueryBuilder: jest.fn<(alias: string) => typeof bookingQuery>() };

  const manager = {
    getRepository: jest.fn<
      (
        entity: typeof Room | typeof Provider | typeof Booking,
      ) => typeof roomRepository | typeof providerRepository | typeof bookingRepository
    >(),

    query: jest.fn<
      (sql: string, parameters: unknown[]) => Promise<Array<BlockedRange | { conflict: boolean }>>
    >(),
  };

  const transaction = jest.fn<
    (
      work: (manager: EntityManager) => Promise<Room>,
    ) => Promise<Room>
  >();

  const repository = {
    findOne: jest.fn<Repository<Room>['findOne']>(),
    update: jest.fn<Repository<Room>['update']>(),
    createQueryBuilder: jest.fn<
      (alias: string) => typeof queryBuilder
    >(),

    manager: {
      transaction,
      query: manager.query,
    },
  };

  function createRoom(): Room {
    return Object.assign(new Room(), {
      id: 'room-1',
      providerId: 'provider-1',
      name: 'Phòng họp A',
      description: null,
      capacity: 10,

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
      providerId: 'provider-1',
      name: 'Phòng họp A',
      capacity: 10,

      openTime: '08:00',
      closeTime: '22:00',
    });
  }

  beforeEach(() => {
    jest.resetAllMocks();

    repository.createQueryBuilder.mockReturnValue(queryBuilder);
    bookingRepository.createQueryBuilder.mockReturnValue(bookingQuery);
    bookingQuery.where.mockReturnValue(bookingQuery);
    bookingQuery.andWhere.mockReturnValue(bookingQuery);
    bookingQuery.getExists.mockResolvedValue(false);

    [
      queryBuilder.innerJoin,
      queryBuilder.where,
      queryBuilder.andWhere,
      queryBuilder.orderBy,
      queryBuilder.addOrderBy,
      queryBuilder.skip,
      queryBuilder.take,
    ].forEach((method) => {
      method.mockReturnValue(queryBuilder);
    });

    queryBuilder.getManyAndCount.mockResolvedValue([[], 0]);

    manager.getRepository.mockImplementation((entity) => {
      if (entity === Room) {
        return roomRepository;
      }

      if (entity === Booking) return bookingRepository;

      if (entity === Provider) {
        return providerRepository;
      }

      throw new Error('Repository không được hỗ trợ trong test');
    });

    transaction.mockImplementation(async (work) =>
      work(manager as unknown as EntityManager),
    );

    providerRepository.findOne.mockResolvedValue(
      Object.assign(new Provider(), {
        id: 'provider-1',
        isActive: true,
      }),
    );

    roomRepository.findOne.mockResolvedValue(createRoom());
    roomRepository.findOneByOrFail.mockResolvedValue(createRoom());

    roomRepository.create.mockImplementation((input) =>
      Object.assign(new Room(), input),
    );

    roomRepository.save.mockImplementation(async (input) => input);

    roomRepository.update.mockResolvedValue({
      affected: 1,
      raw: [],
      generatedMaps: [],
    });

    manager.query.mockResolvedValue([{ conflict: false }]);

    service = new RoomsService(
      repository as unknown as Repository<Room>,
    );
  });

  describe('findAll', () => {
    it('chỉ lấy phòng và Provider hoạt động, phân trang mặc định', async () => {
      const room = createRoom();
      const query = new QueryRoomDTO();

      queryBuilder.getManyAndCount.mockResolvedValue([[room], 1]);

      const result = await service.findAll(query);

      expect(queryBuilder.innerJoin).toHaveBeenCalledWith(
        'room.provider',
        'provider',
      );

      expect(queryBuilder.where).toHaveBeenCalledWith(
        'room.isActive = :active',
        { active: true },
      );

      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        'provider.isActive = :providerActive',
        { providerActive: true },
      );

      expect(queryBuilder.orderBy).toHaveBeenCalledWith(
        'room.createdAt',
        'DESC',
      );

      expect(queryBuilder.addOrderBy).toHaveBeenCalledWith(
        'room.id',
        'ASC',
      );

      expect(queryBuilder.skip).toHaveBeenCalledWith(0);
      expect(queryBuilder.take).toHaveBeenCalledWith(query.pageSize);

      expect(result).toEqual({
        items: [room],
        page: query.page,
        pageSize: query.pageSize,
        total: 1,
      });
    });

    it('áp dụng tìm kiếm, bộ lọc, sắp xếp và vị trí trang', async () => {
      const query = Object.assign(new QueryRoomDTO(), {
        q: 'họp',
        providerId: 'provider-1',
        minCapacity: 5,

        sortBy: 'capacity',
        sortOrder: 'asc',
        page: 3,
        pageSize: 5,
      });

      await service.findAll(query);

      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        'room.name ILIKE :keyword',
        { keyword: '%họp%' },
      );

      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        'room.providerId = :providerId',
        { providerId: 'provider-1' },
      );

      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        'room.capacity >= :minCapacity',
        { minCapacity: 5 },
      );

      expect(queryBuilder.orderBy).toHaveBeenCalledWith(
        'room.capacity',
        'ASC',
      );

      expect(queryBuilder.skip).toHaveBeenCalledWith(10);
      expect(queryBuilder.take).toHaveBeenCalledWith(5);
    });

  });

  it('management listing includes inactive rooms without changing the public filters', async () => {
    await service.findForManagement(new QueryRoomDTO());
    expect(queryBuilder.where).toHaveBeenCalledWith('1 = 1');
    expect(queryBuilder.andWhere).not.toHaveBeenCalledWith('provider.isActive = :providerActive', expect.anything());
  });

  describe('findRoom', () => {
    it('trả thông tin phòng, không trả giá giờ cũ hoặc entity Provider', async () => {
      const room = createRoom();
      room.pricePerHour = 900000;

      room.provider = Object.assign(new Provider(), {
        id: 'provider-1',
        name: 'Riverfront Office',
        address: '25 Lê Lợi, TP.HCM',
        latitude: 21.0285,
        longitude: 105.8542,
        email: 'private@example.com',
      });

      repository.findOne.mockResolvedValue(room);

      const result = await service.findRoom('room-1');

      expect(repository.findOne).toHaveBeenCalledWith({
        where: {
          id: 'room-1',
          isActive: true,
          provider: { isActive: true },
        },
        relations: { provider: true },
      });

      expect(result.id).toBe('room-1');
      expect(result).not.toHaveProperty('pricePerHour');
      expect(result.name).toBe('Phòng họp A');
      expect(result.address).toBe('25 Lê Lợi, TP.HCM');
      expect(result.latitude).toBe(21.0285);
      expect(result.longitude).toBe(105.8542);
      expect(result).not.toHaveProperty('provider');
    });

    it('không tìm thấy phòng hoạt động thì từ chối', async () => {
      repository.findOne.mockResolvedValue(null);

      await expect(
        service.findRoom('missing-room'),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('createRoom', () => {
    it('kiểm tra Provider và tạo phòng hoạt động', async () => {
      const dto = createDTO();

      const result = await service.createRoom(dto);

      expect(providerRepository.findOne).toHaveBeenCalledWith({
        where: { id: dto.providerId },
        lock: { mode: 'pessimistic_read' },
      });

      expect(roomRepository.create).toHaveBeenCalledWith({
        id: expect.any(String),
        providerId: dto.providerId,
        name: dto.name,
        description: null,
        capacity: dto.capacity,
        pricePerHour: 0,
        openTime: dto.openTime,
        closeTime: dto.closeTime,
        imageUrl: null,
        isActive: true,
      });

      expect(roomRepository.save).toHaveBeenCalledTimes(1);

      expect(result).toEqual(
        expect.objectContaining({
          id: expect.any(String),
          providerId: dto.providerId,
          name: dto.name,
          isActive: true,
        }),
      );
    });

    it('giờ mở không trước giờ đóng thì từ chối', async () => {
      const dto = Object.assign(createDTO(), {
        openTime: '22:00',
        closeTime: '08:00',
      });

      await expect(
        service.createRoom(dto),
      ).rejects.toThrow(BadRequestException);

      expect(transaction).not.toHaveBeenCalled();
    });

    it('Provider không tồn tại thì từ chối', async () => {
      providerRepository.findOne.mockResolvedValue(null);

      await expect(
        service.createRoom(createDTO()),
      ).rejects.toThrow(NotFoundException);

      expect(roomRepository.save).not.toHaveBeenCalled();
    });

    it('Provider ngừng hoạt động thì từ chối', async () => {
      providerRepository.findOne.mockResolvedValue(
        Object.assign(new Provider(), {
          id: 'provider-1',
          isActive: false,
        }),
      );

      await expect(
        service.createRoom(createDTO()),
      ).rejects.toThrow(ConflictException);

      expect(roomRepository.save).not.toHaveBeenCalled();
    });

    it('vi phạm CHECK của Room thì chuyển thành BadRequestException', async () => {
      const driverError = Object.assign(
        new Error('check constraint violation'),
        {
          code: '23514',
          constraint: 'room_capacity_check',
        },
      );

      roomRepository.save.mockRejectedValue(
        new QueryFailedError(
          'INSERT INTO "Room" ...',
          [],
          driverError,
        ),
      );

      await expect(
        service.createRoom(createDTO()),
      ).rejects.toThrow(BadRequestException);
    });

    it('lỗi DB khác thì giữ nguyên lỗi', async () => {
      const error = new Error('Database connection failed');

      roomRepository.save.mockRejectedValue(error);

      await expect(
        service.createRoom(createDTO()),
      ).rejects.toBe(error);
    });
  });

  describe('updateRoom', () => {
    it('khóa phòng và chỉ cập nhật trường được gửi', async () => {
      const updated = Object.assign(createRoom(), {
        name: 'Phòng họp A mới',
      });

      roomRepository.findOneByOrFail.mockResolvedValue(updated);

      const result = await service.updateRoom('room-1', {
        name: 'Phòng họp A mới',
      });

      expect(roomRepository.findOne).toHaveBeenCalledWith({
        where: { id: 'room-1' },
        lock: { mode: 'pessimistic_write' },
      });

      expect(roomRepository.update).toHaveBeenCalledWith(
        { id: 'room-1' },
        { name: 'Phòng họp A mới' },
      );

      expect(result).toEqual(updated);
    });

    it.each([{ capacity: 2 }, { openTime: '12:00' }, { closeTime: '10:00' }])('rejects room changes incompatible with live bookings: %j', async dto => {
      bookingQuery.getExists.mockResolvedValue(true);
      await expect(service.updateRoom('room-1', dto)).rejects.toMatchObject({ status: 409, message: 'ROOM_CHANGE_CONFLICTS_WITH_BOOKINGS' });
      expect(roomRepository.update).not.toHaveBeenCalled();
      expect(bookingQuery.andWhere).toHaveBeenCalledWith('booking.endAt > clock_timestamp()');
      expect(bookingQuery.andWhere).toHaveBeenCalledWith('booking.status IN (:...statuses)', { statuses: ['PENDING', 'CONFIRMED'] });
      expect(roomRepository.findOne.mock.invocationCallOrder[0]).toBeLessThan(bookingQuery.getExists.mock.invocationCallOrder[0]);
    });

    it('allows compatible schedule/capacity changes', async () => {
      await service.updateRoom('room-1', { capacity: 12, openTime: '07:00', closeTime: '23:00' });
      expect(bookingQuery.andWhere).toHaveBeenCalledWith(expect.any(String), { capacity: 12, openTime: '07:00', closeTime: '23:00' });
      expect(roomRepository.update).toHaveBeenCalled();
    });

    it('does not check bookings for unchanged opening times or descriptive edits', async () => {
      await service.updateRoom('room-1', { name: 'Updated', openTime: '08:00', closeTime: '22:00' });
      expect(bookingRepository.createQueryBuilder).not.toHaveBeenCalled();
    });

    it('body rỗng thì từ chối', async () => {
      await expect(
        service.updateRoom('room-1', {}),
      ).rejects.toThrow(BadRequestException);

      expect(transaction).not.toHaveBeenCalled();
    });

    it('trường bắt buộc nhận null thì từ chối', async () => {
      // Cố ý giả lập dữ liệu sai để kiểm tra chốt chặn service.
      const dto = Object.assign(new UpdateRoomDTO(), {
        capacity: null,
      });

      await expect(
        service.updateRoom('room-1', dto),
      ).rejects.toThrow(BadRequestException);

      expect(transaction).not.toHaveBeenCalled();
    });

    it('phòng không tồn tại thì từ chối', async () => {
      roomRepository.findOne.mockResolvedValue(null);

      await expect(
        service.updateRoom('missing-room', { name: 'Tên mới' }),
      ).rejects.toThrow(NotFoundException);

      expect(roomRepository.update).not.toHaveBeenCalled();
    });

    it('phòng ngừng hoạt động thì từ chối', async () => {
      roomRepository.findOne.mockResolvedValue(
        Object.assign(createRoom(), {
          isActive: false,
        }),
      );

      await expect(
        service.updateRoom('room-1', { name: 'Tên mới' }),
      ).rejects.toThrow(ConflictException);

      expect(roomRepository.update).not.toHaveBeenCalled();
    });

    it('kiểm tra giờ mới kết hợp với giờ hiện tại', async () => {
      // Phòng hiện đóng lúc 22:00.
      // Chỉ đổi giờ mở thành 23:00 phải bị chặn.
      await expect(
        service.updateRoom('room-1', { openTime: '23:00' }),
      ).rejects.toThrow(BadRequestException);

      expect(roomRepository.update).not.toHaveBeenCalled();
    });

    it('cho phép xóa description và imageUrl bằng null', async () => {
      const updated = Object.assign(createRoom(), {
        description: null,
        imageUrl: null,
      });

      roomRepository.findOneByOrFail.mockResolvedValue(updated);

      const result = await service.updateRoom('room-1', {
        description: null,
        imageUrl: null,
      });

      expect(roomRepository.update).toHaveBeenCalledWith(
        { id: 'room-1' },
        {
          description: null,
          imageUrl: null,
        },
      );

      expect(result.description).toBeNull();
      expect(result.imageUrl).toBeNull();
    });
  });

  describe('deleteRoom', () => {
    it('xóa mềm bằng isActive false', async () => {
      repository.update.mockResolvedValue({
        affected: 1,
        raw: [],
        generatedMaps: [],
      });

      await expect(
        service.deleteRoom('room-1'),
      ).resolves.toBeUndefined();

      expect(repository.update).toHaveBeenCalledWith(
        { id: 'room-1' },
        { isActive: false },
      );
    });

    it('ID không tồn tại thì từ chối', async () => {
      repository.update.mockResolvedValue({
        affected: 0,
        raw: [],
        generatedMaps: [],
      });

      await expect(
        service.deleteRoom('missing-room'),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('availability', () => {
    it('trả khung giờ bị giữ và quy tắc chọn giờ', async () => {
      repository.findOne.mockResolvedValue(createRoom());

      const blockedRanges: BlockedRange[] = [
        {
          type: 'BOOKING',
          startAt: '2026-12-03T02:00:00.000Z',
          endAt: '2026-12-03T03:00:00.000Z',
          reason: null,
        },
        {
          type: 'ROOM_BLOCK',
          startAt: '2026-12-03T07:00:00.000Z',
          endAt: '2026-12-03T09:00:00.000Z',
          reason: 'Bảo trì máy chiếu',
        },
      ];

      manager.query.mockResolvedValue(blockedRanges);

      const result = await service.availability(
        'room-1',
        '2026-12-03',
      );

      expect(repository.findOne).toHaveBeenCalledWith({
        where: {
          id: 'room-1',
          isActive: true,
          provider: { isActive: true },
        },
      });

      expect(manager.query).toHaveBeenCalledWith(
        expect.any(String),
        ['room-1', '2026-12-03'],
      );
      const sql = manager.query.mock.calls[0][0];
      expect(sql).toContain('NULL::text AS "reason"');
      expect(sql).toContain(`NULLIF(TRIM(rb."reason"), '') AS "reason"`);

      expect(result).toEqual({
        roomId: 'room-1',
        date: '2026-12-03',
        timezone: 'Asia/Ho_Chi_Minh',
        openTime: '08:00:00',
        closeTime: '22:00:00',
        stepMinutes: 15,
        minDurationMinutes: 30,
        maxDurationMinutes: 720,
        blockedRanges,
      });
    });

    it('không tìm thấy phòng thì không truy vấn lịch', async () => {
      repository.findOne.mockResolvedValue(null);

      await expect(
        service.availability('missing-room', '2026-12-03'),
      ).rejects.toThrow(NotFoundException);

      expect(manager.query).not.toHaveBeenCalled();
    });
  });
});
