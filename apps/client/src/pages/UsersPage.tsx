import { useEffect, useState } from 'react';
import {
  EditOutlined,
  KeyOutlined,
  LockOutlined,
  PlusOutlined,
  SafetyOutlined,
  SearchOutlined,
  UnlockOutlined,
} from '@ant-design/icons';
import {
  AccountStatusEnum,
  PermissionCodeEnum,
  type IRoleDetail,
  type IUserProfile,
} from '@ipos/shared';
import {
  Alert,
  App,
  Button,
  Form,
  Input,
  Modal,
  Popconfirm,
  Select,
  Space,
  Switch,
  Table,
  Tag,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { PermissionGuard } from '../components/auth/PermissionGuard';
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
        <Input placeholder="staff@novapos.vn" />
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
          className="!bg-[#63432D] hover:!bg-[#523623]"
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
          className="!bg-[#63432D] hover:!bg-[#523623]"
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
          className="!bg-[#63432D] hover:!bg-[#523623]"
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
          className="!bg-[#63432D] hover:!bg-[#523623]"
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
 * Staff accounts management page with server-side pagination, filtering, and RBAC-gated actions.
 */
export function UsersPage() {
  const { message } = App.useApp();
  const { user: currentUser, hasPermission, refreshProfile } = useAuth();

  const [users, setUsers] = useState<IUserProfile[]>([]);
  const [roles, setRoles] = useState<IRoleDetail[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [page, setPage] = useState<number>(1);
  const [limit, setLimit] = useState<number>(10);
  const [searchInput, setSearchInput] = useState<string>('');
  const [appliedSearch, setAppliedSearch] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<
    AccountStatusEnum | undefined
  >(undefined);
  const [reloadTick, setReloadTick] = useState<number>(0);

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [modalState, setModalState] = useState<UserModalState>(null);

  const canLoadRoles = hasPermission([PermissionCodeEnum.VIEW_ROLE_LIST]);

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
  }, [page, limit, appliedSearch, statusFilter, reloadTick]);

  useEffect(() => {
    if (!canLoadRoles) {
      return;
    }

    let ignore = false;

    async function loadRoles(): Promise<void> {
      try {
        const loadedRoles = await rolesApi.findAll();
        if (!ignore) {
          setRoles(loadedRoles);
        }
      } catch {
        // Roles are supplementary metadata for modals; errors handled gracefully
      }
    }

    void loadRoles();

    return () => {
      ignore = true;
    };
  }, [canLoadRoles]);

  function triggerReload(): void {
    setReloadTick((prev) => prev + 1);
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
      await usersApi.update(modalState.user.id, {
        fullName: values.fullName.trim(),
        phone: values.phone?.trim() || null,
      });
      if (modalState.user.id === currentUser?.id) {
        await refreshProfile().catch(() => undefined);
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
      await usersApi.assignRoles(modalState.user.id, values.roleIds);
      if (modalState.user.id === currentUser?.id) {
        await refreshProfile().catch(() => undefined);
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
      await usersApi.updateStatus(record.id, nextStatus);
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

  const columns: ColumnsType<IUserProfile> = [
    {
      title: 'Họ tên',
      dataIndex: 'fullName',
      key: 'fullName',
      render: (fullName: string, record) => (
        <div className="flex flex-col gap-0.5">
          <span className="font-medium text-[#2B2118]">{fullName}</span>
          {record.mustChangePassword && (
            <span className="text-xs text-[#A35E2A]">
              Chờ đổi mật khẩu lần đầu
            </span>
          )}
        </div>
      ),
    },
    {
      title: 'Email',
      dataIndex: 'email',
      key: 'email',
    },
    {
      title: 'Số điện thoại',
      dataIndex: 'phone',
      key: 'phone',
      render: (phone: string | null) => phone || '—',
    },
    {
      title: 'Vai trò',
      dataIndex: 'roles',
      key: 'roles',
      render: (userRoles: IUserProfile['roles']) => (
        <Space size={[4, 4]} wrap>
          {userRoles.map((role) => (
            <Tag
              key={role.id}
              className="!m-0 !rounded-full !border-[#EAE6DF] !bg-[#FAF8F5] !text-[#63432D]"
            >
              {role.displayName}
            </Tag>
          ))}
        </Space>
      ),
    },
    {
      title: 'Trạng thái',
      dataIndex: 'accountStatus',
      key: 'accountStatus',
      render: (status: AccountStatusEnum) =>
        status === AccountStatusEnum.ACTIVE ? (
          <Tag color="green" className="!m-0 !rounded-full">
            Đang hoạt động
          </Tag>
        ) : (
          <Tag color="red" className="!m-0 !rounded-full">
            Đã khóa
          </Tag>
        ),
    },
    {
      title: 'Hành động',
      key: 'actions',
      render: (_, record) => {
        const isSelf = record.id === currentUser?.id;
        const isActive = record.accountStatus === AccountStatusEnum.ACTIVE;

        return (
          <Space size="small" wrap>
            <PermissionGuard
              requiredPermissions={[PermissionCodeEnum.UPDATE_USER]}
            >
              <Button
                size="small"
                icon={<EditOutlined />}
                onClick={() => setModalState({ type: 'edit', user: record })}
              >
                Sửa
              </Button>
            </PermissionGuard>

            <PermissionGuard
              requiredPermissions={[PermissionCodeEnum.ASSIGN_USER_ROLE]}
            >
              <Button
                size="small"
                icon={<SafetyOutlined />}
                onClick={() => setModalState({ type: 'roles', user: record })}
              >
                Vai trò
              </Button>
            </PermissionGuard>

            <PermissionGuard
              requiredPermissions={[PermissionCodeEnum.RESET_USER_PASSWORD]}
            >
              <Button
                size="small"
                icon={<KeyOutlined />}
                onClick={() =>
                  setModalState({ type: 'resetPassword', user: record })
                }
              >
                Đặt lại MK
              </Button>
            </PermissionGuard>

            {!isSelf && (
              <PermissionGuard
                requiredPermissions={[PermissionCodeEnum.DISABLE_USER]}
              >
                <Popconfirm
                  title={isActive ? 'Khóa tài khoản' : 'Mở khóa tài khoản'}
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
                  <Button
                    size="small"
                    danger={isActive}
                    icon={isActive ? <LockOutlined /> : <UnlockOutlined />}
                  >
                    {isActive ? 'Khóa' : 'Mở khóa'}
                  </Button>
                </Popconfirm>
              </PermissionGuard>
            )}
          </Space>
        );
      },
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-2xl border border-[#EAE6DF] bg-white p-4 md:p-5 shadow-xs">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-1 flex-wrap items-center gap-3">
            <Input
              allowClear
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              prefix={<SearchOutlined className="text-[#8C837A]" />}
              placeholder="Họ tên hoặc email..."
              className="sm:max-w-xs !rounded-xl"
            />

            <Select
              value={statusFilter ?? 'ALL'}
              onChange={(value) => {
                setPage(1);
                setStatusFilter(
                  value === 'ALL' ? undefined : (value as AccountStatusEnum)
                );
              }}
              className="min-w-[170px]"
              options={[
                { label: 'Tất cả', value: 'ALL' },
                { label: 'Đang hoạt động', value: AccountStatusEnum.ACTIVE },
                { label: 'Đã khóa', value: AccountStatusEnum.INACTIVE },
              ]}
            />
          </div>

          <PermissionGuard
            requiredPermissions={[PermissionCodeEnum.CREATE_USER]}
          >
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => setModalState({ type: 'create' })}
              className="!rounded-xl !bg-[#63432D] !font-semibold hover:!bg-[#523623]"
            >
              Tạo nhân viên
            </Button>
          </PermissionGuard>
        </div>

        {loadError && (
          <div className="mb-4">
            <Alert type="error" showIcon title={loadError} />
          </div>
        )}

        <Table<IUserProfile>
          rowKey="id"
          columns={columns}
          dataSource={users}
          loading={isLoading}
          scroll={{ x: 860 }}
          pagination={{
            current: page,
            pageSize: limit,
            total,
            showSizeChanger: true,
            onChange: (nextPage, nextPageSize) => {
              setPage(nextPage);
              setLimit(nextPageSize);
            },
          }}
        />
      </div>

      {/* Create User Modal */}
      <Modal
        open={modalState?.type === 'create'}
        title="Tạo nhân viên mới"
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
