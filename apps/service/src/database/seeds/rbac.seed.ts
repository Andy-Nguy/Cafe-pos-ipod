import { DataSource, In, Not } from 'typeorm';
import type { SupabaseClient } from '@supabase/supabase-js';
import { AccountStatusEnum, RoleCodeEnum } from '@ipos/shared';
import {
  PermissionEntity,
  ProfileEntity,
  RoleEntity,
  RolePermissionEntity,
  UserRoleEntity,
} from '../entities';
import {
  PERMISSIONS_MASTER_DATA,
  ROLES_MASTER_DATA,
  ROLES_PERMISSIONS_MASTER_DATA,
} from './permissions.master-data';

export interface SeedPermissionsOptions {
  /**
   * When true, resets all system roles' permissions to ROLES_PERMISSIONS_MASTER_DATA.
   * When false (default), preserves runtime permission edits on existing non-super_admin
   * system roles while still seeding newly created roles and keeping super_admin synced.
   */
  syncExistingSystemRoles?: boolean;
}

/**
 * Idempotently syncs system roles, permissions, and default system role-permission mappings.
 * Custom roles and their permissions are never modified.
 * Existing non-super_admin system roles preserve runtime permission edits unless
 * options.syncExistingSystemRoles is true.
 */
export async function seedPermissions(
  dataSource: DataSource,
  options?: SeedPermissionsOptions
): Promise<void> {
  const syncExistingSystemRoles = options?.syncExistingSystemRoles ?? false;

  await dataSource.transaction(async (manager) => {
    const roleRepo = manager.getRepository(RoleEntity);
    const permissionRepo = manager.getRepository(PermissionEntity);
    const rolePermissionRepo = manager.getRepository(RolePermissionEntity);

    const roleCodes = ROLES_MASTER_DATA.map((role) => role.code);
    const permissionCodes = PERMISSIONS_MASTER_DATA.map((perm) => perm.code);
    const existingRolesBeforeUpsert = await roleRepo.find({
      where: { code: In(roleCodes) },
    });
    const existingRoleCodes = new Set(
      existingRolesBeforeUpsert.map((role) => role.code)
    );
    const existingPermissionsBeforeUpsert = await permissionRepo.find({
      where: { code: In(permissionCodes) },
    });
    const existingPermissionCodes = new Set(
      existingPermissionsBeforeUpsert.map((perm) => perm.code)
    );
    const newlyIntroducedPermissionCodes = new Set(
      permissionCodes.filter((code) => !existingPermissionCodes.has(code))
    );

    await roleRepo.upsert(
      ROLES_MASTER_DATA.map((role) => ({
        code: role.code,
        displayName: role.displayName,
        description: role.description,
        isSystem: role.isSystem,
      })),
      ['code']
    );

    await permissionRepo.upsert(
      PERMISSIONS_MASTER_DATA.map((perm) => ({
        code: perm.code,
        displayName: perm.displayName,
        category: perm.category,
        description: perm.description,
      })),
      ['code']
    );

    const systemRoles = await roleRepo.find({
      where: { code: In(roleCodes) },
    });
    const allPermissions = await permissionRepo.find({
      where: { code: In(permissionCodes) },
    });

    const roleByCode = new Map(systemRoles.map((role) => [role.code, role]));
    const permissionByCode = new Map(
      allPermissions.map((perm) => [perm.code, perm])
    );

    const rolesToInspect = systemRoles.filter(
      (role) =>
        syncExistingSystemRoles ||
        newlyIntroducedPermissionCodes.size > 0 ||
        role.code === RoleCodeEnum.SUPER_ADMIN ||
        !existingRoleCodes.has(role.code)
    );

    const rolesToInspectIds = rolesToInspect.map((role) => role.id);
    const existingRolePermissions = rolesToInspectIds.length
      ? await rolePermissionRepo.find({
          where: { roleId: In(rolesToInspectIds) },
        })
      : [];

    const toInsert: Array<{ roleId: number; permissionId: number }> = [];
    const toDeleteIds: number[] = [];

    for (const [roleCode, desiredPermissionCodes] of Object.entries(
      ROLES_PERMISSIONS_MASTER_DATA
    )) {
      const role = roleByCode.get(roleCode);
      if (!role) {
        throw new Error(`System role "${roleCode}" was not found after upsert`);
      }

      const shouldFullSyncRole =
        syncExistingSystemRoles ||
        roleCode === RoleCodeEnum.SUPER_ADMIN ||
        !existingRoleCodes.has(roleCode);

      const existingForRole = existingRolePermissions.filter(
        (rp) => rp.roleId === role.id
      );
      const existingPermIds = new Set(
        existingForRole.map((rp) => rp.permissionId)
      );

      if (!shouldFullSyncRole) {
        // Preserve runtime permission edits on existing roles, but grant brand-new Sprint permissions
        for (const permCode of desiredPermissionCodes) {
          if (!newlyIntroducedPermissionCodes.has(permCode)) {
            continue;
          }
          const perm = permissionByCode.get(permCode);
          if (perm && !existingPermIds.has(perm.id)) {
            toInsert.push({ roleId: role.id, permissionId: perm.id });
          }
        }
        continue;
      }

      const desiredPermissionIds = new Set<number>();
      for (const permCode of desiredPermissionCodes) {
        const perm = permissionByCode.get(permCode);
        if (!perm) {
          throw new Error(
            `Permission "${permCode}" was not found after upsert`
          );
        }
        desiredPermissionIds.add(perm.id);
      }

      for (const permId of desiredPermissionIds) {
        if (!existingPermIds.has(permId)) {
          toInsert.push({ roleId: role.id, permissionId: permId });
        }
      }

      for (const rp of existingForRole) {
        if (!desiredPermissionIds.has(rp.permissionId)) {
          toDeleteIds.push(rp.id);
        }
      }
    }

    if (toDeleteIds.length > 0) {
      await rolePermissionRepo.delete({ id: In(toDeleteIds) });
    }

    if (toInsert.length > 0) {
      await rolePermissionRepo.insert(toInsert);
    }
  });
}

