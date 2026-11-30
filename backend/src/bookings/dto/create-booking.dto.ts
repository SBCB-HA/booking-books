import { Transform } from 'class-transformer';
import {
  IsInt,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateBookingDTO {
  @IsUUID()
  roomId!: string;

  @IsISO8601({ strict: true, strictSeparator: true })
  @Matches(
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/,
    { message: 'startAt phải có ngày giờ và múi giờ' },
  )
  startAt!: string;

  @IsInt()
  @Min(30)
  @Max(720)
  durationMinutes!: number;

  @IsInt()
  @Min(1)
  guests!: number;

  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  contactName!: string;

  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @Matches(/^(?:0\d{9}|\+84\d{9})$/, {
    message: 'Số điện thoại phải có dạng 0xxxxxxxxx hoặc +84xxxxxxxxx',
  })
  contactPhone!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string | null;
}