import { Controller, Get, Query } from '@nestjs/common';
import {
  IAuditLogItem,
  IPaginatedResponse,
  PermissionCodeEnum,
} from '@ipos/shared';
import { CheckPermissions } from '../decorators/check-permissions.decorator';
import { AuditLogsService } from './audit-logs.service';
import { QueryAuditLogsDto } from './dto/query-audit-logs.dto';

@Controller('audit-logs')
export class AuditLogsController {
  constructor(private readonly auditLogsService: AuditLogsService) {}

  @Get()
  @CheckPermissions(PermissionCodeEnum.VIEW_AUDIT_LOG)
  findAll(
    @Query() query: QueryAuditLogsDto
  ): Promise<IPaginatedResponse<IAuditLogItem>> {
    return this.auditLogsService.findAll(query);
  }
}
