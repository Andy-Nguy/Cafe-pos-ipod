import 'reflect-metadata';
import {
  Controller,
  ForbiddenException,
  Get,
  INestApplication,
  UnauthorizedException,
  ValidationPipe,
} from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import {
  AccountStatusEnum,
  IJwtPayload,
  IJwtRefreshPayload,
  PermissionCodeEnum,
  RoleCodeEnum,
  TokenTypeEnum,
} from '@ipos/shared';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { validateEnv } from '../config/env.validation';
import {
  AuditLogEntity,
  PermissionEntity,
  ProfileEntity,
  RoleEntity,
  RolePermissionEntity,
  UserRoleEntity,
} from '../database/entities';
import { CheckPermissions } from '../decorators/check-permissions.decorator';
import { IRequestUser } from '../decorators/current-user.decorator';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { PermissionsGuard } from '../guards/permissions.guard';
import {
  SUPABASE_ADMIN_CLIENT,
  SUPABASE_AUTH_CLIENT,
  SupabaseModule,
} from '../supabase/supabase.module';
import { AuthController } from './auth.controller';
import { AuthModule } from './auth.module';
import { AuthService } from './auth.service';
import { JwtStrategy } from './strategies/jwt.strategy';

const ACCESS_SECRET = 'test-access-secret-key-min-32-chars!!';
const REFRESH_SECRET = 'test-refresh-secret-key-min-32-chars!';

