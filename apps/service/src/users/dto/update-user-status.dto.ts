import { ApiProperty } from '@nestjs/swagger';
import { AccountStatusEnum } from '@ipos/shared';
import { IsEnum } from 'class-validator';

/**
 * Request payload for activating or disabling a user account.
 */
export class UpdateUserStatusDto {
  @ApiProperty({
    enum: AccountStatusEnum,
    example: AccountStatusEnum.INACTIVE,
    description: 'Trạng thái tài khoản (active | inactive)',
  })
  @IsEnum(AccountStatusEnum, {
    message: 'Trạng thái tài khoản phải là active hoặc inactive',
  })
  accountStatus: AccountStatusEnum;
}
