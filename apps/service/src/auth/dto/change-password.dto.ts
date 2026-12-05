import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';

/**
 * Request payload for authenticated self-service password change.
 */
export class ChangePasswordDto {
  @ApiProperty({
    example: 'CurrentPass123!',
    description: 'Mật khẩu hiện tại',
  })
  @IsString({ message: 'Mật khẩu hiện tại không hợp lệ' })
  @IsNotEmpty({ message: 'Vui lòng nhập mật khẩu hiện tại' })
  currentPassword: string;

  @ApiProperty({
    example: 'NewStrongPass123!',
    minLength: 8,
    maxLength: 128,
    description: 'Mật khẩu mới (8-128 ký tự)',
  })
  @IsString({ message: 'Mật khẩu mới không hợp lệ' })
  @MinLength(8, { message: 'Mật khẩu mới phải có ít nhất 8 ký tự' })
  @MaxLength(128, { message: 'Mật khẩu mới không được vượt quá 128 ký tự' })
  newPassword: string;
}
