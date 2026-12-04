import { Injectable } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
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
      expect(probe.configService.get('SUPABASE_URL')).toBe(validEnv.SUPABASE_URL);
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

  it('covers every PermissionCodeEnum value with non-empty Vietnamese displayName and category', () => {
    const allEnumValues = Object.values(PermissionCodeEnum);
    expect(PERMISSIONS_MASTER_DATA).toHaveLength(allEnumValues.length);

    const definedCodes = new Set(PERMISSIONS_MASTER_DATA.map((p) => p.code));
    expect(definedCodes.size).toBe(allEnumValues.length);

    for (const code of allEnumValues) {
      const perm = PERMISSIONS_MASTER_DATA.find((item) => item.code === code);
      expect(perm).toBeDefined();
      expect(perm?.displayName.trim().length).toBeGreaterThan(0);
      expect(perm?.category.trim().length).toBeGreaterThan(0);
    }
  });

  it('maps all 5 RoleCodeEnum keys in ROLES_PERMISSIONS_MASTER_DATA with expected Sprint 1 defaults', () => {
    const allPermissions = Object.values(PermissionCodeEnum);
    expect(Object.keys(ROLES_PERMISSIONS_MASTER_DATA).sort()).toEqual(
      Object.values(RoleCodeEnum).sort()
    );

    expect(new Set(ROLES_PERMISSIONS_MASTER_DATA[RoleCodeEnum.SUPER_ADMIN])).toEqual(
      new Set(allPermissions)
    );
    expect(new Set(ROLES_PERMISSIONS_MASTER_DATA[RoleCodeEnum.OWNER])).toEqual(
      new Set(allPermissions)
    );
    expect(new Set(ROLES_PERMISSIONS_MASTER_DATA[RoleCodeEnum.MANAGER])).toEqual(
      new Set([
        PermissionCodeEnum.VIEW_USER_LIST,
        PermissionCodeEnum.CREATE_USER,
        PermissionCodeEnum.UPDATE_USER,
        PermissionCodeEnum.DISABLE_USER,
        PermissionCodeEnum.RESET_USER_PASSWORD,
        PermissionCodeEnum.ASSIGN_USER_ROLE,
        PermissionCodeEnum.VIEW_ROLE_LIST,
        PermissionCodeEnum.ASSIGN_CUSTOM_ROLE_MEMBER,
      ])
    );
    expect(ROLES_PERMISSIONS_MASTER_DATA[RoleCodeEnum.CASHIER]).toEqual([]);
    expect(ROLES_PERMISSIONS_MASTER_DATA[RoleCodeEnum.BARISTA]).toEqual([]);
  });
});

describe('seedPermissions', () => {
  it('upserts roles and permissions, inserts missing role_permissions, and deletes stale ones only for system roles', async () => {
    const roleEntities = Object.values(RoleCodeEnum).map((code, idx) => ({
      id: idx + 1,
      code,
      isSystem: true,
    }));
    const permissionEntities = Object.values(PermissionCodeEnum).map((code, idx) => ({
      id: idx + 100,
      code,
    }));

    const cashierRole = roleEntities.find((r) => r.code === RoleCodeEnum.CASHIER)!;
    const stalePermission = permissionEntities[0];

    const roleRepo = {
      upsert: vi.fn().mockResolvedValue(undefined),
      find: vi.fn().mockResolvedValue(roleEntities),
    };
    const permissionRepo = {
      upsert: vi.fn().mockResolvedValue(undefined),
      find: vi.fn().mockResolvedValue(permissionEntities),
    };
    const rolePermissionRepo = {
      find: vi.fn().mockResolvedValue([
        {
          id: 999,
          roleId: cashierRole.id,
          permissionId: stalePermission.id,
        },
      ]),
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
      transaction: vi.fn(async (cb: (m: typeof manager) => Promise<void>) => cb(manager)),
    };

    await seedPermissions(dataSource as never);

    expect(dataSource.transaction).toHaveBeenCalledTimes(1);
    expect(roleRepo.upsert).toHaveBeenCalledTimes(1);
    expect(permissionRepo.upsert).toHaveBeenCalledTimes(1);
    expect(rolePermissionRepo.delete).toHaveBeenCalledTimes(1);
    expect(rolePermissionRepo.insert).toHaveBeenCalledTimes(1);
  });
});

