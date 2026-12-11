import { SetMetadata } from '@nestjs/common';
import { PermissionCodeEnum } from '@ipos/shared';

export const CHECK_PERMISSIONS_KEY = 'permissions';

export const CheckPermissions = (...permissions: PermissionCodeEnum[]) =>
  SetMetadata(CHECK_PERMISSIONS_KEY, permissions);
