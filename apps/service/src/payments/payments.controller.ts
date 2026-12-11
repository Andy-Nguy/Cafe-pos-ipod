import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Post,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  IPaymentCompletionResult,
  IQrInitiateResponse,
  PermissionCodeEnum,
} from '@ipos/shared';
import type { Request } from 'express';
import { SWAGGER_BEARER_AUTH_NAME } from '../config/swagger.config';
import { CheckPermissions } from '../decorators/check-permissions.decorator';
import { CurrentUser, IRequestUser } from '../decorators/current-user.decorator';
import { CashPaymentDto } from './dto/cash-payment.dto';
import { QrConfirmDto } from './dto/qr-confirm.dto';
import { PaymentsService } from './payments.service';

@ApiTags('Payments')
@ApiBearerAuth(SWAGGER_BEARER_AUTH_NAME)
@Controller('orders/:orderId/payments')
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Post('cash')
  @HttpCode(HttpStatus.OK)
  @CheckPermissions(PermissionCodeEnum.PROCESS_PAYMENT)
  @ApiOperation({
    summary:
      'Thanh toán tiền mặt cho đơn hàng UNPAID, trừ kho, tạo phiếu bar và hàng đợi in (UC-07)',
  })
  payByCash(
    @CurrentUser() currentUser: IRequestUser,
    @Param('orderId', ParseIntPipe) orderId: number,
    @Body() dto: CashPaymentDto,
    @Req() req: Request
  ): Promise<IPaymentCompletionResult> {
    return this.paymentsService.payByCash(
      currentUser,
      orderId,
      dto,
      req.ip ?? null
    );
  }

  @Post('qr/initiate')
  @HttpCode(HttpStatus.OK)
  @CheckPermissions(PermissionCodeEnum.PROCESS_PAYMENT)
  @ApiOperation({
    summary: 'Khởi tạo giao dịch và mã QR chuyển khoản (UC-08, đơn giữ trạng thái UNPAID)',
  })
  initiateQr(
    @CurrentUser() currentUser: IRequestUser,
    @Param('orderId', ParseIntPipe) orderId: number
  ): Promise<IQrInitiateResponse> {
    return this.paymentsService.initiateQrPayment(currentUser, orderId);
  }

  @Post('qr/confirm')
  @HttpCode(HttpStatus.OK)
  @CheckPermissions(PermissionCodeEnum.PROCESS_PAYMENT)
  @ApiOperation({
    summary:
      'Đối chiếu mã tham chiếu & số tiền thực nhận để xác nhận thanh toán QR (UC-08)',
  })
  confirmQr(
    @CurrentUser() currentUser: IRequestUser,
    @Param('orderId', ParseIntPipe) orderId: number,
    @Body() dto: QrConfirmDto,
    @Req() req: Request
  ): Promise<IPaymentCompletionResult> {
    return this.paymentsService.confirmQrPayment(
      currentUser,
      orderId,
      dto,
      req.ip ?? null
    );
  }
}
