import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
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

import { ProvidersService } from './providers.service.js';
import { CreateProviderDTO } from './dto/create-provider.dto.js';
import { UpdateProviderDTO } from './dto/update-provider.dto.js';
import { QueryProviderDTO } from './dto/query-provider.dto.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles/roles.guard.js';
import { Roles } from '../auth/decorators/role-decorators.js';
import { Role } from '../users/entities/user.entity.js';

const providerExample = {
  id: 'b31f69e9-ce8b-487e-a3e9-8826994e440c',
  name: 'Trung tâm ABC',
  email: 'contact@abc.com',
  phone: '0901234567',
  description: 'Cung cấp phòng họp',
  address: '123 Nguyễn Huệ, TP.HCM',
  isActive: true,
  createdAt: '2026-11-29T10:00:00.000Z',
  updatedAt: '2026-11-29T10:00:00.000Z',
};

const providerBodyProperties = {
  name: {
    maxLength: 150,
    type: 'string' as const,
    example: 'Trung tâm ABC',
  },
  email: {
    maxLength: 254,
    type: 'string' as const,
    format: 'email',
    example: 'contact@abc.com',
  },
  phone: {
    maxLength: 20,
    type: 'string' as const,
    example: '0901234567',
  },
  description: {
    maxLength: 2000,
    type: 'string' as const,
    nullable: true,
    example: 'Cung cấp phòng họp',
  },
  address: {
    maxLength: 300,
    type: 'string' as const,
    example: '123 Nguyễn Huệ, TP.HCM',
  },
};

@ApiTags('Providers')
@Controller('providers')
export class ProvidersController {
  constructor(
    private readonly providerService: ProvidersService,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'Danh sách Provider',
    description:
      'Chỉ trả Provider đang hoạt động. Hỗ trợ tìm tên, sắp xếp và phân trang.',
  })
  @ApiQuery({
    name: 'q',
    required: false,
    type: String,
    description: 'Từ khóa tìm trong tên Provider',
    example: 'ABC',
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
    enum: ['name', 'createdAt'],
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
        items: [providerExample],
        page: 1,
        pageSize: 10,
        total: 1,
      },
    },
  })
  @ApiBadRequestResponse({
    description: 'Tham số lọc, sắp xếp hoặc phân trang không hợp lệ',
  })
  findAll(@Query() query: QueryProviderDTO) {
    return this.providerService.findAll(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Chi tiết Provider đang hoạt động' })
  @ApiParam({
    name: 'id',
    description: 'ID Provider',
    example: providerExample.id,
  })
  @ApiOkResponse({
    schema: { example: providerExample },
  })
  @ApiNotFoundResponse({
    description: 'Provider không tồn tại hoặc đã ngừng hoạt động',
  })
  findId(@Param('id') id: string) {
    return this.providerService.findProvider(id);
  }

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.STAFF, Role.ADMIN)
  @ApiCookieAuth()
  @ApiOperation({
    summary: 'Tạo Provider',
    description: 'Chỉ STAFF hoặc ADMIN được thực hiện.',
  })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['name', 'email', 'phone', 'address'],
      properties: providerBodyProperties,
    },
  })
  @ApiCreatedResponse({
    description: 'Tạo thành công',
    schema: { example: providerExample },
  })
  @ApiBadRequestResponse({
    description: 'Body không hợp lệ',
  })
  @ApiUnauthorizedResponse({
    description: 'Chưa đăng nhập hoặc phiên đăng nhập không hợp lệ',
  })
  @ApiForbiddenResponse({
    description: 'Không có quyền STAFF hoặc ADMIN',
  })
  @ApiConflictResponse({
    description: 'Email hoặc số điện thoại đã được sử dụng',
  })
  create(@Body() dto: CreateProviderDTO) {
    return this.providerService.createProvider(dto);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.STAFF, Role.ADMIN)
  @ApiCookieAuth()
  @ApiOperation({
    summary: 'Cập nhật Provider',
    description:
      'Chỉ STAFF hoặc ADMIN. Gửi ít nhất một trường; chỉ description được nhận null.',
  })
  @ApiParam({
    name: 'id',
    example: providerExample.id,
  })
  @ApiBody({
    schema: {
      type: 'object',
      minProperties: 1,
      properties: providerBodyProperties,
      example: {
        name: 'Trung tâm ABC cập nhật',
        description: 'Bổ sung phòng họp mới',
      },
    },
  })
  @ApiOkResponse({
    description: 'Thông tin sau khi cập nhật',
    schema: {
      example: {
        ...providerExample,
        name: 'Trung tâm ABC cập nhật',
      },
    },
  })
  @ApiBadRequestResponse({
    description: 'Body rỗng hoặc dữ liệu không hợp lệ',
  })
  @ApiUnauthorizedResponse({
    description: 'Chưa đăng nhập hoặc phiên đăng nhập không hợp lệ',
  })
  @ApiForbiddenResponse({
    description: 'Không có quyền STAFF hoặc ADMIN',
  })
  @ApiNotFoundResponse({
    description: 'Không tìm thấy Provider',
  })
  @ApiConflictResponse({
    description: 'Email hoặc số điện thoại đã được sử dụng',
  })
  updateProvider(
    @Param('id') id: string,
    @Body() dto: UpdateProviderDTO,
  ) {
    return this.providerService.updateProvider(dto, id);
  }

  @Delete(':id')
  @HttpCode(204)
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.STAFF, Role.ADMIN)
  @ApiCookieAuth()
  @ApiOperation({
    summary: 'Xóa mềm Provider',
    description:
      'Chỉ STAFF hoặc ADMIN. Cập nhật isActive thành false, giữ dữ liệu trong DB.',
  })
  @ApiParam({
    name: 'id',
    example: providerExample.id,
  })
  @ApiNoContentResponse({
    description: 'Xóa mềm thành công, không có response body',
  })
  @ApiUnauthorizedResponse({
    description: 'Chưa đăng nhập hoặc phiên đăng nhập không hợp lệ',
  })
  @ApiForbiddenResponse({
    description: 'Không có quyền STAFF hoặc ADMIN',
  })
  @ApiNotFoundResponse({
    description: 'Không tìm thấy Provider',
  })
  async deleteProvider(
    @Param('id') id: string,
  ): Promise<void> {
    await this.providerService.deleteProvider(id);
  }
}