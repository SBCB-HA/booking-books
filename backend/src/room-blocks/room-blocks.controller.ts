import {
  Body,
  Controller,
  Delete,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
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
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';

import { Roles } from '../auth/decorators/role-decorators.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles/roles.guard.js';
import { Role } from '../users/entities/user.entity.js';
import { CreateRoomBlockDTO } from './dto/create-room-block.dto.js';
import { RoomBlocksService } from './room-blocks.service.js';

const roomIdExample = '03ed5d31-4010-4149-a027-a44117906c83';
const blockIdExample = '228298c1-1443-4813-92c6-4d582450511c';

@ApiTags('RoomBlocks')
@ApiCookieAuth()
@ApiUnauthorizedResponse({
  description: 'Chưa đăng nhập hoặc phiên đăng nhập không hợp lệ',
})
@ApiForbiddenResponse({
  description: 'Không có quyền STAFF hoặc ADMIN',
})
@Controller('rooms/:roomId/blocks')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.STAFF, Role.ADMIN)
export class RoomBlocksController {
  constructor(
    private readonly roomBlocksService: RoomBlocksService,
  ) {}

  @Post()
  @ApiOperation({
    summary: 'Đóng phòng trong một khoảng thời gian',
    description:
      'Chỉ STAFF hoặc ADMIN. Chặn booking mới giao với khoảng đóng; booking đã tồn tại giữ nguyên. Các khoảng đóng được phép chồng nhau.',
  })
  @ApiParam({
    name: 'roomId',
    format: 'uuid',
    description: 'ID phòng đang hoạt động',
    example: roomIdExample,
  })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['startAt', 'endAt'],
      properties: {
        startAt: {
          type: 'string',
          format: 'date-time',
          description:
            'Thời điểm bắt đầu, bắt buộc có múi giờ và đúng bước 15 phút',
          example: '2026-12-03T14:00:00+07:00',
        },
        endAt: {
          type: 'string',
          format: 'date-time',
          description:
            'Phải sau startAt, có múi giờ và đúng bước 15 phút',
          example: '2026-12-03T16:00:00+07:00',
        },
        reason: {
          type: 'string',
          nullable: true,
          maxLength: 1000,
          description: 'Lý do đóng phòng, không bắt buộc',
          example: 'Bảo trì máy lạnh',
        },
      },
    },
  })
  @ApiCreatedResponse({
    description: 'Tạo khoảng đóng thành công',
    schema: {
      example: {
        id: blockIdExample,
        roomId: roomIdExample,
        startAt: '2026-12-03T07:00:00.000Z',
        endAt: '2026-12-03T09:00:00.000Z',
        reason: 'Bảo trì máy lạnh',
        createdAt: '2026-11-30T01:00:00.000Z',
      },
    },
  })
  @ApiBadRequestResponse({
    description:
      'ID hoặc body không hợp lệ; thiếu múi giờ; lệch bước 15 phút; endAt không sau startAt',
  })
  @ApiNotFoundResponse({
    description: 'Không tìm thấy phòng',
  })
  @ApiConflictResponse({
    description: 'Phòng đã ngừng hoạt động',
  })
  createRoomBlock(
    @Param('roomId', new ParseUUIDPipe()) roomId: string,
    @Body() dto: CreateRoomBlockDTO,
  ) {
    return this.roomBlocksService.createRoomBlock(roomId, dto);
  }

  @Delete(':blockId')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Xóa khoảng đóng phòng',
    description:
      'Chỉ STAFF hoặc ADMIN. Xóa hẳn RoomBlock theo đúng phòng. Các booking và khoảng đóng khác vẫn giữ nguyên.',
  })
  @ApiParam({
    name: 'roomId',
    format: 'uuid',
    description: 'ID phòng chứa khoảng đóng',
    example: roomIdExample,
  })
  @ApiParam({
    name: 'blockId',
    format: 'uuid',
    description: 'ID khoảng đóng cần xóa',
    example: blockIdExample,
  })
  @ApiNoContentResponse({
    description: 'Xóa thành công, không trả response body',
  })
  @ApiBadRequestResponse({
    description: 'roomId hoặc blockId không đúng dạng UUID',
  })
  @ApiNotFoundResponse({
    description:
      'Phòng không tồn tại, khoảng đóng không tồn tại hoặc không thuộc phòng này',
  })
  async deleteRoomBlock(
    @Param('roomId', new ParseUUIDPipe()) roomId: string,
    @Param('blockId', new ParseUUIDPipe()) blockId: string,
  ): Promise<void> {
    await this.roomBlocksService.deleteRoomBlock(roomId, blockId);
  }
}