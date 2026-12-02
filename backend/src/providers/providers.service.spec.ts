import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import type { EntityManager, Repository } from 'typeorm';

import { ProvidersService } from './providers.service.js';
import { Provider } from './entities/providers.entity.js';
import { CreateProviderDTO } from './dto/create-provider.dto.js';
import { QueryProviderDTO } from './dto/query-provider.dto.js';

describe('ProvidersService', () => {
  let service: ProvidersService;

  const queryBuilder = {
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
      () => Promise<[Provider[], number]>
    >(),
  };

  const transactionRepository = {
    findOne: jest.fn<Repository<Provider>['findOne']>(),
    findOneBy: jest.fn<Repository<Provider>['findOneBy']>(),
    update: jest.fn<Repository<Provider>['update']>(),
    findOneByOrFail: jest.fn<Repository<Provider>['findOneByOrFail']>(),
  };

  const manager = {
    getRepository: jest.fn<
      (entity: typeof Provider) => typeof transactionRepository
    >(),
  };

  const transaction = jest.fn<
    (
      work: (manager: EntityManager) => Promise<Provider>,
    ) => Promise<Provider>
  >();

  const repository = {
    createQueryBuilder: jest.fn<
      (alias: string) => typeof queryBuilder
    >(),
    findOneBy: jest.fn<Repository<Provider>['findOneBy']>(),
    create: jest.fn<(input: Partial<Provider>) => Provider>(),
    save: jest.fn<(input: Provider) => Promise<Provider>>(),
    update: jest.fn<Repository<Provider>['update']>(),
    manager: {
      transaction,
    },
  };

  function createDTO(): CreateProviderDTO {
    return Object.assign(new CreateProviderDTO(), {
      name: 'Trung tâm ABC',
      email: ' CONTACT@ABC.COM ',
      phone: ' 0901234567 ',
      description: 'Cung cấp phòng họp',
      address: '123 Nguyễn Huệ',
    });
  }

  function createProvider(): Provider {
    return Object.assign(new Provider(), {
      id: 'provider-1',
      name: 'Trung tâm ABC',
      email: 'contact@abc.com',
      phone: '0901234567',
      description: null,
      address: '123 Nguyễn Huệ',
      isActive: true,
    });
  }

  beforeEach(() => {
    jest.resetAllMocks();

    repository.createQueryBuilder.mockReturnValue(queryBuilder);

    [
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

    repository.create.mockImplementation((input) =>
      Object.assign(new Provider(), input),
    );

    repository.save.mockImplementation(async (input) => input);

    manager.getRepository.mockReturnValue(transactionRepository);

    transaction.mockImplementation(async (work) =>
      work(manager as unknown as EntityManager),
    );

    transactionRepository.findOne.mockResolvedValue(createProvider());
    transactionRepository.findOneBy.mockResolvedValue(null);

    service = new ProvidersService(
      repository as unknown as Repository<Provider>,
    );
  });

  describe('findAll', () => {
    it('mặc định chỉ lấy Provider hoạt động và sắp xếp mới nhất', async () => {
      const provider = createProvider();
      const query = new QueryProviderDTO();

      queryBuilder.getManyAndCount.mockResolvedValue([
        [provider],
        1,
      ]);

      const result = await service.findAll(query);

      expect(repository.createQueryBuilder)
        .toHaveBeenCalledWith('provider');

      expect(queryBuilder.where).toHaveBeenCalledWith(
        'provider.isActive = :active',
        { active: true },
      );

      expect(queryBuilder.andWhere).not.toHaveBeenCalled();

      expect(queryBuilder.orderBy).toHaveBeenCalledWith(
        'provider.createdAt',
        'DESC',
      );

      expect(queryBuilder.addOrderBy).toHaveBeenCalledWith(
        'provider.id',
        'ASC',
      );

      expect(queryBuilder.skip).toHaveBeenCalledWith(0);
      expect(queryBuilder.take).toHaveBeenCalledWith(query.pageSize);

      expect(result).toEqual({
        items: [provider],
        page: query.page,
        pageSize: query.pageSize,
        total: 1,
      });
    });

    it('tìm tên, sắp xếp tăng dần và tính đúng vị trí trang', async () => {
      const provider = createProvider();

      const query = Object.assign(new QueryProviderDTO(), {
        q: 'ABC',
        sortBy: 'name',
        sortOrder: 'asc',
        page: 3,
        pageSize: 5,
      });

      queryBuilder.getManyAndCount.mockResolvedValue([
        [provider],
        11,
      ]);

      const result = await service.findAll(query);

      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        'provider.name ILIKE :keyword',
        { keyword: '%ABC%' },
      );

      expect(queryBuilder.orderBy).toHaveBeenCalledWith(
        'provider.name',
        'ASC',
      );

      expect(queryBuilder.skip).toHaveBeenCalledWith(10);
      expect(queryBuilder.take).toHaveBeenCalledWith(5);

      expect(result).toEqual({
        items: [provider],
        page: 3,
        pageSize: 5,
        total: 11,
      });
    });

    it('không có kết quả thì trả danh sách rỗng và total bằng 0', async () => {
      const query = new QueryProviderDTO();

      queryBuilder.getManyAndCount.mockResolvedValue([[], 0]);

      await expect(
        service.findAll(query),
      ).resolves.toEqual({
        items: [],
        page: query.page,
        pageSize: query.pageSize,
        total: 0,
      });
    });
  });

  describe('findProvider', () => {
    it('trả Provider đang hoạt động', async () => {
      const provider = createProvider();
      repository.findOneBy.mockResolvedValue(provider);

      const result = await service.findProvider(provider.id);

      expect(repository.findOneBy).toHaveBeenCalledWith({
        id: provider.id,
        isActive: true,
      });

      expect(result).toEqual(provider);
    });

    it('không tìm thấy Provider hoạt động thì từ chối', async () => {
      repository.findOneBy.mockResolvedValue(null);

      await expect(
        service.findProvider('missing-provider'),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('createProvider', () => {
    it('chuẩn hóa email, phone và tạo Provider hoạt động', async () => {
      repository.findOneBy.mockResolvedValue(null);

      const dto = createDTO();
      const result = await service.createProvider(dto);

      expect(repository.findOneBy).toHaveBeenCalledWith([
        { email: 'contact@abc.com' },
        { phone: '0901234567' },
      ]);

      expect(repository.create).toHaveBeenCalledWith({
        id: expect.any(String),
        name: dto.name,
        email: 'contact@abc.com',
        phone: '0901234567',
        description: dto.description,
        address: dto.address,
        isActive: true,
      });

      expect(repository.save).toHaveBeenCalledTimes(1);

      expect(result).toEqual(
        expect.objectContaining({
          id: expect.any(String),
          name: dto.name,
          email: 'contact@abc.com',
          phone: '0901234567',
          isActive: true,
        }),
      );
    });

    it('email hoặc phone đã có thì từ chối trước khi lưu', async () => {
      repository.findOneBy.mockResolvedValue(createProvider());

      await expect(
        service.createProvider(createDTO()),
      ).rejects.toThrow(ConflictException);

      expect(repository.create).not.toHaveBeenCalled();
      expect(repository.save).not.toHaveBeenCalled();
    });

    it('DB báo vi phạm unique thì chuyển thành ConflictException', async () => {
      repository.findOneBy.mockResolvedValue(null);

      const driverError = Object.assign(
        new Error('duplicate key value'),
        { code: '23505' },
      );

      repository.save.mockRejectedValue(
        new QueryFailedError(
          'INSERT INTO "Providers" ...',
          [],
          driverError,
        ),
      );

      await expect(
        service.createProvider(createDTO()),
      ).rejects.toThrow(ConflictException);
    });

    it('lỗi DB khác thì giữ nguyên lỗi', async () => {
      repository.findOneBy.mockResolvedValue(null);

      const error = new Error('Database connection failed');
      repository.save.mockRejectedValue(error);

      await expect(
        service.createProvider(createDTO()),
      ).rejects.toBe(error);
    });
  });

  describe('updateProvider', () => {
    it('chỉ cập nhật trường được gửi và trả dữ liệu mới', async () => {
      const updated = Object.assign(createProvider(), {
        name: 'Tên mới',
      });

      transactionRepository.findOneByOrFail.mockResolvedValue(updated);

      const result = await service.updateProvider(
        { name: 'Tên mới' },
        'provider-1',
      );

      expect(transaction).toHaveBeenCalledTimes(1);
      expect(manager.getRepository).toHaveBeenCalledWith(Provider);

      expect(transactionRepository.findOne).toHaveBeenCalledWith({
        where: { id: 'provider-1' },
        lock: { mode: 'pessimistic_write' },
      });

      expect(transactionRepository.update).toHaveBeenCalledWith(
        { id: 'provider-1' },
        { name: 'Tên mới' },
      );

      expect(transactionRepository.findOneByOrFail)
        .toHaveBeenCalledWith({ id: 'provider-1' });

      expect(result).toEqual(updated);
    });

    it('body rỗng thì từ chối trước khi mở transaction', async () => {
      await expect(
        service.updateProvider({}, 'provider-1'),
      ).rejects.toThrow(BadRequestException);

      expect(transaction).not.toHaveBeenCalled();
    });

    it('ID không tồn tại thì từ chối', async () => {
      transactionRepository.findOne.mockResolvedValue(null);

      await expect(
        service.updateProvider(
          { name: 'Tên mới' },
          'missing-provider',
        ),
      ).rejects.toThrow(NotFoundException);

      expect(transactionRepository.update).not.toHaveBeenCalled();
    });

    it('email thuộc Provider khác thì từ chối', async () => {
      transactionRepository.findOneBy.mockResolvedValue(
        Object.assign(new Provider(), {
          id: 'other-provider',
          email: 'used@example.com',
        }),
      );

      await expect(
        service.updateProvider(
          { email: ' USED@EXAMPLE.COM ' },
          'provider-1',
        ),
      ).rejects.toThrow(ConflictException);

      expect(transactionRepository.findOneBy).toHaveBeenCalledWith({
        email: 'used@example.com',
      });

      expect(transactionRepository.update).not.toHaveBeenCalled();
    });

    it('phone thuộc Provider khác thì từ chối', async () => {
      transactionRepository.findOneBy.mockResolvedValue(
        Object.assign(new Provider(), {
          id: 'other-provider',
          phone: '0999999999',
        }),
      );

      await expect(
        service.updateProvider(
          { phone: ' 0999999999 ' },
          'provider-1',
        ),
      ).rejects.toThrow(ConflictException);

      expect(transactionRepository.findOneBy).toHaveBeenCalledWith({
        phone: '0999999999',
      });

      expect(transactionRepository.update).not.toHaveBeenCalled();
    });
  });

  describe('deleteProvider', () => {
    it('xóa mềm bằng cách cập nhật isActive thành false', async () => {
      repository.update.mockResolvedValue({
        affected: 1,
        raw: [],
        generatedMaps: [],
      });

      await expect(
        service.deleteProvider('provider-1'),
      ).resolves.toBeUndefined();

      expect(repository.update).toHaveBeenCalledWith(
        { id: 'provider-1' },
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
        service.deleteProvider('missing-provider'),
      ).rejects.toThrow(NotFoundException);
    });
  });
});