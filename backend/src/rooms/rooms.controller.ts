import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';

import { RoomsService } from './rooms.service.js';
import { CreateRoomDTO } from './dto/create-room.dto.js';
import { UpdateRoomDTO } from './dto/update-room.dto.js';
import { QueryRoomDTO } from './dto/query-room.dto.js';
import { RoomAvailabilityQueryDTO } from './dto/room-availability-query.dto.js';
import { SearchRoomDTO } from './dto/search-room.dto.js';
import { Roles } from '../auth/decorators/role-decorators.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles/roles.guard.js';
import { Role } from '../users/entities/user.entity.js';

const roomExample = {
  id: '03ed5d31-4010-4149-a027-a44117906c83',
  providerId: 'b31f69e9-ce8b-487e-a3e9-8826994e440c',
  name: 'Phòng họp A',
  description: 'Phòng họp có máy chiếu',
  capacity: 10,
  openTime: '08:00:00',
  closeTime: '22:00:00',
  imageUrl: null,
  isActive: true,
  createdAt: '2026-11-30T01:00:00.000Z',
  updatedAt: '2026-11-30T01:00:00.000Z',
};

const roomEditableProperties = {
  name: {
    type: 'string' as const,
    maxLength: 150,
    example: 'Phòng họp A',
  },
  description: {
    type: 'string' as const,
    nullable: true,
    example: 'Phòng họp có máy chiếu',
  },
  capacity: {
    type: 'integer' as const,
    minimum: 1,
    example: 10,
  },
  openTime: {
    type: 'string' as const,
    pattern: '^(?:[01]\\d|2[0-3]):(?:00|15|30|45)$',
    description: 'Giờ địa phương Asia/Ho_Chi_Minh, bước 15 phút',
    example: '08:00',
  },
  closeTime: {
    type: 'string' as const,
    pattern: '^(?:[01]\\d|2[0-3]):(?:00|15|30|45)$',
    description: 'Phải sau giờ mở; tối đa 23:45, không qua đêm',
    example: '22:00',
  },
  imageUrl: {
    type: 'string' as const,
    format: 'uri',
    nullable: true,
    example: 'https://example.com/room-a.jpg',
  },
};

@ApiTags('Rooms')
@Controller('rooms')
export class RoomsController {
  constructor(private readonly roomsService: RoomsService) {}

  @Get()
  @ApiOperation({
    summary: 'Danh sách phòng',
    description:
      'Chỉ trả phòng đang hoạt động thuộc Provider đang hoạt động. Mọi phòng dùng bảng giá chung theo thời lượng, không có giá theo giờ riêng.',
  })
  @ApiQuery({
    name: 'q',
    required: false,
    type: String,
    description: 'Tìm theo tên phòng',
    example: 'họp',
  })
  @ApiQuery({
    name: 'providerId',
    required: false,
    type: String,
    description: 'Lọc theo ID Provider dạng UUID',
  })
  @ApiQuery({
    name: 'minCapacity',
    required: false,
    schema: {
      type: 'integer',
      minimum: 1,
      maximum: 2147483647,
    },
    description: 'Sức chứa tối thiểu',
  })
  @ApiQuery({
    name: 'page',
    required: false,
    schema: {
      type: 'integer',
      minimum: 1,
      maximum: 1000000,
      default: 1,
    },
  })
  @ApiQuery({
    name: 'pageSize',
    required: false,
    schema: {
      type: 'integer',
      minimum: 1,
      maximum: 50,
      default: 10,
    },
  })
  @ApiQuery({
    name: 'sortBy',
    required: false,
    enum: ['name', 'createdAt', 'capacity'],
    description: 'Mặc định: createdAt',
  })
  @ApiQuery({
    name: 'sortOrder',
    required: false,
    enum: ['asc', 'desc'],
    description: 'Mặc định: desc',
  })
  @ApiOkResponse({
    description: 'Danh sách có phân trang',
    schema: {
      example: {
        items: [roomExample],
        page: 1,
        pageSize: 10,
        total: 1,
      },
    },
  })
  @ApiBadRequestResponse({
    description:
      'Query không hợp lệ; không hỗ trợ lọc hoặc sắp xếp theo giá giờ',
  })
  findAll(@Query() query: QueryRoomDTO) {
    return this.roomsService.findAll(query);
  }

