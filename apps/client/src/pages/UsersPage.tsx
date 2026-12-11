import { useEffect, useMemo, useState } from 'react';
import {
  AccountStatusEnum,
  PermissionCodeEnum,
  type IPermissionInfo,
  type IRoleDetail,
  type IUserProfile,
} from '@ipos/shared';
import {
  Alert,
  App,
  Button,
  Empty,
  Form,
  Input,
  Modal,
  Pagination,
  Popconfirm,
  Select,
  Spin,
  Switch,
} from 'antd';
import { PermissionGuard } from '../components/auth/PermissionGuard';
import { EmployeesSectionTabs } from '../components/common/EmployeesSectionTabs';
import {
  DownloadIcon,
  EyeIcon,
  KeyIcon,
  LockIcon,
  SearchIcon,
  ShieldCheckIcon,
  UnlockIcon,
  UserPlusIcon,
} from '../components/common/LucideIcons';
import { EmployeeDetailDrawer } from '../components/users/EmployeeDetailDrawer';
import { useAuth } from '../contexts/AuthContext';
import { getApiErrorMessage } from '../services/api.service';
import { rolesApi } from '../services/roles.service';
import { usersApi } from '../services/users.service';

interface CreateUserFormValues {
  fullName: string;
  email: string;
  phone?: string;
  password: string;
  roleIds: number[];
  mustChangePassword: boolean;
}

interface EditUserFormValues {
  fullName: string;
  phone?: string;
}

interface AssignRolesFormValues {
  roleIds: number[];
}

interface ResetPasswordFormValues {
  newPassword: string;
}

interface EmployeeKpiSummary {
  total: number;
  active: number;
  inactive: number;
}

function getInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'NV';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

