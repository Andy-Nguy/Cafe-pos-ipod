import {
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import { InjectRepository } from '@nestjs/typeorm';
import { AccountStatusEnum, IRoleSummary, PermissionCodeEnum } from '@ipos/shared';
import { Repository } from 'typeorm';
import { IValidatedJwtUser } from '../auth/strategies/jwt.strategy';
import { ProfileEntity } from '../database/entities';
import { IRequestUser } from '../decorators/current-user.decorator';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';

const INVALID_SESSION_MESSAGE = 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn';
const DISABLED_ACCOUNT_MESSAGE = 'Tài khoản đã bị vô hiệu hóa';

/**
 * Global JWT guard that honors @Public(), verifies tokenVersion/account status against DB,
 * and enriches request.user with deduplicated roles and permissions.
 */
@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(
    private readonly reflector: Reflector,
    @InjectRepository(ProfileEntity)
    private readonly profileRepo: Repository<ProfileEntity>
  ) {
    super();
  }

  override async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic) {
      return true;
    }

    const activated = await (super.canActivate(context) as Promise<boolean>);
    if (!activated) {
      return false;
    }

    const request = context.switchToHttp().getRequest<{ user?: unknown }>();
    const jwtUser = request.user as IValidatedJwtUser | undefined;

    if (!jwtUser?.userId) {
      throw new UnauthorizedException(INVALID_SESSION_MESSAGE);
    }

    const profile = await this.profileRepo.findOne({
      where: { id: jwtUser.userId },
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

    if (
      !profile ||
      profile.deletedAt != null ||
      profile.tokenVersion !== jwtUser.tokenVersion
    ) {
      throw new UnauthorizedException(INVALID_SESSION_MESSAGE);
    }

    if (profile.accountStatus !== AccountStatusEnum.ACTIVE) {
      throw new ForbiddenException(DISABLED_ACCOUNT_MESSAGE);
    }

    request.user = this.buildRequestUser(profile);
    return true;
  }

  private buildRequestUser(profile: ProfileEntity): IRequestUser {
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
      userId: profile.id,
      email: profile.email,
      fullName: profile.fullName,
      roles: Array.from(roleMap.values()),
      permissions: Array.from(permissionSet),
      mustChangePassword: profile.mustChangePassword,
    };
  }
}
