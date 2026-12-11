import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';

/**
 * Request payload for admin-initiated user password reset.
 */
export class ResetPasswordDto {
  @ApiProperty({
    example: 'ResetStrongPass123!',
    minLength: 8,
    maxLength: 128,
    description: 'Mật khẩu mới (8-128 ký tự)',
  })
  @IsString({ message: 'Mật khẩu mới không hợp lệ' })
  @MinLength(8, { message: 'Mật khẩu mới phải có ít nhất 8 ký tự' })
  @MaxLength(128, { message: 'Mật khẩu mới không được vượt quá 128 ký tự' })
  newPassword: string;
}
