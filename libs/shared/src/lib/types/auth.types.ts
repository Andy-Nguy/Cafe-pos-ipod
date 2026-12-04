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
