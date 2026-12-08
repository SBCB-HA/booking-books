import { describe, expect, it, jest } from '@jest/globals';
import { BadRequestException, ValidationPipe } from '@nestjs/common';
import type { Repository } from 'typeorm';
import { Room } from './entities/room.entity/room.entity.js';
import { RoomsService } from './rooms.service.js';
import { SearchRoomDTO } from './dto/search-room.dto.js';
import { distanceKm } from './distance.js';

const day = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);
const slot = (overrides: Partial<SearchRoomDTO> = {}) => Object.assign(new SearchRoomDTO(), {
  startAt: `${day}T09:00:00+07:00`, endAt: `${day}T11:00:00+07:00`, ...overrides,
});

function setup(rooms: Room[] = []) {
  const clauses: string[] = [];
  const qb = {
    innerJoinAndSelect: jest.fn(), where: jest.fn((condition: string) => { clauses.push(condition); return qb; }),
    andWhere: jest.fn((condition: string) => { clauses.push(condition); return qb; }),
    setParameters: jest.fn(), orderBy: jest.fn(), getMany: jest.fn(async () => rooms),
  };
  qb.innerJoinAndSelect.mockReturnValue(qb);
  qb.setParameters.mockReturnValue(qb);
  qb.orderBy.mockReturnValue(qb);
  const repository = { createQueryBuilder: () => qb } as unknown as Repository<Room>;
  return { service: new RoomsService(repository), clauses };
}

function room(id: string, latitude: number | string | null, longitude: number | string | null): Room {
  return Object.assign(new Room(), {
    id, providerId: `provider-${id}`, name: id, description: null, capacity: 8,
    openTime: '08:00', closeTime: '22:00', imageUrl: null, isActive: true,
    provider: { name: `Provider ${id}`, address: `Address ${id}`, latitude, longitude },
  });
}

