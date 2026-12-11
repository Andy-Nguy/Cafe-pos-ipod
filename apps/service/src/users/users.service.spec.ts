import 'reflect-metadata';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  ValidationPipe,
} from '@nestjs/common';
import {
  AccountStatusEnum,
  PermissionCodeEnum,
  RoleCodeEnum,
} from '@ipos/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ProfileEntity,
  RoleEntity,
  UserRoleEntity,
} from '../database/entities';
import { CHECK_PERMISSIONS_KEY } from '../decorators/check-permissions.decorator';
import { IRequestUser } from '../decorators/current-user.decorator';
import { AssignUserRolesDto } from './dto/assign-user-roles.dto';
import { CreateUserDto } from './dto/create-user.dto';
import { QueryUsersDto } from './dto/query-users.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { UpdateUserStatusDto } from './dto/update-user-status.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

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

function makeRoleEntity(
  id: number,
  code: RoleCodeEnum | string,
  displayName = code,
  isSystem = true
): RoleEntity {
  return {
    id,
    code,
    displayName,
    description: null,
    isSystem,
    createdAt: new Date('2026-12-05T00:00:00.000Z'),
    updatedAt: new Date('2026-12-05T00:00:00.000Z'),
  } as RoleEntity;
}

function makeProfileFixture(
  overrides: Partial<ProfileEntity> = {},
  roleEntities: RoleEntity[] = [makeRoleEntity(4, RoleCodeEnum.CASHIER, 'Thu ngân')]
): ProfileEntity {
  const userId = overrides.id ?? 'target-uuid-1';
  return {
    id: userId,
    email: 'cashier@cafepos.vn',
    fullName: 'Nhân viên Thu Ngân',
    phone: '0901234567',
    accountStatus: AccountStatusEnum.ACTIVE,
    mustChangePassword: true,
    tokenVersion: 1,
    createdAt: new Date('2026-12-05T00:00:00.000Z'),
    updatedAt: new Date('2026-12-05T00:00:00.000Z'),
    deletedAt: null,
    userRoles: roleEntities.map((role) => ({
      userId,
      roleId: role.id,
      role: {
        ...role,
        rolePermissions: [
          {
            id: 1,
            roleId: role.id,
            permissionId: 1,
            permission: {
              id: 1,
              code: PermissionCodeEnum.VIEW_USER_LIST,
              displayName: 'Xem danh sách nhân viên',
              category: 'Quản lý nhân viên',
              description: null,
            },
          },
        ],
      },
    })),
    ...overrides,
  } as ProfileEntity;
}

