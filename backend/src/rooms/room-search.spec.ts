import { describe, expect, it, jest } from '@jest/globals';
import { BadRequestException } from '@nestjs/common';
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

  it('filters missing/distant coordinates and sorts nearby rooms', async () => {
    const { service } = setup([room('Far', 10.80, 106.70), room('Near', 10.771, 106.70), room('No location', null, null)]);
    const result = await service.searchAvailable(slot({ latitude: 10.77, longitude: 106.70, radius: 5 }));
    expect(result.items.map((item) => item.id)).toEqual(['Near', 'Far']);
    expect(result.items[0].distanceKm).toBeLessThan(result.items[1].distanceKm!);
    expect(distanceKm(10.77, 106.7, 10.77, 106.7)).toBe(0);
  });

  it('rejects invalid time and incomplete location', async () => {
    const { service } = setup();
    await expect(service.searchAvailable(slot({ endAt: `${day}T09:00:00+07:00` }))).rejects.toThrow(BadRequestException);
    await expect(service.searchAvailable(slot({ latitude: 10.77 }))).rejects.toThrow(BadRequestException);
    await expect(service.searchAvailable(slot({ radius: 3 }))).rejects.toThrow(BadRequestException);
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
    [1, ['HoanKiem']],
    [3, ['HoanKiem', 'HaiBaTrung']],
    [5, ['HoanKiem', 'HaiBaTrung', 'DongDa', 'TayHo', 'ThanhXuan']],
  ])('applies a %i km radius around Hoan Kiem Lake to the verified Hanoi demo venues', async (radius, expected) => {
    // Coordinates of the six real venues in scripts/demo-data.mjs. Haversine distance from the lake:
    // Spaces Belvedere 0.99 km, Starbucks Bà Triệu 1.99, Starbucks – Viet Tower 3.64, HQ Au Co Street 4.36,
    // Starbucks Royal City 4.78, Regus Cau Giay 5.77.
    const { service } = setup([
      room('HoanKiem', 21.020219, 105.85549), room('HaiBaTrung', 21.010844, 105.848957),
      room('DongDa', 21.00914, 105.823802), room('CauGiay', 21.008744, 105.8007),
      room('ThanhXuan', 21.003042, 105.814942), room('TayHo', 21.062892, 105.831906),
    ]);
    const result = await service.searchAvailable(slot({ latitude: 21.0285, longitude: 105.8521, radius }));
    expect(result.items.map((item) => item.id)).toEqual(expected);
    for (const item of result.items) expect(item.distanceKm).toBeLessThanOrEqual(radius);
  });
});
