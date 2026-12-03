import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { CookieOptions, Response } from 'express';

import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { PasswordResetService } from './password-reset.service.js';
import type { LoginDTO } from './dto/login.dto.js';
import type { RegisterDTO } from './dto/register.dto.js';
import type { AuthenticatedRequest } from './guards/jwt-auth/jwt-auth.guard.js';
import { Role } from '../users/entities/user.entity.js';

describe('AuthController', () => {
  let controller: AuthController;

  const user = {
    id: 'user-1',
    name: 'Nguyễn Văn An',
    email: 'an@example.com',
    role: Role.CUSTOMER,
  };

  const authService = {
    register: jest.fn<
      (dto: RegisterDTO) => Promise<typeof user>
    >(),

    login: jest.fn<
      (dto: LoginDTO) => Promise<{
        accessToken: string;
        user: typeof user;
      }>
    >(),

    getProfile: jest.fn<
      (id: string) => Promise<typeof user>
    >(),

    logoutAll: jest.fn<(id: string) => Promise<void>>(),
  };

  const configService = {
    get: jest.fn<(key: string) => string | undefined>(),
  };

  const response = {
    cookie: jest.fn<
      (
        name: string,
        value: string,
        options: CookieOptions,
      ) => void
    >(),

    clearCookie: jest.fn<
      (name: string, options: CookieOptions) => void
    >(),
  };

  beforeEach(() => {
    authService.register.mockReset();
    authService.login.mockReset();
    authService.getProfile.mockReset();
    authService.logoutAll.mockReset();
    configService.get.mockReset();
    response.cookie.mockReset();
    response.clearCookie.mockReset();

    configService.get.mockReturnValue('development');

    controller = new AuthController(
      authService as unknown as AuthService,
      configService as unknown as ConfigService,
      { requestReset: jest.fn(), resetPassword: jest.fn() } as unknown as PasswordResetService,
    );
  });

  it('register: chuyển DTO vào service và trả kết quả', async () => {
    const dto = {
      name: user.name,
      email: user.email,
      password: 'Password123!',
    };

    authService.register.mockResolvedValue(user);

    await expect(
      controller.register(dto),
    ).resolves.toEqual(user);

    expect(authService.register).toHaveBeenCalledWith(dto);
  });

  it.each([
    ['development', false],
    ['production', true],
  ] as const)(
    'login: đặt cookie đúng trong môi trường %s',
    async (environment, secure) => {
      configService.get.mockReturnValue(environment);

      authService.login.mockResolvedValue({
        accessToken: 'test-token',
        user,
      });

      const dto = {
        email: user.email,
        password: 'Password123!',
      };

      const result = await controller.login(
        dto,
        response as unknown as Response,
      );

      expect(authService.login).toHaveBeenCalledWith(dto);

      expect(configService.get).toHaveBeenCalledWith('NODE_ENV');

      expect(response.cookie).toHaveBeenCalledWith(
        'access_token',
        'test-token',
        {
          httpOnly: true,
          secure,
          sameSite: 'lax',
          path: '/',
          maxAge: 30 * 60 * 1000,
        },
      );

      expect(result).toEqual({ user });
      expect(result).not.toHaveProperty('accessToken');
    },
  );

  it('login thất bại: không đặt cookie', async () => {
    authService.login.mockRejectedValue(
      new UnauthorizedException('Email hoặc mật khẩu không đúng'),
    );

    await expect(
      controller.login(
        {
          email: user.email,
          password: 'WrongPassword!',
        },
        response as unknown as Response,
      ),
    ).rejects.toThrow(UnauthorizedException);

    expect(response.cookie).not.toHaveBeenCalled();
  });

  it('getProfile: lấy ID từ user do Guard gắn vào request', async () => {
    authService.getProfile.mockResolvedValue(user);

    const request = {
      user: {
        sub: user.id,
        role: user.role,
      },
    } as AuthenticatedRequest;

    await expect(
      controller.getProfile(request),
    ).resolves.toEqual(user);

    expect(authService.getProfile).toHaveBeenCalledWith(user.id);
  });

  it.each([
    ['development', false],
    ['production', true],
  ] as const)(
    'logout: thu hồi phiên và xóa cookie trong môi trường %s',
    async (environment, secure) => {
      configService.get.mockReturnValue(environment);
      authService.logoutAll.mockResolvedValue();

      const result = await controller.logout(
        { user: { sub: user.id, role: user.role } } as AuthenticatedRequest,
        response as unknown as Response,
      );

      expect(authService.logoutAll).toHaveBeenCalledWith(user.id);

      expect(response.clearCookie).toHaveBeenCalledWith(
        'access_token',
        {
          httpOnly: true,
          secure,
          sameSite: 'lax',
          path: '/',
        },
      );

      expect(result).toEqual({
        message: 'Đăng xuất thành công',
      });
    },
  );

  it('logout: không báo thành công khi không thu hồi được phiên', async () => {
    authService.logoutAll.mockRejectedValue(new UnauthorizedException());

    await expect(controller.logout(
      { user: { sub: user.id, role: user.role } } as AuthenticatedRequest,
      response as unknown as Response,
    )).rejects.toThrow(UnauthorizedException);

    expect(response.clearCookie).not.toHaveBeenCalled();
  });
});
