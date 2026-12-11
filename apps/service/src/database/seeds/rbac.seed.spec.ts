import { Injectable } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { In, Not } from 'typeorm';
import { describe, expect, it, vi } from 'vitest';
import {
  AccountStatusEnum,
  PermissionCodeEnum,
  RoleCodeEnum,
} from '@ipos/shared';
import { validateEnv } from '../../config/env.validation';
import {
  PERMISSIONS_MASTER_DATA,
  ROLES_MASTER_DATA,
  ROLES_PERMISSIONS_MASTER_DATA,
} from './permissions.master-data';
import { seedPermissions, seedSuperAdmin } from './rbac.seed';

describe('validateEnv', () => {
  const validEnv = {
    SUPABASE_URL: 'https://example.supabase.co',
    SUPABASE_ANON_KEY: 'anon-key',
    SUPABASE_SERVICE_KEY: 'service-key',
    JWT_SECRET: 'jwt-secret-min-32-chars-xxxxxxxxxx',
    JWT_REFRESH_SECRET: 'jwt-refresh-secret-min-32-chars-xx',
    DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/postgres',
  };

  it('returns config when all required variables and DATABASE_URL are present', () => {
    expect(validateEnv(validEnv)).toEqual(validEnv);
  });

  it('accepts DB_HOST when DATABASE_URL is omitted', () => {
    const { DATABASE_URL: _, ...withoutUrl } = validEnv;
    const withHost = { ...withoutUrl, DB_HOST: 'localhost' };
    expect(validateEnv(withHost)).toEqual(withHost);
  });

  it('throws an Error listing missing keys when required variables are missing or blank', () => {
    expect(() =>
      validateEnv({
        SUPABASE_URL: '   ',
        JWT_SECRET: 'secret',
      })
    ).toThrowError(
      /SUPABASE_URL.*SUPABASE_ANON_KEY.*SUPABASE_SERVICE_KEY.*JWT_REFRESH_SECRET.*DATABASE_URL/
    );
  });

  it('integrates with NestJS ConfigModule.forRoot DI via unplugin-swc', async () => {
    @Injectable()
    class EnvProbeService {
      constructor(readonly configService: ConfigService) {}
    }

    const originalEnv = process.env;
    process.env = { ...originalEnv, ...validEnv };

    try {
      const moduleRef = await Test.createTestingModule({
        imports: [
          ConfigModule.forRoot({
            ignoreEnvFile: true,
            validate: validateEnv,
          }),
        ],
        providers: [EnvProbeService],
      }).compile();

      const probe = moduleRef.get(EnvProbeService);
      expect(probe.configService.get('SUPABASE_URL')).toBe(
        validEnv.SUPABASE_URL
      );
    } finally {
      process.env = originalEnv;
    }
  });
});

