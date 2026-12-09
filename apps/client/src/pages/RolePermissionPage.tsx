import { useEffect, useMemo, useState } from 'react';
import {
  DeleteOutlined,
  EditOutlined,
  PlusOutlined,
  SaveOutlined,
  SearchOutlined,
  TeamOutlined,
} from '@ant-design/icons';
import {
  PermissionCodeEnum,
  type IPermissionInfo,
  type IRoleDetail,
  type IUserProfile,
} from '@ipos/shared';
import {
  Alert,
  App,
  Button,
  Checkbox,
  Empty,
  Form,
  Input,
  Modal,
  Popconfirm,
  Spin,
  Switch,
  Tag,
} from 'antd';
import { PermissionGuard } from '../components/auth/PermissionGuard';
import { EmployeesSectionTabs } from '../components/common/EmployeesSectionTabs';
import { useAuth } from '../contexts/AuthContext';
import { getApiErrorMessage } from '../services/api.service';
import { rolesApi } from '../services/roles.service';
import { usersApi } from '../services/users.service';

interface RoleFormValues {
  displayName: string;
  description?: string;
}

interface RoleFormModalBodyProps {
  initialValues?: RoleFormValues;
  submitLabel: string;
  isSubmitting: boolean;
  onSubmit: (values: RoleFormValues) => Promise<void>;
  onCancel: () => void;
}

function RoleFormModalBody({
  initialValues,
  submitLabel,
  isSubmitting,
  onSubmit,
  onCancel,
}: RoleFormModalBodyProps) {
  const [form] = Form.useForm<RoleFormValues>();

  return (
    <Form
      form={form}
      layout="vertical"
      initialValues={initialValues}
      requiredMark={false}
      onFinish={onSubmit}
    >
      <Form.Item
        label="Tên vai trò"
        name="displayName"
        rules={[
          { required: true, message: 'Vui lòng nhập tên vai trò' },
          { max: 100, message: 'Tên vai trò không được vượt quá 100 ký tự' },
        ]}
      >
        <Input placeholder="Ví dụ: Trưởng ca" />
      </Form.Item>

      <Form.Item
        label="Mô tả"
        name="description"
        rules={[{ max: 500, message: 'Mô tả không được vượt quá 500 ký tự' }]}
      >
        <Input.TextArea
          rows={3}
          placeholder="Mô tả ngắn gọn trách nhiệm của vai trò"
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
          {submitLabel}
        </Button>
      </div>
    </Form>
  );
}

interface RoleMembersModalBodyProps {
  role: IRoleDetail;
  currentUserId: string | undefined;
  canAssignMembers: boolean;
  onSuccess: () => Promise<void>;
  onClose: () => void;
}

