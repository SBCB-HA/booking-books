import 'reflect-metadata';
import 'dotenv/config';
import { fileURLToPath } from 'node:url';
import { DataSource } from 'typeorm';
import { User } from '../users/entities/user.entity.js';
import { PasswordResetToken } from '../auth/entities/password-reset-token.entity.js';
import { Provider } from '../providers/entities/providers.entity.js';
import { Room } from '../rooms/entities/room.entity/room.entity.js';
import { RoomBlock } from '../room-blocks/entities/room-block.entity/room-block.entity.js';
import { Booking } from '../bookings/entities/booking.entity.js';
const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error('Thiếu DATABASE_URL');
}

export default new DataSource({
  type: 'postgres',
  url: databaseUrl,
  entities: [User, PasswordResetToken, Provider,Room, RoomBlock,Booking],
  migrations: [
    fileURLToPath(new URL('./migrations/*.js', import.meta.url)),
  ],
  synchronize: false,
});