describe('RBAC master data', () => {
  it('defines all 5 system roles with Vietnamese displayName and description', () => {
    const expectedCodes = Object.values(RoleCodeEnum);
    expect(ROLES_MASTER_DATA).toHaveLength(expectedCodes.length);

    for (const code of expectedCodes) {
      const role = ROLES_MASTER_DATA.find((item) => item.code === code);
      expect(role).toBeDefined();
      expect(role?.isSystem).toBe(true);
      expect(role?.displayName.trim().length).toBeGreaterThan(0);
      expect(role?.description.trim().length).toBeGreaterThan(0);
    }
  });

  it('covers all 16 PermissionCodeEnum values with non-empty Vietnamese displayName and category', () => {
    const allEnumValues = Object.values(PermissionCodeEnum);
    expect(allEnumValues).toHaveLength(16);
    expect(new Set(allEnumValues)).toEqual(
      new Set([
        'VIEW_USER_LIST',
        'CREATE_USER',
        'UPDATE_USER',
        'DISABLE_USER',
        'RESET_USER_PASSWORD',
        'ASSIGN_USER_ROLE',
        'VIEW_ROLE_LIST',
        'CREATE_ROLE',
        'UPDATE_ROLE',
        'DELETE_ROLE',
        'ASSIGN_ROLE_PERMISSIONS',
        'VIEW_AUDIT_LOG',
        'OPEN_CLOSE_SHIFT',
        'VIEW_POS_MENU',
        'CREATE_ORDER',
        'PROCESS_PAYMENT',
      ])
    );
    expect(PERMISSIONS_MASTER_DATA).toHaveLength(16);

    const definedCodes = new Set(PERMISSIONS_MASTER_DATA.map((p) => p.code));
    expect(definedCodes.size).toBe(16);

    for (const code of allEnumValues) {
      const perm = PERMISSIONS_MASTER_DATA.find((item) => item.code === code);
      expect(perm).toBeDefined();
      expect(perm?.displayName.trim().length).toBeGreaterThan(0);
      expect(perm?.category.trim().length).toBeGreaterThan(0);
    }
  });

  it('maps all 5 RoleCodeEnum keys in ROLES_PERMISSIONS_MASTER_DATA with expected RBAC + POS defaults', () => {
    const allPermissions = Object.values(PermissionCodeEnum);
    expect(Object.keys(ROLES_PERMISSIONS_MASTER_DATA).sort()).toEqual(
      Object.values(RoleCodeEnum).sort()
    );

    expect(
      new Set(ROLES_PERMISSIONS_MASTER_DATA[RoleCodeEnum.SUPER_ADMIN])
    ).toEqual(new Set(allPermissions));
    expect(new Set(ROLES_PERMISSIONS_MASTER_DATA[RoleCodeEnum.OWNER])).toEqual(
      new Set(allPermissions)
    );
    expect(
      new Set(ROLES_PERMISSIONS_MASTER_DATA[RoleCodeEnum.MANAGER])
    ).toEqual(
      new Set([
        PermissionCodeEnum.VIEW_USER_LIST,
        PermissionCodeEnum.CREATE_USER,
        PermissionCodeEnum.UPDATE_USER,
        PermissionCodeEnum.DISABLE_USER,
        PermissionCodeEnum.RESET_USER_PASSWORD,
        PermissionCodeEnum.ASSIGN_USER_ROLE,
        PermissionCodeEnum.VIEW_ROLE_LIST,
        PermissionCodeEnum.OPEN_CLOSE_SHIFT,
        PermissionCodeEnum.VIEW_POS_MENU,
        PermissionCodeEnum.CREATE_ORDER,
        PermissionCodeEnum.PROCESS_PAYMENT,
      ])
    );
    expect(
      new Set(ROLES_PERMISSIONS_MASTER_DATA[RoleCodeEnum.CASHIER])
    ).toEqual(
      new Set([
        PermissionCodeEnum.OPEN_CLOSE_SHIFT,
        PermissionCodeEnum.VIEW_POS_MENU,
        PermissionCodeEnum.CREATE_ORDER,
        PermissionCodeEnum.PROCESS_PAYMENT,
      ])
    );
    expect(ROLES_PERMISSIONS_MASTER_DATA[RoleCodeEnum.BARISTA]).toEqual([
      PermissionCodeEnum.VIEW_POS_MENU,
    ]);
  });
});

