import { ApiProperty } from '@nestjs/swagger';
import { PermissionCodeEnum } from '@ipos/shared';
import { IsArray, IsEnum } from 'class-validator';

/**
 * Request payload for replacing all permissions assigned to a role.
 */
export class AssignRolePermissionsDto {
  @ApiProperty({
    enum: PermissionCodeEnum,
    isArray: true,
    example: [
      PermissionCodeEnum.VIEW_USER_LIST,
      PermissionCodeEnum.VIEW_ROLE_LIST,
    ],
    description: 'Danh sách mã quyền hạn mới của vai trò',
  })
  @IsArray({ message: 'Danh sách quyền hạn không hợp lệ' })
  @IsEnum(PermissionCodeEnum, {
    each: true,
    message: 'Mã quyền hạn không hợp lệ',
  })
  permissionCodes: PermissionCodeEnum[];
}