function createActiveProfileFixture(
  overrides: Partial<ProfileEntity> = {}
): ProfileEntity {
  return {
    id: 'user-uuid-1',
    email: 'manager@cafepos.vn',
    fullName: 'Nguyễn Văn Quản Lý',
    phone: '0901234567',
    accountStatus: AccountStatusEnum.ACTIVE,
    mustChangePassword: false,
    tokenVersion: 1,
    createdAt: new Date('2026-12-05T00:00:00.000Z'),
    updatedAt: new Date('2026-12-05T00:00:00.000Z'),
    deletedAt: null,
    userRoles: [
      {
        userId: 'user-uuid-1',
        roleId: 3,
        role: {
          id: 3,
          code: RoleCodeEnum.MANAGER,
          displayName: 'Quản lý',
          description: 'Quản lý cửa hàng',
          isSystem: true,
          createdAt: new Date(),
          updatedAt: new Date(),
          rolePermissions: [
            {
              id: 1,
              roleId: 3,
              permissionId: 1,
              permission: {
                id: 1,
                code: PermissionCodeEnum.VIEW_USER_LIST,
                displayName: 'Xem danh sách nhân viên',
                category: 'Quản lý nhân viên',
                description: null,
              },
            },
            {
              id: 2,
              roleId: 3,
              permissionId: 7,
              permission: {
                id: 7,
                code: PermissionCodeEnum.VIEW_ROLE_LIST,
                displayName: 'Xem danh sách vai trò',
                category: 'Phân quyền & Vai trò',
                description: null,
              },
            },
          ],
        },
      },
      {
        userId: 'user-uuid-1',
        roleId: 4,
        role: {
          id: 4,
          code: RoleCodeEnum.CASHIER,
          displayName: 'Thu ngân',
          description: 'Thu ngân tại quầy',
          isSystem: true,
          createdAt: new Date(),
          updatedAt: new Date(),
          rolePermissions: [
            {
              id: 3,
              roleId: 4,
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
      },
    ],
    ...overrides,
  } as ProfileEntity;
}

describe('AuthService', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  function createUnitTestHarness() {
    const txProfileRepo = {
      update: vi.fn().mockResolvedValue({ affected: 1 }),
    };
    const txManager = {
      getRepository: vi.fn((entity) => {
        if (entity === ProfileEntity) {
          return txProfileRepo;
        }
        throw new Error('Unexpected entity in transaction');
      }),
    };

    const profileRepo = {
      findOne: vi.fn(),
      manager: {
        transaction: vi.fn(
          async (callback: (manager: typeof txManager) => Promise<unknown>) =>
            callback(txManager)
        ),
      },
    };

    const supabaseAuth = {
      auth: {
        signInWithPassword: vi.fn(),
      },
    };

    const supabaseAdmin = {
      auth: {
        admin: {
          updateUserById: vi.fn(),
        },
      },
    };

    const auditLogsService = {
      record: vi.fn().mockResolvedValue({ id: 101 }),
    };

    const configValues: Record<string, string> = {
      NODE_ENV: 'test',
      JWT_SECRET: ACCESS_SECRET,
      JWT_EXPIRES_IN: '1h',
      JWT_REFRESH_SECRET: REFRESH_SECRET,
      JWT_REFRESH_EXPIRES_IN: '7d',
    };

    const configService = {
      get: vi.fn((key: string, defaultValue?: string) =>
        key in configValues ? configValues[key] : defaultValue
      ),
      getOrThrow: vi.fn((key: string) => {
        if (key in configValues) {
          return configValues[key];
        }
        throw new Error(`Missing config ${key}`);
      }),
    };

    const jwtService = new JwtService({});

    const service = new AuthService(
      supabaseAuth as never,
      supabaseAdmin as never,
      profileRepo as never,
      jwtService,
      configService as never,
      auditLogsService as never
    );

    return {
      service,
      profileRepo,
      txProfileRepo,
      txManager,
      supabaseAuth,
      supabaseAdmin,
      auditLogsService,
      jwtService,
    };
  }

  describe('login', () => {
    it('returns { accessToken, refreshToken, user } with deduplicated roles and permissions on valid credentials and active profile', async () => {
      const { service, supabaseAuth, profileRepo, jwtService } =
        createUnitTestHarness();
      const profile = createActiveProfileFixture();

      supabaseAuth.auth.signInWithPassword.mockResolvedValue({
        data: { user: { id: profile.id, email: profile.email } },
        error: null,
      });
      profileRepo.findOne.mockResolvedValue(profile);

      const result = await service.login({
        email: '  MANAGER@CafePOS.vn ',
        password: 'ValidPassword123!',
      });

      expect(supabaseAuth.auth.signInWithPassword).toHaveBeenCalledWith({
        email: 'manager@cafepos.vn',
        password: 'ValidPassword123!',
      });
      expect(profileRepo.findOne).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: profile.id },
          withDeleted: true,
        })
      );

      expect(result.user).toEqual({
        id: 'user-uuid-1',
        email: 'manager@cafepos.vn',
        fullName: 'Nguyễn Văn Quản Lý',
        phone: '0901234567',
        accountStatus: AccountStatusEnum.ACTIVE,
        mustChangePassword: false,
        roles: [
          {
            id: 3,
            code: RoleCodeEnum.MANAGER,
            displayName: 'Quản lý',
            isSystem: true,
          },
          {
            id: 4,
            code: RoleCodeEnum.CASHIER,
            displayName: 'Thu ngân',
            isSystem: true,
          },
        ],
        permissions: [
          PermissionCodeEnum.VIEW_USER_LIST,
          PermissionCodeEnum.VIEW_ROLE_LIST,
        ],
      });

      const verifiedAccess = await jwtService.verifyAsync<IJwtPayload>(
        result.accessToken,
        { secret: ACCESS_SECRET }
      );
      expect(verifiedAccess).toMatchObject({
        sub: 'user-uuid-1',
        email: 'manager@cafepos.vn',
        tokenType: TokenTypeEnum.ACCESS,
        tokenVersion: 1,
      });

      const verifiedRefresh = await jwtService.verifyAsync<IJwtRefreshPayload>(
        result.refreshToken,
        { secret: REFRESH_SECRET }
      );
      expect(verifiedRefresh).toMatchObject({
        sub: 'user-uuid-1',
        email: 'manager@cafepos.vn',
        tokenType: TokenTypeEnum.REFRESH,
        tokenVersion: 1,
      });
    });

    it('throws UnauthorizedException with generic Vietnamese message on invalid credentials (BR-AUTH-01)', async () => {
      const { service, supabaseAuth, profileRepo } = createUnitTestHarness();

      supabaseAuth.auth.signInWithPassword.mockResolvedValue({
        data: { user: null },
        error: { message: 'Invalid login credentials' },
      });

      await expect(
        service.login({
          email: 'unknown@cafepos.vn',
          password: 'wrong-password',
        })
      ).rejects.toThrow(
        new UnauthorizedException('Email hoặc mật khẩu không chính xác')
      );
      expect(profileRepo.findOne).not.toHaveBeenCalled();
    });

    it('throws ForbiddenException when profile accountStatus is INACTIVE', async () => {
      const { service, supabaseAuth, profileRepo } = createUnitTestHarness();
      const inactiveProfile = createActiveProfileFixture({
        accountStatus: AccountStatusEnum.INACTIVE,
      });

      supabaseAuth.auth.signInWithPassword.mockResolvedValue({
        data: { user: { id: inactiveProfile.id } },
        error: null,
      });
      profileRepo.findOne.mockResolvedValue(inactiveProfile);

      await expect(
        service.login({
          email: inactiveProfile.email,
          password: 'ValidPassword123!',
        })
      ).rejects.toThrow(ForbiddenException);
    });

    it('throws UnauthorizedException when profile is missing or soft-deleted', async () => {
      const { service, supabaseAuth, profileRepo } = createUnitTestHarness();

      supabaseAuth.auth.signInWithPassword.mockResolvedValue({
        data: { user: { id: 'deleted-user' } },
        error: null,
      });
      profileRepo.findOne.mockResolvedValue(
        createActiveProfileFixture({
          id: 'deleted-user',
          deletedAt: new Date('2026-12-05T01:00:00.000Z'),
        })
      );

      await expect(
        service.login({
          email: 'deleted@cafepos.vn',
          password: 'ValidPassword123!',
        })
      ).rejects.toThrow(UnauthorizedException);

      profileRepo.findOne.mockResolvedValue(null);
      await expect(
        service.login({
          email: 'missing@cafepos.vn',
          password: 'ValidPassword123!',
        })
      ).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('refresh', () => {
    it('rejects missing refresh token with UnauthorizedException', async () => {
      const { service } = createUnitTestHarness();

      await expect(service.refresh(undefined)).rejects.toThrow(
        UnauthorizedException
      );
    });

    it('rejects non-refresh token (tokenType !== REFRESH) with UnauthorizedException', async () => {
      const { service, jwtService, profileRepo } = createUnitTestHarness();

      const accessTokenSignedWithRefreshSecret = await jwtService.signAsync(
        {
          sub: 'user-uuid-1',
          email: 'manager@cafepos.vn',
          tokenType: TokenTypeEnum.ACCESS,
          tokenVersion: 1,
        },
        { secret: REFRESH_SECRET, expiresIn: '7d' }
      );

      await expect(
        service.refresh(accessTokenSignedWithRefreshSecret)
      ).rejects.toThrow(UnauthorizedException);
      expect(profileRepo.findOne).not.toHaveBeenCalled();
    });

    it('rejects when profile is missing, soft-deleted, or tokenVersion mismatches', async () => {
      const { service, jwtService, profileRepo } = createUnitTestHarness();

      const refreshToken = await jwtService.signAsync(
        {
          sub: 'user-uuid-1',
          email: 'manager@cafepos.vn',
          tokenType: TokenTypeEnum.REFRESH,
          tokenVersion: 1,
        } satisfies IJwtRefreshPayload,
        { secret: REFRESH_SECRET, expiresIn: '7d' }
      );

      // Token version mismatch
      profileRepo.findOne.mockResolvedValueOnce(
        createActiveProfileFixture({ tokenVersion: 2 })
      );
      await expect(service.refresh(refreshToken)).rejects.toThrow(
        UnauthorizedException
      );

      // Soft deleted
      profileRepo.findOne.mockResolvedValueOnce(
        createActiveProfileFixture({ deletedAt: new Date() })
      );
      await expect(service.refresh(refreshToken)).rejects.toThrow(
        UnauthorizedException
      );

      // Missing
      profileRepo.findOne.mockResolvedValueOnce(null);
      await expect(service.refresh(refreshToken)).rejects.toThrow(
        UnauthorizedException
      );
    });

    it('rejects inactive profile with ForbiddenException', async () => {
      const { service, jwtService, profileRepo } = createUnitTestHarness();

      const refreshToken = await jwtService.signAsync(
        {
          sub: 'user-uuid-1',
          email: 'manager@cafepos.vn',
          tokenType: TokenTypeEnum.REFRESH,
          tokenVersion: 1,
        } satisfies IJwtRefreshPayload,
        { secret: REFRESH_SECRET, expiresIn: '7d' }
      );

      profileRepo.findOne.mockResolvedValue(
        createActiveProfileFixture({ accountStatus: AccountStatusEnum.INACTIVE })
      );

      await expect(service.refresh(refreshToken)).rejects.toThrow(
        ForbiddenException
      );
    });

    it('returns newly rotated { accessToken, refreshToken, user } on valid refresh token', async () => {
      const { service, jwtService, profileRepo } = createUnitTestHarness();
      const profile = createActiveProfileFixture({ tokenVersion: 3 });

      const refreshToken = await jwtService.signAsync(
        {
          sub: profile.id,
          email: profile.email,
          tokenType: TokenTypeEnum.REFRESH,
          tokenVersion: 3,
        } satisfies IJwtRefreshPayload,
        { secret: REFRESH_SECRET, expiresIn: '7d' }
      );

      profileRepo.findOne.mockResolvedValue(profile);

      const rotated = await service.refresh(refreshToken);

      expect(rotated.user.id).toBe(profile.id);
      const decodedAccess = await jwtService.verifyAsync<IJwtPayload>(
        rotated.accessToken,
        { secret: ACCESS_SECRET }
      );
      const decodedRefresh = await jwtService.verifyAsync<IJwtRefreshPayload>(
        rotated.refreshToken,
        { secret: REFRESH_SECRET }
      );
      expect(decodedAccess.tokenType).toBe(TokenTypeEnum.ACCESS);
      expect(decodedAccess.tokenVersion).toBe(3);
      expect(decodedRefresh.tokenType).toBe(TokenTypeEnum.REFRESH);
      expect(decodedRefresh.tokenVersion).toBe(3);
    });
  });

  describe('getMe', () => {
    it('returns mapped IUserProfile for active user and rejects missing/deleted/inactive profiles', async () => {
      const { service, profileRepo } = createUnitTestHarness();
      const profile = createActiveProfileFixture();

      profileRepo.findOne.mockResolvedValueOnce(profile);
      await expect(service.getMe(profile.id)).resolves.toMatchObject({
        id: profile.id,
        email: profile.email,
        permissions: [
          PermissionCodeEnum.VIEW_USER_LIST,
          PermissionCodeEnum.VIEW_ROLE_LIST,
        ],
      });

      profileRepo.findOne.mockResolvedValueOnce(null);
      await expect(service.getMe(profile.id)).rejects.toThrow(
        UnauthorizedException
      );

      profileRepo.findOne.mockResolvedValueOnce(
        createActiveProfileFixture({ deletedAt: new Date() })
      );
      await expect(service.getMe(profile.id)).rejects.toThrow(
        UnauthorizedException
      );

      profileRepo.findOne.mockResolvedValueOnce(
        createActiveProfileFixture({ accountStatus: AccountStatusEnum.INACTIVE })
      );
      await expect(service.getMe(profile.id)).rejects.toThrow(
        ForbiddenException
      );
    });
  });

  describe('changePassword', () => {
    const currentUser: IRequestUser = {
      userId: 'user-uuid-1',
      email: 'manager@cafepos.vn',
      fullName: 'Nguyễn Văn Quản Lý',
      roles: [],
      permissions: [],
      mustChangePassword: true,
    };

    it('throws UnauthorizedException if currentPassword fails Supabase verification', async () => {
      const { service, supabaseAuth, supabaseAdmin, auditLogsService } =
        createUnitTestHarness();

      supabaseAuth.auth.signInWithPassword.mockResolvedValue({
        data: { user: null },
        error: { message: 'Invalid login credentials' },
      });

      await expect(
        service.changePassword(currentUser, {
          currentPassword: 'WrongOldPassword!',
          newPassword: 'NewStrongPassword123!',
        })
      ).rejects.toThrow(
        new UnauthorizedException('Mật khẩu hiện tại không đúng')
      );

      expect(supabaseAdmin.auth.admin.updateUserById).not.toHaveBeenCalled();
      expect(auditLogsService.record).not.toHaveBeenCalled();
    });

    it('verifies old password, updates Supabase user, bumps tokenVersion, clears mustChangePassword, records audit log without passwords, and issues fresh tokens', async () => {
      const {
        service,
        supabaseAuth,
        supabaseAdmin,
        profileRepo,
        txProfileRepo,
        txManager,
        auditLogsService,
        jwtService,
      } = createUnitTestHarness();

      const profile = createActiveProfileFixture({
        tokenVersion: 2,
        mustChangePassword: true,
      });

      supabaseAuth.auth.signInWithPassword.mockResolvedValue({
        data: { user: { id: profile.id, email: profile.email } },
        error: null,
      });
      profileRepo.findOne.mockResolvedValue(profile);
      supabaseAdmin.auth.admin.updateUserById.mockResolvedValue({
        data: { user: { id: profile.id } },
        error: null,
      });

      const result = await service.changePassword(
        currentUser,
        {
          currentPassword: 'OldPassword123!',
          newPassword: 'NewPassword456!',
        },
        '10.0.0.15'
      );

      expect(supabaseAuth.auth.signInWithPassword).toHaveBeenCalledWith({
        email: currentUser.email,
        password: 'OldPassword123!',
      });
      expect(supabaseAdmin.auth.admin.updateUserById).toHaveBeenCalledWith(
        currentUser.userId,
        { password: 'NewPassword456!' }
      );
      expect(txProfileRepo.update).toHaveBeenCalledWith(
        { id: profile.id },
        {
          tokenVersion: 3,
          mustChangePassword: false,
        }
      );

      expect(auditLogsService.record).toHaveBeenCalledTimes(1);
      const auditCall = auditLogsService.record.mock.calls[0]?.[0];
      expect(auditCall).toMatchObject({
        actorUserId: currentUser.userId,
        action: 'AUTH_CHANGE_PASSWORD',
        entityType: 'profile',
        entityId: profile.id,
        ipAddress: '10.0.0.15',
        manager: txManager,
      });
      expect(typeof auditCall.summary).toBe('string');
      expect(auditCall.summary.length).toBeGreaterThan(0);
      expect(JSON.stringify(auditCall)).not.toContain('OldPassword123!');
      expect(JSON.stringify(auditCall)).not.toContain('NewPassword456!');

      expect(result.user.mustChangePassword).toBe(false);
      const decodedAccess = await jwtService.verifyAsync<IJwtPayload>(
        result.accessToken,
        { secret: ACCESS_SECRET }
      );
      const decodedRefresh = await jwtService.verifyAsync<IJwtRefreshPayload>(
        result.refreshToken,
        { secret: REFRESH_SECRET }
      );
      expect(decodedAccess.tokenVersion).toBe(3);
      expect(decodedRefresh.tokenVersion).toBe(3);
    });

    it('compensates Supabase password back to currentPassword and rethrows when DB transaction fails after updateUserById', async () => {
      const { service, supabaseAuth, supabaseAdmin, profileRepo } =
        createUnitTestHarness();
      const profile = createActiveProfileFixture({
        tokenVersion: 2,
        mustChangePassword: true,
      });

      supabaseAuth.auth.signInWithPassword.mockResolvedValue({
        data: { user: { id: profile.id, email: profile.email } },
        error: null,
      });
      profileRepo.findOne.mockResolvedValue(profile);
      supabaseAdmin.auth.admin.updateUserById.mockResolvedValue({
        data: { user: { id: profile.id } },
        error: null,
      });
      profileRepo.manager.transaction.mockRejectedValue(
        new Error('PostgreSQL connection lost')
      );

      await expect(
        service.changePassword(currentUser, {
          currentPassword: 'OldPassword123!',
          newPassword: 'NewPassword456!',
        })
      ).rejects.toThrow('PostgreSQL connection lost');

      expect(supabaseAdmin.auth.admin.updateUserById).toHaveBeenCalledTimes(2);
      expect(supabaseAdmin.auth.admin.updateUserById).toHaveBeenNthCalledWith(
        1,
        currentUser.userId,
        { password: 'NewPassword456!' }
      );
      expect(supabaseAdmin.auth.admin.updateUserById).toHaveBeenNthCalledWith(
        2,
        currentUser.userId,
        { password: 'OldPassword123!' }
      );
    });
  });

  describe('HTTP Integration (Supertest + cookie-parser + JwtAuthGuard + PermissionsGuard)', () => {
    @Controller('test-protected')
    class TestProtectedController {
      @Get('audit')
      @CheckPermissions(PermissionCodeEnum.VIEW_AUDIT_LOG)
      checkAudit() {
        return { allowed: true };
      }

      @Get('users')
      @CheckPermissions(PermissionCodeEnum.VIEW_USER_LIST)
      checkUsers() {
        return { allowed: true };
      }
    }

    async function createHttpApp(profileState: { current: ProfileEntity }) {
      const supabaseAuth = {
        auth: {
          signInWithPassword: vi.fn(
            async ({ email, password }: { email: string; password: string }) => {
              if (
                email === profileState.current.email &&
                (password === 'InitialPass123!' || password === 'UpdatedPass456!')
              ) {
                return {
                  data: { user: { id: profileState.current.id, email } },
                  error: null,
                };
              }
              return {
                data: { user: null },
                error: { message: 'Invalid credentials' },
              };
            }
          ),
        },
      };

      const supabaseAdmin = {
        auth: {
          admin: {
            updateUserById: vi.fn().mockResolvedValue({
              data: { user: { id: profileState.current.id } },
              error: null,
            }),
          },
        },
      };

      const txProfileRepo = {
        update: vi.fn(
          async (
            _criteria: { id: string },
            partial: Partial<ProfileEntity>
          ) => {
            Object.assign(profileState.current, partial);
            return { affected: 1 };
          }
        ),
      };
      const txManager = {
        getRepository: vi.fn(() => txProfileRepo),
      };
      const profileRepo = {
        findOne: vi.fn(async ({ where }: { where: { id: string } }) => {
          if (where.id === profileState.current.id) {
            return profileState.current;
          }
          return null;
        }),
        manager: {
          transaction: vi.fn(
            async (cb: (manager: typeof txManager) => Promise<unknown>) =>
              cb(txManager)
          ),
        },
      };

      const auditLogsService = {
        record: vi.fn().mockResolvedValue({ id: 1 }),
      };

      const configMap: Record<string, string> = {
        NODE_ENV: 'development',
        JWT_SECRET: ACCESS_SECRET,
        JWT_EXPIRES_IN: '1h',
        JWT_REFRESH_SECRET: REFRESH_SECRET,
        JWT_REFRESH_EXPIRES_IN: '7d',
      };

      const mockConfigService = {
        get: vi.fn((key: string, defaultValue?: string) =>
          key in configMap ? configMap[key] : defaultValue
        ),
        getOrThrow: vi.fn((key: string) => {
          if (key in configMap) {
            return configMap[key];
          }
          throw new Error(`Missing config ${key}`);
        }),
      };

      const moduleRef = await Test.createTestingModule({
        imports: [
          PassportModule.register({ defaultStrategy: 'jwt' }),
          JwtModule.register({
            secret: ACCESS_SECRET,
            signOptions: { expiresIn: '1h' },
          }),
        ],
        controllers: [AuthController, TestProtectedController],
        providers: [
          AuthService,
          JwtStrategy,
          {
            provide: ConfigService,
            useValue: mockConfigService,
          },
          {
            provide: getRepositoryToken(ProfileEntity),
            useValue: profileRepo,
          },
          {
            provide: SUPABASE_AUTH_CLIENT,
            useValue: supabaseAuth,
          },
          {
            provide: SUPABASE_ADMIN_CLIENT,
            useValue: supabaseAdmin,
          },
          {
            provide: AuditLogsService,
            useValue: auditLogsService,
          },
          {
            provide: APP_GUARD,
            useClass: JwtAuthGuard,
          },
          {
            provide: APP_GUARD,
            useClass: PermissionsGuard,
          },
        ],
      }).compile();

      const app: INestApplication = moduleRef.createNestApplication();
      app.setGlobalPrefix('api/v1');
      app.use(cookieParser());
      app.useGlobalPipes(
        new ValidationPipe({
          whitelist: true,
          forbidNonWhitelisted: true,
          transform: true,
        })
      );
      await app.init();

      return { app, moduleRef };
    }

    it('sets HttpOnly refreshToken cookie on /login, enforces JwtAuthGuard on /me, enforces 403 via PermissionsGuard, rotates on /refresh & /change-password, and clears on /logout', async () => {
      const profileState = {
        current: createActiveProfileFixture({ mustChangePassword: true }),
      };
      const { app } = await createHttpApp(profileState);

      try {
        const server = app.getHttpServer();

        // 1. Unauthenticated /me returns 401
        await request(server).get('/api/v1/auth/me').expect(401);

        // 2. Login returns { accessToken, user } without refreshToken in JSON body, and sets HttpOnly cookie
        const loginRes = await request(server)
          .post('/api/v1/auth/login')
          .send({
            email: 'manager@cafepos.vn',
            password: 'InitialPass123!',
          })
          .expect(200);

        expect(loginRes.body.accessToken).toBeTypeOf('string');
        expect(loginRes.body.refreshToken).toBeUndefined();
        expect(loginRes.body.user.email).toBe('manager@cafepos.vn');

        const loginSetCookies = loginRes.headers['set-cookie'] as
          | string[]
          | undefined;
        expect(loginSetCookies).toBeDefined();
        const refreshCookie = loginSetCookies?.find((cookie) =>
          cookie.startsWith('refreshToken=')
        );
        expect(refreshCookie).toBeDefined();
        expect(refreshCookie).toContain('HttpOnly');
        expect(refreshCookie).toContain('Path=/api/v1/auth');
        expect(refreshCookie).toContain('SameSite=Strict');

        const accessToken = loginRes.body.accessToken as string;

        // 3. /me succeeds with real Bearer JWT
        const meRes = await request(server)
          .get('/api/v1/auth/me')
          .set('Authorization', `Bearer ${accessToken}`)
          .expect(200);

        expect(meRes.body).toMatchObject({
          id: 'user-uuid-1',
          email: 'manager@cafepos.vn',
          permissions: [
            PermissionCodeEnum.VIEW_USER_LIST,
            PermissionCodeEnum.VIEW_ROLE_LIST,
          ],
        });

        // 4. PermissionsGuard returns 403 when user lacks VIEW_AUDIT_LOG and 200 when user has VIEW_USER_LIST
        await request(server)
          .get('/api/v1/test-protected/audit')
          .set('Authorization', `Bearer ${accessToken}`)
          .expect(403);

        await request(server)
          .get('/api/v1/test-protected/users')
          .set('Authorization', `Bearer ${accessToken}`)
          .expect(200)
          .expect({ allowed: true });

        // 4b. ValidationPipe rejects invalid login email and short newPassword (< 8 chars)
        await request(server)
          .post('/api/v1/auth/login')
          .send({ email: 'not-an-email', password: 'InitialPass123!' })
          .expect(400);

        await request(server)
          .post('/api/v1/auth/change-password')
          .set('Authorization', `Bearer ${accessToken}`)
          .send({ currentPassword: 'InitialPass123!', newPassword: 'short' })
          .expect(400);

        // 5. Refresh cookie rotates refreshToken and returns { accessToken, user }
        const refreshRes = await request(server)
          .post('/api/v1/auth/refresh')
          .set('Cookie', refreshCookie ?? '')
          .expect(200);

        expect(refreshRes.body.accessToken).toBeTypeOf('string');
        expect(refreshRes.body.refreshToken).toBeUndefined();
        const rotatedCookie = (
          refreshRes.headers['set-cookie'] as string[] | undefined
        )?.find((cookie) => cookie.startsWith('refreshToken='));
        expect(rotatedCookie).toBeDefined();
        expect(rotatedCookie).toContain('HttpOnly');

        // 6. Change password updates mustChangePassword, bumps tokenVersion, rotates cookie, and invalidates old accessToken
        const changePwdRes = await request(server)
          .post('/api/v1/auth/change-password')
          .set('Authorization', `Bearer ${accessToken}`)
          .send({
            currentPassword: 'InitialPass123!',
            newPassword: 'UpdatedPass456!',
          })
          .expect(200);

        expect(changePwdRes.body.accessToken).toBeTypeOf('string');
        expect(changePwdRes.body.refreshToken).toBeUndefined();
        expect(changePwdRes.body.user.mustChangePassword).toBe(false);
        const postChangeCookie = (
          changePwdRes.headers['set-cookie'] as string[] | undefined
        )?.find((cookie) => cookie.startsWith('refreshToken='));
        expect(postChangeCookie).toBeDefined();

        // Old accessToken is now rejected because tokenVersion incremented
        await request(server)
          .get('/api/v1/auth/me')
          .set('Authorization', `Bearer ${accessToken}`)
          .expect(401);

        // Pre-change refreshToken cookie is also rejected because tokenVersion incremented
        await request(server)
          .post('/api/v1/auth/refresh')
          .set('Cookie', rotatedCookie ?? '')
          .expect(401);

        const newAccessToken = changePwdRes.body.accessToken as string;
        await request(server)
          .get('/api/v1/auth/me')
          .set('Authorization', `Bearer ${newAccessToken}`)
          .expect(200);

        // 7. Logout clears refreshToken cookie
        const logoutRes = await request(server)
          .post('/api/v1/auth/logout')
          .set('Authorization', `Bearer ${newAccessToken}`)
          .expect(200);

        const clearedCookie = (
          logoutRes.headers['set-cookie'] as string[] | undefined
        )?.find((cookie) => cookie.startsWith('refreshToken='));
        expect(clearedCookie).toBeDefined();
        expect(clearedCookie).toContain('refreshToken=;');
      } finally {
        await app.close();
      }
    });

    it('uses Secure + SameSite=None cookie attributes when NODE_ENV=production', () => {
      const mockAuthService = {
        login: vi.fn().mockResolvedValue({
          accessToken: 'acc',
          refreshToken: 'ref',
          user: { id: 'u1' },
        }),
      };
      const mockConfig = {
        get: vi.fn((key: string) =>
          key === 'NODE_ENV' ? 'production' : undefined
        ),
      };
      const controller = new AuthController(
        mockAuthService as never,
        mockConfig as never
      );
      const res = {
        cookie: vi.fn(),
        clearCookie: vi.fn(),
      };

      return controller
        .login(
          { email: 'admin@cafepos.vn', password: 'Password123!' },
          { ip: '127.0.0.1' } as never,
          res as never
        )
        .then((body) => {
          expect(body).toEqual({
            accessToken: 'acc',
            user: { id: 'u1' },
          });
          expect(res.cookie).toHaveBeenCalledWith('refreshToken', 'ref', {
            httpOnly: true,
            secure: true,
            sameSite: 'none',
            maxAge: 7 * 24 * 60 * 60 * 1000,
            path: '/api/v1/auth',
          });

          controller.logout(res as never);
          expect(res.clearCookie).toHaveBeenCalledWith('refreshToken', {
            httpOnly: true,
            secure: true,
            sameSite: 'none',
            path: '/api/v1/auth',
          });
        });
    });

    it('compiles AuthModule directly and resolves AuthController, AuthService, JwtStrategy, and all RBAC entity repositories', async () => {
      const originalEnv = process.env;
      process.env = {
        ...originalEnv,
        SUPABASE_URL: 'https://example.supabase.co',
        SUPABASE_ANON_KEY: 'anon-key',
        SUPABASE_SERVICE_KEY: 'service-key',
        JWT_SECRET: ACCESS_SECRET,
        JWT_REFRESH_SECRET: REFRESH_SECRET,
        DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/postgres',
      };

      try {
        const moduleRef = await Test.createTestingModule({
          imports: [
            ConfigModule.forRoot({
              isGlobal: true,
              ignoreEnvFile: true,
              validate: validateEnv,
            }),
            SupabaseModule,
            AuthModule,
          ],
        })
          .overrideProvider(getRepositoryToken(ProfileEntity))
          .useValue({ findOne: vi.fn(), manager: { transaction: vi.fn() } })
          .overrideProvider(getRepositoryToken(UserRoleEntity))
          .useValue({})
          .overrideProvider(getRepositoryToken(RoleEntity))
          .useValue({})
          .overrideProvider(getRepositoryToken(RolePermissionEntity))
          .useValue({})
          .overrideProvider(getRepositoryToken(PermissionEntity))
          .useValue({})
          .overrideProvider(getRepositoryToken(AuditLogEntity))
          .useValue({})
          .overrideProvider(AuditLogsService)
          .useValue({ record: vi.fn() })
          .overrideProvider(SUPABASE_ADMIN_CLIENT)
          .useValue({ auth: { admin: {} } })
          .overrideProvider(SUPABASE_AUTH_CLIENT)
          .useValue({ auth: {} })
          .compile();

        expect(moduleRef.get(AuthController)).toBeInstanceOf(AuthController);
        expect(moduleRef.get(AuthService)).toBeInstanceOf(AuthService);
        expect(moduleRef.get(JwtStrategy)).toBeInstanceOf(JwtStrategy);
        expect(moduleRef.get(getRepositoryToken(ProfileEntity))).toBeDefined();
        expect(moduleRef.get(getRepositoryToken(UserRoleEntity))).toBeDefined();
        expect(moduleRef.get(getRepositoryToken(RoleEntity))).toBeDefined();
        expect(
          moduleRef.get(getRepositoryToken(RolePermissionEntity))
        ).toBeDefined();
        expect(
          moduleRef.get(getRepositoryToken(PermissionEntity))
        ).toBeDefined();

        await moduleRef.close();
      } finally {
        process.env = originalEnv;
      }
    });
  });
});
