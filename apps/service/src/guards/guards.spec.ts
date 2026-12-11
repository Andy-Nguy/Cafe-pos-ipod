import 'reflect-metadata';
import {
  Controller,
  ExecutionContext,
  ForbiddenException,
  Get,
  UnauthorizedException,
} from '@nestjs/common';
import { ROUTE_ARGS_METADATA } from '@nestjs/common/constants';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD, Reflector } from '@nestjs/core';
import { AuthGuard, PassportModule } from '@nestjs/passport';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import {
  AccountStatusEnum,
  IJwtPayload,
  PermissionCodeEnum,
  RoleCodeEnum,
  TokenTypeEnum,
} from '@ipos/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuditLogsController } from '../audit-logs/audit-logs.controller';
import { JwtStrategy } from '../auth/strategies/jwt.strategy';
import { ProfileEntity } from '../database/entities';
import { CHECK_PERMISSIONS_KEY, CheckPermissions } from '../decorators/check-permissions.decorator';
import { CurrentUser, IRequestUser } from '../decorators/current-user.decorator';
import { IS_PUBLIC_KEY, Public } from '../decorators/public.decorator';
import { HealthController } from '../health/health.controller';
import { JwtAuthGuard } from './jwt-auth.guard';
import { PermissionsGuard } from './permissions.guard';