describe('UsersService', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  function createHarness() {
    const qb = {
      leftJoinAndSelect: vi.fn().mockReturnThis(),
      andWhere: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockReturnThis(),
      addOrderBy: vi.fn().mockReturnThis(),
      skip: vi.fn().mockReturnThis(),
      take: vi.fn().mockReturnThis(),
      getManyAndCount: vi.fn().mockResolvedValue([[], 0]),
    };

    const profileRepo = {
      findOne: vi.fn(),
      createQueryBuilder: vi.fn().mockReturnValue(qb),
    };

    const roleRepo = {
      find: vi.fn(),
    };

    const txProfileRepo = {
      upsert: vi.fn().mockResolvedValue({}),
      update: vi.fn().mockResolvedValue({ affected: 1 }),
    };

    const txUserRoleRepo = {
      delete: vi.fn().mockResolvedValue({ affected: 1 }),
      insert: vi.fn().mockResolvedValue({}),
    };

    const txManager = {
      getRepository: vi.fn((entity: unknown) => {
        if (entity === ProfileEntity) {
          return txProfileRepo;
        }
        if (entity === UserRoleEntity) {
          return txUserRoleRepo;
        }
        throw new Error(`Unexpected entity in transaction: ${String(entity)}`);
      }),
    };

    const dataSource = {
      transaction: vi.fn(
        async (callback: (manager: typeof txManager) => Promise<unknown>) =>
          callback(txManager)
      ),
    };

    const supabaseAdmin = {
      auth: {
        admin: {
          createUser: vi.fn(),
          deleteUser: vi.fn().mockResolvedValue({ data: {}, error: null }),
          updateUserById: vi.fn().mockResolvedValue({ data: { user: {} }, error: null }),
        },
      },
    };

    const auditLogsService = {
      record: vi.fn().mockResolvedValue({ id: 99 }),
    };

    const service = new UsersService(
      supabaseAdmin as never,
      profileRepo as never,
      roleRepo as never,
      dataSource as never,
      auditLogsService as never
    );

    return {
      service,
      qb,
      profileRepo,
      roleRepo,
      txProfileRepo,
      txUserRoleRepo,
      txManager,
      dataSource,
      supabaseAdmin,
      auditLogsService,
    };
  }

  describe('createUser', () => {
    it('creates Supabase user, upserts profile, replaces trigger-created user_roles, and writes audit_logs without password', async () => {
      const {
        service,
        profileRepo,
        roleRepo,
        txProfileRepo,
        txUserRoleRepo,
        txManager,
        supabaseAdmin,
        auditLogsService,
      } = createHarness();

      const actor = makeActor(RoleCodeEnum.OWNER, 'owner-uuid-1');
      const baristaRole = makeRoleEntity(5, RoleCodeEnum.BARISTA, 'Pha chế');
      const createdProfile = makeProfileFixture(
        {
          id: 'new-user-uuid',
          email: 'barista@cafepos.vn',
          fullName: 'Trần Thị Pha Chế',
          phone: '0909998888',
          mustChangePassword: true,
        },
        [baristaRole]
      );

      profileRepo.findOne
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(createdProfile);
      roleRepo.find.mockResolvedValue([baristaRole]);
      supabaseAdmin.auth.admin.createUser.mockResolvedValue({
        data: { user: { id: 'new-user-uuid', email: 'barista@cafepos.vn' } },
        error: null,
      });

      const result = await service.createUser(
        actor,
        {
          email: '  BARISTA@CafePOS.vn ',
          fullName: ' Trần Thị Pha Chế ',
          phone: ' 0909998888 ',
          password: 'InitPassword123!',
          roleIds: [5, 5],
        },
        '10.0.0.5'
      );

      expect(profileRepo.findOne).toHaveBeenNthCalledWith(1, {
        where: { email: 'barista@cafepos.vn' },
        withDeleted: true,
      });
      expect(supabaseAdmin.auth.admin.createUser).toHaveBeenCalledWith({
        email: 'barista@cafepos.vn',
        password: 'InitPassword123!',
        email_confirm: true,
        user_metadata: {
          full_name: 'Trần Thị Pha Chế',
          phone: '0909998888',
        },
      });
      expect(txProfileRepo.upsert).toHaveBeenCalledWith(
        {
          id: 'new-user-uuid',
          email: 'barista@cafepos.vn',
          fullName: 'Trần Thị Pha Chế',
          phone: '0909998888',
          accountStatus: AccountStatusEnum.ACTIVE,
          mustChangePassword: true,
          tokenVersion: 1,
          deletedAt: null,
        },
        ['id']
      );
      expect(txUserRoleRepo.delete).toHaveBeenCalledWith({
        userId: 'new-user-uuid',
      });
      expect(txUserRoleRepo.insert).toHaveBeenCalledWith([
        { userId: 'new-user-uuid', roleId: 5 },
      ]);
      expect(auditLogsService.record).toHaveBeenCalledWith(
        expect.objectContaining({
          actorUserId: 'owner-uuid-1',
          action: 'USER_CREATE',
          entityType: 'profile',
          entityId: 'new-user-uuid',
          ipAddress: '10.0.0.5',
          manager: txManager,
        })
      );
      const auditCall = auditLogsService.record.mock.calls[0][0];
      expect(JSON.stringify(auditCall)).not.toContain('InitPassword123!');
      expect(result.email).toBe('barista@cafepos.vn');
      expect(result.roles.map((r) => r.code)).toEqual([RoleCodeEnum.BARISTA]);
    });

    it('throws ConflictException when email already exists in profiles (including soft-deleted)', async () => {
      const { service, profileRepo, supabaseAdmin } = createHarness();
      profileRepo.findOne.mockResolvedValue(
        makeProfileFixture({ deletedAt: new Date() })
      );

      await expect(
        service.createUser(makeActor(RoleCodeEnum.SUPER_ADMIN), {
          email: 'cashier@cafepos.vn',
          fullName: 'Duplicate User',
          password: 'Password123!',
          roleIds: [4],
        })
      ).rejects.toThrow(ConflictException);

      expect(supabaseAdmin.auth.admin.createUser).not.toHaveBeenCalled();
    });

    it('throws BadRequestException when any requested roleId does not exist', async () => {
      const { service, profileRepo, roleRepo, supabaseAdmin } = createHarness();
      profileRepo.findOne.mockResolvedValue(null);
      roleRepo.find.mockResolvedValue([makeRoleEntity(4, RoleCodeEnum.CASHIER)]);

      await expect(
        service.createUser(makeActor(RoleCodeEnum.SUPER_ADMIN), {
          email: 'new@cafepos.vn',
          fullName: 'New User',
          password: 'Password123!',
          roleIds: [4, 999],
        })
      ).rejects.toThrow(BadRequestException);

      expect(supabaseAdmin.auth.admin.createUser).not.toHaveBeenCalled();
    });

    it('rolls back Supabase auth user via deleteUser if DB transaction throws', async () => {
      const {
        service,
        profileRepo,
        roleRepo,
        txProfileRepo,
        supabaseAdmin,
      } = createHarness();
      const cashierRole = makeRoleEntity(4, RoleCodeEnum.CASHIER, 'Thu ngân');

      profileRepo.findOne.mockResolvedValue(null);
      roleRepo.find.mockResolvedValue([cashierRole]);
      supabaseAdmin.auth.admin.createUser.mockResolvedValue({
        data: { user: { id: 'created-auth-uuid', email: 'fail@cafepos.vn' } },
        error: null,
      });
      txProfileRepo.upsert.mockRejectedValue(new Error('DB write error'));

      await expect(
        service.createUser(makeActor(RoleCodeEnum.OWNER), {
          email: 'fail@cafepos.vn',
          fullName: 'Fail User',
          password: 'Password123!',
          roleIds: [4],
        })
      ).rejects.toThrow('DB write error');

      expect(supabaseAdmin.auth.admin.deleteUser).toHaveBeenCalledWith(
        'created-auth-uuid'
      );
    });

    it('logs sanitized Supabase error details via Logger.error and throws InternalServerErrorException on unexpected createUser failure', async () => {
      const { service, profileRepo, roleRepo, supabaseAdmin } = createHarness();
      const loggerErrorSpy = vi
        .spyOn(Logger.prototype, 'error')
        .mockImplementation(() => undefined);

      profileRepo.findOne.mockResolvedValue(null);
      roleRepo.find.mockResolvedValue([makeRoleEntity(4, RoleCodeEnum.CASHIER)]);
      supabaseAdmin.auth.admin.createUser.mockResolvedValue({
        data: { user: null },
        error: { status: 500, message: 'Auth service timeout' },
      });

      await expect(
        service.createUser(makeActor(RoleCodeEnum.OWNER), {
          email: 'staff@cafepos.vn',
          fullName: 'Staff User',
          password: 'SecretInitPassword123!',
          roleIds: [4],
        })
      ).rejects.toThrow(InternalServerErrorException);

      expect(loggerErrorSpy).toHaveBeenCalledTimes(1);
      const loggedMessage = String(loggerErrorSpy.mock.calls[0][0]);
      expect(loggedMessage).toContain('Auth service timeout');
      expect(loggedMessage).toContain('status=500');
      expect(loggedMessage).not.toContain('SecretInitPassword123!');
    });
  });

  describe('privilege escalation & self-protection checks', () => {
    it('forbids manager from disabling, updating, resetting password, or assigning roles for owner, super_admin, or peer manager', async () => {
      const { service, profileRepo, roleRepo, supabaseAdmin } = createHarness();
      const managerActor = makeActor(RoleCodeEnum.MANAGER, 'manager-actor');
      const ownerTarget = makeProfileFixture(
        { id: 'owner-target' },
        [makeRoleEntity(2, RoleCodeEnum.OWNER, 'Chủ quán')]
      );
      const superAdminTarget = makeProfileFixture(
        { id: 'sa-target' },
        [makeRoleEntity(1, RoleCodeEnum.SUPER_ADMIN, 'Quản trị hệ thống')]
      );
      const peerManagerTarget = makeProfileFixture(
        { id: 'mgr-target' },
        [makeRoleEntity(3, RoleCodeEnum.MANAGER, 'Quản lý')]
      );

      for (const target of [ownerTarget, superAdminTarget, peerManagerTarget]) {
        profileRepo.findOne.mockResolvedValue(target);
        await expect(
          service.updateStatus(managerActor, target.id, {
            accountStatus: AccountStatusEnum.INACTIVE,
          })
        ).rejects.toThrow(ForbiddenException);

        profileRepo.findOne.mockResolvedValue(target);
        await expect(
          service.resetPassword(managerActor, target.id, {
            newPassword: 'NewPassword123!',
          })
        ).rejects.toThrow(ForbiddenException);

        profileRepo.findOne.mockResolvedValue(target);
        roleRepo.find.mockResolvedValue([
          makeRoleEntity(4, RoleCodeEnum.CASHIER, 'Thu ngân'),
        ]);
        await expect(
          service.assignRoles(managerActor, target.id, { roleIds: [4] })
        ).rejects.toThrow(ForbiddenException);

        profileRepo.findOne.mockResolvedValue(target);
        await expect(
          service.updateUser(managerActor, target.id, { fullName: 'Changed' })
        ).rejects.toThrow(ForbiddenException);
      }

      expect(supabaseAdmin.auth.admin.updateUserById).not.toHaveBeenCalled();
    });

    it('forbids manager from assigning owner, super_admin, or manager roles even on a cashier target', async () => {
      const { service, profileRepo, roleRepo } = createHarness();
      const managerActor = makeActor(RoleCodeEnum.MANAGER, 'manager-actor');
      const cashierTarget = makeProfileFixture(
        { id: 'cashier-target' },
        [makeRoleEntity(4, RoleCodeEnum.CASHIER, 'Thu ngân')]
      );

      for (const forbiddenRole of [
        makeRoleEntity(1, RoleCodeEnum.SUPER_ADMIN),
        makeRoleEntity(2, RoleCodeEnum.OWNER),
        makeRoleEntity(3, RoleCodeEnum.MANAGER),
      ]) {
        profileRepo.findOne.mockResolvedValue(cashierTarget);
        roleRepo.find.mockResolvedValue([forbiddenRole]);

        await expect(
          service.assignRoles(managerActor, cashierTarget.id, {
            roleIds: [forbiddenRole.id],
          })
        ).rejects.toThrow(ForbiddenException);
      }
    });

    it('forbids owner from managing super_admin or assigning super_admin, while allowing owner to manage owner/manager/cashier', async () => {
      const { service, profileRepo, roleRepo } = createHarness();
      const ownerActor = makeActor(RoleCodeEnum.OWNER, 'owner-actor');
      const superAdminTarget = makeProfileFixture(
        { id: 'sa-target' },
        [makeRoleEntity(1, RoleCodeEnum.SUPER_ADMIN)]
      );
      const cashierTarget = makeProfileFixture(
        { id: 'cashier-target' },
        [makeRoleEntity(4, RoleCodeEnum.CASHIER)]
      );

      profileRepo.findOne.mockResolvedValue(superAdminTarget);
      await expect(
        service.updateStatus(ownerActor, superAdminTarget.id, {
          accountStatus: AccountStatusEnum.INACTIVE,
        })
      ).rejects.toThrow(ForbiddenException);

      profileRepo.findOne.mockResolvedValue(cashierTarget);
      roleRepo.find.mockResolvedValue([
        makeRoleEntity(1, RoleCodeEnum.SUPER_ADMIN),
      ]);
      await expect(
        service.assignRoles(ownerActor, cashierTarget.id, { roleIds: [1] })
      ).rejects.toThrow(ForbiddenException);

      const managerRole = makeRoleEntity(3, RoleCodeEnum.MANAGER, 'Quản lý');
      profileRepo.findOne
        .mockResolvedValueOnce(cashierTarget)
        .mockResolvedValueOnce(
          makeProfileFixture({ id: cashierTarget.id }, [managerRole])
        );
      roleRepo.find.mockResolvedValue([managerRole]);

      const updated = await service.assignRoles(ownerActor, cashierTarget.id, {
        roleIds: [3],
      });
      expect(updated.roles.map((r) => r.code)).toEqual([RoleCodeEnum.MANAGER]);
    });

    it('forbids self-disable and self-assign-roles even for super_admin', async () => {
      const { service, profileRepo } = createHarness();
      const superAdminActor = makeActor(RoleCodeEnum.SUPER_ADMIN, 'sa-self-id');

      await expect(
        service.updateStatus(superAdminActor, 'sa-self-id', {
          accountStatus: AccountStatusEnum.INACTIVE,
        })
      ).rejects.toThrow(ForbiddenException);

      await expect(
        service.assignRoles(superAdminActor, 'sa-self-id', { roleIds: [4] })
      ).rejects.toThrow(ForbiddenException);

      expect(profileRepo.findOne).not.toHaveBeenCalled();
    });

    it('allows super_admin to manage another super_admin target', async () => {
      const { service, profileRepo, txProfileRepo } = createHarness();
      const saActor = makeActor(RoleCodeEnum.SUPER_ADMIN, 'sa-actor');
      const saTarget = makeProfileFixture(
        { id: 'sa-other', fullName: 'Old SA' },
        [makeRoleEntity(1, RoleCodeEnum.SUPER_ADMIN, 'Quản trị hệ thống')]
      );
      const updatedSaTarget = makeProfileFixture(
        { id: 'sa-other', fullName: 'Updated SA', phone: null },
        [makeRoleEntity(1, RoleCodeEnum.SUPER_ADMIN, 'Quản trị hệ thống')]
      );

      profileRepo.findOne
        .mockResolvedValueOnce(saTarget)
        .mockResolvedValueOnce(updatedSaTarget);

      const updated = await service.updateUser(saActor, 'sa-other', {
        fullName: 'Updated SA',
        phone: null,
      });

      expect(txProfileRepo.update).toHaveBeenCalledWith(
        { id: 'sa-other' },
        { fullName: 'Updated SA', phone: null }
      );
      expect(updated.fullName).toBe('Updated SA');
    });
  });

  describe('updateStatus', () => {
    it('sets account_status = inactive, increments tokenVersion, bans Supabase user with 876000h, and records audit_logs', async () => {
      const {
        service,
        profileRepo,
        txProfileRepo,
        txManager,
        supabaseAdmin,
        auditLogsService,
      } = createHarness();
      const actor = makeActor(RoleCodeEnum.MANAGER, 'manager-uuid');
      const target = makeProfileFixture({
        id: 'cashier-uuid',
        accountStatus: AccountStatusEnum.ACTIVE,
        tokenVersion: 3,
      });
      const inactiveTarget = makeProfileFixture({
        id: 'cashier-uuid',
        accountStatus: AccountStatusEnum.INACTIVE,
        tokenVersion: 4,
      });

      profileRepo.findOne
        .mockResolvedValueOnce(target)
        .mockResolvedValueOnce(inactiveTarget);

      const result = await service.updateStatus(
        actor,
        'cashier-uuid',
        { accountStatus: AccountStatusEnum.INACTIVE },
        '127.0.0.1'
      );

      expect(supabaseAdmin.auth.admin.updateUserById).toHaveBeenCalledWith(
        'cashier-uuid',
        { ban_duration: '876000h' }
      );
      expect(txProfileRepo.update).toHaveBeenCalledWith(
        { id: 'cashier-uuid' },
        {
          accountStatus: AccountStatusEnum.INACTIVE,
          tokenVersion: 4,
        }
      );
      expect(auditLogsService.record).toHaveBeenCalledWith(
        expect.objectContaining({
          actorUserId: 'manager-uuid',
          action: 'USER_STATUS_CHANGE',
          entityType: 'profile',
          entityId: 'cashier-uuid',
          beforeJson: {
            accountStatus: AccountStatusEnum.ACTIVE,
            tokenVersion: 3,
          },
          afterJson: {
            accountStatus: AccountStatusEnum.INACTIVE,
            tokenVersion: 4,
          },
          ipAddress: '127.0.0.1',
          manager: txManager,
        })
      );
      expect(result.accountStatus).toBe(AccountStatusEnum.INACTIVE);
    });

    it('reactivates account with ban_duration = none and compensates Supabase if DB transaction fails', async () => {
      const { service, profileRepo, txProfileRepo, supabaseAdmin } =
        createHarness();
      const actor = makeActor(RoleCodeEnum.OWNER, 'owner-uuid');
      const inactiveTarget = makeProfileFixture({
        id: 'cashier-uuid',
        accountStatus: AccountStatusEnum.INACTIVE,
        tokenVersion: 4,
      });

      profileRepo.findOne.mockResolvedValueOnce(inactiveTarget);
      txProfileRepo.update.mockRejectedValueOnce(new Error('DB update failed'));

      await expect(
        service.updateStatus(actor, 'cashier-uuid', {
          accountStatus: AccountStatusEnum.ACTIVE,
        })
      ).rejects.toThrow('DB update failed');

      expect(supabaseAdmin.auth.admin.updateUserById).toHaveBeenNthCalledWith(
        1,
        'cashier-uuid',
        { ban_duration: 'none' }
      );
      expect(supabaseAdmin.auth.admin.updateUserById).toHaveBeenNthCalledWith(
        2,
        'cashier-uuid',
        { ban_duration: '876000h' }
      );
    });

    it('logs Supabase error details via Logger.error and throws InternalServerErrorException when updateStatus fails in Supabase', async () => {
      const { service, profileRepo, supabaseAdmin } = createHarness();
      const loggerErrorSpy = vi
        .spyOn(Logger.prototype, 'error')
        .mockImplementation(() => undefined);

      profileRepo.findOne.mockResolvedValueOnce(
        makeProfileFixture({ id: 'cashier-uuid' })
      );
      supabaseAdmin.auth.admin.updateUserById.mockResolvedValueOnce({
        data: { user: null },
        error: { status: 502, message: 'Supabase upstream unavailable' },
      });

      await expect(
        service.updateStatus(makeActor(RoleCodeEnum.OWNER), 'cashier-uuid', {
          accountStatus: AccountStatusEnum.INACTIVE,
        })
      ).rejects.toThrow(InternalServerErrorException);

      expect(loggerErrorSpy).toHaveBeenCalledTimes(1);
      const loggedMessage = String(loggerErrorSpy.mock.calls[0][0]);
      expect(loggedMessage).toContain('Supabase upstream unavailable');
      expect(loggedMessage).toContain('status=502');
    });
  });

  describe('resetPassword', () => {
    it('updates Supabase password, increments tokenVersion, sets mustChangePassword = true, and writes audit_logs without secret', async () => {
      const {
        service,
        profileRepo,
        txProfileRepo,
        txManager,
        supabaseAdmin,
        auditLogsService,
      } = createHarness();
      const actor = makeActor(RoleCodeEnum.MANAGER, 'manager-uuid');
      const target = makeProfileFixture({
        id: 'cashier-uuid',
        tokenVersion: 2,
        mustChangePassword: false,
      });

      profileRepo.findOne.mockResolvedValueOnce(target);

      const response = await service.resetPassword(
        actor,
        'cashier-uuid',
        { newPassword: 'BrandNewPassword123!' },
        '192.168.1.10'
      );

      expect(supabaseAdmin.auth.admin.updateUserById).toHaveBeenCalledWith(
        'cashier-uuid',
        { password: 'BrandNewPassword123!' }
      );
      expect(txProfileRepo.update).toHaveBeenCalledWith(
        { id: 'cashier-uuid' },
        {
          tokenVersion: 3,
          mustChangePassword: true,
        }
      );
      expect(auditLogsService.record).toHaveBeenCalledWith(
        expect.objectContaining({
          actorUserId: 'manager-uuid',
          action: 'USER_RESET_PASSWORD',
          entityType: 'profile',
          entityId: 'cashier-uuid',
          beforeJson: { tokenVersion: 2, mustChangePassword: false },
          afterJson: { tokenVersion: 3, mustChangePassword: true },
          ipAddress: '192.168.1.10',
          manager: txManager,
        })
      );
      const auditPayload = JSON.stringify(
        auditLogsService.record.mock.calls[0][0]
      );
      expect(auditPayload).not.toContain('BrandNewPassword123!');
      expect(response.message).toBeTruthy();
    });

    it('logs Supabase error details without password via Logger.error and throws InternalServerErrorException when resetPassword fails in Supabase', async () => {
      const { service, profileRepo, supabaseAdmin } = createHarness();
      const loggerErrorSpy = vi
        .spyOn(Logger.prototype, 'error')
        .mockImplementation(() => undefined);

      profileRepo.findOne.mockResolvedValueOnce(
        makeProfileFixture({ id: 'cashier-uuid' })
      );
      supabaseAdmin.auth.admin.updateUserById.mockResolvedValueOnce({
        data: { user: null },
        error: { status: 500, message: 'Password reset gateway error' },
      });

      await expect(
        service.resetPassword(makeActor(RoleCodeEnum.OWNER), 'cashier-uuid', {
          newPassword: 'SuperSecretNewPassword123!',
        })
      ).rejects.toThrow(InternalServerErrorException);

      expect(loggerErrorSpy).toHaveBeenCalledTimes(1);
      const loggedMessage = String(loggerErrorSpy.mock.calls[0][0]);
      expect(loggedMessage).toContain('Password reset gateway error');
      expect(loggedMessage).toContain('status=500');
      expect(loggedMessage).not.toContain('SuperSecretNewPassword123!');
    });

    it('logs Logger.error without password and rethrows when DB transaction throws after Supabase password update', async () => {
      const { service, profileRepo, txProfileRepo, supabaseAdmin } =
        createHarness();
      const loggerErrorSpy = vi
        .spyOn(Logger.prototype, 'error')
        .mockImplementation(() => undefined);

      profileRepo.findOne.mockResolvedValueOnce(
        makeProfileFixture({ id: 'cashier-uuid' })
      );
      txProfileRepo.update.mockRejectedValueOnce(new Error('DB write failure'));

      await expect(
        service.resetPassword(makeActor(RoleCodeEnum.OWNER), 'cashier-uuid', {
          newPassword: 'SecretPasswordAfterDbFail123!',
        })
      ).rejects.toThrow('DB write failure');

      expect(supabaseAdmin.auth.admin.updateUserById).toHaveBeenCalledWith(
        'cashier-uuid',
        { password: 'SecretPasswordAfterDbFail123!' }
      );
      expect(loggerErrorSpy).toHaveBeenCalledTimes(1);
      const loggedMessage = String(loggerErrorSpy.mock.calls[0][0]);
      expect(loggedMessage).toContain('cashier-uuid');
      expect(loggedMessage).toContain('DB write failure');
      expect(loggedMessage).not.toContain('SecretPasswordAfterDbFail123!');
    });
  });

  describe('findAll & findOne & updateUser', () => {
    it('returns paginated user list with filters', async () => {
      const { service, qb } = createHarness();
      const profile = makeProfileFixture();
      qb.getManyAndCount.mockResolvedValue([[profile], 1]);

      const result = await service.findAll({
        page: 1,
        limit: 10,
        search: 'thu ngân',
        accountStatus: AccountStatusEnum.ACTIVE,
        roleId: 4,
      });

      expect(qb.andWhere).toHaveBeenCalledTimes(3);
      expect(qb.skip).toHaveBeenCalledWith(0);
      expect(qb.take).toHaveBeenCalledWith(10);
      expect(result.total).toBe(1);
      expect(result.totalPages).toBe(1);
      expect(result.items[0].id).toBe(profile.id);
    });

    it('throws NotFoundException when target user does not exist', async () => {
      const { service, profileRepo } = createHarness();
      profileRepo.findOne.mockResolvedValue(null);

      await expect(service.findOne('missing-uuid')).rejects.toThrow(
        NotFoundException
      );
    });

    it('updates user fullName and phone and records USER_UPDATE audit log', async () => {
      const {
        service,
        profileRepo,
        txProfileRepo,
        txManager,
        auditLogsService,
      } = createHarness();
      const actor = makeActor(RoleCodeEnum.MANAGER, 'manager-uuid');
      const target = makeProfileFixture({
        id: 'cashier-uuid',
        fullName: 'Nguyễn Văn Cũ',
        phone: '0901111111',
      });
      const updatedTarget = makeProfileFixture({
        id: 'cashier-uuid',
        fullName: 'Nguyễn Văn Mới',
        phone: '0902222222',
      });

      profileRepo.findOne
        .mockResolvedValueOnce(target)
        .mockResolvedValueOnce(updatedTarget);

      const result = await service.updateUser(
        actor,
        'cashier-uuid',
        { fullName: ' Nguyễn Văn Mới ', phone: ' 0902222222 ' },
        '10.1.1.1'
      );

      expect(txProfileRepo.update).toHaveBeenCalledWith(
        { id: 'cashier-uuid' },
        { fullName: 'Nguyễn Văn Mới', phone: '0902222222' }
      );
      expect(auditLogsService.record).toHaveBeenCalledWith(
        expect.objectContaining({
          actorUserId: 'manager-uuid',
          action: 'USER_UPDATE',
          entityType: 'profile',
          entityId: 'cashier-uuid',
          beforeJson: { fullName: 'Nguyễn Văn Cũ', phone: '0901111111' },
          afterJson: { fullName: 'Nguyễn Văn Mới', phone: '0902222222' },
          ipAddress: '10.1.1.1',
          manager: txManager,
        })
      );
      expect(result.fullName).toBe('Nguyễn Văn Mới');
    });

    it('throws BadRequestException when updateUser is called directly with fullName = null', async () => {
      const { service, profileRepo } = createHarness();

      await expect(
        service.updateUser(makeActor(RoleCodeEnum.MANAGER), 'cashier-uuid', {
          fullName: null as unknown as string,
        })
      ).rejects.toThrow(BadRequestException);

      expect(profileRepo.findOne).not.toHaveBeenCalled();
    });
  });

  describe('UsersController permissions and DTO validation', () => {
    it('decorates every route with the expected @CheckPermissions(...) code', () => {
      const getPermissions = (method: keyof UsersController) =>
        Reflect.getMetadata(
          CHECK_PERMISSIONS_KEY,
          UsersController.prototype[method]
        );

      expect(getPermissions('findAll')).toEqual([
        PermissionCodeEnum.VIEW_USER_LIST,
      ]);
      expect(getPermissions('findOne')).toEqual([
        PermissionCodeEnum.VIEW_USER_LIST,
      ]);
      expect(getPermissions('createUser')).toEqual([
        PermissionCodeEnum.CREATE_USER,
      ]);
      expect(getPermissions('updateUser')).toEqual([
        PermissionCodeEnum.UPDATE_USER,
      ]);
      expect(getPermissions('updateStatus')).toEqual([
        PermissionCodeEnum.DISABLE_USER,
      ]);
      expect(getPermissions('assignRoles')).toEqual([
        PermissionCodeEnum.ASSIGN_USER_ROLE,
      ]);
      expect(getPermissions('resetPassword')).toEqual([
        PermissionCodeEnum.RESET_USER_PASSWORD,
      ]);
    });

    it('validates all user DTOs cleanly with ValidationPipe', async () => {
      const pipe = new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      });

      const validCreate = await pipe.transform(
        {
          email: ' Staff@CafePOS.vn ',
          fullName: ' Nhân Viên Mới ',
          phone: ' 0901234567 ',
          password: 'Password123!',
          roleIds: ['4'],
        },
        { type: 'body', metatype: CreateUserDto }
      );
      expect(validCreate.email).toBe('staff@cafepos.vn');
      expect(validCreate.roleIds).toEqual([4]);

      await expect(
        pipe.transform(
          {
            email: 'bad-email',
            fullName: '',
            password: 'short',
            roleIds: [],
          },
          { type: 'body', metatype: CreateUserDto }
        )
      ).rejects.toThrow();

      await expect(
        pipe.transform(
          { accountStatus: 'invalid_status' },
          { type: 'body', metatype: UpdateUserStatusDto }
        )
      ).rejects.toThrow();

      await expect(
        pipe.transform(
          { roleIds: [] },
          { type: 'body', metatype: AssignUserRolesDto }
        )
      ).rejects.toThrow();

      await expect(
        pipe.transform(
          { newPassword: '123' },
          { type: 'body', metatype: ResetPasswordDto }
        )
      ).rejects.toThrow();

      const validUpdate = await pipe.transform(
        { fullName: ' Tên Mới ', phone: ' ' },
        { type: 'body', metatype: UpdateUserDto }
      );
      expect(validUpdate.fullName).toBe('Tên Mới');
      expect(validUpdate.phone).toBeNull();

      const validNullPhoneUpdate = await pipe.transform(
        { phone: null },
        { type: 'body', metatype: UpdateUserDto }
      );
      expect(validNullPhoneUpdate.phone).toBeNull();

      await expect(
        pipe.transform(
          { fullName: null },
          { type: 'body', metatype: UpdateUserDto }
        )
      ).rejects.toThrow(BadRequestException);

      const validQuery = await pipe.transform(
        { page: '2', limit: '15', roleId: '4', search: '  ' },
        { type: 'query', metatype: QueryUsersDto }
      );
      expect(validQuery.page).toBe(2);
      expect(validQuery.limit).toBe(15);
      expect(validQuery.roleId).toBe(4);
      expect(validQuery.search).toBeUndefined();

      const emptyNumericQuery = await pipe.transform(
        { page: '', limit: '  ', roleId: '' },
        { type: 'query', metatype: QueryUsersDto }
      );
      expect(emptyNumericQuery.page).toBeUndefined();
      expect(emptyNumericQuery.limit).toBeUndefined();
      expect(emptyNumericQuery.roleId).toBeUndefined();
    });
  });
});
