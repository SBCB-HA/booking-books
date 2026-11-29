import { IsDateString, Matches } from 'class-validator';

export class RoomAvailabilityQueryDTO {
  @IsDateString({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'date phải có dạng YYYY-MM-DD',
  })
  date!: string;
}