import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PermissionCodeEnum } from '@ipos/shared';
import { CHECK_PERMISSIONS_KEY } from '../decorators/check-permissions.decorator';
import { IRequestUser } from '../decorators/current-user.decorator';

/**
 * Global RBAC guard that checks whether the authenticated user holds at least one
 * permission specified by @CheckPermissions(...).
 */
@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredPermissions = this.reflector.getAllAndOverride<
      PermissionCodeEnum[] | undefined
    >(CHECK_PERMISSIONS_KEY, [context.getHandler(), context.getClass()]);

    if (!requiredPermissions || requiredPermissions.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest<{ user?: IRequestUser }>();
    const user = request.user;

    const hasPermission =
      user != null &&
      requiredPermissions.some((permission) =>
        user.permissions?.includes(permission)
      );

    if (!hasPermission) {
      throw new ForbiddenException(
        'Bạn không có quyền thực hiện thao tác này'
      );
    }

    return true;
  }
}
