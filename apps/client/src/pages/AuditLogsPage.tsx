import { useEffect, useState } from 'react';
import { EyeOutlined, ReloadOutlined } from '@ant-design/icons';
import type { IAuditLogItem } from '@ipos/shared';
import { Alert, Button, Modal, Select, Table, Tag } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { getApiErrorMessage } from '../services/api.service';
import { auditLogsApi } from '../services/audit-logs.service';
import { EmployeesSectionTabs } from '../components/common/EmployeesSectionTabs';

const AUDIT_DATE_FORMATTER = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  dateStyle: 'short',
  timeStyle: 'medium',
});

const ACTION_OPTIONS = [
  { label: 'AUTH_CHANGE_PASSWORD', value: 'AUTH_CHANGE_PASSWORD' },
  { label: 'USER_CREATE', value: 'USER_CREATE' },
  { label: 'USER_UPDATE', value: 'USER_UPDATE' },
  { label: 'USER_STATUS_CHANGE', value: 'USER_STATUS_CHANGE' },
  { label: 'USER_ROLE_ASSIGN', value: 'USER_ROLE_ASSIGN' },
  { label: 'USER_RESET_PASSWORD', value: 'USER_RESET_PASSWORD' },
  { label: 'ROLE_CREATE', value: 'ROLE_CREATE' },
  { label: 'ROLE_UPDATE', value: 'ROLE_UPDATE' },
  { label: 'ROLE_DELETE', value: 'ROLE_DELETE' },
  { label: 'ROLE_PERMISSION_UPDATE', value: 'ROLE_PERMISSION_UPDATE' },
  { label: 'ROLE_MEMBER_ASSIGN', value: 'ROLE_MEMBER_ASSIGN' },
];

const ENTITY_TYPE_OPTIONS = [
  { label: 'profile', value: 'profile' },
  { label: 'role', value: 'role' },
];

function formatAuditTimestamp(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return isoString;
  }
  return AUDIT_DATE_FORMATTER.format(date);
}

function formatJsonBlock(value: Record<string, unknown> | null): string {
  if (!value) {
    return 'null';
  }
  return JSON.stringify(value, null, 2);
}

/**
 * Audit logs viewer with action/entityType filters, server pagination, Asia/Ho_Chi_Minh timestamps, and JSON diff modal.
 */
