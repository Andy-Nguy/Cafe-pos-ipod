export enum TokenTypeEnum {
  ACCESS = 'access',
  REFRESH = 'refresh',
}

export enum AccountStatusEnum {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
}

export enum RoleCodeEnum {
  SUPER_ADMIN = 'super_admin',
  OWNER = 'owner',
  MANAGER = 'manager',
  CASHIER = 'cashier',
  BARISTA = 'barista',
}

export enum PermissionCodeEnum {
  // Quản lý nhân viên
  VIEW_USER_LIST = 'VIEW_USER_LIST',
  CREATE_USER = 'CREATE_USER',
  UPDATE_USER = 'UPDATE_USER',
  DISABLE_USER = 'DISABLE_USER',
  RESET_USER_PASSWORD = 'RESET_USER_PASSWORD',
  ASSIGN_USER_ROLE = 'ASSIGN_USER_ROLE',

  // Vai trò & Phân quyền
  VIEW_ROLE_LIST = 'VIEW_ROLE_LIST',
  CREATE_ROLE = 'CREATE_ROLE',
  UPDATE_ROLE = 'UPDATE_ROLE',
  DELETE_ROLE = 'DELETE_ROLE',
  ASSIGN_ROLE_PERMISSIONS = 'ASSIGN_ROLE_PERMISSIONS',

  // Nhật ký hệ thống
  VIEW_AUDIT_LOG = 'VIEW_AUDIT_LOG',

  // Vận hành POS (UC-05..UC-08)
  OPEN_CLOSE_SHIFT = 'OPEN_CLOSE_SHIFT',
  VIEW_POS_MENU = 'VIEW_POS_MENU',
  CREATE_ORDER = 'CREATE_ORDER',
  PROCESS_PAYMENT = 'PROCESS_PAYMENT',
}
