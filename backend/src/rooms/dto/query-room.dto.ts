import { Transform, Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { PaginationQueryDTO } from '../../common/dto/pagination-query.dto.js';

export class QueryRoomDTO extends PaginationQueryDTO {
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsOptional()
  @IsString()
  @MaxLength(150)
  q?: string;

  @IsOptional()
  @IsUUID()
  providerId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(2_147_483_647)
  minCapacity?: number;

  @IsIn(['name', 'createdAt', 'capacity'])
  sortBy: 'name' | 'createdAt' | 'capacity'
    = 'createdAt';
}