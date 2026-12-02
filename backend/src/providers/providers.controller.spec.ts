import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Test } from '@nestjs/testing';
import {
  ConflictException,
  NotFoundException,
} from '@nestjs/common';

import { ProvidersController } from './providers.controller.js';
import { ProvidersService } from './providers.service.js';
import { Provider } from './entities/providers.entity.js';
import { CreateProviderDTO } from './dto/create-provider.dto.js';
import { QueryProviderDTO } from './dto/query-provider.dto.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles/roles.guard.js';

describe('ProvidersController', () => {
  let controller: ProvidersController;

  const service = {
    findAll: jest.fn<ProvidersService['findAll']>(),
    findProvider: jest.fn<ProvidersService['findProvider']>(),
    createProvider: jest.fn<ProvidersService['createProvider']>(),
    updateProvider: jest.fn<ProvidersService['updateProvider']>(),
    deleteProvider: jest.fn<ProvidersService['deleteProvider']>(),
  };

  function createProvider(): Provider {
    return Object.assign(new Provider(), {
      id: 'provider-1',
      name: 'Trung tâm ABC',
      email: 'contact@abc.com',
      phone: '0901234567',
      description: 'Cung cấp phòng họp',
      address: '123 Nguyễn Huệ',
      isActive: true,
      createdAt: new Date('2026-11-29T10:00:00Z'),
      updatedAt: new Date('2026-11-29T10:00:00Z'),
    });
  }

  beforeEach(async () => {
    jest.resetAllMocks();

    const module = await Test.createTestingModule({
      controllers: [ProvidersController],
      providers: [
        {
          provide: ProvidersService,
          useValue: service,
        },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(RolesGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get(ProvidersController);
  });

  it('findAll: chuyển query vào service và trả danh sách phân trang', async () => {
    const query = Object.assign(new QueryProviderDTO(), {
      q: 'ABC',
      page: 2,
      pageSize: 5,
      sortBy: 'name',
      sortOrder: 'asc',
    });

    const result = {
      items: [createProvider()],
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

  it('findId: chuyển ID vào service và trả Provider', async () => {
    const provider = createProvider();

    service.findProvider.mockResolvedValue(provider);

    await expect(
      controller.findId(provider.id),
    ).resolves.toEqual(provider);

    expect(service.findProvider).toHaveBeenCalledWith(provider.id);
  });

  it('findId: giữ nguyên lỗi không tìm thấy từ service', async () => {
    service.findProvider.mockRejectedValue(
      new NotFoundException('Không tìm thấy Provider'),
    );

    await expect(
      controller.findId('missing-provider'),
    ).rejects.toThrow(NotFoundException);
  });

  it('create: chuyển DTO vào service và trả Provider mới', async () => {
    const dto = Object.assign(new CreateProviderDTO(), {
      name: 'Trung tâm ABC',
      email: 'contact@abc.com',
      phone: '0901234567',
      description: 'Cung cấp phòng họp',
      address: '123 Nguyễn Huệ',
    });

    const provider = createProvider();

    service.createProvider.mockResolvedValue(provider);

    await expect(
      controller.create(dto),
    ).resolves.toEqual(provider);

    expect(service.createProvider).toHaveBeenCalledWith(dto);
  });

  it('create: giữ nguyên lỗi trùng email hoặc phone từ service', async () => {
    const dto = Object.assign(new CreateProviderDTO(), {
      name: 'Trung tâm ABC',
      email: 'contact@abc.com',
      phone: '0901234567',
      address: '123 Nguyễn Huệ',
    });

    service.createProvider.mockRejectedValue(
      new ConflictException('Email hoặc số điện thoại đã được sử dụng'),
    );

    await expect(
      controller.create(dto),
    ).rejects.toThrow(ConflictException);
  });

  it('updateProvider: chuyển đúng DTO và ID vào service', async () => {
    const dto = {
      name: 'Trung tâm ABC cập nhật',
    };

    const updated = Object.assign(createProvider(), dto);

    service.updateProvider.mockResolvedValue(updated);

    await expect(
      controller.updateProvider('provider-1', dto),
    ).resolves.toEqual(updated);

    expect(service.updateProvider).toHaveBeenCalledWith(
      dto,
      'provider-1',
    );
  });

  it('deleteProvider: gọi service xóa mềm và không trả body', async () => {
    service.deleteProvider.mockResolvedValue(undefined);

    await expect(
      controller.deleteProvider('provider-1'),
    ).resolves.toBeUndefined();

    expect(service.deleteProvider).toHaveBeenCalledWith(
      'provider-1',
    );
  });
});