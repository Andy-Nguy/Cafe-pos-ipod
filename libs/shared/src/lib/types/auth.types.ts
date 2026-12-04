import {
  AccountStatusEnum,
  PermissionCodeEnum,
  RoleCodeEnum,
  TokenTypeEnum,
} from '../enums/auth.enum';

export interface IJwtPayload {
  sub: string;
  email: string;
  tokenType: TokenTypeEnum.ACCESS;
  tokenVersion: number;
}

export interface IJwtRefreshPayload {
  sub: string;
  email: string;
  tokenType: TokenTypeEnum.REFRESH;
  tokenVersion: number;
}

export interface IRoleSummary {
  id: number;
  code: RoleCodeEnum | string;
  displayName: string;
  isSystem: boolean;
}

export interface IUserProfile {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  accountStatus: AccountStatusEnum;
  mustChangePassword: boolean;
  roles: IRoleSummary[];
  permissions: PermissionCodeEnum[];
}

export interface IPermissionInfo {
  id: number;
  code: PermissionCodeEnum | string;
  displayName: string;
  category: string;
  description: string | null;
}

export interface IRoleDetail extends IRoleSummary {
  description: string | null;
  permissions: PermissionCodeEnum[];
  memberCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface ICreateUserDto {
  email: string;
  fullName: string;
  phone?: string | null;
  password: string;
  roleIds: number[];
  mustChangePassword?: boolean;
}

export interface IUpdateUserDto {
  fullName?: string;
  phone?: string | null;
}

export interface ICreateRoleDto {
  displayName: string;
  description?: string | null;
  permissionCodes?: PermissionCodeEnum[];
}

export interface IUpdateRoleDto {
  displayName?: string;
  description?: string | null;
}

export interface IAuditLogActor {
  id: string;
  email: string;
  fullName: string;
}

export interface IAuditLogItem {
  id: number;
  actorUserId: string | null;
  actor?: IAuditLogActor | null;
  action: string;
  summary: string;
  entityType: string;
  entityId: string;
  beforeJson: Record<string, unknown> | null;
  afterJson: Record<string, unknown> | null;
  ipAddress: string | null;
  createdAt: string;
}

export interface IPaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}
