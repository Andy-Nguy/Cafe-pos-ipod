import { LockOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import { useNavigate } from 'react-router-dom';

/**
 * Stitch-styled 403 Forbidden page directing users back to their permitted home route.
 */
export function ForbiddenPage() {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl border border-[#EAE6DF] bg-white p-8 text-center shadow-sm">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FAF8F5] text-[#63432D] border border-[#EAE6DF]">
          <LockOutlined className="text-2xl" />
        </div>
        <div className="text-xs font-bold uppercase tracking-widest text-[#63432D]">
          Lỗi 403
        </div>
        <h1 className="mt-1 text-xl font-bold text-[#2B2118]">
          Bạn không có quyền truy cập trang này
        </h1>
        <p className="mt-2 text-sm text-[#6E655E]">
          Tài khoản của bạn hiện chưa được cấp quyền cho chức năng này. Vui lòng
          liên hệ quản lý nếu cần bổ sung quyền.
        </p>

        <Button
          type="primary"
          size="large"
          onClick={() => navigate('/', { replace: true })}
          className="mt-6 !rounded-xl !bg-[#63432D] !px-6 !font-semibold hover:!bg-[#523623]"
        >
          Quay về trang chính
        </Button>
      </div>
    </div>
  );
}
