import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IAuditLogItem, IPaginatedResponse } from '@ipos/shared';
import { EntityManager, Repository } from 'typeorm';
import { AuditLogEntity } from '../database/entities';
import { QueryAuditLogsDto } from './dto/query-audit-logs.dto';

export interface RecordAuditLogParams {
  actorUserId: string | null;
  action: string;
  summary: string;
  entityType: string;
  entityId: string;
  beforeJson?: Record<string, unknown> | null;
  afterJson?: Record<string, unknown> | null;
  ipAddress?: string | null;
  manager?: EntityManager;
}

const SENSITIVE_AUDIT_KEYS = new Set([
  'password',
  'passwordhash',
  'hash_password',
  'newpassword',
  'oldpassword',
  'accesstoken',
  'access_token',
  'refreshtoken',
  'refresh_token',
  'token',
  'secret',
]);

@Injectable()
export class AuditLogsService {
  constructor(
    @InjectRepository(AuditLogEntity)
    private readonly auditLogRepo: Repository<AuditLogEntity>
  ) {}

  async record(params: RecordAuditLogParams): Promise<AuditLogEntity> {
    const repo = params.manager
      ? params.manager.getRepository(AuditLogEntity)
      : this.auditLogRepo;

    const entity = repo.create({
      actorUserId: params.actorUserId,
      action: params.action,
      summary: params.summary,
      entityType: params.entityType,
      entityId: params.entityId,
      beforeJson: this.scrubJson(params.beforeJson),
      afterJson: this.scrubJson(params.afterJson),
      ipAddress: params.ipAddress ?? null,
    });

    return repo.save(entity);
  }

  async findAll(
    query: QueryAuditLogsDto
  ): Promise<IPaginatedResponse<IAuditLogItem>> {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 20));
    const skip = (page - 1) * limit;

    const qb = this.auditLogRepo
      .createQueryBuilder('auditLog')
      .leftJoinAndSelect('auditLog.actor', 'actor');

    const action = query.action?.trim();
    if (action) {
      qb.andWhere('auditLog.action = :action', { action });
    }

    const entityType = query.entityType?.trim();
    if (entityType) {
      qb.andWhere('auditLog.entityType = :entityType', { entityType });
    }

    const actorUserId = query.actorUserId?.trim();
    if (actorUserId) {
      qb.andWhere('auditLog.actorUserId = :actorUserId', { actorUserId });
    }

    qb.orderBy('auditLog.createdAt', 'DESC')
      .addOrderBy('auditLog.id', 'DESC')
      .skip(skip)
      .take(limit);

    const [entities, total] = await qb.getManyAndCount();

    const items: IAuditLogItem[] = entities.map((entry) => ({
      id: entry.id,
      actorUserId: entry.actorUserId,
      actor: entry.actor
        ? {
            id: entry.actor.id,
            email: entry.actor.email,
            fullName: entry.actor.fullName,
          }
        : null,
      action: entry.action,
      summary: entry.summary,
      entityType: entry.entityType,
      entityId: entry.entityId,
      beforeJson: entry.beforeJson,
      afterJson: entry.afterJson,
      ipAddress: entry.ipAddress,
      createdAt:
        entry.createdAt instanceof Date
          ? entry.createdAt.toISOString()
          : String(entry.createdAt),
    }));

    return {
      items,
      total,
      page,
      limit,
      totalPages: total === 0 ? 0 : Math.ceil(total / limit),
    };
  }

  private scrubJson(
    input?: Record<string, unknown> | null
  ): Record<string, unknown> | null {
    if (input === null || input === undefined) {
      return null;
    }

    return this.scrubValue(input) as Record<string, unknown>;
  }

  private scrubValue(value: unknown): unknown {
    if (value === null || value === undefined) {
      return value;
    }

    if (Array.isArray(value)) {
      return value.map((item) => this.scrubValue(item));
    }

    if (value instanceof Date) {
      return value;
    }

    if (typeof value === 'object') {
      const sanitized: Record<string, unknown> = {};
      for (const [key, entryValue] of Object.entries(
        value as Record<string, unknown>
      )) {
        if (SENSITIVE_AUDIT_KEYS.has(key.toLowerCase())) {
          continue;
        }
        sanitized[key] = this.scrubValue(entryValue);
      }
      return sanitized;
    }

    return value;
  }
}
