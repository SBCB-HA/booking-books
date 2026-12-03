import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Test } from '@nestjs/testing';
import {
  BadRequestException,
  ConflictException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { getRepositoryToken } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';

import { AuthService } from './auth.service.js';
import { Role, User } from '../users/entities/user.entity.js';

describe('AuthService', () => {
  let service: AuthService;

  const password = 'Password123!';
  const passwordHash = bcrypt.hashSync(password, 4);

  const user = {
    id: 'user-1',
    name: 'Nguyễn Văn An',
    email: 'an@example.com',
    passwordHash,
    role: Role.CUSTOMER,
    isActive: true,
  };

  const users = {
    findOne: jest.fn<() => Promise<Partial<User> | null>>(),

    findOneBy: jest.fn<
      (where: { email?: string; id?: string }) => Promise<User | null>
    >(),

    create: jest.fn<(input: Partial<User>) => User>(),

    save: jest.fn<(input: User) => Promise<User>>(),

    increment: jest.fn<
      (where: { id: string }, property: string, value: number) => Promise<{ affected: number }>
    >(),
  };

  const jwtService = {
    signAsync: jest.fn<
      (payload: { sub: string; role: Role }) => Promise<string>
    >(),
  };

  beforeEach(async () => {
    users.findOne.mockReset();
    users.findOneBy.mockReset();
    users.create.mockReset();
    users.save.mockReset();
    users.increment.mockReset();
    jwtService.signAsync.mockReset();

    users.create.mockImplementation((input) =>
      Object.assign(new User(), input),
    );

    users.save.mockImplementation(async (input) => input);

    const module = await Test.createTestingModule({
      providers: [
        AuthService,
        {
          provide: getRepositoryToken(User),
          useValue: users,
        },
        {
          provide: JwtService,
          useValue: jwtService,
        },
      ],
    }).compile();

    service = module.get(AuthService);
  });

  describe('logoutAll', () => {
    it('tăng tokenVersion bằng một lệnh cập nhật nguyên tử', async () => {
      users.increment.mockResolvedValue({ affected: 1 });

      await expect(service.logoutAll(user.id)).resolves.toBeUndefined();
      expect(users.increment).toHaveBeenCalledWith(
        { id: user.id }, 'tokenVersion', 1,
      );
    });

    it('từ chối nếu tài khoản không còn tồn tại', async () => {
      users.increment.mockResolvedValue({ affected: 0 });
      await expect(service.logoutAll(user.id)).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('login', () => {
    it('đăng nhập đúng: tạo JWT và trả thông tin an toàn', async () => {
      users.findOne.mockResolvedValue({ ...user });
      jwtService.signAsync.mockResolvedValue('test-access-token');

      const result = await service.login({
        email: user.email,
        password,
      });

      expect(jwtService.signAsync).toHaveBeenCalledWith({
        sub: user.id,
        role: Role.CUSTOMER,
        ver: 0,
      });

      expect(result).toEqual({
        accessToken: 'test-access-token',
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
        },
      });

      expect(result.user).not.toHaveProperty('passwordHash');
    });

    it('sai mật khẩu: từ chối và không tạo JWT', async () => {
      users.findOne.mockResolvedValue({ ...user });

      await expect(
        service.login({
          email: user.email,
          password: 'WrongPassword!',
        }),
      ).rejects.toThrow(UnauthorizedException);

      expect(jwtService.signAsync).not.toHaveBeenCalled();
    });

    it('email không tồn tại: từ chối và không tạo JWT', async () => {
      users.findOne.mockResolvedValue(null);

      await expect(
        service.login({
          email: 'missing@example.com',
          password,
        }),
      ).rejects.toThrow(UnauthorizedException);

      expect(jwtService.signAsync).not.toHaveBeenCalled();
    });

    it('tài khoản bị khóa: từ chối dù mật khẩu đúng', async () => {
      users.findOne.mockResolvedValue({
        ...user,
        isActive: false,
      });

      await expect(
        service.login({
          email: user.email,
          password,
        }),
      ).rejects.toThrow(UnauthorizedException);

      expect(jwtService.signAsync).not.toHaveBeenCalled();
    });
  });

  describe('register', () => {
    it('chuẩn hóa email, băm mật khẩu và gán CUSTOMER', async () => {
      users.findOneBy.mockResolvedValue(null);

      const result = await service.register({
        name: 'Nguyễn Văn An',
        email: ' AN@Example.com ',
        password,
      });

      expect(users.findOneBy).toHaveBeenCalledWith({
        email: 'an@example.com',
      });

      expect(users.save).toHaveBeenCalledTimes(1);

      const savedUser = users.save.mock.calls[0]![0];

      expect(savedUser.id).toEqual(expect.any(String));
      expect(savedUser.email).toBe('an@example.com');
      expect(savedUser.role).toBe(Role.CUSTOMER);
      expect(savedUser.isActive).toBe(true);
      expect(savedUser.passwordHash).not.toBe(password);

      expect(
        await bcrypt.compare(password, savedUser.passwordHash),
      ).toBe(true);

      expect(result).toEqual({
        id: savedUser.id,
        name: 'Nguyễn Văn An',
        email: 'an@example.com',
        role: Role.CUSTOMER,
      });

      expect(result).not.toHaveProperty('passwordHash');
    });

    it('email đã tồn tại thì từ chối', async () => {
      users.findOneBy.mockResolvedValue(
        Object.assign(new User(), user),
      );

      await expect(
        service.register({
          name: 'Nguyễn Văn An',
          email: user.email,
          password,
        }),
      ).rejects.toThrow(ConflictException);

      expect(users.save).not.toHaveBeenCalled();
    });

    it('mật khẩu vượt 72 byte thì từ chối', async () => {
      await expect(
        service.register({
          name: 'Nguyễn Văn An',
          email: user.email,
          password: 'a'.repeat(73),
        }),
      ).rejects.toThrow(BadRequestException);

      expect(users.save).not.toHaveBeenCalled();
    });

    it('kiểm tra độ dài mật khẩu theo byte UTF-8', async () => {
      // 37 ký tự "á" chiếm 74 byte UTF-8.
      await expect(
        service.register({
          name: 'Nguyễn Văn An',
          email: user.email,
          password: 'á'.repeat(37),
        }),
      ).rejects.toThrow(BadRequestException);

      expect(users.save).not.toHaveBeenCalled();
    });
  });

  describe('getProfile', () => {
    it('trả thông tin user và không lộ passwordHash', async () => {
      users.findOneBy.mockResolvedValue(
        Object.assign(new User(), user),
      );

      const result = await service.getProfile(user.id);

      expect(users.findOneBy).toHaveBeenCalledWith({
        id: user.id,
      });

      expect(result).toEqual({
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      });

      expect(result).not.toHaveProperty('passwordHash');
    });

    it('user không tồn tại thì từ chối', async () => {
      users.findOneBy.mockResolvedValue(null);

      await expect(
        service.getProfile('missing-user'),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('tài khoản bị khóa thì từ chối', async () => {
      users.findOneBy.mockResolvedValue(
        Object.assign(new User(), user, {
          isActive: false,
        }),
      );

      await expect(
        service.getProfile(user.id),
      ).rejects.toThrow(UnauthorizedException);
    });
  });
});
