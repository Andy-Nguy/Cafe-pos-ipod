import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ICashPaymentDto } from '@ipos/shared';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export class CashPaymentDto implements ICashPaymentDto {
  @ApiProperty({ example: 200000, description: 'Số tiền mặt khách đưa (VNĐ)' })
  @Type(() => Number)
  @IsInt({ message: 'Số tiền khách đưa phải là số nguyên' })
  @Min(0, { message: 'Số tiền khách đưa không được âm' })
  amountReceived: number;

  @ApiPropertyOptional({ example: 'Khách đưa tờ 200k' })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string | null;

  @ApiPropertyOptional({
    default: false,
    description: 'Tùy chọn mô phỏng lỗi máy in để kiểm thử ngoại lệ UC-07',
  })
  @IsOptional()
  @IsBoolean()
  simulatePrinterError?: boolean;
}
