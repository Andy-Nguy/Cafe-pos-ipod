import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IQrConfirmDto } from '@ipos/shared';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export class QrConfirmDto implements IQrConfirmDto {
  @ApiPropertyOptional({ example: 1, description: 'ID bản ghi Payment PENDING (tùy chọn)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  paymentId?: number;

  @ApiProperty({
    example: 'NOVA0128AB12',
    description: 'Mã tham chiếu chuyển khoản cần đối chiếu với giao dịch QR',
  })
  @IsString()
  @IsNotEmpty({ message: 'Vui lòng nhập mã tham chiếu giao dịch' })
  @MaxLength(100)
  referenceCode: string;

  @ApiProperty({
    example: 189000,
    description: 'Số tiền thực nhận từ ngân hàng (VNĐ)',
  })
  @Type(() => Number)
  @IsInt({ message: 'Số tiền thực nhận phải là số nguyên' })
  @Min(0, { message: 'Số tiền thực nhận không được âm' })
  paidAmount: number;

  @ApiPropertyOptional({
    example: 'FT261210998877',
    description: 'Mã giao dịch ngân hàng (chống xác nhận trùng giao dịch)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  bankTransactionId?: string | null;

  @ApiPropertyOptional({ example: 'Thu ngân đã kiểm tra biến động số dư' })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string | null;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  simulatePrinterError?: boolean;
}
