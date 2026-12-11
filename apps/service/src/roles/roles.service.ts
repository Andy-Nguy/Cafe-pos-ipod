import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IRoleDetail, PermissionCodeEnum } from '@ipos/shared';
import { DataSource, In, Repository } from 'typeorm';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import {
  assertCanAssignRoles,
  assertCanManageUser,
} from '../common/role-hierarchy';
import {
  PermissionEntity,
  ProfileEntity,
  RoleEntity,
  RolePermissionEntity,
  UserRoleEntity,
} from '../database/entities';
import { IRequestUser } from '../decorators/current-user.decorator';
import { AssignRoleMembersDto } from './dto/assign-role-members.dto';
import { AssignRolePermissionsDto } from './dto/assign-role-permissions.dto';
import { CreateRoleDto } from './dto/create-role.dto';
import { UpdateRoleDto } from './dto/update-role.dto';
import { slugifyVietnameseRoleCode } from './utils/slugify-vi';

/**
 * Manages RBAC roles, permission assignments, and role member rosters.
 */
@Injectable()
export class RolesService {
  constructor(
    @InjectRepository(RoleEntity)
    private readonly roleRepo: Repository<RoleEntity>,
    @InjectRepository(PermissionEntity)
    private readonly permissionRepo: Repository<PermissionEntity>,
    @InjectRepository(UserRoleEntity)
    private readonly userRoleRepo: Repository<UserRoleEntity>,
    @InjectRepository(ProfileEntity)
    private readonly profileRepo: Repository<ProfileEntity>,
    private readonly dataSource: DataSource,
    private readonly auditLogsService: AuditLogsService
  ) {}

  async findAll(): Promise<IRoleDetail[]> {
    const roles = await this.roleRepo.find({
      relations: { rolePermissions: { permission: true } },
      order: { isSystem: 'DESC', id: 'ASC' },
    });

    const memberCountRows = await this.userRoleRepo
      .createQueryBuilder('userRole')
      .select('userRole.roleId', 'roleId')
      .addSelect('COUNT(DISTINCT userRole.userId)', 'count')
      .innerJoin('userRole.user', 'profile', 'profile.deletedAt IS NULL')
      .groupBy('userRole.roleId')
      .getRawMany<{ roleId: string | number; count: string | number }>();

    const memberCountMap = new Map<number, number>();
    for (const row of memberCountRows) {
      memberCountMap.set(Number(row.roleId), Number(row.count));
    }

    return roles.map((role) =>
      this.mapRoleToDetail(role, memberCountMap.get(role.id) ?? 0)
    );
  }

  async createRole(
    currentUser: IRequestUser,
    dto: CreateRoleDto,
    ipAddress?: string | null
  ): Promise<IRoleDetail> {
    const displayName = dto.displayName.trim();
    const code = slugifyVietnameseRoleCode(displayName);
    const description = this.normalizeOptionalDescription(dto.description);

    const permissions = await this.resolveAndValidatePermissions(
      dto.permissionCodes ?? []
    );

    let createdRoleId = 0;

    await this.dataSource.transaction(async (manager) => {
      const txRoleRepo = manager.getRepository(RoleEntity);
      const txRolePermRepo = manager.getRepository(RolePermissionEntity);

      const existing = await txRoleRepo.findOne({ where: { code } });
      if (existing) {
        throw new ConflictException('Vai trò với mã này đã tồn tại');
      }

      let createdRole: RoleEntity;
      try {
        createdRole = await txRoleRepo.save(
          txRoleRepo.create({
            code,
            displayName,
            description,
            isSystem: false,
          })
        );
      } catch (error) {
        if (this.isUniqueConstraintViolation(error)) {
          throw new ConflictException('Vai trò với mã này đã tồn tại');
        }
        throw error;
      }
      createdRoleId = createdRole.id;

      if (permissions.length > 0) {
        await txRolePermRepo.insert(
          permissions.map((permission) => ({
            roleId: createdRoleId,
            permissionId: permission.id,
          }))
        );
      }

      await this.auditLogsService.record({
        actorUserId: currentUser.userId,
        action: 'ROLE_CREATE',
        summary: `Tạo vai trò ${displayName} (${code})`,
        entityType: 'role',
        entityId: String(createdRoleId),
        beforeJson: null,
        afterJson: {
          id: createdRoleId,
          code,
          displayName,
          description,
          isSystem: false,
          permissionCodes: permissions.map((permission) => permission.code),
        },
        ipAddress: ipAddress ?? null,
        manager,
      });
    });

    return this.findOneDetail(createdRoleId);
  }

