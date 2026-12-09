import { useEffect, useMemo, useState } from 'react';
import {
  AccountStatusEnum,
  PermissionCodeEnum,
  type IPermissionInfo,
  type IUserProfile,
} from '@ipos/shared';
import { Alert, Button, Drawer, Empty, Spin, Tag } from 'antd';
import { PermissionGuard } from '../auth/PermissionGuard';
import { KeyIcon, ShieldCheckIcon } from '../common/LucideIcons';
import { getApiErrorMessage } from '../../services/api.service';
import { usersApi } from '../../services/users.service';

export interface EmployeeDetailDrawerProps {
  userId: string | null;
  fallbackUser: IUserProfile | null;
  currentUserId: string | undefined;
  permissionsCatalog: IPermissionInfo[];
  onClose: () => void;
  onEdit: (user: IUserProfile) => void;
  onAssignRoles: (user: IUserProfile) => void;
  onResetPassword: (user: IUserProfile) => void;
}

function getInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'NV';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

/**
 * Drawer displaying fresh employee details, assigned roles, and effective permissions
 * fetched via GET /api/v1/users/:id.
 */
export function EmployeeDetailDrawer({
  userId,
  fallbackUser,
  currentUserId,
  permissionsCatalog,
  onClose,
  onEdit,
  onAssignRoles,
  onResetPassword,
}: EmployeeDetailDrawerProps) {
  const [detail, setDetail] = useState<IUserProfile | null>(fallbackUser);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!userId) {
      setDetail(null);
      setLoadError(null);
      return;
    }

    let ignore = false;
    setDetail(fallbackUser);
    setIsLoading(true);
    setLoadError(null);

    async function fetchDetail(id: string): Promise<void> {
      try {
        const fresh = await usersApi.findOne(id);
        if (!ignore) {
          setDetail(fresh);
        }
      } catch (error) {
        if (!ignore) {
          setLoadError(
            getApiErrorMessage(error, 'Không thể tải chi tiết hồ sơ nhân viên')
          );
        }
      } finally {
        if (!ignore) {
          setIsLoading(false);
        }
      }
    }

    void fetchDetail(userId);

    return () => {
      ignore = true;
    };
  }, [userId, fallbackUser]);

  const permissionMap = useMemo(() => {
    const map = new Map<string, IPermissionInfo>();
    for (const perm of permissionsCatalog) {
      map.set(perm.code, perm);
    }
    return map;
  }, [permissionsCatalog]);

  const groupedPermissions = useMemo(() => {
    const codes = detail?.permissions ?? [];
    const groups = new Map<string, Array<{ code: string; label: string }>>();

    for (const code of codes) {
      const info = permissionMap.get(code);
      const category = info?.category ?? 'Quyền truy cập';
      const label = info?.displayName ?? code;
      const list = groups.get(category) ?? [];
      list.push({ code, label });
      groups.set(category, list);
    }

    return Array.from(groups.entries());
  }, [detail?.permissions, permissionMap]);

  const isSelf = detail?.id === currentUserId;
  const isActive = detail?.accountStatus === AccountStatusEnum.ACTIVE;

  return (
    <Drawer
      open={Boolean(userId)}
      onClose={onClose}
      title="Chi tiết hồ sơ nhân viên"
      size={520}
      destroyOnHidden
      styles={{
        body: { backgroundColor: '#F7F5F0', padding: 20 },
      }}
    >
      {isLoading && !detail ? (
        <div className="flex min-h-[260px] items-center justify-center">
          <Spin size="large" />
        </div>
      ) : (
        <div className="flex flex-col gap-gutter-lg">
          {loadError && (
            <Alert type="warning" showIcon title={loadError} />
          )}

          {detail && (
            <>
              {/* Profile Hero Card */}
              <div className="rounded-md border border-border-default bg-surface p-gutter-lg flex items-start gap-gutter-md">
                <div className="w-12 h-12 rounded-full bg-primary-95 text-primary border border-primary/20 flex items-center justify-center font-page text-section-heading shrink-0">
                  {getInitials(detail.fullName)}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="m-0 font-section text-section-heading text-on-surface truncate">
                      {detail.fullName}
                    </h3>
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-border-default bg-surface-bg px-2.5 py-0.5 font-label text-label-sm text-on-surface">
                      <span
                        className={
                          isActive
                            ? 'w-2 h-2 rounded-full bg-success'
                            : 'w-2 h-2 rounded-full bg-warning'
                        }
                        aria-hidden="true"
                      />
                      {isActive ? 'Đang hoạt động' : 'Tạm khóa'}
                    </span>
                  </div>
                  <p className="m-0 mt-0.5 font-body text-body-md text-secondary-text break-all">
                    {detail.email}
                  </p>
                  {detail.mustChangePassword && (
                    <span className="mt-2 inline-flex items-center rounded-full bg-primary-95 px-2.5 py-0.5 font-label text-label-sm text-primary">
                      Chờ đổi mật khẩu lần đầu
                    </span>
                  )}
                </div>
              </div>

              {/* Account Metadata */}
              <div className="rounded-md border border-border-default bg-surface p-gutter-lg flex flex-col gap-gutter-md">
                <div className="font-label text-caption uppercase tracking-wider text-secondary-text">
                  Thông tin tài khoản
                </div>
                <dl className="m-0 grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                  <div>
                    <dt className="font-caption text-label-sm text-secondary-text">
                      Số điện thoại
                    </dt>
                    <dd className="m-0 mt-0.5 font-label text-body-md text-on-surface tabular-nums">
                      {detail.phone || 'Chưa cập nhật'}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-caption text-label-sm text-secondary-text">
                      Mã định danh (UUID)
                    </dt>
                    <dd
                      title={detail.id}
                      className="m-0 mt-0.5 font-caption text-caption text-secondary-text truncate tabular-nums"
                    >
                      {detail.id}
                    </dd>
                  </div>
                </dl>
              </div>

              {/* Roles */}
              <div className="rounded-md border border-border-default bg-surface p-gutter-lg flex flex-col gap-gutter-sm">
                <div className="flex items-center justify-between">
                  <span className="font-label text-caption uppercase tracking-wider text-secondary-text">
                    Vai trò được gán ({detail.roles.length})
                  </span>
                </div>
                {detail.roles.length === 0 ? (
                  <p className="m-0 font-caption text-caption text-secondary-text">
                    Chưa được gán vai trò nào.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {detail.roles.map((role) => (
                      <Tag
                        key={role.id}
                        className={
                          role.isSystem
                            ? '!m-0 !rounded-full !border-primary/20 !bg-primary-95 !px-3 !py-0.5 !font-medium !text-primary'
                            : '!m-0 !rounded-full !border-border-default !bg-secondary-surface !px-3 !py-0.5 !font-medium !text-on-surface'
                        }
                      >
                        {role.displayName}
                        {role.isSystem ? ' · Hệ thống' : ''}
                      </Tag>
                    ))}
                  </div>
                )}
              </div>

              {/* Effective Permissions */}
              <div className="rounded-md border border-border-default bg-surface p-gutter-lg flex flex-col gap-gutter-md">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 font-label text-caption uppercase tracking-wider text-secondary-text">
                    <ShieldCheckIcon
                      className="w-4 h-4 text-primary"
                      aria-hidden="true"
                    />
                    Quyền truy cập hiệu lực ({detail.permissions.length})
                  </span>
                  {isLoading && <Spin size="small" />}
                </div>

                {groupedPermissions.length === 0 ? (
                  <Empty
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                    description="Tài khoản chưa có quyền quản trị nào (chỉ truy cập màn hình POS)"
                  />
                ) : (
                  <div className="flex flex-col gap-gutter-md">
                    {groupedPermissions.map(([category, perms]) => (
                      <div
                        key={category}
                        className="rounded-[8px] border border-border-default bg-surface-bg p-gutter-md"
                      >
                        <div className="mb-2 font-label text-label-sm text-secondary-text">
                          {category} ({perms.length})
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {perms.map((perm) => (
                            <span
                              key={perm.code}
                              title={perm.code}
                              className="inline-flex items-center rounded-full border border-border-default bg-surface px-2.5 py-0.5 font-caption text-label-sm text-on-surface"
                            >
                              {perm.label}
                            </span>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Quick Actions */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <PermissionGuard
                  requiredPermissions={[PermissionCodeEnum.UPDATE_USER]}
                >
                  <Button
                    type="primary"
                    onClick={() => onEdit(detail)}
                    className="!bg-primary hover:!bg-sidebar-active"
                  >
                    Chỉnh sửa thông tin
                  </Button>
                </PermissionGuard>

                {!isSelf && (
                  <PermissionGuard
                    requiredPermissions={[PermissionCodeEnum.ASSIGN_USER_ROLE]}
                  >
                    <Button onClick={() => onAssignRoles(detail)}>
                      Gán vai trò
                    </Button>
                  </PermissionGuard>
                )}

                <PermissionGuard
                  requiredPermissions={[PermissionCodeEnum.RESET_USER_PASSWORD]}
                >
                  <Button
                    icon={<KeyIcon className="w-3.5 h-3.5 inline" />}
                    onClick={() => onResetPassword(detail)}
                  >
                    Đặt lại mật khẩu
                  </Button>
                </PermissionGuard>
              </div>
            </>
          )}
        </div>
      )}
    </Drawer>
  );
}
