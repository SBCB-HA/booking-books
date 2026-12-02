import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import type { EntityManager, Repository } from 'typeorm';

import { BookingsService } from './bookings.service.js';
import { Booking, BookingStatus } from './entities/booking.entity.js';
import { CreateBookingDTO } from './dto/create-booking.dto.js';
import { QueryBookingDTO } from './dto/query-booking.dto.js';
import { Room } from '../rooms/entities/room.entity/room.entity.js';
import { Provider } from '../providers/entities/providers.entity.js';
import { RoomBlock } from '../room-blocks/entities/room-block.entity/room-block.entity.js';
import { Role } from '../users/entities/user.entity.js';

describe('BookingsService', () => {
  let service: BookingsService;
  let now: Date;
  let openingAllowed: boolean;
  let currentBooking: Booking;

  const customer = {
    sub: 'customer-1',
    role: Role.CUSTOMER,
  };

  const staff = {
    sub: 'staff-1',
    role: Role.STAFF,
  };

  const roomId = '03ed5d31-4010-4149-a027-a44117906c83';
  const bookingId = 'eb30aaea-5e31-4e29-85cf-20789fede6bf';

  const blockQuery = {
    where: jest.fn<
      (condition: string, parameters: Record<string, unknown>) => unknown
    >(),
    andWhere: jest.fn<
      (condition: string, parameters: Record<string, unknown>) => unknown
    >(),
    getExists: jest.fn<() => Promise<boolean>>(),
  };

  const listQuery = {
    where: jest.fn<(condition: string) => unknown>(),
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
      () => Promise<[Booking[], number]>
    >(),
  };

  const roomRepository = {
    findOne: jest.fn<Repository<Room>['findOne']>(),
  };

  const providerRepository = {
    findOne: jest.fn<Repository<Provider>['findOne']>(),
  };

  const blockRepository = {
    createQueryBuilder: jest.fn<
      (alias: string) => typeof blockQuery
    >(),
  };

  const bookingRepository = {
    findOne: jest.fn<Repository<Booking>['findOne']>(),
    create: jest.fn<(input: Partial<Booking>) => Booking>(),
    save: jest.fn<(input: Booking) => Promise<Booking>>(),
    update: jest.fn<Repository<Booking>['update']>(),
    findOneByOrFail: jest.fn<Repository<Booking>['findOneByOrFail']>(),
  };

  const manager = {
    getRepository: jest.fn<
      (
        entity:
          | typeof Room
          | typeof Provider
          | typeof RoomBlock
          | typeof Booking,
      ) =>
        | typeof roomRepository
        | typeof providerRepository
        | typeof blockRepository
        | typeof bookingRepository
    >(),

    query: jest.fn<
      (
        sql: string,
        parameters?: unknown[],
      ) => Promise<Array<{ now?: Date; allowed?: boolean }>>
    >(),
  };

  const transaction = jest.fn<
    (
      isolation: string,
      work: (manager: EntityManager) => Promise<Booking>,
    ) => Promise<Booking>
  >();

  const repository = {
    createQueryBuilder: jest.fn<
      (alias: string) => typeof listQuery
    >(),

    manager: {
      getRepository: manager.getRepository,
      query: manager.query,
      transaction,
    },
  };

  function createRoom(): Room {
    return Object.assign(new Room(), {
      id: roomId,
      providerId: 'provider-1',
      name: 'Phòng họp A',
      capacity: 10,
      pricePerHour: 200000,
      openTime: '08:00:00',
      closeTime: '22:00:00',
      isActive: true,
    });
  }

  function createDTO(): CreateBookingDTO {
    return Object.assign(new CreateBookingDTO(), {
      roomId,
      startAt: '2026-12-03T09:00:00+07:00',
      durationMinutes: 45,
      guests: 4,
      contactName: 'Nguyễn Văn An',
      contactPhone: '0901234567',
    });
  }

  function createBooking(): Booking {
    return Object.assign(new Booking(), {
      id: bookingId,
      userId: customer.sub,
      roomId,
      startAt: new Date('2026-12-03T02:00:00Z'),
      endAt: new Date('2026-12-03T02:45:00Z'),
      guests: 4,
      contactName: 'Nguyễn Văn An',
      contactPhone: '0901234567',
      note: null,
      status: BookingStatus.PENDING,
      totalAmount: 150000,
      cancellationFee: 0,
      cancelledAt: null,
      statusReason: null,
      createdAt: new Date('2026-12-01T02:00:00Z'),
      updatedAt: new Date('2026-12-01T02:00:00Z'),
    });
  }

  function databaseError(
    code: string,
    constraint?: string,
  ): QueryFailedError {
    const driverError = Object.assign(new Error('Database error'), {
      code,
      constraint,
    });

    return new QueryFailedError('SQL ...', [], driverError);
  }

  beforeEach(() => {
    jest.resetAllMocks();

    // Dùng thời gian cố định để test không phụ thuộc ngày chạy.
    now = new Date('2026-12-01T02:00:00Z');
    openingAllowed = true;
    currentBooking = createBooking();

    blockQuery.where.mockReturnValue(blockQuery);
    blockQuery.andWhere.mockReturnValue(blockQuery);
    blockQuery.getExists.mockResolvedValue(false);

    blockRepository.createQueryBuilder.mockReturnValue(blockQuery);

    [
      listQuery.where,
      listQuery.andWhere,
      listQuery.orderBy,
      listQuery.addOrderBy,
      listQuery.skip,
      listQuery.take,
    ].forEach((method) => {
      method.mockReturnValue(listQuery);
    });

    listQuery.getManyAndCount.mockResolvedValue([[], 0]);
    repository.createQueryBuilder.mockReturnValue(listQuery);

    roomRepository.findOne.mockResolvedValue(createRoom());

    providerRepository.findOne.mockResolvedValue(
      Object.assign(new Provider(), {
        id: 'provider-1',
        isActive: true,
      }),
    );

    bookingRepository.findOne.mockImplementation(
      async () => currentBooking,
    );

    bookingRepository.create.mockImplementation((input) =>
      Object.assign(new Booking(), input),
    );

    bookingRepository.save.mockImplementation(async (input) =>
      Object.assign(input, {
        createdAt: new Date(now),
        updatedAt: new Date(now),
      }),
    );

    bookingRepository.update.mockImplementation(
      async (_criteria, changes) => {
        Object.assign(currentBooking, changes);

        return {
          affected: 1,
          raw: [],
          generatedMaps: [],
        };
      },
    );

    bookingRepository.findOneByOrFail.mockImplementation(
      async () => currentBooking,
    );

    manager.getRepository.mockImplementation((entity) => {
      if (entity === Room) return roomRepository;
      if (entity === Provider) return providerRepository;
      if (entity === RoomBlock) return blockRepository;
      if (entity === Booking) return bookingRepository;

      throw new Error('Repository không được hỗ trợ trong test');
    });

    manager.query.mockImplementation(async (sql) => {
      if (sql.includes('clock_timestamp')) {
        return [{ now: new Date(now) }];
      }

      return [{ allowed: openingAllowed }];
    });

    transaction.mockImplementation(async (_isolation, work) =>
      work(manager as unknown as EntityManager),
    );

    service = new BookingsService(
      repository as unknown as Repository<Booking>,
    );
  });

  describe('createBooking', () => {
    it('tạo PENDING, tính giờ kết thúc và tổng tiền ở backend', async () => {
      const dto = createDTO();

      const result = await service.createBooking(dto, customer);

      expect(transaction).toHaveBeenCalledWith(
        'READ COMMITTED',
        expect.any(Function),
      );

      expect(roomRepository.findOne).toHaveBeenCalledWith({
        where: { id: roomId },
        lock: { mode: 'pessimistic_read' },
      });

      expect(providerRepository.findOne).toHaveBeenCalledWith({
        where: { id: 'provider-1' },
        lock: { mode: 'pessimistic_read' },
      });

      expect(blockQuery.where).toHaveBeenCalledWith(
        'block.roomId = :roomId',
        { roomId },
      );

      expect(blockQuery.andWhere).toHaveBeenCalledWith(
        'block.startAt < :endAt',
        { endAt: new Date('2026-12-03T02:45:00Z') },
      );

      expect(blockQuery.andWhere).toHaveBeenCalledWith(
        'block.endAt > :startAt',
        { startAt: new Date('2026-12-03T02:00:00Z') },
      );

      expect(result).toEqual(
        expect.objectContaining({
          id: expect.any(String),
          userId: customer.sub,
          roomId,
          startAt: new Date('2026-12-03T02:00:00Z'),
          endAt: new Date('2026-12-03T02:45:00Z'),
          status: BookingStatus.PENDING,
          totalAmount: 100000,
          cancellationFee: 0,
          cancelledAt: null,
          note: null,
        }),
      );

      expect(result).not.toHaveProperty('user');
      expect(result).not.toHaveProperty('room');
    });

    it.each([
      [30, 100000],
      [45, 100000],
      [120, 100000],
      [135, 250000],
      [240, 250000],
      [255, 400000],
      [720, 400000],
    ])('thời lượng %s phút có giá chung %s đồng', async (durationMinutes, expectedAmount) => {
      const dto = Object.assign(createDTO(), { durationMinutes });
      const result = await service.createBooking(dto, customer);
      expect(result.totalAmount).toBe(expectedAmount);
    });

    it.each([100000, 200001, 900000])('giá chung không phụ thuộc pricePerHour=%s của phòng', async (pricePerHour) => {
      roomRepository.findOne.mockResolvedValue(
        Object.assign(createRoom(), { pricePerHour }),
      );
      const result = await service.createBooking(createDTO(), customer);
      expect(result.totalAmount).toBe(100000);
    });

    it('STAFF không được tạo booking', async () => {
      await expect(
        service.createBooking(createDTO(), staff),
      ).rejects.toThrow(ForbiddenException);

      expect(transaction).not.toHaveBeenCalled();
    });

    it.each([
      'invalid-date',
      '2026-12-03T09:10:00+07:00',
      '2026-12-03T09:00:00.001+07:00',
    ])('startAt=%s không hợp lệ thì từ chối', async (startAt) => {
      const dto = Object.assign(createDTO(), { startAt });

      await expect(
        service.createBooking(dto, customer),
      ).rejects.toThrow(BadRequestException);

      expect(transaction).not.toHaveBeenCalled();
    });

    it.each([15, 31, 735, 30.5])(
      'durationMinutes=%s không hợp lệ thì từ chối',
      async (durationMinutes) => {
        const dto = Object.assign(createDTO(), { durationMinutes });

        await expect(
          service.createBooking(dto, customer),
        ).rejects.toThrow(BadRequestException);

        expect(transaction).not.toHaveBeenCalled();
      },
    );

    it('phòng không tồn tại thì từ chối', async () => {
      roomRepository.findOne.mockResolvedValue(null);

      await expect(
        service.createBooking(createDTO(), customer),
      ).rejects.toThrow(NotFoundException);
    });

    it('phòng ngừng hoạt động thì trả ROOM_INACTIVE', async () => {
      roomRepository.findOne.mockResolvedValue(
        Object.assign(createRoom(), { isActive: false }),
      );

      await expect(
        service.createBooking(createDTO(), customer),
      ).rejects.toThrow('ROOM_INACTIVE');
    });

    it('Provider ngừng hoạt động thì trả PROVIDER_INACTIVE', async () => {
      providerRepository.findOne.mockResolvedValue(
        Object.assign(new Provider(), {
          id: 'provider-1',
          isActive: false,
        }),
      );

      await expect(
        service.createBooking(createDTO(), customer),
      ).rejects.toThrow('PROVIDER_INACTIVE');
    });

    it.each([0, 11, 1.5])(
      'guests=%s ngoài giới hạn thì từ chối',
      async (guests) => {
        const dto = Object.assign(createDTO(), { guests });

        await expect(
          service.createBooking(dto, customer),
        ).rejects.toThrow(BadRequestException);

        expect(bookingRepository.save).not.toHaveBeenCalled();
      },
    );

    it('giờ bắt đầu bằng thời điểm hiện tại thì từ chối', async () => {
      now = new Date('2026-12-03T02:00:00Z');

      await expect(
        service.createBooking(createDTO(), customer),
      ).rejects.toThrow(BadRequestException);
    });

    it('ngoài giờ mở cửa thì trả OUTSIDE_OPENING_HOURS', async () => {
      openingAllowed = false;

      await expect(
        service.createBooking(createDTO(), customer),
      ).rejects.toThrow('OUTSIDE_OPENING_HOURS');

      expect(bookingRepository.save).not.toHaveBeenCalled();
    });

    it('giao RoomBlock thì trả ROOM_CLOSED', async () => {
      blockQuery.getExists.mockResolvedValue(true);

      await expect(
        service.createBooking(createDTO(), customer),
      ).rejects.toThrow('ROOM_CLOSED');

      expect(bookingRepository.save).not.toHaveBeenCalled();
    });

    it('DB báo chồng lịch thì trả ROOM_NOT_AVAILABLE', async () => {
      bookingRepository.save.mockRejectedValue(
        databaseError('23P01', 'booking_no_overlap'),
      );

      await expect(
        service.createBooking(createDTO(), customer),
      ).rejects.toThrow('ROOM_NOT_AVAILABLE');
    });

    it('lỗi DB khác thì giữ nguyên lỗi', async () => {
      const error = new Error('Database connection failed');

      bookingRepository.save.mockRejectedValue(error);

      await expect(
        service.createBooking(createDTO(), customer),
      ).rejects.toBe(error);
    });

    it('deadlock thì thử lại transaction', async () => {
      transaction.mockRejectedValueOnce(databaseError('40P01'));

      const result = await service.createBooking(createDTO(), customer);

      expect(result.status).toBe(BookingStatus.PENDING);
      expect(transaction).toHaveBeenCalledTimes(2);
    });

    it('lỗi serialization lặp lại thì dừng sau 3 lần', async () => {
      const error = databaseError('40001');

      transaction.mockRejectedValue(error);

      await expect(
        service.createBooking(createDTO(), customer),
      ).rejects.toBe(error);

      expect(transaction).toHaveBeenCalledTimes(3);
    });
  });

  describe('danh sách booking', () => {
    it('findMine: luôn giới hạn theo user đang đăng nhập', async () => {
      const query = new QueryBookingDTO();

      listQuery.getManyAndCount.mockResolvedValue([
        [currentBooking],
        1,
      ]);

      const result = await service.findMine(customer.sub, query);

      expect(listQuery.andWhere).toHaveBeenCalledWith(
        'booking.userId = :userId',
        { userId: customer.sub },
      );

      expect(listQuery.orderBy).toHaveBeenCalledWith(
        'booking.createdAt',
        'DESC',
      );

      expect(listQuery.skip).toHaveBeenCalledWith(0);
      expect(listQuery.take).toHaveBeenCalledWith(query.pageSize);

      expect(result).toEqual({
        items: [currentBooking],
        page: query.page,
        pageSize: query.pageSize,
        total: 1,
      });
    });

    it('findAll: áp dụng bộ lọc và phân trang, không giới hạn một user', async () => {
      const query = Object.assign(new QueryBookingDTO(), {
        status: BookingStatus.CONFIRMED,
        roomId,
        fromDate: '2026-12-01',
        toDate: '2026-12-31',
        sortBy: 'startAt',
        sortOrder: 'asc',
        page: 2,
        pageSize: 5,
      });

      await service.findAll(query);

      expect(listQuery.andWhere).toHaveBeenCalledWith(
        'booking.status = :status',
        { status: BookingStatus.CONFIRMED },
      );

      expect(listQuery.andWhere).toHaveBeenCalledWith(
        'booking.roomId = :roomId',
        { roomId },
      );

      expect(listQuery.andWhere).toHaveBeenCalledWith(
        expect.stringContaining(':fromDate'),
        { fromDate: '2026-12-01' },
      );

      expect(listQuery.andWhere).toHaveBeenCalledWith(
        expect.stringContaining(':toDate'),
        { toDate: '2026-12-31' },
      );

      expect(listQuery.andWhere).not.toHaveBeenCalledWith(
        'booking.userId = :userId',
        expect.anything(),
      );

      expect(listQuery.orderBy).toHaveBeenCalledWith(
        'booking.startAt',
        'ASC',
      );

      expect(listQuery.skip).toHaveBeenCalledWith(5);
      expect(listQuery.take).toHaveBeenCalledWith(5);
    });

    it('fromDate sau toDate thì từ chối', async () => {
      const query = Object.assign(new QueryBookingDTO(), {
        fromDate: '2026-12-31',
        toDate: '2026-12-01',
      });

      await expect(
        service.findAll(query),
      ).rejects.toThrow(BadRequestException);

      expect(repository.createQueryBuilder).not.toHaveBeenCalled();
    });
  });

  describe('findBooking', () => {
    it('CUSTOMER chỉ truy vấn booking của chính mình', async () => {
      const result = await service.findBooking(bookingId, customer);

      expect(bookingRepository.findOne).toHaveBeenCalledWith({
        where: {
          id: bookingId,
          userId: customer.sub,
        },
      });

      expect(result.id).toBe(bookingId);
    });

    it('STAFF được truy vấn booking theo ID', async () => {
      await service.findBooking(bookingId, staff);

      expect(bookingRepository.findOne).toHaveBeenCalledWith({
        where: { id: bookingId },
      });
    });

    it('booking không tồn tại hoặc không thuộc user thì trả 404', async () => {
      bookingRepository.findOne.mockResolvedValue(null);

      await expect(
        service.findBooking(bookingId, customer),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('cancellationPreview', () => {
    it.each([
      {
        label: 'PENDING còn 1 giờ: miễn phí',
        status: BookingStatus.PENDING,
        hours: 1,
        role: Role.CUSTOMER,
        canCancel: true,
        fee: 0,
      },
      {
        label: 'CONFIRMED còn đúng 24 giờ: miễn phí',
        status: BookingStatus.CONFIRMED,
        hours: 24,
        role: Role.CUSTOMER,
        canCancel: true,
        fee: 0,
      },
      {
        label: 'CONFIRMED còn 25 giờ: miễn phí',
        status: BookingStatus.CONFIRMED,
        hours: 25,
        role: Role.CUSTOMER,
        canCancel: true,
        fee: 0,
      },
      {
        label: 'CONFIRMED còn 23 giờ: phí 50%, làm tròn lên',
        status: BookingStatus.CONFIRMED,
        hours: 23,
        role: Role.CUSTOMER,
        canCancel: true,
        fee: 75001,
      },
      {
        label: 'đã đến giờ bắt đầu: CUSTOMER không được hủy',
        status: BookingStatus.CONFIRMED,
        hours: 0,
        role: Role.CUSTOMER,
        canCancel: false,
        fee: 0,
      },
      {
        label: 'CANCELLED: không được hủy tiếp',
        status: BookingStatus.CANCELLED,
        hours: 25,
        role: Role.CUSTOMER,
        canCancel: false,
        fee: 0,
      },
      {
        label: 'STAFF hủy sau giờ bắt đầu: miễn phí',
        status: BookingStatus.CONFIRMED,
        hours: -1,
        role: Role.STAFF,
        canCancel: true,
        fee: 0,
      },
    ])('$label', async (testCase) => {
      currentBooking.status = testCase.status;
      currentBooking.totalAmount = 150001;

      now = new Date(
        currentBooking.startAt.getTime()
          - testCase.hours * 60 * 60 * 1000,
      );

      const actor = {
        sub: customer.sub,
        role: testCase.role,
      };

      const result = await service.cancellationPreview(
        bookingId,
        actor,
      );

      expect(result).toEqual({
        bookingId,
        totalAmount: 150001,
        canCancel: testCase.canCancel,
        cancellationFee: testCase.fee,
        calculatedAt: now,
      });

      expect(bookingRepository.update).not.toHaveBeenCalled();
    });
  });

  describe('transition', () => {
    it('STAFF xác nhận PENDING thành CONFIRMED', async () => {
      const result = await service.transition(
        bookingId,
        BookingStatus.CONFIRMED,
        staff,
      );

      expect(bookingRepository.findOne).toHaveBeenCalledWith({
        where: { id: bookingId },
        lock: { mode: 'pessimistic_write' },
      });

      expect(bookingRepository.update).toHaveBeenCalledWith(
        {
          id: bookingId,
          status: BookingStatus.PENDING,
        },
        {
          status: BookingStatus.CONFIRMED,
          statusReason: null,
          cancellationFee: 0,
          cancelledAt: null,
        },
      );

      expect(result.status).toBe(BookingStatus.CONFIRMED);
    });

    it.each([Role.STAFF, Role.ADMIN])('%s confirms only after locking active Room and Provider', async (role) => {
      await service.transition(bookingId, BookingStatus.CONFIRMED, { sub: 'operator', role });
      expect(roomRepository.findOne).toHaveBeenCalledWith({
        where: { id: currentBooking.roomId }, lock: { mode: 'pessimistic_read' },
      });
      expect(providerRepository.findOne).toHaveBeenCalledWith({
        where: { id: 'provider-1' }, lock: { mode: 'pessimistic_read' },
      });
      expect(bookingRepository.findOne.mock.invocationCallOrder[0]).toBeLessThan(roomRepository.findOne.mock.invocationCallOrder[0]);
      expect(roomRepository.findOne.mock.invocationCallOrder[0]).toBeLessThan(providerRepository.findOne.mock.invocationCallOrder[0]);
      expect(providerRepository.findOne.mock.invocationCallOrder[0]).toBeLessThan(manager.query.mock.invocationCallOrder[0]);
      expect(manager.query.mock.invocationCallOrder[0]).toBeLessThan(bookingRepository.update.mock.invocationCallOrder[0]);
    });

    it.each([Role.STAFF, Role.ADMIN])('%s cannot confirm a booking overlapping a RoomBlock', async role => {
      blockQuery.getExists.mockResolvedValue(true);
      await expect(service.transition(bookingId, BookingStatus.CONFIRMED, { sub: 'operator', role }))
        .rejects.toMatchObject({ status: 409, message: 'ROOM_CLOSED' });
      expect(currentBooking.status).toBe(BookingStatus.PENDING);
      expect(bookingRepository.update).not.toHaveBeenCalled();
      expect(blockQuery.where).toHaveBeenCalledWith('block.roomId = :roomId', { roomId: currentBooking.roomId });
      expect(blockQuery.andWhere).toHaveBeenCalledWith('block.startAt < :endAt', { endAt: currentBooking.endAt });
      expect(blockQuery.andWhere).toHaveBeenCalledWith('block.endAt > :startAt', { startAt: currentBooking.startAt });
      expect(providerRepository.findOne.mock.invocationCallOrder[0]).toBeLessThan(blockQuery.getExists.mock.invocationCallOrder[0]);
    });

    it('checks block availability after Room/Provider locks and before reading the clock', async () => {
      await service.transition(bookingId, BookingStatus.CONFIRMED, staff);
      expect(roomRepository.findOne.mock.invocationCallOrder[0]).toBeLessThan(blockQuery.getExists.mock.invocationCallOrder[0]);
      expect(providerRepository.findOne.mock.invocationCallOrder[0]).toBeLessThan(blockQuery.getExists.mock.invocationCallOrder[0]);
      const clockCall = manager.query.mock.calls.findIndex(([sql]) => sql.includes('clock_timestamp'));
      expect(blockQuery.getExists.mock.invocationCallOrder[0]).toBeLessThan(manager.query.mock.invocationCallOrder[clockCall]);
    });

    it.each([BookingStatus.REJECTED, BookingStatus.CANCELLED])('%s remains possible when a block overlaps', async target => {
      blockQuery.getExists.mockResolvedValue(true);
      const result = await service.transition(bookingId, target, staff, 'Không thể phục vụ');
      expect(result.status).toBe(target);
      expect(blockRepository.createQueryBuilder).not.toHaveBeenCalled();
    });

    it('rejects confirmation if legacy booking exceeds current capacity', async () => {
      roomRepository.findOne.mockResolvedValue(Object.assign(createRoom(), { capacity: 1 }));
      await expect(service.transition(bookingId, BookingStatus.CONFIRMED, staff)).rejects.toMatchObject({ status: 409, message: 'BOOKING_CAPACITY_EXCEEDED' });
      expect(bookingRepository.update).not.toHaveBeenCalled();
    });
    it('rejects confirmation outside current opening hours', async () => {
      openingAllowed = false;
      await expect(service.transition(bookingId, BookingStatus.CONFIRMED, staff)).rejects.toMatchObject({ status: 409, message: 'OUTSIDE_OPENING_HOURS' });
      expect(bookingRepository.update).not.toHaveBeenCalled();
    });
    it.each([BookingStatus.REJECTED, BookingStatus.CANCELLED])('%s can resolve an invalid legacy booking', async target => {
      roomRepository.findOne.mockResolvedValue(Object.assign(createRoom(), { capacity: 1 }));
      openingAllowed = false;
      const result = await service.transition(bookingId, target, staff, 'Không thể phục vụ');
      expect(result.status).toBe(target);
      expect(roomRepository.findOne).not.toHaveBeenCalled();
    });

    it.each([false, true])('room unavailable (missing=%s) gets 409 without confirming', async (missing) => {
      roomRepository.findOne.mockResolvedValue(missing ? null : Object.assign(createRoom(), { isActive: false }));
      await expect(service.transition(bookingId, BookingStatus.CONFIRMED, staff)).rejects.toMatchObject({ status: 409, message: 'ROOM_INACTIVE' });
      expect(providerRepository.findOne).not.toHaveBeenCalled();
      expect(bookingRepository.update).not.toHaveBeenCalled();
      expect(currentBooking.status).toBe(BookingStatus.PENDING);
    });

    it.each([false, true])('provider unavailable (missing=%s) gets 409 without confirming', async (missing) => {
      providerRepository.findOne.mockResolvedValue(missing ? null : Object.assign(new Provider(), { id: 'provider-1', isActive: false }));
      await expect(service.transition(bookingId, BookingStatus.CONFIRMED, staff)).rejects.toMatchObject({ status: 409, message: 'PROVIDER_INACTIVE' });
      expect(bookingRepository.update).not.toHaveBeenCalled();
      expect(currentBooking.status).toBe(BookingStatus.PENDING);
    });

    it.each([BookingStatus.REJECTED, BookingStatus.CANCELLED])('STAFF can still %s when Room and Provider are inactive', async (target) => {
      roomRepository.findOne.mockResolvedValue(Object.assign(createRoom(), { isActive: false }));
      providerRepository.findOne.mockResolvedValue(Object.assign(new Provider(), { id: 'provider-1', isActive: false }));
      const result = await service.transition(bookingId, target, staff, 'Không thể phục vụ');
      expect(result.status).toBe(target);
      expect(result.cancellationFee).toBe(0);
      expect(roomRepository.findOne).not.toHaveBeenCalled();
      expect(providerRepository.findOne).not.toHaveBeenCalled();
    });

    it('CUSTOMER cancellation keeps existing fee policy even when Room is inactive', async () => {
      currentBooking.status = BookingStatus.CONFIRMED;
      now = new Date(currentBooking.startAt.getTime() - 60 * 60 * 1000);
      roomRepository.findOne.mockResolvedValue(Object.assign(createRoom(), { isActive: false }));
      const result = await service.transition(bookingId, BookingStatus.CANCELLED, customer);
      expect(result.status).toBe(BookingStatus.CANCELLED);
      expect(result.cancellationFee).toBe(75000);
      expect(roomRepository.findOne).not.toHaveBeenCalled();
      expect(providerRepository.findOne).not.toHaveBeenCalled();
    });

    it('CUSTOMER không được xác nhận', async () => {
      await expect(
        service.transition(
          bookingId,
          BookingStatus.CONFIRMED,
          customer,
        ),
      ).rejects.toThrow(ForbiddenException);

      expect(transaction).not.toHaveBeenCalled();
    });

    it('không cho chuyển trạng thái đích về PENDING', async () => {
      await expect(
        service.transition(
          bookingId,
          BookingStatus.PENDING,
          staff,
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('từ chối booking phải có lý do', async () => {
      await expect(
        service.transition(
          bookingId,
          BookingStatus.REJECTED,
          staff,
          '   ',
        ),
      ).rejects.toThrow(BadRequestException);

      expect(transaction).not.toHaveBeenCalled();
    });

    it('STAFF từ chối và lưu lý do đã trim', async () => {
      const result = await service.transition(
        bookingId,
        BookingStatus.REJECTED,
        staff,
        '  Phòng cần bảo trì  ',
      );

      expect(result.status).toBe(BookingStatus.REJECTED);
      expect(result.statusReason).toBe('Phòng cần bảo trì');
      expect(result.cancellationFee).toBe(0);
    });

    it.each([
      BookingStatus.CANCELLED,
      BookingStatus.REJECTED,
    ])('không chuyển tiếp từ trạng thái cuối %s', async (status) => {
      currentBooking.status = status;

      await expect(
        service.transition(
          bookingId,
          BookingStatus.CANCELLED,
          customer,
        ),
      ).rejects.toThrow('INVALID_STATUS_TRANSITION');

      expect(bookingRepository.update).not.toHaveBeenCalled();
    });

    it('không xác nhận booking đã bắt đầu', async () => {
      now = new Date(currentBooking.startAt);

      await expect(
        service.transition(
          bookingId,
          BookingStatus.CONFIRMED,
          staff,
        ),
      ).rejects.toThrow('BOOKING_ALREADY_STARTED');
    });

    it('CUSTOMER hủy CONFIRMED dưới 24 giờ thì lưu phí 50%', async () => {
      currentBooking.status = BookingStatus.CONFIRMED;
      currentBooking.totalAmount = 150001;

      now = new Date(
        currentBooking.startAt.getTime() - 60 * 60 * 1000,
      );

      const result = await service.transition(
        bookingId,
        BookingStatus.CANCELLED,
        customer,
        '  Thay đổi kế hoạch  ',
      );

      expect(result.status).toBe(BookingStatus.CANCELLED);
      expect(result.cancellationFee).toBe(75001);
      expect(result.cancelledAt).toEqual(now);
      expect(result.statusReason).toBe('Thay đổi kế hoạch');
    });

    it('CUSTOMER không được hủy khi booking đã bắt đầu', async () => {
      currentBooking.status = BookingStatus.CONFIRMED;
      now = new Date(currentBooking.startAt);

      await expect(
        service.transition(
          bookingId,
          BookingStatus.CANCELLED,
          customer,
        ),
      ).rejects.toThrow('CANCEL_NOT_ALLOWED');

      expect(bookingRepository.update).not.toHaveBeenCalled();
    });

    it('STAFF hủy booking sau giờ bắt đầu và không tính phí', async () => {
      currentBooking.status = BookingStatus.CONFIRMED;

      now = new Date(
        currentBooking.startAt.getTime() + 60 * 60 * 1000,
      );

      const result = await service.transition(
        bookingId,
        BookingStatus.CANCELLED,
        staff,
        'Hủy bởi nhân viên',
      );

      expect(result.status).toBe(BookingStatus.CANCELLED);
      expect(result.cancellationFee).toBe(0);
      expect(result.cancelledAt).toEqual(now);
    });

    it('UPDATE không ảnh hưởng dòng nào thì báo xung đột', async () => {
      bookingRepository.update.mockResolvedValue({
        affected: 0,
        raw: [],
        generatedMaps: [],
      });

      await expect(
        service.transition(
          bookingId,
          BookingStatus.CONFIRMED,
          staff,
        ),
      ).rejects.toThrow('INVALID_STATUS_TRANSITION');
    });
  });
});