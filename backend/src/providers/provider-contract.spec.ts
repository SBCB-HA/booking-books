import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Test } from '@nestjs/testing';
import { ConflictException, UnauthorizedException, ValidationPipe, type ExecutionContext, type INestApplication } from '@nestjs/common';
import request from 'supertest';
import { ProvidersController } from './providers.controller.js';
import { ProvidersService } from './providers.service.js';
import { RoomsController } from '../rooms/rooms.controller.js';
import { RoomsService } from '../rooms/rooms.service.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles/roles.guard.js';

const id = 'b31f69e9-ce8b-487e-a3e9-8826994e440c';
const provider = { name: 'Riverfront Office', email: 'contact@example.com', phone: '0901234567', address: '25 Lê Lợi', description: 'Phòng họp' };
const room = { providerId: id, name: 'Atlas', capacity: 8, openTime: '08:00', closeTime: '22:00' };

describe('Provider validation and shared room pricing - HTTP contract', () => {
  let app: INestApplication;
  const createProvider = jest.fn<ProvidersService['createProvider']>();
  const updateProvider = jest.fn<ProvidersService['updateProvider']>();
  const findAll = jest.fn<ProvidersService['findAll']>();
  const deleteProvider = jest.fn<ProvidersService['deleteProvider']>();
  const createRoom = jest.fn<RoomsService['createRoom']>();
  const updateRoom = jest.fn<RoomsService['updateRoom']>();
  const listManagedRooms = jest.fn<RoomsService['findForManagement']>();
  const listRooms = jest.fn<RoomsService['findAll']>();
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [ProvidersController, RoomsController],
      providers: [
        { provide: ProvidersService, useValue: { createProvider, updateProvider, findAll, deleteProvider } },
        { provide: RoomsService, useValue: { createRoom, updateRoom, findAll: listRooms, findForManagement: listManagedRooms } },
        RolesGuard,
      ],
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
  beforeEach(() => { jest.resetAllMocks(); });

  it('management rooms endpoint rejects anonymous and CUSTOMER requests', async () => {
    await request(app.getHttpServer()).get('/rooms/management').expect(401);
    await request(app.getHttpServer()).get('/rooms/management').set('x-test-role', 'CUSTOMER').expect(403);
    expect(listManagedRooms).not.toHaveBeenCalled();
  });
  it.each(['STAFF', 'ADMIN'])('%s can list inactive rooms through management endpoint', async role => {
    listManagedRooms.mockResolvedValue({ items: [{ id, ...room, isActive: false }], total: 1, page: 1, pageSize: 10 } as Awaited<ReturnType<RoomsService['findForManagement']>>);
    const response = await request(app.getHttpServer()).get('/rooms/management').set('x-test-role', role).expect(200);
    expect(response.body.items[0].isActive).toBe(false);
    expect(listManagedRooms).toHaveBeenCalled();
  });

  it('normalizes provider input and accepts the correctly spelled description', async () => {
    await request(app.getHttpServer()).post('/providers').set('x-test-role', 'STAFF')
      .send({ ...provider, name: ' Riverfront Office ', email: ' Contact@Example.COM ', phone: ' 0901234567 ', address: ' 25 Lê Lợi ' }).expect(201);
    expect(createProvider).toHaveBeenCalledWith(expect.objectContaining(provider));
  });
  it('rejects the misspelled descrption instead of silently dropping it', async () => {
    await request(app.getHttpServer()).post('/providers').set('x-test-role', 'STAFF')
      .send({ ...provider, descrption: 'typo' }).expect(400);
    expect(createProvider).not.toHaveBeenCalled();
  });
  describe.each([['name', 150], ['phone', 20], ['address', 300], ['description', 2000]] as const)('%s maximum length %i', (field, limit) => {
    it.each(['post', 'patch'] as const)('%s accepts the limit and rejects one character over', async method => {
      const url = method === 'post' ? '/providers' : `/providers/${id}`;
      const valid = method === 'post' ? { ...provider, [field]: 'a'.repeat(limit) } : { [field]: 'a'.repeat(limit) };
      await request(app.getHttpServer())[method](url).set('x-test-role', 'ADMIN').send(valid).expect(method === 'post' ? 201 : 200);
      await request(app.getHttpServer())[method](url).set('x-test-role', 'ADMIN').send({ ...valid, [field]: 'a'.repeat(limit + 1) }).expect(400);
      expect(method === 'post' ? createProvider : updateProvider).toHaveBeenCalledTimes(1);
    });
  });
  it.each(['name', 'email', 'phone', 'address'])('rejects null %s in create and update', async field => {
    await request(app.getHttpServer()).post('/providers').set('x-test-role', 'STAFF').send({ ...provider, [field]: null }).expect(400);
    await request(app.getHttpServer()).patch(`/providers/${id}`).set('x-test-role', 'STAFF').send({ [field]: null }).expect(400);
  });
  it('allows explicitly clearing description', async () => {
    await request(app.getHttpServer()).patch(`/providers/${id}`).set('x-test-role', 'STAFF').send({ description: null }).expect(200);
    expect(updateProvider).toHaveBeenCalledWith(expect.objectContaining({ description: null }), id);
  });
  it.each(['post', 'patch', 'delete'] as const)('%s rejects anonymous and CUSTOMER provider writes', async method => {
    const url = method === 'post' ? '/providers' : `/providers/${id}`;
    await request(app.getHttpServer())[method](url).send(provider).expect(401);
    await request(app.getHttpServer())[method](url).set('x-test-role', 'CUSTOMER').send(provider).expect(403);
    expect(createProvider).not.toHaveBeenCalled();
    expect(updateProvider).not.toHaveBeenCalled();
    expect(deleteProvider).not.toHaveBeenCalled();
  });
  it.each(['STAFF', 'ADMIN'])('%s can deactivate a provider', async role => {
    await request(app.getHttpServer()).delete(`/providers/${id}`).set('x-test-role', role).expect(204);
    expect(deleteProvider).toHaveBeenCalledWith(id);
  });
  it('keeps provider contact information publicly accessible', async () => {
    findAll.mockResolvedValue({ items: [{ id, ...provider, isActive: true }], total: 1, page: 1, pageSize: 10 } as Awaited<ReturnType<ProvidersService['findAll']>>);
    const response = await request(app.getHttpServer()).get('/providers').expect(200);
    expect(response.body.items[0]).toMatchObject({ email: provider.email, phone: provider.phone });
  });
  it('preserves duplicate contact errors as 409', async () => {
    createProvider.mockRejectedValue(new ConflictException('Email hoặc số điện thoại đã được sử dụng'));
    await request(app.getHttpServer()).post('/providers').set('x-test-role', 'STAFF').send(provider).expect(409);
  });
  it('creates rooms without sending a dummy hourly price', async () => {
    await request(app.getHttpServer()).post('/rooms').set('x-test-role', 'STAFF').send(room).expect(201);
    expect(createRoom).toHaveBeenCalledWith(expect.objectContaining(room));
    expect(createRoom.mock.calls[0][0]).not.toHaveProperty('pricePerHour');
  });
  it.each(['post', 'patch'] as const)('rejects legacy hourly price in %s bodies', async method => {
    await request(app.getHttpServer())[method](method === 'post' ? '/rooms' : `/rooms/${id}`)
      .set('x-test-role', 'STAFF').send(method === 'post' ? { ...room, pricePerHour: 0 } : { pricePerHour: 200000 }).expect(400);
    expect(createRoom).not.toHaveBeenCalled();
    expect(updateRoom).not.toHaveBeenCalled();
  });
  it.each(['minPrice=0', 'maxPrice=100000', 'sortBy=pricePerHour'])('rejects obsolete price query %s', async query => {
    await request(app.getHttpServer()).get(`/rooms?${query}`).expect(400);
    expect(listRooms).not.toHaveBeenCalled();
  });
});
