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
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsString()
  action?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsString()
  entityType?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsUUID()
  actorUserId?: string;
}