describe('room discovery', () => {
  it('uses active rooms/providers and half-open checks for bookings and blocks', async () => {
    const { service, clauses } = setup([room('A', 10.77, 106.7)]);
    const result = await service.searchAvailable(slot());
    expect(result.total).toBe(1);
    expect(result.items[0].address).toBe('Address A');
    expect(clauses.join('\n')).toContain('booking.status IN');
    expect(clauses.join('\n')).toContain('booking."startAt" < :endAt AND booking."endAt" > :startAt');
    expect(clauses.join('\n')).toContain('block."startAt" < :endAt AND block."endAt" > :startAt');
    expect(clauses.join('\n')).toContain('provider.isActive = true');
  });

  it('never drops a room because of distance: sorts nearest first, rooms without coordinates last', async () => {
    const { service } = setup([room('Far', 10.80, 106.70), room('No location', null, null), room('Near', 10.771, 106.70),
      room('Very far', 21.02, 105.81)]);
    const result = await service.searchAvailable(slot({ latitude: 10.77, longitude: 106.70 }));
    expect(result.items.map((item) => item.id)).toEqual(['Near', 'Far', 'Very far', 'No location']);
    expect(result.total).toBe(4);
    expect(result.items[0].distanceKm).toBeLessThan(result.items[1].distanceKm!);
    expect(result.items[2].distanceKm).toBeGreaterThan(1000);
    expect(result.items[3].distanceKm).toBeNull();
    expect(distanceKm(10.77, 106.7, 10.77, 106.7)).toBe(0);
  });

  it('computes Haversine distances on a 6371 km sphere', () => {
    expect(Number(distanceKm(21, 105.8, 22, 105.8).toFixed(2))).toBe(111.19);
    expect(Number(distanceKm(21.019873, 105.808345, 21.026134, 105.812195).toFixed(2))).toBe(0.8);
    expect(distanceKm(21.02, 105.81, 21.03, 105.82)).toBeCloseTo(distanceKm(21.03, 105.82, 21.02, 105.81), 10);
  });

  it('rejects invalid time and incomplete location', async () => {
    const { service } = setup();
    await expect(service.searchAvailable(slot({ endAt: `${day}T09:00:00+07:00` }))).rejects.toThrow(BadRequestException);
    await expect(service.searchAvailable(slot({ latitude: 10.77 }))).rejects.toThrow(BadRequestException);
    await expect(service.searchAvailable(slot({ longitude: 105.8 }))).rejects.toThrow(BadRequestException);
  });

  it('API contract: radius is no longer accepted; latitude/longitude are still range-checked', async () => {
    const pipe = new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true });
    const meta = { type: 'query' as const, metatype: SearchRoomDTO };
    const base = { startAt: `${day}T09:00:00+07:00`, endAt: `${day}T11:00:00+07:00` };
    await expect(pipe.transform({ ...base, latitude: '21.02', longitude: '105.81' }, meta)).resolves.toMatchObject({ latitude: 21.02, longitude: 105.81 });
    await expect(pipe.transform({ ...base, latitude: '21.02', longitude: '105.81', radius: '3' }, meta)).rejects.toThrow(BadRequestException);
    await expect(pipe.transform({ ...base, latitude: '91', longitude: '105.81' }, meta)).rejects.toThrow(BadRequestException);
    await expect(pipe.transform({ ...base, latitude: '21.02', longitude: '181' }, meta)).rejects.toThrow(BadRequestException);
  });

  it('returns provider id, name, address and numeric coordinates for map markers', async () => {
    const { service } = setup([room('A', '21.02445', '105.8554'), room('Half', 21.01, null), room('Bad', 'x', 'y')]);
    const result = await service.searchAvailable(slot());
    expect(result.items.map(({ id, providerId, providerName, address, latitude, longitude }) =>
      ({ id, providerId, providerName, address, latitude, longitude }))).toEqual([
      { id: 'A', providerId: 'provider-A', providerName: 'Provider A', address: 'Address A', latitude: 21.02445, longitude: 105.8554 },
      { id: 'Half', providerId: 'provider-Half', providerName: 'Provider Half', address: 'Address Half', latitude: null, longitude: null },
      { id: 'Bad', providerId: 'provider-Bad', providerName: 'Provider Bad', address: 'Address Bad', latitude: null, longitude: null },
    ]);
  });

  it.each([
    ['the Nguyễn Chí Thanh reference point', 21.019873, 105.808345,
      ['ChuaLang', 'HuynhThucKhang', 'NguyenChiThanh', 'DuongLang', 'LieuGiai', 'ThaiHa'], [0.5, 0.6, 0.8, 1.18, 1.41, 1.46]],
    // Distant points still get every venue, just farther away and in a different order.
    ['Hoàn Kiếm Lake', 21.0287, 105.8524,
      ['ThaiHa', 'LieuGiai', 'NguyenChiThanh', 'HuynhThucKhang', 'ChuaLang', 'DuongLang'], [3.76, 4.17, 4.18, 4.25, 4.87, 5.52]],
    ['Long Biên', 21.0466, 105.889,
      ['ThaiHa', 'LieuGiai', 'NguyenChiThanh', 'HuynhThucKhang', 'ChuaLang', 'DuongLang'], [8.05, 8.12, 8.29, 8.5, 9.01, 9.59]],
  ])('returns all six demo venues from %s, nearest first', async (_label, latitude, longitude, expected, distances) => {
    // Coordinates of the six real venues in scripts/demo-data.mjs.
    const { service } = setup([
      room('ThaiHa', 21.012966, 105.82036), room('LieuGiai', 21.031984, 105.812335),
      room('NguyenChiThanh', 21.026134, 105.812195), room('DuongLang', 21.026247, 105.799238),
      room('HuynhThucKhang', 21.017184, 105.81336), room('ChuaLang', 21.023625, 105.805775),
    ]);
    const result = await service.searchAvailable(slot({ latitude, longitude }));
    expect(result.total).toBe(6);
    expect(result.items.map((item) => item.id)).toEqual(expected);
    expect(result.items.map((item) => item.distanceKm)).toEqual(distances);
  });
});