describe('seedPermissions', () => {
  const roleEntities = Object.values(RoleCodeEnum).map((code, idx) => ({
    id: idx + 1,
    code,
    isSystem: true,
  }));
  const permissionEntities = Object.values(PermissionCodeEnum).map(
    (code, idx) => ({
      id: idx + 100,
      code,
    })
  );

  function buildExpectedRolePermissionTuples() {
    const roleIdByCode = new Map(roleEntities.map((r) => [r.code, r.id]));
    const permIdByCode = new Map(
      permissionEntities.map((p) => [p.code, p.id])
    );
    const tuples: Array<{ roleId: number; permissionId: number }> = [];

    for (const [roleCode, permCodes] of Object.entries(
      ROLES_PERMISSIONS_MASTER_DATA
    )) {
      const roleId = roleIdByCode.get(roleCode as RoleCodeEnum)!;
      for (const permCode of permCodes) {
        tuples.push({
          roleId,
          permissionId: permIdByCode.get(permCode)!,
        });
      }
    }
    return tuples;
  }

  function createSeedPermissionsMock(
    existingRolePermissions: Array<{
      id: number;
      roleId: number;
      permissionId: number;
    }>,
    existingRolesBeforeUpsert: typeof roleEntities = []
  ) {
    const roleRepo = {
      upsert: vi.fn().mockResolvedValue(undefined),
      find: vi
        .fn()
        .mockResolvedValueOnce(existingRolesBeforeUpsert)
        .mockResolvedValueOnce(roleEntities),
    };
    const permissionRepo = {
      upsert: vi.fn().mockResolvedValue(undefined),
      find: vi.fn().mockResolvedValue(permissionEntities),
    };
    const rolePermissionRepo = {
      find: vi.fn().mockResolvedValue(existingRolePermissions),
      insert: vi.fn().mockResolvedValue(undefined),
      delete: vi.fn().mockResolvedValue(undefined),
    };

    const manager = {
      getRepository: vi.fn((entity: { name: string }) => {
        if (entity.name === 'RoleEntity') return roleRepo;
        if (entity.name === 'PermissionEntity') return permissionRepo;
        if (entity.name === 'RolePermissionEntity') return rolePermissionRepo;
        throw new Error(`Unexpected repository: ${entity.name}`);
      }),
    };

    const dataSource = {
      transaction: vi.fn(async (cb: (m: typeof manager) => Promise<void>) =>
        cb(manager)
      ),
    };

    return { dataSource, roleRepo, permissionRepo, rolePermissionRepo };
  }

  it('seeds default role_permissions for all newly created system roles on fresh DB', async () => {
    const { dataSource, roleRepo, permissionRepo, rolePermissionRepo } =
      createSeedPermissionsMock([], []);

    await seedPermissions(dataSource as never);

    expect(dataSource.transaction).toHaveBeenCalledTimes(1);
    expect(roleRepo.upsert).toHaveBeenCalledWith(ROLES_MASTER_DATA, ['code']);
    expect(permissionRepo.upsert).toHaveBeenCalledWith(
      PERMISSIONS_MASTER_DATA,
      ['code']
    );

    expect(roleRepo.find).toHaveBeenCalledTimes(2);
    expect(roleRepo.find).toHaveBeenNthCalledWith(1, {
      where: { code: In(ROLES_MASTER_DATA.map((r) => r.code)) },
    });
    expect(roleRepo.find).toHaveBeenNthCalledWith(2, {
      where: { code: In(ROLES_MASTER_DATA.map((r) => r.code)) },
    });
    expect(permissionRepo.find).toHaveBeenCalledWith({
      where: { code: In(PERMISSIONS_MASTER_DATA.map((p) => p.code)) },
    });
    expect(rolePermissionRepo.find).toHaveBeenCalledWith({
      where: { roleId: In(roleEntities.map((r) => r.id)) },
    });

    expect(rolePermissionRepo.delete).not.toHaveBeenCalled();

    const expectedTuples = buildExpectedRolePermissionTuples();
    expect(rolePermissionRepo.insert).toHaveBeenCalledTimes(1);
    const insertedTuples = rolePermissionRepo.insert.mock.calls[0][0];
    expect(insertedTuples).toHaveLength(expectedTuples.length);
    expect(insertedTuples).toEqual(expect.arrayContaining(expectedTuples));
  });

  it('preserves custom runtime permissions on existing owner/manager/cashier roles while syncing super_admin and newly created roles when syncExistingSystemRoles is omitted/false', async () => {
    const superAdminRole = roleEntities.find(
      (r) => r.code === RoleCodeEnum.SUPER_ADMIN
    )!;
    const ownerRole = roleEntities.find((r) => r.code === RoleCodeEnum.OWNER)!;
    const managerRole = roleEntities.find(
      (r) => r.code === RoleCodeEnum.MANAGER
    )!;
    const cashierRole = roleEntities.find(
      (r) => r.code === RoleCodeEnum.CASHIER
    )!;
    const baristaRole = roleEntities.find(
      (r) => r.code === RoleCodeEnum.BARISTA
    )!;

    // Simulate owner, manager, cashier, super_admin already existing before boot,
    // while barista is newly added; owner/manager have customized permissions (e.g. only 1 permission),
    // cashier has a runtime-assigned custom permission, and super_admin is missing one permission.
    const existingRolesBeforeUpsert = [
      superAdminRole,
      ownerRole,
      managerRole,
      cashierRole,
    ];
    const superAdminExistingPerms = permissionEntities
      .slice(1)
      .map((perm, idx) => ({
        id: idx + 1,
        roleId: superAdminRole.id,
        permissionId: perm.id,
      }));
    const existingRolePermissions = [
      ...superAdminExistingPerms,
      // Custom reduced permissions for existing owner & manager (must NOT be reset!)
      { id: 901, roleId: ownerRole.id, permissionId: permissionEntities[0].id },
      {
        id: 902,
        roleId: managerRole.id,
        permissionId: permissionEntities[0].id,
      },
      // Custom added permission for existing cashier (must NOT be deleted!)
      {
        id: 903,
        roleId: cashierRole.id,
        permissionId: permissionEntities[0].id,
      },
    ];

    const { dataSource, rolePermissionRepo } = createSeedPermissionsMock(
      existingRolePermissions,
      existingRolesBeforeUpsert
    );

    await seedPermissions(dataSource as never);

    expect(rolePermissionRepo.find).toHaveBeenCalledWith({
      where: {
        roleId: In([superAdminRole.id, baristaRole.id]),
      },
    });
    expect(rolePermissionRepo.delete).not.toHaveBeenCalled();
    expect(rolePermissionRepo.insert).toHaveBeenCalledTimes(1);
    const viewPosMenuPerm = permissionEntities.find(
      (p) => p.code === PermissionCodeEnum.VIEW_POS_MENU
    )!;
    expect(rolePermissionRepo.insert).toHaveBeenCalledWith([
      {
        roleId: superAdminRole.id,
        permissionId: permissionEntities[0].id,
      },
      {
        roleId: baristaRole.id,
        permissionId: viewPosMenuPerm.id,
      },
    ]);
  });

  it('performs full sync across all system roles when syncExistingSystemRoles is true', async () => {
    const cashierRole = roleEntities.find(
      (r) => r.code === RoleCodeEnum.CASHIER
    )!;
    const stalePermission = permissionEntities[0];

    const { dataSource, roleRepo, permissionRepo, rolePermissionRepo } =
      createSeedPermissionsMock(
        [
          {
            id: 999,
            roleId: cashierRole.id,
            permissionId: stalePermission.id,
          },
        ],
        roleEntities
      );

    await seedPermissions(dataSource as never, {
      syncExistingSystemRoles: true,
    });

    expect(dataSource.transaction).toHaveBeenCalledTimes(1);
    expect(roleRepo.upsert).toHaveBeenCalledWith(ROLES_MASTER_DATA, ['code']);
    expect(permissionRepo.upsert).toHaveBeenCalledWith(
      PERMISSIONS_MASTER_DATA,
      ['code']
    );
    expect(rolePermissionRepo.find).toHaveBeenCalledWith({
      where: { roleId: In(roleEntities.map((r) => r.id)) },
    });

    expect(rolePermissionRepo.delete).toHaveBeenCalledTimes(1);
    expect(rolePermissionRepo.delete).toHaveBeenCalledWith({ id: In([999]) });

    const expectedTuples = buildExpectedRolePermissionTuples();
    expect(rolePermissionRepo.insert).toHaveBeenCalledTimes(1);
    const insertedTuples = rolePermissionRepo.insert.mock.calls[0][0];
    expect(insertedTuples).toHaveLength(expectedTuples.length);
    expect(insertedTuples).toEqual(expect.arrayContaining(expectedTuples));
  });

  it('is a no-op on role_permissions when system role mappings are already synced', async () => {
    const existingSynced = buildExpectedRolePermissionTuples().map(
      (tuple, idx) => ({
        id: idx + 1,
        ...tuple,
      })
    );

    const { dataSource, rolePermissionRepo } = createSeedPermissionsMock(
      existingSynced,
      roleEntities
    );

    await seedPermissions(dataSource as never, {
      syncExistingSystemRoles: true,
    });

    expect(rolePermissionRepo.delete).not.toHaveBeenCalled();
    expect(rolePermissionRepo.insert).not.toHaveBeenCalled();
  });
});