function RoleMembersModalBody({
  role,
  currentUserId,
  canAssignMembers,
  onSuccess,
  onClose,
}: RoleMembersModalBodyProps) {
  const { message } = App.useApp();
  const [roleMembers, setRoleMembers] = useState<IUserProfile[]>([]);
  const [allUsers, setAllUsers] = useState<IUserProfile[]>([]);
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  useEffect(() => {
    let ignore = false;

    async function loadMembers(): Promise<void> {
      setIsLoading(true);
      setErrorText(null);
      try {
        const membersPromise = usersApi.findAll({
          roleId: role.id,
          limit: 100,
        });
        const allUsersPromise = canAssignMembers
          ? usersApi.findAll({ limit: 100 })
          : Promise.resolve(null);

        const [membersRes, allUsersRes] = await Promise.all([
          membersPromise,
          allUsersPromise,
        ]);

        if (ignore) {
          return;
        }

        const memberItems = membersRes.items;
        setRoleMembers(memberItems);
        setSelectedUserIds(memberItems.map((u) => u.id));
        setAllUsers(allUsersRes ? allUsersRes.items : memberItems);
      } catch (error) {
        if (!ignore) {
          setErrorText(
            getApiErrorMessage(error, 'Không thể tải danh sách thành viên')
          );
        }
      } finally {
        if (!ignore) {
          setIsLoading(false);
        }
      }
    }

    void loadMembers();

    return () => {
      ignore = true;
    };
  }, [role.id, canAssignMembers]);

  async function handleSaveMembers(): Promise<void> {
    setIsSaving(true);
    try {
      await rolesApi.assignMembers(role.id, selectedUserIds);
      message.success('Cập nhật thành viên vai trò thành công');
      await onSuccess();
      onClose();
    } catch (error) {
      message.error(getApiErrorMessage(error, 'Không thể cập nhật thành viên'));
    } finally {
      setIsSaving(false);
    }
  }

  if (isLoading) {
    return (
      <div className="flex justify-center py-8">
        <Spin />
      </div>
    );
  }

  if (errorText) {
    return <Alert type="error" showIcon title={errorText} />;
  }

  const displayUsers = canAssignMembers ? allUsers : roleMembers;

  if (displayUsers.length === 0) {
    return (
      <Empty description="Chưa có nhân viên nào thuộc vai trò này" />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {canAssignMembers ? (
        <Checkbox.Group
          value={selectedUserIds}
          onChange={(vals) => setSelectedUserIds(vals as string[])}
          className="flex flex-col gap-2 max-h-80 overflow-y-auto pr-1"
        >
          {displayUsers.map((member) => {
            const isSelf = member.id === currentUserId;
            return (
              <div
                key={member.id}
                className="flex items-center justify-between rounded-xl border border-[#EAE6DF] px-3 py-2"
              >
                <Checkbox value={member.id} disabled={isSelf}>
                  <div className="flex flex-col">
                    <span className="text-sm font-medium text-[#2B2118]">
                      {member.fullName}
                      {isSelf && (
                        <span className="ml-1.5 text-xs text-[#6E655E]">
                          (Bạn)
                        </span>
                      )}
                    </span>
                    <span className="text-xs text-[#6E655E]">
                      {member.email}
                    </span>
                  </div>
                </Checkbox>
              </div>
            );
          })}
        </Checkbox.Group>
      ) : (
        <div className="flex flex-col gap-2 max-h-80 overflow-y-auto">
          {roleMembers.map((member) => (
            <div
              key={member.id}
              className="flex items-center justify-between rounded-xl border border-[#EAE6DF] px-3 py-2"
            >
              <div>
                <div className="text-sm font-medium text-[#2B2118]">
                  {member.fullName}
                </div>
                <div className="text-xs text-[#6E655E]">{member.email}</div>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="flex justify-end gap-2 pt-2">
        <Button onClick={onClose}>Đóng</Button>
        {canAssignMembers && (
          <Button
            type="primary"
            loading={isSaving}
            onClick={handleSaveMembers}
            className="!bg-[#63432D] hover:!bg-[#523623]"
          >
            Lưu thành viên
          </Button>
        )}
      </div>
    </div>
  );
}

interface PermissionCategoryGroup {
  category: string;
  activeCount: number;
  totalCount: number;
  visibleItems: IPermissionInfo[];
}

/**
 * Stitch 2-column RBAC management page: role list on the left and categorized permission matrix on the right.
 */
export function RolePermissionPage() {
  const { message } = App.useApp();
  const { user, hasPermission, refreshProfile } = useAuth();

  const [roles, setRoles] = useState<IRoleDetail[]>([]);
  const [permissions, setPermissions] = useState<IPermissionInfo[]>([]);
  const [selectedRoleId, setSelectedRoleId] = useState<number | null>(null);
  const [draftCodes, setDraftCodes] = useState<PermissionCodeEnum[]>([]);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isSavingPermissions, setIsSavingPermissions] =
    useState<boolean>(false);
  const [isMutatingRole, setIsMutatingRole] = useState<boolean>(false);
  const [modalMode, setModalMode] = useState<
    'create' | 'edit' | 'members' | null
  >(null);

  useEffect(() => {
    let ignore = false;

    async function loadInitialData(): Promise<void> {
      setIsLoading(true);
      setLoadError(null);
      try {
        const [loadedRoles, loadedPermissions] = await Promise.all([
          rolesApi.findAll(),
          rolesApi.getPermissions(),
        ]);

        if (ignore) {
          return;
        }

        setRoles(loadedRoles);
        setPermissions(loadedPermissions);

        if (loadedRoles.length > 0) {
          setSelectedRoleId(loadedRoles[0].id);
          setDraftCodes([...loadedRoles[0].permissions]);
        }
      } catch (error) {
        if (!ignore) {
          setLoadError(
            getApiErrorMessage(error, 'Không thể tải dữ liệu phân quyền')
          );
        }
      } finally {
        if (!ignore) {
          setIsLoading(false);
        }
      }
    }

    void loadInitialData();

    return () => {
      ignore = true;
    };
  }, []);

  const selectedRole = useMemo(
    () => roles.find((role) => role.id === selectedRoleId) ?? null,
    [roles, selectedRoleId]
  );

  const draftSet = useMemo(() => new Set<string>(draftCodes), [draftCodes]);

  const hasUnsavedChanges = useMemo(() => {
    if (!selectedRole) {
      return false;
    }
    const savedSet = new Set<string>(selectedRole.permissions);
    if (draftSet.size !== savedSet.size) {
      return true;
    }
    for (const code of draftSet) {
      if (!savedSet.has(code)) {
        return true;
      }
    }
    return false;
  }, [selectedRole, draftSet]);

  const groupedCategories = useMemo<PermissionCategoryGroup[]>(() => {
    const map = new Map<string, IPermissionInfo[]>();
    for (const permission of permissions) {
      const existing = map.get(permission.category);
      if (existing) {
        existing.push(permission);
      } else {
        map.set(permission.category, [permission]);
      }
    }

    const normalizedQuery = searchQuery.trim().toLowerCase();
    const groups: PermissionCategoryGroup[] = [];

    for (const [category, items] of map.entries()) {
      const activeCount = items.filter((item) =>
        draftSet.has(item.code)
      ).length;
      const visibleItems = normalizedQuery
        ? items.filter((item) => {
            const nameMatch = item.displayName
              .toLowerCase()
              .includes(normalizedQuery);
            const codeMatch = String(item.code)
              .toLowerCase()
              .includes(normalizedQuery);
            const descMatch = (item.description ?? '')
              .toLowerCase()
              .includes(normalizedQuery);
            return nameMatch || codeMatch || descMatch;
          })
        : items;

      if (visibleItems.length > 0) {
        groups.push({
          category,
          activeCount,
          totalCount: items.length,
          visibleItems,
        });
      }
    }

    return groups;
  }, [permissions, draftSet, searchQuery]);

  const canEditPermissions = hasPermission([
    PermissionCodeEnum.ASSIGN_ROLE_PERMISSIONS,
  ]);
  const canAssignMembers = hasPermission([PermissionCodeEnum.ASSIGN_USER_ROLE]);

  async function reloadRoles(preferredRoleId?: number): Promise<void> {
    const nextRoles = await rolesApi.findAll();
    setRoles(nextRoles);

    const targetId = preferredRoleId ?? selectedRoleId;
    const nextSelected =
      nextRoles.find((role) => role.id === targetId) ?? nextRoles[0] ?? null;

    setSelectedRoleId(nextSelected ? nextSelected.id : null);
    setDraftCodes(nextSelected ? [...nextSelected.permissions] : []);
  }

  function handleSelectRole(role: IRoleDetail): void {
    setSelectedRoleId(role.id);
    setDraftCodes([...role.permissions]);
  }

  function handleTogglePermission(
    code: PermissionCodeEnum,
    checked: boolean
  ): void {
    setDraftCodes((prev) => {
      if (checked) {
        return prev.includes(code) ? prev : [...prev, code];
      }
      return prev.filter((item) => item !== code);
    });
  }

  async function handleSavePermissions(): Promise<void> {
    if (!selectedRole) {
      return;
    }

    setIsSavingPermissions(true);
    try {
      const updatedRole = await rolesApi.assignPermissions(
        selectedRole.id,
        draftCodes
      );
      setRoles((prev) =>
        prev.map((role) => (role.id === updatedRole.id ? updatedRole : role))
      );
      setDraftCodes([...updatedRole.permissions]);
      if (user?.roles.some((role) => role.id === selectedRole.id)) {
        await refreshProfile().catch(() => undefined);
      }
      message.success('Cập nhật phân quyền thành công');
    } catch (error) {
      message.error(
        getApiErrorMessage(error, 'Không thể lưu thay đổi phân quyền')
      );
    } finally {
      setIsSavingPermissions(false);
    }
  }

  async function handleCreateRole(values: RoleFormValues): Promise<void> {
    setIsMutatingRole(true);
    try {
      const created = await rolesApi.create({
        displayName: values.displayName.trim(),
        description: values.description?.trim() || null,
      });
      message.success('Tạo vai trò mới thành công');
      setModalMode(null);
      await reloadRoles(created.id);
    } catch (error) {
      message.error(getApiErrorMessage(error, 'Không thể tạo vai trò'));
    } finally {
      setIsMutatingRole(false);
    }
  }

  async function handleUpdateRole(values: RoleFormValues): Promise<void> {
    if (!selectedRole) {
      return;
    }

    setIsMutatingRole(true);
    try {
      const updated = await rolesApi.update(selectedRole.id, {
        displayName: values.displayName.trim(),
        description: values.description?.trim() || null,
      });
      setRoles((prev) =>
        prev.map((role) => (role.id === updated.id ? updated : role))
      );
      if (user?.roles.some((role) => role.id === selectedRole.id)) {
        await refreshProfile().catch(() => undefined);
      }
      message.success('Cập nhật vai trò thành công');
      setModalMode(null);
    } catch (error) {
      message.error(getApiErrorMessage(error, 'Không thể cập nhật vai trò'));
    } finally {
      setIsMutatingRole(false);
    }
  }

  async function handleDeleteRole(): Promise<void> {
    if (!selectedRole || selectedRole.isSystem) {
      return;
    }

    setIsMutatingRole(true);
    try {
      await rolesApi.remove(selectedRole.id);
      message.success('Xóa vai trò thành công');
      await reloadRoles();
    } catch (error) {
      message.error(getApiErrorMessage(error, 'Không thể xóa vai trò'));
    } finally {
      setIsMutatingRole(false);
    }
  }

  if (isLoading) {
    return (
      <div className="flex min-h-[400px] items-center justify-center rounded-2xl border border-[#EAE6DF] bg-white">
        <Spin size="large" />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="rounded-2xl border border-[#EAE6DF] bg-white p-6">
        <Alert type="error" showIcon title={loadError} />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-gutter-lg">
      <div className="flex flex-wrap items-center justify-between gap-gutter-md">
        <div>
          <h1 className="m-0 font-page text-page-heading text-on-surface">
            Vai trò &amp; Phân quyền
          </h1>
          <p className="m-0 mt-0.5 font-caption text-caption text-secondary-text">
            Quản lý vai trò hệ thống, vai trò tùy chỉnh và ma trận quyền truy cập
          </p>
        </div>
        <EmployeesSectionTabs />
      </div>

      <div className="overflow-hidden rounded-md border border-border-default bg-surface shadow-xs">
        <div className="grid min-h-[560px] grid-cols-1 lg:grid-cols-[280px_1fr]">
          {/* Left panel: Roles list */}
          <aside
            aria-label="Danh sách vai trò"
            className="border-b border-[#EAE6DF] bg-[#FCFAF7] p-4 lg:border-r lg:border-b-0"
          >
            <div className="mb-3 flex items-center justify-between px-2">
              <span className="text-xs font-bold uppercase tracking-wider text-[#6E655E]">
                VAI TRÒ — {roles.length}
              </span>
            </div>

            <div className="flex flex-col gap-1.5">
              {roles.map((role) => {
                const isSelected = role.id === selectedRole?.id;
                return (
                  <button
                    key={role.id}
                    type="button"
                    onClick={() => handleSelectRole(role)}
                    className={[
                      'flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left text-sm transition-colors cursor-pointer',
                      isSelected
                        ? 'bg-[#FCEEE8] font-semibold text-[#63432D]'
                        : 'text-[#2B2118] hover:bg-[#FAF8F5]',
                    ].join(' ')}
                  >
                    <span className="truncate">{role.displayName}</span>
                    {role.isSystem && (
                      <Tag className="!m-0 shrink-0 !rounded-full !border-[#EAE6DF] !bg-white !px-2 !text-[11px] !text-[#6E655E]">
                        Hệ thống
                      </Tag>
                    )}
                  </button>
                );
              })}
            </div>
          </aside>

          {/* Right panel: Selected role & permission matrix */}
          <section className="flex flex-col gap-5 p-5 md:p-6">
            {selectedRole ? (
              <>
                <div className="flex flex-col justify-between gap-4 border-b border-[#EAE6DF] pb-4 xl:flex-row xl:items-start">
                  <div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h2 className="m-0 text-xl font-bold text-[#2B2118]">
                        {selectedRole.displayName}
                      </h2>
                      <Tag
                        className={[
                          '!m-0 !rounded-full !px-2.5 !py-0.5 !text-xs',
                          selectedRole.isSystem
                            ? '!border-[#EAE6DF] !bg-[#FAF8F5] !text-[#63432D]'
                            : '!border-[#E5C9B8] !bg-[#FCEEE8] !text-[#63432D]',
                        ].join(' ')}
                      >
                        {selectedRole.isSystem
                          ? 'Vai trò hệ thống'
                          : 'Vai trò tùy chỉnh'}
                      </Tag>
                      <span className="rounded-full bg-[#FAF8F5] px-2.5 py-0.5 text-xs font-medium text-[#6E655E]">
                        {draftCodes.length}/{permissions.length} đã bật
                      </span>
                    </div>
                    {selectedRole.description && (
                      <p className="mt-1.5 mb-0 text-sm text-[#6E655E]">
                        {selectedRole.description}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <PermissionGuard
                      requiredPermissions={[PermissionCodeEnum.VIEW_USER_LIST]}
                    >
                      <Button
                        icon={<TeamOutlined />}
                        onClick={() => setModalMode('members')}
                        className="!rounded-xl !border-[#EAE6DF]"
                      >
                        Thành viên ({selectedRole.memberCount ?? 0})
                      </Button>
                    </PermissionGuard>

                    <PermissionGuard
                      requiredPermissions={[PermissionCodeEnum.CREATE_ROLE]}
                    >
                      <Button
                        icon={<PlusOutlined />}
                        onClick={() => setModalMode('create')}
                        className="!rounded-xl !border-[#EAE6DF]"
                      >
                        Tạo vai trò
                      </Button>
                    </PermissionGuard>

                    <PermissionGuard
                      requiredPermissions={[PermissionCodeEnum.UPDATE_ROLE]}
                    >
                      <Button
                        icon={<EditOutlined />}
                        onClick={() => setModalMode('edit')}
                        className="!rounded-xl !border-[#EAE6DF]"
                      >
                        Chỉnh sửa
                      </Button>
                    </PermissionGuard>

                    {!selectedRole.isSystem && (
                      <PermissionGuard
                        requiredPermissions={[PermissionCodeEnum.DELETE_ROLE]}
                      >
                        <Popconfirm
                          title="Xóa vai trò"
                          description={`Bạn có chắc chắn muốn xóa vai trò "${selectedRole.displayName}"?`}
                          okText="Xóa"
                          cancelText="Hủy"
                          okButtonProps={{ danger: true, loading: isMutatingRole }}
                          onConfirm={handleDeleteRole}
                        >
                          <Button
                            danger
                            icon={<DeleteOutlined />}
                            className="!rounded-xl"
                          >
                            Xóa
                          </Button>
                        </Popconfirm>
                      </PermissionGuard>
                    )}
                  </div>
                </div>

                {/* Search & Save toolbar */}
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <Input
                    allowClear
                    value={searchQuery}
                    onChange={(event) => setSearchQuery(event.target.value)}
                    prefix={<SearchOutlined className="text-[#8C837A]" />}
                    placeholder="Tìm kiếm quyền..."
                    className="sm:max-w-xs !rounded-xl"
                  />

                  <PermissionGuard
                    requiredPermissions={[
                      PermissionCodeEnum.ASSIGN_ROLE_PERMISSIONS,
                    ]}
                  >
                    <Button
                      type="primary"
                      icon={<SaveOutlined />}
                      disabled={!hasUnsavedChanges || isSavingPermissions}
                      loading={isSavingPermissions}
                      onClick={handleSavePermissions}
                      className="!rounded-xl !bg-[#63432D] !px-5 !font-semibold hover:!bg-[#523623] disabled:!bg-[#E5DFD8] disabled:!text-[#8C837A]"
                    >
                      Lưu
                    </Button>
                  </PermissionGuard>
                </div>

                {/* Categorized permission switch matrix */}
                {groupedCategories.length === 0 ? (
                  <div className="py-12">
                    <Empty description="Không tìm thấy quyền phù hợp" />
                  </div>
                ) : (
                  <div className="flex flex-col gap-4">
                    {groupedCategories.map((group) => (
                      <div
                        key={group.category}
                        className="overflow-hidden rounded-xl border border-[#EAE6DF] bg-[#FCFAF7]"
                      >
                        <div className="flex items-center justify-between border-b border-[#EAE6DF] bg-[#FAF8F5] px-4 py-2.5">
                          <span className="text-sm font-semibold text-[#2B2118]">
                            {group.category}
                          </span>
                          <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold text-[#63432D] border border-[#EAE6DF]">
                            {group.activeCount}/{group.totalCount}
                          </span>
                        </div>

                        <div className="divide-y divide-[#EAE6DF] bg-white">
                          {group.visibleItems.map((permission) => (
                            <div
                              key={permission.code}
                              className="flex items-center justify-between gap-4 px-4 py-3"
                            >
                              <div className="min-w-0">
                                <div className="text-sm font-medium text-[#2B2118]">
                                  {permission.displayName}
                                </div>
                                {permission.description && (
                                  <div className="mt-0.5 text-xs text-[#6E655E]">
                                    {permission.description}
                                  </div>
                                )}
                              </div>

                              <Switch
                                aria-label={permission.displayName}
                                checked={draftSet.has(permission.code)}
                                disabled={!canEditPermissions}
                                onChange={(checked) =>
                                  handleTogglePermission(
                                    permission.code as PermissionCodeEnum,
                                    checked
                                  )
                                }
                              />
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <Empty description="Chưa có vai trò nào trong hệ thống" />
            )}
          </section>
        </div>
      </div>

      {/* Create Role Modal */}
      <Modal
        open={modalMode === 'create'}
        title="Tạo vai trò mới"
        footer={null}
        destroyOnHidden
        onCancel={() => setModalMode(null)}
      >
        <RoleFormModalBody
          submitLabel="Tạo vai trò"
          isSubmitting={isMutatingRole}
          onSubmit={handleCreateRole}
          onCancel={() => setModalMode(null)}
        />
      </Modal>

      {/* Edit Role Modal */}
      <Modal
        open={modalMode === 'edit' && Boolean(selectedRole)}
        title="Chỉnh sửa vai trò"
        footer={null}
        destroyOnHidden
        onCancel={() => setModalMode(null)}
      >
        {selectedRole && (
          <RoleFormModalBody
            initialValues={{
              displayName: selectedRole.displayName,
              description: selectedRole.description ?? '',
            }}
            submitLabel="Lưu thay đổi"
            isSubmitting={isMutatingRole}
            onSubmit={handleUpdateRole}
            onCancel={() => setModalMode(null)}
          />
        )}
      </Modal>

      {/* Role Members Modal */}
      <Modal
        open={modalMode === 'members' && Boolean(selectedRole)}
        title={
          selectedRole
            ? `Thành viên vai trò "${selectedRole.displayName}"`
            : 'Thành viên vai trò'
        }
        footer={null}
        destroyOnHidden
        onCancel={() => setModalMode(null)}
      >
        {selectedRole && (
          <RoleMembersModalBody
            role={selectedRole}
            currentUserId={user?.id}
            canAssignMembers={canAssignMembers}
            onSuccess={() => reloadRoles(selectedRole.id)}
            onClose={() => setModalMode(null)}
          />
        )}
      </Modal>
    </div>
  );
}