  async updateRole(
    currentUser: IRequestUser,
    roleId: number,
    dto: UpdateRoleDto,
    ipAddress?: string | null
  ): Promise<IRoleDetail> {
    const role = await this.loadRoleOrThrow(roleId);
    assertCanAssignRoles(currentUser, [role.code]);

    if (dto.displayName === null) {
      throw new BadRequestException('Tên vai trò không hợp lệ');
    }

    const nextDisplayName =
      dto.displayName !== undefined ? dto.displayName.trim() : role.displayName;
    if (!nextDisplayName) {
      throw new BadRequestException('Tên vai trò không được để trống');
    }

    const nextDescription =
      dto.description !== undefined
        ? this.normalizeOptionalDescription(dto.description)
        : role.description;

    await this.dataSource.transaction(async (manager) => {
      const txRoleRepo = manager.getRepository(RoleEntity);
      await txRoleRepo.update(
        { id: roleId },
        {
          displayName: nextDisplayName,
          description: nextDescription,
        }
      );

      await this.auditLogsService.record({
        actorUserId: currentUser.userId,
        action: 'ROLE_UPDATE',
        summary: `Cập nhật vai trò ${nextDisplayName} (${role.code})`,
        entityType: 'role',
        entityId: String(roleId),
        beforeJson: {
          displayName: role.displayName,
          description: role.description,
        },
        afterJson: {
          displayName: nextDisplayName,
          description: nextDescription,
        },
        ipAddress: ipAddress ?? null,
        manager,
      });
    });

    return this.findOneDetail(roleId);
  }

  async deleteRole(
    currentUser: IRequestUser,
    roleId: number,
    ipAddress?: string | null
  ): Promise<{ message: string }> {
    const role = await this.loadRoleOrThrow(roleId);

    if (role.isSystem) {
      throw new ForbiddenException(
        'Không thể xóa vai trò mặc định của hệ thống'
      );
    }

    await this.dataSource.transaction(async (manager) => {
      const txRoleRepo = manager.getRepository(RoleEntity);
      const txUserRoleRepo = manager.getRepository(UserRoleEntity);

      const memberCount = await txUserRoleRepo
        .createQueryBuilder('userRole')
        .innerJoin('userRole.user', 'profile', 'profile.deletedAt IS NULL')
        .where('userRole.roleId = :roleId', { roleId })
        .getCount();

      if (memberCount > 0) {
        throw new ConflictException(
          'Không thể xóa vai trò đang có nhân viên sử dụng'
        );
      }

      await txRoleRepo.delete({ id: roleId });

      await this.auditLogsService.record({
        actorUserId: currentUser.userId,
        action: 'ROLE_DELETE',
        summary: `Xóa vai trò ${role.displayName} (${role.code})`,
        entityType: 'role',
        entityId: String(roleId),
        beforeJson: {
          id: role.id,
          code: role.code,
          displayName: role.displayName,
          description: role.description,
          isSystem: role.isSystem,
        },
        afterJson: null,
        ipAddress: ipAddress ?? null,
        manager,
      });
    });

    return { message: 'Xóa vai trò thành công' };
  }

