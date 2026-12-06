import { ApiPropertyOptional } from '@nestjs/swagger';
import { IUpdateRoleDto } from '@ipos/shared';
import { Transform } from 'class-transformer';
import {
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  ValidateIf,
} from 'class-validator';

/**
 * Request payload for updating a role's display name and description.
 */
export class UpdateRoleDto implements IUpdateRoleDto {
  @ApiPropertyOptional({
    example: 'Thu ngân ca khuya',
    description: 'Tên hiển thị mới của vai trò (không thay đổi mã code)',
  })
  @ValidateIf((_, value) => value !== undefined)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Tên vai trò không hợp lệ' })
  @IsNotEmpty({ message: 'Tên vai trò không được để trống' })
  @MaxLength(150, { message: 'Tên vai trò không được vượt quá 150 ký tự' })
  displayName?: string;

  @ApiPropertyOptional({
    example: 'Phụ trách ca 22h-02h',
    nullable: true,
    description: 'Mô tả vai trò (truyền null hoặc rỗng để xóa)',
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
}
