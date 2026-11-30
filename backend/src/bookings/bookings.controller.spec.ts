import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Test } from '@nestjs/testing';
import {
  ConflictException,
  NotFoundException,
} from '@nestjs/common';

import { BookingsController } from './bookings.controller.js';
import { BookingsService } from './bookings.service.js';
import { BookingStatus } from './entities/booking.entity.js';
import { CreateBookingDTO } from './dto/create-booking.dto.js';
import { QueryBookingDTO } from './dto/query-booking.dto.js';
import { BookingReasonDTO } from './dto/booking-reason.dto.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth/jwt-auth.guard.js';
import type { AuthenticatedRequest } from '../auth/guards/jwt-auth/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles/roles.guard.js';
import { Role } from '../users/entities/user.entity.js';

describe('BookingsController', () => {
  let controller: BookingsController;

  const bookingId = 'eb30aaea-5e31-4e29-85cf-20789fede6bf';
  const roomId = '03ed5d31-4010-4149-a027-a44117906c83';

  const customer = {
    sub: 'customer-1',
    role: Role.CUSTOMER,
  };

  const staff = {
    sub: 'staff-1',
    role: Role.STAFF,
  };

  const service = {
    createBooking: jest.fn<BookingsService['createBooking']>(),
    findMine: jest.fn<BookingsService['findMine']>(),
    findAll: jest.fn<BookingsService['findAll']>(),
    findBooking: jest.fn<BookingsService['findBooking']>(),
    cancellationPreview: jest.fn<BookingsService['cancellationPreview']>(),
    transition: jest.fn<BookingsService['transition']>(),
  };

  function requestFor(
    actor: { sub: string; role: Role },
  ): AuthenticatedRequest {
    return {
      user: actor,
    } as unknown as AuthenticatedRequest;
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

  function createBooking(
    status: BookingStatus = BookingStatus.PENDING,
  ): Awaited<ReturnType<BookingsService['findBooking']>> {
    return {
      id: bookingId,
      userId: customer.sub,
      roomId,
      startAt: new Date('2026-12-03T02:00:00Z'),
      endAt: new Date('2026-12-03T02:45:00Z'),
      guests: 4,
      contactName: 'Nguyễn Văn An',
      contactPhone: '0901234567',
      note: null,
      status,
      totalAmount: 150000,
      cancellationFee: 0,
      cancelledAt: null,
      statusReason: null,
      createdAt: new Date('2026-12-01T02:00:00Z'),
      updatedAt: new Date('2026-12-01T02:00:00Z'),
    };
  }

  beforeEach(async () => {
    jest.resetAllMocks();

    const module = await Test.createTestingModule({
      controllers: [BookingsController],
      providers: [
        {
          provide: BookingsService,
          useValue: service,
        },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(RolesGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get(BookingsController);
  });

  it('create: chuyển DTO và user từ request vào service', async () => {
    const dto = createDTO();
    const booking = createBooking();

    service.createBooking.mockResolvedValue(booking);

    await expect(
      controller.create(dto, requestFor(customer)),
    ).resolves.toEqual(booking);

    expect(service.createBooking).toHaveBeenCalledWith(
      dto,
      customer,
    );
  });

  it('create: giữ nguyên lỗi phòng không còn trống', async () => {
    service.createBooking.mockRejectedValue(
      new ConflictException('ROOM_NOT_AVAILABLE'),
    );

    await expect(
      controller.create(createDTO(), requestFor(customer)),
    ).rejects.toThrow('ROOM_NOT_AVAILABLE');
  });

  it('findMine: lấy userId từ request và chuyển query', async () => {
    const query = Object.assign(new QueryBookingDTO(), {
      status: BookingStatus.PENDING,
      page: 2,
      pageSize: 5,
    });

    const result = {
      items: [createBooking()],
      page: 2,
      pageSize: 5,
      total: 6,
    };

    service.findMine.mockResolvedValue(result);

    await expect(
      controller.findMine(requestFor(customer), query),
    ).resolves.toEqual(result);

    expect(service.findMine).toHaveBeenCalledWith(
      customer.sub,
      query,
    );
  });

  it('findAll: chuyển query để lấy danh sách quản lý', async () => {
    const query = Object.assign(new QueryBookingDTO(), {
      status: BookingStatus.CONFIRMED,
      roomId,
      sortBy: 'startAt',
      sortOrder: 'asc',
    });

    const result = {
      items: [createBooking(BookingStatus.CONFIRMED)],
      page: query.page,
      pageSize: query.pageSize,
      total: 1,
    };

    service.findAll.mockResolvedValue(result);

    await expect(
      controller.findAll(query),
    ).resolves.toEqual(result);

    expect(service.findAll).toHaveBeenCalledWith(query);
  });

  it('findBooking: chuyển ID và user đang đăng nhập', async () => {
    const booking = createBooking();

    service.findBooking.mockResolvedValue(booking);

    await expect(
      controller.findBooking(bookingId, requestFor(customer)),
    ).resolves.toEqual(booking);

    expect(service.findBooking).toHaveBeenCalledWith(
      bookingId,
      customer,
    );
  });

  it('findBooking: giữ nguyên lỗi không tìm thấy', async () => {
    service.findBooking.mockRejectedValue(
      new NotFoundException('Không tìm thấy booking'),
    );

    await expect(
      controller.findBooking(bookingId, requestFor(customer)),
    ).rejects.toThrow(NotFoundException);
  });

  it('cancellationPreview: trả kết quả xem trước phí hủy', async () => {
    const preview = {
      bookingId,
      totalAmount: 150000,
      canCancel: true,
      cancellationFee: 75000,
      calculatedAt: new Date('2026-12-02T10:00:00Z'),
    };

    service.cancellationPreview.mockResolvedValue(preview);

    await expect(
      controller.cancellationPreview(
        bookingId,
        requestFor(customer),
      ),
    ).resolves.toEqual(preview);

    expect(service.cancellationPreview).toHaveBeenCalledWith(
      bookingId,
      customer,
    );
  });

  it('confirm: yêu cầu chuyển sang CONFIRMED với actor STAFF', async () => {
    const booking = createBooking(BookingStatus.CONFIRMED);

    service.transition.mockResolvedValue(booking);

    await expect(
      controller.confirm(bookingId, requestFor(staff)),
    ).resolves.toEqual(booking);

    expect(service.transition).toHaveBeenCalledWith(
      bookingId,
      BookingStatus.CONFIRMED,
      staff,
    );
  });

  it('reject: chuyển trạng thái REJECTED và lý do vào service', async () => {
    const dto = Object.assign(new BookingReasonDTO(), {
      reason: 'Phòng cần bảo trì',
    });

    const booking = {
      ...createBooking(BookingStatus.REJECTED),
      statusReason: dto.reason,
    };

    service.transition.mockResolvedValue(booking);

    await expect(
      controller.reject(
        bookingId,
        dto,
        requestFor(staff),
      ),
    ).resolves.toEqual(booking);

    expect(service.transition).toHaveBeenCalledWith(
      bookingId,
      BookingStatus.REJECTED,
      staff,
      dto.reason,
    );
  });

  it('cancel: chuyển trạng thái CANCELLED và trả phí do service tính', async () => {
    const dto = Object.assign(new BookingReasonDTO(), {
      reason: 'Thay đổi kế hoạch',
    });

    const booking = {
      ...createBooking(BookingStatus.CANCELLED),
      cancellationFee: 75000,
      cancelledAt: new Date('2026-12-02T10:00:00Z'),
      statusReason: dto.reason,
    };

    service.transition.mockResolvedValue(booking);

    await expect(
      controller.cancel(
        bookingId,
        dto,
        requestFor(customer),
      ),
    ).resolves.toEqual(booking);

    expect(service.transition).toHaveBeenCalledWith(
      bookingId,
      BookingStatus.CANCELLED,
      customer,
      dto.reason,
    );
  });

  it('cancel: giữ nguyên lỗi không được phép hủy', async () => {
    service.transition.mockRejectedValue(
      new ConflictException('CANCEL_NOT_ALLOWED'),
    );

    await expect(
      controller.cancel(
        bookingId,
        new BookingReasonDTO(),
        requestFor(customer),
      ),
    ).rejects.toThrow('CANCEL_NOT_ALLOWED');
  });
});