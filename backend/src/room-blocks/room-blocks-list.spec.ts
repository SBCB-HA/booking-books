import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Test } from '@nestjs/testing';
import { UnauthorizedException, ValidationPipe, type ExecutionContext, type INestApplication } from '@nestjs/common';
import request from 'supertest';
import { RoomBlocksController } from './room-blocks.controller.js';
import { RoomBlocksService } from './room-blocks.service.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles/roles.guard.js';

const roomId = '03ed5d31-4010-4149-a027-a44117906c83';
describe('GET room blocks - HTTP contract', () => {
  let app: INestApplication;
  const listRoomBlocks = jest.fn<RoomBlocksService['listRoomBlocks']>();
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [RoomBlocksController],
      providers: [{ provide: RoomBlocksService, useValue: { listRoomBlocks } }, RolesGuard],
    }).overrideGuard(JwtAuthGuard).useValue({
      canActivate(context: ExecutionContext) {
        const req = context.switchToHttp().getRequest();
        if (!req.headers['x-test-role']) throw new UnauthorizedException();
        req.user = { role: req.headers['x-test-role'] };
        return true;
      },
    }).compile();
    app = module.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }));
    await app.init();
  });
  afterAll(async () => { await app.close(); });
  beforeEach(() => { listRoomBlocks.mockReset(); listRoomBlocks.mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 10 }); });
  it('anonymous gets 401', async () => { await request(app.getHttpServer()).get(`/rooms/${roomId}/blocks`).expect(401); expect(listRoomBlocks).not.toHaveBeenCalled(); });
  it('CUSTOMER gets 403 from class Roles metadata', async () => { await request(app.getHttpServer()).get(`/rooms/${roomId}/blocks`).set('x-test-role', 'CUSTOMER').expect(403); expect(listRoomBlocks).not.toHaveBeenCalled(); });
  it.each(['STAFF', 'ADMIN'])('%s can list; numeric pagination reaches service', async (role) => {
    await request(app.getHttpServer()).get(`/rooms/${roomId}/blocks?page=2&pageSize=5&sortOrder=asc`).set('x-test-role', role).expect(200);
    expect(listRoomBlocks).toHaveBeenCalledWith(roomId, expect.objectContaining({ page: 2, pageSize: 5, sortOrder: 'asc' }));
  });
  it.each([`/rooms/not-uuid/blocks`, `/rooms/${roomId}/blocks?page=0`, `/rooms/${roomId}/blocks?pageSize=51`, `/rooms/${roomId}/blocks?sortOrder=bad`])('invalid request gets 400: %s', async (url) => {
    await request(app.getHttpServer()).get(url).set('x-test-role', 'STAFF').expect(400); expect(listRoomBlocks).not.toHaveBeenCalled();
  });
});
