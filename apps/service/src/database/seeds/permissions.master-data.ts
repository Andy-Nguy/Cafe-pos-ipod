import { PermissionCodeEnum, RoleCodeEnum } from '@ipos/shared';

export interface IRoleSeedItem {
  code: RoleCodeEnum;
  displayName: string;
  description: string;
  isSystem: boolean;
}

export interface IPermissionSeedItem {
  code: PermissionCodeEnum;
  displayName: string;
  category: string;
  description: string;
}

export const ROLES_MASTER_DATA: IRoleSeedItem[] = [
  {
    code: RoleCodeEnum.SUPER_ADMIN,
    displayName: 'Quản trị hệ thống',
    description: 'Toàn quyền kỹ thuật, quản lý nhân sự và phân quyền hệ thống',
    isSystem: true,
  },
  {
    code: RoleCodeEnum.OWNER,
    displayName: 'Chủ cửa hàng',
    description: 'Toàn quyền vận hành quán, nhân sự, tài chính và phân quyền',
    isSystem: true,
  },
  {
    code: RoleCodeEnum.MANAGER,
    displayName: 'Quản lý cửa hàng',
    description: 'Quản lý nhân viên và vận hành cửa hàng hàng ngày',
    isSystem: true,
  },
  {
    code: RoleCodeEnum.CASHIER,
    displayName: 'Thu ngân',
    description: 'Tạo đơn hàng và thu tiền tại quầy POS',
    isSystem: true,
  },
  {
    code: RoleCodeEnum.BARISTA,
    displayName: 'Pha chế',
    description: 'Xem và xử lý thông tin pha chế tại quầy bar',
    isSystem: true,
  },
];

export const PERMISSIONS_MASTER_DATA: IPermissionSeedItem[] = [
  // Quản lý nhân viên
  {
    code: PermissionCodeEnum.VIEW_USER_LIST,
    displayName: 'Xem danh sách nhân viên',
    category: 'Quản lý nhân viên',
    description: 'Xem danh sách và thông tin chi tiết tài khoản nhân viên',
  },
  {
    code: PermissionCodeEnum.CREATE_USER,
    displayName: 'Tạo tài khoản nhân viên',
    category: 'Quản lý nhân viên',
    description: 'Tạo mới tài khoản đăng nhập cho nhân viên',
  },
  {
    code: PermissionCodeEnum.UPDATE_USER,
    displayName: 'Cập nhật thông tin nhân viên',
    category: 'Quản lý nhân viên',
    description: 'Chỉnh sửa họ tên và số điện thoại nhân viên',
  },
  {
    code: PermissionCodeEnum.DISABLE_USER,
    displayName: 'Khóa / mở khóa tài khoản nhân viên',
    category: 'Quản lý nhân viên',
    description: 'Vô hiệu hóa hoặc kích hoạt lại tài khoản nhân viên',
  },
  {
    code: PermissionCodeEnum.RESET_USER_PASSWORD,
    displayName: 'Đặt lại mật khẩu nhân viên',
    category: 'Quản lý nhân viên',
    description: 'Cấp lại mật khẩu mới và buộc nhân viên đổi khi đăng nhập',
  },
  {
    code: PermissionCodeEnum.ASSIGN_USER_ROLE,
    displayName: 'Gán vai trò cho nhân viên',
    category: 'Quản lý nhân viên',
    description: 'Thay đổi danh sách vai trò được gán cho nhân viên',
  },

  // Vai trò & Phân quyền
  {
    code: PermissionCodeEnum.VIEW_ROLE_LIST,
    displayName: 'Xem danh sách vai trò và phân quyền',
    category: 'Vai trò & Phân quyền',
    description: 'Xem danh sách vai trò hệ thống, vai trò tùy chỉnh và quyền hạn',
  },
  {
    code: PermissionCodeEnum.CREATE_CUSTOM_ROLE,
    displayName: 'Tạo vai trò tùy chỉnh',
    category: 'Vai trò & Phân quyền',
    description: 'Tạo mới nhóm vai trò tùy chỉnh cho cửa hàng',
  },
  {
    code: PermissionCodeEnum.UPDATE_CUSTOM_ROLE,
    displayName: 'Cập nhật vai trò tùy chỉnh',
    category: 'Vai trò & Phân quyền',
    description: 'Chỉnh sửa tên hiển thị và mô tả vai trò tùy chỉnh',
  },
  {
    code: PermissionCodeEnum.DELETE_CUSTOM_ROLE,
    displayName: 'Xóa vai trò tùy chỉnh',
    category: 'Vai trò & Phân quyền',
    description: 'Xóa vai trò tùy chỉnh khi không còn nhân viên nào sử dụng',
  },
  {
    code: PermissionCodeEnum.ASSIGN_CUSTOM_ROLE_PERMISSION,
    displayName: 'Phân quyền cho vai trò tùy chỉnh',
    category: 'Vai trò & Phân quyền',
    description: 'Bật/tắt các quyền chi tiết cho vai trò tùy chỉnh',
  },
  {
    code: PermissionCodeEnum.ASSIGN_SYSTEM_ROLE_PERMISSION,
    displayName: 'Phân quyền cho vai trò hệ thống',
    category: 'Vai trò & Phân quyền',
    description: 'Điều chỉnh quyền hạn mặc định của các vai trò hệ thống',
  },
  {
    code: PermissionCodeEnum.ASSIGN_SYSTEM_ROLE_MEMBER,
    displayName: 'Gán thành viên vào vai trò hệ thống',
    category: 'Vai trò & Phân quyền',
    description: 'Thêm hoặc gỡ nhân viên khỏi các vai trò hệ thống',
  },
  {
    code: PermissionCodeEnum.ASSIGN_CUSTOM_ROLE_MEMBER,
    displayName: 'Gán thành viên vào vai trò tùy chỉnh',
    category: 'Vai trò & Phân quyền',
    description: 'Thêm hoặc gỡ nhân viên khỏi các vai trò tùy chỉnh',
  },

  // Nhật ký hệ thống
  {
    code: PermissionCodeEnum.VIEW_AUDIT_LOG,
    displayName: 'Xem nhật ký hệ thống',
    category: 'Nhật ký hệ thống',
    description: 'Tra cứu lịch sử các thao tác quản trị và bảo mật',
  },
];

const ALL_PERMISSIONS = Object.values(PermissionCodeEnum);

export const ROLES_PERMISSIONS_MASTER_DATA: Record<
  RoleCodeEnum,
  PermissionCodeEnum[]
> = {
  [RoleCodeEnum.SUPER_ADMIN]: [...ALL_PERMISSIONS],
  [RoleCodeEnum.OWNER]: [...ALL_PERMISSIONS],
  [RoleCodeEnum.MANAGER]: [
    PermissionCodeEnum.VIEW_USER_LIST,
    PermissionCodeEnum.CREATE_USER,
    PermissionCodeEnum.UPDATE_USER,
    PermissionCodeEnum.DISABLE_USER,
    PermissionCodeEnum.RESET_USER_PASSWORD,
    PermissionCodeEnum.ASSIGN_USER_ROLE,
    PermissionCodeEnum.VIEW_ROLE_LIST,
    PermissionCodeEnum.ASSIGN_CUSTOM_ROLE_MEMBER,
  ],
  [RoleCodeEnum.CASHIER]: [],
  [RoleCodeEnum.BARISTA]: [],
};
