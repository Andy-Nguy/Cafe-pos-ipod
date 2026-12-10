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
    description: 'Xem danh sách vai trò và quyền hạn tương ứng',
  },
  {
    code: PermissionCodeEnum.CREATE_ROLE,
    displayName: 'Tạo vai trò mới',
    category: 'Vai trò & Phân quyền',
    description: 'Tạo mới vai trò tùy chỉnh cho cửa hàng',
  },
  {
    code: PermissionCodeEnum.UPDATE_ROLE,
    displayName: 'Cập nhật vai trò',
    category: 'Vai trò & Phân quyền',
    description: 'Chỉnh sửa tên hiển thị và mô tả của vai trò',
  },
  {
    code: PermissionCodeEnum.DELETE_ROLE,
    displayName: 'Xóa vai trò',
    category: 'Vai trò & Phân quyền',
    description: 'Xóa vai trò tùy chỉnh khi không còn nhân viên nào sử dụng',
  },
  {
    code: PermissionCodeEnum.ASSIGN_ROLE_PERMISSIONS,
    displayName: 'Phân quyền cho vai trò',
    category: 'Vai trò & Phân quyền',
    description: 'Bật hoặc tắt các quyền chi tiết cho từng vai trò',
  },

  // Nhật ký hệ thống
  {
    code: PermissionCodeEnum.VIEW_AUDIT_LOG,
    displayName: 'Xem nhật ký hệ thống',
    category: 'Nhật ký hệ thống',
    description: 'Tra cứu lịch sử các thao tác quản trị và bảo mật',
  },

  // Vận hành POS (UC-05..UC-08)
  {
    code: PermissionCodeEnum.OPEN_CLOSE_SHIFT,
    displayName: 'Mở / đóng ca làm việc',
    category: 'Bán hàng POS',
    description: 'Mở ca bán hàng và chốt ca cuối buổi tại quầy',
  },
  {
    code: PermissionCodeEnum.VIEW_POS_MENU,
    displayName: 'Xem thực đơn bán hàng',
    category: 'Bán hàng POS',
    description: 'Truy cập danh mục sản phẩm, size và topping trên màn hình POS',
  },
  {
    code: PermissionCodeEnum.CREATE_ORDER,
    displayName: 'Tạo và quản lý đơn hàng',
    category: 'Bán hàng POS',
    description: 'Tạo, chỉnh sửa, lưu tạm và hủy đơn hàng chưa thanh toán',
  },
  {
    code: PermissionCodeEnum.PROCESS_PAYMENT,
    displayName: 'Thanh toán đơn hàng',
    category: 'Bán hàng POS',
    description: 'Thu tiền mặt, tạo và xác nhận thanh toán chuyển khoản QR',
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
    PermissionCodeEnum.OPEN_CLOSE_SHIFT,
    PermissionCodeEnum.VIEW_POS_MENU,
    PermissionCodeEnum.CREATE_ORDER,
    PermissionCodeEnum.PROCESS_PAYMENT,
  ],
  [RoleCodeEnum.CASHIER]: [
    PermissionCodeEnum.OPEN_CLOSE_SHIFT,
    PermissionCodeEnum.VIEW_POS_MENU,
    PermissionCodeEnum.CREATE_ORDER,
    PermissionCodeEnum.PROCESS_PAYMENT,
  ],
  [RoleCodeEnum.BARISTA]: [PermissionCodeEnum.VIEW_POS_MENU],
};