describe('seedSuperAdmin', () => {
  interface MockProfile {
    id: string;
    email: string;
    fullName?: string;
    accountStatus?: AccountStatusEnum;
    deletedAt?: Date | null;
  }

  function createMockDataSource(
    existingProfile: MockProfile | null,
    options?: { superAdminRole?: { id: number; code: string } | null }
  ) {
    const executeMock = vi.fn().mockResolvedValue(undefined);
    const orIgnoreMock = vi.fn().mockReturnValue({ execute: executeMock });
    const valuesMock = vi.fn().mockReturnValue({ orIgnore: orIgnoreMock });
    const intoMock = vi.fn().mockReturnValue({ values: valuesMock });
    const insertMock = vi.fn().mockReturnValue({ into: intoMock });

    const preTxProfileRepo = {
      findOne: vi.fn().mockResolvedValue(existingProfile),
    };
    const txProfileRepo = {
      upsert: vi.fn().mockResolvedValue(undefined),
      update: vi.fn().mockResolvedValue(undefined),
    };
    const roleRepo = {
      findOne: vi
        .fn()
        .mockResolvedValue(
          options && 'superAdminRole' in options
            ? options.superAdminRole
            : { id: 1, code: RoleCodeEnum.SUPER_ADMIN }
        ),
    };
    const userRoleRepo = {
      delete: vi.fn().mockResolvedValue(undefined),
      createQueryBuilder: vi.fn().mockReturnValue({ insert: insertMock }),
    };

    const manager = {
      getRepository: vi.fn((entity: { name: string }) => {
        if (entity.name === 'ProfileEntity') return txProfileRepo;
        if (entity.name === 'RoleEntity') return roleRepo;
        if (entity.name === 'UserRoleEntity') return userRoleRepo;
        throw new Error(`Unexpected tx repository: ${entity.name}`);
      }),
    };

    const dataSource = {
      getRepository: vi.fn((entity: { name: string }) => {
        if (entity.name === 'ProfileEntity') return preTxProfileRepo;
        throw new Error(`Unexpected root repository: ${entity.name}`);
      }),
      transaction: vi.fn(async (cb: (m: typeof manager) => Promise<void>) =>
        cb(manager)
      ),
    };

    return {
      dataSource,
      preTxProfileRepo,
      txProfileRepo,
      roleRepo,
      userRoleRepo,
      valuesMock,
      orIgnoreMock,
      executeMock,
    };
  }

  it('creates auth user outside transaction, upserts active profile, removes trigger-assigned non-super_admin roles, and assigns super_admin role', async () => {
    const {
      dataSource,
      preTxProfileRepo,
      txProfileRepo,
      userRoleRepo,
      valuesMock,
      orIgnoreMock,
      executeMock,
    } = createMockDataSource(null);

    const callOrder: string[] = [];
    const originalTx = dataSource.transaction;
    dataSource.transaction = vi.fn(async (cb) => {
      callOrder.push('transaction:start');
      await originalTx(cb);
      callOrder.push('transaction:end');
    });

    const supabaseAdmin = {
      auth: {
        admin: {
          createUser: vi.fn(async () => {
            callOrder.push('supabase:createUser');
            return {
              data: { user: { id: 'uuid-admin-1', email: 'admin@cafepos.vn' } },
              error: null,
            };
          }),
          listUsers: vi.fn(),
          deleteUser: vi.fn(),
        },
      },
    };

    await seedSuperAdmin(
      dataSource as never,
      supabaseAdmin as never,
      'ADMIN@CafePOS.vn',
      'ChangeMe123!'
    );

    expect(callOrder).toEqual([
      'supabase:createUser',
      'transaction:start',
      'transaction:end',
    ]);
    expect(preTxProfileRepo.findOne).toHaveBeenCalledWith({
      where: { email: 'admin@cafepos.vn' },
      withDeleted: true,
    });
    expect(supabaseAdmin.auth.admin.createUser).toHaveBeenCalledWith({
      email: 'admin@cafepos.vn',
      password: 'ChangeMe123!',
      email_confirm: true,
      user_metadata: { full_name: 'Quản trị hệ thống' },
    });
    expect(txProfileRepo.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'uuid-admin-1',
        email: 'admin@cafepos.vn',
        accountStatus: AccountStatusEnum.ACTIVE,
        deletedAt: null,
      }),
      ['id']
    );
    expect(userRoleRepo.delete).toHaveBeenCalledWith({
      userId: 'uuid-admin-1',
      roleId: Not(1),
    });
    expect(valuesMock).toHaveBeenCalledWith({
      userId: 'uuid-admin-1',
      roleId: 1,
    });
    expect(orIgnoreMock).toHaveBeenCalledTimes(1);
    expect(executeMock).toHaveBeenCalledTimes(1);
  });

  it('falls back to listUsers if auth user already exists in Supabase and preserves existing roles', async () => {
    const { dataSource, txProfileRepo, userRoleRepo, valuesMock } =
      createMockDataSource(null);

    const supabaseAdmin = {
      auth: {
        admin: {
          createUser: vi.fn().mockResolvedValue({
            data: { user: null },
            error: { message: 'User already registered' },
          }),
          listUsers: vi.fn().mockResolvedValue({
            data: {
              users: [{ id: 'uuid-existing-auth', email: 'admin@cafepos.vn' }],
            },
            error: null,
          }),
          deleteUser: vi.fn(),
        },
      },
    };

    await seedSuperAdmin(
      dataSource as never,
      supabaseAdmin as never,
      'admin@cafepos.vn',
      'ChangeMe123!'
    );

    expect(supabaseAdmin.auth.admin.listUsers).toHaveBeenCalled();
    expect(txProfileRepo.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'uuid-existing-auth',
        email: 'admin@cafepos.vn',
        accountStatus: AccountStatusEnum.ACTIVE,
        deletedAt: null,
      }),
      ['id']
    );
    expect(userRoleRepo.delete).not.toHaveBeenCalled();
    expect(valuesMock).toHaveBeenCalledWith({
      userId: 'uuid-existing-auth',
      roleId: 1,
    });
  });

  it('skips Supabase auth creation when active profile already exists, preserves existing roles, and still ensures super_admin role', async () => {
    const { dataSource, txProfileRepo, userRoleRepo, valuesMock } =
      createMockDataSource({
        id: 'uuid-existing-profile',
        email: 'admin@cafepos.vn',
        accountStatus: AccountStatusEnum.ACTIVE,
        deletedAt: null,
      });

    const supabaseAdmin = {
      auth: {
        admin: {
          createUser: vi.fn(),
          listUsers: vi.fn(),
          deleteUser: vi.fn(),
        },
      },
    };

    await seedSuperAdmin(
      dataSource as never,
      supabaseAdmin as never,
      'admin@cafepos.vn',
      'ChangeMe123!'
    );

    expect(supabaseAdmin.auth.admin.createUser).not.toHaveBeenCalled();
    expect(supabaseAdmin.auth.admin.listUsers).not.toHaveBeenCalled();
    expect(txProfileRepo.upsert).not.toHaveBeenCalled();
    expect(txProfileRepo.update).not.toHaveBeenCalled();
    expect(userRoleRepo.delete).not.toHaveBeenCalled();
    expect(valuesMock).toHaveBeenCalledWith({
      userId: 'uuid-existing-profile',
      roleId: 1,
    });
  });

  it('restores a soft-deleted or inactive existing profile on re-seed without calling Supabase Auth', async () => {
    const { dataSource, preTxProfileRepo, txProfileRepo, valuesMock } =
      createMockDataSource({
        id: 'uuid-soft-deleted',
        email: 'admin@cafepos.vn',
        accountStatus: AccountStatusEnum.INACTIVE,
        deletedAt: new Date('2026-12-01T00:00:00Z'),
      });

    const supabaseAdmin = {
      auth: {
        admin: {
          createUser: vi.fn(),
          listUsers: vi.fn(),
          deleteUser: vi.fn(),
        },
      },
    };

    await seedSuperAdmin(
      dataSource as never,
      supabaseAdmin as never,
      'admin@cafepos.vn',
      'ChangeMe123!'
    );

    expect(preTxProfileRepo.findOne).toHaveBeenCalledWith({
      where: { email: 'admin@cafepos.vn' },
      withDeleted: true,
    });
    expect(supabaseAdmin.auth.admin.createUser).not.toHaveBeenCalled();
    expect(supabaseAdmin.auth.admin.listUsers).not.toHaveBeenCalled();
    expect(txProfileRepo.update).toHaveBeenCalledWith(
      { id: 'uuid-soft-deleted' },
      { deletedAt: null, accountStatus: AccountStatusEnum.ACTIVE }
    );
    expect(valuesMock).toHaveBeenCalledWith({
      userId: 'uuid-soft-deleted',
      roleId: 1,
    });
  });

  it('throws when email or password is empty', async () => {
    const { dataSource } = createMockDataSource(null);
    const supabaseAdmin = {
      auth: { admin: { createUser: vi.fn(), listUsers: vi.fn() } },
    };

    await expect(
      seedSuperAdmin(dataSource as never, supabaseAdmin as never, '   ', 'pass')
    ).rejects.toThrowError('SUPER_ADMIN_EMAIL and SUPER_ADMIN_PASSWORD are required');

    await expect(
      seedSuperAdmin(
        dataSource as never,
        supabaseAdmin as never,
        'admin@cafepos.vn',
        ''
      )
    ).rejects.toThrowError('SUPER_ADMIN_EMAIL and SUPER_ADMIN_PASSWORD are required');

    expect(dataSource.transaction).not.toHaveBeenCalled();
  });

  it('throws and skips transaction when createUser fails and listUsers does not find the user', async () => {
    const { dataSource } = createMockDataSource(null);
    const supabaseAdmin = {
      auth: {
        admin: {
          createUser: vi.fn().mockResolvedValue({
            data: { user: null },
            error: { message: 'Invalid email domain' },
          }),
          listUsers: vi.fn().mockResolvedValue({
            data: { users: [] },
            error: null,
          }),
          deleteUser: vi.fn(),
        },
      },
    };

    await expect(
      seedSuperAdmin(
        dataSource as never,
        supabaseAdmin as never,
        'admin@cafepos.vn',
        'ChangeMe123!'
      )
    ).rejects.toThrowError(
      'Failed to create or locate Supabase super_admin user: Invalid email domain'
    );

    expect(dataSource.transaction).not.toHaveBeenCalled();
    expect(supabaseAdmin.auth.admin.deleteUser).not.toHaveBeenCalled();
  });

  it('cleans up newly created Supabase Auth user if transaction fails due to missing super_admin role', async () => {
    const { dataSource } = createMockDataSource(null, { superAdminRole: null });
    const supabaseAdmin = {
      auth: {
        admin: {
          createUser: vi.fn().mockResolvedValue({
            data: { user: { id: 'uuid-created-then-rolled-back' } },
            error: null,
          }),
          listUsers: vi.fn(),
          deleteUser: vi.fn().mockResolvedValue({ data: {}, error: null }),
        },
      },
    };

    await expect(
      seedSuperAdmin(
        dataSource as never,
        supabaseAdmin as never,
        'admin@cafepos.vn',
        'ChangeMe123!'
      )
    ).rejects.toThrowError(
      'System role "super_admin" not found. Run seedPermissions() first.'
    );

    expect(supabaseAdmin.auth.admin.deleteUser).toHaveBeenCalledWith(
      'uuid-created-then-rolled-back'
    );
  });
});
