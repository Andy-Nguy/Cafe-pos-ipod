import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IPosMenuResponse, PermissionCodeEnum } from '@ipos/shared';
import { SWAGGER_BEARER_AUTH_NAME } from '../config/swagger.config';
import { CheckPermissions } from '../decorators/check-permissions.decorator';
import { PosMenuService } from './pos-menu.service';

@ApiTags('POS Menu')
@ApiBearerAuth(SWAGGER_BEARER_AUTH_NAME)
@Controller('pos/menu')
export class PosMenuController {
  constructor(private readonly posMenuService: PosMenuService) {}

  @Get()
  @CheckPermissions(
    PermissionCodeEnum.VIEW_POS_MENU,
    PermissionCodeEnum.CREATE_ORDER
  )
  @ApiOperation({
    summary: 'Lấy danh mục, sản phẩm, size và topping phục vụ bán hàng POS (UC-05)',
  })
  getMenu(): Promise<IPosMenuResponse> {
    return this.posMenuService.getPosMenu();
  }
}