  @Get('management')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.STAFF, Role.ADMIN)
  @ApiCookieAuth()
  @ApiOperation({
    summary: 'Danh sách phòng quản lý, gồm phòng ngừng hoạt động',
    description: 'Chỉ STAFF/ADMIN. Bao gồm phòng thuộc Provider ngừng hoạt động; hỗ trợ query và phân trang giống danh sách công khai.',
  })
  @ApiOkResponse({ schema: { example: { items: [roomExample], page: 1, pageSize: 10, total: 1 } } })
  @ApiUnauthorizedResponse({ description: 'Chưa đăng nhập' })
  @ApiForbiddenResponse({ description: 'Chỉ STAFF hoặc ADMIN' })
  findForManagement(@Query() query: QueryRoomDTO) {
    return this.roomsService.findForManagement(query);
  }

  @Get('search')
  @ApiOperation({ summary: 'Tìm phòng trống theo khung giờ và vị trí tùy chọn' })
  @ApiQuery({ name: 'startAt', required: true, description: 'ISO 8601 có múi giờ, ví dụ 2026-12-08T09:00:00+07:00' })
  @ApiQuery({ name: 'endAt', required: true, description: 'ISO 8601 có múi giờ' })
  @ApiQuery({ name: 'minCapacity', required: false, type: Number })
  @ApiQuery({ name: 'latitude', required: false, type: Number, description: 'Vĩ độ điểm tìm kiếm (−90…90); gửi cùng longitude' })
  @ApiQuery({ name: 'longitude', required: false, type: Number, description: 'Kinh độ điểm tìm kiếm (−180…180); gửi cùng latitude' })
  @ApiOkResponse({ description: 'Tất cả phòng trống phù hợp; khi có vị trí, sắp xếp theo khoảng cách đường chim bay (distanceKm) từ gần đến xa, không loại phòng vì khoảng cách' })
  @ApiBadRequestResponse({ description: 'Khung giờ hoặc vị trí không hợp lệ' })
  search(@Query() query: SearchRoomDTO) {
    return this.roomsService.searchAvailable(query);
  }

  @Get(':id/availability')
  @ApiOperation({
    summary: 'Xem lịch phòng trong một ngày',
    description:
      'Trả giờ mở cửa và các khoảng bị giữ bởi Booking hoặc RoomBlock. Không bao gồm thông tin khách hàng.',
  })
  @ApiParam({
    name: 'id',
    format: 'uuid',
    example: roomExample.id,
  })
  @ApiQuery({
    name: 'date',
    required: true,
    type: String,
    description: 'Ngày địa phương dạng YYYY-MM-DD',
    example: '2026-12-03',
  })
  @ApiOkResponse({
    schema: {
      example: {
        roomId: roomExample.id,
        date: '2026-12-03',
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
          {
            type: 'ROOM_BLOCK',
            startAt: '2026-12-03T07:00:00.000Z',
            endAt: '2026-12-03T09:00:00.000Z',
            reason: 'Bảo trì máy chiếu',
          },
        ],
      },
    },
  })
  @ApiBadRequestResponse({
    description: 'ID hoặc ngày không hợp lệ',
  })
  @ApiNotFoundResponse({
    description: 'Phòng hoặc Provider không còn hoạt động',
  })
  availability(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Query() query: RoomAvailabilityQueryDTO,
  ) {
    return this.roomsService.availability(id, query.date);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Chi tiết phòng đang hoạt động' })
  @ApiParam({
    name: 'id',
    format: 'uuid',
    example: roomExample.id,
  })
  @ApiOkResponse({
    schema: { example: roomExample },
  })
  @ApiBadRequestResponse({
    description: 'ID không đúng dạng UUID',
  })
  @ApiNotFoundResponse({
    description: 'Phòng hoặc Provider không còn hoạt động',
  })
  findRoom(
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.roomsService.findRoom(id);
  }

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.STAFF, Role.ADMIN)
  @ApiCookieAuth()
  @ApiOperation({
    summary: 'Tạo phòng',
    description: 'Chỉ STAFF hoặc ADMIN. Provider phải hoạt động.',
  })
  @ApiBody({
    schema: {
      type: 'object',
      required: [
        'providerId',
        'name',
        'capacity',
        'openTime',
        'closeTime',
      ],
      properties: {
        providerId: {
          type: 'string',
          format: 'uuid',
          description: 'ID Provider đang hoạt động',
          example: roomExample.providerId,
        },
        ...roomEditableProperties,
      },
    },
  })
  @ApiCreatedResponse({
    description: 'Tạo phòng thành công',
    schema: { example: roomExample },
  })
  @ApiBadRequestResponse({
    description: 'Body, sức chứa hoặc giờ mở cửa không hợp lệ',
  })
  @ApiUnauthorizedResponse({
    description: 'Chưa đăng nhập hoặc phiên không hợp lệ',
  })
  @ApiForbiddenResponse({
    description: 'Không có quyền STAFF hoặc ADMIN',
  })
  @ApiNotFoundResponse({
    description: 'Không tìm thấy Provider',
  })
  @ApiConflictResponse({
    description: 'Provider đã ngừng hoạt động',
  })
  createRoom(@Body() dto: CreateRoomDTO) {
    return this.roomsService.createRoom(dto);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.STAFF, Role.ADMIN)
  @ApiCookieAuth()
  @ApiOperation({
    summary: 'Cập nhật phòng',
    description:
      'Chỉ STAFF hoặc ADMIN. Gửi ít nhất một trường. Có thể xóa description hoặc imageUrl bằng null. Không đổi providerId. Thay đổi sức chứa/giờ mở cửa làm booking PENDING hoặc CONFIRMED chưa kết thúc không hợp lệ sẽ bị từ chối (409).',
  })
  @ApiParam({
    name: 'id',
    format: 'uuid',
    example: roomExample.id,
  })
  @ApiBody({
    schema: {
      type: 'object',
      minProperties: 1,
      properties: roomEditableProperties,
      example: {
        name: 'Phòng họp A cập nhật',
        capacity: 15,
      },
    },
  })
  @ApiOkResponse({
    description: 'Thông tin phòng sau khi cập nhật',
    schema: {
      example: {
        ...roomExample,
        name: 'Phòng họp A cập nhật',
        capacity: 15,
      },
    },
  })
  @ApiBadRequestResponse({
    description: 'ID, body hoặc giờ mở cửa không hợp lệ',
  })
  @ApiUnauthorizedResponse({
    description: 'Chưa đăng nhập hoặc phiên không hợp lệ',
  })
  @ApiForbiddenResponse({
    description: 'Không có quyền STAFF hoặc ADMIN',
  })
  @ApiNotFoundResponse({
    description: 'Không tìm thấy phòng hoặc Provider',
  })
  @ApiConflictResponse({
    description: 'Phòng hoặc Provider đã ngừng hoạt động; ROOM_CHANGE_CONFLICTS_WITH_BOOKINGS: thay đổi ảnh hưởng booking còn hiệu lực',
  })
  updateRoom(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateRoomDTO,
  ) {
    return this.roomsService.updateRoom(id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.STAFF, Role.ADMIN)
  @ApiCookieAuth()
  @ApiOperation({
    summary: 'Xóa mềm phòng',
    description:
      'Chỉ STAFF hoặc ADMIN. Đổi isActive thành false, giữ dữ liệu trong DB.',
  })
  @ApiParam({
    name: 'id',
    format: 'uuid',
    example: roomExample.id,
  })
  @ApiNoContentResponse({
    description: 'Xóa mềm thành công, không trả body',
  })
  @ApiBadRequestResponse({
    description: 'ID không đúng dạng UUID',
  })
  @ApiUnauthorizedResponse({
    description: 'Chưa đăng nhập hoặc phiên không hợp lệ',
  })
  @ApiForbiddenResponse({
    description: 'Không có quyền STAFF hoặc ADMIN',
  })
  @ApiNotFoundResponse({
    description: 'Không tìm thấy phòng',
  })
  async deleteRoom(
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<void> {
    await this.roomsService.deleteRoom(id);
  }
}
