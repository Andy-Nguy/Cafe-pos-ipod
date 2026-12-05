import { ForbiddenException } from '@nestjs/common';
import { RoleCodeEnum } from '@ipos/shared';

export const ROLE_RANK_MAP: Record<string, number> = {
  [RoleCodeEnum.SUPER_ADMIN]: 4,
  [RoleCodeEnum.OWNER]: 3,
  [RoleCodeEnum.MANAGER]: 2,
};

export const DEFAULT_ROLE_RANK = 1;
export const SUPER_ADMIN_RANK = 4;
export const OWNER_RANK = 3;

export interface RoleCodeCarrier {
  code: string;
}

export interface RoleHierarchyActor {
  roles: ReadonlyArray<RoleCodeCarrier>;
}

/**
 * Returns the numeric privilege rank for a role code.
 * super_admin (4) > owner (3) > manager (2) > cashier / barista / custom roles (1).
 */
export function getRoleRank(code: string): number {
  return ROLE_RANK_MAP[code] ?? DEFAULT_ROLE_RANK;
}

/**
 * Returns the highest privilege rank among a list of roles, or 0 when empty.
 */
export function getHighestRank(roles: ReadonlyArray<RoleCodeCarrier>): number {
  if (!roles || roles.length === 0) {
    return 0;
  }

  let highest = 0;
  for (const role of roles) {
    const rank = getRoleRank(role.code);
    if (rank > highest) {
      highest = rank;
    }
  }
  return highest;
}

function canManageRank(actorRank: number, targetRank: number): boolean {
  if (actorRank >= SUPER_ADMIN_RANK) {
    return true;
  }
  if (actorRank === OWNER_RANK) {
    return targetRank <= OWNER_RANK;
  }
  return targetRank < actorRank;
}

/**
 * Ensures the actor holds sufficient rank to manage a target user with the given roles.
 */
export function assertCanManageUser(
  actor: RoleHierarchyActor,
  targetRoles: ReadonlyArray<RoleCodeCarrier>
): void {
  const actorRank = getHighestRank(actor.roles);
  const targetRank = getHighestRank(targetRoles);

  if (!canManageRank(actorRank, targetRank)) {
    throw new ForbiddenException(
      'Bạn không có quyền thao tác với tài khoản có vai trò cao hơn hoặc ngang cấp'
    );
  }
}

/**
 * Ensures the actor holds sufficient rank to assign every role code in targetRoleCodes.
 */
export function assertCanAssignRoles(
  actor: RoleHierarchyActor,
  targetRoleCodes: ReadonlyArray<string>
): void {
  const actorRank = getHighestRank(actor.roles);

  for (const roleCode of targetRoleCodes) {
    const targetRoleRank = getRoleRank(roleCode);
    if (!canManageRank(actorRank, targetRoleRank)) {
      throw new ForbiddenException(
        'Bạn không có quyền gán vai trò cao hơn hoặc ngang cấp'
      );
    }
  }
}
