import 'reflect-metadata';
import { ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { PermissionCodeEnum } from '@ipos/shared';
import { describe, expect, it, vi } from 'vitest';
import { AuditLogEntity } from '../database/entities';
import { CHECK_PERMISSIONS_KEY } from '../decorators/check-permissions.decorator';
import { AuditLogsController } from './audit-logs.controller';
import { AuditLogsService } from './audit-logs.service';
import { QueryAuditLogsDto } from './dto/query-audit-logs.dto';

describe('AuditLogsService', () => {
  function createMockQueryBuilder(result: [AuditLogEntity[], number] = [[], 0]) {
    const qb = {
      leftJoinAndSelect: vi.fn().mockReturnThis(),
      andWhere: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockReturnThis(),
      addOrderBy: vi.fn().mockReturnThis(),
      skip: vi.fn().mockReturnThis(),
      take: vi.fn().mockReturnThis(),
      getManyAndCount: vi.fn().mockResolvedValue(result),
    };
    return qb;
  }

  function createMockRepo(qb = createMockQueryBuilder()) {
    return {
      create: vi.fn((data: Partial<AuditLogEntity>) => ({ ...data })),
      save: vi.fn(async (entity: Partial<AuditLogEntity>) => ({
        id: 1,
        createdAt: new Date('2026-12-05T03:00:00.000Z'),
        ...entity,
      })),
      createQueryBuilder: vi.fn().mockReturnValue(qb),
    };
  }

  async function createService(repo = createMockRepo()) {
    const moduleRef = await Test.createTestingModule({
      providers: [
        AuditLogsService,
        {
          provide: getRepositoryToken(AuditLogEntity),
          useValue: repo,
        },
      ],
    }).compile();

    return {
      service: moduleRef.get(AuditLogsService),
      repo,
    };
  }

  describe('record', () => {
    it('recursively strips sensitive keys case-insensitively from beforeJson and afterJson while keeping safe fields like tokenVersion', async () => {
      const repo = createMockRepo();
      const { service } = await createService(repo);

      const beforeInput = {
        email: 'staff@cafepos.vn',
        password: 'plain-password',
        PasswordHash: '$2b$10$hash',
        tokenVersion: 1,
        nested: {
          accessToken: 'jwt-access',
          REFRESH_TOKEN: 'jwt-refresh',
          roleCode: 'cashier',
        },
      };

      const afterInput = {
        hash_password: 'hashed-value',
        newPassword: 'new-password',
        oldPassword: 'old-password',
        access_token: 'a-token',
        refreshToken: 'r-token',
        Token: 'generic-token',
        Secret: 'top-secret',
        tokenVersion: 2,
        items: [
          { id: 1, secret: 'nested-array-secret', displayName: 'Quản lý' },
        ],
      };

      const saved = await service.record({
        actorUserId: 'user-uuid-1',
        action: 'USER_UPDATED',
        summary: 'Cập nhật thông tin nhân viên',
        entityType: 'profile',
        entityId: 'user-uuid-2',
        beforeJson: beforeInput,
        afterJson: afterInput,
        ipAddress: '127.0.0.1',
      });

      expect(repo.create).toHaveBeenCalledWith({
        actorUserId: 'user-uuid-1',
        action: 'USER_UPDATED',
        summary: 'Cập nhật thông tin nhân viên',
        entityType: 'profile',
        entityId: 'user-uuid-2',
        beforeJson: {
          email: 'staff@cafepos.vn',
          tokenVersion: 1,
          nested: {
            roleCode: 'cashier',
          },
        },
        afterJson: {
          tokenVersion: 2,
          items: [{ id: 1, displayName: 'Quản lý' }],
        },
        ipAddress: '127.0.0.1',
      });
      expect(repo.save).toHaveBeenCalledTimes(1);
      expect(saved.id).toBe(1);

      // Caller objects must not be mutated
      expect(beforeInput.password).toBe('plain-password');
      expect(afterInput.newPassword).toBe('new-password');
    });

    it('persists using the provided EntityManager when inside a transaction', async () => {
      const defaultRepo = createMockRepo();
      const txRepo = createMockRepo();
      const manager = {
        getRepository: vi.fn((entity) => {
          if (entity === AuditLogEntity) {
            return txRepo;
          }
          throw new Error('Unexpected entity');
        }),
      };

      const { service } = await createService(defaultRepo);

      await service.record({
        actorUserId: null,
        action: 'LOGIN_FAILED',
        summary: 'Đăng nhập thất bại',
        entityType: 'auth',
        entityId: 'unknown',
        manager: manager as never,
      });

      expect(manager.getRepository).toHaveBeenCalledWith(AuditLogEntity);
      expect(txRepo.create).toHaveBeenCalledWith({
        actorUserId: null,
        action: 'LOGIN_FAILED',
        summary: 'Đăng nhập thất bại',
        entityType: 'auth',
        entityId: 'unknown',
        beforeJson: null,
        afterJson: null,
        ipAddress: null,
      });
      expect(txRepo.save).toHaveBeenCalledTimes(1);
      expect(defaultRepo.create).not.toHaveBeenCalled();
      expect(defaultRepo.save).not.toHaveBeenCalled();
    });
  });

  describe('findAll', () => {
    it('returns paginated audit logs ordered by createdAt DESC, id DESC with joined actor', async () => {
      const createdAt = new Date('2026-12-05T03:10:00.000Z');
      const qb = createMockQueryBuilder([
        [
          {
            id: 42,
            actorUserId: 'actor-1',
            actor: {
              id: 'actor-1',
              email: 'admin@cafepos.vn',
              fullName: 'Quản trị hệ thống',
            } as never,
            action: 'ROLE_CREATED',
            summary: 'Tạo vai trò Pha chế trưởng',
            entityType: 'role',
            entityId: '6',
            beforeJson: null,
            afterJson: { displayName: 'Pha chế trưởng' },
            ipAddress: '10.0.0.5',
            createdAt,
          },
        ],
        1,
      ]);
      const repo = createMockRepo(qb);
      const { service } = await createService(repo);

      const response = await service.findAll({});

      expect(repo.createQueryBuilder).toHaveBeenCalledWith('auditLog');
      expect(qb.leftJoinAndSelect).toHaveBeenCalledWith('auditLog.actor', 'actor');
      expect(qb.andWhere).not.toHaveBeenCalled();
      expect(qb.orderBy).toHaveBeenCalledWith('auditLog.createdAt', 'DESC');
      expect(qb.addOrderBy).toHaveBeenCalledWith('auditLog.id', 'DESC');
      expect(qb.skip).toHaveBeenCalledWith(0);
      expect(qb.take).toHaveBeenCalledWith(20);

      expect(response).toEqual({
        items: [
          {
            id: 42,
            actorUserId: 'actor-1',
            actor: {
              id: 'actor-1',
              email: 'admin@cafepos.vn',
              fullName: 'Quản trị hệ thống',
            },
            action: 'ROLE_CREATED',
            summary: 'Tạo vai trò Pha chế trưởng',
            entityType: 'role',
            entityId: '6',
            beforeJson: null,
            afterJson: { displayName: 'Pha chế trưởng' },
            ipAddress: '10.0.0.5',
            createdAt: '2026-12-05T03:10:00.000Z',
          },
        ],
        total: 1,
        page: 1,
        limit: 20,
        totalPages: 1,
      });
    });

    it('applies action, entityType, actorUserId filters and clamps limit to max 100', async () => {
      const qb = createMockQueryBuilder([[], 250]);
      const repo = createMockRepo(qb);
      const { service } = await createService(repo);

      const response = await service.findAll({
        page: 2,
        limit: 500,
        action: 'USER_DISABLED',
        entityType: 'profile',
        actorUserId: '550e8400-e29b-41d4-a716-446655440000',
      });

      expect(qb.andWhere).toHaveBeenCalledWith('auditLog.action = :action', {
        action: 'USER_DISABLED',
      });
      expect(qb.andWhere).toHaveBeenCalledWith('auditLog.entityType = :entityType', {
        entityType: 'profile',
      });
      expect(qb.andWhere).toHaveBeenCalledWith('auditLog.actorUserId = :actorUserId', {
        actorUserId: '550e8400-e29b-41d4-a716-446655440000',
      });
      expect(qb.skip).toHaveBeenCalledWith(100);
      expect(qb.take).toHaveBeenCalledWith(100);
      expect(response).toEqual({
        items: [],
        total: 250,
        page: 2,
        limit: 100,
        totalPages: 3,
      });
    });

    it('returns totalPages 0 when total is 0 and maps null actor cleanly', async () => {
      const qb = createMockQueryBuilder([
        [
          {
            id: 7,
            actorUserId: null,
            actor: null,
            action: 'SYSTEM_SEED',
            summary: 'Khởi tạo dữ liệu',
            entityType: 'system',
            entityId: '0',
            beforeJson: null,
            afterJson: null,
            ipAddress: null,
            createdAt: new Date('2026-12-05T00:00:00.000Z'),
          },
        ],
        0,
      ]);
      const repo = createMockRepo(qb);
      const { service } = await createService(repo);

      const response = await service.findAll({ page: 0, limit: 0 });
      expect(qb.skip).toHaveBeenCalledWith(0);
      expect(qb.take).toHaveBeenCalledWith(1);
      expect(response.page).toBe(1);
      expect(response.limit).toBe(1);
      expect(response.totalPages).toBe(0);
      expect(response.items[0]?.actor).toBeNull();
    });
  });

  describe('QueryAuditLogsDto validation', () => {
    const pipe = new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    });

    it('transforms valid query strings and strips blank optional filters', async () => {
      const dto = (await pipe.transform(
        {
          page: '2',
          limit: '50',
          action: '  LOGIN_SUCCESS  ',
          entityType: '',
          actorUserId: '   ',
        },
        { type: 'query', metatype: QueryAuditLogsDto }
      )) as QueryAuditLogsDto;

      expect(dto).toEqual({
        page: 2,
        limit: 50,
        action: 'LOGIN_SUCCESS',
        entityType: undefined,
        actorUserId: undefined,
      });
    });

    it('rejects limit > 100 and non-UUID actorUserId', async () => {
      await expect(
        pipe.transform(
          { limit: '101' },
          { type: 'query', metatype: QueryAuditLogsDto }
        )
      ).rejects.toThrow();

      await expect(
        pipe.transform(
          { actorUserId: 'not-a-uuid' },
          { type: 'query', metatype: QueryAuditLogsDto }
        )
      ).rejects.toThrow();
    });
  });

  describe('AuditLogsController', () => {
    it('requires VIEW_AUDIT_LOG permission and delegates GET /audit-logs to AuditLogsService', async () => {
      const mockService = {
        findAll: vi.fn().mockResolvedValue({
          items: [],
          total: 0,
          page: 1,
          limit: 20,
          totalPages: 0,
        }),
      };

      const moduleRef = await Test.createTestingModule({
        controllers: [AuditLogsController],
        providers: [
          {
            provide: AuditLogsService,
            useValue: mockService,
          },
        ],
      }).compile();

      const controller = moduleRef.get(AuditLogsController);
      const permissions = Reflect.getMetadata(
        CHECK_PERMISSIONS_KEY,
        AuditLogsController.prototype.findAll
      );
      expect(permissions).toEqual([PermissionCodeEnum.VIEW_AUDIT_LOG]);

      const res = await controller.findAll({ page: 1, limit: 20 });
      expect(mockService.findAll).toHaveBeenCalledWith({ page: 1, limit: 20 });
      expect(res.total).toBe(0);
    });
  });
});
