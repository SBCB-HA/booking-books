import { ApiProperty } from '@nestjs/swagger';
import { IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class ResetPasswordDto {
  @ApiProperty({ description: 'Token nhận trong liên kết email', writeOnly: true })
  @IsString()
  @Matches(/^[a-f0-9]{64}$/i, { message: 'Liên kết đặt lại mật khẩu không hợp lệ' })
  token!: string;

  @ApiProperty({
    description: 'Tối thiểu 8 ký tự, có chữ cái và chữ số, tối đa 72 byte UTF-8',
    format: 'password',
    writeOnly: true,
  })
  @IsString()
  @MinLength(8)
  @MaxLength(72)
  @Matches(/^(?=.*[A-Za-z])(?=.*\d)/, {
    message: 'Mật khẩu cần có chữ cái và chữ số',
  })
  password!: string;
}
