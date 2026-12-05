import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { IRoleSummary, PermissionCodeEnum } from '@ipos/shared';

export interface IRequestUser {
  userId: string;
  email: string;
  fullName: string;
  roles: IRoleSummary[];
  permissions: PermissionCodeEnum[];
  mustChangePassword: boolean;
}

/**
 * Extracts the authenticated user context (or a single property of it) from the HTTP request.
 */
export const CurrentUser = createParamDecorator(
  (
    data: keyof IRequestUser | undefined,
    ctx: ExecutionContext
  ): IRequestUser | IRequestUser[keyof IRequestUser] | undefined => {
    const request = ctx.switchToHttp().getRequest<{ user?: IRequestUser }>();
    const user = request.user;
    return data ? user?.[data] : user;
  }
);
