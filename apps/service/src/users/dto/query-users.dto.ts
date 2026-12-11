import { ApiPropertyOptional } from '@nestjs/swagger';
import { AccountStatusEnum } from '@ipos/shared';
import { Transform } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

const emptyStringToUndefined = ({ value }: { value: unknown }) => {
  if (typeof value !== 'string') {
    return value;
  }
  const trimmed = value.trim();
  return trimmed === '' ? undefined : trimmed;
};

const emptyStringToUndefinedNumber = ({ value }: { value: unknown }) => {
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed === '' ? undefined : Number(trimmed);
  }
  return value;
};

/**
 * Query parameters for paginated user listing and filtering.
 */
export class QueryUsersDto {
  @ApiPropertyOptional({ default: 1, minimum: 1, description: 'Trang hiện tại' })
  @IsOptional()
  @Transform(emptyStringToUndefinedNumber)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({
    default: 20,
    minimum: 1,
    maximum: 100,
    description: 'Số bản ghi mỗi trang',
  })
  @IsOptional()
  @Transform(emptyStringToUndefinedNumber)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  @ApiPropertyOptional({
    example: 'nguyen',
    description: 'Tìm kiếm theo họ tên hoặc email',
  })
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsString()
  search?: string;

  @ApiPropertyOptional({
    enum: AccountStatusEnum,
    description: 'Lọc theo trạng thái tài khoản',
  })
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsEnum(AccountStatusEnum)
  accountStatus?: AccountStatusEnum;

  @ApiPropertyOptional({
    example: 4,
    minimum: 1,
    description: 'Lọc theo ID vai trò',
  })
  @IsOptional()
  @Transform(emptyStringToUndefinedNumber)
  @IsInt()
  @Min(1)
  roleId?: number;
}
