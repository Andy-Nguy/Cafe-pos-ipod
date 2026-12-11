import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMinSize, IsArray, IsInt, Min } from 'class-validator';

/**
 * Request payload for replacing a user's assigned roles.
 */
export class AssignUserRolesDto {
  @ApiProperty({
    example: [3, 4],
    type: [Number],
    description: 'Danh sách ID vai trò mới được gán cho nhân viên',
  })
  @IsArray({ message: 'Danh sách vai trò không hợp lệ' })
  @ArrayMinSize(1, { message: 'Phải chọn ít nhất một vai trò' })
  @Type(() => Number)
  @IsInt({ each: true, message: 'ID vai trò phải là số nguyên' })
  @Min(1, { each: true, message: 'ID vai trò không hợp lệ' })
  roleIds: number[];
}
