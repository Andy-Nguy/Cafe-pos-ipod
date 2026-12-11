import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IPermissionInfo, PermissionCodeEnum } from '@ipos/shared';
import { SWAGGER_BEARER_AUTH_NAME } from '../config/swagger.config';
import { CheckPermissions } from '../decorators/check-permissions.decorator';
import { PermissionsService } from './permissions.service';

@ApiTags('Permissions')
@ApiBearerAuth(SWAGGER_BEARER_AUTH_NAME)
@Controller('permissions')
export class PermissionsController {
  constructor(private readonly permissionsService: PermissionsService) {}

  @Get()
  @CheckPermissions(PermissionCodeEnum.VIEW_ROLE_LIST)
  @ApiOperation({
    summary: 'Lấy danh sách quyền hạn trong hệ thống (VIEW_ROLE_LIST)',
  })
  findAll(): Promise<IPermissionInfo[]> {
    return this.permissionsService.findAll();
  }
}
