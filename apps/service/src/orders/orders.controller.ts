import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  IOrderDetail,
  IPaginatedResponse,
  PermissionCodeEnum,
} from '@ipos/shared';
import type { Request } from 'express';
import { SWAGGER_BEARER_AUTH_NAME } from '../config/swagger.config';
import { CheckPermissions } from '../decorators/check-permissions.decorator';
import { CurrentUser, IRequestUser } from '../decorators/current-user.decorator';
import { CreateOrderDto } from './dto/create-order.dto';
import { QueryOrdersDto } from './dto/query-orders.dto';
import { OrdersService } from './orders.service';

@ApiTags('Orders')
@ApiBearerAuth(SWAGGER_BEARER_AUTH_NAME)
@Controller('orders')
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Get()
  @CheckPermissions(
    PermissionCodeEnum.CREATE_ORDER,
    PermissionCodeEnum.PROCESS_PAYMENT
  )
  @ApiOperation({ summary: 'Lấy danh sách đơn hàng (hỗ trợ lọc UNPAID/PAID/CANCELLED)' })
  findAll(
    @Query() query: QueryOrdersDto
  ): Promise<IPaginatedResponse<IOrderDetail>> {
    return this.ordersService.findAll(query);
  }

  @Get(':id')
  @CheckPermissions(
    PermissionCodeEnum.CREATE_ORDER,
    PermissionCodeEnum.PROCESS_PAYMENT
  )
  @ApiOperation({ summary: 'Xem chi tiết một đơn hàng kèm danh sách món và thanh toán' })
  findOne(@Param('id', ParseIntPipe) id: number): Promise<IOrderDetail> {
    return this.ordersService.findOne(id);
  }

  @Post()
  @CheckPermissions(PermissionCodeEnum.CREATE_ORDER)
  @ApiOperation({ summary: 'Tạo đơn bán hàng mới ở trạng thái UNPAID (UC-05 & UC-06)' })
  create(
    @CurrentUser() currentUser: IRequestUser,
    @Body() dto: CreateOrderDto,
    @Req() req: Request
  ): Promise<IOrderDetail> {
    return this.ordersService.createOrder(currentUser, dto, req.ip ?? null);
  }

  @Patch(':id')
  @CheckPermissions(PermissionCodeEnum.CREATE_ORDER)
  @ApiOperation({ summary: 'Cập nhật đơn hàng đang ở trạng thái UNPAID' })
  update(
    @CurrentUser() currentUser: IRequestUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CreateOrderDto,
    @Req() req: Request
  ): Promise<IOrderDetail> {
    return this.ordersService.updateUnpaidOrder(
      currentUser,
      id,
      dto,
      req.ip ?? null
    );
  }

  @Patch(':id/cancel')
  @CheckPermissions(PermissionCodeEnum.CREATE_ORDER)
  @ApiOperation({ summary: 'Hủy đơn hàng chưa thanh toán' })
  cancel(
    @CurrentUser() currentUser: IRequestUser,
    @Param('id', ParseIntPipe) id: number,
    @Req() req: Request
  ): Promise<IOrderDetail> {
    return this.ordersService.cancelOrder(currentUser, id, req.ip ?? null);
  }
}