describe('Auth Guards, Strategy & Decorators', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  function createMockExecutionContext(
    request: Record<string, unknown>,
    handler: () => unknown = () => undefined,
    targetClass: new (...args: never[]) => unknown = class DummyController {}
  ): ExecutionContext {
    return {
      switchToHttp: () => ({
        getRequest: () => request,
        getResponse: () => ({}),
        getNext: () => undefined,
      }),
      getHandler: () => handler,
      getClass: () => targetClass,
      getArgs: () => [],
      getArgByIndex: () => undefined,
      switchToRpc: () => ({}) as never,
      switchToWs: () => ({}) as never,
      getType: () => 'http',
    } as unknown as ExecutionContext;
  }

  describe('JwtStrategy', () => {
    function createStrategy() {
      const configService = {
        getOrThrow: vi.fn((key: string) => {
          if (key === 'JWT_SECRET') {
            return 'test-jwt-secret-value';
          }
          throw new Error(`Unexpected config key: ${key}`);
        }),
      } as unknown as ConfigService;

      return new JwtStrategy(configService);
    }

    it('rejects non-access tokens with UnauthorizedException', () => {
      const strategy = createStrategy();

      expect(() =>
        strategy.validate({
          sub: 'user-uuid-1',
          email: 'cashier@cafepos.vn',
          tokenType: TokenTypeEnum.REFRESH as unknown as TokenTypeEnum.ACCESS,
          tokenVersion: 1,
        })
      ).toThrow(UnauthorizedException);
    });

    it('rejects payloads missing sub with UnauthorizedException', () => {
      const strategy = createStrategy();

      expect(() =>
        strategy.validate({
          sub: '',
          email: 'cashier@cafepos.vn',
          tokenType: TokenTypeEnum.ACCESS,
          tokenVersion: 1,
        })
      ).toThrow(UnauthorizedException);
    });

    it('returns validated user identity for valid access token payloads', () => {
      const strategy = createStrategy();
      const payload: IJwtPayload = {
        sub: 'user-uuid-1',
        email: 'cashier@cafepos.vn',
        tokenType: TokenTypeEnum.ACCESS,
        tokenVersion: 3,
      };

      expect(strategy.validate(payload)).toEqual({
        userId: 'user-uuid-1',
        email: 'cashier@cafepos.vn',
        tokenVersion: 3,
      });
    });
  });

  describe('JwtAuthGuard', () => {
    function createJwtAuthGuard() {
      const reflector = new Reflector();
      const profileRepo = {
        findOne: vi.fn(),
      };
      const guard = new JwtAuthGuard(reflector, profileRepo as never);
      return { guard, reflector, profileRepo };
    }

    it('allows @Public() routes without calling super.canActivate or querying database', async () => {
      const { guard, profileRepo } = createJwtAuthGuard();
      const superProto = Object.getPrototypeOf(JwtAuthGuard.prototype);
      const superSpy = vi.spyOn(superProto, 'canActivate');

      class PublicTestController {
        @Public()
        openRoute() {
          return 'ok';
        }
      }

      expect(
        Reflect.getMetadata(IS_PUBLIC_KEY, PublicTestController.prototype.openRoute)
      ).toBe(true);

      const context = createMockExecutionContext(
        {},
        PublicTestController.prototype.openRoute,
        PublicTestController
      );

      const allowed = await guard.canActivate(context);

      expect(allowed).toBe(true);
      expect(superSpy).not.toHaveBeenCalled();
      expect(profileRepo.findOne).not.toHaveBeenCalled();
    });

    it('rejects with UnauthorizedException when profile is not found', async () => {
      const { guard, profileRepo } = createJwtAuthGuard();
      const request: Record<string, unknown> = {
        user: { userId: 'missing-user', email: 'x@cafepos.vn', tokenVersion: 1 },
      };

      const baseProto = AuthGuard('jwt').prototype;
      vi.spyOn(baseProto, 'canActivate').mockResolvedValue(true);
      profileRepo.findOne.mockResolvedValue(null);

      const context = createMockExecutionContext(request);
      await expect(guard.canActivate(context)).rejects.toThrow(
        UnauthorizedException
      );
    });

    it('rejects with UnauthorizedException when profile is soft-deleted (deletedAt != null)', async () => {
      const { guard, profileRepo } = createJwtAuthGuard();
      const request: Record<string, unknown> = {
        user: { userId: 'user-1', email: 'staff@cafepos.vn', tokenVersion: 1 },
      };

      const baseProto = AuthGuard('jwt').prototype;
      vi.spyOn(baseProto, 'canActivate').mockResolvedValue(true);
      profileRepo.findOne.mockResolvedValue({
        id: 'user-1',
        email: 'staff@cafepos.vn',
        fullName: 'Nhân viên',
        accountStatus: AccountStatusEnum.ACTIVE,
        mustChangePassword: false,
        tokenVersion: 1,
        deletedAt: new Date('2026-12-05T01:00:00.000Z'),
        userRoles: [],
      } as Partial<ProfileEntity>);

      const context = createMockExecutionContext(request);
      await expect(guard.canActivate(context)).rejects.toThrow(
        UnauthorizedException
      );
    });

    it('rejects with UnauthorizedException when tokenVersion does not match profile.tokenVersion', async () => {
      const { guard, profileRepo } = createJwtAuthGuard();
      const request: Record<string, unknown> = {
        user: { userId: 'user-1', email: 'staff@cafepos.vn', tokenVersion: 1 },
      };

      const baseProto = AuthGuard('jwt').prototype;
      vi.spyOn(baseProto, 'canActivate').mockResolvedValue(true);
      profileRepo.findOne.mockResolvedValue({
        id: 'user-1',
        email: 'staff@cafepos.vn',
        fullName: 'Nhân viên',
        accountStatus: AccountStatusEnum.ACTIVE,
        mustChangePassword: false,
        tokenVersion: 2,
        deletedAt: null,
        userRoles: [],
      } as Partial<ProfileEntity>);

      const context = createMockExecutionContext(request);
      await expect(guard.canActivate(context)).rejects.toThrow(
        UnauthorizedException
      );
    });

    it('rejects with ForbiddenException when accountStatus is INACTIVE', async () => {
      const { guard, profileRepo } = createJwtAuthGuard();
      const request: Record<string, unknown> = {
        user: { userId: 'user-1', email: 'staff@cafepos.vn', tokenVersion: 1 },
      };

      const baseProto = AuthGuard('jwt').prototype;
      vi.spyOn(baseProto, 'canActivate').mockResolvedValue(true);
      profileRepo.findOne.mockResolvedValue({
        id: 'user-1',
        email: 'staff@cafepos.vn',
        fullName: 'Nhân viên',
        accountStatus: AccountStatusEnum.INACTIVE,
        mustChangePassword: false,
        tokenVersion: 1,
        deletedAt: null,
        userRoles: [],
      } as Partial<ProfileEntity>);

      const context = createMockExecutionContext(request);
      await expect(guard.canActivate(context)).rejects.toThrow(
        ForbiddenException
      );
    });

    it('attaches full IRequestUser with deduplicated permissions across multiple roles', async () => {
      const { guard, profileRepo } = createJwtAuthGuard();
      const request: Record<string, unknown> = {
        user: {
          userId: 'user-1',
          email: 'manager@cafepos.vn',
          tokenVersion: 4,
        },
      };

      const baseProto = AuthGuard('jwt').prototype;
      vi.spyOn(baseProto, 'canActivate').mockResolvedValue(true);
      profileRepo.findOne.mockResolvedValue({
        id: 'user-1',
        email: 'manager@cafepos.vn',
        fullName: 'Nguyễn Văn Quản Lý',
        accountStatus: AccountStatusEnum.ACTIVE,
        mustChangePassword: true,
        tokenVersion: 4,
        deletedAt: null,
        userRoles: [
          {
            userId: 'user-1',
            roleId: 3,
            role: {
              id: 3,
              code: RoleCodeEnum.MANAGER,
              displayName: 'Quản lý',
              isSystem: true,
              rolePermissions: [
                {
                  id: 1,
                  roleId: 3,
                  permissionId: 1,
                  permission: {
                    id: 1,
                    code: PermissionCodeEnum.VIEW_USER_LIST,
                    displayName: 'Xem danh sách nhân viên',
                    category: 'users',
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
                    category: 'roles',
                  },
                },
              ],
            },
          },
          {
            userId: 'user-1',
            roleId: 4,
            role: {
              id: 4,
              code: RoleCodeEnum.CASHIER,
              displayName: 'Thu ngân',
              isSystem: true,
              rolePermissions: [
                {
                  id: 3,
                  roleId: 4,
                  permissionId: 1,
                  permission: {
                    id: 1,
                    code: PermissionCodeEnum.VIEW_USER_LIST,
                    displayName: 'Xem danh sách nhân viên',
                    category: 'users',
                  },
                },
                {
                  id: 4,
                  roleId: 4,
                  permissionId: 12,
                  permission: {
                    id: 12,
                    code: PermissionCodeEnum.VIEW_AUDIT_LOG,
                    displayName: 'Xem nhật ký hệ thống',
                    category: 'audit',
                  },
                },
              ],
            },
          },
        ],
      } as unknown as ProfileEntity);

      const context = createMockExecutionContext(request);
      const allowed = await guard.canActivate(context);

      expect(allowed).toBe(true);
      expect(profileRepo.findOne).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'user-1' },
          withDeleted: true,
          relations: {
            userRoles: {
              role: {
                rolePermissions: {
                  permission: true,
                },
              },
            },
          },
        })
      );

      const attachedUser = request.user as IRequestUser;
      expect(attachedUser).toEqual({
        userId: 'user-1',
        email: 'manager@cafepos.vn',
        fullName: 'Nguyễn Văn Quản Lý',
        mustChangePassword: true,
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
          PermissionCodeEnum.VIEW_AUDIT_LOG,
        ],
      });
    });
  });

  describe('PermissionsGuard', () => {
    function createPermissionsGuard() {
      const reflector = new Reflector();
      const guard = new PermissionsGuard(reflector);
      return { guard, reflector };
    }

    it('allows access when no @CheckPermissions metadata is present', () => {
      const { guard } = createPermissionsGuard();

      class OpenController {
        index() {
          return true;
        }
      }

      const context = createMockExecutionContext(
        {},
        OpenController.prototype.index,
        OpenController
      );

      expect(guard.canActivate(context)).toBe(true);
    });

    it('allows access when user has at least one required permission (OR logic)', () => {
      const { guard } = createPermissionsGuard();

      class UserController {
        @CheckPermissions(
          PermissionCodeEnum.CREATE_USER,
          PermissionCodeEnum.UPDATE_USER
        )
        save() {
          return true;
        }
      }

      expect(
        Reflect.getMetadata(CHECK_PERMISSIONS_KEY, UserController.prototype.save)
      ).toEqual([
        PermissionCodeEnum.CREATE_USER,
        PermissionCodeEnum.UPDATE_USER,
      ]);

      const request = {
        user: {
          userId: 'user-1',
          email: 'staff@cafepos.vn',
          fullName: 'Staff',
          roles: [],
          permissions: [PermissionCodeEnum.UPDATE_USER],
          mustChangePassword: false,
        } satisfies IRequestUser,
      };

      const context = createMockExecutionContext(
        request,
        UserController.prototype.save,
        UserController
      );

      expect(guard.canActivate(context)).toBe(true);
    });

    it('throws ForbiddenException when user is missing or lacks all required permissions', () => {
      const { guard } = createPermissionsGuard();

      class RoleController {
        @CheckPermissions(
          PermissionCodeEnum.DELETE_ROLE,
          PermissionCodeEnum.ASSIGN_ROLE_PERMISSIONS
        )
        remove() {
          return true;
        }
      }

      const missingUserCtx = createMockExecutionContext(
        {},
        RoleController.prototype.remove,
        RoleController
      );
      expect(() => guard.canActivate(missingUserCtx)).toThrow(
        ForbiddenException
      );

      const insufficientUserCtx = createMockExecutionContext(
        {
          user: {
            userId: 'user-2',
            email: 'barista@cafepos.vn',
            fullName: 'Barista',
            roles: [],
            permissions: [PermissionCodeEnum.VIEW_ROLE_LIST],
            mustChangePassword: false,
          } satisfies IRequestUser,
        },
        RoleController.prototype.remove,
        RoleController
      );
      expect(() => guard.canActivate(insufficientUserCtx)).toThrow(
        ForbiddenException
      );
    });
  });

  describe('Controller Metadata Integration', () => {
    it('marks HealthController with @Public() so it bypasses JwtAuthGuard and PermissionsGuard', async () => {
      const reflector = new Reflector();
      const profileRepo = { findOne: vi.fn() };
      const jwtGuard = new JwtAuthGuard(reflector, profileRepo as never);
      const permissionsGuard = new PermissionsGuard(reflector);

      const isPublicOnClass = Reflect.getMetadata(
        IS_PUBLIC_KEY,
        HealthController
      );
      expect(isPublicOnClass).toBe(true);

      const context = createMockExecutionContext(
        {},
        HealthController.prototype.check,
        HealthController
      );

      await expect(jwtGuard.canActivate(context)).resolves.toBe(true);
      expect(permissionsGuard.canActivate(context)).toBe(true);
      expect(profileRepo.findOne).not.toHaveBeenCalled();
    });

    it('preserves VIEW_AUDIT_LOG permission metadata on AuditLogsController.findAll', () => {
      const reflector = new Reflector();
      const permissionsGuard = new PermissionsGuard(reflector);

      const requiredPermissions = Reflect.getMetadata(
        CHECK_PERMISSIONS_KEY,
        AuditLogsController.prototype.findAll
      );
      expect(requiredPermissions).toEqual([PermissionCodeEnum.VIEW_AUDIT_LOG]);

      const deniedCtx = createMockExecutionContext(
        {
          user: {
            userId: 'user-3',
            email: 'cashier@cafepos.vn',
            fullName: 'Cashier',
            roles: [],
            permissions: [PermissionCodeEnum.VIEW_USER_LIST],
            mustChangePassword: false,
          } satisfies IRequestUser,
        },
        AuditLogsController.prototype.findAll,
        AuditLogsController
      );
      expect(() => permissionsGuard.canActivate(deniedCtx)).toThrow(
        ForbiddenException
      );

      const allowedCtx = createMockExecutionContext(
        {
          user: {
            userId: 'user-4',
            email: 'owner@cafepos.vn',
            fullName: 'Owner',
            roles: [],
            permissions: [PermissionCodeEnum.VIEW_AUDIT_LOG],
            mustChangePassword: false,
          } satisfies IRequestUser,
        },
        AuditLogsController.prototype.findAll,
        AuditLogsController
      );
      expect(permissionsGuard.canActivate(allowedCtx)).toBe(true);
    });
  });

  describe('NestJS DI Wiring & @CurrentUser Decorator', () => {
    it('extracts full IRequestUser or a specific property with @CurrentUser()', () => {
      class CurrentUserTestController {
        me(
          @CurrentUser() user: IRequestUser,
          @CurrentUser('email') email: string
        ) {
          return { user, email };
        }
      }

      const metadata = Reflect.getMetadata(
        ROUTE_ARGS_METADATA,
        CurrentUserTestController,
        'me'
      ) as Record<
        string,
        {
          factory: (data: unknown, ctx: ExecutionContext) => unknown;
          data: unknown;
        }
      >;

      const entries = Object.values(metadata);
      expect(entries).toHaveLength(2);

      const requestUser: IRequestUser = {
        userId: 'user-99',
        email: 'barista@cafepos.vn',
        fullName: 'Trần Pha Chế',
        roles: [
          {
            id: 5,
            code: RoleCodeEnum.BARISTA,
            displayName: 'Pha chế',
            isSystem: true,
          },
        ],
        permissions: [],
        mustChangePassword: false,
      };

      const ctx = createMockExecutionContext({ user: requestUser });

      const userParam = entries.find((entry) => entry.data === undefined);
      const emailParam = entries.find((entry) => entry.data === 'email');

      expect(userParam?.factory(userParam.data, ctx)).toEqual(requestUser);
      expect(emailParam?.factory(emailParam.data, ctx)).toBe(
        'barista@cafepos.vn'
      );
    });

    it('resolves JwtStrategy, JwtAuthGuard, and PermissionsGuard via NestJS DI', async () => {
      @Controller('test-di')
      class TestDiController {
        @Public()
        @Get('public')
        getPublic() {
          return { ok: true };
        }
      }

      const moduleRef = await Test.createTestingModule({
        imports: [PassportModule.register({ defaultStrategy: 'jwt' })],
        controllers: [TestDiController],
        providers: [
          JwtStrategy,
          JwtAuthGuard,
          PermissionsGuard,
          {
            provide: ConfigService,
            useValue: {
              getOrThrow: vi.fn(() => 'test-jwt-secret'),
            },
          },
          {
            provide: getRepositoryToken(ProfileEntity),
            useValue: { findOne: vi.fn() },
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

      expect(moduleRef.get(JwtStrategy)).toBeInstanceOf(JwtStrategy);
      expect(moduleRef.get(JwtAuthGuard)).toBeInstanceOf(JwtAuthGuard);
      expect(moduleRef.get(PermissionsGuard)).toBeInstanceOf(PermissionsGuard);

      await moduleRef.close();
    });
  });
});
