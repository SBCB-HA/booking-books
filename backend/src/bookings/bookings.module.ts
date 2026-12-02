import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module.js';
import { Provider } from '../providers/entities/providers.entity.js';
import { Room } from '../rooms/entities/room.entity/room.entity.js';
import { RoomBlock } from '../room-blocks/entities/room-block.entity/room-block.entity.js';
import { Booking } from './entities/booking.entity.js';
import { BookingsController } from './bookings.controller.js';
import { BookingsService } from './bookings.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([Booking, Room, Provider, RoomBlock]),
    AuthModule,
  ],
  controllers: [BookingsController],
  providers: [BookingsService],
})
export class BookingsModule {}