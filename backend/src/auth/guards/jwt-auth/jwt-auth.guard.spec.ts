import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Test } from '@nestjs/testing';
import { UnauthorizedException } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { getRepositoryToken } from '@nestjs/typeorm';

import { JwtAuthGuard } from './jwt-auth.guard.js';
import { Role, User } from '../../../users/entities/user.entity.js';

describe('JwtAuthGuard', () => {
  let guard: JwtAuthGuard;

  let request: {
    cookies?: { access_token?: unknown };
    user?: { sub: string; role: Role };
  };

  let context: ExecutionContext;

  const jwtService = {
    verifyAsync: jest.fn<
      (
        token: string,
        options: { algorithms: string[] },
      ) => Promise<{ sub?: unknown; role?: Role }>
    >(),
  };
const users = {
  findOne: jest.fn<
    (options: {
      where: { id: string };
      select: {
        id: boolean;
        role: boolean;
        isActive: boolean;
        tokenVersion: boolean;
      };
    }) => Promise<Partial<User> | null>
  >(),
};
  beforeEach(async () => {
    jwtService.verifyAsync.mockReset();
    users.findOne.mockReset();

    request = {
      cookies: {
        access_token: 'test-token',
      },
    };

    context = {
      switchToHttp: () => ({
        getRequest: () => request,
      }),
    } as unknown as ExecutionContext;

    const module = await Test.createTestingModule({
      providers: [
        JwtAuthGuard,
        {
          provide: JwtService,
          useValue: jwtService,
        },
        {
          provide: getRepositoryToken(User),
          useValue: users,
        },
      ],
    }).compile();

    guard = module.get(JwtAuthGuard);
  });

  it('không có cookie thì từ chối', async () => {
    request.cookies = undefined;

    await expect(
      guard.canActivate(context),
    ).rejects.toThrow(UnauthorizedException);

    expect(jwtService.verifyAsync).not.toHaveBeenCalled();
    expect(users.findOne).not.toHaveBeenCalled();
  });

  it('cookie không phải chuỗi thì từ chối', async () => {
    request.cookies = {
      access_token: 123,
    };

    await expect(
      guard.canActivate(context),
    ).rejects.toThrow(UnauthorizedException);

    expect(jwtService.verifyAsync).not.toHaveBeenCalled();
  });

  it('JWT xác minh thất bại thì từ chối', async () => {
    jwtService.verifyAsync.mockRejectedValue(
      new Error('Invalid or expired token'),
    );

    await expect(
      guard.canActivate(context),
    ).rejects.toThrow(UnauthorizedException);

    expect(users.findOne).not.toHaveBeenCalled();
    expect(request.user).toBeUndefined();
  });

  it('payload không có sub thì từ chối', async () => {
    jwtService.verifyAsync.mockResolvedValue({});

    await expect(
      guard.canActivate(context),
    ).rejects.toThrow(UnauthorizedException);

    expect(users.findOne).not.toHaveBeenCalled();
  });

  it('user không còn tồn tại thì từ chối', async () => {
    jwtService.verifyAsync.mockResolvedValue({
      sub: 'user-1',
    });

    users.findOne.mockResolvedValue(null);

    await expect(
      guard.canActivate(context),
    ).rejects.toThrow(UnauthorizedException);

    expect(request.user).toBeUndefined();
  });

  it('user bị khóa thì từ chối', async () => {
    jwtService.verifyAsync.mockResolvedValue({
      sub: 'user-1',
    });

    users.findOne.mockResolvedValue({
      id: 'user-1',
      role: Role.CUSTOMER,
      isActive: false,
    });

    await expect(
      guard.canActivate(context),
    ).rejects.toThrow(UnauthorizedException);

    expect(request.user).toBeUndefined();
  });

  it('từ chối JWT cũ sau khi đặt lại mật khẩu', async () => {
    jwtService.verifyAsync.mockResolvedValue({ sub: 'user-1', ver: 0 });
    users.findOne.mockResolvedValue({ id: 'user-1', role: Role.CUSTOMER, isActive: true, tokenVersion: 1 });
    await expect(guard.canActivate(context)).rejects.toThrow(UnauthorizedException);
    expect(request.user).toBeUndefined();
  });

  it('JWT hợp lệ: gắn user và lấy role hiện tại từ DB', async () => {
    // Role trong token đã cũ.
    jwtService.verifyAsync.mockResolvedValue({
      sub: 'user-1',
      role: Role.ADMIN,
    });

    users.findOne.mockResolvedValue({
      id: 'user-1',
      role: Role.CUSTOMER,
      isActive: true,
    });

    await expect(
      guard.canActivate(context),
    ).resolves.toBe(true);

    expect(jwtService.verifyAsync).toHaveBeenCalledWith(
      'test-token',
      { algorithms: ['HS256'] },
    );

    expect(users.findOne).toHaveBeenCalledWith({
      where: { id: 'user-1' },
      select: {
        id: true,
        role: true,
        isActive: true,
        tokenVersion: true,
      },
    });

    expect(request.user).toEqual({
      sub: 'user-1',
      role: Role.CUSTOMER,
    });
  });
});