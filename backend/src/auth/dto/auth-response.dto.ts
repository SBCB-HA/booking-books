import { ApiProperty } from '@nestjs/swagger';
import { Role } from '../../users/entities/user.entity.js';

export class UserResponseDTO {
  @ApiProperty({
    example: '41a8f701-2cf4-41a9-88c6-642cbf355518',
  })
  id!: string;

  @ApiProperty({ example: 'Nguyễn Văn An' })
  name!: string;

  @ApiProperty({ example: 'an@example.com' })
  email!: string;

  @ApiProperty({
    enum: Role,
    example: Role.CUSTOMER,
  })
  role!: Role;
}

export class LoginResponseDTO {
  @ApiProperty({ type: () => UserResponseDTO })
  user!: UserResponseDTO;
}

export class LogoutResponseDTO {
  @ApiProperty({ example: 'Đăng xuất thành công' })
  message!: string;
}