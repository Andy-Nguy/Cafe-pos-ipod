import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, IsUUID, Max, Min } from 'class-validator';

const emptyStringToUndefined = ({ value }: { value: unknown }) => {
  if (typeof value !== 'string') {
    return value;
  }
  const trimmed = value.trim();
  return trimmed === '' ? undefined : trimmed;
};

export class QueryAuditLogsDto {
  @ApiPropertyOptional({ default: 1, minimum: 1, description: 'Trang hiện tại' })
  @IsOptional()
  @Type(() => Number)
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
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  @ApiPropertyOptional({
    example: 'AUTH_CHANGE_PASSWORD',
    description: 'Lọc theo mã hành động',
  })
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsString()
  action?: string;

  @ApiPropertyOptional({
    example: 'profile',
    description: 'Lọc theo loại đối tượng',
  })
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsString()
  entityType?: string;

  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Lọc theo UUID người thực hiện',
  })
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsUUID()
  actorUserId?: string;
}
