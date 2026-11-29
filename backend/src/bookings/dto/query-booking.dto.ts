import {
  IsDateString,
  IsEnum,
  IsIn,
  IsOptional,
  IsUUID,
  Matches,
} from 'class-validator';
import { PaginationQueryDTO } from '../../common/dto/pagination-query.dto.js';
import { BookingStatus } from '../entities/booking.entity.js';

export class QueryBookingDTO extends PaginationQueryDTO {
  @IsOptional()
  @IsEnum(BookingStatus)
  status?: BookingStatus;

  @IsOptional()
  @IsUUID()
  roomId?: string;

  @IsOptional()
  @IsDateString({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  fromDate?: string;

  @IsOptional()
  @IsDateString({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  toDate?: string;

  @IsIn(['createdAt', 'startAt', 'totalAmount'])
  sortBy: 'createdAt' | 'startAt' | 'totalAmount' = 'createdAt';
}