async function findSupabaseUserByEmail(
  supabaseAdmin: SupabaseClient,
  email: string
): Promise<{ id: string; email?: string } | null> {
  const perPage = 1000;
  let page = 1;

  while (true) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({
      page,
      perPage,
    });
    if (error) {
      throw new Error(`Failed to list Supabase users: ${error.message}`);
    }

    const users = data?.users ?? [];
    const matched = users.find(
      (user) => user.email?.trim().toLowerCase() === email
    );
    if (matched) {
      return matched;
    }

    if (users.length < perPage) {
      return null;
    }
    page += 1;
  }
}

/**
 * Idempotently provisions the bootstrap super_admin user in Supabase Auth,
 * public.profiles, and public.user_roles.
 * All Supabase Auth network calls run outside the PostgreSQL transaction.
 */
export async function seedSuperAdmin(
  dataSource: DataSource,
  supabaseAdmin: SupabaseClient,
  email: string,
  password: string
): Promise<void> {
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail || !password) {
    throw new Error('SUPER_ADMIN_EMAIL and SUPER_ADMIN_PASSWORD are required');
  }

  const existingProfile = await dataSource.getRepository(ProfileEntity).findOne({
    where: { email: normalizedEmail },
    withDeleted: true,
  });

  let userId: string;
  let createdAuthUser = false;

  if (existingProfile) {
    userId = existingProfile.id;
  } else {
    const { data, error } = await supabaseAdmin.auth.admin.createUser({
      email: normalizedEmail,
      password,
      email_confirm: true,
      user_metadata: { full_name: 'Quản trị hệ thống' },
    });

    if (!error && data?.user) {
      userId = data.user.id;
      createdAuthUser = true;
    } else {
      const existingAuthUser = await findSupabaseUserByEmail(
        supabaseAdmin,
        normalizedEmail
      );
      if (!existingAuthUser) {
        throw new Error(
          `Failed to create or locate Supabase super_admin user: ${error?.message ?? 'Unknown error'}`
        );
      }
      userId = existingAuthUser.id;
    }
  }

  try {
    await dataSource.transaction(async (manager) => {
      const profileRepo = manager.getRepository(ProfileEntity);
      const roleRepo = manager.getRepository(RoleEntity);
      const userRoleRepo = manager.getRepository(UserRoleEntity);

      if (!existingProfile) {
        await profileRepo.upsert(
          {
            id: userId,
            email: normalizedEmail,
            fullName: 'Quản trị hệ thống',
            accountStatus: AccountStatusEnum.ACTIVE,
            mustChangePassword: false,
            deletedAt: null,
          },
          ['id']
        );
      } else if (
        existingProfile.deletedAt != null ||
        (existingProfile.accountStatus !== undefined &&
          existingProfile.accountStatus !== AccountStatusEnum.ACTIVE)
      ) {
        await profileRepo.update(
          { id: userId },
          {
            deletedAt: null,
            accountStatus: AccountStatusEnum.ACTIVE,
          }
        );
      }

      const superAdminRole = await roleRepo.findOne({
        where: { code: RoleCodeEnum.SUPER_ADMIN },
      });
      if (!superAdminRole) {
        throw new Error(
          'System role "super_admin" not found. Run seedPermissions() first.'
        );
      }

      if (createdAuthUser) {
        await userRoleRepo.delete({
          userId,
          roleId: Not(superAdminRole.id),
        });
      }

      await userRoleRepo
        .createQueryBuilder()
        .insert()
        .into(UserRoleEntity)
        .values({ userId, roleId: superAdminRole.id })
        .orIgnore()
        .execute();
    });
  } catch (error) {
    if (createdAuthUser) {
      try {
        await supabaseAdmin.auth.admin.deleteUser(userId);
      } catch {
        // Preserve the original DB failure if compensation deleteUser fails.
      }
    }
    throw error;
  }
}
