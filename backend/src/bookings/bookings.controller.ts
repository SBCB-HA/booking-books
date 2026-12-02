import {
  applyDecorators,
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';

import { Roles } from '../auth/decorators/role-decorators.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth/jwt-auth.guard.js';
import type { AuthenticatedRequest } from '../auth/guards/jwt-auth/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles/roles.guard.js';
import { Role } from '../users/entities/user.entity.js';
import { BookingsService } from './bookings.service.js';
import { CreateBookingDTO } from './dto/create-booking.dto.js';
import { BookingReasonDTO } from './dto/booking-reason.dto.js';
import { QueryBookingDTO } from './dto/query-booking.dto.js';
import { BookingStatus } from './entities/booking.entity.js';

const bookingExample = {
  id: 'eb30aaea-5e31-4e29-85cf-20789fede6bf',
  userId: '74618733-d2b7-4fc8-bc52-7623ca68f3f4',
  roomId: '03ed5d31-4010-4149-a027-a44117906c83',
  startAt: '2026-12-03T02:00:00.000Z',
  endAt: '2026-12-03T02:45:00.000Z',
  guests: 4,
  contactName: 'Nguyễn Văn An',
  contactPhone: '0901234567',
  note: null,
  status: BookingStatus.PENDING,
  totalAmount: 100000,
  cancellationFee: 0,
  cancelledAt: null,
  statusReason: null,
  createdAt: '2026-12-01T02:00:00.000Z',
  updatedAt: '2026-12-01T02:00:00.000Z',
};

const cancellationPolicy =
  'CUSTOMER: PENDING chưa bắt đầu được hủy miễn phí. ' +
  'CONFIRMED còn từ 24 giờ được hủy miễn phí; ' +
  'còn dưới 24 giờ và chưa bắt đầu chịu phí 50% totalAmount, ' +
  'làm tròn lên đến đồng. ' +
  'CUSTOMER không được hủy khi đã bắt đầu. ' +
  'STAFF/ADMIN hủy booking đang giữ phòng không tính phí.';

// Dùng chung tài liệu bộ lọc cho danh sách của khách và nhân viên.
function ApiBookingList() {
  return applyDecorators(
    ApiQuery({
      name: 'status',
      required: false,
      enum: BookingStatus,
    }),
    ApiQuery({
      name: 'roomId',
      required: false,
      type: String,
      description: 'ID phòng dạng UUID',
    }),
    ApiQuery({
      name: 'fromDate',
      required: false,
      type: String,
      description: 'Ngày bắt đầu booking từ ngày này, theo giờ Việt Nam',
      example: '2026-12-01',
    }),
    ApiQuery({
      name: 'toDate',
      required: false,
      type: String,
      description: 'Bao gồm hết ngày này, theo giờ Việt Nam',
      example: '2026-12-31',
    }),
    ApiQuery({
      name: 'page',
      required: false,
      schema: {
        type: 'integer',
        minimum: 1,
        maximum: 1000000,
        default: 1,
      },
    }),
    ApiQuery({
      name: 'pageSize',
      required: false,
      schema: {
        type: 'integer',
        minimum: 1,
        maximum: 50,
        default: 10,
      },
    }),
    ApiQuery({
      name: 'sortBy',
      required: false,
      enum: ['createdAt', 'startAt', 'totalAmount'],
      description: 'Mặc định: createdAt',
    }),
    ApiQuery({
      name: 'sortOrder',
      required: false,
      enum: ['asc', 'desc'],
      description: 'Mặc định: desc',
    }),
    ApiOkResponse({
      description: 'Danh sách booking có phân trang',
      schema: {
        example: {
          items: [bookingExample],
          page: 1,
          pageSize: 10,
          total: 1,
        },
      },
    }),
  );
}

@ApiTags('Bookings')
@ApiCookieAuth()
@ApiUnauthorizedResponse({
  description: 'Chưa đăng nhập hoặc phiên đăng nhập không hợp lệ',
})
@ApiForbiddenResponse({
  description: 'Tài khoản không có quyền gọi API này',
})
@ApiBadRequestResponse({
  description: 'Body, query hoặc ID không hợp lệ',
})
@Controller('bookings')
@UseGuards(JwtAuthGuard, RolesGuard)
export class BookingsController {
  constructor(
    private readonly bookingsService: BookingsService,
  ) {}

  @Post()
  @Roles(Role.CUSTOMER)
  @ApiOperation({
    summary: 'Tạo booking',
    description:
      'Chỉ CUSTOMER. Bắt đầu trong tương lai, đúng bước 15 phút. ' +
      'Thời lượng 30–720 phút, bội số của 15. ' +
      'Khoảng đặt phải cùng ngày và nằm trong giờ mở cửa của phòng. ' +
      'Backend tự tính endAt, totalAmount và lấy userId từ tài khoản đăng nhập. ' +
      'Giá chung: 30–120 phút 100.000đ; trên 120–240 phút 250.000đ; trên 240–720 phút 400.000đ. ' +
      'PENDING đã giữ phòng.',
  })
  @ApiBody({
    schema: {
      type: 'object',
      required: [
        'roomId',
        'startAt',
        'durationMinutes',
        'guests',
        'contactName',
        'contactPhone',
      ],
      properties: {
        roomId: {
          type: 'string',
          format: 'uuid',
          example: bookingExample.roomId,
        },
        startAt: {
          type: 'string',
          format: 'date-time',
          description: 'Bắt buộc có múi giờ, đúng bước 15 phút',
          example: '2026-12-03T09:00:00+07:00',
        },
        durationMinutes: {
          type: 'integer',
          minimum: 30,
          maximum: 720,
          multipleOf: 15,
          example: 45,
        },
        guests: {
          type: 'integer',
          minimum: 1,
          description: 'Không vượt sức chứa của phòng',
          example: 4,
        },
        contactName: {
          type: 'string',
          minLength: 1,
          maxLength: 100,
          example: 'Nguyễn Văn An',
        },
        contactPhone: {
          type: 'string',
          pattern: '^(?:0\\d{9}|\\+84\\d{9})$',
          example: '0901234567',
        },
        note: {
          type: 'string',
          nullable: true,
          maxLength: 1000,
          example: 'Cần máy chiếu',
        },
      },
    },
  })
  @ApiCreatedResponse({
    description: 'Đã tạo booking PENDING',
    schema: { example: bookingExample },
  })
  @ApiNotFoundResponse({
    description: 'Không tìm thấy phòng',
  })
  @ApiConflictResponse({
    description:
      'ROOM_NOT_AVAILABLE: trùng lịch; ROOM_CLOSED: giao khoảng đóng; ' +
      'ROOM_INACTIVE; PROVIDER_INACTIVE; OUTSIDE_OPENING_HOURS.',
  })
  create(
    @Body() dto: CreateBookingDTO,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.bookingsService.createBooking(dto, request.user!);
  }

  @Get('me')
  @Roles(Role.CUSTOMER)
  @ApiOperation({
    summary: 'Danh sách booking của tôi',
    description:
      'Chỉ CUSTOMER. userId lấy từ tài khoản đăng nhập, không nhận từ query.',
  })
  @ApiBookingList()
  findMine(
    @Req() request: AuthenticatedRequest,
    @Query() query: QueryBookingDTO,
  ) {
    return this.bookingsService.findMine(
      request.user!.sub,
      query,
    );
  }

  @Get()
  @Roles(Role.STAFF, Role.ADMIN)
  @ApiOperation({
    summary: 'Danh sách booking để quản lý',
    description: 'Chỉ STAFF hoặc ADMIN.',
  })
  @ApiBookingList()
  findAll(@Query() query: QueryBookingDTO) {
    return this.bookingsService.findAll(query);
  }

  @Get(':id/cancellation-preview')
  @Roles(Role.CUSTOMER, Role.STAFF, Role.ADMIN)
  @ApiOperation({
    summary: 'Xem trước phí hủy',
    description:
      cancellationPolicy +
      ' Kết quả chỉ tham khảo tại calculatedAt; phí được tính lại khi hủy thật.',
  })
  @ApiParam({
    name: 'id',
    format: 'uuid',
    example: bookingExample.id,
  })
  @ApiOkResponse({
    schema: {
      example: {
        bookingId: bookingExample.id,
        totalAmount: 100000,
        canCancel: true,
        cancellationFee: 75000,
        calculatedAt: '2026-12-02T10:00:00.000Z',
      },
    },
  })
  @ApiNotFoundResponse({
    description: 'Booking không tồn tại hoặc không thuộc CUSTOMER hiện tại',
  })
  cancellationPreview(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.bookingsService.cancellationPreview(
      id,
      request.user!,
    );
  }

  @Get(':id')
  @Roles(Role.CUSTOMER, Role.STAFF, Role.ADMIN)
  @ApiOperation({
    summary: 'Chi tiết booking',
    description:
      'CUSTOMER chỉ xem booking của mình. STAFF/ADMIN được xem booking theo ID.',
  })
  @ApiParam({
    name: 'id',
    format: 'uuid',
    example: bookingExample.id,
  })
  @ApiOkResponse({
    schema: { example: bookingExample },
  })
  @ApiNotFoundResponse({
    description: 'Booking không tồn tại hoặc không thuộc CUSTOMER hiện tại',
  })
  findBooking(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.bookingsService.findBooking(id, request.user!);
  }

  @Patch(':id/confirm')
  @Roles(Role.STAFF, Role.ADMIN)
  @ApiOperation({
    summary: 'Xác nhận booking',
    description:
      'Chỉ STAFF hoặc ADMIN. Chuyển PENDING thành CONFIRMED trước giờ bắt đầu, khi phòng và nhà cung cấp còn hoạt động, không trùng lịch khóa phòng. Kiểm tra trong cùng transaction.',
  })
  @ApiParam({
    name: 'id',
    format: 'uuid',
    example: bookingExample.id,
  })
  @ApiOkResponse({
    schema: {
      example: {
        ...bookingExample,
        status: BookingStatus.CONFIRMED,
      },
    },
  })
  @ApiNotFoundResponse({
    description: 'Không tìm thấy booking',
  })
  @ApiConflictResponse({
    description: 'INVALID_STATUS_TRANSITION; BOOKING_ALREADY_STARTED; ROOM_INACTIVE; PROVIDER_INACTIVE; ROOM_CLOSED; BOOKING_CAPACITY_EXCEEDED; OUTSIDE_OPENING_HOURS',
  })
  confirm(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.bookingsService.transition(
      id,
      BookingStatus.CONFIRMED,
      request.user!,
    );
  }

  @Patch(':id/reject')
  @Roles(Role.STAFF, Role.ADMIN)
  @ApiOperation({
    summary: 'Từ chối booking',
    description:
      'Chỉ STAFF hoặc ADMIN. Chuyển PENDING thành REJECTED. Bắt buộc có lý do.',
  })
  @ApiParam({
    name: 'id',
    format: 'uuid',
    example: bookingExample.id,
  })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['reason'],
      properties: {
        reason: {
          type: 'string',
          minLength: 1,
          maxLength: 1000,
          example: 'Phòng cần bảo trì',
        },
      },
    },
  })
  @ApiOkResponse({
    schema: {
      example: {
        ...bookingExample,
        status: BookingStatus.REJECTED,
        statusReason: 'Phòng cần bảo trì',
      },
    },
  })
  @ApiNotFoundResponse({
    description: 'Không tìm thấy booking',
  })
  @ApiConflictResponse({
    description: 'INVALID_STATUS_TRANSITION',
  })
  reject(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: BookingReasonDTO,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.bookingsService.transition(
      id,
      BookingStatus.REJECTED,
      request.user!,
      dto?.reason,
    );
  }

  @Patch(':id/cancel')
  @Roles(Role.CUSTOMER, Role.STAFF, Role.ADMIN)
  @ApiOperation({
    summary: 'Hủy booking và lưu phí hủy',
    description:
      cancellationPolicy +
      ' Lưu CANCELLED, cancellationFee, cancelledAt và statusReason. ' +
      'Chưa thu tiền thực tế.',
  })
  @ApiParam({
    name: 'id',
    format: 'uuid',
    example: bookingExample.id,
  })
  @ApiBody({
    required: false,
    schema: {
      type: 'object',
      properties: {
        reason: {
          type: 'string',
          nullable: true,
          maxLength: 1000,
          example: 'Thay đổi kế hoạch',
        },
      },
    },
  })
  @ApiOkResponse({
    schema: {
      example: {
        ...bookingExample,
        status: BookingStatus.CANCELLED,
        cancellationFee: 75000,
        cancelledAt: '2026-12-02T10:00:00.000Z',
        statusReason: 'Thay đổi kế hoạch',
      },
    },
  })
  @ApiNotFoundResponse({
    description: 'Booking không tồn tại hoặc không thuộc CUSTOMER hiện tại',
  })
  @ApiConflictResponse({
    description: 'INVALID_STATUS_TRANSITION hoặc CANCEL_NOT_ALLOWED',
  })
  cancel(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: BookingReasonDTO,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.bookingsService.transition(
      id,
      BookingStatus.CANCELLED,
      request.user!,
      dto?.reason,
    );
  }
}