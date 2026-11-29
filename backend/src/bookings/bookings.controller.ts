import {
  Query,
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Roles } from '../auth/decorators/role-decorators.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth/jwt-auth.guard.js';
import type { AuthenticatedRequest } from '../auth/guards/jwt-auth/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles/roles.guard.js';
import { Role } from '../users/entities/user.entity.js';
import { BookingsService } from './bookings.service.js';
import { CreateBookingDTO } from './dto/create-booking.dto.js';
import { BookingStatus } from './entities/booking.entity.js';
import { BookingReasonDTO } from './dto/booking-reason.dto.js';
import { QueryBookingDTO } from './dto/query-booking.dto.js';
@Controller('bookings')
@UseGuards(JwtAuthGuard, RolesGuard)
export class BookingsController {
  constructor(private readonly bookingsService: BookingsService) {}

  @Post()
  @Roles(Role.CUSTOMER)
  create(
    @Body() dto: CreateBookingDTO,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.bookingsService.createBooking(dto, request.user!);
  }

 @Get('me')
@Roles(Role.CUSTOMER)
findMine(
  @Req() request: AuthenticatedRequest,
  @Query() query: QueryBookingDTO,
) {
  return this.bookingsService.findMine(
    request.user!.sub,
    query,
  );
}

@Get()
@Roles(Role.STAFF, Role.ADMIN)
findAll(@Query() query: QueryBookingDTO) {
  return this.bookingsService.findAll(query);
}

  @Get(':id/cancellation-preview')
  @Roles(Role.CUSTOMER, Role.STAFF, Role.ADMIN)
  cancellationPreview(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.bookingsService.cancellationPreview(id, request.user!);
  }

  @Get(':id')
  @Roles(Role.CUSTOMER, Role.STAFF, Role.ADMIN)
  findBooking(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.bookingsService.findBooking(id, request.user!);
  }

  @Patch(':id/confirm')
  @Roles(Role.STAFF, Role.ADMIN)
  confirm(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.bookingsService.transition(
      id,
      BookingStatus.CONFIRMED,
      request.user!,
    );
  }

  @Patch(':id/reject')
  @Roles(Role.STAFF, Role.ADMIN)
  reject(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: BookingReasonDTO,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.bookingsService.transition(
      id,
      BookingStatus.REJECTED,
      request.user!,
      dto?.reason,
    );
  }

  @Patch(':id/cancel')
  @Roles(Role.CUSTOMER, Role.STAFF, Role.ADMIN)
  cancel(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: BookingReasonDTO,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.bookingsService.transition(
      id,
      BookingStatus.CANCELLED,
      request.user!,
      dto?.reason,
    );
  }
}