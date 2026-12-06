import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ICreateRoleDto, PermissionCodeEnum } from '@ipos/shared';
import { Transform } from 'class-transformer';
import {
  IsArray,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

/**
 * Request payload for creating a new custom role.
 */
export class CreateRoleDto implements ICreateRoleDto {
  @ApiProperty({
    example: 'Thu ngân ca tối',
    description: 'Tên hiển thị của vai trò (tự động sinh mã vai trò ASCII)',
  })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Tên vai trò không hợp lệ' })
  @IsNotEmpty({ message: 'Vui lòng nhập tên vai trò' })
  @MaxLength(150, { message: 'Tên vai trò không được vượt quá 150 ký tự' })
  displayName: string;

  @ApiPropertyOptional({
    example: 'Nhân viên thu ngân phụ trách ca tối từ 18h-22h',
    nullable: true,
    description: 'Mô tả vai trò',
  })
  @IsOptional()
  @Transform(({ value }) => {
    if (typeof value !== 'string') {
      return value;
    }
    const trimmed = value.trim();
    return trimmed === '' ? null : trimmed;
  })
  @IsString({ message: 'Mô tả không hợp lệ' })
  description?: string | null;

  @ApiPropertyOptional({
    enum: PermissionCodeEnum,
    isArray: true,
    example: [PermissionCodeEnum.VIEW_USER_LIST],
    description: 'Danh sách mã quyền hạn gán cho vai trò mới',
  })
  @IsOptional()
  @IsArray({ message: 'Danh sách quyền hạn không hợp lệ' })
  @IsEnum(PermissionCodeEnum, {
    each: true,
    message: 'Mã quyền hạn không hợp lệ',
  })
  permissionCodes?: PermissionCodeEnum[];
}
