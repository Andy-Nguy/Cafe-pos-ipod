import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ICreateUserDto } from '@ipos/shared';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

/**
 * Request payload for admin user provisioning.
 */
export class CreateUserDto implements ICreateUserDto {
  @ApiProperty({
    example: 'barista@cafepos.vn',
    description: 'Email đăng nhập của nhân viên',
  })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value
  )
  @IsEmail({}, { message: 'Email không hợp lệ' })
  @MaxLength(255, { message: 'Email không được vượt quá 255 ký tự' })
  email: string;

  @ApiProperty({
    example: 'Nguyễn Văn A',
    description: 'Họ và tên nhân viên',
  })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Họ tên không hợp lệ' })
  @IsNotEmpty({ message: 'Vui lòng nhập họ tên nhân viên' })
  @MaxLength(255, { message: 'Họ tên không được vượt quá 255 ký tự' })
  fullName: string;

  @ApiPropertyOptional({
    example: '0901234567',
    nullable: true,
    description: 'Số điện thoại liên hệ',
  })
  @IsOptional()
  @Transform(({ value }) => {
    if (typeof value !== 'string') {
      return value;
    }
    const trimmed = value.trim();
    return trimmed === '' ? null : trimmed;
  })
  @IsString({ message: 'Số điện thoại không hợp lệ' })
  @MaxLength(20, { message: 'Số điện thoại không được vượt quá 20 ký tự' })
  phone?: string | null;

  @ApiProperty({
    example: 'StaffPass123!',
    minLength: 8,
    maxLength: 128,
    description: 'Mật khẩu khởi tạo (8-128 ký tự)',
  })
  @IsString({ message: 'Mật khẩu không hợp lệ' })
  @MinLength(8, { message: 'Mật khẩu phải có ít nhất 8 ký tự' })
  @MaxLength(128, { message: 'Mật khẩu không được vượt quá 128 ký tự' })
  password: string;

  @ApiProperty({
    example: [4],
    type: [Number],
    description: 'Danh sách ID vai trò gán cho nhân viên',
  })
  @IsArray({ message: 'Danh sách vai trò không hợp lệ' })
  @ArrayMinSize(1, { message: 'Phải chọn ít nhất một vai trò' })
  @Type(() => Number)
  @IsInt({ each: true, message: 'ID vai trò phải là số nguyên' })
  @Min(1, { each: true, message: 'ID vai trò không hợp lệ' })
  roleIds: number[];

  @ApiPropertyOptional({
    default: true,
    description: 'Bắt buộc nhân viên đổi mật khẩu trong lần đăng nhập đầu tiên',
  })
  @IsOptional()
  @IsBoolean({ message: 'Giá trị mustChangePassword không hợp lệ' })
  mustChangePassword?: boolean;
}