export function AuditLogsPage() {
  const [logs, setLogs] = useState<IAuditLogItem[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [page, setPage] = useState<number>(1);
  const [limit, setLimit] = useState<number>(20);
  const [actionFilter, setActionFilter] = useState<string | undefined>(
    undefined
  );
  const [entityTypeFilter, setEntityTypeFilter] = useState<string | undefined>(
    undefined
  );
  const [reloadTick, setReloadTick] = useState<number>(0);

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedLog, setSelectedLog] = useState<IAuditLogItem | null>(null);

  useEffect(() => {
    let ignore = false;

    async function loadAuditLogs(): Promise<void> {
      setIsLoading(true);
      setLoadError(null);
      try {
        const res = await auditLogsApi.findAll({
          page,
          limit,
          action: actionFilter,
          entityType: entityTypeFilter,
        });
        if (ignore) {
          return;
        }
        setLogs(res.items);
        setTotal(res.total);
      } catch (error) {
        if (!ignore) {
          const msg = getApiErrorMessage(
            error,
            'Không thể tải nhật ký hệ thống'
          );
          setLoadError(msg);
        }
      } finally {
        if (!ignore) {
          setIsLoading(false);
        }
      }
    }

    void loadAuditLogs();

    return () => {
      ignore = true;
    };
  }, [page, limit, actionFilter, entityTypeFilter, reloadTick]);

  const columns: ColumnsType<IAuditLogItem> = [
    {
      title: 'Thời gian',
      dataIndex: 'createdAt',
      key: 'createdAt',
      width: 180,
      render: (createdAt: string) => (
        <span className="text-xs text-[#5C544D]">
          {formatAuditTimestamp(createdAt)}
        </span>
      ),
    },
    {
      title: 'Người thực hiện',
      dataIndex: 'actor',
      key: 'actor',
      render: (actor: IAuditLogItem['actor']) =>
        actor ? (
          <div className="flex flex-col">
            <span className="font-medium text-[#2B2118]">{actor.fullName}</span>
            <span className="text-xs text-[#6E655E]">{actor.email}</span>
          </div>
        ) : (
          <span className="text-xs text-[#6E655E]">Hệ thống</span>
        ),
    },
    {
      title: 'Hành động',
      dataIndex: 'action',
      key: 'action',
      render: (action: string) => (
        <Tag className="!m-0 !rounded-full !border-[#EAE6DF] !bg-[#FAF8F5] !font-mono !text-xs !text-[#63432D]">
          {action}
        </Tag>
      ),
    },
    {
      title: 'Đối tượng',
      key: 'entity',
      render: (_, record) => (
        <span className="text-xs text-[#5C544D]">
          {record.entityType} #{record.entityId}
        </span>
      ),
    },
    {
      title: 'Tóm tắt',
      dataIndex: 'summary',
      key: 'summary',
    },
    {
      title: 'IP',
      dataIndex: 'ipAddress',
      key: 'ipAddress',
      width: 120,
      render: (ip: string | null) => ip || '—',
    },
    {
      title: 'Chi tiết',
      key: 'details',
      width: 110,
      render: (_, record) => (
        <Button
          size="small"
          icon={<EyeOutlined />}
          onClick={() => setSelectedLog(record)}
        >
          Chi tiết
        </Button>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-gutter-lg">
      <div className="flex flex-wrap items-center justify-between gap-gutter-md">
        <div>
          <h1 className="m-0 font-page text-page-heading text-on-surface">
            Nhật ký hệ thống
          </h1>
          <p className="m-0 mt-0.5 font-caption text-caption text-secondary-text">
            Tra cứu lịch sử thao tác quản trị tài khoản và phân quyền
          </p>
        </div>
        <EmployeesSectionTabs />
      </div>

      <div className="rounded-md border border-border-default bg-surface p-4 md:p-5 shadow-xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <Select
              allowClear
              showSearch
              value={actionFilter}
              onChange={(value) => {
                setPage(1);
                setActionFilter(value);
              }}
              placeholder="Lọc theo hành động"
              className="min-w-[230px]"
              options={ACTION_OPTIONS}
            />

            <Select
              allowClear
              value={entityTypeFilter}
              onChange={(value) => {
                setPage(1);
                setEntityTypeFilter(value);
              }}
              placeholder="Loại đối tượng"
              className="min-w-[160px]"
              options={ENTITY_TYPE_OPTIONS}
            />
          </div>

          <Button
            icon={<ReloadOutlined />}
            onClick={() => setReloadTick((prev) => prev + 1)}
            className="!rounded-xl !border-[#EAE6DF]"
          >
            Làm mới
          </Button>
        </div>

        {loadError && (
          <div className="mb-4">
            <Alert type="error" showIcon title={loadError} />
          </div>
        )}

        <Table<IAuditLogItem>
          rowKey="id"
          columns={columns}
          dataSource={logs}
          loading={isLoading}
          scroll={{ x: 900 }}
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

      <Modal
        open={Boolean(selectedLog)}
        title={
          selectedLog
            ? `Chi tiết nhật ký #${selectedLog.id}`
            : 'Chi tiết nhật ký'
        }
        width={760}
        footer={[
          <Button key="close" onClick={() => setSelectedLog(null)}>
            Đóng
          </Button>,
        ]}
        destroyOnHidden
        onCancel={() => setSelectedLog(null)}
      >
        {selectedLog && (
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-1 gap-2 rounded-xl border border-[#EAE6DF] bg-[#FAF8F5] p-3 text-sm sm:grid-cols-2">
              <div>
                <span className="text-[#6E655E]">Hành động: </span>
                <span className="font-semibold text-[#2B2118]">
                  {selectedLog.action}
                </span>
              </div>
              <div>
                <span className="text-[#6E655E]">Thời gian: </span>
                <span className="font-medium text-[#2B2118]">
                  {formatAuditTimestamp(selectedLog.createdAt)}
                </span>
              </div>
              <div>
                <span className="text-[#6E655E]">Người thực hiện: </span>
                <span className="font-medium text-[#2B2118]">
                  {selectedLog.actor
                    ? `${selectedLog.actor.fullName} (${selectedLog.actor.email})`
                    : 'Hệ thống'}
                </span>
              </div>
              <div>
                <span className="text-[#6E655E]">Đối tượng: </span>
                <span className="font-medium text-[#2B2118]">
                  {selectedLog.entityType} #{selectedLog.entityId}
                </span>
              </div>
              <div className="sm:col-span-2">
                <span className="text-[#6E655E]">Tóm tắt: </span>
                <span className="text-[#2B2118]">{selectedLog.summary}</span>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <div className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-[#6E655E]">
                  Trước thay đổi (beforeJson)
                </div>
                <pre className="max-h-72 overflow-auto rounded-xl border border-[#EAE6DF] bg-[#FCFAF7] p-3 text-xs text-[#2B2118]">
                  {formatJsonBlock(selectedLog.beforeJson)}
                </pre>
              </div>

              <div>
                <div className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-[#6E655E]">
                  Sau thay đổi (afterJson)
                </div>
                <pre className="max-h-72 overflow-auto rounded-xl border border-[#EAE6DF] bg-[#FCFAF7] p-3 text-xs text-[#2B2118]">
                  {formatJsonBlock(selectedLog.afterJson)}
                </pre>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
