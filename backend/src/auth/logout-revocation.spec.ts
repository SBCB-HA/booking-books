import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Test } from '@nestjs/testing';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { getRepositoryToken } from '@nestjs/typeorm';
import type { INestApplication } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import cookieParser from 'cookie-parser';
import request from 'supertest';

import { AuthModule } from './auth.module.js';
import { PasswordResetService } from './password-reset.service.js';
import { PasswordResetToken } from './entities/password-reset-token.entity.js';
import { Role, User } from '../users/entities/user.entity.js';

describe('Logout revokes access tokens - HTTP', () => {
  let app: INestApplication;
  const user = {
    id: 'logout-user',
    name: 'Test User',
    email: 'logout@example.com',
    passwordHash: bcrypt.hashSync('Password123!', 4),
    role: Role.CUSTOMER,
    isActive: true,
    tokenVersion: 0,
  };

  const users = {
    findOne: jest.fn(async () => ({ ...user })),
    findOneBy: jest.fn(async () => ({ ...user })),
    increment: jest.fn(async () => {
      user.tokenVersion += 1;
      return { affected: 1 };
    }),
  };

  beforeEach(async () => {
    user.tokenVersion = 0;
    users.findOne.mockClear();
    users.findOneBy.mockClear();
    users.increment.mockClear();

    const module = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }), AuthModule],
    })
      .overrideProvider(getRepositoryToken(User)).useValue(users)
      .overrideProvider(getRepositoryToken(PasswordResetToken)).useValue({})
      .overrideProvider(PasswordResetService).useValue({ requestReset: jest.fn(), resetPassword: jest.fn() })
      .overrideProvider(ConfigService).useValue({
        get: (key: string) => key === 'NODE_ENV' ? 'development' : undefined,
        getOrThrow: () => 'test-only-jwt-secret',
      })
      .compile();

    app = module.createNestApplication();
    app.use(cookieParser());
    await app.init();
  });

  afterEach(async () => {
    await app?.close();
  });

  it('rejects the original cookie after logout, including from another client', async () => {
    const login = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: user.email, password: 'Password123!' })
      .expect(200);
    const cookie = login.headers['set-cookie'][0].split(';')[0];

    await request(app.getHttpServer()).get('/auth/me').set('Cookie', cookie).expect(200);
    const logout = await request(app.getHttpServer())
      .post('/auth/logout')
      .set('Cookie', cookie)
      .expect(200);

    expect(users.increment).toHaveBeenCalledWith({ id: user.id }, 'tokenVersion', 1);
    expect(logout.headers['set-cookie'][0]).toContain('access_token=;');
    await request(app.getHttpServer()).get('/auth/me').set('Cookie', cookie).expect(401);

    const nextLogin = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: user.email, password: 'Password123!' })
      .expect(200);
    const nextCookie = nextLogin.headers['set-cookie'][0].split(';')[0];
    await request(app.getHttpServer()).get('/auth/me').set('Cookie', nextCookie).expect(200);
  });
});
