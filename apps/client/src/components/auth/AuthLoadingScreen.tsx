import { Spin } from 'antd';

/**
 * Full-screen Stitch-themed loading indicator shown during session hydration.
 */
export function AuthLoadingScreen() {
  return (
    <div
      className="min-h-screen bg-[#FAF8F5] flex items-center justify-center"
      role="status"
      aria-label="Đang tải phiên đăng nhập"
    >
      <Spin size="large" />
    </div>
  );
}
