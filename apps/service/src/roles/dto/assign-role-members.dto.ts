import { ApiProperty } from '@nestjs/swagger';
import { IsArray, IsUUID } from 'class-validator';

/**
 * Request payload for replacing all members assigned to a role.
 */
export class AssignRoleMembersDto {
  @ApiProperty({
    type: [String],
    format: 'uuid',
    example: ['550e8400-e29b-41d4-a716-446655440000'],
    description: 'Danh sách UUID nhân viên được gán vai trò này',
  })
  @IsArray({ message: 'Danh sách nhân viên không hợp lệ' })
  @IsUUID(undefined, {
    each: true,
    message: 'ID nhân viên phải là UUID hợp lệ',
  })
  userIds: string[];
}
