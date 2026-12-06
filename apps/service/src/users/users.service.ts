import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  AccountStatusEnum,
  IPaginatedResponse,
  IRoleSummary,
  IUserProfile,
  PermissionCodeEnum,
} from '@ipos/shared';
import type { SupabaseClient } from '@supabase/supabase-js';
import { DataSource, In, Repository } from 'typeorm';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import {
  assertCanAssignRoles,
  assertCanManageUser,
} from '../common/role-hierarchy';
import { ProfileEntity, RoleEntity, UserRoleEntity } from '../database/entities';
import { IRequestUser } from '../decorators/current-user.decorator';
import { SUPABASE_ADMIN_CLIENT } from '../supabase/supabase.module';
import { AssignUserRolesDto } from './dto/assign-user-roles.dto';
import { CreateUserDto } from './dto/create-user.dto';
import { QueryUsersDto } from './dto/query-users.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { UpdateUserStatusDto } from './dto/update-user-status.dto';
import { UpdateUserDto } from './dto/update-user.dto';

const PERMANENT_BAN_DURATION = '876000h';
const UNBAN_DURATION = 'none';

/**
 * Manages staff user provisioning, profile updates, account status bans,
 * role assignments, and administrative password resets.
 */
@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    @Inject(SUPABASE_ADMIN_CLIENT)
    private readonly supabaseAdmin: SupabaseClient,
    @InjectRepository(ProfileEntity)
    private readonly profileRepo: Repository<ProfileEntity>,
    @InjectRepository(RoleEntity)
    private readonly roleRepo: Repository<RoleEntity>,
    private readonly dataSource: DataSource,
    private readonly auditLogsService: AuditLogsService
  ) {}

  async findAll(
    query: QueryUsersDto
  ): Promise<IPaginatedResponse<IUserProfile>> {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 20));
    const skip = (page - 1) * limit;

    const qb = this.profileRepo
      .createQueryBuilder('profile')
      .leftJoinAndSelect('profile.userRoles', 'userRole')
      .leftJoinAndSelect('userRole.role', 'role')
      .leftJoinAndSelect('role.rolePermissions', 'rolePermission')
      .leftJoinAndSelect('rolePermission.permission', 'permission');

    const search = query.search?.trim();
    if (search) {
      qb.andWhere(
        '(profile.fullName ILIKE :search OR profile.email ILIKE :search)',
        { search: `%${search}%` }
      );
    }

    if (query.accountStatus) {
      qb.andWhere('profile.accountStatus = :accountStatus', {
        accountStatus: query.accountStatus,
      });
    }

    if (query.roleId !== undefined) {
      qb.andWhere(
        'EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = profile.id AND ur.role_id = :roleId)',
        { roleId: query.roleId }
      );
    }

    qb.orderBy('profile.createdAt', 'DESC')
      .addOrderBy('profile.id', 'ASC')
      .skip(skip)
      .take(limit);

    const [entities, total] = await qb.getManyAndCount();

    return {
      items: entities.map((entity) => this.mapProfileToUser(entity)),
      total,
      page,
      limit,
      totalPages: total === 0 ? 0 : Math.ceil(total / limit),
    };
  }

  async findOne(userId: string): Promise<IUserProfile> {
    const profile = await this.loadProfileOrThrow(userId);
    return this.mapProfileToUser(profile);
  }

  async createUser(
    currentUser: IRequestUser,
    dto: CreateUserDto,
    ipAddress?: string | null
  ): Promise<IUserProfile> {
    const email = dto.email.trim().toLowerCase();
    const fullName = dto.fullName.trim();
    const phone = this.normalizeOptionalPhone(dto.phone);
    const mustChangePassword = dto.mustChangePassword ?? true;

    const existingProfile = await this.profileRepo.findOne({
      where: { email },
      withDeleted: true,
    });
    if (existingProfile) {
      throw new ConflictException('Email đã tồn tại trong hệ thống');
    }

    const { uniqueRoleIds, roles } = await this.resolveAndValidateRoles(
      dto.roleIds
    );
    assertCanAssignRoles(
      currentUser,
      roles.map((role) => role.code)
    );

    const { data, error } = await this.supabaseAdmin.auth.admin.createUser({
      email,
      password: dto.password,
      email_confirm: true,
      user_metadata: {
        full_name: fullName,
        phone,
      },
    });

    if (error || !data?.user?.id) {
      if (error?.message && /already|exists|registered/i.test(error.message)) {
        throw new ConflictException(
          'Email đã tồn tại trên hệ thống xác thực'
        );
      }
      this.logSupabaseError('createUser', email, error);
      throw new InternalServerErrorException(
        'Không thể tạo tài khoản người dùng, vui lòng thử lại sau'
      );
    }

    const authUserId = data.user.id;

    try {
      await this.dataSource.transaction(async (manager) => {
        const txProfileRepo = manager.getRepository(ProfileEntity);
        const txUserRoleRepo = manager.getRepository(UserRoleEntity);

        await txProfileRepo.upsert(
          {
            id: authUserId,
            email,
            fullName,
            phone,
            accountStatus: AccountStatusEnum.ACTIVE,
            mustChangePassword,
            tokenVersion: 1,
            deletedAt: null,
          },
          ['id']
        );

        // Remove any default role inserted by the auth.users database trigger.
        await txUserRoleRepo.delete({ userId: authUserId });
        await txUserRoleRepo.insert(
          uniqueRoleIds.map((roleId) => ({ userId: authUserId, roleId }))
        );

        await this.auditLogsService.record({
          actorUserId: currentUser.userId,
          action: 'USER_CREATE',
          summary: `Tạo tài khoản nhân viên ${fullName} (${email})`,
          entityType: 'profile',
          entityId: authUserId,
          beforeJson: null,
          afterJson: {
            id: authUserId,
            email,
            fullName,
            phone,
            accountStatus: AccountStatusEnum.ACTIVE,
            mustChangePassword,
            roles: this.toAuditRoleSnapshots(roles),
          },
          ipAddress: ipAddress ?? null,
          manager,
        });
      });
    } catch (dbError) {
      await this.compensateSupabaseDelete(authUserId);
      throw dbError;
    }

    return this.findOne(authUserId);
  }

  async updateUser(
    currentUser: IRequestUser,
    targetUserId: string,
    dto: UpdateUserDto,
    ipAddress?: string | null
  ): Promise<IUserProfile> {
    if (dto.fullName === null) {
      throw new BadRequestException('Họ tên không hợp lệ');
    }

    const targetProfile = await this.loadProfileOrThrow(targetUserId);
    assertCanManageUser(currentUser, this.extractTargetRoles(targetProfile));

    const nextFullName =
      dto.fullName !== undefined
        ? dto.fullName.trim()
        : targetProfile.fullName;
    const nextPhone =
      dto.phone !== undefined
        ? this.normalizeOptionalPhone(dto.phone)
        : targetProfile.phone;

    await this.dataSource.transaction(async (manager) => {
      const txProfileRepo = manager.getRepository(ProfileEntity);
      await txProfileRepo.update(
        { id: targetUserId },
        {
          fullName: nextFullName,
          phone: nextPhone,
        }
      );

      await this.auditLogsService.record({
        actorUserId: currentUser.userId,
        action: 'USER_UPDATE',
        summary: `Cập nhật thông tin nhân viên ${nextFullName}`,
        entityType: 'profile',
        entityId: targetUserId,
        beforeJson: {
          fullName: targetProfile.fullName,
          phone: targetProfile.phone,
        },
        afterJson: {
          fullName: nextFullName,
          phone: nextPhone,
        },
        ipAddress: ipAddress ?? null,
        manager,
      });
    });

    return this.findOne(targetUserId);
  }

  async updateStatus(
    currentUser: IRequestUser,
    targetUserId: string,
    dto: UpdateUserStatusDto,
    ipAddress?: string | null
  ): Promise<IUserProfile> {
    if (targetUserId === currentUser.userId) {
      throw new ForbiddenException(
        'Không thể tự thay đổi trạng thái tài khoản của chính mình'
      );
    }

    const targetProfile = await this.loadProfileOrThrow(targetUserId);
    assertCanManageUser(currentUser, this.extractTargetRoles(targetProfile));

    const previousStatus = targetProfile.accountStatus;
    const previousTokenVersion = targetProfile.tokenVersion;
    const nextTokenVersion =
      dto.accountStatus === AccountStatusEnum.INACTIVE
        ? previousTokenVersion + 1
        : previousTokenVersion;

    const { error: banError } =
      await this.supabaseAdmin.auth.admin.updateUserById(targetUserId, {
        ban_duration: this.banDurationForStatus(dto.accountStatus),
      });

    if (banError) {
      this.logSupabaseError('updateStatus', `user ${targetUserId}`, banError);
      throw new InternalServerErrorException(
        'Không thể cập nhật trạng thái tài khoản, vui lòng thử lại sau'
      );
    }

    try {
      await this.dataSource.transaction(async (manager) => {
        const txProfileRepo = manager.getRepository(ProfileEntity);
        await txProfileRepo.update(
          { id: targetUserId },
          {
            accountStatus: dto.accountStatus,
            tokenVersion: nextTokenVersion,
          }
        );

        const summary =
          dto.accountStatus === AccountStatusEnum.INACTIVE
            ? `Vô hiệu hóa tài khoản nhân viên ${targetProfile.fullName}`
            : `Kích hoạt lại tài khoản nhân viên ${targetProfile.fullName}`;

        await this.auditLogsService.record({
          actorUserId: currentUser.userId,
          action: 'USER_STATUS_CHANGE',
          summary,
          entityType: 'profile',
          entityId: targetUserId,
          beforeJson: {
            accountStatus: previousStatus,
            tokenVersion: previousTokenVersion,
          },
          afterJson: {
            accountStatus: dto.accountStatus,
            tokenVersion: nextTokenVersion,
          },
          ipAddress: ipAddress ?? null,
          manager,
        });
      });
    } catch (dbError) {
      await this.compensateSupabaseBan(targetUserId, previousStatus);
      throw dbError;
    }

    return this.findOne(targetUserId);
  }

  async assignRoles(
    currentUser: IRequestUser,
    targetUserId: string,
    dto: AssignUserRolesDto,
    ipAddress?: string | null
  ): Promise<IUserProfile> {
    if (targetUserId === currentUser.userId) {
      throw new ForbiddenException(
        'Không thể tự thay đổi vai trò của chính mình'
      );
    }

    const targetProfile = await this.loadProfileOrThrow(targetUserId);
    const existingRoles = this.extractTargetRoles(targetProfile);
    assertCanManageUser(currentUser, existingRoles);

    const { uniqueRoleIds, roles: newRoles } =
      await this.resolveAndValidateRoles(dto.roleIds);
    assertCanAssignRoles(
      currentUser,
      newRoles.map((role) => role.code)
    );

    await this.dataSource.transaction(async (manager) => {
      const txUserRoleRepo = manager.getRepository(UserRoleEntity);
      await txUserRoleRepo.delete({ userId: targetUserId });
      await txUserRoleRepo.insert(
        uniqueRoleIds.map((roleId) => ({ userId: targetUserId, roleId }))
      );

      await this.auditLogsService.record({
        actorUserId: currentUser.userId,
        action: 'USER_ROLE_ASSIGN',
        summary: `Cập nhật vai trò cho nhân viên ${targetProfile.fullName}`,
        entityType: 'profile',
        entityId: targetUserId,
        beforeJson: {
          roles: this.toAuditRoleSnapshots(existingRoles),
        },
        afterJson: {
          roles: this.toAuditRoleSnapshots(newRoles),
        },
        ipAddress: ipAddress ?? null,
        manager,
      });
    });

    return this.findOne(targetUserId);
  }

  async resetPassword(
    currentUser: IRequestUser,
    targetUserId: string,
    dto: ResetPasswordDto,
    ipAddress?: string | null
  ): Promise<{ message: string }> {
    const targetProfile = await this.loadProfileOrThrow(targetUserId);
    assertCanManageUser(currentUser, this.extractTargetRoles(targetProfile));

    const { error: updateError } =
      await this.supabaseAdmin.auth.admin.updateUserById(targetUserId, {
        password: dto.newPassword,
      });

    if (updateError) {
      this.logSupabaseError('resetPassword', `user ${targetUserId}`, updateError);
      throw new InternalServerErrorException(
        'Không thể đặt lại mật khẩu, vui lòng thử lại sau'
      );
    }

    const previousTokenVersion = targetProfile.tokenVersion;
    const previousMustChangePassword = targetProfile.mustChangePassword;
    const nextTokenVersion = previousTokenVersion + 1;

    try {
      await this.dataSource.transaction(async (manager) => {
        const txProfileRepo = manager.getRepository(ProfileEntity);
        await txProfileRepo.update(
          { id: targetUserId },
          {
            tokenVersion: nextTokenVersion,
            mustChangePassword: true,
          }
        );

        await this.auditLogsService.record({
          actorUserId: currentUser.userId,
          action: 'USER_RESET_PASSWORD',
          summary: `Đặt lại mật khẩu cho nhân viên ${targetProfile.fullName}`,
          entityType: 'profile',
          entityId: targetUserId,
          beforeJson: {
            tokenVersion: previousTokenVersion,
            mustChangePassword: previousMustChangePassword,
          },
          afterJson: {
            tokenVersion: nextTokenVersion,
            mustChangePassword: true,
          },
          ipAddress: ipAddress ?? null,
          manager,
        });
      });
    } catch (dbError) {
      const message =
        dbError instanceof Error ? dbError.message : String(dbError);
      this.logger.error(
        `Failed to sync profile/audit log after resetting password for user ${targetUserId}: ${message}`
      );
      throw dbError;
    }

    return { message: 'Đặt lại mật khẩu thành công' };
  }

  private async loadProfileOrThrow(userId: string): Promise<ProfileEntity> {
    const profile = await this.profileRepo.findOne({
      where: { id: userId },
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

    if (!profile) {
      throw new NotFoundException('Không tìm thấy nhân viên');
    }

    return profile;
  }

  private async resolveAndValidateRoles(
    roleIds: number[]
  ): Promise<{ uniqueRoleIds: number[]; roles: RoleEntity[] }> {
    const uniqueRoleIds = Array.from(new Set(roleIds));
    if (uniqueRoleIds.length === 0) {
      throw new BadRequestException('Phải chọn ít nhất một vai trò');
    }

    const roles = await this.roleRepo.find({
      where: { id: In(uniqueRoleIds) },
    });

    if (roles.length !== uniqueRoleIds.length) {
      throw new BadRequestException('Một hoặc nhiều vai trò không tồn tại');
    }

    return { uniqueRoleIds, roles };
  }

  private extractTargetRoles(profile: ProfileEntity): RoleEntity[] {
    const roleMap = new Map<number, RoleEntity>();
    for (const userRole of profile.userRoles ?? []) {
      if (userRole.role && !roleMap.has(userRole.role.id)) {
        roleMap.set(userRole.role.id, userRole.role);
      }
    }
    return Array.from(roleMap.values());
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

  private normalizeOptionalPhone(phone?: string | null): string | null {
    if (phone === null || phone === undefined) {
      return null;
    }
    const trimmed = phone.trim();
    return trimmed === '' ? null : trimmed;
  }

  private toAuditRoleSnapshots(
    roles: ReadonlyArray<RoleEntity>
  ): Array<{ id: number; code: string; displayName: string }> {
    return roles.map((role) => ({
      id: role.id,
      code: role.code,
      displayName: role.displayName,
    }));
  }

  private banDurationForStatus(status: AccountStatusEnum): string {
    return status === AccountStatusEnum.INACTIVE
      ? PERMANENT_BAN_DURATION
      : UNBAN_DURATION;
  }

  private logSupabaseError(
    operation: string,
    target: string,
    error?: { message?: string; status?: number } | null
  ): void {
    const statusPart =
      error?.status !== undefined ? ` (status=${error.status})` : '';
    const messagePart = error?.message ?? 'Missing user payload from Supabase';
    this.logger.error(
      `Supabase ${operation} failed for ${target}${statusPart}: ${messagePart}`
    );
  }

  private async compensateSupabaseDelete(userId: string): Promise<void> {
    try {
      const { error } = await this.supabaseAdmin.auth.admin.deleteUser(userId);
      if (error) {
        this.logger.error(
          `Failed to roll back Supabase user ${userId} after DB failure: ${error.message}`
        );
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.error(
        `Exception rolling back Supabase user ${userId} after DB failure: ${message}`
      );
    }
  }

  private async compensateSupabaseBan(
    userId: string,
    previousStatus: AccountStatusEnum
  ): Promise<void> {
    try {
      const { error } = await this.supabaseAdmin.auth.admin.updateUserById(
        userId,
        {
          ban_duration: this.banDurationForStatus(previousStatus),
        }
      );
      if (error) {
        this.logger.error(
          `Failed to roll back Supabase ban status for user ${userId} after DB failure: ${error.message}`
        );
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.error(
        `Exception rolling back Supabase ban status for user ${userId} after DB failure: ${message}`
      );
    }
  }
}