  async assignPermissions(
    currentUser: IRequestUser,
    roleId: number,
    dto: AssignRolePermissionsDto,
    ipAddress?: string | null
  ): Promise<IRoleDetail> {
    const role = await this.loadRoleOrThrow(roleId, true);
    assertCanAssignRoles(currentUser, [role.code]);

    const permissions = await this.resolveAndValidatePermissions(
      dto.permissionCodes
    );
    const beforePermissionCodes = this.extractPermissionCodes(role);
    const afterPermissionCodes = permissions.map(
      (permission) => permission.code
    );

    await this.dataSource.transaction(async (manager) => {
      const txRolePermRepo = manager.getRepository(RolePermissionEntity);
      await txRolePermRepo.delete({ roleId });

      if (permissions.length > 0) {
        await txRolePermRepo.insert(
          permissions.map((permission) => ({
            roleId,
            permissionId: permission.id,
          }))
        );
      }

      await this.auditLogsService.record({
        actorUserId: currentUser.userId,
        action: 'ROLE_PERMISSION_UPDATE',
        summary: `Cập nhật quyền cho vai trò ${role.displayName} (${role.code})`,
        entityType: 'role',
        entityId: String(roleId),
        beforeJson: { permissionCodes: beforePermissionCodes },
        afterJson: { permissionCodes: afterPermissionCodes },
        ipAddress: ipAddress ?? null,
        manager,
      });
    });

    return this.findOneDetail(roleId);
  }

  async assignMembers(
    currentUser: IRequestUser,
    roleId: number,
    dto: AssignRoleMembersDto,
    ipAddress?: string | null
  ): Promise<IRoleDetail> {
    const role = await this.loadRoleOrThrow(roleId);
    assertCanAssignRoles(currentUser, [role.code]);

    const uniqueUserIds = Array.from(new Set(dto.userIds));
    const targetProfiles =
      uniqueUserIds.length > 0
        ? await this.profileRepo.find({
            where: { id: In(uniqueUserIds) },
            relations: { userRoles: { role: true } },
          })
        : [];

    if (targetProfiles.length !== uniqueUserIds.length) {
      throw new BadRequestException('Một hoặc nhiều nhân viên không tồn tại');
    }

    const existingUserRoles = await this.userRoleRepo
      .createQueryBuilder('userRole')
      .innerJoin('userRole.user', 'profile', 'profile.deletedAt IS NULL')
      .where('userRole.roleId = :roleId', { roleId })
      .getMany();
    const existingUserIds = Array.from(
      new Set(existingUserRoles.map((ur) => ur.userId))
    );

    const existingSet = new Set(existingUserIds);
    const nextSet = new Set(uniqueUserIds);
    const addedUserIds = uniqueUserIds.filter((id) => !existingSet.has(id));
    const removedUserIds = existingUserIds.filter((id) => !nextSet.has(id));

    if (
      addedUserIds.includes(currentUser.userId) ||
      removedUserIds.includes(currentUser.userId)
    ) {
      throw new ForbiddenException(
        'Không thể tự thêm hoặc gỡ chính mình khỏi vai trò'
      );
    }

    const addedSet = new Set(addedUserIds);
    const addedProfiles = targetProfiles.filter((profile) =>
      addedSet.has(profile.id)
    );
    const removedProfiles =
      removedUserIds.length > 0
        ? await this.profileRepo.find({
            where: { id: In(removedUserIds) },
            relations: { userRoles: { role: true } },
          })
        : [];

    for (const affectedProfile of [...addedProfiles, ...removedProfiles]) {
      assertCanManageUser(
        currentUser,
        this.extractUserRoles(affectedProfile)
      );
    }

    await this.dataSource.transaction(async (manager) => {
      const txUserRoleRepo = manager.getRepository(UserRoleEntity);

      if (removedUserIds.length > 0) {
        const otherRoleRows = await txUserRoleRepo
          .createQueryBuilder('userRole')
          .select('userRole.userId', 'userId')
          .where('userRole.userId IN (:...removedUserIds)', { removedUserIds })
          .andWhere('userRole.roleId != :roleId', { roleId })
          .getRawMany<{ userId: string }>();

        const usersWithOtherRoles = new Set(
          otherRoleRows.map((row) => row.userId)
        );
        for (const removedUserId of removedUserIds) {
          if (!usersWithOtherRoles.has(removedUserId)) {
            throw new ConflictException(
              'Không thể gỡ vai trò duy nhất của nhân viên'
            );
          }
        }

        await txUserRoleRepo.delete({
          roleId,
          userId: In(removedUserIds),
        });
      }

      if (addedUserIds.length > 0) {
        await txUserRoleRepo.insert(
          addedUserIds.map((userId) => ({ userId, roleId }))
        );
      }

      await this.auditLogsService.record({
        actorUserId: currentUser.userId,
        action: 'ROLE_MEMBER_ASSIGN',
        summary: `Cập nhật thành viên cho vai trò ${role.displayName} (${role.code})`,
        entityType: 'role',
        entityId: String(roleId),
        beforeJson: { userIds: existingUserIds },
        afterJson: { userIds: uniqueUserIds },
        ipAddress: ipAddress ?? null,
        manager,
      });
    });

    return this.findOneDetail(roleId);
  }

