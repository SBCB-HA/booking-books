import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Test } from '@nestjs/testing';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { getRepositoryToken } from '@nestjs/typeorm';
import { PasswordResetService } from './password-reset.service.js';
import { PasswordResetToken } from './entities/password-reset-token.entity.js';
import { UnauthorizedException, ValidationPipe, type INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AuthModule } from './auth.module.js';
import { AuthService } from './auth.service.js';
import { User } from '../users/entities/user.entity.js';

// Real AuthModule and ThrottlerGuard; no database or real user credentials.
describe('Login rate limit - HTTP', () => {
  let app: INestApplication;
  const login = jest.fn<AuthService['login']>();
  const register = jest.fn<AuthService['register']>();
  const credentials = { email: 'customer@example.com', password: 'WrongPassword123!' };

  beforeEach(async () => {
    login.mockReset();
    register.mockReset();
    login.mockRejectedValue(new UnauthorizedException('Email hoặc mật khẩu không đúng'));
    const module = await Test.createTestingModule({ imports: [ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }), AuthModule] })
      .overrideProvider(AuthService).useValue({ login, register })
      .overrideProvider(PasswordResetService).useValue({ requestReset: jest.fn(), resetPassword: jest.fn() })
      .overrideProvider(getRepositoryToken(User)).useValue({})
      .overrideProvider(getRepositoryToken(PasswordResetToken)).useValue({})
      .overrideProvider(ConfigService).useValue({
        get: (key: string) => key === 'NODE_ENV' ? 'development' : undefined,
        getOrThrow: () => 'test-only-jwt-secret',
      })
      .compile();
    app = module.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }));
    await app.init();
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    await app?.close();
  });

  async function exhaustLimit() {
    for (let index = 0; index < 5; index++) {
      await request(app.getHttpServer()).post('/auth/login').send(credentials).expect(401);
    }
  }

  it('allows five failed attempts, blocks the sixth before the service and sends Retry-After', async () => {
    await exhaustLimit();
    const response = await request(app.getHttpServer()).post('/auth/login').send(credentials).expect(429);
    expect(response.body.message).toContain('60 giây');
    expect(Number(response.headers['retry-after'])).toBeGreaterThan(0);
    expect(Number(response.headers['retry-after'])).toBeLessThanOrEqual(60);
    expect(response.headers['set-cookie']).toBeUndefined();
    expect(login).toHaveBeenCalledTimes(5);
  });

  it('also counts successful logins and preserves the HttpOnly cookie', async () => {
    login.mockResolvedValue({
      accessToken: 'test-token',
      user: { id: 'test-user', name: 'Test User', email: credentials.email, role: 'CUSTOMER' },
    } as Awaited<ReturnType<AuthService['login']>>);
    for (let index = 0; index < 5; index++) {
      const response = await request(app.getHttpServer()).post('/auth/login').send(credentials).expect(200);
      expect(response.headers['set-cookie'][0]).toContain('HttpOnly');
      expect(response.body).not.toHaveProperty('accessToken');
    }
    await request(app.getHttpServer()).post('/auth/login').send(credentials).expect(429);
    expect(login).toHaveBeenCalledTimes(5);
  });

  it('counts invalid bodies before validation, without calling the login service', async () => {
    for (let index = 0; index < 5; index++) {
      await request(app.getHttpServer()).post('/auth/login').send({}).expect(400);
    }
    await request(app.getHttpServer()).post('/auth/login').send({}).expect(429);
    expect(login).not.toHaveBeenCalled();
  });

  it('does not throttle registration or guarded logout when login is blocked', async () => {
    await exhaustLimit();
    await request(app.getHttpServer()).post('/auth/login').send(credentials).expect(429);
    for (let index = 0; index < 6; index++) {
      await request(app.getHttpServer()).post('/auth/logout').expect(401);
      await request(app.getHttpServer()).post('/auth/register')
        .send({ name: 'Test User', ...credentials }).expect(201);
    }
    expect(register).toHaveBeenCalledTimes(6);
  });

  it('does not let a caller bypass the limit with a forged X-Forwarded-For header', async () => {
    await exhaustLimit();
    await request(app.getHttpServer()).post('/auth/login')
      .set('X-Forwarded-For', '203.0.113.12').send(credentials).expect(429);
    expect(login).toHaveBeenCalledTimes(5);
  });

  it('allows login again after the block expires without sleeping in the test', async () => {
    const now = Date.now();
    const clock = jest.spyOn(Date, 'now').mockReturnValue(now);
    await exhaustLimit();
    await request(app.getHttpServer()).post('/auth/login').send(credentials).expect(429);
    clock.mockReturnValue(now + 60_001);
    await request(app.getHttpServer()).post('/auth/login').send(credentials).expect(401);
    expect(login).toHaveBeenCalledTimes(6);
  });
});
