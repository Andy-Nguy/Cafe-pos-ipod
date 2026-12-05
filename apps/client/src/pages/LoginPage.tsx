import { useEffect, useState } from 'react';
import { LockOutlined, MailOutlined } from '@ant-design/icons';
import { Alert, Button, Form, Input, Modal } from 'antd';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import {
  BrandHeaderMark,
  OnlineStatusBadge,
} from '../components/common/BrandHeaderMark';
import { useAuth } from '../contexts/AuthContext';
import { getApiErrorMessage } from '../services/api.service';
import { authApi } from '../services/auth.service';

interface LoginFormValues {
  email: string;
  password: string;
}

interface ChangePasswordFormValues {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

interface LocationStateWithFrom {
  from?: {
    pathname?: string;
    search?: string;
  };
}

function resolveDestinationPath(state: unknown): string {
  const from = (state as LocationStateWithFrom | null)?.from;
  if (!from?.pathname || from.pathname === '/login') {
    return '/';
  }
  return `${from.pathname}${from.search ?? ''}`;
}

/**
 * Stitch-styled staff login page with forced first-login password change flow.
 */
export function LoginPage() {
  const { isAuthenticated, isLoading, login, setSession } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [loginForm] = Form.useForm<LoginFormValues>();

  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [isHandlingLogin, setIsHandlingLogin] = useState<boolean>(false);
  const [pendingPasswordChange, setPendingPasswordChange] =
    useState<boolean>(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [isUpdatingPassword, setIsUpdatingPassword] = useState<boolean>(false);

  const fromPath = resolveDestinationPath(location.state);

  useEffect(() => {
    let ignore = false;

    async function checkApiHealth(): Promise<void> {
      try {
        const health = await authApi.getHealth();
        if (!ignore) {
          setIsOnline(health.status === 'ok');
        }
      } catch {
        if (!ignore) {
          setIsOnline(false);
        }
      }
    }

    void checkApiHealth();

    return () => {
      ignore = true;
    };
  }, []);

  if (
    isAuthenticated &&
    !isLoading &&
    !pendingPasswordChange &&
    !isHandlingLogin
  ) {
    return <Navigate to={fromPath} replace />;
  }

  async function handleLoginSubmit(values: LoginFormValues): Promise<void> {
    setLoginError(null);
    setIsSubmitting(true);
    setIsHandlingLogin(true);

    try {
      const loggedInUser = await login(values.email.trim(), values.password);

      if (loggedInUser.mustChangePassword) {
        setPasswordError(null);
        setPendingPasswordChange(true);
        setIsHandlingLogin(false);
        return;
      }

      setIsHandlingLogin(false);
      navigate(fromPath, { replace: true });
    } catch (error) {
      setIsHandlingLogin(false);
      setLoginError(
        getApiErrorMessage(error, 'Đăng nhập thất bại, vui lòng thử lại')
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleChangePasswordSubmit(
    values: ChangePasswordFormValues
  ): Promise<void> {
    setPasswordError(null);
    setIsUpdatingPassword(true);

    try {
      const response = await authApi.changePassword({
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
      });
      setSession(response.accessToken, response.user);
      setPendingPasswordChange(false);
      navigate(fromPath, { replace: true });
    } catch (error) {
      setPasswordError(
        getApiErrorMessage(error, 'Không thể đổi mật khẩu, vui lòng thử lại')
      );
    } finally {
      setIsUpdatingPassword(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#FAF8F5] flex flex-col">
      <header className="w-full border-b border-[#EAE6DF] bg-white/80 backdrop-blur-xs">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-3.5">
          <BrandHeaderMark />
          <OnlineStatusBadge isOnline={isOnline} />
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-10">
        <div className="w-full max-w-md rounded-2xl border border-[#EAE6DF] bg-white p-8 shadow-sm">
          <div className="mb-6 text-center">
            <h1 className="text-2xl font-bold text-[#2B2118]">
              Đăng nhập nhân viên
            </h1>
            <p className="mt-1.5 text-sm text-[#6E655E]">
              Đăng nhập bằng tài khoản nội bộ để bắt đầu ca làm việc
            </p>
          </div>

          {loginError && (
            <div className="mb-5">
              <Alert type="error" showIcon title={loginError} />
            </div>
          )}

          <Form
            form={loginForm}
            layout="vertical"
            requiredMark={false}
            onFinish={handleLoginSubmit}
            autoComplete="off"
          >
            <Form.Item
              label={
                <span className="font-medium text-[#2B2118]">Email</span>
              }
              name="email"
              rules={[
                { required: true, message: 'Vui lòng nhập email' },
                { type: 'email', message: 'Email không đúng định dạng' },
              ]}
            >
              <Input
                size="large"
                prefix={<MailOutlined className="text-[#6E655E]" />}
                placeholder="nhanvien@novapos.vn"
              />
            </Form.Item>

            <Form.Item
              label={
                <span className="font-medium text-[#2B2118]">Mật khẩu</span>
              }
              name="password"
              rules={[{ required: true, message: 'Vui lòng nhập mật khẩu' }]}
            >
              <Input.Password
                size="large"
                prefix={<LockOutlined className="text-[#6E655E]" />}
                placeholder="Nhập mật khẩu"
              />
            </Form.Item>

            <Form.Item className="mb-0 mt-6">
              <Button
                type="primary"
                htmlType="submit"
                size="large"
                block
                loading={isSubmitting}
                className="!h-11 !rounded-xl !bg-[#63432D] !font-semibold hover:!bg-[#523623]"
              >
                Đăng nhập
              </Button>
            </Form.Item>
          </Form>
        </div>
      </main>

      <footer className="py-4 text-center text-xs text-[#6E655E]">
        NOVA POS · Hệ thống quản lý vận hành quán cà phê
      </footer>

      <Modal
        open={pendingPasswordChange}
        title="Đổi mật khẩu lần đầu"
        closable={false}
        mask={{ closable: false }}
        keyboard={false}
        footer={null}
        destroyOnHidden
      >
        <p className="mb-4 text-sm text-[#6E655E]">
          Tài khoản của bạn yêu cầu đổi mật khẩu trước khi tiếp tục sử dụng hệ
          thống.
        </p>

        {passwordError && (
          <div className="mb-4">
            <Alert type="error" showIcon title={passwordError} />
          </div>
        )}

        <Form
          layout="vertical"
          requiredMark={false}
          onFinish={handleChangePasswordSubmit}
        >
          <Form.Item
            label="Mật khẩu hiện tại"
            name="currentPassword"
            rules={[
              { required: true, message: 'Vui lòng nhập mật khẩu hiện tại' },
            ]}
          >
            <Input.Password placeholder="Nhập mật khẩu hiện tại" />
          </Form.Item>

          <Form.Item
            label="Mật khẩu mới"
            name="newPassword"
            rules={[
              { required: true, message: 'Vui lòng nhập mật khẩu mới' },
              { min: 8, message: 'Mật khẩu mới phải có ít nhất 8 ký tự' },
              { max: 128, message: 'Mật khẩu mới không vượt quá 128 ký tự' },
            ]}
          >
            <Input.Password placeholder="Tối thiểu 8 ký tự" />
          </Form.Item>

          <Form.Item
            label="Xác nhận mật khẩu mới"
            name="confirmPassword"
            dependencies={['newPassword']}
            rules={[
              { required: true, message: 'Vui lòng xác nhận mật khẩu mới' },
              ({ getFieldValue }) => ({
                validator(_, value) {
                  if (!value || getFieldValue('newPassword') === value) {
                    return Promise.resolve();
                  }
                  return Promise.reject(
                    new Error('Mật khẩu xác nhận không khớp')
                  );
                },
              }),
            ]}
          >
            <Input.Password placeholder="Nhập lại mật khẩu mới" />
          </Form.Item>

          <Form.Item className="mb-0 mt-5">
            <Button
              type="primary"
              htmlType="submit"
              block
              size="large"
              loading={isUpdatingPassword}
              className="!rounded-xl !bg-[#63432D] !font-semibold hover:!bg-[#523623]"
            >
              Cập nhật mật khẩu
            </Button>
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