  private async findOneDetail(roleId: number): Promise<IRoleDetail> {
    const role = await this.loadRoleOrThrow(roleId, true);
    const memberCount = await this.userRoleRepo
      .createQueryBuilder('userRole')
      .innerJoin('userRole.user', 'profile', 'profile.deletedAt IS NULL')
      .where('userRole.roleId = :roleId', { roleId })
      .getCount();

    return this.mapRoleToDetail(role, memberCount);
  }

  private async loadRoleOrThrow(
    roleId: number,
    withPermissions = false
  ): Promise<RoleEntity> {
    const role = await this.roleRepo.findOne({
      where: { id: roleId },
      ...(withPermissions
        ? { relations: { rolePermissions: { permission: true } } }
        : {}),
    });

    if (!role) {
      throw new NotFoundException('Không tìm thấy vai trò');
    }

    return role;
  }

  private async resolveAndValidatePermissions(
    permissionCodes: string[]
  ): Promise<PermissionEntity[]> {
    const uniqueCodes = Array.from(new Set(permissionCodes));
    if (uniqueCodes.length === 0) {
      return [];
    }

    const permissions = await this.permissionRepo.find({
      where: { code: In(uniqueCodes) },
    });

    if (permissions.length !== uniqueCodes.length) {
      throw new BadRequestException('Một hoặc nhiều mã quyền không tồn tại');
    }

    const byCode = new Map(
      permissions.map((permission) => [permission.code, permission])
    );
    return uniqueCodes.map((code) => byCode.get(code)!);
  }

  private extractPermissionCodes(role: RoleEntity): PermissionCodeEnum[] {
    const permissionSet = new Set<PermissionCodeEnum>();
    for (const rolePermission of role.rolePermissions ?? []) {
      const code = rolePermission.permission?.code;
      if (code) {
        permissionSet.add(code as PermissionCodeEnum);
      }
    }
    return Array.from(permissionSet);
  }

  private extractUserRoles(profile: ProfileEntity): RoleEntity[] {
    const roleMap = new Map<number, RoleEntity>();
    for (const userRole of profile.userRoles ?? []) {
      if (userRole.role && !roleMap.has(userRole.role.id)) {
        roleMap.set(userRole.role.id, userRole.role);
      }
    }
    return Array.from(roleMap.values());
  }

  private mapRoleToDetail(
    role: RoleEntity,
    memberCount: number
  ): IRoleDetail {
    return {
      id: role.id,
      code: role.code,
      displayName: role.displayName,
      description: role.description ?? null,
      isSystem: role.isSystem,
      permissions: this.extractPermissionCodes(role),
      memberCount,
      createdAt:
        role.createdAt instanceof Date
          ? role.createdAt.toISOString()
          : role.createdAt
            ? String(role.createdAt)
            : undefined,
      updatedAt:
        role.updatedAt instanceof Date
          ? role.updatedAt.toISOString()
          : role.updatedAt
            ? String(role.updatedAt)
            : undefined,
    };
  }

  private isUniqueConstraintViolation(error: unknown): boolean {
    if (!error || typeof error !== 'object') {
      return false;
    }
    const record = error as {
      code?: unknown;
      driverError?: { code?: unknown };
    };
    return record.code === '23505' || record.driverError?.code === '23505';
  }

  private normalizeOptionalDescription(
    description?: string | null
  ): string | null {
    if (description === null || description === undefined) {
      return null;
    }
    const trimmed = description.trim();
    return trimmed === '' ? null : trimmed;
  }
}
