import 'reflect-metadata';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  ValidationPipe,
} from '@nestjs/common';
import { PermissionCodeEnum, RoleCodeEnum } from '@ipos/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { QueryFailedError } from 'typeorm';
import {
  PermissionEntity,
  ProfileEntity,
  RoleEntity,
  RolePermissionEntity,
  UserRoleEntity,
} from '../database/entities';
import { CHECK_PERMISSIONS_KEY } from '../decorators/check-permissions.decorator';
import { IRequestUser } from '../decorators/current-user.decorator';
import { PermissionsController } from '../permissions/permissions.controller';
import { PermissionsService } from '../permissions/permissions.service';
import { AssignRoleMembersDto } from './dto/assign-role-members.dto';
import { AssignRolePermissionsDto } from './dto/assign-role-permissions.dto';
import { CreateRoleDto } from './dto/create-role.dto';
import { UpdateRoleDto } from './dto/update-role.dto';
import { RolesController } from './roles.controller';
import { RolesService } from './roles.service';
import { slugifyVietnameseRoleCode } from './utils/slugify-vi';

function makeActor(
  roleCode: RoleCodeEnum | string,
  userId = 'actor-uuid-1'
): IRequestUser {
  return {
    userId,
    email: `${roleCode}@cafepos.vn`,
    fullName: `Actor ${roleCode}`,
    roles: [
      {
        id: 1,
        code: roleCode,
        displayName: roleCode,
        isSystem: true,
      },
    ],
    permissions: Object.values(PermissionCodeEnum),
    mustChangePassword: false,
  };
}

function makePermissionEntity(
  id: number,
  code: PermissionCodeEnum | string,
  category = 'Vai trò & Phân quyền'
): PermissionEntity {
  return {
    id,
    code,
    displayName: code,
    category,
    description: null,
  } as PermissionEntity;
}

function makeRoleEntity(
  overrides: Partial<RoleEntity> = {},
  permissionEntities: PermissionEntity[] = []
): RoleEntity {
  const roleId = overrides.id ?? 10;
  return {
    id: roleId,
    code: 'thu_ngan_ca_toi',
    displayName: 'Thu ngân ca tối',
    description: null,
    isSystem: false,
    createdAt: new Date('2026-12-05T00:00:00.000Z'),
    updatedAt: new Date('2026-12-05T00:00:00.000Z'),
    rolePermissions: permissionEntities.map((permission, index) => ({
      id: index + 1,
      roleId,
      permissionId: permission.id,
      permission,
    })),
    ...overrides,
  } as RoleEntity;
}

function makeProfile(
  id: string,
  roleCodes: Array<RoleCodeEnum | string>
): ProfileEntity {
  return {
    id,
    email: `${id}@cafepos.vn`,
    fullName: `User ${id}`,
    userRoles: roleCodes.map((code, index) => ({
      userId: id,
      roleId: index + 1,
      role: makeRoleEntity({
        id: index + 1,
        code,
        displayName: code,
        isSystem: true,
      }),
    })),
  } as ProfileEntity;
}

describe('slugifyVietnameseRoleCode', () => {
  it('converts Vietnamese text including đ/Đ and diacritics into lowercase snake_case', () => {
    expect(slugifyVietnameseRoleCode('Thu ngân ca tối')).toBe(
      'thu_ngan_ca_toi'
    );
    expect(slugifyVietnameseRoleCode('Đầu bếp trưởng')).toBe(
      'dau_bep_truong'
    );
    expect(slugifyVietnameseRoleCode('điều phối & Quản lý (VIP)!')).toBe(
      'dieu_phoi_quan_ly_vip'
    );
  });

  it('throws BadRequestException when slug is empty after normalization', () => {
    expect(() => slugifyVietnameseRoleCode('!!!')).toThrow(BadRequestException);
    expect(() => slugifyVietnameseRoleCode('   ---   ')).toThrow(
      BadRequestException
    );
    expect(() => slugifyVietnameseRoleCode('')).toThrow(BadRequestException);
  });
});

