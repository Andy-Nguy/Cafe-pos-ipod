import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ICreateOrderDto,
  ICreateOrderItemDto,
  OrderTypeEnum,
} from '@ipos/shared';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class CreateOrderItemDto implements ICreateOrderItemDto {
  @ApiProperty({ example: 1, description: 'ID sản phẩm' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  productId: number;

  @ApiProperty({ example: 'M', description: 'Mã size (S, M, L, STD)' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  sizeCode: string;

  @ApiPropertyOptional({ example: '70%' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  sugarLevel?: string | null;

  @ApiPropertyOptional({ example: 'Bình thường' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  iceLevel?: string | null;

  @ApiPropertyOptional({ example: [1, 2], type: [Number] })
  @IsOptional()
  @IsArray()
  @Type(() => Number)
  @IsInt({ each: true })
  @Min(1, { each: true })
  toppingIds?: number[];

  @ApiProperty({ example: 2, minimum: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(99)
  quantity: number;

  @ApiPropertyOptional({ example: 'Ít ngọt, để riêng đá' })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string | null;
}

export class CreateOrderDto implements ICreateOrderDto {
  @ApiProperty({ enum: OrderTypeEnum, example: OrderTypeEnum.DINE_IN })
  @IsEnum(OrderTypeEnum)
  orderType: OrderTypeEnum;

  @ApiPropertyOptional({ example: 'Bàn 05' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  tableLabel?: string | null;

  @ApiPropertyOptional({ example: 'Nguyễn Văn A - 0901234567' })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  deliveryName?: string | null;

  @ApiPropertyOptional({ example: '123 Lê Lợi, Q1' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  deliveryAddress?: string | null;

  @ApiPropertyOptional({
    example: 25000,
    description: 'Phí giao hàng theo địa điểm do nhân viên kiểm tra và nhập (VNĐ)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(5000000)
  deliveryFee?: number;

  @ApiPropertyOptional({ example: 'Làm nhanh giúp khách vội' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string | null;

  @ApiPropertyOptional({
    example: 0,
    description: 'Số tiền giảm giá cố định (VNĐ)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  discountAmount?: number;

  @ApiPropertyOptional({
    example: 10,
    description: 'Phần trăm giảm giá (0-100), ưu tiên nếu discountAmount không truyền',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  discountPercent?: number;

  @ApiProperty({ type: [CreateOrderItemDto] })
  @IsArray()
  @ArrayMinSize(1, { message: 'Đơn hàng phải có ít nhất một món' })
  @ValidateNested({ each: true })
  @Type(() => CreateOrderItemDto)
  items: CreateOrderItemDto[];
}
