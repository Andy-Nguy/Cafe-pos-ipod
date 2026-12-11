import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IOpenShiftDto } from '@ipos/shared';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';

export class OpenShiftDto implements IOpenShiftDto {
  @ApiProperty({ example: 1000000, description: 'Tiền mặt đầu ca (VNĐ)' })
  @Type(() => Number)
  @IsInt({ message: 'Tiền mặt đầu ca phải là số nguyên' })
  @Min(0, { message: 'Tiền mặt đầu ca không được âm' })
  openingCash: number;

  @ApiPropertyOptional({ example: 'Ca chiều quầy 01' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string | null;
}
