import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ICloseShiftDto } from '@ipos/shared';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';

export class CloseShiftDto implements ICloseShiftDto {
  @ApiProperty({ example: 3500000, description: 'Tiền mặt kiểm kê cuối ca (VNĐ)' })
  @Type(() => Number)
  @IsInt({ message: 'Tiền mặt cuối ca phải là số nguyên' })
  @Min(0, { message: 'Tiền mặt cuối ca không được âm' })
  closingCash: number;

  @ApiPropertyOptional({ example: 'Khớp két cuối ca' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string | null;
}
