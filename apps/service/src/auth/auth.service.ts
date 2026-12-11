import {
  ForbiddenException,
  Inject,
  Injectable,
  InternalServerErrorException,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import {
  AccountStatusEnum,
  IJwtPayload,
  IJwtRefreshPayload,
  IRoleSummary,
  IUserProfile,
  PermissionCodeEnum,
  TokenTypeEnum,
} from '@ipos/shared';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { SignOptions } from 'jsonwebtoken';
import { Repository } from 'typeorm';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { ProfileEntity } from '../database/entities';
import { IRequestUser } from '../decorators/current-user.decorator';
import {
  SUPABASE_ADMIN_CLIENT,
  SUPABASE_AUTH_CLIENT,
} from '../supabase/supabase.module';
import { ChangePasswordDto } from './dto/change-password.dto';
import { LoginDto } from './dto/login.dto';

export interface IAuthSessionResult {
  accessToken: string;
  refreshToken: string;
  user: IUserProfile;
}

const INVALID_CREDENTIALS_MESSAGE = 'Email hoặc mật khẩu không chính xác';
const INVALID_SESSION_MESSAGE = 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn';
const DISABLED_ACCOUNT_MESSAGE = 'Tài khoản đã bị vô hiệu hóa';
const INVALID_CURRENT_PASSWORD_MESSAGE = 'Mật khẩu hiện tại không đúng';

/**
 * Handles authentication, stateless refresh token rotation, profile loading,
 * and self-service password updates with tokenVersion invalidation.
 */
@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    @Inject(SUPABASE_AUTH_CLIENT)
    private readonly supabaseAuth: SupabaseClient,
    @Inject(SUPABASE_ADMIN_CLIENT)
    private readonly supabaseAdmin: SupabaseClient,
    @InjectRepository(ProfileEntity)
    private readonly profileRepo: Repository<ProfileEntity>,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly auditLogsService: AuditLogsService
  ) {}

  async login(
    dto: LoginDto,
    _ipAddress?: string | null
  ): Promise<IAuthSessionResult> {
    const email = dto.email.trim().toLowerCase();
    const { data, error } = await this.supabaseAuth.auth.signInWithPassword({
      email,
      password: dto.password,
    });

    if (error || !data?.user?.id) {
      throw new UnauthorizedException(INVALID_CREDENTIALS_MESSAGE);
    }

    const profile = await this.loadProfileWithPermissions(data.user.id);
    const activeProfile = this.assertActiveProfile(
      profile,
      INVALID_CREDENTIALS_MESSAGE
    );

    return this.issueAuthTokens(activeProfile);
  }

  async refresh(refreshToken: string | undefined): Promise<IAuthSessionResult> {
    if (!refreshToken) {
      throw new UnauthorizedException(INVALID_SESSION_MESSAGE);
    }

    let payload: IJwtRefreshPayload;
    try {
      payload = await this.jwtService.verifyAsync<IJwtRefreshPayload>(
        refreshToken,
        {
          secret: this.configService.getOrThrow<string>('JWT_REFRESH_SECRET'),
        }
      );
    } catch {
      throw new UnauthorizedException(INVALID_SESSION_MESSAGE);
    }

    if (
      !payload ||
      payload.tokenType !== TokenTypeEnum.REFRESH ||
      !payload.sub ||
      typeof payload.tokenVersion !== 'number'
    ) {
      throw new UnauthorizedException(INVALID_SESSION_MESSAGE);
    }

    const profile = await this.loadProfileWithPermissions(payload.sub);
    const activeProfile = this.assertActiveProfile(
      profile,
      INVALID_SESSION_MESSAGE
    );

    if (activeProfile.tokenVersion !== payload.tokenVersion) {
      throw new UnauthorizedException(INVALID_SESSION_MESSAGE);
    }

    return this.issueAuthTokens(activeProfile);
  }

  async getMe(userId: string): Promise<IUserProfile> {
    const profile = await this.loadProfileWithPermissions(userId);
    const activeProfile = this.assertActiveProfile(
      profile,
      INVALID_SESSION_MESSAGE
    );
    return this.mapProfileToUser(activeProfile);
  }

  async changePassword(
    currentUser: IRequestUser,
    dto: ChangePasswordDto,
    ipAddress?: string | null
  ): Promise<IAuthSessionResult> {
    const { data, error } = await this.supabaseAuth.auth.signInWithPassword({
      email: currentUser.email.trim().toLowerCase(),
      password: dto.currentPassword,
    });

    if (error || !data?.user) {
      throw new UnauthorizedException(INVALID_CURRENT_PASSWORD_MESSAGE);
    }

    const profile = await this.loadProfileWithPermissions(currentUser.userId);
    const activeProfile = this.assertActiveProfile(
      profile,
      INVALID_SESSION_MESSAGE
    );

    const { error: updateError } =
      await this.supabaseAdmin.auth.admin.updateUserById(currentUser.userId, {
        password: dto.newPassword,
      });

    if (updateError) {
      throw new InternalServerErrorException(
        'Không thể cập nhật mật khẩu, vui lòng thử lại sau'
      );
    }

    const previousTokenVersion = activeProfile.tokenVersion;
    const previousMustChangePassword = activeProfile.mustChangePassword;
    const nextTokenVersion = previousTokenVersion + 1;

    try {
      await this.profileRepo.manager.transaction(async (manager) => {
        const txProfileRepo = manager.getRepository(ProfileEntity);
        await txProfileRepo.update(
          { id: activeProfile.id },
          {
            tokenVersion: nextTokenVersion,
            mustChangePassword: false,
          }
        );

        await this.auditLogsService.record({
          actorUserId: currentUser.userId,
          action: 'AUTH_CHANGE_PASSWORD',
          summary: `Nhân viên ${activeProfile.fullName} đã đổi mật khẩu`,
          entityType: 'profile',
          entityId: activeProfile.id,
          beforeJson: {
            mustChangePassword: previousMustChangePassword,
            tokenVersion: previousTokenVersion,
          },
          afterJson: {
            mustChangePassword: false,
            tokenVersion: nextTokenVersion,
          },
          ipAddress: ipAddress ?? null,
          manager,
        });
      });
    } catch (dbError) {
      // Compensate Supabase password update so auth.users stays consistent with public.profiles.
      try {
        const { error: rollbackError } =
          await this.supabaseAdmin.auth.admin.updateUserById(
            currentUser.userId,
            { password: dto.currentPassword }
          );
        if (rollbackError) {
          this.logger.error(
            `Failed to roll back Supabase password for user ${currentUser.userId} after DB failure: ${rollbackError.message}`
          );
        }
      } catch (rollbackException) {
        const message =
          rollbackException instanceof Error
            ? rollbackException.message
            : String(rollbackException);
        this.logger.error(
          `Exception rolling back Supabase password for user ${currentUser.userId} after DB failure: ${message}`
        );
      }

      throw dbError;
    }

    activeProfile.tokenVersion = nextTokenVersion;
    activeProfile.mustChangePassword = false;

    return this.issueAuthTokens(activeProfile);
  }

  private loadProfileWithPermissions(
    userId: string
  ): Promise<ProfileEntity | null> {
    return this.profileRepo.findOne({
      where: { id: userId },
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
    });
  }

  private assertActiveProfile(
    profile: ProfileEntity | null,
    missingOrDeletedMessage: string
  ): ProfileEntity {
    if (!profile || profile.deletedAt != null) {
      throw new UnauthorizedException(missingOrDeletedMessage);
    }

    if (profile.accountStatus !== AccountStatusEnum.ACTIVE) {
      throw new ForbiddenException(DISABLED_ACCOUNT_MESSAGE);
    }

    return profile;
  }

  private mapProfileToUser(profile: ProfileEntity): IUserProfile {
    const roleMap = new Map<number, IRoleSummary>();
    const permissionSet = new Set<PermissionCodeEnum>();

    for (const userRole of profile.userRoles ?? []) {
      const role = userRole.role;
      if (!role) {
        continue;
      }

      if (!roleMap.has(role.id)) {
        roleMap.set(role.id, {
          id: role.id,
          code: role.code,
          displayName: role.displayName,
          isSystem: role.isSystem,
        });
      }

      for (const rolePermission of role.rolePermissions ?? []) {
        const permission = rolePermission.permission;
        if (permission?.code) {
          permissionSet.add(permission.code as PermissionCodeEnum);
        }
      }
    }

    return {
      id: profile.id,
      email: profile.email,
      fullName: profile.fullName,
      phone: profile.phone ?? null,
      accountStatus: profile.accountStatus,
      mustChangePassword: profile.mustChangePassword,
      roles: Array.from(roleMap.values()),
      permissions: Array.from(permissionSet),
    };
  }

  private async issueAuthTokens(
    profile: ProfileEntity
  ): Promise<IAuthSessionResult> {
    const accessPayload: IJwtPayload = {
      sub: profile.id,
      email: profile.email,
      tokenType: TokenTypeEnum.ACCESS,
      tokenVersion: profile.tokenVersion,
    };

    const refreshPayload: IJwtRefreshPayload = {
      sub: profile.id,
      email: profile.email,
      tokenType: TokenTypeEnum.REFRESH,
      tokenVersion: profile.tokenVersion,
    };

    const accessExpiresIn = this.configService.get<string>(
      'JWT_EXPIRES_IN',
      '1h'
    ) as SignOptions['expiresIn'];
    const refreshExpiresIn = this.configService.get<string>(
      'JWT_REFRESH_EXPIRES_IN',
      '7d'
    ) as SignOptions['expiresIn'];

    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(accessPayload, {
        secret: this.configService.getOrThrow<string>('JWT_SECRET'),
        expiresIn: accessExpiresIn,
      }),
      this.jwtService.signAsync(refreshPayload, {
        secret: this.configService.getOrThrow<string>('JWT_REFRESH_SECRET'),
        expiresIn: refreshExpiresIn,
      }),
    ]);

    return {
      accessToken,
      refreshToken,
      user: this.mapProfileToUser(profile),
    };
  }
}