describe('RolesService', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  function createHarness() {
    const userRoleQb = {
      select: vi.fn().mockReturnThis(),
      addSelect: vi.fn().mockReturnThis(),
      innerJoin: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      andWhere: vi.fn().mockReturnThis(),
      groupBy: vi.fn().mockReturnThis(),
      getRawMany: vi.fn().mockResolvedValue([]),
      getMany: vi.fn().mockResolvedValue([]),
      getCount: vi.fn().mockResolvedValue(0),
    };

    const txUserRoleQb = {
      select: vi.fn().mockReturnThis(),
      innerJoin: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      andWhere: vi.fn().mockReturnThis(),
      getRawMany: vi.fn().mockResolvedValue([]),
      getCount: vi.fn().mockResolvedValue(0),
    };

    const roleRepo = {
      find: vi.fn().mockResolvedValue([]),
      findOne: vi.fn().mockResolvedValue(null),
    };

    const permissionRepo = {
      find: vi.fn().mockResolvedValue([]),
    };

    const userRoleRepo = {
      find: vi.fn().mockResolvedValue([]),
      count: vi.fn().mockResolvedValue(0),
      createQueryBuilder: vi.fn().mockReturnValue(userRoleQb),
    };

    const profileRepo = {
      find: vi.fn().mockResolvedValue([]),
    };

    const txRoleRepo = {
      findOne: vi.fn().mockResolvedValue(null),
      create: vi.fn((data: Partial<RoleEntity>) => data as RoleEntity),
      save: vi.fn(async (entity: RoleEntity) => ({
        ...entity,
        id: entity.id ?? 10,
        createdAt: new Date('2026-12-05T00:00:00.000Z'),
        updatedAt: new Date('2026-12-05T00:00:00.000Z'),
      })),
      update: vi.fn().mockResolvedValue({ affected: 1 }),
      delete: vi.fn().mockResolvedValue({ affected: 1 }),
    };

    const txRolePermRepo = {
      delete: vi.fn().mockResolvedValue({ affected: 1 }),
      insert: vi.fn().mockResolvedValue({}),
    };

    const txUserRoleRepo = {
      delete: vi.fn().mockResolvedValue({ affected: 1 }),
      insert: vi.fn().mockResolvedValue({}),
      createQueryBuilder: vi.fn().mockReturnValue(txUserRoleQb),
    };

    const txManager = {
      getRepository: vi.fn((entity: unknown) => {
        if (entity === RoleEntity) {
          return txRoleRepo;
        }
        if (entity === RolePermissionEntity) {
          return txRolePermRepo;
        }
        if (entity === UserRoleEntity) {
          return txUserRoleRepo;
        }
        throw new Error(`Unexpected repository requested: ${String(entity)}`);
      }),
    };

    const dataSource = {
      transaction: vi.fn(
        async (cb: (manager: typeof txManager) => Promise<unknown>) =>
          cb(txManager)
      ),
    };

    const auditLogsService = {
      record: vi.fn().mockResolvedValue({}),
    };

    const service = new RolesService(
      roleRepo as never,
      permissionRepo as never,
      userRoleRepo as never,
      profileRepo as never,
      dataSource as never,
      auditLogsService as never
    );

    return {
      service,
      roleRepo,
      permissionRepo,
      userRoleRepo,
      userRoleQb,
      txUserRoleQb,
      profileRepo,
      txRoleRepo,
      txRolePermRepo,
      txUserRoleRepo,
      txManager,
      dataSource,
      auditLogsService,
    };
  }

  describe('findAll', () => {
    it('returns roles ordered by isSystem DESC, id ASC with permissions and memberCount', async () => {
      const { service, roleRepo, userRoleQb } = createHarness();
      const p1 = makePermissionEntity(1, PermissionCodeEnum.VIEW_USER_LIST);
      const p2 = makePermissionEntity(2, PermissionCodeEnum.VIEW_ROLE_LIST);

      roleRepo.find.mockResolvedValue([
        makeRoleEntity(
          {
            id: 1,
            code: RoleCodeEnum.SUPER_ADMIN,
            displayName: 'Quản trị tối cao',
            isSystem: true,
          },
          [p1, p2]
        ),
        makeRoleEntity(
          {
            id: 6,
            code: 'thu_ngan_ca_toi',
            displayName: 'Thu ngân ca tối',
            isSystem: false,
          },
          [p1]
        ),
      ]);
      userRoleQb.getRawMany.mockResolvedValue([
        { roleId: 1, count: '2' },
        { roleId: 6, count: '5' },
      ]);

      const result = await service.findAll();

      expect(roleRepo.find).toHaveBeenCalledWith({
        relations: { rolePermissions: { permission: true } },
        order: { isSystem: 'DESC', id: 'ASC' },
      });
      expect(result).toHaveLength(2);
      expect(result[0]).toMatchObject({
        id: 1,
        code: RoleCodeEnum.SUPER_ADMIN,
        isSystem: true,
        permissions: [
          PermissionCodeEnum.VIEW_USER_LIST,
          PermissionCodeEnum.VIEW_ROLE_LIST,
        ],
        memberCount: 2,
      });
      expect(result[1]).toMatchObject({
        id: 6,
        code: 'thu_ngan_ca_toi',
        isSystem: false,
        permissions: [PermissionCodeEnum.VIEW_USER_LIST],
        memberCount: 5,
      });
    });
  });

  describe('createRole', () => {
    it('throws ConflictException if generated code already exists inside transaction', async () => {
      const { service, txRoleRepo } = createHarness();
      const actor = makeActor(RoleCodeEnum.OWNER);

      txRoleRepo.findOne.mockResolvedValue(
        makeRoleEntity({ id: 9, code: 'thu_ngan_ca_toi' })
      );

      await expect(
        service.createRole(actor, {
          displayName: 'Thu ngân ca tối',
        })
      ).rejects.toThrow(ConflictException);
    });

    it('maps PostgreSQL 23505 unique constraint violation on save to ConflictException', async () => {
      const { service, txRoleRepo } = createHarness();
      const actor = makeActor(RoleCodeEnum.OWNER);

      txRoleRepo.findOne.mockResolvedValue(null);
      txRoleRepo.save.mockRejectedValue(
        new QueryFailedError(
          'INSERT INTO roles ...',
          [],
          Object.assign(new Error('duplicate key value violates unique constraint'), {
            code: '23505',
          })
        )
      );

      await expect(
        service.createRole(actor, {
          displayName: 'Thu ngân ca tối',
        })
      ).rejects.toThrow(ConflictException);
    });

    it('throws BadRequestException if any permissionCode is unknown', async () => {
      const { service, roleRepo, permissionRepo } = createHarness();
      const actor = makeActor(RoleCodeEnum.OWNER);

      roleRepo.findOne.mockResolvedValue(null);
      permissionRepo.find.mockResolvedValue([
        makePermissionEntity(1, PermissionCodeEnum.VIEW_USER_LIST),
      ]);

      await expect(
        service.createRole(actor, {
          displayName: 'Thu ngân ca tối',
          permissionCodes: [
            PermissionCodeEnum.VIEW_USER_LIST,
            'UNKNOWN_PERMISSION' as PermissionCodeEnum,
          ],
        })
      ).rejects.toThrow(BadRequestException);
    });

    it('creates custom role with slugified code, assigns permissions, and writes ROLE_CREATE audit log', async () => {
      const {
        service,
        roleRepo,
        permissionRepo,
        txRoleRepo,
        txRolePermRepo,
        txManager,
        auditLogsService,
      } = createHarness();
      const actor = makeActor(RoleCodeEnum.OWNER, 'owner-uuid');
      const p1 = makePermissionEntity(1, PermissionCodeEnum.VIEW_USER_LIST);
      const p2 = makePermissionEntity(2, PermissionCodeEnum.VIEW_ROLE_LIST);

      roleRepo.findOne.mockResolvedValueOnce(
        makeRoleEntity(
          {
            id: 10,
            code: 'thu_ngan_ca_toi',
            displayName: 'Thu ngân ca tối',
            description: 'Ca 18h-22h',
            isSystem: false,
          },
          [p1, p2]
        )
      );
      permissionRepo.find.mockResolvedValue([p1, p2]);

      const result = await service.createRole(
        actor,
        {
          displayName: 'Thu ngân ca tối',
          description: ' Ca 18h-22h ',
          permissionCodes: [
            PermissionCodeEnum.VIEW_USER_LIST,
            PermissionCodeEnum.VIEW_ROLE_LIST,
            PermissionCodeEnum.VIEW_USER_LIST,
          ],
        },
        '10.0.0.1'
      );

      expect(txRoleRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          code: 'thu_ngan_ca_toi',
          displayName: 'Thu ngân ca tối',
          description: 'Ca 18h-22h',
          isSystem: false,
        })
      );
      expect(txRolePermRepo.insert).toHaveBeenCalledWith([
        { roleId: 10, permissionId: 1 },
        { roleId: 10, permissionId: 2 },
      ]);
      expect(auditLogsService.record).toHaveBeenCalledWith(
        expect.objectContaining({
          actorUserId: 'owner-uuid',
          action: 'ROLE_CREATE',
          entityType: 'role',
          entityId: '10',
          ipAddress: '10.0.0.1',
          manager: txManager,
        })
      );
      expect(result.code).toBe('thu_ngan_ca_toi');
      expect(result.isSystem).toBe(false);
      expect(result.permissions).toEqual([
        PermissionCodeEnum.VIEW_USER_LIST,
        PermissionCodeEnum.VIEW_ROLE_LIST,
      ]);
    });
  });

  describe('updateRole', () => {
    it('forbids non-super_admin from modifying super_admin role', async () => {
      const { service, roleRepo } = createHarness();
      const owner = makeActor(RoleCodeEnum.OWNER);

      roleRepo.findOne.mockResolvedValue(
        makeRoleEntity({
          id: 1,
          code: RoleCodeEnum.SUPER_ADMIN,
          displayName: 'Quản trị tối cao',
          isSystem: true,
        })
      );

      await expect(
        service.updateRole(owner, 1, { displayName: 'Renamed' })
      ).rejects.toThrow(ForbiddenException);
    });

    it('throws BadRequestException instead of TypeError if displayName is null in service call', async () => {
      const { service, roleRepo } = createHarness();
      const owner = makeActor(RoleCodeEnum.OWNER);

      roleRepo.findOne.mockResolvedValue(
        makeRoleEntity({
          id: 6,
          code: 'thu_ngan_ca_toi',
          displayName: 'Thu ngân ca tối',
          isSystem: false,
        })
      );

      await expect(
        service.updateRole(owner, 6, {
          displayName: null as unknown as string,
        })
      ).rejects.toThrow(BadRequestException);
    });

    it('updates displayName and description without changing code and records ROLE_UPDATE', async () => {
      const {
        service,
        roleRepo,
        txRoleRepo,
        txManager,
        auditLogsService,
      } = createHarness();
      const owner = makeActor(RoleCodeEnum.OWNER, 'owner-uuid');

      roleRepo.findOne
        .mockResolvedValueOnce(
          makeRoleEntity({
            id: 6,
            code: 'thu_ngan_ca_toi',
            displayName: 'Thu ngân ca tối',
            description: null,
            isSystem: false,
          })
        )
        .mockResolvedValueOnce(
          makeRoleEntity({
            id: 6,
            code: 'thu_ngan_ca_toi',
            displayName: 'Thu ngân ca khuya',
            description: '22h-02h',
            isSystem: false,
          })
        );

      const result = await service.updateRole(
        owner,
        6,
        { displayName: ' Thu ngân ca khuya ', description: ' 22h-02h ' },
        '10.0.0.2'
      );

      expect(txRoleRepo.update).toHaveBeenCalledWith(
        { id: 6 },
        { displayName: 'Thu ngân ca khuya', description: '22h-02h' }
      );
      expect(auditLogsService.record).toHaveBeenCalledWith(
        expect.objectContaining({
          actorUserId: 'owner-uuid',
          action: 'ROLE_UPDATE',
          entityType: 'role',
          entityId: '6',
          beforeJson: { displayName: 'Thu ngân ca tối', description: null },
          afterJson: {
            displayName: 'Thu ngân ca khuya',
            description: '22h-02h',
          },
          manager: txManager,
        })
      );
      expect(result.code).toBe('thu_ngan_ca_toi');
      expect(result.displayName).toBe('Thu ngân ca khuya');
    });
  });

  describe('deleteRole', () => {
    it('throws ForbiddenException when trying to delete a system role (isSystem === true)', async () => {
      const { service, roleRepo } = createHarness();
      const superAdmin = makeActor(RoleCodeEnum.SUPER_ADMIN);

      roleRepo.findOne.mockResolvedValue(
        makeRoleEntity({
          id: 4,
          code: RoleCodeEnum.CASHIER,
          displayName: 'Thu ngân',
          isSystem: true,
        })
      );

      await expect(service.deleteRole(superAdmin, 4)).rejects.toThrow(
        ForbiddenException
      );
    });

    it('throws ConflictException when custom role still has active members in user_roles (checked inside transaction)', async () => {
      const { service, roleRepo, txUserRoleQb, txRoleRepo } = createHarness();
      const owner = makeActor(RoleCodeEnum.OWNER);

      roleRepo.findOne.mockResolvedValue(
        makeRoleEntity({
          id: 7,
          code: 'phuc_vu_parttime',
          displayName: 'Phục vụ part-time',
          isSystem: false,
        })
      );
      txUserRoleQb.getCount.mockResolvedValue(3);

      await expect(service.deleteRole(owner, 7)).rejects.toThrow(
        ConflictException
      );
      expect(txUserRoleQb.innerJoin).toHaveBeenCalledWith(
        'userRole.user',
        'profile',
        'profile.deletedAt IS NULL'
      );
      expect(txRoleRepo.delete).not.toHaveBeenCalled();
    });

    it('deletes custom role when only soft-deleted users hold user_roles rows (active count === 0) and writes ROLE_DELETE audit log', async () => {
      const {
        service,
        roleRepo,
        txUserRoleQb,
        txRoleRepo,
        txManager,
        auditLogsService,
      } = createHarness();
      const owner = makeActor(RoleCodeEnum.OWNER, 'owner-uuid');

      roleRepo.findOne.mockResolvedValue(
        makeRoleEntity({
          id: 7,
          code: 'phuc_vu_parttime',
          displayName: 'Phục vụ part-time',
          description: null,
          isSystem: false,
        })
      );
      txUserRoleQb.getCount.mockResolvedValue(0);

      const res = await service.deleteRole(owner, 7, '10.0.0.3');

      expect(txUserRoleQb.innerJoin).toHaveBeenCalledWith(
        'userRole.user',
        'profile',
        'profile.deletedAt IS NULL'
      );
      expect(txRoleRepo.delete).toHaveBeenCalledWith({ id: 7 });
      expect(auditLogsService.record).toHaveBeenCalledWith(
        expect.objectContaining({
          actorUserId: 'owner-uuid',
          action: 'ROLE_DELETE',
          entityType: 'role',
          entityId: '7',
          afterJson: null,
          ipAddress: '10.0.0.3',
          manager: txManager,
        })
      );
      expect(res.message).toBeTruthy();
    });

    it('throws NotFoundException when role does not exist', async () => {
      const { service, roleRepo } = createHarness();
      roleRepo.findOne.mockResolvedValue(null);

      await expect(
        service.deleteRole(makeActor(RoleCodeEnum.OWNER), 999)
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('assignPermissions', () => {
    it('prevents non-super_admin from editing super_admin permissions and prevents manager from editing owner permissions', async () => {
      const { service, roleRepo } = createHarness();
      const owner = makeActor(RoleCodeEnum.OWNER);
      const manager = makeActor(RoleCodeEnum.MANAGER);

      roleRepo.findOne.mockResolvedValueOnce(
        makeRoleEntity({
          id: 1,
          code: RoleCodeEnum.SUPER_ADMIN,
          isSystem: true,
        })
      );
      await expect(
        service.assignPermissions(owner, 1, {
          permissionCodes: [PermissionCodeEnum.VIEW_USER_LIST],
        })
      ).rejects.toThrow(ForbiddenException);

      roleRepo.findOne.mockResolvedValueOnce(
        makeRoleEntity({
          id: 2,
          code: RoleCodeEnum.OWNER,
          isSystem: true,
        })
      );
      await expect(
        service.assignPermissions(manager, 2, {
          permissionCodes: [PermissionCodeEnum.VIEW_USER_LIST],
        })
      ).rejects.toThrow(ForbiddenException);
    });

    it('rejects unknown permission codes with BadRequestException', async () => {
      const { service, roleRepo, permissionRepo } = createHarness();
      const owner = makeActor(RoleCodeEnum.OWNER);

      roleRepo.findOne.mockResolvedValue(
        makeRoleEntity({ id: 6, code: 'thu_ngan_ca_toi', isSystem: false })
      );
      permissionRepo.find.mockResolvedValue([]);

      await expect(
        service.assignPermissions(owner, 6, {
          permissionCodes: ['NON_EXISTENT' as PermissionCodeEnum],
        })
      ).rejects.toThrow(BadRequestException);
    });

    it('replaces role_permissions in transaction and records ROLE_PERMISSION_UPDATE with beforeJson & afterJson', async () => {
      const {
        service,
        roleRepo,
        permissionRepo,
        txRolePermRepo,
        txManager,
        auditLogsService,
      } = createHarness();
      const owner = makeActor(RoleCodeEnum.OWNER, 'owner-uuid');
      const oldPerm = makePermissionEntity(1, PermissionCodeEnum.VIEW_USER_LIST);
      const newPerm = makePermissionEntity(7, PermissionCodeEnum.VIEW_ROLE_LIST);

      roleRepo.findOne
        .mockResolvedValueOnce(
          makeRoleEntity(
            {
              id: 6,
              code: 'thu_ngan_ca_toi',
              displayName: 'Thu ngân ca tối',
              isSystem: false,
            },
            [oldPerm]
          )
        )
        .mockResolvedValueOnce(
          makeRoleEntity(
            {
              id: 6,
              code: 'thu_ngan_ca_toi',
              displayName: 'Thu ngân ca tối',
              isSystem: false,
            },
            [newPerm]
          )
        );
      permissionRepo.find.mockResolvedValue([newPerm]);

      const result = await service.assignPermissions(
        owner,
        6,
        {
          permissionCodes: [
            PermissionCodeEnum.VIEW_ROLE_LIST,
            PermissionCodeEnum.VIEW_ROLE_LIST,
          ],
        },
        '10.0.0.4'
      );

      expect(txRolePermRepo.delete).toHaveBeenCalledWith({ roleId: 6 });
      expect(txRolePermRepo.insert).toHaveBeenCalledWith([
        { roleId: 6, permissionId: 7 },
      ]);
      expect(auditLogsService.record).toHaveBeenCalledWith(
        expect.objectContaining({
          actorUserId: 'owner-uuid',
          action: 'ROLE_PERMISSION_UPDATE',
          entityType: 'role',
          entityId: '6',
          beforeJson: { permissionCodes: [PermissionCodeEnum.VIEW_USER_LIST] },
          afterJson: { permissionCodes: [PermissionCodeEnum.VIEW_ROLE_LIST] },
          ipAddress: '10.0.0.4',
          manager: txManager,
        })
      );
      expect(result.permissions).toEqual([PermissionCodeEnum.VIEW_ROLE_LIST]);
    });
  });

  describe('assignMembers', () => {
    it('blocks non-super_admin from assigning members to super_admin role', async () => {
      const { service, roleRepo } = createHarness();
      const owner = makeActor(RoleCodeEnum.OWNER, 'owner-uuid');

      roleRepo.findOne.mockResolvedValue(
        makeRoleEntity({
          id: 1,
          code: RoleCodeEnum.SUPER_ADMIN,
          isSystem: true,
        })
      );

      await expect(
        service.assignMembers(owner, 1, { userIds: ['user-uuid-1'] })
      ).rejects.toThrow(ForbiddenException);
    });

    it('rejects unknown or soft-deleted userIds with BadRequestException', async () => {
      const { service, roleRepo, profileRepo } = createHarness();
      const owner = makeActor(RoleCodeEnum.OWNER, 'owner-uuid');

      roleRepo.findOne.mockResolvedValue(
        makeRoleEntity({ id: 4, code: RoleCodeEnum.CASHIER, isSystem: true })
      );
      profileRepo.find.mockResolvedValue([
        makeProfile('user-uuid-1', [RoleCodeEnum.CASHIER]),
      ]);

      await expect(
        service.assignMembers(owner, 4, {
          userIds: ['user-uuid-1', 'missing-uuid'],
        })
      ).rejects.toThrow(BadRequestException);
    });

    it('forbids caller from adding or removing themselves from role membership', async () => {
      const { service, roleRepo, profileRepo, userRoleQb } = createHarness();
      const owner = makeActor(RoleCodeEnum.OWNER, 'owner-uuid');

      roleRepo.findOne.mockResolvedValue(
        makeRoleEntity({ id: 4, code: RoleCodeEnum.CASHIER, isSystem: true })
      );
      profileRepo.find.mockResolvedValue([
        makeProfile('owner-uuid', [RoleCodeEnum.OWNER]),
      ]);
      userRoleQb.getMany.mockResolvedValue([]);

      await expect(
        service.assignMembers(owner, 4, { userIds: ['owner-uuid'] })
      ).rejects.toThrow(ForbiddenException);

      // Removing self when currently assigned is also forbidden
      profileRepo.find.mockResolvedValue([]);
      userRoleQb.getMany.mockResolvedValue([
        { userId: 'owner-uuid', roleId: 4 },
      ]);

      await expect(
        service.assignMembers(owner, 4, { userIds: [] })
      ).rejects.toThrow(ForbiddenException);
    });

    it('enforces role hierarchy (assertCanManageUser) for affected users being added or removed', async () => {
      const { service, roleRepo, profileRepo, userRoleQb } = createHarness();
      const manager = makeActor(RoleCodeEnum.MANAGER, 'manager-uuid');

      roleRepo.findOne.mockResolvedValue(
        makeRoleEntity({ id: 4, code: RoleCodeEnum.CASHIER, isSystem: true })
      );
      // Manager tries to add an Owner user to Cashier role
      profileRepo.find.mockResolvedValue([
        makeProfile('owner-target', [RoleCodeEnum.OWNER]),
      ]);
      userRoleQb.getMany.mockResolvedValue([]);

      await expect(
        service.assignMembers(manager, 4, { userIds: ['owner-target'] })
      ).rejects.toThrow(ForbiddenException);
    });

    it('rejects removing a user whose only assigned role is this role', async () => {
      const { service, roleRepo, profileRepo, userRoleQb, txUserRoleQb, txUserRoleRepo } =
        createHarness();
      const owner = makeActor(RoleCodeEnum.OWNER, 'owner-uuid');

      roleRepo.findOne.mockResolvedValue(
        makeRoleEntity({ id: 4, code: RoleCodeEnum.CASHIER, isSystem: true })
      );
      userRoleQb.getMany.mockResolvedValue([{ userId: 'sole-user', roleId: 4 }]);
      profileRepo.find.mockResolvedValue([
        makeProfile('sole-user', [RoleCodeEnum.CASHIER]),
      ]);
      txUserRoleQb.getRawMany.mockResolvedValue([]);

      await expect(
        service.assignMembers(owner, 4, { userIds: [] })
      ).rejects.toThrow(ConflictException);
      expect(txUserRoleRepo.delete).not.toHaveBeenCalled();
    });

    it('replaces active user_roles diff in transaction (ignoring soft-deleted users) and records ROLE_MEMBER_ASSIGN audit log', async () => {
      const {
        service,
        roleRepo,
        profileRepo,
        userRoleQb,
        txUserRoleQb,
        txUserRoleRepo,
        txManager,
        auditLogsService,
      } = createHarness();
      const owner = makeActor(RoleCodeEnum.OWNER, 'owner-uuid');
      const cashierRole = makeRoleEntity({
        id: 4,
        code: RoleCodeEnum.CASHIER,
        displayName: 'Thu ngân',
        isSystem: true,
      });

      roleRepo.findOne
        .mockResolvedValueOnce(cashierRole)
        .mockResolvedValueOnce(cashierRole);
      profileRepo.find
        .mockResolvedValueOnce([
          makeProfile('staff-2', [RoleCodeEnum.BARISTA]),
        ])
        .mockResolvedValueOnce([
          makeProfile('staff-1', [RoleCodeEnum.CASHIER, RoleCodeEnum.BARISTA]),
        ]);
      userRoleQb.getMany.mockResolvedValue([{ userId: 'staff-1', roleId: 4 }]);
      txUserRoleQb.getRawMany.mockResolvedValue([{ userId: 'staff-1' }]);
      userRoleQb.getCount.mockResolvedValue(1);

      const result = await service.assignMembers(
        owner,
        4,
        { userIds: ['staff-2', 'staff-2'] },
        '10.0.0.5'
      );

      expect(userRoleQb.innerJoin).toHaveBeenCalledWith(
        'userRole.user',
        'profile',
        'profile.deletedAt IS NULL'
      );
      expect(txUserRoleRepo.delete).toHaveBeenCalledWith({
        roleId: 4,
        userId: expect.objectContaining({ _value: ['staff-1'] }),
      });
      expect(txUserRoleRepo.insert).toHaveBeenCalledWith([
        { userId: 'staff-2', roleId: 4 },
      ]);
      expect(auditLogsService.record).toHaveBeenCalledWith(
        expect.objectContaining({
          actorUserId: 'owner-uuid',
          action: 'ROLE_MEMBER_ASSIGN',
          entityType: 'role',
          entityId: '4',
          beforeJson: { userIds: ['staff-1'] },
          afterJson: { userIds: ['staff-2'] },
          ipAddress: '10.0.0.5',
          manager: txManager,
        })
      );
      expect(result.memberCount).toBe(1);
    });
  });
});

describe('PermissionsService', () => {
  it('returns permissions ordered by category ASC, id ASC', async () => {
    const permissionRepo = {
      find: vi
        .fn()
        .mockResolvedValue([
          makePermissionEntity(1, PermissionCodeEnum.VIEW_USER_LIST, 'Nhân viên'),
          makePermissionEntity(
            7,
            PermissionCodeEnum.VIEW_ROLE_LIST,
            'Vai trò & Phân quyền'
          ),
        ]),
    };
    const service = new PermissionsService(permissionRepo as never);

    const result = await service.findAll();

    expect(permissionRepo.find).toHaveBeenCalledWith({
      order: { category: 'ASC', id: 'ASC' },
    });
    expect(result).toEqual([
      {
        id: 1,
        code: PermissionCodeEnum.VIEW_USER_LIST,
        displayName: PermissionCodeEnum.VIEW_USER_LIST,
        category: 'Nhân viên',
        description: null,
      },
      {
        id: 7,
        code: PermissionCodeEnum.VIEW_ROLE_LIST,
        displayName: PermissionCodeEnum.VIEW_ROLE_LIST,
        category: 'Vai trò & Phân quyền',
        description: null,
      },
    ]);
  });
});

describe('RolesController & PermissionsController metadata and DTO validation', () => {
  it('decorates every route with expected @CheckPermissions(...) codes', () => {
    const getRolePermissions = (method: keyof RolesController) =>
      Reflect.getMetadata(
        CHECK_PERMISSIONS_KEY,
        RolesController.prototype[method]
      );

    expect(getRolePermissions('findAll')).toEqual([
      PermissionCodeEnum.VIEW_ROLE_LIST,
    ]);
    expect(getRolePermissions('createRole')).toEqual([
      PermissionCodeEnum.CREATE_ROLE,
    ]);
    expect(getRolePermissions('updateRole')).toEqual([
      PermissionCodeEnum.UPDATE_ROLE,
    ]);
    expect(getRolePermissions('deleteRole')).toEqual([
      PermissionCodeEnum.DELETE_ROLE,
    ]);
    expect(getRolePermissions('assignPermissions')).toEqual([
      PermissionCodeEnum.ASSIGN_ROLE_PERMISSIONS,
    ]);
    expect(getRolePermissions('assignMembers')).toEqual([
      PermissionCodeEnum.ASSIGN_USER_ROLE,
    ]);

    const getPermPermissions = (method: keyof PermissionsController) =>
      Reflect.getMetadata(
        CHECK_PERMISSIONS_KEY,
        PermissionsController.prototype[method]
      );
    expect(getPermPermissions('findAll')).toEqual([
      PermissionCodeEnum.VIEW_ROLE_LIST,
    ]);
  });

  it('validates CreateRoleDto, UpdateRoleDto, AssignRolePermissionsDto, and AssignRoleMembersDto with ValidationPipe', async () => {
    const pipe = new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    });

    const validCreate = await pipe.transform(
      {
        displayName: ' Thu ngân ca tối ',
        description: '  ',
        permissionCodes: [PermissionCodeEnum.VIEW_USER_LIST],
      },
      { type: 'body', metatype: CreateRoleDto }
    );
    expect(validCreate.displayName).toBe('Thu ngân ca tối');
    expect(validCreate.description).toBeNull();

    await expect(
      pipe.transform(
        { displayName: '' },
        { type: 'body', metatype: CreateRoleDto }
      )
    ).rejects.toThrow();

    const validUpdate = await pipe.transform(
      { displayName: ' Tên mới ', description: ' Mô tả ' },
      { type: 'body', metatype: UpdateRoleDto }
    );
    expect(validUpdate.displayName).toBe('Tên mới');
    expect(validUpdate.description).toBe('Mô tả');

    await expect(
      pipe.transform(
        { displayName: null },
        { type: 'body', metatype: UpdateRoleDto }
      )
    ).rejects.toThrow();

    const validClearDescription = await pipe.transform(
      { description: null },
      { type: 'body', metatype: UpdateRoleDto }
    );
    expect(validClearDescription.displayName).toBeUndefined();
    expect(validClearDescription.description).toBeNull();

    await expect(
      pipe.transform(
        { permissionCodes: ['INVALID_CODE'] },
        { type: 'body', metatype: AssignRolePermissionsDto }
      )
    ).rejects.toThrow();

    await expect(
      pipe.transform(
        { userIds: ['not-a-uuid'] },
        { type: 'body', metatype: AssignRoleMembersDto }
      )
    ).rejects.toThrow();

    const validMembers = await pipe.transform(
      { userIds: ['550e8400-e29b-41d4-a716-446655440000'] },
      { type: 'body', metatype: AssignRoleMembersDto }
    );
    expect(validMembers.userIds).toEqual([
      '550e8400-e29b-41d4-a716-446655440000',
    ]);
  });
});