function escapeCsvCell(value: string): string {
  const safe = value.replace(/"/g, '""');
  return `"${safe}"`;
}

function exportUsersToCsv(rows: IUserProfile[]): void {
  const header = [
    'Họ tên',
    'Email',
    'Số điện thoại',
    'Vai trò',
    'Trạng thái',
    'Đổi mật khẩu lần đầu',
  ];
  const lines = [
    header.map(escapeCsvCell).join(','),
    ...rows.map((item) =>
      [
        item.fullName,
        item.email,
        item.phone ?? '',
        item.roles.map((r) => r.displayName).join(' | '),
        item.accountStatus === AccountStatusEnum.ACTIVE
          ? 'Đang hoạt động'
          : 'Tạm khóa',
        item.mustChangePassword ? 'Bắt buộc' : 'Không',
      ]
        .map(escapeCsvCell)
        .join(',')
    ),
  ];

  const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `nova-pos-employees-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

interface CreateUserModalBodyProps {
  roles: IRoleDetail[];
  canLoadRoles: boolean;
  isSubmitting: boolean;
  onSubmit: (values: CreateUserFormValues) => Promise<void>;
  onCancel: () => void;
}

function CreateUserModalBody({
  roles,
  canLoadRoles,
  isSubmitting,
  onSubmit,
  onCancel,
}: CreateUserModalBodyProps) {
  const [form] = Form.useForm<CreateUserFormValues>();

  return (
    <Form
      form={form}
      layout="vertical"
      initialValues={{ mustChangePassword: true, roleIds: [] }}
      requiredMark={false}
      onFinish={onSubmit}
    >
      {!canLoadRoles && (
        <div className="mb-3">
          <Alert
            type="warning"
            showIcon
            title="Bạn chưa có quyền xem danh sách vai trò (VIEW_ROLE_LIST) nên không thể chọn vai trò."
          />
        </div>
      )}

      <Form.Item
        label="Họ tên"
        name="fullName"
        rules={[
          { required: true, message: 'Vui lòng nhập họ tên nhân viên' },
          { max: 255, message: 'Họ tên không được vượt quá 255 ký tự' },
        ]}
      >
        <Input placeholder="Nguyễn Văn A" />
      </Form.Item>

      <Form.Item
        label="Email"
        name="email"
        rules={[
          { required: true, message: 'Vui lòng nhập email' },
          { type: 'email', message: 'Email không hợp lệ' },
          { max: 255, message: 'Email không được vượt quá 255 ký tự' },
        ]}
      >
        <Input placeholder="staff@cafepos.vn" />
      </Form.Item>

      <Form.Item
        label="Số điện thoại"
        name="phone"
        rules={[
          { max: 20, message: 'Số điện thoại không được vượt quá 20 ký tự' },
        ]}
      >
        <Input placeholder="0901234567" />
      </Form.Item>

      <Form.Item
        label="Mật khẩu khởi tạo"
        name="password"
        rules={[
          { required: true, message: 'Vui lòng nhập mật khẩu' },
          { min: 8, message: 'Mật khẩu phải có ít nhất 8 ký tự' },
          { max: 128, message: 'Mật khẩu không được vượt quá 128 ký tự' },
        ]}
      >
        <Input.Password placeholder="Tối thiểu 8 ký tự" />
      </Form.Item>

      <Form.Item
        label="Vai trò"
        name="roleIds"
        rules={[
          {
            required: true,
            type: 'array',
            min: 1,
            message: 'Phải chọn ít nhất một vai trò',
          },
        ]}
      >
        <Select
          mode="multiple"
          placeholder="Chọn vai trò"
          options={roles.map((role) => ({
            label: role.displayName,
            value: role.id,
          }))}
        />
      </Form.Item>

      <Form.Item
        label="Bắt buộc đổi mật khẩu khi đăng nhập lần đầu"
        name="mustChangePassword"
        valuePropName="checked"
      >
        <Switch />
      </Form.Item>

      <div className="flex justify-end gap-2 pt-2">
        <Button onClick={onCancel}>Hủy</Button>
        <Button
          type="primary"
          htmlType="submit"
          loading={isSubmitting}
          className="!bg-primary hover:!bg-sidebar-active"
        >
          Tạo nhân viên
        </Button>
      </div>
    </Form>
  );
}

interface EditUserModalBodyProps {
  targetUser: IUserProfile;
  isSubmitting: boolean;
  onSubmit: (values: EditUserFormValues) => Promise<void>;
  onCancel: () => void;
}

function EditUserModalBody({
  targetUser,
  isSubmitting,
  onSubmit,
  onCancel,
}: EditUserModalBodyProps) {
  const [form] = Form.useForm<EditUserFormValues>();

  return (
    <Form
      form={form}
      layout="vertical"
      initialValues={{
        fullName: targetUser.fullName,
        phone: targetUser.phone ?? '',
      }}
      requiredMark={false}
      onFinish={onSubmit}
    >
      <Form.Item
        label="Họ tên"
        name="fullName"
        rules={[
          { required: true, message: 'Vui lòng nhập họ tên nhân viên' },
          { max: 255, message: 'Họ tên không được vượt quá 255 ký tự' },
        ]}
      >
        <Input />
      </Form.Item>

      <Form.Item
        label="Số điện thoại"
        name="phone"
        rules={[
          { max: 20, message: 'Số điện thoại không được vượt quá 20 ký tự' },
        ]}
      >
        <Input placeholder="0901234567" />
      </Form.Item>

      <div className="flex justify-end gap-2 pt-2">
        <Button onClick={onCancel}>Hủy</Button>
        <Button
          type="primary"
          htmlType="submit"
          loading={isSubmitting}
          className="!bg-primary hover:!bg-sidebar-active"
        >
          Lưu thay đổi
        </Button>
      </div>
    </Form>
  );
}

interface AssignRolesModalBodyProps {
  targetUser: IUserProfile;
  roles: IRoleDetail[];
  canLoadRoles: boolean;
  isSubmitting: boolean;
  onSubmit: (values: AssignRolesFormValues) => Promise<void>;
  onCancel: () => void;
}

function AssignRolesModalBody({
  targetUser,
  roles,
  canLoadRoles,
  isSubmitting,
  onSubmit,
  onCancel,
}: AssignRolesModalBodyProps) {
  const [form] = Form.useForm<AssignRolesFormValues>();

  return (
    <Form
      form={form}
      layout="vertical"
      initialValues={{ roleIds: targetUser.roles.map((r) => r.id) }}
      requiredMark={false}
      onFinish={onSubmit}
    >
      {!canLoadRoles && (
        <div className="mb-3">
          <Alert
            type="warning"
            showIcon
            title="Cần quyền VIEW_ROLE_LIST để tải danh sách vai trò."
          />
        </div>
      )}

      <Form.Item
        label="Vai trò được gán"
        name="roleIds"
        rules={[
          {
            required: true,
            type: 'array',
            min: 1,
            message: 'Phải chọn ít nhất một vai trò',
          },
        ]}
      >
        <Select
          mode="multiple"
          placeholder="Chọn vai trò"
          options={roles.map((role) => ({
            label: role.displayName,
            value: role.id,
          }))}
        />
      </Form.Item>

      <div className="flex justify-end gap-2 pt-2">
        <Button onClick={onCancel}>Hủy</Button>
        <Button
          type="primary"
          htmlType="submit"
          loading={isSubmitting}
          className="!bg-primary hover:!bg-sidebar-active"
        >
          Lưu vai trò
        </Button>
      </div>
    </Form>
  );
}

interface ResetPasswordModalBodyProps {
  isSubmitting: boolean;
  onSubmit: (values: ResetPasswordFormValues) => Promise<void>;
  onCancel: () => void;
}

function ResetPasswordModalBody({
  isSubmitting,
  onSubmit,
  onCancel,
}: ResetPasswordModalBodyProps) {
  const [form] = Form.useForm<ResetPasswordFormValues>();

  return (
    <Form
      form={form}
      layout="vertical"
      requiredMark={false}
      onFinish={onSubmit}
    >
      <Form.Item
        label="Mật khẩu mới"
        name="newPassword"
        rules={[
          { required: true, message: 'Vui lòng nhập mật khẩu mới' },
          { min: 8, message: 'Mật khẩu mới phải có ít nhất 8 ký tự' },
          { max: 128, message: 'Mật khẩu mới không được vượt quá 128 ký tự' },
        ]}
      >
        <Input.Password placeholder="Tối thiểu 8 ký tự" />
      </Form.Item>

      <div className="flex justify-end gap-2 pt-2">
        <Button onClick={onCancel}>Hủy</Button>
        <Button
          type="primary"
          htmlType="submit"
          loading={isSubmitting}
          className="!bg-primary hover:!bg-sidebar-active"
        >
          Đặt lại mật khẩu
        </Button>
      </div>
    </Form>
  );
}

type UserModalState =
  | { type: 'create' }
  | { type: 'edit'; user: IUserProfile }
  | { type: 'roles'; user: IUserProfile }
  | { type: 'resetPassword'; user: IUserProfile }
  | null;

/**
 * NOVA POS — Employees & Permissions management screen (SCR-19 Warm Café design).
 * Synchronized 100% with NestJS Users, Roles & Permissions APIs (pagination, search,
 * role & status filters, employee detail drawer, RBAC actions, and real KPI stats).
 */
export function UsersPage() {
  const { message } = App.useApp();
  const { user: currentUser, hasPermission, refreshProfile } = useAuth();

  const [users, setUsers] = useState<IUserProfile[]>([]);
  const [roles, setRoles] = useState<IRoleDetail[]>([]);
  const [permissionsCatalog, setPermissionsCatalog] = useState<
    IPermissionInfo[]
  >([]);
  const [kpi, setKpi] = useState<EmployeeKpiSummary | null>(null);

  const [total, setTotal] = useState<number>(0);
  const [page, setPage] = useState<number>(1);
  const [limit, setLimit] = useState<number>(10);
  const [searchInput, setSearchInput] = useState<string>('');
  const [appliedSearch, setAppliedSearch] = useState<string>('');
  const [roleFilter, setRoleFilter] = useState<number | undefined>(undefined);
  const [statusFilter, setStatusFilter] = useState<
    AccountStatusEnum | undefined
  >(undefined);
  const [reloadTick, setReloadTick] = useState<number>(0);

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [modalState, setModalState] = useState<UserModalState>(null);
  const [detailTarget, setDetailTarget] = useState<IUserProfile | null>(null);

  const canLoadRoles = hasPermission([PermissionCodeEnum.VIEW_ROLE_LIST]);
  const hasActiveFilters =
    Boolean(appliedSearch) ||
    roleFilter !== undefined ||
    statusFilter !== undefined;

  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === appliedSearch) {
      return;
    }

    const timer = window.setTimeout(() => {
      setAppliedSearch(trimmed);
      setPage(1);
    }, 300);

    return () => {
      window.clearTimeout(timer);
    };
  }, [searchInput, appliedSearch]);

  useEffect(() => {
    let ignore = false;

    async function loadUsers(): Promise<void> {
      setIsLoading(true);
      setLoadError(null);
      try {
        const res = await usersApi.findAll({
          page,
          limit,
          search: appliedSearch || undefined,
          roleId: roleFilter,
          accountStatus: statusFilter,
        });
        if (ignore) {
          return;
        }
        setUsers(res.items);
        setTotal(res.total);
      } catch (error) {
        if (!ignore) {
          setLoadError(
            getApiErrorMessage(error, 'Không thể tải danh sách nhân viên')
          );
        }
      } finally {
        if (!ignore) {
          setIsLoading(false);
        }
      }
    }

    void loadUsers();

    return () => {
      ignore = true;
    };
  }, [page, limit, appliedSearch, roleFilter, statusFilter, reloadTick]);

  // Fetch real global KPI counts via existing GET /api/v1/users endpoint
  useEffect(() => {
    let ignore = false;

    async function loadKpiSummary(): Promise<void> {
      const [allRes, activeRes, inactiveRes] = await Promise.allSettled([
        usersApi.findAll({ page: 1, limit: 1 }),
        usersApi.findAll({
          page: 1,
          limit: 1,
          accountStatus: AccountStatusEnum.ACTIVE,
        }),
        usersApi.findAll({
          page: 1,
          limit: 1,
          accountStatus: AccountStatusEnum.INACTIVE,
        }),
      ]);

      if (ignore) {
        return;
      }

      if (
        allRes.status === 'fulfilled' &&
        activeRes.status === 'fulfilled' &&
        inactiveRes.status === 'fulfilled'
      ) {
        setKpi({
          total: allRes.value.total,
          active: activeRes.value.total,
          inactive: inactiveRes.value.total,
        });
      }
    }

    void loadKpiSummary();

    return () => {
      ignore = true;
    };
  }, [reloadTick]);

  useEffect(() => {
    if (!canLoadRoles) {
      return;
    }

    let ignore = false;

    async function loadRoleMetadata(): Promise<void> {
      const [rolesRes, permsRes] = await Promise.allSettled([
        rolesApi.findAll(),
        rolesApi.getPermissions(),
      ]);

      if (ignore) {
        return;
      }

      if (rolesRes.status === 'fulfilled') {
        setRoles(rolesRes.value);
      }
      if (permsRes.status === 'fulfilled') {
        setPermissionsCatalog(permsRes.value);
      }
    }

    void loadRoleMetadata();

    return () => {
      ignore = true;
    };
  }, [canLoadRoles]);

  const roleStats = useMemo(() => {
    const systemCount = roles.filter((r) => r.isSystem).length;
    const customCount = roles.length - systemCount;
    return { total: roles.length, systemCount, customCount };
  }, [roles]);

  function triggerReload(): void {
    setReloadTick((prev) => prev + 1);
  }

  function handleResetFilters(): void {
    setSearchInput('');
    setAppliedSearch('');
    setRoleFilter(undefined);
    setStatusFilter(undefined);
    setPage(1);
  }

  function handleExportCsv(): void {
    if (users.length === 0) {
      message.info('Không có dữ liệu nhân viên để xuất');
      return;
    }
    exportUsersToCsv(users);
    message.success(`Đã xuất ${users.length} nhân viên ra tệp CSV`);
  }

  async function handleCreateUser(values: CreateUserFormValues): Promise<void> {
    setIsSubmitting(true);
    try {
      await usersApi.create({
        fullName: values.fullName.trim(),
        email: values.email.trim(),
        phone: values.phone?.trim() || null,
        password: values.password,
        roleIds: values.roleIds,
        mustChangePassword: values.mustChangePassword,
      });
      message.success('Tạo nhân viên thành công');
      setModalState(null);
      setPage(1);
      triggerReload();
    } catch (error) {
      message.error(getApiErrorMessage(error, 'Không thể tạo nhân viên'));
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleEditUser(values: EditUserFormValues): Promise<void> {
    if (modalState?.type !== 'edit') {
      return;
    }
    setIsSubmitting(true);
    try {
      const updated = await usersApi.update(modalState.user.id, {
        fullName: values.fullName.trim(),
        phone: values.phone?.trim() || null,
      });
      if (modalState.user.id === currentUser?.id) {
        await refreshProfile().catch(() => undefined);
      }
      if (detailTarget?.id === updated.id) {
        setDetailTarget(updated);
      }
      message.success('Cập nhật thông tin nhân viên thành công');
      setModalState(null);
      triggerReload();
    } catch (error) {
      message.error(
        getApiErrorMessage(error, 'Không thể cập nhật thông tin nhân viên')
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleAssignRoles(
    values: AssignRolesFormValues
  ): Promise<void> {
    if (modalState?.type !== 'roles') {
      return;
    }
    setIsSubmitting(true);
    try {
      const updated = await usersApi.assignRoles(
        modalState.user.id,
        values.roleIds
      );
      if (modalState.user.id === currentUser?.id) {
        await refreshProfile().catch(() => undefined);
      }
      if (detailTarget?.id === updated.id) {
        setDetailTarget(updated);
      }
      message.success('Cập nhật vai trò nhân viên thành công');
      setModalState(null);
      triggerReload();
    } catch (error) {
      message.error(getApiErrorMessage(error, 'Không thể gán vai trò'));
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleResetPassword(
    values: ResetPasswordFormValues
  ): Promise<void> {
    if (modalState?.type !== 'resetPassword') {
      return;
    }
    setIsSubmitting(true);
    try {
      await usersApi.resetPassword(modalState.user.id, values.newPassword);
      message.success('Đặt lại mật khẩu thành công');
      setModalState(null);
      triggerReload();
    } catch (error) {
      message.error(getApiErrorMessage(error, 'Không thể đặt lại mật khẩu'));
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleToggleStatus(record: IUserProfile): Promise<void> {
    const nextStatus =
      record.accountStatus === AccountStatusEnum.ACTIVE
        ? AccountStatusEnum.INACTIVE
        : AccountStatusEnum.ACTIVE;
    try {
      const updated = await usersApi.updateStatus(record.id, nextStatus);
      if (detailTarget?.id === updated.id) {
        setDetailTarget(updated);
      }
      message.success(
        nextStatus === AccountStatusEnum.ACTIVE
          ? 'Đã mở khóa tài khoản'
          : 'Đã khóa tài khoản'
      );
      triggerReload();
    } catch (error) {
      message.error(
        getApiErrorMessage(error, 'Không thể cập nhật trạng thái tài khoản')
      );
    }
  }

  return (
    <div className="flex flex-col gap-gutter-xl">
      {/* Page Header & Primary Actions */}
      <div className="flex flex-col gap-gutter-md">
        <div className="flex flex-wrap items-center justify-between gap-gutter-md">
          <div>
            <h1
              data-design-text-token="page-heading"
              className="m-0 font-page text-page-heading text-on-surface"
            >
              Quản lý nhân viên
            </h1>
            <p
              data-design-text-token="caption"
              className="m-0 mt-0.5 font-caption text-caption text-secondary-text"
            >
              Danh sách nhân sự, trạng thái tài khoản, vai trò và quyền truy cập
              hệ thống
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-gutter-sm">
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-gutter-md py-2 rounded-[8px] bg-surface border border-border-default text-on-surface font-label text-caption hover:bg-secondary-surface transition-colors duration-state-change whitespace-nowrap cursor-pointer"
            >
              <DownloadIcon
                className="w-4 h-4 text-primary shrink-0"
                aria-hidden="true"
              />
              <span>Xuất danh sách</span>
            </button>

            <PermissionGuard
              requiredPermissions={[PermissionCodeEnum.CREATE_USER]}
            >
              <button
                type="button"
                onClick={() => setModalState({ type: 'create' })}
                className="inline-flex items-center gap-1.5 px-gutter-md py-2 rounded-[8px] bg-primary text-on-primary font-label text-caption hover:bg-sidebar-active transition-colors duration-state-change whitespace-nowrap cursor-pointer"
              >
                <UserPlusIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Thêm nhân viên</span>
              </button>
            </PermissionGuard>
          </div>
        </div>

        <EmployeesSectionTabs />
      </div>

      {/* HR Summary KPI Cards (100% live backend metrics) */}
      <section
        aria-label="Tổng quan nhân sự"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md"
      >
        <div className="bg-surface border border-border-default rounded-md p-gutter-lg flex flex-col gap-1">
          <span className="font-caption text-caption text-secondary-text">
            Tổng nhân sự
          </span>
          <span className="font-page text-page-heading text-on-surface tabular-nums">
            {kpi ? kpi.total : total}
          </span>
          <span className="font-caption text-label-sm text-secondary-text">
            Tài khoản trong hệ thống
          </span>
        </div>

        <div className="bg-surface border border-border-default rounded-md p-gutter-lg flex flex-col gap-1">
          <span className="font-caption text-caption text-secondary-text">
            Đang hoạt động
          </span>
          <span className="font-page text-page-heading text-primary tabular-nums">
            {kpi ? kpi.active : '—'}
          </span>
          <span className="inline-flex items-center gap-1.5 font-caption text-label-sm text-on-surface">
            <span
              className="w-2 h-2 rounded-full bg-success shrink-0"
              aria-hidden="true"
            />
            Tài khoản đang kích hoạt
          </span>
        </div>

        <div className="bg-surface border border-border-default rounded-md p-gutter-lg flex flex-col gap-1">
          <span className="font-caption text-caption text-secondary-text">
            Tài khoản tạm khóa
          </span>
          <span className="font-page text-page-heading text-on-surface tabular-nums">
            {kpi ? kpi.inactive : '—'}
          </span>
          <span className="inline-flex items-center gap-1.5 font-caption text-label-sm text-secondary-text">
            <span
              className="w-2 h-2 rounded-full bg-warning shrink-0"
              aria-hidden="true"
            />
            Đã thu hồi phiên đăng nhập
          </span>
        </div>

        <div className="bg-surface border border-border-default rounded-md p-gutter-lg flex flex-col gap-1">
          <span className="font-caption text-caption text-secondary-text">
            Vai trò &amp; Phân quyền
          </span>
          <span className="font-page text-page-heading text-on-surface tabular-nums">
            {canLoadRoles ? roleStats.total : '—'}
          </span>
          <span className="font-caption text-label-sm text-secondary-text">
            {canLoadRoles
              ? `${roleStats.systemCount} hệ thống · ${roleStats.customCount} tùy chỉnh`
              : 'Cần quyền xem vai trò'}
          </span>
        </div>
      </section>

      {/* Filter Bar + Employee Table Card */}
      <section className="bg-surface border border-border-default rounded-md p-gutter-lg flex flex-col gap-gutter-md">
        <div className="flex flex-wrap items-center justify-between gap-gutter-md pb-gutter-sm border-b border-border-default">
          <div className="relative w-full sm:w-80">
            <SearchIcon
              className="w-4 h-4 text-secondary-text absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="emp-search"
              type="search"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Tìm theo họ tên hoặc email..."
              className="w-full rounded-[8px] bg-surface-bg border border-border-default pl-9 pr-3 py-1.5 font-body text-caption text-on-surface placeholder:text-muted-text outline-none focus:border-primary focus:ring-1 focus:ring-primary"
            />
          </div>

          <div className="flex flex-wrap items-center gap-gutter-sm">
            {canLoadRoles && (
              <select
                id="emp-role-filter"
                aria-label="Lọc theo vai trò"
                value={roleFilter !== undefined ? String(roleFilter) : 'all'}
                onChange={(event) => {
                  const val = event.target.value;
                  setPage(1);
                  setRoleFilter(val === 'all' ? undefined : Number(val));
                }}
                className="rounded-[8px] bg-surface-bg border border-border-default px-3 py-1.5 font-caption text-caption text-on-surface outline-none focus:border-primary focus:ring-1 focus:ring-primary"
              >
                <option value="all">Tất cả vai trò</option>
                {roles.map((role) => (
                  <option key={role.id} value={String(role.id)}>
                    {role.displayName}
                  </option>
                ))}
              </select>
            )}

            <select
              id="emp-status-filter"
              aria-label="Lọc theo trạng thái"
              value={statusFilter ?? 'all'}
              onChange={(event) => {
                const val = event.target.value;
                setPage(1);
                setStatusFilter(
                  val === 'all' ? undefined : (val as AccountStatusEnum)
                );
              }}
              className="rounded-[8px] bg-surface-bg border border-border-default px-3 py-1.5 font-caption text-caption text-on-surface outline-none focus:border-primary focus:ring-1 focus:ring-primary"
            >
              <option value="all">Mọi trạng thái</option>
              <option value={AccountStatusEnum.ACTIVE}>Đang hoạt động</option>
              <option value={AccountStatusEnum.INACTIVE}>Tạm khóa</option>
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="px-2.5 py-1.5 rounded-[8px] border border-border-default bg-surface text-secondary-text font-label text-label-sm hover:bg-secondary-surface hover:text-on-surface transition-colors duration-state-change cursor-pointer"
              >
                Xóa bộ lọc
              </button>
            )}
          </div>
        </div>

        {loadError && (
          <Alert
            type="error"
            showIcon
            title={loadError}
            action={
              <Button size="small" onClick={triggerReload}>
                Thử lại
              </Button>
            }
          />
        )}

        <Spin spinning={isLoading}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left border-collapse">
              <thead>
                <tr className="border-b border-border-default font-label text-label-sm text-secondary-text">
                  <th className="py-2.5 pr-gutter-md">Nhân viên</th>
                  <th className="py-2.5 pr-gutter-md">Số điện thoại</th>
                  <th className="py-2.5 pr-gutter-md">Vai trò &amp; Quyền</th>
                  <th className="py-2.5 pr-gutter-md">Trạng thái</th>
                  <th className="py-2.5 text-right">Thao tác</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-border-default font-body text-caption text-on-surface">
                {users.length === 0 && !isLoading ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center">
                      <Empty
                        image={Empty.PRESENTED_IMAGE_SIMPLE}
                        description={
                          hasActiveFilters
                            ? 'Không tìm thấy nhân viên phù hợp với bộ lọc'
                            : 'Chưa có tài khoản nhân viên nào'
                        }
                      />
                    </td>
                  </tr>
                ) : (
                  users.map((record) => {
                    const isSelf = record.id === currentUser?.id;
                    const isActive =
                      record.accountStatus === AccountStatusEnum.ACTIVE;

                    return (
                      <tr
                        key={record.id}
                        className="hover:bg-surface-bg/60 transition-colors duration-state-change"
                      >
                        <td className="py-3 pr-gutter-md">
                          <div className="flex items-center gap-gutter-sm">
                            <div
                              aria-hidden="true"
                              className="w-8 h-8 rounded-full bg-primary-95 text-primary border border-primary/20 flex items-center justify-center font-label text-label-sm shrink-0"
                            >
                              {getInitials(record.fullName)}
                            </div>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setDetailTarget(record)}
                                  className="font-label text-on-surface hover:text-primary text-left cursor-pointer"
                                >
                                  {record.fullName}
                                </button>
                                {isSelf && (
                                  <span className="px-1.5 py-0.5 rounded-full bg-secondary-surface border border-border-default font-label text-label-sm text-secondary-text">
                                    Bạn
                                  </span>
                                )}
                              </div>
                              <div className="font-caption text-label-sm text-secondary-text">
                                {record.email}
                              </div>
                              {record.mustChangePassword && (
                                <div className="mt-0.5 font-caption text-label-sm text-accent-brown">
                                  Chờ đổi mật khẩu lần đầu
                                </div>
                              )}
                            </div>
                          </div>
                        </td>

                        <td className="py-3 pr-gutter-md text-secondary-text tabular-nums whitespace-nowrap">
                          {record.phone || '—'}
                        </td>

                        <td className="py-3 pr-gutter-md">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {record.roles.map((role) => (
                              <span
                                key={role.id}
                                className={
                                  role.isSystem
                                    ? 'px-2.5 py-0.5 rounded-full bg-primary-95 text-primary font-label text-label-sm whitespace-nowrap'
                                    : 'px-2.5 py-0.5 rounded-full bg-secondary-surface border border-border-default text-on-surface font-label text-label-sm whitespace-nowrap'
                                }
                              >
                                {role.displayName}
                              </span>
                            ))}
                            <button
                              type="button"
                              onClick={() => setDetailTarget(record)}
                              className="px-2 py-0.5 rounded-full bg-surface-bg border border-border-default text-secondary-text hover:text-primary hover:border-primary/40 font-caption text-label-sm whitespace-nowrap cursor-pointer"
                            >
                              {record.permissions.length} quyền
                            </button>
                          </div>
                        </td>

                        <td className="py-3 pr-gutter-md whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5 font-label text-label-sm text-on-surface">
                            <span
                              className={
                                isActive
                                  ? 'w-2 h-2 rounded-full bg-success shrink-0'
                                  : 'w-2 h-2 rounded-full bg-warning shrink-0'
                              }
                              aria-hidden="true"
                            />
                            {isActive ? 'Hoạt động' : 'Tạm khóa'}
                          </span>
                        </td>

                        <td className="py-3 text-right whitespace-nowrap">
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setDetailTarget(record)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] bg-surface border border-border-default text-secondary-text font-label text-label-sm hover:bg-secondary-surface hover:text-on-surface transition-colors duration-state-change cursor-pointer"
                            >
                              <EyeIcon
                                className="w-3.5 h-3.5"
                                aria-hidden="true"
                              />
                              <span>Chi tiết</span>
                            </button>

                            <PermissionGuard
                              requiredPermissions={[
                                PermissionCodeEnum.UPDATE_USER,
                              ]}
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  setModalState({ type: 'edit', user: record })
                                }
                                className="px-2.5 py-1 rounded-[6px] bg-surface-bg border border-border-default text-on-surface font-label text-label-sm hover:bg-secondary-surface transition-colors duration-state-change cursor-pointer"
                              >
                                Sửa
                              </button>
                            </PermissionGuard>

                            {!isSelf && (
                              <PermissionGuard
                                requiredPermissions={[
                                  PermissionCodeEnum.ASSIGN_USER_ROLE,
                                ]}
                              >
                                <button
                                  type="button"
                                  onClick={() =>
                                    setModalState({
                                      type: 'roles',
                                      user: record,
                                    })
                                  }
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] bg-surface-bg border border-border-default text-on-surface font-label text-label-sm hover:bg-secondary-surface transition-colors duration-state-change cursor-pointer"
                                >
                                  <ShieldCheckIcon
                                    className="w-3.5 h-3.5 text-primary"
                                    aria-hidden="true"
                                  />
                                  <span>Vai trò</span>
                                </button>
                              </PermissionGuard>
                            )}

                            <PermissionGuard
                              requiredPermissions={[
                                PermissionCodeEnum.RESET_USER_PASSWORD,
                              ]}
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  setModalState({
                                    type: 'resetPassword',
                                    user: record,
                                  })
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] bg-surface-bg border border-border-default text-on-surface font-label text-label-sm hover:bg-secondary-surface transition-colors duration-state-change cursor-pointer"
                              >
                                <KeyIcon
                                  className="w-3.5 h-3.5 text-secondary-text"
                                  aria-hidden="true"
                                />
                                <span>Đặt lại MK</span>
                              </button>
                            </PermissionGuard>

                            {!isSelf && (
                              <PermissionGuard
                                requiredPermissions={[
                                  PermissionCodeEnum.DISABLE_USER,
                                ]}
                              >
                                <Popconfirm
                                  title={
                                    isActive
                                      ? 'Khóa tài khoản'
                                      : 'Mở khóa tài khoản'
                                  }
                                  description={
                                    isActive
                                      ? `Bạn có chắc muốn khóa tài khoản "${record.fullName}"?`
                                      : `Bạn có chắc muốn mở khóa tài khoản "${record.fullName}"?`
                                  }
                                  okText={isActive ? 'Khóa' : 'Mở khóa'}
                                  cancelText="Hủy"
                                  okButtonProps={{ danger: isActive }}
                                  onConfirm={() => handleToggleStatus(record)}
                                >
                                  <button
                                    type="button"
                                    className={
                                      isActive
                                        ? 'inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] bg-secondary-surface border border-border-default text-danger font-label text-label-sm hover:bg-soft-beige transition-colors duration-state-change cursor-pointer'
                                        : 'inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] bg-secondary-surface border border-border-default text-success font-label text-label-sm hover:bg-soft-beige transition-colors duration-state-change cursor-pointer'
                                    }
                                  >
                                    {isActive ? (
                                      <LockIcon
                                        className="w-3.5 h-3.5"
                                        aria-hidden="true"
                                      />
                                    ) : (
                                      <UnlockIcon
                                        className="w-3.5 h-3.5"
                                        aria-hidden="true"
                                      />
                                    )}
                                    <span>{isActive ? 'Khóa' : 'Mở khóa'}</span>
                                  </button>
                                </Popconfirm>
                              </PermissionGuard>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </Spin>

        {total > 0 && (
          <div className="pt-gutter-sm border-t border-border-default flex flex-wrap items-center justify-between gap-gutter-sm">
            <span className="font-caption text-caption text-secondary-text">
              Hiển thị {(page - 1) * limit + 1}–{Math.min(page * limit, total)}{' '}
              trong tổng số {total} nhân viên
            </span>
            <Pagination
              current={page}
              pageSize={limit}
              total={total}
              showSizeChanger
              pageSizeOptions={[10, 20, 50]}
              onChange={(nextPage, nextPageSize) => {
                setPage(nextPage);
                setLimit(nextPageSize);
              }}
            />
          </div>
        )}
      </section>

      {/* Employee Detail Drawer (GET /api/v1/users/:id) */}
      <EmployeeDetailDrawer
        userId={detailTarget?.id ?? null}
        fallbackUser={detailTarget}
        currentUserId={currentUser?.id}
        permissionsCatalog={permissionsCatalog}
        onClose={() => setDetailTarget(null)}
        onEdit={(target) => setModalState({ type: 'edit', user: target })}
        onAssignRoles={(target) =>
          setModalState({ type: 'roles', user: target })
        }
        onResetPassword={(target) =>
          setModalState({ type: 'resetPassword', user: target })
        }
      />

      {/* Create User Modal */}
      <Modal
        open={modalState?.type === 'create'}
        title="Thêm nhân viên mới"
        footer={null}
        destroyOnHidden
        onCancel={() => setModalState(null)}
      >
        <CreateUserModalBody
          roles={roles}
          canLoadRoles={canLoadRoles}
          isSubmitting={isSubmitting}
          onSubmit={handleCreateUser}
          onCancel={() => setModalState(null)}
        />
      </Modal>

      {/* Edit User Modal */}
      <Modal
        open={modalState?.type === 'edit'}
        title={
          modalState?.type === 'edit'
            ? `Cập nhật nhân viên: ${modalState.user.fullName}`
            : 'Cập nhật nhân viên'
        }
        footer={null}
        destroyOnHidden
        onCancel={() => setModalState(null)}
      >
        {modalState?.type === 'edit' && (
          <EditUserModalBody
            targetUser={modalState.user}
            isSubmitting={isSubmitting}
            onSubmit={handleEditUser}
            onCancel={() => setModalState(null)}
          />
        )}
      </Modal>

      {/* Assign Roles Modal */}
      <Modal
        open={modalState?.type === 'roles'}
        title={
          modalState?.type === 'roles'
            ? `Gán vai trò: ${modalState.user.fullName}`
            : 'Gán vai trò'
        }
        footer={null}
        destroyOnHidden
        onCancel={() => setModalState(null)}
      >
        {modalState?.type === 'roles' && (
          <AssignRolesModalBody
            targetUser={modalState.user}
            roles={roles}
            canLoadRoles={canLoadRoles}
            isSubmitting={isSubmitting}
            onSubmit={handleAssignRoles}
            onCancel={() => setModalState(null)}
          />
        )}
      </Modal>

      {/* Reset Password Modal */}
      <Modal
        open={modalState?.type === 'resetPassword'}
        title={
          modalState?.type === 'resetPassword'
            ? `Đặt lại mật khẩu: ${modalState.user.fullName}`
            : 'Đặt lại mật khẩu'
        }
        footer={null}
        destroyOnHidden
        onCancel={() => setModalState(null)}
      >
        {modalState?.type === 'resetPassword' && (
          <ResetPasswordModalBody
            isSubmitting={isSubmitting}
            onSubmit={handleResetPassword}
            onCancel={() => setModalState(null)}
          />
        )}
      </Modal>
    </div>
  );
}
