import type { IAuditLogItem, IPaginatedResponse } from '@ipos/shared';
import { apiClient } from './api.service';

export interface IQueryAuditLogsParams {
  page?: number;
  limit?: number;
  action?: string;
  entityType?: string;
  actorUserId?: string;
}

export const auditLogsApi = {
  async findAll(
    params?: IQueryAuditLogsParams
  ): Promise<IPaginatedResponse<IAuditLogItem>> {
    const { data } = await apiClient.get<IPaginatedResponse<IAuditLogItem>>(
      '/audit-logs',
      { params }
    );
    return data;
  },
};
