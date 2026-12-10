import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Post,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IShiftInfo, PermissionCodeEnum } from '@ipos/shared';
import type { Request } from 'express';
import { SWAGGER_BEARER_AUTH_NAME } from '../config/swagger.config';
import { CheckPermissions } from '../decorators/check-permissions.decorator';
import { CurrentUser, IRequestUser } from '../decorators/current-user.decorator';
import { CloseShiftDto } from './dto/close-shift.dto';
import { OpenShiftDto } from './dto/open-shift.dto';
import { ShiftsService } from './shifts.service';

@ApiTags('Shifts')
@ApiBearerAuth(SWAGGER_BEARER_AUTH_NAME)
@Controller('shifts')
export class ShiftsController {
  constructor(private readonly shiftsService: ShiftsService) {}

  @Get('current')
  @CheckPermissions(
    PermissionCodeEnum.OPEN_CLOSE_SHIFT,
    PermissionCodeEnum.CREATE_ORDER,
    PermissionCodeEnum.VIEW_POS_MENU
  )
  @ApiOperation({ summary: 'Lấy ca làm việc đang mở hiện tại (UC-05 E5)' })
  getCurrent(): Promise<IShiftInfo | null> {
    return this.shiftsService.getCurrentShift();
  }

  @Post('open')
  @CheckPermissions(PermissionCodeEnum.OPEN_CLOSE_SHIFT)
  @ApiOperation({ summary: 'Mở ca làm việc mới tại quầy POS' })
  openShift(
    @CurrentUser() currentUser: IRequestUser,
    @Body() dto: OpenShiftDto,
    @Req() req: Request
  ): Promise<IShiftInfo> {
    return this.shiftsService.openShift(currentUser, dto, req.ip ?? null);
  }

  @Post(':id/close')
  @HttpCode(HttpStatus.OK)
  @CheckPermissions(PermissionCodeEnum.OPEN_CLOSE_SHIFT)
  @ApiOperation({ summary: 'Đóng ca làm việc hiện tại' })
  closeShift(
    @CurrentUser() currentUser: IRequestUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CloseShiftDto,
    @Req() req: Request
  ): Promise<IShiftInfo> {
    return this.shiftsService.closeShift(currentUser, id, dto, req.ip ?? null);
  }
}
