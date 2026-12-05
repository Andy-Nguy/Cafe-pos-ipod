import { CoffeeOutlined } from '@ant-design/icons';
import { useAuth } from '../contexts/AuthContext';

/**
 * Sprint 1 placeholder screen for the POS workspace prior to Sprint 3 implementation.
 */
export function PosPlaceholderPage() {
  const { user } = useAuth();

  const rolesSummary =
    user?.roles && user.roles.length > 0
      ? user.roles.map((role) => role.displayName).join(', ')
      : 'Nhân viên';

  return (
    <div className="w-full max-w-lg rounded-2xl border border-[#EAE6DF] bg-white p-8 text-center shadow-sm">
      <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#63432D] text-white">
        <CoffeeOutlined className="text-2xl" />
      </div>
      <h1 className="text-xl font-bold text-[#2B2118]">
        Màn hình bán hàng POS sẽ được mở ở Sprint 3
      </h1>
      <p className="mt-2 text-sm text-[#6E655E]">
        Phiên làm việc hiện tại đã được xác thực. Vui lòng sử dụng menu quản trị
        (nếu được phân quyền) hoặc đăng xuất khi kết thúc ca.
      </p>

      <div className="mt-6 rounded-xl border border-[#EAE6DF] bg-[#FAF8F5] px-4 py-3 text-left text-sm">
        <div className="flex items-center justify-between gap-2 py-1">
          <span className="text-[#6E655E]">Nhân viên:</span>
          <span className="font-semibold text-[#2B2118]">
            {user?.fullName ?? '—'}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2 py-1">
          <span className="text-[#6E655E]">Vai trò hiện tại:</span>
          <span className="font-semibold text-[#63432D]">{rolesSummary}</span>
        </div>
      </div>
    </div>
  );
}
