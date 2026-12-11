import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  IAuditLogItem,
  IPaginatedResponse,
  PermissionCodeEnum,
} from '@ipos/shared';
import { SWAGGER_BEARER_AUTH_NAME } from '../config/swagger.config';
import { CheckPermissions } from '../decorators/check-permissions.decorator';
import { AuditLogsService } from './audit-logs.service';
import { QueryAuditLogsDto } from './dto/query-audit-logs.dto';

@ApiTags('Audit Logs')
@ApiBearerAuth(SWAGGER_BEARER_AUTH_NAME)
@Controller('audit-logs')
export class AuditLogsController {
  constructor(private readonly auditLogsService: AuditLogsService) {}

  @Get()
  @CheckPermissions(PermissionCodeEnum.VIEW_AUDIT_LOG)
  @ApiOperation({ summary: 'Tra cứu nhật ký thao tác hệ thống (cần quyền VIEW_AUDIT_LOG)' })
  findAll(
    @Query() query: QueryAuditLogsDto
  ): Promise<IPaginatedResponse<IAuditLogItem>> {
    return this.auditLogsService.findAll(query);
  }
}
