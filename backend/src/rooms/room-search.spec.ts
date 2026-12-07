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

function room(id: string, latitude: number | null, longitude: number | null): Room {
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
});
