import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { BadRequestException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import type { ConfigService } from '@nestjs/config';
import type { Mailer } from '@nestjs/mail';
import type { DataSource, Repository } from 'typeorm';
import { PasswordResetService } from './password-reset.service.js';
import { User, Role } from '../users/entities/user.entity.js';
import { PasswordResetToken } from './entities/password-reset-token.entity.js';

const user = { id: 'user-1', email: 'an@example.com', role: Role.CUSTOMER, isActive: true, tokenVersion: 0 };
const hash = (value: string) => createHash('sha256').update(value).digest('hex');

describe('PasswordResetService', () => {
  let service: PasswordResetService;
  const users = { findOne: jest.fn(), createQueryBuilder: jest.fn(), update: jest.fn() };
  const tokens = { create: jest.fn((value: unknown) => value), save: jest.fn(), delete: jest.fn(), createQueryBuilder: jest.fn(), update: jest.fn() };
  const mailer = { send: jest.fn() };
  const dataSource = { transaction: jest.fn(async (callback: (manager: unknown) => Promise<unknown>) => callback({ getRepository: (entity: unknown) => entity === User ? users : tokens })) };
  const config = { get: jest.fn((key: string) => key === 'FRONTEND_URL' ? 'http://localhost:5173' : undefined) };

  beforeEach(() => {
    jest.clearAllMocks();
    users.findOne.mockResolvedValue(user);
    tokens.save.mockResolvedValue(undefined);
    mailer.send.mockResolvedValue(undefined);
    users.update.mockResolvedValue({ affected: 1 });
    tokens.update.mockResolvedValue({ affected: 1 });
    service = new PasswordResetService(
      users as unknown as Repository<User>,
      tokens as unknown as Repository<PasswordResetToken>,
      dataSource as unknown as DataSource,
      mailer as unknown as Mailer,
      config as unknown as ConfigService,
    );
  });

  it('trả cùng thông báo cho email không tồn tại và không gửi email', async () => {
    const existing = await service.requestReset({ email: user.email });
    users.findOne.mockResolvedValue(null);
    const missing = await service.requestReset({ email: 'missing@example.com' });
    expect(missing).toEqual(existing);
    expect(mailer.send).toHaveBeenCalledTimes(1);
  });

  it('chỉ lưu hash; liên kết chứa token ngẫu nhiên và hạn 15 phút', async () => {
    const before = Date.now();
    await service.requestReset({ email: ' AN@example.com ' });
    const saved = tokens.create.mock.calls[0][0] as PasswordResetToken;
    const sent = mailer.send.mock.calls[0][0] as { to: string; text: string };
    const link = sent.text.match(/http:\/\/\S+/)?.[0];
    expect(link).toBeDefined();
    const raw = new URL(link!).hash.slice('#token='.length);
    expect(raw).toMatch(/^[a-f0-9]{64}$/);
    expect(saved.tokenHash).toBe(hash(raw));
    expect(saved.tokenHash).not.toBe(raw);
    expect(saved.expiresAt.getTime()).toBeGreaterThanOrEqual(before + 15 * 60_000);
    expect(saved.expiresAt.getTime()).toBeLessThanOrEqual(Date.now() + 15 * 60_000);
    expect(sent.to).toBe(user.email);
  });

  it.each(['used', 'expired', 'old-version'] as const)('từ chối token %s', async (state) => {
    const reset = { id: 'reset-1', userId: user.id, tokenHash: hash('a'.repeat(64)), tokenVersion: state === 'old-version' ? -1 : 0, expiresAt: state === 'expired' ? new Date(0) : new Date(Date.now() + 60_000), usedAt: state === 'used' ? new Date() : null };
    const tokenQuery = { setLock: () => tokenQuery, where: () => tokenQuery, getOne: async () => reset };
    const userQuery = { setLock: () => userQuery, where: () => userQuery, getOne: async () => user };
    tokens.createQueryBuilder.mockReturnValue(tokenQuery);
    users.createQueryBuilder.mockReturnValue(userQuery);
    await expect(service.resetPassword({ token: 'a'.repeat(64), password: 'NewPassword123' })).rejects.toThrow(BadRequestException);
    expect(users.update).not.toHaveBeenCalled();
  });

  it('đổi hash, tăng tokenVersion và đánh dấu token đã dùng', async () => {
    const reset = { id: 'reset-1', userId: user.id, tokenVersion: 0, expiresAt: new Date(Date.now() + 60_000), usedAt: null };
    const tokenQuery = { setLock: () => tokenQuery, where: () => tokenQuery, getOne: async () => reset };
    const userQuery = { setLock: () => userQuery, where: () => userQuery, getOne: async () => user };
    tokens.createQueryBuilder.mockReturnValue(tokenQuery);
    users.createQueryBuilder.mockReturnValue(userQuery);
    await expect(service.resetPassword({ token: 'a'.repeat(64), password: 'NewPassword123' })).resolves.toEqual({ message: expect.any(String) });
    expect(users.update).toHaveBeenCalledWith({ id: user.id, tokenVersion: 0 }, expect.objectContaining({ tokenVersion: 1, passwordHash: expect.any(String) }));
    expect(tokens.update).toHaveBeenCalledWith({ id: reset.id }, { usedAt: expect.any(Date) });
  });
});