describe('seedSuperAdmin', () => {
  function createMockDataSource(existingProfile: { id: string; email: string } | null) {
    const executeMock = vi.fn().mockResolvedValue(undefined);
    const orIgnoreMock = vi.fn().mockReturnValue({ execute: executeMock });
    const valuesMock = vi.fn().mockReturnValue({ orIgnore: orIgnoreMock });
    const intoMock = vi.fn().mockReturnValue({ values: valuesMock });
    const insertMock = vi.fn().mockReturnValue({ into: intoMock });

    const profileRepo = {
      findOne: vi.fn().mockResolvedValue(existingProfile),
      upsert: vi.fn().mockResolvedValue(undefined),
    };
    const roleRepo = {
      findOne: vi.fn().mockResolvedValue({ id: 1, code: RoleCodeEnum.SUPER_ADMIN }),
    };
    const userRoleRepo = {
      createQueryBuilder: vi.fn().mockReturnValue({ insert: insertMock }),
    };

    const manager = {
      getRepository: vi.fn((entity: { name: string }) => {
        if (entity.name === 'ProfileEntity') return profileRepo;
        if (entity.name === 'RoleEntity') return roleRepo;
        if (entity.name === 'UserRoleEntity') return userRoleRepo;
        throw new Error(`Unexpected repository: ${entity.name}`);
      }),
    };

    const dataSource = {
      transaction: vi.fn(async (cb: (m: typeof manager) => Promise<void>) => cb(manager)),
    };

    return { dataSource, profileRepo, roleRepo, userRoleRepo, valuesMock, orIgnoreMock, executeMock };
  }

  it('creates auth user, upserts active profile, and assigns super_admin role when profile does not exist', async () => {
    const { dataSource, profileRepo, valuesMock, orIgnoreMock, executeMock } =
      createMockDataSource(null);

    const supabaseAdmin = {
      auth: {
        admin: {
          createUser: vi.fn().mockResolvedValue({
            data: { user: { id: 'uuid-admin-1', email: 'admin@cafepos.vn' } },
            error: null,
          }),
          listUsers: vi.fn(),
        },
      },
    };

    await seedSuperAdmin(
      dataSource as never,
      supabaseAdmin as never,
      'ADMIN@CafePOS.vn',
      'ChangeMe123!'
    );

    expect(supabaseAdmin.auth.admin.createUser).toHaveBeenCalledWith({
      email: 'admin@cafepos.vn',
      password: 'ChangeMe123!',
      email_confirm: true,
      user_metadata: { full_name: 'Quản trị hệ thống' },
    });
    expect(profileRepo.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'uuid-admin-1',
        email: 'admin@cafepos.vn',
        accountStatus: AccountStatusEnum.ACTIVE,
      }),
      ['id']
    );
    expect(valuesMock).toHaveBeenCalledWith({ userId: 'uuid-admin-1', roleId: 1 });
    expect(orIgnoreMock).toHaveBeenCalledTimes(1);
    expect(executeMock).toHaveBeenCalledTimes(1);
  });

  it('falls back to listUsers if auth user already exists in Supabase', async () => {
    const { dataSource, profileRepo, valuesMock } = createMockDataSource(null);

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
    expect(profileRepo.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'uuid-existing-auth',
        email: 'admin@cafepos.vn',
        accountStatus: AccountStatusEnum.ACTIVE,
      }),
      ['id']
    );
    expect(valuesMock).toHaveBeenCalledWith({ userId: 'uuid-existing-auth', roleId: 1 });
  });

  it('skips Supabase auth creation when profile already exists and still ensures super_admin role', async () => {
    const { dataSource, profileRepo, valuesMock } = createMockDataSource({
      id: 'uuid-existing-profile',
      email: 'admin@cafepos.vn',
    });

    const supabaseAdmin = {
      auth: {
        admin: {
          createUser: vi.fn(),
          listUsers: vi.fn(),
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
    expect(profileRepo.upsert).not.toHaveBeenCalled();
    expect(valuesMock).toHaveBeenCalledWith({ userId: 'uuid-existing-profile', roleId: 1 });
  });
});
